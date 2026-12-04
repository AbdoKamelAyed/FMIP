import type {
  EgxSessionPhase,
  EgxSessionSchedule,
  IntradayTradePrint,
  MacroIndicator,
  NewsArticle,
  NormalizedBar,
  ProviderStatus,
  StockSnapshot,
  TradingViewSessionRow,
} from '../src/shared/types.ts';
import { FinnhubLiveAdapter } from './apiEngine/adapters/finnhubAdapter.ts';
import {
  DataCedarLiveAdapter,
  DEFAULT_DATACEDAR_KEY,
  resolveDataCedarKey,
} from './apiEngine/adapters/datacedarAdapter.ts';
import { ApiManagementEngine } from './apiEngine/engine.ts';
import { aggregateDailyBars } from '../src/engines/sessionConclusion.ts';
import type { YahooFundamentalRecord } from '../src/engines/fundamentalEnrichment.ts';
import {
  classifyNewsSentimentAndSector,
  deduplicateAndSortNews,
  formatPublishedDate,
  matchEgxSymbolsInText,
  parseRssItems,
} from '../src/engines/newsParser.ts';
import type { Egx0FeedManager } from './egx0FeedManager.ts';

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

export class ProviderManager {
  private providers: Map<string, ProviderStatus> = new Map();
  private cache: Map<string, CacheEntry<unknown>> = new Map();
  private inFlight: Map<string, Promise<unknown>> = new Map();
  private dataCedarQueue: Promise<void> = Promise.resolve();
  private lastDataCedarCallMs = 0;
  private lastGoodTvSession: {
    egx30Quote: TradingViewSessionRow | null;
    totalInstruments: number;
    rows: TradingViewSessionRow[];
  } | null = null;
  private lastGoodYahooFundamentals: Record<string, YahooFundamentalRecord> | null = null;
  private lastGoodNews: { articles: NewsArticle[]; activeSources: string[] } | null = null;
  public readonly apiEngine: ApiManagementEngine;

  constructor() {
    this.apiEngine = new ApiManagementEngine({
      l1MaxEntries: 500,
      circuitFailureThreshold: 3,
      circuitOpenDurationMs: 30_000,
      maxCloudFunctionBudgetMs: 12_000,
    });
    this.apiEngine.registerAdapter(new FinnhubLiveAdapter());
    this.apiEngine.registerAdapter(new DataCedarLiveAdapter());
    const now = new Date().toISOString();
    const list: ProviderStatus[] = [
      {
        id: 'local-egx-archive',
        name: 'Verified Local EGX & CBE Macro Archive',
        tier: 'LOCAL_ARCHIVE',
        configured: true,
        healthy: true,
        freeQuota: 'Unlimited local reads',
        supportedMarkets: 'EGX Equities (265+), EGX30, EGX33 Shariah, EGX70, CBE FX & Gold',
        historicalCoverage: 'EGX30 (2000–2026), COMI (2010–2026), USDEGP (2000–2026)',
        latencyType: 'EOD Snapshot (2026-12-02)',
        websocketAvailable: true,
        licensingNote: 'Research archive dataset; non-redistributable exchange feed',
        authRequirement: 'None',
        requestsCount: 0,
        cacheHits: 0,
        errorCount: 0,
        lastChecked: now,
        lastError: null,
      },
      {
        id: 'worldbank-open',
        name: 'World Bank Open Data API v2',
        tier: 'FREE_OPEN_API',
        configured: true,
        healthy: true,
        freeQuota: 'Unlimited public access (fair use)',
        supportedMarkets: 'Egypt & Global Macroeconomic Indicators (GDP, CPI, Unemployment)',
        historicalCoverage: '1960–Present Annual',
        latencyType: 'Official Annual Series',
        websocketAvailable: false,
        licensingNote: 'CC-BY 4.0 Open Data with World Bank attribution',
        authRequirement: 'None',
        requestsCount: 0,
        cacheHits: 0,
        errorCount: 0,
        lastChecked: now,
        lastError: null,
      },
      {
        id: 'gdelt-doc',
        name: 'GDELT Project DOC 2.0 News API',
        tier: 'FREE_OPEN_API',
        configured: true,
        healthy: true,
        freeQuota: 'Fair-use ~1 req/sec',
        supportedMarkets: 'Global & Egypt/MENA Financial News & Tone',
        historicalCoverage: 'Rolling 90 days',
        latencyType: 'Near Real-Time (~15 min lag)',
        websocketAvailable: false,
        licensingNote: 'Open research dataset; external links attributed to publishers',
        authRequirement: 'None',
        requestsCount: 0,
        cacheHits: 0,
        errorCount: 0,
        lastChecked: now,
        lastError: null,
      },
      {
        id: 'datacedar-v3',
        name: 'DataCedar API v3 & MCP Server',
        tier: 'FREE_OPEN_API',
        configured: true,
        healthy: true,
        freeQuota: 'Explorer Free: 1 req/sec, 3 symbols/req, 1yr 1d / 7d 1m',
        supportedMarkets: 'Global Equities, EGX & Indices',
        historicalCoverage: '1 yr daily (Explorer) to full listing (Quant+)',
        latencyType: 'Historical & EOD Consensus Bars',
        websocketAvailable: false,
        licensingNote: 'DataCedar price aggregate. Source-attributed historical bars for research and screening.',
        authRequirement: 'Bearer dc_... via Authorization header (MCP & REST)',
        requestsCount: 0,
        cacheHits: 0,
        errorCount: 0,
        lastChecked: now,
        lastError: null,
      },
      {
        id: 'finnhub',
        name: 'Finnhub Market Data API',
        tier: 'OPTIONAL_ENV_KEY',
        configured: Boolean(process.env.FINNHUB_KEY),
        healthy: Boolean(process.env.FINNHUB_KEY),
        freeQuota: '60 API calls/minute',
        supportedMarkets: 'US Equities, Global FX, Market News',
        historicalCoverage: '1 year free daily candles',
        latencyType: 'Real-time US / Delayed Global',
        websocketAvailable: true,
        licensingNote: 'Free tier non-commercial personal research only',
        authRequirement: 'Server env FINNHUB_KEY',
        requestsCount: 0,
        cacheHits: 0,
        errorCount: 0,
        lastChecked: now,
        lastError: process.env.FINNHUB_KEY ? null : 'FINNHUB_KEY not configured',
      },
      {
        id: 'alphavantage',
        name: 'Alpha Vantage API',
        tier: 'OPTIONAL_ENV_KEY',
        configured: Boolean(process.env.ALPHA_VANTAGE_KEY),
        healthy: Boolean(process.env.ALPHA_VANTAGE_KEY),
        freeQuota: '25 requests/day (Standard Free)',
        supportedMarkets: 'US/Global Equities, FX, Commodities',
        historicalCoverage: '20+ years daily',
        latencyType: 'EOD / 15-min Delayed',
        websocketAvailable: false,
        licensingNote: 'Non-commercial research; strict 25 req/day cap',
        authRequirement: 'Server env ALPHA_VANTAGE_KEY',
        requestsCount: 0,
        cacheHits: 0,
        errorCount: 0,
        lastChecked: now,
        lastError: process.env.ALPHA_VANTAGE_KEY ? null : 'ALPHA_VANTAGE_KEY not configured',
      },
      {
        id: 'twelvedata',
        name: 'Twelve Data API',
        tier: 'OPTIONAL_ENV_KEY',
        configured: Boolean(process.env.TWELVE_DATA_KEY),
        healthy: Boolean(process.env.TWELVE_DATA_KEY),
        freeQuota: '8 calls/min, 800 calls/day',
        supportedMarkets: 'Global Equities, Indices, FX',
        historicalCoverage: 'Multi-year daily/intraday',
        latencyType: 'Delayed Free Tier',
        websocketAvailable: false,
        licensingNote: 'Single-user non-commercial research',
        authRequirement: 'Server env TWELVE_DATA_KEY',
        requestsCount: 0,
        cacheHits: 0,
        errorCount: 0,
        lastChecked: now,
        lastError: process.env.TWELVE_DATA_KEY ? null : 'TWELVE_DATA_KEY not configured',
      },
      {
        id: 'fred',
        name: 'Federal Reserve Economic Data (FRED)',
        tier: 'OPTIONAL_ENV_KEY',
        configured: Boolean(process.env.FRED_API_KEY),
        healthy: Boolean(process.env.FRED_API_KEY),
        freeQuota: '120 calls/min',
        supportedMarkets: 'US & Global Macro Series (CPI, Fed Funds, Yields)',
        historicalCoverage: '1950s–Present',
        latencyType: 'Official Release Schedule',
        websocketAvailable: false,
        licensingNote: 'Public domain Federal Reserve attribution',
        authRequirement: 'Server env FRED_API_KEY',
        requestsCount: 0,
        cacheHits: 0,
        errorCount: 0,
        lastChecked: now,
        lastError: process.env.FRED_API_KEY ? null : 'FRED_API_KEY not configured',
      },
      {
        id: 'tradingview-egypt-scan',
        name: 'TradingView Egypt Market & Logos Feed',
        tier: 'FREE_OPEN_API',
        configured: true,
        healthy: true,
        freeQuota: 'Fair-use cached (120s TTL)',
        supportedMarkets: 'EGX Equities (290+), EGX30 Index & Official Company SVG Logos',
        historicalCoverage: 'Latest Updated Session Snapshot & Multi-Horizon Returns',
        latencyType: 'Updated Platform Snapshot / Delayed',
        websocketAvailable: false,
        licensingNote: 'Public market discovery & vector logos; non-commercial research use',
        authRequirement: 'None (Server-cached proxy)',
        requestsCount: 0,
        cacheHits: 0,
        errorCount: 0,
        lastChecked: now,
        lastError: null,
      },
      {
        id: 'wikipedia-rest',
        name: 'Wikipedia REST API v1 (Company Profiles)',
        tier: 'FREE_OPEN_API',
        configured: true,
        healthy: true,
        freeQuota: '200 req/sec (24h cached)',
        supportedMarkets: 'Verified Public Company Summaries & History',
        historicalCoverage: 'Encyclopedic corporate history',
        latencyType: 'Reference Metadata',
        websocketAvailable: false,
        licensingNote: 'CC BY-SA 4.0 Open Encyclopedia Attribution',
        authRequirement: 'None',
        requestsCount: 0,
        cacheHits: 0,
        errorCount: 0,
        lastChecked: now,
        lastError: null,
      },
      {
        id: 'yahoo-egx-chart',
        name: 'Yahoo Finance EGX Historical & Intraday (.CA)',
        tier: 'FREE_OPEN_API',
        configured: true,
        healthy: true,
        freeQuota: 'Cached per symbol/timeframe (10m–30m TTL)',
        supportedMarkets: 'All 264+ EGX Listed Equities (.CA) & EGP FX',
        historicalCoverage: '5Y Weekly/Monthly, 2Y Daily, 1M Hourly & 5m Intraday',
        latencyType: 'Updated Session & Intraday Bars',
        websocketAvailable: false,
        licensingNote: 'Public market research chart endpoint; source attributed',
        authRequirement: 'None (Server-cached proxy)',
        requestsCount: 0,
        cacheHits: 0,
        errorCount: 0,
        lastChecked: now,
        lastError: null,
      },
    ];

    for (const p of list) {
      this.providers.set(p.id, p);
    }
  }

  public getStatuses(): ProviderStatus[] {
    return Array.from(this.providers.values());
  }

  public recordLocalHit(): void {
    const p = this.providers.get('local-egx-archive');
    if (p) {
      p.requestsCount++;
      p.cacheHits++;
      p.lastChecked = new Date().toISOString();
    }
  }

  public async fetchWithCacheAndDedupe<T>(
    providerId: string,
    cacheKey: string,
    ttlMs: number,
    fetcher: () => Promise<T>,
    options?: { emptyTtlMs?: number },
  ): Promise<{ data: T; fromCache: boolean }> {
    const now = Date.now();
    const cached = this.cache.get(cacheKey);
    const provider = this.providers.get(providerId);

    if (cached && cached.expiresAt > now) {
      if (provider) {
        provider.cacheHits++;
        provider.lastChecked = new Date().toISOString();
      }
      return { data: cached.data as T, fromCache: true };
    }

    const existingPromise = this.inFlight.get(cacheKey);
    if (existingPromise) {
      const res = await existingPromise;
      return { data: res as T, fromCache: false };
    }

    const promise = (async () => {
      if (provider) provider.requestsCount++;
      try {
        const result = await fetcher();
        const isEmpty =
          result === null ||
          result === undefined ||
          (Array.isArray(result) && result.length === 0);
        const effectiveTtl = isEmpty ? (options?.emptyTtlMs ?? ttlMs) : ttlMs;
        if (effectiveTtl > 0) {
          this.cache.set(cacheKey, { data: result, expiresAt: Date.now() + effectiveTtl });
        }
        if (provider) {
          provider.healthy = true;
          provider.lastError = null;
          provider.lastChecked = new Date().toISOString();
        }
        return result;
      } catch (err) {
        if (provider) {
          provider.errorCount++;
          provider.healthy = false;
          provider.lastError = err instanceof Error ? err.message : String(err);
          provider.lastChecked = new Date().toISOString();
        }
        throw err;
      } finally {
        this.inFlight.delete(cacheKey);
      }
    })();

    this.inFlight.set(cacheKey, promise);
    const data = await promise;
    return { data: data as T, fromCache: false };
  }

  public async fetchWorldBankEgyptMacro(): Promise<MacroIndicator[]> {
    const indicators = [
      {
        code: 'FP.CPI.TOTL.ZG',
        id: 'wb_egy_cpi',
        name: 'Egypt Inflation (Consumer Prices Annual %)',
        nameAr: 'التضخم السنوي لأسعار المستهلكين (مصر)',
        unit: '%',
      },
      {
        code: 'NY.GDP.MKTP.KD.ZG',
        id: 'wb_egy_gdp_growth',
        name: 'Egypt Real GDP Growth (Annual %)',
        nameAr: 'نمو الناتج المحلي الإجمالي الحقيقي (مصر)',
        unit: '%',
      },
      {
        code: 'SL.UEM.TOTL.ZS',
        id: 'wb_egy_unemployment',
        name: 'Egypt Unemployment Rate (% of Labor Force)',
        nameAr: 'معدل البطالة في مصر (%)',
        unit: '%',
      },
      {
        code: 'FR.INR.LEND',
        id: 'wb_egy_lending',
        name: 'Egypt Average Lending Interest Rate (%)',
        nameAr: 'متوسط سعر فائدة الإقراض (البنك الدولي)',
        unit: '%',
      },
    ];

    const { data } = await this.fetchWithCacheAndDedupe<MacroIndicator[]>(
      'worldbank-open',
      'wb:egy:macro',
      1000 * 60 * 60 * 6, // 6 hours cache
      async () => {
        const fetched = await Promise.all(
          indicators.map(async (ind): Promise<MacroIndicator | null> => {
            try {
              const url = `https://api.worldbank.org/v2/country/EGY/indicator/${ind.code}?format=json&per_page=15`;
              const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
              if (!res.ok) return null;
              const json = (await res.json()) as unknown[];
              if (!Array.isArray(json) || !Array.isArray(json[1])) return null;
              const rawSeries = (json[1] as { date?: string; value?: number | null }[])
                .filter((row) => row.value !== null && row.value !== undefined && Number.isFinite(row.value))
                .map((row) => ({ date: String(row.date), value: Number(row.value) }))
                .sort((a, b) => a.date.localeCompare(b.date));
              if (rawSeries.length === 0) return null;
              const latest = rawSeries[rawSeries.length - 1];
              const prev = rawSeries.length >= 2 ? rawSeries[rawSeries.length - 2] : null;
              return {
                id: ind.id,
                name: ind.name,
                nameAr: ind.nameAr,
                category: 'MACRO_WORLDBANK',
                value: latest.value,
                unit: ind.unit,
                date: latest.date,
                source: 'World Bank Open Data API',
                previousValue: prev?.value ?? null,
                changePct: prev ? latest.value - prev.value : null,
                history: rawSeries,
              };
            } catch {
              return null;
            }
          }),
        );
        return fetched.filter((x): x is MacroIndicator => x !== null);
      },
    );
    return data;
  }

  public async fetchGdeltMarketNews(
    query = 'Egypt economy OR EGX OR Cairo banking',
    stocks: StockSnapshot[] = [],
  ): Promise<NewsArticle[]> {
    const cleanQuery =
      query.replace(/[^\p{L}\p{N}\s()"\-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) ||
      'Egypt economy';
    const cacheKey = `gdelt:${cleanQuery.toLowerCase()}`;

    const { data } = await this.fetchWithCacheAndDedupe<NewsArticle[]>(
      'gdelt-doc',
      cacheKey,
      1000 * 60 * 15, // 15 min cache
      async () => {
        const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(
          cleanQuery,
        )}&mode=ArtList&maxrecords=24&sort=DateDesc&format=json`;
        const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
        if (!res.ok) throw new Error(`GDELT HTTP ${res.status}`);
        const json = (await res.json()) as {
          articles?: {
            url?: string;
            title?: string;
            domain?: string;
            seendate?: string;
            language?: string;
            tone?: string | number;
          }[];
        };
        const articles = json.articles ?? [];

        return articles
          .filter((a) => a.title && a.url)
          .map((a, idx) => {
            const title = String(a.title);
            let toneVal: number | null = null;
            if (typeof a.tone === 'number') toneVal = a.tone;
            else if (typeof a.tone === 'string' && a.tone.trim()) {
              const first = Number(a.tone.split(',')[0]);
              if (Number.isFinite(first)) toneVal = first;
            }
            const { sentimentLabel, relatedSector, tone } = classifyNewsSentimentAndSector(
              title,
              toneVal,
            );
            const relatedSymbols = matchEgxSymbolsInText(title, stocks);
            const seen = String(a.seendate ?? '');
            const formattedDate = formatPublishedDate(seen);

            return {
              id: `gdelt-${idx}-${seen}`,
              title,
              url: String(a.url),
              sourceDomain: String(a.domain ?? 'news'),
              publishedAt: formattedDate,
              language: String(a.language ?? 'English'),
              tone,
              sentimentLabel,
              relatedSector,
              relatedSymbols,
              dataSource: 'GDELT DOC 2.0 API',
            };
          });
      },
      { emptyTtlMs: 0 },
    );
    return data;
  }

  public async fetchAggregatedEgxNews(
    query: string,
    stocks: StockSnapshot[],
    egx0Manager?: Egx0FeedManager,
  ): Promise<{
    articles: NewsArticle[];
    activeSources: string[];
    gdeltReachable: boolean;
  }> {
    const rawQuery = query.trim() || 'Egypt economy OR EGX OR Cairo banking';
    const isDefaultQuery =
      rawQuery.toLowerCase() === 'egypt economy or egx or cairo banking' ||
      rawQuery.toLowerCase() === 'egypt economy or egx';
    const cacheKey = `news:agg:${rawQuery.toLowerCase()}`;

    try {
      const { data } = await this.fetchWithCacheAndDedupe<{
        articles: NewsArticle[];
        activeSources: string[];
        gdeltReachable: boolean;
      }>(
        'gdelt-doc',
        cacheKey,
        1000 * 60 * 10,
        async () => {
          const hasArabic = /[\u0600-\u06FF]/.test(rawQuery);
          const enSearchQuery = isDefaultQuery
            ? '("Egyptian Exchange" OR EGX30 OR "CIB Egypt" OR "Talaat Moustafa" OR "Egypt stock")'
            : hasArabic
              ? '"Egyptian Exchange" OR EGX30'
              : `(${rawQuery}) AND (Egypt OR EGX)`;
          const arSearchQuery = hasArabic
            ? `${rawQuery} البورصة`
            : isDefaultQuery
              ? '"البورصة المصرية" OR "EGX30" OR "البنك التجاري الدولي"'
              : `${rawQuery} البورصة المصرية`;

          const yahooTickers = new Set([
            'COMI.CA',
            'TMGH.CA',
            'ABUK.CA',
            'ETEL.CA',
            'HRHO.CA',
            'ORAS.CA',
            'FWRY.CA',
            'SWDY.CA',
          ]);
          const queriedCode = rawQuery.trim().replace(/\.EGX$/i, '').toUpperCase();
          if (/^[A-Z0-9]{3,6}$/.test(queriedCode)) {
            yahooTickers.add(`${queriedCode}.CA`);
          }

          const tasks = await Promise.allSettled([
            // 1. EGX0 Official RSS Feed
            egx0Manager ? egx0Manager.getFeedArticles(stocks) : Promise.resolve([]),
            // 2. Google News Egypt EN RSS
            (async (): Promise<NewsArticle[]> => {
              const url = `https://news.google.com/rss/search?q=${encodeURIComponent(
                enSearchQuery,
              )}&hl=en-US&gl=EG&ceid=EG:en`;
              const r = await fetch(url, {
                headers: { 'User-Agent': 'Mozilla/5.0 (compatible; FMIPBot/1.0)' },
                signal: AbortSignal.timeout(6000),
              });
              if (!r.ok) throw new Error(`Google News EN HTTP ${r.status}`);
              const xml = await r.text();
              return parseRssItems(xml, 'news.google.com')
                .slice(0, 35)
                .map((it, idx) => {
                  const text = `${it.title} ${it.description}`;
                  const cls = classifyNewsSentimentAndSector(text);
                  return {
                    id: `gn-en-${idx}-${formatPublishedDate(it.pubDate)}`,
                    title: it.title,
                    url: it.link,
                    sourceDomain: it.sourceDomain,
                    publishedAt: formatPublishedDate(it.pubDate),
                    language: 'English',
                    tone: cls.tone,
                    sentimentLabel: cls.sentimentLabel,
                    relatedSector: cls.relatedSector,
                    relatedSymbols: matchEgxSymbolsInText(text, stocks),
                    dataSource: 'Google News (EGX EN)',
                  };
                });
            })(),
            // 3. Google News Egypt AR RSS
            (async (): Promise<NewsArticle[]> => {
              const url = `https://news.google.com/rss/search?q=${encodeURIComponent(
                arSearchQuery,
              )}&hl=ar&gl=EG&ceid=EG:ar`;
              const r = await fetch(url, {
                headers: { 'User-Agent': 'Mozilla/5.0 (compatible; FMIPBot/1.0)' },
                signal: AbortSignal.timeout(6000),
              });
              if (!r.ok) throw new Error(`Google News AR HTTP ${r.status}`);
              const xml = await r.text();
              return parseRssItems(xml, 'news.google.com')
                .slice(0, 25)
                .map((it, idx) => {
                  const text = `${it.title} ${it.description}`;
                  const cls = classifyNewsSentimentAndSector(text);
                  return {
                    id: `gn-ar-${idx}-${formatPublishedDate(it.pubDate)}`,
                    title: it.title,
                    url: it.link,
                    sourceDomain: it.sourceDomain,
                    publishedAt: formatPublishedDate(it.pubDate),
                    language: 'Arabic',
                    tone: cls.tone,
                    sentimentLabel: cls.sentimentLabel,
                    relatedSector: cls.relatedSector,
                    relatedSymbols: matchEgxSymbolsInText(text, stocks),
                    dataSource: 'Google News (EGX AR)',
                  };
                });
            })(),
            // 4. Daily News Egypt Business RSS
            (async (): Promise<NewsArticle[]> => {
              const r = await fetch('https://www.dailynewsegypt.com/category/business/feed/', {
                headers: { 'User-Agent': 'Mozilla/5.0 (compatible; FMIPBot/1.0)' },
                signal: AbortSignal.timeout(6000),
              });
              if (!r.ok) throw new Error(`Daily News Egypt HTTP ${r.status}`);
              const xml = await r.text();
              return parseRssItems(xml, 'dailynewsegypt.com')
                .slice(0, 12)
                .map((it, idx) => {
                  const text = `${it.title} ${it.description}`;
                  const cls = classifyNewsSentimentAndSector(text);
                  return {
                    id: `dne-${idx}-${formatPublishedDate(it.pubDate)}`,
                    title: it.title,
                    url: it.link,
                    sourceDomain: 'dailynewsegypt.com',
                    publishedAt: formatPublishedDate(it.pubDate),
                    language: 'English',
                    tone: cls.tone,
                    sentimentLabel: cls.sentimentLabel,
                    relatedSector: cls.relatedSector,
                    relatedSymbols: matchEgxSymbolsInText(text, stocks),
                    dataSource: 'Daily News Egypt Business RSS',
                    summary: it.description.slice(0, 200),
                  };
                });
            })(),
            // 5. Yahoo Finance EGX (.CA) Headlines RSS
            (async (): Promise<NewsArticle[]> => {
              const url = `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(
                Array.from(yahooTickers).join(','),
              )}&region=US&lang=en-US`;
              const r = await fetch(url, {
                headers: { 'User-Agent': 'Mozilla/5.0' },
                signal: AbortSignal.timeout(5000),
              });
              if (!r.ok) throw new Error(`Yahoo RSS HTTP ${r.status}`);
              const xml = await r.text();
              return parseRssItems(xml, 'finance.yahoo.com')
                .slice(0, 15)
                .map((it, idx) => {
                  const text = `${it.title} ${it.description}`;
                  const cls = classifyNewsSentimentAndSector(text);
                  return {
                    id: `yhoo-rss-${idx}-${formatPublishedDate(it.pubDate)}`,
                    title: it.title,
                    url: it.link,
                    sourceDomain: 'finance.yahoo.com',
                    publishedAt: formatPublishedDate(it.pubDate),
                    language: 'English',
                    tone: cls.tone,
                    sentimentLabel: cls.sentimentLabel,
                    relatedSector: cls.relatedSector,
                    relatedSymbols: matchEgxSymbolsInText(text, stocks),
                    dataSource: 'Yahoo Finance (.CA) RSS',
                    summary: it.description.slice(0, 200),
                  };
                });
            })(),
            // 6. GDELT DOC 2.0 API (fast best-effort)
            this.fetchGdeltMarketNews(rawQuery, stocks),
          ]);

          const activeSources: string[] = [];
          const collected: NewsArticle[] = [];
          const labels = [
            'EGX0 RSS',
            'Google News EN',
            'Google News AR',
            'Daily News Egypt',
            'Yahoo Finance (.CA)',
            'GDELT DOC 2.0',
          ];

          tasks.forEach((res, idx) => {
            if (res.status === 'fulfilled' && res.value.length > 0) {
              activeSources.push(labels[idx]);
              collected.push(...res.value);
            }
          });

          const gdeltReachable =
            tasks[5].status === 'fulfilled' && tasks[5].value.length > 0;

          // If user entered a custom query, filter local feeds (EGX0 & DailyNewsEgypt) gently while keeping query-matched items first
          let filteredArticles = collected;
          if (!isDefaultQuery) {
            const qLower = rawQuery.toLowerCase();
            const qTokens = qLower.split(/\s+/).filter((t) => t.length >= 2);
            const matched = collected.filter((a) => {
              const hay = `${a.title} ${a.summary ?? ''} ${a.relatedSymbols.join(' ')} ${a.relatedSector}`.toLowerCase();
              return (
                a.dataSource.startsWith('Google News') ||
                a.dataSource.startsWith('GDELT') ||
                qTokens.some((tok) => hay.includes(tok))
              );
            });
            if (matched.length > 0) filteredArticles = matched;
          }

          const finalArticles = deduplicateAndSortNews(filteredArticles).slice(0, 80);
          if (finalArticles.length > 0) {
            this.lastGoodNews = { articles: finalArticles, activeSources };
          }
          return {
            articles: finalArticles,
            activeSources,
            gdeltReachable,
          };
        },
        { emptyTtlMs: 0 },
      );

      if (data.articles.length === 0 && this.lastGoodNews) {
        return {
          ...this.lastGoodNews,
          gdeltReachable: data.gdeltReachable,
        };
      }
      return data;
    } catch {
      if (this.lastGoodNews) {
        return { ...this.lastGoodNews, gdeltReachable: false };
      }
      return { articles: [], activeSources: [], gdeltReachable: false };
    }
  }

  private async fetchDataCedarWithPacing(url: string, key: string, timeoutMs = 7000): Promise<Response> {
    const run = async () => {
      let activeKey = key;
      const elapsed = Date.now() - this.lastDataCedarCallMs;
      if (elapsed < 1150) {
        await new Promise((r) => setTimeout(r, 1150 - elapsed));
      }
      this.lastDataCedarCallMs = Date.now();
      let res = await fetch(url, {
        headers: { Authorization: `Bearer ${activeKey}` },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.status === 401 && activeKey !== DEFAULT_DATACEDAR_KEY) {
        activeKey = DEFAULT_DATACEDAR_KEY;
        await new Promise((r) => setTimeout(r, 1150));
        this.lastDataCedarCallMs = Date.now();
        res = await fetch(url, {
          headers: { Authorization: `Bearer ${activeKey}` },
          signal: AbortSignal.timeout(timeoutMs),
        });
      }
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 1250));
        this.lastDataCedarCallMs = Date.now();
        res = await fetch(url, {
          headers: { Authorization: `Bearer ${activeKey}` },
          signal: AbortSignal.timeout(timeoutMs),
        });
      }
      return res;
    };

    const next = this.dataCedarQueue.then(run, run);
    this.dataCedarQueue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  public async resolveDataCedarEgxSid(codeOrSid: string, companyName?: string): Promise<string | null> {
    if (codeOrSid.includes(':')) return codeOrSid;
    const key = resolveDataCedarKey();
    if (!key) return null;
    const cleanCode = codeOrSid.replace(/\.EGX$/i, '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (!cleanCode) return null;

    const { data } = await this.fetchWithCacheAndDedupe<string | null>(
      'datacedar-v3',
      `dc:sid:${cleanCode}`,
      1000 * 60 * 60 * 24,
      async () => {
        const queries = [cleanCode];
        if (companyName) {
          const shortName = companyName
            .replace(/\(Egypt\)|\bS\.?A\.?E\.?\b/gi, '')
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .join(' ');
          if (shortName && shortName.toUpperCase() !== cleanCode) {
            queries.push(shortName);
          }
        }
        for (const q of queries) {
          const res = await this.fetchDataCedarWithPacing(
            `https://api.datacedar.com/v3/search?q=${encodeURIComponent(q)}`,
            key,
            6000,
          );
          if (!res.ok) continue;
          const json = (await res.json()) as {
            data?: { sid?: string; exchange?: string; symbol?: string; name?: string; aliases?: string[] }[];
          };
          const egxHits = (json.data ?? []).filter(
            (item) => String(item.exchange ?? '').toLowerCase() === 'egx' && item.sid,
          );
          const exactHit = egxHits.find(
            (item) =>
              String(item.symbol ?? '').toUpperCase() === cleanCode ||
              String(item.sid ?? '').toUpperCase() === `EGX:${cleanCode}` ||
              (item.aliases ?? []).some((a) => String(a).toUpperCase().includes(cleanCode)),
          );
          const chosen = exactHit ?? egxHits[0];
          if (chosen?.sid) return chosen.sid;
        }
        return null;
      },
      { emptyTtlMs: 1000 * 60 * 5 },
    );
    return data;
  }

  public async fetchDataCedarBars(
    symbolOrSid: string,
    timeframe: '1d' | '1w' | '1m' | '1h',
    companyName?: string,
  ): Promise<NormalizedBar[] | null> {
    const key = resolveDataCedarKey();
    if (!key) return null;
    const baseKey = symbolOrSid.toUpperCase();
    const mappedTf: '1d' | '1h' = timeframe === '1h' ? '1h' : '1d';

    const { data: rawBars } = await this.fetchWithCacheAndDedupe<NormalizedBar[] | null>(
      'datacedar-v3',
      `dc:raw:${baseKey}:${mappedTf}`,
      1000 * 60 * 30,
      async () => {
        const cleanCode = symbolOrSid.replace(/\.EGX$/i, '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
        const cachedSidEntry = !symbolOrSid.includes(':')
          ? this.cache.get(`dc:sid:${cleanCode}`)
          : undefined;
        const cachedSid =
          cachedSidEntry && cachedSidEntry.expiresAt > Date.now() && typeof cachedSidEntry.data === 'string'
            ? cachedSidEntry.data
            : null;

        const candidateSid = symbolOrSid.includes(':')
          ? symbolOrSid
          : cachedSid ?? `EGX:${cleanCode}`;

        const fetchForSid = async (sidToTry: string) => {
          const url = `https://api.datacedar.com/v3/stocks/${encodeURIComponent(
            sidToTry,
          )}/bars?timeframe=${mappedTf}&order=asc&limit=500`;
          return this.fetchDataCedarWithPacing(url, key, 7000);
        };

        let r = await fetchForSid(candidateSid);
        if (r.status === 404 && !symbolOrSid.includes(':') && !cachedSid) {
          const resolvedSid = await this.resolveDataCedarEgxSid(symbolOrSid, companyName);
          if (resolvedSid && resolvedSid.toLowerCase() !== candidateSid.toLowerCase()) {
            r = await fetchForSid(resolvedSid);
          }
        }
        if (r.status === 404) return null;
        if (!r.ok) {
          throw new Error(`DataCedar HTTP ${r.status}`);
        }

        const json = (await r.json()) as {
          data?: {
            ts_ms?: string | number;
            exchange_date?: string;
            open?: number | string;
            high?: number | string;
            low?: number | string;
            close?: number | string;
            volume?: number | string;
            providers?: string[];
          }[];
        };

        const seen = new Set<string>();
        const parsed: NormalizedBar[] = [];
        for (const b of json.data ?? []) {
          const ts = Number(b.ts_ms ?? 0);
          const close = Number(b.close ?? 0);
          if (!Number.isFinite(ts) || ts <= 0 || !Number.isFinite(close) || close <= 0) continue;
          const open = Number(b.open ?? close);
          const high = Number(b.high ?? Math.max(open, close));
          const low = Number(b.low ?? Math.min(open, close));
          const iso = new Date(ts).toISOString();
          const dateKey =
            mappedTf === '1h' ? `${iso.slice(0, 13)}:00` : b.exchange_date || iso.slice(0, 10);
          if (seen.has(dateKey)) continue;
          seen.add(dateKey);

          const providersNote =
            Array.isArray(b.providers) && b.providers.length > 0
              ? ` (${b.providers.slice(0, 2).join('+')})`
              : '';
          parsed.push({
            date: dateKey,
            timestamp: ts,
            open: Number.isFinite(open) ? open : close,
            high: Number.isFinite(high) ? Math.max(high, open, close) : Math.max(open, close),
            low: Number.isFinite(low) ? Math.min(low, open, close) : Math.min(open, close),
            close,
            adjustedClose: close,
            volume: Math.max(0, Math.round(Number(b.volume ?? 0) || 0)),
            source: `DataCedar API v3${providersNote}`,
          });
        }
        return parsed.length > 0 ? parsed : null;
      },
      { emptyTtlMs: 0 },
    );

    if (!rawBars || rawBars.length === 0) return null;
    if (timeframe === '1w' || timeframe === '1m') {
      return aggregateDailyBars(rawBars, timeframe);
    }
    return rawBars;
  }

  public async fetchDataCedarIntradayTape(
    symbol: string,
    companyName?: string,
  ): Promise<IntradayTradePrint[]> {
    try {
      const bars = await this.fetchDataCedarBars(symbol, '1h', companyName);
      if (!bars || bars.length === 0) return [];
      const prints: IntradayTradePrint[] = [];
      let prevClose: number | null = null;
      for (const b of bars) {
        const ref = prevClose ?? b.open;
        const changePct = ref > 0 ? ((b.close - ref) / ref) * 100 : 0;
        const direction: IntradayTradePrint['direction'] =
          b.close > ref ? 'UP' : b.close < ref ? 'DOWN' : 'FLAT';
        prevClose = b.close;
        const timeLabel = new Date(b.timestamp).toLocaleString('en-GB', {
          timeZone: 'Africa/Cairo',
          month: 'short',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        });
        prints.push({
          timestamp: b.timestamp,
          timeLabel,
          open: Number(b.open.toFixed(3)),
          high: Number(b.high.toFixed(3)),
          low: Number(b.low.toFixed(3)),
          close: Number(b.close.toFixed(3)),
          volume: b.volume,
          changePct: Number(changePct.toFixed(2)),
          direction,
        });
      }
      return prints.slice(-30).reverse();
    } catch {
      return [];
    }
  }

  public computeEgxSessionSchedule(now = new Date()): EgxSessionSchedule {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Cairo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'long',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const getPart = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    const year = Number(getPart('year'));
    const month = Number(getPart('month'));
    const day = Number(getPart('day'));
    const weekdayName = getPart('weekday');
    const hour = Number(getPart('hour')) % 24;
    const minute = Number(getPart('minute'));

    const dayIndexMap: Record<string, number> = {
      Sunday: 0,
      Monday: 1,
      Tuesday: 2,
      Wednesday: 3,
      Thursday: 4,
      Friday: 5,
      Saturday: 6,
    };
    const dow = dayIndexMap[weekdayName] ?? 0;
    const minsOfDay = hour * 60 + minute;
    const isTradingDay = dow >= 0 && dow <= 4; // Sun-Thu on EGX

    let phase: EgxSessionPhase = 'CLOSED';
    if (isTradingDay) {
      if (minsOfDay >= 570 && minsOfDay < 600) phase = 'PRE_OPEN_AUCTION';
      else if (minsOfDay >= 600 && minsOfDay < 855) phase = 'CONTINUOUS_TRADING';
      else if (minsOfDay >= 855 && minsOfDay <= 870) phase = 'CLOSING_AUCTION';
    }

    // Determine next upcoming 10:00 Cairo continuous market open
    let daysOffset = 0;
    if (!isTradingDay || minsOfDay >= 600) {
      daysOffset = 1;
      while ((dow + daysOffset) % 7 > 4) {
        daysOffset++;
      }
    }

    const nextCairoDateUtc = new Date(Date.UTC(year, month - 1, day + daysOffset));
    const nextSessionDate = nextCairoDateUtc.toISOString().slice(0, 10);
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const nextSessionDayName = dayNames[(dow + daysOffset) % 7];

    const minutesUntilNextOpen =
      daysOffset === 0
        ? Math.max(0, 600 - minsOfDay)
        : daysOffset * 1440 + (600 - minsOfDay);

    const pad = (n: number) => String(n).padStart(2, '0');
    return {
      cairoNowIso: `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:00+02:00`,
      cairoDisplayTime: `${pad(hour)}:${pad(minute)} Cairo (EET)`,
      cairoDayName: weekdayName,
      phase,
      isTradingDay,
      nextSessionDate,
      nextSessionDayName,
      preOpenTimeCairo: '09:30 Cairo (EET)',
      marketOpenTimeCairo: '10:00 Cairo (EET)',
      marketCloseTimeCairo: '14:30 Cairo (EET)',
      minutesUntilNextOpen,
    };
  }

  private mapTradingViewRow(item: { s?: string; d?: unknown[] }): TradingViewSessionRow {
    const d = item.d ?? [];
    const numOrNullVal = (v: unknown): number | null =>
      typeof v === 'number' && Number.isFinite(v) ? v : null;
    const code = String(d[0] ?? (item.s ?? '').replace('EGX:', ''));
    const close = Number(d[1] ?? 0);
    const marketCap = numOrNullVal(d[13]);
    const rawPeTtm = numOrNullVal(d[14]);
    const rawPeFy = numOrNullVal(d[23]);
    const rawEpsTtm = numOrNullVal(d[15]);
    const rawEpsFy = numOrNullVal(d[20]);
    const rawEpsDil = numOrNullVal(d[24]);
    const rawNiTtm = numOrNullVal(d[25]);
    const rawNiFy = numOrNullVal(d[26]);
    const eps = rawEpsTtm ?? rawEpsFy ?? rawEpsDil;
    const netIncome =
      rawNiTtm !== null && rawNiTtm > 0
        ? rawNiTtm
        : rawNiFy !== null && rawNiFy > 0
          ? rawNiFy
          : null;

    const derivedPe =
      rawPeTtm !== null && rawPeTtm > 0
        ? rawPeTtm
        : rawPeFy !== null && rawPeFy > 0
          ? rawPeFy
          : eps !== null && eps > 0 && close > 0
            ? Number((close / eps).toFixed(2))
            : marketCap !== null && marketCap > 0 && netIncome !== null && netIncome > 0
              ? Number((marketCap / netIncome).toFixed(2))
              : null;

    const rawDivCurrent = numOrNullVal(d[16]);
    const rawDivYield = numOrNullVal(d[21]);
    const rawDpsFy = numOrNullVal(d[22]);
    const derivedDivYield =
      rawDivCurrent !== null && rawDivCurrent >= 0
        ? rawDivCurrent
        : rawDivYield !== null && rawDivYield >= 0
          ? rawDivYield
          : rawDpsFy !== null && rawDpsFy > 0 && close > 0
            ? Number(((rawDpsFy / close) * 100).toFixed(2))
            : null;

    return {
      symbol: code === 'EGX30' ? 'EGX30.INDX' : `${code}.EGX`,
      code,
      description: String(d[9] ?? code),
      close,
      changePercent: Number(d[2] ?? 0),
      changeAbs: Number(d[3] ?? 0),
      volume: Number(d[4] ?? 0),
      turnover: Number(d[5] ?? 0),
      open: Number(d[6] ?? d[1] ?? 0),
      high: Number(d[7] ?? d[1] ?? 0),
      low: Number(d[8] ?? d[1] ?? 0),
      logoid: typeof d[10] === 'string' && d[10].trim() ? d[10] : null,
      sector: typeof d[11] === 'string' ? d[11] : null,
      industry: typeof d[12] === 'string' ? d[12] : null,
      marketCap,
      peRatio: derivedPe !== null ? Number(derivedPe.toFixed(2)) : null,
      eps: eps !== null ? Number(eps.toFixed(3)) : null,
      dividendYield: derivedDivYield !== null ? Number(derivedDivYield.toFixed(2)) : null,
      perfWeek: numOrNullVal(d[17]),
      perfMonth: numOrNullVal(d[18]),
      perfYtd: numOrNullVal(d[19]),
    };
  }

  private getTradingViewFundamentalColumns(): string[] {
    return [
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
      'sector',
      'industry',
      'market_cap_basic',
      'price_earnings_ttm',
      'earnings_per_share_basic_ttm',
      'dividends_yield_current',
      'Perf.W',
      'Perf.1M',
      'Perf.YTD',
      'earnings_per_share_fy',
      'dividends_yield',
      'dps_common_stock_prim_issue_fy',
      'price_earnings_fy',
      'earnings_per_share_diluted_ttm',
      'net_income_ttm',
      'net_income_fy',
    ];
  }

  public async fetchTradingViewEgxSession(limit = 60): Promise<{
    egx30Quote: TradingViewSessionRow | null;
    totalInstruments: number;
    rows: TradingViewSessionRow[];
  }> {
    const cols = this.getTradingViewFundamentalColumns();

    try {
      const { data } = await this.fetchWithCacheAndDedupe<{
        egx30Quote: TradingViewSessionRow | null;
        totalInstruments: number;
        rows: TradingViewSessionRow[];
      }>(
        'tradingview-egypt-scan',
        `tv:egx:session:${limit}`,
        1000 * 60 * 5, // 5 min cache
        async () => {
          const [equitiesRes, idxRes] = await Promise.all([
            fetch('https://scanner.tradingview.com/egypt/scan', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                filter: [{ left: 'exchange', operation: 'equal', right: 'EGX' }],
                options: { lang: 'en' },
                symbols: { query: { types: [] }, tickers: [] },
                columns: cols,
                sort: { sortBy: 'Value.Traded', sortOrder: 'desc' },
                range: [0, limit],
              }),
              signal: AbortSignal.timeout(9000),
            }),
            fetch('https://scanner.tradingview.com/egypt/scan', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                symbols: { tickers: ['EGX:EGX30'] },
                columns: cols,
              }),
              signal: AbortSignal.timeout(7000),
            }),
          ]);

          if (!equitiesRes.ok) {
            throw new Error(`TradingView Egypt scan HTTP ${equitiesRes.status}`);
          }
          const eqJson = (await equitiesRes.json()) as {
            totalCount?: number;
            data?: { s?: string; d?: unknown[] }[];
          };
          const rows = (eqJson.data ?? []).map((item) => this.mapTradingViewRow(item));

          let egx30Quote: TradingViewSessionRow | null = null;
          if (idxRes.ok) {
            const idxJson = (await idxRes.json()) as { data?: { s?: string; d?: unknown[] }[] };
            if (idxJson.data && idxJson.data[0]) {
              egx30Quote = this.mapTradingViewRow(idxJson.data[0]);
            }
          }

          const result = {
            egx30Quote,
            totalInstruments: Number(eqJson.totalCount ?? rows.length),
            rows,
          };
          if (rows.length > 0 && limit >= 200) {
            this.lastGoodTvSession = result;
          }
          return result;
        },
        { emptyTtlMs: 0 },
      );
      return data;
    } catch (err) {
      if (this.lastGoodTvSession) {
        return this.lastGoodTvSession;
      }
      throw err;
    }
  }

  public async fetchYahooEgxFundamentals(
    codes: string[],
  ): Promise<Record<string, YahooFundamentalRecord>> {
    const cleanCodes = Array.from(
      new Set(codes.map((c) => c.trim().toUpperCase()).filter((c) => /^[A-Z0-9]{2,12}$/.test(c))),
    ).sort();
    if (cleanCodes.length === 0) return {};

    try {
      const { data } = await this.fetchWithCacheAndDedupe<Record<string, YahooFundamentalRecord>>(
        'yahoo-egx-chart',
        `yahoo:fundamentals:batch:${cleanCodes.length}`,
        1000 * 60 * 60, // 60 min cache
        async () => {
          const r1 = await fetch('https://fc.yahoo.com', {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
            signal: AbortSignal.timeout(5000),
          });
          const rawCookies =
            typeof r1.headers.getSetCookie === 'function'
              ? r1.headers.getSetCookie()
              : [r1.headers.get('set-cookie')].filter((x): x is string => Boolean(x));
          const cookie = rawCookies.map((c) => c.split(';')[0]).join('; ');
          if (!cookie) return {};

          const r2 = await fetch('https://query2.finance.yahoo.com/v1/test/getcrumb', {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', Cookie: cookie },
            signal: AbortSignal.timeout(5000),
          });
          if (!r2.ok) return {};
          const crumb = (await r2.text()).trim();
          if (!crumb) return {};

          const map: Record<string, YahooFundamentalRecord> = {};
          const chunks: string[][] = [];
          for (let i = 0; i < cleanCodes.length; i += 90) {
            chunks.push(cleanCodes.slice(i, i + 90));
          }

          await Promise.all(
            chunks.map(async (chunk) => {
              const syms = chunk.map((c) => `${c}.CA`).join(',');
              const url = `https://query2.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(
                syms,
              )}&crumb=${encodeURIComponent(crumb)}`;
              const r3 = await fetch(url, {
                headers: {
                  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
                  Cookie: cookie,
                },
                signal: AbortSignal.timeout(6500),
              });
              if (!r3.ok) return;
              const j = (await r3.json()) as {
                quoteResponse?: {
                  result?: {
                    symbol?: string;
                    trailingPE?: number;
                    epsTrailingTwelveMonths?: number;
                    trailingAnnualDividendRate?: number;
                    trailingAnnualDividendYield?: number;
                    dividendYield?: number;
                    marketCap?: number;
                  }[];
                };
              };
              for (const q of j.quoteResponse?.result ?? []) {
                const c = String(q.symbol ?? '').replace(/\.CA$/i, '').toUpperCase();
                if (!c) continue;
                const peRatio =
                  typeof q.trailingPE === 'number' && Number.isFinite(q.trailingPE) && q.trailingPE > 0
                    ? Number(q.trailingPE.toFixed(2))
                    : null;
                const eps =
                  typeof q.epsTrailingTwelveMonths === 'number' &&
                  Number.isFinite(q.epsTrailingTwelveMonths)
                    ? Number(q.epsTrailingTwelveMonths.toFixed(3))
                    : null;
                const dividendRate =
                  typeof q.trailingAnnualDividendRate === 'number' &&
                  Number.isFinite(q.trailingAnnualDividendRate) &&
                  q.trailingAnnualDividendRate >= 0
                    ? q.trailingAnnualDividendRate
                    : null;
                const dividendYieldPct =
                  typeof q.dividendYield === 'number' &&
                  Number.isFinite(q.dividendYield) &&
                  q.dividendYield >= 0
                    ? Number(q.dividendYield.toFixed(2))
                    : typeof q.trailingAnnualDividendYield === 'number' &&
                        Number.isFinite(q.trailingAnnualDividendYield) &&
                        q.trailingAnnualDividendYield >= 0
                      ? Number((q.trailingAnnualDividendYield * 100).toFixed(2))
                      : null;
                const marketCap =
                  typeof q.marketCap === 'number' && Number.isFinite(q.marketCap) && q.marketCap > 0
                    ? Math.round(q.marketCap)
                    : null;

                map[c] = { peRatio, eps, dividendRate, dividendYieldPct, marketCap };
              }
            }),
          );

          if (Object.keys(map).length > 0) {
            this.lastGoodYahooFundamentals = map;
          }
          return map;
        },
        { emptyTtlMs: 0 },
      );
      return data;
    } catch {
      return this.lastGoodYahooFundamentals ?? {};
    }
  }

  public async fetchTradingViewSingleTicker(code: string): Promise<TradingViewSessionRow | null> {
    const cleanCode = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (!cleanCode) return null;
    const cols = this.getTradingViewFundamentalColumns();
    try {
      const { data } = await this.fetchWithCacheAndDedupe<TradingViewSessionRow | null>(
        'tradingview-egypt-scan',
        `tv:egx:single:${cleanCode}`,
        1000 * 60 * 15,
        async () => {
          const res = await fetch('https://scanner.tradingview.com/egypt/scan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              symbols: { tickers: [`EGX:${cleanCode}`] },
              columns: cols,
            }),
            signal: AbortSignal.timeout(4500),
          });
          if (!res.ok) return null;
          const json = (await res.json()) as { data?: { s?: string; d?: unknown[] }[] };
          return json.data?.[0] ? this.mapTradingViewRow(json.data[0]) : null;
        },
        { emptyTtlMs: 1000 * 60 * 2 },
      );
      return data;
    } catch {
      return null;
    }
  }

  public async fetchWikipediaCompanySummary(companyName: string): Promise<{
    title: string;
    description: string | null;
    extract: string;
    url: string;
  } | null> {
    const cleanName = companyName
      .replace(/\(Egypt\)/gi, '')
      .replace(/\bS\.?A\.?E\.?\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleanName.length < 3) return null;

    try {
      const { data } = await this.fetchWithCacheAndDedupe<{
        title: string;
        description: string | null;
        extract: string;
        url: string;
      } | null>(
        'wikipedia-rest',
        `wiki:summary:${cleanName.toLowerCase()}`,
        1000 * 60 * 60 * 24, // 24 hour cache
        async () => {
          const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
            `${cleanName} Egypt company`,
          )}&format=json&srlimit=4`;
          const sRes = await fetch(searchUrl, {
            headers: { 'User-Agent': 'FMIP-Financial-Research/1.0' },
            signal: AbortSignal.timeout(4000),
          });
          if (!sRes.ok) return null;
          const sJson = (await sRes.json()) as {
            query?: { search?: { title?: string; snippet?: string }[] };
          };
          const hits = sJson.query?.search ?? [];
          if (hits.length === 0) return null;

          const stopWords = new Set([
            'egypt',
            'egyptian',
            'company',
            'holding',
            'group',
            'misr',
            'arab',
            'bank',
            'development',
            'industries',
            'investment',
            'investments',
            'international',
            'financial',
            'real',
            'estate',
          ]);
          const distinctiveTokens = cleanName
            .toLowerCase()
            .split(/[^a-z0-9]+/)
            .filter((w) => w.length >= 4 && !stopWords.has(w));

          const nonCorporateRe =
            /\b(basketball|football|soccer|volleyball|handball|sports club|super league|premier league|stadium|coach|midfielder|striker|album|film|actor|singer|politician|governorate|ancient egypt)\b/i;
          const corporateContextRe =
            /\b(company|bank|corporation|corporate|holding|conglomerate|firm|insurer|insurance company|financial|stock exchange|egx|founded|headquartered|subsidiary|manufacturer|developer|telecommunications|petrochemical|pharmaceutical|cement|steel|fertilizer)\b/i;

          const best = hits.find((h) => {
            const title = (h.title ?? '').toLowerCase();
            const snippet = (h.snippet ?? '').replace(/<[^>]+>/g, '').toLowerCase();
            const combined = `${title} ${snippet}`;
            if (nonCorporateRe.test(combined)) return false;
            const mentionsEgypt =
              title.includes('egypt') ||
              snippet.includes('egypt') ||
              snippet.includes('cairo') ||
              snippet.includes('egx');
            if (!mentionsEgypt) return false;
            if (!corporateContextRe.test(combined)) return false;
            if (distinctiveTokens.length === 0) {
              return title.includes(cleanName.toLowerCase().slice(0, 8));
            }
            return distinctiveTokens.some((tok) => title.includes(tok));
          });

          if (!best?.title) return null;

          const sumUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
            best.title.replace(/ /g, '_'),
          )}`;
          const sumRes = await fetch(sumUrl, {
            headers: { 'User-Agent': 'FMIP-Financial-Research/1.0' },
            signal: AbortSignal.timeout(4000),
          });
          if (!sumRes.ok) return null;
          const sumJson = (await sumRes.json()) as {
            title?: string;
            description?: string;
            extract?: string;
            content_urls?: { desktop?: { page?: string } };
          };
          if (!sumJson.extract) return null;
          const summaryCheckText = `${sumJson.title ?? ''} ${sumJson.description ?? ''} ${sumJson.extract}`;
          if (nonCorporateRe.test(summaryCheckText) || !corporateContextRe.test(summaryCheckText)) {
            return null;
          }
          return {
            title: String(sumJson.title ?? best.title),
            description: sumJson.description ? String(sumJson.description) : null,
            extract: String(sumJson.extract),
            url: String(
              sumJson.content_urls?.desktop?.page ??
                `https://en.wikipedia.org/wiki/${encodeURIComponent(best.title.replace(/ /g, '_'))}`,
            ),
          };
        },
      );
      return data;
    } catch {
      return null;
    }
  }

  public async fetchTradingViewLogoSvg(logoid: string): Promise<string | null> {
    if (!/^[a-z0-9][a-z0-9\-\/]{0,96}$/.test(logoid)) {
      return null;
    }
    try {
      const { data } = await this.fetchWithCacheAndDedupe<string | null>(
        'tradingview-egypt-scan',
        `tv:logo:${logoid}`,
        1000 * 60 * 60 * 24,
        async () => {
          const url = `https://s3-symbol-logo.tradingview.com/${logoid}--big.svg`;
          const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
          if (!res.ok) return null;
          const rawSvg = await res.text();
          if (!rawSvg.includes('<svg')) return null;
          // Sanitize any active scripting tags/handlers inside external SVGs
          return rawSvg
            .replace(/<script[\s\S]*?<\/script>/gi, '')
            .replace(/\son[a-z]+\s*=\s*(['"]).*?\1/gi, '');
        },
      );
      return data;
    } catch {
      return null;
    }
  }

  public toYahooTicker(symbol: string): string | null {
    const up = symbol.trim().toUpperCase();
    if (up === 'USDEGP.FOREX' || up === 'USDEGP') return 'EGP=X';
    if (up === 'EGX30.INDX') return '^CASE30';
    if (up.endsWith('.EGX')) {
      const code = up.replace(/\.EGX$/i, '').replace(/[^A-Z0-9]/g, '');
      return code ? `${code}.CA` : null;
    }
    if (up.endsWith('.CA')) return up;
    if (/^[A-Z0-9]{2,12}$/.test(up)) return `${up}.CA`;
    return null;
  }

  public async fetchYahooEgxBars(
    symbol: string,
    timeframe: '1d' | '1w' | '1m' | '1h',
  ): Promise<NormalizedBar[] | null> {
    const ticker = this.toYahooTicker(symbol);
    if (!ticker) return null;

    const rangeMap: Record<'1d' | '1w' | '1m' | '1h', { range: string; interval: string; ttl: number }> = {
      '1h': { range: '1mo', interval: '1h', ttl: 1000 * 60 * 5 },
      '1d': { range: '2y', interval: '1d', ttl: 1000 * 60 * 20 },
      '1w': { range: '5y', interval: '1wk', ttl: 1000 * 60 * 30 },
      '1m': { range: '5y', interval: '1mo', ttl: 1000 * 60 * 60 },
    };
    const cfg = rangeMap[timeframe];

    try {
      const { data } = await this.fetchWithCacheAndDedupe<NormalizedBar[] | null>(
        'yahoo-egx-chart',
        `yahoo:${ticker}:${timeframe}`,
        cfg.ttl,
        async () => {
          const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
            ticker,
          )}?range=${cfg.range}&interval=${cfg.interval}`;
          const res = await fetch(url, {
            headers: { 'User-Agent': 'Mozilla/5.0 FMIP-Research/1.0' },
            signal: AbortSignal.timeout(6500),
          });
          if (!res.ok) return null;
          const json = (await res.json()) as {
            chart?: {
              result?: {
                timestamp?: number[];
                indicators?: {
                  quote?: {
                    open?: (number | null)[];
                    high?: (number | null)[];
                    low?: (number | null)[];
                    close?: (number | null)[];
                    volume?: (number | null)[];
                  }[];
                };
              }[];
            };
          };
          const r = json.chart?.result?.[0];
          const tsList = r?.timestamp ?? [];
          const q = r?.indicators?.quote?.[0];
          if (!q || tsList.length === 0) return null;

          const bars: NormalizedBar[] = [];
          const seenKeys = new Set<string>();
          for (let i = 0; i < tsList.length; i++) {
            const tsSec = tsList[i];
            const close = q.close?.[i];
            if (
              typeof tsSec !== 'number' ||
              typeof close !== 'number' ||
              !Number.isFinite(close) ||
              close <= 0
            ) {
              continue;
            }
            const open = typeof q.open?.[i] === 'number' && Number.isFinite(q.open[i]!) ? q.open[i]! : close;
            const high = typeof q.high?.[i] === 'number' && Number.isFinite(q.high[i]!) ? q.high[i]! : Math.max(open, close);
            const low = typeof q.low?.[i] === 'number' && Number.isFinite(q.low[i]!) ? q.low[i]! : Math.min(open, close);
            const volume = typeof q.volume?.[i] === 'number' && Number.isFinite(q.volume[i]!) ? q.volume[i]! : 0;

            const iso = new Date(tsSec * 1000).toISOString();
            const dateKey = timeframe === '1h' ? `${iso.slice(0, 13)}:00` : iso.slice(0, 10);
            if (seenKeys.has(dateKey)) continue;
            seenKeys.add(dateKey);

            bars.push({
              date: dateKey,
              timestamp: tsSec * 1000,
              open: Number(open.toFixed(4)),
              high: Number(Math.max(high, open, close).toFixed(4)),
              low: Number(Math.min(low, open, close).toFixed(4)),
              close: Number(close.toFixed(4)),
              adjustedClose: Number(close.toFixed(4)),
              volume: Math.max(0, Math.round(volume)),
              source: `Yahoo Finance (${ticker})`,
            });
          }

          return bars.length > 0 ? bars : null;
        },
      );
      return data;
    } catch {
      return null;
    }
  }

  public async fetchYahooIntradayTape(symbol: string): Promise<IntradayTradePrint[]> {
    const ticker = this.toYahooTicker(symbol);
    if (!ticker) return [];
    try {
      const { data } = await this.fetchWithCacheAndDedupe<IntradayTradePrint[]>(
        'yahoo-egx-chart',
        `yahoo:tape:${ticker}`,
        1000 * 60 * 3,
        async () => {
          const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
            ticker,
          )}?range=5d&interval=5m`;
          const res = await fetch(url, {
            headers: { 'User-Agent': 'Mozilla/5.0 FMIP-Research/1.0' },
            signal: AbortSignal.timeout(5500),
          });
          if (!res.ok) return [];
          const json = (await res.json()) as {
            chart?: {
              result?: {
                timestamp?: number[];
                indicators?: {
                  quote?: {
                    open?: (number | null)[];
                    high?: (number | null)[];
                    low?: (number | null)[];
                    close?: (number | null)[];
                    volume?: (number | null)[];
                  }[];
                };
              }[];
            };
          };
          const r = json.chart?.result?.[0];
          const tsList = r?.timestamp ?? [];
          const q = r?.indicators?.quote?.[0];
          if (!q || tsList.length === 0) return [];

          const prints: IntradayTradePrint[] = [];
          let prevClose: number | null = null;
          for (let i = 0; i < tsList.length; i++) {
            const tsSec = tsList[i];
            const close = q.close?.[i];
            if (typeof tsSec !== 'number' || typeof close !== 'number' || !Number.isFinite(close) || close <= 0) {
              continue;
            }
            const open = typeof q.open?.[i] === 'number' && Number.isFinite(q.open[i]!) ? q.open[i]! : close;
            const high = typeof q.high?.[i] === 'number' && Number.isFinite(q.high[i]!) ? q.high[i]! : close;
            const low = typeof q.low?.[i] === 'number' && Number.isFinite(q.low[i]!) ? q.low[i]! : close;
            const volume = typeof q.volume?.[i] === 'number' && Number.isFinite(q.volume[i]!) ? q.volume[i]! : 0;
            const ref = prevClose ?? open;
            const changePct = ref > 0 ? ((close - ref) / ref) * 100 : 0;
            const direction: IntradayTradePrint['direction'] =
              close > ref ? 'UP' : close < ref ? 'DOWN' : 'FLAT';
            prevClose = close;

            const timeLabel = new Date(tsSec * 1000).toLocaleString('en-GB', {
              timeZone: 'Africa/Cairo',
              month: 'short',
              day: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
            });
            prints.push({
              timestamp: tsSec * 1000,
              timeLabel,
              open: Number(open.toFixed(3)),
              high: Number(high.toFixed(3)),
              low: Number(low.toFixed(3)),
              close: Number(close.toFixed(3)),
              volume: Math.round(volume),
              changePct: Number(changePct.toFixed(2)),
              direction,
            });
          }
          return prints.slice(-30).reverse();
        },
      );
      return data;
    } catch {
      return [];
    }
  }

  public async fetchTradingViewMicrostructure(code: string): Promise<{
    last: number;
    open: number;
    high: number;
    low: number;
    changePercent: number;
    volume: number;
    turnover: number;
    vwap: number | null;
    recommendScore: number | null;
  } | null> {
    const cleanCode = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (!cleanCode) return null;
    try {
      const { data } = await this.fetchWithCacheAndDedupe(
        'tradingview-egypt-scan',
        `tv:micro:${cleanCode}`,
        1000 * 60 * 3,
        async () => {
          const res = await fetch('https://scanner.tradingview.com/egypt/scan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              symbols: { tickers: [`EGX:${cleanCode}`] },
              columns: ['close', 'open', 'high', 'low', 'change', 'volume', 'Value.Traded', 'VWAP', 'Recommend.All'],
            }),
            signal: AbortSignal.timeout(4500),
          });
          if (!res.ok) return null;
          const json = (await res.json()) as { data?: { d?: unknown[] }[] };
          const d = json.data?.[0]?.d;
          if (!d) return null;
          return {
            last: Number(d[0] ?? 0),
            open: Number(d[1] ?? d[0] ?? 0),
            high: Number(d[2] ?? d[0] ?? 0),
            low: Number(d[3] ?? d[0] ?? 0),
            changePercent: Number(d[4] ?? 0),
            volume: Number(d[5] ?? 0),
            turnover: Number(d[6] ?? 0),
            vwap: typeof d[7] === 'number' && Number.isFinite(d[7]) ? Number(d[7].toFixed(3)) : null,
            recommendScore: typeof d[8] === 'number' && Number.isFinite(d[8]) ? Number(d[8].toFixed(3)) : null,
          };
        },
      );
      return data;
    } catch {
      return null;
    }
  }

  public async getEgxLogoMap(): Promise<Record<string, string>> {
    try {
      const { data } = await this.fetchWithCacheAndDedupe<Record<string, string>>(
        'tradingview-egypt-scan',
        'tv:egx:logomap:all',
        1000 * 60 * 60, // 1 hour cache
        async () => {
          const res = await fetch('https://scanner.tradingview.com/egypt/scan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              filter: [{ left: 'exchange', operation: 'equal', right: 'EGX' }],
              columns: ['name', 'logoid'],
              range: [0, 320],
            }),
            signal: AbortSignal.timeout(3500),
          });
          if (!res.ok) return {};
          const json = (await res.json()) as { data?: { d?: unknown[] }[] };
          const map: Record<string, string> = {};
          for (const item of json.data ?? []) {
            const code = typeof item.d?.[0] === 'string' ? item.d[0].trim().toUpperCase() : '';
            const logoid = typeof item.d?.[1] === 'string' ? item.d[1].trim() : '';
            if (code && logoid) {
              map[code] = logoid;
            }
          }
          return map;
        },
      );
      return data;
    } catch {
      return {};
    }
  }
}
