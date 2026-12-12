// SPDX-License-Identifier: AGPL-3.0-only
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';

// Windows accepts any path casing, but module caches key by exact string: mixing
// the cwd casing with the on-disk casing yields two React instances (null
// dispatcher in hooks). Every path below derives from one normalized root.
const root = realpathSync.native(process.cwd());

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, root, '');

  return {
    root,
    plugins: [tanstackRouter(), react(), tailwindcss()],
    resolve: {
      alias: { '@': join(root, 'src') },
      dedupe: ['react', 'react-dom'],
    },
    server: {
      proxy: {
        '/api_jsonrpc.php': {
          target: env.VITE_API_TARGET || 'http://localhost:8080',
          changeOrigin: true,
        },
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: './src/test-setup.ts',
      // Native CJS/ESM loaders keep separate, path-case-sensitive module caches on
      // Windows; inlining deps routes every React import through one vite-node cache.
      server: { deps: { inline: true } },
    },
  };
});