import type {
  AdjuntoTipo,
  ComandaDetail,
  ComandaEstadoGeneral,
  CreateAdjuntoInput,
  CreateComandaEtapaInput,
  CreateComandaMaterialInput,
  CreateComandaProductItemInput,
  RoleCode,
} from '../../domain/model/operations';
import { escapeHtml, formatUSD, safeExternalUrl } from '../../shared/format';
import {
  parseSignSpecJson,
  type OperationsState,
  type OperationsSubTab,
  type PendingSignSpecPayload,
} from '../state/OperationsStore';

const ESTADO_LABELS: Record<string, string> = {
  pendiente: 'Pendiente',
  en_proceso: 'En proceso',
  completada: 'Completada',
  entregada: 'Entregada',
};

const ADJUNTO_TIPO_LABELS: Record<AdjuntoTipo, string> = {
  diseno: 'Diseño',
  referencia: 'Referencia',
  comprobante: 'Comprobante',
};

interface DraftProductRow {
  producto: string;
  medida: string;
  cantidad: number;
  especificaciones: string;
}

interface DraftEtapaRow {
  nombreEtapa: string;
  rolCodigo: RoleCode;
  checklistText: string; // una tarea por línea
}

interface DraftMaterialRow {
  materialId: number;
  cantidad: number;
}

interface DraftAdjuntoRow {
  nombreArchivo: string;
  urlExterna: string;
  tipo: AdjuntoTipo;
}

function estadoBadgeClass(estado: string): string {
  if (estado === 'completada' || estado === 'entregada') return 'badge-good';
  if (estado === 'en_proceso') return 'badge-progress';
  return 'badge-muted';
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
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

function defaultEtapas(): DraftEtapaRow[] {
  return [
    {
      nombreEtapa: 'Diseño y artes finales',
      rolCodigo: 'disenador',
      checklistText: 'Validar medidas y vectores\nAprobar arte con cliente',
    },
    {
      nombreEtapa: 'Corte Láser / Plotter',
      rolCodigo: 'corte_laser',
      checklistText: 'Preparar archivo de corte\nEjecutar corte y verificar bordes',
    },
    {
      nombreEtapa: 'Armado y control de calidad',
      rolCodigo: 'armador',
      checklistText: 'Ensamblar piezas y acabados\nLimpieza y revisión final',
    },
    {
      nombreEtapa: 'Entrega / Instalación',
      rolCodigo: 'instalador',
      checklistText: 'Confirmar despacho / montaje\nEntrega satisfactoria al cliente',
    },
  ];
}

export class OperationsPanelView {
  private readonly container: HTMLElement;
  private readonly materialsContainer: HTMLElement;

  private draftProducts: DraftProductRow[] = [
    { producto: '', medida: '', cantidad: 1, especificaciones: '' },
  ];
  private draftEtapas: DraftEtapaRow[] = defaultEtapas();
  private draftMaterials: DraftMaterialRow[] = [];
  private draftAdjuntos: DraftAdjuntoRow[] = [];

  private lastPrefillKey: string | null = null;
  private formProyectoId = '';
  private formNotasInternas = '';
  private formSpec3dJson = '';
  private formMargenPct = '45';
  private formPrecioVenta = '';

  constructor(container: HTMLElement, materialsContainer: HTMLElement) {
    this.container = container;
    this.materialsContainer = materialsContainer;
  }

  applyPendingSignSpec(payload: PendingSignSpecPayload | null): void {
    if (!payload) {
      this.lastPrefillKey = null;
      return;
    }
    const key = `${payload.producto}|${payload.precioVentaUsd}|${payload.especificacion3dJson.length}`;
    if (this.lastPrefillKey === key) return;
    this.lastPrefillKey = key;

    this.draftProducts = [
      {
        producto: payload.producto,
        medida: payload.medida,
        cantidad: payload.cantidad,
        especificaciones: payload.especificaciones,
      },
    ];
    this.formSpec3dJson = payload.especificacion3dJson;
    this.formMargenPct = String(payload.margenPct);
    this.formPrecioVenta = payload.precioVentaUsd.toFixed(2);
    this.formNotasInternas = payload.notasInternas;
  }

  syncCreatorFieldsFromDom(): void {
    const readVal = (id: string): string | null => {
      const el = document.getElementById(id) as
        | HTMLInputElement
        | HTMLTextAreaElement
        | HTMLSelectElement
        | null;
      return el ? el.value : null;
    };

    const proyecto = readVal('cmd-proyecto');
    if (proyecto !== null) this.formProyectoId = proyecto;
    const notas = readVal('cmd-notas');
    if (notas !== null) this.formNotasInternas = notas;
    const spec = readVal('cmd-spec3d');
    if (spec !== null) this.formSpec3dJson = spec;
    const margen = readVal('cmd-margen');
    if (margen !== null) this.formMargenPct = margen;
    const precio = readVal('cmd-precio');
    if (precio !== null) this.formPrecioVenta = precio;

    this.draftProducts = this.draftProducts.map((row, idx) => ({
      producto: readVal(`draft-prod-name-${idx}`) ?? row.producto,
      medida: readVal(`draft-prod-med-${idx}`) ?? row.medida,
      cantidad: Math.max(1, Number(readVal(`draft-prod-qty-${idx}`) ?? row.cantidad) || 1),
      especificaciones: readVal(`draft-prod-spec-${idx}`) ?? row.especificaciones,
    }));

    this.draftEtapas = this.draftEtapas.map((row, idx) => ({
      nombreEtapa: readVal(`draft-etapa-name-${idx}`) ?? row.nombreEtapa,
      rolCodigo: (readVal(`draft-etapa-role-${idx}`) as RoleCode) ?? row.rolCodigo,
      checklistText: readVal(`draft-etapa-checks-${idx}`) ?? row.checklistText,
    }));

    this.draftMaterials = this.draftMaterials.map((row, idx) => ({
      materialId: Number(readVal(`draft-mat-id-${idx}`) ?? row.materialId) || row.materialId,
      cantidad: Math.max(0.1, Number(readVal(`draft-mat-qty-${idx}`) ?? row.cantidad) || 1),
    }));

    this.draftAdjuntos = this.draftAdjuntos.map((row, idx) => ({
      nombreArchivo: readVal(`draft-adj-name-${idx}`) ?? row.nombreArchivo,
      urlExterna: readVal(`draft-adj-url-${idx}`) ?? row.urlExterna,
      tipo: ((readVal(`draft-adj-type-${idx}`) as AdjuntoTipo) ?? row.tipo),
    }));
  }

  addDraftProduct(): void {
    this.syncCreatorFieldsFromDom();
    this.draftProducts.push({ producto: '', medida: '', cantidad: 1, especificaciones: '' });
  }

  removeDraftProduct(idx: number): void {
    this.syncCreatorFieldsFromDom();
    if (this.draftProducts.length > 1) this.draftProducts.splice(idx, 1);
  }

  addDraftEtapa(): void {
    this.syncCreatorFieldsFromDom();
    this.draftEtapas.push({ nombreEtapa: '', rolCodigo: 'ayudante_auxiliar', checklistText: '' });
  }

  removeDraftEtapa(idx: number): void {
    this.syncCreatorFieldsFromDom();
    this.draftEtapas.splice(idx, 1);
  }

  addDraftMaterial(defaultMaterialId: number): void {
    this.syncCreatorFieldsFromDom();
    this.draftMaterials.push({ materialId: defaultMaterialId, cantidad: 1 });
  }

  removeDraftMaterial(idx: number): void {
    this.syncCreatorFieldsFromDom();
    this.draftMaterials.splice(idx, 1);
  }

  addDraftAdjunto(): void {
    this.syncCreatorFieldsFromDom();
    this.draftAdjuntos.push({ nombreArchivo: '', urlExterna: '', tipo: 'diseno' });
  }

  removeDraftAdjunto(idx: number): void {
    this.syncCreatorFieldsFromDom();
    this.draftAdjuntos.splice(idx, 1);
  }

  resetCreatorDraft(): void {
    this.draftProducts = [{ producto: '', medida: '', cantidad: 1, especificaciones: '' }];
    this.draftEtapas = defaultEtapas();
    this.draftMaterials = [];
    this.draftAdjuntos = [];
    this.formProyectoId = '';
    this.formNotasInternas = '';
    this.formSpec3dJson = '';
    this.formMargenPct = '45';
    this.formPrecioVenta = '';
    this.lastPrefillKey = null;
  }

  collectCreateComandaPayload(includeFinancials: boolean): {
    proyectoId: number;
    notasInternas: string | null;
    especificacion3dJson: string | null;
    margenPct?: number;
    precioVentaUsd?: number;
    items: CreateComandaProductItemInput[];
    etapas: CreateComandaEtapaInput[];
    materiales?: CreateComandaMaterialInput[];
    adjuntos: CreateAdjuntoInput[];
  } | null {
    this.syncCreatorFieldsFromDom();
    const proyectoId = Number(this.formProyectoId);
    if (!Number.isFinite(proyectoId) || proyectoId <= 0) return null;

    const items: CreateComandaProductItemInput[] = this.draftProducts
      .filter((r) => r.producto.trim().length > 0)
      .map((r) => ({
        producto: r.producto.trim(),
        medida: r.medida.trim() || null,
        cantidad: Math.max(1, r.cantidad || 1),
        especificaciones: r.especificaciones.trim() || null,
      }));
    if (items.length === 0) return null;

    const etapas: CreateComandaEtapaInput[] = this.draftEtapas
      .filter((e) => e.nombreEtapa.trim().length > 0)
      .map((e, idx) => ({
        nombreEtapa: e.nombreEtapa.trim(),
        rolCodigo: e.rolCodigo,
        orden: idx + 1,
        checklist: e.checklistText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
      }));

    const adjuntos: CreateAdjuntoInput[] = this.draftAdjuntos
      .filter((a) => a.nombreArchivo.trim().length > 0 && a.urlExterna.trim().length > 0)
      .map((a) => ({
        nombreArchivo: a.nombreArchivo.trim(),
        urlExterna: a.urlExterna.trim(),
        tipo: a.tipo,
      }));

    const base = {
      proyectoId,
      notasInternas: this.formNotasInternas.trim() || null,
      especificacion3dJson:
        includeFinancials && this.formSpec3dJson.trim() ? this.formSpec3dJson.trim() : null,
      items,
      etapas,
      adjuntos,
    };

    if (!includeFinancials) return base;

    const materiales: CreateComandaMaterialInput[] = this.draftMaterials
      .filter((m) => m.materialId > 0 && m.cantidad > 0)
      .map((m) => ({ materialId: m.materialId, cantidad: m.cantidad }));

    return {
      ...base,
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
      this.applyPendingSignSpec(state.pendingSignSpec);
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
    const totalPending = state.comandas.filter((c) => c.estadoGeneral === 'pendiente').length;
    const totalProgress = state.comandas.filter((c) => c.estadoGeneral === 'en_proceso').length;
    const totalDone = state.comandas.filter(
      (c) => c.estadoGeneral === 'completada' || c.estadoGeneral === 'entregada',
    ).length;

    const headerHtml = `
      <div class="card card-accent ops-header">
        <div>
          <div class="row wrap">
            <span class="pill">${escapeHtml(user.rolNombre)}</span>
            <span class="badge ${state.backendMode === 'api' ? 'badge-good' : 'badge-warn'}">
              ${state.backendMode === 'api' ? 'Servidor conectado' : 'Entorno demo'}
            </span>
          </div>
          <h2 class="tv-title">Mi Bandeja — ${escapeHtml(user.nombre)}</h2>
          <p class="muted small">
            Mostrando solo las comandas con tareas pendientes para tu rol (<strong>${escapeHtml(user.rolNombre)}</strong>).
            Al completar todas tus tareas, la comanda sale de tu bandeja y pasa a revisión de administración.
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
        <div class="stat"><span>En proceso</span><b class="accent">${totalProgress}</b></div>
        <div class="stat"><span>Completadas / Entregadas</span><b class="good">${totalDone}</b></div>
      </div>
    `;

    const creatorHtml =
      canCreateNoCosts && state.showOperativeCreator
        ? `<div class="card card-accent">${this.renderComandaCreator(state, false)}</div>`
        : '';

    const errorHtml = state.opsError
      ? `<div class="alert alert-danger">${escapeHtml(state.opsError)}</div>`
      : '';

    return `
      ${headerHtml}
      ${errorHtml}
      ${creatorHtml}
      <div class="ops-toolbar card">
        <div class="row wrap between">
          <div class="row wrap">
            <input type="text" id="ops-search" class="inp inp-sm" placeholder="Buscar código, cliente o producto…" value="${escapeHtml(state.searchQuery)}" />
            <select id="ops-filter-estado" class="inp inp-sm">
              <option value="todas" ${state.estadoFilter === 'todas' ? 'selected' : ''}>Todos los estados</option>
              <option value="pendiente" ${state.estadoFilter === 'pendiente' ? 'selected' : ''}>Pendiente</option>
              <option value="en_proceso" ${state.estadoFilter === 'en_proceso' ? 'selected' : ''}>En proceso</option>
              <option value="completada" ${state.estadoFilter === 'completada' ? 'selected' : ''}>Completada</option>
              <option value="entregada" ${state.estadoFilter === 'entregada' ? 'selected' : ''}>Entregada</option>
            </select>
          </div>
          <span class="muted tiny">${filtered.length} comanda(s)</span>
        </div>
      </div>

      <div class="ops-split">
        <div class="ops-list">
          ${
            filtered.length === 0
              ? `<div class="card empty-state"><p class="muted small">${state.searchQuery.trim() || state.estadoFilter !== 'todas' ? 'No tienes comandas con estos filtros.' : '¡Al día! No tienes tareas pendientes en tu bandeja.'}</p></div>`
              : filtered.map((c) => this.renderComandaCard(c, c.id === state.selectedComandaId, false)).join('')
          }
        </div>
        <div class="ops-detail">
          ${
            state.selectedComanda
              ? this.renderComandaDetail(state.selectedComanda, state, false)
              : `<div class="card empty-state"><p class="muted small">Selecciona una comanda para ver sus productos, etapas y checklist.</p></div>`
          }
        </div>
      </div>
    `;
  }

  private renderAdminPanel(state: OperationsState): string {
    const subTabs: Array<{ id: OperationsSubTab; label: string }> = [
      { id: 'resumen', label: 'Resumen & Métricas' },
      { id: 'comandas', label: `Comandas (${state.comandas.length})` },
      { id: 'crear', label: '＋ Nueva Comanda' },
      { id: 'sesiones', label: `Sesiones (${state.sesiones.length})` },
      { id: 'equipo', label: `Equipo & Roles (${state.empleados.length})` },
    ];

    const subNav = `
      <div class="card card-accent ops-header">
        <div>
          <div class="row wrap">
            <span class="pill">ADMINISTRADOR</span>
            <span class="badge ${state.backendMode === 'api' ? 'badge-good' : 'badge-warn'}">
              ${state.backendMode === 'api' ? 'Servidor conectado' : 'Entorno demo'}
            </span>
          </div>
          <h2 class="tv-title">Tablero de Control &amp; Comandas</h2>
          <p class="muted small">Avance por comanda, empleado y rol (incluye Corte Láser), snapshots de costos y sesiones.</p>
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
      case 'sesiones':
        body = this.renderAdminSesiones(state);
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

    const r = m.resumen;

    return `
      <div class="kpi-row kpi-6">
        <div class="stat"><span>Total Comandas</span><b>${r.totalComandas}</b></div>
        <div class="stat"><span>En Proceso</span><b class="accent">${r.comandasEnProceso}</b></div>
        <div class="stat"><span>Completadas</span><b class="good">${r.comandasCompletadas}</b></div>
        <div class="stat"><span>Entregadas</span><b class="sky">${r.comandasEntregadas}</b></div>
        <div class="stat"><span>Avance Promedio</span><b class="accent">${r.progresoPromedioPct}%</b></div>
        <div class="stat"><span>Etapas / Checks</span><b class="good">${r.etapasCompletadas}/${r.totalEtapas} · ${r.checksCompletados}/${r.totalChecks}</b></div>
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
                <th>Proyecto / Productos</th>
                <th>Cliente</th>
                <th>Estado</th>
                <th>Etapas / Checks</th>
                <th>Avance</th>
                <th>Costo Mat.</th>
                <th>Venta USD</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${m.porComanda
                .map(
                  (c) => `
                    <tr>
                      <td><b class="accent">${escapeHtml(c.codigoComanda)}</b></td>
                      <td><b>${escapeHtml(c.proyectoNombre)}</b><span class="muted tiny block">${escapeHtml(c.itemsResumen)}</span></td>
                      <td class="small">${escapeHtml(c.clienteNombre)}</td>
                      <td><span class="badge ${estadoBadgeClass(c.estadoGeneral)}">${escapeHtml(ESTADO_LABELS[c.estadoGeneral] ?? c.estadoGeneral)}</span></td>
                      <td class="small">${c.etapasCompletadas}/${c.etapasTotal} · ${c.checksCompletados}/${c.checksTotal}</td>
                      <td class="bar-cell">
                        <div class="row"><div class="progress-track"><div class="progress-fill" style="width:${c.progresoPct}%"></div></div><b class="tiny">${c.progresoPct}%</b></div>
                      </td>
                      <td class="small muted">${formatUSD(c.costoMaterialesUsd)}</td>
                      <td class="small bold good">${formatUSD(c.precioVentaUsd)}</td>
                      <td><button type="button" class="btn-mini" data-action="open-comanda-from-metrics" data-id="${c.id}">Abrir</button></td>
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
          <h3 class="card-title big-title">Rendimiento por empleado (checks y sesiones)</h3>
          <div class="metric-bars">
            ${m.porEmpleado
              .map(
                (e) => `
                  <div class="metric-bar-row">
                    <div class="row between wrap">
                      <div class="row wrap">
                        <b class="small">${escapeHtml(e.nombre)}</b>
                        <span class="badge badge-sky">${escapeHtml(e.rolNombre)}</span>
                        ${e.sesionActiva ? `<span class="badge badge-online">● Online</span>` : ''}
                      </div>
                      <span class="tiny"><b class="good">${e.checksCompletados} checks</b> · ${e.etapasDeSuRol} etapas rol</span>
                    </div>
                    <div class="muted tiny">
                      @${escapeHtml(e.usuario)} · Último login: ${escapeHtml(formatDateTime(e.ultimoLoginAt))}
                      ${e.activo ? '' : ' · <span class="danger-text">Inactivo</span>'}
                    </div>
                  </div>
                `,
              )
              .join('')}
          </div>
        </div>

        <div class="card">
          <h3 class="card-title big-title">% de avance por rol operativo (10 roles)</h3>
          <div class="metric-bars">
            ${m.porRol
              .map(
                (rol) => `
                  <div class="metric-bar-row">
                    <div class="row between">
                      <b class="small">${escapeHtml(rol.rolNombre)}</b>
                      <span class="tiny"><b>${rol.progresoPct}%</b> · ${rol.checksCompletados}/${rol.checksTotal} checks</span>
                    </div>
                    <div class="progress-track"><div class="progress-fill" style="width:${rol.progresoPct}%"></div></div>
                    <div class="muted tiny">Etapas: ${rol.etapasCompletadas}/${rol.etapasTotal} completadas · ${rol.etapasEnProceso} en proceso</div>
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
            <input type="text" id="ops-search" class="inp inp-sm" placeholder="Buscar código, cliente o producto…" value="${escapeHtml(state.searchQuery)}" />
            <select id="ops-filter-estado" class="inp inp-sm">
              <option value="todas" ${state.estadoFilter === 'todas' ? 'selected' : ''}>Todos los estados</option>
              <option value="pendiente" ${state.estadoFilter === 'pendiente' ? 'selected' : ''}>Pendiente</option>
              <option value="en_proceso" ${state.estadoFilter === 'en_proceso' ? 'selected' : ''}>En proceso</option>
              <option value="completada" ${state.estadoFilter === 'completada' ? 'selected' : ''}>Completada</option>
              <option value="entregada" ${state.estadoFilter === 'entregada' ? 'selected' : ''}>Entregada</option>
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

  private renderComandaCard(
    c: OperationsState['comandas'][number],
    active: boolean,
    showFinancials: boolean,
  ): string {
    return `
      <button type="button" class="comanda-card ${active ? 'is-active' : ''}" data-action="select-comanda" data-id="${c.id}">
        <div class="row between">
          <b class="accent small">${escapeHtml(c.codigoComanda)}</b>
          <span class="badge ${estadoBadgeClass(c.estadoGeneral)}">${escapeHtml(ESTADO_LABELS[c.estadoGeneral] ?? c.estadoGeneral)}</span>
        </div>
        <div class="comanda-card-title">${escapeHtml(c.proyectoNombre)}</div>
        <div class="muted tiny">${escapeHtml(c.clienteNombre)} · ${escapeHtml(c.itemsResumen)}</div>
        <div class="row between top-gap">
          <span class="tiny muted">${c.etapasCompletadas}/${c.etapasTotal} etapas · ${c.checksCompletados}/${c.checksTotal} checks</span>
          <b class="tiny accent">${c.progresoPct}%</b>
        </div>
        <div class="progress-track sm"><div class="progress-fill" style="width:${c.progresoPct}%"></div></div>
        <div class="row between tiny muted">
          <span>Actualizada: ${escapeHtml(formatDateTime(c.updatedAt))}</span>
          ${showFinancials && c.precioVentaUsd !== undefined ? `<b class="good">${formatUSD(c.precioVentaUsd)}</b>` : ''}
        </div>
      </button>
    `;
  }

  private renderComandaDetail(detail: ComandaDetail, state: OperationsState, isAdmin: boolean): string {
    const user = state.user!;
    const validSpec = parseSignSpecJson(detail.especificacion3dJson);
    const canSeeComprobante = user.esAdmin || user.puedeCrearComandas;

    const estadoControl = isAdmin
      ? `
        <div class="row wrap">
          <label class="lbl m-0" for="comanda-estado-select">Estado general:</label>
          <select id="comanda-estado-select" class="inp inp-sm" data-action-change="comanda-estado" data-id="${detail.id}">
            ${(['pendiente', 'en_proceso', 'completada', 'entregada'] as ComandaEstadoGeneral[])
              .map(
                (st) =>
                  `<option value="${st}" ${detail.estadoGeneral === st ? 'selected' : ''}>${escapeHtml(ESTADO_LABELS[st] ?? st)}</option>`,
              )
              .join('')}
          </select>
        </div>
      `
      : '';

    const financeHtml = isAdmin
      ? `
        <div class="finance-strip">
          <div class="tv-tile"><span>Costo materiales (snapshot)</span><b>${formatUSD(detail.costoMaterialesUsd ?? 0)}</b></div>
          <div class="tv-tile"><span>Margen</span><b class="accent">${detail.margenPct ?? 0}%</b></div>
          <div class="tv-tile"><span>Precio venta</span><b class="good">${formatUSD(detail.precioVentaUsd ?? 0)}</b></div>
        </div>
      `
      : '';

    const productsHtml =
      detail.items.length > 0
        ? `<div class="product-items-grid">
            ${detail.items
              .map(
                (it) => `
                  <div class="product-item-card">
                    <div class="row between">
                      <b>${escapeHtml(it.producto)}</b>
                      <span class="pill-soft">×${it.cantidad}</span>
                    </div>
                    ${it.medida ? `<span class="muted tiny block">Medida: <strong class="white">${escapeHtml(it.medida)}</strong></span>` : ''}
                    ${it.especificaciones ? `<p class="muted tiny m-top-xs">${escapeHtml(it.especificaciones)}</p>` : ''}
                  </div>
                `,
              )
              .join('')}
          </div>`
        : `<p class="muted tiny">Sin productos registrados.</p>`;

    const etapasHtml =
      detail.etapas.length > 0
        ? detail.etapas
            .map((etapa) => {
              const isMyRole = etapa.rolId === user.rolId;
              const canEditChecks = user.esAdmin || isMyRole;
              return `
                <div class="etapa-card ${isMyRole && !isAdmin ? 'is-my-role' : ''} ${etapa.estado === 'completada' ? 'is-done' : etapa.estado === 'en_proceso' ? 'is-progress' : ''}">
                  <div class="row between wrap">
                    <div class="row wrap">
                      <span class="pill-soft">#${etapa.orden}</span>
                      <b class="small">${escapeHtml(etapa.nombreEtapa)}</b>
                      <span class="badge ${etapa.rolCodigo === 'corte_laser' ? 'badge-laser' : 'badge-sky'}">${escapeHtml(etapa.rolNombre)}</span>
                      ${isMyRole && !isAdmin ? `<span class="badge badge-progress">Tu etapa</span>` : ''}
                    </div>
                    <div class="row wrap">
                      <span class="muted tiny">${etapa.checksCompletados}/${etapa.checksTotal}</span>
                      <span class="badge ${estadoBadgeClass(etapa.estado)}">${escapeHtml(ESTADO_LABELS[etapa.estado] ?? etapa.estado)}</span>
                    </div>
                  </div>
                  <div class="muted tiny">
                    ${etapa.iniciadaAt ? `Inicio: ${escapeHtml(formatDateTime(etapa.iniciadaAt))}` : 'Sin iniciar'}
                    ${etapa.completadaAt ? ` · Completada: ${escapeHtml(formatDateTime(etapa.completadaAt))}` : ''}
                  </div>
                  ${
                    isAdmin && etapa.estado === 'completada'
                      ? `<div class="row"><button type="button" class="btn-mini btn-warn" data-action="reopen-etapa" data-comanda="${detail.id}" data-etapa="${etapa.id}" data-etapa-nombre="${escapeHtml(etapa.nombreEtapa)}" data-rol-nombre="${escapeHtml(etapa.rolNombre)}">Devolver al rol</button></div>`
                      : ''
                  }
                  <div class="checklist-group">
                    ${etapa.checklist
                      .map(
                        (ck) => `
                          <label class="checklist-row ${ck.completado ? 'is-checked' : ''} ${!canEditChecks ? 'is-locked' : ''}">
                            <input
                              type="checkbox"
                              ${ck.completado ? 'checked' : ''}
                              ${!canEditChecks ? 'disabled' : ''}
                              data-action-change="toggle-check"
                              data-comanda="${detail.id}"
                              data-check="${ck.id}"
                            />
                            <div class="checklist-body">
                              <span class="checklist-desc">${escapeHtml(ck.descripcion)}</span>
                              ${
                                ck.completado
                                  ? `<span class="checklist-meta">✓ ${escapeHtml(ck.completadoPorNombre || 'Equipo')} · ${escapeHtml(formatDateTime(ck.completadoAt))}</span>`
                                  : canEditChecks
                                    ? `<span class="muted tiny">Pendiente — marca para registrar tu nombre y hora</span>`
                                    : `<span class="muted tiny">Solo editable por ${escapeHtml(etapa.rolNombre)}</span>`
                              }
                            </div>
                          </label>
                        `,
                      )
                      .join('')}
                  </div>
                </div>
              `;
            })
            .join('')
        : `<p class="muted small">Esta comanda no tiene etapas registradas.</p>`;

    const materialsHtml =
      detail.materiales.length > 0
        ? `
          <div class="subcard">
            <h4 class="card-title">Materiales ${user.puedeVerCostos ? 'con snapshot de costo' : 'de producción'}</h4>
            <div class="table-wrap">
              <table class="data-table compact">
                <thead>
                  <tr>
                    <th>Material</th>
                    <th>Cantidad</th>
                    ${user.puedeVerCostos ? '<th>Costo unit. snapshot</th><th>Subtotal</th>' : ''}
                  </tr>
                </thead>
                <tbody>
                  ${detail.materiales
                    .map(
                      (m) => `
                        <tr>
                          <td>${escapeHtml(m.materialNombre)}</td>
                          <td>${m.cantidad} ${escapeHtml(m.unidad)}</td>
                          ${
                            user.puedeVerCostos
                              ? `<td>${formatUSD(m.costoUnitarioSnapshot ?? 0)}</td><td><b>${formatUSD(m.subtotalSnapshot ?? 0)}</b></td>`
                              : ''
                          }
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

    const visibleAdjuntos = detail.adjuntos.filter(
      (a) => canSeeComprobante || a.tipo !== 'comprobante',
    );

    const adjuntosHtml =
      visibleAdjuntos.length > 0
        ? `<div class="attach-list">
            ${visibleAdjuntos
              .map((a) => {
                const safeUrl = safeExternalUrl(a.urlExterna);
                if (!safeUrl) {
                  return `
                    <div class="attach-item attach-item-disabled">
                      <div>
                        <b class="small">${escapeHtml(a.nombreArchivo)}</b>
                        <span class="muted tiny block">${escapeHtml(ADJUNTO_TIPO_LABELS[a.tipo] ?? a.tipo)} · Enlace no válido</span>
                      </div>
                    </div>
                  `;
                }
                return `
                  <a class="attach-item" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">
                    <div>
                      <b class="small">${escapeHtml(a.nombreArchivo)}</b>
                      <span class="muted tiny block">${escapeHtml(ADJUNTO_TIPO_LABELS[a.tipo] ?? a.tipo)} · ${escapeHtml(formatDateTime(a.createdAt))}${a.subidoPorNombre ? ` · por ${escapeHtml(a.subidoPorNombre)}` : ''}</span>
                    </div>
                    <span class="accent tiny bold">Abrir</span>
                  </a>
                `;
              })
              .join('')}
          </div>`
        : `<p class="muted tiny">Sin adjuntos disponibles para tu rol.</p>`;

    return `
      <div class="card card-accent detail-card">
        <div class="row between wrap">
          <div>
            <div class="row wrap">
              <span class="pill big">${escapeHtml(detail.codigoComanda)}</span>
              <span class="badge ${estadoBadgeClass(detail.estadoGeneral)}">${escapeHtml(ESTADO_LABELS[detail.estadoGeneral] ?? detail.estadoGeneral)}</span>
            </div>
            <h3 class="tv-title top-gap">${escapeHtml(detail.proyectoNombre)}</h3>
            <p class="muted small">Cliente: <strong class="white">${escapeHtml(detail.clienteNombre)}</strong> · Actualizada: ${escapeHtml(formatDateTime(detail.updatedAt))}</p>
          </div>
          <div class="right">
            <span class="tiny upper bold muted block">Avance total</span>
            <b class="price accent">${detail.progresoPct}%</b>
          </div>
        </div>

        <div class="progress-track lg"><div class="progress-fill" style="width:${detail.progresoPct}%"></div></div>

        <div class="row between wrap">
          <div class="row wrap">
            ${`<button type="button" class="btn btn-primary btn-sm" data-action="open-taller-comanda" data-id="${detail.id}">Abrir en Modo Taller 3D</button>`}
            ${
              isAdmin && validSpec
                ? `<button type="button" class="btn btn-ghost btn-sm" data-action="open-client-admin-comanda" data-id="${detail.id}">Vista Cliente 3D</button>
                   <button type="button" class="btn btn-ghost btn-sm" data-action="load-quote-from-comanda" data-id="${detail.id}">Cargar en Cotizador</button>`
                : ''
            }
          </div>
          ${estadoControl}
        </div>

        ${financeHtml}

        ${
          detail.notasInternas
            ? `<div class="tv-tile notes-box">
                <span class="accent">Notas internas de taller</span>
                <b class="soft">${escapeHtml(detail.notasInternas)}</b>
              </div>`
            : ''
        }

        <div class="subcard">
          <h4 class="card-title">Productos (comanda_items · ${detail.items.length})</h4>
          ${productsHtml}
        </div>

        <div class="subcard">
          <h4 class="card-title">Etapas y Checklist (${detail.etapasCompletadas}/${detail.etapasTotal} etapas · ${detail.checksCompletados}/${detail.checksTotal} checks)</h4>
          <div class="etapas-stack">${etapasHtml}</div>
        </div>

        ${materialsHtml}

        <div class="subcard">
          <h4 class="card-title">Adjuntos externos (Google Drive / Dropbox)</h4>
          ${adjuntosHtml}
          <form id="add-adjunto-form" class="inline-form top-gap" data-comanda-id="${detail.id}">
            <input type="text" id="adj-nombre" class="inp inp-sm" placeholder="Nombre del archivo" required />
            <input type="url" id="adj-url" class="inp inp-sm" placeholder="https://drive.google.com/..." required />
            <select id="adj-tipo" class="inp inp-sm">
              <option value="diseno">Diseño</option>
              <option value="referencia">Referencia</option>
              ${canSeeComprobante ? `<option value="comprobante">Comprobante</option>` : ''}
            </select>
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
          `<option value="${p.id}" ${String(p.id) === this.formProyectoId ? 'selected' : ''}>${escapeHtml(p.nombre)} (${escapeHtml(p.clienteNombre)})</option>`,
      )
      .join('');

    const clienteOptions = state.clientes
      .map(
        (c) =>
          `<option value="${c.id}">${escapeHtml(c.nombre)}${c.documento ? ` — ${escapeHtml(c.documento)}` : ''}</option>`,
      )
      .join('');

    const operationalRoles = state.roles.filter((r) => r.codigo !== 'administrador');
    const roleOptionsHtml = (selected: string): string =>
      operationalRoles
        .map(
          (r) =>
            `<option value="${escapeHtml(r.codigo)}" ${r.codigo === selected ? 'selected' : ''}>${escapeHtml(r.nombre)}</option>`,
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
          <div class="grid-2">
            <div><label class="lbl">Margen %</label><input type="number" id="cmd-margen" min="0" step="0.5" class="inp" value="${escapeHtml(this.formMargenPct)}" /></div>
            <div><label class="lbl">Precio venta USD</label><input type="number" id="cmd-precio" min="0" step="0.01" class="inp" value="${escapeHtml(this.formPrecioVenta)}" /></div>
          </div>
          <div class="top-gap">
            <label class="lbl">Especificación 3D JSON (opcional — se precarga desde el Cotizador)</label>
            <textarea id="cmd-spec3d" class="inp textarea-sm" rows="2" placeholder='{"jobType":"fachada",...}'>${escapeHtml(this.formSpec3dJson)}</textarea>
          </div>

          <div class="divider"></div>
          <div class="row between">
            <span class="lbl m-0">Materiales del catálogo (guarda <code>costo_unitario_snapshot</code>)</span>
            <button type="button" class="btn-mini" data-action="add-draft-mat" ${activeMats.length === 0 ? 'disabled' : ''}>＋ Material</button>
          </div>
          <div class="draft-rows">
            ${this.draftMaterials
              .map((row, idx) => {
                const mat = matMap.get(row.materialId);
                const subtotal = (mat?.costoUnitarioActual ?? 0) * (row.cantidad || 0);
                return `
                  <div class="draft-row mat-row">
                    <select id="draft-mat-id-${idx}" class="inp inp-sm">
                      ${activeMats
                        .map(
                          (m) =>
                            `<option value="${m.id}" ${m.id === row.materialId ? 'selected' : ''}>${escapeHtml(m.nombre)} (${formatUSD(m.costoUnitarioActual ?? 0)}/${escapeHtml(m.unidad)})</option>`,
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
        ${state.pendingSignSpec ? `<span class="badge badge-good">Precargada desde Cotizador 3D</span>` : ''}
      </div>

      <div class="quick-create-grid">
        <form id="quick-cliente-form" class="subcard">
          <h4 class="card-title">Alta rápida de cliente</h4>
          <div class="grid-2">
            <input type="text" id="qc-nombre" class="inp inp-sm" placeholder="Nombre cliente *" required />
            <input type="text" id="qc-documento" class="inp inp-sm" placeholder="Documento (ej. 28.110.147)" />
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
          <input type="text" id="qp-nombre" class="inp inp-sm" placeholder="Nombre del proyecto *" required />
          <input type="text" id="qp-desc" class="inp inp-sm" placeholder="Descripción breve (opcional)" />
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
            <label class="lbl" for="cmd-notas">Notas internas de taller</label>
            <input type="text" id="cmd-notas" class="inp" placeholder="Horarios, indicaciones de acabado, accesos…" value="${escapeHtml(this.formNotasInternas)}" />
          </div>
        </div>

        <div class="subcard">
          <div class="row between">
            <h4 class="card-title">Productos de la comanda (comanda_items)</h4>
            <button type="button" class="btn-mini" data-action="add-draft-prod">＋ Producto</button>
          </div>
          <div class="draft-rows">
            ${this.draftProducts
              .map(
                (row, idx) => `
                  <div class="draft-row prod-row">
                    <input type="text" id="draft-prod-name-${idx}" class="inp inp-sm" placeholder="Producto (ej. Cuadros MDF) *" value="${escapeHtml(row.producto)}" required />
                    <input type="text" id="draft-prod-med-${idx}" class="inp inp-sm" placeholder="Medida (ej. 60×40 cm)" value="${escapeHtml(row.medida)}" />
                    <input type="number" id="draft-prod-qty-${idx}" class="inp inp-sm" min="1" step="1" value="${row.cantidad}" />
                    <input type="text" id="draft-prod-spec-${idx}" class="inp inp-sm" placeholder="Especificaciones" value="${escapeHtml(row.especificaciones)}" />
                    <button type="button" class="cart-remove" data-action="remove-draft-prod" data-idx="${idx}" title="Quitar">✕</button>
                  </div>
                `,
              )
              .join('')}
          </div>
        </div>

        ${financialsSection}

        <div class="subcard">
          <div class="row between">
            <h4 class="card-title">Etapas y Checklist (comanda_etapas + comanda_checklist)</h4>
            <button type="button" class="btn-mini" data-action="add-draft-etapa">＋ Etapa</button>
          </div>
          <div class="draft-rows">
            ${this.draftEtapas
              .map(
                (row, idx) => `
                  <div class="draft-etapa-card">
                    <div class="draft-row etapa-head-row">
                      <input type="text" id="draft-etapa-name-${idx}" class="inp inp-sm" placeholder="Nombre etapa (ej. Corte Láser MDF)" value="${escapeHtml(row.nombreEtapa)}" />
                      <select id="draft-etapa-role-${idx}" class="inp inp-sm">${roleOptionsHtml(row.rolCodigo)}</select>
                      <button type="button" class="cart-remove" data-action="remove-draft-etapa" data-idx="${idx}" title="Quitar">✕</button>
                    </div>
                    <textarea id="draft-etapa-checks-${idx}" class="inp textarea-sm" rows="2" placeholder="Una tarea del checklist por línea…">${escapeHtml(row.checklistText)}</textarea>
                  </div>
                `,
              )
              .join('')}
          </div>
        </div>

        <div class="subcard">
          <div class="row between">
            <h4 class="card-title">Adjuntos externos (Google Drive / Dropbox)</h4>
            <button type="button" class="btn-mini" data-action="add-draft-adj">＋ Enlace</button>
          </div>
          <div class="draft-rows">
            ${this.draftAdjuntos
              .map(
                (row, idx) => `
                  <div class="draft-row adj-row">
                    <input type="text" id="draft-adj-name-${idx}" class="inp inp-sm" placeholder="Nombre archivo" value="${escapeHtml(row.nombreArchivo)}" />
                    <input type="url" id="draft-adj-url-${idx}" class="inp inp-sm" placeholder="https://drive.google.com/..." value="${escapeHtml(row.urlExterna)}" />
                    <select id="draft-adj-type-${idx}" class="inp inp-sm">
                      <option value="diseno" ${row.tipo === 'diseno' ? 'selected' : ''}>Diseño</option>
                      <option value="referencia" ${row.tipo === 'referencia' ? 'selected' : ''}>Referencia</option>
                      <option value="comprobante" ${row.tipo === 'comprobante' ? 'selected' : ''}>Comprobante</option>
                    </select>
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

  private renderAdminSesiones(state: OperationsState): string {
    return `
      <div class="card">
        <div class="row between wrap">
          <div>
            <h3 class="card-title big-title">Registro de sesiones (sesiones_empleados)</h3>
            <p class="muted small">Control de ingresos, cierres y sesiones activas del equipo.</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-action="refresh-sesiones">↻ Actualizar sesiones</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Empleado</th><th>Usuario</th><th>Rol</th><th>Login</th><th>Logout</th><th>Estado</th></tr>
            </thead>
            <tbody>
              ${
                state.sesiones.length === 0
                  ? `<tr><td colspan="6" class="muted small">Sin sesiones registradas todavía.</td></tr>`
                  : state.sesiones
                      .map(
                        (s) => `
                          <tr>
                            <td><b>${escapeHtml(s.empleadoNombre)}</b></td>
                            <td class="small accent">@${escapeHtml(s.empleadoUsuario)}</td>
                            <td><span class="badge ${s.rolCodigo === 'corte_laser' ? 'badge-laser' : 'badge-sky'}">${escapeHtml(s.rolNombre)}</span></td>
                            <td class="tiny">${escapeHtml(formatDateTime(s.loginAt))}</td>
                            <td class="tiny muted">${s.logoutAt ? escapeHtml(formatDateTime(s.logoutAt)) : '—'}</td>
                            <td>
                              ${
                                s.activa
                                  ? `<span class="badge badge-online">● Activa</span>`
                                  : `<span class="badge badge-muted">Cerrada</span>`
                              }
                            </td>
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
        <h3 class="card-title big-title">Gestión de empleados y 10 roles (incluye Corte Láser)</h3>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th>Alta</th><th>Estado</th><th>Acciones</th></tr>
            </thead>
            <tbody>
              ${state.empleados
                .map(
                  (emp) => `
                    <tr>
                      <td><b>${escapeHtml(emp.nombre)}</b></td>
                      <td class="small accent">@${escapeHtml(emp.usuario)}</td>
                      <td>
                        <select class="inp inp-xs" data-action-change="empleado-role" data-id="${emp.id}">
                          ${state.roles
                            .map(
                              (r) =>
                                `<option value="${escapeHtml(r.codigo)}" ${r.codigo === emp.rolCodigo ? 'selected' : ''}>${escapeHtml(r.nombre)}</option>`,
                            )
                            .join('')}
                        </select>
                      </td>
                      <td class="tiny muted">${escapeHtml(formatDateTime(emp.createdAt))}</td>
                      <td><span class="badge ${emp.activo ? 'badge-good' : 'badge-danger'}">${emp.activo ? 'Activo' : 'Inactivo'}</span></td>
                      <td>
                        <button type="button" class="btn-mini" data-action="toggle-empleado-active" data-id="${emp.id}" data-active="${emp.activo ? '0' : '1'}">
                          ${emp.activo ? 'Desactivar' : 'Activar'}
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

      <form id="create-empleado-form" class="card">
        <h4 class="card-title">Registrar nuevo empleado</h4>
        <div class="grid-3">
          <div><label class="lbl">Nombre completo *</label><input type="text" id="ne-nombre" class="inp" required /></div>
          <div><label class="lbl">Usuario *</label><input type="text" id="ne-usuario" class="inp" required /></div>
          <div><label class="lbl">Contraseña *</label><input type="password" id="ne-password" class="inp" minlength="6" required /></div>
          <div><label class="lbl">Rol *</label><select id="ne-rol" class="inp">${rolesOptions}</select></div>
          <div class="align-end span-2"><button type="submit" class="btn btn-primary full">＋ Crear empleado</button></div>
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
              <h3 class="card-title big-title">Catálogo de Materiales (${state.backendMode === 'api' ? 'Base de datos' : 'Entorno demo'})</h3>
              <span class="badge badge-sky">costo_unitario_actual</span>
            </div>
            <p class="muted small">
              Actualizar <code>costo_unitario_actual</code> <strong>NO altera</strong> el <code>costo_unitario_snapshot</code> guardado en comandas históricas.
            </p>
          </div>
        </div>

        <form id="create-material-form" class="inline-form mat-create-form">
          <input type="text" id="nm-nombre" class="inp inp-sm" placeholder="Nombre del material *" required />
          <input type="text" id="nm-unidad" class="inp inp-sm" placeholder="Unidad (m2, m, lamina, und) *" required />
          <input type="number" id="nm-costo" class="inp inp-sm" min="0" step="0.01" placeholder="Costo actual USD *" required />
          <button type="submit" class="btn btn-primary btn-sm">＋ Agregar</button>
        </form>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>ID</th><th>Material</th><th>Unidad</th><th>Costo unit. actual</th><th>Estado</th><th>Acción</th></tr>
            </thead>
            <tbody>
              ${state.materiales
                .map((m) => {
                  const editing = state.editingMaterialId === m.id;
                  if (editing) {
                    return `
                      <tr>
                        <td class="tiny muted">#${m.id}</td>
                        <td><input type="text" id="em-nombre-${m.id}" class="inp inp-xs" value="${escapeHtml(m.nombre)}" /></td>
                        <td><input type="text" id="em-unidad-${m.id}" class="inp inp-xs" value="${escapeHtml(m.unidad)}" /></td>
                        <td><input type="number" id="em-costo-${m.id}" class="inp inp-xs" min="0" step="0.01" value="${m.costoUnitarioActual ?? 0}" /></td>
                        <td>
                          <select id="em-activo-${m.id}" class="inp inp-xs">
                            <option value="1" ${m.activo ? 'selected' : ''}>Activo</option>
                            <option value="0" ${!m.activo ? 'selected' : ''}>Inactivo</option>
                          </select>
                        </td>
                        <td class="row">
                          <button type="button" class="btn-mini is-active" data-action="save-material" data-id="${m.id}">Guardar</button>
                          <button type="button" class="btn-mini" data-action="cancel-material-edit">Cancelar</button>
                        </td>
                      </tr>
                    `;
                  }
                  return `
                    <tr>
                      <td class="tiny muted">#${m.id}</td>
                      <td><b>${escapeHtml(m.nombre)}</b></td>
                      <td class="small">${escapeHtml(m.unidad)}</td>
                      <td><b class="good">${formatUSD(m.costoUnitarioActual ?? 0)}</b></td>
                      <td><span class="badge ${m.activo ? 'badge-good' : 'badge-muted'}">${m.activo ? 'Activo' : 'Inactivo'}</span></td>
                      <td><button type="button" class="btn-mini" data-action="edit-material" data-id="${m.id}">Editar precio</button></td>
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
      if (state.estadoFilter !== 'todas' && c.estadoGeneral !== state.estadoFilter) return false;
      if (q) {
        const hay = `${c.codigoComanda} ${c.clienteNombre} ${c.proyectoNombre} ${c.itemsResumen}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }
}
