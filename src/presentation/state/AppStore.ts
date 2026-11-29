import { LED_COLOR_PRESETS } from '../../domain/model/catalog';
import type { PricingConfig, PricingConfigKey } from '../../domain/model/PricingConfig';
import type { Quote } from '../../domain/model/Quote';
import {
  createDefaultSignSpec,
  withJobType,
  type SignSpec,
  type SvgAsset,
} from '../../domain/model/SignSpec';
import type { JobType, LedColorKey, WallStyle } from '../../domain/model/types';
import type { QuoteDocument, QuoteItem } from '../../application/dto/QuoteDocument';
import type { SceneOptions } from '../../application/ports';
import type { BuildQuoteDocument } from '../../application/use-cases/BuildQuoteDocument';
import type { AddToCart, ClearCart, ListCart, RemoveFromCart } from '../../application/use-cases/cart';
import type { LoadDraft, SaveDraft } from '../../application/use-cases/draft';
import type {
  CalculateQuote,
  GetPricingConfig,
  ResetPricingConfig,
  UpdatePricingConfig,
} from '../../application/use-cases/pricing';
import type { CopyQuoteToClipboard } from '../../application/use-cases/WhatsAppMessage';

export type TabId = 'cotizador' | 'cliente' | 'taller' | 'costos';
export type ToastKind = 'success' | 'info' | 'error';

export interface AppState {
  tab: TabId;
  spec: SignSpec;
  quote: Quote;
  config: PricingConfig;
  cart: QuoteItem[];
  clientName: string;
  checklist: Record<string, boolean>;
  scene: SceneOptions;
  showClientPrice: boolean;
}

export interface AppUseCases {
  getConfig: GetPricingConfig;
  updateConfig: UpdatePricingConfig;
  resetConfig: ResetPricingConfig;
  calculateQuote: CalculateQuote;
  listCart: ListCart;
  addToCart: AddToCart;
  removeFromCart: RemoveFromCart;
  clearCart: ClearCart;
  loadDraft: LoadDraft;
  saveDraft: SaveDraft;
  buildDocument: BuildQuoteDocument;
  copyToClipboard: CopyQuoteToClipboard;
}

type Listener = (state: AppState) => void;
type ToastListener = (message: string, kind: ToastKind) => void;

/**
 * Estado reactivo de la capa de presentación.
 * Toda regla de negocio y persistencia se delega a los casos de uso inyectados.
 */
export class AppStore {
  private state: AppState;
  private readonly listeners = new Set<Listener>();
  private readonly toastListeners = new Set<ToastListener>();

  constructor(private readonly uc: AppUseCases) {
    const config = uc.getConfig.execute();
    const draft = uc.loadDraft.execute();
    const defaults = createDefaultSignSpec();
    const spec = draft?.spec
      ? {
          ...defaults,
          ...draft.spec,
          led: { ...defaults.led, ...(draft.spec.led ?? {}) },
          floodlights: { ...defaults.floodlights, ...(draft.spec.floodlights ?? {}) },
        }
      : defaults;
    const quote = uc.calculateQuote.execute(spec);
    const cart = uc.listCart.execute();

    this.state = {
      tab: 'cotizador',
      spec,
      quote,
      config,
      cart,
      clientName: draft?.clientName ?? '',
      checklist: draft?.checklist ?? {},
      scene: {
        exploded: false,
        autoRotate: false,
        showCotas: true,
        night: true,
        wallStyle: 'concrete',
      },
      showClientPrice: true,
    };
  }

  getState(): AppState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onToast(listener: ToastListener): () => void {
    this.toastListeners.add(listener);
    return () => this.toastListeners.delete(listener);
  }

  notify(message: string, kind: ToastKind = 'success'): void {
    this.toastListeners.forEach((fn) => fn(message, kind));
  }

  setTab(tab: TabId): void {
    if (this.state.tab === tab) return;
    this.commit({ tab });
  }

  setJobType(jobType: JobType): void {
    const spec = withJobType(this.state.spec, jobType);
    this.commitSpec(spec);
  }

  patchSpec(updater: (current: SignSpec) => SignSpec): void {
    this.commitSpec(updater(this.state.spec));
  }

  setLedPreset(key: Exclude<LedColorKey, 'custom'>): void {
    const preset = LED_COLOR_PRESETS[key];
    this.commitSpec({
      ...this.state.spec,
      led: {
        ...this.state.spec.led,
        colorKey: key,
        colorHex: preset.hex,
        colorLabel: preset.label,
      },
    });
  }

  setCustomLedColor(hex: string): void {
    this.commitSpec({
      ...this.state.spec,
      led: {
        ...this.state.spec.led,
        colorKey: 'custom',
        colorHex: hex,
        colorLabel: 'Personalizado',
      },
    });
  }

  setSvg(asset: SvgAsset | null): void {
    this.commitSpec({ ...this.state.spec, svg: asset });
    if (asset) this.notify(`SVG "${asset.name}" cargado y extruido en 3D.`, 'success');
    else this.notify('Vector SVG eliminado. Volviendo a texto 3D.', 'info');
  }

  setClientName(clientName: string): void {
    this.commit({ clientName });
    this.persistDraft();
  }

  toggleChecklistStep(stepId: string): void {
    const checklist = { ...this.state.checklist, [stepId]: !this.state.checklist[stepId] };
    this.commit({ checklist });
    this.persistDraft();
  }

  patchScene(patch: Partial<SceneOptions>): void {
    this.commit({ scene: { ...this.state.scene, ...patch } });
  }

  setWallStyle(wallStyle: WallStyle): void {
    this.patchScene({ wallStyle });
  }

  toggleClientPrice(): void {
    this.commit({ showClientPrice: !this.state.showClientPrice });
  }

  addCurrentToCart(): void {
    const cart = this.uc.addToCart.execute(this.state.quote);
    this.commit({ cart });
    this.notify(`"${this.state.quote.title}" agregado a la cesta.`, 'success');
  }

  removeFromCart(id: string): void {
    const cart = this.uc.removeFromCart.execute(id);
    this.commit({ cart });
  }

  clearCart(): void {
    const cart = this.uc.clearCart.execute();
    this.commit({ cart });
    this.notify('Cesta vaciada.', 'info');
  }

  updateConfig(key: PricingConfigKey, value: string | number): void {
    const config = this.uc.updateConfig.execute(key, value);
    const quote = this.uc.calculateQuote.execute(this.state.spec);
    this.commit({ config, quote });
  }

  resetConfig(): void {
    const config = this.uc.resetConfig.execute();
    const quote = this.uc.calculateQuote.execute(this.state.spec);
    this.commit({ config, quote });
    this.notify('Valores por defecto restaurados.', 'info');
  }

  buildQuoteDocument(assignNumber: boolean): QuoteDocument {
    const items: QuoteItem[] =
      this.state.cart.length > 0
        ? this.state.cart
        : [{ id: 'current', quote: this.state.quote }];
    return this.uc.buildDocument.execute({
      items,
      clientName: this.state.clientName,
      assignNumber,
    });
  }

  async copyWhatsApp(): Promise<void> {
    const doc = this.buildQuoteDocument(false);
    const ok = await this.uc.copyToClipboard.execute(doc);
    this.notify(
      ok ? 'Presupuesto copiado listo para pegar en WhatsApp.' : 'No se pudo copiar al portapapeles.',
      ok ? 'success' : 'error',
    );
  }

  private commitSpec(spec: SignSpec): void {
    const quote = this.uc.calculateQuote.execute(spec);
    this.commit({ spec, quote });
    this.persistDraft();
  }

  private persistDraft(): void {
    this.uc.saveDraft.execute({
      spec: this.state.spec,
      clientName: this.state.clientName,
      checklist: this.state.checklist,
    });
  }

  private commit(patch: Partial<AppState>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn(this.state));
  }
}
