import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEQUENCE_PRESETS,
  buildBinned2DHeatmap,
  buildCustomVizEChartOption,
  buildScatterRelationWithRegression,
  buildSectorTreemapData,
} from './customVizEngine.ts';
import type { SectorSummary, StockSnapshot } from '../shared/types.ts';

function makeStock(overrides: Partial<StockSnapshot>): StockSnapshot {
  return {
    symbol: 'TEST.EGX',
    code: 'TEST',
    exchange: 'EGX',
    name: 'Test Co',
    nameAr: 'تيست',
    type: 'Common Stock',
    isEgx30: true,
    isShariah: true,
    isEgx70: false,
    date: '2026-12-02',
    open: 10,
    high: 11,
    low: 9,
    close: 10.5,
    previousClose: 10,
    change: 0.5,
    changePercent: 5,
    change5dPercent: 8,
    volume: 1_000_000,
    currency: 'EGP',
    dollarVolume: 10_500_000,
    marketCap: 500_000_000,
    beta: 1.1,
    ema50: 10,
    ema200: 9.5,
    high52w: 12,
    low52w: 8,
    avgVol14d: 900_000,
    avgVol50d: 800_000,
    avgVol200d: 750_000,
    relVolume: 1.25,
    sector: 'Banks',
    industry: 'Regional Banks',
    dividendYield: 4.5,
    eps: 2.0,
    peRatio: 5.25,
    dataSource: 'Archive',
    dataQualityFlag: 'VERIFIED',
    ...overrides,
  };
}

const sampleStocks: StockSnapshot[] = [
  makeStock({ symbol: 'COMI.EGX', code: 'COMI', sector: 'Banks', dollarVolume: 120_000_000, changePercent: 2.5, change5dPercent: 4.0, beta: 0.9, relVolume: 1.4 }),
  makeStock({ symbol: 'HDBK.EGX', code: 'HDBK', sector: 'Banks', dollarVolume: 40_000_000, changePercent: -1.5, change5dPercent: -2.0, beta: 1.1, relVolume: 0.8 }),
  makeStock({ symbol: 'TMGH.EGX', code: 'TMGH', sector: 'Real Estate', dollarVolume: 200_000_000, changePercent: 4.2, change5dPercent: 9.5, beta: 1.4, relVolume: 2.1 }),
  makeStock({ symbol: 'PHDC.EGX', code: 'PHDC', sector: 'Real Estate', dollarVolume: 80_000_000, changePercent: 1.1, change5dPercent: 3.0, beta: 1.2, relVolume: 1.3 }),
  makeStock({ symbol: 'ABUK.EGX', code: 'ABUK', sector: 'Basic Resources & Fertilizers', dollarVolume: 150_000_000, changePercent: -2.2, change5dPercent: -5.1, beta: 0.7, relVolume: 1.8 }),
  makeStock({ symbol: 'MFPC.EGX', code: 'MFPC', sector: 'Basic Resources & Fertilizers', dollarVolume: 190_000_000, changePercent: 3.8, change5dPercent: 6.2, beta: 1.3, relVolume: 3.2 }),
];

const sampleSectors: SectorSummary[] = [
  { sector: 'Real Estate', leaderSymbol: 'TMGH.EGX', stockCount: 2, totalTurnoverEGP: 280_000_000, weightedChange1dPct: 3.31, weightedChange5dPct: 7.64, advancers: 2, decliners: 0 },
  { sector: 'Basic Resources & Fertilizers', leaderSymbol: 'MFPC.EGX', stockCount: 2, totalTurnoverEGP: 340_000_000, weightedChange1dPct: 1.15, weightedChange5dPct: 1.21, advancers: 1, decliners: 1 },
  { sector: 'Banks', leaderSymbol: 'COMI.EGX', stockCount: 2, totalTurnoverEGP: 160_000_000, weightedChange1dPct: 1.5, weightedChange5dPct: 2.5, advancers: 1, decliners: 1 },
];

test('CustomVizEngine: buildSectorTreemapData groups stocks by sector sorted by turnover', () => {
  const tree = buildSectorTreemapData(sampleStocks, 'changePercent', 'dollarVolume', 'DIVERGING_EMERALD_ROSE');
  assert.equal(tree.length, 3);
  assert.equal(tree[0].name, 'Basic Resources & Fertilizers');
  assert.equal(tree[0].children.length, 2);
  assert.equal(tree[0].value, 340_000_000);
});

test('CustomVizEngine: buildBinned2DHeatmap creates non-empty quantile bins with valid counts', () => {
  const binned = buildBinned2DHeatmap(sampleStocks, 'pos52w', 'relVolume', 'changePercent', 3);
  assert.equal(binned.xLabels.length, 3);
  assert.equal(binned.yLabels.length, 3);
  assert.equal(binned.cells.length, 9);
  const totalCount = binned.cells.reduce((acc, c) => acc + c[3], 0);
  assert.equal(totalCount, sampleStocks.length);
});

test('CustomVizEngine: buildScatterRelationWithRegression computes valid OLS line and Pearson r', () => {
  const rel = buildScatterRelationWithRegression(sampleStocks, 'pos52w', 'change5dPercent', 'dollarVolume', 'changePercent');
  assert.equal(rel.points.length, 6);
  assert.equal(rel.linePoints.length, 2);
  assert.ok(Number.isFinite(rel.rSquared) && rel.rSquared >= 0 && rel.rSquared <= 1);
  assert.ok(Number.isFinite(rel.pearsonR) && rel.pearsonR >= -1 && rel.pearsonR <= 1);
});

test('CustomVizEngine: every preset in SEQUENCE_PRESETS builds a valid ECharts option without NaN or errors', () => {
  assert.ok(SEQUENCE_PRESETS.length >= 16);
  for (const preset of SEQUENCE_PRESETS) {
    const out = buildCustomVizEChartOption(preset, sampleStocks, sampleSectors, 'EGP', 54.07);
    assert.ok(out.option && typeof out.option === 'object', `Preset ${preset.id} must return an option object`);
    assert.ok(out.statsSummary.length > 0, `Preset ${preset.id} must include summary metrics`);
  }

  const sectorOnlyPreset = SEQUENCE_PRESETS.find((p) => p.kind === 'SECTOR_ONLY_HEATMAP');
  assert.ok(sectorOnlyPreset, 'SECTOR_ONLY_HEATMAP preset must exist');
  const out = buildCustomVizEChartOption(sectorOnlyPreset, sampleStocks, sampleSectors, 'EGP', 54.07);
  const series = (out.option as { series?: Array<{ data?: Array<Record<string, unknown>> }> }).series;
  assert.ok(series && series[0]?.data && series[0].data.length === sampleSectors.length);
  for (const node of series[0].data) {
    assert.equal(node.children, undefined, 'SECTOR_ONLY_HEATMAP leaf nodes must not nest constituent stocks');
    assert.ok(typeof node.name === 'string' && node.name.length > 0);
  }
});

test('FundamentalEnrichment: merges TradingView ratios, derives P/E from EPS, and backfills EGX calendar yield', async () => {
  const { enrichStocksWithFundamentals } = await import('./fundamentalEnrichment.ts');

  const rawStocks = [
    makeStock({ symbol: 'COMI.EGX', code: 'COMI', close: 126, peRatio: null, eps: null, dividendYield: null }),
    makeStock({ symbol: 'ABUK.EGX', code: 'ABUK', close: 69, peRatio: null, eps: null, dividendYield: null }),
    makeStock({ symbol: 'ORAS.EGX', code: 'ORAS', close: 790, peRatio: null, eps: null, dividendYield: null }),
  ];

  const tvRows = [
    {
      symbol: 'COMI.EGX',
      code: 'COMI',
      description: 'CIB',
      close: 126,
      changePercent: 0.5,
      changeAbs: 0.6,
      volume: 1_000_000,
      turnover: 126_000_000,
      open: 125,
      high: 127,
      low: 124,
      logoid: 'commercial-intl-bank',
      sector: 'Banks',
      industry: 'Major Banks',
      marketCap: 428_000_000_000,
      peRatio: 6.38,
      eps: 20.115,
      dividendYield: 4.77,
      perfWeek: 1.2,
      perfMonth: 3.1,
      perfYtd: 25.0,
    },
    {
      symbol: 'ABUK.EGX',
      code: 'ABUK',
      description: 'Abu Qir',
      close: 69,
      changePercent: 0,
      changeAbs: 0,
      volume: 500_000,
      turnover: 34_500_000,
      open: 69,
      high: 70,
      low: 68,
      logoid: 'abu-qir',
      sector: 'Basic Resources & Fertilizers',
      industry: 'Chemicals',
      marketCap: 89_000_000_000,
      peRatio: null,
      eps: 11.5,
      dividendYield: 0,
      perfWeek: 0,
      perfMonth: 0,
      perfYtd: 0,
    },
  ];

  const divCalendar = [
    {
      code: 'ABUK',
      symbol: 'ABUK.EGX',
      name: 'Abu Qir',
      nameAr: 'ابوقير',
      sector: 'Basic Resources & Fertilizers',
      exDate: '2026-10-15',
      dividend: 6,
      currency: 'EGP',
      paymentDate: '2026-10-20',
      closePrice: 69,
      priceCurrency: 'EGP',
      yieldPct: 8.7,
    },
    {
      code: 'ORAS',
      symbol: 'ORAS.EGX',
      name: 'Orascom',
      nameAr: 'اوراسكوم',
      sector: 'Engineering',
      exDate: '2026-08-01',
      dividend: 15.8,
      currency: 'EGP',
      paymentDate: '2026-08-10',
      closePrice: 790,
      priceCurrency: 'EGP',
      yieldPct: null,
    },
  ];

  const enriched = enrichStocksWithFundamentals(rawStocks, tvRows, divCalendar);
  assert.equal(enriched[0].peRatio, 6.38);
  assert.equal(enriched[0].dividendYield, 4.77);
  assert.equal(enriched[0].logoid, 'commercial-intl-bank');

  // ABUK: derived P/E = 69 / 11.5 = 6.00, calendar yield backfill = 8.70
  assert.equal(enriched[1].peRatio, 6);
  assert.equal(enriched[1].dividendYield, 8.7);

  // ORAS: computed calendar yield = 15.8 / 790 * 100 = 2.00
  assert.equal(enriched[2].dividendYield, 2);

  const peYieldPreset = SEQUENCE_PRESETS.find((p) => p.id === 'seq-relation-pe-yield');
  assert.ok(peYieldPreset);
  const opt = buildCustomVizEChartOption(peYieldPreset, enriched, sampleSectors, 'EGP', 54.07);
  assert.ok(opt.statsSummary.length > 0);
});

test('FundamentalEnrichment: backfills P/E and dividend yield from Yahoo Finance .CA records when TV omits them', async () => {
  const { enrichStocksWithFundamentals } = await import('./fundamentalEnrichment.ts');

  const rawStocks = [
    makeStock({ symbol: 'CCAP.EGX', code: 'CCAP', close: 4.2, peRatio: null, eps: null, dividendYield: null }),
    makeStock({ symbol: 'EMFD.EGX', code: 'EMFD', close: 8.95, peRatio: null, eps: null, dividendYield: null }),
  ];

  const yahooByCode = {
    CCAP: {
      peRatio: 5.1,
      eps: 0.84,
      dividendRate: null,
      dividendYieldPct: 0,
      marketCap: 7_500_000_000,
    },
    EMFD: {
      peRatio: 5.0,
      eps: 1.79,
      dividendRate: 0.358,
      dividendYieldPct: 4.0,
      marketCap: 40_000_000_000,
    },
  };

  const enriched = enrichStocksWithFundamentals(rawStocks, [], [], yahooByCode);
  // CCAP: 4.2 / 0.84 = 5.00x, dividendYield 0
  assert.equal(enriched[0].peRatio, 5);
  assert.equal(enriched[0].eps, 0.84);
  assert.equal(enriched[0].dividendYield, 0);
  assert.match(enriched[0].dataSource, /Yahoo Finance/);

  // EMFD: 8.95 / 1.79 = 5.00x, dividendRate 0.358 / 8.95 * 100 = 4.00%
  assert.equal(enriched[1].peRatio, 5);
  assert.equal(enriched[1].dividendYield, 4);
});


