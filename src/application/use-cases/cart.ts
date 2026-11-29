import type { QuoteItem } from '../dto/QuoteDocument';
import type { Quote } from '../../domain/model/Quote';
import type { CartRepository } from '../ports';

export class ListCart {
  constructor(private readonly repo: CartRepository) {}
  execute(): QuoteItem[] {
    return this.repo.load();
  }
}

export class AddToCart {
  constructor(private readonly repo: CartRepository) {}

  execute(quote: Quote): QuoteItem[] {
    const item: QuoteItem = {
      id: `item_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      quote,
    };
    const items = [...this.repo.load(), item];
    this.repo.save(items);
    return items;
  }
}

export class RemoveFromCart {
  constructor(private readonly repo: CartRepository) {}

  execute(id: string): QuoteItem[] {
    const items = this.repo.load().filter((i) => i.id !== id);
    this.repo.save(items);
    return items;
  }
}

export class ClearCart {
  constructor(private readonly repo: CartRepository) {}

  execute(): QuoteItem[] {
    this.repo.save([]);
    return [];
  }
}
