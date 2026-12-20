import { escapeHtml } from '../../shared/format';
import type { OperationsState } from '../state/OperationsStore';

interface ServiceCardDef {
  title: string;
  tag: string;
  desc: string;
  icon: string;
}

const SERVICES: ServiceCardDef[] = [
  {
    title: 'Fachadas ACM',
    tag: 'EXTERIOR',
    desc: 'Revestimiento en Alucobond, estructura metálica, marquesinas y señalización corporativa.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10M15 10v10"/></svg>',
  },
  {
    title: 'Corpóreos 3D',
    tag: 'RELIEVE',
    desc: 'Letras y logotipos en acrílico, ACM o acero con luz frontal, halo retroiluminado o mixta.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 18V6l6 12V6M14 6h6v12h-6z"/><path d="M14 12h6"/></svg>',
  },
  {
    title: 'Cajas de Luz',
    tag: 'LIGHTBOX',
    desc: 'Gabinetes luminosos de alto impacto con difusión uniforme LED 12V y gráfica intercambiable.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 10h8M8 14h5"/></svg>',
  },
  {
    title: 'Neón Flex',
    tag: 'LED 12V',
    desc: 'Tubos flexibles de silicona en colores vibrantes y bases acrílicas con separadores.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M13 2 4 14h7l-1 8 10-12h-7l0-8z"/></svg>',
  },
  {
    title: 'Banners',
    tag: 'GRAN FORMATO',
    desc: 'Lonas publicitarias 13oz para interior y exterior con ojetes y refuerzo perimetral.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5h16v11l-8-2.5L4 16V5z"/><path d="M4 19h16"/></svg>',
  },
  {
    title: 'Stickers',
    tag: 'TROQUELADO',
    desc: 'Vinilo adhesivo laminado, etiquetas comerciales y calcomanías resistentes a intemperie.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9l-6-6z"/><path d="M14 3v6h6"/></svg>',
  },
  {
    title: 'Pendones',
    tag: 'EXHIBIDORES',
    desc: 'Roll-ups, porta pendones tipo araña y displays portátiles para ferias y puntos de venta.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="7" y="3" width="10" height="14" rx="1"/><path d="M5 20h14M12 17v3"/></svg>',
  },
  {
    title: 'DTF Textil',
    tag: 'ESTAMPADO',
    desc: 'Impresión DTF de alta definición para uniformes, franelas, gorras y merchandising.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 7l-3-3h-2a3 3 0 0 1-6 0H7L4 7l2 4 2-1v10h8V10l2 1 2-4z"/></svg>',
  },
  {
    title: 'Plotter',
    tag: 'CORTE VINILO',
    desc: 'Rotulación vehicular, decoración de vitrinas, señalética y vinilo de corte preciso.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20h16M7 16l7-11 3 2-7 11-4 1 1-3z"/></svg>',
  },
  {
    title: 'Armado e Instalación',
    tag: 'LLAVE EN MANO',
    desc: 'Cableado 12V/110V, transformadores con margen +25%, montaje en sitio y puesta en marcha.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>',
  },
];

const STEPS = [
  {
    num: '01',
    title: 'Diagnóstico y arte',
    desc: 'Definimos medidas exactas, tipo de trabajo, materiales y archivos vectoriales del proyecto.',
  },
  {
    num: '02',
    title: 'Visualización 3D previa',
    desc: 'Aprobamos proporciones, iluminación LED y acabado en vista interactiva antes de cortar.',
  },
  {
    num: '03',
    title: 'Producción especializada',
    desc: 'Cada etapa avanza por diseño, plotter, DTF, fabricación y armado con control interno.',
  },
  {
    num: '04',
    title: 'Armado e instalación',
    desc: 'Verificamos seguridad eléctrica, realizamos el montaje en sitio y entregamos llave en mano.',
  },
];

export class LandingView {
  private readonly container: HTMLElement;
  private renderedSignature = '';

  constructor(container: HTMLElement) {
    this.container = container;
  }

  render(opsState: OperationsState, companyName: string): void {
    const brand = companyName || 'Agencia Pugblicidad';
    const sig = `${brand}|${opsState.backendMode}`;
    if (this.renderedSignature === sig) return;
    this.renderedSignature = sig;

    const modeNote =
      opsState.backendMode === 'demo'
        ? 'Entorno interactivo de demostración (datos locales)'
        : 'Seguimiento en tiempo real conectado a nuestra base de datos';

    this.container.innerHTML = `
      <div class="landing-hero card card-accent">
        <div class="landing-hero-copy">
          <div class="row wrap">
            <span class="pill">TALLER VISUAL & 3D</span>
            <span class="trust-chip">Fabricación directa · Control por etapas</span>
          </div>
          <h2 class="landing-title">Hacemos que tu marca se vea <span class="accent">imposible de ignorar</span></h2>
          <p class="landing-lead">
            En <strong>${escapeHtml(brand)}</strong> diseñamos, fabricamos e instalamos soluciones de publicidad visual
            de alto impacto: desde fachadas ACM con modelado 3D previo hasta impresión gran formato, DTF y corte plotter.
          </p>
          <div class="landing-ctas">
            <button type="button" class="btn btn-primary btn-lg" data-action="nav-page" data-arg="consulta">
              Consultar mi comanda →
            </button>
            <button type="button" class="btn btn-ghost btn-lg" data-action="nav-page" data-arg="login">
              Acceso Equipo
            </button>
          </div>
          <div class="trust-row">
            <div class="trust-item"><b>Diseño 3D previo</b><span>Aprobación visual antes de fabricar</span></div>
            <div class="trust-item"><b>Seguridad eléctrica</b><span>Cálculo LED 12V con margen +25%</span></div>
            <div class="trust-item"><b>Seguimiento por código</b><span>Consulta tu orden sin llamar</span></div>
            <div class="trust-item"><b>Entrega llave en mano</b><span>Taller propio e instalación en sitio</span></div>
          </div>
        </div>
        <div class="landing-hero-visual" aria-hidden="true">
          <div class="hero-stage-card">
            <div class="row between">
              <span class="tiny upper bold muted">Flujo de comanda en vivo</span>
              <span class="badge badge-progress">En progreso</span>
            </div>
            <div class="hero-sample-code">CMD-2026-0001</div>
            <div class="muted small">Fachada ACM + Letras Corpóreas 3D</div>
            <div class="progress-track lg"><div class="progress-fill" style="width: 72%"></div></div>
            <div class="row between small">
              <span class="muted">Avance de taller</span>
              <b class="accent">72%</b>
            </div>
            <div class="hero-mini-steps">
              <span class="is-done">✓ Diseño 3D</span>
              <span class="is-done">✓ Corte &amp; Plotter</span>
              <span class="is-active">● Armado LED</span>
              <span>○ Instalación</span>
            </div>
          </div>
        </div>
      </div>

      <section class="landing-section">
        <div class="section-head">
          <div>
            <span class="card-title">Capacidades del taller</span>
            <h3 class="section-title">Servicios integrales de producción visual</h3>
          </div>
          <p class="muted small max-w-sm">
            Atendemos locales comerciales, franquicias y marcas que necesitan calidad consistente, tiempos claros y acabados duraderos.
          </p>
        </div>
        <div class="services-grid">
          ${SERVICES.map(
            (s) => `
              <article class="service-card">
                <div class="row between">
                  <div class="service-icon">${s.icon}</div>
                  <span class="service-tag">${escapeHtml(s.tag)}</span>
                </div>
                <h4>${escapeHtml(s.title)}</h4>
                <p>${escapeHtml(s.desc)}</p>
              </article>
            `,
          ).join('')}
        </div>
      </section>

      <section class="landing-section">
        <div class="section-head">
          <div>
            <span class="card-title">Metodología</span>
            <h3 class="section-title">Tu proyecto en 4 pasos claros</h3>
          </div>
        </div>
        <div class="process-grid">
          ${STEPS.map(
            (st) => `
              <article class="process-card">
                <span class="process-num">${st.num}</span>
                <h4>${escapeHtml(st.title)}</h4>
                <p>${escapeHtml(st.desc)}</p>
              </article>
            `,
          ).join('')}
        </div>
      </section>

      <section class="landing-cta-band card">
        <div>
          <span class="card-title">Seguimiento de órdenes</span>
          <h3 class="tv-title">¿Ya tienes un código de comanda?</h3>
          <p class="muted small">
            Ingresa tu número de seguimiento (ej. <strong class="accent">CMD-2026-0001</strong>) para ver el porcentaje de avance,
            etapas completadas, archivos aprobados y vista previa 3D cuando aplique.
          </p>
        </div>
        <div class="row wrap">
          <button type="button" class="btn btn-primary" data-action="nav-page" data-arg="consulta">Ir a Consultar Comanda</button>
          <button type="button" class="btn btn-ghost" data-action="nav-page" data-arg="login">Portal de Trabajadores</button>
        </div>
      </section>

      <footer class="site-footer">
        <div>
          <strong class="white">${escapeHtml(brand)}</strong>
          <span class="muted small"> · Fachadas ACM · Corpóreos 3D · Cajas de Luz · Neón Flex · Impresión &amp; DTF</span>
        </div>
        <div class="row wrap">
          <span class="muted tiny">${escapeHtml(modeNote)}</span>
          <button type="button" class="link-muted" data-action="nav-page" data-arg="consulta">Seguimiento</button>
          <button type="button" class="link-muted" data-action="nav-page" data-arg="login">Equipo</button>
        </div>
      </footer>
    `;
  }
}
