import { JOB_LABELS } from '../../domain/model/catalog';
import type { ComandaDetail, ComandaEtapaRecord } from '../../domain/model/operations';
import { escapeHtml, formatUSD } from '../../shared/format';
import type { AppState } from '../state/AppStore';
import type { OperationsState } from '../state/OperationsStore';

const ESTADO_LABELS: Record<string, string> = {
  pendiente: 'Pendiente',
  en_proceso: 'En proceso',
  completada: 'Completada',
  entregada: 'Entregada',
};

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

export interface TallerRenderOptions {
  /** `true` si la comanda activa tiene un `especificacion_3d_json` válido hidratado en el visor. */
  hasModel: boolean;
}

/**
 * Modo Taller 3D por comanda real: especificaciones del modelo 3D asociado y checklist
 * conectado a `comanda_etapas` / `comanda_checklist` (mismos datos que bandejas y reportes).
 */
export class TallerView {
  private readonly picker: HTMLElement | null;
  private readonly title: HTMLElement;
  private readonly dims: HTMLElement;
  private readonly specs: HTMLElement;
  private readonly elecTotal: HTMLElement;
  private readonly elecPanel: HTMLElement;
  private readonly elecCard: HTMLElement | null;
  private readonly pct: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly checklist: HTMLElement;
  private readonly openDetails = new Set<number>();

  constructor() {
    this.picker = document.getElementById('taller-picker');
    this.title = document.getElementById('tv-title')!;
    this.dims = document.getElementById('tv-dims')!;
    this.specs = document.getElementById('tv-specs')!;
    this.elecTotal = document.getElementById('tv-elec-total')!;
    this.elecPanel = document.getElementById('tv-elec')!;
    this.elecCard = this.elecPanel.closest<HTMLElement>('.card');
    this.pct = document.getElementById('tv-pct')!;
    this.bar = document.getElementById('tv-bar')!;
    this.checklist = document.getElementById('tv-checklist')!;
  }

  toggleDetail(etapaId: number): void {
    if (this.openDetails.has(etapaId)) this.openDetails.delete(etapaId);
    else this.openDetails.add(etapaId);
  }

  render(app: AppState, ops: OperationsState, options: TallerRenderOptions): void {
    const detail = ops.selectedComanda;
    const user = ops.user;

    this.renderPicker(ops);
    this.renderHeader(detail, app, options.hasModel);
    this.renderModelSpecs(app, ops, detail, options.hasModel);
    this.renderChecklist(detail, ops);

    if (!user) {
      this.checklist.innerHTML = '';
    }
  }

  private renderPicker(ops: OperationsState): void {
    if (!this.picker) return;
    if (!ops.user) {
      this.picker.innerHTML = '';
      return;
    }
    if (ops.comandas.length === 0) {
      this.picker.innerHTML = `<p class="muted small">No hay proyectos en tu bandeja por ahora.</p>`;
      return;
    }
    this.picker.innerHTML = `
      <div class="row between wrap">
        <div>
          <span class="card-title">Proyecto en taller</span>
          <p class="muted tiny">Cambia de proyecto para ver su modelo 3D y su checklist real.</p>
        </div>
        <select id="taller-comanda-select" class="inp inp-sm" data-action-change="taller-select-comanda">
          ${ops.comandas
            .map(
              (c) =>
                `<option value="${c.id}" ${c.id === ops.selectedComandaId ? 'selected' : ''}>${escapeHtml(c.codigoComanda)} — ${escapeHtml(c.proyectoNombre)} (${c.progresoPct}%)</option>`,
            )
            .join('')}
        </select>
      </div>
    `;
  }

  private renderHeader(detail: ComandaDetail | null, app: AppState, hasModel: boolean): void {
    if (!detail) {
      this.title.textContent = 'Sin proyecto seleccionado';
      this.dims.textContent = '—';
      return;
    }
    this.title.textContent = `${detail.codigoComanda} — ${detail.proyectoNombre}`;
    if (hasModel) {
      const s = app.quote.spec;
      this.dims.textContent = `${s.widthCm} × ${s.heightCm} cm (${s.widthCm * 10} × ${s.heightCm * 10} mm)`;
    } else {
      this.dims.textContent = 'Sin modelo 3D';
    }
  }

  private renderModelSpecs(
    app: AppState,
    ops: OperationsState,
    detail: ComandaDetail | null,
    hasModel: boolean,
  ): void {
    if (!hasModel) {
      const canAttach = Boolean(ops.user?.esAdmin && detail);
      this.specs.innerHTML = `
        <div class="card empty-state">
          <p class="muted small">${
            detail
              ? 'Este proyecto no tiene modelo 3D asociado.'
              : 'Selecciona un proyecto para ver su modelo 3D.'
          }</p>
          ${
            canAttach
              ? `<button type="button" class="btn btn-primary btn-sm" data-action="attach-3d-from-quote">Asociar el dise\u00f1o actual del Cotizador a esta comanda</button>`
              : ''
          }
        </div>
      `;
      this.elecPanel.innerHTML = '';
      this.elecTotal.textContent = '—';
      this.elecCard?.classList.add('hidden');
      return;
    }

    this.elecCard?.classList.remove('hidden');
    const { quote } = app;
    const s = quote.spec;
    const e = quote.electrical;
    const f = e.floodlights;

    const techRows: [string, string][] = [
      ['Tipo de trabajo', JOB_LABELS[s.jobType]],
      ['Medidas exactas', `${s.widthCm} × ${s.heightCm} cm (Piso: ${s.floorCm} cm)`],
      ['Profundidad faja', `${s.depthCm} cm (${s.depthCm * 10} mm)`],
      ['Perímetro lineal', `${quote.geometry.perimM.toFixed(1)} metros lineales`],
      ['Área Alucobond / base', `${quote.geometry.totalAreaM2.toFixed(2)} m²`],
      ['Material frente', `${s.frontMaterial.toUpperCase()} (${s.frontColor})`],
      [
        'Alero / marquesina',
        s.jobType === 'fachada' && s.hasMarquee ? `Sí · Avance ${s.marqueeAdvCm} cm` : 'No aplica',
      ],
      ['Archivo / gráfica', s.svg ? `SVG: ${s.svg.name}` : `Texto: "${s.text}"`],
    ];

    this.specs.innerHTML = techRows
      .map(
        ([label, val]) =>
          `<div class="tv-tile"><span>${escapeHtml(label)}</span><b>${escapeHtml(val)}</b></div>`,
      )
      .join('');

    this.elecTotal.textContent = `${formatUSD(quote.costs.electrical)} USD`;
    this.elecPanel.innerHTML = `
      <div class="elec-tile">
        <span class="tiny upper bold muted">${s.jobType === 'neon' ? 'Neón Flex 12V' : 'Módulos LED 12V'}</span>
        <b>${s.jobType === 'neon' ? `${quote.geometry.perimM.toFixed(1)} m` : `${e.ledCount} und`}</b>
        <span class="tiny bold accent">${escapeHtml(s.led.colorLabel)} · ${s.jobType === 'neon' ? '9.6W/m' : `${s.led.wattsPerModule}W/und`}</span>
      </div>
      <div class="elec-tile">
        <span class="tiny upper bold muted">Consumo real 12V</span>
        <b>${e.ampsReal.toFixed(1)} A</b>
        <span class="tiny muted">${e.totalWatts.toFixed(1)} Watts totales</span>
      </div>
      <div class="elec-tile warn-box">
        <span class="tiny upper bold warn">Amperaje +25% seg.</span>
        <b class="warn">${e.ampsSafe.toFixed(1)} A</b>
        <span class="tiny muted">Evita sobrecalentamiento</span>
      </div>
      <div class="elec-tile good-box">
        <span class="tiny upper bold good">Transformadores 12V</span>
        <b class="good">${escapeHtml(e.psu?.full ?? 'Sin fuente')}</b>
        <span class="tiny muted">Costo: ${formatUSD(quote.costs.psu)}</span>
      </div>
      <div class="elec-tile sky-box">
        <span class="tiny upper bold sky">Reflectores 110/220V</span>
        <b>${f.enabled ? `${f.quantity}× ${f.wattsEach}W` : 'Ninguno'}</b>
        <span class="tiny muted">${f.enabled ? `${escapeHtml(f.toneLabel)} · ${formatUSD(f.totalCost)}` : 'Desactivados'}</span>
      </div>
    `;
  }

  private renderChecklist(detail: ComandaDetail | null, ops: OperationsState): void {
    this.checklist.className = 'taller-stages';
    const user = ops.user;

    if (!detail || !user) {
      this.pct.textContent = '0%';
      this.bar.style.width = '0%';
      this.checklist.innerHTML = `<p class="muted small">Selecciona un proyecto para ver sus etapas y tareas.</p>`;
      return;
    }

    // Misma fórmula que MetricsRepository / bandejas: viene calculada por la API.
    this.pct.textContent = `${detail.progresoPct}%`;
    this.bar.style.width = `${detail.progresoPct}%`;

    if (detail.etapas.length === 0) {
      this.checklist.innerHTML = `<p class="muted small">Esta comanda no tiene etapas registradas.</p>`;
      return;
    }

    this.checklist.innerHTML = detail.etapas
      .map((etapa) => this.renderStage(detail, etapa, ops))
      .join('');
  }

  private renderStage(detail: ComandaDetail, etapa: ComandaEtapaRecord, ops: OperationsState): string {
    const user = ops.user!;
    const isMyRole = etapa.rolId === user.rolId;
    const canEdit = user.esAdmin || isMyRole;
    const isOpen = this.openDetails.has(etapa.id);
    const stagePct =
      etapa.checksTotal > 0 ? Math.round((etapa.checksCompletados / etapa.checksTotal) * 100) : 0;

    const checksHtml = etapa.checklist
      .map(
        (ck) => `
          <label class="checklist-row ${ck.completado ? 'is-checked' : ''} ${!canEdit ? 'is-locked' : ''}">
            <input
              type="checkbox"
              ${ck.completado ? 'checked' : ''}
              ${!canEdit ? 'disabled' : ''}
              data-action-change="toggle-check"
              data-comanda="${detail.id}"
              data-check="${ck.id}"
            />
            <div class="checklist-body">
              <span class="checklist-desc">${escapeHtml(ck.descripcion)}</span>
              ${
                canEdit
                  ? ''
                  : `<span class="muted tiny">Solo lectura \u00b7 etapa de ${escapeHtml(etapa.rolNombre)}</span>`
              }
            </div>
          </label>
        `,
      )
      .join('');

    const auditHtml = isOpen
      ? `
        <div class="stage-audit">
          <div class="grid-2">
            <div class="tv-tile"><span>Estado de la etapa</span><b>${escapeHtml(ESTADO_LABELS[etapa.estado] ?? etapa.estado)}</b></div>
            <div class="tv-tile"><span>Rol responsable</span><b>${escapeHtml(etapa.rolNombre)}</b></div>
            <div class="tv-tile"><span>Iniciada</span><b>${escapeHtml(formatDateTime(etapa.iniciadaAt))}</b></div>
            <div class="tv-tile"><span>Completada</span><b>${escapeHtml(formatDateTime(etapa.completadaAt))}</b></div>
            <div class="tv-tile"><span>Avance de la etapa</span><b>${stagePct}% (${etapa.checksCompletados}/${etapa.checksTotal})</b></div>
            <div class="tv-tile"><span>Avance general de la comanda</span><b>${detail.progresoPct}%</b></div>
          </div>
          <ul class="audit-list">
            ${etapa.checklist
              .map(
                (ck) => `
                  <li class="${ck.completado ? 'is-done' : ''}">
                    <b>${escapeHtml(ck.descripcion)}</b>
                    <span class="muted tiny block">${
                      ck.completado
                        ? `✓ ${escapeHtml(ck.completadoPorNombre || 'Equipo')} · ${escapeHtml(formatDateTime(ck.completadoAt))}`
                        : 'Pendiente'
                    }</span>
                  </li>
                `,
              )
              .join('')}
          </ul>
        </div>
      `
      : '';

    return `
      <div class="etapa-card ${isMyRole && !user.esAdmin ? 'is-my-role' : ''} ${etapa.estado === 'completada' ? 'is-done' : etapa.estado === 'en_proceso' ? 'is-progress' : ''}">
        <div class="row between wrap">
          <div class="row wrap">
            <span class="pill-soft">#${etapa.orden}</span>
            <b class="small">${escapeHtml(etapa.nombreEtapa)}</b>
            <span class="badge badge-sky">${escapeHtml(etapa.rolNombre)}</span>
            ${isMyRole && !user.esAdmin ? `<span class="badge badge-progress">Tu etapa</span>` : ''}
          </div>
          <div class="row wrap">
            <span class="muted tiny">${etapa.checksCompletados}/${etapa.checksTotal}</span>
            <span class="badge ${estadoBadgeClass(etapa.estado)}">${escapeHtml(ESTADO_LABELS[etapa.estado] ?? etapa.estado)}</span>
          </div>
        </div>
        <div class="checklist-group">${checksHtml}</div>
        <div class="row between wrap top-gap">
          <button type="button" class="btn-mini" data-action="toggle-etapa-detail" data-etapa="${etapa.id}">
            ${isOpen ? 'Ver menos' : 'Ver m\u00e1s'}
          </button>
          ${
            user.esAdmin && etapa.estado === 'completada'
              ? `<button type="button" class="btn-mini btn-warn" data-action="reopen-etapa" data-comanda="${detail.id}" data-etapa="${etapa.id}" data-etapa-nombre="${escapeHtml(etapa.nombreEtapa)}" data-rol-nombre="${escapeHtml(etapa.rolNombre)}">Devolver al rol</button>`
              : ''
          }
        </div>
        ${auditHtml}
      </div>
    `;
  }
}
