import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/api/client/route';
import { VECTOR_WORKSPACE_ID, sealToken } from '@/test/sessionTokens';

vi.mock('@/config', () => ({ copilotAPIKey: 'test-api-key-for-vectors' }));

const CLIENT_ID = 'client-1';
const fetchMock = vi.fn();

const get = (clientId: string, token: string) =>
  GET(new NextRequest(`http://localhost/api/client?clientId=${clientId}&token=${token}`));

// The first platform call is the session check; the second reads the client.
const platformAnswers = (...statuses: number[]) => {
  statuses.forEach((status) =>
    fetchMock.mockImplementationOnce(async () => Response.json({ id: VECTOR_WORKSPACE_ID, message: 'x' }, { status })),
  );
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('GET /api/client', () => {
  const token = sealToken({ workspaceId: VECTOR_WORKSPACE_ID, internalUserId: 'iu-1' });

  it.each([429, 503])('keeps the status of a platform %i during the session check', async (status) => {
    platformAnswers(status);

    expect((await get(CLIENT_ID, token)).status).toBe(status);
  });

  it('keeps the status of a platform outage while reading the client', async () => {
    platformAnswers(200, 503);

    expect((await get(CLIENT_ID, token)).status).toBe(503);
  });

  it('answers 404 when the platform has no such client', async () => {
    platformAnswers(200, 404);

    expect((await get(CLIENT_ID, token)).status).toBe(404);
  });

  it("refuses a client asking for another client's record", async () => {
    platformAnswers(200);
    const clientToken = sealToken({ workspaceId: VECTOR_WORKSPACE_ID, clientId: 'client-2' });

    expect((await get(CLIENT_ID, clientToken)).status).toBe(403);
  });
});
