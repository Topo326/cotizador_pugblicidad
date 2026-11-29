import * as THREE from 'three';
import type { SignSpec } from '../../domain/model/SignSpec';
import { resolveFloodlightQuantity } from '../../domain/services/ElectricalCalculator';
import { buildGraphic, type Graphic, type GraphicPart } from './GraphicFactory';
import { getGlowTexture } from './textures';

export type RgbTarget = THREE.Light | THREE.Material;

export interface BuiltLayer {
  group: THREE.Group;
  baseZ: number;
  explodeZ: number;
}

export interface CotaAnchors {
  width: THREE.Vector3;
  height: THREE.Vector3;
  floor: THREE.Vector3 | null;
  depth: THREE.Vector3;
  marquee: THREE.Vector3 | null;
}

export interface BuiltSign {
  /** Grupo raíz: origen en el centro del letrero, z=0 en la superficie del muro. */
  root: THREE.Group;
  layers: BuiltLayer[];
  rgbTargets: RgbTarget[];
  cotaLines: THREE.Group;
  cotas: CotaAnchors;
  centerY: number;
}

interface Ctx {
  spec: SignSpec;
  night: boolean;
  wM: number;
  hM: number;
  dM: number;
  floorM: number;
  ledColor: THREE.Color;
  isRgb: boolean;
  hasLight: boolean;
  frontOn: boolean;
  haloOn: boolean;
  root: THREE.Group;
  layers: BuiltLayer[];
  rgb: RgbTarget[];
}

function luminance(color: THREE.Color): number {
  return 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
}

function addLayer(ctx: Ctx, baseZ: number, explodeZ: number, ...children: THREE.Object3D[]): THREE.Group {
  const group = new THREE.Group();
  children.forEach((c) => group.add(c));
  group.position.z = baseZ;
  ctx.root.add(group);
  ctx.layers.push({ group, baseZ, explodeZ });
  return group;
}

function shadowed<T extends THREE.Mesh>(mesh: T): T {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat));
  m.position.set(x, y, z);
  return m;
}

function extrudeParts(
  parts: GraphicPart[],
  depth: number,
  materialFor: (part: GraphicPart) => THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  for (const part of parts) {
    const geo = new THREE.ExtrudeGeometry(part.shapes, { depth, bevelEnabled: false, curveSegments: 4 });
    g.add(shadowed(new THREE.Mesh(geo, materialFor(part))));
  }
  return g;
}

function sideMaterial(ctx: Ctx): THREE.Material {
  return new THREE.MeshStandardMaterial({
    color: ctx.spec.sideColor,
    roughness: 0.55,
    metalness: 0.25,
  });
}

/** Material del frente de letras según el material elegido y la iluminación frontal. */
function frontMaterialFactory(ctx: Ctx): (part: GraphicPart) => THREE.Material {
  const { spec } = ctx;
  const lit = ctx.frontOn && ctx.hasLight;
  return (part) => {
    const color =
      spec.svg && !spec.svgForceColor && part.color ? part.color.clone() : new THREE.Color(spec.frontColor);
    let mat: THREE.MeshStandardMaterial;
    if (spec.frontMaterial === 'acero') {
      mat = new THREE.MeshStandardMaterial({ color, metalness: 0.95, roughness: 0.16 });
    } else if (spec.frontMaterial === 'alucobond') {
      mat = new THREE.MeshStandardMaterial({ color, metalness: 0.35, roughness: 0.45 });
    } else {
      mat = new THREE.MeshPhysicalMaterial({ color, metalness: 0, roughness: 0.18, clearcoat: 0.6 });
    }
    if (lit) {
      mat.emissive = ctx.ledColor.clone();
      mat.emissiveIntensity = ctx.night ? 0.72 : 0.14;
      if (ctx.isRgb) ctx.rgb.push(mat);
    }
    return mat;
  };
}

function ledModuleMaterial(ctx: Ctx): THREE.MeshStandardMaterial {
  const lit = ctx.hasLight;
  const mat = new THREE.MeshStandardMaterial({
    color: lit ? 0xffffff : 0x52525b,
    emissive: lit ? ctx.ledColor.clone() : new THREE.Color(0x000000),
    emissiveIntensity: lit ? (ctx.night ? 2.4 : 0.7) : 0,
    roughness: 0.3,
    metalness: 0.1,
  });
  if (lit && ctx.isRgb) ctx.rgb.push(mat);
  return mat;
}

function pointInRing(x: number, y: number, ring: THREE.Vector2[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i]!.x;
    const yi = ring[i]!.y;
    const xj = ring[j]!.x;
    const yj = ring[j]!.y;
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Coloca módulos LED únicamente dentro de la silueta de las letras o logo SVG
 * para que nunca sobresalgan en los espacios vacíos al estar montado.
 */
function createLedGridForGraphic(ctx: Ctx, graphic: Graphic): THREE.Object3D {
  const polygons: { outer: THREE.Vector2[]; holes: THREE.Vector2[][] }[] = [];
  for (const part of graphic.parts) {
    for (const shape of part.shapes) {
      polygons.push({
        outer: shape.getPoints(4),
        holes: shape.holes.map((h) => h.getPoints(4)),
      });
    }
  }

  const isInside = (x: number, y: number): boolean => {
    for (const poly of polygons) {
      if (!pointInRing(x, y, poly.outer)) continue;
      let inHole = false;
      for (const hole of poly.holes) {
        if (pointInRing(x, y, hole)) {
          inHole = true;
          break;
        }
      }
      if (!inHole) return true;
    }
    return false;
  };

  const stepX = Math.max(0.05, Math.min(0.14, graphic.width / 24));
  const stepY = Math.max(0.04, Math.min(0.11, graphic.height / 10));
  const positions: [number, number][] = [];

  for (let y = -graphic.height / 2 + stepY / 2; y <= graphic.height / 2; y += stepY) {
    for (let x = -graphic.width / 2 + stepX / 2; x <= graphic.width / 2; x += stepX) {
      if (isInside(x, y)) positions.push([x, y]);
    }
  }

  if (positions.length === 0) {
    return new THREE.Group();
  }

  const modW = Math.min(0.045, stepX * 0.65);
  const modH = Math.min(0.02, stepY * 0.55);
  const mat = ledModuleMaterial(ctx);
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(modW, modH, 0.01), mat, positions.length);
  const m = new THREE.Matrix4();
  positions.forEach(([x, y], idx) => {
    m.makeTranslation(x, y, 0.008);
    mesh.setMatrixAt(idx, m);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

/** Grilla rectangular completa para el interior de la Caja de Luz. */
function createLedGrid(ctx: Ctx, w: number, h: number): THREE.InstancedMesh {
  const cols = Math.max(3, Math.min(14, Math.round(w / 0.24)));
  const rows = Math.max(2, Math.min(6, Math.round(h / 0.2)));
  const mat = ledModuleMaterial(ctx);
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.055, 0.022, 0.012), mat, cols * rows);
  const m = new THREE.Matrix4();
  let i = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = cols === 1 ? 0 : -w / 2 + (w / (cols - 1)) * c;
      const y = rows === 1 ? 0 : -h / 2 + (h / (rows - 1)) * r;
      m.makeTranslation(x, y, 0.006);
      mesh.setMatrixAt(i++, m);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

function createGlow(ctx: Ctx, w: number, h: number, z = 0.004): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: getGlowTexture(),
    color: ctx.ledColor.clone(),
    transparent: true,
    opacity: ctx.night ? 0.55 : 0.1,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  if (ctx.isRgb) ctx.rgb.push(mat);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.3, h * 1.9), mat);
  mesh.position.z = z;
  return mesh;
}

function addSignLights(ctx: Ctx, span: number, z: number, intensity: number): void {
  const count = Math.max(2, Math.min(4, Math.ceil(span / 1.1)));
  for (let i = 0; i < count; i++) {
    const x = -span / 2 + (span / (count - 1)) * i;
    const light = new THREE.PointLight(ctx.ledColor.clone(), intensity, Math.max(3.5, span * 1.4), 1.6);
    light.position.set(x, 0, z);
    ctx.root.add(light);
    if (ctx.isRgb) ctx.rgb.push(light);
  }
}

function createMetallicFrame(w: number, h: number, depth: number): THREE.Group {
  const grp = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x71717a, metalness: 0.78, roughness: 0.35 });
  const bar = 0.032;
  grp.add(
    box(w, bar, depth, mat, 0, h / 2 - bar / 2, depth / 2),
    box(w, bar, depth, mat, 0, -h / 2 + bar / 2, depth / 2),
    box(bar, h, depth, mat, -w / 2 + bar / 2, 0, depth / 2),
    box(bar, h, depth, mat, w / 2 - bar / 2, 0, depth / 2),
  );
  const ribs = Math.max(2, Math.floor(w / 0.85));
  for (let i = 1; i < ribs; i++) {
    grp.add(box(bar * 0.8, h - bar * 2, depth * 0.85, mat, -w / 2 + (w / ribs) * i, 0, depth / 2));
  }
  grp.add(box(w - bar * 2, bar * 0.8, depth * 0.85, mat, 0, 0, depth / 2));
  return grp;
}

function createNeonTubes(graphic: Graphic, radius: number, mat: THREE.Material): THREE.Group {
  const grp = new THREE.Group();
  for (const part of graphic.parts) {
    for (const shape of part.shapes) {
      const loops = [shape.getPoints(4), ...shape.holes.map((h) => h.getPoints(4))];
      for (const pts of loops) {
        const clean: THREE.Vector3[] = [];
        for (const p of pts) {
          const last = clean[clean.length - 1];
          if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 0.004) clean.push(new THREE.Vector3(p.x, p.y, 0));
        }
        const first = clean[0];
        const last = clean[clean.length - 1];
        if (first && last && clean.length > 1 && first.distanceTo(last) < 0.004) clean.pop();
        if (clean.length < 4) continue;
        const curve = new THREE.CatmullRomCurve3(clean, true, 'centripetal');
        const geo = new THREE.TubeGeometry(curve, Math.min(clean.length * 2, 700), radius, 8, true);
        grp.add(new THREE.Mesh(geo, mat));
      }
    }
  }
  return grp;
}

// ---------------------------------------------------------------------------
// Tipos de trabajo
// ---------------------------------------------------------------------------

/** @returns z de la cara frontal del letrero (para ubicar cotas). */
function buildFachada(ctx: Ctx): number {
  const { spec, wM, hM, dM } = ctx;
  const frameD = 0.06;
  const panelT = 0.012;
  const zBase = frameD + panelT;

  addLayer(ctx, 0, 0.22, createMetallicFrame(wM, hM, frameD));

  const acmMat = new THREE.MeshStandardMaterial({ color: spec.acmColor, metalness: 0.55, roughness: 0.32 });
  const panelParts: THREE.Object3D[] = [box(wM, hM, panelT, acmMat, 0, 0, panelT / 2)];
  if (spec.hasMarquee) {
    const adv = spec.marqueeAdvCm / 100;
    const marqMat = new THREE.MeshStandardMaterial({ color: spec.marqueeColor, metalness: 0.5, roughness: 0.35 });
    panelParts.push(box(wM, 0.06, adv, marqMat, 0, -hM / 2 - 0.03, adv / 2));
  }
  addLayer(ctx, frameD, 0.5, ...panelParts);

  const g = buildGraphic(spec, wM * 0.86, hM * 0.52);
  const led: THREE.Object3D[] = [createLedGridForGraphic(ctx, g)];
  if (ctx.haloOn && ctx.hasLight) led.push(createGlow(ctx, g.width, g.height));
  addLayer(ctx, zBase, 0.85, ...led);

  addLayer(ctx, zBase, 1.15, extrudeParts(g.parts, dM, () => sideMaterial(ctx)));
  addLayer(ctx, zBase + dM, 1.5, extrudeParts(g.parts, 0.008, frontMaterialFactory(ctx)));

  if (ctx.frontOn && ctx.hasLight) addSignLights(ctx, wM * 0.8, zBase + dM + 0.3, ctx.night ? 5 : 1.2);
  if (ctx.haloOn && ctx.hasLight) addSignLights(ctx, g.width, zBase + 0.04, ctx.night ? 4 : 0.8);
  return zBase + dM + 0.008;
}

function buildCorporeos(ctx: Ctx): number {
  const { spec, wM, hM, dM } = ctx;
  const standoff = 0.025;
  const g = buildGraphic(spec, wM, hM);

  const led: THREE.Object3D[] = [createLedGridForGraphic(ctx, g)];
  if (ctx.haloOn && ctx.hasLight) led.push(createGlow(ctx, g.width, g.height, -0.02));
  addLayer(ctx, 0.026, 0.45, ...led);

  addLayer(ctx, standoff, 0.85, extrudeParts(g.parts, dM, () => sideMaterial(ctx)));
  addLayer(ctx, standoff + dM, 1.25, extrudeParts(g.parts, 0.008, frontMaterialFactory(ctx)));

  if (ctx.frontOn && ctx.hasLight) addSignLights(ctx, g.width, standoff + dM + 0.3, ctx.night ? 5 : 1.2);
  if (ctx.haloOn && ctx.hasLight) addSignLights(ctx, g.width, 0.06, ctx.night ? 4.5 : 0.9);
  return standoff + dM + 0.008;
}

function buildCajaLuz(ctx: Ctx): number {
  const { spec, wM, hM, dM } = ctx;
  const t = 0.03;
  const sideMat = sideMaterial(ctx);

  const body = new THREE.Group();
  body.add(
    box(wM, hM, 0.012, sideMat, 0, 0, 0.006),
    box(wM, t, dM, sideMat, 0, hM / 2 - t / 2, dM / 2),
    box(wM, t, dM, sideMat, 0, -hM / 2 + t / 2, dM / 2),
    box(t, hM - 2 * t, dM, sideMat, -wM / 2 + t / 2, 0, dM / 2),
    box(t, hM - 2 * t, dM, sideMat, wM / 2 - t / 2, 0, dM / 2),
  );
  addLayer(ctx, 0, 0.3, body);

  addLayer(ctx, 0.02, 0.65, createLedGrid(ctx, Math.max(0.2, wM - 0.2), Math.max(0.15, hM - 0.2)));

  const faceColor = new THREE.Color(0xf4f4f5);
  const faceMat = new THREE.MeshStandardMaterial({
    color: faceColor,
    emissive: ctx.hasLight ? ctx.ledColor.clone() : new THREE.Color(0x000000),
    emissiveIntensity: ctx.hasLight ? (ctx.night ? 0.85 : 0.18) : 0,
    transparent: true,
    opacity: 0.97,
    roughness: 0.35,
  });
  if (ctx.hasLight && ctx.isRgb) ctx.rgb.push(faceMat);
  addLayer(ctx, dM - 0.004, 1.0, box(wM - 2 * t, hM - 2 * t, 0.006, faceMat, 0, 0, 0.003));

  const g = buildGraphic(spec, (wM - 2 * t) * 0.84, (hM - 2 * t) * 0.6);
  const base = new THREE.Color(spec.frontColor);
  const graphicColor = luminance(base) > 0.75 ? new THREE.Color(0x15151a) : base;
  const gMat = new THREE.MeshStandardMaterial({ color: graphicColor, roughness: 0.5 });
  addLayer(ctx, dM + 0.002, 1.35, extrudeParts(g.parts, 0.006, () => gMat));

  if (ctx.hasLight) {
    addSignLights(ctx, wM * 0.8, dM * 0.6, ctx.night ? 3 : 0.6);
    addSignLights(ctx, wM * 0.7, dM + 0.35, ctx.night ? 2.6 : 0.5);
  }
  return dM + 0.008;
}

function buildNeon(ctx: Ctx): number {
  const { spec, wM, hM } = ctx;
  const plateT = 0.01;
  const plateMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f1218,
    transparent: true,
    opacity: 0.6,
    roughness: 0.15,
    metalness: 0.1,
  });
  const standoffMat = new THREE.MeshStandardMaterial({ color: 0xc0c4cc, metalness: 0.9, roughness: 0.25 });
  const plate: THREE.Object3D[] = [box(wM, hM, plateT, plateMat, 0, 0, plateT / 2)];
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const pin = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 12), standoffMat));
      pin.rotation.x = Math.PI / 2;
      pin.position.set(sx * (wM / 2 - 0.04), sy * (hM / 2 - 0.04), 0.0);
      plate.push(pin);
    }
  }
  addLayer(ctx, 0.03, 0.35, ...plate);

  const g = buildGraphic(spec, wM * 0.88, hM * 0.62);
  const tubeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: ctx.ledColor.clone(),
    emissiveIntensity: ctx.night ? 2.8 : 0.9,
    roughness: 0.25,
  });
  if (ctx.isRgb) ctx.rgb.push(tubeMat);
  addLayer(ctx, 0.056, 0.85, createNeonTubes(g, 0.009, tubeMat));
  addLayer(ctx, 0.05, 0.6, createGlow(ctx, g.width, g.height));

  addSignLights(ctx, g.width, 0.2, ctx.night ? 4 : 0.8);
  addSignLights(ctx, g.width, 0.08, ctx.night ? 3 : 0.6);
  return 0.08;
}

function createFloodlights(ctx: Ctx): THREE.Group {
  const grp = new THREE.Group();
  const qty = resolveFloodlightQuantity(ctx.spec);
  if (qty <= 0) return grp;

  const { wM, hM, night } = ctx;
  const armMat = new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.75, roughness: 0.35 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.65, roughness: 0.4 });
  const lightHex = ctx.spec.floodlights.tone === 'warm' ? 0xffd27d : 0xeef6ff;
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(lightHex),
    emissiveIntensity: night ? 3.2 : 0.8,
  });
  const beamMat = new THREE.MeshBasicMaterial({
    color: lightHex,
    transparent: true,
    opacity: night ? 0.09 : 0.015,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const armLen = 0.58;
  const topY = hM / 2 + 0.08;
  const watts = ctx.spec.floodlights.watts;
  const boost = watts >= 50 ? 1.35 : watts >= 30 ? 1 : 0.72;

  for (let i = 0; i < qty; i++) {
    const x = qty === 1 ? 0 : -wM * 0.4 + ((wM * 0.8) / (qty - 1)) * i;

    grp.add(box(0.07, 0.07, 0.03, armMat, x, topY, 0.015));

    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, armLen, 10), armMat);
    arm.rotation.x = Math.PI / 2 - 0.14;
    arm.position.set(x, topY + 0.04, armLen / 2);
    grp.add(arm);

    const head = new THREE.Group();
    head.position.set(x, topY + 0.07, armLen);
    head.rotation.x = 0.58;
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.01), lensMat);
    lens.position.set(0, -0.02, -0.028);
    head.add(box(0.2, 0.13, 0.055, headMat), lens);
    grp.add(head);

    const spot = new THREE.SpotLight(
      lightHex,
      (night ? 30 : 5) * boost,
      Math.max(4.5, hM * 3.5),
      Math.PI / 3.4,
      0.65,
      1.3,
    );
    spot.position.set(x, topY + 0.06, armLen + 0.05);
    const target = new THREE.Object3D();
    target.position.set(x, -hM * 0.12, 0.12);
    grp.add(target);
    spot.target = target;
    grp.add(spot);

    const coneH = Math.max(1.1, hM * 1.15);
    const coneR = Math.max(0.45, (wM / Math.max(2, qty)) * 0.58);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(coneR, coneH, 20, 1, true), beamMat);
    cone.position.set(x, topY - coneH * 0.44, armLen * 0.62);
    cone.rotation.x = -0.32;
    grp.add(cone);
  }
  return grp;
}

function createCotas(ctx: Ctx, zFront: number): { lines: THREE.Group; anchors: CotaAnchors } {
  const { spec, wM, hM, floorM } = ctx;
  const mat = new THREE.LineBasicMaterial({ color: 0xffa24d, depthTest: false, transparent: true });
  const lines = new THREE.Group();
  lines.renderOrder = 20;
  const seg = (a: THREE.Vector3, b: THREE.Vector3) => {
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), mat);
    l.renderOrder = 20;
    lines.add(l);
  };
  const tick = 0.04;
  const v = (x: number, y: number, z = zFront) => new THREE.Vector3(x, y, z);

  const hasMarquee = spec.jobType === 'fachada' && spec.hasMarquee;
  const wy = -hM / 2 - (hasMarquee ? 0.2 : 0.12);
  seg(v(-wM / 2, wy), v(wM / 2, wy));
  seg(v(-wM / 2, wy - tick), v(-wM / 2, wy + tick));
  seg(v(wM / 2, wy - tick), v(wM / 2, wy + tick));

  const hx = -wM / 2 - 0.14;
  seg(v(hx, -hM / 2), v(hx, hM / 2));
  seg(v(hx - tick, -hM / 2), v(hx + tick, -hM / 2));
  seg(v(hx - tick, hM / 2), v(hx + tick, hM / 2));

  const fx = wM / 2 + 0.14;
  if (floorM > 0.01) {
    seg(v(fx, -hM / 2), v(fx, -hM / 2 - floorM));
    seg(v(fx - tick, -hM / 2), v(fx + tick, -hM / 2));
    seg(v(fx - tick, -hM / 2 - floorM), v(fx + tick, -hM / 2 - floorM));
  }

  const anchors: CotaAnchors = {
    width: v(0, wy - 0.06),
    height: v(hx, 0),
    floor: floorM > 0.01 ? v(fx + 0.02, -hM / 2 - floorM / 2) : null,
    depth: v(wM / 2 + 0.05, hM / 2 + 0.1, zFront * 0.5),
    marquee: hasMarquee ? v(wM / 2 - 0.05, -hM / 2 - 0.1, 0.06 + spec.marqueeAdvCm / 100) : null,
  };
  return { lines, anchors };
}

export function buildSign(spec: SignSpec, night: boolean): BuiltSign {
  const wM = spec.widthCm / 100;
  const hM = spec.heightCm / 100;
  const dM = spec.depthCm / 100;
  const floorM = spec.floorCm / 100;
  const centerY = floorM + hM / 2;

  const root = new THREE.Group();
  root.position.y = centerY;

  const ctx: Ctx = {
    spec,
    night,
    wM,
    hM,
    dM,
    floorM,
    ledColor: new THREE.Color(spec.led.colorHex),
    isRgb: spec.led.colorKey === 'rgb',
    hasLight: spec.led.mode !== 'none' || spec.jobType === 'neon',
    frontOn: spec.led.mode === 'front' || spec.led.mode === 'both',
    haloOn: spec.led.mode === 'halo' || spec.led.mode === 'both',
    root,
    layers: [],
    rgb: [],
  };

  let zFront: number;
  switch (spec.jobType) {
    case 'corporeos':
      zFront = buildCorporeos(ctx);
      break;
    case 'cajaluz':
      zFront = buildCajaLuz(ctx);
      break;
    case 'neon':
      zFront = buildNeon(ctx);
      break;
    default:
      zFront = buildFachada(ctx);
  }

  root.add(createFloodlights(ctx));
  const { lines, anchors } = createCotas(ctx, zFront);
  root.add(lines);

  return { root, layers: ctx.layers, rgbTargets: ctx.rgb, cotaLines: lines, cotas: anchors, centerY };
}

export function disposeBuiltSign(built: BuiltSign): void {
  built.root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else if (mat) mat.dispose();
  });
  built.root.removeFromParent();
}
