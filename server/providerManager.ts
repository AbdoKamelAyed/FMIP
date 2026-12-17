import type {
  CbePolicyRateInfo,
  EgxSessionPhase,
  EgxSessionSchedule,
  IntradayTradePrint,
  MacroIndicator,
  MarketRegion,
  NewsArticle,
  NormalizedBar,
  ProviderStatus,
  RegionalMarketSnapshot,
  SectorSummary,
  StockSnapshot,
  TradingViewSessionRow,
} from '../src/shared/types.ts';
import {
  computeEgxSessionSchedule,
  computeMarketSchedule,
  COUNTRY_EXCHANGES,
} from '../src/engines/marketCalendar.ts';
import { INTERNATIONAL_MARKETS } from '../src/data/internationalMarketsData.ts';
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
  categorizeNewsSource,
  classifyNewsSentimentAndSector,
  deduplicateAndSortNews,
  formatPublishedDate,
  matchEgxSymbolsInText,
  matchRegionSymbolsInText,
  parseRssItems,
  SECTOR_ARABIC_NAMES,
} from '../src/engines/newsParser.ts';
import {
  REGIONAL_UNIVERSAL_RSS_FEEDS,
} from '../src/engines/liveNewsSources.ts';
import { REGIONAL_VERIFIED_SOURCES } from '../src/data/newsSourcesData.ts';
import {
  computeEgxCrossRates,
  computeGoldKaratsFromSpot,
  parseCbePolicyRatesFromHtml,
  reconcileLiveSpotGoldUsd,
  reconcileLiveUsdEgp,
} from '../src/engines/goldPricing.ts';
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
    egx70Quote: TradingViewSessionRow | null;
    egx100Quote: TradingViewSessionRow | null;
    tamayuzQuote: TradingViewSessionRow | null;
    totalInstruments: number;
    rows: TradingViewSessionRow[];
  } | null = null;
  private lastGoodCbePolicy: CbePolicyRateInfo | null = null;
  private lastGoodYahooFundamentals: Record<string, YahooFundamentalRecord> | null = null;
  private lastGoodNewsByRegion = new Map<
    MarketRegion,
    { articles: NewsArticle[]; activeSources: string[] }
  >();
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
      {
        id: 'tradingeconomics-cbe',
        name: 'CBE Policy Corridor & Interbank Live Wire',
        tier: 'FREE_OPEN_API',
        configured: true,
        healthy: true,
        freeQuota: '5-minute cached official MPC calendar & rates',
        supportedMarkets: 'Central Bank of Egypt (Deposit, Lending, Interbank)',
        historicalCoverage: 'Official MPC Calendar & Rate Announcements',
        latencyType: 'Live Policy Decision Feed',
        websocketAvailable: false,
        licensingNote: 'Public macro policy release monitor',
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
      1000 * 90, // 90s cache so live polling stays responsive without tripping 5s upstream limiter
      async () => {
        const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(
          cleanQuery,
        )}&mode=ArtList&maxrecords=24&sort=DateDesc&format=json`;
        const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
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

            const sourceDomain = String(a.domain ?? 'news');
            return {
              id: `gdelt-${idx}-${seen}`,
              title,
              url: String(a.url),
              sourceDomain,
              sourceCategory: categorizeNewsSource(sourceDomain, 'GDELT DOC 2.0 API'),
              publishedAt: formattedDate,
              language: String(a.language ?? 'English'),
              tone,
              sentimentLabel,
              relatedSector,
              relatedSectorAr: SECTOR_ARABIC_NAMES[relatedSector] ?? relatedSector,
              relatedSymbols,
              dataSource: 'GDELT DOC 2.0 API',
            };
          });
      },
      { emptyTtlMs: 0 },
    );
    return data;
  }

  private async fetchRssNewsFeed(
    url: string,
    opts: {
      idPrefix: string;
      defaultDomain: string;
      dataSource: string;
      language: 'English' | 'Arabic';
      region: MarketRegion;
      stocks: StockSnapshot[];
      limit?: number;
      timeoutMs?: number;
      preserveSourceDomain?: string;
      categoryOverride?: 'government' | 'local' | 'global';
    },
  ): Promise<NewsArticle[]> {
    const r = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; FMIPBot/1.0)' },
      signal: AbortSignal.timeout(opts.timeoutMs ?? 6000),
    });
    if (!r.ok) throw new Error(`${opts.dataSource} HTTP ${r.status}`);
    const xml = await r.text();
    const mapped = parseRssItems(xml, opts.defaultDomain).map((it, idx) => {
      const text = `${it.title} ${it.description}`;
      const cls = classifyNewsSentimentAndSector(text);
      const resolvedDomain = opts.preserveSourceDomain ?? it.sourceDomain;
      const publishedAt = formatPublishedDate(it.pubDate);
      return {
        id: `${opts.idPrefix}-${idx}-${publishedAt}`,
        title: it.title,
        url: it.link,
        sourceDomain: resolvedDomain,
        sourceCategory: opts.categoryOverride ?? categorizeNewsSource(resolvedDomain, opts.dataSource),
        publishedAt,
        language: opts.language,
        tone: cls.tone,
        sentimentLabel: cls.sentimentLabel,
        relatedSector: cls.relatedSector,
        relatedSectorAr: SECTOR_ARABIC_NAMES[cls.relatedSector] ?? cls.relatedSector,
        relatedSymbols: matchRegionSymbolsInText(text, opts.stocks, opts.region, it.contentHtml),
        dataSource: opts.dataSource,
        summary: it.description ? it.description.slice(0, 220) : undefined,
      };
    });
    mapped.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    return mapped.slice(0, opts.limit ?? 25);
  }

  public async fetchAggregatedRegionNews(
    region: MarketRegion,
    query: string,
    stocks: StockSnapshot[],
    egx0Manager?: Egx0FeedManager,
    opts: { forceLive?: boolean; bypassCache?: boolean } = {},
  ): Promise<{
    articles: NewsArticle[];
    activeSources: string[];
    liveFeedCount: number;
    gdeltReachable: boolean;
  }> {
    const profile = INTERNATIONAL_MARKETS[region] ?? INTERNATIONAL_MARKETS.EGX;
    const regionStocks = stocks.length > 0 ? stocks : profile.stocks;
    const rawQuery = query.trim() || profile.newsQuery;
    const isDefaultQuery =
      rawQuery.toLowerCase() === profile.newsQuery.toLowerCase() ||
      (region === 'EGX' &&
        (rawQuery.toLowerCase() === 'egypt economy or egx or cairo banking' ||
          rawQuery.toLowerCase() === 'egypt economy or egx'));

    const cacheKey = `news:agg:${region}:${rawQuery.toLowerCase()}`;
    if (opts.bypassCache) {
      this.cache.delete(cacheKey);
    }
    const cacheTtlMs = opts.bypassCache ? 0 : opts.forceLive ? 8_000 : 30_000;

    try {
      const { data } = await this.fetchWithCacheAndDedupe<{
        articles: NewsArticle[];
        activeSources: string[];
        liveFeedCount: number;
        gdeltReachable: boolean;
      }>(
        'gdelt-doc',
        cacheKey,
        cacheTtlMs,
        async () => {
          const hasArabic = /[\u0600-\u06FF]/.test(rawQuery);
          const feedJobs: { label: string; promise: Promise<NewsArticle[]> }[] = [];

          // Attach all verified direct RSS feeds configured for this market region
          for (const spec of REGIONAL_UNIVERSAL_RSS_FEEDS[region] ?? []) {
            feedJobs.push({
              label: spec.label,
              promise: this.fetchRssNewsFeed(spec.url, {
                idPrefix: spec.idPrefix,
                defaultDomain: spec.defaultDomain,
                dataSource: spec.dataSource,
                language: spec.language,
                region,
                stocks: regionStocks,
                limit: spec.limit ?? 15,
                preserveSourceDomain: spec.preserveSourceDomain,
                categoryOverride: spec.categoryOverride,
              }),
            });
          }

          if (region === 'EGX') {
            const enSearchQuery = isDefaultQuery
              ? '("Egyptian Exchange" OR EGX30 OR EGX70 OR "Central Bank of Egypt" OR "Egypt pound" OR "Egypt stocks") when:3d'
              : hasArabic
                ? '("Egyptian Exchange" OR EGX30) when:7d'
                : `(${rawQuery}) AND (Egypt OR EGX) when:7d`;
            const arSearchQuery = hasArabic
              ? `(${rawQuery}) (مصر OR البورصة) when:7d`
              : isDefaultQuery
                ? '("البورصة المصرية" OR "البنك المركزي المصري" OR "سعر الدولار" OR "EGX30") when:2d'
                : `${rawQuery} البورصة المصرية when:7d`;

            if (egx0Manager) {
              feedJobs.push({ label: 'EGX0 RSS', promise: egx0Manager.getFeedArticles(regionStocks) });
            }
            feedJobs.push({
              label: 'Google News (EGX Breaking AR)',
              promise: this.fetchRssNewsFeed(
                `https://news.google.com/rss/search?q=${encodeURIComponent('(البورصة المصرية OR البنك المركزي المصري OR الجنيه المصري OR الدولار مصر) when:1d')}&hl=ar&gl=EG&ceid=EG:ar`,
                { idPrefix: 'gn-egx-break-ar', defaultDomain: 'news.google.com', dataSource: 'Google News (EGX Live AR)', language: 'Arabic', region, stocks: regionStocks, limit: 25 },
              ),
            });
            feedJobs.push({
              label: 'Google News (EGX EN)',
              promise: this.fetchRssNewsFeed(
                `https://news.google.com/rss/search?q=${encodeURIComponent(enSearchQuery)}&hl=en-US&gl=EG&ceid=EG:en`,
                { idPrefix: 'gn-egx-en', defaultDomain: 'news.google.com', dataSource: 'Google News (EGX EN)', language: 'English', region, stocks: regionStocks, limit: 25 },
              ),
            });
            feedJobs.push({
              label: 'Google News (EGX AR)',
              promise: this.fetchRssNewsFeed(
                `https://news.google.com/rss/search?q=${encodeURIComponent(arSearchQuery)}&hl=ar&gl=EG&ceid=EG:ar`,
                { idPrefix: 'gn-egx-ar', defaultDomain: 'news.google.com', dataSource: 'Google News (EGX AR)', language: 'Arabic', region, stocks: regionStocks, limit: 25 },
              ),
            });
            feedJobs.push({
              label: 'Al-Borsa & Al-Mal & Amwal',
              promise: this.fetchRssNewsFeed(
                `https://news.google.com/rss/search?q=${encodeURIComponent('(site:alborsaanews.com OR site:almalnews.com OR site:amwalalghad.com OR site:mubasher.info) when:3d')}&hl=ar&gl=EG&ceid=EG:ar`,
                { idPrefix: 'gn-egx-borsa', defaultDomain: 'alborsaanews.com', dataSource: 'Egyptian Financial Press Wire', language: 'Arabic', region, stocks: regionStocks, limit: 25, categoryOverride: 'local' },
              ),
            });
            feedJobs.push({
              label: 'Enterprise & Mubasher EGX',
              promise: this.fetchRssNewsFeed(
                `https://news.google.com/rss/search?q=${encodeURIComponent('(site:enterprise.press OR site:dailynewsegypt.com OR site:arabfinance.com) when:4d')}&hl=en-US&gl=EG&ceid=EG:en`,
                { idPrefix: 'gn-egx-ent', defaultDomain: 'enterprise.press', dataSource: 'Enterprise & DailyNewsEgypt Wire', language: 'English', region, stocks: regionStocks, limit: 20, categoryOverride: 'local' },
              ),
            });
            feedJobs.push({
              label: 'CBE & FRA Regulatory Wire',
              promise: this.fetchRssNewsFeed(
                `https://news.google.com/rss/search?q=${encodeURIComponent('("Central Bank of Egypt" OR "البنك المركزي المصري" OR "الرقابة المالية") when:7d')}&hl=ar&gl=EG&ceid=EG:ar`,
                { idPrefix: 'gn-egx-reg', defaultDomain: 'cbe.org.eg', dataSource: 'CBE & FRA Regulatory Wire', language: 'Arabic', region, stocks: regionStocks, limit: 15, categoryOverride: 'government' },
              ),
            });
          } else if (region === 'US') {
            const enQuery = isDefaultQuery
              ? '("Wall Street" OR "S&P 500" OR Nasdaq OR "Federal Reserve" OR Nvidia OR Apple) when:2d'
              : `${rawQuery} (NYSE OR Nasdaq OR "Wall Street" OR US stock) when:7d`;
            feedJobs.push({
              label: 'Google News (US Wall St)',
              promise: this.fetchRssNewsFeed(
                `https://news.google.com/rss/search?q=${encodeURIComponent(enQuery)}&hl=en-US&gl=US&ceid=US:en`,
                { idPrefix: 'gn-us', defaultDomain: 'news.google.com', dataSource: 'Google News (US Markets)', language: 'English', region, stocks: regionStocks, limit: 25 },
              ),
            });
            feedJobs.push({
              label: 'Bloomberg / Reuters / WSJ Wire',
              promise: this.fetchRssNewsFeed(
                `https://news.google.com/rss/search?q=${encodeURIComponent('(site:bloomberg.com OR site:reuters.com OR site:barrons.com) Wall Street stocks')}&hl=en-US&gl=US&ceid=US:en`,
                { idPrefix: 'gn-us-global', defaultDomain: 'reuters.com', dataSource: 'Bloomberg & Reuters Global Wire', language: 'English', region, stocks: regionStocks, limit: 18, categoryOverride: 'global' },
              ),
            });
          } else if (region === 'SA') {
            const enQuery = isDefaultQuery
              ? '(Tadawul OR "Saudi Aramco" OR TASI OR "Al Rajhi" OR "Saudi stock market") when:3d'
              : hasArabic
                ? '(Tadawul OR "Saudi Aramco" OR TASI) when:7d'
                : `(${rawQuery}) AND (Saudi OR Tadawul OR Aramco) when:7d`;
            const arQuery = hasArabic
              ? `${rawQuery} تداول السعودية when:7d`
              : isDefaultQuery
                ? '("تداول السعودية" OR أرامكو OR "الراجحي" OR "سوق الأسهم السعودي") when:3d'
                : `${rawQuery} تداول السعودية when:7d`;

            feedJobs.push({
              label: 'Google News (SA EN)',
              promise: this.fetchRssNewsFeed(
                `https://news.google.com/rss/search?q=${encodeURIComponent(enQuery)}&hl=en-US&gl=SA&ceid=SA:en`,
                { idPrefix: 'gn-sa-en', defaultDomain: 'news.google.com', dataSource: 'Google News (Saudi EN)', language: 'English', region, stocks: regionStocks, limit: 25 },
              ),
            });
            feedJobs.push({
              label: 'Google News (SA AR)',
              promise: this.fetchRssNewsFeed(
                `https://news.google.com/rss/search?q=${encodeURIComponent(arQuery)}&hl=ar&gl=SA&ceid=SA:ar`,
                { idPrefix: 'gn-sa-ar', defaultDomain: 'news.google.com', dataSource: 'Google News (Saudi AR)', language: 'Arabic', region, stocks: regionStocks, limit: 20 },
              ),
            });
          } else if (region === 'UAE') {
            const enQuery = isDefaultQuery
              ? '("Dubai Financial Market" OR "Abu Dhabi Securities" OR Emaar OR ADNOC OR "UAE economy") when:3d'
              : hasArabic
                ? '("Dubai Financial Market" OR ADX OR Emaar) when:7d'
                : `(${rawQuery}) AND (UAE OR Dubai OR "Abu Dhabi" OR DFM OR ADX) when:7d`;
            const arQuery = hasArabic
              ? `${rawQuery} سوق دبي أبوظبي when:7d`
              : isDefaultQuery
                ? '("سوق دبي المالي" OR "أبوظبي للأوراق المالية" OR إعمار OR أدنوك) when:3d'
                : `${rawQuery} الإمارات الأسهم when:7d`;

            feedJobs.push({
              label: 'Google News (UAE EN)',
              promise: this.fetchRssNewsFeed(
                `https://news.google.com/rss/search?q=${encodeURIComponent(enQuery)}&hl=en-US&gl=AE&ceid=AE:en`,
                { idPrefix: 'gn-ae-en', defaultDomain: 'news.google.com', dataSource: 'Google News (UAE EN)', language: 'English', region, stocks: regionStocks, limit: 25 },
              ),
            });
            feedJobs.push({
              label: 'Google News (UAE AR)',
              promise: this.fetchRssNewsFeed(
                `https://news.google.com/rss/search?q=${encodeURIComponent(arQuery)}&hl=ar&gl=AE&ceid=AE:ar`,
                { idPrefix: 'gn-ae-ar', defaultDomain: 'news.google.com', dataSource: 'Google News (UAE AR)', language: 'Arabic', region, stocks: regionStocks, limit: 20 },
              ),
            });
          } else if (region === 'CN') {
            const enQuery = isDefaultQuery
              ? '("China economy" OR "CSI 300" OR "Shanghai Composite" OR PBOC OR Moutai OR CATL) when:3d'
              : `(${rawQuery}) AND (China OR Shanghai OR Shenzhen OR PBOC) when:7d`;

            feedJobs.push({
              label: 'Google News (China)',
              promise: this.fetchRssNewsFeed(
                `https://news.google.com/rss/search?q=${encodeURIComponent(enQuery)}&hl=en-US&gl=US&ceid=US:en`,
                { idPrefix: 'gn-cn', defaultDomain: 'news.google.com', dataSource: 'Google News (China Markets)', language: 'English', region, stocks: regionStocks, limit: 25 },
              ),
            });
          } else if (region === 'HK') {
            const enQuery = isDefaultQuery
              ? '("Hong Kong Stock Exchange" OR HKEX OR "Hang Seng" OR Tencent OR Alibaba OR BYD) when:3d'
              : `(${rawQuery}) AND ("Hong Kong" OR HKEX OR "Hang Seng") when:7d`;

            feedJobs.push({
              label: 'Google News (Hong Kong)',
              promise: this.fetchRssNewsFeed(
                `https://news.google.com/rss/search?q=${encodeURIComponent(enQuery)}&hl=en-HK&gl=HK&ceid=HK:en`,
                { idPrefix: 'gn-hk', defaultDomain: 'news.google.com', dataSource: 'Google News (Hong Kong HKEX)', language: 'English', region, stocks: regionStocks, limit: 25 },
              ),
            });
          } else if (region === 'JP') {
            const enQuery = isDefaultQuery
              ? '("Tokyo Stock Exchange" OR "Nikkei 225" OR "Bank of Japan" OR Toyota OR Sony OR SoftBank) when:3d'
              : `(${rawQuery}) AND (Japan OR Tokyo OR Nikkei OR TSE OR BoJ) when:7d`;

            feedJobs.push({
              label: 'Google News (Tokyo / JP)',
              promise: this.fetchRssNewsFeed(
                `https://news.google.com/rss/search?q=${encodeURIComponent(enQuery)}&hl=en-US&gl=JP&ceid=JP:en`,
                { idPrefix: 'gn-jp', defaultDomain: 'news.google.com', dataSource: 'Google News (Tokyo TSE)', language: 'English', region, stocks: regionStocks, limit: 25 },
              ),
            });
          } else if (region === 'IN') {
            const enQuery = isDefaultQuery
              ? '("Nifty 50" OR Sensex OR "Reserve Bank of India" OR Reliance OR "India stock market") when:3d'
              : `(${rawQuery}) AND (India OR Nifty OR Sensex OR NSE OR RBI) when:7d`;

            feedJobs.push({
              label: 'Google News (India)',
              promise: this.fetchRssNewsFeed(
                `https://news.google.com/rss/search?q=${encodeURIComponent(enQuery)}&hl=en-IN&gl=IN&ceid=IN:en`,
                { idPrefix: 'gn-in', defaultDomain: 'news.google.com', dataSource: 'Google News (India NSE)', language: 'English', region, stocks: regionStocks, limit: 25 },
              ),
            });
          } else if (region === 'UK') {
            const enQuery = isDefaultQuery
              ? '("FTSE 100" OR "London Stock Exchange" OR "Bank of England" OR AstraZeneca OR Shell) when:3d'
              : `(${rawQuery}) AND (London OR LSE OR "FTSE 100" OR UK) when:7d`;

            feedJobs.push({
              label: 'Google News (UK LSE)',
              promise: this.fetchRssNewsFeed(
                `https://news.google.com/rss/search?q=${encodeURIComponent(enQuery)}&hl=en-GB&gl=GB&ceid=GB:en`,
                { idPrefix: 'gn-uk', defaultDomain: 'news.google.com', dataSource: 'Google News (London LSE)', language: 'English', region, stocks: regionStocks, limit: 25 },
              ),
            });
          }

          // Always append GDELT DOC 2.0 scoped to the region query
          const gdeltPromise = this.fetchGdeltMarketNews(rawQuery, regionStocks).then((arts) =>
            arts.map((a) => ({
              ...a,
              relatedSymbols: matchRegionSymbolsInText(a.title, regionStocks, region),
            })),
          );
          feedJobs.push({ label: 'GDELT DOC 2.0', promise: gdeltPromise });

          const tasks = await Promise.allSettled(feedJobs.map((j) => j.promise));
          const activeSources: string[] = [];
          const collected: NewsArticle[] = [];

          tasks.forEach((res, idx) => {
            if (res.status === 'fulfilled' && res.value.length > 0) {
              activeSources.push(feedJobs[idx].label);
              collected.push(...res.value);
            }
          });

          const gdeltIdx = feedJobs.length - 1;
          const gdeltReachable =
            tasks[gdeltIdx]?.status === 'fulfilled' && tasks[gdeltIdx].value.length > 0;

          const REGION_POSITIVE_KEYWORDS: Record<MarketRegion, string[]> = {
            EGX: ['egypt', 'egx', 'cairo', 'cbe', 'egp', 'مصر', 'البورصة', 'القاهرة', 'المركزي', 'comi', 'tmgh'],
            US: ['wall street', 's&p', 'nasdaq', 'nyse', 'fed', 'treasury', 'dow', 'us', 'u.s.', 'america', 'sec', 'dollar'],
            SA: ['saudi', 'tadawul', 'tasi', 'aramco', 'sama', 'riyadh', 'sar', 'المملكة', 'السعودية', 'تداول', 'أرامكو', 'ساما'],
            UAE: ['uae', 'dubai', 'abu dhabi', 'dfm', 'adx', 'emaar', 'adnoc', 'dirham', 'الإمارات', 'دبي', 'أبوظبي'],
            CN: ['china', 'shanghai', 'shenzhen', 'pboc', 'csi', 'yuan', 'beijing', 'الصين', 'شنغهاي', 'بكين'],
            HK: ['hong kong', 'hkex', 'hang seng', 'hkma', 'hkd', 'هونغ كونغ', 'هونج كونج'],
            JP: ['japan', 'tokyo', 'nikkei', 'topix', 'boj', 'yen', 'اليابان', 'طوكيو', 'ين'],
            IN: ['india', 'nifty', 'sensex', 'nse', 'bse', 'rbi', 'rupee', 'mumbai', 'الهند', 'روبية'],
            UK: ['london', 'lse', 'ftse', 'bank of england', 'boe', 'pound', 'uk', 'britain', 'بريطانيا', 'لندن'],
          };

          const posKeywords = REGION_POSITIVE_KEYWORDS[region] ?? [];
          const cleanRegional = collected.filter((a) => {
            // Keep direct trusted local and regulatory feeds always
            if (a.sourceCategory === 'government') return true;
            if (a.dataSource.includes(region) || a.relatedSymbols.length > 0) return true;
            const text = `${a.title} ${a.summary ?? ''}`.toLowerCase();
            return posKeywords.some((k) => text.includes(k));
          });

          let filteredArticles = cleanRegional.length > 0 ? cleanRegional : collected;
          if (!isDefaultQuery) {
            const qLower = rawQuery.toLowerCase();
            const qTokens = qLower.split(/\s+/).filter((t) => t.length >= 2 && t !== 'or' && t !== 'and');
            const matched = filteredArticles.filter((a) => {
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
          const verifiedSourcesList = REGIONAL_VERIFIED_SOURCES[region] ?? [];
          const verifiedNames = verifiedSourcesList.map((s) => s.name);
          const mergedSources = Array.from(new Set([...activeSources, ...verifiedNames]));

          if (finalArticles.length > 0) {
            this.lastGoodNewsByRegion.set(region, { articles: finalArticles, activeSources: mergedSources });
          }
          return {
            articles: finalArticles,
            activeSources: mergedSources,
            liveFeedCount: activeSources.length,
            gdeltReachable,
          };
        },
        { emptyTtlMs: 0 },
      );

      if (data.articles.length === 0) {
        const cachedRegion = this.lastGoodNewsByRegion.get(region);
        if (cachedRegion) {
          return { ...cachedRegion, liveFeedCount: cachedRegion.activeSources.length, gdeltReachable: data.gdeltReachable };
        }
      }
      return data;
    } catch {
      const cachedRegion = this.lastGoodNewsByRegion.get(region);
      if (cachedRegion) {
        return { ...cachedRegion, liveFeedCount: cachedRegion.activeSources.length, gdeltReachable: false };
      }
      return { articles: [], activeSources: [], liveFeedCount: 0, gdeltReachable: false };
    }
  }

  public async fetchAggregatedEgxNews(
    query: string,
    stocks: StockSnapshot[],
    egx0Manager?: Egx0FeedManager,
  ): Promise<{
    articles: NewsArticle[];
    activeSources: string[];
    liveFeedCount: number;
    gdeltReachable: boolean;
  }> {
    return this.fetchAggregatedRegionNews('EGX', query, stocks, egx0Manager);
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
    return computeEgxSessionSchedule(now);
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

    const mappedIndexSymbol =
      code === 'EGX30'
        ? 'EGX30.INDX'
        : code === 'EGX70EWI'
          ? 'EGX70.INDX'
          : code === 'EGX100EWI'
            ? 'EGX100.INDX'
            : code === 'TAMAYUZ'
              ? 'TAMAYUZ.INDX'
              : `${code}.EGX`;

    return {
      symbol: mappedIndexSymbol,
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
    egx70Quote: TradingViewSessionRow | null;
    egx100Quote: TradingViewSessionRow | null;
    tamayuzQuote: TradingViewSessionRow | null;
    totalInstruments: number;
    rows: TradingViewSessionRow[];
  }> {
    const cols = this.getTradingViewFundamentalColumns();

    try {
      const { data } = await this.fetchWithCacheAndDedupe<{
        egx30Quote: TradingViewSessionRow | null;
        egx70Quote: TradingViewSessionRow | null;
        egx100Quote: TradingViewSessionRow | null;
        tamayuzQuote: TradingViewSessionRow | null;
        totalInstruments: number;
        rows: TradingViewSessionRow[];
      }>(
        'tradingview-egypt-scan',
        `tv:egx:session:${limit}`,
        computeMarketSchedule('EGX').isOpen ? 1000 * 12 : 1000 * 60 * 2, // 12s live during EGX session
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
                symbols: { tickers: ['EGX:EGX30', 'EGX:EGX70EWI', 'EGX:EGX100EWI', 'EGX:TAMAYUZ'] },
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
          let egx70Quote: TradingViewSessionRow | null = null;
          let egx100Quote: TradingViewSessionRow | null = null;
          let tamayuzQuote: TradingViewSessionRow | null = null;
          if (idxRes.ok) {
            const idxJson = (await idxRes.json()) as { data?: { s?: string; d?: unknown[] }[] };
            for (const item of idxJson.data ?? []) {
              const mapped = this.mapTradingViewRow(item);
              const s = String(item.s ?? '').toUpperCase();
              if (s === 'EGX:EGX30' || mapped.symbol === 'EGX30.INDX') egx30Quote = mapped;
              else if (s === 'EGX:EGX70EWI' || mapped.symbol === 'EGX70.INDX') egx70Quote = mapped;
              else if (s === 'EGX:EGX100EWI' || mapped.symbol === 'EGX100.INDX') egx100Quote = mapped;
              else if (s === 'EGX:TAMAYUZ' || mapped.symbol === 'TAMAYUZ.INDX') tamayuzQuote = mapped;
            }
          }

          const result = {
            egx30Quote,
            egx70Quote,
            egx100Quote,
            tamayuzQuote,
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

  public async fetchWikipediaCompanySummary(
    companyName: string,
    countryHint = 'Egypt',
  ): Promise<{
    title: string;
    description: string | null;
    extract: string;
    url: string;
  } | null> {
    const cleanName = companyName
      .replace(/\(Egypt\)/gi, '')
      .replace(/\b(S\.?A\.?E\.?|PJSC|Inc\.|Corp\.|Corporation|Ltd\.|Limited|Co\.)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleanName.length < 3) return null;
    const isEgypt = countryHint.toLowerCase() === 'egypt';

    try {
      const { data } = await this.fetchWithCacheAndDedupe<{
        title: string;
        description: string | null;
        extract: string;
        url: string;
      } | null>(
        'wikipedia-rest',
        `wiki:summary:${countryHint.toLowerCase()}:${cleanName.toLowerCase()}`,
        1000 * 60 * 60 * 24, // 24 hour cache
        async () => {
          const searchTerm = isEgypt ? `${cleanName} Egypt company` : `${cleanName} company`;
          const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
            searchTerm,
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
            .filter((w) => w.length >= 3 && !stopWords.has(w));

          const nonCorporateRe =
            /\b(basketball|football|soccer|volleyball|handball|sports club|super league|premier league|stadium|coach|midfielder|striker|album|film|actor|singer|politician|governorate|ancient egypt)\b/i;
          const corporateContextRe =
            /\b(company|bank|corporation|corporate|holding|conglomerate|firm|insurer|insurance company|financial|stock exchange|egx|nasdaq|nyse|tadawul|founded|headquartered|subsidiary|manufacturer|developer|telecommunications|petrochemical|pharmaceutical|cement|steel|fertilizer|technology|oil|energy)\b/i;

          const best = hits.find((h) => {
            const title = (h.title ?? '').toLowerCase();
            const snippet = (h.snippet ?? '').replace(/<[^>]+>/g, '').toLowerCase();
            const combined = `${title} ${snippet}`;
            if (nonCorporateRe.test(combined)) return false;
            if (isEgypt) {
              const mentionsEgypt =
                title.includes('egypt') ||
                snippet.includes('egypt') ||
                snippet.includes('cairo') ||
                snippet.includes('egx');
              if (!mentionsEgypt) return false;
            }
            if (!corporateContextRe.test(combined)) return false;
            if (distinctiveTokens.length === 0) {
              return title.includes(cleanName.toLowerCase().slice(0, 6));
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
    // FX Pairs
    if (up === 'USDEGP.FOREX' || up === 'USDEGP') return 'EGP=X';
    if (up === 'EUREGP.FOREX' || up === 'EUREGP') return 'EUREGP=X';

    // Benchmarks & Indices
    if (up === 'EGX30.INDX' || up === 'EGX30') return '^CASE30';
    if (up === 'SPX.INDX' || up === '^GSPC') return '^GSPC';
    if (up === 'NDX.INDX' || up === 'IXIC.INDX' || up === '^IXIC') return '^IXIC';
    if (up === 'DJI.INDX' || up === '^DJI') return '^DJI';
    if (up === 'TASI.INDX' || up === '^TASI.SR') return '^TASI.SR';
    if (up === 'DFMGI.INDX' || up === 'DFMGI.AE') return 'DFMGI.AE';
    if (up === 'CSI300.INDX' || up === '000300.SS') return '000300.SS';
    if (up === 'SSEC.INDX') return '000001.SS';
    if (up === 'HSI.INDX' || up === '^HSI') return '^HSI';
    if (up === 'N225.INDX' || up === '^N225') return '^N225';
    if (up === 'TOPIX.INDX' || up === '^TOPX') return '1306.T';
    if (up === 'NIFTY50.INDX' || up === '^NSEI') return '^NSEI';
    if (up === 'SENSEX.INDX') return '^BSESN';
    if (up === 'FTSE.INDX' || up === '^FTSE') return '^FTSE';

    // Commodities & Futures
    if (up === 'XAU/USD' || up === 'XAUUSD' || up === 'GC=F' || up === 'GOLD-24K-EG' || up === 'GOLD-21K-EG' || up === 'GOLD-18K-EG' || up === 'GOLD-POUND-EG' || up === 'XAU-EG/G' || up === 'XAU-21K/G' || up === 'XAU-18K/G' || up === 'XAU-8G') return 'GC=F';
    if (up === 'XAG/USD' || up === 'XAGUSD' || up === 'SI=F') return 'SI=F';
    if (up === 'XPT/USD' || up === 'XPTUSD' || up === 'PL=F') return 'PL=F';
    if (up === 'XPD/USD' || up === 'XPDUSD' || up === 'PA=F') return 'PA=F';
    if (up === 'HG/USD' || up === 'HGUSD' || up === 'HG=F') return 'HG=F';
    if (up === 'BRENT/USD' || up === 'BRENT' || up === 'BZ=F') return 'BZ=F';
    if (up === 'WTI/USD' || up === 'WTI' || up === 'CL=F') return 'CL=F';
    if (up === 'NG/USD' || up === 'NG' || up === 'NG=F') return 'NG=F';

    // Regional Equities
    if (up.endsWith('.EGX')) {
      const code = up.replace(/\.EGX$/i, '').replace(/[^A-Z0-9]/g, '');
      return code ? `${code}.CA` : null;
    }
    if (up.endsWith('.US')) {
      return up.replace(/\.US$/i, '').replace(/[^A-Z0-9.\-]/g, '');
    }
    if (up.endsWith('.DFM') || up.endsWith('.ADX') || up.endsWith('.ND')) {
      const code = up.replace(/\.(DFM|ADX|ND)$/i, '');
      return code ? `${code}.AE` : null;
    }
    if (up.endsWith('.NAG') || up.endsWith('.FSE') || up.endsWith('.SAP')) {
      const code = up.replace(/\.(NAG|FSE|SAP)$/i, '');
      return code ? `${code}.T` : null;
    }
    if (
      up.endsWith('.CA') ||
      up.endsWith('.SR') ||
      up.endsWith('.AE') ||
      up.endsWith('.SS') ||
      up.endsWith('.SZ') ||
      up.endsWith('.HK') ||
      up.endsWith('.T') ||
      up.endsWith('.NS') ||
      up.endsWith('.BO') ||
      up.endsWith('.L')
    ) {
      return up;
    }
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
      '1h': { range: '1mo', interval: '1h', ttl: 1000 * 30 },
      '1d': { range: '2y', interval: '1d', ttl: 1000 * 60 * 2 },
      '1w': { range: '5y', interval: '1wk', ttl: 1000 * 60 * 5 },
      '1m': { range: '5y', interval: '1mo', ttl: 1000 * 60 * 10 },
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
        computeMarketSchedule('EGX').isOpen ? 1000 * 10 : 1000 * 60 * 2,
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

  private toRegionalSymbol(tvFullSymbol: string, code: string, region: MarketRegion): string {
    const upperS = tvFullSymbol.toUpperCase();
    const exchangePrefix = upperS.includes(':') ? upperS.split(':')[0] : '';
    const cleanCode = code.trim().toUpperCase();
    switch (region) {
      case 'EGX':
        return `${cleanCode}.EGX`;
      case 'US':
        return `${cleanCode}.US`;
      case 'SA':
        return `${cleanCode}.SR`;
      case 'UAE':
        if (exchangePrefix === 'ADX') return `${cleanCode}.ADX`;
        if (exchangePrefix === 'NASDAQDUBAI') return `${cleanCode}.ND`;
        return `${cleanCode}.DFM`;
      case 'CN':
        return exchangePrefix === 'SZSE' ? `${cleanCode}.SZ` : `${cleanCode}.SS`;
      case 'HK':
        return `${cleanCode.padStart(4, '0')}.HK`;
      case 'JP':
        if (exchangePrefix === 'NAG') return `${cleanCode}.NAG`;
        if (exchangePrefix === 'FSE') return `${cleanCode}.FSE`;
        if (exchangePrefix === 'SAP') return `${cleanCode}.SAP`;
        return `${cleanCode}.T`;
      case 'IN':
        return exchangePrefix === 'BSE' ? `${cleanCode}.BO` : `${cleanCode}.NS`;
      case 'UK':
        return `${cleanCode}.L`;
      default:
        return cleanCode;
    }
  }

  public normalizeExchangeTag(rawExchange: string, code: string, region: MarketRegion, isEgx30 = false, isEgx70 = false, marketCap = 0): string {
    const upEx = rawExchange.toUpperCase().trim();
    if (region === 'EGX') {
      const nilexSet = new Set(['MBRC', 'RTVC', 'UNIP', 'ICFC', 'IEEC', 'BIOC', 'AIFI', 'EGTI', 'NDRL', 'MOIL', 'UPMS', 'FERT', 'ELKA']);
      if (upEx === 'NILEX' || nilexSet.has(code.toUpperCase()) || (!isEgx30 && !isEgx70 && marketCap > 0 && marketCap < 450_000_000)) {
        return 'NILEX';
      }
      return 'EGX';
    }
    if (region === 'SA') {
      if (upEx === 'NOMU' || /^9[5-9]\d{2}$/.test(code.trim())) return 'NOMU';
      return 'TADAWUL';
    }
    if (region === 'HK') {
      if (upEx === 'GEM' || /^8\d{3}$/.test(code.trim())) return 'GEM';
      return 'HKEX';
    }
    if (region === 'UK') {
      return 'LSE';
    }
    return upEx || region;
  }

  public async fetchTradingViewIntlTicker(symbol: string): Promise<TradingViewSessionRow | null> {
    const up = symbol.trim().toUpperCase();
    let endpoint = 'https://scanner.tradingview.com/global/scan';
    let tvTickers: string[] = [];

    if (up.endsWith('.US')) {
      endpoint = 'https://scanner.tradingview.com/america/scan';
      const c = up.replace(/\.US$/, '');
      tvTickers = [`NASDAQ:${c}`, `NYSE:${c}`, `AMEX:${c}`];
    } else if (up.endsWith('.SR')) {
      endpoint = 'https://scanner.tradingview.com/ksa/scan';
      const c = up.replace(/\.SR$/, '');
      tvTickers = [`TADAWUL:${c}`];
    } else if (up.endsWith('.DFM') || up.endsWith('.ADX') || up.endsWith('.ND')) {
      endpoint = 'https://scanner.tradingview.com/uae/scan';
      const [c, ex] = up.split('.');
      const tvEx = ex === 'ND' ? 'NASDAQDUBAI' : ex;
      tvTickers = [`${tvEx}:${c}`, `DFM:${c}`, `ADX:${c}`, `NASDAQDUBAI:${c}`];
    } else if (up.endsWith('.SS') || up.endsWith('.SZ')) {
      endpoint = 'https://scanner.tradingview.com/china/scan';
      const [c, ex] = up.split('.');
      tvTickers = [`${ex === 'SS' ? 'SSE' : 'SZSE'}:${c}`];
    } else if (up.endsWith('.HK')) {
      endpoint = 'https://scanner.tradingview.com/hongkong/scan';
      const c = String(Number(up.replace(/\.HK$/, '')));
      tvTickers = [`HKEX:${c}`];
    } else if (up.endsWith('.T') || up.endsWith('.NAG') || up.endsWith('.FSE') || up.endsWith('.SAP')) {
      endpoint = 'https://scanner.tradingview.com/japan/scan';
      const [c, ex] = up.split('.');
      const tvEx = ex === 'T' ? 'TSE' : ex;
      tvTickers = [`${tvEx}:${c}`, `TSE:${c}`];
    } else if (up.endsWith('.NS') || up.endsWith('.BO')) {
      endpoint = 'https://scanner.tradingview.com/india/scan';
      const [c, ex] = up.split('.');
      tvTickers = [`${ex === 'NS' ? 'NSE' : 'BSE'}:${c}`];
    } else if (up.endsWith('.L')) {
      endpoint = 'https://scanner.tradingview.com/uk/scan';
      const c = up.replace(/\.L$/, '');
      tvTickers = [`LSE:${c}`, `LSIN:${c}`];
    } else {
      return null;
    }

    const cols = this.getTradingViewFundamentalColumns();
    try {
      const { data } = await this.fetchWithCacheAndDedupe<TradingViewSessionRow | null>(
        'tradingview-egypt-scan',
        `tv:intl:single:${up}`,
        1000 * 60 * 3,
        async () => {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ symbols: { tickers: tvTickers }, columns: cols }),
            signal: AbortSignal.timeout(5000),
          });
          if (!res.ok) return null;
          const json = (await res.json()) as { data?: { s?: string; d?: unknown[] }[] };
          const first = json.data?.[0];
          if (!first) return null;
          const mapped = this.mapTradingViewRow(first);
          return { ...mapped, symbol: up };
        },
        { emptyTtlMs: 60_000 },
      );
      return data;
    } catch {
      return null;
    }
  }

  private async scanTvExchangeSlice(
    endpoint: string,
    filter: { left: string; operation: string; right: string | string[] | boolean }[],
    cols: string[],
    rangeEnd: number,
  ): Promise<{ rows: { s?: string; d?: unknown[] }[]; totalCount: number }> {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filter,
          options: { lang: 'en' },
          columns: cols,
          sort: { sortBy: 'Value.Traded', sortOrder: 'desc' },
          range: [0, rangeEnd],
        }),
        signal: AbortSignal.timeout(9000),
      });
      if (!res.ok) return { rows: [], totalCount: 0 };
      const j = (await res.json()) as { data?: { s?: string; d?: unknown[] }[]; totalCount?: number };
      return {
        rows: j.data ?? [],
        totalCount: Number(j.totalCount ?? (j.data?.length ?? 0)),
      };
    } catch {
      return { rows: [], totalCount: 0 };
    }
  }

  public async fetchRegionalLiveMarketSnapshot(
    region: MarketRegion,
    limit = 1400,
    egxArchiveStocks: StockSnapshot[] = [],
  ): Promise<RegionalMarketSnapshot> {
    const profile = INTERNATIONAL_MARKETS[region] ?? INTERNATIONAL_MARKETS.US;
    const schedule = computeMarketSchedule(region);
    const cols = this.getTradingViewFundamentalColumns();
    const todayStr = schedule.localDateStr;

    const mapTvRowsToStocks = (
      rows: { s?: string; d?: unknown[] }[],
      targetRegion: MarketRegion,
      fallbackByCode: Map<string, StockSnapshot>,
    ): StockSnapshot[] => {
      return rows
        .map((item): StockSnapshot | null => {
          const rawSym = String(item.s ?? '');
          const mapped = this.mapTradingViewRow(item);
          if (!mapped.code || mapped.close <= 0) return null;
          const sym = this.toRegionalSymbol(rawSym, mapped.code, targetRegion);
          const fb = fallbackByCode.get(mapped.code.toUpperCase());
          const prev = mapped.close - mapped.changeAbs;
          const rawEx = rawSym.includes(':') ? rawSym.split(':')[0] : profile.exchangeName;
          const exchange = this.normalizeExchangeTag(
            rawEx,
            mapped.code,
            targetRegion,
            fb?.isEgx30 ?? false,
            fb?.isEgx70 ?? false,
            Math.round(mapped.marketCap ?? fb?.marketCap ?? 0),
          );
          return {
            symbol: sym,
            code: mapped.code,
            exchange,
            name: mapped.description || fb?.name || mapped.code,
            nameAr: fb?.nameAr ?? '',
            type: 'EQUITY',
            isEgx30: fb?.isEgx30 ?? false,
            isShariah: fb?.isShariah ?? false,
            isEgx70: fb?.isEgx70 ?? false,
            date: todayStr,
            open: mapped.open > 0 ? mapped.open : mapped.close,
            high: mapped.high > 0 ? mapped.high : mapped.close,
            low: mapped.low > 0 ? mapped.low : mapped.close,
            close: mapped.close,
            previousClose: prev > 0 ? Number(prev.toFixed(4)) : mapped.close,
            change: Number(mapped.changeAbs.toFixed(4)),
            changePercent: Number(mapped.changePercent.toFixed(2)),
            change5dPercent: mapped.perfWeek !== null ? Number(mapped.perfWeek.toFixed(2)) : (fb?.change5dPercent ?? 0),
            volume: Math.round(mapped.volume),
            currency: profile.currencyCode,
            dollarVolume: Math.round(mapped.turnover > 0 ? mapped.turnover : mapped.close * mapped.volume),
            marketCap: Math.round(mapped.marketCap ?? fb?.marketCap ?? 0),
            beta: fb?.beta ?? 1.0,
            ema50: fb?.ema50 ?? null,
            ema200: fb?.ema200 ?? null,
            high52w: fb?.high52w ?? mapped.high,
            low52w: fb?.low52w ?? mapped.low,
            avgVol14d: fb?.avgVol14d ?? null,
            avgVol50d: fb?.avgVol50d ?? null,
            avgVol200d: fb?.avgVol200d ?? null,
            relVolume: fb?.relVolume ?? 1.05,
            sector: mapped.sector ?? fb?.sector ?? 'Equities',
            industry: mapped.industry ?? fb?.industry ?? 'Diversified',
            dividendYield: mapped.dividendYield ?? fb?.dividendYield ?? null,
            eps: mapped.eps ?? fb?.eps ?? null,
            peRatio: mapped.peRatio ?? fb?.peRatio ?? null,
            dataSource: `TradingView ${targetRegion} Live`,
            dataQualityFlag: 'VERIFIED',
            logoid: mapped.logoid ?? fb?.logoid ?? null,
          };
        })
        .filter((x): x is StockSnapshot => x !== null);
    };

    const idxConfig: Record<MarketRegion, { endpoint: string; indexTicker: string; yahooIndex: string }> = {
      EGX: { endpoint: 'https://scanner.tradingview.com/egypt/scan', indexTicker: 'EGX:EGX30', yahooIndex: '^CASE30' },
      US: { endpoint: 'https://scanner.tradingview.com/america/scan', indexTicker: 'SP:SPX', yahooIndex: '^GSPC' },
      SA: { endpoint: 'https://scanner.tradingview.com/ksa/scan', indexTicker: 'TADAWUL:TASI', yahooIndex: '^TASI.SR' },
      UAE: { endpoint: 'https://scanner.tradingview.com/uae/scan', indexTicker: 'DFM:DFMGI', yahooIndex: 'DFMGI.AE' },
      CN: { endpoint: 'https://scanner.tradingview.com/china/scan', indexTicker: 'SSE:000300', yahooIndex: '000300.SS' },
      HK: { endpoint: 'https://scanner.tradingview.com/global/scan', indexTicker: 'HSI:HSI', yahooIndex: '^HSI' },
      JP: { endpoint: 'https://scanner.tradingview.com/global/scan', indexTicker: 'TVC:NI225', yahooIndex: '^N225' },
      IN: { endpoint: 'https://scanner.tradingview.com/india/scan', indexTicker: 'NSE:NIFTY', yahooIndex: '^NSEI' },
      UK: { endpoint: 'https://scanner.tradingview.com/global/scan', indexTicker: 'TVC:UKX', yahooIndex: '^FTSE' },
    };
    const icfg = idxConfig[region];
    const cacheTtlMs = schedule.isOpen ? 1000 * 15 : 1000 * 60 * 3;

    try {
      const { data } = await this.fetchWithCacheAndDedupe<RegionalMarketSnapshot>(
        'tradingview-egypt-scan',
        `tv:region:v3:${region}:${limit}`,
        cacheTtlMs,
        async () => {
          const fallbackPool = region === 'EGX' && egxArchiveStocks.length > 0 ? egxArchiveStocks : profile.stocks;
          const fallbackMap = new Map(fallbackPool.map((s) => [s.code.toUpperCase(), s]));

          // Multi-exchange parallel scans covering EVERY exchange of the country
          let exchangeScans: Promise<{ exchangeId: string; rows: { s?: string; d?: unknown[] }[]; totalCount: number }>[] = [];
          if (region === 'EGX') {
            exchangeScans = [
              this.scanTvExchangeSlice('https://scanner.tradingview.com/egypt/scan', [], cols, Math.min(limit, 350)).then((r) => ({ exchangeId: 'EGX', ...r })),
            ];
          } else if (region === 'US') {
            const perEx = limit <= 50 ? limit : 500;
            const amexEx = limit <= 50 ? limit : 300;
            exchangeScans = [
              this.scanTvExchangeSlice('https://scanner.tradingview.com/america/scan', [
                { left: 'exchange', operation: 'equal', right: 'NASDAQ' },
                { left: 'type', operation: 'in_range', right: ['stock', 'dr'] },
                { left: 'is_primary', operation: 'equal', right: true },
              ], cols, perEx).then((r) => ({ exchangeId: 'NASDAQ', ...r })),
              this.scanTvExchangeSlice('https://scanner.tradingview.com/america/scan', [
                { left: 'exchange', operation: 'equal', right: 'NYSE' },
                { left: 'type', operation: 'in_range', right: ['stock', 'dr'] },
                { left: 'is_primary', operation: 'equal', right: true },
              ], cols, perEx).then((r) => ({ exchangeId: 'NYSE', ...r })),
              this.scanTvExchangeSlice('https://scanner.tradingview.com/america/scan', [
                { left: 'exchange', operation: 'equal', right: 'AMEX' },
                { left: 'type', operation: 'in_range', right: ['stock', 'dr', 'fund'] },
              ], cols, amexEx).then((r) => ({ exchangeId: 'AMEX', ...r })),
            ];
          } else if (region === 'SA') {
            exchangeScans = [
              this.scanTvExchangeSlice('https://scanner.tradingview.com/ksa/scan', [
                { left: 'type', operation: 'in_range', right: ['stock', 'dr'] },
              ], cols, Math.max(limit, 500)).then((r) => ({ exchangeId: 'TADAWUL', ...r })),
            ];
          } else if (region === 'UAE') {
            exchangeScans = [
              this.scanTvExchangeSlice('https://scanner.tradingview.com/uae/scan', [], cols, Math.max(limit, 300)).then((r) => ({ exchangeId: 'UAE', ...r })),
            ];
          } else if (region === 'CN') {
            const aLimit = limit <= 50 ? limit : 600;
            exchangeScans = [
              this.scanTvExchangeSlice('https://scanner.tradingview.com/china/scan', [
                { left: 'exchange', operation: 'equal', right: 'SSE' },
                { left: 'type', operation: 'in_range', right: ['stock', 'dr'] },
              ], cols, aLimit).then((r) => ({ exchangeId: 'SSE', ...r })),
              this.scanTvExchangeSlice('https://scanner.tradingview.com/china/scan', [
                { left: 'exchange', operation: 'equal', right: 'SZSE' },
                { left: 'type', operation: 'in_range', right: ['stock', 'dr'] },
              ], cols, aLimit).then((r) => ({ exchangeId: 'SZSE', ...r })),
            ];
          } else if (region === 'HK') {
            const hkLimit = limit <= 50 ? limit : 950;
            exchangeScans = [
              this.scanTvExchangeSlice('https://scanner.tradingview.com/hongkong/scan', [
                { left: 'exchange', operation: 'equal', right: 'HKEX' },
                { left: 'type', operation: 'in_range', right: ['stock', 'dr'] },
                { left: 'is_primary', operation: 'equal', right: true },
              ], cols, hkLimit).then((r) => ({ exchangeId: 'HKEX', ...r })),
            ];
          } else if (region === 'JP') {
            const tseLimit = limit <= 50 ? limit : 850;
            const regLimit = limit <= 50 ? 25 : 220;
            exchangeScans = [
              this.scanTvExchangeSlice('https://scanner.tradingview.com/japan/scan', [
                { left: 'exchange', operation: 'equal', right: 'TSE' },
                { left: 'type', operation: 'in_range', right: ['stock', 'dr'] },
              ], cols, tseLimit).then((r) => ({ exchangeId: 'TSE', ...r })),
              this.scanTvExchangeSlice('https://scanner.tradingview.com/japan/scan', [
                { left: 'exchange', operation: 'equal', right: 'NAG' },
                { left: 'type', operation: 'in_range', right: ['stock', 'dr'] },
              ], cols, regLimit).then((r) => ({ exchangeId: 'NAG', ...r })),
              this.scanTvExchangeSlice('https://scanner.tradingview.com/japan/scan', [
                { left: 'exchange', operation: 'equal', right: 'FSE' },
                { left: 'type', operation: 'in_range', right: ['stock', 'dr'] },
              ], cols, regLimit).then((r) => ({ exchangeId: 'FSE', ...r })),
              this.scanTvExchangeSlice('https://scanner.tradingview.com/japan/scan', [
                { left: 'exchange', operation: 'equal', right: 'SAP' },
                { left: 'type', operation: 'in_range', right: ['stock', 'dr'] },
              ], cols, regLimit).then((r) => ({ exchangeId: 'SAP', ...r })),
            ];
          } else if (region === 'IN') {
            const nseLimit = limit <= 50 ? limit : 750;
            const bseLimit = limit <= 50 ? limit : 450;
            exchangeScans = [
              this.scanTvExchangeSlice('https://scanner.tradingview.com/india/scan', [
                { left: 'exchange', operation: 'equal', right: 'NSE' },
                { left: 'type', operation: 'in_range', right: ['stock', 'dr'] },
              ], cols, nseLimit).then((r) => ({ exchangeId: 'NSE', ...r })),
              this.scanTvExchangeSlice('https://scanner.tradingview.com/india/scan', [
                { left: 'exchange', operation: 'equal', right: 'BSE' },
                { left: 'type', operation: 'in_range', right: ['stock', 'dr'] },
              ], cols, bseLimit).then((r) => ({ exchangeId: 'BSE', ...r })),
            ];
          } else if (region === 'UK') {
            const lseLimit = limit <= 50 ? limit : 950;
            exchangeScans = [
              this.scanTvExchangeSlice('https://scanner.tradingview.com/uk/scan', [
                { left: 'exchange', operation: 'in_range', right: ['LSE', 'LSIN'] },
                { left: 'type', operation: 'in_range', right: ['stock', 'dr'] },
              ], cols, lseLimit).then((r) => ({ exchangeId: 'LSE', ...r })),
            ];
          }

          const [scanResults, idxRes, yahooIdxRes, fxRes] = await Promise.all([
            Promise.all(exchangeScans),
            fetch(icfg.endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                symbols: { tickers: [icfg.indexTicker] },
                columns: ['name', 'close', 'change', 'open', 'high', 'low', 'description'],
              }),
              signal: AbortSignal.timeout(5000),
            }).catch(() => null),
            fetch(
              `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
                icfg.yahooIndex,
              )}?range=5d&interval=1d`,
              { headers: { 'User-Agent': 'Mozilla/5.0 FMIP-Research/1.0' }, signal: AbortSignal.timeout(5000) },
            ).catch(() => null),
            fetch('https://scanner.tradingview.com/global/scan', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                symbols: {
                  tickers: [
                    'FX_IDC:USDEGP',
                    'FX_IDC:USDSAR',
                    'FX_IDC:USDAED',
                    'FX_IDC:USDCNY',
                    'FX_IDC:USDHKD',
                    'FX_IDC:USDJPY',
                    'FX_IDC:USDINR',
                    'FX_IDC:USDGBP',
                  ],
                },
                columns: ['name', 'close'],
              }),
              signal: AbortSignal.timeout(4500),
            }).catch(() => null),
          ]);

          const mergedBySym = new Map<string, StockSnapshot>();
          const tvTotalByExchange = new Map<string, number>();

          for (const scan of scanResults) {
            if (
              scan.totalCount > 0 &&
              ['NASDAQ', 'NYSE', 'AMEX', 'SSE', 'SZSE', 'HKEX', 'TSE', 'NAG', 'FSE', 'SAP', 'NSE', 'BSE', 'LSE'].includes(scan.exchangeId)
            ) {
              tvTotalByExchange.set(scan.exchangeId, scan.totalCount);
            }
            const parsed = mapTvRowsToStocks(scan.rows, region, fallbackMap);
            for (const st of parsed) {
              if (!mergedBySym.has(st.symbol)) {
                mergedBySym.set(st.symbol, st);
              }
            }
          }

          // Merge fallback / local archive items if absent (e.g. EGX 265 archive stocks)
          for (const fb of fallbackPool) {
            if (!mergedBySym.has(fb.symbol)) {
              mergedBySym.set(fb.symbol, {
                ...fb,
                exchange: this.normalizeExchangeTag(
                  fb.exchange,
                  fb.code,
                  region,
                  fb.isEgx30,
                  fb.isEgx70,
                  fb.marketCap ?? 0,
                ),
              });
            }
          }

          const liveStocks = Array.from(mergedBySym.values()).sort(
            (a, b) => (b.dollarVolume || 0) - (a.dollarVolume || 0),
          );

          // Mark regional heavyweight leaders as isEgx30=true for Index Leaders filter
          if (region !== 'EGX') {
            liveStocks.slice(0, 30).forEach((s) => {
              s.isEgx30 = true;
            });
          }

          // Build per-country exchange directory counts
          const exCounts = new Map<string, number>();
          for (const s of liveStocks) {
            exCounts.set(s.exchange, (exCounts.get(s.exchange) ?? 0) + 1);
          }
          const exchanges = (COUNTRY_EXCHANGES[region] ?? []).map((def) => ({
            id: def.id,
            name: def.name,
            nameAr: def.nameAr,
            count: exCounts.get(def.id) ?? 0,
            totalCount: tvTotalByExchange.get(def.id) ?? exCounts.get(def.id) ?? 0,
          }));
          const totalListedCount = Math.max(
            liveStocks.length,
            Array.from(tvTotalByExchange.values()).reduce((a, b) => a + b, 0),
          );

          // Parse Benchmark Index Quote
          let idxClose = profile.mainIndexClose;
          let idxChgPct = profile.mainIndexChangePct;
          if (idxRes && idxRes.ok) {
            const j = (await idxRes.json()) as { data?: { d?: unknown[] }[] };
            const d = j.data?.[0]?.d;
            if (d && typeof d[1] === 'number' && d[1] > 0) {
              idxClose = Number(d[1].toFixed(2));
              idxChgPct = Number((Number(d[2] ?? 0)).toFixed(2));
            }
          } else if (yahooIdxRes && yahooIdxRes.ok) {
            const yj = (await yahooIdxRes.json()) as {
              chart?: { result?: { meta?: { regularMarketPrice?: number; chartPreviousClose?: number } }[] };
            };
            const meta = yj.chart?.result?.[0]?.meta;
            if (meta?.regularMarketPrice && meta.regularMarketPrice > 0) {
              idxClose = Number(meta.regularMarketPrice.toFixed(2));
              const prev = meta.chartPreviousClose ?? idxClose;
              if (prev > 0) idxChgPct = Number((((idxClose - prev) / prev) * 100).toFixed(2));
            }
          }

          let usdEgp = 53.96;
          let rateToUsd = profile.rateToUsd;
          if (fxRes && fxRes.ok) {
            const fj = (await fxRes.json()) as { data?: { s?: string; d?: unknown[] }[] };
            for (const item of fj.data ?? []) {
              const s = String(item.s ?? '');
              const val = Number(item.d?.[1] ?? 0);
              if (!Number.isFinite(val) || val <= 0) continue;
              if (s.includes('USDEGP')) usdEgp = Number(val.toFixed(4));
              if (region === 'SA' && s.includes('USDSAR')) rateToUsd = Number(val.toFixed(4));
              if (region === 'UAE' && s.includes('USDAED')) rateToUsd = Number(val.toFixed(4));
              if (region === 'CN' && s.includes('USDCNY')) rateToUsd = Number(val.toFixed(4));
              if (region === 'HK' && s.includes('USDHKD')) rateToUsd = Number(val.toFixed(4));
              if (region === 'JP' && s.includes('USDJPY')) rateToUsd = Number(val.toFixed(2));
              if (region === 'IN' && s.includes('USDINR')) rateToUsd = Number(val.toFixed(2));
              if (region === 'UK' && s.includes('USDGBP')) rateToUsd = Number(val.toFixed(4));
            }
          }

          const sectorMap = new Map<string, StockSnapshot[]>();
          for (const st of liveStocks) {
            const list = sectorMap.get(st.sector) ?? [];
            list.push(st);
            sectorMap.set(st.sector, list);
          }
          const liveSectors: SectorSummary[] = Array.from(sectorMap.entries())
            .map(([sector, items]) => {
              const totalTurnover = items.reduce((a, b) => a + b.dollarVolume, 0);
              const totalTurnoverEGP = Math.round((totalTurnover / Math.max(rateToUsd, 0.01)) * usdEgp);
              const wSum = items.reduce((a, b) => a + b.changePercent * Math.max(b.dollarVolume, 1), 0);
              const dSum = items.reduce((a, b) => a + Math.max(b.dollarVolume, 1), 0);
              const w5Sum = items.reduce((a, b) => a + b.change5dPercent * Math.max(b.dollarVolume, 1), 0);
              const leader = [...items].sort((a, b) => b.dollarVolume - a.dollarVolume)[0];
              return {
                sector,
                leaderSymbol: leader?.symbol ?? '',
                stockCount: items.length,
                totalTurnoverEGP,
                weightedChange1dPct: dSum > 0 ? Number((wSum / dSum).toFixed(2)) : 0,
                weightedChange5dPct: dSum > 0 ? Number((w5Sum / dSum).toFixed(2)) : 0,
                advancers: items.filter((s) => s.changePercent > 0).length,
                decliners: items.filter((s) => s.changePercent < 0).length,
              };
            })
            .sort((a, b) => b.totalTurnoverEGP - a.totalTurnoverEGP);

          const totalTurnoverLocal = liveStocks.reduce((a, b) => a + b.dollarVolume, 0);
          const fmtTurnover =
            totalTurnoverLocal >= 1e12
              ? `${(totalTurnoverLocal / 1e12).toFixed(2)}T ${profile.currencyCode}`
              : totalTurnoverLocal >= 1e9
                ? `${(totalTurnoverLocal / 1e9).toFixed(2)}B ${profile.currencyCode}`
                : `${(totalTurnoverLocal / 1e6).toFixed(1)}M ${profile.currencyCode}`;

          return {
            region,
            asOfDate: todayStr,
            fetchedAt: new Date().toISOString(),
            feedStatus: scanResults.some((s) => s.rows.length > 0) ? 'LIVE' : 'CACHED_FALLBACK',
            mainIndexSymbol: profile.mainIndexSymbol,
            mainIndexName: profile.mainIndexName,
            mainIndexClose: idxClose,
            mainIndexChangePct: idxChgPct,
            currencyCode: profile.currencyCode,
            rateToUsd,
            usdEgpRate: usdEgp,
            turnoverLocalFormatted: totalTurnoverLocal > 0 ? fmtTurnover : profile.turnoverLocalFormatted,
            advancers: liveStocks.filter((s) => s.changePercent > 0).length,
            decliners: liveStocks.filter((s) => s.changePercent < 0).length,
            unchanged: liveStocks.filter((s) => s.changePercent === 0).length,
            stocks: liveStocks,
            sectors: liveSectors.length > 0 ? liveSectors : profile.sectors,
            schedule,
            exchanges,
            totalListedCount,
          };
        },
        { emptyTtlMs: 30_000 },
      );
      return data;
    } catch {
      return {
        region,
        asOfDate: schedule.localDateStr,
        fetchedAt: new Date().toISOString(),
        feedStatus: 'CACHED_FALLBACK',
        mainIndexSymbol: profile.mainIndexSymbol,
        mainIndexName: profile.mainIndexName,
        mainIndexClose: profile.mainIndexClose,
        mainIndexChangePct: profile.mainIndexChangePct,
        currencyCode: profile.currencyCode,
        rateToUsd: profile.rateToUsd,
        usdEgpRate: 53.96,
        turnoverLocalFormatted: profile.turnoverLocalFormatted,
        advancers: profile.advancers,
        decliners: profile.decliners,
        unchanged: profile.unchanged,
        stocks: profile.stocks,
        sectors: profile.sectors,
        schedule,
        exchanges: (COUNTRY_EXCHANGES[region] ?? []).map((def) => ({
          id: def.id,
          name: def.name,
          nameAr: def.nameAr,
          count: profile.stocks.filter((s) => s.exchange === def.id).length,
        })),
        totalListedCount: profile.stocks.length,
      };
    }
  }

  public async searchRegionalStocks(region: MarketRegion, query: string): Promise<StockSnapshot[]> {
    const cleanQ = query.trim();
    if (!cleanQ) return [];
    const profile = INTERNATIONAL_MARKETS[region] ?? INTERNATIONAL_MARKETS.US;
    const cols = this.getTradingViewFundamentalColumns();
    const endpointsByRegion: Record<MarketRegion, string[]> = {
      EGX: ['https://scanner.tradingview.com/egypt/scan'],
      US: ['https://scanner.tradingview.com/america/scan'],
      SA: ['https://scanner.tradingview.com/ksa/scan'],
      UAE: ['https://scanner.tradingview.com/uae/scan'],
      CN: ['https://scanner.tradingview.com/china/scan'],
      HK: ['https://scanner.tradingview.com/hongkong/scan'],
      JP: ['https://scanner.tradingview.com/japan/scan'],
      IN: ['https://scanner.tradingview.com/india/scan'],
      UK: ['https://scanner.tradingview.com/uk/scan'],
    };
    const endpoints = endpointsByRegion[region] ?? ['https://scanner.tradingview.com/america/scan'];
    const todayStr = new Date().toISOString().slice(0, 10);

    const results = await Promise.all(
      endpoints.map(async (ep) => {
        try {
          const res = await fetch(ep, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              filter: [
                { left: 'name,description', operation: 'match', right: cleanQ },
                { left: 'type', operation: 'in_range', right: ['stock', 'dr'] },
              ],
              options: { lang: 'en' },
              columns: cols,
              sort: { sortBy: 'Value.Traded', sortOrder: 'desc' },
              range: [0, 40],
            }),
            signal: AbortSignal.timeout(5000),
          });
          if (!res.ok) return [];
          const j = (await res.json()) as { data?: { s?: string; d?: unknown[] }[] };
          return j.data ?? [];
        } catch {
          return [];
        }
      }),
    );

    const out: StockSnapshot[] = [];
    const seen = new Set<string>();
    for (const rows of results) {
      for (const item of rows) {
        const rawSym = String(item.s ?? '');
        const mapped = this.mapTradingViewRow(item);
        if (!mapped.code || mapped.close <= 0) continue;
        const sym = this.toRegionalSymbol(rawSym, mapped.code, region);
        if (seen.has(sym)) continue;
        seen.add(sym);
        const rawEx = rawSym.includes(':') ? rawSym.split(':')[0] : profile.exchangeName;
        const exchange = this.normalizeExchangeTag(rawEx, mapped.code, region, false, false, mapped.marketCap ?? 0);
        const prev = mapped.close - mapped.changeAbs;
        out.push({
          symbol: sym,
          code: mapped.code,
          exchange,
          name: mapped.description || mapped.code,
          nameAr: '',
          type: 'EQUITY',
          isEgx30: false,
          isShariah: false,
          isEgx70: false,
          date: todayStr,
          open: mapped.open > 0 ? mapped.open : mapped.close,
          high: mapped.high > 0 ? mapped.high : mapped.close,
          low: mapped.low > 0 ? mapped.low : mapped.close,
          close: mapped.close,
          previousClose: prev > 0 ? Number(prev.toFixed(4)) : mapped.close,
          change: Number(mapped.changeAbs.toFixed(4)),
          changePercent: Number(mapped.changePercent.toFixed(2)),
          change5dPercent: mapped.perfWeek !== null ? Number(mapped.perfWeek.toFixed(2)) : 0,
          volume: Math.round(mapped.volume),
          currency: profile.currencyCode,
          dollarVolume: Math.round(mapped.turnover > 0 ? mapped.turnover : mapped.close * mapped.volume),
          marketCap: Math.round(mapped.marketCap ?? 0),
          beta: 1.0,
          ema50: null,
          ema200: null,
          high52w: mapped.high,
          low52w: mapped.low,
          avgVol14d: null,
          avgVol50d: null,
          avgVol200d: null,
          relVolume: 1.0,
          sector: mapped.sector ?? 'Equities',
          industry: mapped.industry ?? 'Diversified',
          dividendYield: mapped.dividendYield ?? null,
          eps: mapped.eps ?? null,
          peRatio: mapped.peRatio ?? null,
          dataSource: `TradingView ${region} Search`,
          dataQualityFlag: 'VERIFIED',
          logoid: mapped.logoid ?? null,
        });
      }
    }
    return out;
  }

  public async fetchLiveCbePolicyRates(): Promise<CbePolicyRateInfo | null> {
    try {
      const { data } = await this.fetchWithCacheAndDedupe<CbePolicyRateInfo | null>(
        'tradingeconomics-cbe',
        'cbe:policy:rates:live',
        1000 * 60 * 5,
        async () => {
          const res = await fetch('https://tradingeconomics.com/egypt/interest-rate', {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0',
              Accept: 'text/html,application/xhtml+xml',
            },
            signal: AbortSignal.timeout(5500),
          });
          if (!res.ok) return null;
          const html = await res.text();
          const parsed = parseCbePolicyRatesFromHtml(html);
          if (parsed) {
            this.lastGoodCbePolicy = parsed;
          }
          return parsed;
        },
        { emptyTtlMs: 60_000 },
      );
      return data ?? this.lastGoodCbePolicy;
    } catch {
      return this.lastGoodCbePolicy;
    }
  }

  public async fetchLiveCommoditiesAndFx(): Promise<{
    usdEgp: number;
    eurEgp: number;
    gbpEgp: number;
    sarEgp: number;
    aedEgp: number;
    sarUsd: number;
    aedUsd: number;
    cnyUsd: number;
    hkdUsd: number;
    jpyUsd: number;
    inrUsd: number;
    gbpUsd: number;
    quotes: Record<string, { priceUsd: number; change24hPct: number; high24hUsd: number; low24hUsd: number }>;
  }> {
    const baseKarats = computeGoldKaratsFromSpot({
      spotGoldUsdPerOz: 3793.65,
      usdEgpRate: 54.09,
      spotSilverUsdPerOz: 44.2,
    });
    const baseCross = computeEgxCrossRates({
      usdEgp: 54.09,
      eurEgp: 57.95,
      gbpEgp: 69.04,
      gbpUsd: 0.784,
      sarUsd: 3.751,
      aedUsd: 3.6725,
    });
    const defaults = {
      usdEgp: baseCross.usdEgp,
      eurEgp: baseCross.eurEgp,
      gbpEgp: baseCross.gbpEgp,
      sarEgp: baseCross.sarEgp,
      aedEgp: baseCross.aedEgp,
      sarUsd: 3.751,
      aedUsd: 3.6725,
      cnyUsd: 6.6712,
      hkdUsd: 7.8286,
      jpyUsd: 160.94,
      inrUsd: 92.43,
      gbpUsd: 0.784,
      quotes: {
        'gold-24k-eg': {
          priceUsd: baseKarats.gold24kUsdPerGram,
          change24hPct: -0.98,
          high24hUsd: Number((baseKarats.gold24kUsdPerGram * 1.008).toFixed(3)),
          low24hUsd: Number((baseKarats.gold24kUsdPerGram * 0.992).toFixed(3)),
        },
        'gold-spot': { priceUsd: 3793.65, change24hPct: -1.0, high24hUsd: 3842.95, low24hUsd: 3778.08 },
        'gold-21k-eg': {
          priceUsd: baseKarats.gold21kUsdPerGram,
          change24hPct: -0.98,
          high24hUsd: Number((baseKarats.gold21kUsdPerGram * 1.008).toFixed(3)),
          low24hUsd: Number((baseKarats.gold21kUsdPerGram * 0.992).toFixed(3)),
        },
        'gold-18k-eg': {
          priceUsd: baseKarats.gold18kUsdPerGram,
          change24hPct: -0.98,
          high24hUsd: Number((baseKarats.gold18kUsdPerGram * 1.008).toFixed(3)),
          low24hUsd: Number((baseKarats.gold18kUsdPerGram * 0.992).toFixed(3)),
        },
        'gold-pound-eg': {
          priceUsd: baseKarats.goldPound21k8gUsd,
          change24hPct: -0.98,
          high24hUsd: Number((baseKarats.goldPound21k8gUsd * 1.008).toFixed(2)),
          low24hUsd: Number((baseKarats.goldPound21k8gUsd * 0.992).toFixed(2)),
        },
        'silver-spot': { priceUsd: 44.2, change24hPct: 0.85, high24hUsd: 44.85, low24hUsd: 43.4 },
        'silver-925-eg': {
          priceUsd: baseKarats.silver925UsdPerGram,
          change24hPct: 0.85,
          high24hUsd: Number((baseKarats.silver925UsdPerGram * 1.015).toFixed(3)),
          low24hUsd: Number((baseKarats.silver925UsdPerGram * 0.985).toFixed(3)),
        },
        'platinum-spot': { priceUsd: 1084.5, change24hPct: -0.35, high24hUsd: 1096.0, low24hUsd: 1072.2 },
        'palladium-spot': { priceUsd: 1120.0, change24hPct: 0.95, high24hUsd: 1134.5, low24hUsd: 1106.0 },
        'copper-spot': { priceUsd: 4.52, change24hPct: 0.82, high24hUsd: 4.58, low24hUsd: 4.47 },
        'brent-crude': { priceUsd: 73.4, change24hPct: 1.05, high24hUsd: 74.2, low24hUsd: 72.5 },
        'wti-crude': { priceUsd: 69.8, change24hPct: 0.98, high24hUsd: 70.5, low24hUsd: 68.9 },
        'nat-gas': { priceUsd: 3.18, change24hPct: -1.15, high24hUsd: 3.26, low24hUsd: 3.12 },
      } as Record<string, { priceUsd: number; change24hPct: number; high24hUsd: number; low24hUsd: number }>,
    };

    try {
      const { data } = await this.fetchWithCacheAndDedupe(
        'tradingview-egypt-scan',
        'tv:global:commodities_fx_v4',
        1000 * 5,
        async () => {
          const [tvRes, brentRes, wtiRes, yhGoldRes, yhEgpRes, erRes] = await Promise.all([
            fetch('https://scanner.tradingview.com/global/scan', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                symbols: {
                  tickers: [
                    'TVC:GOLD',
                    'OANDA:XAUUSD',
                    'TVC:SILVER',
                    'TVC:PLATINUM',
                    'TVC:PALLADIUM',
                    'COMEX:HG1!',
                    'TVC:UKOIL',
                    'TVC:USOIL',
                    'NYMEX:NG1!',
                    'FX_IDC:USDEGP',
                    'FX_IDC:EUREGP',
                    'FX_IDC:GBPEGP',
                    'FX_IDC:USDSAR',
                    'FX_IDC:USDAED',
                    'FX_IDC:USDCNY',
                    'FX_IDC:USDHKD',
                    'FX_IDC:USDJPY',
                    'FX_IDC:USDINR',
                    'FX_IDC:USDGBP',
                  ],
                },
                columns: ['name', 'close', 'change', 'high', 'low'],
              }),
              signal: AbortSignal.timeout(5500),
            }).catch(() => null),
            fetch('https://query1.finance.yahoo.com/v8/finance/chart/BZ=F?range=2d&interval=1d', {
              headers: { 'User-Agent': 'Mozilla/5.0 FMIP-Research/1.0' },
              signal: AbortSignal.timeout(4500),
            }).catch(() => null),
            fetch('https://query1.finance.yahoo.com/v8/finance/chart/CL=F?range=2d&interval=1d', {
              headers: { 'User-Agent': 'Mozilla/5.0 FMIP-Research/1.0' },
              signal: AbortSignal.timeout(4500),
            }).catch(() => null),
            fetch('https://query1.finance.yahoo.com/v8/finance/chart/GC=F?range=2d&interval=1d', {
              headers: { 'User-Agent': 'Mozilla/5.0 FMIP-Research/1.0' },
              signal: AbortSignal.timeout(4500),
            }).catch(() => null),
            fetch('https://query1.finance.yahoo.com/v8/finance/chart/EGP=X?range=2d&interval=1d', {
              headers: { 'User-Agent': 'Mozilla/5.0 FMIP-Research/1.0' },
              signal: AbortSignal.timeout(4500),
            }).catch(() => null),
            fetch('https://open.er-api.com/v6/latest/USD', {
              signal: AbortSignal.timeout(4000),
            }).catch(() => null),
          ]);

          const out = {
            ...defaults,
            quotes: { ...defaults.quotes },
          };

          const tvMap: Record<string, string> = {
            'TVC:GOLD': 'gold-spot',
            'TVC:SILVER': 'silver-spot',
            'TVC:PLATINUM': 'platinum-spot',
            'TVC:PALLADIUM': 'palladium-spot',
            'COMEX:HG1!': 'copper-spot',
            'TVC:UKOIL': 'brent-crude',
            'TVC:USOIL': 'wti-crude',
            'NYMEX:NG1!': 'nat-gas',
          };

          let tvUsdEgp: number | null = null;
          let tvEurEgp: number | null = null;
          let tvGbpEgp: number | null = null;
          let tvSpotGold: number | null = null;
          let oandaSpotGold: number | null = null;
          let tvGoldChg: number | null = null;
          let tvGoldHigh: number | null = null;
          let tvGoldLow: number | null = null;

          if (tvRes && tvRes.ok) {
            const j = (await tvRes.json()) as { data?: { s?: string; d?: unknown[] }[] };
            for (const item of j.data ?? []) {
              const s = String(item.s ?? '');
              const close = Number(item.d?.[1] ?? 0);
              const chg = Number(item.d?.[2] ?? 0);
              const high = Number(item.d?.[3] ?? close);
              const low = Number(item.d?.[4] ?? close);
              if (!Number.isFinite(close) || close <= 0) continue;

              if (s === 'FX_IDC:USDEGP') tvUsdEgp = Number(close.toFixed(4));
              else if (s === 'FX_IDC:EUREGP') tvEurEgp = Number(close.toFixed(4));
              else if (s === 'FX_IDC:GBPEGP') tvGbpEgp = Number(close.toFixed(4));
              else if (s === 'FX_IDC:USDSAR') out.sarUsd = Number(close.toFixed(4));
              else if (s === 'FX_IDC:USDAED') out.aedUsd = Number(close.toFixed(4));
              else if (s === 'FX_IDC:USDCNY') out.cnyUsd = Number(close.toFixed(4));
              else if (s === 'FX_IDC:USDHKD') out.hkdUsd = Number(close.toFixed(4));
              else if (s === 'FX_IDC:USDJPY') out.jpyUsd = Number(close.toFixed(2));
              else if (s === 'FX_IDC:USDINR') out.inrUsd = Number(close.toFixed(2));
              else if (s === 'FX_IDC:USDGBP') out.gbpUsd = Number(close.toFixed(4));
              else if (s === 'TVC:GOLD') {
                tvSpotGold = close;
                tvGoldChg = chg;
                tvGoldHigh = high > 0 ? high : close;
                tvGoldLow = low > 0 ? low : close;
              } else if (s === 'OANDA:XAUUSD') {
                oandaSpotGold = close;
                if (tvGoldChg === null) tvGoldChg = chg;
                if (tvGoldHigh === null) tvGoldHigh = high > 0 ? high : close;
                if (tvGoldLow === null) tvGoldLow = low > 0 ? low : close;
              } else if (tvMap[s]) {
                out.quotes[tvMap[s]] = {
                  priceUsd: Number(close.toFixed(3)),
                  change24hPct: Number(chg.toFixed(2)),
                  high24hUsd: Number((high > 0 ? high : close).toFixed(3)),
                  low24hUsd: Number((low > 0 ? low : close).toFixed(3)),
                };
              }
            }
          }

          const readYahooMeta = async (res: Response | null) => {
            if (!res || !res.ok) return null;
            const yj = (await res.json()) as {
              chart?: {
                result?: {
                  meta?: {
                    regularMarketPrice?: number;
                    chartPreviousClose?: number;
                    regularMarketDayHigh?: number;
                    regularMarketDayLow?: number;
                  };
                }[];
              };
            };
            return yj.chart?.result?.[0]?.meta ?? null;
          };

          const [brentMeta, wtiMeta, goldMeta, egpMeta, erJson] = await Promise.all([
            readYahooMeta(brentRes),
            readYahooMeta(wtiRes),
            readYahooMeta(yhGoldRes),
            readYahooMeta(yhEgpRes),
            erRes && erRes.ok
              ? (erRes.json().catch(() => null) as Promise<{ rates?: Record<string, number> } | null>)
              : Promise.resolve(null),
          ]);

          const applyYahooQuote = (m: Awaited<ReturnType<typeof readYahooMeta>>, assetId: string) => {
            if (m?.regularMarketPrice && m.regularMarketPrice > 0) {
              const prev = m.chartPreviousClose ?? m.regularMarketPrice;
              const pct = prev > 0 ? ((m.regularMarketPrice - prev) / prev) * 100 : 0;
              out.quotes[assetId] = {
                priceUsd: Number(m.regularMarketPrice.toFixed(2)),
                change24hPct: Number(pct.toFixed(2)),
                high24hUsd: Number((m.regularMarketDayHigh ?? m.regularMarketPrice).toFixed(2)),
                low24hUsd: Number((m.regularMarketDayLow ?? m.regularMarketPrice).toFixed(2)),
              };
            }
          };

          applyYahooQuote(brentMeta, 'brent-crude');
          applyYahooQuote(wtiMeta, 'wti-crude');

          // Reconcile accurate USD/EGP FX rate across TradingView, Yahoo Finance, and Open ER API
          const erRates = erJson?.rates ?? {};
          out.usdEgp = reconcileLiveUsdEgp({
            tvUsdEgp,
            yahooUsdEgp: egpMeta?.regularMarketPrice ?? null,
            erApiUsdEgp: erRates.EGP ?? null,
            fallbackUsdEgp: defaults.usdEgp,
          });
          if (erRates.SAR && out.sarUsd === defaults.sarUsd) out.sarUsd = Number(erRates.SAR.toFixed(4));
          if (erRates.AED && out.aedUsd === defaults.aedUsd) out.aedUsd = Number(erRates.AED.toFixed(4));
          if (erRates.GBP && out.gbpUsd === defaults.gbpUsd) out.gbpUsd = Number(erRates.GBP.toFixed(4));

          const fallbackEurEgp =
            erRates.EUR && erRates.EUR > 0 ? Number((out.usdEgp / erRates.EUR).toFixed(4)) : null;
          const cross = computeEgxCrossRates({
            usdEgp: out.usdEgp,
            eurEgp: tvEurEgp ?? fallbackEurEgp,
            gbpEgp: tvGbpEgp,
            gbpUsd: out.gbpUsd,
            sarUsd: out.sarUsd,
            aedUsd: out.aedUsd,
          });
          out.eurEgp = cross.eurEgp;
          out.gbpEgp = cross.gbpEgp;
          out.sarEgp = cross.sarEgp;
          out.aedEgp = cross.aedEgp;

          // Reconcile accurate spot gold across TVC:GOLD + OANDA:XAUUSD (+ Yahoo GC=F fallback)
          const reconciledGoldUsd = reconcileLiveSpotGoldUsd({
            tvSpotGold,
            oandaSpotGold,
            yahooFuturesGold: goldMeta?.regularMarketPrice ?? null,
            fallbackSpotGold: defaults.quotes['gold-spot'].priceUsd,
          });
          const yfGoldPrev = goldMeta?.chartPreviousClose ?? reconciledGoldUsd;
          const yfGoldPct = yfGoldPrev > 0 ? ((reconciledGoldUsd - yfGoldPrev) / yfGoldPrev) * 100 : -1.0;
          const spotGoldChg = Number((tvGoldChg ?? yfGoldPct).toFixed(2));
          out.quotes['gold-spot'] = {
            priceUsd: reconciledGoldUsd,
            change24hPct: spotGoldChg,
            high24hUsd: Number(Math.max(reconciledGoldUsd, tvGoldHigh ?? reconciledGoldUsd * 1.005).toFixed(2)),
            low24hUsd: Number(Math.min(reconciledGoldUsd, tvGoldLow ?? reconciledGoldUsd * 0.995).toFixed(2)),
          };

          // Compute exact 24K (primary), 21K, 18K, 8g Gold Pound & Silver 925 from reconciled spot & live FX
          const spotSilverUsd = out.quotes['silver-spot']?.priceUsd ?? defaults.quotes['silver-spot'].priceUsd;
          const silverChg = out.quotes['silver-spot']?.change24hPct ?? 0.85;
          const karats = computeGoldKaratsFromSpot({
            spotGoldUsdPerOz: reconciledGoldUsd,
            usdEgpRate: out.usdEgp,
            spotSilverUsdPerOz: spotSilverUsd,
          });

          const goldHiRatio = out.quotes['gold-spot'].high24hUsd / Math.max(1, reconciledGoldUsd);
          const goldLoRatio = out.quotes['gold-spot'].low24hUsd / Math.max(1, reconciledGoldUsd);

          out.quotes['gold-24k-eg'] = {
            priceUsd: Number(karats.gold24kUsdPerGram.toFixed(3)),
            change24hPct: spotGoldChg,
            high24hUsd: Number((karats.gold24kUsdPerGram * goldHiRatio).toFixed(3)),
            low24hUsd: Number((karats.gold24kUsdPerGram * goldLoRatio).toFixed(3)),
          };
          out.quotes['gold-21k-eg'] = {
            priceUsd: Number(karats.gold21kUsdPerGram.toFixed(3)),
            change24hPct: spotGoldChg,
            high24hUsd: Number((karats.gold21kUsdPerGram * goldHiRatio).toFixed(3)),
            low24hUsd: Number((karats.gold21kUsdPerGram * goldLoRatio).toFixed(3)),
          };
          out.quotes['gold-18k-eg'] = {
            priceUsd: Number(karats.gold18kUsdPerGram.toFixed(3)),
            change24hPct: spotGoldChg,
            high24hUsd: Number((karats.gold18kUsdPerGram * goldHiRatio).toFixed(3)),
            low24hUsd: Number((karats.gold18kUsdPerGram * goldLoRatio).toFixed(3)),
          };
          out.quotes['gold-pound-eg'] = {
            priceUsd: Number(karats.goldPound21k8gUsd.toFixed(2)),
            change24hPct: spotGoldChg,
            high24hUsd: Number((karats.goldPound21k8gUsd * goldHiRatio).toFixed(2)),
            low24hUsd: Number((karats.goldPound21k8gUsd * goldLoRatio).toFixed(2)),
          };
          out.quotes['silver-925-eg'] = {
            priceUsd: Number(karats.silver925UsdPerGram.toFixed(3)),
            change24hPct: silverChg,
            high24hUsd: Number((karats.silver925UsdPerGram * 1.015).toFixed(3)),
            low24hUsd: Number((karats.silver925UsdPerGram * 0.985).toFixed(3)),
          };

          return out;
        },
      );
      return data;
    } catch {
      return defaults;
    }
  }
}
