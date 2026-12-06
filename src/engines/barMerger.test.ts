import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateIntradayToDailyBars,
  getLatestTradingSessionDate,
  inferRegionFromSymbol,
  mergeHistoricalAndLiveBars,
  upsertLiveSessionBar,
} from './barMerger.ts';
import type { NormalizedBar } from '../shared/types.ts';

function makeBar(date: string, open: number, high: number, low: number, close: number, volume = 1000, source = 'Test'): NormalizedBar {
  const ts = Date.parse(date.includes('T') ? `${date}:00Z` : `${date}T00:00:00Z`);
  return {
    date,
    timestamp: ts,
    open,
    high,
    low,
    close,
    adjustedClose: close,
    volume,
    source,
  };
}

test('barMerger: inferRegionFromSymbol resolves regional suffixes and indices accurately', () => {
  assert.equal(inferRegionFromSymbol('COMI.EGX'), 'EGX');
  assert.equal(inferRegionFromSymbol('EGX30.INDX'), 'EGX');
  assert.equal(inferRegionFromSymbol('NVDA.US'), 'US');
  assert.equal(inferRegionFromSymbol('2222.SR'), 'SA');
  assert.equal(inferRegionFromSymbol('EMAAR.DFM'), 'UAE');
  assert.equal(inferRegionFromSymbol('0700.HK'), 'HK');
  assert.equal(inferRegionFromSymbol('7203.T'), 'JP');
});

test('barMerger: getLatestTradingSessionDate respects exchange Sun-Thu vs Mon-Fri calendars', () => {
  // Sunday 2026-12-06 at 13:45 UTC (15:45 Cairo EET — after today's EGX session close)
  const sunAfternoonUtc = new Date('2026-12-06T13:45:00Z');
  assert.equal(getLatestTradingSessionDate('EGX', sunAfternoonUtc), '2026-12-06');
  assert.equal(getLatestTradingSessionDate('SA', sunAfternoonUtc), '2026-12-06');
  // US was closed Sat/Sun -> latest completed session was Friday 2026-12-04
  assert.equal(getLatestTradingSessionDate('US', sunAfternoonUtc), '2026-12-04');

  // Sunday early morning 05:00 UTC (07:00 Cairo EET — before EGX Sunday open) -> Thursday 2026-12-03
  const sunMorningUtc = new Date('2026-12-06T05:00:00Z');
  assert.equal(getLatestTradingSessionDate('EGX', sunMorningUtc), '2026-12-03');
});

test('barMerger: aggregateIntradayToDailyBars rolls hourly index candles into daily OHLCV bars', () => {
  const hourly: NormalizedBar[] = [
    makeBar('2026-12-06T08:00', 50900, 50940, 50700, 50750, 50_000_000, 'Yahoo'),
    makeBar('2026-12-06T12:00', 50750, 50830, 50599, 50810.8, 99_000_000, 'Yahoo'),
  ];
  const daily = aggregateIntradayToDailyBars(hourly, 'Africa/Cairo', 'Yahoo Intraday Rolled');
  assert.equal(daily.length, 1);
  assert.equal(daily[0].date, '2026-12-06');
  assert.equal(daily[0].open, 50900);
  assert.equal(daily[0].high, 50940);
  assert.equal(daily[0].low, 50599);
  assert.equal(daily[0].close, 50810.8);
  assert.equal(daily[0].volume, 149_000_000);
});

test('barMerger: mergeHistoricalAndLiveBars preserves archive history and appends/overrides newer bars', () => {
  const archive = [
    makeBar('2026-12-01', 124.71, 126.49, 124.71, 125.9, 3211528, 'Archive'),
    makeBar('2026-12-02', 125.9, 126.73, 125.1, 125.9, 1031254, 'Archive'),
  ];
  const live = [
    makeBar('2026-12-02', 125.9, 126.73, 125.1, 125.95, 1050000, 'Yahoo'),
    makeBar('2026-12-03', 125.9, 127.4, 124.9, 126.0, 1476956, 'Yahoo'),
  ];
  const merged = mergeHistoricalAndLiveBars(archive, live, '1d');
  assert.ok(merged);
  assert.equal(merged.length, 3);
  assert.equal(merged[1].close, 125.95);
  assert.equal(merged[2].date, '2026-12-03');
  assert.equal(merged[2].close, 126);
});

test('barMerger: upsertLiveSessionBar appends today EGX session bar and updates open/high/low/close', () => {
  const base = [
    makeBar('2026-12-02', 125.9, 126.73, 125.1, 125.9, 1031254, 'Archive'),
    makeBar('2026-12-03', 125.9, 127.4, 124.9, 126.0, 1476956, 'Yahoo'),
  ];
  const sunUtc = new Date('2026-12-06T13:45:00Z');
  const updated = upsertLiveSessionBar(
    base,
    { close: 125.5, open: 126.0, high: 126.2, low: 124.72, volume: 320058, source: 'TradingView Live' },
    '1d',
    'EGX',
    sunUtc,
  );
  assert.equal(updated.length, 3);
  assert.equal(updated[2].date, '2026-12-06');
  assert.equal(updated[2].close, 125.5);
  assert.equal(updated[2].open, 126.0);
  assert.equal(updated[2].high, 126.2);
  assert.equal(updated[2].low, 124.72);

  // Subsequent tick during the same session updates existing bar in-place without duplicating
  const ticked = upsertLiveSessionBar(
    updated,
    { close: 126.8, source: 'WS Live' },
    '1d',
    'EGX',
    sunUtc,
  );
  assert.equal(ticked.length, 3);
  assert.equal(ticked[2].close, 126.8);
  assert.equal(ticked[2].high, 126.8);
});

test('barMerger: upsertLiveSessionBar handles 1h intraday ticks with strictly increasing timestamps', () => {
  const hourly = [
    makeBar('2026-12-03T08:00', 125.9, 127.4, 124.9, 126.0, 1476956, 'Yahoo'),
  ];
  const sunDuringSession = new Date('2026-12-06T10:15:00Z'); // 12:15 Cairo (OPEN)
  const updated = upsertLiveSessionBar(
    hourly,
    { close: 125.6, open: 126.0, high: 126.2, low: 124.72, volume: 210000, source: 'TradingView Live' },
    '1h',
    'EGX',
    sunDuringSession,
  );
  assert.equal(updated.length, 2);
  assert.equal(updated[1].date, '2026-12-06T10:00');
  assert.ok(updated[1].timestamp > updated[0].timestamp);
  assert.equal(updated[1].close, 125.6);
});
