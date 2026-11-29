import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createDefaultSignSpec, withJobType } from '../src/domain/model/SignSpec';

vi.mock('../src/infrastructure/rendering/textures', () => ({
  getGlowTexture: () => new THREE.Texture(),
}));

import { buildSign, disposeBuiltSign } from '../src/infrastructure/rendering/SignModelBuilder';

describe('Infrastructure: SignModelBuilder (construcción 3D de los 4 tipos)', () => {
  it('construye Fachada ACM con 5 capas explodidas, marquesina, reflectores y cotas', () => {
    const spec = createDefaultSignSpec('fachada');
    const built = buildSign(spec, true);

    expect(built.layers).toHaveLength(5);
    expect(built.cotas.marquee).not.toBeNull();
    expect(built.cotas.floor).not.toBeNull();
    expect(built.root.children.length).toBeGreaterThan(5);

    disposeBuiltSign(built);
  });

  it('construye Corpóreas 3D, Caja de Luz y Neón Flex sin errores', () => {
    for (const type of ['corporeos', 'cajaluz', 'neon'] as const) {
      const spec = withJobType(createDefaultSignSpec(), type);
      spec.led.colorKey = 'rgb';
      const built = buildSign(spec, true);

      expect(built.layers.length).toBeGreaterThanOrEqual(3);
      expect(built.cotas.marquee).toBeNull();
      expect(built.rgbTargets.length).toBeGreaterThan(0);

      disposeBuiltSign(built);
    }
  });

  it('oculta cota de piso cuando floorCm es 0', () => {
    const spec = { ...createDefaultSignSpec('corporeos'), floorCm: 0 };
    const built = buildSign(spec, false);

    expect(built.cotas.floor).toBeNull();
    disposeBuiltSign(built);
  });
});
