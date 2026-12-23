import type { CookieConsentPreferences } from '../../shared/cookieConsent';

export type ConsentLegalDoc = 'privacidad' | 'terminos' | 'cookies';

export interface CookieConsentCallbacks {
  onSave: (prefs: {
    preferences: boolean;
    analytics: boolean;
    termsAccepted: boolean;
  }) => void;
  onOpenLegal: (doc: ConsentLegalDoc) => void;
}

let modalSeq = 0;

/**
 * Banner y modal accesible de consentimiento de cookies y aceptación de términos.
 * Construye todo el DOM con `document.createElement` y `textContent` (cero `innerHTML`).
 */
export class CookieConsentView {
  private readonly callbacks: CookieConsentCallbacks;
  private bannerEl: HTMLElement | null = null;
  private modalBackdrop: HTMLElement | null = null;
  private returnFocusEl: HTMLElement | null = null;
  private onKeyDownHandler: ((event: KeyboardEvent) => void) | null = null;

  constructor(callbacks: CookieConsentCallbacks) {
    this.callbacks = callbacks;
  }

  showBannerIfNeeded(current: CookieConsentPreferences | null): void {
    if (current) {
      this.hideBanner();
      return;
    }

    this.hideBanner();

    const banner = document.createElement('div');
    banner.className = 'cookie-banner';
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', 'Aviso de cookies y términos');

    const content = document.createElement('div');
    content.className = 'cookie-banner-content';

    const title = document.createElement('h2');
    title.className = 'cookie-banner-title';
    title.textContent = 'Uso de cookies y términos';

    const text = document.createElement('p');
    text.className = 'cookie-banner-text';
    text.appendChild(
      document.createTextNode(
        'Usamos cookies técnicas estrictamente necesarias para el funcionamiento seguro del sitio y, si lo autorizas, preferencias opcionales. Consulta nuestra ',
      ),
    );
    text.appendChild(this.createLegalLink('Política de Privacidad', 'privacidad'));
    text.appendChild(document.createTextNode(', los '));
    text.appendChild(this.createLegalLink('Términos y Condiciones', 'terminos'));
    text.appendChild(document.createTextNode(' y la '));
    text.appendChild(this.createLegalLink('Política de Cookies', 'cookies'));
    text.appendChild(document.createTextNode('.'));

    content.appendChild(title);
    content.appendChild(text);

    const actions = document.createElement('div');
    actions.className = 'cookie-banner-actions';

    const essentialBtn = document.createElement('button');
    essentialBtn.type = 'button';
    essentialBtn.className = 'btn cookie-btn cookie-btn-essential';
    essentialBtn.textContent = 'Solo esenciales';
    essentialBtn.addEventListener('click', () => {
      this.hideBanner();
      this.callbacks.onSave({
        preferences: false,
        analytics: false,
        termsAccepted: true,
      });
    });

    const customizeBtn = document.createElement('button');
    customizeBtn.type = 'button';
    customizeBtn.className = 'btn cookie-btn cookie-btn-customize';
    customizeBtn.textContent = 'Personalizar';
    customizeBtn.addEventListener('click', () => {
      this.openModal(current, customizeBtn);
    });

    const acceptAllBtn = document.createElement('button');
    acceptAllBtn.type = 'button';
    acceptAllBtn.className = 'btn cookie-btn cookie-btn-accept';
    acceptAllBtn.textContent = 'Aceptar todas';
    acceptAllBtn.addEventListener('click', () => {
      this.hideBanner();
      this.callbacks.onSave({
        preferences: true,
        analytics: true,
        termsAccepted: true,
      });
    });

    actions.appendChild(essentialBtn);
    actions.appendChild(customizeBtn);
    actions.appendChild(acceptAllBtn);

    banner.appendChild(content);
    banner.appendChild(actions);

    this.bannerEl = banner;
    document.body.appendChild(banner);
  }

  hideBanner(): void {
    if (this.bannerEl) {
      this.bannerEl.remove();
      this.bannerEl = null;
    }
  }

  isModalOpen(): boolean {
    return this.modalBackdrop !== null;
  }

  openModal(
    current: CookieConsentPreferences | null,
    opener?: HTMLElement | null,
  ): void {
    if (this.modalBackdrop) {
      this.closeModal();
    }

    const seq = ++modalSeq;
    const titleId = `cookie-modal-title-${seq}`;
    const essentialId = `cookie-cat-essential-${seq}`;
    const prefsId = `cookie-cat-prefs-${seq}`;
    const analyticsId = `cookie-cat-analytics-${seq}`;
    const termsId = `cookie-terms-check-${seq}`;

    this.returnFocusEl =
      opener !== undefined
        ? opener
        : document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;

    const backdrop = document.createElement('div');
    backdrop.className = 'cookie-modal-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', titleId);

    const dialog = document.createElement('div');
    dialog.className = 'cookie-modal-dialog';

    // Header
    const header = document.createElement('div');
    header.className = 'cookie-modal-head';

    const titleEl = document.createElement('h3');
    titleEl.id = titleId;
    titleEl.className = 'cookie-modal-title';
    titleEl.textContent = 'Preferencias de cookies y términos';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'cookie-modal-close';
    closeBtn.setAttribute('aria-label', 'Cerrar preferencias de cookies');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => {
      this.closeModal();
    });

    header.appendChild(titleEl);
    header.appendChild(closeBtn);
    dialog.appendChild(header);

    // Categories
    const categories = document.createElement('div');
    categories.className = 'cookie-cats';

    const essentialRow = this.createCategoryRow({
      id: essentialId,
      title: 'Cookies estrictamente necesarias',
      description:
        'Permiten el funcionamiento seguro del sitio, la gestión de sesión y el guardado de tu elección de consentimiento.',
      checked: true,
      disabled: true,
      badge: 'Siempre activas',
    });

    const prefsRow = this.createCategoryRow({
      id: prefsId,
      title: 'Preferencias de interfaz',
      description:
        'Guarda el tema claro/oscuro y ayudas locales del navegador para mejorar tu experiencia.',
      checked: current ? current.preferences : true,
      disabled: false,
    });

    const analyticsRow = this.createCategoryRow({
      id: analyticsId,
      title: 'Analítica y rendimiento',
      description:
        'Ayuda a medir el uso y mejorar el rendimiento. Actualmente no hay rastreadores de terceros activos.',
      checked: current ? current.analytics : false,
      disabled: false,
    });

    categories.appendChild(essentialRow.row);
    categories.appendChild(prefsRow.row);
    categories.appendChild(analyticsRow.row);
    dialog.appendChild(categories);

    // Terms acceptance row
    const termsRow = document.createElement('div');
    termsRow.className = 'cookie-terms-row';

    const termsInput = document.createElement('input');
    termsInput.type = 'checkbox';
    termsInput.id = termsId;
    termsInput.className = 'cookie-terms-check';
    termsInput.checked = current ? current.termsAccepted : false;

    const termsLabel = document.createElement('label');
    termsLabel.className = 'cookie-terms-label';
    termsLabel.htmlFor = termsId;
    termsLabel.appendChild(document.createTextNode('He leído y acepto los '));
    termsLabel.appendChild(
      this.createLegalLink('Términos y Condiciones', 'terminos'),
    );
    termsLabel.appendChild(document.createTextNode(' y la '));
    termsLabel.appendChild(
      this.createLegalLink('Política de Privacidad y Seguridad', 'privacidad'),
    );
    termsLabel.appendChild(document.createTextNode('.'));

    termsRow.appendChild(termsInput);
    termsRow.appendChild(termsLabel);
    dialog.appendChild(termsRow);

    // Inline error
    const errorEl = document.createElement('p');
    errorEl.className = 'cookie-error hidden';
    errorEl.setAttribute('role', 'alert');
    dialog.appendChild(errorEl);

    termsInput.addEventListener('change', () => {
      if (termsInput.checked) {
        errorEl.textContent = '';
        errorEl.classList.add('hidden');
      }
    });

    // Actions
    const actions = document.createElement('div');
    actions.className = 'cookie-modal-actions';

    const essentialBtn = document.createElement('button');
    essentialBtn.type = 'button';
    essentialBtn.className = 'btn cookie-btn cookie-btn-essential';
    essentialBtn.textContent = 'Solo esenciales';
    essentialBtn.addEventListener('click', () => {
      this.hideBanner();
      this.closeModal();
      this.callbacks.onSave({
        preferences: false,
        analytics: false,
        termsAccepted: true,
      });
    });

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn cookie-btn cookie-btn-save';
    saveBtn.textContent = 'Guardar preferencias';
    saveBtn.addEventListener('click', () => {
      if (!termsInput.checked) {
        errorEl.textContent =
          'Debes aceptar los Términos y Condiciones y la Política de Privacidad y Seguridad para guardar tus preferencias.';
        errorEl.classList.remove('hidden');
        termsInput.focus();
        return;
      }

      this.hideBanner();
      this.closeModal();
      this.callbacks.onSave({
        preferences: prefsRow.input.checked,
        analytics: analyticsRow.input.checked,
        termsAccepted: true,
      });
    });

    const acceptAllBtn = document.createElement('button');
    acceptAllBtn.type = 'button';
    acceptAllBtn.className = 'btn cookie-btn cookie-btn-accept';
    acceptAllBtn.textContent = 'Aceptar todas';
    acceptAllBtn.addEventListener('click', () => {
      this.hideBanner();
      this.closeModal();
      this.callbacks.onSave({
        preferences: true,
        analytics: true,
        termsAccepted: true,
      });
    });

    actions.appendChild(essentialBtn);
    actions.appendChild(saveBtn);
    actions.appendChild(acceptAllBtn);
    dialog.appendChild(actions);

    backdrop.appendChild(dialog);

    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) {
        this.closeModal();
      }
    });

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.closeModal();
      }
    };

    this.modalBackdrop = backdrop;
    this.onKeyDownHandler = onKeyDown;

    document.body.appendChild(backdrop);
    document.body.classList.add('cookie-modal-open');
    document.addEventListener('keydown', onKeyDown, true);

    closeBtn.focus();
  }

  closeModal(): void {
    if (this.onKeyDownHandler) {
      document.removeEventListener('keydown', this.onKeyDownHandler, true);
      this.onKeyDownHandler = null;
    }

    if (this.modalBackdrop) {
      this.modalBackdrop.remove();
      this.modalBackdrop = null;
    }

    document.body.classList.remove('cookie-modal-open');

    const focusTarget = this.returnFocusEl;
    this.returnFocusEl = null;
    if (focusTarget && document.body.contains(focusTarget)) {
      focusTarget.focus();
    }
  }

  private createLegalLink(label: string, doc: ConsentLegalDoc): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cookie-link';
    btn.textContent = label;
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.callbacks.onOpenLegal(doc);
    });
    return btn;
  }

  private createCategoryRow(options: {
    id: string;
    title: string;
    description: string;
    checked: boolean;
    disabled: boolean;
    badge?: string;
  }): { row: HTMLElement; input: HTMLInputElement } {
    const row = document.createElement('div');
    row.className = 'cookie-cat';

    const info = document.createElement('div');
    info.className = 'cookie-cat-info';

    const header = document.createElement('div');
    header.className = 'cookie-cat-head';

    const label = document.createElement('label');
    label.className = 'cookie-cat-title';
    label.htmlFor = options.id;
    label.textContent = options.title;
    header.appendChild(label);

    if (options.badge) {
      const badge = document.createElement('span');
      badge.className = 'cookie-cat-badge';
      badge.textContent = options.badge;
      header.appendChild(badge);
    }

    const desc = document.createElement('p');
    desc.className = 'cookie-cat-desc';
    desc.textContent = options.description;

    info.appendChild(header);
    info.appendChild(desc);

    const toggleWrap = document.createElement('div');
    toggleWrap.className = 'cookie-cat-toggle';

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = options.id;
    input.className = 'cookie-switch';
    input.checked = options.checked;
    input.disabled = options.disabled;

    toggleWrap.appendChild(input);

    row.appendChild(info);
    row.appendChild(toggleWrap);

    return { row, input };
  }
}
