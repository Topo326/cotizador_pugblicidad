import type { FastifyReply } from 'fastify';

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

/**
 * Store de rate limiting por ventana deslizante en memoria, sin dependencias externas.
 * Incluye poda automática para evitar fugas de memoria y método `clear()` para tests.
 */
export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private lastPruneAt = Date.now();

  constructor(
    private readonly maxAttempts: number,
    private readonly windowMs: number,
    private readonly pruneIntervalMs = 60_000,
    private readonly maxKeys = 10_000,
  ) {}

  private prune(now: number): void {
    if (now - this.lastPruneAt < this.pruneIntervalMs && this.buckets.size < this.maxKeys) {
      return;
    }
    const cutoff = now - this.windowMs;
    for (const [key, timestamps] of this.buckets.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) this.buckets.delete(key);
      else this.buckets.set(key, fresh);
    }
    this.lastPruneAt = now;
  }

  private getFresh(key: string, now: number): number[] {
    const cutoff = now - this.windowMs;
    const list = this.buckets.get(key);
    if (!list) return [];
    const fresh = list.filter((t) => t > cutoff);
    if (fresh.length === 0) {
      this.buckets.delete(key);
    } else if (fresh.length !== list.length) {
      this.buckets.set(key, fresh);
    }
    return fresh;
  }

  check(key: string, now = Date.now()): RateLimitResult {
    this.prune(now);
    const fresh = this.getFresh(key, now);
    if (fresh.length >= this.maxAttempts) {
      const oldest = fresh[0]!;
      const retryMs = Math.max(1000, oldest + this.windowMs - now);
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(retryMs / 1000),
        remaining: 0,
      };
    }
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: this.maxAttempts - fresh.length,
    };
  }

  hit(key: string, now = Date.now()): RateLimitResult {
    this.prune(now);
    const fresh = this.getFresh(key, now);
    if (fresh.length >= this.maxAttempts) {
      const oldest = fresh[0]!;
      const retryMs = Math.max(1000, oldest + this.windowMs - now);
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(retryMs / 1000),
        remaining: 0,
      };
    }
    fresh.push(now);
    this.buckets.set(key, fresh);
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, this.maxAttempts - fresh.length),
    };
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }

  clear(): void {
    this.buckets.clear();
    this.lastPruneAt = Date.now();
  }
}

export interface AppRateLimiters {
  staffGateByIp: SlidingWindowRateLimiter;
  loginByIp: SlidingWindowRateLimiter;
  loginByUser: SlidingWindowRateLimiter;
  publicLookupByIp: SlidingWindowRateLimiter;
  whatsappByIp: SlidingWindowRateLimiter;
  clearAll(): void;
}

export function createAppRateLimiters(): AppRateLimiters {
  const FIFTEEN_MIN_MS = 15 * 60 * 1000;
  const ONE_MIN_MS = 60 * 1000;
  const staffGateByIp = new SlidingWindowRateLimiter(5, FIFTEEN_MIN_MS);
  const loginByIp = new SlidingWindowRateLimiter(5, FIFTEEN_MIN_MS);
  const loginByUser = new SlidingWindowRateLimiter(5, FIFTEEN_MIN_MS);
  const publicLookupByIp = new SlidingWindowRateLimiter(10, ONE_MIN_MS);
  const whatsappByIp = new SlidingWindowRateLimiter(20, ONE_MIN_MS);

  return {
    staffGateByIp,
    loginByIp,
    loginByUser,
    publicLookupByIp,
    whatsappByIp,
    clearAll(): void {
      staffGateByIp.clear();
      loginByIp.clear();
      loginByUser.clear();
      publicLookupByIp.clear();
      whatsappByIp.clear();
    },
  };
}

export function sendRateLimitExceeded(
  reply: FastifyReply,
  retryAfterSeconds: number,
  message: string,
): FastifyReply {
  return reply
    .code(429)
    .header('Retry-After', String(retryAfterSeconds))
    .send({
      error: 'TOO_MANY_REQUESTS',
      message,
      retryAfterSeconds,
    });
}
