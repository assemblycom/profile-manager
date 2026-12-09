import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/client/route';
import { SessionUnavailableError, verifySessionBearer } from '@/session/platform-session';

vi.mock('@/session/platform-session', async (original) => ({
  ...(await original<typeof import('@/session/platform-session')>()),
  verifySessionBearer: vi.fn(),
}));

const CLIENT_ID = 'client-1';
const BEARER = 'bearer-1';
const WORKSPACE_ID = 'ws_fixture123';
const fetchMock = vi.fn();
const verify = vi.mocked(verifySessionBearer);

const get = (clientId: string) =>
  GET(
    new NextRequest(`http://localhost/api/client?clientId=${clientId}`, {
      headers: { authorization: `Bearer ${BEARER}` },
    }),
  );

const platformAnswers = (status: number) =>
  fetchMock.mockImplementation(async () => Response.json({ id: CLIENT_ID, message: 'x' }, { status }));

beforeEach(() => {
  fetchMock.mockReset();
  verify.mockReset();
  verify.mockResolvedValue({ workspaceId: WORKSPACE_ID, internalUserId: 'iu-1' });
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('GET /api/client', () => {
  it('answers 503 when the session could not be checked', async () => {
    verify.mockRejectedValue(new SessionUnavailableError('unavailable'));

    expect((await get(CLIENT_ID)).status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reads the client as the person using the app, with their bearer and no app key', async () => {
    platformAnswers(200);

    await get(CLIENT_ID);

    const headers = new Headers(fetchMock.mock.calls[0][1].headers);
    expect(headers.get('authorization')).toBe(`Bearer ${BEARER}`);
    expect(headers.get('x-api-key')).toBeNull();
  });

  it('keeps the status of a platform outage while reading the client', async () => {
    platformAnswers(503);

    expect((await get(CLIENT_ID)).status).toBe(503);
  });

  it('answers 404 when the platform has no such client', async () => {
    platformAnswers(404);

    expect((await get(CLIENT_ID)).status).toBe(404);
  });

  it("refuses a client asking for another client's record", async () => {
    verify.mockResolvedValue({ workspaceId: WORKSPACE_ID, clientId: 'client-2' });

    expect((await get(CLIENT_ID)).status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
