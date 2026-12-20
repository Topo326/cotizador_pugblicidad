import type {
  AttachmentType,
  ComandaDetail,
  ComandaPriority,
  ComandaTipoTrabajo,
  CreateAdjuntoInput,
  CreateComandaItemInput,
  CreateComandaMaterialInput,
  RoleCode,
} from '../../domain/model/operations';
import { escapeHtml, formatUSD } from '../../shared/format';
import {
  parseSignSpecJson,
  type OperationsState,
  type OperationsSubTab,
  type QuotePrefillPayload,
} from '../state/OperationsStore';

const STATUS_LABELS: Record<string, string> = {
  pendiente: 'Pendiente',
  en_progreso: 'En progreso',
  lista: 'Lista',
  entregada: 'Entregada',
  cancelada: 'Cancelada',
  completado: 'Completado',
};

const PRIORITY_LABELS: Record<string, string> = {
  baja: 'Baja',
  normal: 'Normal',
  alta: 'Alta',
  urgente: 'Urgente',
};

const TIPO_OPTIONS: Array<{ value: ComandaTipoTrabajo; label: string }> = [
  { value: 'fachada', label: 'Fachada ACM' },
  { value: 'corporeos', label: 'Corpóreos 3D' },
  { value: 'cajaluz', label: 'Caja de luz' },
  { value: 'neon', label: 'Neón Flex' },
  { value: 'banner', label: 'Banner' },
  { value: 'sticker', label: 'Sticker' },
  { value: 'pendon', label: 'Pendón' },
  { value: 'dtf', label: 'DTF Textil' },
  { value: 'plotter', label: 'Plotter' },
  { value: 'otro', label: 'Otro' },
];

const ADJUNTO_TIPOS: Array<{ value: AttachmentType; label: string }> = [
  { value: 'arte', label: 'Arte final' },
  { value: 'plano', label: 'Plano / medidas' },
  { value: 'foto_sitio', label: 'Foto de sitio' },
  { value: 'referencia', label: 'Referencia' },
  { value: 'entrega', label: 'Evidencia de entrega' },
  { value: 'otro', label: 'Otro' },
];

interface DraftChecklistRow {
  titulo: string;
  descripcion: string;
  rolCodigo: RoleCode;
  trabajadorAsignadoId: string;
  visibleCliente: boolean;
}

interface DraftMaterialRow {
  materialId: string;
  cantidad: number;
}

interface DraftAdjuntoRow {
  nombre: string;
  url: string;
  tipo: AttachmentType;
  visibleCliente: boolean;
}

function statusBadgeClass(status: string): string {
  if (status === 'completado' || status === 'lista' || status === 'entregada') return 'badge-good';
  if (status === 'en_progreso') return 'badge-progress';
  if (status === 'cancelada') return 'badge-danger';
  return 'badge-muted';
}

function priorityBadgeClass(prio: string): string {
  if (prio === 'urgente') return 'badge-danger';
  if (prio === 'alta') return 'badge-warn';
  if (prio === 'baja') return 'badge-muted';
  return 'badge-sky';
}

function safeHref(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '#';
  } catch {
    return '#';
  }
}

function formatDateShort(iso: string | null): string {
  if (!iso) return 'Sin fecha';
  try {
    return new Date(iso).toLocaleDateString('es-ES', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return iso;
  }
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('es-ES', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export class OperationsPanelView {
  private readonly container: HTMLElement;
  private readonly materialsContainer: HTMLElement;

  // Draft rows inside the comanda creator form
  private draftItems: DraftChecklistRow[] = [
    { titulo: 'Revisión de arte y medidas', descripcion: '', rolCodigo: 'disenador', trabajadorAsignadoId: '', visibleCliente: true },
    { titulo: 'Fabricación / producción principal', descripcion: '', rolCodigo: 'fabricador', trabajadorAsignadoId: '', visibleCliente: true },
    { titulo: 'Armado y control de calidad', descripcion: '', rolCodigo: 'armador', trabajadorAsignadoId: '', visibleCliente: true },
    { titulo: 'Instalación / entrega final', descripcion: '', rolCodigo: 'instalador', trabajadorAsignadoId: '', visibleCliente: true },
  ];
  private draftMaterials: DraftMaterialRow[] = [];
  private draftAdjuntos: DraftAdjuntoRow[] = [];
  private lastPrefillKey: string | null = null;
  private formTitulo = '';
  private formTipo: ComandaTipoTrabajo = 'fachada';
  private formPrioridad: ComandaPriority = 'normal';
  private formFechaEntrega = '';
  private formResumenPublico = '';
  private formNotasInternas = '';
  private formSpec3dJson = '';
  private formCostoDirecto = '';
  private formMargenPct = '45';
  private formPrecioVenta = '';
  private formProyectoId = '';

  constructor(container: HTMLElement, materialsContainer: HTMLElement) {
    this.container = container;
    this.materialsContainer = materialsContainer;
  }

  applyQuotePrefill(prefill: QuotePrefillPayload | null): void {
    if (!prefill) {
      this.lastPrefillKey = null;
      return;
    }
    const key = `${prefill.titulo}|${prefill.precioVentaUsd}|${prefill.especificacion3dJson.length}`;
    if (this.lastPrefillKey === key) return;
    this.lastPrefillKey = key;

    this.formTitulo = prefill.titulo;
    this.formTipo = prefill.tipoTrabajo;
    this.formResumenPublico = prefill.resumenPublico;
    this.formSpec3dJson = prefill.especificacion3dJson;
    this.formCostoDirecto = prefill.costoDirectoUsd.toFixed(2);
    this.formMargenPct = String(prefill.margenPct);
    this.formPrecioVenta = prefill.precioVentaUsd.toFixed(2);
  }

  syncCreatorFieldsFromDom(): void {
    const readVal = (id: string): string | null => {
      const el = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
      return el ? el.value : null;
    };
    const proyecto = readVal('cmd-proyecto');
    if (proyecto !== null) this.formProyectoId = proyecto;
    const titulo = readVal('cmd-titulo');
    if (titulo !== null) this.formTitulo = titulo;
    const tipo = readVal('cmd-tipo') as ComandaTipoTrabajo | null;
    if (tipo) this.formTipo = tipo;
    const prio = readVal('cmd-prioridad') as ComandaPriority | null;
    if (prio) this.formPrioridad = prio;
    const fecha = readVal('cmd-fecha');
    if (fecha !== null) this.formFechaEntrega = fecha;
    const resumen = readVal('cmd-resumen');
    if (resumen !== null) this.formResumenPublico = resumen;
    const notas = readVal('cmd-notas');
    if (notas !== null) this.formNotasInternas = notas;
    const spec = readVal('cmd-spec3d');
    if (spec !== null) this.formSpec3dJson = spec;
    const costo = readVal('cmd-costo');
    if (costo !== null) this.formCostoDirecto = costo;
    const margen = readVal('cmd-margen');
    if (margen !== null) this.formMargenPct = margen;
    const precio = readVal('cmd-precio');
    if (precio !== null) this.formPrecioVenta = precio;

    // Sync draft items
    this.draftItems = this.draftItems.map((row, idx) => ({
      titulo: readVal(`draft-item-title-${idx}`) ?? row.titulo,
      descripcion: readVal(`draft-item-desc-${idx}`) ?? row.descripcion,
      rolCodigo: (readVal(`draft-item-role-${idx}`) as RoleCode) ?? row.rolCodigo,
      trabajadorAsignadoId: readVal(`draft-item-worker-${idx}`) ?? row.trabajadorAsignadoId,
      visibleCliente:
        (document.getElementById(`draft-item-vis-${idx}`) as HTMLInputElement | null)?.checked ?? row.visibleCliente,
    }));

    // Sync draft materials
    this.draftMaterials = this.draftMaterials.map((row, idx) => ({
      materialId: readVal(`draft-mat-id-${idx}`) ?? row.materialId,
      cantidad: Number(readVal(`draft-mat-qty-${idx}`) ?? row.cantidad) || 1,
    }));

    // Sync draft adjuntos
    this.draftAdjuntos = this.draftAdjuntos.map((row, idx) => ({
      nombre: readVal(`draft-adj-name-${idx}`) ?? row.nombre,
      url: readVal(`draft-adj-url-${idx}`) ?? row.url,
      tipo: (readVal(`draft-adj-type-${idx}`) as AttachmentType) ?? row.tipo,
      visibleCliente:
        (document.getElementById(`draft-adj-vis-${idx}`) as HTMLInputElement | null)?.checked ?? row.visibleCliente,
    }));
  }

  addDraftItem(): void {
    this.syncCreatorFieldsFromDom();
    this.draftItems.push({ titulo: '', descripcion: '', rolCodigo: 'ayudante_auxiliar', trabajadorAsignadoId: '', visibleCliente: true });
  }

  removeDraftItem(index: number): void {
    this.syncCreatorFieldsFromDom();
    this.draftItems.splice(index, 1);
  }

  addDraftMaterial(defaultMaterialId: string): void {
    this.syncCreatorFieldsFromDom();
    this.draftMaterials.push({ materialId: defaultMaterialId, cantidad: 1 });
  }

  removeDraftMaterial(index: number): void {
    this.syncCreatorFieldsFromDom();
    this.draftMaterials.splice(index, 1);
  }

  addDraftAdjunto(): void {
    this.syncCreatorFieldsFromDom();
    this.draftAdjuntos.push({ nombre: '', url: '', tipo: 'arte', visibleCliente: true });
  }

  removeDraftAdjunto(index: number): void {
    this.syncCreatorFieldsFromDom();
    this.draftAdjuntos.splice(index, 1);
  }

  resetCreatorDraft(): void {
    this.formTitulo = '';
    this.formTipo = 'fachada';
    this.formPrioridad = 'normal';
    this.formFechaEntrega = '';
    this.formResumenPublico = '';
    this.formNotasInternas = '';
    this.formSpec3dJson = '';
    this.formCostoDirecto = '';
    this.formMargenPct = '45';
    this.formPrecioVenta = '';
    this.lastPrefillKey = null;
    this.draftMaterials = [];
    this.draftAdjuntos = [];
    this.draftItems = [
      { titulo: 'Revisión de arte y medidas', descripcion: '', rolCodigo: 'disenador', trabajadorAsignadoId: '', visibleCliente: true },
      { titulo: 'Fabricación / producción principal', descripcion: '', rolCodigo: 'fabricador', trabajadorAsignadoId: '', visibleCliente: true },
      { titulo: 'Armado y control de calidad', descripcion: '', rolCodigo: 'armador', trabajadorAsignadoId: '', visibleCliente: true },
      { titulo: 'Instalación / entrega final', descripcion: '', rolCodigo: 'instalador', trabajadorAsignadoId: '', visibleCliente: true },
    ];
  }

  collectCreateComandaPayload(includeFinancials: boolean): {
    proyectoId: string;
    titulo: string;
    tipoTrabajo: ComandaTipoTrabajo;
    prioridad: ComandaPriority;
    fechaEntregaEstimada: string | null;
    resumenPublico: string | null;
    notasInternas: string | null;
    especificacion3dJson: string | null;
    costoDirectoUsd?: number;
    margenPct?: number;
    precioVentaUsd?: number;
    items: CreateComandaItemInput[];
    materiales?: CreateComandaMaterialInput[];
    adjuntos: CreateAdjuntoInput[];
  } | null {
    this.syncCreatorFieldsFromDom();
    const proyectoId = this.formProyectoId.trim();
    const titulo = this.formTitulo.trim();
    if (!proyectoId || !titulo) return null;

    const items: CreateComandaItemInput[] = this.draftItems
      .filter((r) => r.titulo.trim().length > 0)
      .map((r) => ({
        titulo: r.titulo.trim(),
        descripcion: r.descripcion.trim() || null,
        rolCodigo: r.rolCodigo,
        trabajadorAsignadoId: r.trabajadorAsignadoId || null,
        visibleCliente: r.visibleCliente,
      }));

    const adjuntos: CreateAdjuntoInput[] = this.draftAdjuntos
      .filter((r) => r.nombre.trim().length > 0 && r.url.trim().length > 0)
      .map((r) => ({
        nombre: r.nombre.trim(),
        url: r.url.trim(),
        proveedor: r.url.toLowerCase().includes('dropbox') ? 'dropbox' : r.url.toLowerCase().includes('drive') ? 'google_drive' : 'externo',
        tipo: r.tipo,
        visibleCliente: r.visibleCliente,
      }));

    const base = {
      proyectoId,
      titulo,
      tipoTrabajo: this.formTipo,
      prioridad: this.formPrioridad,
      fechaEntregaEstimada: this.formFechaEntrega ? new Date(this.formFechaEntrega).toISOString() : null,
      resumenPublico: this.formResumenPublico.trim() || null,
      notasInternas: this.formNotasInternas.trim() || null,
      especificacion3dJson: includeFinancials && this.formSpec3dJson.trim() ? this.formSpec3dJson.trim() : null,
      items,
      adjuntos,
    };

    if (!includeFinancials) return base;

    const materiales: CreateComandaMaterialInput[] = this.draftMaterials
      .filter((m) => m.materialId && m.cantidad > 0)
      .map((m) => ({ materialId: m.materialId, cantidad: m.cantidad }));

    return {
      ...base,
      costoDirectoUsd: Math.max(0, Number(this.formCostoDirecto) || 0),
      margenPct: Math.max(0, Number(this.formMargenPct) || 0),
      precioVentaUsd: Math.max(0, Number(this.formPrecioVenta) || 0),
      materiales,
    };
  }

  render(state: OperationsState): void {
    const user = state.user;
    if (!user) {
      this.container.innerHTML = '';
      this.materialsContainer.innerHTML = '';
      return;
    }

    if (user.esAdmin) {
      this.applyQuotePrefill(state.prefillFromQuote);
      this.container.innerHTML = this.renderAdminPanel(state);
      this.materialsContainer.innerHTML = this.renderMaterialsCatalog(state);
    } else {
      this.container.innerHTML = this.renderOperativePanel(state);
      this.materialsContainer.innerHTML = '';
    }
  }

  private renderOperativePanel(state: OperationsState): string {
    const user = state.user!;
    const canCreateNoCosts = user.puedeCrearComandas && !user.puedeVerCostos;

    const filtered = this.filterComandas(state);
    const totalPending = state.comandas.filter((c) => c.estado === 'pendiente').length;
    const totalProgress = state.comandas.filter((c) => c.estado === 'en_progreso').length;
    const totalDone = state.comandas.filter((c) => c.estado === 'lista' || c.estado === 'entregada').length;

    const headerHtml = `
      <div class="card card-accent ops-header">
        <div>
          <div class="row wrap">
            <span class="pill">${escapeHtml(user.rolNombre)}</span>
            <span class="badge ${state.backendMode === 'api' ? 'badge-good' : 'badge-warn'}">
              ${state.backendMode === 'api' ? 'SQLite Live' : 'Modo Demo'}
            </span>
          </div>
          <h2 class="tv-title">Mi Bandeja — ${escapeHtml(user.nombre)}</h2>
          <p class="muted small">
            Mostrando únicamente comandas asignadas a tu rol operativo (<strong>${escapeHtml(user.rolNombre)}</strong>).
            Los costos y márgenes internos están ocultos por permisos.
          </p>
        </div>
        <div class="row wrap">
          ${
            canCreateNoCosts
              ? `<button type="button" class="btn btn-primary" data-action="toggle-op-creator">
                  ${state.showOperativeCreator ? 'Cerrar formulario' : '＋ Nueva Comanda (sin costos)'}
                </button>`
              : ''
          }
          <button type="button" class="btn btn-ghost" data-action="ops-refresh">↻ Actualizar</button>
        </div>
      </div>

      <div class="kpi-row kpi-4">
        <div class="stat"><span>En mi bandeja</span><b>${state.comandas.length}</b></div>
        <div class="stat"><span>Pendientes</span><b class="warn">${totalPending}</b></div>
        <div class="stat"><span>En progreso</span><b class="accent">${totalProgress}</b></div>
        <div class="stat"><span>Listas / Entregadas</span><b class="good">${totalDone}</b></div>
      </div>
    `;

    const creatorHtml =
      canCreateNoCosts && state.showOperativeCreator
        ? `<div class="card card-accent">${this.renderComandaCreator(state, false)}</div>`
        : '';

    const errorHtml = state.opsError
      ? `<div class="alert alert-danger">${escapeHtml(state.opsError)}</div>`
      : '';

    const listDetailHtml = `
      <div class="ops-toolbar card">
        <div class="row wrap between">
          <div class="row wrap">
            <input type="text" id="ops-search" class="inp inp-sm" placeholder="Buscar código o título…" value="${escapeHtml(state.searchQuery)}" />
            <select id="ops-filter-status" class="inp inp-sm">
              <option value="todas" ${state.statusFilter === 'todas' ? 'selected' : ''}>Todos los estados</option>
              <option value="pendiente" ${state.statusFilter === 'pendiente' ? 'selected' : ''}>Pendiente</option>
              <option value="en_progreso" ${state.statusFilter === 'en_progreso' ? 'selected' : ''}>En progreso</option>
              <option value="lista" ${state.statusFilter === 'lista' ? 'selected' : ''}>Lista</option>
              <option value="entregada" ${state.statusFilter === 'entregada' ? 'selected' : ''}>Entregada</option>
            </select>
            <select id="ops-filter-priority" class="inp inp-sm">
              <option value="todas" ${state.priorityFilter === 'todas' ? 'selected' : ''}>Todas las prioridades</option>
              <option value="urgente" ${state.priorityFilter === 'urgente' ? 'selected' : ''}>Urgente</option>
              <option value="alta" ${state.priorityFilter === 'alta' ? 'selected' : ''}>Alta</option>
              <option value="normal" ${state.priorityFilter === 'normal' ? 'selected' : ''}>Normal</option>
              <option value="baja" ${state.priorityFilter === 'baja' ? 'selected' : ''}>Baja</option>
            </select>
          </div>
          <span class="muted tiny">${filtered.length} comanda(s)</span>
        </div>
      </div>

      <div class="ops-split">
        <div class="ops-list">
          ${
            filtered.length === 0
              ? `<div class="card empty-state"><p class="muted small">No tienes comandas asignadas con estos filtros.</p></div>`
              : filtered
                  .map((c) => this.renderComandaCard(c, c.id === state.selectedComandaId, false))
                  .join('')
          }
        </div>
        <div class="ops-detail">
          ${
            state.selectedComanda
              ? this.renderComandaDetail(state.selectedComanda, state, false)
              : `<div class="card empty-state"><p class="muted small">Selecciona una comanda para ver sus etapas y archivos de taller.</p></div>`
          }
        </div>
      </div>
    `;

    return `${headerHtml}${errorHtml}${creatorHtml}${listDetailHtml}`;
  }

  private renderAdminPanel(state: OperationsState): string {
    const subTabs: Array<{ id: OperationsSubTab; label: string }> = [
      { id: 'resumen', label: 'Resumen & Métricas' },
      { id: 'comandas', label: `Comandas (${state.comandas.length})` },
      { id: 'crear', label: '＋ Nueva Comanda' },
      { id: 'auditoria', label: 'Auditoría' },
      { id: 'equipo', label: `Equipo & Roles (${state.trabajadores.length})` },
    ];

    const subNav = `
      <div class="card card-accent ops-header">
        <div>
          <div class="row wrap">
            <span class="pill">ADMINISTRADOR</span>
            <span class="badge ${state.backendMode === 'api' ? 'badge-good' : 'badge-warn'}">
              ${state.backendMode === 'api' ? 'SQLite Live' : 'Modo Demo (localStorage)'}
            </span>
          </div>
          <h2 class="tv-title">Tablero de Control &amp; Comandas</h2>
          <p class="muted small">Métricas de avance por comanda, trabajador y rol, gestión financiera, snapshots de costos y auditoría.</p>
        </div>
        <div class="row wrap">
          <button type="button" class="btn btn-primary" data-action="nav-page" data-arg="cotizador">Ir al Cotizador 3D</button>
          <button type="button" class="btn btn-ghost" data-action="ops-refresh">↻ Actualizar</button>
        </div>
      </div>

      <div class="subtab-bar">
        ${subTabs
          .map(
            (t) =>
              `<button type="button" class="subtab-btn ${state.opsSubTab === t.id ? 'is-active' : ''}" data-action="ops-subtab" data-arg="${t.id}">${escapeHtml(t.label)}</button>`,
          )
          .join('')}
      </div>
    `;

    const errorHtml = state.opsError
      ? `<div class="alert alert-danger">${escapeHtml(state.opsError)}</div>`
      : '';

    let body = '';
    switch (state.opsSubTab) {
      case 'resumen':
        body = this.renderAdminSummary(state);
        break;
      case 'comandas':
        body = this.renderAdminComandas(state);
        break;
      case 'crear':
        body = `<div class="card card-accent">${this.renderComandaCreator(state, true)}</div>`;
        break;
      case 'auditoria':
        body = this.renderAdminAudit(state);
        break;
      case 'equipo':
        body = this.renderAdminTeam(state);
        break;
    }

    return `${subNav}${errorHtml}${body}`;
  }

  private renderAdminSummary(state: OperationsState): string {
    const m = state.metrics;
    if (!m) {
      return `<div class="card empty-state"><p class="muted small">Cargando métricas de avance…</p></div>`;
    }

    return `
      <div class="kpi-row kpi-5">
        <div class="stat"><span>Total Comandas</span><b>${m.resumen.totalComandas}</b></div>
        <div class="stat"><span>En Progreso</span><b class="accent">${m.resumen.comandasEnProgreso}</b></div>
        <div class="stat"><span>Listas / Entregadas</span><b class="good">${m.resumen.comandasListas}</b></div>
        <div class="stat"><span>Avance Promedio</span><b class="accent">${m.resumen.progresoPromedioPct}%</b></div>
        <div class="stat"><span>Etapas Completadas</span><b class="good">${m.resumen.itemsCompletados} / ${m.resumen.totalItems}</b></div>
      </div>

      <div class="card">
        <div class="row between wrap">
          <h3 class="card-title big-title">% de avance por comanda / proyecto</h3>
          <button type="button" class="btn-mini" data-action="ops-subtab" data-arg="comandas">Gestionar todas →</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Código</th>
                <th>Proyecto / Comanda</th>
                <th>Cliente</th>
                <th>Estado</th>
                <th>Prioridad</th>
                <th>Etapas</th>
                <th>Avance</th>
                <th>Venta USD</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${m.porComanda
                .map(
                  (c) => `
                    <tr>
                      <td><b class="accent">${escapeHtml(c.codigo)}</b></td>
                      <td><b>${escapeHtml(c.titulo)}</b><span class="muted tiny block">${escapeHtml(c.proyectoNombre)}</span></td>
                      <td class="small">${escapeHtml(c.clienteNombre)}</td>
                      <td><span class="badge ${statusBadgeClass(c.estado)}">${escapeHtml(STATUS_LABELS[c.estado] ?? c.estado)}</span></td>
                      <td><span class="badge ${priorityBadgeClass(c.prioridad)}">${escapeHtml(PRIORITY_LABELS[c.prioridad] ?? c.prioridad)}</span></td>
                      <td class="small">${c.itemsCompletados}/${c.itemsTotal}</td>
                      <td class="bar-cell">
                        <div class="row"><div class="progress-track"><div class="progress-fill" style="width:${c.progresoPct}%"></div></div><b class="tiny">${c.progresoPct}%</b></div>
                      </td>
                      <td class="small bold">${formatUSD(c.precioVentaUsd)}</td>
                      <td><button type="button" class="btn-mini" data-action="open-comanda-from-metrics" data-id="${escapeHtml(c.id)}">Abrir</button></td>
                    </tr>
                  `,
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="metrics-grid-2">
        <div class="card">
          <h3 class="card-title big-title">% de avance por trabajador</h3>
          <div class="metric-bars">
            ${m.porTrabajador
              .map(
                (w) => `
                  <div class="metric-bar-row">
                    <div class="row between">
                      <div><b class="small">${escapeHtml(w.nombre)}</b> <span class="muted tiny">(${escapeHtml(w.rolNombre)})</span></div>
                      <span class="tiny"><b>${w.progresoPct}%</b> · ${w.completados}/${w.totalAsignados}</span>
                    </div>
                    <div class="progress-track"><div class="progress-fill" style="width:${w.progresoPct}%"></div></div>
                    <div class="muted tiny">Pendientes: ${w.pendientes} · En progreso: ${w.enProgreso} · Completados: ${w.completados}</div>
                  </div>
                `,
              )
              .join('')}
          </div>
        </div>

        <div class="card">
          <h3 class="card-title big-title">% de avance por rol operativo</h3>
          <div class="metric-bars">
            ${m.porRol
              .map(
                (r) => `
                  <div class="metric-bar-row">
                    <div class="row between">
                      <b class="small">${escapeHtml(r.rolNombre)}</b>
                      <span class="tiny"><b>${r.progresoPct}%</b> · ${r.completados}/${r.totalItems}</span>
                    </div>
                    <div class="progress-track"><div class="progress-fill" style="width:${r.progresoPct}%"></div></div>
                    <div class="muted tiny">Pendientes: ${r.pendientes} · En progreso: ${r.enProgreso} · Completados: ${r.completados}</div>
                  </div>
                `,
              )
              .join('')}
          </div>
        </div>
      </div>
    `;
  }

  private renderAdminComandas(state: OperationsState): string {
    const filtered = this.filterComandas(state);
    return `
      <div class="ops-toolbar card">
        <div class="row wrap between">
          <div class="row wrap">
            <input type="text" id="ops-search" class="inp inp-sm" placeholder="Buscar código, cliente o título…" value="${escapeHtml(state.searchQuery)}" />
            <select id="ops-filter-status" class="inp inp-sm">
              <option value="todas" ${state.statusFilter === 'todas' ? 'selected' : ''}>Todos los estados</option>
              <option value="pendiente" ${state.statusFilter === 'pendiente' ? 'selected' : ''}>Pendiente</option>
              <option value="en_progreso" ${state.statusFilter === 'en_progreso' ? 'selected' : ''}>En progreso</option>
              <option value="lista" ${state.statusFilter === 'lista' ? 'selected' : ''}>Lista</option>
              <option value="entregada" ${state.statusFilter === 'entregada' ? 'selected' : ''}>Entregada</option>
              <option value="cancelada" ${state.statusFilter === 'cancelada' ? 'selected' : ''}>Cancelada</option>
            </select>
            <select id="ops-filter-priority" class="inp inp-sm">
              <option value="todas" ${state.priorityFilter === 'todas' ? 'selected' : ''}>Todas las prioridades</option>
              <option value="urgente" ${state.priorityFilter === 'urgente' ? 'selected' : ''}>Urgente</option>
              <option value="alta" ${state.priorityFilter === 'alta' ? 'selected' : ''}>Alta</option>
              <option value="normal" ${state.priorityFilter === 'normal' ? 'selected' : ''}>Normal</option>
              <option value="baja" ${state.priorityFilter === 'baja' ? 'selected' : ''}>Baja</option>
            </select>
          </div>
          <div class="row">
            <span class="muted tiny">${filtered.length} resultado(s)</span>
            <button type="button" class="btn btn-primary btn-sm" data-action="ops-subtab" data-arg="crear">＋ Nueva Comanda</button>
          </div>
        </div>
      </div>

      <div class="ops-split">
        <div class="ops-list">
          ${
            filtered.length === 0
              ? `<div class="card empty-state"><p class="muted small">Sin comandas que coincidan con los filtros.</p><button type="button" class="btn-mini" data-action="ops-clear-filters">Limpiar filtros</button></div>`
              : filtered.map((c) => this.renderComandaCard(c, c.id === state.selectedComandaId, true)).join('')
          }
        </div>
        <div class="ops-detail">
          ${
            state.selectedComanda
              ? this.renderComandaDetail(state.selectedComanda, state, true)
              : `<div class="card empty-state"><p class="muted small">Selecciona una comanda para inspeccionar su detalle.</p></div>`
          }
        </div>
      </div>
    `;
  }

  private renderComandaCard(c: OperationsState['comandas'][number], active: boolean, showFinancials: boolean): string {
    return `
      <button type="button" class="comanda-card ${active ? 'is-active' : ''}" data-action="select-comanda" data-id="${escapeHtml(c.id)}">
        <div class="row between">
          <b class="accent small">${escapeHtml(c.codigo)}</b>
          <span class="badge ${priorityBadgeClass(c.prioridad)}">${escapeHtml(PRIORITY_LABELS[c.prioridad] ?? c.prioridad)}</span>
        </div>
        <div class="comanda-card-title">${escapeHtml(c.titulo)}</div>
        <div class="muted tiny">${escapeHtml(c.clienteNombre)} · ${escapeHtml(c.proyectoNombre)}</div>
        <div class="row between top-gap">
          <span class="badge ${statusBadgeClass(c.estado)}">${escapeHtml(STATUS_LABELS[c.estado] ?? c.estado)}</span>
          <span class="tiny muted">${c.itemsCompletados}/${c.itemsTotal} · <b>${c.progresoPct}%</b></span>
        </div>
        <div class="progress-track sm"><div class="progress-fill" style="width:${c.progresoPct}%"></div></div>
        <div class="row between tiny muted">
          <span>Entrega: ${escapeHtml(formatDateShort(c.fechaEntregaEstimada))}</span>
          ${showFinancials && c.precioVentaUsd !== undefined ? `<b class="good">${formatUSD(c.precioVentaUsd)}</b>` : ''}
        </div>
      </button>
    `;
  }

  private renderComandaDetail(detail: ComandaDetail, state: OperationsState, isAdmin: boolean): string {
    const user = state.user!;
    const validSpec = parseSignSpecJson(detail.especificacion3dJson);

    const financeHtml = isAdmin
      ? `
        <div class="finance-strip">
          <div class="tv-tile"><span>Costo directo</span><b>${formatUSD(detail.costoDirectoUsd ?? 0)}</b></div>
          <div class="tv-tile"><span>Margen</span><b class="accent">${detail.margenPct ?? 0}%</b></div>
          <div class="tv-tile"><span>Precio venta</span><b class="good">${formatUSD(detail.precioVentaUsd ?? 0)}</b></div>
        </div>
      `
      : '';

    const materialsHtml =
      isAdmin && detail.materiales.length > 0
        ? `
          <div class="subcard">
            <h4 class="card-title">Materiales con snapshot de costo</h4>
            <div class="table-wrap">
              <table class="data-table compact">
                <thead><tr><th>Material</th><th>Cant.</th><th>Costo unit. snapshot</th><th>Subtotal</th></tr></thead>
                <tbody>
                  ${detail.materiales
                    .map(
                      (m) => `
                        <tr>
                          <td>${escapeHtml(m.materialNombreSnapshot)}</td>
                          <td>${m.cantidad} ${escapeHtml(m.unidadSnapshot)}</td>
                          <td>${formatUSD(m.costoUnitarioSnapshotUsd ?? 0)}</td>
                          <td><b>${formatUSD(m.subtotalSnapshotUsd ?? 0)}</b></td>
                        </tr>
                      `,
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>
        `
        : '';

    const itemsHtml =
      detail.items.length > 0
        ? detail.items
            .map((item) => {
              const canToggle =
                isAdmin ||
                item.rolCodigo === user.rolCodigo ||
                item.trabajadorAsignadoId === user.id;
              return `
                <div class="check-item ${item.estado === 'completado' ? 'is-done' : item.estado === 'en_progreso' ? 'is-progress' : ''}">
                  <div class="check-item-head">
                    <div>
                      <div class="row wrap">
                        <span class="pill-soft">#${item.orden}</span>
                        <b class="small">${escapeHtml(item.titulo)}</b>
                        <span class="badge badge-sky">${escapeHtml(item.rolNombre)}</span>
                        ${item.visibleCliente ? `<span class="badge badge-good">Visible cliente</span>` : `<span class="badge badge-muted">Interno</span>`}
                      </div>
                      ${item.descripcion ? `<p class="muted tiny m-top-xs">${escapeHtml(item.descripcion)}</p>` : ''}
                      <span class="muted tiny block m-top-xs">
                        ${item.trabajadorAsignadoNombre ? `Asignado a: ${escapeHtml(item.trabajadorAsignadoNombre)} · ` : ''}
                        ${item.actualizadoPorNombre ? `Actualizado por: ${escapeHtml(item.actualizadoPorNombre)}` : ''}
                      </span>
                    </div>
                    <span class="badge ${statusBadgeClass(item.estado)}">${escapeHtml(STATUS_LABELS[item.estado] ?? item.estado)}</span>
                  </div>
                  ${
                    canToggle
                      ? `<div class="check-actions">
                          <button type="button" class="btn-mini ${item.estado === 'pendiente' ? 'is-active' : ''}" data-action="set-item-status" data-comanda="${escapeHtml(detail.id)}" data-item="${escapeHtml(item.id)}" data-status="pendiente">Pendiente</button>
                          <button type="button" class="btn-mini ${item.estado === 'en_progreso' ? 'is-active' : ''}" data-action="set-item-status" data-comanda="${escapeHtml(detail.id)}" data-item="${escapeHtml(item.id)}" data-status="en_progreso">En progreso</button>
                          <button type="button" class="btn-mini ${item.estado === 'completado' ? 'is-active' : ''}" data-action="set-item-status" data-comanda="${escapeHtml(detail.id)}" data-item="${escapeHtml(item.id)}" data-status="completado">✓ Completado</button>
                        </div>`
                      : `<span class="muted tiny">Solo editable por ${escapeHtml(item.rolNombre)}</span>`
                  }
                </div>
              `;
            })
            .join('')
        : `<p class="muted small">Esta comanda no tiene etapas registradas.</p>`;

    const adjuntosHtml =
      detail.adjuntos.length > 0
        ? `<div class="attach-list">
            ${detail.adjuntos
              .map(
                (a) => `
                  <a class="attach-item" href="${escapeHtml(safeHref(a.url))}" target="_blank" rel="noopener noreferrer">
                    <div>
                      <b class="small">${escapeHtml(a.nombre)}</b>
                      <span class="muted tiny block">${escapeHtml(a.proveedor.replace('_', ' ').toUpperCase())} · ${escapeHtml(a.tipo)} · ${a.visibleCliente ? 'Público cliente' : 'Solo taller'}</span>
                    </div>
                    <span class="accent tiny bold">Abrir ↗</span>
                  </a>
                `,
              )
              .join('')}
          </div>`
        : `<p class="muted tiny">Sin adjuntos todavía.</p>`;

    return `
      <div class="card card-accent detail-card">
        <div class="row between wrap">
          <div>
            <div class="row wrap">
              <span class="pill big">${escapeHtml(detail.codigo)}</span>
              <span class="badge ${statusBadgeClass(detail.estado)}">${escapeHtml(STATUS_LABELS[detail.estado] ?? detail.estado)}</span>
              <span class="badge ${priorityBadgeClass(detail.prioridad)}">${escapeHtml(PRIORITY_LABELS[detail.prioridad] ?? detail.prioridad)}</span>
            </div>
            <h3 class="tv-title top-gap">${escapeHtml(detail.titulo)}</h3>
            <p class="muted small">${escapeHtml(detail.clienteNombre)} · ${escapeHtml(detail.proyectoNombre)} · Entrega: ${escapeHtml(formatDateShort(detail.fechaEntregaEstimada))}</p>
          </div>
          <div class="right">
            <span class="tiny upper bold muted block">Avance</span>
            <b class="price accent">${detail.progresoPct}%</b>
          </div>
        </div>

        <div class="progress-track lg"><div class="progress-fill" style="width:${detail.progresoPct}%"></div></div>

        <div class="row wrap">
          ${
            validSpec
              ? `<button type="button" class="btn btn-primary btn-sm" data-action="open-taller-comanda" data-id="${escapeHtml(detail.id)}">Abrir en Modo Taller 3D</button>`
              : ''
          }
          ${
            isAdmin && validSpec
              ? `<button type="button" class="btn btn-ghost btn-sm" data-action="open-client-admin-comanda" data-id="${escapeHtml(detail.id)}">Vista Cliente 3D</button>
                 <button type="button" class="btn btn-ghost btn-sm" data-action="load-quote-from-comanda" data-id="${escapeHtml(detail.id)}">Cargar en Cotizador</button>`
              : ''
          }
          ${
            isAdmin
              ? `<button type="button" class="btn btn-ghost btn-sm" data-action="open-audit-comanda" data-id="${escapeHtml(detail.id)}">Ver Auditoría</button>`
              : ''
          }
        </div>

        ${financeHtml}

        ${
          detail.resumenPublico || detail.notasInternas
            ? `<div class="grid-2">
                <div class="tv-tile"><span>Resumen público (cliente)</span><b class="soft">${escapeHtml(detail.resumenPublico || '—')}</b></div>
                <div class="tv-tile"><span>Notas internas de taller</span><b class="soft">${escapeHtml(detail.notasInternas || '—')}</b></div>
              </div>`
            : ''
        }

        <div class="subcard">
          <h4 class="card-title">Checklist de etapas (${detail.itemsCompletados}/${detail.itemsTotal})</h4>
          <div class="check-list">${itemsHtml}</div>
        </div>

        ${materialsHtml}

        <div class="subcard">
          <h4 class="card-title">Adjuntos y enlaces (Google Drive / Dropbox)</h4>
          ${adjuntosHtml}
          <form id="add-adjunto-form" class="inline-form top-gap" data-comanda-id="${escapeHtml(detail.id)}">
            <input type="text" id="adj-nombre" class="inp inp-sm" placeholder="Nombre (ej. Arte final v2)" required />
            <input type="url" id="adj-url" class="inp inp-sm" placeholder="https://drive.google.com/..." required />
            <select id="adj-tipo" class="inp inp-sm">
              ${ADJUNTO_TIPOS.map((t) => `<option value="${t.value}">${t.label}</option>`).join('')}
            </select>
            <label class="check small"><input type="checkbox" id="adj-visible" checked /> Visible cliente</label>
            <button type="submit" class="btn btn-primary btn-sm">Agregar</button>
          </form>
        </div>
      </div>
    `;
  }

  private renderComandaCreator(state: OperationsState, includeFinancials: boolean): string {
    const projectOptions = state.proyectos
      .map(
        (p) =>
          `<option value="${escapeHtml(p.id)}" ${p.id === this.formProyectoId ? 'selected' : ''}>${escapeHtml(p.codigo)} — ${escapeHtml(p.nombre)} (${escapeHtml(p.clienteNombre)})</option>`,
      )
      .join('');

    const clienteOptions = state.clientes
      .map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.nombre)}${c.empresa ? ` — ${escapeHtml(c.empresa)}` : ''}</option>`)
      .join('');

    const operationalRoles = state.roles.filter((r) => r.codigo !== 'administrador');
    const roleOptionsHtml = (selected: string): string =>
      operationalRoles
        .map(
          (r) => `<option value="${escapeHtml(r.codigo)}" ${r.codigo === selected ? 'selected' : ''}>${escapeHtml(r.nombre)}</option>`,
        )
        .join('');

    const workerOptionsHtml = (selected: string): string =>
      `<option value="">Sin asignar</option>` +
      state.trabajadores
        .filter((w) => w.activo)
        .map(
          (w) =>
            `<option value="${escapeHtml(w.id)}" ${w.id === selected ? 'selected' : ''}>${escapeHtml(w.nombre)} (${escapeHtml(w.rolNombre)})</option>`,
        )
        .join('');

    const matMap = new Map(state.materiales.map((m) => [m.id, m]));
    const activeMats = state.materiales.filter((m) => m.activo);

    const financialsSection = includeFinancials
      ? `
        <div class="subcard">
          <div class="row between wrap">
            <h4 class="card-title">Diseño 3D y costos (snapshot)</h4>
            <button type="button" class="btn-mini is-active" data-action="import-current-quote">Importar del Cotizador 3D actual</button>
          </div>
          <div class="grid-3">
            <div><label class="lbl">Costo directo USD</label><input type="number" id="cmd-costo" min="0" step="0.01" class="inp" value="${escapeHtml(this.formCostoDirecto)}" /></div>
            <div><label class="lbl">Margen %</label><input type="number" id="cmd-margen" min="0" step="0.5" class="inp" value="${escapeHtml(this.formMargenPct)}" /></div>
            <div><label class="lbl">Precio venta USD</label><input type="number" id="cmd-precio" min="0" step="0.01" class="inp" value="${escapeHtml(this.formPrecioVenta)}" /></div>
          </div>
          <div class="top-gap">
            <label class="lbl">Especificación 3D JSON (opcional — se genera al importar del Cotizador)</label>
            <textarea id="cmd-spec3d" class="inp textarea-sm" rows="2" placeholder='{"jobType":"fachada",...}'>${escapeHtml(this.formSpec3dJson)}</textarea>
          </div>

          <div class="divider"></div>
          <div class="row between">
            <span class="lbl m-0">Materiales del catálogo (se guarda snapshot histórico de precio)</span>
            <button type="button" class="btn-mini" data-action="add-draft-mat" ${activeMats.length === 0 ? 'disabled' : ''}>＋ Material</button>
          </div>
          <div class="draft-rows">
            ${this.draftMaterials
              .map((row, idx) => {
                const mat = matMap.get(row.materialId);
                const subtotal = (mat?.costoUnitarioUsd ?? 0) * (row.cantidad || 0);
                return `
                  <div class="draft-row mat-row">
                    <select id="draft-mat-id-${idx}" class="inp inp-sm">
                      ${activeMats
                        .map(
                          (m) =>
                            `<option value="${escapeHtml(m.id)}" ${m.id === row.materialId ? 'selected' : ''}>${escapeHtml(m.nombre)} (${formatUSD(m.costoUnitarioUsd ?? 0)}/${escapeHtml(m.unidad)})</option>`,
                        )
                        .join('')}
                    </select>
                    <input type="number" id="draft-mat-qty-${idx}" class="inp inp-sm" min="0.1" step="0.1" value="${row.cantidad}" />
                    <span class="small good bold">${formatUSD(subtotal)}</span>
                    <button type="button" class="cart-remove" data-action="remove-draft-mat" data-idx="${idx}" title="Quitar">✕</button>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `
      : '';

    return `
      <div class="row between wrap">
        <div>
          <span class="card-title">${includeFinancials ? 'Administrador · Creación completa' : 'Atención al cliente · Sin costos ni márgenes'}</span>
          <h3 class="tv-title">Nueva Comanda</h3>
        </div>
        ${state.prefillFromQuote ? `<span class="badge badge-good">Precargada desde Cotizador 3D</span>` : ''}
      </div>

      <div class="quick-create-grid">
        <form id="quick-cliente-form" class="subcard">
          <h4 class="card-title">Alta rápida de cliente</h4>
          <div class="grid-2">
            <input type="text" id="qc-nombre" class="inp inp-sm" placeholder="Nombre cliente *" required />
            <input type="text" id="qc-empresa" class="inp inp-sm" placeholder="Empresa (opcional)" />
            <input type="text" id="qc-telefono" class="inp inp-sm" placeholder="Teléfono" />
            <input type="email" id="qc-email" class="inp inp-sm" placeholder="Correo" />
          </div>
          <button type="submit" class="btn btn-ghost btn-sm">＋ Crear cliente</button>
        </form>

        <form id="quick-proyecto-form" class="subcard">
          <h4 class="card-title">Alta rápida de proyecto</h4>
          <select id="qp-cliente" class="inp inp-sm" required>
            <option value="">Selecciona cliente…</option>
            ${clienteOptions}
          </select>
          <div class="grid-2">
            <input type="text" id="qp-nombre" class="inp inp-sm" placeholder="Nombre proyecto *" required />
            <input type="date" id="qp-fecha" class="inp inp-sm" />
          </div>
          <button type="submit" class="btn btn-ghost btn-sm">＋ Crear proyecto</button>
        </form>
      </div>

      <form id="create-comanda-form" class="form-stack">
        <div class="grid-2">
          <div>
            <label class="lbl" for="cmd-proyecto">Proyecto asociado *</label>
            <select id="cmd-proyecto" class="inp" required>
              <option value="">Selecciona un proyecto…</option>
              ${projectOptions}
            </select>
          </div>
          <div>
            <label class="lbl" for="cmd-titulo">Título de la comanda *</label>
            <input type="text" id="cmd-titulo" class="inp" placeholder="Ej. Fachada ACM Café Central" value="${escapeHtml(this.formTitulo)}" required />
          </div>
          <div>
            <label class="lbl" for="cmd-tipo">Tipo de trabajo</label>
            <select id="cmd-tipo" class="inp">
              ${TIPO_OPTIONS.map((t) => `<option value="${t.value}" ${t.value === this.formTipo ? 'selected' : ''}>${t.label}</option>`).join('')}
            </select>
          </div>
          <div class="grid-2">
            <div>
              <label class="lbl" for="cmd-prioridad">Prioridad</label>
              <select id="cmd-prioridad" class="inp">
                <option value="baja" ${this.formPrioridad === 'baja' ? 'selected' : ''}>Baja</option>
                <option value="normal" ${this.formPrioridad === 'normal' ? 'selected' : ''}>Normal</option>
                <option value="alta" ${this.formPrioridad === 'alta' ? 'selected' : ''}>Alta</option>
                <option value="urgente" ${this.formPrioridad === 'urgente' ? 'selected' : ''}>Urgente</option>
              </select>
            </div>
            <div>
              <label class="lbl" for="cmd-fecha">Entrega estimada</label>
              <input type="date" id="cmd-fecha" class="inp" value="${escapeHtml(this.formFechaEntrega)}" />
            </div>
          </div>
          <div>
            <label class="lbl" for="cmd-resumen">Resumen público (visible al cliente)</label>
            <textarea id="cmd-resumen" class="inp textarea-sm" rows="2" placeholder="Descripción amigable para seguimiento del cliente…">${escapeHtml(this.formResumenPublico)}</textarea>
          </div>
          <div>
            <label class="lbl" for="cmd-notas">Notas internas (solo equipo de taller)</label>
            <textarea id="cmd-notas" class="inp textarea-sm" rows="2" placeholder="Detalles técnicos, accesos, horarios de montaje…">${escapeHtml(this.formNotasInternas)}</textarea>
          </div>
        </div>

        ${financialsSection}

        <div class="subcard">
          <div class="row between">
            <h4 class="card-title">Etapas del checklist</h4>
            <button type="button" class="btn-mini" data-action="add-draft-item">＋ Etapa</button>
          </div>
          <div class="draft-rows">
            ${this.draftItems
              .map(
                (row, idx) => `
                  <div class="draft-row item-row">
                    <input type="text" id="draft-item-title-${idx}" class="inp inp-sm" placeholder="Título etapa" value="${escapeHtml(row.titulo)}" />
                    <select id="draft-item-role-${idx}" class="inp inp-sm">${roleOptionsHtml(row.rolCodigo)}</select>
                    ${
                      includeFinancials
                        ? `<select id="draft-item-worker-${idx}" class="inp inp-sm">${workerOptionsHtml(row.trabajadorAsignadoId)}</select>`
                        : ''
                    }
                    <label class="check tiny"><input type="checkbox" id="draft-item-vis-${idx}" ${row.visibleCliente ? 'checked' : ''} /> Cliente</label>
                    <button type="button" class="cart-remove" data-action="remove-draft-item" data-idx="${idx}" title="Quitar">✕</button>
                  </div>
                `,
              )
              .join('')}
          </div>
        </div>

        <div class="subcard">
          <div class="row between">
            <h4 class="card-title">Enlaces Google Drive / adjuntos iniciales</h4>
            <button type="button" class="btn-mini" data-action="add-draft-adj">＋ Enlace</button>
          </div>
          <div class="draft-rows">
            ${this.draftAdjuntos
              .map(
                (row, idx) => `
                  <div class="draft-row adj-row">
                    <input type="text" id="draft-adj-name-${idx}" class="inp inp-sm" placeholder="Nombre del archivo" value="${escapeHtml(row.nombre)}" />
                    <input type="url" id="draft-adj-url-${idx}" class="inp inp-sm" placeholder="https://drive.google.com/..." value="${escapeHtml(row.url)}" />
                    <select id="draft-adj-type-${idx}" class="inp inp-sm">
                      ${ADJUNTO_TIPOS.map((t) => `<option value="${t.value}" ${t.value === row.tipo ? 'selected' : ''}>${t.label}</option>`).join('')}
                    </select>
                    <label class="check tiny"><input type="checkbox" id="draft-adj-vis-${idx}" ${row.visibleCliente ? 'checked' : ''} /> Cliente</label>
                    <button type="button" class="cart-remove" data-action="remove-draft-adj" data-idx="${idx}" title="Quitar">✕</button>
                  </div>
                `,
              )
              .join('')}
          </div>
        </div>

        <div class="row between wrap">
          <button type="button" class="btn btn-ghost" data-action="reset-creator-draft">Limpiar borrador</button>
          <button type="submit" class="btn btn-primary btn-lg">Guardar Comanda</button>
        </div>
      </form>
    `;
  }

  private renderAdminAudit(state: OperationsState): string {
    const selectedId = state.auditoriaComandaId ?? state.selectedComandaId ?? state.comandas[0]?.id ?? '';
    return `
      <div class="card">
        <div class="row between wrap">
          <div>
            <h3 class="card-title big-title">Historial de auditoría (auditoria_comandas)</h3>
            <p class="muted small">Trazabilidad cronológica inmutable de cambios de estado, creación y adjuntos.</p>
          </div>
          <select id="audit-comanda-select" class="inp inp-sm">
            ${state.comandas
              .map(
                (c) =>
                  `<option value="${escapeHtml(c.id)}" ${c.id === selectedId ? 'selected' : ''}>${escapeHtml(c.codigo)} — ${escapeHtml(c.titulo)}</option>`,
              )
              .join('')}
          </select>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Fecha</th><th>Actor</th><th>Rol</th><th>Acción</th><th>Transición</th><th>Detalle</th></tr>
            </thead>
            <tbody>
              ${
                state.auditoria.length === 0
                  ? `<tr><td colspan="6" class="muted small">Sin registros de auditoría para esta comanda.</td></tr>`
                  : state.auditoria
                      .map(
                        (a) => `
                          <tr>
                            <td class="tiny">${escapeHtml(formatDateTime(a.creadoEn))}</td>
                            <td class="small"><b>${escapeHtml(a.actorNombre || 'Sistema')}</b></td>
                            <td><span class="badge badge-sky">${escapeHtml(a.actorRolCodigo)}</span></td>
                            <td class="small">${escapeHtml(a.accion)}</td>
                            <td class="tiny">${a.estadoAnterior || a.estadoNuevo ? `${escapeHtml(a.estadoAnterior || '—')} → <b class="accent">${escapeHtml(a.estadoNuevo || '—')}</b>` : '—'}</td>
                            <td class="small muted">${escapeHtml(a.detalle || '—')}</td>
                          </tr>
                        `,
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  private renderAdminTeam(state: OperationsState): string {
    const rolesOptions = state.roles
      .map((r) => `<option value="${escapeHtml(r.codigo)}">${escapeHtml(r.nombre)}</option>`)
      .join('');

    return `
      <div class="card">
        <h3 class="card-title big-title">Gestión de trabajadores y roles</h3>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Nombre</th><th>Usuario</th><th>Correo</th><th>Rol</th><th>Estado</th><th>Acciones</th></tr>
            </thead>
            <tbody>
              ${state.trabajadores
                .map(
                  (w) => `
                    <tr>
                      <td><b>${escapeHtml(w.nombre)}</b></td>
                      <td class="small accent">${escapeHtml(w.usuario)}</td>
                      <td class="tiny muted">${escapeHtml(w.email)}</td>
                      <td>
                        <select class="inp inp-xs" data-action-change="worker-role" data-id="${escapeHtml(w.id)}">
                          ${state.roles
                            .map(
                              (r) =>
                                `<option value="${escapeHtml(r.codigo)}" ${r.codigo === w.rolCodigo ? 'selected' : ''}>${escapeHtml(r.nombre)}</option>`,
                            )
                            .join('')}
                        </select>
                      </td>
                      <td><span class="badge ${w.activo ? 'badge-good' : 'badge-danger'}">${w.activo ? 'Activo' : 'Inactivo'}</span></td>
                      <td>
                        <button type="button" class="btn-mini" data-action="toggle-worker-active" data-id="${escapeHtml(w.id)}" data-active="${w.activo ? '0' : '1'}">
                          ${w.activo ? 'Desactivar' : 'Activar'}
                        </button>
                      </td>
                    </tr>
                  `,
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>

      <form id="create-worker-form" class="card">
        <h4 class="card-title">Registrar nuevo trabajador</h4>
        <div class="grid-3">
          <div><label class="lbl">Nombre completo *</label><input type="text" id="nw-nombre" class="inp" required /></div>
          <div><label class="lbl">Usuario *</label><input type="text" id="nw-usuario" class="inp" required /></div>
          <div><label class="lbl">Correo *</label><input type="email" id="nw-email" class="inp" required /></div>
          <div><label class="lbl">Contraseña *</label><input type="password" id="nw-password" class="inp" minlength="6" required /></div>
          <div><label class="lbl">Rol *</label><select id="nw-rol" class="inp">${rolesOptions}</select></div>
          <div class="align-end"><button type="submit" class="btn btn-primary full">＋ Crear trabajador</button></div>
        </div>
      </form>
    `;
  }

  private renderMaterialsCatalog(state: OperationsState): string {
    if (!state.user?.esAdmin) return '';
    return `
      <div class="card card-accent top-gap-lg">
        <div class="row between wrap">
          <div>
            <div class="row wrap">
              <h3 class="card-title big-title">Catálogo de Materiales (${state.backendMode === 'api' ? 'SQLite Live' : 'Demo localStorage'})</h3>
              <span class="badge badge-sky">Precios vigentes</span>
            </div>
            <p class="muted small">
              Cambiar el precio vigente de un material <strong>NO altera</strong> los snapshots históricos de costos ya guardados en comandas anteriores.
            </p>
          </div>
        </div>

        <form id="create-material-form" class="inline-form mat-create-form">
          <input type="text" id="nm-codigo" class="inp inp-sm upper" placeholder="Código (ej. MAT-ACRILICO-5)" required />
          <input type="text" id="nm-nombre" class="inp inp-sm" placeholder="Nombre del material" required />
          <input type="text" id="nm-categoria" class="inp inp-sm" placeholder="Categoría (ej. laminas)" required />
          <input type="text" id="nm-unidad" class="inp inp-sm" placeholder="Unidad (m2, m, und)" required />
          <input type="number" id="nm-costo" class="inp inp-sm" min="0" step="0.01" placeholder="USD" required />
          <button type="submit" class="btn btn-primary btn-sm">＋ Agregar</button>
        </form>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Código</th><th>Material</th><th>Categoría</th><th>Unidad</th><th>Costo unit. USD</th><th>Estado</th><th>Acción</th></tr>
            </thead>
            <tbody>
              ${state.materiales
                .map((m) => {
                  const editing = state.editingMaterialId === m.id;
                  if (editing) {
                    return `
                      <tr>
                        <td class="small accent">${escapeHtml(m.codigo)}</td>
                        <td><input type="text" id="em-nombre-${escapeHtml(m.id)}" class="inp inp-xs" value="${escapeHtml(m.nombre)}" /></td>
                        <td><input type="text" id="em-cat-${escapeHtml(m.id)}" class="inp inp-xs" value="${escapeHtml(m.categoria)}" /></td>
                        <td><input type="text" id="em-unidad-${escapeHtml(m.id)}" class="inp inp-xs" value="${escapeHtml(m.unidad)}" /></td>
                        <td><input type="number" id="em-costo-${escapeHtml(m.id)}" class="inp inp-xs" min="0" step="0.01" value="${m.costoUnitarioUsd ?? 0}" /></td>
                        <td>
                          <select id="em-activo-${escapeHtml(m.id)}" class="inp inp-xs">
                            <option value="1" ${m.activo ? 'selected' : ''}>Activo</option>
                            <option value="0" ${!m.activo ? 'selected' : ''}>Inactivo</option>
                          </select>
                        </td>
                        <td class="row">
                          <button type="button" class="btn-mini is-active" data-action="save-material" data-id="${escapeHtml(m.id)}">Guardar</button>
                          <button type="button" class="btn-mini" data-action="cancel-material-edit">Cancelar</button>
                        </td>
                      </tr>
                    `;
                  }
                  return `
                    <tr>
                      <td class="small accent">${escapeHtml(m.codigo)}</td>
                      <td><b>${escapeHtml(m.nombre)}</b></td>
                      <td class="tiny muted">${escapeHtml(m.categoria)}</td>
                      <td class="small">${escapeHtml(m.unidad)}</td>
                      <td><b class="good">${formatUSD(m.costoUnitarioUsd ?? 0)}</b></td>
                      <td><span class="badge ${m.activo ? 'badge-good' : 'badge-muted'}">${m.activo ? 'Activo' : 'Inactivo'}</span></td>
                      <td><button type="button" class="btn-mini" data-action="edit-material" data-id="${escapeHtml(m.id)}">Editar precio</button></td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  private filterComandas(state: OperationsState): OperationsState['comandas'] {
    const q = state.searchQuery.trim().toLowerCase();
    return state.comandas.filter((c) => {
      if (state.statusFilter !== 'todas' && c.estado !== state.statusFilter) return false;
      if (state.priorityFilter !== 'todas' && c.prioridad !== state.priorityFilter) return false;
      if (q) {
        const hay = `${c.codigo} ${c.titulo} ${c.clienteNombre} ${c.proyectoNombre}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }
}
