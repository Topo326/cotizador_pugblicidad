import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

function resolveCspConnectOrigin(rawApiUrl: string): string | null {
  const trimmed = rawApiUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    return null;
  }
  return null;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const rawApiUrl = (process.env.VITE_API_URL || env.VITE_API_URL || '').trim();
  const apiOrigin = resolveCspConnectOrigin(rawApiUrl);

  return {
    base: './',
    plugins: [
      {
        name: 'pugblicidad-csp-api-origin',
        transformIndexHtml(html) {
          if (!apiOrigin) return html;
          return html.replace("connect-src 'self'", `connect-src 'self' ${apiOrigin}`);
        },
      },
    ],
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
  };
});
