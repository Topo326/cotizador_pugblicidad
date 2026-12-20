import type {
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
} from '../../application/use-cases/operations';
import type { OperationsBackendMode } from '../../application/ports/operations';
import type {
  AuditoriaRecord,
  AuthUser,
  ClienteRecord,
  ComandaDetail,
  ComandaSummary,
  ComandaTipoTrabajo,
  CreateAdjuntoInput,
  CreateClienteInput,
  CreateComandaInput,
  CreateMaterialInput,
  CreateProyectoInput,
  CreateTrabajadorInput,
  ItemStatus,
  MaterialRecord,
  ProgressMetrics,
  ProyectoRecord,
  PublicComandaView,
  RoleInfo,
  UpdateMaterialInput,
  UpdateTrabajadorInput,
  WorkerSummary,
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
  | 'costos';

export type OperationsSubTab = 'resumen' | 'comandas' | 'crear' | 'auditoria' | 'equipo';

export interface QuotePrefillPayload {
  titulo: string;
  tipoTrabajo: ComandaTipoTrabajo;
  clientName: string;
  especificacion3dJson: string;
  costoDirectoUsd: number;
  margenPct: number;
  precioVentaUsd: number;
  resumenPublico: string;
}

export interface OperationsState {
  page: PageId;
  backendMode: OperationsBackendMode;
  user: AuthUser | null;
  authLoading: boolean;
  authError: string | null;

  publicCodigo: string;
  publicLoading: boolean;
  publicError: string | null;
  publicComanda: PublicComandaView | null;
  clientReadonlyMode: boolean;

  tallerActiveComanda: { id: string; codigo: string; titulo: string } | null;
  tallerReturnPage: PageId | null;

  opsSubTab: OperationsSubTab;
  opsLoading: boolean;
  opsError: string | null;
  comandas: ComandaSummary[];
  selectedComandaId: string | null;
  selectedComanda: ComandaDetail | null;
  auditoriaComandaId: string | null;
  auditoria: AuditoriaRecord[];
  metrics: ProgressMetrics | null;
  roles: RoleInfo[];
  clientes: ClienteRecord[];
  proyectos: ProyectoRecord[];
  materiales: MaterialRecord[];
  trabajadores: WorkerSummary[];

  statusFilter: string;
  priorityFilter: string;
  searchQuery: string;
  showOperativeCreator: boolean;
  prefillFromQuote: QuotePrefillPayload | null;
  costsSubTab: 'local' | 'sqlite';
  editingMaterialId: string | null;
}

export interface OperationsUseCases {
  loginUser: LoginUser;
  logoutUser: LogoutUser;
  restoreSession: RestoreSession;
  lookupPublicComanda: LookupPublicComanda;
  listComandas: ListComandas;
  getComandaDetail: GetComandaDetail;
  createComanda: CreateComanda;
  updateItemStatus: UpdateComandaItemStatus;
  addAdjunto: AddComandaAttachment;
  listAuditoria: ListComandaAudit;
  getProgressMetrics: GetProgressMetrics;
  listCatalog: ListCatalog;
  createCliente: CreateCliente;
  createProyecto: CreateProyecto;
  saveMaterial: SaveMaterial;
  saveTrabajador: SaveTrabajador;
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
 * bandeja operativa por rol, tablero administrador y catálogos SQLite/Demo.
 * Mantiene `AppStore.ts` 100% intacto y compatible con tests existentes.
 */
export class OperationsStore {
  private state: OperationsState;
  private readonly listeners = new Set<OpsListener>();
  private readonly toastListeners = new Set<ToastListener>();

  constructor(
    private readonly uc: OperationsUseCases,
    backendMode: OperationsBackendMode,
  ) {
    this.state = {
      page: 'landing',
      backendMode,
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
      auditoriaComandaId: null,
      auditoria: [],
      metrics: null,
      roles: [],
      clientes: [],
      proyectos: [],
      materiales: [],
      trabajadores: [],

      statusFilter: 'todas',
      priorityFilter: 'todas',
      searchQuery: '',
      showOperativeCreator: false,
      prefillFromQuote: null,
      costsSubTab: 'local',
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
      this.commit({
        user: null,
        page: 'login',
        authError: 'Tu sesión expiró. Por favor vuelve a iniciar sesión.',
        comandas: [],
        selectedComanda: null,
        selectedComandaId: null,
        metrics: null,
        auditoria: [],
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

    // Guardas estrictas de navegación según espacio/rol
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
    if (page === 'taller' && !user) {
      this.commit({ page: 'login' });
      return;
    }
    if (page === 'operaciones' && !user) {
      this.commit({ page: 'login' });
      return;
    }

    const patch: Partial<OperationsState> = { page };
    if (page !== 'cliente' && this.state.clientReadonlyMode) {
      patch.clientReadonlyMode = false;
    }
    if (page === 'cotizador' || page === 'operaciones') {
      if (page === 'operaciones') {
        patch.tallerReturnPage = null;
      }
    }
    this.commit(patch);
  }

  setOpsSubTab(opsSubTab: OperationsSubTab): void {
    this.commit({ opsSubTab, opsError: null });
    if (opsSubTab === 'auditoria' && this.state.user?.esAdmin) {
      const targetId = this.state.auditoriaComandaId ?? this.state.selectedComandaId ?? this.state.comandas[0]?.id ?? null;
      if (targetId) {
        void this.loadAuditoria(targetId);
      }
    }
  }

  setCostsSubTab(costsSubTab: 'local' | 'sqlite'): void {
    this.commit({ costsSubTab });
  }

  setFilters(patch: Partial<Pick<OperationsState, 'statusFilter' | 'priorityFilter' | 'searchQuery'>>): void {
    this.commit(patch);
  }

  setShowOperativeCreator(show: boolean): void {
    this.commit({ showOperativeCreator: show });
  }

  setEditingMaterialId(id: string | null): void {
    this.commit({ editingMaterialId: id });
  }

  openCreateFromQuote(payload: QuotePrefillPayload): void {
    if (!this.state.user?.esAdmin) {
      this.notify('Solo el administrador puede crear comandas desde el Cotizador 3D.', 'error');
      return;
    }
    this.commit({
      page: 'operaciones',
      opsSubTab: 'crear',
      prefillFromQuote: payload,
      opsError: null,
    });
    void this.refreshOperationsData();
  }

  clearQuotePrefill(): void {
    this.commit({ prefillFromQuote: null });
  }

  enterPublic3D(): void {
    if (!this.state.publicComanda) return;
    this.commit({ clientReadonlyMode: true, page: 'cliente' });
  }

  exitPublic3D(): void {
    this.commit({ clientReadonlyMode: false, page: 'consulta' });
  }

  enterTallerForComanda(comanda: { id: string; codigo: string; titulo: string }): void {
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

  clearPublicLookup(): void {
    this.commit({ publicComanda: null, publicError: null, publicCodigo: '' });
  }

  setPublicCodigo(codigo: string): void {
    this.commit({ publicCodigo: codigo });
  }

  async restoreSession(): Promise<void> {
    try {
      const user = await this.uc.restoreSession.execute();
      if (!user) {
        this.commit({ user: null, page: 'landing' });
        return;
      }
      this.commit({
        user,
        page: 'operaciones',
        opsSubTab: user.esAdmin ? 'resumen' : 'comandas',
      });
      await this.refreshOperationsData();
    } catch {
      this.commit({ user: null, page: 'landing' });
    }
  }

  async login(usuario: string, password: string): Promise<boolean> {
    if (!usuario.trim() || !password) {
      this.commit({ authError: 'Ingresa tu usuario y contraseña.' });
      return false;
    }
    this.commit({ authLoading: true, authError: null });
    try {
      const result = await this.uc.loginUser.execute(usuario, password);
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
      // Ignore logout network error; local token is cleared in use case finally
    }
    this.commit({
      user: null,
      page: 'landing',
      authError: null,
      opsError: null,
      comandas: [],
      selectedComanda: null,
      selectedComandaId: null,
      auditoria: [],
      auditoriaComandaId: null,
      metrics: null,
      roles: [],
      clientes: [],
      proyectos: [],
      materiales: [],
      trabajadores: [],
      tallerActiveComanda: null,
      tallerReturnPage: null,
      clientReadonlyMode: false,
      prefillFromQuote: null,
      showOperativeCreator: false,
      editingMaterialId: null,
    });
    this.notify('Sesión cerrada correctamente.', 'info');
  }

  async lookupComanda(rawCodigo: string): Promise<void> {
    const codigo = rawCodigo.trim().toUpperCase();
    if (!codigo) {
      this.commit({ publicError: 'Escribe el número de comanda (ej. CMD-2026-0001).', publicComanda: null });
      return;
    }
    this.commit({ publicCodigo: codigo, publicLoading: true, publicError: null, publicComanda: null });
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
      const [comandas, metrics, catalog] = await Promise.all([
        this.uc.listComandas.execute(),
        user.esAdmin ? this.uc.getProgressMetrics.execute() : Promise.resolve(null),
        canLoadCatalog ? this.uc.listCatalog.execute(user.esAdmin) : Promise.resolve(null),
      ]);

      const nextSelectedId =
        this.state.selectedComandaId && comandas.some((c) => c.id === this.state.selectedComandaId)
          ? this.state.selectedComandaId
          : comandas[0]?.id ?? null;

      let selectedComanda: ComandaDetail | null = null;
      if (nextSelectedId) {
        selectedComanda = await this.uc.getComandaDetail.execute(nextSelectedId);
      }

      const patch: Partial<OperationsState> = {
        opsLoading: false,
        comandas,
        selectedComandaId: nextSelectedId,
        selectedComanda,
        metrics,
      };
      if (catalog) {
        patch.roles = catalog.roles;
        patch.clientes = catalog.clientes;
        patch.proyectos = catalog.proyectos;
        patch.materiales = catalog.materiales;
        if (catalog.trabajadores) patch.trabajadores = catalog.trabajadores;
      }
      this.commit(patch);

      if (user.esAdmin && this.state.opsSubTab === 'auditoria') {
        const targetAuditId = this.state.auditoriaComandaId ?? nextSelectedId;
        if (targetAuditId) {
          await this.loadAuditoria(targetAuditId);
        }
      }
    } catch (err) {
      if (this.handleUnauthorized(err)) return;
      this.commit({ opsLoading: false, opsError: errorMessageOf(err, 'No se pudieron cargar los datos operativos.') });
    }
  }

  async selectComanda(id: string): Promise<void> {
    if (!id) return;
    this.commit({ selectedComandaId: id, opsLoading: true, opsError: null });
    try {
      const detail = await this.uc.getComandaDetail.execute(id);
      this.commit({ selectedComanda: detail, opsLoading: false });
      if (this.state.user?.esAdmin && this.state.opsSubTab === 'auditoria') {
        await this.loadAuditoria(id);
      }
    } catch (err) {
      if (this.handleUnauthorized(err)) return;
      this.commit({ opsLoading: false, opsError: errorMessageOf(err, 'No se pudo cargar el detalle de la comanda.') });
    }
  }

  async loadAuditoria(comandaId: string): Promise<void> {
    if (!this.state.user?.esAdmin) return;
    this.commit({ auditoriaComandaId: comandaId, opsLoading: true });
    try {
      const auditoria = await this.uc.listAuditoria.execute(comandaId);
      this.commit({ auditoria, opsLoading: false });
    } catch (err) {
      if (this.handleUnauthorized(err)) return;
      this.commit({ opsLoading: false, opsError: errorMessageOf(err, 'No se pudo cargar la auditoría.') });
    }
  }

  async updateItemStatus(comandaId: string, itemId: string, estado: ItemStatus, nota?: string): Promise<void> {
    try {
      const updated = await this.uc.updateItemStatus.execute(comandaId, itemId, estado, nota);
      const comandas = await this.uc.listComandas.execute();
      const metrics = this.state.user?.esAdmin ? await this.uc.getProgressMetrics.execute() : this.state.metrics;
      this.commit({
        selectedComanda: updated,
        selectedComandaId: updated.id,
        comandas,
        metrics,
      });
      this.notify(`Etapa actualizada a "${estado.replace('_', ' ')}".`, 'success');
    } catch (err) {
      if (this.handleUnauthorized(err)) return;
      this.notify(errorMessageOf(err, 'No se pudo actualizar la etapa.'), 'error');
    }
  }

  async addAdjunto(comandaId: string, input: CreateAdjuntoInput): Promise<boolean> {
    try {
      await this.uc.addAdjunto.execute(comandaId, input);
      const updated = await this.uc.getComandaDetail.execute(comandaId);
      this.commit({ selectedComanda: updated });
      this.notify('Enlace adjunto agregado correctamente.', 'success');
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
        prefillFromQuote: null,
      });
      this.notify(`Comanda ${created.codigo} creada con éxito.`, 'success');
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

  async updateMaterial(id: string, input: UpdateMaterialInput): Promise<boolean> {
    try {
      const updated = await this.uc.saveMaterial.update(id, input);
      this.commit({
        materiales: this.state.materiales.map((m) => (m.id === id ? updated : m)),
        editingMaterialId: null,
      });
      this.notify(`Material "${updated.nombre}" actualizado (snapshots históricos intactos).`, 'success');
      return true;
    } catch (err) {
      if (this.handleUnauthorized(err)) return false;
      this.notify(errorMessageOf(err, 'No se pudo actualizar el material.'), 'error');
      return false;
    }
  }

  async createTrabajador(input: CreateTrabajadorInput): Promise<boolean> {
    try {
      const created = await this.uc.saveTrabajador.create(input);
      this.commit({ trabajadores: [...this.state.trabajadores, created] });
      this.notify(`Trabajador "${created.nombre}" creado.`, 'success');
      return true;
    } catch (err) {
      if (this.handleUnauthorized(err)) return false;
      this.notify(errorMessageOf(err, 'No se pudo crear el trabajador.'), 'error');
      return false;
    }
  }

  async updateTrabajador(id: string, input: UpdateTrabajadorInput): Promise<boolean> {
    try {
      const updated = await this.uc.saveTrabajador.update(id, input);
      const metrics = this.state.user?.esAdmin ? await this.uc.getProgressMetrics.execute() : this.state.metrics;
      this.commit({
        trabajadores: this.state.trabajadores.map((w) => (w.id === id ? updated : w)),
        metrics,
      });
      this.notify(`Trabajador "${updated.nombre}" actualizado.`, 'success');
      return true;
    } catch (err) {
      if (this.handleUnauthorized(err)) return false;
      this.notify(errorMessageOf(err, 'No se pudo actualizar el trabajador.'), 'error');
      return false;
    }
  }
}
