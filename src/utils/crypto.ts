import * as crypto from 'crypto';

// Encrypts a payload the way the platform encrypts legacy session tokens, so the SDK can read it back.
export const encodePayload = (apiKey: string, payload: unknown): string => {
  const key = crypto.createHmac('sha256', apiKey).digest().subarray(0, 16);
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-128-cbc', key, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf-8'), cipher.final()]);
  return Buffer.concat([iv, encrypted]).toString('hex');
};
