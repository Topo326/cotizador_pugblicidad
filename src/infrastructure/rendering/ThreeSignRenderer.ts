import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { SceneOptions, SignRenderer } from '../../application/ports';
import type { Quote } from '../../domain/model/Quote';
import type { SignSpec } from '../../domain/model/SignSpec';
import type { WallStyle } from '../../domain/model/types';
import { buildSign, disposeBuiltSign, type BuiltSign } from './SignModelBuilder';
import { createFloorTexture, createWallTexture } from './textures';

type BadgeId = 'width' | 'height' | 'floor' | 'depth' | 'marquee';

/** Adaptador de infraestructura: implementa el puerto SignRenderer con Three.js. */
export class ThreeSignRenderer implements SignRenderer {
  readonly element: HTMLDivElement;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 150);
  private readonly controls: OrbitControls;
  private readonly ambient = new THREE.AmbientLight(0xffffff, 0.3);
  private readonly hemi = new THREE.HemisphereLight(0xbcd4ff, 0x1e1e24, 0.3);
  private readonly sun = new THREE.DirectionalLight(0xffffff, 0.9);
  private readonly wall: THREE.Mesh;
  private readonly floor: THREE.Mesh;
  private readonly badges = new Map<BadgeId, HTMLDivElement>();
  private readonly overlay: HTMLDivElement;

  private built: BuiltSign | null = null;
  private spec: SignSpec | null = null;
  private lastKey = '';
  private wallStyle: WallStyle | null = null;
  private night: boolean | null = null;
  private options: SceneOptions = {
    exploded: false,
    autoRotate: false,
    showCotas: true,
    night: true,
    wallStyle: 'concrete',
  };
  private explodeProgress = 0;

  constructor() {
    this.element = document.createElement('div');
    this.element.className = 'viewport-surface';

    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.element.appendChild(this.renderer.domElement);

    this.overlay = document.createElement('div');
    this.overlay.className = 'cotas-overlay';
    (['width', 'height', 'floor', 'depth', 'marquee'] as BadgeId[]).forEach((id) => {
      const b = document.createElement('div');
      b.className = `cota-badge cota-${id}`;
      this.overlay.appendChild(b);
      this.badges.set(id, b);
    });
    this.element.appendChild(this.overlay);

    this.camera.position.set(2.4, 3.1, 6.2);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.minDistance = 1.2;
    this.controls.autoRotateSpeed = 1.6;

    this.scene.add(this.ambient, this.hemi);
    this.sun.position.set(6, 10, 8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 40;
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.sun);

    this.floor = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshStandardMaterial({ map: createFloorTexture(), roughness: 0.85, metalness: 0.08 }),
    );
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);

    this.wall = new THREE.Mesh(
      new THREE.BoxGeometry(16, 8, 0.3),
      new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0.04 }),
    );
    this.wall.position.set(0, 4, -0.15);
    this.wall.receiveShadow = true;
    this.scene.add(this.wall);

    new ResizeObserver(() => this.resize()).observe(this.element);
    this.loop();
  }

  // ---- Puerto SignRenderer ------------------------------------------------

  render(quote: Quote, options: SceneOptions): void {
    this.options = options;
    const spec = quote.spec;
    const key = JSON.stringify(spec) + String(options.night);
    if (key !== this.lastKey) {
      this.lastKey = key;
      this.rebuild(spec, options.night);
    }
    if (this.night !== options.night) this.applyEnvironment(options.night);
    if (this.wallStyle !== options.wallStyle) this.applyWallStyle(options.wallStyle);
    this.controls.autoRotate = options.autoRotate;
    this.overlay.style.display = options.showCotas ? '' : 'none';
    if (this.built) this.built.cotaLines.visible = options.showCotas;
  }

  resetCamera(): void {
    const spec = this.spec;
    if (!spec) return;
    const centerY = spec.floorCm / 100 + spec.heightCm / 200;
    const dist = Math.max(3.6, (spec.widthCm / 100) * 1.45, (spec.heightCm / 100) * 2.2);
    this.camera.position.set(dist * 0.42, centerY + 0.35, dist);
    this.controls.target.set(0, centerY, 0.15);
    this.controls.update();
  }

  capturePng(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  // ---- Interno --------------------------------------------------------------

  private rebuild(spec: SignSpec, night: boolean): void {
    const firstBuild = this.spec === null;
    if (this.built) disposeBuiltSign(this.built);
    this.spec = spec;
    this.built = buildSign(spec, night);
    this.scene.add(this.built.root);
    this.built.layers.forEach((l) => {
      l.group.position.z = l.baseZ + l.explodeZ * this.explodeProgress;
    });

    const wM = spec.widthCm / 100;
    const topM = spec.floorCm / 100 + spec.heightCm / 100;
    const sx = Math.max(1, (wM + 5) / 16);
    const sy = Math.max(1, (topM + 1.6) / 8);
    this.wall.scale.set(sx, sy, 1);
    this.wall.position.y = 4 * sy;
    const mat = this.wall.material as THREE.MeshStandardMaterial;
    if (mat.map) mat.map.repeat.set(4 * sx, 2 * sy);

    const d = Math.max(7, wM * 0.8, topM);
    const cam = this.sun.shadow.camera;
    cam.left = -d;
    cam.right = d;
    cam.top = d;
    cam.bottom = -d;
    cam.updateProjectionMatrix();

    const size = Math.max(wM, topM);
    this.controls.maxDistance = Math.max(18, size * 3);
    this.camera.far = Math.max(150, size * 8);
    this.camera.updateProjectionMatrix();
    this.applyFog(night);

    if (firstBuild) this.resetCamera();
    else this.controls.target.y = this.built.centerY;
  }

  private applyFog(night: boolean): void {
    const size = Math.max(
      (this.spec?.widthCm ?? 400) / 100,
      ((this.spec?.floorCm ?? 260) + (this.spec?.heightCm ?? 120)) / 100,
    );
    const color = night ? 0x0a0d14 : 0xdbe3ec;
    this.scene.fog = new THREE.Fog(color, 14 + size, 34 + size * 2);
  }

  private applyEnvironment(night: boolean): void {
    this.night = night;
    if (night) {
      this.scene.background = new THREE.Color(0x0a0d14);
      this.ambient.intensity = 0.22;
      this.hemi.intensity = 0.22;
      this.sun.intensity = 0.48;
      this.sun.color.setHex(0xbcd6ff);
    } else {
      this.scene.background = new THREE.Color(0xdbe3ec);
      this.ambient.intensity = 0.65;
      this.hemi.intensity = 0.7;
      this.sun.intensity = 1.45;
      this.sun.color.setHex(0xfffaf0);
    }
    this.applyFog(night);
  }

  private applyWallStyle(style: WallStyle): void {
    this.wallStyle = style;
    const mat = this.wall.material as THREE.MeshStandardMaterial;
    mat.map?.dispose();
    const tex = createWallTexture(style);
    tex.repeat.set(4 * this.wall.scale.x, 2 * this.wall.scale.y);
    mat.map = tex;
    mat.needsUpdate = true;
  }

  resize(): void {
    const w = this.element.clientWidth;
    const h = this.element.clientHeight;
    if (w < 10 || h < 10) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private updateBadges(): void {
    const built = this.built;
    const spec = this.spec;
    if (!built || !spec || !this.options.showCotas) return;
    const w = this.element.clientWidth;
    const h = this.element.clientHeight;

    const place = (id: BadgeId, anchor: THREE.Vector3 | null, text: string) => {
      const el = this.badges.get(id);
      if (!el) return;
      if (!anchor) {
        el.style.display = 'none';
        return;
      }
      const v = built.root.localToWorld(anchor.clone()).project(this.camera);
      if (v.z > 1) {
        el.style.display = 'none';
        return;
      }
      el.style.display = 'block';
      el.textContent = text;
      el.style.left = `${(v.x * 0.5 + 0.5) * w}px`;
      el.style.top = `${(-v.y * 0.5 + 0.5) * h}px`;
    };

    place('width', built.cotas.width, `Ancho: ${spec.widthCm} cm (${spec.widthCm * 10} mm)`);
    place('height', built.cotas.height, `Alto: ${spec.heightCm} cm`);
    place('floor', built.cotas.floor, `Piso: ${spec.floorCm} cm`);
    place('depth', built.cotas.depth, `Faja: ${spec.depthCm} cm`);
    place('marquee', built.cotas.marquee, `Alero: ${spec.marqueeAdvCm} cm`);
  }

  private loop = (): void => {
    requestAnimationFrame(this.loop);
    if (!this.element.isConnected || this.element.clientWidth < 10) return;
    if (this.renderer.domElement.width < 10) this.resize();

    const target = this.options.exploded ? 1 : 0;
    if (Math.abs(this.explodeProgress - target) > 0.001) {
      this.explodeProgress += (target - this.explodeProgress) * 0.1;
      this.built?.layers.forEach((l) => {
        l.group.position.z = l.baseZ + l.explodeZ * this.explodeProgress;
      });
    }

    const rgb = this.built?.rgbTargets ?? [];
    if (rgb.length > 0) {
      const c = new THREE.Color().setHSL((performance.now() * 0.00018) % 1, 0.95, 0.55);
      for (const t of rgb) {
        if (t instanceof THREE.Light) t.color.copy(c);
        else if (t instanceof THREE.MeshStandardMaterial) t.emissive.copy(c);
        else if (t instanceof THREE.MeshBasicMaterial) t.color.copy(c);
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.updateBadges();
  };
}
