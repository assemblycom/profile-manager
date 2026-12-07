import { assemblyApi } from '@assembly-js/node-sdk';
import type { AssemblyAPI as SDK } from '@assembly-js/node-sdk';
import {
  ClientResponse,
  ClientResponseSchema,
  ClientsResponseSchema,
  CompanyResponse,
  CompanyResponseSchema,
  ClientRequest,
  CustomFieldResponse,
  CustomFieldResponseSchema,
  CompaniesResponse,
  CompaniesResponseSchema,
  WorkspaceResponse,
  WorkspaceResponseSchema,
  Token,
  TokenSchema,
  ClientToken,
  ClientTokenSchema,
  IUTokenSchema,
  IUToken,
} from '@/types/common';
import { copilotAPIKey } from '@/config';
import { encodePayload } from '@/utils/crypto';

// Profile Manager does not refresh session tokens yet, so platform calls must not be tied to the
// token's five-minute session id: a save made after that would fail. The payload is re-encoded
// without it before the SDK builds its API key.
const createSDK = async (token: string): Promise<SDK> => {
  const sdk = await assemblyApi({ apiKey: copilotAPIKey, token });
  const payload = await sdk.getTokenPayload?.();
  if (!payload?.tokenId) return sdk;

  const { tokenId: _tokenId, ...payloadWithoutSession } = payload;
  return assemblyApi({ apiKey: copilotAPIKey, token: encodePayload(copilotAPIKey, payloadWithoutSession) });
};

export class CopilotAPI {
  private sdkPromise?: Promise<SDK>;

  constructor(private readonly apiToken: string) {}

  // Created on first use so a bad token rejects inside the call that needs it, not in the constructor.
  private getSDK(): Promise<SDK> {
    this.sdkPromise ??= createSDK(this.apiToken);
    return this.sdkPromise;
  }

  async getWorkspace(): Promise<WorkspaceResponse> {
    const copilot = await this.getSDK();
    return WorkspaceResponseSchema.parse(await copilot.retrieveWorkspace());
  }

  async getTokenPayload(): Promise<Token> {
    const copilot = await this.getSDK();
    return TokenSchema.parse(await copilot.getTokenPayload?.());
  }

  async getClientTokenPayload(): Promise<ClientToken> {
    return ClientTokenSchema.parse(await this.getTokenPayload());
  }

  async getIUTokenPayload(): Promise<IUToken> {
    return IUTokenSchema.parse(await this.getTokenPayload());
  }

  async getClient(id: string): Promise<ClientResponse> {
    const copilot = await this.getSDK();
    return ClientResponseSchema.parse(await copilot.retrieveClient({ id }));
  }

  async getClients() {
    const copilot = await this.getSDK();
    return ClientsResponseSchema.parse(await copilot.listClients({}));
  }

  async updateClient(id: string, requestBody: ClientRequest): Promise<ClientResponse> {
    const copilot = await this.getSDK();
    // @ts-ignore
    return ClientResponseSchema.parse(await copilot.updateClient({ id, requestBody }));
  }

  async getCompany(id: string): Promise<CompanyResponse> {
    const copilot = await this.getSDK();
    return CompanyResponseSchema.parse(await copilot.retrieveCompany({ id }));
  }

  async getCompanies(): Promise<CompaniesResponse> {
    const copilot = await this.getSDK();
    return CompaniesResponseSchema.parse(await copilot.listCompanies({}));
  }

  async getCustomFields(): Promise<CustomFieldResponse> {
    const copilot = await this.getSDK();
    const response = CustomFieldResponseSchema.parse(await copilot.listCustomFields({}));
    return { ...response, data: response.data?.filter((field) => field.entityType === 'client') ?? [] };
  }
}
