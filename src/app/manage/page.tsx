import { NoPreviewSupport } from '@/app/NoPreviewSupport';
import InvalidToken from '@/components/atoms/InvalidToken';
import RedirectButton from '@/components/atoms/RedirectButton';
import { apiUrl } from '@/config';
import { PortalRoutes } from '@/types/copilotPortal';
import { CustomFieldAccessResponse, ModifiedPermissionAccessField } from '@/types/customFieldAccess';
import { ProfileLinks } from '@/types/settings';
import { CopilotAPI } from '@/utils/copilotApiUtils';
import { getPreviewMode } from '@/utils/previewMode';
import { Box, Stack, Typography } from '@mui/material';
import { sessionRecoveryFor, startPageSession } from '@/session/page-session';
import { SessionBridge } from '@/session/SessionBridge';
import { SessionStarting } from '@/session/SessionStarting';
import { ManagePageContainer } from './views/ManagePageContainer';

export const revalidate = 0;

// The page calls this app's own API the way the browser does: with the session bearer in a header.
const withBearer = (bearer: string) => ({ authorization: `Bearer ${bearer}` });

async function getSettings(bearer: string) {
  const res = await fetch(`${apiUrl}/api/settings`, { headers: withBearer(bearer) });

  if (!res.ok) {
    throw new Error('Something went wrong in getSettings');
  }

  const { data } = await res.json();

  return data;
}

async function getCustomFieldAccess(bearer: string): Promise<CustomFieldAccessResponse> {
  const res = await fetch(`${apiUrl}/api/custom-field-access`, { headers: withBearer(bearer) });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`getCustomFieldAccess failed: ${res.status} ${body.slice(0, 200)}`);
  }

  const { data } = await res.json();

  return data;
}

async function getClient(clientId: string, bearer: string) {
  const res = await fetch(`${apiUrl}/api/client?clientId=${clientId}`, { headers: withBearer(bearer) });
  if (!res.ok) {
    throw new Error(`getClient failed: ${res.status}`);
  }
  const { data } = await res.json();
  return data;
}

type SearchParams = { [key: string]: string | string[] | undefined };

export default async function ManagePage({ searchParams }: { searchParams: SearchParams }) {
  const pageSession = await startPageSession(searchParams);
  if (!pageSession) {
    return <SessionStarting {...await sessionRecoveryFor(searchParams)} />;
  }
  const { session, identity } = pageSession;

  if (getPreviewMode(identity)) {
    return <NoPreviewSupport />;
  }
  // This page is a client's own profile, so a session that names no client has nothing to show.
  const { clientId, companyId } = identity;
  if (!clientId) {
    return <InvalidToken />;
  }

  const [{ id: portalId, portalUrl }, settings, customFieldAccess, client] = await Promise.all([
    new CopilotAPI(session.bearer).getWorkspace(),
    getSettings(session.bearer).then((s) => s?.profileLinks || []),
    getCustomFieldAccess(session.bearer),
    getClient(clientId, session.bearer),
  ]);
  const isAccessProvided = customFieldAccess.some(
    (field) => (field as unknown as ModifiedPermissionAccessField).permission.length > 0,
  );

  return (
    <Box
      sx={{
        padding: { xs: '32px 16px', md: '90px 236px' },
      }}
    >
      <SessionBridge session={session} portalUrl={portalUrl} />
      {isAccessProvided ? <Typography variant="xl">Manage your profile</Typography> : <></>}
      <ManagePageContainer
        customFieldAccess={customFieldAccess}
        client={client}
        companyId={companyId}
        clientId={clientId}
        portalId={portalId}
      />

      <Stack direction="column" mt={16} rowGap={4}>
        {settings && (settings.includes(ProfileLinks.PaymentMethod) || settings.includes(ProfileLinks.ProfileSetting)) && (
          <Typography variant="xl">Other settings</Typography>
        )}
        <Stack direction="row" columnGap={4}>
          {settings && settings.includes(ProfileLinks.PaymentMethod) && (
            <RedirectButton route={PortalRoutes.Billing}>Set a payment method</RedirectButton>
          )}
          {settings && settings.includes(ProfileLinks.ProfileSetting) && (
            <RedirectButton route={PortalRoutes.Profile}>Go to account settings</RedirectButton>
          )}
        </Stack>
      </Stack>
    </Box>
  );
}
