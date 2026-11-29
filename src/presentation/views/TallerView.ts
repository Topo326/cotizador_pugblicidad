import { JOB_LABELS, PRODUCTION_STEPS } from '../../domain/model/catalog';
import { escapeHtml, formatUSD } from '../../shared/format';
import type { AppState } from '../state/AppStore';

export class TallerView {
  private readonly title: HTMLElement;
  private readonly dims: HTMLElement;
  private readonly specs: HTMLElement;
  private readonly elecTotal: HTMLElement;
  private readonly elecPanel: HTMLElement;
  private readonly pct: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly checklist: HTMLElement;

  constructor() {
    this.title = document.getElementById('tv-title')!;
    this.dims = document.getElementById('tv-dims')!;
    this.specs = document.getElementById('tv-specs')!;
    this.elecTotal = document.getElementById('tv-elec-total')!;
    this.elecPanel = document.getElementById('tv-elec')!;
    this.pct = document.getElementById('tv-pct')!;
    this.bar = document.getElementById('tv-bar')!;
    this.checklist = document.getElementById('tv-checklist')!;
  }

  render(state: AppState): void {
    const { quote, checklist } = state;
    const s = quote.spec;
    const e = quote.electrical;
    const f = e.floodlights;

    this.title.textContent = quote.title;
    this.dims.textContent = `${s.widthCm} × ${s.heightCm} cm (${s.widthCm * 10} × ${s.heightCm * 10} mm)`;

    const techRows: [string, string][] = [
      ['Tipo de trabajo', JOB_LABELS[s.jobType]],
      ['Medidas exactas', `${s.widthCm} × ${s.heightCm} cm (Piso: ${s.floorCm} cm)`],
      ['Profundidad faja', `${s.depthCm} cm (${s.depthCm * 10} mm)`],
      ['Perímetro lineal', `${quote.geometry.perimM.toFixed(1)} metros lineales`],
      ['Área Alucobond / base', `${quote.geometry.totalAreaM2.toFixed(2)} m²`],
      ['Material frente', `${s.frontMaterial.toUpperCase()} (${s.frontColor})`],
      [
        'Alero / marquesina',
        s.jobType === 'fachada' && s.hasMarquee ? `Sí · Avance ${s.marqueeAdvCm} cm` : 'No aplica',
      ],
      ['Archivo / gráfica', s.svg ? `SVG: ${s.svg.name}` : `Texto: "${s.text}"`],
    ];

    this.specs.innerHTML = techRows
      .map(
        ([label, val]) =>
          `<div class="tv-tile"><span>${escapeHtml(label)}</span><b>${escapeHtml(val)}</b></div>`,
      )
      .join('');

    this.elecTotal.textContent = `${formatUSD(quote.costs.electrical)} USD`;
    this.elecPanel.innerHTML = `
      <div class="elec-tile">
        <span class="tiny upper bold muted">${s.jobType === 'neon' ? 'Neón Flex 12V' : 'Módulos LED 12V'}</span>
        <b>${s.jobType === 'neon' ? `${quote.geometry.perimM.toFixed(1)} m` : `${e.ledCount} und`}</b>
        <span class="tiny bold accent">${escapeHtml(s.led.colorLabel)} · ${s.jobType === 'neon' ? '9.6W/m' : `${s.led.wattsPerModule}W/und`}</span>
      </div>
      <div class="elec-tile">
        <span class="tiny upper bold muted">Consumo real 12V</span>
        <b>${e.ampsReal.toFixed(1)} A</b>
        <span class="tiny muted">${e.totalWatts.toFixed(1)} Watts totales</span>
      </div>
      <div class="elec-tile warn-box">
        <span class="tiny upper bold warn">Amperaje +25% seg.</span>
        <b class="warn">${e.ampsSafe.toFixed(1)} A</b>
        <span class="tiny muted">Evita sobrecalentamiento</span>
      </div>
      <div class="elec-tile good-box">
        <span class="tiny upper bold good">Transformadores 12V</span>
        <b class="good">${escapeHtml(e.psu?.full ?? 'Sin fuente')}</b>
        <span class="tiny muted">Costo: ${formatUSD(quote.costs.psu)}</span>
      </div>
      <div class="elec-tile sky-box">
        <span class="tiny upper bold sky">Reflectores 110/220V</span>
        <b>${f.enabled ? `${f.quantity}× ${f.wattsEach}W` : 'Ninguno'}</b>
        <span class="tiny muted">${f.enabled ? `${escapeHtml(f.toneLabel)} · ${formatUSD(f.totalCost)}` : 'Desactivados'}</span>
      </div>
    `;

    const doneCount = PRODUCTION_STEPS.filter((step) => checklist[step.id]).length;
    const percent = Math.round((doneCount / PRODUCTION_STEPS.length) * 100);
    this.pct.textContent = `${percent}%`;
    this.bar.style.width = `${percent}%`;

    this.checklist.innerHTML = PRODUCTION_STEPS.map((step) => {
      const done = Boolean(checklist[step.id]);
      return `
        <button type="button" class="step-btn ${done ? 'is-done' : ''}" data-action="toggle-step" data-arg="${step.id}">
          <span class="step-check">✓</span>
          <div>
            <div class="step-title">${escapeHtml(step.title)}</div>
            <div class="step-desc">${escapeHtml(step.description)}</div>
          </div>
        </button>
      `;
    }).join('');
  }
}
