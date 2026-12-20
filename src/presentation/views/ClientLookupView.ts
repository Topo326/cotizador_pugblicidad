import { escapeHtml, safeExternalUrl } from '../../shared/format';
import { parseSignSpecJson, type OperationsState } from '../state/OperationsStore';

const ESTADO_LABELS: Record<string, string> = {
  pendiente: 'Pendiente',
  en_proceso: 'En proceso',
  completada: 'Completada',
  entregada: 'Entregada',
};

const ADJUNTO_TIPO_LABELS: Record<string, string> = {
  diseno: 'Diseño',
  referencia: 'Referencia',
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

export class ClientLookupView {
  private readonly container: HTMLElement;

  constructor(container: HTMLElement) {
    this.container = container;
  }

  render(state: OperationsState): void {
    let statusBanner = '';
    if (!state.serviceAvailable) {
      statusBanner = `<div class="status-banner is-warn">
        El servicio de consulta no está conectado en este momento. Si necesitas revisar el avance de tu pedido, escríbenos por WhatsApp desde la portada.
      </div>`;
    } else if (state.isDemoMode) {
      statusBanner = `<div class="status-banner is-warn">
        <b>Entorno de prueba activo:</b> puedes consultar los códigos de ejemplo
        <button type="button" class="link-accent" data-action="quick-lookup" data-arg="CMD-2026-0001">CMD-2026-0001</button>
        y
        <button type="button" class="link-accent" data-action="quick-lookup" data-arg="CMD-2026-0002">CMD-2026-0002</button>.
      </div>`;
    }

    const errorHtml = state.publicError
      ? `<div class="alert alert-danger" role="alert">${escapeHtml(state.publicError)}</div>`
      : '';

    const comanda = state.publicComanda;
    let resultHtml = '';

    if (state.publicLoading) {
      resultHtml = `
        <div class="card empty-state">
          <div class="spinner" aria-hidden="true"></div>
          <p class="muted small">Consultando el estado de tu pedido…</p>
        </div>
      `;
    } else if (!comanda && !state.publicError) {
      resultHtml = `
        <div class="card empty-state">
          <span class="card-title">Seguimiento privado</span>
          <p class="muted small max-w-sm">
            Esta consulta muestra únicamente el avance del código exacto que ingreses.
            No se listan otras órdenes ni datos internos.
          </p>
        </div>
      `;
    } else if (comanda) {
      const validSpec = parseSignSpecJson(comanda.especificacion3dJson);
      const updated = formatDateTime(comanda.updatedAt);

      const itemsHtml =
        comanda.items.length > 0
          ? `<div class="product-items-grid">
              ${comanda.items
                .map(
                  (it) => `
                    <div class="product-item-card">
                      <div class="row between">
                        <b>${escapeHtml(it.producto)}</b>
                        <span class="pill-soft">×${escapeHtml(it.cantidad)}</span>
                      </div>
                      ${it.medida ? `<span class="muted tiny block">Medida: <strong>${escapeHtml(it.medida)}</strong></span>` : ''}
                      ${it.especificaciones ? `<p class="muted tiny m-top-xs">${escapeHtml(it.especificaciones)}</p>` : ''}
                    </div>
                  `,
                )
                .join('')}
            </div>`
          : `<p class="muted small">Sin productos detallados en esta orden.</p>`;

      const etapasHtml =
        comanda.etapas.length > 0
          ? comanda.etapas
              .map((etapa) => {
                const checksHtml =
                  etapa.checklist.length > 0
                    ? `<ul class="public-checks">
                        ${etapa.checklist
                          .map(
                            (ck) => `
                              <li class="${ck.completado ? 'is-done' : ''}">
                                <span class="ck-mark" aria-hidden="true">${ck.completado ? '✓' : '○'}</span>
                                <span>${escapeHtml(ck.descripcion)}</span>
                                ${ck.completado && ck.completadoAt ? `<span class="muted tiny ck-time">${escapeHtml(formatDateTime(ck.completadoAt))}</span>` : ''}
                              </li>
                            `,
                          )
                          .join('')}
                      </ul>`
                    : '';

                return `
                  <div class="public-step ${etapa.estado === 'completada' ? 'is-done' : etapa.estado === 'en_proceso' ? 'is-active' : ''}">
                    <span class="public-step-dot">${etapa.estado === 'completada' ? '✓' : escapeHtml(etapa.orden)}</span>
                    <div class="public-step-body">
                      <div class="row between wrap">
                        <b>${escapeHtml(etapa.nombreEtapa)}</b>
                        <span class="badge ${estadoBadgeClass(etapa.estado)}">${escapeHtml(ESTADO_LABELS[etapa.estado] ?? etapa.estado)}</span>
                      </div>
                      <div class="muted tiny m-top-xs">
                        ${escapeHtml(etapa.checksCompletados)}/${escapeHtml(etapa.checksTotal)} tareas completadas
                        ${etapa.iniciadaAt ? ` · Inicio: ${escapeHtml(formatDateTime(etapa.iniciadaAt))}` : ''}
                        ${etapa.completadaAt ? ` · Fin: ${escapeHtml(formatDateTime(etapa.completadaAt))}` : ''}
                      </div>
                      ${checksHtml}
                    </div>
                  </div>
                `;
              })
              .join('')
          : `<p class="muted small">Esta orden aún no tiene etapas públicas registradas.</p>`;

      const adjuntosHtml =
        comanda.adjuntos.length > 0
          ? `<div class="attach-list">
              ${comanda.adjuntos
                .map((a) => {
                  const safeUrl = safeExternalUrl(a.urlExterna);
                  if (!safeUrl) {
                    return `
                      <div class="attach-item attach-item-disabled">
                        <div>
                          <b>${escapeHtml(a.nombreArchivo)}</b>
                          <span class="muted tiny block">${escapeHtml(ADJUNTO_TIPO_LABELS[a.tipo] ?? a.tipo)} · Enlace no disponible</span>
                        </div>
                      </div>
                    `;
                  }
                  return `
                    <a class="attach-item" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">
                      <div>
                        <b>${escapeHtml(a.nombreArchivo)}</b>
                        <span class="muted tiny block">${escapeHtml(ADJUNTO_TIPO_LABELS[a.tipo] ?? a.tipo)} · ${escapeHtml(formatDateTime(a.createdAt))}</span>
                      </div>
                      <span class="accent small bold">Abrir</span>
                    </a>
                  `;
                })
                .join('')}
            </div>`
          : `<p class="muted small">No hay archivos públicos compartidos todavía.</p>`;

      const preview3dCard = validSpec
        ? `
          <div class="card card-accent preview-3d-banner">
            <div>
              <span class="card-title">Vista previa del proyecto</span>
              <h4 class="m-0">Tu pedido incluye una vista interactiva 3D</h4>
              <p class="muted small">
                Puedes rotar el modelo, alternar iluminación y probar fondos de pared en modo de solo lectura.
              </p>
            </div>
            <button type="button" class="btn btn-primary" data-action="open-public-3d">
              Ver vista previa
            </button>
          </div>
        `
        : '';

      resultHtml = `
        <div class="card card-accent lookup-result">
          <div class="row between wrap">
            <div>
              <div class="row wrap">
                <span class="pill big">${escapeHtml(comanda.codigoComanda)}</span>
                <span class="badge ${estadoBadgeClass(comanda.estadoGeneral)}">${escapeHtml(ESTADO_LABELS[comanda.estadoGeneral] ?? comanda.estadoGeneral)}</span>
              </div>
              <h3 class="tv-title top-gap">${escapeHtml(comanda.proyectoNombre)}</h3>
              <p class="muted small">Cliente: <strong>${escapeHtml(comanda.clienteNombre)}</strong></p>
            </div>
            <div class="right">
              <span class="tiny upper bold muted block">Última actualización</span>
              <b class="small">${escapeHtml(updated)}</b>
              <span class="muted tiny block">Creada: ${escapeHtml(formatDateTime(comanda.createdAt))}</span>
            </div>
          </div>

          <div class="progress-block">
            <div class="row between">
              <span class="small bold">Progreso general</span>
              <b class="price-sm accent">${escapeHtml(comanda.progresoPct)}%</b>
            </div>
            <div class="progress-track lg">
              <div class="progress-fill" style="width: ${Math.max(0, Math.min(100, Number(comanda.progresoPct) || 0))}%"></div>
            </div>
          </div>

          ${preview3dCard}

          <div class="subcard">
            <h4 class="card-title">Productos del pedido (${escapeHtml(comanda.items.length)})</h4>
            ${itemsHtml}
          </div>

          <div class="lookup-columns">
            <div class="subcard">
              <h4 class="card-title">Etapas de producción (${escapeHtml(comanda.etapas.length)})</h4>
              <div class="public-timeline">${etapasHtml}</div>
            </div>
            <div class="subcard">
              <h4 class="card-title">Archivos públicos</h4>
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
              <span class="card-title">Clientes</span>
              <h2 class="tv-title">Consultar estado de mi pedido</h2>
              <p class="muted small">Ingresa el código exacto de tu orden para ver el avance, las etapas y los archivos compartidos.</p>
            </div>
            <button type="button" class="btn btn-ghost" data-action="nav-page" data-arg="landing">Volver al inicio</button>
          </div>
          ${statusBanner}
          <form id="lookup-form" class="lookup-form" novalidate>
            <input
              type="text"
              id="lookup-code-input"
              class="inp inp-lg upper"
              placeholder="PUG-9X4K2M"
              value="${escapeHtml(state.publicCodigo)}"
              autocomplete="off"
              aria-label="Código de pedido"
            />
            <button type="submit" class="btn btn-primary btn-lg" ${state.publicLoading || !state.serviceAvailable ? 'disabled' : ''}>
              ${state.publicLoading ? 'Buscando…' : 'Consultar'}
            </button>
          </form>
          ${errorHtml}
        </div>
        ${resultHtml}
      </div>
    `;
  }
}
