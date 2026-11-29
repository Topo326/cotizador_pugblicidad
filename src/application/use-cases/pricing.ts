import {
  DEFAULT_PRICING_CONFIG,
  TEXT_CONFIG_KEYS,
  type PricingConfig,
  type PricingConfigKey,
} from '../../domain/model/PricingConfig';
import type { Quote } from '../../domain/model/Quote';
import type { SignSpec } from '../../domain/model/SignSpec';
import { calculateQuote } from '../../domain/services/QuoteCalculator';
import type { PricingConfigRepository } from '../ports';

export class GetPricingConfig {
  constructor(private readonly repo: PricingConfigRepository) {}
  execute(): PricingConfig {
    return this.repo.load();
  }
}

export class UpdatePricingConfig {
  constructor(private readonly repo: PricingConfigRepository) {}

  execute(key: PricingConfigKey, rawValue: string | number): PricingConfig {
    const current = this.repo.load();
    const isText = TEXT_CONFIG_KEYS.includes(key);
    const next: PricingConfig = { ...current };
    if (isText) {
      (next[key] as string) = String(rawValue);
    } else {
      const n = typeof rawValue === 'number' ? rawValue : parseFloat(rawValue);
      (next[key] as number) = Number.isFinite(n) ? Math.max(0, n) : 0;
    }
    this.repo.save(next);
    return next;
  }
}

export class ResetPricingConfig {
  constructor(private readonly repo: PricingConfigRepository) {}
  execute(): PricingConfig {
    const defaults = { ...DEFAULT_PRICING_CONFIG };
    this.repo.save(defaults);
    return defaults;
  }
}

export class CalculateQuote {
  constructor(private readonly repo: PricingConfigRepository) {}
  execute(spec: SignSpec): Quote {
    return calculateQuote(spec, this.repo.load());
  }
}
