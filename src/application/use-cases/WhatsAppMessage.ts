import { LED_MODE_LABELS } from '../../domain/model/catalog';
import { formatUSD } from '../../shared/format';
import type { QuoteDocument } from '../dto/QuoteDocument';
import type { ClipboardPort } from '../ports';

/** Formatea el presupuesto como mensaje de WhatsApp (texto con *negritas*). */
export function formatWhatsAppMessage(doc: QuoteDocument): string {
  const date = new Date(doc.dateIso).toLocaleDateString('es-ES');
  const line = '━━━━━━━━━━━━━━━━━━━━';
  let msg = `🟠 *PRESUPUESTO 3D — ${doc.company.name.toUpperCase()}*\n`;
  msg += `📅 Fecha: ${date}\n`;
  if (doc.client) msg += `👤 Cliente: *${doc.client}*\n`;
  msg += `${line}\n\n`;

  doc.items.forEach((item, idx) => {
    const { quote } = item;
    const s = quote.spec;
    const lighting =
      s.jobType === 'neon'
        ? `Neón Flex ${s.led.colorLabel}`
        : `${LED_MODE_LABELS[s.led.mode]} (${s.led.colorLabel})`;
    msg += `*${idx + 1}. ${quote.title}*\n`;
    msg += `• Medidas: ${s.widthCm} × ${s.heightCm} cm (Faja ${s.depthCm} cm)\n`;
    msg += `• Iluminación: ${lighting}\n`;
    if (quote.electrical.psu) msg += `• Sistema eléctrico: ${quote.electrical.psu.full}\n`;
    const f = quote.electrical.floodlights;
    if (f.enabled) msg += `• Reflectores superiores: ${f.quantity}× ${f.wattsEach}W (${f.toneLabel})\n`;
    msg += `• Entrega: ${s.includeInstall ? 'Instalación en sitio incluida' : 'Retiro en taller'}\n`;
    msg += `• Subtotal: *${formatUSD(quote.costs.suggestedPrice)} USD*\n\n`;
  });

  msg += `${line}\n`;
  if (doc.tax > 0) {
    msg += `Subtotal: ${formatUSD(doc.subtotal)} USD\n`;
    msg += `Impuestos (${doc.taxPercent}%): ${formatUSD(doc.tax)} USD\n`;
  }
  msg += `💵 *TOTAL PRESUPUESTO: ${formatUSD(doc.total)} USD*\n\n`;
  msg += `_${doc.conditions}_\n`;
  msg += `📞 WhatsApp: ${doc.company.whatsapp}\n`;
  msg += `✉️ ${doc.company.email}`;
  return msg;
}

export class CopyQuoteToClipboard {
  constructor(private readonly clipboard: ClipboardPort) {}

  execute(doc: QuoteDocument): Promise<boolean> {
    return this.clipboard.copyText(formatWhatsAppMessage(doc));
  }
}
