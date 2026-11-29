import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { createDefaultSignSpec } from '../src/domain/model/SignSpec';
import { buildGraphic } from '../src/infrastructure/rendering/GraphicFactory';

describe('Infrastructure: GraphicFactory (3D shape generation)', () => {
  it('genera formas 2D centradas y escaladas para texto estándar', () => {
    const spec = createDefaultSignSpec('fachada');
    const g = buildGraphic(spec, 3.4, 0.6);

    expect(g.parts).toHaveLength(1);
    expect(g.parts[0]!.shapes.length).toBeGreaterThan(5);
    expect(g.width).toBeGreaterThan(0);
    expect(g.width).toBeLessThanOrEqual(3.401);
    expect(g.height).toBeGreaterThan(0);
    expect(g.height).toBeLessThanOrEqual(0.601);
  });

  it('sanea tildes y Ñ en español sin producir NaN ni perder glifos', () => {
    const spec = { ...createDefaultSignSpec('corporeos'), text: 'CAFÉ DISEÑO' };
    const g = buildGraphic(spec, 2.4, 0.6);

    expect(g.parts[0]!.shapes.length).toBeGreaterThan(5);
    expect(Number.isFinite(g.width)).toBe(true);
    expect(Number.isFinite(g.height)).toBe(true);
  });

  it('extruye paths de SVG conservando color, inversión Y y escalado al área', () => {
    const path = new THREE.ShapePath();
    path.color = new THREE.Color('#ff6b00');
    path.moveTo(10, 10);
    path.lineTo(90, 10);
    path.lineTo(90, 90);
    path.lineTo(10, 90);
    path.lineTo(10, 10);
    (path as unknown as { userData: { style: { fill: string } } }).userData = {
      style: { fill: '#ff6b00' },
    };

    const spy = vi.spyOn(SVGLoader.prototype, 'parse').mockReturnValueOnce({
      paths: [path],
      xml: {} as unknown as SVGSVGElement,
    });

    const spec = {
      ...createDefaultSignSpec('fachada'),
      svg: { name: 'logo.svg', content: '<svg></svg>' },
    };
    const g = buildGraphic(spec, 2, 1);
    spy.mockRestore();

    expect(g.parts).toHaveLength(1);
    expect(g.parts[0]!.shapes.length).toBe(1);
    expect(g.parts[0]!.color?.getHexString()).toBe('ff6b00');
    expect(g.width).toBeCloseTo(1, 2);
    expect(g.height).toBeCloseTo(1, 2);
  });

  it('cae a texto de respaldo si el SVG es inválido o está vacío', () => {
    const spec = {
      ...createDefaultSignSpec('fachada'),
      svg: { name: 'roto.svg', content: '<svg></svg>' },
    };
    const g = buildGraphic(spec, 3, 1);

    expect(g.parts[0]!.shapes.length).toBeGreaterThan(0);
    expect(Number.isFinite(g.width)).toBe(true);
  });
});
