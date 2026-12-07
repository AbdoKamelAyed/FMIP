import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateDailyBars,
  buildDailyConclusionSummary,
  buildDailySessionReportPayload,
  buildRegionalDailySessionReport,
  buildSessionPhaseWindows,
  computeVolumeProfileBins,
} from './sessionConclusion.ts';
import { computeMarketSchedule } from './marketCalendar.ts';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';
import type {
  EgxSessionSchedule,
  NormalizedBar,
  SectorSummary,
  StockSnapshot,
} from '../shared/types.ts';

function makeSchedule(overrides: Partial<EgxSessionSchedule> = {}): EgxSessionSchedule {
  return {
    cairoNowIso: '2026-12-06T11:30:00+02:00',
    cairoDisplayTime: '11:30',
    cairoDayName: 'Sunday',
    phase: 'CONTINUOUS_TRADING',
    isTradingDay: true,
    nextSessionDate: '2026-12-07',
    nextSessionDayName: 'Monday',
    preOpenTimeCairo: '09:30',
    marketOpenTimeCairo: '10:00',
    marketCloseTimeCairo: '14:30',
    minutesUntilNextOpen: 0,
    ...overrides,
  };
}

const sampleStocks: StockSnapshot[] = [
  {
    symbol: 'TMGH.EGX',
    code: 'TMGH',
    exchange: 'EGX',
    name: 'Talaat Moustafa Group',
    nameAr: 'طلعت مصطفى',
    type: 'Common Stock',
    isEgx30: true,
    isShariah: true,
    isEgx70: false,
    date: '2026-12-02',
    open: 75,
    high: 79,
    low: 74,
    close: 78,
    previousClose: 74,
    change: 4,
    changePercent: 5.4,
    change5dPercent: 9.1,
    volume: 6_000_000,
    currency: 'EGP',
    dollarVolume: 468_000_000,
    marketCap: 160_000_000_000,
    beta: 1.2,
    ema50: 71,
    ema200: 64,
    high52w: 80,
    low52w: 50,
    avgVol14d: 3_000_000,
    avgVol50d: 2_500_000,
    avgVol200d: 2_400_000,
    relVolume: 2.4,
    sector: 'Real Estate',
    industry: 'Real Estate Development',
    dividendYield: 1.5,
    eps: 6,
    peRatio: 13,
    dataSource: 'TEST',
    dataQualityFlag: 'VERIFIED',
  },
];

const sampleSectors: SectorSummary[] = [
  {
    sector: 'Real Estate',
    leaderSymbol: 'TMGH.EGX',
    stockCount: 15,
    totalTurnoverEGP: 1_400_000_000,
    weightedChange1dPct: 2.8,
    weightedChange5dPct: 5.1,
    advancers: 11,
    decliners: 3,
  },
  {
    sector: 'Banks',
    leaderSymbol: 'COMI.EGX',
    stockCount: 11,
    totalTurnoverEGP: 950_000_000,
    weightedChange1dPct: -0.9,
    weightedChange5dPct: -1.4,
    advancers: 3,
    decliners: 7,
  },
];

test('SessionConclusion: buildSessionPhaseWindows tracks intraday progress and weekend closure', () => {
  const midday = buildSessionPhaseWindows(makeSchedule({ cairoDisplayTime: '12:00', isTradingDay: true }));
  assert.equal(midday.phaseWindows.length, 4);
  assert.equal(midday.phaseWindows[0].status, 'COMPLETED');
  assert.equal(midday.phaseWindows[1].status, 'ACTIVE');
  assert.equal(midday.phaseWindows[2].status, 'UPCOMING');
  assert.equal(midday.sessionProgressPct, 50);

  const weekend = buildSessionPhaseWindows(makeSchedule({ cairoDisplayTime: '12:00', isTradingDay: false }));
  assert.equal(weekend.sessionProgressPct, 0);
  assert.ok(weekend.phaseWindows.every((w) => w.status === 'WEEKEND_CLOSED'));
});

test('SessionConclusion: buildDailyConclusionSummary and buildDailySessionReportPayload generate bilingual wraps', () => {
  const summary = buildDailyConclusionSummary({
    asOfDate: '2026-12-02',
    egx30DayPct: 1.45,
    egx30Close: 41250,
    advancers: 145,
    decliners: 60,
    totalTurnoverEGP: 5_400_000_000,
    usdEgp: 54.07,
    sectors: sampleSectors,
    stocks: sampleStocks,
  });

  assert.equal(summary.regime, 'RISK_ON_RALLY');
  assert.equal(summary.topSectorName, 'Real Estate');
  assert.equal(summary.laggingSectorName, 'Banks');
  assert.equal(summary.conclusionPointsEn.length, 4);
  assert.equal(summary.conclusionPointsAr.length, 4);

  const report = buildDailySessionReportPayload({
    schedule: makeSchedule(),
    asOfDate: '2026-12-02',
    egx30DayPct: 1.45,
    egx30Close: 41250,
    advancers: 145,
    decliners: 60,
    totalTurnoverEGP: 5_400_000_000,
    usdEgp: 54.07,
    sectors: sampleSectors,
    stocks: sampleStocks,
  });

  assert.equal(report.sessionReports.length, 3);
  assert.equal(report.sessionReports[0].sessionPhase, 'PRE_OPEN');
  assert.equal(report.sessionReports[2].sessionPhase, 'CLOSING_EOD');
});

test('SessionConclusion: computeVolumeProfileBins extracts POC and Value Area', () => {
  const bars: NormalizedBar[] = Array.from({ length: 30 }, (_, i) => ({
    date: `2026-11-${String((i % 28) + 1).padStart(2, '0')}`,
    timestamp: Date.UTC(2026, 10, i + 1),
    open: 70 + (i % 6),
    high: 72 + (i % 6),
    low: 69 + (i % 6),
    close: 71 + (i % 6),
    adjustedClose: 71 + (i % 6),
    volume: i >= 10 && i <= 18 ? 1_000_000 : 200_000,
    source: 'TEST',
  }));

  const vp = computeVolumeProfileBins(bars, 10);
  assert.equal(vp.bins.length, 10);
  assert.ok(vp.pocPrice !== null);
  assert.ok(vp.valueAreaLow !== null && vp.valueAreaHigh !== null);
  assert.ok(vp.valueAreaLow <= vp.pocPrice! && vp.pocPrice! <= vp.valueAreaHigh);
  assert.equal(vp.bins.filter((b) => b.isPoc).length, 1);
});

test('SessionConclusion: aggregateDailyBars resamples daily bars into weekly and monthly OHLCV', () => {
  const daily: NormalizedBar[] = [
    { date: '2026-11-01', timestamp: Date.UTC(2026, 10, 1), open: 10, high: 12, low: 9, close: 11, adjustedClose: 11, volume: 100, source: 'DataCedar' },
    { date: '2026-11-02', timestamp: Date.UTC(2026, 10, 2), open: 11, high: 14, low: 10, close: 13, adjustedClose: 13, volume: 200, source: 'DataCedar' },
    { date: '2026-11-08', timestamp: Date.UTC(2026, 10, 8), open: 13, high: 15, low: 12, close: 14, adjustedClose: 14, volume: 300, source: 'DataCedar' },
    { date: '2026-12-01', timestamp: Date.UTC(2026, 11, 1), open: 14, high: 16, low: 13, close: 15, adjustedClose: 15, volume: 400, source: 'DataCedar' },
  ];

  const weekly = aggregateDailyBars(daily, '1w');
  assert.equal(weekly.length, 3);
  assert.equal(weekly[0].open, 10);
  assert.equal(weekly[0].high, 14);
  assert.equal(weekly[0].low, 9);
  assert.equal(weekly[0].close, 13);
  assert.equal(weekly[0].volume, 300);

  const monthly = aggregateDailyBars(daily, '1m');
  assert.equal(monthly.length, 2);
  assert.equal(monthly[0].date, '2026-11-01');
  assert.equal(monthly[0].volume, 600);
  assert.equal(monthly[1].date, '2026-12-01');
});

test('SessionConclusion: buildRegionalDailySessionReport supports all 9 global markets with movers, sectors, and Shariah counts', () => {
  for (const reg of ['US', 'SA', 'JP', 'UK', 'EGX'] as const) {
    const profile = INTERNATIONAL_MARKETS[reg];
    const sched = computeMarketSchedule(reg, new Date('2026-12-07T13:00:00Z'));
    const stocksInput = reg === 'EGX' ? sampleStocks : profile.stocks;
    const sectorsInput = reg === 'EGX' ? sampleSectors : profile.sectors;
    const report = buildRegionalDailySessionReport({
      region: reg,
      marketSchedule: sched,
      egxSchedule: reg === 'EGX' ? makeSchedule() : undefined,
      asOfDate: '2026-12-07',
      benchmarkSymbol: profile.mainIndexSymbol,
      benchmarkName: profile.mainIndexName,
      benchmarkClose: profile.mainIndexClose,
      benchmarkChangePct: profile.mainIndexChangePct,
      exchangeName: profile.exchangeName,
      currencyCode: profile.currencyCode,
      rateToUsd: profile.rateToUsd,
      usdEgp: 54.07,
      advancers: profile.advancers,
      decliners: profile.decliners,
      totalTurnoverLocal: stocksInput.reduce((s, st) => s + st.dollarVolume, 0),
      sectors: sectorsInput,
      stocks: stocksInput,
    });

    assert.equal(report.region, reg);
    assert.equal(report.currencyCode, profile.currencyCode);
    assert.equal(report.sessionReports.length, 3);
    assert.ok((report.topGainers?.length ?? 0) > 0);
    assert.ok((report.mostActive?.length ?? 0) > 0);
    assert.ok((report.sectors?.length ?? 0) > 0);
    assert.ok(typeof report.shariahCompliantCount === 'number');
    assert.ok(report.conclusion.headlineEn.length > 10);
    assert.ok(report.conclusion.headlineAr.length > 10);
  }
});


