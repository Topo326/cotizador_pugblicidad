import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  server: {
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
  build: {
    chunkSizeWarningLimit: 1200,
  },
  test: {
    include: ['tests/**/*.test.ts', 'server/tests/**/*.test.ts'],
    environment: 'node',
  },
});
