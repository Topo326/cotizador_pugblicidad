import { escapeHtml, safeExternalUrl } from '../../shared/format';
import logoUrl from '../assets/pugblicidad-logo.webp';
import type { OperationsState } from '../state/OperationsStore';

const SAFE_IMAGE_PATH_RE = /^[a-z0-9/_-]+\.(webp|png|jpe?g|avif)$/i;

function resolvePublicImage(relPath: string): string {
  const clean = relPath.trim().replace(/^\/+/, '');
  if (!SAFE_IMAGE_PATH_RE.test(clean) || clean.includes('..')) {
    return '';
  }
  const base = import.meta.env.BASE_URL.endsWith('/')
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`;
  return `${base}images/${clean}`;
}

/**
 * Constantes editables de la portada comercial.
 * Las fotos se sirven desde `public/images/carrusel/`.
 */
export const HERO_SLIDES: ReadonlyArray<{
  file: string;
  alt: string;
}> = [
  {
    file: 'carrusel/hablador-acrilico-qr-dorado.webp',
    alt: 'Hablador de mesa en acrílico blanco con logotipo dorado grabado y códigos QR de Pago Móvil y WiFi',
  },
  {
    file: 'carrusel/exhibidor-acrilico-espejo-dorado-qr.webp',
    alt: 'Exhibidor de mostrador en acrílico espejo dorado, negro y blanco con códigos QR y grabado láser',
  },
  {
    file: 'carrusel/trofeo-acrilico-corte-laser-gamer.webp',
    alt: 'Trofeo personalizado multicapa en acrílico con corte láser e impresión a color',
  },
  {
    file: 'carrusel/vitrina-exhibidora-mdf-acrilico.webp',
    alt: 'Vitrina exhibidora publicitaria fabricada en MDF y acrílico transparente con rotulación en vinilo',
  },
  {
    file: 'carrusel/logo-corporeo-acrilico-espejo-barberia.webp',
    alt: 'Logotipo corpóreo en acrílico negro y espejo plateado cortado a láser para barbería',
  },
];

/**
 * Galería opcional por servicio.
 * Agrega nombres de archivo ubicados en `public/images/servicios/<slug>/`.
 */
export const SERVICE_GALLERY_FILES: Record<string, readonly string[]> = {
  'corporeos-3d': [],
  'fachadas-acm': [],
  'banners-lonas': [],
  'stickers-vinilos': [],
  'pendones-roll-up': [],
  'cuadros-mdf': [],
  'neon-flex': [],
  'cajas-de-luz': [],
  'impresion-dtf': [],
  'corte-laser-montaje': [],
};

export function resolveServiceGallery(slug: string): string[] {
  const files = SERVICE_GALLERY_FILES[slug];
  if (!files || files.length === 0) return [];
  const out: string[] = [];
  for (const file of files) {
    const resolved = resolvePublicImage(`servicios/${slug}/${file}`);
    if (resolved) out.push(resolved);
  }
  return out;
}

/** Número segmentado (editar aquí). Nunca se expone plano en el HTML estático. */
const WHATSAPP_PARTS: readonly string[] = ['58', '412', '000', '0000'];
const INSTAGRAM_URL =
  'https://www.instagram.com/pugblicidad.ic?hvrq=MTBrZHZyNGdtaHptYQ==';

interface ServiceDef {
  slug: string;
  title: string;
  desc: string;
  detailDesc: string;
  highlights: readonly string[];
  icon: string;
}

const PRIMARY_SERVICES: readonly ServiceDef[] = [
  {
    slug: 'corporeos-3d',
    title: 'Corpóreos 3D',
    desc: 'Letras y logotipos con volumen en acrílico, metal o ACM con iluminación opcional.',
    detailDesc:
      'Fabricamos logotipos y tipografías en relieve con corte de precisión y acabados limpios para recepciones, vitrinas y fachadas comerciales.',
    highlights: [
      'Acrílico color, espejo dorado o plateado, ACM y acero.',
      'Iluminación frontal, halo retroiluminado o sin luz.',
      'Instalación nivelada con plantilla de montaje.',
    ],
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18V6l6 12V6"/><path d="M14 6h5a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-5z"/><path d="M14 12h7"/></svg>',
  },
  {
    slug: 'fachadas-acm',
    title: 'Fachadas en ACM',
    desc: 'Revestimiento comercial duradero, estructura metálica y acabados limpios.',
    detailDesc:
      'Transformamos el frente de tu local con paneles de aluminio compuesto (Alucobond), bastidores reforzados y señalización integrada.',
    highlights: [
      'Estructura metálica preparada para intemperie.',
      'Amplia gama de tonos mate, satinados y corporativos.',
      'Integración con letras 3D, aleros y reflectores LED.',
    ],
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18"/><path d="M9 10v10"/><path d="M15 10v10"/></svg>',
  },
  {
    slug: 'banners-lonas',
    title: 'Banners y Lonas',
    desc: 'Impresión en gran formato resistente para exteriores, eventos y promociones.',
    detailDesc:
      'Lonas publicitarias impresas en alta definición con tintas duraderas, listas para colgar, tensar o enmarcar según tu espacio.',
    highlights: [
      'Lona 13oz ideal para interior y exterior.',
      'Refuerzo perimetral, bolsillos y ojetes metálicos.',
      'Medidas personalizadas para campañas y eventos.',
    ],
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11l-8-2.5L4 16V5z"/><path d="M4 19h16"/></svg>',
  },
  {
    slug: 'stickers-vinilos',
    title: 'Stickers y Vinilos',
    desc: 'Adhesivos troquelados, etiquetas comerciales y vinilos para vitrinas y vehículos.',
    detailDesc:
      'Etiquetas y gráficos adhesivos con corte exacto, laminado protector y excelente adherencia para empaques, vidrios y superficies lisas.',
    highlights: [
      'Corte troquelado a la forma de tu diseño o logotipo.',
      'Acabados brillante, mate o transparente.',
      'Vinilo de rotulación para vitrinas, paredes y vehículos.',
    ],
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8l6-6V5a2 2 0 0 0-2-2z"/><path d="M14 21v-6h6"/></svg>',
  },
  {
    slug: 'pendones-roll-up',
    title: 'Pendones Roll-up',
    desc: 'Soportes portátiles de armado rápido ideales para puntos de venta y ferias.',
    detailDesc:
      'Exhibidores ligeros y reutilizables que destacan tu marca en activaciones, congresos, recepciones y locales comerciales.',
    highlights: [
      'Base enrollable en aluminio con bolso de transporte.',
      'Gráfica tensada sin reflejos molestos.',
      'Montaje y desmontaje en segundos.',
    ],
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="3" width="10" height="14" rx="1.5"/><path d="M5 20h14"/><path d="M12 17v3"/></svg>',
  },
  {
    slug: 'cuadros-mdf',
    title: 'Cuadros en MDF',
    desc: 'Cortes precisos, relieves decorativos y piezas personalizadas listas para colgar.',
    detailDesc:
      'Diseñamos cuadros decorativos, exhibidores, habladores y señalética en MDF con impresión directa, laminado o corte láser en capas.',
    highlights: [
      'Espesores seleccionados según rigidez y tamaño.',
      'Combinación con acrílico, vinilo e impresión a color.',
      'Listos para colgar o exhibir en mostrador.',
    ],
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 15l4-4 3 3 3-3 2 4"/></svg>',
  },
];

const EXTRA_SERVICES: readonly ServiceDef[] = [
  {
    slug: 'neon-flex',
    title: 'Neón Flex',
    desc: 'Líneas luminosas de silicona sobre base acrílica para ambientes y marcas modernas.',
    detailDesc:
      'Letreros decorativos y comerciales elaborados en tubo LED siliconado de 12V, seguros al tacto, de bajo consumo y con brillo intenso.',
    highlights: [
      'Respaldo en acrílico transparente cortado a la silueta.',
      'Colores sólidos cálidos, fríos y tonos vibrantes.',
      'Incluye fuente de alimentación 12V y separadores.',
    ],
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 10-12h-7l0-8z"/></svg>',
  },
  {
    slug: 'cajas-de-luz',
    title: 'Cajas de Luz',
    desc: 'Gabinetes retroiluminados de brillo uniforme para visibilidad diurna y nocturna.',
    detailDesc:
      'Estructuras luminosas de una o doble cara con iluminación LED interna pareja, ideales para fachadas, centros comerciales y menús.',
    highlights: [
      'Difusor en acrílico opal o lona translúcida.',
      'Matriz LED 12V dimensionada con margen de seguridad.',
      'Frente intercambiable para renovar promociones.',
    ],
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 10h8"/><path d="M8 14h5"/></svg>',
  },
  {
    slug: 'impresion-dtf',
    title: 'Impresión DTF',
    desc: 'Estampado textil de alta definición para uniformes, franelas y mercancía.',
    detailDesc:
      'Transferencia textil a todo color con excelente elasticidad y resistencia al lavado para dotaciones corporativas y colecciones.',
    highlights: [
      'Colores sólidos y detalles finos en tela clara u oscura.',
      'Apto para algodón, poliéster y mezclas.',
      'Producción por metro lineal o por prenda lista.',
    ],
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20 7l-3-3h-2a3 3 0 0 1-6 0H7L4 7l2 4 2-1v10h8V10l2 1 2-4z"/></svg>',
  },
  {
    slug: 'corte-laser-montaje',
    title: 'Corte Láser y Montaje',
    desc: 'Maquinado de precisión en múltiples materiales e instalación profesional en sitio.',
    detailDesc:
      'Cortamos y grabamos acrílico, MDF y piezas especiales como habladores, trofeos y exhibidores, además de encargarnos del montaje final.',
    highlights: [
      'Habladores QR, exhibidores de mostrador y trofeos.',
      'Grabado fino y ensamble multicapa de precisión.',
      'Instalación en sitio y verificación eléctrica completa.',
    ],
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>',
  },
];

const ALL_SERVICES: readonly ServiceDef[] = [...PRIMARY_SERVICES, ...EXTRA_SERVICES];

const WHATSAPP_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>';

const INSTAGRAM_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>';

export class LandingView {
  private readonly container: HTMLElement;
  private mounted = false;
  private activeSlide = 0;
  private servicesExpanded = false;
  private autoplayId: number | null = null;
  private paused = false;
  private lastFocusedTrigger: HTMLElement | null = null;

  private readonly apiBaseUrl: string;

  constructor(container: HTMLElement, apiBaseUrl = '') {
    this.container = container;
    this.apiBaseUrl = apiBaseUrl.trim().replace(/\/+$/, '');
  }

  /** Abre WhatsApp de forma segura sin exponer el número en HTML estático. */
  openWhatsApp(
    backendMode: OperationsState['backendMode'],
    serviceAvailable: boolean,
    serviceTitle?: string,
  ): void {
    const cleanTitle = serviceTitle?.trim();
    const message = cleanTitle
      ? `Hola Pugblicidad, me gustaría cotizar: ${cleanTitle}.`
      : 'Hola Pugblicidad, me gustaría cotizar un proyecto.';
    if (backendMode === 'api' && serviceAvailable) {
      const target = `${this.apiBaseUrl}/api/public/contact/whatsapp?text=${encodeURIComponent(message)}`;
      window.open(target, '_blank', 'noopener,noreferrer');
      return;
    }
    const number = WHATSAPP_PARTS.join('');
    const url = `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  openServiceModal(slug: string): void {
    const service = ALL_SERVICES.find((s) => s.slug === slug);
    const backdrop = this.container.querySelector<HTMLElement>('#service-modal-backdrop');
    const dialog = this.container.querySelector<HTMLElement>('#service-modal-dialog');
    if (!service || !backdrop || !dialog) return;

    const active = document.activeElement;
    this.lastFocusedTrigger = active instanceof HTMLElement ? active : null;

    const galleryUrls = resolveServiceGallery(service.slug);
    const galleryHtml =
      galleryUrls.length > 0
        ? `<div class="service-modal-gallery">
            ${galleryUrls
              .map(
                (url, idx) =>
                  `<img src="${escapeHtml(url)}" alt="${escapeHtml(service.title)} — ejemplo ${idx + 1}" loading="lazy" decoding="async" />`,
              )
              .join('')}
          </div>`
        : `<p class="service-modal-gallery-empty">Galería de trabajos en preparación. Escríbenos para ver ejemplos recientes.</p>`;

    const highlightsHtml = service.highlights
      .map((item) => `<li>${escapeHtml(item)}</li>`)
      .join('');

    dialog.innerHTML = `
      <button type="button" class="service-modal-close" data-action="close-service-modal" aria-label="Cerrar detalle del servicio">×</button>
      <div class="service-modal-head">
        <div class="service-icon-min" aria-hidden="true">${service.icon}</div>
        <h3 id="service-modal-title">${escapeHtml(service.title)}</h3>
      </div>
      <p class="service-modal-desc">${escapeHtml(service.detailDesc)}</p>
      <ul class="service-modal-highlights">
        ${highlightsHtml}
      </ul>
      ${galleryHtml}
      <div class="service-modal-actions">
        <button type="button" class="btn-wa-primary" data-action="contact-whatsapp" data-service="${escapeHtml(service.title)}">
          ${WHATSAPP_ICON}
          <span>Cotizar este servicio por WhatsApp</span>
        </button>
      </div>
    `;

    backdrop.classList.remove('hidden');
    document.body.classList.add('modal-open');
    const closeBtn = dialog.querySelector<HTMLButtonElement>('.service-modal-close');
    closeBtn?.focus();
  }

  closeServiceModal(): void {
    const backdrop = this.container.querySelector<HTMLElement>('#service-modal-backdrop');
    if (!backdrop || backdrop.classList.contains('hidden')) return;
    backdrop.classList.add('hidden');
    document.body.classList.remove('modal-open');
    if (this.lastFocusedTrigger && document.body.contains(this.lastFocusedTrigger)) {
      this.lastFocusedTrigger.focus();
    }
    this.lastFocusedTrigger = null;
  }

  goToSlide(index: number): void {
    const total = HERO_SLIDES.length;
    this.activeSlide = ((index % total) + total) % total;
    this.syncCarouselDom();
  }

  nextSlide(): void {
    this.goToSlide(this.activeSlide + 1);
  }

  prevSlide(): void {
    this.goToSlide(this.activeSlide - 1);
  }

  toggleServices(): void {
    this.servicesExpanded = !this.servicesExpanded;
    const extraWrap = this.container.querySelector<HTMLElement>('#services-extra-wrap');
    const toggleBtn = this.container.querySelector<HTMLButtonElement>('#btn-toggle-services');
    if (extraWrap) {
      extraWrap.classList.toggle('is-expanded', this.servicesExpanded);
      extraWrap.setAttribute('aria-hidden', String(!this.servicesExpanded));
    }
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-expanded', String(this.servicesExpanded));
      toggleBtn.innerHTML = this.servicesExpanded
        ? '<span>Ver menos</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 15l-6-6-6 6"/></svg>'
        : '<span>Ver más servicios</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
    }
  }

  private startAutoplay(): void {
    if (this.autoplayId !== null) return;
    this.autoplayId = window.setInterval(() => {
      if (!document.body.contains(this.container)) {
        this.stopAutoplay();
        return;
      }
      if (this.container.classList.contains('hidden') || this.paused) return;
      this.nextSlide();
    }, 5000);
  }

  stopAutoplay(): void {
    if (this.autoplayId !== null) {
      window.clearInterval(this.autoplayId);
      this.autoplayId = null;
    }
  }

  private syncCarouselDom(): void {
    const slides = this.container.querySelectorAll<HTMLElement>('.hero-slide');
    const dots = this.container.querySelectorAll<HTMLButtonElement>('.carousel-dot');
    slides.forEach((el, idx) => {
      const isActive = idx === this.activeSlide;
      el.classList.toggle('is-active', isActive);
      el.setAttribute('aria-hidden', String(!isActive));
    });
    dots.forEach((dot, idx) => {
      const isActive = idx === this.activeSlide;
      dot.classList.toggle('is-active', isActive);
      dot.setAttribute('aria-selected', String(isActive));
    });
  }

  private renderServiceCard(s: ServiceDef): string {
    return `
      <button type="button" class="service-card-min" data-action="open-service-modal" data-slug="${escapeHtml(s.slug)}">
        <div class="service-icon-min" aria-hidden="true">${s.icon}</div>
        <h4>${escapeHtml(s.title)}</h4>
        <p>${escapeHtml(s.desc)}</p>
      </button>
    `;
  }

  render(_opsState: OperationsState): void {
    if (this.mounted) {
      this.startAutoplay();
      return;
    }
    this.mounted = true;

    const safeIg = safeExternalUrl(INSTAGRAM_URL) ?? '#';

    const slidesHtml = HERO_SLIDES.map((slide, idx) => {
      const src = resolvePublicImage(slide.file);
      const loadingAttrs =
        idx === 0
          ? 'loading="eager" fetchpriority="high" decoding="async"'
          : 'loading="lazy" decoding="async"';
      return `
        <div class="hero-slide ${idx === 0 ? 'is-active' : ''}" role="group" aria-roledescription="diapositiva" aria-label="${idx + 1} de ${HERO_SLIDES.length}" aria-hidden="${idx !== 0}">
          <img src="${escapeHtml(src)}" alt="${escapeHtml(slide.alt)}" width="2048" height="2048" class="slide-photo" ${loadingAttrs} />
        </div>
      `;
    }).join('');

    const dotsHtml = HERO_SLIDES.map(
      (slide, idx) =>
        `<button type="button" class="carousel-dot ${idx === 0 ? 'is-active' : ''}" role="tab" aria-selected="${idx === 0}" aria-label="Ver foto ${idx + 1}: ${escapeHtml(slide.alt)}" data-action="carousel-dot" data-idx="${idx}"></button>`,
    ).join('');

    this.container.innerHTML = `
      <div class="lp-shell">
        <!-- HERO EN 2 COLUMNAS -->
        <section class="lp-hero" aria-label="Presentación principal">
          <div class="lp-carousel" id="lp-carousel" tabindex="0" aria-roledescription="carrusel" aria-label="Galería de trabajos de Pugblicidad">
            <div class="lp-carousel-viewport">
              ${slidesHtml}
            </div>
            <button type="button" class="carousel-arrow is-prev" data-action="carousel-prev" aria-label="Trabajo anterior">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <button type="button" class="carousel-arrow is-next" data-action="carousel-next" aria-label="Siguiente trabajo">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>
            </button>
            <div class="carousel-dots" role="tablist" aria-label="Seleccionar trabajo">
              ${dotsHtml}
            </div>
          </div>

          <div class="lp-hero-panel">
            <h1 class="lp-hero-title">Hacemos que tu marca sea imposible de olvidar</h1>
            <p class="lp-hero-subtitle">
              Producción gráfica, impresión y montaje a medida para marcas y comercios que cuidan cada detalle.
            </p>
            <div class="lp-hero-actions">
              <button type="button" class="btn-wa-primary" data-action="contact-whatsapp">
                ${WHATSAPP_ICON}
                <span>Cotizar por WhatsApp</span>
              </button>
            </div>
          </div>
        </section>

        <!-- SERVICIOS (2×3 EXPANDIBLE) -->
        <section class="lp-services" aria-labelledby="lp-services-heading">
          <div class="lp-section-head">
            <h2 id="lp-services-heading">Servicios</h2>
            <p>Soluciones diseñadas y fabricadas a la medida de tu espacio.</p>
          </div>

          <div class="lp-services-grid">
            ${PRIMARY_SERVICES.map((s) => this.renderServiceCard(s)).join('')}
          </div>

          <div id="services-extra-wrap" class="lp-services-expand" aria-hidden="true">
            <div class="lp-services-expand-inner">
              <div class="lp-services-grid lp-services-extra">
                ${EXTRA_SERVICES.map((s) => this.renderServiceCard(s)).join('')}
              </div>
            </div>
          </div>

          <div class="lp-services-more">
            <button type="button" id="btn-toggle-services" class="btn-outline-clean" aria-expanded="false" aria-controls="services-extra-wrap" data-action="toggle-services">
              <span>Ver más servicios</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
            </button>
          </div>
        </section>

        <!-- FOOTER SOBRIO -->
        <footer class="lp-footer">
          <div class="lp-footer-main">
            <div class="lp-footer-brand">
              <div class="brand-logo brand-logo-sm">
                <img src="${escapeHtml(logoUrl)}" alt="Pugblicidad" />
              </div>
              <span class="lp-footer-name">Pugblicidad</span>
            </div>
            <p class="lp-footer-copy">© 2026 Pugblicidad. Todos los derechos reservados.</p>
            <div class="lp-footer-links">
              <a class="lp-social-link" href="${escapeHtml(safeIg)}" target="_blank" rel="noopener noreferrer" aria-label="Instagram oficial de Pugblicidad">
                ${INSTAGRAM_ICON}
                <span>Instagram</span>
              </a>
              <button type="button" class="lp-social-link" data-action="contact-whatsapp" aria-label="WhatsApp de Pugblicidad">
                ${WHATSAPP_ICON}
                <span>WhatsApp</span>
              </button>
            </div>
          </div>
          <nav class="lp-footer-legal" aria-label="Documentos legales y cookies">
            <button type="button" class="lp-legal-link" data-action="open-legal" data-doc="privacidad">Privacidad y Seguridad</button>
            <button type="button" class="lp-legal-link" data-action="open-legal" data-doc="terminos">Términos y Condiciones</button>
            <button type="button" class="lp-legal-link" data-action="open-legal" data-doc="cookies">Política de Cookies</button>
            <button type="button" class="lp-legal-link" data-action="open-cookie-settings">Configurar cookies</button>
          </nav>
        </footer>

        <!-- MODAL CENTRADO DE DETALLE DE SERVICIO -->
        <div
          id="service-modal-backdrop"
          class="service-modal-backdrop hidden"
          data-action="close-service-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="service-modal-title"
        >
          <div id="service-modal-dialog" class="service-modal-dialog"></div>
        </div>
      </div>
    `;

    const carousel = this.container.querySelector<HTMLElement>('#lp-carousel');
    if (carousel) {
      carousel.addEventListener('mouseenter', () => {
        this.paused = true;
      });
      carousel.addEventListener('mouseleave', () => {
        this.paused = false;
      });
      carousel.addEventListener('focusin', () => {
        this.paused = true;
      });
      carousel.addEventListener('focusout', () => {
        this.paused = false;
      });
      carousel.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          this.nextSlide();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          this.prevSlide();
        }
      });
    }

    const modalDialog = this.container.querySelector<HTMLElement>('#service-modal-dialog');
    if (modalDialog) {
      modalDialog.addEventListener('click', (e) => {
        const el = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-action]');
        if (
          el &&
          (el.dataset.action === 'close-service-modal' ||
            el.dataset.action === 'contact-whatsapp')
        ) {
          return;
        }
        e.stopPropagation();
      });
    }

    this.startAutoplay();
  }
}
