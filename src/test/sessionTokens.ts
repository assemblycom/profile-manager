import { createCipheriv, createHmac, randomBytes } from 'node:crypto';

// The platform's shared session-token fixtures (session_token_vectors.json in the core repo): one
// payload, `{ workspaceId, tokenId }`, sealed in both formats with VECTOR_API_KEY.
export const VECTOR_API_KEY = 'test-api-key-for-vectors';
export const AUTHENTICATED_TOKEN =
  'v2.ruSJRsUEiGXrBb1H_jiloF8rE0gYTPy5_EQ8tiIZsOmmNodfd1zVTlJcunS_PI0R9EeBHxnodmvjjVTrBxWTYS89pdznKivoIJ92IwMlVKoIhLMY2zg';
export const LEGACY_TOKEN =
  '276cf423178244239b7168f5969fef5240f50ef1c7d072c4087a842b7c7fbb8488512d39dc1470a2bc3a71ae4e029b1428dba94adbec595f4814aa41bc4b8e3e640068d77e115289392ad6749de2f671';
export const VECTOR_WORKSPACE_ID = 'ws_fixture123';
export const VECTOR_TOKEN_ID = 'tok_fixture456';

const seal = (payload: Record<string, string>): string => {
  const key = Buffer.from(createHmac('sha256', VECTOR_API_KEY).digest('hex').slice(0, 32), 'hex');
  const iv = randomBytes(16);
  const cipher = createCipheriv('aes-128-cbc', key, iv);
  return Buffer.concat([iv, cipher.update(JSON.stringify(payload), 'utf-8'), cipher.final()]).toString('hex');
};

// Seals a payload the way the platform's legacy format does, so tests can act as a given user.
export const sealToken = (payload: Record<string, string>): string => seal({ tokenId: VECTOR_TOKEN_ID, ...payload });

// A token tied to no session.
export const sealSessionlessToken = (payload: Record<string, string>): string => seal(payload);

export const alterToken = (token: string): string => token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A');
