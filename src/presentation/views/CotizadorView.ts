import { LED_MODE_LABELS } from '../../domain/model/catalog';
import type { SignSpec } from '../../domain/model/SignSpec';
import type { WallStyle } from '../../domain/model/types';
import { escapeHtml, formatUSD, MAX_SVG_CHARS, sanitizeSvgContent } from '../../shared/format';
import type { AppState, AppStore } from '../state/AppStore';

function getByPath(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc && typeof acc === 'object') return (acc as Record<string, unknown>)[key];
    return undefined;
  }, obj);
}

function setByPath(spec: SignSpec, path: string, value: unknown): SignSpec {
  const parts = path.split('.');
  if (parts.length === 1) {
    return { ...spec, [parts[0]!]: value };
  }
  const [group, key] = parts as [keyof SignSpec, string];
  const current = spec[group];
  if (current && typeof current === 'object') {
    return { ...spec, [group]: { ...(current as unknown as Record<string, unknown>), [key]: value } };
  }
  return spec;
}

export class CotizadorView {
  private readonly boundInputs: HTMLElement[];
  private readonly sceneSelects: HTMLSelectElement[];
  private readonly jobButtons: HTMLButtonElement[];
  private readonly sectionFachada: HTMLElement;
  private readonly floodControls: HTMLElement;
  private readonly floodQtyInput: HTMLInputElement;
  private readonly ledColorName: HTMLElement;
  private readonly ledCustomInput: HTMLInputElement;
  private readonly svgDropzone: HTMLElement;
  private readonly svgInput: HTMLInputElement;
  private readonly svgEmpty: HTMLElement;
  private readonly svgLoaded: HTMLElement;
  private readonly svgName: HTMLElement;
  private readonly btnClearSvg: HTMLElement;
  private readonly svgForceWrap: HTMLElement;
  private readonly textWrap: HTMLElement;
  private readonly clientNameInput: HTMLInputElement;

  private readonly statArea: HTMLElement;
  private readonly statPerim: HTMLElement;
  private readonly statLedLabel: HTMLElement;
  private readonly statLeds: HTMLElement;
  private readonly statPsu: HTMLElement;
  private readonly lblMargin: HTMLElement;
  private readonly priceSuggested: HTMLElement;
  private readonly breakdown: HTMLElement;
  private readonly elecCard: HTMLElement;
  private readonly cartCount: HTMLElement;
  private readonly btnClearCart: HTMLElement;
  private readonly cartList: HTMLElement;
  private readonly cartTotal: HTMLElement;
  private readonly cartTax: HTMLElement;

  constructor(private readonly store: AppStore) {
    this.boundInputs = Array.from(document.querySelectorAll<HTMLElement>('[data-bind]'));
    this.sceneSelects = Array.from(document.querySelectorAll<HTMLSelectElement>('[data-bind-scene]'));
    this.jobButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('#job-type-grid .job-btn'));

    this.sectionFachada = document.getElementById('section-fachada')!;
    this.floodControls = document.getElementById('flood-controls')!;
    this.floodQtyInput = document.getElementById('flood-qty') as HTMLInputElement;
    this.ledColorName = document.getElementById('led-color-name')!;
    this.ledCustomInput = document.getElementById('led-custom') as HTMLInputElement;
    this.svgDropzone = document.getElementById('svg-dropzone')!;
    this.svgInput = document.getElementById('svg-input') as HTMLInputElement;
    this.svgEmpty = document.getElementById('svg-empty')!;
    this.svgLoaded = document.getElementById('svg-loaded')!;
    this.svgName = document.getElementById('svg-name')!;
    this.btnClearSvg = document.getElementById('btn-clear-svg')!;
    this.svgForceWrap = document.getElementById('svg-force-wrap')!;
    this.textWrap = document.getElementById('text-wrap')!;
    this.clientNameInput = document.getElementById('client-name') as HTMLInputElement;

    this.statArea = document.getElementById('stat-area')!;
    this.statPerim = document.getElementById('stat-perim')!;
    this.statLedLabel = document.getElementById('stat-led-label')!;
    this.statLeds = document.getElementById('stat-leds')!;
    this.statPsu = document.getElementById('stat-psu')!;
    this.lblMargin = document.getElementById('lbl-margin')!;
    this.priceSuggested = document.getElementById('price-suggested')!;
    this.breakdown = document.getElementById('breakdown')!;
    this.elecCard = document.getElementById('elec-card')!;
    this.cartCount = document.getElementById('cart-count')!;
    this.btnClearCart = document.getElementById('btn-clear-cart')!;
    this.cartList = document.getElementById('cart-list')!;
    this.cartTotal = document.getElementById('cart-total')!;
    this.cartTax = document.getElementById('cart-tax')!;

    this.bindEvents();
  }

  private bindEvents(): void {
    for (const el of this.boundInputs) {
      const path = el.dataset.bind!;
      const isNumber =
        el.dataset.type === 'number' || (el instanceof HTMLInputElement && el.type === 'number');
      const isCheckbox = el instanceof HTMLInputElement && el.type === 'checkbox';
      const eventName = isCheckbox || el instanceof HTMLSelectElement ? 'change' : 'input';

      el.addEventListener(eventName, () => {
        let value: unknown;
        if (isCheckbox) {
          value = (el as HTMLInputElement).checked;
        } else if (isNumber) {
          const parsed = parseFloat((el as HTMLInputElement | HTMLSelectElement).value);
          if (!Number.isFinite(parsed)) return;
          value = parsed;
        } else {
          value = (el as HTMLInputElement | HTMLSelectElement).value;
        }
        this.store.patchSpec((spec) => setByPath(spec, path, value));
      });

      if (el instanceof HTMLInputElement && (el.type === 'number' || el.type === 'text')) {
        el.addEventListener('blur', () => {
          const normalized = getByPath(this.store.getState().quote.spec, path);
          if (normalized !== undefined) el.value = String(normalized);
        });
      }
    }

    for (const sel of this.sceneSelects) {
      sel.addEventListener('change', () => {
        if (sel.dataset.bindScene === 'wallStyle') {
          this.store.setWallStyle(sel.value as WallStyle);
        }
      });
    }

    this.ledCustomInput.addEventListener('input', () => {
      this.store.setCustomLedColor(this.ledCustomInput.value);
    });

    this.clientNameInput.addEventListener('input', () => {
      this.store.setClientName(this.clientNameInput.value);
    });

    this.svgInput.addEventListener('change', () => {
      const file = this.svgInput.files?.[0];
      if (file) this.readSvgFile(file);
    });

    this.svgDropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      this.svgDropzone.classList.add('is-dragover');
    });
    this.svgDropzone.addEventListener('dragleave', () => {
      this.svgDropzone.classList.remove('is-dragover');
    });
    this.svgDropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      this.svgDropzone.classList.remove('is-dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) this.readSvgFile(file);
    });
  }

  private readSvgFile(file: File): void {
    const isSvg = file.name.toLowerCase().endsWith('.svg') || file.type.includes('svg');
    if (!isSvg) {
      this.store.notify('Por favor selecciona un archivo vectorial .SVG válido.', 'error');
      return;
    }
    if (file.size > MAX_SVG_CHARS) {
      this.store.notify('El archivo SVG supera el límite máximo permitido de 250 KB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const check = sanitizeSvgContent(content);
      if (!check.ok) {
        this.store.notify(check.reason, 'error');
        return;
      }
      this.store.setSvg({ name: file.name, content: check.content });
    };
    reader.onerror = () => {
      this.store.notify('Error al leer el archivo SVG.', 'error');
    };
    reader.readAsText(file);
  }

  clearSvgInput(): void {
    this.svgInput.value = '';
  }

  render(state: AppState): void {
    const { spec, quote, config, cart } = state;

    // 1. Botones de tipo de trabajo
    for (const btn of this.jobButtons) {
      btn.classList.toggle('is-active', btn.dataset.arg === spec.jobType);
    }

    // 2. Inputs enlazados (respetando foco activo)
    for (const el of this.boundInputs) {
      const path = el.dataset.bind!;
      if (path === 'floodlights.manualQty' && spec.floodlights.mode === 'auto') {
        this.floodQtyInput.value = String(quote.electrical.floodlights.quantity || 1);
        continue;
      }
      if (document.activeElement === el && el instanceof HTMLInputElement && el.type !== 'checkbox') {
        continue;
      }
      const val = getByPath(spec, path);
      if (el instanceof HTMLInputElement && el.type === 'checkbox') {
        el.checked = Boolean(val);
      } else if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) {
        el.value = val === undefined || val === null ? '' : String(val);
      }
    }

    for (const sel of this.sceneSelects) {
      if (sel.dataset.bindScene === 'wallStyle') sel.value = state.scene.wallStyle;
    }

    // 3. Estados condicionales de controles
    this.sectionFachada.classList.toggle('hidden', spec.jobType !== 'fachada');
    this.floodControls.classList.toggle('is-disabled', !spec.floodlights.enabled);
    this.floodQtyInput.disabled = spec.floodlights.mode === 'auto';

    // SVG vs texto
    const hasSvg = spec.svg !== null;
    this.svgEmpty.classList.toggle('hidden', hasSvg);
    this.svgLoaded.classList.toggle('hidden', !hasSvg);
    this.btnClearSvg.classList.toggle('hidden', !hasSvg);
    this.svgForceWrap.classList.toggle('hidden', !hasSvg);
    this.textWrap.classList.toggle('hidden', hasSvg);
    if (spec.svg) this.svgName.textContent = spec.svg.name;

    // LED color label & picker
    this.ledColorName.textContent = spec.led.colorLabel;
    if (document.activeElement !== this.ledCustomInput && spec.led.colorKey !== 'rgb') {
      this.ledCustomInput.value = spec.led.colorHex;
    }

    // Cliente
    if (document.activeElement !== this.clientNameInput) {
      this.clientNameInput.value = state.clientName;
    }

    // 4. Métricas rápidas bajo el visor
    this.statArea.textContent = `${quote.geometry.totalAreaM2.toFixed(2)} m²`;
    this.statPerim.textContent = `${quote.geometry.perimM.toFixed(1)} m`;
    this.statLedLabel.textContent = spec.jobType === 'neon' ? 'Neón Flex' : 'LEDs est.';
    this.statLeds.textContent =
      spec.jobType === 'neon'
        ? `${quote.geometry.perimM.toFixed(1)} m`
        : `${quote.electrical.ledCount} und`;
    this.statPsu.textContent = quote.electrical.psu?.short ?? 'Sin fuente';

    // 5. Resumen financiero
    this.lblMargin.textContent = String(config.marginPercent);
    this.priceSuggested.textContent = formatUSD(quote.costs.suggestedPrice);

    this.breakdown.innerHTML =
      quote.lines
        .map(
          (line) =>
            `<div class="bk-row"><span>${escapeHtml(line.label)}</span><b>${formatUSD(line.amount)}</b></div>`,
        )
        .join('') +
      `<div class="bk-row sep muted"><span>Costo directo taller</span><b>${formatUSD(quote.costs.direct)}</b></div>
       <div class="bk-row good"><span>Ganancia (${config.marginPercent}%)</span><b class="good">+${formatUSD(quote.costs.margin)}</b></div>`;

    // 6. Tarjeta eléctrica
    const elec = quote.electrical;
    const f = elec.floodlights;
    this.elecCard.innerHTML = `
      <div class="bk-row"><span class="muted">${spec.jobType === 'neon' ? 'Metros Neón 12V:' : 'Módulos LED 12V:'}</span><b>${spec.jobType === 'neon' ? `${quote.geometry.perimM.toFixed(1)} m` : `${elec.ledCount} und (${quote.spec.led.wattsPerModule}W)`}</b></div>
      <div class="bk-row"><span class="muted">Consumo real 12V:</span><b>${elec.totalWatts.toFixed(1)}W · ${elec.ampsReal.toFixed(1)} A</b></div>
      <div class="bk-row"><span class="muted">Amperaje rec. (+25%):</span><b class="warn">${elec.ampsSafe.toFixed(1)} A</b></div>
      <div class="bk-highlight">
        <span class="tiny upper bold accent">Transformador:</span>
        <b class="good">${escapeHtml(elec.psu?.full ?? 'No requiere fuente 12V')}</b>
      </div>
      ${
        f.enabled
          ? `<div class="bk-row sky"><span>Reflectores (110/220V):</span><b class="sky">${f.quantity}× ${f.wattsEach}W (${f.totalWatts}W)</b></div>`
          : ''
      }
      <div class="bk-row sep"><span class="bold">Total gasto eléctrico:</span><b class="accent">${formatUSD(quote.costs.electrical)}</b></div>
    `;

    // 7. Cesta
    this.cartCount.textContent = String(cart.length);
    this.btnClearCart.classList.toggle('hidden', cart.length === 0);

    if (cart.length === 0) {
      this.cartList.innerHTML =
        '<div class="cart-empty">Agrega ítems o exporta el proyecto actual directamente.</div>';
      this.cartTotal.textContent = formatUSD(0);
      this.cartTax.classList.add('hidden');
    } else {
      const subtotal = cart.reduce((acc, it) => acc + it.quote.costs.suggestedPrice, 0);
      const tax = subtotal * (config.taxPercent / 100);
      const total = subtotal + tax;

      this.cartList.innerHTML = cart
        .map((it, idx) => {
          const s = it.quote.spec;
          const lightLabel = s.jobType === 'neon' ? 'Neón Flex' : LED_MODE_LABELS[s.led.mode];
          return `
            <div class="cart-item">
              <div class="cart-item-info">
                <p class="cart-item-title"><span class="accent">#${idx + 1}</span> ${escapeHtml(it.quote.title)}</p>
                <p class="cart-item-meta">${s.widthCm}×${s.heightCm} cm · ${escapeHtml(lightLabel)}</p>
              </div>
              <div class="row">
                <b class="accent small">${formatUSD(it.quote.costs.suggestedPrice)}</b>
                <button type="button" class="cart-remove" data-action="remove-cart" data-id="${escapeHtml(it.id)}" title="Quitar ítem">✕</button>
              </div>
            </div>
          `;
        })
        .join('');

      this.cartTotal.textContent = formatUSD(total);
      if (config.taxPercent > 0) {
        this.cartTax.classList.remove('hidden');
        this.cartTax.textContent = `Subtotal ${formatUSD(subtotal)} + IVA (${config.taxPercent}%) ${formatUSD(tax)}`;
      } else {
        this.cartTax.classList.add('hidden');
      }
    }
  }
}
