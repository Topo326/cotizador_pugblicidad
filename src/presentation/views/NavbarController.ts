import { escapeHtml } from '../../shared/format';
import type { OperationsState } from '../state/OperationsStore';

export interface NavbarElements {
  header: HTMLElement;
  desktopNav: HTMLElement;
  menuToggle: HTMLElement;
  mobileDrawer: HTMLElement;
}

const MENU_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/></svg>';

const CLOSE_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12"/><path d="M18 6l-12 12"/></svg>';

/**
 * Controla la navegación de escritorio y el drawer móvil/tableta según rol.
 * Colapsa en <=1024px para Admin (nav denso) y <=860px para el resto.
 */
export class NavbarController {
  private readonly header: HTMLElement;
  private readonly desktopNav: HTMLElement;
  private readonly menuToggle: HTMLElement;
  private readonly mobileDrawer: HTMLElement;
  private readonly mqWide: MediaQueryList;
  private readonly mqMid: MediaQueryList;
  private lastSignature = '';
  private open = false;

  constructor(elements: NavbarElements) {
    this.header = elements.header;
    this.desktopNav = elements.desktopNav;
    this.menuToggle = elements.menuToggle;
    this.mobileDrawer = elements.mobileDrawer;

    this.mqWide = window.matchMedia('(min-width: 1025px)');
    this.mqMid = window.matchMedia('(min-width: 861px)');

    this.syncToggleState();
    this.bindEvents();
  }

  isOpen(): boolean {
    return this.open;
  }

  toggle(): void {
    this.open = !this.open;
    this.syncToggleState();
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.syncToggleState();
  }

  render(opsState: OperationsState): void {
    const { user, page } = opsState;
    const isAdmin = Boolean(user?.esAdmin);
    this.header.classList.toggle('is-dense-nav', isAdmin);

    const sig = `${user ? `${user.id}:${isAdmin ? 'admin' : user.rolNombre}` : 'public'}|${page}`;
    if (sig === this.lastSignature) return;
    this.lastSignature = sig;

    if (!user) {
      this.desktopNav.innerHTML = `
        <button type="button" id="tab-btn-consulta" data-action="nav-page" data-arg="consulta" class="tab-btn ${page === 'consulta' ? 'is-active' : ''}">Clientes</button>
        <button type="button" id="tab-btn-login" data-action="nav-page" data-arg="login" class="tab-btn ${page === 'login' ? 'is-active' : ''}">Trabajadores</button>
      `;
      this.mobileDrawer.innerHTML = `
        <button type="button" data-action="nav-page" data-arg="consulta" class="mobile-nav-item ${page === 'consulta' ? 'is-active' : ''}">Clientes</button>
        <button type="button" data-action="nav-page" data-arg="login" class="mobile-nav-item ${page === 'login' ? 'is-active' : ''}">Trabajadores</button>
      `;
      return;
    }

    if (!isAdmin) {
      const roleLabel = escapeHtml(user.rolNombre);
      this.desktopNav.innerHTML = `
        <button type="button" id="tab-btn-operaciones" data-action="nav-page" data-arg="operaciones" class="tab-btn ${page === 'operaciones' ? 'is-active' : ''}">Mi Bandeja (${roleLabel})</button>
        <button type="button" id="tab-btn-taller" data-action="nav-page" data-arg="taller" class="tab-btn ${page === 'taller' ? 'is-active' : ''}">Modo Taller 3D</button>
        <button type="button" id="tab-btn-logout" data-action="logout" class="tab-btn is-logout">Salir</button>
      `;
      this.mobileDrawer.innerHTML = `
        <button type="button" data-action="nav-page" data-arg="operaciones" class="mobile-nav-item ${page === 'operaciones' ? 'is-active' : ''}">Mi Bandeja (${roleLabel})</button>
        <button type="button" data-action="nav-page" data-arg="taller" class="mobile-nav-item ${page === 'taller' ? 'is-active' : ''}">Modo Taller 3D</button>
        <button type="button" data-action="logout" class="mobile-nav-item is-logout">Salir</button>
      `;
      return;
    }

    this.desktopNav.innerHTML = `
      <button type="button" id="tab-btn-operaciones" data-action="nav-page" data-arg="operaciones" class="tab-btn ${page === 'operaciones' ? 'is-active' : ''}">Tablero</button>
      <button type="button" id="tab-btn-cotizador" data-action="nav-page" data-arg="cotizador" class="tab-btn ${page === 'cotizador' ? 'is-active' : ''}">Cotizador 3D</button>
      <button type="button" id="tab-btn-cliente" data-action="nav-page" data-arg="cliente" class="tab-btn ${page === 'cliente' ? 'is-active' : ''}">Vista Cliente</button>
      <button type="button" id="tab-btn-taller" data-action="nav-page" data-arg="taller" class="tab-btn ${page === 'taller' ? 'is-active' : ''}">Taller</button>
      <button type="button" id="tab-btn-costos" data-action="nav-page" data-arg="costos" class="tab-btn ${page === 'costos' ? 'is-active' : ''}">Costos</button>
      <button type="button" id="tab-btn-logout" data-action="logout" class="tab-btn is-logout">Salir</button>
    `;

    this.mobileDrawer.innerHTML = `
      <div class="mobile-nav-group">
        <span class="mobile-nav-group-title">Gestión</span>
        <button type="button" data-action="nav-page" data-arg="operaciones" class="mobile-nav-item ${page === 'operaciones' ? 'is-active' : ''}">Tablero</button>
        <button type="button" data-action="nav-page" data-arg="costos" class="mobile-nav-item ${page === 'costos' ? 'is-active' : ''}">Costos</button>
      </div>
      <div class="mobile-nav-group">
        <span class="mobile-nav-group-title">Producción y diseño</span>
        <button type="button" data-action="nav-page" data-arg="cotizador" class="mobile-nav-item ${page === 'cotizador' ? 'is-active' : ''}">Cotizador 3D</button>
        <button type="button" data-action="nav-page" data-arg="cliente" class="mobile-nav-item ${page === 'cliente' ? 'is-active' : ''}">Vista Cliente</button>
        <button type="button" data-action="nav-page" data-arg="taller" class="mobile-nav-item ${page === 'taller' ? 'is-active' : ''}">Taller</button>
      </div>
      <div class="mobile-nav-group">
        <span class="mobile-nav-group-title">Cuenta</span>
        <button type="button" data-action="logout" class="mobile-nav-item is-logout">Salir</button>
      </div>
    `;
  }

  private syncToggleState(): void {
    this.mobileDrawer.classList.toggle('is-open', this.open);
    this.mobileDrawer.setAttribute('aria-hidden', String(!this.open));
    this.menuToggle.setAttribute('aria-expanded', String(this.open));
    this.menuToggle.setAttribute(
      'aria-label',
      this.open ? 'Cerrar menú de navegación' : 'Abrir menú de navegación',
    );
    this.menuToggle.innerHTML = this.open ? CLOSE_ICON : MENU_ICON;
  }

  private bindEvents(): void {
    const checkViewport = (): void => {
      if (!this.open) return;
      const isDense = this.header.classList.contains('is-dense-nav');
      if (this.mqWide.matches || (!isDense && this.mqMid.matches)) {
        this.close();
      }
    };

    this.mqWide.addEventListener('change', checkViewport);
    this.mqMid.addEventListener('change', checkViewport);

    document.addEventListener('click', (event) => {
      if (!this.open) return;
      const target = event.target as Node | null;
      if (target && !this.header.contains(target)) {
        this.close();
      }
    });
  }
}
