import * as THREE from 'three';
import { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import type { SignSpec } from '../../domain/model/SignSpec';
import { DEFAULT_TEXT } from '../../domain/model/SignSpec';
import { sanitizeSvgContent } from '../../shared/format';
import fontJson from './assets/helvetiker_bold.typeface.json';

type FontData = ConstructorParameters<typeof Font>[0];
const fontData = fontJson as unknown as FontData;
const font = new Font(fontData);
const availableGlyphs = new Set(Object.keys((fontJson as { glyphs: Record<string, unknown> }).glyphs));

export interface GraphicPart {
  shapes: THREE.Shape[];
  /** Color original del path SVG (null para texto). */
  color: THREE.Color | null;
}

export interface Graphic {
  parts: GraphicPart[];
  /** Tamaño final (metros) tras escalar al área disponible. */
  width: number;
  height: number;
}

interface RawGraphic {
  parts: GraphicPart[];
  flipY: boolean;
}

/**
 * Reemplaza caracteres sin glifo en Helvetiker (p. ej. Á, É, Í, Ó, Ú, Ñ) por su letra base
 * para evitar signos de interrogación o huecos al escribir en español.
 */
function sanitizeForFont(text: string): string {
  let out = '';
  for (const ch of text) {
    if (ch === ' ' || availableGlyphs.has(ch)) {
      out += ch;
      continue;
    }
    const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (base && availableGlyphs.has(base)) {
      out += base;
    }
  }
  return out.trim() || DEFAULT_TEXT;
}

function textGraphic(text: string): RawGraphic {
  const safe = sanitizeForFont(text);
  const shapes = font.generateShapes(safe, 1);
  return {
    parts: [{ shapes: shapes.length > 0 ? shapes : font.generateShapes(DEFAULT_TEXT, 1), color: null }],
    flipY: false,
  };
}

function svgGraphic(content: string): RawGraphic | null {
  if (!sanitizeSvgContent(content).ok) return null;
  try {
    const data = new SVGLoader().parse(content);
    const parts: GraphicPart[] = [];
    for (const path of data.paths) {
      const style = (path.userData as { style?: { fill?: string } } | undefined)?.style;
      if (style?.fill === 'none') continue;
      const shapes = path.toShapes();
      if (shapes.length > 0) parts.push({ shapes, color: path.color.clone() });
    }
    return parts.length > 0 ? { parts, flipY: true } : null;
  } catch {
    return null;
  }
}

function mapShape(src: THREE.Shape, fn: (p: THREE.Vector2) => THREE.Vector2): THREE.Shape {
  const shape = new THREE.Shape(src.getPoints(6).map(fn));
  shape.holes = src.holes.map((h) => new THREE.Path(h.getPoints(6).map(fn)));
  return shape;
}

/**
 * Convierte el texto o el SVG de la especificación en formas 2D ya escaladas
 * para caber en maxW × maxH (metros) y centradas en el origen.
 */
export function buildGraphic(spec: SignSpec, maxW: number, maxH: number): Graphic {
  const raw = (spec.svg ? svgGraphic(spec.svg.content) : null) ?? textGraphic(spec.text);

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const part of raw.parts) {
    for (const shape of part.shapes) {
      for (const p of shape.getPoints(6)) {
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      }
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return buildGraphic({ ...spec, svg: null, text: DEFAULT_TEXT }, maxW, maxH);
  }

  const sw = Math.max(1e-6, maxX - minX);
  const sh = Math.max(1e-6, maxY - minY);
  const scale = Math.min(maxW / sw, maxH / sh);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  const fn = (p: THREE.Vector2) =>
    new THREE.Vector2((p.x - cx) * scale, (raw.flipY ? -(p.y - cy) : p.y - cy) * scale);

  return {
    parts: raw.parts.map((part) => ({
      color: part.color,
      shapes: part.shapes.map((s) => mapShape(s, fn)),
    })),
    width: sw * scale,
    height: sh * scale,
  };
}
