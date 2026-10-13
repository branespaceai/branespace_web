import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';

export default defineConfig({
  plugins: [solid()],
  build: { outDir: 'dist/assets', sourcemap: true },
  server: { proxy: { '/api/auth': 'http://127.0.0.1:5182', '/.well-known': 'http://127.0.0.1:5182' } },
});
