import {
  COOKIE_INVENTORY,
  LEGAL_DOCUMENTS,
  LEGAL_UPDATED_AT,
  LEGAL_VERSION,
  type LegalDocId,
} from '../legal/legalContent';

export interface LegalViewCallbacks {
  onSelectDoc: (doc: LegalDocId) => void;
  onGoHome: () => void;
  onOpenCookieSettings: (opener?: HTMLElement) => void;
}

const DOC_ORDER: readonly LegalDocId[] = ['privacidad', 'terminos', 'cookies'];

const COOKIE_TABLE_HEADERS: readonly string[] = [
  'Nombre / Clave',
  'Categoría',
  'Almacenamiento',
  'Duración',
  'Finalidad',
];

function createEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

export class LegalView {
  private readonly container: HTMLElement;
  private readonly callbacks: LegalViewCallbacks;

  constructor(container: HTMLElement, callbacks: LegalViewCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
  }

  render(docId: LegalDocId): void {
    const doc = LEGAL_DOCUMENTS[docId];
    this.container.replaceChildren();

    const article = createEl('article', 'legal-page');
    article.setAttribute('aria-labelledby', 'legal-doc-title');

    article.appendChild(this.buildTopbar(docId));
    article.appendChild(this.buildHeader(doc.title, doc.subtitle, doc.notice));
    article.appendChild(this.buildSections(doc.sections));

    if (docId === 'cookies') {
      article.appendChild(this.buildCookieInventorySection());
    }

    this.container.appendChild(article);
  }

  private buildTopbar(activeDocId: LegalDocId): HTMLElement {
    const nav = createEl('nav', 'legal-topbar');
    nav.setAttribute('aria-label', 'Navegación de documentos legales');

    const backBtn = createEl(
      'button',
      'btn btn-outline-clean btn-sm legal-back-btn',
      'Volver al inicio',
    );
    backBtn.type = 'button';
    backBtn.addEventListener('click', () => {
      this.callbacks.onGoHome();
    });
    nav.appendChild(backBtn);

    const tabs = createEl('div', 'legal-tabs');
    for (const id of DOC_ORDER) {
      const tabDoc = LEGAL_DOCUMENTS[id];
      const isActive = id === activeDocId;
      const btn = createEl(
        'button',
        isActive ? 'legal-tab is-active' : 'legal-tab',
        tabDoc.tabLabel,
      );
      btn.type = 'button';
      if (isActive) {
        btn.setAttribute('aria-current', 'page');
      }
      btn.addEventListener('click', () => {
        if (id !== activeDocId) {
          this.callbacks.onSelectDoc(id);
        }
      });
      tabs.appendChild(btn);
    }
    nav.appendChild(tabs);

    return nav;
  }

  private buildHeader(title: string, subtitle: string, notice: string): HTMLElement {
    const header = createEl('header', 'legal-header');

    const meta = createEl('div', 'legal-meta');
    meta.appendChild(createEl('span', 'legal-meta-item', `Versión ${LEGAL_VERSION}`));
    meta.appendChild(
      createEl('span', 'legal-meta-item', `Última actualización: ${LEGAL_UPDATED_AT}`),
    );
    header.appendChild(meta);

    const heading = createEl('h2', 'legal-title', title);
    heading.id = 'legal-doc-title';
    header.appendChild(heading);

    header.appendChild(createEl('p', 'legal-subtitle', subtitle));

    const noticeBox = createEl('aside', 'legal-notice');
    noticeBox.setAttribute('role', 'note');
    noticeBox.appendChild(createEl('p', undefined, notice));
    header.appendChild(noticeBox);

    return header;
  }

  private buildSections(
    sections: readonly {
      id: string;
      heading: string;
      paragraphs: readonly string[];
      bullets?: readonly string[];
    }[],
  ): HTMLElement {
    const body = createEl('div', 'legal-body');

    for (const section of sections) {
      const sectionEl = createEl('section', 'legal-section');
      sectionEl.id = `legal-section-${section.id}`;

      sectionEl.appendChild(createEl('h3', 'legal-section-title', section.heading));

      for (const paragraph of section.paragraphs) {
        sectionEl.appendChild(createEl('p', undefined, paragraph));
      }

      if (section.bullets && section.bullets.length > 0) {
        const list = createEl('ul', 'legal-list');
        for (const item of section.bullets) {
          list.appendChild(createEl('li', undefined, item));
        }
        sectionEl.appendChild(list);
      }

      body.appendChild(sectionEl);
    }

    return body;
  }

  private buildCookieInventorySection(): HTMLElement {
    const section = createEl('section', 'legal-section legal-inventory-section');
    section.id = 'legal-section-inventario';

    section.appendChild(
      createEl(
        'h3',
        'legal-section-title',
        'Inventario de cookies y almacenamiento local',
      ),
    );
    section.appendChild(
      createEl(
        'p',
        undefined,
        'Detalle exacto de cada cookie HTTP y clave de almacenamiento local utilizada actualmente en la plataforma.',
      ),
    );

    const wrap = createEl('div', 'legal-table-wrap');
    const table = createEl('table', 'legal-table');

    const thead = createEl('thead');
    const headerRow = createEl('tr');
    for (const label of COOKIE_TABLE_HEADERS) {
      const th = createEl('th', undefined, label);
      th.scope = 'col';
      headerRow.appendChild(th);
    }
    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = createEl('tbody');
    for (const row of COOKIE_INVENTORY) {
      const tr = createEl('tr');

      const nameCell = createEl('td');
      nameCell.setAttribute('data-label', COOKIE_TABLE_HEADERS[0]);
      nameCell.appendChild(createEl('code', 'legal-cookie-name', row.name));
      tr.appendChild(nameCell);

      const categoryCell = createEl('td');
      categoryCell.setAttribute('data-label', COOKIE_TABLE_HEADERS[1]);
      categoryCell.appendChild(
        createEl(
          'span',
          `legal-category-badge is-${row.category}`,
          row.categoryLabel,
        ),
      );
      tr.appendChild(categoryCell);

      const storageCell = createEl('td', undefined, row.storage);
      storageCell.setAttribute('data-label', COOKIE_TABLE_HEADERS[2]);
      tr.appendChild(storageCell);

      const durationCell = createEl('td', undefined, row.duration);
      durationCell.setAttribute('data-label', COOKIE_TABLE_HEADERS[3]);
      tr.appendChild(durationCell);

      const purposeCell = createEl('td', undefined, row.purpose);
      purposeCell.setAttribute('data-label', COOKIE_TABLE_HEADERS[4]);
      tr.appendChild(purposeCell);

      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
    section.appendChild(wrap);

    const actions = createEl('div', 'legal-actions');
    const settingsBtn = createEl(
      'button',
      'btn btn-primary btn-sm legal-cookie-btn',
      'Configurar preferencias de cookies',
    );
    settingsBtn.type = 'button';
    settingsBtn.addEventListener('click', () => {
      this.callbacks.onOpenCookieSettings(settingsBtn);
    });
    actions.appendChild(settingsBtn);
    section.appendChild(actions);

    return section;
  }
}
