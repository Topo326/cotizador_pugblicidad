import { LED_MODE_LABELS } from '../../domain/model/catalog';
import type { QuoteDocument } from '../../application/dto/QuoteDocument';
import { escapeHtml, formatUSD, safePngDataUrl } from '../../shared/format';

export class PrintView {
  private readonly sheet: HTMLElement;

  constructor(sheet: HTMLElement) {
    this.sheet = sheet;
  }

  print(doc: QuoteDocument, previewPngDataUrl: string): void {
    const safePreview = safePngDataUrl(previewPngDataUrl);
    const fecha = new Date(doc.dateIso).toLocaleDateString('es-ES', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    const rows = doc.items
      .map((item, idx) => {
        const { quote } = item;
        const s = quote.spec;
        const lighting =
          s.jobType === 'neon'
            ? `Neón Flex ${s.led.colorLabel}`
            : `${LED_MODE_LABELS[s.led.mode]} (${s.led.colorLabel})`;
        const extras: string[] = [];
        if (quote.electrical.psu) extras.push(quote.electrical.psu.full);
        if (quote.electrical.floodlights.enabled) {
          extras.push(
            `${quote.electrical.floodlights.quantity}× Reflector ${quote.electrical.floodlights.wattsEach}W`,
          );
        }
        extras.push(s.includeInstall ? 'Incluye instalación' : 'Retiro en taller');

        return `
          <tr style="border-bottom:1px solid #E5E7EB;">
            <td style="padding:10px 8px;font-weight:800;color:#FF6B00;vertical-align:top;">${idx + 1}</td>
            <td style="padding:10px 8px;">
              <div style="font-weight:800;font-size:13px;">${escapeHtml(quote.title)}</div>
              <div style="font-size:11px;color:#4B5563;margin-top:3px;">
                Medidas: <strong>${s.widthCm} × ${s.heightCm} cm</strong> (Faja ${s.depthCm} cm) ·
                Iluminación: ${escapeHtml(lighting)} · ${escapeHtml(extras.join(' · '))}
              </div>
            </td>
            <td style="padding:10px 8px;text-align:right;font-weight:800;white-space:nowrap;">${formatUSD(quote.costs.suggestedPrice)}</td>
          </tr>
        `;
      })
      .join('');

    const taxRows =
      doc.tax > 0
        ? `
          <div style="display:flex;justify-content:space-between;font-size:12px;color:#4B5563;margin-bottom:4px;">
            <span>Subtotal</span><strong>${formatUSD(doc.subtotal)}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:12px;color:#4B5563;margin-bottom:8px;">
            <span>IVA / Impuestos (${doc.taxPercent}%)</span><strong>${formatUSD(doc.tax)}</strong>
          </div>`
        : '';

    this.sheet.innerHTML = `
      <div style="font-family:Inter,system-ui,sans-serif;color:#111111;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:4px solid #FF6B00;padding-bottom:12px;margin-bottom:16px;">
          <div>
            <h1 style="margin:0;font-size:22px;font-weight:900;">${escapeHtml(doc.company.name)}</h1>
            <p style="margin:3px 0 0;font-size:11px;color:#525252;">WhatsApp: ${escapeHtml(doc.company.whatsapp)} · ${escapeHtml(doc.company.email)}</p>
          </div>
          <div style="text-align:right;">
            <div style="font-size:16px;font-weight:900;color:#FF6B00;">PRESUPUESTO 3D</div>
            <div style="font-size:12px;font-weight:700;">${doc.number ? `N° ${escapeHtml(doc.number)} · ` : ''}${escapeHtml(fecha)}</div>
          </div>
        </div>
        <div style="background:#F5F5F5;border-left:4px solid #111111;padding:8px 12px;border-radius:6px;margin-bottom:16px;font-size:12px;">
          <strong>Cliente:</strong> ${escapeHtml(doc.client || 'Cliente General')}
        </div>
        ${
          safePreview
            ? `<div style="margin-bottom:18px;text-align:center;">
                 <img src="${escapeHtml(safePreview)}" style="max-width:100%;max-height:280px;border-radius:10px;border:2px solid #111111;" alt="Vista Previa 3D" />
                 <div style="font-size:11px;color:#6B7280;margin-top:4px;">Vista previa 3D referencial — ${escapeHtml(doc.company.name)}</div>
               </div>`
            : ''
        }
        <table style="width:100%;border-collapse:collapse;margin-bottom:18px;">
          <thead>
            <tr style="background:#111111;color:#FFFFFF;font-size:11px;text-transform:uppercase;">
              <th style="padding:8px;text-align:left;">#</th>
              <th style="padding:8px;text-align:left;">Descripción</th>
              <th style="padding:8px;text-align:right;">Total USD</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <div style="display:flex;justify-content:flex-end;margin-bottom:18px;">
          <div style="min-width:260px;">
            ${taxRows}
            <div style="background:#111111;color:#FFFFFF;padding:12px 18px;border-radius:8px;display:flex;justify-content:space-between;align-items:center;">
              <span style="font-size:12px;font-weight:700;">TOTAL USD</span>
              <span style="font-size:19px;font-weight:900;color:#FF6B00;">${formatUSD(doc.total)}</span>
            </div>
          </div>
        </div>
        <div style="font-size:11px;color:#525252;border-top:1px solid #E5E7EB;padding-top:10px;">
          <strong>Condiciones:</strong> ${escapeHtml(doc.conditions)}
        </div>
      </div>
    `;

    window.print();
  }
}
