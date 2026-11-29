import { JOB_LABELS, LED_MODE_LABELS } from '../../domain/model/catalog';
import { escapeHtml, formatUSD } from '../../shared/format';
import type { AppState } from '../state/AppStore';

export class ClientView {
  private readonly brand: HTMLElement;
  private readonly project: HTMLElement;
  private readonly specs: HTMLElement;
  private readonly priceBox: HTMLElement;
  private readonly price: HTMLElement;
  private readonly btnTogglePrice: HTMLElement;
  private readonly wallButtons: HTMLButtonElement[];

  constructor() {
    this.brand = document.getElementById('client-brand')!;
    this.project = document.getElementById('client-project')!;
    this.specs = document.getElementById('client-specs')!;
    this.priceBox = document.getElementById('client-price-box')!;
    this.price = document.getElementById('client-price')!;
    this.btnTogglePrice = document.getElementById('btn-client-price')!;
    this.wallButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('#tab-cliente [data-action="wall"]'));
  }

  render(state: AppState): void {
    const { quote, config, clientName, showClientPrice, scene } = state;
    const s = quote.spec;
    const f = quote.electrical.floodlights;

    this.brand.textContent = config.companyName || 'Agencia Pugblicidad';
    this.project.textContent = clientName.trim() ? `Proyecto: ${clientName.trim()}` : 'Propuesta Visual 3D';

    const finalPrice = quote.costs.suggestedPrice * (1 + config.taxPercent / 100);
    this.price.textContent = formatUSD(finalPrice);
    const priceNote = this.priceBox.querySelector<HTMLElement>('.muted.tiny');
    if (priceNote) {
      priceNote.textContent =
        config.taxPercent > 0
          ? `Incluye IVA (${config.taxPercent}%) · USD`
          : 'Llave en mano · USD';
    }

    this.priceBox.classList.toggle('hidden', !showClientPrice);
    this.btnTogglePrice.textContent = showClientPrice ? 'Ocultar precio' : 'Mostrar precio';

    const lighting =
      s.jobType === 'neon'
        ? `Neón Flex · ${s.led.colorLabel}`
        : `${LED_MODE_LABELS[s.led.mode]} · ${s.led.colorLabel}`;
    const extras = `${f.enabled ? `${f.quantity} reflectores · ` : ''}${s.includeInstall ? 'Instalado' : 'Retiro en taller'}`;

    this.specs.innerHTML = `
      <div class="spec-tile"><span>Tipo de letrero</span><b>${escapeHtml(JOB_LABELS[s.jobType])}</b></div>
      <div class="spec-tile"><span>Dimensiones</span><b>${s.widthCm} × ${s.heightCm} cm · Faja ${s.depthCm} cm</b></div>
      <div class="spec-tile"><span>Iluminación</span><b class="accent">${escapeHtml(lighting)}</b></div>
      <div class="spec-tile"><span>Entrega y extras</span><b>${escapeHtml(extras)}</b></div>
    `;

    for (const btn of this.wallButtons) {
      btn.classList.toggle('is-active', btn.dataset.arg === scene.wallStyle);
    }
  }
}
