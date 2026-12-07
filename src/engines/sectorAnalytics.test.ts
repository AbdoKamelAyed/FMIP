import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGlobalSectorMatrix,
  computeLiveSectorsFromStocks,
} from './sectorAnalytics.ts';
import type { StockSnapshot } from '../shared/types.ts';

function makeStock(overrides: Partial<StockSnapshot>): StockSnapshot {
  return {
    symbol: 'TEST.EGX',
    code: 'TEST',
    exchange: 'EGX',
    name: 'Test Corp',
    nameAr: 'تيست',
    type: 'Common Stock',
    isEgx30: false,
    isShariah: true,
    isEgx70: false,
    date: '2026-12-07',
    open: 10,
    high: 11,
    low: 9.5,
    close: 10,
    previousClose: 10,
    change: 0,
    changePercent: 0,
    change5dPercent: 0,
    volume: 1000,
    currency: 'EGP',
    dollarVolume: 10_000,
    marketCap: 1_000_000,
    beta: 1,
    ema50: 10,
    ema200: 10,
    high52w: 12,
    low52w: 8,
    avgVol14d: 1000,
    avgVol50d: 1000,
    avgVol200d: 1000,
    relVolume: 1,
    sector: 'Banks',
    industry: 'Banking',
    dividendYield: 2,
    eps: 1,
    peRatio: 10,
    dataSource: 'TEST',
    dataQualityFlag: 'VERIFIED',
    ...overrides,
  };
}

test('computeLiveSectorsFromStocks recalculates weighted 1D%, turnover, adv/dec, and applies live ticks', () => {
  const stocks: StockSnapshot[] = [
    makeStock({ symbol: 'COMI.EGX', code: 'COMI', sector: 'Banks', changePercent: 2, change5dPercent: 4, dollarVolume: 300_000 }),
    makeStock({ symbol: 'ADIB.EGX', code: 'ADIB', sector: 'Banks', changePercent: -1, change5dPercent: 1, dollarVolume: 100_000 }),
    makeStock({ symbol: 'TMGH.EGX', code: 'TMGH', sector: 'Real Estate', changePercent: 3.5, change5dPercent: 6, dollarVolume: 500_000 }),
  ];

  const base = computeLiveSectorsFromStocks({ stocks });
  assert.equal(base.length, 2);
  assert.equal(base[0].sector, 'Real Estate');
  assert.equal(base[0].leaderSymbol, 'TMGH.EGX');
  assert.equal(base[1].sector, 'Banks');
  assert.equal(base[1].leaderSymbol, 'COMI.EGX');
  assert.equal(base[1].advancers, 1);
  assert.equal(base[1].decliners, 1);
  // Weighted 1D% for Banks = (2*300k + (-1)*100k)/400k = 1.25%
  assert.equal(base[1].weightedChange1dPct, 1.25);

  // Live tick flips ADIB positive and increases turnover
  const ticked = computeLiveSectorsFromStocks({
    stocks,
    liveEquities: {
      'ADIB.EGX': { close: 44, changePercent: 4.0, volume: 200_000, dollarVolume: 300_000 },
    },
    applyLiveTicks: true,
  });
  const banksTicked = ticked.find((s) => s.sector === 'Banks')!;
  assert.equal(banksTicked.advancers, 2);
  assert.equal(banksTicked.decliners, 0);
  // Weighted 1D% = (2*300k + 4*300k)/600k = 3.0%
  assert.equal(banksTicked.weightedChange1dPct, 3);
});

test('buildGlobalSectorMatrix covers all 9 markets with valid leaders', () => {
  const egxSample: StockSnapshot[] = [
    makeStock({ symbol: 'COMI.EGX', code: 'COMI', sector: 'Banks', changePercent: 2.1, dollarVolume: 400_000 }),
    makeStock({ symbol: 'TMGH.EGX', code: 'TMGH', sector: 'Real Estate', changePercent: 3.4, dollarVolume: 500_000 }),
  ];
  const matrix = buildGlobalSectorMatrix({ EGX: egxSample });
  const regions = new Set(matrix.map((r) => r.region));
  assert.equal(regions.size, 9);
  assert.ok(matrix.every((r) => Boolean(r.sector) && Boolean(r.leaderSymbol)));
});
