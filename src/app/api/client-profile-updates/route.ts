import { NextRequest, NextResponse } from 'next/server';
import { ClientProfileUpdatesRequestSchema, ParsedClientProfileUpdatesResponse } from '@/types/clientProfileUpdates';
import { handleError } from '@/utils/common';
import { AuthError, authenticate, bearerOf, requireAccessToClient, requireInternalUser } from '@/utils/authenticate';
import { CustomFieldAccessService } from '@/app/api/custom-field-access/services/customFieldAccess.service';
import { Permission } from '@prisma/client';
import { ClientProfileUpdatesService } from '@/app/api/client-profile-updates/services/clientProfileUpdates.service';
import { ClientResponse, CompanyResponse } from '@/types/common';
import { createLookup, createMapLookup, getObjectDifference, getSelectedOptions } from '@/lib/helper';

// Every request is answered for the session in its authorization header, so none can be prerendered.
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const data = await request.json();
  const clientProfileUpdateRequest = ClientProfileUpdatesRequestSchema.safeParse(data);
  if (!clientProfileUpdateRequest.success) {
    return NextResponse.json(clientProfileUpdateRequest.error.issues, { status: 422 });
  }
  try {
    const session = await authenticate(bearerOf(request));
    requireAccessToClient(session, clientProfileUpdateRequest.data.clientId);
    const tokenCompanyId = session.payload.companyId;
    if (!session.payload.internalUserId && tokenCompanyId && tokenCompanyId !== clientProfileUpdateRequest.data.companyId) {
      throw new AuthError('Clients can only act for their own company', 403);
    }
    const copilotClient = session.copilot;
    const portalId = session.portalId;
    const client: ClientResponse = await copilotClient.getClient(clientProfileUpdateRequest.data.clientId);

    // A client may only change the fields the workspace opened for editing; anything else they send is dropped.
    if (!session.payload.internalUserId) {
      const [portalCustomFields, accesses] = await Promise.all([
        copilotClient.getCustomFields(),
        new CustomFieldAccessService().findAll(portalId),
      ]);
      const editableFieldIds = new Set(
        accesses.filter((access) => access.permissions.includes(Permission.EDIT)).map((access) => access.customFieldId),
      );
      const editableKeys = new Set(
        (portalCustomFields.data ?? []).filter((field) => editableFieldIds.has(field.id)).map((field) => field.key),
      );
      for (const key of Object.keys(clientProfileUpdateRequest.data.form)) {
        if (!editableKeys.has(key)) delete clientProfileUpdateRequest.data.form[key];
      }
    }

    for (const key of Object.keys(clientProfileUpdateRequest.data.form)) {
      // Yes, this code sucks. No, I don't have an option right now
      // TODO: Cleanup once we support better fields for address
      const data = clientProfileUpdateRequest?.data?.form?.[key];
      const addressableData = data as { fullAddress: string };
      if (addressableData?.fullAddress) {
        clientProfileUpdateRequest.data.form[key] = addressableData.fullAddress;
      }
    }

    const clientUpdateResponse = await copilotClient.updateClient(clientProfileUpdateRequest.data.clientId, {
      // @ts-expect-error temporary support for address type
      customFields: clientProfileUpdateRequest.data.form,
    });
    // NOTE: If you pass empty string as value to a custom field, that key will be deleted from the copilot api
    // (Probably because it's built in Go and Go does the weird zero value cast thing)
    // So sending an empty "" is the same as nil
    clientUpdateResponse.customFields = { ...clientProfileUpdateRequest.data.form, ...clientUpdateResponse.customFields };

    const changedFields = getObjectDifference(
      (clientUpdateResponse.customFields ?? {}) as Record<string, any>,
      (client.customFields ?? {}) as Record<string, any>,
    );
    if (Object.keys(changedFields).length === 0) {
      return NextResponse.json({ message: 'No changed fields detected' });
    }

    const service = new ClientProfileUpdatesService();

    console.log(`Processing profile update for client: ${client}`);

    // First, check if the copilot's custom fields and our recent history are in sync
    for (const key of Object.keys(changedFields)) {
      const updateHistory = await new ClientProfileUpdatesService().getUpdateHistory(key, client.id, new Date(), portalId);
      console.log('Processing updateHistory:', updateHistory);
      const lastHistory = updateHistory?.[0]?.changedFields?.[key];
      console.log('Last history:', lastHistory);

      const areHistoriesEmpty =
        // Case where both have empty values. Make sure to strict check so we don't consider 0 input as empty history
        (lastHistory === undefined || lastHistory === null || lastHistory === '') &&
        client.customFields?.[key] === undefined;
      if (areHistoriesEmpty) continue;

      if (client.customFields?.[key] !== lastHistory) {
        // Account for address being object type
        let isAddressSame = false;
        const addressableCustomField = client.customFields?.[key] as { fullAddress: string };
        const addressableLastHistory = lastHistory as { fullAddress: string };
        if (
          addressableCustomField?.fullAddress &&
          addressableLastHistory.fullAddress &&
          addressableCustomField.fullAddress === addressableLastHistory.fullAddress
        ) {
          isAddressSame = true;
        }

        // If not, fix it.
        !isAddressSame &&
          (await service.save({
            clientId: clientProfileUpdateRequest.data.clientId,
            companyId: clientProfileUpdateRequest.data.companyId,
            portalId,
            customFields: { ...(clientUpdateResponse.customFields ?? {}), [key]: client.customFields?.[key] } as Record<
              string,
              any
            >,
            // @ts-expect-error inject key
            changedFields: { [key]: client.customFields?.[key] },
            wasUpdatedByIU: true,
          }));
      }
    }
    await service.save({
      clientId: clientProfileUpdateRequest.data.clientId,
      companyId: clientProfileUpdateRequest.data.companyId,
      portalId,
      customFields: (clientUpdateResponse.customFields ?? {}) as Record<string, any>,
      changedFields,
    });

    return NextResponse.json({ message: 'Saved client profile updates along with changed fields' });
  } catch (error) {
    return handleError(error);
  }
}

export async function GET(request: NextRequest) {
  try {
    const session = await authenticate(bearerOf(request));
    requireInternalUser(session);
    const copilotClient = session.copilot;
    const portalId = session.portalId;

    const [clients, companies, portalCustomFields] = await Promise.all([
      copilotClient.getClients(),
      copilotClient.getCompanies(),
      copilotClient.getCustomFields(),
    ]);
    //todo:: filter companyIds based on currentUser restrictions
    const clientProfileUpdates = await new ClientProfileUpdatesService().findMany(portalId, []);

    const clientLookup = createLookup(clients.data, 'id');
    const companyLookup = createMapLookup(companies.data, 'id');

    const parsedClientProfileUpdates: ParsedClientProfileUpdatesResponse[] = clientProfileUpdates.map((update) => {
      const client = clientLookup[update.clientId];
      const company = companyLookup.get(update.companyId);

      let parsedClientProfileUpdate: ParsedClientProfileUpdatesResponse = {
        id: update?.id,
        client: client ? getClientDetails(client) : undefined,
        company: company ? getCompanyDetails(company) : undefined,
        lastUpdated: update.createdAt,
      };

      portalCustomFields.data?.forEach((portalCustomField) => {
        if (!portalCustomField) return;

        const value = update.customFields[portalCustomField.key] ?? null;
        const options = getSelectedOptions(portalCustomField, value || '');

        // @ts-ignore
        parsedClientProfileUpdate[portalCustomField.name] = {
          name: portalCustomField.name,
          type: portalCustomField.type,
          key: portalCustomField.key,
          value: options.length > 0 ? options : value,
          isChanged: update.changedFields[portalCustomField.key] === '' || !!update.changedFields[portalCustomField.key],
        };
      });

      return parsedClientProfileUpdate;
    });
    // If any client is deleted in Copilot, we can't fetch the client data for it.
    // Filter them out of the array to only show active client profile updates
    const activeClientProfileUpdates = parsedClientProfileUpdates.filter((profile) => !!profile.client);
    return NextResponse.json(activeClientProfileUpdates);
  } catch (error) {
    return handleError(error);
  }
}

function getClientDetails(client: ClientResponse) {
  return {
    id: client?.id,
    name: `${client?.givenName} ${client?.familyName}`,
    email: client?.email,
    avatarImageUrl: client?.avatarImageUrl,
  };
}

function getCompanyDetails(company: CompanyResponse) {
  return {
    id: company?.id,
    name: company?.name,
    iconImageUrl: company?.iconImageUrl,
    fallbackColor: company?.fallbackColor,
  };
}
