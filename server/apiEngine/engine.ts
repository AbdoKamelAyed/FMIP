import {
  BoundedL1Cache,
  InMemoryDistributedCacheStore,
  TwoTierCacheManager,
} from './cacheStrategy.ts';
import {
  computeJitteredBackoffMs,
  InMemoryDistributedQuotaStore,
  ProviderCircuitBreaker,
  RateLimitError,
} from './rateLimiter.ts';
import type {
  AdapterResult,
  EngineTelemetrySnapshot,
  IDataProviderAdapter,
  IDistributedCacheStore,
  IDistributedQuotaStore,
  ProviderCapability,
  ProviderRequestContext,
} from './types.ts';

export interface ApiEngineOptions {
  l1MaxEntries?: number;
  distributedCache?: IDistributedCacheStore;
  distributedQuota?: IDistributedQuotaStore;
  circuitFailureThreshold?: number;
  circuitOpenDurationMs?: number;
  maxCloudFunctionBudgetMs?: number;
}

interface ProviderMetrics {
  l1CacheHits: number;
  l2CacheHits: number;
  staleServedCount: number;
  upstreamCalls: number;
  rateLimitedCount: number;
  coalescedCount: number;
  errorsCount: number;
  lastError: string | null;
}

/**
 * Centralized API Management Engine engineered for Firebase Cloud Functions v2 constraints:
 * - Ephemeral cold-start resilience via L1 warm-container LRU + L2 shared distributed cache
 * - Stale-While-Revalidate (SWR) with bounded background refresh
 * - Concurrent request coalescing (prevents thundering herd inside a container)
 * - Distributed atomic quota accounting (minute/day/second buckets shared across scaling instances)
 * - Per-provider Circuit Breaker + Cloud Function deadline budget guard (prevents 60s HTTP hangs)
 */
export class ApiManagementEngine {
  private readonly adapters: Map<string, IDataProviderAdapter>;
  private readonly metrics: Map<string, ProviderMetrics>;
  private readonly cache: TwoTierCacheManager;
  private readonly quotaStore: IDistributedQuotaStore;
  private readonly circuitBreaker: ProviderCircuitBreaker;
  private readonly maxCloudFunctionBudgetMs: number;
  private readonly pendingRevalidations: Set<Promise<void>>;

  constructor(options: ApiEngineOptions = {}) {
    this.adapters = new Map();
    this.metrics = new Map();
    this.pendingRevalidations = new Set();

    const l1 = new BoundedL1Cache(options.l1MaxEntries ?? 500);
    const l2 = options.distributedCache ?? new InMemoryDistributedCacheStore();
    this.cache = new TwoTierCacheManager(l1, l2);
    this.quotaStore = options.distributedQuota ?? new InMemoryDistributedQuotaStore();
    this.circuitBreaker = new ProviderCircuitBreaker(
      options.circuitFailureThreshold ?? 3,
      options.circuitOpenDurationMs ?? 30_000,
    );
    // Stay safely below Firebase Cloud Functions default 60s HTTP invocation timeout
    this.maxCloudFunctionBudgetMs = options.maxCloudFunctionBudgetMs ?? 12_000;
  }

  public registerAdapter(adapter: IDataProviderAdapter): void {
    this.adapters.set(adapter.metadata.id, adapter);
    if (!this.metrics.has(adapter.metadata.id)) {
      this.metrics.set(adapter.metadata.id, {
        l1CacheHits: 0,
        l2CacheHits: 0,
        staleServedCount: 0,
        upstreamCalls: 0,
        rateLimitedCount: 0,
        coalescedCount: 0,
        errorsCount: 0,
        lastError: null,
      });
    }
  }

  public getAdapter(providerId: string): IDataProviderAdapter | undefined {
    return this.adapters.get(providerId);
  }

  public clearWarmCacheOnly(): void {
    // Simulates a Firebase Cloud Function cold start where L1 RAM is wiped but L2 persists
    this.cache.clearL1();
  }

  public async flushBackgroundTasks(): Promise<void> {
    await Promise.allSettled(Array.from(this.pendingRevalidations));
  }

  public async execute<T>(
    providerId: string,
    capability: ProviderCapability,
    cacheKey: string,
    ctx: ProviderRequestContext,
    invoke: (adapter: IDataProviderAdapter) => Promise<T>,
  ): Promise<AdapterResult<T>> {
    const startedMs = Date.now();
    const adapter = this.adapters.get(providerId);
    if (!adapter) {
      throw new Error(`Provider '${providerId}' is not registered.`);
    }
    if (!adapter.isConfigured()) {
      throw new Error(`Provider '${providerId}' is not configured.`);
    }
    if (!adapter.supports(capability)) {
      throw new Error(`Provider '${providerId}' does not support capability '${capability}'.`);
    }

    const stats = this.metrics.get(providerId)!;
    const freshTtlMs = adapter.metadata.defaultTtlMs[capability] ?? 60_000;
    const swrWindowMs = adapter.metadata.staleWhileRevalidateMs;

    // 1. Two-Tier Cache Lookup (L1 Warm Container -> L2 Distributed Store)
    if (!ctx.bypassCache) {
      const lookup = await this.cache.lookup<T>(cacheKey, startedMs);
      if (lookup.hitType === 'L1_FRESH' && lookup.record) {
        stats.l1CacheHits += 1;
        return {
          data: lookup.record.value,
          providerId,
          cached: true,
          stale: false,
          fetchedAt: lookup.record.fetchedAt,
          expiresAt: lookup.record.freshUntil,
          latencyMs: Date.now() - startedMs,
        };
      }
      if (lookup.hitType === 'L2_FRESH' && lookup.record) {
        stats.l2CacheHits += 1;
        return {
          data: lookup.record.value,
          providerId,
          cached: true,
          stale: false,
          fetchedAt: lookup.record.fetchedAt,
          expiresAt: lookup.record.freshUntil,
          latencyMs: Date.now() - startedMs,
        };
      }
      if (lookup.hitType === 'STALE_SWR' && lookup.record) {
        stats.staleServedCount += 1;
        // Schedule non-blocking refresh without stalling HTTP response (Cloud Function SWR pattern)
        if (ctx.priority !== 'BACKGROUND') {
          const refreshPromise = this.fetchUpstreamCoalesced(
            adapter,
            stats,
            cacheKey,
            freshTtlMs,
            swrWindowMs,
            { ...ctx, priority: 'BACKGROUND' },
            invoke,
          )
            .then(() => undefined)
            .catch(() => undefined)
            .finally(() => {
              this.pendingRevalidations.delete(refreshPromise);
            });
          this.pendingRevalidations.add(refreshPromise);
        }
        return {
          data: lookup.record.value,
          providerId,
          cached: true,
          stale: true,
          fetchedAt: lookup.record.fetchedAt,
          expiresAt: lookup.record.freshUntil,
          latencyMs: Date.now() - startedMs,
        };
      }
    }

    // 2. Cache Miss -> Coalesced Upstream Fetch with Quota & Circuit Breaker Gates
    const { record, coalesced } = await this.fetchUpstreamCoalesced(
      adapter,
      stats,
      cacheKey,
      freshTtlMs,
      swrWindowMs,
      ctx,
      invoke,
    );
    if (coalesced) {
      stats.coalescedCount += 1;
    }

    return {
      data: record.value,
      providerId,
      cached: coalesced,
      stale: false,
      fetchedAt: record.fetchedAt,
      expiresAt: record.freshUntil,
      latencyMs: Date.now() - startedMs,
    };
  }

  /**
   * Executes across an ordered fallback chain of providers (e.g., Primary -> Backup).
   */
  public async executeWithFallback<T>(
    providerChain: string[],
    capability: ProviderCapability,
    cacheKeyPrefix: string,
    ctx: ProviderRequestContext,
    invoke: (adapter: IDataProviderAdapter) => Promise<T>,
  ): Promise<AdapterResult<T>> {
    const errors: string[] = [];
    for (const providerId of providerChain) {
      try {
        return await this.execute(
          providerId,
          capability,
          `${providerId}:${cacheKeyPrefix}`,
          ctx,
          invoke,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${providerId}: ${msg}`);
      }
    }
    throw new Error(`All providers failed for ${cacheKeyPrefix}: ${errors.join(' | ')}`);
  }

  private async fetchUpstreamCoalesced<T>(
    adapter: IDataProviderAdapter,
    stats: ProviderMetrics,
    cacheKey: string,
    freshTtlMs: number,
    swrWindowMs: number,
    ctx: ProviderRequestContext,
    invoke: (adapter: IDataProviderAdapter) => Promise<T>,
  ) {
    return this.cache.coalesce<T>(cacheKey, async () => {
      const providerId = adapter.metadata.id;
      const maxAttempts = ctx.priority === 'INTERACTIVE' ? 2 : 1;
      const deadlineMs = Date.now() + Math.min(this.maxCloudFunctionBudgetMs, ctx.timeoutMs ?? 8000);

      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const nowMs = Date.now();
        if (nowMs >= deadlineMs) {
          throw new Error(`Cloud Function execution deadline reached before calling ${providerId}`);
        }

        // Circuit breaker gate
        const breaker = this.circuitBreaker.canExecute(providerId, nowMs);
        if (!breaker.allowed) {
          throw new Error(`Circuit breaker OPEN for provider '${providerId}'`);
        }

        // Atomic distributed quota gate
        const quota = await this.quotaStore.consume(
          providerId,
          adapter.metadata.quota,
          1,
          nowMs,
        );
        if (!quota.allowed) {
          stats.rateLimitedCount += 1;
          stats.lastError = quota.reason ?? 'Quota exceeded';

          // Never block a Cloud Function HTTP invocation waiting minutes/hours for a quota window
          const canWaitBriefly =
            attempt + 1 < maxAttempts &&
            quota.retryAfterMs <= 1200 &&
            Date.now() + quota.retryAfterMs < deadlineMs;

          if (canWaitBriefly) {
            await new Promise((r) => setTimeout(r, quota.retryAfterMs));
            continue;
          }
          throw new RateLimitError(
            providerId,
            quota.retryAfterMs,
            quota.reason ?? `Rate limit exceeded for ${providerId}`,
          );
        }

        // Upstream call
        stats.upstreamCalls += 1;
        try {
          const data = await invoke(adapter);
          this.circuitBreaker.recordSuccess(providerId);
          stats.lastError = null;
          return await this.cache.write<T>(
            cacheKey,
            providerId,
            data,
            freshTtlMs,
            swrWindowMs,
            Date.now(),
          );
        } catch (err) {
          stats.errorsCount += 1;
          stats.lastError = err instanceof Error ? err.message : String(err);

          if (err instanceof RateLimitError) {
            stats.rateLimitedCount += 1;
            this.circuitBreaker.recordFailure(providerId, err.retryAfterMs, Date.now());
            throw err;
          }

          const state = this.circuitBreaker.recordFailure(providerId, undefined, Date.now());
          if (state === 'OPEN' || attempt + 1 >= maxAttempts) {
            throw err;
          }

          const delay = computeJitteredBackoffMs(attempt, 150, 800);
          if (Date.now() + delay >= deadlineMs) {
            throw err;
          }
          await new Promise((r) => setTimeout(r, delay));
        }
      }

      throw new Error(`Failed to fetch ${cacheKey} from ${providerId}`);
    });
  }

  public async getTelemetrySnapshot(nowMs = Date.now()): Promise<EngineTelemetrySnapshot[]> {
    const out: EngineTelemetrySnapshot[] = [];
    for (const [providerId, adapter] of this.adapters.entries()) {
      const m = this.metrics.get(providerId)!;
      const usage = await this.quotaStore.getUsageSnapshot(providerId, nowMs);
      out.push({
        providerId,
        name: adapter.metadata.name,
        configured: adapter.isConfigured(),
        circuitState: this.circuitBreaker.getState(providerId, nowMs),
        l1CacheHits: m.l1CacheHits,
        l2CacheHits: m.l2CacheHits,
        staleServedCount: m.staleServedCount,
        upstreamCalls: m.upstreamCalls,
        rateLimitedCount: m.rateLimitedCount,
        coalescedCount: m.coalescedCount,
        errorsCount: m.errorsCount,
        lastError: m.lastError,
        minuteUsed: usage.minuteUsed,
        minuteLimit: adapter.metadata.quota.requestsPerMinute,
        dayUsed: usage.dayUsed,
        dayLimit: adapter.metadata.quota.requestsPerDay,
      });
    }
    return out;
  }
}
