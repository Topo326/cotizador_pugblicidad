import type { CompanyInfo, QuoteDocument, QuoteItem } from '../dto/QuoteDocument';
import type { PricingConfigRepository, QuoteSequence } from '../ports';

export interface BuildQuoteDocumentInput {
  items: QuoteItem[];
  clientName: string;
  /** Si es true consume un número correlativo (usar solo al emitir PDF). */
  assignNumber: boolean;
  now?: Date;
}

export class BuildQuoteDocument {
  constructor(
    private readonly configRepo: PricingConfigRepository,
    private readonly sequence: QuoteSequence,
  ) {}

  execute(input: BuildQuoteDocumentInput): QuoteDocument {
    const config = this.configRepo.load();
    const now = input.now ?? new Date();
    const subtotal = input.items.reduce((acc, i) => acc + i.quote.costs.suggestedPrice, 0);
    const tax = subtotal * (config.taxPercent / 100);
    const company: CompanyInfo = {
      name: config.companyName,
      whatsapp: config.whatsapp,
      email: config.email,
    };

    return {
      number: input.assignNumber
        ? `PUG-${now.getFullYear()}-${String(this.sequence.next()).padStart(4, '0')}`
        : null,
      dateIso: now.toISOString(),
      client: input.clientName.trim(),
      company,
      conditions: config.validityNote,
      items: input.items,
      subtotal,
      taxPercent: config.taxPercent,
      tax,
      total: subtotal + tax,
    };
  }
}
