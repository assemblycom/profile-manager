import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthError, authenticate, bearerOf, requireAccessToClient, requireInternalUser } from '@/utils/authenticate';
import { SessionIdentity, SessionUnavailableError, verifySessionBearer } from '@/session/platform-session';

vi.mock('@/session/platform-session', async (original) => ({
  ...(await original<typeof import('@/session/platform-session')>()),
  verifySessionBearer: vi.fn(),
}));

const BEARER = 'bearer-1';
const WORKSPACE_ID = 'ws_fixture123';
const verify = vi.mocked(verifySessionBearer);

const sessionFor = (identity: Omit<SessionIdentity, 'workspaceId'>) => {
  verify.mockResolvedValue({ workspaceId: WORKSPACE_ID, ...identity });
  return authenticate(BEARER);
};

beforeEach(() => {
  verify.mockReset();
});

describe('authenticate', () => {
  it('takes the workspace and the person from what the platform says about the bearer', async () => {
    const session = await sessionFor({ internalUserId: 'iu-1' });

    expect(verify).toHaveBeenCalledWith(BEARER);
    expect(session.portalId).toBe(WORKSPACE_ID);
    expect(session.payload.internalUserId).toBe('iu-1');
  });

  it('rejects a bearer the platform no longer accepts', async () => {
    verify.mockResolvedValue(null);

    await expect(authenticate(BEARER)).rejects.toMatchObject({ name: 'AuthError', status: 401 });
  });

  it('does not report a platform outage as an ended session', async () => {
    verify.mockRejectedValue(new SessionUnavailableError('unavailable'));

    const attempt = authenticate(BEARER);

    await expect(attempt).rejects.not.toBeInstanceOf(AuthError);
    await expect(attempt).rejects.toBeInstanceOf(SessionUnavailableError);
  });

  it.each([null, undefined, ''])('rejects a missing bearer (%s) without calling the platform', async (bearer) => {
    await expect(authenticate(bearer)).rejects.toMatchObject({ status: 401 });
    expect(verify).not.toHaveBeenCalled();
  });
});

describe('bearerOf', () => {
  const requestWith = (headers: Record<string, string>) => new Request('http://localhost/api/settings', { headers });

  it('reads the bearer from the authorization header', () => {
    expect(bearerOf(requestWith({ authorization: `Bearer ${BEARER}` }))).toBe(BEARER);
  });

  it.each([
    ['no header', {}],
    ['another scheme', { authorization: `Basic ${BEARER}` }],
  ])('finds none with %s', (_case, headers) => {
    expect(bearerOf(requestWith(headers))).toBeNull();
  });

  it('never reads a credential from the URL', () => {
    expect(bearerOf(new Request(`http://localhost/api/settings?token=${BEARER}`))).toBeNull();
  });
});

describe('authorization', () => {
  it('lets only internal users through requireInternalUser', async () => {
    expect(requireInternalUser(await sessionFor({ internalUserId: 'iu-1' }))).toBe('iu-1');
    const client = await sessionFor({ clientId: 'client-1' });
    expect(() => requireInternalUser(client)).toThrow(expect.objectContaining({ status: 403 }));
  });

  it('limits a client to their own record and lets internal users reach any client', async () => {
    const client = await sessionFor({ clientId: 'client-1' });
    expect(() => requireAccessToClient(client, 'client-1')).not.toThrow();
    expect(() => requireAccessToClient(client, 'client-2')).toThrow(expect.objectContaining({ status: 403 }));
    const internalUser = await sessionFor({ internalUserId: 'iu-1' });
    expect(() => requireAccessToClient(internalUser, 'client-2')).not.toThrow();
  });
});
