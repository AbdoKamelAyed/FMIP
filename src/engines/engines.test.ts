import test from 'node:test';
import assert from 'node:assert/strict';

import type { NormalizedBar, StockSnapshot, TransactionRecord } from '../shared/types.ts';
import {
  computeEMA,
  computeFullIndicators,
  computeMACD,
  computePriceStructure,
  computeRSI,
  computeSMA,
  transformToHeikinAshi,
  transformToPointAndFigure,
  transformToRenko,
  transformToThreeLineBreak,
} from './technicalAnalysis.ts';
import {
  computeACF,
  computeCorrelationMatrix,
  computeDescriptiveStats,
  computeLinearRegression,
  computePACF,
  computeQQPoints,
  computeStationarityDiagnostic,
  detectOutliers,
  pearsonCorrelation,
} from './statisticalAnalysis.ts';
import { fitGarch11Volatility, runForecastPipeline } from './forecastingEngine.ts';
import { analyzePortfolioAndRisk, computeMaxDrawdown } from './portfolioRisk.ts';
import { filterStocksByScanner } from './marketScanner.ts';
import { detectMarketEvents } from './eventDetection.ts';
import { loadLocalArchive, parseCsvRecords } from '../../server/dataLoader.ts';

function makeBars(count = 140): NormalizedBar[] {
  const bars: NormalizedBar[] = [];
  let price = 100;
  for (let i = 0; i < count; i++) {
    const wave = Math.sin(i * 0.18) * 1.4 + 0.12;
    const open = price;
    const close = Math.max(10, open + wave);
    const high = Math.max(open, close) + 1.2;
    const low = Math.min(open, close) - 1.1;
    price = close;
    const d = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    bars.push({
      date: d,
      timestamp: Date.parse(d),
      open,
      high,
      low,
      close,
      adjustedClose: close,
      volume: 100000 + i * 500,
      source: 'UNIT_TEST',
    });
  }
  return bars;
}

test('Technical Analysis: SMA, EMA, RSI, MACD, full indicators, and chart transforms', () => {
  const sma = computeSMA([10, 20, 30, 40, 50], 3);
  assert.deepEqual(sma, [null, null, 20, 30, 40]);

  const ema = computeEMA([10, 12, 14, 16, 18], 3);
  assert.equal(ema[2], 12);
  assert.ok((ema[4] ?? 0) > 15);

  const rising = Array.from({ length: 30 }, (_, i) => 50 + i);
  const rsi = computeRSI(rising, 14);
  assert.equal(rsi[29], 100);

  const bars = makeBars(140);
  const macd = computeMACD(bars.map((b) => b.close));
  assert.ok(macd.macd[139] !== null && macd.signal[139] !== null);

  const full = computeFullIndicators(bars);
  assert.equal(full.length, 140);
  assert.ok(full[139].atr14 !== null && (full[139].atr14 as number) > 0);
  assert.ok(full[139].bbUpper !== null && full[139].bbLower !== null);
  assert.ok((full[139].bbUpper as number) > (full[139].bbLower as number));
  assert.ok(full[139].supertrend !== null && full[139].supertrend !== undefined);
  assert.ok(full[139].supertrendDir === 1 || full[139].supertrendDir === -1);
  assert.ok(full[139].psar !== null && full[139].psar !== undefined);
  assert.ok(full[139].bbPctB !== null && full[139].bbPctB !== undefined);
  assert.ok(full[139].stochRsiK !== null && full[139].stochRsiK !== undefined);

  const levels = computePriceStructure(bars);
  assert.equal(levels.fibonacciRetracement.length, 7);
  assert.ok(levels.classicPivots.r1 > levels.classicPivots.s1);

  const ha = transformToHeikinAshi(bars);
  assert.equal(ha.length, bars.length);
  const renko = transformToRenko(bars, 2);
  assert.ok(renko.length > 0);
  const tlb = transformToThreeLineBreak(bars);
  assert.ok(tlb.length > 0);
  const pnf = transformToPointAndFigure(bars);
  assert.ok(pnf.length > 0);
});

test('Statistical Analysis: Descriptive stats, correlation, regression, ACF/PACF, stationarity, outliers', () => {
  const stats = computeDescriptiveStats([10, 20, 30, 40, 50]);
  assert.equal(stats.count, 5);
  assert.equal(stats.mean, 30);
  assert.equal(stats.median, 30);
  assert.ok(Math.abs(stats.stdDev - Math.sqrt(250)) < 1e-6);

  assert.ok(Math.abs(pearsonCorrelation([1, 2, 3, 4], [2, 4, 6, 8]) - 1) < 1e-9);
  assert.ok(Math.abs(pearsonCorrelation([1, 2, 3, 4], [8, 6, 4, 2]) + 1) < 1e-9);

  const cm = computeCorrelationMatrix({ A: [1, 2, 3, 4], B: [2, 4, 6, 8] });
  assert.equal(cm.matrix[0][1], 1);

  const reg = computeLinearRegression([1, 2, 3, 4, 5], [3, 5, 7, 9, 11]);
  assert.ok(Math.abs(reg.slope - 2) < 1e-9);
  assert.ok(Math.abs(reg.intercept - 1) < 1e-9);
  assert.ok(Math.abs(reg.rSquared - 1) < 1e-9);

  const stationary = Array.from({ length: 80 }, (_, i) => Math.sin(i * 0.9));
  const diag = computeStationarityDiagnostic(stationary);
  assert.equal(diag.isLikelyStationary, true);

  const acf = computeACF(stationary, 5);
  const pacf = computePACF(stationary, 5);
  assert.equal(acf.length, 5);
  assert.equal(pacf.length, 5);

  const outliers = detectOutliers([1, 1.1, 0.9, 1.05, 0.95, 1.0, 1.02, 0.98, 25], ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'spike'], 2.0);
  assert.equal(outliers.length, 1);
  assert.equal(outliers[0].date, 'spike');

  const qq = computeQQPoints([1, 2, 3, 4, 5]);
  assert.equal(qq.length, 5);
});

test('Forecasting Engine: Walk-forward validation, confidence cones, GARCH, and Monte Carlo', () => {
  const bars = makeBars(160);
  const closes = bars.map((b) => b.close);
  const res = runForecastPipeline(closes, 15, 'ENSEMBLE');

  assert.equal(res.points.length, 15);
  assert.equal(res.monteCarloPercentiles.length, 15);
  assert.ok(res.walkForward.sampleCount > 10);
  assert.ok(res.walkForward.mae >= 0);
  assert.ok(res.walkForward.rmse >= res.walkForward.mae - 1e-9);

  for (const pt of res.points) {
    assert.ok(pt.lower95 <= pt.lower80);
    assert.ok(pt.lower80 <= pt.pointForecast);
    assert.ok(pt.pointForecast <= pt.upper80);
    assert.ok(pt.upper80 <= pt.upper95);
  }

  const garch = fitGarch11Volatility([0.01, -0.02, 0.015, -0.005, 0.02, -0.01, 0.004, 0.012, -0.018, 0.007, 0.003]);
  assert.equal(garch.sigmaSeries.length, 11);
  assert.ok(garch.forecastVariance(5) > 0);
});

test('Portfolio & Risk Engine: Realized/unrealized P&L, drawdown, VaR, Sharpe, and Efficient Frontier', () => {
  const stocks = new Map<string, StockSnapshot>();
  stocks.set('COMI.EGX', {
    symbol: 'COMI.EGX',
    code: 'COMI',
    exchange: 'EGX',
    name: 'CIB',
    nameAr: 'التجاري الدولي',
    type: 'Common Stock',
    isEgx30: true,
    isShariah: false,
    isEgx70: false,
    date: '2026-12-02',
    open: 98,
    high: 102,
    low: 97,
    close: 100,
    previousClose: 98,
    change: 2,
    changePercent: 2.04,
    change5dPercent: 4.5,
    volume: 1500000,
    currency: 'EGP',
    dollarVolume: 150000000,
    marketCap: 300000000000,
    beta: 1.1,
    ema50: 95,
    ema200: 88,
    high52w: 110,
    low52w: 70,
    avgVol14d: 1000000,
    avgVol50d: 1000000,
    avgVol200d: 1000000,
    relVolume: 1.5,
    sector: 'Banks',
    industry: 'Banking',
    dividendYield: 2.5,
    eps: 12,
    peRatio: 8.3,
    dataSource: 'TEST',
    dataQualityFlag: 'VERIFIED',
  });

  const txs: TransactionRecord[] = [
    {
      id: 't1',
      portfolioId: 'p1',
      symbol: 'COMI.EGX',
      side: 'BUY',
      quantity: 100,
      price: 80,
      fees: 0,
      currency: 'EGP',
      executedAt: '2026-01-10',
      notes: 'Initial entry',
    },
    {
      id: 't2',
      portfolioId: 'p1',
      symbol: 'COMI.EGX',
      side: 'SELL',
      quantity: 40,
      price: 95,
      fees: 0,
      currency: 'EGP',
      executedAt: '2026-06-15',
      notes: 'Partial trim',
    },
    {
      id: 't3',
      portfolioId: 'p1',
      symbol: 'COMI.EGX',
      side: 'DIVIDEND',
      quantity: 60,
      price: 2,
      fees: 0,
      currency: 'EGP',
      executedAt: '2026-08-01',
      notes: 'Dividend',
    },
  ];

  const benchReturns = Array.from({ length: 120 }, (_, i) => (i % 3 === 0 ? -0.015 : 0.01));
  const summary = analyzePortfolioAndRisk(txs, stocks, 4000, benchReturns, 20);

  // Remaining: 60 shares @ cost 80 = 4800 costBasis; marketValue = 60 * 100 = 6000; unrealized = 1200
  // Realized from selling 40 @ 95 vs 80 = 600; Dividends = 120
  assert.equal(summary.totalEquityValue, 6000);
  assert.equal(summary.totalPortfolioValue, 10000);
  assert.equal(summary.totalUnrealizedPnl, 1200);
  assert.equal(summary.totalRealizedPnl, 600);
  assert.equal(summary.totalDividends, 120);
  assert.ok(summary.var95DailyPct >= 0);
  assert.ok(summary.cvar95DailyPct >= summary.var95DailyPct - 1e-9);
  assert.ok(summary.efficientFrontier.length > 10);

  const dd = computeMaxDrawdown([100, 120, 90, 110]);
  assert.equal(dd.maxDrawdownPct, 25);
});

test('Scanner & Event Detection: Filters and anomaly rules', () => {
  const sample: StockSnapshot[] = [
    {
      symbol: 'ABUK.EGX',
      code: 'ABUK',
      exchange: 'EGX',
      name: 'Abou Kir Fertilizers',
      nameAr: 'أبو قير',
      type: 'Common Stock',
      isEgx30: true,
      isShariah: false,
      isEgx70: false,
      date: '2026-12-02',
      open: 70,
      high: 84,
      low: 68,
      close: 78,
      previousClose: 70,
      change: 8,
      changePercent: 11.4,
      change5dPercent: 9.2,
      volume: 9000000,
      currency: 'EGP',
      dollarVolume: 700000000,
      marketCap: 0,
      beta: 1.2,
      ema50: 72,
      ema200: 68,
      high52w: 79,
      low52w: 44,
      avgVol14d: 2000000,
      avgVol50d: 1450000,
      avgVol200d: 1900000,
      relVolume: 6.2,
      sector: 'Basic Resources & Fertilizers',
      industry: 'Fertilizers',
      dividendYield: 4.5,
      eps: 9,
      peRatio: 8.6,
      dataSource: 'TEST',
      dataQualityFlag: 'VERIFIED',
    },
  ];

  const scanned = filterStocksByScanner(sample, {
    universe: 'EGX30',
    sector: 'ALL',
    minChangePct: 5,
    maxPe: 15,
    minRelVol: 3,
    aboveEma50: true,
    aboveEma200: true,
    minYieldPct: 2,
  });
  assert.equal(scanned.length, 1);

  const events = detectMarketEvents(sample);
  assert.ok(events.some((e) => e.eventType === 'VOLUME_SPIKE' && e.severity === 'HIGH'));
  assert.ok(events.some((e) => e.eventType === 'EXTREME_MOVE'));
  assert.ok(events.some((e) => e.eventType === 'BREAKOUT_52W_HIGH'));
});

test('CSV Loader: Handles quoted commas without column shifting', () => {
  const rows = parseCsvRecords(
    'symbol,name,date,close\nAALR.EGX,"General Company For Land Reclamation,Development & Reconstru",2026-12-02,228.8\n',
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'General Company For Land Reclamation,Development & Reconstru');
  assert.equal(rows[0].date, '2026-12-02');
  assert.equal(rows[0].close, '228.8');

  const archive = loadLocalArchive();
  assert.ok(archive.stocks.length > 200);
  assert.equal(archive.stocks[0].date, '2026-12-02');
});
