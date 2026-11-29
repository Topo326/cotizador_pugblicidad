import type { JobType, LedColorKey, LedMode, PsuPreference } from './types';

export const JOB_LABELS: Record<JobType, string> = {
  fachada: 'Fachada Alucobond + Corpóreos 3D',
  corporeos: 'Letras Corpóreas 3D',
  cajaluz: 'Caja de Luz (Lightbox 3D)',
  neon: 'Letrero Neón Flex 3D',
};

export const JOB_SHORT_LABELS: Record<JobType, string> = {
  fachada: 'Fachada ACM',
  corporeos: 'Corpóreas 3D',
  cajaluz: 'Caja de Luz',
  neon: 'Neón Flex',
};

/** Medidas sugeridas (cm) al cambiar de tipo de trabajo. */
export const JOB_DEFAULT_DIMENSIONS: Record<
  JobType,
  { widthCm: number; heightCm: number; depthCm: number }
> = {
  fachada: { widthCm: 400, heightCm: 120, depthCm: 7 },
  corporeos: { widthCm: 240, heightCm: 60, depthCm: 6 },
  cajaluz: { widthCm: 220, heightCm: 80, depthCm: 12 },
  neon: { widthCm: 140, heightCm: 50, depthCm: 3 },
};

export const LED_MODE_LABELS: Record<LedMode, string> = {
  none: 'Sin luz',
  front: 'Frontal',
  halo: 'Retroiluminado (Halo)',
  both: 'Frontal + Halo',
};

export const LED_COLOR_PRESETS: Record<Exclude<LedColorKey, 'custom'>, { label: string; hex: string }> = {
  cold: { label: 'Blanco Frío', hex: '#dff6ff' },
  warm: { label: 'Blanco Cálido', hex: '#ffd27d' },
  orange: { label: 'Naranja Pug', hex: '#ff6b00' },
  blue: { label: 'Azul', hex: '#3b82f6' },
  red: { label: 'Rojo', hex: '#ef4444' },
  green: { label: 'Verde', hex: '#22c55e' },
  magenta: { label: 'Magenta', hex: '#ec4899' },
  rgb: { label: 'RGB Multicolor', hex: '#ff6b00' },
};

export interface PsuModel {
  key: Exclude<PsuPreference, 'auto'>;
  amps: number;
  watts: number;
  label: string;
}

/** Catálogo de fuentes 12V disponibles, ordenado de menor a mayor. */
export const PSU_CATALOG: readonly PsuModel[] = [
  { key: '5A', amps: 5, watts: 60, label: '12V 5A (60W)' },
  { key: '10A', amps: 10, watts: 120, label: '12V 10A (120W)' },
  { key: '20A', amps: 20, watts: 240, label: '12V 20A (240W)' },
  { key: '33A', amps: 33, watts: 400, label: '12V 33A (400W)' },
];

/** Margen de seguridad eléctrico sobre el consumo real. */
export const ELECTRICAL_SAFETY_FACTOR = 1.25;

/** Densidad de módulos LED por m² según el tipo de trabajo. */
export const LED_DENSITY_PER_M2: Record<Exclude<JobType, 'neon'>, number> = {
  fachada: 28,
  cajaluz: 42,
  corporeos: 48,
};

export const NEON_WATTS_PER_M = 9.6;
export const NEON_SEGMENTS_PER_M = 10;

export interface ProductionStep {
  id: string;
  title: string;
  description: string;
}

export const PRODUCTION_STEPS: readonly ProductionStep[] = [
  { id: 'vec', title: '1. Diseño / Vectorizado', description: 'Revisión de curvas, escala 1:1 y planos de corte.' },
  { id: 'cnc', title: '2. Corte CNC / Láser', description: 'Ranurado de Alucobond, corte de acrílico y bases PVC.' },
  { id: 'arm', title: '3. Armado / Faja 3D', description: 'Bastidor metálico, doblado de faja y sellado.' },
  { id: 'led', title: '4. Instalación LED 12V', description: 'Distribución de módulos, cableado y fuente 12V.' },
  { id: 'qc', title: '5. Control de Calidad', description: 'Prueba de encendido nocturno, limpieza y acabados.' },
  { id: 'ins', title: '6. Instalación en Sitio', description: 'Fijación con escuadras, nivelación y entrega.' },
];
