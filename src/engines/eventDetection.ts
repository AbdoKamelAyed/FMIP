import type { DetectedEvent, Egx0FeedPayload, StockSnapshot } from '../shared/types.ts';

export function detectMarketEvents(
  stocks: StockSnapshot[],
  egx0Feed?: Egx0FeedPayload | null,
): DetectedEvent[] {
  const events: DetectedEvent[] = [];
  const stockBySymbol = new Map<string, StockSnapshot>();
  for (const s of stocks) {
    stockBySymbol.set(s.symbol.toUpperCase(), s);

    // 1. Unusual volume spike (>= 3.0x 50d avg)
    if (s.relVolume !== null && s.relVolume >= 3.0 && s.volume > 0) {
      events.push({
        id: `vol-${s.symbol}`,
        symbol: s.symbol,
        name: s.name,
        eventType: 'VOLUME_SPIKE',
        severity: s.relVolume >= 5.0 ? 'HIGH' : 'MEDIUM',
        metricValue: s.relVolume,
        metricLabel: `${s.relVolume.toFixed(2)}x Rel Vol`,
        date: s.date,
        description: `${s.symbol} traded ${s.relVolume.toFixed(2)}x its 50-day average volume (${s.volume.toLocaleString()} shares).`,
      });
    }

    // 2. Near 52-week high breakout (within 2%)
    if (s.high52w !== null && s.high52w > 0 && s.close >= s.high52w * 0.98 && s.volume > 0) {
      events.push({
        id: `hi52-${s.symbol}`,
        symbol: s.symbol,
        name: s.name,
        eventType: 'BREAKOUT_52W_HIGH',
        severity: s.close >= s.high52w ? 'HIGH' : 'INFO',
        metricValue: (s.close / s.high52w) * 100,
        metricLabel: `${((s.close / s.high52w) * 100).toFixed(1)}% of 52W High`,
        date: s.date,
        description: `${s.symbol} closed at ${s.close.toFixed(2)} ${s.currency}, testing its 52-week peak (${s.high52w.toFixed(2)}).`,
      });
    }

    // 3. Near 52-week low stress (within 3%)
    if (s.low52w !== null && s.low52w > 0 && s.close <= s.low52w * 1.03 && s.volume > 0) {
      events.push({
        id: `lo52-${s.symbol}`,
        symbol: s.symbol,
        name: s.name,
        eventType: 'BREAKDOWN_52W_LOW',
        severity: 'MEDIUM',
        metricValue: (s.close / s.low52w) * 100,
        metricLabel: `${((s.close / s.low52w) * 100).toFixed(1)}% of 52W Low`,
        date: s.date,
        description: `${s.symbol} closed near its 52-week floor (${s.low52w.toFixed(2)} ${s.currency}).`,
      });
    }

    // 4. Extreme daily price move (>= 6% absolute)
    if (Math.abs(s.changePercent) >= 6.0 && s.volume > 0) {
      events.push({
        id: `move-${s.symbol}`,
        symbol: s.symbol,
        name: s.name,
        eventType: 'EXTREME_MOVE',
        severity: Math.abs(s.changePercent) >= 9.0 ? 'HIGH' : 'MEDIUM',
        metricValue: s.changePercent,
        metricLabel: `${s.changePercent > 0 ? '+' : ''}${s.changePercent.toFixed(2)}% 1D`,
        date: s.date,
        description: `${s.symbol} recorded a ${s.changePercent > 0 ? 'gain' : 'decline'} of ${Math.abs(s.changePercent).toFixed(2)}% on ${s.date}.`,
      });
    }

    // 5. Trend Golden Alignment (Close > EMA50 > EMA200 with positive 5D momentum)
    if (
      s.ema50 !== null &&
      s.ema200 !== null &&
      s.close > s.ema50 &&
      s.ema50 > s.ema200 &&
      s.change5dPercent > 5
    ) {
      events.push({
        id: `ema-${s.symbol}`,
        symbol: s.symbol,
        name: s.name,
        eventType: 'EMA_GOLDEN_ALIGN',
        severity: 'INFO',
        metricValue: s.change5dPercent,
        metricLabel: `+${s.change5dPercent.toFixed(2)}% 5D`,
        date: s.date,
        description: `${s.symbol} holds bullish EMA50 (${s.ema50.toFixed(2)}) > EMA200 (${s.ema200.toFixed(2)}) trend alignment.`,
      });
    }

    // 6. Trend Death Alignment (Close < EMA50 < EMA200 with sharp 5D drawdown)
    if (
      s.ema50 !== null &&
      s.ema200 !== null &&
      s.close < s.ema50 &&
      s.ema50 < s.ema200 &&
      s.change5dPercent < -7
    ) {
      events.push({
        id: `ema-dn-${s.symbol}`,
        symbol: s.symbol,
        name: s.name,
        eventType: 'EMA_DEATH_ALIGN',
        severity: 'MEDIUM',
        metricValue: s.change5dPercent,
        metricLabel: `${s.change5dPercent.toFixed(2)}% 5D Bear`,
        date: s.date,
        description: `${s.symbol} trades below bearish EMA50 (${s.ema50.toFixed(2)}) < EMA200 (${s.ema200.toFixed(2)}).`,
      });
    }

    // 7. Verified High Dividend Yield Signal (>= 7% and positive liquidity)
    if (
      s.dividendYield !== null &&
      s.dividendYield >= 7.0 &&
      s.dividendYield <= 45.0 &&
      s.dollarVolume >= 2_000_000
    ) {
      events.push({
        id: `div-${s.symbol}`,
        symbol: s.symbol,
        name: s.name,
        eventType: 'HIGH_DIVIDEND_YIELD',
        severity: s.dividendYield >= 12.0 ? 'MEDIUM' : 'INFO',
        metricValue: s.dividendYield,
        metricLabel: `${s.dividendYield.toFixed(2)}% Yield`,
        date: s.date,
        description: `${s.symbol} offers a verified ${s.dividendYield.toFixed(2)}% dividend yield${s.peRatio ? ` at ${s.peRatio.toFixed(2)}x P/E` : ''}.`,
      });
    }
  }

  // 8. Live EGX0 Feed Detections (unusual volume / 1-year highs / 200D breakouts from EGX0 RSS)
  if (egx0Feed && Array.isArray(egx0Feed.stocksToWatch)) {
    const existingIds = new Set(events.map((e) => e.id));
    for (const watch of egx0Feed.stocksToWatch.slice(0, 3)) {
      const syms = watch.symbols ?? [];
      for (const sym of syms.slice(0, 3)) {
        const snap = stockBySymbol.get(sym.toUpperCase());
        const id = `egx0-watch-${sym}`;
        if (existingIds.has(id)) continue;
        existingIds.add(id);
        events.push({
          id,
          symbol: sym,
          name: snap?.name ?? sym,
          eventType: 'VOLUME_SPIKE',
          severity: 'HIGH',
          metricValue: snap?.relVolume ?? 4.0,
          metricLabel: 'EGX0 Watch',
          date: egx0Feed.lastUpdated,
          description: `${sym} flagged in EGX0 session feed: ${watch.title}`,
        });
      }
    }
  }

  const weight = { HIGH: 3, MEDIUM: 2, INFO: 1 };
  return events.sort(
    (a, b) =>
      weight[b.severity] - weight[a.severity] ||
      Math.abs(b.metricValue) - Math.abs(a.metricValue),
  );
}
