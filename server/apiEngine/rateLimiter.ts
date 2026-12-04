import type {
  CircuitState,
  IDistributedQuotaStore,
  ProviderQuotaSpec,
  QuotaConsumptionResult,
} from './types.ts';

interface QuotaWindowBucket {
  minuteKey: string;
  minuteUsed: number;
  dayKey: string;
  dayUsed: number;
  lastSecondKey: string;
  secondUsed: number;
  lastRequestMs: number;
}

/**
 * Atomic Quota Store simulating Firestore transactional counters / Redis INCR buckets.
 * In Firebase Cloud Functions production deployments, swap this class for a Firestore
 * Transaction (`db.runTransaction`) or Upstash/Memorystore Redis Lua script so all
 * concurrent Cloud Function containers share exact per-second, per-minute, and per-day limits.
 */
export class InMemoryDistributedQuotaStore implements IDistributedQuotaStore {
  private readonly buckets: Map<string, QuotaWindowBucket>;

  constructor() {
    this.buckets = new Map();
  }

  private getWindowKeys(nowMs: number): { secKey: string; minKey: string; dayKey: string } {
    const secKey = String(Math.floor(nowMs / 1000));
    const minKey = String(Math.floor(nowMs / 60000));
    const dayKey = new Date(nowMs).toISOString().slice(0, 10);
    return { secKey, minKey, dayKey };
  }

  public async consume(
    providerId: string,
    spec: ProviderQuotaSpec,
    cost: number,
    nowMs: number,
  ): Promise<QuotaConsumptionResult> {
    const { secKey, minKey, dayKey } = this.getWindowKeys(nowMs);
    let bucket = this.buckets.get(providerId);
    if (!bucket) {
      bucket = {
        minuteKey: minKey,
        minuteUsed: 0,
        dayKey,
        dayUsed: 0,
        lastSecondKey: secKey,
        secondUsed: 0,
        lastRequestMs: 0,
      };
      this.buckets.set(providerId, bucket);
    }

    if (bucket.lastSecondKey !== secKey) {
      bucket.lastSecondKey = secKey;
      bucket.secondUsed = 0;
    }
    if (bucket.minuteKey !== minKey) {
      bucket.minuteKey = minKey;
      bucket.minuteUsed = 0;
    }
    if (bucket.dayKey !== dayKey) {
      bucket.dayKey = dayKey;
      bucket.dayUsed = 0;
    }

    // Check daily cap first
    if (spec.requestsPerDay > 0 && bucket.dayUsed + cost > spec.requestsPerDay) {
      const tomorrowUtc = Date.UTC(
        new Date(nowMs).getUTCFullYear(),
        new Date(nowMs).getUTCMonth(),
        new Date(nowMs).getUTCDate() + 1,
      );
      return {
        allowed: false,
        remainingMinute: Math.max(0, spec.requestsPerMinute - bucket.minuteUsed),
        remainingDay: 0,
        retryAfterMs: Math.max(1000, tomorrowUtc - nowMs),
        reason: `Daily quota exceeded (${bucket.dayUsed}/${spec.requestsPerDay})`,
      };
    }

    // Check minute cap
    if (spec.requestsPerMinute > 0 && bucket.minuteUsed + cost > spec.requestsPerMinute) {
      const nextMinuteMs = (Math.floor(nowMs / 60000) + 1) * 60000;
      return {
        allowed: false,
        remainingMinute: 0,
        remainingDay: Math.max(0, spec.requestsPerDay - bucket.dayUsed),
        retryAfterMs: Math.max(500, nextMinuteMs - nowMs),
        reason: `Per-minute quota exceeded (${bucket.minuteUsed}/${spec.requestsPerMinute})`,
      };
    }

    // Check per-second burst cap
    if (spec.requestsPerSecond > 0 && bucket.secondUsed + cost > spec.requestsPerSecond) {
      const nextSecondMs = (Math.floor(nowMs / 1000) + 1) * 1000;
      return {
        allowed: false,
        remainingMinute: Math.max(0, spec.requestsPerMinute - bucket.minuteUsed),
        remainingDay: Math.max(0, spec.requestsPerDay - bucket.dayUsed),
        retryAfterMs: Math.max(150, nextSecondMs - nowMs),
        reason: `Per-second burst limit reached (${bucket.secondUsed}/${spec.requestsPerSecond})`,
      };
    }

    bucket.secondUsed += cost;
    bucket.minuteUsed += cost;
    bucket.dayUsed += cost;
    bucket.lastRequestMs = nowMs;

    return {
      allowed: true,
      remainingMinute: Math.max(0, spec.requestsPerMinute - bucket.minuteUsed),
      remainingDay: Math.max(0, spec.requestsPerDay - bucket.dayUsed),
      retryAfterMs: 0,
    };
  }

  public async getUsageSnapshot(
    providerId: string,
    nowMs: number,
  ): Promise<{ minuteUsed: number; dayUsed: number; lastRequestMs: number }> {
    const { minKey, dayKey } = this.getWindowKeys(nowMs);
    const bucket = this.buckets.get(providerId);
    if (!bucket) return { minuteUsed: 0, dayUsed: 0, lastRequestMs: 0 };
    return {
      minuteUsed: bucket.minuteKey === minKey ? bucket.minuteUsed : 0,
      dayUsed: bucket.dayKey === dayKey ? bucket.dayUsed : 0,
      lastRequestMs: bucket.lastRequestMs,
    };
  }
}

interface BreakerRecord {
  state: CircuitState;
  consecutiveFailures: number;
  openedAtMs: number;
  openDurationMs: number;
}

/**
 * Per-provider Circuit Breaker preventing cascading Cloud Function timeouts when an
 * upstream vendor is rate-limiting or experiencing an outage.
 */
export class ProviderCircuitBreaker {
  private readonly failureThreshold: number;
  private readonly defaultOpenDurationMs: number;
  private readonly breakers: Map<string, BreakerRecord>;

  constructor(failureThreshold = 3, defaultOpenDurationMs = 30000) {
    this.failureThreshold = failureThreshold;
    this.defaultOpenDurationMs = defaultOpenDurationMs;
    this.breakers = new Map();
  }

  private getOrCreate(providerId: string): BreakerRecord {
    let rec = this.breakers.get(providerId);
    if (!rec) {
      rec = {
        state: 'CLOSED',
        consecutiveFailures: 0,
        openedAtMs: 0,
        openDurationMs: this.defaultOpenDurationMs,
      };
      this.breakers.set(providerId, rec);
    }
    return rec;
  }

  public canExecute(providerId: string, nowMs = Date.now()): { allowed: boolean; state: CircuitState } {
    const rec = this.getOrCreate(providerId);
    if (rec.state === 'CLOSED') {
      return { allowed: true, state: 'CLOSED' };
    }
    if (rec.state === 'OPEN') {
      if (nowMs - rec.openedAtMs >= rec.openDurationMs) {
        rec.state = 'HALF_OPEN';
        return { allowed: true, state: 'HALF_OPEN' };
      }
      return { allowed: false, state: 'OPEN' };
    }
    // HALF_OPEN permits probe request
    return { allowed: true, state: 'HALF_OPEN' };
  }

  public recordSuccess(providerId: string): void {
    const rec = this.getOrCreate(providerId);
    rec.state = 'CLOSED';
    rec.consecutiveFailures = 0;
    rec.openedAtMs = 0;
  }

  public recordFailure(providerId: string, retryAfterMs?: number, nowMs = Date.now()): CircuitState {
    const rec = this.getOrCreate(providerId);
    rec.consecutiveFailures += 1;
    if (rec.state === 'HALF_OPEN' || rec.consecutiveFailures >= this.failureThreshold) {
      rec.state = 'OPEN';
      rec.openedAtMs = nowMs;
      rec.openDurationMs = Math.max(this.defaultOpenDurationMs, retryAfterMs ?? 0);
    }
    return rec.state;
  }

  public getState(providerId: string, nowMs = Date.now()): CircuitState {
    return this.canExecute(providerId, nowMs).state;
  }
}

export class RateLimitError extends Error {
  public readonly providerId: string;
  public readonly retryAfterMs: number;
  public readonly statusCode: number;

  constructor(providerId: string, retryAfterMs: number, message: string, statusCode = 429) {
    super(message);
    this.name = 'RateLimitError';
    this.providerId = providerId;
    this.retryAfterMs = retryAfterMs;
    this.statusCode = statusCode;
  }
}

export function computeJitteredBackoffMs(
  attempt: number,
  baseDelayMs = 250,
  maxDelayMs = 4000,
): number {
  const exp = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt));
  // Full jitter prevents synchronized retries across scaling Cloud Function containers
  return Math.round(Math.random() * exp);
}
