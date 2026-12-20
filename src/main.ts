import './presentation/styles.css';

import type {
  AttachmentType,
  ComandaTipoTrabajo,
  ItemStatus,
  RoleCode,
} from './domain/model/operations';
import type { JobType, LedColorKey, WallStyle } from './domain/model/types';
import { BuildQuoteDocument } from './application/use-cases/BuildQuoteDocument';
import { AddToCart, ClearCart, ListCart, RemoveFromCart } from './application/use-cases/cart';
import { LoadDraft, SaveDraft } from './application/use-cases/draft';
import {
  AddComandaAttachment,
  CreateCliente,
  CreateComanda,
  CreateProyecto,
  GetComandaDetail,
  GetProgressMetrics,
  ListCatalog,
  ListComandaAudit,
  ListComandas,
  LoginUser,
  LogoutUser,
  LookupPublicComanda,
  RestoreSession,
  SaveMaterial,
  SaveTrabajador,
  UpdateComandaItemStatus,
} from './application/use-cases/operations';
import {
  CalculateQuote,
  GetPricingConfig,
  ResetPricingConfig,
  UpdatePricingConfig,
} from './application/use-cases/pricing';
import { CopyQuoteToClipboard } from './application/use-cases/WhatsAppMessage';
import { BrowserClipboard } from './infrastructure/browser/BrowserClipboard';
import { createDemoOperationsAdapters } from './infrastructure/demo/DemoOperationsAdapters';
import { ApiClient } from './infrastructure/http/ApiClient';
import { createHttpOperationsAdapters } from './infrastructure/http/HttpOperationsAdapters';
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
import {
  OperationsStore,
  parseSignSpecJson,
  type OperationsSubTab,
  type PageId,
  type QuotePrefillPayload,
} from './presentation/state/OperationsStore';
import { ClientLookupView } from './presentation/views/ClientLookupView';
import { ClientView } from './presentation/views/ClientView';
import { CostsView } from './presentation/views/CostsView';
import { CotizadorView } from './presentation/views/CotizadorView';
import { LandingView } from './presentation/views/LandingView';
import { LoginView } from './presentation/views/LoginView';
import { OperationsPanelView } from './presentation/views/OperationsPanelView';
import { PrintView } from './presentation/views/PrintView';
import { TallerView } from './presentation/views/TallerView';
import { ToastView } from './presentation/views/ToastView';
import { ViewportController } from './presentation/views/ViewportController';
import type { SignSpec } from './domain/model/SignSpec';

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

function buildQuotePrefill(state: AppState): QuotePrefillPayload {
  const { quote, spec, config, clientName } = state;
  const tipoMap: Record<JobType, ComandaTipoTrabajo> = {
    fachada: 'fachada',
    corporeos: 'corporeos',
    cajaluz: 'cajaluz',
    neon: 'neon',
  };
  const subtotalDirecto = Math.round(quote.costs.direct * 100) / 100;
  const precioVenta = Math.round(quote.costs.suggestedPrice * 100) / 100;
  return {
    titulo: quote.title,
    tipoTrabajo: tipoMap[spec.jobType] ?? 'fachada',
    clientName: clientName.trim(),
    especificacion3dJson: JSON.stringify(spec),
    costoDirectoUsd: subtotalDirecto,
    margenPct: config.marginPercent,
    precioVentaUsd: precioVenta,
    resumenPublico: `${quote.title} (${spec.widthCm}×${spec.heightCm} cm, faja ${spec.depthCm} cm, LED ${spec.led.colorLabel}).`,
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
  // 1. Infraestructura del cotizador 3D (existente, intacta)
  const storage = resolveStorage();
  const configRepo = new StoragePricingConfigRepository(storage);
  const cartRepo = new StorageCartRepository(storage);
  const draftRepo = new StorageDraftRepository(storage);
  const sequence = new StorageQuoteSequence(storage);
  const clipboard = new BrowserClipboard();
  const signRenderer = new ThreeSignRenderer();

  // 2. Detección automática API SQLite vs Modo Demo estático (GitHub Pages)
  const probeClient = new ApiClient('');
  const apiOnline = await probeClient.probeHealth(1200);
  const opsBundle = apiOnline ? createHttpOperationsAdapters('') : createDemoOperationsAdapters();
  const backendMode = apiOnline ? 'api' : 'demo';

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
      loginUser: new LoginUser(opsBundle.auth, opsBundle.tokenStore),
      logoutUser: new LogoutUser(opsBundle.auth, opsBundle.tokenStore),
      restoreSession: new RestoreSession(opsBundle.auth, opsBundle.tokenStore),
      lookupPublicComanda: new LookupPublicComanda(opsBundle.publicTracking),
      listComandas: new ListComandas(opsBundle.operations),
      getComandaDetail: new GetComandaDetail(opsBundle.operations),
      createComanda: new CreateComanda(opsBundle.operations),
      updateItemStatus: new UpdateComandaItemStatus(opsBundle.operations),
      addAdjunto: new AddComandaAttachment(opsBundle.operations),
      listAuditoria: new ListComandaAudit(opsBundle.operations),
      getProgressMetrics: new GetProgressMetrics(opsBundle.metrics),
      listCatalog: new ListCatalog(opsBundle.catalog),
      createCliente: new CreateCliente(opsBundle.catalog),
      createProyecto: new CreateProyecto(opsBundle.catalog),
      saveMaterial: new SaveMaterial(opsBundle.catalog),
      saveTrabajador: new SaveTrabajador(opsBundle.catalog),
    },
    backendMode,
  );

  // 4. Vistas existentes (NO reescritas) y nuevas vistas
  const toastView = new ToastView(document.getElementById('toasts')!);
  const viewport = new ViewportController(signRenderer);
  const cotizadorView = new CotizadorView(store);
  const clientView = new ClientView();
  const tallerView = new TallerView();
  const costsView = new CostsView(store);
  const printView = new PrintView(document.getElementById('print-sheet')!);

  const landingView = new LandingView(document.getElementById('tab-landing')!);
  const lookupView = new ClientLookupView(document.getElementById('tab-consulta')!);
  const loginView = new LoginView(document.getElementById('tab-login')!);
  const opsView = new OperationsPanelView(
    document.getElementById('tab-operaciones')!,
    document.getElementById('admin-materials-panel')!,
  );

  const brandName = document.getElementById('brand-name')!;
  const brandPill = document.getElementById('brand-pill')!;
  const modeBadge = document.getElementById('backend-mode-badge')!;
  const mainNav = document.getElementById('main-nav')!;
  const btnSendToComanda = document.getElementById('btn-send-to-comanda')!;
  const clientSection = document.getElementById('tab-cliente')!;
  const clientReadonlyBanner = document.getElementById('client-readonly-banner')!;
  const clientReadonlyCode = document.getElementById('client-readonly-code')!;
  const tallerSection = document.getElementById('tab-taller')!;
  const tallerBackBanner = document.getElementById('taller-back-banner')!;
  const tallerActiveCode = document.getElementById('taller-active-code')!;

  const allPages: readonly PageId[] = [
    'landing',
    'consulta',
    'login',
    'operaciones',
    'cotizador',
    'cliente',
    'taller',
    'costos',
  ];

  let savedDraftBeforePreview: { spec: SignSpec; clientName: string; showClientPrice: boolean } | null = null;
  let lastNavSignature = '';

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

  const renderDynamicNav = (opsState: ReturnType<OperationsStore['getState']>): void => {
    const { user, page } = opsState;
    const sig = `${user ? `${user.id}:${user.esAdmin ? 'admin' : user.rolNombre}` : 'public'}|${page}`;
    if (sig === lastNavSignature) return;
    lastNavSignature = sig;

    if (!user) {
      mainNav.innerHTML = `
        <button type="button" id="tab-btn-landing" data-action="nav-page" data-arg="landing" class="tab-btn ${page === 'landing' ? 'is-active' : ''}">Inicio</button>
        <button type="button" id="tab-btn-consulta" data-action="nav-page" data-arg="consulta" class="tab-btn ${page === 'consulta' ? 'is-active' : ''}">Consultar Comanda</button>
        <button type="button" id="tab-btn-login" data-action="nav-page" data-arg="login" class="tab-btn ${page === 'login' ? 'is-active' : ''}">Acceso Equipo</button>
      `;
      return;
    }

    if (!user.esAdmin) {
      mainNav.innerHTML = `
        <button type="button" id="tab-btn-operaciones" data-action="nav-page" data-arg="operaciones" class="tab-btn ${page === 'operaciones' ? 'is-active' : ''}">Mi Bandeja (${user.rolNombre})</button>
        <button type="button" id="tab-btn-taller" data-action="nav-page" data-arg="taller" class="tab-btn ${page === 'taller' ? 'is-active' : ''}">Modo Taller 3D</button>
        <button type="button" id="tab-btn-logout" data-action="logout" class="tab-btn is-logout">Cerrar sesión</button>
      `;
      return;
    }

    mainNav.innerHTML = `
      <button type="button" id="tab-btn-operaciones" data-action="nav-page" data-arg="operaciones" class="tab-btn ${page === 'operaciones' ? 'is-active' : ''}">Tablero &amp; Comandas</button>
      <button type="button" id="tab-btn-cotizador" data-action="nav-page" data-arg="cotizador" class="tab-btn ${page === 'cotizador' ? 'is-active' : ''}">Cotizador 3D</button>
      <button type="button" id="tab-btn-cliente" data-action="nav-page" data-arg="cliente" class="tab-btn ${page === 'cliente' ? 'is-active' : ''}">Vista Cliente</button>
      <button type="button" id="tab-btn-taller" data-action="nav-page" data-arg="taller" class="tab-btn ${page === 'taller' ? 'is-active' : ''}">Modo Taller</button>
      <button type="button" id="tab-btn-costos" data-action="nav-page" data-arg="costos" class="tab-btn ${page === 'costos' ? 'is-active' : ''}">Costos &amp; Materiales</button>
      <button type="button" id="tab-btn-logout" data-action="logout" class="tab-btn is-logout">Cerrar sesión</button>
    `;
  };

  const renderAll = (): void => {
    const appState = store.getState();
    const opsState = opsStore.getState();
    const companyName = appState.config.companyName || 'Agencia Pugblicidad';

    brandName.textContent = companyName;
    modeBadge.textContent = opsState.backendMode === 'api' ? 'SQLite Live (/api)' : 'Modo Demo (localStorage)';
    modeBadge.classList.toggle('is-api', opsState.backendMode === 'api');
    modeBadge.classList.toggle('is-demo', opsState.backendMode === 'demo');

    // Contextual brand pill
    if (!opsState.user) {
      brandPill.textContent = opsState.page === 'consulta' ? 'SEGUIMIENTO' : opsState.page === 'login' ? 'ACCESO EQUIPO' : 'TALLER VISUAL';
    } else if (opsState.user.esAdmin) {
      brandPill.textContent = 'ADMIN · 3D';
    } else {
      brandPill.textContent = `TALLER · ${opsState.user.rolNombre.toUpperCase()}`;
    }

    renderDynamicNav(opsState);

    // Visibilidad estricta de secciones
    for (const id of allPages) {
      document.getElementById(`tab-${id}`)?.classList.toggle('hidden', opsState.page !== id);
    }

    // Botón para enviar cotización actual a comanda (solo admin)
    btnSendToComanda.classList.toggle('hidden', !opsState.user?.esAdmin);

    // Modo solo lectura en Vista Cliente (cuando viene de Consulta pública)
    const isPublic3D = opsState.clientReadonlyMode && opsState.page === 'cliente';
    clientSection.classList.toggle('is-public-readonly', isPublic3D);
    clientReadonlyBanner.classList.toggle('hidden', !isPublic3D);
    if (isPublic3D && opsState.publicComanda) {
      clientReadonlyCode.textContent = `${opsState.publicComanda.codigo} — ${opsState.publicComanda.titulo}`;
    }

    // Protección de costos en TallerView para roles sin puedeVerCostos
    const hideTallerCosts = Boolean(opsState.user && !opsState.user.puedeVerCostos);
    tallerSection.classList.toggle('hide-costs', hideTallerCosts);
    const showTallerBack = Boolean(opsState.tallerActiveComanda && opsState.tallerReturnPage);
    tallerBackBanner.classList.toggle('hidden', !showTallerBack);
    if (showTallerBack && opsState.tallerActiveComanda) {
      tallerActiveCode.textContent = `${opsState.tallerActiveComanda.codigo} — ${opsState.tallerActiveComanda.titulo}`;
    }

    // Sincronizar AppStore.tab solo para vistas que comparten el visor 3D / CostsView
    if (
      opsState.page === 'cotizador' ||
      opsState.page === 'cliente' ||
      opsState.page === 'taller' ||
      opsState.page === 'costos'
    ) {
      if (appState.tab !== opsState.page) {
        store.setTab(opsState.page as TabId);
        return; // el listener de store disparará renderAll nuevamente
      }
    }

    // Render vistas nuevas según página activa (evita trabajo innecesario y pérdida de foco)
    if (opsState.page === 'landing') {
      landingView.render(opsState, companyName);
    } else if (opsState.page === 'consulta') {
      lookupView.render(opsState);
    } else if (opsState.page === 'login') {
      loginView.render(opsState);
    } else if (opsState.page === 'operaciones' || opsState.page === 'costos') {
      opsView.render(opsState);
    }

    // Render vistas existentes intactas
    cotizadorView.render(appState);
    clientView.render(appState);
    tallerView.render(appState);
    if (hideTallerCosts) {
      maskTallerCostsDom();
    }
    costsView.render(appState);

    // El visor 3D se monta y redimensiona solo cuando la pestaña activa lo requiere
    if (opsState.page === 'cotizador' || opsState.page === 'cliente' || opsState.page === 'taller') {
      viewport.render(appState);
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
      // Navegación nueva por rol
      case 'nav-page':
      case 'tab':
        if (arg === 'cotizador') {
          restoreDraftSnapshot();
        }
        opsStore.setPage(arg as PageId);
        break;
      case 'logout':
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
        store.setClientName(comanda.proyectoNombre || comanda.titulo);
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
      case 'fill-login':
        loginView.setCredentials(target.dataset.user ?? '', target.dataset.pass ?? '');
        break;
      case 'ops-subtab':
        opsStore.setOpsSubTab(arg as OperationsSubTab);
        break;
      case 'ops-refresh':
        void opsStore.refreshOperationsData();
        break;
      case 'ops-clear-filters':
        opsStore.setFilters({ statusFilter: 'todas', priorityFilter: 'todas', searchQuery: '' });
        break;
      case 'toggle-op-creator':
        opsStore.setShowOperativeCreator(!opsStore.getState().showOperativeCreator);
        break;
      case 'select-comanda': {
        const id = target.dataset.id;
        if (id) void opsStore.selectComanda(id);
        break;
      }
      case 'open-comanda-from-metrics': {
        const id = target.dataset.id;
        opsStore.setOpsSubTab('comandas');
        if (id) void opsStore.selectComanda(id);
        break;
      }
      case 'open-audit-comanda': {
        const id = target.dataset.id;
        opsStore.setOpsSubTab('auditoria');
        if (id) void opsStore.loadAuditoria(id);
        break;
      }
      case 'set-item-status': {
        const comandaId = target.dataset.comanda;
        const itemId = target.dataset.item;
        const status = target.dataset.status as ItemStatus | undefined;
        if (comandaId && itemId && status) {
          void opsStore.updateItemStatus(comandaId, itemId, status);
        }
        break;
      }
      case 'open-taller-comanda': {
        const detail = opsStore.getState().selectedComanda;
        const spec = parseSignSpecJson(detail?.especificacion3dJson);
        if (!detail || !spec) {
          opsStore.notify('Esta comanda no tiene especificación 3D válida.', 'error');
          break;
        }
        saveDraftSnapshot();
        store.patchSpec(() => spec);
        store.setClientName(detail.proyectoNombre || detail.titulo);
        opsStore.enterTallerForComanda({ id: detail.id, codigo: detail.codigo, titulo: detail.titulo });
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
        store.setClientName(detail.proyectoNombre || detail.titulo);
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
        opsStore.notify(`Diseño 3D de ${detail.codigo} cargado en el Cotizador.`, 'success');
        break;
      }
      case 'send-to-comanda':
        opsStore.openCreateFromQuote(buildQuotePrefill(store.getState()));
        break;
      case 'import-current-quote': {
        const prefill = buildQuotePrefill(store.getState());
        opsView.applyQuotePrefill(prefill);
        opsStore.notify('Diseño 3D y costos actuales importados al formulario.', 'success');
        opsView.render(opsStore.getState());
        break;
      }
      case 'add-draft-item':
        opsView.addDraftItem();
        opsView.render(opsStore.getState());
        break;
      case 'remove-draft-item':
        opsView.removeDraftItem(Number(target.dataset.idx ?? -1));
        opsView.render(opsStore.getState());
        break;
      case 'add-draft-mat': {
        const defaultMatId = opsStore.getState().materiales.find((m) => m.activo)?.id ?? '';
        if (defaultMatId) {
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
        opsStore.clearQuotePrefill();
        opsView.render(opsStore.getState());
        break;
      case 'edit-material':
        opsStore.setEditingMaterialId(target.dataset.id ?? null);
        break;
      case 'cancel-material-edit':
        opsStore.setEditingMaterialId(null);
        break;
      case 'save-material': {
        const id = target.dataset.id;
        if (!id) break;
        const nombre = (document.getElementById(`em-nombre-${id}`) as HTMLInputElement | null)?.value.trim();
        const categoria = (document.getElementById(`em-cat-${id}`) as HTMLInputElement | null)?.value.trim();
        const unidad = (document.getElementById(`em-unidad-${id}`) as HTMLInputElement | null)?.value.trim();
        const costo = Number((document.getElementById(`em-costo-${id}`) as HTMLInputElement | null)?.value ?? 0);
        const activo = (document.getElementById(`em-activo-${id}`) as HTMLSelectElement | null)?.value === '1';
        if (!nombre || !categoria || !unidad) {
          opsStore.notify('Completa nombre, categoría y unidad.', 'error');
          break;
        }
        void opsStore.updateMaterial(id, {
          nombre,
          categoria,
          unidad,
          costoUnitarioUsd: Math.max(0, costo),
          activo,
        });
        break;
      }
      case 'toggle-worker-active': {
        const id = target.dataset.id;
        const nextActive = target.dataset.active === '1';
        if (id) void opsStore.updateTrabajador(id, { activo: nextActive });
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
      case 'toggle-step':
        if (arg) store.toggleChecklistStep(arg);
        break;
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
      case 'login-form': {
        event.preventDefault();
        const usuario = (document.getElementById('login-usuario') as HTMLInputElement | null)?.value ?? '';
        const password = (document.getElementById('login-password') as HTMLInputElement | null)?.value ?? '';
        void opsStore.login(usuario, password);
        break;
      }
      case 'add-adjunto-form': {
        event.preventDefault();
        const comandaId = form.dataset.comandaId ?? '';
        const nombre = (document.getElementById('adj-nombre') as HTMLInputElement | null)?.value.trim() ?? '';
        const url = (document.getElementById('adj-url') as HTMLInputElement | null)?.value.trim() ?? '';
        const tipo = ((document.getElementById('adj-tipo') as HTMLSelectElement | null)?.value ?? 'arte') as AttachmentType;
        const visibleCliente = (document.getElementById('adj-visible') as HTMLInputElement | null)?.checked ?? true;
        if (!comandaId || !nombre || !url) return;
        const proveedor = url.toLowerCase().includes('dropbox')
          ? 'dropbox'
          : url.toLowerCase().includes('drive')
            ? 'google_drive'
            : 'externo';
        void opsStore.addAdjunto(comandaId, { nombre, url, proveedor, tipo, visibleCliente });
        break;
      }
      case 'quick-cliente-form': {
        event.preventDefault();
        const nombre = (document.getElementById('qc-nombre') as HTMLInputElement | null)?.value.trim() ?? '';
        const empresa = (document.getElementById('qc-empresa') as HTMLInputElement | null)?.value.trim() || null;
        const telefono = (document.getElementById('qc-telefono') as HTMLInputElement | null)?.value.trim() || null;
        const email = (document.getElementById('qc-email') as HTMLInputElement | null)?.value.trim() || null;
        if (!nombre) return;
        void opsStore.createCliente({ nombre, empresa, telefono, email });
        break;
      }
      case 'quick-proyecto-form': {
        event.preventDefault();
        const clienteId = (document.getElementById('qp-cliente') as HTMLSelectElement | null)?.value ?? '';
        const nombre = (document.getElementById('qp-nombre') as HTMLInputElement | null)?.value.trim() ?? '';
        const fecha = (document.getElementById('qp-fecha') as HTMLInputElement | null)?.value || null;
        if (!clienteId || !nombre) return;
        void opsStore.createProyecto({
          clienteId,
          nombre,
          fechaEntregaEstimada: fecha ? new Date(fecha).toISOString() : null,
        });
        break;
      }
      case 'create-comanda-form': {
        event.preventDefault();
        const user = opsStore.getState().user;
        if (!user) return;
        const includeFinancials = user.esAdmin && user.puedeVerCostos;
        const payload = opsView.collectCreateComandaPayload(includeFinancials);
        if (!payload) {
          opsStore.notify('Selecciona un proyecto e ingresa el título de la comanda.', 'error');
          return;
        }
        void opsStore.createComanda(payload).then((created) => {
          if (created) opsView.resetCreatorDraft();
        });
        break;
      }
      case 'create-material-form': {
        event.preventDefault();
        const codigo = (document.getElementById('nm-codigo') as HTMLInputElement | null)?.value.trim().toUpperCase() ?? '';
        const nombre = (document.getElementById('nm-nombre') as HTMLInputElement | null)?.value.trim() ?? '';
        const categoria = (document.getElementById('nm-categoria') as HTMLInputElement | null)?.value.trim() ?? '';
        const unidad = (document.getElementById('nm-unidad') as HTMLInputElement | null)?.value.trim() ?? '';
        const costo = Number((document.getElementById('nm-costo') as HTMLInputElement | null)?.value ?? 0);
        if (!codigo || !nombre || !categoria || !unidad) return;
        void opsStore.createMaterial({
          codigo,
          nombre,
          categoria,
          unidad,
          costoUnitarioUsd: Math.max(0, costo),
          activo: true,
        });
        break;
      }
      case 'create-worker-form': {
        event.preventDefault();
        const nombre = (document.getElementById('nw-nombre') as HTMLInputElement | null)?.value.trim() ?? '';
        const usuario = (document.getElementById('nw-usuario') as HTMLInputElement | null)?.value.trim() ?? '';
        const email = (document.getElementById('nw-email') as HTMLInputElement | null)?.value.trim() ?? '';
        const password = (document.getElementById('nw-password') as HTMLInputElement | null)?.value ?? '';
        const rolCodigo = ((document.getElementById('nw-rol') as HTMLSelectElement | null)?.value ?? 'ayudante_auxiliar') as RoleCode;
        if (!nombre || !usuario || !email || password.length < 6) return;
        void opsStore.createTrabajador({ nombre, usuario, email, password, rolCodigo, activo: true });
        break;
      }
    }
  });

  // 7. Delegación de filtros, selectores y cambios dinámicos
  document.addEventListener('change', (event) => {
    const el = event.target as HTMLElement | null;
    if (!el) return;

    if (el.id === 'ops-filter-status') {
      opsStore.setFilters({ statusFilter: (el as HTMLSelectElement).value });
    } else if (el.id === 'ops-filter-priority') {
      opsStore.setFilters({ priorityFilter: (el as HTMLSelectElement).value });
    } else if (el.id === 'audit-comanda-select') {
      void opsStore.loadAuditoria((el as HTMLSelectElement).value);
    } else if (el.dataset.actionChange === 'worker-role') {
      const id = el.dataset.id;
      const rolCodigo = (el as HTMLSelectElement).value as RoleCode;
      if (id && rolCodigo) void opsStore.updateTrabajador(id, { rolCodigo });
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

  // Render inicial inmediato en Landing (o restaura sesión activa si existe)
  renderAll();
  await opsStore.restoreSession();

  // Deep-link opcional para consulta pública: ?codigo=CMD-2026-0001
  const params = new URLSearchParams(window.location.search);
  const queryCode = params.get('codigo');
  if (queryCode && !opsStore.getState().user) {
    opsStore.setPage('consulta');
    await opsStore.lookupComanda(queryCode);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  void bootstrap();
});
