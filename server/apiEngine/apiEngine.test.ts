import test from 'node:test';
import assert from 'node:assert/strict';

import { MockFinnhubAdapter } from './adapters/finnhubAdapter.ts';
import {
  BoundedL1Cache,
  InMemoryDistributedCacheStore,
} from './cacheStrategy.ts';
import { ApiManagementEngine } from './engine.ts';
import { InMemoryDistributedQuotaStore, RateLimitError } from './rateLimiter.ts';

test('API Engine: Mock Finnhub Adapter normalizes quotes, candles, and news with L1 + L2 cold-start recovery', async () => {
  const l2Cache = new InMemoryDistributedCacheStore();
  const engine = new ApiManagementEngine({
    l1MaxEntries: 50,
    distributedCache: l2Cache,
  });

  const mockFinnhub = new MockFinnhubAdapter({
    id: 'finnhub-mock',
    simulatedLatencyMs: 5,
  });
  engine.registerAdapter(mockFinnhub);

  const ctx = { requestId: 'req-1', priority: 'INTERACTIVE' as const };

  // 1. Cold miss -> hits upstream once
  const r1 = await engine.execute('finnhub-mock', 'QUOTE', 'finnhub:quote:AAPL', ctx, (a) =>
    a.fetchQuote!({ symbol: 'AAPL' }, ctx),
  );
  assert.equal(r1.cached, false);
  assert.equal(r1.data.symbol, 'AAPL');
  assert.equal(r1.data.currency, 'USD');
  assert.equal(mockFinnhub.callCount, 1);

  // 2. Warm L1 hit -> zero upstream calls
  const r2 = await engine.execute('finnhub-mock', 'QUOTE', 'finnhub:quote:AAPL', ctx, (a) =>
    a.fetchQuote!({ symbol: 'AAPL' }, ctx),
  );
  assert.equal(r2.cached, true);
  assert.equal(mockFinnhub.callCount, 1);

  // 3. Simulate Firebase Cloud Function cold start (wipe container RAM L1 only)
  engine.clearWarmCacheOnly();
  const r3 = await engine.execute('finnhub-mock', 'QUOTE', 'finnhub:quote:AAPL', ctx, (a) =>
    a.fetchQuote!({ symbol: 'AAPL' }, ctx),
  );
  assert.equal(r3.cached, true);
  assert.equal(mockFinnhub.callCount, 1);

  // 4. Verify historical bars & news normalization
  const barsRes = await engine.execute('finnhub-mock', 'HISTORICAL_BARS', 'finnhub:bars:MSFT:1d', ctx, (a) =>
    a.fetchHistoricalBars!({ symbol: 'MSFT', timeframe: '1d', limit: 20 }, ctx),
  );
  assert.equal(barsRes.data.length, 20);
  assert.ok(barsRes.data[0].close > 0);

  const telemetry = await engine.getTelemetrySnapshot();
  const snap = telemetry.find((t) => t.providerId === 'finnhub-mock')!;
  assert.equal(snap.l1CacheHits, 1);
  assert.equal(snap.l2CacheHits, 1);
  assert.equal(snap.upstreamCalls, 2);
});

test('API Engine: Concurrent thundering-herd coalescing invokes upstream exactly once', async () => {
  const engine = new ApiManagementEngine();
  const mockFinnhub = new MockFinnhubAdapter({
    id: 'finnhub-coalesce',
    simulatedLatencyMs: 25,
    requestsPerSecond: 1,
  });
  engine.registerAdapter(mockFinnhub);

  const requests = Array.from({ length: 10 }, (_, idx) => {
    const ctx = { requestId: `burst-${idx}`, priority: 'NORMAL' as const };
    return engine.execute('finnhub-coalesce', 'QUOTE', 'finnhub:quote:NVDA', ctx, (a) =>
      a.fetchQuote!({ symbol: 'NVDA' }, ctx),
    );
  });

  const results = await Promise.all(requests);
  assert.equal(results.length, 10);
  assert.equal(mockFinnhub.callCount, 1);

  const telemetry = await engine.getTelemetrySnapshot();
  const snap = telemetry.find((t) => t.providerId === 'finnhub-coalesce')!;
  assert.equal(snap.coalescedCount, 9);
  assert.equal(snap.upstreamCalls, 1);
});

test('API Engine: Enforces distributed daily/minute quotas and fails fast within Cloud Functions deadline', async () => {
  const quotaStore = new InMemoryDistributedQuotaStore();
  const engine = new ApiManagementEngine({ distributedQuota: quotaStore });

  // Simulate Alpha-Vantage-like strict 2/day cap on a test adapter
  const strictAdapter = new MockFinnhubAdapter({
    id: 'strict-quota-mock',
    simulatedLatencyMs: 2,
    requestsPerSecond: 10,
    requestsPerMinute: 10,
    requestsPerDay: 2,
  });
  engine.registerAdapter(strictAdapter);

  const ctx = { requestId: 'q-1', priority: 'NORMAL' as const };
  await engine.execute('strict-quota-mock', 'QUOTE', 'k1', ctx, (a) =>
    a.fetchQuote!({ symbol: 'IBM' }, ctx),
  );
  await engine.execute('strict-quota-mock', 'QUOTE', 'k2', ctx, (a) =>
    a.fetchQuote!({ symbol: 'AAPL' }, ctx),
  );

  await assert.rejects(
    () =>
      engine.execute('strict-quota-mock', 'QUOTE', 'k3', ctx, (a) =>
        a.fetchQuote!({ symbol: 'MSFT' }, ctx),
      ),
    (err: unknown) => err instanceof RateLimitError && err.retryAfterMs > 1000,
  );
});

test('API Engine: Circuit breaker opens on upstream failures and fallback chain routes to healthy provider', async () => {
  const engine = new ApiManagementEngine({
    circuitFailureThreshold: 2,
    circuitOpenDurationMs: 60_000,
  });

  const brokenPrimary = new MockFinnhubAdapter({
    id: 'primary-broken',
    simulatedLatencyMs: 2,
    forceFailWith503: true,
  });
  const healthyBackup = new MockFinnhubAdapter({
    id: 'backup-healthy',
    simulatedLatencyMs: 2,
  });

  engine.registerAdapter(brokenPrimary);
  engine.registerAdapter(healthyBackup);

  const ctx = { requestId: 'fb-1', priority: 'NORMAL' as const };

  // Trip primary breaker (2 failures)
  await assert.rejects(() =>
    engine.execute('primary-broken', 'QUOTE', 'p:1', ctx, (a) => a.fetchQuote!({ symbol: 'TSLA' }, ctx)),
  );
  await assert.rejects(() =>
    engine.execute('primary-broken', 'QUOTE', 'p:2', ctx, (a) => a.fetchQuote!({ symbol: 'TSLA' }, ctx)),
  );

  const beforeCalls = brokenPrimary.callCount;
  // Next call via fallback chain immediately skips OPEN primary and succeeds on backup
  const fallbackRes = await engine.executeWithFallback(
    ['primary-broken', 'backup-healthy'],
    'QUOTE',
    'quote:TSLA',
    ctx,
    (a) => a.fetchQuote!({ symbol: 'TSLA' }, ctx),
  );
  assert.equal(fallbackRes.providerId, 'backup-healthy');
  assert.equal(brokenPrimary.callCount, beforeCalls);

  const telemetry = await engine.getTelemetrySnapshot();
  assert.equal(telemetry.find((t) => t.providerId === 'primary-broken')?.circuitState, 'OPEN');
  assert.equal(telemetry.find((t) => t.providerId === 'backup-healthy')?.circuitState, 'CLOSED');
});

test('Cache Strategy: Bounded L1 LRU eviction and Firestore 1 MiB document size guard', async () => {
  const l1 = new BoundedL1Cache(10);
  for (let i = 0; i < 15; i++) {
    l1.set({
      key: `k:${i}`,
      value: i,
      fetchedAt: 1000,
      freshUntil: 5000,
      staleUntil: 10000,
      providerId: 'test',
      byteSize: 4,
    });
  }
  assert.equal(l1.size(), 10);
  assert.equal(l1.get('k:0'), null);
  assert.equal(l1.get('k:14')?.value, 14);

  const l2 = new InMemoryDistributedCacheStore(128);
  await assert.rejects(() =>
    l2.set({
      key: 'oversized',
      value: 'x'.repeat(256),
      fetchedAt: 1000,
      freshUntil: 5000,
      staleUntil: 10000,
      providerId: 'test',
      byteSize: 258,
    }),
  );
});
