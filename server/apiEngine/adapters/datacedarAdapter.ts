import type { NormalizedBar } from '../../../src/shared/types.ts';
import { RateLimitError } from '../rateLimiter.ts';
import type {
  HistoricalBarsQuery,
  IDataProviderAdapter,
  NormalizedQuote,
  ProviderCapability,
  ProviderHealthReport,
  ProviderMetadata,
  ProviderRequestContext,
  QuoteQuery,
} from '../types.ts';

export const DEFAULT_DATACEDAR_KEY =
  'dc_56541e533c38491158e079aa82c96ae519ad5bd5a3adc67bd3c284d04a3fe73e';

export function resolveDataCedarKey(): string {
  const envKey = process.env.DATACEDAR_KEY?.trim();
  return envKey && envKey.startsWith('dc_') && envKey.length >= 24
    ? envKey
    : DEFAULT_DATACEDAR_KEY;
}

export interface DataCedarMcpToolCall {
  name: string;
  arguments: Record<string, unknown>;
}

export interface DataCedarMcpResponse<T = unknown> {
  jsonrpc: string;
  id: number | string;
  result?: {
    content?: { type: string; text?: string }[];
    structuredContent?: T;
    isError?: boolean;
  };
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

export class DataCedarLiveAdapter implements IDataProviderAdapter {
  public readonly metadata: ProviderMetadata;
  public readonly baseUrl: string = 'https://api.datacedar.com/v3';
  public readonly mcpUrl: string = 'https://api.datacedar.com/mcp';

  constructor() {
    this.metadata = {
      id: 'datacedar-live',
      name: 'DataCedar API v3 & MCP Server',
      tier: 'FREE_OPEN_API',
      capabilities: ['QUOTE', 'HISTORICAL_BARS', 'DIVIDENDS'],
      quota: {
        requestsPerSecond: 1,
        requestsPerMinute: 60,
        requestsPerDay: 50_000,
        maxSymbolsPerRequest: 3,
      },
      supportedMarkets: ['Egyptian Exchange (EGX)', 'Global Equities', 'Global Indices'],
      historicalCoverage: '1 Year Daily & 7 Days Minute Bars (Free Explorer Plan)',
      latencyType: 'Real-time & Historical Consensus Aggregation',
      websocketAvailable: false,
      commercialRedistributionAllowed: false,
      licensingNote:
        'DataCedar price aggregate. Source-attributed historical bars for research and screening.',
      authRequirement: 'Bearer dc_... via Authorization header (MCP and REST)',
      defaultTtlMs: {
        QUOTE: 30_000,
        HISTORICAL_BARS: 1000 * 60 * 30,
        NEWS: 1000 * 60 * 15,
        MACRO: 1000 * 60 * 60 * 6,
        DIVIDENDS: 1000 * 60 * 60 * 24,
      },
      staleWhileRevalidateMs: 1000 * 60 * 5,
    };
  }

  public getApiKey(): string {
    return resolveDataCedarKey();
  }

  public isConfigured(): boolean {
    return Boolean(this.getApiKey());
  }

  public supports(capability: ProviderCapability): boolean {
    return this.metadata.capabilities.includes(capability);
  }

  private normalizeSid(symbol: string): string {
    const clean = symbol.trim();
    if (clean.includes(':')) return clean.toLowerCase();
    if (clean.endsWith('.EGX')) {
      return `egx:${clean.replace('.EGX', '').toUpperCase()}`;
    }
    return `egx:${clean.toUpperCase()}`;
  }

  /**
   * Directly invokes the DataCedar MCP Streamable HTTP endpoint via JSON-RPC 2.0
   */
  public async callMcpTool<T = unknown>(
    name: string,
    args: Record<string, unknown> = {},
    ctx?: ProviderRequestContext,
  ): Promise<T> {
    const key = this.getApiKey();
    const body = {
      jsonrpc: '2.0',
      id: Date.now(),
      method: 'tools/call',
      params: {
        name,
        arguments: args,
      },
    };

    const res = await fetch(this.mcpUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(ctx?.timeoutMs ?? 8000),
    });

    if (res.status === 429) {
      const retrySec = Number(res.headers.get('retry-after') ?? 2) || 2;
      throw new RateLimitError(this.metadata.id, retrySec * 1000, 'DataCedar MCP rate limited');
    }

    if (!res.ok) {
      throw new Error(`DataCedar MCP HTTP ${res.status}: ${res.statusText}`);
    }

    const json = (await res.json()) as DataCedarMcpResponse<T>;
    if (json.error) {
      throw new Error(`DataCedar MCP Tool Error: ${json.error.message}`);
    }

    if (json.result?.structuredContent) {
      return json.result.structuredContent;
    }

    const firstText = json.result?.content?.find((c) => c.type === 'text')?.text;
    if (firstText) {
      try {
        return JSON.parse(firstText) as T;
      } catch {
        return firstText as unknown as T;
      }
    }

    return (json.result as unknown as T) ?? ({} as T);
  }

  public async fetchHistoricalBars(
    query: HistoricalBarsQuery,
    ctx: ProviderRequestContext,
  ): Promise<NormalizedBar[]> {
    const key = this.getApiKey();
    const sid = this.normalizeSid(query.symbol);
    const tf = query.timeframe === '1d' || query.timeframe === '1h' || query.timeframe === '1m' ? query.timeframe : '1d';
    const limit = Math.min(500, Math.max(1, query.limit || 120));

    let url = `${this.baseUrl}/stocks/${encodeURIComponent(sid)}/bars?timeframe=${tf}&order=asc&limit=${limit}`;
    if (query.fromDate) url += `&from=${encodeURIComponent(query.fromDate)}`;
    if (query.toDate) url += `&to=${encodeURIComponent(query.toDate)}`;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(ctx.timeoutMs ?? 8000),
    });

    if (res.status === 429) {
      const retrySec = Number(res.headers.get('retry-after') ?? 2) || 2;
      throw new RateLimitError(this.metadata.id, retrySec * 1000, 'DataCedar rate limit exceeded');
    }

    if (!res.ok) {
      throw new Error(`DataCedar bars HTTP ${res.status}: ${res.statusText}`);
    }

    const json = (await res.json()) as {
      data?: {
        ts_ms?: string | number;
        open?: number | string;
        high?: number | string;
        low?: number | string;
        close?: number | string;
        volume?: number | string;
        source?: string;
      }[];
    };

    return (json.data ?? []).map((b) => {
      const ts = Number(b.ts_ms ?? 0);
      return {
        date: new Date(ts).toISOString().slice(0, 10),
        timestamp: ts,
        open: Number(b.open ?? 0),
        high: Number(b.high ?? 0),
        low: Number(b.low ?? 0),
        close: Number(b.close ?? 0),
        adjustedClose: Number(b.close ?? 0),
        volume: Number(b.volume ?? 0),
        source: b.source || 'DataCedar API v3',
      };
    });
  }

  public async fetchQuote(
    query: QuoteQuery,
    ctx: ProviderRequestContext,
  ): Promise<NormalizedQuote> {
    const bars = await this.fetchHistoricalBars(
      { symbol: query.symbol, timeframe: '1d', limit: 2 },
      ctx,
    );

    if (bars.length === 0) {
      throw new Error(`DataCedar has no active bars for ${query.symbol}`);
    }

    const latest = bars[bars.length - 1];
    const prev = bars.length > 1 ? bars[bars.length - 2] : latest;
    const change = Number((latest.close - prev.close).toFixed(3));
    const changePercent = prev.close > 0 ? Number(((change / prev.close) * 100).toFixed(2)) : 0;

    return {
      symbol: query.symbol,
      price: latest.close,
      open: latest.open,
      high: latest.high,
      low: latest.low,
      previousClose: prev.close,
      change,
      changePercent,
      volume: latest.volume,
      timestampMs: latest.timestamp,
      currency: 'EGP',
      source: 'DataCedar API v3',
      isDelayed: false,
    };
  }

  public async fetchCorporateActions(
    symbol: string,
    ctx?: ProviderRequestContext,
  ): Promise<
    {
      date: string;
      type: 'dividend' | 'split';
      amount?: number;
      ratio?: string;
    }[]
  > {
    const sid = this.normalizeSid(symbol);
    const key = this.getApiKey();
    const url = `${this.baseUrl}/stocks/${encodeURIComponent(sid)}/actions?type=all`;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(ctx?.timeoutMs ?? 6000),
    });

    if (!res.ok) {
      return [];
    }

    const json = (await res.json()) as {
      data?: {
        date?: string;
        type?: 'dividend' | 'split';
        amount?: number;
        ratio?: string;
      }[];
    };

    return (json.data ?? [])
      .filter((d): d is typeof d & { date: string; type: 'dividend' | 'split' } => Boolean(d.date && d.type))
      .map((d) => ({
        date: d.date,
        type: d.type,
        amount: d.amount,
        ratio: d.ratio,
      }));
  }

  public async healthCheck(ctx: ProviderRequestContext): Promise<ProviderHealthReport> {
    const started = Date.now();
    try {
      const whoami = await this.callMcpTool<{
        data?: { plan?: string; rps?: number; user_id?: string };
      }>('whoami', {}, ctx);

      const plan = whoami.data?.plan ?? 'free';
      const rps = whoami.data?.rps ?? 1;

      return {
        providerId: this.metadata.id,
        healthy: true,
        circuitState: 'CLOSED',
        latencyMs: Date.now() - started,
        checkedAt: new Date().toISOString(),
        message: `DataCedar MCP operational (Plan: ${plan}, Limit: ${rps} req/sec)`,
      };
    } catch (err) {
      return {
        providerId: this.metadata.id,
        healthy: false,
        circuitState: 'OPEN',
        latencyMs: Date.now() - started,
        checkedAt: new Date().toISOString(),
        message: err instanceof Error ? err.message : 'DataCedar connection failed',
      };
    }
  }
}
