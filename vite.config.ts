import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

const DEFAULT_SITE_URL = 'https://topo326.github.io/cotizador_pugblicidad';
const SEO_DIST_FILES = ['robots.txt', 'sitemap.xml', 'llms.txt'] as const;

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

function resolveSiteUrl(rawSiteUrl: string): string | null {
  const trimmed = rawSiteUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed.replace(/\/+$/, '');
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
  const rawSiteUrl = (process.env.VITE_SITE_URL || env.VITE_SITE_URL || '').trim();
  const siteUrl = resolveSiteUrl(rawSiteUrl);
  const shouldRewriteSiteUrl = Boolean(siteUrl && siteUrl !== DEFAULT_SITE_URL);

  return {
    base: './',
    plugins: [
      {
        name: 'pugblicidad-csp-and-seo-urls',
        transformIndexHtml(html) {
          let nextHtml = html;
          if (apiOrigin) {
            nextHtml = nextHtml.replace("connect-src 'self'", `connect-src 'self' ${apiOrigin}`);
          }
          if (shouldRewriteSiteUrl && siteUrl) {
            nextHtml = nextHtml.replaceAll(DEFAULT_SITE_URL, siteUrl);
          }
          return nextHtml;
        },
        closeBundle() {
          if (!shouldRewriteSiteUrl || !siteUrl) return;
          const distDir = resolve(process.cwd(), 'dist');
          for (const filename of SEO_DIST_FILES) {
            const filePath = resolve(distDir, filename);
            if (!existsSync(filePath)) continue;
            const current = readFileSync(filePath, 'utf8');
            if (current.includes(DEFAULT_SITE_URL)) {
              writeFileSync(filePath, current.replaceAll(DEFAULT_SITE_URL, siteUrl), 'utf8');
            }
          }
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
