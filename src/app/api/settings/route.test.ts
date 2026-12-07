import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, PUT } from '@/app/api/settings/route';
import { VECTOR_WORKSPACE_ID, sealToken } from '@/test/sessionTokens';

vi.mock('@/config', () => ({ copilotAPIKey: 'test-api-key-for-vectors' }));

const save = vi.fn();
const findByPortalId = vi.fn();
vi.mock('@/app/api/settings/services/setting.service', () => ({
  SettingService: vi.fn().mockImplementation(() => ({ save, findByPortalId })),
}));

const OTHER_PORTAL = 'ws_someone_else';

const put = (body: unknown) =>
  PUT(new NextRequest('http://localhost/api/settings', { method: 'PUT', body: JSON.stringify(body) }));

beforeEach(() => {
  save.mockReset();
  findByPortalId.mockReset();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ id: VECTOR_WORKSPACE_ID })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('PUT /api/settings', () => {
  it('refuses a request whose token is not valid', async () => {
    const response = await put({ token: 'not-a-token', portalId: OTHER_PORTAL, profileLinks: [] });

    expect(response.status).toBe(401);
    expect(save).not.toHaveBeenCalled();
  });

  it('refuses a client', async () => {
    const token = sealToken({ workspaceId: VECTOR_WORKSPACE_ID, clientId: 'client-1' });

    const response = await put({ token, portalId: VECTOR_WORKSPACE_ID, profileLinks: [] });

    expect(response.status).toBe(403);
    expect(save).not.toHaveBeenCalled();
  });

  it("saves to the token's workspace, whatever portal the body names", async () => {
    const token = sealToken({ workspaceId: VECTOR_WORKSPACE_ID, internalUserId: 'iu-1' });

    const response = await put({ token, portalId: OTHER_PORTAL, profileLinks: [] });

    expect(response.status).toBe(200);
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ portalId: VECTOR_WORKSPACE_ID }));
  });
});

describe('GET /api/settings', () => {
  it("reads the token's workspace, whatever portal the query names", async () => {
    const token = sealToken({ workspaceId: VECTOR_WORKSPACE_ID, clientId: 'client-1' });

    const response = await GET(new NextRequest(`http://localhost/api/settings?token=${token}&portalId=${OTHER_PORTAL}`));

    expect(response.status).toBe(200);
    expect(findByPortalId).toHaveBeenCalledWith(VECTOR_WORKSPACE_ID);
  });

  it('refuses a request with no token', async () => {
    const response = await GET(new NextRequest(`http://localhost/api/settings?portalId=${OTHER_PORTAL}`));

    expect(response.status).toBe(401);
    expect(findByPortalId).not.toHaveBeenCalled();
  });
});
