import { describe, expect, it } from 'vitest';
import { BuildQuoteDocument } from '../src/application/use-cases/BuildQuoteDocument';
import { AddToCart, ClearCart, ListCart, RemoveFromCart } from '../src/application/use-cases/cart';
import { LoadDraft, SaveDraft } from '../src/application/use-cases/draft';
import {
  CalculateQuote,
  GetPricingConfig,
  ResetPricingConfig,
  UpdatePricingConfig,
} from '../src/application/use-cases/pricing';
import { CopyQuoteToClipboard } from '../src/application/use-cases/WhatsAppMessage';
import {
  MemoryStorage,
  StorageCartRepository,
  StorageDraftRepository,
  StoragePricingConfigRepository,
  StorageQuoteSequence,
} from '../src/infrastructure/storage/StorageRepositories';
import { AppStore } from '../src/presentation/state/AppStore';

function createStore(storage = new MemoryStorage()) {
  const copied: string[] = [];
  const configRepo = new StoragePricingConfigRepository(storage);
  const cartRepo = new StorageCartRepository(storage);
  const draftRepo = new StorageDraftRepository(storage);
  const sequence = new StorageQuoteSequence(storage);

  const store = new AppStore({
    getConfig: new GetPricingConfig(configRepo),
    updateConfig: new UpdatePricingConfig(configRepo),
    resetConfig: new ResetPricingConfig(configRepo),
    calculateQuote: new CalculateQuote(configRepo),
    listCart: new ListCart(cartRepo),
    addToCart: new AddToCart(cartRepo),
    removeFromCart: new RemoveFromCart(cartRepo),
    clearCart: new ClearCart(cartRepo),
    loadDraft: new LoadDraft(draftRepo),
    saveDraft: new SaveDraft(draftRepo),
    buildDocument: new BuildQuoteDocument(configRepo, sequence),
    copyToClipboard: new CopyQuoteToClipboard({
      async copyText(text) {
        copied.push(text);
        return true;
      },
    }),
  });
  return { store, storage, copied };
}

describe('Presentation: AppStore flujo completo MVP', () => {
  it('actualiza cotización, persiste borrador/cesta/checklist y copia WhatsApp', async () => {
    const { store, storage, copied } = createStore();

    store.setClientName('Café Central');
    store.setJobType('corporeos');
    store.setLedPreset('blue');
    store.addCurrentToCart();
    store.toggleChecklistStep('vec');
    store.toggleChecklistStep('cnc');
    store.updateConfig('taxPercent', 16);

    await store.copyWhatsApp();
    expect(copied).toHaveLength(1);
    expect(copied[0]).toContain('Café Central');
    expect(copied[0]).toContain('Letras Corpóreas 3D');
    expect(copied[0]).toContain('Impuestos (16%)');

    // Simular recarga completa con el mismo storage
    const { store: reloaded } = createStore(storage);
    const s = reloaded.getState();
    expect(s.clientName).toBe('Café Central');
    expect(s.spec.jobType).toBe('corporeos');
    expect(s.spec.led.colorKey).toBe('blue');
    expect(s.cart).toHaveLength(1);
    expect(s.checklist.vec).toBe(true);
    expect(s.checklist.cnc).toBe(true);
    expect(s.config.taxPercent).toBe(16);
  });
});
