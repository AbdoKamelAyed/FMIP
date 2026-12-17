import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMarketHeatmapTiles,
  duplicateWorkspace,
  enrichIntelligenceEvents,
  evaluatePriceAlerts,
  getDefaultWorkspaces,
  mergeRelatedNewsCoverage,
  movePanelInWorkspace,
  pushRecentSymbol,
  togglePanelInWorkspace,
  type PriceAlertRule,
} from './workstationEngine.ts';
import type { DetectedEvent, NewsArticle, StockSnapshot } from '../shared/types.ts';

function makeStock(overrides: Partial<StockSnapshot>): StockSnapshot {
  return {
    symbol: 'TEST.EGX',
    code: 'TEST',
    exchange: 'EGX',
    name: 'Test Corp',
    nameAr: 'شركة اختبار',
    type: 'Common Stock',
    isEgx30: true,
    isShariah: true,
    isEgx70: false,
    date: '2026-12-17',
    open: 100,
    high: 105,
    low: 98,
    close: 102,
    previousClose: 100,
    change: 2,
    changePercent: 2.0,
    change5dPercent: 4.5,
    volume: 500000,
    currency: 'EGP',
    dollarVolume: 51000000,
    marketCap: 20000000000,
    beta: 1.1,
    ema50: 98,
    ema200: 90,
    high52w: 110,
    low52w: 75,
    avgVol14d: 300000,
    avgVol50d: 250000,
    avgVol200d: 220000,
    relVolume: 2.0,
    sector: 'Banking & Financial Services',
    industry: 'Banks',
    dividendYield: 4.5,
    eps: 15,
    peRatio: 6.8,
    dataSource: 'TradingView',
    dataQualityFlag: 'VERIFIED',
    ...overrides,
  };
}

test('workspace presets cover all 9 institutional workstation templates and panel controls preserve non-empty state', () => {
  const presets = getDefaultWorkspaces();
  assert.equal(presets.length, 9);
  const gm = presets[0];
  assert.equal(gm.id, 'global-markets');

  const moved = movePanelInWorkspace(gm, gm.panels[1], 'UP');
  assert.equal(moved.panels[0], gm.panels[1]);

  const toggledOff = togglePanelInWorkspace(gm, 'MARKET_MECHANICS');
  assert.equal(toggledOff.panels.includes('MARKET_MECHANICS'), false);

  const singlePanel = { ...gm, panels: ['KPI_STRIP' as const] };
  const cannotEmpty = togglePanelInWorkspace(singlePanel, 'KPI_STRIP');
  assert.equal(cannotEmpty.panels.length, 1);

  const copy = duplicateWorkspace(gm);
  assert.notEqual(copy.id, gm.id);
  assert.equal(copy.isPreset, false);
  assert.deepEqual(copy.panels, gm.panels);
});

test('pushRecentSymbol deduplicates and maintains bounded MRU ordering', () => {
  let list: string[] = [];
  list = pushRecentSymbol(list, 'COMI.EGX', 3);
  list = pushRecentSymbol(list, 'AAPL.US', 3);
  list = pushRecentSymbol(list, '2222.SR', 3);
  list = pushRecentSymbol(list, 'COMI.EGX', 3);
  assert.deepEqual(list, ['COMI.EGX', '2222.SR', 'AAPL.US']);

  list = pushRecentSymbol(list, 'NVDA.US', 3);
  assert.deepEqual(list, ['NVDA.US', 'COMI.EGX', '2222.SR']);
});

test('buildMarketHeatmapTiles sorts by capitalization weight and assigns color buckets cleanly', () => {
  const stocks = [
    makeStock({ symbol: 'COMI.EGX', code: 'COMI', marketCap: 90e9, changePercent: 3.1 }),
    makeStock({ symbol: 'TMGH.EGX', code: 'TMGH', marketCap: 45e9, changePercent: -2.9 }),
    makeStock({ symbol: 'EAST.EGX', code: 'EAST', marketCap: 15e9, changePercent: 0.0 }),
  ];
  const tiles = buildMarketHeatmapTiles(stocks);
  assert.equal(tiles.length, 3);
  assert.equal(tiles[0].symbol, 'COMI.EGX');
  assert.equal(tiles[0].bucket, 'STRONG_UP');
  assert.equal(tiles[1].bucket, 'STRONG_DOWN');
  assert.equal(tiles[2].bucket, 'FLAT');
  assert.equal(Math.round(tiles.reduce((s, t) => s + t.weightSharePct, 0)), 100);
});

test('evaluatePriceAlerts triggers matching price and percentage thresholds once', () => {
  const rules: PriceAlertRule[] = [
    {
      id: 'a1',
      symbol: 'COMI.EGX',
      condition: 'ABOVE',
      threshold: 100,
      currency: 'EGP',
      active: true,
      createdAt: '2026-12-17T08:00:00Z',
    },
    {
      id: 'a2',
      symbol: 'COMI.EGX',
      condition: 'BELOW',
      threshold: 80,
      currency: 'EGP',
      active: true,
      createdAt: '2026-12-17T08:00:00Z',
    },
  ];
  const stocks = [makeStock({ symbol: 'COMI.EGX', close: 104 })];
  const res = evaluatePriceAlerts(rules, stocks, '2026-12-17T10:00:00Z');
  assert.equal(res.newlyTriggered.length, 1);
  assert.equal(res.newlyTriggered[0].id, 'a1');
  assert.equal(res.updatedRules[0].triggeredValue, 104);
  assert.equal(res.updatedRules[1].triggeredAt, undefined);
});

test('mergeRelatedNewsCoverage detects near-duplicate coverage without losing source attribution', () => {
  const articles: NewsArticle[] = [
    {
      id: 'n1',
      title: 'Central Bank of Egypt keeps overnight deposit rate steady at 20 percent',
      url: 'https://cbe.org.eg/release1',
      sourceDomain: 'cbe.org.eg',
      sourceCategory: 'government',
      publishedAt: '2026-12-17T10:00:00Z',
      language: 'en',
      tone: 1,
      sentimentLabel: 'POSITIVE',
      relatedSector: 'Macro & Monetary Policy',
      relatedSymbols: ['COMI.EGX'],
      dataSource: 'CBE Official',
    },
    {
      id: 'n2',
      title: 'Central Bank of Egypt keeps overnight deposit rate steady at 20 percent today',
      url: 'https://reuters.com/cbe-rate',
      sourceDomain: 'reuters.com',
      sourceCategory: 'global',
      publishedAt: '2026-12-17T10:05:00Z',
      language: 'en',
      tone: 0,
      sentimentLabel: 'NEUTRAL',
      relatedSector: 'Macro & Monetary Policy',
      relatedSymbols: ['HRHO.EGX'],
      dataSource: 'Reuters',
    },
  ];

  const merged = mergeRelatedNewsCoverage(articles, '2026-12-17T10:10:00Z');
  assert.equal(merged.length, 1);
  assert.equal(merged[0].duplicateCount, 2);
  assert.deepEqual(merged[0].relatedPublishers, ['cbe.org.eg', 'reuters.com']);
  assert.deepEqual(merged[0].relatedSymbols, ['COMI.EGX', 'HRHO.EGX']);
  assert.equal(merged[0].verificationStatus, 'REGULATORY_VERIFIED');
});

test('enrichIntelligenceEvents attaches classification, confidence, and linked news', () => {
  const events: DetectedEvent[] = [
    {
      id: 'ev1',
      symbol: 'COMI.EGX',
      name: 'CIB Egypt',
      eventType: 'VOLUME_SPIKE',
      severity: 'HIGH',
      metricValue: 3.4,
      metricLabel: '3.40x Avg Vol',
      date: '2026-12-17',
      description: 'Turnover surged 3.4x above 50-day mean.',
    },
  ];
  const news: NewsArticle[] = [
    {
      id: 'n1',
      title: 'COMI announces quarterly results',
      url: 'https://example.com/comi',
      sourceDomain: 'example.com',
      publishedAt: '2026-12-17T09:00:00Z',
      language: 'en',
      tone: 2,
      sentimentLabel: 'POSITIVE',
      relatedSector: 'Banking',
      relatedSymbols: ['COMI.EGX'],
      dataSource: 'EGX Wire',
    },
  ];
  const enriched = enrichIntelligenceEvents(events, news, 'EGX');
  assert.equal(enriched.length, 1);
  assert.equal(enriched[0].classification, 'VOLUME_ANOMALY');
  assert.equal(enriched[0].impactLevel, 'HIGH');
  assert.ok(enriched[0].confidencePct >= 70 && enriched[0].confidencePct <= 95);
  assert.equal(enriched[0].relatedNewsHeadline, 'COMI announces quarterly results');
});
