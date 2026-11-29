import { describe, expect, it } from 'vitest';
import { DEFAULT_PRICING_CONFIG } from '../src/domain/model/PricingConfig';
import { createDefaultSignSpec, normalizeSignSpec, withJobType } from '../src/domain/model/SignSpec';
import { calculateQuote } from '../src/domain/services/QuoteCalculator';

describe('Domain: QuoteCalculator', () => {
  it('calcula fachada ACM con marquesina, LEDs, fuente 12V y reflectores automáticos', () => {
    const spec = createDefaultSignSpec('fachada');
    const quote = calculateQuote(spec, DEFAULT_PRICING_CONFIG);

    // 400 x 120 cm = 4.8 m² + marquesina 400 x 45 cm = 1.8 m²
    expect(quote.geometry.areaM2).toBeCloseTo(4.8, 4);
    expect(quote.geometry.marqueeM2).toBeCloseTo(1.8, 4);
    expect(quote.geometry.totalAreaM2).toBeCloseTo(6.6, 4);

    // Reflectores auto: ceil(400 / 120) = 4
    expect(quote.electrical.floodlights.enabled).toBe(true);
    expect(quote.electrical.floodlights.quantity).toBe(4);
    expect(quote.electrical.floodlights.totalWatts).toBe(120);
    expect(quote.electrical.floodlights.totalCost).toBe(4 * DEFAULT_PRICING_CONFIG.floodlightUnit);

    // LEDs: ceil(4.8 * 28 * 1.35) = 182 módulos × 1.5W = 273W → 22.75A → +25% = 28.4375A → 1× 33A
    expect(quote.electrical.ledCount).toBe(182);
    expect(quote.electrical.totalWatts).toBeCloseTo(273, 4);
    expect(quote.electrical.ampsSafe).toBeCloseTo((273 / 12) * 1.25, 4);
    expect(quote.electrical.psu?.short).toBe('1× 33A');

    // Costo directo y margen 45%
    expect(quote.costs.margin).toBeCloseTo(quote.costs.direct * 0.45, 4);
    expect(quote.costs.suggestedPrice).toBeCloseTo(quote.costs.direct * 1.45, 4);
  });

  it('selecciona múltiples fuentes cuando supera 33A o cuando el usuario fija un modelo menor', () => {
    const base = createDefaultSignSpec('fachada');
    const fixed5A = calculateQuote({ ...base, psuPreference: '5A' }, DEFAULT_PRICING_CONFIG);
    // 28.44A / 5A = 6 fuentes de 5A
    expect(fixed5A.electrical.psu?.quantity).toBe(6);
    expect(fixed5A.electrical.psu?.short).toBe('6× 5A');
    expect(fixed5A.costs.psu).toBe(6 * DEFAULT_PRICING_CONFIG.psu5A);
  });

  it('omite fuente y LEDs cuando led.mode es none (en trabajos que no son neón)', () => {
    const spec = createDefaultSignSpec('corporeos');
    spec.led.mode = 'none';
    spec.floodlights.enabled = false;
    const quote = calculateQuote(spec, DEFAULT_PRICING_CONFIG);

    expect(quote.electrical.hasLed).toBe(false);
    expect(quote.electrical.ledCount).toBe(0);
    expect(quote.electrical.psu).toBeNull();
    expect(quote.costs.electrical).toBe(0);
    expect(quote.costs.frame).toBe(0);
  });

  it('cotiza Neón Flex con consumo 9.6W/m y costo LED incluido en neonPerM', () => {
    const spec = withJobType(createDefaultSignSpec(), 'neon');
    spec.led.mode = 'none'; // Neón siempre lleva alimentación 12V
    const quote = calculateQuote(spec, DEFAULT_PRICING_CONFIG);

    expect(quote.electrical.hasLed).toBe(true);
    expect(quote.electrical.totalWatts).toBeCloseTo(quote.geometry.perimM * 9.6, 4);
    expect(quote.costs.led).toBe(0);
    expect(quote.costs.faja).toBeCloseTo(quote.geometry.perimM * DEFAULT_PRICING_CONFIG.neonPerM, 4);
    expect(quote.electrical.psu).not.toBeNull();
  });

  it('usa el precio configurable de aceroM2 en vez de un multiplicador fijo', () => {
    const spec = createDefaultSignSpec('corporeos');
    spec.frontMaterial = 'acero';
    const customConfig = { ...DEFAULT_PRICING_CONFIG, aceroM2: 120 };
    const q1 = calculateQuote(spec, DEFAULT_PRICING_CONFIG);
    const q2 = calculateQuote(spec, customConfig);

    expect(q2.costs.baseMaterial).toBeGreaterThan(q1.costs.baseMaterial);
    expect(q2.costs.baseMaterial - q1.costs.baseMaterial).toBeCloseTo(
      q1.geometry.areaM2 * (120 - DEFAULT_PRICING_CONFIG.aceroM2),
      4,
    );
  });

  it('normaliza entradas vacías o fuera de rango sin producir NaN', () => {
    const dirty = {
      ...createDefaultSignSpec('cajaluz'),
      text: '   ',
      widthCm: -50,
      heightCm: Number.NaN,
      depthCm: 999,
      floorCm: -10,
    };
    const normalized = normalizeSignSpec(dirty);
    expect(normalized.text).toBe('PUGBLICIDAD');
    expect(normalized.widthCm).toBe(30);
    expect(normalized.heightCm).toBe(120);
    expect(normalized.depthCm).toBe(20);
    expect(normalized.floorCm).toBe(0);

    const quote = calculateQuote(dirty, DEFAULT_PRICING_CONFIG);
    expect(Number.isFinite(quote.costs.suggestedPrice)).toBe(true);
    expect(quote.costs.suggestedPrice).toBeGreaterThan(0);
  });
});
