import './presentation/styles.css';

import type { JobType, LedColorKey, WallStyle } from './domain/model/types';
import { BuildQuoteDocument } from './application/use-cases/BuildQuoteDocument';
import { AddToCart, ClearCart, ListCart, RemoveFromCart } from './application/use-cases/cart';
import { LoadDraft, SaveDraft } from './application/use-cases/draft';
import {
  CalculateQuote,
  GetPricingConfig,
  ResetPricingConfig,
  UpdatePricingConfig,
} from './application/use-cases/pricing';
import { CopyQuoteToClipboard } from './application/use-cases/WhatsAppMessage';
import { BrowserClipboard } from './infrastructure/browser/BrowserClipboard';
import { ThreeSignRenderer } from './infrastructure/rendering/ThreeSignRenderer';
import {
  MemoryStorage,
  StorageCartRepository,
  StorageDraftRepository,
  StoragePricingConfigRepository,
  StorageQuoteSequence,
  type KeyValueStorage,
} from './infrastructure/storage/StorageRepositories';
import { AppStore, type AppState, type TabId } from './presentation/state/AppStore';
import { ClientView } from './presentation/views/ClientView';
import { CostsView } from './presentation/views/CostsView';
import { CotizadorView } from './presentation/views/CotizadorView';
import { PrintView } from './presentation/views/PrintView';
import { TallerView } from './presentation/views/TallerView';
import { ToastView } from './presentation/views/ToastView';
import { ViewportController } from './presentation/views/ViewportController';

function resolveStorage(): KeyValueStorage {
  try {
    const testKey = '__pug_test__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    return window.localStorage;
  } catch {
    return new MemoryStorage();
  }
}

function bootstrap(): void {
  // 1. Infraestructura
  const storage = resolveStorage();
  const configRepo = new StoragePricingConfigRepository(storage);
  const cartRepo = new StorageCartRepository(storage);
  const draftRepo = new StorageDraftRepository(storage);
  const sequence = new StorageQuoteSequence(storage);
  const clipboard = new BrowserClipboard();
  const signRenderer = new ThreeSignRenderer();

  // 2. Casos de uso (Aplicación)
  const store = new AppStore({
    getConfig: new GetPricingConfig(configRepo),
    updateConfig: new UpdatePricingConfig(configRepo),
    resetConfig: new ResetPricingConfig(configRepo),
    calculateQuote: new CalculateQuote(configRepo),
    listCart: new ListCart(cartRepo),
    addToCart: new AddToCart(cartRepo),
    removeFromCart: new RemoveFromCart(cartRepo),
    clearCart: new ClearCart(cartRepo),
    loadDraft: new LoadDraft(draftRepo),
    saveDraft: new SaveDraft(draftRepo),
    buildDocument: new BuildQuoteDocument(configRepo, sequence),
    copyToClipboard: new CopyQuoteToClipboard(clipboard),
  });

  // 3. Vistas (Presentación)
  const toastView = new ToastView(document.getElementById('toasts')!);
  const viewport = new ViewportController(signRenderer);
  const cotizadorView = new CotizadorView(store);
  const clientView = new ClientView();
  const tallerView = new TallerView();
  const costsView = new CostsView(store);
  const printView = new PrintView(document.getElementById('print-sheet')!);

  const brandName = document.getElementById('brand-name')!;
  const tabIds: readonly TabId[] = ['cotizador', 'cliente', 'taller', 'costos'];

  const renderAll = (state: AppState): void => {
    brandName.textContent = state.config.companyName || 'Agencia Pugblicidad';

    for (const id of tabIds) {
      document.getElementById(`tab-${id}`)?.classList.toggle('hidden', state.tab !== id);
      document.getElementById(`tab-btn-${id}`)?.classList.toggle('is-active', state.tab === id);
    }

    cotizadorView.render(state);
    clientView.render(state);
    tallerView.render(state);
    costsView.render(state);
    viewport.render(state);
  };

  store.onToast((msg, kind) => toastView.show(msg, kind));
  store.subscribe(renderAll);

  // 4. Delegación global de acciones [data-action]
  document.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-action]');
    if (!target) return;

    const action = target.dataset.action;
    const arg = target.dataset.arg ?? '';

    switch (action) {
      case 'tab':
        store.setTab(arg as TabId);
        break;
      case 'job':
        store.setJobType(arg as JobType);
        break;
      case 'clear-svg':
        cotizadorView.clearSvgInput();
        store.setSvg(null);
        break;
      case 'swatch': {
        const path = target.dataset.path;
        const value = target.dataset.value;
        if (path && value) {
          store.patchSpec((spec) => ({ ...spec, [path]: value }));
        }
        break;
      }
      case 'led-preset': {
        const key = target.dataset.key as Exclude<LedColorKey, 'custom'> | undefined;
        if (key) store.setLedPreset(key);
        break;
      }
      case 'exploded':
        store.patchScene({ exploded: arg === '1' });
        break;
      case 'toggle-rotate':
        store.patchScene({ autoRotate: !store.getState().scene.autoRotate });
        break;
      case 'toggle-cotas':
        store.patchScene({ showCotas: !store.getState().scene.showCotas });
        break;
      case 'toggle-night':
        store.patchScene({ night: !store.getState().scene.night });
        break;
      case 'reset-camera':
        viewport.resetCamera();
        break;
      case 'capture-png':
        viewport.downloadPng(store.getState().quote.spec.text);
        store.notify('Render 3D descargado en PNG listo para WhatsApp.', 'success');
        break;
      case 'wall':
        store.setWallStyle(arg as WallStyle);
        break;
      case 'toggle-client-price':
        store.toggleClientPrice();
        break;
      case 'add-cart':
        store.addCurrentToCart();
        break;
      case 'remove-cart': {
        const id = target.dataset.id;
        if (id) store.removeFromCart(id);
        break;
      }
      case 'clear-cart':
        store.clearCart();
        break;
      case 'copy-whatsapp':
        void store.copyWhatsApp();
        break;
      case 'print-pdf': {
        const doc = store.buildQuoteDocument(true);
        const preview = viewport.capturePng();
        printView.print(doc, preview);
        break;
      }
      case 'toggle-step':
        if (arg) store.toggleChecklistStep(arg);
        break;
      case 'reset-config':
        costsView.handleResetClick();
        break;
    }
  });

  // Render inicial
  renderAll(store.getState());
}

document.addEventListener('DOMContentLoaded', bootstrap);
