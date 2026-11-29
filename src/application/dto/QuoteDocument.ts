import type { Quote } from '../../domain/model/Quote';

/** Una línea del presupuesto: un letrero ya cotizado. */
export interface QuoteItem {
  id: string;
  quote: Quote;
}

export interface CompanyInfo {
  name: string;
  whatsapp: string;
  email: string;
}

/** Documento de presupuesto listo para imprimir o compartir. */
export interface QuoteDocument {
  /** Número correlativo (solo se asigna al generar el PDF). */
  number: string | null;
  dateIso: string;
  client: string;
  company: CompanyInfo;
  conditions: string;
  items: QuoteItem[];
  subtotal: number;
  taxPercent: number;
  tax: number;
  total: number;
}
