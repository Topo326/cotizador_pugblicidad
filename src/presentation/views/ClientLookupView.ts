import { escapeHtml } from '../../shared/format';
import { parseSignSpecJson, type OperationsState } from '../state/OperationsStore';

const STATUS_LABELS: Record<string, string> = {
  pendiente: 'Pendiente',
  en_progreso: 'En progreso',
  lista: 'Lista para entrega',
  entregada: 'Entregada',
  cancelada: 'Cancelada',
  completado: 'Completado',
};

const TIPO_LABELS: Record<string, string> = {
  fachada: 'Fachada ACM',
  corporeos: 'Corpóreos 3D',
  cajaluz: 'Caja de luz',
  neon: 'Neón Flex',
  banner: 'Banner',
  sticker: 'Sticker',
  pendon: 'Pendón',
  dtf: 'DTF Textil',
  plotter: 'Plotter',
  otro: 'Otro',
};

function statusBadgeClass(status: string): string {
  if (status === 'completado' || status === 'lista' || status === 'entregada') return 'badge-good';
  if (status === 'en_progreso') return 'badge-progress';
  if (status === 'cancelada') return 'badge-danger';
  return 'badge-muted';
}

function safeHref(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '#';
  } catch {
    return '#';
  }
}

export class ClientLookupView {
  private readonly container: HTMLElement;

  constructor(container: HTMLElement) {
    this.container = container;
  }

  render(state: OperationsState): void {
    const demoHint =
      state.backendMode === 'demo'
        ? `<div class="status-banner is-warn">
            <b>Modo Demo activo (sin API conectada):</b> puedes probar con el código
            <button type="button" class="link-accent" data-action="quick-lookup" data-arg="CMD-2026-0001">CMD-2026-0001</button>
            o
            <button type="button" class="link-accent" data-action="quick-lookup" data-arg="CMD-2026-0002">CMD-2026-0002</button>.
          </div>`
        : '';

    const errorHtml = state.publicError
      ? `<div class="alert alert-danger" role="alert">${escapeHtml(state.publicError)}</div>`
      : '';

    const comanda = state.publicComanda;
    let resultHtml = '';

    if (state.publicLoading) {
      resultHtml = `
        <div class="card empty-state">
          <div class="spinner" aria-hidden="true"></div>
          <p class="muted small">Consultando el estado de tu comanda…</p>
        </div>
      `;
    } else if (!comanda && !state.publicError) {
      resultHtml = `
        <div class="card empty-state">
          <span class="card-title">Seguimiento privado por código</span>
          <p class="muted small max-w-sm">
            Por seguridad, esta pantalla solo muestra la información pública de la comanda exacta que consultes.
            Nunca se listan otras órdenes ni datos internos.
          </p>
        </div>
      `;
    } else if (comanda) {
      const validSpec = parseSignSpecJson(comanda.especificacion3dJson);
      const delivery = comanda.fechaEntregaEstimada
        ? new Date(comanda.fechaEntregaEstimada).toLocaleDateString('es-ES', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
          })
        : 'Por confirmar';
      const updated = new Date(comanda.actualizadoEn).toLocaleString('es-ES', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      const itemsHtml =
        comanda.items.length > 0
          ? comanda.items
              .map(
                (item) => `
                  <div class="public-step ${item.estado === 'completado' ? 'is-done' : item.estado === 'en_progreso' ? 'is-active' : ''}">
                    <span class="public-step-dot">${item.estado === 'completado' ? '✓' : item.orden}</span>
                    <div class="public-step-body">
                      <div class="row between wrap">
                        <b>${escapeHtml(item.titulo)}</b>
                        <span class="badge ${statusBadgeClass(item.estado)}">${escapeHtml(STATUS_LABELS[item.estado] ?? item.estado)}</span>
                      </div>
                      <span class="muted tiny block">${escapeHtml(item.rolNombre)}${item.descripcion ? ` · ${escapeHtml(item.descripcion)}` : ''}</span>
                    </div>
                  </div>
                `,
              )
              .join('')
          : `<p class="muted small">Esta orden aún no tiene etapas públicas registradas.</p>`;

      const adjuntosHtml =
        comanda.adjuntos.length > 0
          ? `<div class="attach-list">
              ${comanda.adjuntos
                .map(
                  (a) => `
                    <a class="attach-item" href="${escapeHtml(safeHref(a.url))}" target="_blank" rel="noopener noreferrer">
                      <div>
                        <b>${escapeHtml(a.nombre)}</b>
                        <span class="muted tiny block">${escapeHtml(a.proveedor.replace('_', ' ').toUpperCase())} · ${escapeHtml(a.tipo.replace('_', ' '))}</span>
                      </div>
                      <span class="accent small bold">Abrir ↗</span>
                    </a>
                  `,
                )
                .join('')}
            </div>`
          : `<p class="muted small">No hay archivos públicos compartidos todavía.</p>`;

      const preview3dCard = validSpec
        ? `
          <div class="card card-accent preview-3d-banner">
            <div>
              <span class="card-title">Visualización 3D interactiva</span>
              <h4 class="white m-0">Tu proyecto incluye vista previa 3D</h4>
              <p class="muted small">
                Puedes rotar el modelo, alternar día/noche y probar fondos de pared en modo de solo lectura.
              </p>
            </div>
            <button type="button" class="btn btn-primary" data-action="open-public-3d">
              Ver Vista Previa 3D →
            </button>
          </div>
        `
        : `<p class="muted tiny">Este tipo de trabajo no incluye modelo 3D interactivo.</p>`;

      resultHtml = `
        <div class="card card-accent lookup-result">
          <div class="row between wrap">
            <div>
              <div class="row wrap">
                <span class="pill big">${escapeHtml(comanda.codigo)}</span>
                <span class="badge ${statusBadgeClass(comanda.estado)}">${escapeHtml(STATUS_LABELS[comanda.estado] ?? comanda.estado)}</span>
                <span class="badge badge-sky">${escapeHtml(TIPO_LABELS[comanda.tipoTrabajo] ?? comanda.tipoTrabajo)}</span>
              </div>
              <h3 class="tv-title top-gap">${escapeHtml(comanda.titulo)}</h3>
              <p class="muted small">${escapeHtml(comanda.proyectoNombre)} · ${escapeHtml(comanda.clienteNombre)}</p>
            </div>
            <div class="right">
              <span class="tiny upper bold muted block">Entrega estimada</span>
              <b class="white">${escapeHtml(delivery)}</b>
              <span class="muted tiny block">Actualizado: ${escapeHtml(updated)}</span>
            </div>
          </div>

          <div class="progress-block">
            <div class="row between">
              <span class="small bold">Progreso general</span>
              <b class="price-sm accent">${comanda.progresoPct}%</b>
            </div>
            <div class="progress-track lg">
              <div class="progress-fill" style="width: ${Math.max(0, Math.min(100, comanda.progresoPct))}%"></div>
            </div>
          </div>

          ${
            comanda.resumenPublico
              ? `<div class="public-summary"><span class="tiny upper bold accent block">Resumen del pedido</span><p>${escapeHtml(comanda.resumenPublico)}</p></div>`
              : ''
          }

          ${preview3dCard}

          <div class="lookup-columns">
            <div class="subcard">
              <h4 class="card-title">Etapas de tu pedido</h4>
              <div class="public-timeline">${itemsHtml}</div>
            </div>
            <div class="subcard">
              <h4 class="card-title">Archivos y referencias públicas</h4>
              ${adjuntosHtml}
            </div>
          </div>
        </div>
      `;
    }

    this.container.innerHTML = `
      <div class="lookup-shell">
        <div class="card lookup-search-card">
          <div class="row between wrap">
            <div>
              <span class="card-title">Seguimiento restringido</span>
              <h2 class="tv-title">Consultar estado de mi comanda</h2>
              <p class="muted small">Introduce tu número exacto de orden para consultar avance, etapas y archivos públicos.</p>
            </div>
            <button type="button" class="btn btn-ghost" data-action="nav-page" data-arg="landing">← Volver al inicio</button>
          </div>
          ${demoHint}
          <form id="lookup-form" class="lookup-form" novalidate>
            <input
              type="text"
              id="lookup-code-input"
              class="inp inp-lg upper"
              placeholder="Ej. CMD-2026-0001"
              value="${escapeHtml(state.publicCodigo)}"
              autocomplete="off"
              aria-label="Código de comanda"
            />
            <button type="submit" class="btn btn-primary btn-lg" ${state.publicLoading ? 'disabled' : ''}>
              ${state.publicLoading ? 'Buscando…' : 'Consultar estado'}
            </button>
          </form>
          ${errorHtml}
        </div>
        ${resultHtml}
      </div>
    `;
  }
}
