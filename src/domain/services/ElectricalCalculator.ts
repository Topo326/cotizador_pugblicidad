import {
  ELECTRICAL_SAFETY_FACTOR,
  LED_DENSITY_PER_M2,
  NEON_SEGMENTS_PER_M,
  NEON_WATTS_PER_M,
  PSU_CATALOG,
} from '../model/catalog';
import type { PricingConfig } from '../model/PricingConfig';
import type { ElectricalPlan, Geometry, PsuSelection } from '../model/Quote';
import type { SignSpec } from '../model/SignSpec';

/** Cantidad de reflectores superiores según modo automático (1 cada 120 cm) o manual. */
export function resolveFloodlightQuantity(spec: SignSpec): number {
  if (!spec.floodlights.enabled) return 0;
  const auto = Math.max(1, Math.min(8, Math.ceil(spec.widthCm / 120)));
  if (spec.floodlights.mode === 'auto') return auto;
  return Math.max(1, Math.min(8, Math.round(spec.floodlights.manualQty) || auto));
}

function psuUnitCost(key: string, config: PricingConfig): number {
  switch (key) {
    case '5A':
      return config.psu5A;
    case '10A':
      return config.psu10A;
    case '20A':
      return config.psu20A;
    default:
      return config.psu33A;
  }
}

function selectPsu(spec: SignSpec, ampsSafe: number, config: PricingConfig): PsuSelection | null {
  if (ampsSafe <= 0) return null;

  const preferred = PSU_CATALOG.find((p) => p.key === spec.psuPreference);
  const model =
    preferred ?? PSU_CATALOG.find((p) => ampsSafe <= p.amps) ?? PSU_CATALOG[PSU_CATALOG.length - 1]!;

  const quantity = Math.max(1, Math.ceil(ampsSafe / model.amps));
  const unitCost = psuUnitCost(model.key, config);
  return {
    label: model.label,
    short: `${quantity}× ${model.key}`,
    full: `${quantity}× Fuente ${model.label}`,
    quantity,
    totalAmps: model.amps * quantity,
    unitCost,
    totalCost: quantity * unitCost,
  };
}

/** Plan eléctrico 12V (LEDs / neón + fuentes) y reflectores 110/220V. */
export function calculateElectrical(
  spec: SignSpec,
  geometry: Geometry,
  config: PricingConfig,
): ElectricalPlan {
  const isNeon = spec.jobType === 'neon';
  const hasLed = spec.led.mode !== 'none' || isNeon;

  let ledCount = 0;
  let totalWatts = 0;
  if (hasLed) {
    if (spec.jobType === 'neon') {
      ledCount = Math.ceil(geometry.perimM * NEON_SEGMENTS_PER_M);
      totalWatts = geometry.perimM * NEON_WATTS_PER_M;
    } else {
      const density = LED_DENSITY_PER_M2[spec.jobType];
      const doubleMult = spec.led.mode === 'both' ? 1.35 : 1;
      ledCount = Math.max(12, Math.ceil(geometry.areaM2 * density * doubleMult));
      totalWatts = ledCount * spec.led.wattsPerModule;
    }
  }

  const ampsReal = totalWatts / 12;
  const ampsSafe = ampsReal * ELECTRICAL_SAFETY_FACTOR;
  const psu = hasLed ? selectPsu(spec, ampsSafe, config) : null;

  const quantity = resolveFloodlightQuantity(spec);
  const floodlights = {
    enabled: quantity > 0,
    quantity,
    wattsEach: spec.floodlights.watts,
    totalWatts: quantity * spec.floodlights.watts,
    toneLabel: spec.floodlights.tone === 'warm' ? 'Cálido 3000K' : 'Frío 6500K',
    totalCost: quantity * config.floodlightUnit,
  };

  return { hasLed, ledCount, totalWatts, ampsReal, ampsSafe, psu, floodlights };
}
