export function formatUSD(n: number): string {
  return (
    '$' +
    (Number(n) || 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

/** Escape HTML estricto para prevenir XSS en atributos y nodos de texto. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/`/g, '&#96;');
}

/**
 * Permite únicamente URLs absolutas http:// o https://.
 * Bloquea javascript:, data:, vbscript: y cualquier otro esquema.
 */
export function safeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export const MAX_SVG_CHARS = 250_000;

export type SvgValidationResult =
  | { ok: true; content: string }
  | { ok: false; reason: string };

const SVG_FORBIDDEN_PATTERNS: ReadonlyArray<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /<\s*(?:script|foreignobject|iframe|object|embed|applet|meta|link|base|image)\b/i,
    reason: 'El archivo SVG contiene etiquetas no permitidas por seguridad.',
  },
  {
    pattern: /<!(?:DOCTYPE|ENTITY)\b/i,
    reason: 'El archivo SVG no puede contener declaraciones DOCTYPE ni ENTITY.',
  },
  {
    pattern: /\bon[a-z]+\s*=/i,
    reason: 'El archivo SVG contiene manejadores de eventos no permitidos.',
  },
  {
    pattern: /\b(?:javascript|vbscript)\s*:|\bdata\s*:\s*(?:text\/html|image\/svg\+xml)/i,
    reason: 'El archivo SVG contiene esquemas URI peligrosos no permitidos.',
  },
  {
    pattern: /\b(?:xlink:)?href\s*=\s*['"]?\s*(?:https?:|\/\/|javascript:|data:|vbscript:)/i,
    reason: 'El archivo SVG contiene referencias externas o no permitidas en href.',
  },
  {
    pattern: /@import\b/i,
    reason: 'El archivo SVG contiene reglas @import no permitidas.',
  },
  {
    pattern: /url\(\s*['"]?\s*(?:https?:|\/\/|javascript:|data:)/i,
    reason: 'El archivo SVG contiene referencias url() externas o no permitidas.',
  },
];

/**
 * Valida y rechaza SVG con contenido activo, XXE o referencias externas.
 */
export function sanitizeSvgContent(raw: string): SvgValidationResult {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return { ok: false, reason: 'El archivo SVG está vacío.' };
  }
  if (raw.length > MAX_SVG_CHARS) {
    return {
      ok: false,
      reason: 'El archivo SVG supera el límite máximo permitido de 250 KB.',
    };
  }
  if (!/<svg[\s>]/i.test(raw)) {
    return { ok: false, reason: 'El archivo no contiene una etiqueta <svg> válida.' };
  }
  for (const { pattern, reason } of SVG_FORBIDDEN_PATTERNS) {
    if (pattern.test(raw)) {
      return { ok: false, reason };
    }
  }
  return { ok: true, content: raw };
}

const PNG_DATA_URL_RE = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;

/**
 * Permite únicamente data URLs de imagen PNG en base64 estrictamente válidas.
 */
export function safePngDataUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return PNG_DATA_URL_RE.test(trimmed) ? trimmed : null;
}
