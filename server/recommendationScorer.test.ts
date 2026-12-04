import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePriceLadder,
  scoreAnalystCalls,
  INITIAL_ANALYST_CALLS,
} from './recommendationScorer.ts';
import type { StockSnapshot } from '../src/shared/types.ts';

test('RecommendationScorer: computePriceLadder calculates bounded ladder percentages', () => {
  // Below or at stop loss -> 0%
  const atStop = computePriceLadder(100, 110, 115, 130, 145, 98);
  assert.equal(atStop.currentPositionPct, 0);

  // Exactly at entry average (112.5) -> 30%
  const atEntry = computePriceLadder(100, 110, 115, 130, 145, 112.5);
  assert.equal(atEntry.currentPositionPct, 30);

  // Exactly at target 1 (130) -> 65%
  const atT1 = computePriceLadder(100, 110, 115, 130, 145, 130);
  assert.equal(atT1.currentPositionPct, 65);

  // At target 2 (145) or above -> 100%
  const atT2 = computePriceLadder(100, 110, 115, 130, 145, 150);
  assert.equal(atT2.currentPositionPct, 100);

  // Midpoint between entry and T1 (121.25) -> around 47-48%
  const midWay = computePriceLadder(100, 110, 115, 130, 145, 121.25);
  assert.ok(midWay.currentPositionPct >= 45 && midWay.currentPositionPct <= 50);
});

function makeMockStock(overrides: Partial<StockSnapshot> & { symbol: string; name: string; sector: string; close: number }): StockSnapshot {
  return {
    code: overrides.symbol.replace('.EGX', ''),
    exchange: 'EGX',
    nameAr: overrides.name,
    type: 'Common Stock',
    isEgx30: true,
    isShariah: false,
    isEgx70: false,
    date: '2026-12-03',
    open: overrides.close,
    high: overrides.close,
    low: overrides.close,
    previousClose: overrides.close,
    change: 0,
    changePercent: 0,
    change5dPercent: 0,
    volume: 1000000,
    currency: 'EGP',
    dollarVolume: 100000000,
    marketCap: 1000000000,
    beta: null,
    ema50: null,
    ema200: null,
    high52w: overrides.close,
    low52w: overrides.close,
    avgVol14d: null,
    avgVol50d: null,
    avgVol200d: null,
    relVolume: null,
    industry: overrides.sector,
    dividendYield: null,
    eps: null,
    peRatio: null,
    dataSource: 'TEST',
    dataQualityFlag: 'VERIFIED',
    ...overrides,
  };
}

test('RecommendationScorer: scoreAnalystCalls computes accurate returns, verdicts and channel leaderboards', () => {
  const mockStockMap = new Map<string, StockSnapshot>();
  mockStockMap.set(
    'COMI.EGX',
    makeMockStock({
      symbol: 'COMI.EGX',
      name: 'Commercial International Bank',
      sector: 'Banks',
      close: 132.5,
      open: 130.0,
      high: 133.0,
      low: 129.5,
      volume: 2500000,
      dollarVolume: 331250000,
      change: 2.5,
      changePercent: 1.92,
      date: '2026-12-03',
    }),
  );
  mockStockMap.set(
    'TMGH.EGX',
    makeMockStock({
      symbol: 'TMGH.EGX',
      name: 'Talaat Moustafa Group Holding',
      sector: 'Real Estate',
      close: 68.0,
      open: 71.0,
      high: 71.5,
      low: 67.5,
      volume: 1200000,
      dollarVolume: 81600000,
      change: -3.0,
      changePercent: -4.22,
      date: '2026-12-03',
    }),
  );

  const { scoredCalls, channels } = scoreAnalystCalls(INITIAL_ANALYST_CALLS, mockStockMap);

  assert.ok(scoredCalls.length > 0);
  const comiCall = scoredCalls.find((c) => c.symbol === 'COMI.EGX');
  assert.ok(comiCall);
  assert.equal(comiCall.verdict, 'TARGET_1_HIT');
  assert.ok(comiCall.currentReturnPct > 0);
  assert.ok(comiCall.ladder.currentPositionPct >= 65);

  const tmghCall = scoredCalls.find((c) => c.symbol === 'TMGH.EGX');
  assert.ok(tmghCall);
  assert.equal(tmghCall.verdict, 'STOPPED_OUT');
  assert.equal(tmghCall.ladder.currentPositionPct, 0);

  // Channels leaderboard should have aggregated counts
  assert.ok(channels.length > 0);
  for (const ch of channels) {
    assert.ok(ch.channelName.length > 0);
    assert.ok(ch.winRatePct >= 0 && ch.winRatePct <= 100);
    assert.equal(ch.totalCalls, ch.wins + ch.losses + ch.activeCalls);
  }
});

test('Egx0FeedManager: fallback payload provides valid breadth, indices, gold and FX', async () => {
  const { Egx0FeedManager } = await import('./egx0FeedManager.ts');
  const mgr = new Egx0FeedManager();
  // Call getFeed() which will fetch or return verified fallback if offline
  const feed = await mgr.getFeed();
  assert.ok(feed);
  assert.ok(feed.breadth.tradedStocks > 0);
  assert.equal(
    feed.breadth.tradedStocks,
    feed.breadth.advancers + feed.breadth.decliners + feed.breadth.unchanged,
  );
  assert.ok(feed.fxAndGold.usdEgp > 40);
  assert.ok(feed.fxAndGold.gold21kEgp > 4000);
  assert.ok(feed.indices.length >= 4);
  const egx30 = feed.indices.find((i) => i.name === 'EGX30');
  assert.ok(egx30);
  assert.ok(egx30.close > 30000);
});

test('DataCedarLiveAdapter: normalizes symbols and validates configuration', async () => {
  const { DataCedarLiveAdapter, DEFAULT_DATACEDAR_KEY, resolveDataCedarKey } = await import(
    './apiEngine/adapters/datacedarAdapter.ts'
  );
  const prev = process.env.DATACEDAR_KEY;
  try {
    process.env.DATACEDAR_KEY = 'MY_DATACEDAR_KEY_PLACEHOLDER';
    assert.equal(resolveDataCedarKey(), DEFAULT_DATACEDAR_KEY);

    process.env.DATACEDAR_KEY = 'dc_1234567890abcdef1234567890abcdef';
    assert.equal(resolveDataCedarKey(), 'dc_1234567890abcdef1234567890abcdef');

    delete process.env.DATACEDAR_KEY;
    const adapter = new DataCedarLiveAdapter();
    assert.equal(adapter.isConfigured(), true);
    assert.equal(adapter.getApiKey(), DEFAULT_DATACEDAR_KEY);
    assert.equal(adapter.supports('QUOTE'), true);
    assert.equal(adapter.supports('HISTORICAL_BARS'), true);
  } finally {
    if (prev === undefined) delete process.env.DATACEDAR_KEY;
    else process.env.DATACEDAR_KEY = prev;
  }
});

test('ProviderManager: fetchWithCacheAndDedupe skips caching null when emptyTtlMs is 0', async () => {
  const { ProviderManager } = await import('./providerManager.ts');
  const pm = new ProviderManager();
  let calls = 0;

  const first = await pm.fetchWithCacheAndDedupe<string[] | null>(
    'datacedar-v3',
    'test:empty:ttl',
    60_000,
    async () => {
      calls++;
      return calls === 1 ? null : ['BAR1', 'BAR2'];
    },
    { emptyTtlMs: 0 },
  );
  assert.equal(first.data, null);
  assert.equal(first.fromCache, false);

  const second = await pm.fetchWithCacheAndDedupe<string[] | null>(
    'datacedar-v3',
    'test:empty:ttl',
    60_000,
    async () => {
      calls++;
      return ['BAR1', 'BAR2'];
    },
    { emptyTtlMs: 0 },
  );
  assert.deepEqual(second.data, ['BAR1', 'BAR2']);
  assert.equal(second.fromCache, false);
  assert.equal(calls, 2);

  const third = await pm.fetchWithCacheAndDedupe<string[] | null>(
    'datacedar-v3',
    'test:empty:ttl',
    60_000,
    async () => {
      calls++;
      return null;
    },
    { emptyTtlMs: 0 },
  );
  assert.equal(third.fromCache, true);
  assert.equal(calls, 2);
});


