import { describe, expect, it } from 'vitest';
import { MAX_SVG_CHARS, safePngDataUrl, sanitizeSvgContent } from '../src/shared/format';

describe('sanitizeSvgContent', () => {
  it('acepta un SVG limpio con path, defs, url(#grad) y xmlns', () => {
    const clean = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
        <defs>
          <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#ff6b00" />
            <stop offset="100%" stop-color="#ffd166" />
          </linearGradient>
        </defs>
        <path d="M10 10 H 90 V 90 H 10 Z" fill="url(#grad)" />
      </svg>
    `;
    const result = sanitizeSvgContent(clean);
    expect(result).toEqual({ ok: true, content: clean });
  });

  it('rechaza etiquetas peligrosas y contenido activo', () => {
    const cases: Array<[string, string]> = [
      ['script', '<svg><script>alert(1)</script></svg>'],
      ['foreignObject', '<svg><foreignObject><div>x</div></foreignObject></svg>'],
      ['onload inline', '<svg onload="alert(1)"><path d="M0 0"/></svg>'],
      ['<!ENTITY', '<!ENTITY xxe SYSTEM "file:///etc/passwd"><svg><path d="M0 0"/></svg>'],
      ['<!DOCTYPE', '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "x"><svg/>'],
      ['image externa', '<svg><image href="https://evil.com/x.png"/></svg>'],
      ['xlink:href javascript', '<svg><a xlink:href="javascript:alert(1)"><path d="M0 0"/></a></svg>'],
      ['@import', '<svg><style>@import url("https://evil.com/x.css");</style></svg>'],
      ['url() externa', '<svg><path fill="url(https://evil.com/a.svg)" d="M0 0"/></svg>'],
    ];
    for (const [label, payload] of cases) {
      const result = sanitizeSvgContent(payload);
      expect(result.ok, `Debía rechazar: ${label}`).toBe(false);
    }
  });

  it('rechaza vacío, contenido sin <svg> y payload mayor a MAX_SVG_CHARS', () => {
    expect(sanitizeSvgContent('').ok).toBe(false);
    expect(sanitizeSvgContent('   \n\t  ').ok).toBe(false);
    expect(sanitizeSvgContent('<div>no es svg</div>').ok).toBe(false);

    const oversized = `<svg>${'a'.repeat(MAX_SVG_CHARS)}</svg>`;
    expect(oversized.length).toBeGreaterThan(MAX_SVG_CHARS);
    expect(sanitizeSvgContent(oversized).ok).toBe(false);
  });
});

describe('safePngDataUrl', () => {
  it('acepta data URL PNG base64 válida', () => {
    const valid = 'data:image/png;base64,iVBORw0KGgo=';
    expect(safePngDataUrl(valid)).toBe(valid);
  });

  it('rechaza esquemas peligrosos, inyecciones, URLs externas y vacíos', () => {
    const invalid: Array<string | null | undefined> = [
      'javascript:alert(1)',
      'data:image/svg+xml;base64,PHN2Zz4=',
      'data:image/png;base64,abc" onerror="alert(1)',
      'https://example.com/a.png',
      '',
      null,
      undefined,
    ];
    for (const value of invalid) {
      expect(safePngDataUrl(value), `Debía rechazar: ${String(value)}`).toBeNull();
    }
  });
});
