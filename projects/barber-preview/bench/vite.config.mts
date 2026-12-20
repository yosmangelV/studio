// T-04 test bench: a throwaway Vite page, not the app. It lives until the T-05 gate.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: here('.'),
  publicDir: here('../public'),
  server: {
    host: '127.0.0.1',
    port: 5199,
    fs: { allow: [here('../../..')] },
  },
});
