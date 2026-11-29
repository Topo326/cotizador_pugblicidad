import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function collectTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...collectTsFiles(full));
    else if (full.endsWith('.ts')) out.push(full);
  }
  return out;
}

function extractImports(filePath: string): string[] {
  const src = readFileSync(filePath, 'utf8');
  return [...src.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]!);
}

describe('Clean Architecture dependency boundaries', () => {
  const root = join(process.cwd(), 'src');

  it('domain no importa capas externas ni frameworks (three, application, infrastructure, presentation)', () => {
    const files = collectTsFiles(join(root, 'domain'));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      for (const imp of extractImports(file)) {
        expect(imp, `Import prohibido "${imp}" en ${file}`).not.toMatch(
          /(application|infrastructure|presentation|^three)/,
        );
      }
    }
  });

  it('application no importa infraestructura, presentación ni three', () => {
    const files = collectTsFiles(join(root, 'application'));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      for (const imp of extractImports(file)) {
        expect(imp, `Import prohibido "${imp}" en ${file}`).not.toMatch(
          /(infrastructure|presentation|^three)/,
        );
      }
    }
  });
});
