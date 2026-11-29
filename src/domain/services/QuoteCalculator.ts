import { JOB_LABELS } from '../model/catalog';
import type { PricingConfig } from '../model/PricingConfig';
import type { CostBreakdown, CostLine, Quote } from '../model/Quote';
import { normalizeSignSpec, type SignSpec } from '../model/SignSpec';
import { calculateElectrical } from './ElectricalCalculator';
import { calculateGeometry } from './GeometryCalculator';

function frontUnitPrice(spec: SignSpec, config: PricingConfig): number {
  switch (spec.frontMaterial) {
    case 'alucobond':
      return config.alucobondM2;
    case 'acero':
      return config.aceroM2;
    default:
      return config.acrilicoM2;
  }
}

function quoteTitle(spec: SignSpec): string {
  const subject = spec.svg ? spec.svg.name.replace(/\.svg$/i, '') : spec.text;
  return `${JOB_LABELS[spec.jobType]} — ${subject}`;
}

/** Servicio de dominio puro: SignSpec + PricingConfig → Quote. Sin I/O. */
export function calculateQuote(rawSpec: SignSpec, config: PricingConfig): Quote {
  const spec = normalizeSignSpec(rawSpec);
  const geometry = calculateGeometry(spec);
  const electrical = calculateElectrical(spec, geometry, config);
  const { areaM2, marqueeM2, perimM } = geometry;
  const frontUnit = frontUnitPrice(spec, config);

  let baseMaterial = 0;
  let faja = 0;
  let frame = 0;
  let led = electrical.ledCount * config.ledUnit;
  const cnc = areaM2 * config.cncM2;

  switch (spec.jobType) {
    case 'fachada':
      baseMaterial = (areaM2 + marqueeM2) * config.alucobondM2 + areaM2 * 0.35 * frontUnit;
      faja = perimM * config.fajaPerM * (spec.depthCm / 7);
      frame = (areaM2 + marqueeM2 * 0.6) * config.frameM2;
      break;
    case 'corporeos':
      baseMaterial = areaM2 * (frontUnit + config.pvcM2 * 0.6);
      faja = perimM * config.fajaPerM * (spec.depthCm / 7);
      break;
    case 'cajaluz':
      baseMaterial = areaM2 * (config.acrilicoM2 + config.alucobondM2 * 0.5);
      faja = 2 * (spec.widthCm / 100 + spec.heightCm / 100) * config.fajaPerM * (spec.depthCm / 10);
      frame = areaM2 * config.frameM2;
      break;
    case 'neon':
      baseMaterial = areaM2 * config.acrilicoM2;
      faja = perimM * config.neonPerM;
      led = 0; // el LED ya está incluido en el precio por metro de neón
      break;
  }

  const psu = electrical.psu?.totalCost ?? 0;
  const floodlights = electrical.floodlights.totalCost;
  const electricalTotal = led + psu + floodlights;
  const install = spec.includeInstall ? config.installFee : 0;
  const design = spec.includeDesign ? config.designFee : 0;

  const direct = baseMaterial + faja + frame + cnc + electricalTotal + install + design;
  const margin = direct * (config.marginPercent / 100);

  const costs: CostBreakdown = {
    baseMaterial,
    faja,
    frame,
    cnc,
    led,
    psu,
    floodlights,
    electrical: electricalTotal,
    install,
    design,
    direct,
    margin,
    suggestedPrice: direct + margin,
  };

  const lines: CostLine[] = (
    [
      { label: 'Materiales base / Frente', amount: baseMaterial },
      { label: spec.jobType === 'neon' ? 'Tubo Neón Flex 12V' : 'Faja / Lateral 3D', amount: faja },
      { label: 'Bastidor metálico', amount: frame },
      { label: 'Corte CNC / Láser', amount: cnc },
      { label: 'Módulos LED 12V', amount: led },
      { label: 'Transformadores 12V', amount: psu },
      { label: 'Reflectores superiores', amount: floodlights },
      { label: 'Instalación en sitio', amount: install },
      { label: 'Diseño / Vectorizado', amount: design },
    ] satisfies CostLine[]
  ).filter((l) => l.amount > 0);

  return { spec, title: quoteTitle(spec), geometry, electrical, costs, lines };
}
