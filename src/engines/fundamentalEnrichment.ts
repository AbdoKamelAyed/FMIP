import { getLatestTradingSessionDate } from './barMerger.ts';
import type {
  DividendEvent,
  StockSnapshot,
  TradingViewSessionRow,
} from '../shared/types.ts';

export interface YahooFundamentalRecord {
  peRatio: number | null;
  eps: number | null;
  dividendRate: number | null;
  dividendYieldPct: number | null;
  marketCap: number | null;
}

/**
 * Pure valuation & dividend enrichment helper combining:
 * 1. Live TradingView Egypt Scanner quotes & ratios (close, OHLCV, P/E, EPS, Net Income, dividend yield)
 * 2. Yahoo Finance .CA batch quote fundamentals (trailingPE, epsTrailingTwelveMonths, trailingAnnualDividendRate)
 * 3. Local verified EGX snapshot & corporate dividend calendar (EGX_calendar_dividends)
 */
export function enrichStocksWithFundamentals(
  stocks: StockSnapshot[],
  tvRows: TradingViewSessionRow[],
  dividends: DividendEvent[],
  yahooByCode: Record<string, YahooFundamentalRecord> = {},
): StockSnapshot[] {
  const tvByCode = new Map<string, TradingViewSessionRow>();
  for (const row of tvRows) {
    const code = row.code.trim().toUpperCase();
    if (code) tvByCode.set(code, row);
  }
  const latestEgxSessionDate = getLatestTradingSessionDate('EGX');

  // Index latest verified dividend event per symbol/code from local EGX calendar
  const latestDivByCode = new Map<string, DividendEvent>();
  for (const ev of dividends) {
    const code = (ev.code || ev.symbol.replace(/\.EGX$/i, '')).trim().toUpperCase();
    if (!code) continue;
    const prev = latestDivByCode.get(code);
    if (!prev || ev.exDate > prev.exDate) {
      latestDivByCode.set(code, ev);
    }
  }

  return stocks.map((s) => {
    const code = s.code.trim().toUpperCase();
    const tv = tvByCode.get(code);
    const yh = yahooByCode[code];
    const calDiv = latestDivByCode.get(code);

    const hasLiveTvPrice = Boolean(tv && Number.isFinite(tv.close) && tv.close > 0);
    const effectiveClose = hasLiveTvPrice ? tv!.close : s.close;
    const effectiveOpen = hasLiveTvPrice && tv!.open > 0 ? tv!.open : s.open;
    const effectiveHigh = hasLiveTvPrice
      ? Math.max(tv!.high > 0 ? tv!.high : effectiveClose, effectiveOpen, effectiveClose)
      : s.high;
    const effectiveLow = hasLiveTvPrice
      ? Math.min(tv!.low > 0 ? tv!.low : effectiveClose, effectiveOpen, effectiveClose)
      : s.low;
    const effectiveVolume = hasLiveTvPrice && tv!.volume > 0 ? Math.round(tv!.volume) : s.volume;
    const effectiveTurnover =
      hasLiveTvPrice && tv!.turnover > 0
        ? Math.round(tv!.turnover)
        : hasLiveTvPrice && effectiveVolume > 0
          ? Math.round(effectiveClose * effectiveVolume)
          : s.dollarVolume;
    const effectiveChangePct =
      hasLiveTvPrice && Number.isFinite(tv!.changePercent)
        ? Number(tv!.changePercent.toFixed(2))
        : s.changePercent;
    const effectiveChangeAbs =
      hasLiveTvPrice && Number.isFinite(tv!.changeAbs)
        ? Number(tv!.changeAbs.toFixed(4))
        : s.change;
    const derivedPrev =
      hasLiveTvPrice && effectiveClose - effectiveChangeAbs > 0
        ? Number((effectiveClose - effectiveChangeAbs).toFixed(4))
        : s.previousClose;
    const effectiveDate =
      hasLiveTvPrice && latestEgxSessionDate >= s.date ? latestEgxSessionDate : s.date;

    const marketCap =
      tv?.marketCap !== null && tv?.marketCap !== undefined && Number.isFinite(tv.marketCap) && tv.marketCap > 0
        ? Math.round(tv.marketCap)
        : yh?.marketCap !== null && yh?.marketCap !== undefined && Number.isFinite(yh.marketCap) && yh.marketCap > 0
          ? Math.round(yh.marketCap)
          : s.marketCap;

    const eps =
      tv?.eps !== null && tv?.eps !== undefined && Number.isFinite(tv.eps)
        ? Number(tv.eps.toFixed(3))
        : yh?.eps !== null && yh?.eps !== undefined && Number.isFinite(yh.eps)
          ? Number(yh.eps.toFixed(3))
          : s.eps;

    let peRatio: number | null = s.peRatio;
    if (tv?.peRatio !== null && tv?.peRatio !== undefined && Number.isFinite(tv.peRatio) && tv.peRatio > 0) {
      peRatio = Number(tv.peRatio.toFixed(2));
    } else if (yh?.eps !== null && yh?.eps !== undefined && yh.eps > 0 && effectiveClose > 0) {
      peRatio = Number((effectiveClose / yh.eps).toFixed(2));
    } else if (yh?.peRatio !== null && yh?.peRatio !== undefined && Number.isFinite(yh.peRatio) && yh.peRatio > 0) {
      peRatio = Number(yh.peRatio.toFixed(2));
    } else if (eps !== null && eps > 0 && effectiveClose > 0) {
      peRatio = Number((effectiveClose / eps).toFixed(2));
    }

    let dividendYield: number | null = s.dividendYield;
    if (
      tv?.dividendYield !== null &&
      tv?.dividendYield !== undefined &&
      Number.isFinite(tv.dividendYield) &&
      tv.dividendYield >= 0
    ) {
      dividendYield = Number(tv.dividendYield.toFixed(2));
    }

    // Backfill positive dividend yield from verified EGX corporate dividend calendar when scanner reports null or 0
    if ((dividendYield === null || dividendYield === 0) && calDiv) {
      if (calDiv.yieldPct !== null && Number.isFinite(calDiv.yieldPct) && calDiv.yieldPct > 0) {
        dividendYield = Number(calDiv.yieldPct.toFixed(2));
      } else if (calDiv.dividend > 0 && effectiveClose > 0) {
        dividendYield = Number(((calDiv.dividend / effectiveClose) * 100).toFixed(2));
      }
    }

    // Backfill dividend yield from Yahoo Finance .CA dividend rate/yield if still missing/zero
    if ((dividendYield === null || dividendYield === 0) && yh) {
      if (yh.dividendRate !== null && yh.dividendRate > 0 && effectiveClose > 0) {
        dividendYield = Number(((yh.dividendRate / effectiveClose) * 100).toFixed(2));
      } else if (yh.dividendYieldPct !== null && yh.dividendYieldPct > 0) {
        dividendYield = Number(yh.dividendYieldPct.toFixed(2));
      } else if (dividendYield === null && yh.dividendYieldPct === 0) {
        dividendYield = 0;
      }
    }

    const logoid = tv?.logoid ?? s.logoid ?? null;
    const sources: string[] = ['EGX Archive'];
    if (tv) sources.push('TradingView');
    if (yh && (yh.peRatio !== null || yh.eps !== null || yh.dividendYieldPct !== null)) {
      sources.push('Yahoo Finance (.CA)');
    }
    if (calDiv) sources.push('EGX Dividend Calendar');

    return {
      ...s,
      date: effectiveDate,
      open: effectiveOpen,
      high: effectiveHigh,
      low: effectiveLow,
      close: effectiveClose,
      previousClose: derivedPrev,
      change: effectiveChangeAbs,
      changePercent: effectiveChangePct,
      change5dPercent:
        tv?.perfWeek !== null && tv?.perfWeek !== undefined && Number.isFinite(tv.perfWeek)
          ? Number(tv.perfWeek.toFixed(2))
          : s.change5dPercent,
      volume: effectiveVolume,
      dollarVolume: effectiveTurnover,
      high52w: s.high52w !== null && s.high52w > 0 ? Math.max(s.high52w, effectiveHigh) : effectiveHigh,
      low52w: s.low52w !== null && s.low52w > 0 ? Math.min(s.low52w, effectiveLow) : effectiveLow,
      logoid,
      marketCap,
      eps,
      peRatio,
      dividendYield,
      dataSource: sources.join(' + '),
      dataQualityFlag:
        peRatio !== null || dividendYield !== null || eps !== null || s.beta !== null
          ? 'VERIFIED'
          : s.dataQualityFlag,
    };
  });
}
