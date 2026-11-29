import { JOB_DEFAULT_DIMENSIONS, LED_COLOR_PRESETS } from './catalog';
import type {
  FloodlightMode,
  FloodlightTone,
  FrontMaterial,
  JobType,
  LedColorKey,
  LedMode,
  PsuPreference,
} from './types';

export interface SvgAsset {
  name: string;
  content: string;
}

export interface LedSpec {
  mode: LedMode;
  wattsPerModule: number;
  colorKey: LedColorKey;
  colorHex: string;
  colorLabel: string;
}

export interface FloodlightSpec {
  enabled: boolean;
  mode: FloodlightMode;
  manualQty: number;
  watts: number;
  tone: FloodlightTone;
}

/**
 * Especificación completa de un letrero. Es la entidad central del dominio:
 * todo cálculo (geometría, eléctrico, precio) parte de ella.
 */
export interface SignSpec {
  jobType: JobType;
  text: string;
  svg: SvgAsset | null;
  svgForceColor: boolean;

  widthCm: number;
  heightCm: number;
  depthCm: number;
  floorCm: number;

  acmColor: string;
  marqueeColor: string;
  hasMarquee: boolean;
  marqueeAdvCm: number;

  frontMaterial: FrontMaterial;
  frontColor: string;
  sideColor: string;

  led: LedSpec;
  psuPreference: PsuPreference;
  floodlights: FloodlightSpec;

  includeInstall: boolean;
  includeDesign: boolean;
}

export const DEFAULT_TEXT = 'PUGBLICIDAD';

export function createDefaultSignSpec(jobType: JobType = 'fachada'): SignSpec {
  const dims = JOB_DEFAULT_DIMENSIONS[jobType];
  return {
    jobType,
    text: DEFAULT_TEXT,
    svg: null,
    svgForceColor: true,
    ...dims,
    floorCm: 260,
    acmColor: '#1D4ED8',
    marqueeColor: '#FF6B00',
    hasMarquee: true,
    marqueeAdvCm: 45,
    frontMaterial: 'acrilico',
    frontColor: '#FFFFFF',
    sideColor: '#27272A',
    led: {
      mode: 'both',
      wattsPerModule: 1.5,
      colorKey: 'orange',
      colorHex: LED_COLOR_PRESETS.orange.hex,
      colorLabel: LED_COLOR_PRESETS.orange.label,
    },
    psuPreference: 'auto',
    floodlights: { enabled: true, mode: 'auto', manualQty: 3, watts: 30, tone: 'cold' },
    includeInstall: true,
    includeDesign: false,
  };
}

/** Cambia el tipo de trabajo aplicando las medidas sugeridas para ese tipo. */
export function withJobType(spec: SignSpec, jobType: JobType): SignSpec {
  return { ...spec, jobType, ...JOB_DEFAULT_DIMENSIONS[jobType] };
}

function num(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' ? value : parseFloat(String(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/**
 * Devuelve una copia con todos los valores dentro de rangos válidos.
 * Se aplica antes de calcular, de modo que el formulario puede estar
 * momentáneamente vacío o fuera de rango sin romper nada.
 */
export function normalizeSignSpec(spec: SignSpec): SignSpec {
  const text = (spec.text ?? '').trim().toUpperCase().slice(0, 20) || DEFAULT_TEXT;
  const manualQty = Math.round(num(spec.floodlights.manualQty, 3, 1, 8));
  return {
    ...spec,
    text,
    widthCm: num(spec.widthCm, 400, 30, 1200),
    heightCm: num(spec.heightCm, 120, 20, 500),
    depthCm: num(spec.depthCm, 7, 2, 20),
    floorCm: num(spec.floorCm, 260, 0, 600),
    marqueeAdvCm: num(spec.marqueeAdvCm, 45, 15, 150),
    led: { ...spec.led, wattsPerModule: num(spec.led.wattsPerModule, 1.5, 0.1, 10) },
    floodlights: {
      ...spec.floodlights,
      manualQty,
      watts: num(spec.floodlights.watts, 30, 5, 200),
    },
  };
}
