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
} from '@/types/common';

export class CopilotAPI {
  private sdkPromise?: Promise<SDK>;

  // The platform is called as the person using the app, with the bearer their session token was
  // exchanged for and no app key.
  constructor(private readonly bearer: string) {}

  // Created on first use so a failure rejects inside the call that needs it, not in the constructor.
  private getSDK(): Promise<SDK> {
    this.sdkPromise ??= assemblyApi({ bearer: this.bearer });
    return this.sdkPromise;
  }

  async getWorkspace(): Promise<WorkspaceResponse> {
    const copilot = await this.getSDK();
    return WorkspaceResponseSchema.parse(await copilot.retrieveWorkspace());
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
