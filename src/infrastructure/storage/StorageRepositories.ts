import {
  mergePricingConfig,
  type PricingConfig,
} from '../../domain/model/PricingConfig';
import type { QuoteItem } from '../../application/dto/QuoteDocument';
import type {
  CartRepository,
  DraftRepository,
  PricingConfigRepository,
  QuoteSequence,
  SessionDraft,
} from '../../application/ports';

/** Subconjunto de la API Storage del navegador (permite usar un fake en tests). */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export class MemoryStorage implements KeyValueStorage {
  private readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

const KEYS = {
  config: 'pugblicidad.cotizador.v2.config',
  cart: 'pugblicidad.cotizador.v2.cart',
  draft: 'pugblicidad.cotizador.v2.draft',
  sequence: 'pugblicidad.cotizador.v2.sequence',
} as const;

function readJson<T>(storage: KeyValueStorage, key: string): T | null {
  try {
    const raw = storage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(storage: KeyValueStorage, key: string, value: unknown): void {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Cuota llena o almacenamiento deshabilitado: la app sigue funcionando sin persistir.
  }
}

export class StoragePricingConfigRepository implements PricingConfigRepository {
  constructor(private readonly storage: KeyValueStorage) {}
  load(): PricingConfig {
    return mergePricingConfig(readJson<Partial<PricingConfig>>(this.storage, KEYS.config));
  }
  save(config: PricingConfig): void {
    writeJson(this.storage, KEYS.config, config);
  }
}

export class StorageCartRepository implements CartRepository {
  constructor(private readonly storage: KeyValueStorage) {}
  load(): QuoteItem[] {
    const items = readJson<QuoteItem[]>(this.storage, KEYS.cart);
    return Array.isArray(items) ? items : [];
  }
  save(items: QuoteItem[]): void {
    writeJson(this.storage, KEYS.cart, items);
  }
}

export class StorageDraftRepository implements DraftRepository {
  constructor(private readonly storage: KeyValueStorage) {}
  load(): SessionDraft | null {
    return readJson<SessionDraft>(this.storage, KEYS.draft);
  }
  save(draft: SessionDraft): void {
    writeJson(this.storage, KEYS.draft, draft);
  }
}

export class StorageQuoteSequence implements QuoteSequence {
  constructor(private readonly storage: KeyValueStorage) {}
  next(): number {
    const current = Number(this.storage.getItem(KEYS.sequence)) || 0;
    const next = current + 1;
    try {
      this.storage.setItem(KEYS.sequence, String(next));
    } catch {
      // ignorar
    }
    return next;
  }
}
