import type { JobType } from '../../domain/model/types';
import type { ThreeSignRenderer } from '../../infrastructure/rendering/ThreeSignRenderer';
import type { AppState, TabId } from '../state/AppStore';

const MODE_LABELS: Record<Exclude<TabId, 'costos'>, string> = {
  cotizador: '3D WebGL',
  cliente: 'Vista Cliente 3D',
  taller: 'Modo Taller TV',
};

const EXPLODED_LEGENDS: Record<JobType, string> = {
  fachada:
    '<b class="accent">VISTA EXPLODIDA:</b> 1. Muro → 2. Bastidor metálico → 3. Alucobond / alero → 4. Módulos LED 12V → 5. Faja 3D → 6. Frente',
  corporeos:
    '<b class="accent">VISTA EXPLODIDA:</b> 1. Muro → 2. Módulos LED 12V + halo → 3. Faja corpórea 3D → 4. Frente acrílico / metal',
  cajaluz:
    '<b class="accent">VISTA EXPLODIDA:</b> 1. Muro → 2. Gabinete / bastidor → 3. Matriz LED 12V → 4. Difusor acrílico → 5. Gráfica frontal',
  neon:
    '<b class="accent">VISTA EXPLODIDA:</b> 1. Muro → 2. Base acrílica con separadores → 3. Halo luminoso → 4. Tubos Neón Flex 12V',
};

/** Controla el contenedor del visor 3D compartido entre pestañas y su barra flotante. */
export class ViewportController {
  private readonly shell: HTMLElement;
  private readonly modeTag: HTMLElement;
  private readonly btnMontada: HTMLElement;
  private readonly btnExplodida: HTMLElement;
  private readonly btnRotate: HTMLElement;
  private readonly btnCotas: HTMLElement;
  private readonly btnEnv: HTMLElement;
  private readonly legend: HTMLElement;
  private mountedTab: TabId | null = null;
  private lastJobType: JobType | null = null;
  private lastHasModel = true;
  private readonly emptyOverlay: HTMLElement;

  constructor(private readonly renderer: ThreeSignRenderer) {
    this.shell = document.getElementById('viewport-shell')!;
    const host = document.getElementById('viewport-host')!;
    host.appendChild(renderer.element);
    this.emptyOverlay = document.createElement('div');
    this.emptyOverlay.className = 'viewport-empty hidden';
    host.appendChild(this.emptyOverlay);

    this.modeTag = document.getElementById('viewport-mode-tag')!;
    this.btnMontada = document.getElementById('btn-montada')!;
    this.btnExplodida = document.getElementById('btn-explodida')!;
    this.btnRotate = document.getElementById('btn-rotate')!;
    this.btnCotas = document.getElementById('btn-cotas')!;
    this.btnEnv = document.getElementById('btn-env')!;
    this.legend = document.getElementById('exploded-legend')!;
  }

  render(
    state: AppState,
    view: { hasModel: boolean; message?: string } = { hasModel: true },
  ): void {
    this.mountForTab(state.tab);

    const wasHidden = !this.lastHasModel;
    this.lastHasModel = view.hasModel;
    this.emptyOverlay.classList.toggle('hidden', view.hasModel);
    this.renderer.element.style.display = view.hasModel ? '' : 'none';
    if (!view.hasModel) {
      const msg = document.createElement('p');
      msg.textContent = view.message ?? 'Este proyecto no tiene modelo 3D asociado.';
      this.emptyOverlay.replaceChildren(msg);
      return;
    }

    if (wasHidden) {
      requestAnimationFrame(() => this.renderer.resize());
    }

    this.renderer.render(state.quote, state.scene);

    if (this.lastJobType !== null && this.lastJobType !== state.spec.jobType) {
      this.renderer.resetCamera();
    }
    this.lastJobType = state.spec.jobType;

    this.btnMontada.classList.toggle('is-active', !state.scene.exploded);
    this.btnExplodida.classList.toggle('is-active', state.scene.exploded);
    this.legend.classList.toggle('hidden', !state.scene.exploded);
    this.legend.innerHTML = EXPLODED_LEGENDS[state.spec.jobType];

    this.btnRotate.classList.toggle('is-active', state.scene.autoRotate);
    this.btnCotas.classList.toggle('is-active', state.scene.showCotas);

    this.btnEnv.textContent = state.scene.night ? '☾ Noche' : '☀ Día';
    this.btnEnv.classList.toggle('is-night', state.scene.night);
    this.btnEnv.classList.toggle('is-day', !state.scene.night);
  }

  resetCamera(): void {
    this.renderer.resetCamera();
  }

  downloadPng(projectText: string): void {
    const dataUrl = this.renderer.capturePng();
    const safeName = (projectText || 'proyecto').toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `agencia_pugblicidad_3d_${safeName}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  capturePng(): string {
    return this.renderer.capturePng();
  }

  private mountForTab(tab: TabId): void {
    if (tab === 'costos' || this.mountedTab === tab) return;
    const slot = document.getElementById(`slot-${tab}`);
    if (!slot) return;
    slot.appendChild(this.shell);
    this.mountedTab = tab;
    this.modeTag.textContent = MODE_LABELS[tab];
    requestAnimationFrame(() => this.renderer.resize());
  }
}
