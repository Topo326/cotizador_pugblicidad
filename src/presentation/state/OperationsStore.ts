import type {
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
} from '../../application/use-cases/operations';
import type { OperationsBackendMode } from '../../application/ports/operations';
import type {
  AuthUser,
  ClienteRecord,
  ComandaDetail,
  ComandaEstadoGeneral,
  ComandaSummary,
  CreateAdjuntoInput,
  CreateClienteInput,
  CreateComandaInput,
  CreateEmpleadoInput,
  CreateMaterialInput,
  CreateProyectoInput,
  EmpleadoSummary,
  MaterialRecord,
  ProgressMetrics,
  ProyectoRecord,
  PublicComandaView,
  RoleInfo,
  SesionEmpleadoRecord,
  UpdateEmpleadoInput,
  UpdateMaterialInput,
} from '../../domain/model/operations';
import { createDefaultSignSpec, normalizeSignSpec, type SignSpec } from '../../domain/model/SignSpec';
import { ApiError } from '../../infrastructure/http/ApiClient';
import type { ToastKind } from './AppStore';

export type PageId =
  | 'landing'
  | 'consulta'
  | 'login'
  | 'operaciones'
  | 'cotizador'
  | 'cliente'
  | 'taller'
  | 'costos'
  | 'legal'
  | 'error';

export type LegalDocId = 'privacidad' | 'terminos' | 'cookies';

export type OperationsSubTab = 'resumen' | 'comandas' | 'crear' | 'sesiones' | 'equipo';

export interface PendingSignSpecPayload {
  producto: string;
  medida: string;
  cantidad: number;
  especificaciones: string;
  especificacion3dJson: string;
  margenPct: number;
  precioVentaUsd: number;
  clientName: string;
  notasInternas: string;
}

const STAFF_GATE_SESSION_KEY = 'pugblicidad.staff_gate';
const SESSION_HINT_KEY = 'pugblicidad.session_hint';

function readSessionHint(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function writeSessionHint(active: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (active) localStorage.setItem(SESSION_HINT_KEY, '1');
    else localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    // Ignore storage errors
  }
}

function readStaffGateSession(): boolean {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(STAFF_GATE_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function writeStaffGateSession(unlocked: boolean): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (unlocked) sessionStorage.setItem(STAFF_GATE_SESSION_KEY, '1');
    else sessionStorage.removeItem(STAFF_GATE_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export interface OperationsState {
  page: PageId;
  legalDoc: LegalDocId;
  errorPage: { status: number; detail?: string } | null;
  backendMode: OperationsBackendMode;
  isDemoMode: boolean;
  serviceAvailable: boolean;
  staffGateUnlocked: boolean;
  staffGateLoading: boolean;
  staffGateError: string | null;
  user: AuthUser | null;
  authLoading: boolean;
  authError: string | null;

  publicCodigo: string;
  publicLoading: boolean;
  publicError: string | null;
  publicComanda: PublicComandaView | null;
  clientReadonlyMode: boolean;

  tallerActiveComanda: { id: number; codigoComanda: string; resumen: string } | null;
  tallerReturnPage: PageId | null;

  opsSubTab: OperationsSubTab;
  opsLoading: boolean;
  opsError: string | null;
  comandas: ComandaSummary[];
  selectedComandaId: number | null;
  selectedComanda: ComandaDetail | null;
  sesiones: SesionEmpleadoRecord[];
  metrics: ProgressMetrics | null;
  roles: RoleInfo[];
  clientes: ClienteRecord[];
  proyectos: ProyectoRecord[];
  materiales: MaterialRecord[];
  empleados: EmpleadoSummary[];

  estadoFilter: string;
  searchQuery: string;
  showOperativeCreator: boolean;
  pendingSignSpec: PendingSignSpecPayload | null;
  editingMaterialId: number | null;
}

export interface OperationsUseCases {
  verifyStaffAccessCode: VerifyStaffAccessCode;
  loginUser: LoginUser;
  logoutUser: LogoutUser;
  restoreSession: RestoreSession;
  lookupPublicComanda: LookupPublicComanda;
  listComandas: ListComandas;
  getComandaDetail: GetComandaDetail;
  createComanda: CreateComanda;
  updateComandaEstado: UpdateComandaEstado;
  toggleChecklistItem: ToggleChecklistItem;
  addAdjunto: AddComandaAttachment;
  reopenEtapa: ReopenComandaEtapa;
  setModelo3d: SetComandaModelo3d;
  getProgressMetrics: GetProgressMetrics;
  listCatalog: ListCatalog;
  createEmpleado: CreateEmpleado;
  updateEmpleado: UpdateEmpleado;
  listSesiones: ListSesiones;
  createCliente: CreateCliente;
  createProyecto: CreateProyecto;
  saveMaterial: SaveMaterial;
}

type OpsListener = (state: OperationsState) => void;
type ToastListener = (message: string, kind: ToastKind) => void;

/**
 * Valida y normaliza un JSON de `SignSpec` proveniente de una comanda.
 * Retorna `null` si está vacío, corrupto o no cumple la forma mínima.
 */
export function parseSignSpecJson(raw: string | null | undefined): SignSpec | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SignSpec> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    const validJobTypes = new Set(['fachada', 'corporeos', 'cajaluz', 'neon']);
    if (parsed.jobType && !validJobTypes.has(parsed.jobType)) return null;
    const defaults = createDefaultSignSpec(parsed.jobType ?? 'fachada');
    const merged: SignSpec = {
      ...defaults,
      ...parsed,
      led: { ...defaults.led, ...(parsed.led ?? {}) },
      floodlights: { ...defaults.floodlights, ...(parsed.floodlights ?? {}) },
      svg: parsed.svg && typeof parsed.svg.content === 'string' ? parsed.svg : null,
    };
    return normalizeSignSpec(merged);
  } catch {
    return null;
  }
}

function errorMessageOf(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message.trim().length > 0) return err.message;
  return fallback;
}

/**
 * Estado reactivo independiente para autenticación, seguimiento público,
 * bandeja operativa por rol, tablero administrador (ERD 12 tablas / 10 roles),
 * sesiones y catálogos. Mantiene `AppStore.ts` 100% intacto.
 */
export class OperationsStore {
  private state: OperationsState;
  private readonly listeners = new Set<OpsListener>();
  private readonly toastListeners = new Set<ToastListener>();

  constructor(
    private readonly uc: OperationsUseCases,
    backendMode: OperationsBackendMode,
    options?: { isDemoMode?: boolean; serviceAvailable?: boolean },
  ) {
    this.state = {
      page: 'landing',
      legalDoc: 'privacidad',
      errorPage: null,
      backendMode,
      isDemoMode: options?.isDemoMode ?? backendMode === 'demo',
      serviceAvailable: options?.serviceAvailable ?? true,
      staffGateUnlocked: readStaffGateSession(),
      staffGateLoading: false,
      staffGateError: null,
      user: null,
      authLoading: false,
      authError: null,

      publicCodigo: '',
      publicLoading: false,
      publicError: null,
      publicComanda: null,
      clientReadonlyMode: false,

      tallerActiveComanda: null,
      tallerReturnPage: null,

      opsSubTab: 'resumen',
      opsLoading: false,
      opsError: null,
      comandas: [],
      selectedComandaId: null,
      selectedComanda: null,
      sesiones: [],
      metrics: null,
      roles: [],
      clientes: [],
      proyectos: [],
      materiales: [],
      empleados: [],

      estadoFilter: 'todas',
      searchQuery: '',
      showOperativeCreator: false,
      pendingSignSpec: null,
      editingMaterialId: null,
    };
  }

  getState(): OperationsState {
    return this.state;
  }

  subscribe(listener: OpsListener): () => void {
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

  private commit(patch: Partial<OperationsState>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn(this.state));
  }

  private handleUnauthorized(err: unknown): boolean {
    if (err instanceof ApiError && err.status === 401 && this.state.user) {
      writeSessionHint(false);
      this.commit({
        user: null,
        page: 'login',
        authError: 'Tu sesión expiró. Por favor vuelve a iniciar sesión.',
        comandas: [],
        selectedComanda: null,
        selectedComandaId: null,
        metrics: null,
        sesiones: [],
        clientReadonlyMode: false,
        tallerActiveComanda: null,
      });
      this.notify('Tu sesión expiró. Vuelve a iniciar sesión.', 'error');
      return true;
    }
    return false;
  }

  setPage(page: PageId): void {
    const user = this.state.user;

    if (page === 'cotizador' || page === 'costos') {
      if (!user?.esAdmin) {
        this.notify('Esta sección está restringida al Administrador.', 'error');
        this.commit({ page: user ? 'operaciones' : 'login' });
        return;
      }
    }
    if (page === 'cliente' && !this.state.clientReadonlyMode && !user?.esAdmin) {
      this.notify('Acceso restringido. Usa Consultar Comanda para vistas públicas.', 'error');
      this.commit({ page: user ? 'operaciones' : 'consulta' });
      return;
    }
    if ((page === 'taller' || page === 'operaciones') && !user) {
      this.commit({ page: 'login' });
      return;
    }

    const patch: Partial<OperationsState> = { page };
    if (page !== 'error' && this.state.errorPage) {
      patch.errorPage = null;
    }
    if (page !== 'cliente' && this.state.clientReadonlyMode) {
      patch.clientReadonlyMode = false;
    }
    if (page === 'operaciones') {
      patch.tallerReturnPage = null;
    }
    this.commit(patch);
  }

  openLegal(doc: LegalDocId): void {
    this.commit({
      page: 'legal',
      legalDoc: doc,
      errorPage: null,
      clientReadonlyMode: false,
    });
  }

  openError(status: number, detail?: string): void {
    this.commit({
      page: 'error',
      errorPage: { status, detail },
      clientReadonlyMode: false,
    });
  }

  setOpsSubTab(opsSubTab: OperationsSubTab): void {
    this.commit({ opsSubTab, opsError: null });
    if (opsSubTab === 'sesiones' && this.state.user?.esAdmin) {
      void this.loadSesiones();
    }
  }

  setFilters(patch: Partial<Pick<OperationsState, 'estadoFilter' | 'searchQuery'>>): void {
    this.commit(patch);
  }

  setShowOperativeCreator(show: boolean): void {
    this.commit({ showOperativeCreator: show });
  }

  setEditingMaterialId(id: number | null): void {
    this.commit({ editingMaterialId: id });
  }

  openCreateFromQuote(payload: PendingSignSpecPayload): void {
    if (!this.state.user?.esAdmin) {
      this.notify('Solo el administrador puede crear comandas desde el Cotizador 3D.', 'error');
      return;
    }
    this.commit({
      page: 'operaciones',
      opsSubTab: 'crear',
      pendingSignSpec: payload,
      opsError: null,
    });
    void this.refreshOperationsData();
  }

  clearPendingSignSpec(): void {
    this.commit({ pendingSignSpec: null });
  }

  enterPublic3D(): void {
    if (!this.state.publicComanda) return;
    this.commit({ clientReadonlyMode: true, page: 'cliente' });
  }

  exitPublic3D(): void {
    this.commit({ clientReadonlyMode: false, page: 'consulta' });
  }

  enterTallerForComanda(comanda: { id: number; codigoComanda: string; resumen: string }): void {
    this.commit({
      tallerActiveComanda: comanda,
      tallerReturnPage: this.state.page,
      page: 'taller',
    });
  }

  exitTallerToOrigin(): void {
    const dest = this.state.tallerReturnPage ?? 'operaciones';
    this.commit({ page: dest, tallerReturnPage: null });
  }

  async restoreSession(): Promise<void> {
    if (!readSessionHint()) {
      return;
    }
    try {
      const user = await this.uc.restoreSession.execute();
      if (!user) {
        writeSessionHint(false);
        this.commit({ user: null, page: 'landing' });
        return;
      }
      this.commit({
        user,
        staffGateUnlocked: true,
        staffGateError: null,
        page: 'operaciones',
        opsSubTab: user.esAdmin ? 'resumen' : 'comandas',
      });
      await this.refreshOperationsData();
    } catch {
      writeSessionHint(false);
      this.commit({ user: null, page: 'landing' });
    }
  }

  async verifyStaffCode(code: string): Promise<boolean> {
    if (!code.trim()) {
      this.commit({ staffGateError: 'Ingresa el código de acceso de trabajadores.' });
      return false;
    }
    this.commit({ staffGateLoading: true, staffGateError: null });
    try {
      await this.uc.verifyStaffAccessCode.execute(code);
      writeStaffGateSession(true);
      this.commit({
        staffGateUnlocked: true,
        staffGateLoading: false,
        staffGateError: null,
        authError: null,
      });
      return true;
    } catch (err) {
      const msg = errorMessageOf(err, 'Código de acceso incorrecto.');
      this.commit({ staffGateLoading: false, staffGateError: msg });
      return false;
    }
  }

  lockStaffGate(): void {
    writeStaffGateSession(false);
    writeSessionHint(false);
    this.commit({
      staffGateUnlocked: false,
      staffGateError: null,
      authError: null,
    });
  }

  async login(usuario: string, password: string): Promise<boolean> {
    if (!usuario.trim() || !password) {
      this.commit({ authError: 'Ingresa tu usuario y contraseña.' });
      return false;
    }
    this.commit({ authLoading: true, authError: null });
    try {
      const result = await this.uc.loginUser.execute(usuario, password);
      writeSessionHint(true);
      this.commit({
        user: result.user,
        authLoading: false,
        authError: null,
        page: 'operaciones',
        opsSubTab: result.user.esAdmin ? 'resumen' : 'comandas',
        clientReadonlyMode: false,
        publicComanda: null,
      });
      this.notify(`Bienvenido, ${result.user.nombre} (${result.user.rolNombre}).`, 'success');
      await this.refreshOperationsData();
      return true;
    } catch (err) {
      const msg = errorMessageOf(err, 'No se pudo iniciar sesión. Verifica tus credenciales.');
      this.commit({ authLoading: false, authError: msg });
      return false;
    }
  }

  async logout(): Promise<void> {
    try {
      await this.uc.logoutUser.execute();
    } catch {
      // Token cleared in use-case finally
    }
    writeStaffGateSession(false);
    writeSessionHint(false);
    this.commit({
      user: null,
      page: 'landing',
      staffGateUnlocked: false,
      staffGateError: null,
      authError: null,
      opsError: null,
      comandas: [],
      selectedComanda: null,
      selectedComandaId: null,
      sesiones: [],
      metrics: null,
      roles: [],
      clientes: [],
      proyectos: [],
      materiales: [],
      empleados: [],
      tallerActiveComanda: null,
      tallerReturnPage: null,
      clientReadonlyMode: false,
      pendingSignSpec: null,
      showOperativeCreator: false,
      editingMaterialId: null,
    });
    this.notify('Sesión cerrada correctamente.', 'info');
  }

  async lookupComanda(rawCodigo: string): Promise<void> {
    const codigo = rawCodigo.trim().toUpperCase();
    if (!codigo) {
      this.commit({
        publicError: 'Escribe el número de comanda (ej. PUG-9X4K2M).',
        publicComanda: null,
      });
      return;
    }
    this.commit({
      publicCodigo: codigo,
      publicLoading: true,
      publicError: null,
      publicComanda: null,
    });
    try {
      const view = await this.uc.lookupPublicComanda.execute(codigo);
      this.commit({ publicLoading: false, publicComanda: view, publicError: null });
    } catch (err) {
      const msg =
        err instanceof ApiError && err.status === 404
          ? 'No encontramos una comanda activa con ese código. Verifica los caracteres e inténtalo de nuevo.'
          : errorMessageOf(err, 'No se pudo consultar el estado en este momento.');
      this.commit({ publicLoading: false, publicComanda: null, publicError: msg });
    }
  }

  async refreshOperationsData(): Promise<void> {
    const user = this.state.user;
    if (!user) return;
    this.commit({ opsLoading: true, opsError: null });
    try {
      const canLoadCatalog = user.esAdmin || user.puedeCrearComandas;
      const [comandas, metrics, catalog, sesiones] = await Promise.all([
        this.uc.listComandas.execute(),
        user.esAdmin ? this.uc.getProgressMetrics.execute() : Promise.resolve(null),
        canLoadCatalog ? this.uc.listCatalog.execute(user.esAdmin) : Promise.resolve(null),
        user.esAdmin ? this.uc.listSesiones.execute(50) : Promise.resolve([]),
      ]);

      const nextSelectedId =
        this.state.selectedComandaId && comandas.some((c) => c.id === this.state.selectedComandaId)
          ? this.state.selectedComandaId
          : comandas[0]?.id ?? null;

      let selectedComanda: ComandaDetail | null = null;
      if (nextSelectedId !== null) {
        selectedComanda = await this.uc.getComandaDetail.execute(nextSelectedId);
      }

      const patch: Partial<OperationsState> = {
        opsLoading: false,
        comandas,
        selectedComandaId: nextSelectedId,
        selectedComanda,
        metrics,
        sesiones,
      };
      if (catalog) {
        patch.roles = catalog.roles;
        patch.clientes = catalog.clientes;
        patch.proyectos = catalog.proyectos;
        patch.materiales = catalog.materiales;
        if (catalog.empleados) patch.empleados = catalog.empleados;
      }
      this.commit(patch);
    } catch (err) {
      if (this.handleUnauthorized(err)) return;
      this.commit({
        opsLoading: false,
        opsError: errorMessageOf(err, 'No se pudieron cargar los datos operativos.'),
      });
    }
  }

  async selectComanda(id: number): Promise<void> {
    this.commit({ selectedComandaId: id, opsLoading: true, opsError: null });
    try {
      const detail = await this.uc.getComandaDetail.execute(id);
      this.commit({ selectedComanda: detail, opsLoading: false });
    } catch (err) {
      if (this.handleUnauthorized(err)) return;
      this.commit({
        opsLoading: false,
        opsError: errorMessageOf(err, 'No se pudo cargar el detalle de la comanda.'),
      });
    }
  }

  async loadSesiones(limit = 50): Promise<void> {
    if (!this.state.user?.esAdmin) return;
    this.commit({ opsLoading: true });
    try {
      const sesiones = await this.uc.listSesiones.execute(limit);
      this.commit({ sesiones, opsLoading: false });
    } catch (err) {
      if (this.handleUnauthorized(err)) return;
      this.commit({
        opsLoading: false,
        opsError: errorMessageOf(err, 'No se pudieron cargar las sesiones.'),
      });
    }
  }

  async toggleChecklistItem(comandaId: number, checkId: number, completado: boolean): Promise<void> {
    try {
      const updated = await this.uc.toggleChecklistItem.execute(comandaId, checkId, completado);
      const comandas = await this.uc.listComandas.execute();
      const metrics = this.state.user?.esAdmin
        ? await this.uc.getProgressMetrics.execute()
        : this.state.metrics;
      const stillVisible = comandas.some((c) => c.id === updated.id);
      if (!stillVisible) {
        // El rol terminó su etapa: la comanda sale de su bandeja y pasa a revisión del admin.
        const nextId = comandas[0]?.id ?? null;
        const nextDetail = nextId !== null ? await this.uc.getComandaDetail.execute(nextId) : null;
        this.commit({
          comandas,
          selectedComandaId: nextId,
          selectedComanda: nextDetail,
          metrics,
        });
        this.notify(
          'Etapa completada. La comanda salió de tu bandeja y pasó a revisión de administración.',
          'success',
        );
        return;
      }
      this.commit({
        selectedComanda: updated,
        selectedComandaId: updated.id,
        comandas,
        metrics,
      });
      this.notify(
        completado ? 'Tarea marcada como completada.' : 'Tarea reabierta como pendiente.',
        'success',
      );
    } catch (err) {
      if (this.handleUnauthorized(err)) return;
      this.notify(errorMessageOf(err, 'No se pudo actualizar la tarea del checklist.'), 'error');
    }
  }

  async reopenEtapa(comandaId: number, etapaId: number, motivo?: string): Promise<void> {
    try {
      const updated = await this.uc.reopenEtapa.execute(comandaId, etapaId, motivo);
      const comandas = await this.uc.listComandas.execute();
      const metrics = this.state.user?.esAdmin
        ? await this.uc.getProgressMetrics.execute()
        : this.state.metrics;
      this.commit({
        selectedComanda: updated,
        selectedComandaId: updated.id,
        comandas,
        metrics,
      });
      this.notify('Etapa devuelta al rol operativo. Ya vuelve a aparecer en su bandeja.', 'success');
    } catch (err) {
      if (this.handleUnauthorized(err)) return;
      this.notify(errorMessageOf(err, 'No se pudo devolver la etapa.'), 'error');
    }
  }

  async setModelo3d(comandaId: number, especificacion3dJson: string): Promise<boolean> {
    try {
      const updated = await this.uc.setModelo3d.execute(comandaId, especificacion3dJson);
      this.commit({ selectedComanda: updated, selectedComandaId: updated.id });
      this.notify('Modelo 3D asociado a la comanda.', 'success');
      return true;
    } catch (err) {
      if (this.handleUnauthorized(err)) return false;
      this.notify(errorMessageOf(err, 'No se pudo asociar el modelo 3D.'), 'error');
      return false;
    }
  }

  async updateComandaEstado(comandaId: number, estadoGeneral: ComandaEstadoGeneral): Promise<void> {
    try {
      const updated = await this.uc.updateComandaEstado.execute(comandaId, estadoGeneral);
      const comandas = await this.uc.listComandas.execute();
      const metrics = this.state.user?.esAdmin
        ? await this.uc.getProgressMetrics.execute()
        : this.state.metrics;
      this.commit({
        selectedComanda: updated,
        selectedComandaId: updated.id,
        comandas,
        metrics,
      });
      this.notify(`Estado de ${updated.codigoComanda} actualizado a "${estadoGeneral.replace('_', ' ')}".`, 'success');
    } catch (err) {
      if (this.handleUnauthorized(err)) return;
      this.notify(errorMessageOf(err, 'No se pudo actualizar el estado de la comanda.'), 'error');
    }
  }

  async addAdjunto(comandaId: number, input: CreateAdjuntoInput): Promise<boolean> {
    try {
      await this.uc.addAdjunto.execute(comandaId, input);
      const updated = await this.uc.getComandaDetail.execute(comandaId);
      this.commit({ selectedComanda: updated });
      this.notify('Archivo adjunto agregado correctamente.', 'success');
      return true;
    } catch (err) {
      if (this.handleUnauthorized(err)) return false;
      this.notify(errorMessageOf(err, 'No se pudo guardar el adjunto.'), 'error');
      return false;
    }
  }

  async createCliente(input: CreateClienteInput): Promise<ClienteRecord | null> {
    try {
      const created = await this.uc.createCliente.execute(input);
      this.commit({ clientes: [...this.state.clientes, created] });
      this.notify(`Cliente "${created.nombre}" registrado.`, 'success');
      return created;
    } catch (err) {
      if (this.handleUnauthorized(err)) return null;
      this.notify(errorMessageOf(err, 'No se pudo crear el cliente.'), 'error');
      return null;
    }
  }

  async createProyecto(input: CreateProyectoInput): Promise<ProyectoRecord | null> {
    try {
      const created = await this.uc.createProyecto.execute(input);
      this.commit({ proyectos: [created, ...this.state.proyectos] });
      this.notify(`Proyecto "${created.nombre}" creado.`, 'success');
      return created;
    } catch (err) {
      if (this.handleUnauthorized(err)) return null;
      this.notify(errorMessageOf(err, 'No se pudo crear el proyecto.'), 'error');
      return null;
    }
  }

  async createComanda(input: CreateComandaInput): Promise<ComandaDetail | null> {
    try {
      const created = await this.uc.createComanda.execute(input);
      const comandas = await this.uc.listComandas.execute();
      const metrics = this.state.user?.esAdmin ? await this.uc.getProgressMetrics.execute() : null;
      this.commit({
        comandas,
        selectedComandaId: created.id,
        selectedComanda: created,
        metrics,
        opsSubTab: 'comandas',
        showOperativeCreator: false,
        pendingSignSpec: null,
      });
      this.notify(`Comanda ${created.codigoComanda} creada con éxito.`, 'success');
      return created;
    } catch (err) {
      if (this.handleUnauthorized(err)) return null;
      this.notify(errorMessageOf(err, 'No se pudo crear la comanda.'), 'error');
      return null;
    }
  }

  async createMaterial(input: CreateMaterialInput): Promise<boolean> {
    try {
      const created = await this.uc.saveMaterial.create(input);
      this.commit({ materiales: [...this.state.materiales, created] });
      this.notify(`Material "${created.nombre}" agregado al catálogo.`, 'success');
      return true;
    } catch (err) {
      if (this.handleUnauthorized(err)) return false;
      this.notify(errorMessageOf(err, 'No se pudo crear el material.'), 'error');
      return false;
    }
  }

  async updateMaterial(id: number, input: UpdateMaterialInput): Promise<boolean> {
    try {
      const updated = await this.uc.saveMaterial.update(id, input);
      this.commit({
        materiales: this.state.materiales.map((m) => (m.id === id ? updated : m)),
        editingMaterialId: null,
      });
      this.notify(
        `Material "${updated.nombre}" actualizado (los snapshots históricos no se alteran).`,
        'success',
      );
      return true;
    } catch (err) {
      if (this.handleUnauthorized(err)) return false;
      this.notify(errorMessageOf(err, 'No se pudo actualizar el material.'), 'error');
      return false;
    }
  }

  async createEmpleado(input: CreateEmpleadoInput): Promise<boolean> {
    try {
      const created = await this.uc.createEmpleado.execute(input);
      const metrics = this.state.user?.esAdmin
        ? await this.uc.getProgressMetrics.execute()
        : this.state.metrics;
      this.commit({ empleados: [...this.state.empleados, created], metrics });
      this.notify(`Empleado "${created.nombre}" creado.`, 'success');
      return true;
    } catch (err) {
      if (this.handleUnauthorized(err)) return false;
      this.notify(errorMessageOf(err, 'No se pudo crear el empleado.'), 'error');
      return false;
    }
  }

  async updateEmpleado(id: number, input: UpdateEmpleadoInput): Promise<boolean> {
    try {
      const updated = await this.uc.updateEmpleado.execute(id, input);
      const metrics = this.state.user?.esAdmin
        ? await this.uc.getProgressMetrics.execute()
        : this.state.metrics;
      this.commit({
        empleados: this.state.empleados.map((e) => (e.id === id ? updated : e)),
        metrics,
      });
      this.notify(`Empleado "${updated.nombre}" actualizado.`, 'success');
      return true;
    } catch (err) {
      if (this.handleUnauthorized(err)) return false;
      this.notify(errorMessageOf(err, 'No se pudo actualizar el empleado.'), 'error');
      return false;
    }
  }
}
