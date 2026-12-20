import { escapeHtml, safeExternalUrl } from '../../shared/format';
import logoUrl from '../assets/pugblicidad-logo.webp';
import type { OperationsState } from '../state/OperationsStore';

/**
 * Constantes editables de la portada comercial.
 * Reemplaza `imageUrl` por la ruta o URL de cada foto real cuando estén listas.
 */
export const HERO_SLIDES: ReadonlyArray<{
  title: string;
  category: string;
  caption: string;
  imageUrl: string;
}> = [
  {
    title: 'Corpóreos 3D',
    category: 'Rotulación',
    caption: 'Letras y logotipos en relieve con iluminación LED para fachadas e interiores.',
    imageUrl: '',
  },
  {
    title: 'Stickers y Vinilos',
    category: 'Impresión',
    caption: 'Etiquetas troqueladas, vinilo decorativo y rotulación comercial de alta duración.',
    imageUrl: '',
  },
  {
    title: 'Banners y Pendones',
    category: 'Gran formato',
    caption: 'Piezas de exhibición y lonas publicitarias con acabados limpios y colores vivos.',
    imageUrl: '',
  },
  {
    title: 'Cuadros en MDF',
    category: 'Corte láser',
    caption: 'Piezas decorativas y señalética grabada con precisión milimétrica.',
    imageUrl: '',
  },
  {
    title: 'Fachadas y Montaje',
    category: 'Instalación',
    caption: 'Revestimiento en ACM, ensamblaje eléctrico e instalación en sitio llave en mano.',
    imageUrl: '',
  },
];

/** Número segmentado (editar aquí). Nunca se expone plano en el HTML estático. */
const WHATSAPP_PARTS: readonly string[] = ['58', '412', '000', '0000'];
const INSTAGRAM_URL = 'https://instagram.com/';

interface ServiceDef {
  title: string;
  desc: string;
  icon: string;
}

const PRIMARY_SERVICES: readonly ServiceDef[] = [
  {
    title: 'Corpóreos 3D',
    desc: 'Letras y logotipos con volumen en acrílico, metal o ACM con iluminación opcional.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18V6l6 12V6"/><path d="M14 6h5a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-5z"/><path d="M14 12h7"/></svg>',
  },
  {
    title: 'Fachadas en ACM',
    desc: 'Revestimiento comercial duradero, estructura metálica y acabados limpios.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18"/><path d="M9 10v10"/><path d="M15 10v10"/></svg>',
  },
  {
    title: 'Banners y Lonas',
    desc: 'Impresión en gran formato resistente para exteriores, eventos y promociones.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11l-8-2.5L4 16V5z"/><path d="M4 19h16"/></svg>',
  },
  {
    title: 'Stickers y Vinilos',
    desc: 'Adhesivos troquelados, etiquetas comerciales y vinilos para vitrinas y vehículos.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8l6-6V5a2 2 0 0 0-2-2z"/><path d="M14 21v-6h6"/></svg>',
  },
  {
    title: 'Pendones Roll-up',
    desc: 'Soportes portátiles de armado rápido ideales para puntos de venta y ferias.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="3" width="10" height="14" rx="1.5"/><path d="M5 20h14"/><path d="M12 17v3"/></svg>',
  },
  {
    title: 'Cuadros en MDF',
    desc: 'Cortes precisos, relieves decorativos y piezas personalizadas listas para colgar.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 15l4-4 3 3 3-3 2 4"/></svg>',
  },
];

const EXTRA_SERVICES: readonly ServiceDef[] = [
  {
    title: 'Neón Flex',
    desc: 'Líneas luminosas de silicona sobre base acrílica para ambientes y marcas modernas.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 10-12h-7l0-8z"/></svg>',
  },
  {
    title: 'Cajas de Luz',
    desc: 'Gabinetes retroiluminados de brillo uniforme para visibilidad diurna y nocturna.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 10h8"/><path d="M8 14h5"/></svg>',
  },
  {
    title: 'Impresión DTF',
    desc: 'Estampado textil de alta definición para uniformes, franelas y mercancía.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20 7l-3-3h-2a3 3 0 0 1-6 0H7L4 7l2 4 2-1v10h8V10l2 1 2-4z"/></svg>',
  },
  {
    title: 'Corte Láser y Montaje',
    desc: 'Maquinado de precisión en múltiples materiales e instalación profesional en sitio.',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>',
  },
];

const WHATSAPP_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>';

const INSTAGRAM_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>';

const SLIDE_ARTWORKS: readonly string[] = [
  // Corpóreos 3D
  '<svg viewBox="0 0 480 360" class="slide-svg" aria-hidden="true"><rect x="64" y="88" width="352" height="184" rx="16" fill="none" stroke="currentColor" stroke-opacity="0.14" stroke-width="2"/><rect x="108" y="136" width="124" height="88" rx="12" fill="none" stroke="currentColor" stroke-opacity="0.85" stroke-width="6"/><rect x="120" y="148" width="124" height="88" rx="12" fill="none" stroke="#F8AE10" stroke-width="4"/><circle cx="320" cy="180" r="48" fill="#F8AE10" fill-opacity="0.18" stroke="#F8AE10" stroke-width="4"/><circle cx="308" cy="168" r="48" fill="none" stroke="currentColor" stroke-opacity="0.85" stroke-width="6"/></svg>',
  // Stickers y Vinilos
  '<svg viewBox="0 0 480 360" class="slide-svg" aria-hidden="true"><rect x="122" y="76" width="150" height="150" rx="28" fill="none" stroke="currentColor" stroke-opacity="0.8" stroke-width="5"/><path d="M272 190c0 20-16 36-36 36l36-36z" fill="#F8AE10"/><circle cx="304" cy="212" r="68" fill="#F8AE10" fill-opacity="0.16" stroke="#F8AE10" stroke-width="4"/><rect x="158" y="128" width="76" height="12" rx="6" fill="currentColor" fill-opacity="0.22"/><rect x="158" y="152" width="52" height="10" rx="5" fill="#F8AE10" fill-opacity="0.85"/></svg>',
  // Banners y Pendones
  '<svg viewBox="0 0 480 360" class="slide-svg" aria-hidden="true"><rect x="96" y="78" width="184" height="148" rx="12" fill="none" stroke="currentColor" stroke-opacity="0.8" stroke-width="5"/><path d="M96 184l58-42 46 34 32-24 48 38" fill="none" stroke="#F8AE10" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><rect x="314" y="64" width="78" height="196" rx="10" fill="none" stroke="currentColor" stroke-opacity="0.7" stroke-width="4"/><rect x="328" y="88" width="50" height="62" rx="6" fill="#F8AE10" fill-opacity="0.22" stroke="#F8AE10" stroke-width="2.5"/><path d="M300 264h106" stroke="currentColor" stroke-opacity="0.6" stroke-width="5" stroke-linecap="round"/></svg>',
  // Cuadros en MDF
  '<svg viewBox="0 0 480 360" class="slide-svg" aria-hidden="true"><rect x="92" y="74" width="132" height="196" rx="10" fill="none" stroke="currentColor" stroke-opacity="0.8" stroke-width="5"/><rect x="108" y="90" width="100" height="164" rx="6" fill="none" stroke="#F8AE10" stroke-width="2.5"/><rect x="256" y="96" width="132" height="152" rx="10" fill="none" stroke="currentColor" stroke-opacity="0.8" stroke-width="5"/><path d="M286 206l36-52 34 52z" fill="#F8AE10" fill-opacity="0.24" stroke="#F8AE10" stroke-width="3"/></svg>',
  // Fachadas y Montaje
  '<svg viewBox="0 0 480 360" class="slide-svg" aria-hidden="true"><rect x="74" y="82" width="332" height="148" rx="12" fill="none" stroke="currentColor" stroke-opacity="0.8" stroke-width="5"/><path d="M74 134h332M184 82v148M296 82v148" stroke="currentColor" stroke-opacity="0.18" stroke-width="2"/><rect x="128" y="148" width="224" height="36" rx="8" fill="#F8AE10" fill-opacity="0.22" stroke="#F8AE10" stroke-width="3"/><path d="M56 266h368" stroke="currentColor" stroke-opacity="0.5" stroke-width="4" stroke-linecap="round"/></svg>',
];

export class LandingView {
  private readonly container: HTMLElement;
  private mounted = false;
  private activeSlide = 0;
  private servicesExpanded = false;
  private autoplayId: number | null = null;
  private paused = false;

  private readonly apiBaseUrl: string;

  constructor(container: HTMLElement, apiBaseUrl = '') {
    this.container = container;
    this.apiBaseUrl = apiBaseUrl.trim().replace(/\/+$/, '');
  }

  /** Abre WhatsApp de forma segura sin exponer el número en HTML estático. */
  openWhatsApp(backendMode: OperationsState['backendMode'], serviceAvailable: boolean): void {
    const message = 'Hola Pugblicidad, me gustaría cotizar un proyecto.';
    if (backendMode === 'api' && serviceAvailable) {
      const target = `${this.apiBaseUrl}/api/public/contact/whatsapp?text=${encodeURIComponent(message)}`;
      window.open(target, '_blank', 'noopener,noreferrer');
      return;
    }
    const number = WHATSAPP_PARTS.join('');
    const url = `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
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
      <article class="service-card-min">
        <div class="service-icon-min" aria-hidden="true">${s.icon}</div>
        <h4>${escapeHtml(s.title)}</h4>
        <p>${escapeHtml(s.desc)}</p>
      </article>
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
      const safeImg = safeExternalUrl(slide.imageUrl);
      const media = safeImg
        ? `<img src="${escapeHtml(safeImg)}" alt="${escapeHtml(slide.title)}" class="slide-photo" loading="${idx === 0 ? 'eager' : 'lazy'}" />`
        : `<div class="slide-placeholder">${SLIDE_ARTWORKS[idx] ?? SLIDE_ARTWORKS[0]}</div>`;
      return `
        <div class="hero-slide ${idx === 0 ? 'is-active' : ''}" role="group" aria-roledescription="diapositiva" aria-label="${idx + 1} de ${HERO_SLIDES.length}: ${escapeHtml(slide.title)}" aria-hidden="${idx !== 0}">
          ${media}
          <div class="slide-caption">
            <span class="slide-category">${escapeHtml(slide.category)}</span>
            <h3>${escapeHtml(slide.title)}</h3>
            <p>${escapeHtml(slide.caption)}</p>
          </div>
        </div>
      `;
    }).join('');

    const dotsHtml = HERO_SLIDES.map(
      (slide, idx) =>
        `<button type="button" class="carousel-dot ${idx === 0 ? 'is-active' : ''}" role="tab" aria-selected="${idx === 0}" aria-label="Ver ${escapeHtml(slide.title)}" data-action="carousel-dot" data-idx="${idx}"></button>`,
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
          <div class="lp-footer-brand">
            <div class="brand-logo brand-logo-sm">
              <img src="${escapeHtml(logoUrl)}" alt="Pugblicidad" />
            </div>
            <span class="lp-footer-name">Pugblicidad</span>
          </div>
          <p class="lp-footer-copy">© 2026 Pugblicidad. Todos los derechos reservados.</p>
          <div class="lp-footer-links">
            <a class="lp-social-link" href="${escapeHtml(safeIg)}" target="_blank" rel="noopener noreferrer" aria-label="Instagram de Pugblicidad">
              ${INSTAGRAM_ICON}
              <span>Instagram</span>
            </a>
            <button type="button" class="lp-social-link" data-action="contact-whatsapp" aria-label="WhatsApp de Pugblicidad">
              ${WHATSAPP_ICON}
              <span>WhatsApp</span>
            </button>
          </div>
        </footer>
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

    this.startAutoplay();
  }
}
