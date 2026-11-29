import type { PricingConfigKey } from '../../domain/model/PricingConfig';
import type { AppState, AppStore } from '../state/AppStore';

interface FieldDef {
  key: PricingConfigKey;
  label: string;
  type: 'text' | 'email' | 'number';
  step?: string;
  span2?: boolean;
  highlight?: boolean;
}

interface SectionDef {
  title: string;
  twoCol?: boolean;
  fields: FieldDef[];
}

const SECTIONS: readonly SectionDef[] = [
  {
    title: 'Datos de la empresa',
    twoCol: true,
    fields: [
      { key: 'companyName', label: 'Nombre de la empresa', type: 'text', span2: true },
      { key: 'whatsapp', label: 'WhatsApp', type: 'text' },
      { key: 'email', label: 'Correo electrónico', type: 'email' },
      { key: 'validityNote', label: 'Condiciones del presupuesto', type: 'text', span2: true },
    ],
  },
  {
    title: 'Materiales y faja (USD)',
    fields: [
      { key: 'alucobondM2', label: 'Alucobond ($/m²)', type: 'number', step: '1' },
      { key: 'acrilicoM2', label: 'Acrílico ($/m²)', type: 'number', step: '1' },
      { key: 'aceroM2', label: 'Acero / Espejo ($/m²)', type: 'number', step: '1' },
      { key: 'pvcM2', label: 'PVC / Base ($/m²)', type: 'number', step: '1' },
      { key: 'fajaPerM', label: 'Faja lineal ($/m)', type: 'number', step: '0.5' },
      { key: 'frameM2', label: 'Bastidor metal ($/m²)', type: 'number', step: '1' },
      { key: 'neonPerM', label: 'Neón Flex ($/m)', type: 'number', step: '0.5' },
    ],
  },
  {
    title: 'Iluminación LED, fuentes 12V y reflectores (USD)',
    fields: [
      { key: 'ledUnit', label: 'Módulo LED ($/und)', type: 'number', step: '0.05' },
      { key: 'floodlightUnit', label: 'Reflector superior ($/und)', type: 'number', step: '1', highlight: true },
      { key: 'psu5A', label: 'Fuente 12V 5A ($)', type: 'number', step: '1' },
      { key: 'psu10A', label: 'Fuente 12V 10A ($)', type: 'number', step: '1' },
      { key: 'psu20A', label: 'Fuente 12V 20A ($)', type: 'number', step: '1' },
      { key: 'psu33A', label: 'Fuente 12V 33A ($)', type: 'number', step: '1' },
    ],
  },
  {
    title: 'Mano de obra, margen, impuestos y servicios',
    fields: [
      { key: 'cncM2', label: 'Corte CNC / Láser ($/m²)', type: 'number', step: '1' },
      { key: 'marginPercent', label: 'Margen ganancia (%)', type: 'number', step: '1', highlight: true },
      { key: 'taxPercent', label: 'IVA / Impuestos (%)', type: 'number', step: '1' },
      { key: 'installFee', label: 'Instalación ($)', type: 'number', step: '5' },
      { key: 'designFee', label: 'Diseño / Vector ($)', type: 'number', step: '5' },
    ],
  },
];

export class CostsView {
  private readonly formHost: HTMLElement;
  private readonly brandEl: HTMLElement;
  private readonly saveBadge: HTMLElement;
  private readonly resetBtn: HTMLButtonElement;
  private readonly inputs = new Map<PricingConfigKey, HTMLInputElement>();
  private saveTimer: number | null = null;
  private resetPending = false;
  private resetTimer: number | null = null;

  constructor(private readonly store: AppStore) {
    this.formHost = document.getElementById('costs-form')!;
    this.brandEl = document.getElementById('costs-brand')!;
    this.saveBadge = document.getElementById('save-badge')!;
    this.resetBtn = document.getElementById('btn-reset-config') as HTMLButtonElement;
    this.buildForm();
  }

  private buildForm(): void {
    this.formHost.innerHTML = SECTIONS.map(
      (sec) => `
      <div class="card">
        <h3 class="card-title">${sec.title}</h3>
        <div class="costs-fields ${sec.twoCol ? 'two-col' : ''}">
          ${sec.fields
            .map(
              (f) => `
            <div class="${f.span2 ? 'span-2' : ''}">
              <label class="lbl">${f.label}</label>
              <input
                type="${f.type}"
                ${f.type === 'number' ? `min="0" step="${f.step ?? '1'}"` : ''}
                data-cfg="${f.key}"
                class="inp ${f.highlight ? 'accent' : ''}"
              />
            </div>`,
            )
            .join('')}
        </div>
      </div>`,
    ).join('');

    this.formHost.querySelectorAll<HTMLInputElement>('[data-cfg]').forEach((inp) => {
      const key = inp.dataset.cfg as PricingConfigKey;
      this.inputs.set(key, inp);
      inp.addEventListener('input', () => {
        const val = inp.type === 'number' ? parseFloat(inp.value) : inp.value;
        if (inp.type === 'number' && !Number.isFinite(val)) return;
        this.store.updateConfig(key, val);
        this.flashSaved();
      });
      if (inp.type === 'number') {
        inp.addEventListener('blur', () => {
          inp.value = String(this.store.getState().config[key]);
        });
      }
    });
  }

  private flashSaved(): void {
    this.saveBadge.textContent = '✓ Cambios guardados';
    if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      this.saveBadge.textContent = '✓ Guardado automático';
    }, 1100);
  }

  handleResetClick(): void {
    if (!this.resetPending) {
      this.resetPending = true;
      this.resetBtn.textContent = '¿Confirmar? Clic de nuevo';
      this.resetBtn.classList.add('is-confirm');
      this.resetTimer = window.setTimeout(() => this.cancelReset(), 4000);
      return;
    }
    this.cancelReset();
    this.store.resetConfig();
  }

  private cancelReset(): void {
    if (this.resetTimer !== null) window.clearTimeout(this.resetTimer);
    this.resetTimer = null;
    this.resetPending = false;
    this.resetBtn.textContent = 'Restaurar valores por defecto';
    this.resetBtn.classList.remove('is-confirm');
  }

  render(state: AppState): void {
    this.brandEl.textContent = state.config.companyName || 'Agencia Pugblicidad';
    for (const [key, inp] of this.inputs) {
      if (document.activeElement === inp) continue;
      inp.value = String(state.config[key]);
    }
  }
}
