import type { SignSpec } from './SignSpec';

export interface Geometry {
  areaM2: number;
  marqueeM2: number;
  /** Área total de material base (panel + alero). */
  totalAreaM2: number;
  /** Metros lineales de faja (o de tubo neón). */
  perimM: number;
}

export interface PsuSelection {
  label: string;
  /** Resumen corto, p. ej. "2× 20A". */
  short: string;
  /** Descripción completa, p. ej. "2× Fuente 12V 20A (240W)". */
  full: string;
  quantity: number;
  totalAmps: number;
  unitCost: number;
  totalCost: number;
}

export interface FloodlightPlan {
  enabled: boolean;
  quantity: number;
  wattsEach: number;
  totalWatts: number;
  toneLabel: string;
  totalCost: number;
}

export interface ElectricalPlan {
  hasLed: boolean;
  ledCount: number;
  totalWatts: number;
  ampsReal: number;
  ampsSafe: number;
  psu: PsuSelection | null;
  floodlights: FloodlightPlan;
}

export interface CostBreakdown {
  baseMaterial: number;
  faja: number;
  frame: number;
  cnc: number;
  led: number;
  psu: number;
  floodlights: number;
  /** led + psu + floodlights */
  electrical: number;
  install: number;
  design: number;
  direct: number;
  margin: number;
  suggestedPrice: number;
}

export interface CostLine {
  label: string;
  amount: number;
}

/** Resultado inmutable de cotizar una especificación. */
export interface Quote {
  /** Especificación normalizada usada para el cálculo. */
  spec: SignSpec;
  title: string;
  geometry: Geometry;
  electrical: ElectricalPlan;
  costs: CostBreakdown;
  lines: CostLine[];
}
