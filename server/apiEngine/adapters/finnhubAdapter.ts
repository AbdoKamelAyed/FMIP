import type { NewsArticle, NormalizedBar } from '../../../src/shared/types.ts';
import { RateLimitError } from '../rateLimiter.ts';
import type {
  HistoricalBarsQuery,
  IDataProviderAdapter,
  NewsQuery,
  NormalizedQuote,
  ProviderCapability,
  ProviderHealthReport,
  ProviderMetadata,
  ProviderRequestContext,
  QuoteQuery,
} from '../types.ts';

/**
 * Production Finnhub Adapter (Free Tier: 60 API calls/min, server env FINNHUB_KEY only).
 * Normalizes Finnhub `/quote`, `/stock/candle`, and `/news` into shared FMIP data contracts.
 */
export class FinnhubLiveAdapter implements IDataProviderAdapter {
  public readonly metadata: ProviderMetadata;

  constructor() {
    this.metadata = {
      id: 'finnhub-live',
      name: 'Finnhub Market Data API',
      tier: 'OPTIONAL_ENV_KEY',
      capabilities: ['QUOTE', 'HISTORICAL_BARS', 'NEWS'],
      quota: {
        requestsPerSecond: 10,
        requestsPerMinute: 60,
        requestsPerDay: 86400,
        maxSymbolsPerRequest: 1,
      },
      supportedMarkets: ['US Equities', 'Global FX', 'Market News'],
      historicalCoverage: '1 year free daily candles',
      latencyType: 'Real-time US / Delayed Global',
      websocketAvailable: true,
      commercialRedistributionAllowed: false,
      licensingNote: 'Finnhub free tier: non-commercial personal research only; max 60 req/min.',
      authRequirement: 'Server env FINNHUB_KEY via X-Finnhub-Token header',
      defaultTtlMs: {
        QUOTE: 30_000,
        HISTORICAL_BARS: 1000 * 60 * 30,
        NEWS: 1000 * 60 * 15,
        MACRO: 1000 * 60 * 60 * 6,
        DIVIDENDS: 1000 * 60 * 60 * 12,
      },
      staleWhileRevalidateMs: 1000 * 60 * 5,
    };
  }

  public isConfigured(): boolean {
    return Boolean(process.env.FINNHUB_KEY);
  }

  public supports(capability: ProviderCapability): boolean {
    return this.metadata.capabilities.includes(capability);
  }

  private getApiKey(): string {
    const key = process.env.FINNHUB_KEY;
    if (!key) {
      throw new Error('FINNHUB_KEY environment variable is not configured on the server.');
    }
    return key;
  }

  public async fetchQuote(
    query: QuoteQuery,
    ctx: ProviderRequestContext,
  ): Promise<NormalizedQuote> {
    const key = this.getApiKey();
    const url = `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(query.symbol)}`;
    const res = await fetch(url, {
      headers: { 'X-Finnhub-Token': key },
      signal: AbortSignal.timeout(ctx.timeoutMs ?? 6000),
    });
    if (res.status === 429) {
      const retrySec = Number(res.headers.get('retry-after') ?? 60) || 60;
      throw new RateLimitError(this.metadata.id, retrySec * 1000, 'Finnhub HTTP 429 rate limit');
    }
    if (!res.ok) {
      throw new Error(`Finnhub quote failed with HTTP ${res.status}`);
    }
    const raw = (await res.json()) as {
      c?: number;
      d?: number;
      dp?: number;
      h?: number;
      l?: number;
      o?: number;
      pc?: number;
      t?: number;
    };
    const price = Number(raw.c ?? 0);
    if (!Number.isFinite(price) || price <= 0) {
      throw new Error(`Finnhub returned empty quote for ${query.symbol}`);
    }
    return {
      symbol: query.symbol,
      price,
      open: Number(raw.o ?? price),
      high: Number(raw.h ?? price),
      low: Number(raw.l ?? price),
      previousClose: Number(raw.pc ?? price),
      change: Number(raw.d ?? 0),
      changePercent: Number(raw.dp ?? 0),
      volume: 0,
      timestampMs: Number(raw.t ?? Math.floor(Date.now() / 1000)) * 1000,
      currency: 'USD',
      source: 'Finnhub API',
      isDelayed: false,
    };
  }

  public async fetchHistoricalBars(
    query: HistoricalBarsQuery,
    ctx: ProviderRequestContext,
  ): Promise<NormalizedBar[]> {
    const key = this.getApiKey();
    const resolutionMap: Record<HistoricalBarsQuery['timeframe'], string> = {
      '1m': '1',
      '5m': '5',
      '15m': '15',
      '1h': '60',
      '1d': 'D',
      '1w': 'W',
      '1mo': 'M',
    };
    const toSec = Math.floor(Date.now() / 1000);
    const fromSec = toSec - Math.min(365, Math.max(30, query.limit)) * 86400;
    const resolution = resolutionMap[query.timeframe] ?? 'D';
    const url = `https://finnhub.io/api/v1/stock/candle?symbol=${encodeURIComponent(
      query.symbol,
    )}&resolution=${resolution}&from=${fromSec}&to=${toSec}`;

    const res = await fetch(url, {
      headers: { 'X-Finnhub-Token': key },
      signal: AbortSignal.timeout(ctx.timeoutMs ?? 7000),
    });
    if (res.status === 429) {
      const retrySec = Number(res.headers.get('retry-after') ?? 60) || 60;
      throw new RateLimitError(this.metadata.id, retrySec * 1000, 'Finnhub HTTP 429 rate limit');
    }
    if (!res.ok) {
      throw new Error(`Finnhub candles failed with HTTP ${res.status}`);
    }
    const raw = (await res.json()) as {
      s?: string;
      t?: number[];
      o?: number[];
      h?: number[];
      l?: number[];
      c?: number[];
      v?: number[];
    };
    if (raw.s !== 'ok' || !Array.isArray(raw.t)) {
      return [];
    }
    return raw.t.map((tsSec, idx) => {
      const tsMs = tsSec * 1000;
      const close = Number(raw.c?.[idx] ?? 0);
      return {
        date: new Date(tsMs).toISOString().slice(0, 10),
        timestamp: tsMs,
        open: Number(raw.o?.[idx] ?? close),
        high: Number(raw.h?.[idx] ?? close),
        low: Number(raw.l?.[idx] ?? close),
        close,
        adjustedClose: close,
        volume: Number(raw.v?.[idx] ?? 0),
        source: 'Finnhub API',
      };
    });
  }

  public async fetchNews(
    query: NewsQuery,
    ctx: ProviderRequestContext,
  ): Promise<NewsArticle[]> {
    const key = this.getApiKey();
    const url = query.symbol
      ? `https://finnhub.io/api/v1/company-news?symbol=${encodeURIComponent(
          query.symbol,
        )}&from=2026-11-01&to=2026-12-03`
      : `https://finnhub.io/api/v1/news?category=general`;

    const res = await fetch(url, {
      headers: { 'X-Finnhub-Token': key },
      signal: AbortSignal.timeout(ctx.timeoutMs ?? 6000),
    });
    if (res.status === 429) {
      throw new RateLimitError(this.metadata.id, 60_000, 'Finnhub HTTP 429 rate limit');
    }
    if (!res.ok) {
      throw new Error(`Finnhub news failed with HTTP ${res.status}`);
    }
    const items = (await res.json()) as {
      id?: number;
      headline?: string;
      url?: string;
      source?: string;
      datetime?: number;
    }[];
    return items.slice(0, query.limit).map((item, idx) => ({
      id: `finnhub-${item.id ?? idx}`,
      title: String(item.headline ?? ''),
      url: String(item.url ?? ''),
      sourceDomain: String(item.source ?? 'finnhub'),
      publishedAt: item.datetime
        ? new Date(item.datetime * 1000).toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10),
      language: 'English',
      tone: null,
      sentimentLabel: 'NEUTRAL',
      relatedSector: 'Global Equities',
      relatedSymbols: query.symbol ? [query.symbol] : [],
      dataSource: 'Finnhub News API',
    }));
  }

  public async healthCheck(ctx: ProviderRequestContext): Promise<ProviderHealthReport> {
    const started = Date.now();
    if (!this.isConfigured()) {
      return {
        providerId: this.metadata.id,
        healthy: false,
        circuitState: 'CLOSED',
        latencyMs: 0,
        checkedAt: new Date().toISOString(),
        message: 'FINNHUB_KEY not configured in server environment',
      };
    }
    try {
      await this.fetchQuote({ symbol: 'AAPL' }, ctx);
      return {
        providerId: this.metadata.id,
        healthy: true,
        circuitState: 'CLOSED',
        latencyMs: Date.now() - started,
        checkedAt: new Date().toISOString(),
      };
    } catch (err) {
      return {
        providerId: this.metadata.id,
        healthy: false,
        circuitState: 'OPEN',
        latencyMs: Date.now() - started,
        checkedAt: new Date().toISOString(),
        message: err instanceof Error ? err.message : String(err),
      };
    }
  }
}

export interface MockFinnhubOptions {
  id?: string;
  simulatedLatencyMs?: number;
  maxRequestsBefore429?: number;
  forceFailWith503?: boolean;
  requestsPerMinute?: number;
  requestsPerDay?: number;
  requestsPerSecond?: number;
}

/**
 * Deterministic Mock Finnhub Adapter strictly isolated for engine verification,
 * Cloud Functions quota-exhaustion testing, and circuit-breaker drills.
 */
export class MockFinnhubAdapter implements IDataProviderAdapter {
  public readonly metadata: ProviderMetadata;
  public callCount = 0;
  private simulatedLatencyMs: number;
  private maxRequestsBefore429: number;
  private forceFailWith503: boolean;

  constructor(options: MockFinnhubOptions = {}) {
    this.simulatedLatencyMs = options.simulatedLatencyMs ?? 10;
    this.maxRequestsBefore429 = options.maxRequestsBefore429 ?? Number.POSITIVE_INFINITY;
    this.forceFailWith503 = options.forceFailWith503 ?? false;

    this.metadata = {
      id: options.id ?? 'finnhub-mock',
      name: 'Finnhub Free-Tier Mock Adapter (Test Harness)',
      tier: 'MOCK_TEST_ADAPTER',
      capabilities: ['QUOTE', 'HISTORICAL_BARS', 'NEWS'],
      quota: {
        requestsPerSecond: options.requestsPerSecond ?? 5,
        requestsPerMinute: options.requestsPerMinute ?? 60,
        requestsPerDay: options.requestsPerDay ?? 500,
        maxSymbolsPerRequest: 1,
      },
      supportedMarkets: ['US Equities (Test Fixtures)'],
      historicalCoverage: 'Deterministic test bars',
      latencyType: 'Simulated Test Latency',
      websocketAvailable: false,
      commercialRedistributionAllowed: false,
      licensingNote: 'Test-only deterministic mock adapter; never mixed into live market data.',
      authRequirement: 'None (Test Fixture)',
      defaultTtlMs: {
        QUOTE: 15_000,
        HISTORICAL_BARS: 60_000,
        NEWS: 60_000,
        MACRO: 60_000,
        DIVIDENDS: 60_000,
      },
      staleWhileRevalidateMs: 45_000,
    };
  }

  public setFaultInjection(opts: {
    forceFailWith503?: boolean;
    maxRequestsBefore429?: number;
  }): void {
    if (opts.forceFailWith503 !== undefined) {
      this.forceFailWith503 = opts.forceFailWith503;
    }
    if (opts.maxRequestsBefore429 !== undefined) {
      this.maxRequestsBefore429 = opts.maxRequestsBefore429;
    }
  }

  public isConfigured(): boolean {
    return true;
  }

  public supports(capability: ProviderCapability): boolean {
    return this.metadata.capabilities.includes(capability);
  }

  private async simulateUpstreamCall(): Promise<void> {
    this.callCount += 1;
    if (this.simulatedLatencyMs > 0) {
      await new Promise((r) => setTimeout(r, this.simulatedLatencyMs));
    }
    if (this.forceFailWith503) {
      throw new Error('MockFinnhubAdapter: simulated HTTP 503 upstream outage');
    }
    if (this.callCount > this.maxRequestsBefore429) {
      throw new RateLimitError(
        this.metadata.id,
        15_000,
        `MockFinnhubAdapter: simulated HTTP 429 rate limit on call #${this.callCount}`,
      );
    }
  }

  public async fetchQuote(
    query: QuoteQuery,
    _ctx: ProviderRequestContext,
  ): Promise<NormalizedQuote> {
    await this.simulateUpstreamCall();
    // Mirrors Finnhub `/quote` JSON payload (`c, d, dp, h, l, o, pc, t`) before normalization
    const rawFinnhubPayload = {
      c: 242.65,
      d: 3.15,
      dp: 1.315,
      h: 244.1,
      l: 238.9,
      o: 239.5,
      pc: 239.5,
      t: 1796227200,
    };
    return {
      symbol: query.symbol.toUpperCase(),
      price: rawFinnhubPayload.c,
      open: rawFinnhubPayload.o,
      high: rawFinnhubPayload.h,
      low: rawFinnhubPayload.l,
      previousClose: rawFinnhubPayload.pc,
      change: rawFinnhubPayload.d,
      changePercent: rawFinnhubPayload.dp,
      volume: 42_150_000,
      timestampMs: rawFinnhubPayload.t * 1000,
      currency: 'USD',
      source: 'MOCK_TEST_ADAPTER (Finnhub Schema)',
      isDelayed: true,
    };
  }

  public async fetchHistoricalBars(
    query: HistoricalBarsQuery,
    _ctx: ProviderRequestContext,
  ): Promise<NormalizedBar[]> {
    await this.simulateUpstreamCall();
    const count = Math.min(200, Math.max(5, query.limit));
    const bars: NormalizedBar[] = [];
    const baseMs = Date.UTC(2026, 10, 1);
    let prevClose = 210;

    for (let i = 0; i < count; i++) {
      const ts = baseMs + i * 86400 * 1000;
      const delta = Math.sin(i * 0.35) * 2.2 + 0.25;
      const open = Number(prevClose.toFixed(2));
      const close = Number(Math.max(10, open + delta).toFixed(2));
      const high = Number((Math.max(open, close) + 1.35).toFixed(2));
      const low = Number((Math.min(open, close) - 1.15).toFixed(2));
      prevClose = close;
      bars.push({
        date: new Date(ts).toISOString().slice(0, 10),
        timestamp: ts,
        open,
        high,
        low,
        close,
        adjustedClose: close,
        volume: 28_000_000 + i * 120_000,
        source: 'MOCK_TEST_ADAPTER (Finnhub Candles)',
      });
    }
    return bars;
  }

  public async fetchNews(
    query: NewsQuery,
    _ctx: ProviderRequestContext,
  ): Promise<NewsArticle[]> {
    await this.simulateUpstreamCall();
    return [
      {
        id: `mock-finnhub-${query.symbol ?? 'general'}-1`,
        title: `Test Fixture Headline for ${query.symbol ?? query.query}`,
        url: 'https://example.invalid/mock-finnhub-article',
        sourceDomain: 'mock-fixture.invalid',
        publishedAt: '2026-12-02',
        language: 'English',
        tone: 0.4,
        sentimentLabel: 'NEUTRAL',
        relatedSector: 'Technology',
        relatedSymbols: query.symbol ? [query.symbol] : [],
        dataSource: 'MOCK_TEST_ADAPTER (Finnhub News)',
      },
    ];
  }

  public async healthCheck(ctx: ProviderRequestContext): Promise<ProviderHealthReport> {
    const started = Date.now();
    try {
      await this.fetchQuote({ symbol: 'AAPL' }, ctx);
      return {
        providerId: this.metadata.id,
        healthy: true,
        circuitState: 'CLOSED',
        latencyMs: Date.now() - started,
        checkedAt: new Date().toISOString(),
      };
    } catch (err) {
      return {
        providerId: this.metadata.id,
        healthy: false,
        circuitState: 'OPEN',
        latencyMs: Date.now() - started,
        checkedAt: new Date().toISOString(),
        message: err instanceof Error ? err.message : String(err),
      };
    }
  }
}
