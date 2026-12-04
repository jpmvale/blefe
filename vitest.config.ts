import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const at = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  test: {
    // A suíte E2E é do Playwright, não do Vitest.
    exclude: ['**/node_modules/**', '**/dist/**', 'e2e/**'],
  },
  resolve: {
    alias: {
      '@blefe/rules': at('./packages/rules/src/index.ts'),
      '@blefe/bot': at('./packages/bot/src/index.ts'),
      '@blefe/store/redis': at('./packages/store/src/redis.ts'),
      '@blefe/store': at('./packages/store/src/index.ts'),
      '@blefe/protocol/validate': at('./packages/protocol/src/validate.ts'),
      '@blefe/protocol': at('./packages/protocol/src/index.ts'),
      '@blefe/room': at('./packages/room/src/index.ts'),
    },
  },
});
