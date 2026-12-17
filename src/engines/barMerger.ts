import { computeMarketSchedule, isGlobalCommoditiesMarketOpen } from './marketCalendar.ts';
import type { MarketRegion, NormalizedBar } from '../shared/types.ts';

export interface LiveSessionQuoteInput {
  close: number;
  open?: number | null;
  high?: number | null;
  low?: number | null;
  volume?: number | null;
  timestampMs?: number;
  source?: string;
}

export function inferRegionFromSymbol(symbol: string): MarketRegion {
  const up = symbol.trim().toUpperCase();
  if (
    up.endsWith('.EGX') ||
    up === 'EGX30.INDX' ||
    up === 'SHARIAH.INDX' ||
    up === 'EGX70.INDX' ||
    up === 'EGX100.INDX' ||
    up === 'TAMAYUZ.INDX'
  ) {
    return 'EGX';
  }
  if (up.endsWith('.SR') || up === 'TASI.INDX') return 'SA';
  if (up.endsWith('.DFM') || up.endsWith('.ADX') || up.endsWith('.ND') || up === 'DFMGI.INDX') {
    return 'UAE';
  }
  if (up.endsWith('.SS') || up.endsWith('.SZ') || up === 'CSI300.INDX' || up === 'SSEC.INDX') {
    return 'CN';
  }
  if (up.endsWith('.HK') || up === 'HSI.INDX') return 'HK';
  if (
    up.endsWith('.T') ||
    up.endsWith('.NAG') ||
    up.endsWith('.FSE') ||
    up.endsWith('.SAP') ||
    up === 'N225.INDX' ||
    up === 'TOPIX.INDX'
  ) {
    return 'JP';
  }
  if (up.endsWith('.NS') || up.endsWith('.BO') || up === 'NIFTY50.INDX' || up === 'SENSEX.INDX') {
    return 'IN';
  }
  if (up.endsWith('.L') || up === 'FTSE.INDX') return 'UK';
  return 'US';
}

export function isContinuous24hInstrument(symbol: string): boolean {
  const up = symbol.trim().toUpperCase();
  return (
    up.includes('=F') ||
    up.includes('/') ||
    up.includes('FOREX') ||
    up.startsWith('GOLD-') ||
    up === 'XAUUSD' ||
    up === 'XAGUSD'
  );
}

export function getRegionTimeZone(region: MarketRegion): string {
  return computeMarketSchedule(region).timezone;
}

function formatYmdInZone(date: Date, timeZone: string): string {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = fmt.formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/**
 * Returns the most recent session date (YYYY-MM-DD) in the exchange's local timezone
 * whose trading session has already opened (or completed) as of `now`.
 */
export function getLatestTradingSessionDate(
  region: MarketRegion,
  now = new Date(),
  continuous24h = false,
): string {
  if (continuous24h) {
    const day = now.getUTCDay();
    const hour = now.getUTCHours();
    // Global futures/FX pause on Saturday and Sunday before 23:00 UTC
    if (day === 6) {
      return new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10);
    }
    if (day === 0 && hour < 23) {
      return new Date(now.getTime() - 2 * 86_400_000).toISOString().slice(0, 10);
    }
    return now.toISOString().slice(0, 10);
  }

  const sched = computeMarketSchedule(region, now);
  // If today is a trading day AND session has started (sessionProgressPct > 0 or OPEN or CLOSING_AUCTION)
  if (sched.isTradingDay && (sched.isOpen || sched.sessionProgressPct > 0)) {
    return sched.localDateStr;
  }

  // Walk backwards up to 10 days to find the most recent trading day
  for (let back = 1; back <= 10; back++) {
    const prev = new Date(now.getTime() - back * 86_400_000);
    const prevSched = computeMarketSchedule(region, prev);
    if (prevSched.isTradingDay) {
      return prevSched.localDateStr;
    }
  }
  return sched.localDateStr;
}

export function normalizeBarOrder(
  bars: NormalizedBar[],
  timeframe: '1d' | '1w' | '1m' | '1h',
): NormalizedBar[] {
  const byKey = new Map<string, NormalizedBar>();
  for (const b of bars) {
    if (!b || !b.date || !Number.isFinite(b.close) || b.close <= 0) continue;
    const key = timeframe === '1h' ? b.date.slice(0, 16) : b.date.slice(0, 10);
    const ts =
      Number.isFinite(b.timestamp) && b.timestamp > 0
        ? b.timestamp
        : Date.parse(key.length === 10 ? `${key}T00:00:00Z` : `${key}:00Z`);
    if (!Number.isFinite(ts)) continue;
    const open = Number.isFinite(b.open) && b.open > 0 ? b.open : b.close;
    const high = Math.max(Number.isFinite(b.high) && b.high > 0 ? b.high : b.close, open, b.close);
    const low = Math.min(Number.isFinite(b.low) && b.low > 0 ? b.low : b.close, open, b.close);
    byKey.set(key, {
      ...b,
      date: key,
      timestamp: ts,
      open: Number(open.toFixed(4)),
      high: Number(high.toFixed(4)),
      low: Number(low.toFixed(4)),
      close: Number(b.close.toFixed(4)),
      adjustedClose: Number((b.adjustedClose ?? b.close).toFixed(4)),
      volume: Math.max(0, Math.round(Number.isFinite(b.volume) ? b.volume : 0)),
    });
  }

  return Array.from(byKey.values()).sort((a, b) => {
    if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp;
    return a.date.localeCompare(b.date);
  });
}

export function aggregateIntradayToDailyBars(
  intradayBars: NormalizedBar[],
  timeZone?: string,
  sourceOverride?: string,
): NormalizedBar[] {
  const grouped = new Map<string, NormalizedBar[]>();
  const sorted = [...intradayBars].sort((a, b) => a.timestamp - b.timestamp);

  for (const bar of sorted) {
    if (!bar || !Number.isFinite(bar.close) || bar.close <= 0) continue;
    const ymd = timeZone
      ? formatYmdInZone(new Date(bar.timestamp), timeZone)
      : bar.date.slice(0, 10);
    const arr = grouped.get(ymd) ?? [];
    arr.push(bar);
    grouped.set(ymd, arr);
  }

  const out: NormalizedBar[] = [];
  for (const [ymd, list] of grouped.entries()) {
    const first = list[0];
    const last = list[list.length - 1];
    let high = -Infinity;
    let low = Infinity;
    let vol = 0;
    for (const item of list) {
      if (item.high > high) high = item.high;
      if (item.low < low) low = item.low;
      vol += item.volume || 0;
    }
    const ts = Date.parse(`${ymd}T00:00:00Z`);
    out.push({
      date: ymd,
      timestamp: Number.isFinite(ts) ? ts : last.timestamp,
      open: first.open,
      high: Math.max(high, first.open, last.close),
      low: Math.min(low, first.open, last.close),
      close: last.close,
      adjustedClose: last.close,
      volume: Math.max(0, Math.round(vol)),
      source: sourceOverride ?? last.source,
    });
  }

  return out.sort((a, b) => a.timestamp - b.timestamp);
}

/**
 * Merges historical archive bars with fresher live upstream bars (Yahoo/DataCedar),
 * preserving multi-year historical depth while overriding overlapping recent dates
 * with live exchange feeds.
 */
export function mergeHistoricalAndLiveBars(
  archiveBars: NormalizedBar[] | null | undefined,
  liveBars: NormalizedBar[] | null | undefined,
  timeframe: '1d' | '1w' | '1m' | '1h',
): NormalizedBar[] | null {
  const base = archiveBars ?? [];
  const live = liveBars ?? [];
  if (base.length === 0 && live.length === 0) return null;
  if (base.length === 0) return normalizeBarOrder(live, timeframe);
  if (live.length === 0) return normalizeBarOrder(base, timeframe);

  if (timeframe === '1w' || timeframe === '1m') {
    const normBase = normalizeBarOrder(base, timeframe);
    const normLive = normalizeBarOrder(live, timeframe);
    const lastBase = normBase[normBase.length - 1];
    const out = [...normBase];
    for (const lb of normLive) {
      if (!lastBase || lb.date > lastBase.date) {
        // Check if within same week/month bucket as last archive bar
        if (lastBase && timeframe === '1m' && lb.date.slice(0, 7) === lastBase.date.slice(0, 7)) {
          const prev = out[out.length - 1];
          out[out.length - 1] = {
            ...prev,
            date: lb.date,
            timestamp: lb.timestamp,
            high: Math.max(prev.high, lb.high),
            low: Math.min(prev.low, lb.low),
            close: lb.close,
            adjustedClose: lb.adjustedClose,
            volume: Math.max(prev.volume, lb.volume),
            source: lb.source,
          };
        } else if (
          lastBase &&
          timeframe === '1w' &&
          getIsoWeekMonday(lb.date) === getIsoWeekMonday(lastBase.date)
        ) {
          const prev = out[out.length - 1];
          out[out.length - 1] = {
            ...prev,
            date: lb.date,
            timestamp: lb.timestamp,
            high: Math.max(prev.high, lb.high),
            low: Math.min(prev.low, lb.low),
            close: lb.close,
            adjustedClose: lb.adjustedClose,
            volume: Math.max(prev.volume, lb.volume),
            source: lb.source,
          };
        } else {
          out.push(lb);
        }
      } else if (lb.date === lastBase.date) {
        out[out.length - 1] = lb;
      }
    }
    return normalizeBarOrder(out, timeframe);
  }

  return normalizeBarOrder([...base, ...live], timeframe);
}

function getIsoWeekMonday(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return dt.toISOString().slice(0, 10);
}

function getLatestSessionHourBucket(
  region: MarketRegion,
  sessionDate: string,
  now: Date,
  continuous24h: boolean,
): { dateKey: string; timestamp: number } {
  if (continuous24h) {
    const active = isGlobalCommoditiesMarketOpen(now);
    const refMs = active ? now.getTime() : Date.parse(`${sessionDate}T21:00:00Z`);
    const floorMs = Math.floor(refMs / 3_600_000) * 3_600_000;
    return {
      dateKey: `${new Date(floorMs).toISOString().slice(0, 13)}:00`,
      timestamp: floorMs,
    };
  }

  const sched = computeMarketSchedule(region, now);
  if (sched.isOpen && sched.localDateStr === sessionDate) {
    const floorMs = Math.floor(now.getTime() / 3_600_000) * 3_600_000;
    return {
      dateKey: `${new Date(floorMs).toISOString().slice(0, 13)}:00`,
      timestamp: floorMs,
    };
  }

  // Approximate exchange close UTC hour on sessionDate using region's schedule
  const closeHourUtcByRegion: Record<MarketRegion, number> = {
    EGX: 12, // 14:30 EET (UTC+2)
    SA: 12,  // 15:10 AST (UTC+3)
    UAE: 11, // 15:00 GST (UTC+4)
    CN: 7,   // 15:00 CST (UTC+8)
    HK: 8,   // 16:00 HKT (UTC+8)
    JP: 6,   // 15:30 JST (UTC+9)
    IN: 10,  // 15:30 IST (UTC+5:30)
    UK: 16,  // 16:30 LON (UTC+0/+1)
    US: 21,  // 16:00 EST (UTC-5)
  };
  const h = closeHourUtcByRegion[region] ?? 14;
  const hh = String(h).padStart(2, '0');
  const ts = Date.parse(`${sessionDate}T${hh}:00:00Z`);
  return {
    dateKey: `${sessionDate}T${hh}:00`,
    timestamp: Number.isFinite(ts) ? ts : now.getTime(),
  };
}

/**
 * Updates the rightmost bar (or appends today's session bar) with a real-time
 * quote so charts always reflect the active session & current price up to today.
 */
export function upsertLiveSessionBar(
  bars: NormalizedBar[],
  quote: LiveSessionQuoteInput | null | undefined,
  timeframe: '1d' | '1w' | '1m' | '1h',
  region: MarketRegion,
  now = new Date(),
  continuous24h = false,
): NormalizedBar[] {
  if (!quote || !Number.isFinite(quote.close) || quote.close <= 0) {
    return bars;
  }
  const cleanBars = normalizeBarOrder(bars, timeframe);
  const last = cleanBars[cleanBars.length - 1];
  const sessionDate = getLatestTradingSessionDate(region, now, continuous24h);

  const qClose = Number(quote.close.toFixed(4));
  const qOpen =
    typeof quote.open === 'number' && Number.isFinite(quote.open) && quote.open > 0
      ? Number(quote.open.toFixed(4))
      : null;
  const qHigh =
    typeof quote.high === 'number' && Number.isFinite(quote.high) && quote.high > 0
      ? Number(quote.high.toFixed(4))
      : qClose;
  const qLow =
    typeof quote.low === 'number' && Number.isFinite(quote.low) && quote.low > 0
      ? Number(quote.low.toFixed(4))
      : qClose;
  const qVol =
    typeof quote.volume === 'number' && Number.isFinite(quote.volume) && quote.volume > 0
      ? Math.round(quote.volume)
      : null;

  if (timeframe === '1h') {
    const bucket = getLatestSessionHourBucket(region, sessionDate, now, continuous24h);
    const out = [...cleanBars];
    if (last && (last.date === bucket.dateKey || bucket.timestamp <= last.timestamp)) {
      const targetTs = Math.max(last.timestamp, bucket.timestamp);
      const targetKey = targetTs === last.timestamp ? last.date : bucket.dateKey;
      out[out.length - 1] = {
        ...last,
        date: targetKey,
        timestamp: targetTs,
        high: Number(Math.max(last.high, qClose).toFixed(4)),
        low: Number(Math.min(last.low, qClose).toFixed(4)),
        close: qClose,
        adjustedClose: qClose,
        volume: qVol !== null ? Math.max(last.volume, qVol) : last.volume,
        source: quote.source ?? last.source,
      };
      return out;
    }
    const openVal = last ? last.close : (qOpen ?? qClose);
    out.push({
      date: bucket.dateKey,
      timestamp: bucket.timestamp,
      open: openVal,
      high: Number(Math.max(openVal, qClose).toFixed(4)),
      low: Number(Math.min(openVal, qClose).toFixed(4)),
      close: qClose,
      adjustedClose: qClose,
      volume: qVol ?? 0,
      source: quote.source ?? last?.source ?? 'Live TradingView Session',
    });
    return out;
  }

  if (timeframe === '1w') {
    const out = [...cleanBars];
    const targetWeekMon = getIsoWeekMonday(sessionDate);
    if (last && getIsoWeekMonday(last.date) === targetWeekMon) {
      out[out.length - 1] = {
        ...last,
        date: sessionDate > last.date ? sessionDate : last.date,
        timestamp: sessionDate > last.date ? Date.parse(`${sessionDate}T00:00:00Z`) : last.timestamp,
        high: Number(Math.max(last.high, qHigh, qClose).toFixed(4)),
        low: Number(Math.min(last.low, qLow, qClose).toFixed(4)),
        close: qClose,
        adjustedClose: qClose,
        volume: qVol !== null ? Math.max(last.volume, qVol) : last.volume,
        source: quote.source ?? last.source,
      };
      return out;
    }
    const openVal = qOpen ?? last?.close ?? qClose;
    out.push({
      date: sessionDate,
      timestamp: Date.parse(`${sessionDate}T00:00:00Z`),
      open: openVal,
      high: Number(Math.max(openVal, qHigh, qClose).toFixed(4)),
      low: Number(Math.min(openVal, qLow, qClose).toFixed(4)),
      close: qClose,
      adjustedClose: qClose,
      volume: qVol ?? 0,
      source: quote.source ?? last?.source ?? 'Live TradingView Session',
    });
    return out;
  }

  if (timeframe === '1m') {
    const out = [...cleanBars];
    const ym = sessionDate.slice(0, 7);
    if (last && last.date.startsWith(ym)) {
      out[out.length - 1] = {
        ...last,
        date: sessionDate > last.date ? sessionDate : last.date,
        timestamp: sessionDate > last.date ? Date.parse(`${sessionDate}T00:00:00Z`) : last.timestamp,
        high: Number(Math.max(last.high, qHigh, qClose).toFixed(4)),
        low: Number(Math.min(last.low, qLow, qClose).toFixed(4)),
        close: qClose,
        adjustedClose: qClose,
        volume: qVol !== null ? Math.max(last.volume, qVol) : last.volume,
        source: quote.source ?? last.source,
      };
      return out;
    }
    const openVal = qOpen ?? last?.close ?? qClose;
    out.push({
      date: sessionDate,
      timestamp: Date.parse(`${sessionDate}T00:00:00Z`),
      open: openVal,
      high: Number(Math.max(openVal, qHigh, qClose).toFixed(4)),
      low: Number(Math.min(openVal, qLow, qClose).toFixed(4)),
      close: qClose,
      adjustedClose: qClose,
      volume: qVol ?? 0,
      source: quote.source ?? last?.source ?? 'Live TradingView Session',
    });
    return out;
  }

  // Daily ('1d')
  const out = [...cleanBars];
  if (last && last.date >= sessionDate) {
    out[out.length - 1] = {
      ...last,
      open: qOpen ?? last.open,
      high: Number(Math.max(last.high, qHigh, qOpen ?? last.open, qClose).toFixed(4)),
      low: Number(Math.min(last.low, qLow, qOpen ?? last.open, qClose).toFixed(4)),
      close: qClose,
      adjustedClose: qClose,
      volume: qVol !== null ? Math.max(last.volume, qVol) : last.volume,
      source: quote.source ?? last.source,
    };
    return out;
  }

  const openVal = qOpen ?? last?.close ?? qClose;
  out.push({
    date: sessionDate,
    timestamp: Date.parse(`${sessionDate}T00:00:00Z`),
    open: openVal,
    high: Number(Math.max(openVal, qHigh, qClose).toFixed(4)),
    low: Number(Math.min(openVal, qLow, qClose).toFixed(4)),
    close: qClose,
    adjustedClose: qClose,
    volume: qVol ?? 0,
    source: quote.source ?? last?.source ?? 'Live TradingView Session',
  });
  return out;
}
