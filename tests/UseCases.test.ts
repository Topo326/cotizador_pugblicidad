import { describe, expect, it } from 'vitest';
import { DEFAULT_PRICING_CONFIG } from '../src/domain/model/PricingConfig';
import { createDefaultSignSpec } from '../src/domain/model/SignSpec';
import { BuildQuoteDocument } from '../src/application/use-cases/BuildQuoteDocument';
import { AddToCart, ClearCart, ListCart, RemoveFromCart } from '../src/application/use-cases/cart';
import { LoadDraft, SaveDraft } from '../src/application/use-cases/draft';
import {
  CalculateQuote,
  GetPricingConfig,
  ResetPricingConfig,
  UpdatePricingConfig,
} from '../src/application/use-cases/pricing';
import { formatWhatsAppMessage } from '../src/application/use-cases/WhatsAppMessage';
import {
  MemoryStorage,
  StorageCartRepository,
  StorageDraftRepository,
  StoragePricingConfigRepository,
  StorageQuoteSequence,
} from '../src/infrastructure/storage/StorageRepositories';

describe('Application Use Cases + Storage Repositories', () => {
  it('persiste, actualiza con saneamiento y restaura PricingConfig', () => {
    const storage = new MemoryStorage();
    const repo = new StoragePricingConfigRepository(storage);
    const getCfg = new GetPricingConfig(repo);
    const updateCfg = new UpdatePricingConfig(repo);
    const resetCfg = new ResetPricingConfig(repo);

    expect(getCfg.execute()).toEqual(DEFAULT_PRICING_CONFIG);

    const updated = updateCfg.execute('marginPercent', 60);
    expect(updated.marginPercent).toBe(60);
    expect(getCfg.execute().marginPercent).toBe(60);

    // No permite números negativos
    expect(updateCfg.execute('taxPercent', -15).taxPercent).toBe(0);

    const restored = resetCfg.execute();
    expect(restored.marginPercent).toBe(DEFAULT_PRICING_CONFIG.marginPercent);
  });

  it('gestiona la cesta de presupuesto con persistencia', () => {
    const storage = new MemoryStorage();
    const configRepo = new StoragePricingConfigRepository(storage);
    const cartRepo = new StorageCartRepository(storage);
    const calc = new CalculateQuote(configRepo);
    const add = new AddToCart(cartRepo);
    const list = new ListCart(cartRepo);
    const remove = new RemoveFromCart(cartRepo);
    const clear = new ClearCart(cartRepo);

    const q1 = calc.execute(createDefaultSignSpec('fachada'));
    const q2 = calc.execute(createDefaultSignSpec('neon'));

    const afterAdd1 = add.execute(q1);
    const afterAdd2 = add.execute(q2);
    expect(afterAdd1).toHaveLength(1);
    expect(afterAdd2).toHaveLength(2);
    expect(list.execute()).toHaveLength(2);

    const afterRemove = remove.execute(afterAdd2[0]!.id);
    expect(afterRemove).toHaveLength(1);
    expect(afterRemove[0]!.quote.spec.jobType).toBe('neon');

    expect(clear.execute()).toEqual([]);
    expect(list.execute()).toEqual([]);
  });

  it('genera números correlativos, aplica impuestos y formatea WhatsApp', () => {
    const storage = new MemoryStorage();
    const configRepo = new StoragePricingConfigRepository(storage);
    const sequence = new StorageQuoteSequence(storage);
    const updateCfg = new UpdatePricingConfig(configRepo);
    const calc = new CalculateQuote(configRepo);
    const buildDoc = new BuildQuoteDocument(configRepo, sequence);

    updateCfg.execute('taxPercent', 16);
    const quote = calc.execute(createDefaultSignSpec('fachada'));
    const now = new Date('2026-11-28T12:00:00Z');

    // Preview sin consumir correlativo
    const preview = buildDoc.execute({
      items: [{ id: '1', quote }],
      clientName: 'Café Central',
      assignNumber: false,
      now,
    });
    expect(preview.number).toBeNull();
    expect(preview.tax).toBeCloseTo(preview.subtotal * 0.16, 4);
    expect(preview.total).toBeCloseTo(preview.subtotal * 1.16, 4);

    // Documentos emitidos sí incrementan correlativo
    const doc1 = buildDoc.execute({
      items: [{ id: '1', quote }],
      clientName: 'Café Central',
      assignNumber: true,
      now,
    });
    const doc2 = buildDoc.execute({
      items: [{ id: '1', quote }],
      clientName: 'Café Central',
      assignNumber: true,
      now,
    });
    expect(doc1.number).toBe('PUG-2026-0001');
    expect(doc2.number).toBe('PUG-2026-0002');

    const msg = formatWhatsAppMessage(doc1);
    expect(msg).toContain('PRESUPUESTO 3D — AGENCIA PUGBLICIDAD');
    expect(msg).toContain('Café Central');
    expect(msg).toContain('Impuestos (16%)');
    expect(msg).toContain('TOTAL PRESUPUESTO');
  });

  it('persiste y recupera el borrador del taller y formulario', () => {
    const storage = new MemoryStorage();
    const repo = new StorageDraftRepository(storage);
    const save = new SaveDraft(repo);
    const load = new LoadDraft(repo);

    expect(load.execute()).toBeNull();

    const spec = createDefaultSignSpec('corporeos');
    spec.text = 'CAFÉ NOVA';
    save.execute({ spec, clientName: 'Nova', checklist: { vec: true, cnc: true } });

    const loaded = load.execute();
    expect(loaded?.spec.text).toBe('CAFÉ NOVA');
    expect(loaded?.clientName).toBe('Nova');
    expect(loaded?.checklist.cnc).toBe(true);
  });
});
