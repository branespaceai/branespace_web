import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import solid from 'vite-plugin-solid';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export default defineConfig({
  plugins: [
    solid(),
    cloudflare({
      persistState: {
        path: process.env.BRANESPACE_REGISTRY_PERSIST_TO
          ? resolve(process.env.BRANESPACE_REGISTRY_PERSIST_TO)
          : resolve(repoRoot, '.wrangler/state/registry'),
      },
    }),
  ],
  build: {
    sourcemap: true,
  },
});
