import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthError, authenticate, requireAccessToClient, requireInternalUser } from '@/utils/authenticate';
import {
  AUTHENTICATED_TOKEN,
  VECTOR_API_KEY,
  VECTOR_TOKEN_ID,
  VECTOR_WORKSPACE_ID,
  alterToken,
  sealSessionlessToken,
  sealToken,
} from '@/test/sessionTokens';

vi.mock('@/config', () => ({ copilotAPIKey: 'test-api-key-for-vectors' }));

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => Response.json({ id: VECTOR_WORKSPACE_ID }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('authenticate', () => {
  it('checks the session with the platform before trusting the token', async () => {
    const session = await authenticate(AUTHENTICATED_TOKEN);

    expect(session.portalId).toBe(VECTOR_WORKSPACE_ID);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const headers = new Headers(fetchMock.mock.calls[0][1].headers);
    expect(headers.get('x-api-key')).toBe(`${VECTOR_WORKSPACE_ID}/${VECTOR_API_KEY}/${VECTOR_TOKEN_ID}`);
  });

  it('rejects a token whose session the platform no longer accepts', async () => {
    fetchMock.mockImplementation(async () => Response.json({ message: 'Unauthorized' }, { status: 401 }));

    await expect(authenticate(AUTHENTICATED_TOKEN)).rejects.toMatchObject({ name: 'AuthError', status: 401 });
  });

  it.each([429, 503])('does not report a platform %i as an expired session', async (status) => {
    fetchMock.mockImplementation(async () => Response.json({ message: 'Unavailable' }, { status }));

    const attempt = authenticate(AUTHENTICATED_TOKEN);

    await expect(attempt).rejects.not.toBeInstanceOf(AuthError);
    await expect(attempt).rejects.toMatchObject({ status });
  });

  it('rejects an altered token without calling the platform', async () => {
    await expect(authenticate(alterToken(AUTHENTICATED_TOKEN))).rejects.toBeInstanceOf(AuthError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['an internal user', { internalUserId: 'iu-1' }],
    ['a client', { clientId: 'client-1' }],
  ])('rejects a token for %s that carries no session without calling the platform', async (_who, identity) => {
    const token = sealSessionlessToken({ workspaceId: VECTOR_WORKSPACE_ID, ...identity });

    await expect(authenticate(token)).rejects.toMatchObject({ name: 'AuthError', status: 401 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([null, undefined, ''])('rejects a missing token (%s)', async (token) => {
    await expect(authenticate(token)).rejects.toMatchObject({ status: 401 });
  });
});

describe('authorization', () => {
  const sessionFor = (payload: Record<string, string>) =>
    authenticate(sealToken({ workspaceId: VECTOR_WORKSPACE_ID, ...payload }));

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
