// Strict Data Provider & API Management Engine Contracts (zero enums for Node 22 native strip-types compatibility)

import type { MacroIndicator, NewsArticle, NormalizedBar } from '../../src/shared/types.ts';

export type ProviderTier = 'LOCAL_ARCHIVE' | 'FREE_OPEN_API' | 'OPTIONAL_ENV_KEY' | 'MOCK_TEST_ADAPTER';

export type ProviderCapability = 'QUOTE' | 'HISTORICAL_BARS' | 'NEWS' | 'MACRO' | 'DIVIDENDS';

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export type RequestPriority = 'INTERACTIVE' | 'NORMAL' | 'BACKGROUND';

export type TimeframeCode = '1m' | '5m' | '15m' | '1h' | '1d' | '1w' | '1mo';

export interface NormalizedQuote {
  symbol: string;
  price: number;
  open: number;
  high: number;
  low: number;
  previousClose: number;
  change: number;
  changePercent: number;
  volume: number;
  timestampMs: number;
  currency: string;
  source: string;
  isDelayed: boolean;
}

export interface ProviderQuotaSpec {
  requestsPerSecond: number;
  requestsPerMinute: number;
  requestsPerDay: number;
  maxSymbolsPerRequest: number;
}

export interface ProviderMetadata {
  id: string;
  name: string;
  tier: ProviderTier;
  capabilities: ProviderCapability[];
  quota: ProviderQuotaSpec;
  supportedMarkets: string[];
  historicalCoverage: string;
  latencyType: string;
  websocketAvailable: boolean;
  commercialRedistributionAllowed: boolean;
  licensingNote: string;
  authRequirement: string;
  defaultTtlMs: Record<ProviderCapability, number>;
  staleWhileRevalidateMs: number;
}

export interface ProviderRequestContext {
  requestId: string;
  priority: RequestPriority;
  bypassCache?: boolean;
  timeoutMs?: number;
}

export interface AdapterResult<T> {
  data: T;
  providerId: string;
  cached: boolean;
  stale: boolean;
  fetchedAt: number;
  expiresAt: number;
  latencyMs: number;
}

export interface QuoteQuery {
  symbol: string;
}

export interface HistoricalBarsQuery {
  symbol: string;
  timeframe: TimeframeCode;
  limit: number;
  fromDate?: string;
  toDate?: string;
}

export interface NewsQuery {
  query: string;
  symbol?: string;
  limit: number;
}

export interface MacroQuery {
  countryCode: string;
  indicatorCode: string;
  limit: number;
}

export interface ProviderHealthReport {
  providerId: string;
  healthy: boolean;
  circuitState: CircuitState;
  latencyMs: number;
  checkedAt: string;
  message?: string;
}

/**
 * Unified interface every external/local/mock financial data adapter MUST implement.
 * Business logic and analytics layers never talk to vendor HTTP payloads directly.
 */
export interface IDataProviderAdapter {
  readonly metadata: ProviderMetadata;
  isConfigured(): boolean;
  supports(capability: ProviderCapability): boolean;
  fetchQuote?(query: QuoteQuery, ctx: ProviderRequestContext): Promise<NormalizedQuote>;
  fetchHistoricalBars?(
    query: HistoricalBarsQuery,
    ctx: ProviderRequestContext,
  ): Promise<NormalizedBar[]>;
  fetchNews?(query: NewsQuery, ctx: ProviderRequestContext): Promise<NewsArticle[]>;
  fetchMacroIndicator?(
    query: MacroQuery,
    ctx: ProviderRequestContext,
  ): Promise<MacroIndicator[]>;
  healthCheck(ctx: ProviderRequestContext): Promise<ProviderHealthReport>;
}

/**
 * Distributed cache entry persisted across stateless Cloud Function cold starts.
 */
export interface StoredCacheRecord<T = unknown> {
  key: string;
  value: T;
  fetchedAt: number;
  freshUntil: number;
  staleUntil: number;
  providerId: string;
  byteSize: number;
}

/**
 * Abstraction over L2 shared cache (e.g., Firestore `api_cache`, Redis/Memorystore, or RTDB).
 */
export interface IDistributedCacheStore {
  get<T>(key: string): Promise<StoredCacheRecord<T> | null>;
  set<T>(record: StoredCacheRecord<T>): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface QuotaConsumptionResult {
  allowed: boolean;
  remainingMinute: number;
  remainingDay: number;
  retryAfterMs: number;
  reason?: string;
}

/**
 * Abstraction over L2 atomic quota counters (e.g., Firestore Transaction, Redis INCR/EXPIRE).
 * Essential for Firebase Cloud Functions scaling horizontally across multiple containers.
 */
export interface IDistributedQuotaStore {
  consume(
    providerId: string,
    spec: ProviderQuotaSpec,
    cost: number,
    nowMs: number,
  ): Promise<QuotaConsumptionResult>;
  getUsageSnapshot(
    providerId: string,
    nowMs: number,
  ): Promise<{ minuteUsed: number; dayUsed: number; lastRequestMs: number }>;
}

export interface EngineTelemetrySnapshot {
  providerId: string;
  name: string;
  configured: boolean;
  circuitState: CircuitState;
  l1CacheHits: number;
  l2CacheHits: number;
  staleServedCount: number;
  upstreamCalls: number;
  rateLimitedCount: number;
  coalescedCount: number;
  errorsCount: number;
  lastError: string | null;
  minuteUsed: number;
  minuteLimit: number;
  dayUsed: number;
  dayLimit: number;
}
