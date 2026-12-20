import { escapeHtml } from '../../shared/format';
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

function safeHref(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '#';
  } catch {
    return '#';
  }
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
    const demoHint =
      state.backendMode === 'demo'
        ? `<div class="status-banner is-warn">
            <b>Modo Demo activo (sin API conectada):</b> prueba con
            <button type="button" class="link-accent" data-action="quick-lookup" data-arg="CMD-2026-0001">CMD-2026-0001</button>
            (Yeidibeth Esperanza · Cuadros MDF) o
            <button type="button" class="link-accent" data-action="quick-lookup" data-arg="CMD-2026-0002">CMD-2026-0002</button>
            (Café Central C.A. · Fachada 3D con visor).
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
            Por seguridad, esta pantalla solo muestra la información pública de la comanda exacta que consultes
            (ej. <strong class="accent">CMD-2026-0001</strong> o <strong class="accent">CMD-2026-0002</strong>).
            Nunca se listan otras órdenes ni datos internos.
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
                        <span class="pill-soft">×${it.cantidad}</span>
                      </div>
                      ${it.medida ? `<span class="muted tiny block">Medida: <strong class="white">${escapeHtml(it.medida)}</strong></span>` : ''}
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
                                <span class="ck-mark">${ck.completado ? '✓' : '○'}</span>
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
                    <span class="public-step-dot">${etapa.estado === 'completada' ? '✓' : etapa.orden}</span>
                    <div class="public-step-body">
                      <div class="row between wrap">
                        <b>${escapeHtml(etapa.nombreEtapa)}</b>
                        <span class="badge ${estadoBadgeClass(etapa.estado)}">${escapeHtml(ESTADO_LABELS[etapa.estado] ?? etapa.estado)}</span>
                      </div>
                      <div class="muted tiny m-top-xs">
                        ${etapa.checksCompletados}/${etapa.checksTotal} tareas completadas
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
                .map(
                  (a) => `
                    <a class="attach-item" href="${escapeHtml(safeHref(a.urlExterna))}" target="_blank" rel="noopener noreferrer">
                      <div>
                        <b>${escapeHtml(a.nombreArchivo)}</b>
                        <span class="muted tiny block">${escapeHtml(ADJUNTO_TIPO_LABELS[a.tipo] ?? a.tipo)} · ${escapeHtml(formatDateTime(a.createdAt))}</span>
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
        : `<p class="muted tiny">Este tipo de orden no incluye modelo 3D interactivo.</p>`;

      resultHtml = `
        <div class="card card-accent lookup-result">
          <div class="row between wrap">
            <div>
              <div class="row wrap">
                <span class="pill big">${escapeHtml(comanda.codigoComanda)}</span>
                <span class="badge ${estadoBadgeClass(comanda.estadoGeneral)}">${escapeHtml(ESTADO_LABELS[comanda.estadoGeneral] ?? comanda.estadoGeneral)}</span>
              </div>
              <h3 class="tv-title top-gap">${escapeHtml(comanda.proyectoNombre)}</h3>
              <p class="muted small">Cliente: <strong class="white">${escapeHtml(comanda.clienteNombre)}</strong></p>
            </div>
            <div class="right">
              <span class="tiny upper bold muted block">Última actualización</span>
              <b class="white small">${escapeHtml(updated)}</b>
              <span class="muted tiny block">Creada: ${escapeHtml(formatDateTime(comanda.createdAt))}</span>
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

          ${preview3dCard}

          <div class="subcard">
            <h4 class="card-title">Productos del pedido (${comanda.items.length})</h4>
            ${itemsHtml}
          </div>

          <div class="lookup-columns">
            <div class="subcard">
              <h4 class="card-title">Etapas de producción (${comanda.etapas.length})</h4>
              <div class="public-timeline">${etapasHtml}</div>
            </div>
            <div class="subcard">
              <h4 class="card-title">Archivos públicos (diseño y referencia)</h4>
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
              <p class="muted small">Introduce tu número exacto de orden para consultar productos, avance por etapa y archivos públicos.</p>
            </div>
            <button type="button" class="btn btn-ghost" data-action="nav-page" data-arg="landing">← Volver al inicio</button>
          </div>
          ${demoHint}
          <form id="lookup-form" class="lookup-form" novalidate>
            <input
              type="text"
              id="lookup-code-input"
              class="inp inp-lg upper"
              placeholder="Ej. CMD-2026-0001 o CMD-2026-0002"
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
