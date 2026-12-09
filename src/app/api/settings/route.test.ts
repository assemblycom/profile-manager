import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, PUT } from '@/app/api/settings/route';
import { SessionIdentity, SessionUnavailableError, verifySessionBearer } from '@/session/platform-session';

vi.mock('@/session/platform-session', async (original) => ({
  ...(await original<typeof import('@/session/platform-session')>()),
  verifySessionBearer: vi.fn(),
}));

const save = vi.fn();
const findByPortalId = vi.fn();
vi.mock('@/app/api/settings/services/setting.service', () => ({
  SettingService: vi.fn().mockImplementation(() => ({ save, findByPortalId })),
}));

const BEARER = 'bearer-1';
const WORKSPACE_ID = 'ws_fixture123';
const OTHER_PORTAL = 'ws_someone_else';
const AUTHORIZED = { authorization: `Bearer ${BEARER}` };
const verify = vi.mocked(verifySessionBearer);

const signedInAs = (identity: Omit<SessionIdentity, 'workspaceId'>) =>
  verify.mockResolvedValue({ workspaceId: WORKSPACE_ID, ...identity });

const put = (body: unknown, headers: Record<string, string> = AUTHORIZED) =>
  PUT(new NextRequest('http://localhost/api/settings', { method: 'PUT', body: JSON.stringify(body), headers }));

beforeEach(() => {
  save.mockReset();
  findByPortalId.mockReset();
  verify.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('PUT /api/settings', () => {
  it('refuses a bearer the platform does not accept', async () => {
    verify.mockResolvedValue(null);

    const response = await put({ portalId: OTHER_PORTAL, profileLinks: [] });

    expect(response.status).toBe(401);
    expect(save).not.toHaveBeenCalled();
  });

  it('refuses a session token sent the old way, in the body', async () => {
    const response = await put({ token: BEARER, portalId: WORKSPACE_ID, profileLinks: [] }, {});

    expect(response.status).toBe(401);
    expect(verify).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it('refuses a client', async () => {
    signedInAs({ clientId: 'client-1' });

    const response = await put({ portalId: WORKSPACE_ID, profileLinks: [] });

    expect(response.status).toBe(403);
    expect(save).not.toHaveBeenCalled();
  });

  it("saves to the session's workspace, whatever portal the body names", async () => {
    signedInAs({ internalUserId: 'iu-1' });

    const response = await put({ portalId: OTHER_PORTAL, profileLinks: [] });

    expect(response.status).toBe(200);
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ portalId: WORKSPACE_ID }));
  });

  it('answers 503, not 401, when the session could not be checked', async () => {
    verify.mockRejectedValue(new SessionUnavailableError('unavailable'));

    const response = await put({ portalId: WORKSPACE_ID, profileLinks: [] });

    expect(response.status).toBe(503);
    expect(save).not.toHaveBeenCalled();
  });
});

describe('GET /api/settings', () => {
  it("reads the session's workspace, whatever portal the query names", async () => {
    signedInAs({ clientId: 'client-1' });

    const response = await GET(
      new NextRequest(`http://localhost/api/settings?portalId=${OTHER_PORTAL}`, { headers: AUTHORIZED }),
    );

    expect(response.status).toBe(200);
    expect(findByPortalId).toHaveBeenCalledWith(WORKSPACE_ID);
  });

  it('refuses a session token sent the old way, in the URL', async () => {
    const response = await GET(new NextRequest(`http://localhost/api/settings?token=${BEARER}`));

    expect(response.status).toBe(401);
    expect(verify).not.toHaveBeenCalled();
    expect(findByPortalId).not.toHaveBeenCalled();
  });
});
