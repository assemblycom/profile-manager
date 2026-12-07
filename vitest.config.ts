import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // The Node SDK uses directory imports, which Node's own ES module loader rejects; inlining
    // sends it through Vite's resolver so tests can use the real SDK.
    server: { deps: { inline: ['@assembly-js/node-sdk'] } },
  },
});
