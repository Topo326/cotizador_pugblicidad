export interface PricingConfig {
  // Identidad / condiciones comerciales
  companyName: string;
  whatsapp: string;
  email: string;
  validityNote: string;

  // Materiales (USD)
  alucobondM2: number;
  acrilicoM2: number;
  aceroM2: number;
  pvcM2: number;
  fajaPerM: number;
  frameM2: number;
  neonPerM: number;

  // Electricidad (USD)
  ledUnit: number;
  floodlightUnit: number;
  psu5A: number;
  psu10A: number;
  psu20A: number;
  psu33A: number;

  // Mano de obra y margen
  cncM2: number;
  marginPercent: number;
  installFee: number;
  designFee: number;
  taxPercent: number;
}

export const DEFAULT_PRICING_CONFIG: PricingConfig = {
  companyName: 'Agencia Pugblicidad',
  whatsapp: '+58 412 000 0000',
  email: 'hola@agenciapugblicidad.com',
  validityNote:
    'Presupuesto válido por 7 días continuos. 50% anticipo para iniciar fabricación y 50% contra entrega.',

  alucobondM2: 48,
  acrilicoM2: 58,
  aceroM2: 78,
  pvcM2: 36,
  fajaPerM: 14,
  frameM2: 32,
  neonPerM: 18,

  ledUnit: 0.65,
  floodlightUnit: 18,
  psu5A: 15,
  psu10A: 24,
  psu20A: 36,
  psu33A: 50,

  cncM2: 38,
  marginPercent: 45,
  installFee: 110,
  designFee: 35,
  taxPercent: 0,
};

export type PricingConfigKey = keyof PricingConfig;

export const TEXT_CONFIG_KEYS: readonly PricingConfigKey[] = [
  'companyName',
  'whatsapp',
  'email',
  'validityNote',
];

/** Fusiona datos externos (p. ej. localStorage) con los valores por defecto. */
export function mergePricingConfig(partial: Partial<PricingConfig> | null | undefined): PricingConfig {
  const merged: PricingConfig = { ...DEFAULT_PRICING_CONFIG };
  if (!partial) return merged;
  for (const key of Object.keys(DEFAULT_PRICING_CONFIG) as PricingConfigKey[]) {
    const incoming = partial[key];
    if (incoming === undefined || incoming === null) continue;
    if (typeof DEFAULT_PRICING_CONFIG[key] === 'number') {
      const n = Number(incoming);
      if (Number.isFinite(n) && n >= 0) (merged[key] as number) = n;
    } else if (typeof incoming === 'string') {
      (merged[key] as string) = incoming;
    }
  }
  return merged;
}
