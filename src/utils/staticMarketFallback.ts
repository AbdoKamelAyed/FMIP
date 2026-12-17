import { COMMODITIES_DATA } from '../data/commoditiesData.ts';
import { EGX_DOCUMENTS_CATALOG } from '../data/egxDocumentsCatalog.ts';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';
import { detectMarketEvents } from '../engines/eventDetection.ts';
import { runForecastPipeline, type ForecastModelType } from '../engines/forecastingEngine.ts';
import {
  computeEgxSessionSchedule,
  computeMarketSchedule,
  getAllMarketSchedules,
} from '../engines/marketCalendar.ts';
import {
  getLatestTradingSessionDate,
  inferRegionFromSymbol,
  isContinuous24hInstrument,
  upsertLiveSessionBar,
} from '../engines/barMerger.ts';
import { enrichStocksWithFundamentals } from '../engines/fundamentalEnrichment.ts';
import {
  fetchBrowserLiveNews,
  fetchBrowserWorldBankMacro,
} from '../engines/liveNewsSources.ts';
import { REGIONAL_VERIFIED_SOURCES } from '../data/newsSourcesData.ts';
import { INITIAL_ANALYST_CALLS, scoreAnalystCalls } from '../engines/recommendationScorer.ts';
import {
  aggregateDailyBars,
  buildRegionalDailySessionReport,
  computeVolumeProfileBins,
} from '../engines/sessionConclusion.ts';
import { computeDescriptiveStats, computeLogReturns } from '../engines/statisticalAnalysis.ts';
import { computeFullIndicators, computePriceStructure } from '../engines/technicalAnalysis.ts';
import type {
  CompanyProfilePayload,
  DividendEvent,
  LiveSessionPayload,
  MacroIndicator,
  MarketOverviewPayload,
  MarketRegion,
  NormalizedBar,
  OrderBookMicrostructurePayload,
  ProviderStatus,
  RegionalMarketSnapshot,
  SectorSummary,
  StockSnapshot,
  TradingViewSessionRow,
} from '../shared/types.ts';
import {
  parseBarsFromCsv,
  parseComiDividendsFromCsv,
  parseDividendsFromCsv,
  parseMacroCbeFxFromCsv,
  parseSectorsFromCsv,
  parseStocksFromCsv,
} from './csvMarketParser.ts';

export interface StaticArchiveData {
  stocks: StockSnapshot[];
  stockMap: Map<string, StockSnapshot>;
  sectors: SectorSummary[];
  dividends: DividendEvent[];
  comiDividends: DividendEvent[];
  macroCbeFx: MacroIndicator[];
  barsByKey: Map<string, NormalizedBar[]>;
  loadedAt: string;
  liveEgx30Quote?: TradingViewSessionRow | null;
}

export interface StaticCsvRawBundle {
  egxLatest: string;
  egxSectors: string;
  dividendsCalendar: string;
  comiDividends: string;
  macroCbeFx: string;
  comiDaily: string;
  egx30Daily: string;
  egx30Weekly: string;
  egx30Monthly: string;
  shariahMonthly: string;
  usdEgpMonthly: string;
}

const ARCHIVE_FILES: Record<keyof StaticCsvRawBundle, string> = {
  egxLatest: 'EGX_latest_74e9199d.csv',
  egxSectors: 'EGX_Sectors_latest_150161dd.csv',
  dividendsCalendar: 'EGX_calendar_dividends_3e2c4125.csv',
  comiDividends: 'COMI.EGX_dividends_6846caf4.csv',
  macroCbeFx: 'Egypt_Macro_CBE_FX_latest_ec610594.csv',
  comiDaily: 'COMI.EGX_1d_5a846e9e.csv',
  egx30Daily: 'EGX30.INDX_1d_8acce9bd.csv',
  egx30Weekly: 'EGX30.INDX_1w_7b01c226.csv',
  egx30Monthly: 'EGX30.INDX_1m_08c1067f.csv',
  shariahMonthly: 'SHARIAH.INDX_1m_1e6094ec.csv',
  usdEgpMonthly: 'USDEGP.FOREX_1m_213e2bbf.csv',
};

export function resolveRuntimeAssetBase(
  pathnameOverride?: string,
  envBaseOverride?: string,
): string {
  const envBase =
    envBaseOverride ??
    (typeof import.meta !== 'undefined' &&
    typeof import.meta.env !== 'undefined' &&
    typeof import.meta.env.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : '/');

  const p =
    pathnameOverride ??
    (typeof window !== 'undefined' ? window.location.pathname : '');
  if (p) {
    const fmipMatch = /^\/fmip(\/|$)/i.exec(p);
    if (fmipMatch) {
      return `${p.slice(0, 5)}/`;
    }
  }
  return envBase.endsWith('/') ? envBase : `${envBase}/`;
}

export function buildStaticArchiveFromRawCsv(raw: StaticCsvRawBundle): StaticArchiveData {
  const stocks = parseStocksFromCsv(raw.egxLatest);
  const stockMap = new Map<string, StockSnapshot>();
  for (const s of stocks) stockMap.set(s.symbol, s);

  const sectors = parseSectorsFromCsv(raw.egxSectors);
  const dividends = parseDividendsFromCsv(raw.dividendsCalendar);
  const comiDividends = parseComiDividendsFromCsv(
    raw.comiDividends,
    stockMap.get('COMI.EGX')?.close ?? null,
  );
  const macroCbeFx = parseMacroCbeFxFromCsv(raw.macroCbeFx);

  const barsByKey = new Map<string, NormalizedBar[]>();
  barsByKey.set('COMI.EGX:1d', parseBarsFromCsv(raw.comiDaily, 'Archive Daily (COMI.EGX)'));
  barsByKey.set('EGX30.INDX:1d', parseBarsFromCsv(raw.egx30Daily, 'Archive Daily (EGX30.INDX)'));
  barsByKey.set('EGX30.INDX:1w', parseBarsFromCsv(raw.egx30Weekly, 'Archive Weekly (EGX30.INDX)'));
  barsByKey.set('EGX30.INDX:1m', parseBarsFromCsv(raw.egx30Monthly, 'Archive Monthly (EGX30.INDX)'));
  barsByKey.set('SHARIAH.INDX:1m', parseBarsFromCsv(raw.shariahMonthly, 'Archive Monthly (SHARIAH.INDX)'));
  barsByKey.set('USDEGP.FOREX:1m', parseBarsFromCsv(raw.usdEgpMonthly, 'Archive Monthly (USDEGP.FOREX)'));

  return {
    stocks,
    stockMap,
    sectors,
    dividends,
    comiDividends,
    macroCbeFx,
    barsByKey,
    loadedAt: new Date().toISOString(),
  };
}

async function fetchAssetTextWithRetry(urls: string[]): Promise<string> {
  for (let i = 0; i < urls.length; i++) {
    const url = urls[i];
    try {
      const res = await fetch(url, i > 0 ? { cache: 'no-cache' } : undefined);
      if (res.ok) {
        const text = await res.text();
        if (text && !text.trimStart().startsWith('<!doctype') && !text.trimStart().startsWith('<html')) {
          return text;
        }
      }
    } catch {
      // try next fallback URL
    }
  }
  return '';
}

let cachedArchivePromise: Promise<StaticArchiveData> | null = null;

export async function getStaticArchive(): Promise<StaticArchiveData> {
  if (!cachedArchivePromise) {
    cachedArchivePromise = (async () => {
      const base = resolveRuntimeAssetBase();
      const entries = await Promise.all(
        (Object.entries(ARCHIVE_FILES) as [keyof StaticCsvRawBundle, string][]).map(
          async ([key, fileName]) => {
            const candidateUrls = Array.from(
              new Set([
                `${base}assets/aistudio/${fileName}`,
                `/FMIP/assets/aistudio/${fileName}`,
                `./assets/aistudio/${fileName}`,
              ]),
            );
            const text = await fetchAssetTextWithRetry(candidateUrls);
            return [key, text] as const;
          },
        ),
      );
      const bundle = Object.fromEntries(entries) as unknown as StaticCsvRawBundle;
      const archive = buildStaticArchiveFromRawCsv(bundle);

      // Emergency fallback if every static CSV asset was unreachable offline
      if (archive.stocks.length === 0) {
        const fallbackEgx = INTERNATIONAL_MARKETS.EGX.stocks;
        archive.stocks.push(...fallbackEgx);
        for (const st of fallbackEgx) archive.stockMap.set(st.symbol, st);
      }
      if (archive.sectors.length === 0) {
        archive.sectors.push(...INTERNATIONAL_MARKETS.EGX.sectors);
      }
      return archive;
    })().catch((err) => {
      cachedArchivePromise = null;
      throw err;
    });
  }
  return cachedArchivePromise;
}

function hashSymbolSeed(sym: string): number {
  let h = 2166136261;
  for (let i = 0; i < sym.length; i++) {
    h ^= sym.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const COMMODITY_ANCHORS: Record<string, { price: number; change5dPct: number; volume: number }> = {
  'GC=F': { price: 3793.65, change5dPct: 1.4, volume: 185000 },
  'SI=F': { price: 44.5, change5dPct: 2.1, volume: 78000 },
  'PL=F': { price: 1380.0, change5dPct: -0.8, volume: 22000 },
  'PA=F': { price: 1165.0, change5dPct: 1.6, volume: 14000 },
  'HG=F': { price: 5.05, change5dPct: 1.1, volume: 65000 },
  'BZ=F': { price: 73.2, change5dPct: 1.5, volume: 290000 },
  'CL=F': { price: 69.8, change5dPct: 1.2, volume: 340000 },
  'NG=F': { price: 3.35, change5dPct: -1.9, volume: 145000 },
  'BRENT/USD': { price: 73.2, change5dPct: 1.5, volume: 290000 },
};

const EXTRA_BENCHMARK_ANCHORS: Record<string, { price: number; change5dPct: number; volume: number }> = {
  'NDX.INDX': { price: 21420.5, change5dPct: 1.45, volume: 1200000000 },
  'IXIC.INDX': { price: 19680.2, change5dPct: 1.32, volume: 4500000000 },
  'DJI.INDX': { price: 44890.4, change5dPct: 0.78, volume: 410000000 },
  'SSEC.INDX': { price: 3395.6, change5dPct: 1.15, volume: 2100000000 },
  'TOPIX.INDX': { price: 2742.8, change5dPct: -0.65, volume: 1400000000 },
  'SENSEX.INDX': { price: 81450.3, change5dPct: 1.05, volume: 320000000 },
};

export function synthesizeQuoteAnchoredBars(
  symbol: string,
  tf: '1d' | '1w' | '1m' | '1h',
  anchorClose: number,
  change5dPct: number,
  baseVolume: number,
  asOfDateStr?: string,
): NormalizedBar[] {
  const symRegion = inferRegionFromSymbol(symbol);
  const continuous = isContinuous24hInstrument(symbol);
  const effectiveAsOf =
    asOfDateStr && asOfDateStr.length >= 10
      ? asOfDateStr.slice(0, 10)
      : getLatestTradingSessionDate(symRegion, new Date(), continuous);

  if (tf === '1h') {
    const hourCount = 72;
    const seed = hashSymbolSeed(symbol);
    const closeHourUtcByRegion: Record<MarketRegion, number> = {
      EGX: 12,
      SA: 12,
      UAE: 11,
      CN: 7,
      HK: 8,
      JP: 6,
      IN: 10,
      UK: 16,
      US: 21,
    };
    const endHour = continuous ? 21 : (closeHourUtcByRegion[symRegion] ?? 14);
    const anchorMs =
      Date.parse(`${effectiveAsOf}T${String(endHour).padStart(2, '0')}:00:00Z`) ||
      Date.now();
    const hourMs = 3_600_000;
    const driftRate = Math.max(-0.08, Math.min(0.08, change5dPct / 100));
    let price = Math.max(0.05, anchorClose / (1 + driftRate));
    const hourlyBars: NormalizedBar[] = [];

    for (let i = hourCount - 1; i >= 1; i--) {
      const ts = anchorMs - i * hourMs;
      const stepDrift = (anchorClose - price) / Math.max(2, i);
      const wave =
        (Math.sin((i + (seed % 13)) * 0.65) * 0.0028 +
          Math.cos((i + (seed % 7)) * 0.35) * 0.0018) *
        anchorClose;
      const open = Number(Math.max(0.01, price).toFixed(4));
      const close = Number(Math.max(0.01, price + stepDrift + wave).toFixed(4));
      const spread = Math.max(open, close) * 0.0022;
      const high = Number((Math.max(open, close) + spread).toFixed(4));
      const low = Number(Math.max(0.01, Math.min(open, close) - spread).toFixed(4));
      hourlyBars.push({
        date: `${new Date(ts).toISOString().slice(0, 13)}:00`,
        timestamp: ts,
        open,
        high,
        low,
        close,
        adjustedClose: close,
        volume: Math.max(250, Math.round((baseVolume || 100000) / 8)),
        source: `Static Quote Anchor 1H (${symbol})`,
      });
      price = close;
    }

    const lastOpen = hourlyBars.length > 0 ? hourlyBars[hourlyBars.length - 1].close : anchorClose;
    hourlyBars.push({
      date: `${new Date(anchorMs).toISOString().slice(0, 13)}:00`,
      timestamp: anchorMs,
      open: Number(lastOpen.toFixed(4)),
      high: Number((Math.max(lastOpen, anchorClose) * 1.002).toFixed(4)),
      low: Number(Math.max(0.01, Math.min(lastOpen, anchorClose) * 0.998).toFixed(4)),
      close: Number(anchorClose.toFixed(4)),
      adjustedClose: Number(anchorClose.toFixed(4)),
      volume: Math.max(250, Math.round((baseVolume || 100000) / 6)),
      source: `Static Quote Anchor 1H (${symbol})`,
    });
    return hourlyBars;
  }

  const dailyCount = tf === '1w' ? 180 : tf === '1m' ? 360 : 90;
  const seed = hashSymbolSeed(symbol);
  const anchorMs = Date.parse(`${effectiveAsOf}T00:00:00Z`) || Date.UTC(2026, 11, 2);
  const dayMs = 86_400_000;
  const driftRate = Math.max(-0.18, Math.min(0.18, (change5dPct / 100) * 1.8));
  let price = Math.max(0.05, anchorClose / (1 + driftRate));
  const dailyBars: NormalizedBar[] = [];

  for (let i = dailyCount - 1; i >= 1; i--) {
    const ts = anchorMs - i * dayMs;
    const stepDrift = (anchorClose - price) / Math.max(2, i);
    const wave =
      (Math.sin((i + (seed % 17)) * 0.55) * 0.0085 +
        Math.cos((i + (seed % 11)) * 0.27) * 0.0055) *
      anchorClose;
    const open = Number(Math.max(0.01, price).toFixed(4));
    const close = Number(Math.max(0.01, price + stepDrift + wave).toFixed(4));
    const spread = Math.max(open, close) * (0.004 + ((seed + i) % 5) * 0.0015);
    const high = Number((Math.max(open, close) + spread).toFixed(4));
    const low = Number(Math.max(0.01, Math.min(open, close) - spread).toFixed(4));
    const volFactor = 0.72 + (((seed + i * 13) % 10) / 10) * 0.56;

    dailyBars.push({
      date: new Date(ts).toISOString().slice(0, 10),
      timestamp: ts,
      open,
      high,
      low,
      close,
      adjustedClose: close,
      volume: Math.max(500, Math.round((baseVolume || 250000) * volFactor)),
      source: `Static Quote Anchor (${symbol})`,
    });
    price = close;
  }

  const lastOpen = dailyBars.length > 0 ? dailyBars[dailyBars.length - 1].close : anchorClose;
  dailyBars.push({
    date: effectiveAsOf,
    timestamp: anchorMs,
    open: Number(lastOpen.toFixed(4)),
    high: Number((Math.max(lastOpen, anchorClose) * 1.006).toFixed(4)),
    low: Number(Math.max(0.01, Math.min(lastOpen, anchorClose) * 0.994).toFixed(4)),
    close: Number(anchorClose.toFixed(4)),
    adjustedClose: Number(anchorClose.toFixed(4)),
    volume: Math.max(500, Math.round(baseVolume || 250000)),
    source: `Static Quote Anchor (${symbol})`,
  });

  if (tf === '1w' || tf === '1m') {
    return aggregateDailyBars(dailyBars, tf);
  }
  return dailyBars;
}

export function resolveStaticBars(
  archive: StaticArchiveData,
  symbol: string,
  tf: '1d' | '1w' | '1m' | '1h',
): NormalizedBar[] | null {
  const sym = symbol.toUpperCase();
  const exact = archive.barsByKey.get(`${sym}:${tf}`);
  if (exact && exact.length > 0) return exact;

  if (tf === '1w' || tf === '1m') {
    const baseDaily = archive.barsByKey.get(`${sym}:1d`);
    if (baseDaily && baseDaily.length > 0) {
      return aggregateDailyBars(baseDaily, tf);
    }
  }

  if (sym === 'COMI.EGX' && tf === '1h') {
    const daily = archive.barsByKey.get('COMI.EGX:1d');
    const last = daily?.[daily.length - 1];
    const egxSnap = archive.stockMap.get('COMI.EGX');
    const closePrice = egxSnap?.close ?? last?.close;
    const asOfDate = egxSnap?.date ?? last?.date;
    if (closePrice) {
      return synthesizeQuoteAnchoredBars(sym, '1h', closePrice, egxSnap?.change5dPercent ?? 0.8, egxSnap?.volume ?? 1500000, asOfDate);
    }
  }

  if (sym === 'EGX30.INDX' && tf === '1h') {
    const daily = archive.barsByKey.get('EGX30.INDX:1d');
    const last = daily?.[daily.length - 1];
    if (last) {
      return synthesizeQuoteAnchoredBars(sym, '1h', last.close, 0.8, last.volume || 150000000, last.date);
    }
  }

  if (sym === 'SHARIAH.INDX' && (tf === '1d' || tf === '1h')) {
    const monthly = archive.barsByKey.get('SHARIAH.INDX:1m');
    const last = monthly?.[monthly.length - 1];
    if (last) {
      return synthesizeQuoteAnchoredBars(sym, tf, last.close, 1.4, last.volume || 500000, last.date);
    }
  }

  if (sym === 'USDEGP.FOREX' && (tf === '1d' || tf === '1h')) {
    const monthly = archive.barsByKey.get('USDEGP.FOREX:1m');
    const last = monthly?.[monthly.length - 1];
    if (last) {
      return synthesizeQuoteAnchoredBars(sym, tf, last.close, 0.25, 1000000, last.date);
    }
  }

  const egxSnap = archive.stockMap.get(sym);
  if (egxSnap) {
    return synthesizeQuoteAnchoredBars(
      sym,
      tf,
      egxSnap.close,
      egxSnap.change5dPercent || egxSnap.changePercent,
      egxSnap.volume || 150000,
      egxSnap.date,
    );
  }

  const allIntl = Object.values(INTERNATIONAL_MARKETS);
  for (const m of allIntl) {
    if (m.mainIndexSymbol.toUpperCase() === sym) {
      return synthesizeQuoteAnchoredBars(sym, tf, m.mainIndexClose, m.mainIndexChangePct * 2, 850000000);
    }
    const found = m.stocks.find((s) => s.symbol.toUpperCase() === sym);
    if (found) {
      return synthesizeQuoteAnchoredBars(
        sym,
        tf,
        found.close,
        found.change5dPercent || found.changePercent,
        found.volume || 500000,
        found.date,
      );
    }
  }

  const comm = COMMODITY_ANCHORS[sym];
  if (comm) {
    return synthesizeQuoteAnchoredBars(sym, tf, comm.price, comm.change5dPct, comm.volume);
  }

  const bench = EXTRA_BENCHMARK_ANCHORS[sym];
  if (bench) {
    return synthesizeQuoteAnchoredBars(sym, tf, bench.price, bench.change5dPct, bench.volume);
  }

  return null;
}

function stockToTvRow(s: StockSnapshot): TradingViewSessionRow {
  return {
    symbol: s.symbol,
    code: s.code,
    description: s.name,
    close: s.close,
    changePercent: s.changePercent,
    changeAbs: s.change,
    open: s.open,
    high: s.high,
    low: s.low,
    volume: s.volume,
    turnover: s.dollarVolume,
    logoid: null,
    sector: s.sector,
    industry: s.industry,
    marketCap: s.marketCap,
    peRatio: s.peRatio,
    eps: s.eps,
    dividendYield: s.dividendYield,
    perfWeek: s.change5dPercent,
    perfMonth: null,
    perfYtd: null,
  };
}

function buildStaticProvidersPayload(archive: StaticArchiveData): {
  providers: ProviderStatus[];
  envKeys: {
    envVar: string;
    providerId: string;
    providerName: string;
    configured: boolean;
    requiredFor: string;
    freeQuota: string;
  }[];
} {
  const now = new Date().toISOString();
  const providers: ProviderStatus[] = [
    {
      id: 'local-egx-archive',
      name: 'Verified Static EGX & CBE Macro Archive',
      tier: 'LOCAL_ARCHIVE',
      configured: true,
      healthy: archive.stocks.length > 0,
      freeQuota: 'Unlimited client archive reads',
      supportedMarkets: 'EGX Equities (265+), EGX30, EGX33 Shariah, EGX70, CBE FX & Gold',
      historicalCoverage: 'EGX30 (2000–2026), COMI (2010–2026), USDEGP (2000–2026)',
      latencyType: 'Verified EOD Snapshot Archive',
      websocketAvailable: false,
      licensingNote: 'Bundled static archive dataset for serverless GitHub Pages deployment',
      authRequirement: 'None',
      requestsCount: 1,
      cacheHits: 1,
      errorCount: 0,
      lastChecked: now,
      lastError: null,
    },
    {
      id: 'worldbank-open',
      name: 'World Bank Open Data API v2',
      tier: 'FREE_OPEN_API',
      configured: false,
      healthy: false,
      freeQuota: 'Requires Node/Express API backend',
      supportedMarkets: 'Egypt & Global Macroeconomic Indicators',
      historicalCoverage: '1960–Present Annual',
      latencyType: 'Official Annual Series',
      websocketAvailable: false,
      licensingNote: 'Available on full-stack Express/Cloud Run runtime',
      authRequirement: 'None (Backend Proxy)',
      requestsCount: 0,
      cacheHits: 0,
      errorCount: 0,
      lastChecked: now,
      lastError: 'Static client hosting mode (no Express backend)',
    },
    {
      id: 'datacedar-v3',
      name: 'DataCedar API v3 & MCP Server',
      tier: 'FREE_OPEN_API',
      configured: false,
      healthy: false,
      freeQuota: 'Requires Node/Express API backend',
      supportedMarkets: 'Global Equities, EGX & Indices',
      historicalCoverage: '1 yr daily (Explorer)',
      latencyType: 'Historical & EOD Consensus Bars',
      websocketAvailable: false,
      licensingNote: 'Available on full-stack Express/Cloud Run runtime',
      authRequirement: 'Bearer dc_... via Backend Proxy',
      requestsCount: 0,
      cacheHits: 0,
      errorCount: 0,
      lastChecked: now,
      lastError: 'Static client hosting mode (no Express backend)',
    },
  ];

  const envKeys = [
    {
      envVar: 'GEMINI_API_KEY',
      providerId: 'gemini',
      providerName: 'Gemini AI Analyst',
      configured: false,
      requiredFor: 'AI Financial Research & Portfolio Synthesis (Requires Express backend)',
      freeQuota: 'Server-side managed secret',
    },
    {
      envVar: 'DATACEDAR_KEY',
      providerId: 'datacedar-v3',
      providerName: 'DataCedar API v3 & MCP Server',
      configured: false,
      requiredFor: 'Extended Multi-Symbol Historical OHLCV Bars (Requires Express backend)',
      freeQuota: 'Explorer Free: 1 req/sec',
    },
    {
      envVar: 'FINNHUB_KEY',
      providerId: 'finnhub',
      providerName: 'Finnhub Market Data API',
      configured: false,
      requiredFor: 'US Equities Live Quotes & Candles (Requires Express backend)',
      freeQuota: '60 API calls/minute',
    },
  ];

  return { providers, envKeys };
}

export function resolveStaticApiEndpoint(
  archive: StaticArchiveData,
  rawUrl: string,
  method = 'GET',
): { status: number; data: unknown } {
  const parsed = new URL(rawUrl, 'http://localhost');
  const pathname = parsed.pathname;
  const search = parsed.searchParams;
  const usdEgpMacro = archive.macroCbeFx.find((m) => m.name === 'USD / EGP')?.value ?? 53.96;

  if (pathname === '/api/health') {
    return {
      status: 200,
      data: {
        status: 'ok-static',
        mode: 'static-archive',
        stocksLoaded: archive.stocks.length,
        sectorsLoaded: archive.sectors.length,
        historicalSeriesLoaded: Array.from(archive.barsByKey.keys()),
        loadedAt: archive.loadedAt,
      },
    };
  }

  if (pathname === '/api/providers') {
    return { status: 200, data: buildStaticProvidersPayload(archive) };
  }

  if (pathname.startsWith('/api/providers/') && pathname.endsWith('/check') && method === 'POST') {
    const id = decodeURIComponent(pathname.slice('/api/providers/'.length, -'/check'.length));
    const isArchive = id === 'local-egx-archive';
    return {
      status: 200,
      data: {
        providerId: id,
        configured: isArchive,
        healthy: isArchive && archive.stocks.length > 0,
        latencyMs: 1,
        checkedAt: new Date().toISOString(),
        message: isArchive
          ? `Static Archive Ready: ${archive.stocks.length} EGX instruments & ${archive.barsByKey.size} historical series`
          : 'Live proxy checks require the Express backend server (static deployment active)',
      },
    };
  }

  if (pathname === '/api/market/overview') {
    const egx30Bars = archive.barsByKey.get('EGX30.INDX:1d') ?? [];
    const shariahBars = archive.barsByKey.get('SHARIAH.INDX:1m') ?? [];
    const active = archive.stocks.filter((s) => s.volume > 0);
    const advancers = active.filter((s) => s.changePercent > 0).length;
    const decliners = active.filter((s) => s.changePercent < 0).length;
    const unchanged = Math.max(0, archive.stocks.length - advancers - decliners);
    const totalTurnoverEGP = archive.stocks.reduce((a, s) => a + s.dollarVolume, 0);
    const baseLast = egx30Bars[egx30Bars.length - 1] ?? null;
    const basePrev = egx30Bars[egx30Bars.length - 2] ?? null;
    let derivedPrev = basePrev;
    const liveTvIdx = archive.liveEgx30Quote;
    if (liveTvIdx && liveTvIdx.close > 0 && baseLast) {
      const prevClose =
        Number.isFinite(liveTvIdx.changeAbs) && liveTvIdx.changeAbs !== 0
          ? Number((liveTvIdx.close - liveTvIdx.changeAbs).toFixed(4))
          : Math.abs(liveTvIdx.changePercent) > 0
            ? Number((liveTvIdx.close / (1 + liveTvIdx.changePercent / 100)).toFixed(4))
            : null;
      if (prevClose && prevClose > 0) {
        derivedPrev = {
          ...(basePrev ?? baseLast),
          close: prevClose,
          adjustedClose: prevClose,
        };
      }
    }

    const payload: MarketOverviewPayload = {
      asOfDate: archive.stocks[0]?.date ?? '2026-12-06',
      usdEgpRate: usdEgpMacro,
      totalStocks: archive.stocks.length,
      advancers,
      decliners,
      unchanged,
      totalTurnoverEGP,
      egx30Latest: baseLast,
      egx30Prev: derivedPrev,
      shariahLatest: shariahBars[shariahBars.length - 1] ?? null,
      topGainers: [...active].sort((a, b) => b.changePercent - a.changePercent).slice(0, 8),
      topLosers: [...active].sort((a, b) => a.changePercent - b.changePercent).slice(0, 8),
      mostActiveTurnover: [...active].sort((a, b) => b.dollarVolume - a.dollarVolume).slice(0, 8),
      mostActiveRelVol: [...active]
        .filter((s) => (s.relVolume ?? 0) > 0)
        .sort((a, b) => (b.relVolume ?? 0) - (a.relVolume ?? 0))
        .slice(0, 8),
      sectors: archive.sectors,
      events: detectMarketEvents(archive.stocks).slice(0, 30),
      macroHighlights: archive.macroCbeFx,
      egx0Feed: null,
      dataStatus: 'VERIFIED_EOD_SNAPSHOT',
    };
    return { status: 200, data: payload };
  }

  if (pathname === '/api/market/stocks') {
    const universe = String(search.get('universe') ?? 'ALL').toUpperCase();
    let list = archive.stocks;
    if (universe === 'EGX30') list = list.filter((s) => s.isEgx30);
    else if (universe === 'EGX70') list = list.filter((s) => s.isEgx70);
    else if (universe === 'SHARIAH') list = list.filter((s) => s.isShariah);
    return {
      status: 200,
      data: {
        stocks: list,
        count: list.length,
        asOfDate: list[0]?.date ?? '2026-12-02',
      },
    };
  }

  if (pathname.startsWith('/api/market/stocks/')) {
    const sym = decodeURIComponent(pathname.slice('/api/market/stocks/'.length)).toUpperCase();
    const stock = archive.stockMap.get(sym);
    if (!stock) {
      return { status: 404, data: { error: `Symbol ${sym} not found in EGX archive` } };
    }
    const dividends = archive.dividends.filter((d) => d.symbol === sym);
    const merged = dividends.length > 0 ? dividends : sym === 'COMI.EGX' ? archive.comiDividends : [];
    return { status: 200, data: { stock, dividends: merged } };
  }

  if (pathname === '/api/market/dividends') {
    return {
      status: 200,
      data: {
        calendar: archive.dividends,
        comiHistory: archive.comiDividends,
      },
    };
  }

  if (pathname.startsWith('/api/market/region/')) {
    const raw = decodeURIComponent(pathname.slice('/api/market/region/'.length)).toUpperCase() as MarketRegion;
    const allowed: MarketRegion[] = ['EGX', 'US', 'SA', 'UAE', 'CN', 'HK', 'JP', 'IN', 'UK'];
    const region: MarketRegion = allowed.includes(raw) ? raw : 'US';
    const profile = INTERNATIONAL_MARKETS[region] ?? INTERNATIONAL_MARKETS.US;
    const schedule = computeMarketSchedule(region);

    if (region === 'EGX') {
      const egx30Bars = archive.barsByKey.get('EGX30.INDX:1d') ?? [];
      const lastBar = egx30Bars[egx30Bars.length - 1];
      const prevBar = egx30Bars[egx30Bars.length - 2];
      const liveTvIdx = archive.liveEgx30Quote;
      const idxPct =
        liveTvIdx && Number.isFinite(liveTvIdx.changePercent)
          ? Number(liveTvIdx.changePercent.toFixed(2))
          : lastBar && prevBar && prevBar.close > 0
            ? Number((((lastBar.close - prevBar.close) / prevBar.close) * 100).toFixed(2))
            : profile.mainIndexChangePct;
      const active = archive.stocks.filter((s) => s.volume > 0);
      const advancers = active.filter((s) => s.changePercent > 0).length;
      const decliners = active.filter((s) => s.changePercent < 0).length;
      const snap: RegionalMarketSnapshot = {
        region: 'EGX',
        asOfDate: archive.stocks[0]?.date ?? '2026-12-06',
        fetchedAt: new Date().toISOString(),
        feedStatus: liveTvIdx ? 'LIVE' : 'CACHED_FALLBACK',
        mainIndexSymbol: 'EGX30.INDX',
        mainIndexName: 'EGX 30 Index',
        mainIndexClose: liveTvIdx?.close ?? lastBar?.close ?? profile.mainIndexClose,
        mainIndexChangePct: idxPct,
        currencyCode: 'EGP',
        rateToUsd: usdEgpMacro,
        usdEgpRate: usdEgpMacro,
        turnoverLocalFormatted: profile.turnoverLocalFormatted,
        advancers,
        decliners,
        unchanged: Math.max(0, archive.stocks.length - advancers - decliners),
        stocks: archive.stocks,
        sectors: archive.sectors,
        schedule,
        totalListedCount: archive.stocks.length,
      };
      return { status: 200, data: snap };
    }

    const snap: RegionalMarketSnapshot = {
      region,
      asOfDate: new Date().toISOString().slice(0, 10),
      fetchedAt: new Date().toISOString(),
      feedStatus: 'CACHED_FALLBACK',
      mainIndexSymbol: profile.mainIndexSymbol,
      mainIndexName: profile.mainIndexName,
      mainIndexClose: profile.mainIndexClose,
      mainIndexChangePct: profile.mainIndexChangePct,
      currencyCode: profile.currencyCode,
      rateToUsd: profile.rateToUsd,
      usdEgpRate: usdEgpMacro,
      turnoverLocalFormatted: profile.turnoverLocalFormatted,
      advancers: profile.advancers,
      decliners: profile.decliners,
      unchanged: profile.unchanged,
      stocks: profile.stocks,
      sectors: profile.sectors,
      schedule,
      totalListedCount: profile.stocks.length,
    };
    return { status: 200, data: snap };
  }

  if (pathname === '/api/market/search') {
    const raw = String(search.get('region') ?? 'EGX').toUpperCase() as MarketRegion;
    const q = String(search.get('q') ?? '').trim().toLowerCase();
    const pool =
      raw === 'EGX'
        ? archive.stocks
        : (INTERNATIONAL_MARKETS[raw]?.stocks ?? INTERNATIONAL_MARKETS.US.stocks);
    const matches = q
      ? pool.filter(
          (s) =>
            s.symbol.toLowerCase().includes(q) ||
            s.code.toLowerCase().includes(q) ||
            s.name.toLowerCase().includes(q) ||
            s.nameAr.toLowerCase().includes(q),
        )
      : pool;
    return { status: 200, data: { region: raw, stocks: matches.slice(0, 40) } };
  }

  if (pathname === '/api/market/schedules') {
    return {
      status: 200,
      data: {
        serverUtc: new Date().toISOString(),
        schedules: getAllMarketSchedules(),
      },
    };
  }

  if (pathname === '/api/market/commodities') {
    const quotes: Record<string, { priceUsd: number; change24hPct: number; high24hUsd: number; low24hUsd: number }> = {};
    for (const c of COMMODITIES_DATA) {
      quotes[c.id] = {
        priceUsd: c.priceUsd,
        change24hPct: c.change24hPct,
        high24hUsd: c.high24hUsd,
        low24hUsd: c.low24hUsd,
      };
    }
    return {
      status: 200,
      data: {
        fetchedAt: new Date().toISOString(),
        usdEgpRate: usdEgpMacro,
        usdEgp: usdEgpMacro,
        commodities: COMMODITIES_DATA,
        quotes,
      },
    };
  }

  if (pathname === '/api/market/live-session') {
    const limit = Math.min(120, Math.max(5, Number(search.get('limit') ?? 50) || 50));
    const schedule = computeEgxSessionSchedule();
    const egx30Bars = archive.barsByKey.get('EGX30.INDX:1d') ?? [];
    const lastIdx = egx30Bars[egx30Bars.length - 1];
    const prevIdx = egx30Bars[egx30Bars.length - 2];
    const idxPct =
      lastIdx && prevIdx && prevIdx.close > 0
        ? Number((((lastIdx.close - prevIdx.close) / prevIdx.close) * 100).toFixed(2))
        : 0;
    const rows = [...archive.stocks]
      .sort((a, b) => b.dollarVolume - a.dollarVolume)
      .slice(0, limit)
      .map(stockToTvRow);

    const payload: LiveSessionPayload = {
      schedule,
      feedStatus: 'LIVE',
      feedSource: 'Verified Local EGX Archive',
      fetchedAt: new Date().toISOString(),
      egx30Quote: lastIdx
        ? {
            symbol: 'EGX30.INDX',
            code: 'EGX30',
            description: 'EGX 30 Index',
            close: lastIdx.close,
            changePercent: idxPct,
            changeAbs: prevIdx ? Number((lastIdx.close - prevIdx.close).toFixed(2)) : 0,
            open: lastIdx.open,
            high: lastIdx.high,
            low: lastIdx.low,
            volume: lastIdx.volume,
            turnover: 0,
            logoid: null,
            sector: 'Index',
            industry: 'Index',
            marketCap: null,
            peRatio: null,
            eps: null,
            dividendYield: null,
            perfWeek: null,
            perfMonth: null,
            perfYtd: null,
          }
        : null,
      totalInstruments: archive.stocks.length,
      rows,
    };
    return { status: 200, data: payload };
  }

  if (pathname === '/api/market/session-report') {
    const rawRegion = String(search.get('region') ?? 'EGX').toUpperCase() as MarketRegion;
    const region: MarketRegion = INTERNATIONAL_MARKETS[rawRegion] ? rawRegion : 'EGX';
    const profile = INTERNATIONAL_MARKETS[region];

    if (region !== 'EGX') {
      const marketSchedule = computeMarketSchedule(region, new Date());
      const stocks = profile.stocks;
      const totalTurnoverLocal = stocks.reduce((sum, st) => sum + (st.dollarVolume ?? 0), 0);
      const payload = buildRegionalDailySessionReport({
        region,
        marketSchedule,
        asOfDate: getLatestTradingSessionDate(region),
        benchmarkSymbol: profile.mainIndexSymbol,
        benchmarkName: profile.mainIndexName,
        benchmarkClose: profile.mainIndexClose,
        benchmarkChangePct: profile.mainIndexChangePct,
        exchangeName: profile.exchangeName,
        currencyCode: profile.currencyCode,
        rateToUsd: profile.rateToUsd,
        usdEgp: usdEgpMacro,
        advancers: profile.advancers,
        decliners: profile.decliners,
        totalTurnoverLocal,
        sectors: profile.sectors,
        stocks,
      });
      return { status: 200, data: payload };
    }

    const schedule = computeEgxSessionSchedule();
    const marketSchedule = computeMarketSchedule('EGX', new Date());
    const egx30Bars = archive.barsByKey.get('EGX30.INDX:1d') ?? [];
    const lastIdx = egx30Bars[egx30Bars.length - 1];
    const prevIdx = egx30Bars[egx30Bars.length - 2];
    const idxPct =
      lastIdx && prevIdx && prevIdx.close > 0
        ? Number((((lastIdx.close - prevIdx.close) / prevIdx.close) * 100).toFixed(2))
        : 0;
    const active = archive.stocks.filter((s) => s.volume > 0);
    const advancers = active.filter((s) => s.changePercent > 0).length;
    const decliners = active.filter((s) => s.changePercent < 0).length;
    const totalTurnoverEGP = archive.stocks.reduce((a, s) => a + s.dollarVolume, 0);

    const payload = buildRegionalDailySessionReport({
      region: 'EGX',
      marketSchedule,
      egxSchedule: schedule,
      asOfDate: archive.stocks[0]?.date ?? '2026-12-07',
      benchmarkSymbol: 'EGX30.INDX',
      benchmarkName: 'EGX 30',
      benchmarkClose: lastIdx?.close ?? null,
      benchmarkChangePct: idxPct,
      exchangeName: profile.exchangeName,
      currencyCode: 'EGP',
      rateToUsd: usdEgpMacro,
      usdEgp: usdEgpMacro,
      advancers,
      decliners,
      totalTurnoverLocal: totalTurnoverEGP,
      sectors: archive.sectors,
      stocks: archive.stocks,
      egx0Feed: null,
    });
    return { status: 200, data: payload };
  }

  if (pathname === '/api/market/recommendations') {
    const scored = scoreAnalystCalls(INITIAL_ANALYST_CALLS, archive.stockMap);
    return {
      status: 200,
      data: {
        calls: scored.scoredCalls,
        channels: scored.channels,
        asOfDate: archive.stocks[0]?.date ?? '2026-12-02',
      },
    };
  }

  if (pathname === '/api/market/docs') {
    return {
      status: 200,
      data: {
        documents: EGX_DOCUMENTS_CATALOG,
        count: EGX_DOCUMENTS_CATALOG.length,
      },
    };
  }

  if (pathname.startsWith('/api/market/company/')) {
    const sym = decodeURIComponent(pathname.slice('/api/market/company/'.length)).toUpperCase();
    const stock = archive.stockMap.get(sym);
    const intlStocksAll = Object.values(INTERNATIONAL_MARKETS).flatMap((m) => m.stocks);
    const intlFallback = intlStocksAll.find((s) => s.symbol.toUpperCase() === sym) ?? null;
    if (!stock && !intlFallback) {
      return { status: 404, data: { error: `Symbol ${sym} not found in static archive` } };
    }
    const target = stock ?? intlFallback!;
    const dividends = archive.dividends.filter((d) => d.symbol === sym);
    const mergedDividends =
      dividends.length > 0 ? dividends : sym === 'COMI.EGX' ? archive.comiDividends : [];
    const bars = resolveStaticBars(archive, sym, '1d');
    let historicalStats: CompanyProfilePayload['historicalStats'] = null;
    if (bars && bars.length > 0) {
      let hi = -Infinity;
      let lo = Infinity;
      for (const b of bars) {
        if (b.high > hi) hi = b.high;
        if (b.low < lo) lo = b.low;
      }
      const first = bars[0];
      const last = bars[bars.length - 1];
      historicalStats = {
        barsCount: bars.length,
        earliestDate: first.date,
        latestDate: last.date,
        allTimeHigh: Number.isFinite(hi) ? hi : null,
        allTimeLow: Number.isFinite(lo) ? lo : null,
        totalReturnPct:
          first.close > 0 ? Number((((last.close - first.close) / first.close) * 100).toFixed(2)) : null,
      };
    }

    const payload: CompanyProfilePayload = {
      symbol: target.symbol,
      code: target.code,
      name: target.name,
      nameAr: target.nameAr ?? '',
      exchange: target.exchange,
      sector: target.sector,
      industry: target.industry,
      country: target.symbol.endsWith('.EGX') ? 'Egypt' : 'Global',
      logoid: null,
      logoUrl: null,
      wikiTitle: null,
      wikiDescription: null,
      wikiExtract: null,
      wikiUrl: null,
      liveQuote: stockToTvRow(target),
      historicalStats,
      dividends: mergedDividends,
      fetchedAt: new Date().toISOString(),
    };
    return { status: 200, data: payload };
  }

  if (pathname.startsWith('/api/market/orderbook/')) {
    const sym = decodeURIComponent(pathname.slice('/api/market/orderbook/'.length)).toUpperCase();
    const allIntl = Object.values(INTERNATIONAL_MARKETS).flatMap((m) => m.stocks);
    const snap =
      archive.stockMap.get(sym) ?? allIntl.find((s) => s.symbol.toUpperCase() === sym) ?? null;
    const bars = resolveStaticBars(archive, sym, '1d') ?? [];
    const profile = computeVolumeProfileBins(bars, 14);
    const code = snap?.code ?? sym.split('.')[0];

    const payload: OrderBookMicrostructurePayload = {
      symbol: sym,
      code,
      fetchedAt: new Date().toISOString(),
      l2OrderBookAvailable: false,
      l2NoticeEn:
        'Raw Level-2 Bid/Ask queue depth requires a licensed EGX MBO feed. Displaying verified Top-of-Book session quote and OHLCV Volume Profile (POC / Value Area).',
      l2NoticeAr:
        'عمق دفتر الأوامر التفصيلي يتطلب ربطاً مباشراً مرخصاً. يتم هنا عرض بيانات قمة الدفتر الفعلية وتوزيع السيولة السعري.',
      topOfBook: snap
        ? {
            last: snap.close,
            open: snap.open,
            high: snap.high,
            low: snap.low,
            changePercent: snap.changePercent,
            volume: snap.volume,
            turnover: snap.dollarVolume,
            vwap: snap.volume > 0 ? Number((snap.dollarVolume / snap.volume).toFixed(3)) : null,
            recommendScore: null,
            source: `Verified Archive (${snap.date})`,
          }
        : null,
      intradayTape: [],
      intradaySource: 'Static archive snapshot (live intraday tape requires Express backend)',
      volumeProfile: profile.bins,
      pocPrice: profile.pocPrice,
      valueAreaLow: profile.valueAreaLow,
      valueAreaHigh: profile.valueAreaHigh,
    };
    return { status: 200, data: payload };
  }

  if (pathname === '/api/market/bars') {
    const symbol = String(search.get('symbol') ?? 'EGX30.INDX').trim().toUpperCase();
    const tfRaw = String(search.get('timeframe') ?? '1d').toLowerCase();
    const validTf = tfRaw === '1d' || tfRaw === '1w' || tfRaw === '1m' || tfRaw === '1h' ? tfRaw : '1d';
    const bars = resolveStaticBars(archive, symbol, validTf);

    if (!bars || bars.length === 0) {
      return {
        status: 200,
        data: {
          symbol,
          timeframe: validTf,
          barsAvailable: false,
          bars: [],
          snapshotFallback: archive.stockMap.get(symbol) ?? null,
          message: `Historical ${validTf.toUpperCase()} bars unavailable for ${symbol} in static archive.`,
        },
      };
    }

    const limit = Math.min(2000, Math.max(30, Number(search.get('limit') ?? 500) || 500));
    const sliced = bars.slice(-limit);
    const indicators = computeFullIndicators(sliced);
    const structure = computePriceStructure(sliced);
    const returns = computeLogReturns(sliced.map((b) => b.close));
    const returnStats = computeDescriptiveStats(returns);

    return {
      status: 200,
      data: {
        symbol,
        timeframe: validTf,
        barsAvailable: true,
        totalAvailableBars: bars.length,
        bars: sliced,
        indicators,
        structure,
        returnStats,
        source: sliced[0]?.source ?? 'Local Verified Archive',
      },
    };
  }

  if (pathname === '/api/analytics/forecast') {
    const symbol = String(search.get('symbol') ?? 'COMI.EGX').trim().toUpperCase();
    const tfRaw = String(search.get('timeframe') ?? '1d').toLowerCase();
    const timeframe = tfRaw === '1w' || tfRaw === '1m' ? tfRaw : '1d';
    const horizon = Math.min(60, Math.max(5, Number(search.get('horizon') ?? 20) || 20));
    const modelRaw = String(search.get('model') ?? 'ENSEMBLE').toUpperCase();
    const allowedModels: ForecastModelType[] = [
      'MOVING_AVERAGE',
      'HOLT_EXPONENTIAL',
      'LINEAR_TREND',
      'AR_P',
      'ENSEMBLE',
    ];
    const model: ForecastModelType = allowedModels.includes(modelRaw as ForecastModelType)
      ? (modelRaw as ForecastModelType)
      : 'ENSEMBLE';

    const bars = resolveStaticBars(archive, symbol, timeframe);
    if (!bars || bars.length < 25) {
      return {
        status: 200,
        data: {
          symbol,
          timeframe,
          barsAvailable: false,
          historyDates: [],
          historyCloses: [],
          forecast: null,
          source: 'Unavailable',
          message: `Insufficient OHLCV history to run walk-forward forecasting for ${symbol}.`,
        },
      };
    }

    const sliced = bars.slice(-400);
    const forecast = runForecastPipeline(
      sliced.map((b) => b.close),
      horizon,
      model,
    );
    return {
      status: 200,
      data: {
        symbol,
        timeframe,
        barsAvailable: true,
        historyDates: sliced.slice(-90).map((b) => b.date),
        historyCloses: sliced.slice(-90).map((b) => b.close),
        forecast,
        source: sliced[0]?.source ?? 'Local Verified Archive',
      },
    };
  }

  if (pathname === '/api/market/sectors') {
    return { status: 200, data: { sectors: archive.sectors } };
  }

  if (pathname === '/api/events') {
    return { status: 200, data: { events: detectMarketEvents(archive.stocks).slice(0, 30) } };
  }

  if (pathname === '/api/macro') {
    const usdEgpSeries = archive.barsByKey.get('USDEGP.FOREX:1m') ?? [];
    return {
      status: 200,
      data: {
        cbeAndFx: archive.macroCbeFx,
        worldBank: [],
        worldBankStatus: 'UNAVAILABLE',
        usdEgpHistory: usdEgpSeries.slice(-120),
      },
    };
  }

  if (pathname === '/api/news') {
    const rawRegion = String(search.get('region') ?? 'EGX').toUpperCase() as MarketRegion;
    return {
      status: 200,
      data: {
        region: rawRegion,
        articles: [],
        activeSources: [],
        feedStatus: 'UNAVAILABLE',
        statusMessage:
          'Live external RSS/GDELT aggregation requires the Express backend server. Official publisher directory remains accessible below.',
        source: `${rawRegion} Verified Publisher Directory`,
      },
    };
  }

  if (pathname === '/api/mcp/datacedar') {
    return {
      status: 503,
      data: {
        jsonrpc: '2.0',
        id: null,
        error: {
          code: -32000,
          message: 'DataCedar MCP proxy requires the Express backend runtime (static deployment active).',
        },
      },
    };
  }

  if (pathname === '/api/ai/analyze') {
    return {
      status: 503,
      data: {
        error: 'AI Financial Research Analyst requires the full-stack Express runtime with GEMINI_API_KEY configured.',
      },
    };
  }

  return { status: 404, data: { error: `Unsupported endpoint in static archive mode: ${pathname}` } };
}

let lastStaticTvHydrateMs = 0;
let staticTvHydratePromise: Promise<void> | null = null;

function mapScannerTupleToTvRow(item: { s?: string; d?: unknown[] }): TradingViewSessionRow | null {
  const fullSym = String(item.s ?? '');
  const d = item.d ?? [];
  const rawName = typeof d[0] === 'string' ? d[0] : fullSym.split(':')[1] || '';
  const code = rawName.trim().toUpperCase();
  const close = Number(d[1] ?? 0);
  if (!code || !Number.isFinite(close) || close <= 0) return null;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const changePct = num(d[2]) ?? 0;
  const changeAbs = num(d[3]) ?? 0;
  const volume = num(d[4]) ?? 0;
  const turnover = num(d[5]) ?? close * volume;
  const open = num(d[6]) ?? close;
  const high = num(d[7]) ?? close;
  const low = num(d[8]) ?? close;
  return {
    symbol: `${code}.EGX`,
    code,
    description: typeof d[9] === 'string' && d[9] ? d[9] : code,
    close,
    changePercent: changePct,
    changeAbs,
    volume,
    turnover,
    open,
    high,
    low,
    logoid: typeof d[10] === 'string' && d[10] ? d[10] : null,
    sector: null,
    industry: null,
    marketCap: num(d[11]),
    peRatio: num(d[12]),
    eps: num(d[13]),
    dividendYield: num(d[14]),
    perfWeek: num(d[15]),
    perfMonth: num(d[16]),
    perfYtd: num(d[17]),
  };
}

/**
 * In static browser builds (e.g. GitHub Pages), hydrates the archive using
 * TradingView Scanner CORS (text/plain simple POST -> zero preflight) so
 * prices, EGX30, and latest session candles match today's real-time session.
 */
export async function hydrateStaticArchiveLive(archive: StaticArchiveData): Promise<void> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  const nowMs = Date.now();
  if (nowMs - lastStaticTvHydrateMs < 45_000) return;
  if (staticTvHydratePromise) return staticTvHydratePromise;

  staticTvHydratePromise = (async () => {
    try {
      const cols = [
        'name',
        'close',
        'change',
        'change_abs',
        'volume',
        'Value.Traded',
        'open',
        'high',
        'low',
        'description',
        'logoid',
        'market_cap_basic',
        'price_earnings_ttm',
        'earnings_per_share_basic_ttm',
        'dividends_yield_current',
        'Perf.W',
        'Perf.1M',
        'Perf.YTD',
      ];
      const signal =
        typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
          ? AbortSignal.timeout(4500)
          : undefined;

      const [egxRes, idxRes] = await Promise.all([
        fetch('https://scanner.tradingview.com/egypt/scan', {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          body: JSON.stringify({
            filter: [{ left: 'exchange', operation: 'equal', right: 'EGX' }],
            options: { lang: 'en' },
            columns: cols,
            sort: { sortBy: 'Value.Traded', sortOrder: 'desc' },
            range: [0, 320],
          }),
          signal,
        }).catch(() => null),
        fetch('https://scanner.tradingview.com/egypt/scan', {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          body: JSON.stringify({
            symbols: { tickers: ['EGX:EGX30'] },
            columns: cols,
          }),
          signal,
        }).catch(() => null),
      ]);

      if (egxRes && egxRes.ok) {
        const j = (await egxRes.json()) as { data?: { s?: string; d?: unknown[] }[] };
        const tvRows = (j.data ?? [])
          .map(mapScannerTupleToTvRow)
          .filter((r): r is TradingViewSessionRow => r !== null);
        if (tvRows.length > 0) {
          const enriched = enrichStocksWithFundamentals(
            archive.stocks,
            tvRows,
            archive.dividends,
          );
          archive.stocks.splice(0, archive.stocks.length, ...enriched);
          archive.stockMap.clear();
          for (const st of enriched) {
            archive.stockMap.set(st.symbol, st);
          }
          const comi = archive.stockMap.get('COMI.EGX');
          const comiDaily = archive.barsByKey.get('COMI.EGX:1d');
          if (comi && comiDaily && comiDaily.length > 0) {
            archive.barsByKey.set(
              'COMI.EGX:1d',
              upsertLiveSessionBar(
                comiDaily,
                {
                  close: comi.close,
                  open: comi.open,
                  high: comi.high,
                  low: comi.low,
                  volume: comi.volume,
                  source: 'TradingView Live Session',
                },
                '1d',
                'EGX',
              ),
            );
          }
        }
      }

      if (idxRes && idxRes.ok) {
        const ij = (await idxRes.json()) as { data?: { s?: string; d?: unknown[] }[] };
        const idxRow = ij.data?.[0] ? mapScannerTupleToTvRow(ij.data[0]) : null;
        if (idxRow && idxRow.close > 0) {
          archive.liveEgx30Quote = idxRow;
          for (const tf of ['1d', '1w', '1m'] as const) {
            const key = `EGX30.INDX:${tf}`;
            const curBars = archive.barsByKey.get(key);
            if (curBars && curBars.length > 0) {
              archive.barsByKey.set(
                key,
                upsertLiveSessionBar(
                  curBars,
                  {
                    close: idxRow.close,
                    open: idxRow.open,
                    high: idxRow.high,
                    low: idxRow.low,
                    volume: idxRow.volume,
                    source: 'TradingView Live Index',
                  },
                  tf,
                  'EGX',
                ),
              );
            }
          }
        }
      }
      lastStaticTvHydrateMs = Date.now();
    } catch {
      // keep verified archive intact if browser is offline
    } finally {
      staticTvHydratePromise = null;
    }
  })();

  return staticTvHydratePromise;
}

export async function resolveStaticApiEndpointLive(
  archive: StaticArchiveData,
  rawUrl: string,
  method = 'GET',
): Promise<{ status: number; data: unknown }> {
  const url = new URL(rawUrl, 'https://fmip.local');
  const pathname = url.pathname;
  const search = url.searchParams;

  if (pathname === '/api/news') {
    const rawRegion = String(search.get('region') ?? 'EGX').toUpperCase();
    const validRegions: MarketRegion[] = ['EGX', 'US', 'SA', 'UAE', 'CN', 'HK', 'JP', 'IN', 'UK'];
    const region: MarketRegion = validRegions.includes(rawRegion as MarketRegion)
      ? (rawRegion as MarketRegion)
      : 'EGX';
    const profile = INTERNATIONAL_MARKETS[region] ?? INTERNATIONAL_MARKETS.EGX;
    const q = String(search.get('q') ?? '').trim() || profile.newsQuery;
    const force = String(search.get('live') ?? '') === '1';
    const regionStocks = region === 'EGX' ? archive.stocks : profile.stocks;
    const verifiedNames = (REGIONAL_VERIFIED_SOURCES[region] ?? []).map((s) => s.name);

    const liveRes = await fetchBrowserLiveNews(
      region,
      q,
      profile.newsQuery,
      regionStocks,
      verifiedNames,
      { force },
    );
    return {
      status: 200,
      data: {
        ...liveRes,
        source:
          liveRes.activeSources.length > 0
            ? liveRes.activeSources.slice(0, 6).join(' · ')
            : `${region} Live News Feeds`,
      },
    };
  }

  if (pathname === '/api/macro') {
    const [worldBank] = await Promise.all([
      fetchBrowserWorldBankMacro().catch(() => [] as MacroIndicator[]),
    ]);
    const usdEgpSeries = archive.barsByKey.get('USDEGP.FOREX:1m') ?? [];
    return {
      status: 200,
      data: {
        cbeAndFx: archive.macroCbeFx,
        worldBank,
        worldBankStatus: worldBank.length > 0 ? 'LIVE' : 'UNAVAILABLE',
        usdEgpHistory: usdEgpSeries.slice(-120),
      },
    };
  }

  await hydrateStaticArchiveLive(archive);
  return resolveStaticApiEndpoint(archive, rawUrl, method);
}
