import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CopilotAPI } from '@/utils/copilotApiUtils';
import { encodePayload } from '@/utils/crypto';

// The platform's shared session-token fixtures (session_token_vectors.json in the core repo): one
// payload, `{ workspaceId, tokenId }`, sealed in both formats with VECTOR_API_KEY.
const VECTOR_API_KEY = 'test-api-key-for-vectors';
const AUTHENTICATED_TOKEN =
  'v2.ruSJRsUEiGXrBb1H_jiloF8rE0gYTPy5_EQ8tiIZsOmmNodfd1zVTlJcunS_PI0R9EeBHxnodmvjjVTrBxWTYS89pdznKivoIJ92IwMlVKoIhLMY2zg';
const LEGACY_TOKEN =
  '276cf423178244239b7168f5969fef5240f50ef1c7d072c4087a842b7c7fbb8488512d39dc1470a2bc3a71ae4e029b1428dba94adbec595f4814aa41bc4b8e3e640068d77e115289392ad6749de2f671';
const VECTOR_WORKSPACE_ID = 'ws_fixture123';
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
    const lastChar = AUTHENTICATED_TOKEN.slice(-1);
    const altered = AUTHENTICATED_TOKEN.slice(0, -1) + (lastChar === 'A' ? 'B' : 'A');

    await expect(new CopilotAPI(altered).getTokenPayload()).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the user and workspace claims when it drops the session id', async () => {
    const token = encodePayload(VECTOR_API_KEY, {
      workspaceId: 'ws-1',
      clientId: 'client-1',
      companyId: 'company-1',
      tokenId: 'tok-1',
    });

    const payload = await new CopilotAPI(token).getClientTokenPayload();

    expect(payload).toEqual({ workspaceId: 'ws-1', clientId: 'client-1', companyId: 'company-1' });
  });
});

describe('CopilotAPI platform requests', () => {
  it.each([
    ['tamper-proof', AUTHENTICATED_TOKEN],
    ['legacy', LEGACY_TOKEN],
  ])('signs calls from a %s token without the session id and reports the SDK version', async (_format, token) => {
    await new CopilotAPI(token).getWorkspace();

    const headers = lastRequestHeaders();
    expect(headers.get('x-api-key')).toBe(`${VECTOR_WORKSPACE_ID}/${VECTOR_API_KEY}`);
    expect(headers.get('x-assembly-sdk-version')).toBe(SDK_VERSION);
  });
});
