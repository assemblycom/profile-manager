import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CopilotAPI } from '@/utils/copilotApiUtils';
import {
  AUTHENTICATED_TOKEN,
  LEGACY_TOKEN,
  VECTOR_API_KEY,
  VECTOR_TOKEN_ID,
  VECTOR_WORKSPACE_ID,
  alterToken,
  sealSessionlessToken,
} from '@/test/sessionTokens';

const SDK_VERSION = '4.4.0';

vi.mock('@/config', () => ({ copilotAPIKey: 'test-api-key-for-vectors' }));

const fetchMock = vi.fn();

const lastRequestHeaders = (): Headers => {
  const [, init] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1];
  return new Headers(init.headers);
};

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => Response.json({ id: 'ws-1' }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('CopilotAPI session tokens', () => {
  it.each([
    ['tamper-proof', AUTHENTICATED_TOKEN],
    ['legacy', LEGACY_TOKEN],
  ])('reads the workspace from a %s token', async (_format, token) => {
    const payload = await new CopilotAPI(token).getTokenPayload();

    expect(payload.workspaceId).toBe(VECTOR_WORKSPACE_ID);
  });

  it('rejects a tamper-proof token that was altered', async () => {
    const altered = alterToken(AUTHENTICATED_TOKEN);

    await expect(new CopilotAPI(altered).getTokenPayload()).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a token that carries no session, so the pages that read it cannot render', async () => {
    const token = sealSessionlessToken({ workspaceId: VECTOR_WORKSPACE_ID, internalUserId: 'iu-1' });

    await expect(new CopilotAPI(token).getTokenPayload()).rejects.toThrow('Token carries no session');
    await expect(new CopilotAPI(token).getClientTokenPayload()).rejects.toThrow('Token carries no session');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('CopilotAPI platform requests', () => {
  it.each([
    ['tamper-proof', AUTHENTICATED_TOKEN],
    ['legacy', LEGACY_TOKEN],
  ])('ties calls from a %s token to its expiring session and reports the SDK version', async (_format, token) => {
    await new CopilotAPI(token).getWorkspace();

    const headers = lastRequestHeaders();
    expect(headers.get('x-api-key')).toBe(`${VECTOR_WORKSPACE_ID}/${VECTOR_API_KEY}/${VECTOR_TOKEN_ID}`);
    expect(headers.get('x-assembly-sdk-version')).toBe(SDK_VERSION);
  });
});
