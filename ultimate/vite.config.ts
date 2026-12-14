import { defineConfig } from 'vite';

// Cubefarm sends no CORS headers, so the game reaches it through this same-origin relay (ADR-008):
// /cubefarm/ws (websocket) and /cubefarm/api/* (commands). Target: CUBEFARM_URL, default a local demo office.
const cubefarm = {
  '/cubefarm': {
    target: process.env.CUBEFARM_URL ?? 'http://127.0.0.1:4471',
    changeOrigin: true,
    ws: true,
    rewrite: (p: string) => p.replace(/^\/cubefarm/, ''),
  },
};

export default defineConfig({
  base: './',
  server: { proxy: cubefarm },
  preview: { proxy: cubefarm },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: { output: { manualChunks: { three: ['three'] } } },
  },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
} as never);
