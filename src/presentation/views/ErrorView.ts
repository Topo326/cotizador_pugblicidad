import {
  resolveHttpErrorSpec,
  type ErrorPrimaryAction,
  type ErrorSecondaryAction,
} from '../../shared/httpErrors';

export interface ErrorViewCallbacks {
  onGoHome: () => void;
  onGoLogin: () => void;
  onGoConsulta: () => void;
  onRetry: () => void;
}

type ErrorActionKey = ErrorPrimaryAction | ErrorSecondaryAction;

const SVG_NS = 'http://www.w3.org/2000/svg';

const ACTION_LABELS: Record<ErrorActionKey, string> = {
  home: 'Volver al inicio',
  login: 'Acceso de trabajadores',
  consulta: 'Consultar pedido',
  retry: 'Reintentar',
};

function createSvgElement<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, value);
  }
  return el;
}

function buildStatusIcon(status: number): SVGSVGElement {
  const svg = createSvgElement('svg', {
    viewBox: '0 0 24 24',
    width: '28',
    height: '28',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.8',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    focusable: 'false',
  });

  if (status === 401 || status === 403) {
    svg.appendChild(
      createSvgElement('rect', {
        x: '4',
        y: '11',
        width: '16',
        height: '10',
        rx: '2',
      }),
    );
    svg.appendChild(
      createSvgElement('path', {
        d: 'M8 11V7a4 4 0 0 1 8 0v4',
      }),
    );
    return svg;
  }

  if (status === 404) {
    svg.appendChild(
      createSvgElement('circle', {
        cx: '11',
        cy: '11',
        r: '7',
      }),
    );
    svg.appendChild(
      createSvgElement('path', {
        d: 'M20 20l-3.5-3.5',
      }),
    );
    svg.appendChild(
      createSvgElement('path', {
        d: 'M9 9l4 4M13 9l-4 4',
      }),
    );
    return svg;
  }

  if (status === 429) {
    svg.appendChild(
      createSvgElement('circle', {
        cx: '12',
        cy: '12',
        r: '9',
      }),
    );
    svg.appendChild(
      createSvgElement('path', {
        d: 'M12 7v5l3 2',
      }),
    );
    return svg;
  }

  svg.appendChild(
    createSvgElement('path', {
      d: 'M12 3L2.5 20h19L12 3z',
    }),
  );
  svg.appendChild(
    createSvgElement('path', {
      d: 'M12 9v5',
    }),
  );
  svg.appendChild(
    createSvgElement('circle', {
      cx: '12',
      cy: '17',
      r: '0.6',
      fill: 'currentColor',
      stroke: 'none',
    }),
  );
  return svg;
}

export class ErrorView {
  private readonly container: HTMLElement;
  private readonly callbacks: ErrorViewCallbacks;

  constructor(container: HTMLElement, callbacks: ErrorViewCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
  }

  render(status: number, detail?: string): void {
    const spec = resolveHttpErrorSpec(status, detail);

    const shell = document.createElement('section');
    shell.className = 'error-shell';
    shell.setAttribute('aria-labelledby', 'error-view-title');

    const card = document.createElement('div');
    card.className = 'error-card';
    card.setAttribute('role', spec.status >= 500 || spec.status === 429 ? 'alert' : 'status');

    const iconWrap = document.createElement('div');
    iconWrap.className = 'error-icon';
    iconWrap.setAttribute('aria-hidden', 'true');
    iconWrap.appendChild(buildStatusIcon(spec.status));

    const badge = document.createElement('span');
    badge.className = 'error-badge';
    badge.textContent = spec.codeLabel;

    const title = document.createElement('h2');
    title.id = 'error-view-title';
    title.className = 'error-title';
    title.textContent = spec.title;

    const message = document.createElement('p');
    message.className = 'error-message';
    message.textContent = spec.message;

    const suggestion = document.createElement('p');
    suggestion.className = 'error-suggestion';
    suggestion.textContent = spec.suggestion;

    const actions = document.createElement('div');
    actions.className = 'error-actions';
    actions.appendChild(this.createActionButton(spec.primaryAction, true));

    if (spec.secondaryAction && spec.secondaryAction !== spec.primaryAction) {
      actions.appendChild(this.createActionButton(spec.secondaryAction, false));
    }

    card.appendChild(iconWrap);
    card.appendChild(badge);
    card.appendChild(title);
    card.appendChild(message);
    card.appendChild(suggestion);
    card.appendChild(actions);

    shell.appendChild(card);
    this.container.replaceChildren(shell);
  }

  private createActionButton(action: ErrorActionKey, isPrimary: boolean): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = isPrimary ? 'btn btn-primary' : 'btn btn-secondary';
    button.textContent = ACTION_LABELS[action];
    button.addEventListener('click', () => {
      this.invokeAction(action);
    });
    return button;
  }

  private invokeAction(action: ErrorActionKey): void {
    switch (action) {
      case 'home':
        this.callbacks.onGoHome();
        break;
      case 'login':
        this.callbacks.onGoLogin();
        break;
      case 'consulta':
        this.callbacks.onGoConsulta();
        break;
      case 'retry':
        this.callbacks.onRetry();
        break;
    }
  }
}
