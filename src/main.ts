import './presentation/styles.css';

import type {
  AdjuntoTipo,
  ComandaEstadoGeneral,
  RoleCode,
} from './domain/model/operations';
import type { SignSpec } from './domain/model/SignSpec';
import type { JobType, LedColorKey, WallStyle } from './domain/model/types';
import type {
  AuthPort,
  CatalogPort,
  MetricsPort,
  OperationsPort,
  PublicTrackingPort,
  TokenStorePort,
} from './application/ports/operations';
import { BuildQuoteDocument } from './application/use-cases/BuildQuoteDocument';
import { AddToCart, ClearCart, ListCart, RemoveFromCart } from './application/use-cases/cart';
import { LoadDraft, SaveDraft } from './application/use-cases/draft';
import {
  AddComandaAttachment,
  CreateCliente,
  CreateComanda,
  CreateEmpleado,
  CreateProyecto,
  GetComandaDetail,
  GetProgressMetrics,
  ListCatalog,
  ListComandas,
  ListSesiones,
  LoginUser,
  LogoutUser,
  LookupPublicComanda,
  RestoreSession,
  ReopenComandaEtapa,
  SetComandaModelo3d,
  SaveMaterial,
  ToggleChecklistItem,
  UpdateComandaEstado,
  UpdateEmpleado,
  VerifyStaffAccessCode,
} from './application/use-cases/operations';
import {
  CalculateQuote,
  GetPricingConfig,
  ResetPricingConfig,
  UpdatePricingConfig,
} from './application/use-cases/pricing';
import { CopyQuoteToClipboard } from './application/use-cases/WhatsAppMessage';
import { BrowserClipboard } from './infrastructure/browser/BrowserClipboard';
import { ApiClient, ApiError, resolveApiBaseUrl } from './infrastructure/http/ApiClient';
import { createHttpOperationsAdapters } from './infrastructure/http/HttpOperationsAdapters';
import { ThreeSignRenderer } from './infrastructure/rendering/ThreeSignRenderer';
import {
  StorageCartRepository,
  StorageDraftRepository,
  StoragePricingConfigRepository,
  StorageQuoteSequence,
  type KeyValueStorage,
} from './infrastructure/storage/StorageRepositories';
import logoUrl from './presentation/assets/pugblicidad-logo.webp';
import { AppStore, type AppState, type TabId } from './presentation/state/AppStore';
import {
  OperationsStore,
  parseSignSpecJson,
  type OperationsSubTab,
  type PageId,
  type PendingSignSpecPayload,
} from './presentation/state/OperationsStore';
import { ClientLookupView } from './presentation/views/ClientLookupView';
import { ClientView } from './presentation/views/ClientView';
import { ConfirmModalView } from './presentation/views/ConfirmModalView';
import { CookieConsentView } from './presentation/views/CookieConsentView';
import { CostsView } from './presentation/views/CostsView';
import { CotizadorView } from './presentation/views/CotizadorView';
import { ErrorView } from './presentation/views/ErrorView';
import { LandingView } from './presentation/views/LandingView';
import { LegalView } from './presentation/views/LegalView';
import { LoginView } from './presentation/views/LoginView';
import { NavbarController } from './presentation/views/NavbarController';
import { OperationsPanelView } from './presentation/views/OperationsPanelView';
import { PrintView } from './presentation/views/PrintView';
import { TallerView } from './presentation/views/TallerView';
import { ToastView } from './presentation/views/ToastView';
import { ViewportController } from './presentation/views/ViewportController';
import {
  clearOptionalStorage,
  hasPreferenceConsent,
  loadCookieConsent,
  saveCookieConsent,
  THEME_STORAGE_KEY,
  type SimpleStorage,
} from './shared/cookieConsent';
import { parseErrorCodeParam } from './shared/httpErrors';

type ThemeMode = 'light' | 'dark';

const MOON_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

const SUN_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>';

interface OperationsBundle {
  tokenStore: TokenStorePort;
  auth: AuthPort;
  publicTracking: PublicTrackingPort;
  operations: OperationsPort;
  catalog: CatalogPort;
  metrics: MetricsPort;
}

function createOfflineOperationsAdapters(): OperationsBundle {
  const unavailable = (): never => {
    throw new ApiError(
      503,
      'El servicio operativo no está conectado en este momento.',
      'OFFLINE',
    );
  };
  return {
    tokenStore: {
      getToken: () => null,
      setToken: () => undefined,
    },
    auth: {
      verifyStaffAccessCode: async () => unavailable(),
      login: async () => unavailable(),
      logout: async () => undefined,
      me: async () => unavailable(),
    },
    publicTracking: {
      lookupByCodigo: async () => unavailable(),
    },
    operations: {
      listComandas: async () => unavailable(),
      getComandaDetail: async () => unavailable(),
      createComanda: async () => unavailable(),
      updateComandaEstado: async () => unavailable(),
      toggleChecklistItem: async () => unavailable(),
      addAdjunto: async () => unavailable(),
      reopenEtapa: async () => unavailable(),
      setModelo3d: async () => unavailable(),
    },
    catalog: {
      listRoles: async () => unavailable(),
      listEmpleados: async () => unavailable(),
      createEmpleado: async () => unavailable(),
      updateEmpleado: async () => unavailable(),
      listSesiones: async () => unavailable(),
      listClientes: async () => unavailable(),
      createCliente: async () => unavailable(),
      listProyectos: async () => unavailable(),
      createProyecto: async () => unavailable(),
      listMateriales: async () => unavailable(),
      createMaterial: async () => unavailable(),
      updateMaterial: async () => unavailable(),
    },
    metrics: {
      getProgressMetrics: async () => unavailable(),
    },
  };
}

function resolveStorage(): KeyValueStorage & SimpleStorage {
  try {
    const testKey = '__pug_test__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    return window.localStorage;
  } catch {
    const fallback = new Map<string, string>();
    return {
      getItem: (key) => fallback.get(key) ?? null,
      setItem: (key, value) => {
        fallback.set(key, value);
      },
      removeItem: (key) => {
        fallback.delete(key);
      },
    };
  }
}

function loadTheme(storage: KeyValueStorage): ThemeMode {
  const saved = storage.getItem(THEME_STORAGE_KEY);
  return saved === 'dark' ? 'dark' : 'light';
}

function applyTheme(theme: ThemeMode, toggleBtn: HTMLElement | null): void {
  document.documentElement.dataset.theme = theme;
  const metaTheme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.content = theme === 'dark' ? '#0A0A0B' : '#FFFFFF';
  }
  if (toggleBtn) {
    toggleBtn.innerHTML = theme === 'dark' ? SUN_ICON : MOON_ICON;
    const label = theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro';
    toggleBtn.setAttribute('aria-label', label);
    toggleBtn.setAttribute('title', label);
  }
}

function buildPendingSignSpec(state: AppState): PendingSignSpecPayload {
  const { quote, spec, config, clientName } = state;
  const precioVenta = Math.round(quote.costs.suggestedPrice * 100) / 100;
  return {
    producto: quote.title,
    medida: `${spec.widthCm} × ${spec.heightCm} cm (faja ${spec.depthCm} cm)`,
    cantidad: 1,
    especificaciones: `LED ${spec.led.colorLabel} (${spec.led.mode}) · Frente ${spec.frontMaterial}${spec.includeInstall ? ' · Incluye instalación' : ''}`,
    especificacion3dJson: JSON.stringify(spec),
    margenPct: config.marginPercent,
    precioVentaUsd: precioVenta,
    clientName: clientName.trim(),
    notasInternas: `Cotización 3D importada: costo directo ref. $${quote.costs.direct.toFixed(2)} USD.`,
  };
}

function maskTallerCostsDom(): void {
  const elecPanel = document.getElementById('tv-elec');
  if (!elecPanel) return;
  const tiles = elecPanel.querySelectorAll<HTMLElement>('.elec-tile .muted');
  for (const el of tiles) {
    const txt = el.textContent ?? '';
    if (txt.includes('Costo:') || txt.includes('$')) {
      const cleaned = txt
        .replace(/Costo:\s*\$[0-9,]+(?:\.[0-9]+)?/gi, 'Según orden técnica')
        .replace(/\s*·\s*\$[0-9,]+(?:\.[0-9]+)?/g, '')
        .trim();
      el.textContent = cleaned || 'Incluido en orden';
    }
  }
}

async function bootstrap(): Promise<void> {
  const storage = resolveStorage();
  const logoImg = document.getElementById('brand-logo-img') as HTMLImageElement | null;
  if (logoImg) logoImg.src = logoUrl;

  let currentConsent = loadCookieConsent(storage);
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  let currentTheme: ThemeMode = hasPreferenceConsent(currentConsent) ? loadTheme(storage) : 'light';
  applyTheme(currentTheme, themeToggleBtn);

  // 1. Infraestructura del cotizador 3D (existente, intacta)
  const configRepo = new StoragePricingConfigRepository(storage);
  const cartRepo = new StorageCartRepository(storage);
  const draftRepo = new StorageDraftRepository(storage);
  const sequence = new StorageQuoteSequence(storage);
  const clipboard = new BrowserClipboard();
  const signRenderer = new ThreeSignRenderer();

  // 2. Detección de API real. Demo SOLO bajo VITE_ENABLE_DEMO === 'true' (import dinámico).
  const apiBaseUrl = resolveApiBaseUrl();
  const demoEnabled = import.meta.env.VITE_ENABLE_DEMO === 'true';

  let opsBundle: OperationsBundle;
  let backendMode: 'api' | 'demo' = 'api';
  let isDemoMode = false;
  let serviceAvailable = true;

  if (apiBaseUrl.length > 0) {
    // Backend remoto (ej. Render): evitar bloquear el arranque ante cold start.
    const httpBundle = createHttpOperationsAdapters(apiBaseUrl);
    opsBundle = httpBundle;
    backendMode = 'api';
    isDemoMode = false;
    serviceAvailable = true;
    void httpBundle.apiClient.probeHealth(20_000);
  } else {
    const probeClient = new ApiClient('');
    const apiOnline = await probeClient.probeHealth(1200);

    if (apiOnline) {
      opsBundle = createHttpOperationsAdapters('');
      backendMode = 'api';
      isDemoMode = false;
      serviceAvailable = true;
    } else if (demoEnabled) {
      const { createDemoOperationsAdapters } = await import('./infrastructure/demo/DemoOperationsAdapters');
      opsBundle = createDemoOperationsAdapters();
      backendMode = 'demo';
      isDemoMode = true;
      serviceAvailable = true;
    } else {
      opsBundle = createOfflineOperationsAdapters();
      backendMode = 'api';
      isDemoMode = false;
      serviceAvailable = false;
    }
  }

  // 3. Casos de uso y stores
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

  const opsStore = new OperationsStore(
    {
      verifyStaffAccessCode: new VerifyStaffAccessCode(opsBundle.auth),
      loginUser: new LoginUser(opsBundle.auth, opsBundle.tokenStore),
      logoutUser: new LogoutUser(opsBundle.auth, opsBundle.tokenStore),
      restoreSession: new RestoreSession(opsBundle.auth, opsBundle.tokenStore),
      lookupPublicComanda: new LookupPublicComanda(opsBundle.publicTracking),
      listComandas: new ListComandas(opsBundle.operations),
      getComandaDetail: new GetComandaDetail(opsBundle.operations),
      createComanda: new CreateComanda(opsBundle.operations),
      updateComandaEstado: new UpdateComandaEstado(opsBundle.operations),
      toggleChecklistItem: new ToggleChecklistItem(opsBundle.operations),
      addAdjunto: new AddComandaAttachment(opsBundle.operations),
      reopenEtapa: new ReopenComandaEtapa(opsBundle.operations),
      setModelo3d: new SetComandaModelo3d(opsBundle.operations),
      getProgressMetrics: new GetProgressMetrics(opsBundle.metrics),
      listCatalog: new ListCatalog(opsBundle.catalog),
      createEmpleado: new CreateEmpleado(opsBundle.catalog),
      updateEmpleado: new UpdateEmpleado(opsBundle.catalog),
      listSesiones: new ListSesiones(opsBundle.catalog),
      createCliente: new CreateCliente(opsBundle.catalog),
      createProyecto: new CreateProyecto(opsBundle.catalog),
      saveMaterial: new SaveMaterial(opsBundle.catalog),
    },
    backendMode,
    { isDemoMode, serviceAvailable },
  );

  // 4. Vistas existentes (NO reescritas) y vistas rediseñadas
  const toastView = new ToastView(document.getElementById('toasts')!);
  const viewport = new ViewportController(signRenderer);
  const cotizadorView = new CotizadorView(store);
  const clientView = new ClientView();
  const tallerView = new TallerView();
  const costsView = new CostsView(store);
  const printView = new PrintView(document.getElementById('print-sheet')!);

  const landingView = new LandingView(document.getElementById('tab-landing')!, apiBaseUrl);
  const lookupView = new ClientLookupView(document.getElementById('tab-consulta')!);
  const loginView = new LoginView(document.getElementById('tab-login')!);
  const opsView = new OperationsPanelView(
    document.getElementById('tab-operaciones')!,
    document.getElementById('admin-materials-panel')!,
  );

  const brandName = document.getElementById('brand-name')!;
  const mainNav = document.getElementById('main-nav')!;
  const confirmModal = new ConfirmModalView();
  const navbar = new NavbarController({
    header: document.getElementById('site-header')!,
    desktopNav: mainNav,
    menuToggle: document.getElementById('nav-menu-toggle')!,
    mobileDrawer: document.getElementById('mobile-nav-drawer')!,
  });
  const btnSendToComanda = document.getElementById('btn-send-to-comanda')!;
  const clientSection = document.getElementById('tab-cliente')!;
  const clientReadonlyBanner = document.getElementById('client-readonly-banner')!;
  const clientReadonlyCode = document.getElementById('client-readonly-code')!;
  const tallerSection = document.getElementById('tab-taller')!;
  const tallerBackBanner = document.getElementById('taller-back-banner')!;
  const tallerActiveCode = document.getElementById('taller-active-code')!;

  const navigateToLegal = (doc: 'privacidad' | 'terminos' | 'cookies'): void => {
    navbar.close();
    landingView.closeServiceModal();
    if (window.location.hash !== `#/${doc}`) {
      window.location.hash = `#/${doc}`;
    }
    opsStore.openLegal(doc);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };
  const navigateHome = (): void => {
    navbar.close();
    if (window.location.hash.startsWith('#/')) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
    opsStore.setPage('landing');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };
  const cookieConsentView = new CookieConsentView({
    onSave: (prefs) => {
      currentConsent = saveCookieConsent(storage, prefs);
      if (hasPreferenceConsent(currentConsent)) {
        storage.setItem(THEME_STORAGE_KEY, currentTheme);
      } else {
        clearOptionalStorage(storage);
      }
      toastView.show('Preferencias de cookies y términos guardadas.', 'success');
    },
    onOpenLegal: (doc) => {
      navigateToLegal(doc);
    },
  });
  const legalView = new LegalView(document.getElementById('tab-legal')!, {
    onSelectDoc: (doc) => navigateToLegal(doc),
    onGoHome: () => navigateHome(),
    onOpenCookieSettings: (opener) => cookieConsentView.openModal(currentConsent, opener ?? null),
  });
  const errorView = new ErrorView(document.getElementById('tab-error')!, {
    onGoHome: () => navigateHome(),
    onGoLogin: () => {
      if (window.location.hash.startsWith('#/')) {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
      }
      opsStore.setPage('login');
    },
    onGoConsulta: () => {
      if (window.location.hash.startsWith('#/')) {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
      }
      opsStore.setPage('consulta');
    },
    onRetry: () => {
      window.location.reload();
    },
  });

  const allPages: readonly PageId[] = [
    'landing',
    'consulta',
    'login',
    'operaciones',
    'cotizador',
    'cliente',
    'taller',
    'costos',
    'legal',
    'error',
  ];

  let savedDraftBeforePreview: {
    spec: SignSpec;
    clientName: string;
    showClientPrice: boolean;
  } | null = null;
  let hydratedTallerKey = '';
  let shouldResetTallerCamera = false;

  const saveDraftSnapshot = (): void => {
    if (savedDraftBeforePreview) return;
    const s = store.getState();
    savedDraftBeforePreview = {
      spec: s.spec,
      clientName: s.clientName,
      showClientPrice: s.showClientPrice,
    };
  };

  const restoreDraftSnapshot = (): void => {
    if (!savedDraftBeforePreview) return;
    const snap = savedDraftBeforePreview;
    savedDraftBeforePreview = null;
    store.patchSpec(() => snap.spec);
    store.setClientName(snap.clientName);
    if (store.getState().showClientPrice !== snap.showClientPrice) {
      store.toggleClientPrice();
    }
  };

  const renderAll = (): void => {
    let appState = store.getState();
    const opsState = opsStore.getState();

    brandName.textContent = 'Pugblicidad';
    navbar.render(opsState);

    for (const id of allPages) {
      document.getElementById(`tab-${id}`)?.classList.toggle('hidden', opsState.page !== id);
    }

    btnSendToComanda.classList.toggle('hidden', !opsState.user?.esAdmin);

    const isPublic3D = opsState.clientReadonlyMode && opsState.page === 'cliente';
    clientSection.classList.toggle('is-public-readonly', isPublic3D);
    clientReadonlyBanner.classList.toggle('hidden', !isPublic3D);
    if (isPublic3D && opsState.publicComanda) {
      clientReadonlyCode.textContent = `${opsState.publicComanda.codigoComanda} — ${opsState.publicComanda.proyectoNombre}`;
    }

    const hideTallerCosts = Boolean(opsState.user && !opsState.user.puedeVerCostos);
    tallerSection.classList.toggle('hide-costs', hideTallerCosts);
    const showTallerBack = Boolean(opsState.tallerActiveComanda && opsState.tallerReturnPage);
    tallerBackBanner.classList.toggle('hidden', !showTallerBack);
    if (showTallerBack && opsState.tallerActiveComanda) {
      const activeDetail = opsState.selectedComanda;
      tallerActiveCode.textContent = activeDetail
        ? `${activeDetail.codigoComanda} — ${activeDetail.proyectoNombre}`
        : `${opsState.tallerActiveComanda.codigoComanda} — ${opsState.tallerActiveComanda.resumen}`;
    }

    if (
      opsState.page === 'cotizador' ||
      opsState.page === 'cliente' ||
      opsState.page === 'taller' ||
      opsState.page === 'costos'
    ) {
      if (appState.tab !== opsState.page) {
        store.setTab(opsState.page as TabId);
        return;
      }
    }

    // Modo Taller 3D por comanda real: hidrata el visor con el modelo de la comanda seleccionada.
    if (opsState.page === 'taller') {
      const detail = opsState.selectedComanda;
      const key = detail ? `${detail.id}|${detail.especificacion3dJson ?? ''}` : 'none';
      if (key !== hydratedTallerKey) {
        hydratedTallerKey = key;
        const hydratedSpec = parseSignSpecJson(detail?.especificacion3dJson);
        if (detail && hydratedSpec) {
          saveDraftSnapshot();
          store.patchSpec(() => hydratedSpec);
          store.setClientName(detail.proyectoNombre);
          appState = store.getState();
          shouldResetTallerCamera = true;
        }
      }
    } else if (hydratedTallerKey !== '') {
      hydratedTallerKey = '';
      restoreDraftSnapshot();
      appState = store.getState();
    }
    const tallerDetail = opsState.selectedComanda;
    const tallerHasModel = Boolean(
      opsState.page === 'taller' && tallerDetail && parseSignSpecJson(tallerDetail.especificacion3dJson),
    );

    if (opsState.page === 'landing') {
      landingView.render(opsState);
    } else if (opsState.page === 'legal') {
      legalView.render(opsState.legalDoc);
    } else if (opsState.page === 'error') {
      errorView.render(opsState.errorPage?.status ?? 404, opsState.errorPage?.detail);
    } else if (opsState.page === 'consulta') {
      lookupView.render(opsState);
    } else if (opsState.page === 'login') {
      loginView.render(opsState);
    } else if (opsState.page === 'operaciones' || opsState.page === 'costos') {
      opsView.render(opsState);
    }

    cotizadorView.render(appState);
    clientView.render(appState);
    tallerView.render(appState, opsState, { hasModel: tallerHasModel });
    if (hideTallerCosts) {
      maskTallerCostsDom();
    }
    costsView.render(appState);

    if (opsState.page === 'cotizador' || opsState.page === 'cliente' || opsState.page === 'taller') {
      if (opsState.page === 'taller') {
        viewport.render(appState, {
          hasModel: tallerHasModel,
          message: tallerDetail
            ? 'Este proyecto no tiene modelo 3D asociado.'
            : 'Selecciona un proyecto para ver su modelo 3D.',
        });
        if (shouldResetTallerCamera && tallerHasModel) {
          shouldResetTallerCamera = false;
          viewport.resetCamera();
        }
      } else {
        viewport.render(appState);
      }
    }
  };

  store.onToast((msg, kind) => toastView.show(msg, kind));
  opsStore.onToast((msg, kind) => toastView.show(msg, kind));
  store.subscribe(() => renderAll());
  opsStore.subscribe(() => renderAll());

  // 5. Delegación global de clicks [data-action]
  document.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-action]');
    if (!target) return;

    const action = target.dataset.action;
    const arg = target.dataset.arg ?? '';

    switch (action) {
      case 'toggle-theme':
        currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
        if (hasPreferenceConsent(currentConsent)) {
          storage.setItem(THEME_STORAGE_KEY, currentTheme);
        }
        applyTheme(currentTheme, themeToggleBtn);
        break;
      case 'open-legal': {
        const doc = target.dataset.doc;
        if (doc === 'privacidad' || doc === 'terminos' || doc === 'cookies') {
          navigateToLegal(doc);
        }
        break;
      }
      case 'open-cookie-settings':
        cookieConsentView.openModal(currentConsent, target);
        break;
      case 'toggle-nav-menu':
        navbar.toggle();
        break;
      case 'contact-whatsapp': {
        const s = opsStore.getState();
        landingView.openWhatsApp(s.backendMode, s.serviceAvailable, target.dataset.service);
        break;
      }
      case 'open-service-modal':
        landingView.openServiceModal(target.dataset.slug ?? '');
        break;
      case 'close-service-modal':
        if (target.classList.contains('service-modal-backdrop') && event.target !== target) {
          break;
        }
        landingView.closeServiceModal();
        break;
      case 'carousel-prev':
        landingView.prevSlide();
        break;
      case 'carousel-next':
        landingView.nextSlide();
        break;
      case 'carousel-dot':
        landingView.goToSlide(Number(target.dataset.idx ?? 0));
        break;
      case 'toggle-services':
        landingView.toggleServices();
        break;
      case 'nav-page':
      case 'tab':
        navbar.close();
        landingView.closeServiceModal();
        if (window.location.hash.startsWith('#/')) {
          window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
        }
        if (arg === 'cotizador') {
          restoreDraftSnapshot();
        }
        opsStore.setPage(arg as PageId);
        break;
      case 'logout':
        navbar.close();
        restoreDraftSnapshot();
        void opsStore.logout();
        break;
      case 'quick-lookup':
        void opsStore.lookupComanda(arg);
        break;
      case 'open-public-3d': {
        const comanda = opsStore.getState().publicComanda;
        const spec = parseSignSpecJson(comanda?.especificacion3dJson);
        if (!comanda || !spec) {
          opsStore.notify('No se pudo cargar la vista previa 3D de esta orden.', 'error');
          break;
        }
        saveDraftSnapshot();
        store.patchSpec(() => spec);
        store.setClientName(comanda.proyectoNombre);
        if (store.getState().showClientPrice) {
          store.toggleClientPrice();
        }
        opsStore.enterPublic3D();
        break;
      }
      case 'exit-public-3d':
        opsStore.exitPublic3D();
        restoreDraftSnapshot();
        break;
      case 'toggle-pass':
        loginView.togglePasswordVisibility();
        break;
      case 'toggle-staff-code':
        loginView.toggleCodeVisibility();
        break;
      case 'lock-staff-gate':
        opsStore.lockStaffGate();
        break;
      case 'fill-login':
        loginView.setUsername(target.dataset.user ?? '');
        break;
      case 'ops-subtab':
        opsStore.setOpsSubTab(arg as OperationsSubTab);
        break;
      case 'ops-refresh':
        void opsStore.refreshOperationsData();
        break;
      case 'refresh-sesiones':
        void opsStore.loadSesiones();
        break;
      case 'ops-clear-filters':
        opsStore.setFilters({ estadoFilter: 'todas', searchQuery: '' });
        break;
      case 'toggle-op-creator':
        opsStore.setShowOperativeCreator(!opsStore.getState().showOperativeCreator);
        break;
      case 'select-comanda': {
        const id = Number(target.dataset.id);
        if (Number.isFinite(id) && id > 0) void opsStore.selectComanda(id);
        break;
      }
      case 'open-comanda-from-metrics': {
        const id = Number(target.dataset.id);
        opsStore.setOpsSubTab('comandas');
        if (Number.isFinite(id) && id > 0) void opsStore.selectComanda(id);
        break;
      }
      case 'open-taller-comanda': {
        const detail = opsStore.getState().selectedComanda;
        if (!detail) break;
        opsStore.enterTallerForComanda({
          id: detail.id,
          codigoComanda: detail.codigoComanda,
          resumen: detail.proyectoNombre,
        });
        break;
      }
      case 'toggle-etapa-detail': {
        const etapaId = Number(target.dataset.etapa);
        if (Number.isFinite(etapaId)) {
          tallerView.toggleDetail(etapaId);
          tallerView.render(store.getState(), opsStore.getState(), {
            hasModel: Boolean(
              parseSignSpecJson(opsStore.getState().selectedComanda?.especificacion3dJson),
            ),
          });
        }
        break;
      }
      case 'reopen-etapa': {
        const comandaId = Number(target.dataset.comanda);
        const etapaId = Number(target.dataset.etapa);
        const etapaNombre = target.dataset.etapaNombre ?? 'esta etapa';
        const rolNombre = target.dataset.rolNombre ?? 'el rol';
        if (!Number.isFinite(comandaId) || !Number.isFinite(etapaId)) break;
        void confirmModal.confirmAction({
          title: 'Devolver etapa al rol',
          message: `Etapa "${etapaNombre}" · Rol destino: ${rolNombre}`,
          inputLabel: 'Motivo (opcional)',
          inputPlaceholder: 'Indica qué debe ajustarse o déjalo vacío…',
          confirmText: 'Aceptar',
          cancelText: 'Cancelar',
          tone: 'accent',
          opener: target,
          onConfirm: async (motivo) => {
            await opsStore.reopenEtapa(comandaId, etapaId, motivo.trim() || undefined);
          },
        });
        break;
      }
      case 'attach-3d-from-quote': {
        const detail = opsStore.getState().selectedComanda;
        if (!detail) break;
        const specToAttach = savedDraftBeforePreview?.spec ?? store.getState().spec;
        void opsStore.setModelo3d(detail.id, JSON.stringify(specToAttach));
        break;
      }
      case 'exit-taller-origin':
        opsStore.exitTallerToOrigin();
        restoreDraftSnapshot();
        break;
      case 'open-client-admin-comanda': {
        const detail = opsStore.getState().selectedComanda;
        const spec = parseSignSpecJson(detail?.especificacion3dJson);
        if (!detail || !spec) {
          opsStore.notify('Esta comanda no tiene especificación 3D válida.', 'error');
          break;
        }
        store.patchSpec(() => spec);
        store.setClientName(detail.proyectoNombre);
        opsStore.setPage('cliente');
        break;
      }
      case 'load-quote-from-comanda': {
        const detail = opsStore.getState().selectedComanda;
        const spec = parseSignSpecJson(detail?.especificacion3dJson);
        if (!detail || !spec) {
          opsStore.notify('Esta comanda no tiene especificación 3D válida.', 'error');
          break;
        }
        savedDraftBeforePreview = null;
        store.patchSpec(() => spec);
        store.setClientName(detail.clienteNombre);
        opsStore.setPage('cotizador');
        opsStore.notify(`Diseño 3D de ${detail.codigoComanda} cargado en el Cotizador.`, 'success');
        break;
      }
      case 'send-to-comanda':
        opsStore.openCreateFromQuote(buildPendingSignSpec(store.getState()));
        break;
      case 'import-current-quote': {
        opsView.applyPendingSignSpec(buildPendingSignSpec(store.getState()));
        opsStore.notify('Diseño 3D y costos actuales importados al formulario.', 'success');
        opsView.render(opsStore.getState());
        break;
      }
      case 'add-draft-prod':
        opsView.addDraftProduct();
        opsView.render(opsStore.getState());
        break;
      case 'remove-draft-prod':
        opsView.removeDraftProduct(Number(target.dataset.idx ?? -1));
        opsView.render(opsStore.getState());
        break;
      case 'add-draft-etapa':
        opsView.addDraftEtapa();
        opsView.render(opsStore.getState());
        break;
      case 'remove-draft-etapa':
        opsView.removeDraftEtapa(Number(target.dataset.idx ?? -1));
        opsView.render(opsStore.getState());
        break;
      case 'add-draft-mat': {
        const defaultMatId = opsStore.getState().materiales.find((m) => m.activo)?.id;
        if (defaultMatId !== undefined) {
          opsView.addDraftMaterial(defaultMatId);
          opsView.render(opsStore.getState());
        }
        break;
      }
      case 'remove-draft-mat':
        opsView.removeDraftMaterial(Number(target.dataset.idx ?? -1));
        opsView.render(opsStore.getState());
        break;
      case 'add-draft-adj':
        opsView.addDraftAdjunto();
        opsView.render(opsStore.getState());
        break;
      case 'remove-draft-adj':
        opsView.removeDraftAdjunto(Number(target.dataset.idx ?? -1));
        opsView.render(opsStore.getState());
        break;
      case 'reset-creator-draft':
        opsView.resetCreatorDraft();
        opsStore.clearPendingSignSpec();
        opsView.render(opsStore.getState());
        break;
      case 'edit-material': {
        const id = Number(target.dataset.id);
        if (Number.isFinite(id) && id > 0) opsStore.setEditingMaterialId(id);
        break;
      }
      case 'cancel-material-edit':
        opsStore.setEditingMaterialId(null);
        break;
      case 'save-material': {
        const id = Number(target.dataset.id);
        if (!Number.isFinite(id) || id <= 0) break;
        const nombre = (document.getElementById(`em-nombre-${id}`) as HTMLInputElement | null)?.value.trim();
        const unidad = (document.getElementById(`em-unidad-${id}`) as HTMLInputElement | null)?.value.trim();
        const costo = Number((document.getElementById(`em-costo-${id}`) as HTMLInputElement | null)?.value ?? 0);
        const activo = (document.getElementById(`em-activo-${id}`) as HTMLSelectElement | null)?.value === '1';
        if (!nombre || !unidad) {
          opsStore.notify('Completa nombre y unidad.', 'error');
          break;
        }
        void opsStore.updateMaterial(id, {
          nombre,
          unidad,
          costoUnitarioActual: Math.max(0, costo),
          activo,
        });
        break;
      }
      case 'toggle-empleado-active': {
        const id = Number(target.dataset.id);
        const nextActive = target.dataset.active === '1';
        if (Number.isFinite(id) && id > 0) void opsStore.updateEmpleado(id, { activo: nextActive });
        break;
      }

      // Acciones existentes del Cotizador / Visor / Taller / Costos (intactas)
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
        if (opsStore.getState().clientReadonlyMode) break;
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
      case 'reset-config':
        costsView.handleResetClick();
        break;
    }
  });

  // 6. Delegación de formularios (submit)
  document.addEventListener('submit', (event) => {
    const form = event.target as HTMLFormElement | null;
    if (!form) return;

    switch (form.id) {
      case 'lookup-form': {
        event.preventDefault();
        const code = (document.getElementById('lookup-code-input') as HTMLInputElement | null)?.value ?? '';
        void opsStore.lookupComanda(code);
        break;
      }
      case 'staff-code-form': {
        event.preventDefault();
        const code = (document.getElementById('staff-access-code') as HTMLInputElement | null)?.value ?? '';
        void opsStore.verifyStaffCode(code);
        break;
      }
      case 'login-form': {
        event.preventDefault();
        const usuario = (document.getElementById('login-usuario') as HTMLInputElement | null)?.value ?? '';
        const password = (document.getElementById('login-password') as HTMLInputElement | null)?.value ?? '';
        void opsStore.login(usuario, password);
        break;
      }
      case 'add-adjunto-form': {
        event.preventDefault();
        const comandaId = Number(form.dataset.comandaId);
        const nombreArchivo = (document.getElementById('adj-nombre') as HTMLInputElement | null)?.value.trim() ?? '';
        const urlExterna = (document.getElementById('adj-url') as HTMLInputElement | null)?.value.trim() ?? '';
        const tipo = ((document.getElementById('adj-tipo') as HTMLSelectElement | null)?.value ?? 'diseno') as AdjuntoTipo;
        if (!Number.isFinite(comandaId) || comandaId <= 0 || !nombreArchivo || !urlExterna) return;
        void opsStore.addAdjunto(comandaId, { nombreArchivo, urlExterna, tipo });
        break;
      }
      case 'quick-cliente-form': {
        event.preventDefault();
        const nombre = (document.getElementById('qc-nombre') as HTMLInputElement | null)?.value.trim() ?? '';
        const documento = (document.getElementById('qc-documento') as HTMLInputElement | null)?.value.trim() || null;
        const telefono = (document.getElementById('qc-telefono') as HTMLInputElement | null)?.value.trim() || null;
        const email = (document.getElementById('qc-email') as HTMLInputElement | null)?.value.trim() || null;
        if (!nombre) return;
        void opsStore.createCliente({ nombre, documento, telefono, email });
        break;
      }
      case 'quick-proyecto-form': {
        event.preventDefault();
        const clienteId = Number((document.getElementById('qp-cliente') as HTMLSelectElement | null)?.value);
        const nombre = (document.getElementById('qp-nombre') as HTMLInputElement | null)?.value.trim() ?? '';
        const descripcion = (document.getElementById('qp-desc') as HTMLInputElement | null)?.value.trim() || null;
        if (!Number.isFinite(clienteId) || clienteId <= 0 || !nombre) return;
        void opsStore.createProyecto({ clienteId, nombre, descripcion });
        break;
      }
      case 'create-comanda-form': {
        event.preventDefault();
        const user = opsStore.getState().user;
        if (!user) return;
        const includeFinancials = user.esAdmin && user.puedeVerCostos;
        const payload = opsView.collectCreateComandaPayload(includeFinancials);
        if (!payload) {
          opsStore.notify('Selecciona un proyecto e ingresa al menos un producto.', 'error');
          return;
        }
        void opsStore.createComanda(payload).then((created) => {
          if (created) opsView.resetCreatorDraft();
        });
        break;
      }
      case 'create-material-form': {
        event.preventDefault();
        const nombre = (document.getElementById('nm-nombre') as HTMLInputElement | null)?.value.trim() ?? '';
        const unidad = (document.getElementById('nm-unidad') as HTMLInputElement | null)?.value.trim() ?? '';
        const costo = Number((document.getElementById('nm-costo') as HTMLInputElement | null)?.value ?? 0);
        if (!nombre || !unidad) return;
        void opsStore.createMaterial({
          nombre,
          unidad,
          costoUnitarioActual: Math.max(0, costo),
          activo: true,
        });
        break;
      }
      case 'create-empleado-form': {
        event.preventDefault();
        const nombre = (document.getElementById('ne-nombre') as HTMLInputElement | null)?.value.trim() ?? '';
        const usuario = (document.getElementById('ne-usuario') as HTMLInputElement | null)?.value.trim() ?? '';
        const password = (document.getElementById('ne-password') as HTMLInputElement | null)?.value ?? '';
        const rolCodigo = ((document.getElementById('ne-rol') as HTMLSelectElement | null)?.value ?? 'ayudante_auxiliar') as RoleCode;
        if (!nombre || !usuario || password.length < 6) return;
        void opsStore.createEmpleado({ nombre, usuario, password, rolCodigo, activo: true });
        break;
      }
    }
  });

  // 7. Delegación de filtros, checkboxes, estados y cambios dinámicos
  document.addEventListener('change', (event) => {
    const el = event.target as HTMLElement | null;
    if (!el) return;

    if (el.id === 'ops-filter-estado') {
      opsStore.setFilters({ estadoFilter: (el as HTMLSelectElement).value });
    } else if (el.dataset.actionChange === 'taller-select-comanda') {
      const id = Number((el as HTMLSelectElement).value);
      if (Number.isFinite(id) && id > 0) void opsStore.selectComanda(id);
    } else if (el.dataset.actionChange === 'toggle-check') {
      const comandaId = Number(el.dataset.comanda);
      const checkId = Number(el.dataset.check);
      const completado = (el as HTMLInputElement).checked;
      if (Number.isFinite(comandaId) && Number.isFinite(checkId)) {
        void opsStore.toggleChecklistItem(comandaId, checkId, completado);
      }
    } else if (el.dataset.actionChange === 'comanda-estado') {
      const comandaId = Number(el.dataset.id);
      const estadoGeneral = (el as HTMLSelectElement).value as ComandaEstadoGeneral;
      if (Number.isFinite(comandaId) && estadoGeneral) {
        void opsStore.updateComandaEstado(comandaId, estadoGeneral);
      }
    } else if (el.dataset.actionChange === 'empleado-role') {
      const id = Number(el.dataset.id);
      const rolCodigo = (el as HTMLSelectElement).value as RoleCode;
      if (Number.isFinite(id) && rolCodigo) void opsStore.updateEmpleado(id, { rolCodigo });
    } else if (el.id.startsWith('draft-mat-id-') || el.id.startsWith('draft-mat-qty-')) {
      opsView.syncCreatorFieldsFromDom();
      opsView.render(opsStore.getState());
    }
  });

  document.addEventListener('input', (event) => {
    const el = event.target as HTMLElement | null;
    if (!el) return;
    if (el.id === 'ops-search') {
      const val = (el as HTMLInputElement).value;
      const caret = (el as HTMLInputElement).selectionStart;
      opsStore.setFilters({ searchQuery: val });
      const next = document.getElementById('ops-search') as HTMLInputElement | null;
      if (next) {
        next.focus();
        if (caret !== null) next.setSelectionRange(caret, caret);
      }
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (confirmModal.isOpen()) return;
      if (cookieConsentView.isModalOpen()) {
        cookieConsentView.closeModal();
        return;
      }
      landingView.closeServiceModal();
      navbar.close();
    }
  });

  window.addEventListener('pagehide', () => landingView.stopAutoplay());

  const syncRouteFromLocation = (): void => {
    const params = new URLSearchParams(window.location.search);
    const errorParam = parseErrorCodeParam(params.get('error'));
    if (errorParam !== null) {
      opsStore.openError(errorParam);
      return;
    }

    const hash = window.location.hash.trim();
    if (!hash || hash === '#' || hash === '#/' || hash === '#/inicio') {
      if (opsStore.getState().page === 'legal' || opsStore.getState().page === 'error') {
        opsStore.setPage('landing');
      }
      return;
    }
    if (!hash.startsWith('#/')) {
      return;
    }

    const cleanRoute = hash.slice(2).replace(/\/+$/, '').toLowerCase();
    if (cleanRoute === 'privacidad' || cleanRoute === 'terminos' || cleanRoute === 'cookies') {
      opsStore.openLegal(cleanRoute);
      return;
    }
    if (cleanRoute.startsWith('error/')) {
      const code = parseErrorCodeParam(cleanRoute.slice('error/'.length));
      opsStore.openError(code ?? 404);
      return;
    }
    if (cleanRoute === 'error') {
      opsStore.openError(404);
      return;
    }
    opsStore.openError(404);
  };

  window.addEventListener('hashchange', syncRouteFromLocation);

  // Render inicial inmediato en Landing (o restaura sesión activa si existe)
  syncRouteFromLocation();
  renderAll();
  cookieConsentView.showBannerIfNeeded(currentConsent);
  if (serviceAvailable) {
    await opsStore.restoreSession();
  }

  // Deep-link opcional para consulta pública: ?codigo=...
  const params = new URLSearchParams(window.location.search);
  const queryCode = params.get('codigo');
  if (queryCode && !opsStore.getState().user && serviceAvailable) {
    opsStore.setPage('consulta');
    await opsStore.lookupComanda(queryCode);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  void bootstrap();
});
