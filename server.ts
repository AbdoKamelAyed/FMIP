import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { WebSocketServer } from 'ws';
import { loadLocalArchive } from './server/dataLoader.ts';
import { ProviderManager } from './server/providerManager.ts';
import { Egx0FeedManager } from './server/egx0FeedManager.ts';
import { scoreAnalystCalls, INITIAL_ANALYST_CALLS } from './server/recommendationScorer.ts';
import { EGX_DOCUMENTS_CATALOG } from './server/egxDocumentManager.ts';
import {
  DEFAULT_DATACEDAR_KEY,
  resolveDataCedarKey,
} from './server/apiEngine/adapters/datacedarAdapter.ts';
import { detectMarketEvents } from './src/engines/eventDetection.ts';
import { computeFullIndicators, computePriceStructure } from './src/engines/technicalAnalysis.ts';
import { computeDescriptiveStats, computeLogReturns } from './src/engines/statisticalAnalysis.ts';
import { runForecastPipeline, type ForecastModelType } from './src/engines/forecastingEngine.ts';
import {
  buildDailySessionReportPayload,
  computeVolumeProfileBins,
} from './src/engines/sessionConclusion.ts';
import {
  enrichStocksWithFundamentals,
  type YahooFundamentalRecord,
} from './src/engines/fundamentalEnrichment.ts';
import type {
  CompanyProfilePayload,
  LiveSessionPayload,
  MarketOverviewPayload,
  NewsArticle,
  NormalizedBar,
  OrderBookMicrostructurePayload,
  StockSnapshot,
} from './src/shared/types.ts';

const PORT = 3000;
const SAFE_SYMBOL_RE = /^[A-Za-z0-9._\-:]{1,32}$/;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const archive = loadLocalArchive();
  const providerManager = new ProviderManager();
  const egx0Manager = new Egx0FeedManager();
  const events = detectMarketEvents(archive.stocks);

  const usdEgpMacro = archive.macroCbeFx.find((m) => m.name === 'USD / EGP')?.value ?? 54.07;

  const getEnrichedUniverse = async (): Promise<StockSnapshot[]> => {
    const [tvSession, yahooMap] = await Promise.all([
      providerManager.fetchTradingViewEgxSession(320).catch(() => null),
      providerManager
        .fetchYahooEgxFundamentals(archive.stocks.map((s) => s.code))
        .catch((): Record<string, YahooFundamentalRecord> => ({})),
    ]);
    return enrichStocksWithFundamentals(
      archive.stocks,
      tvSession?.rows ?? [],
      archive.dividends,
      yahooMap,
    );
  };

  const getLiveDetectedEvents = async () => {
    try {
      const [enrichedUniverse, egx0Feed] = await Promise.all([
        getEnrichedUniverse(),
        egx0Manager.getFeed().catch(() => null),
      ]);
      return detectMarketEvents(enrichedUniverse, egx0Feed);
    } catch {
      return events;
    }
  };

  const resolveSymbolBars = async (
    symbol: string,
    tf: '1d' | '1w' | '1m' | '1h',
  ): Promise<NormalizedBar[] | null> => {
    const localKey = `${symbol}:${tf}`;
    let bars = archive.barsByKey.get(localKey) ?? null;

    if (!bars && !symbol.endsWith('.INDX')) {
      bars = await providerManager.fetchYahooEgxBars(symbol, tf);
    } else if (!bars && symbol === 'EGX30.INDX' && tf === '1h') {
      bars = await providerManager.fetchYahooEgxBars(symbol, '1h');
    }

    if (!bars && symbol.includes(':')) {
      try {
        bars = await providerManager.fetchDataCedarBars(symbol, tf);
      } catch {
        bars = null;
      }
    }

    if (!bars && symbol.endsWith('.EGX')) {
      const snap = archive.stockMap.get(symbol);
      try {
        bars = await providerManager.fetchDataCedarBars(symbol, tf, snap?.name);
      } catch {
        bars = null;
      }
    }

    return bars && bars.length > 0 ? bars : null;
  };

  // API Health & Provider Registry
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      stocksLoaded: archive.stocks.length,
      sectorsLoaded: archive.sectors.length,
      historicalSeriesLoaded: Array.from(archive.barsByKey.keys()),
      loadedAt: archive.loadedAt,
    });
  });

  app.get('/api/providers', (_req, res) => {
    const envKeys = [
      {
        envVar: 'GEMINI_API_KEY',
        providerId: 'gemini',
        providerName: 'Gemini AI Analyst (gemini-4-hydrogen)',
        configured: Boolean(process.env.GEMINI_API_KEY),
        requiredFor: 'AI Financial Research & Portfolio Synthesis',
        freeQuota: 'AI Studio Managed Runtime Secret',
      },
      {
        envVar: 'DATACEDAR_KEY',
        providerId: 'datacedar-v3',
        providerName: 'DataCedar API v3 & MCP Server',
        configured: Boolean(resolveDataCedarKey()),
        requiredFor: 'Extended Multi-Symbol Historical OHLCV Bars & MCP Tool Server',
        freeQuota: 'Explorer Free: 1 req/sec, 3 symbols/req, 1yr 1d / 7d 1m',
      },
      {
        envVar: 'FINNHUB_KEY',
        providerId: 'finnhub',
        providerName: 'Finnhub Market Data API',
        configured: Boolean(process.env.FINNHUB_KEY),
        requiredFor: 'US Equities Quotes, Candles & Company News',
        freeQuota: '60 API calls/minute',
      },
      {
        envVar: 'ALPHA_VANTAGE_KEY',
        providerId: 'alphavantage',
        providerName: 'Alpha Vantage API',
        configured: Boolean(process.env.ALPHA_VANTAGE_KEY),
        requiredFor: 'Global Equities, FX & Fundamentals Backup',
        freeQuota: '25 requests/day',
      },
      {
        envVar: 'TWELVE_DATA_KEY',
        providerId: 'twelvedata',
        providerName: 'Twelve Data API',
        configured: Boolean(process.env.TWELVE_DATA_KEY),
        requiredFor: 'Global Equities & ETFs Intraday/Daily Series',
        freeQuota: '8 calls/min, 800 calls/day',
      },
      {
        envVar: 'FRED_API_KEY',
        providerId: 'fred',
        providerName: 'Federal Reserve Economic Data (FRED)',
        configured: Boolean(process.env.FRED_API_KEY),
        requiredFor: 'US/Global Macro Rates, Yields & CPI Series',
        freeQuota: '120 calls/min',
      },
    ];
    res.json({ providers: providerManager.getStatuses(), envKeys });
  });

  app.post('/api/providers/:id/check', async (req, res) => {
    const id = String(req.params.id ?? '').trim();
    const allowedIds = new Set([
      'local-egx-archive',
      'worldbank-open',
      'gdelt-doc',
      'datacedar-v3',
      'finnhub',
      'alphavantage',
      'twelvedata',
      'fred',
      'gemini',
      'tradingview-egypt-scan',
      'wikipedia-rest',
      'yahoo-egx-chart',
    ]);
    if (!allowedIds.has(id)) {
      res.status(400).json({ error: 'Unknown provider identifier' });
      return;
    }

    const started = Date.now();
    const checkedAt = new Date().toISOString();

    if (id === 'local-egx-archive') {
      res.json({
        providerId: id,
        configured: true,
        healthy: archive.stocks.length > 0,
        latencyMs: Date.now() - started,
        checkedAt,
        message: `Loaded ${archive.stocks.length} EGX instruments & ${archive.barsByKey.size} historical series`,
      });
      return;
    }

    if (id === 'finnhub') {
      const adapter = providerManager.apiEngine.getAdapter('finnhub-live');
      if (!adapter || !adapter.isConfigured()) {
        res.json({
          providerId: id,
          configured: false,
          healthy: false,
          latencyMs: Date.now() - started,
          checkedAt,
          message: 'FINNHUB_KEY is not set in server environment secrets',
        });
        return;
      }
      const report = await adapter.healthCheck({
        requestId: `chk-${Date.now()}`,
        priority: 'INTERACTIVE',
        timeoutMs: 5000,
      });
      res.json({
        providerId: id,
        configured: true,
        healthy: report.healthy,
        latencyMs: report.latencyMs,
        checkedAt: report.checkedAt,
        message: report.message ?? 'Finnhub API responded cleanly',
      });
      return;
    }

    if (id === 'worldbank-open') {
      try {
        const items = await providerManager.fetchWorldBankEgyptMacro();
        res.json({
          providerId: id,
          configured: true,
          healthy: items.length > 0,
          latencyMs: Date.now() - started,
          checkedAt,
          message:
            items.length > 0
              ? `Fetched ${items.length} live World Bank series`
              : 'World Bank endpoint returned empty dataset',
        });
      } catch (err) {
        res.json({
          providerId: id,
          configured: true,
          healthy: false,
          latencyMs: Date.now() - started,
          checkedAt,
          message: err instanceof Error ? err.message : 'World Bank connection failed',
        });
      }
      return;
    }

    if (id === 'gdelt-doc') {
      try {
        const agg = await providerManager.fetchAggregatedEgxNews(
          'Egypt economy OR EGX',
          archive.stocks,
          egx0Manager,
        );
        res.json({
          providerId: id,
          configured: true,
          healthy: agg.articles.length > 0,
          latencyMs: Date.now() - started,
          checkedAt,
          message:
            agg.articles.length > 0
              ? `Live EGX News & RSS active (${agg.articles.length} headlines from ${agg.activeSources.join(', ')})`
              : 'News & RSS endpoints temporarily unreachable',
        });
      } catch (err) {
        res.json({
          providerId: id,
          configured: true,
          healthy: false,
          latencyMs: Date.now() - started,
          checkedAt,
          message: err instanceof Error ? err.message : 'News feeds unreachable',
        });
      }
      return;
    }

    if (id === 'tradingview-egypt-scan') {
      try {
        const tv = await providerManager.fetchTradingViewEgxSession(5);
        res.json({
          providerId: id,
          configured: true,
          healthy: tv.rows.length > 0,
          latencyMs: Date.now() - started,
          checkedAt,
          message: `TradingView Egypt scanner live (${tv.totalInstruments} instruments)`,
        });
      } catch (err) {
        res.json({
          providerId: id,
          configured: true,
          healthy: false,
          latencyMs: Date.now() - started,
          checkedAt,
          message: err instanceof Error ? err.message : 'TradingView scanner unreachable',
        });
      }
      return;
    }

    if (id === 'datacedar-v3') {
      const adapter = providerManager.apiEngine.getAdapter('datacedar-live');
      if (adapter) {
        const report = await adapter.healthCheck({
          requestId: `chk-dc-${Date.now()}`,
          priority: 'INTERACTIVE',
          timeoutMs: 6000,
        });
        res.json({
          providerId: id,
          configured: true,
          healthy: report.healthy,
          latencyMs: report.latencyMs,
          checkedAt: report.checkedAt,
          message: report.message,
        });
        return;
      }
    }

    if (id === 'wikipedia-rest') {
      const wiki = await providerManager.fetchWikipediaCompanySummary('Commercial International Bank');
      res.json({
        providerId: id,
        configured: true,
        healthy: wiki !== null,
        latencyMs: Date.now() - started,
        checkedAt,
        message: wiki ? `Wikipedia REST API reachable (${wiki.title})` : 'Wikipedia API unavailable',
      });
      return;
    }

    if (id === 'yahoo-egx-chart') {
      const yBars = await providerManager.fetchYahooEgxBars('COMI.EGX', '1d');
      res.json({
        providerId: id,
        configured: true,
        healthy: Boolean(yBars && yBars.length > 0),
        latencyMs: Date.now() - started,
        checkedAt,
        message:
          yBars && yBars.length > 0
            ? `Yahoo Finance EGX (.CA) reachable (${yBars.length} daily bars for COMI.CA)`
            : 'Yahoo Finance EGX endpoint unavailable',
      });
      return;
    }

    const envMap: Record<string, string> = {
      'datacedar-v3': 'DATACEDAR_KEY',
      alphavantage: 'ALPHA_VANTAGE_KEY',
      twelvedata: 'TWELVE_DATA_KEY',
      fred: 'FRED_API_KEY',
      gemini: 'GEMINI_API_KEY',
    };
    const envVar = envMap[id];
    const configured = Boolean(envVar && process.env[envVar]);
    res.json({
      providerId: id,
      configured,
      healthy: configured,
      latencyMs: Date.now() - started,
      checkedAt,
      message: configured
        ? `${envVar} is present in server runtime environment`
        : `${envVar} is not set in server environment secrets`,
    });
  });

  // Overview Summary with EGX0 Feed Integration & Logos
  app.get('/api/market/overview', async (_req, res) => {
    providerManager.recordLocalHit();
    const egx30Bars = archive.barsByKey.get('EGX30.INDX:1d') ?? [];
    const shariahBars = archive.barsByKey.get('SHARIAH.INDX:1m') ?? [];

    const [egx0Feed, enrichedUniverse] = await Promise.all([
      egx0Manager.getFeed().catch(() => null),
      getEnrichedUniverse(),
    ]);

    const active = enrichedUniverse.filter((s) => s.volume > 0);
    const advancers = egx0Feed ? egx0Feed.breadth.advancers : active.filter((s) => s.changePercent > 0).length;
    const decliners = egx0Feed ? egx0Feed.breadth.decliners : active.filter((s) => s.changePercent < 0).length;
    const unchanged = egx0Feed ? egx0Feed.breadth.unchanged : enrichedUniverse.length - advancers - decliners;
    const totalTurnoverEGP = enrichedUniverse.reduce((a, s) => a + s.dollarVolume, 0);

    const topGainers = [...active].sort((a, b) => b.changePercent - a.changePercent).slice(0, 8);
    const topLosers = [...active].sort((a, b) => a.changePercent - b.changePercent).slice(0, 8);
    const mostActiveTurnover = [...active].sort((a, b) => b.dollarVolume - a.dollarVolume).slice(0, 8);
    const mostActiveRelVol = [...active]
      .filter((s) => (s.relVolume ?? 0) > 0)
      .sort((a, b) => (b.relVolume ?? 0) - (a.relVolume ?? 0))
      .slice(0, 8);

    const liveEvents = detectMarketEvents(enrichedUniverse, egx0Feed);

    const payload: MarketOverviewPayload = {
      asOfDate: egx0Feed?.lastUpdated ?? archive.stocks[0]?.date ?? '2026-12-03',
      usdEgpRate: egx0Feed?.fxAndGold.usdEgp ?? usdEgpMacro,
      totalStocks: enrichedUniverse.length,
      advancers,
      decliners,
      unchanged,
      totalTurnoverEGP,
      egx30Latest: egx30Bars[egx30Bars.length - 1] ?? null,
      egx30Prev: egx30Bars[egx30Bars.length - 2] ?? null,
      shariahLatest: shariahBars[shariahBars.length - 1] ?? null,
      topGainers,
      topLosers,
      mostActiveTurnover,
      mostActiveRelVol,
      sectors: archive.sectors,
      events: liveEvents.slice(0, 30),
      macroHighlights: archive.macroCbeFx,
      egx0Feed,
      dataStatus: 'VERIFIED_EOD_SNAPSHOT',
    };
    res.json(payload);
  });

  // Dedicated EGX0 Live Feed
  app.get('/api/market/egx0/feed', async (_req, res) => {
    try {
      const feed = await egx0Manager.getFeed();
      res.json(feed);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Feed unavailable' });
    }
  });

  // Daily EGX Session Schedule, Reports & Conclusion
  app.get('/api/market/session-report', async (_req, res) => {
    const schedule = providerManager.computeEgxSessionSchedule();
    const egx0Feed = await egx0Manager.getFeed().catch(() => null);
    const egx30Bars = archive.barsByKey.get('EGX30.INDX:1d') ?? [];
    const lastIdx = egx30Bars[egx30Bars.length - 1];
    const prevIdx = egx30Bars[egx30Bars.length - 2];
    const idxPct =
      egx0Feed?.indices[0]?.dayPct ??
      (lastIdx && prevIdx && prevIdx.close > 0
        ? Number((((lastIdx.close - prevIdx.close) / prevIdx.close) * 100).toFixed(2))
        : 0);

    const active = archive.stocks.filter((s) => s.volume > 0);
    const advancers = egx0Feed ? egx0Feed.breadth.advancers : active.filter((s) => s.changePercent > 0).length;
    const decliners = egx0Feed ? egx0Feed.breadth.decliners : active.filter((s) => s.changePercent < 0).length;
    const totalTurnoverEGP = archive.stocks.reduce((a, s) => a + s.dollarVolume, 0);

    const payload = buildDailySessionReportPayload({
      schedule,
      asOfDate: egx0Feed?.lastUpdated ?? archive.stocks[0]?.date ?? '2026-12-03',
      egx30DayPct: idxPct,
      egx30Close: egx0Feed?.indices[0]?.close ?? lastIdx?.close ?? null,
      advancers,
      decliners,
      totalTurnoverEGP,
      usdEgp: egx0Feed?.fxAndGold.usdEgp ?? usdEgpMacro,
      sectors: archive.sectors,
      stocks: archive.stocks,
      egx0Feed,
    });
    res.json(payload);
  });

  // Scored Recommendations & Analyst Consensus Leaderboard (ikverse EGX Analyzer)
  app.get('/api/market/recommendations', async (_req, res) => {
    const scored = scoreAnalystCalls(INITIAL_ANALYST_CALLS, archive.stockMap);
    const logoMap = await providerManager.getEgxLogoMap().catch(() => ({} as Record<string, string>));
    res.json({
      calls: scored.scoredCalls.map((c) => ({
        ...c,
        logoid: logoMap[c.code.toUpperCase()] ?? c.logoid ?? null,
      })),
      channels: scored.channels,
      asOfDate: archive.stocks[0]?.date ?? '2026-12-03',
    });
  });

  // Official EGX Regulatory Documents & Listing Guidelines (7 Attached PDFs)
  app.get('/api/market/docs', (_req, res) => {
    res.json({
      documents: EGX_DOCUMENTS_CATALOG,
      count: EGX_DOCUMENTS_CATALOG.length,
    });
  });

  // DataCedar MCP Streamable JSON-RPC Proxy
  app.post('/api/mcp/datacedar', async (req, res) => {
    const key = resolveDataCedarKey();
    try {
      let resp = await fetch('https://api.datacedar.com/mcp', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(req.body),
        signal: AbortSignal.timeout(9000),
      });
      if (resp.status === 401 && key !== DEFAULT_DATACEDAR_KEY) {
        resp = await fetch('https://api.datacedar.com/mcp', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${DEFAULT_DATACEDAR_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(req.body),
          signal: AbortSignal.timeout(9000),
        });
      }
      const data = await resp.json();
      res.status(resp.status).json(data);
    } catch (err) {
      res.status(500).json({
        jsonrpc: '2.0',
        id: req.body?.id ?? null,
        error: { code: -32603, message: err instanceof Error ? err.message : 'MCP Proxy error' },
      });
    }
  });

  // Full Stocks & Single Stock Snapshot (with Official TradingView Fundamentals, Dividend Yield & Logos)
  app.get('/api/market/stocks', async (req, res) => {
    providerManager.recordLocalHit();
    const universe = String(req.query.universe ?? 'ALL').toUpperCase();
    let list = await getEnrichedUniverse();
    if (universe === 'EGX30') list = list.filter((s) => s.isEgx30);
    else if (universe === 'EGX70') list = list.filter((s) => s.isEgx70);
    else if (universe === 'SHARIAH') list = list.filter((s) => s.isShariah);
    res.json({ stocks: list, count: list.length, asOfDate: list[0]?.date ?? '2026-12-02' });
  });

  app.get('/api/market/stocks/:symbol', async (req, res) => {
    const sym = String(req.params.symbol ?? '').toUpperCase();
    if (!SAFE_SYMBOL_RE.test(sym)) {
      res.status(400).json({ error: 'Invalid symbol parameter' });
      return;
    }
    providerManager.recordLocalHit();
    const stock = archive.stockMap.get(sym);
    if (!stock) {
      res.status(404).json({ error: `Symbol ${sym} not found in EGX snapshot` });
      return;
    }
    const [tvSingle, yahooMap] = await Promise.all([
      providerManager.fetchTradingViewSingleTicker(stock.code).catch(() => null),
      providerManager
        .fetchYahooEgxFundamentals(archive.stocks.map((s) => s.code))
        .catch((): Record<string, YahooFundamentalRecord> => ({})),
    ]);
    const dividends = archive.dividends.filter((d) => d.symbol === sym);
    const comiDivs = sym === 'COMI.EGX' ? archive.comiDividends : [];
    const mergedDividends = dividends.length > 0 ? dividends : comiDivs;
    const [enrichedStock] = enrichStocksWithFundamentals(
      [stock],
      tvSingle ? [tvSingle] : [],
      mergedDividends,
      yahooMap,
    );
    res.json({
      stock: enrichedStock,
      dividends: mergedDividends,
    });
  });

  // Top-of-Book Session Microstructure, 5m Intraday Tape & Calculated OHLCV Volume Profile
  app.get('/api/market/orderbook/:symbol', async (req, res) => {
    const sym = String(req.params.symbol ?? 'COMI.EGX').trim().toUpperCase();
    if (!SAFE_SYMBOL_RE.test(sym)) {
      res.status(400).json({ error: 'Invalid symbol parameter' });
      return;
    }
    const code = archive.stockMap.get(sym)?.code ?? sym.replace(/\.(EGX|INDX|FOREX)$/i, '');
    const snap = archive.stockMap.get(sym);
    const [tvMicro, yahooTape, dailyBars] = await Promise.all([
      providerManager.fetchTradingViewMicrostructure(code).catch(() => null),
      providerManager.fetchYahooIntradayTape(sym).catch(() => []),
      resolveSymbolBars(sym, '1d').catch(() => null),
    ]);
    const intradayTape =
      yahooTape.length > 0
        ? yahooTape
        : sym.endsWith('.EGX')
          ? await providerManager.fetchDataCedarIntradayTape(sym, snap?.name).catch(() => [])
          : [];
    const intradaySource =
      yahooTape.length > 0
        ? `Yahoo Finance 5m Intraday (${providerManager.toYahooTicker(sym) ?? code})`
        : intradayTape.length > 0
          ? `DataCedar 1H Intraday Consensus (${code})`
          : 'Intraday prints unavailable for this symbol right now';

    const profile = computeVolumeProfileBins(dailyBars ?? [], 14);
    const topOfBook = tvMicro
      ? {
          ...tvMicro,
          source: 'TradingView Egypt Session Feed',
        }
      : snap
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
            source: `EGX Verified Archive (${snap.date})`,
          }
        : null;

    const payload: OrderBookMicrostructurePayload = {
      symbol: sym,
      code,
      fetchedAt: new Date().toISOString(),
      l2OrderBookAvailable: false,
      l2NoticeEn:
        'Raw Level-2 Bid/Ask queue depth requires a licensed EGX MBO feed. Displaying verified Top-of-Book session VWAP/quote, intraday trade prints, and OHLCV Volume Profile (POC / Value Area).',
      l2NoticeAr:
        'عمق دفتر الأوامر التفصيلي (L2 Bid/Ask) يتطلب ربطاً مباشراً مرخصاً مع البورصة المصرية. يتم هنا عرض بيانات قمة الدفتر الفعلية (VWAP/الإغلاق)، شريط التداولات، وتوزيع السيولة السعري (Volume Profile).',
      topOfBook,
      intradayTape,
      intradaySource,
      volumeProfile: profile.bins,
      pocPrice: profile.pocPrice,
      valueAreaLow: profile.valueAreaLow,
      valueAreaHigh: profile.valueAreaHigh,
    };
    res.json(payload);
  });

  // Upcoming EGX Session Clock + Updated TradingView Egypt Feed
  app.get('/api/market/live-session', async (req, res) => {
    const limit = Math.min(120, Math.max(10, Number(req.query.limit ?? 50) || 50));
    const schedule = providerManager.computeEgxSessionSchedule();
    try {
      const tv = await providerManager.fetchTradingViewEgxSession(limit);
      const payload: LiveSessionPayload = {
        schedule,
        feedStatus: tv.rows.length > 0 ? 'LIVE' : 'UNAVAILABLE',
        feedSource: 'TradingView Egypt Scanner (EGX)',
        fetchedAt: new Date().toISOString(),
        egx30Quote: tv.egx30Quote,
        totalInstruments: tv.totalInstruments,
        rows: tv.rows,
      };
      res.json(payload);
    } catch (err) {
      const payload: LiveSessionPayload = {
        schedule,
        feedStatus: 'UNAVAILABLE',
        feedSource: 'TradingView Egypt Scanner (EGX)',
        fetchedAt: new Date().toISOString(),
        egx30Quote: null,
        totalInstruments: 0,
        rows: [],
        statusMessage: `TradingView live scanner unavailable (${
          err instanceof Error ? err.message : 'Network error'
        }). Showing Cairo session schedule and verified archive snapshots.`,
      };
      res.json(payload);
    }
  });

  // Company Profile, Corporate History & Official Logo
  app.get('/api/market/company/:symbol', async (req, res) => {
    const sym = String(req.params.symbol ?? '').toUpperCase();
    if (!SAFE_SYMBOL_RE.test(sym)) {
      res.status(400).json({ error: 'Invalid symbol parameter' });
      return;
    }
    const stock = archive.stockMap.get(sym);
    const code = stock?.code ?? sym.replace(/\.(EGX|INDX)$/i, '');

    const [liveQuoteRaw, yahooMap] = await Promise.all([
      providerManager.fetchTradingViewSingleTicker(code).catch(() => null),
      providerManager
        .fetchYahooEgxFundamentals(archive.stocks.map((s) => s.code))
        .catch((): Record<string, YahooFundamentalRecord> => ({})),
    ]);
    if (!stock && !liveQuoteRaw) {
      res.status(404).json({ error: `Symbol ${sym} not found in EGX snapshot or TradingView` });
      return;
    }

    const displayName = liveQuoteRaw?.description ?? stock?.name ?? sym;
    const wiki = await providerManager.fetchWikipediaCompanySummary(displayName);

    const dividends = archive.dividends.filter((d) => d.symbol === sym);
    const comiDivs = sym === 'COMI.EGX' ? archive.comiDividends : [];
    const mergedDividends = dividends.length > 0 ? dividends : comiDivs;

    const yh = yahooMap[code.toUpperCase()];
    let liveQuote = liveQuoteRaw;
    if (stock) {
      const [enrichedSingle] = enrichStocksWithFundamentals(
        [stock],
        liveQuoteRaw ? [liveQuoteRaw] : [],
        mergedDividends,
        yahooMap,
      );
      if (liveQuoteRaw) {
        liveQuote = {
          ...liveQuoteRaw,
          peRatio: enrichedSingle.peRatio,
          eps: enrichedSingle.eps,
          dividendYield: enrichedSingle.dividendYield,
          marketCap: enrichedSingle.marketCap || liveQuoteRaw.marketCap,
        };
      }
    } else if (liveQuoteRaw && yh) {
      const effectiveClose = liveQuoteRaw.close > 0 ? liveQuoteRaw.close : 0;
      const pe =
        liveQuoteRaw.peRatio ??
        (yh.eps !== null && yh.eps > 0 && effectiveClose > 0
          ? Number((effectiveClose / yh.eps).toFixed(2))
          : yh.peRatio);
      const yieldPct =
        liveQuoteRaw.dividendYield !== null && liveQuoteRaw.dividendYield > 0
          ? liveQuoteRaw.dividendYield
          : yh.dividendRate !== null && yh.dividendRate > 0 && effectiveClose > 0
            ? Number(((yh.dividendRate / effectiveClose) * 100).toFixed(2))
            : yh.dividendYieldPct ?? liveQuoteRaw.dividendYield;
      liveQuote = {
        ...liveQuoteRaw,
        peRatio: pe,
        eps: liveQuoteRaw.eps ?? yh.eps,
        dividendYield: yieldPct,
      };
    }

    const bars = await resolveSymbolBars(sym, '1d').catch(() => null);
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

    const logoid = liveQuote?.logoid ?? null;
    const payload: CompanyProfilePayload = {
      symbol: stock?.symbol ?? sym,
      code,
      name: liveQuote?.description || displayName,
      nameAr: stock?.nameAr ?? '',
      exchange: stock?.exchange ?? 'EGX',
      sector: stock?.sector ?? liveQuote?.sector ?? 'EGX Listed',
      industry: liveQuote?.industry || stock?.industry || 'Equities',
      country: 'Egypt',
      logoid,
      logoUrl: logoid ? `/api/market/logo?id=${encodeURIComponent(logoid)}` : null,
      wikiTitle: wiki?.title ?? null,
      wikiDescription: wiki?.description ?? null,
      wikiExtract: wiki?.extract ?? null,
      wikiUrl: wiki?.url ?? null,
      liveQuote,
      historicalStats,
      dividends: mergedDividends,
      fetchedAt: new Date().toISOString(),
    };
    res.json(payload);
  });

  // Hardened Company SVG Logo Proxy (allowlisted TradingView logoid CDN only)
  app.get('/api/market/logo', async (req, res) => {
    const id = String(req.query.id ?? '').trim();
    if (!/^[a-z0-9][a-z0-9\-\/]{0,96}$/.test(id)) {
      res.status(400).end();
      return;
    }
    const svg = await providerManager.fetchTradingViewLogoSvg(id);
    if (!svg) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(svg);
  });

  // Historical & Updated OHLCV Bars + Technicals + Statistics (All EGX Equities + Benchmarks)
  app.get('/api/market/bars', async (req, res) => {
    const symbol = String(req.query.symbol ?? 'EGX30.INDX').trim().toUpperCase();
    const tf = String(req.query.timeframe ?? '1d').toLowerCase();
    if (!SAFE_SYMBOL_RE.test(symbol)) {
      res.status(400).json({ error: 'Invalid symbol' });
      return;
    }
    const validTf = tf === '1d' || tf === '1w' || tf === '1m' || tf === '1h' ? tf : '1d';
    const bars = await resolveSymbolBars(symbol, validTf);

    if (!bars) {
      const snap = archive.stockMap.get(symbol);
      res.json({
        symbol,
        timeframe: validTf,
        barsAvailable: false,
        bars: [],
        snapshotFallback: snap ?? null,
        message: `Historical ${validTf.toUpperCase()} OHLCV bars were not returned by archive, Yahoo Finance (.CA), or DataCedar for ${symbol}.`,
      });
      return;
    }

    providerManager.recordLocalHit();
    const limit = Math.min(2000, Math.max(30, Number(req.query.limit ?? 500) || 500));
    const sliced = bars.slice(-limit);
    const indicators = computeFullIndicators(sliced);
    const structure = computePriceStructure(sliced);
    const returns = computeLogReturns(sliced.map((b) => b.close));
    const returnStats = computeDescriptiveStats(returns);

    res.json({
      symbol,
      timeframe: validTf,
      barsAvailable: true,
      totalAvailableBars: bars.length,
      bars: sliced,
      indicators,
      structure,
      returnStats,
      source: sliced[0]?.source ?? 'Local Verified Archive',
    });
  });

  // Forecasting Endpoint (supports ALL EGX stocks via Archive or Yahoo .CA)
  app.get('/api/analytics/forecast', async (req, res) => {
    const symbol = String(req.query.symbol ?? 'COMI.EGX').trim().toUpperCase();
    if (!SAFE_SYMBOL_RE.test(symbol)) {
      res.status(400).json({ error: 'Invalid symbol' });
      return;
    }
    const timeframeRaw = String(req.query.timeframe ?? '1d').toLowerCase();
    const timeframe =
      timeframeRaw === '1w' || timeframeRaw === '1m' ? timeframeRaw : '1d';
    const horizon = Math.min(60, Math.max(5, Number(req.query.horizon ?? 20) || 20));
    const modelRaw = String(req.query.model ?? 'ENSEMBLE').toUpperCase();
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

    const bars = await resolveSymbolBars(symbol, timeframe);
    if (!bars || bars.length < 25) {
      res.json({
        symbol,
        timeframe,
        barsAvailable: false,
        historyDates: [],
        historyCloses: [],
        forecast: null,
        source: 'Unavailable',
        message: `Insufficient daily OHLCV history (need 25+ sessions) to run walk-forward forecasting for ${symbol}.`,
      });
      return;
    }

    const sliced = bars.slice(-400);
    const closes = sliced.map((b) => b.close);
    const forecast = runForecastPipeline(closes, horizon, model);

    res.json({
      symbol,
      timeframe,
      barsAvailable: true,
      historyDates: sliced.slice(-90).map((b) => b.date),
      historyCloses: sliced.slice(-90).map((b) => b.close),
      forecast,
      source: sliced[0]?.source ?? 'Local Verified Archive',
    });
  });

  // Sectors & Dividends & Events
  app.get('/api/market/sectors', (_req, res) => {
    providerManager.recordLocalHit();
    res.json({ sectors: archive.sectors });
  });

  app.get('/api/market/dividends', (_req, res) => {
    providerManager.recordLocalHit();
    res.json({
      calendar: archive.dividends,
      comiHistory: archive.comiDividends,
    });
  });

  app.get('/api/events', async (_req, res) => {
    const liveEvents = await getLiveDetectedEvents();
    res.json({ events: liveEvents });
  });

  // Macroeconomic Intelligence (Local CBE/FX + World Bank Live)
  app.get('/api/macro', async (_req, res) => {
    providerManager.recordLocalHit();
    let worldBank: Awaited<ReturnType<ProviderManager['fetchWorldBankEgyptMacro']>> = [];
    let worldBankStatus: 'LIVE' | 'UNAVAILABLE' = 'LIVE';
    try {
      worldBank = await providerManager.fetchWorldBankEgyptMacro();
      if (worldBank.length === 0) worldBankStatus = 'UNAVAILABLE';
    } catch {
      worldBankStatus = 'UNAVAILABLE';
    }

    const usdEgpSeries = archive.barsByKey.get('USDEGP.FOREX:1m') ?? [];
    res.json({
      cbeAndFx: archive.macroCbeFx,
      worldBank,
      worldBankStatus,
      usdEgpHistory: usdEgpSeries.slice(-120),
    });
  });

  // News Intelligence (Multi-Source EGX RSS + Google News EN/AR + Daily News Egypt + Yahoo .CA + GDELT)
  app.get('/api/news', async (req, res) => {
    const q = String(req.query.q ?? 'Egypt economy OR EGX OR Cairo banking');
    let articles: NewsArticle[] = [];
    let activeSources: string[] = [];
    let feedStatus: 'LIVE' | 'UNAVAILABLE' = 'LIVE';
    let statusMessage = '';
    try {
      const agg = await providerManager.fetchAggregatedEgxNews(
        q,
        archive.stocks,
        egx0Manager,
      );
      articles = agg.articles;
      activeSources = agg.activeSources;
      if (articles.length === 0) {
        feedStatus = 'UNAVAILABLE';
        statusMessage =
          'No live EGX news articles returned right now. Check query or external feed connectivity.';
      } else if (!agg.gdeltReachable) {
        statusMessage = `Live multi-source RSS active (${activeSources.join(' · ')}).`;
      }
    } catch (err) {
      feedStatus = 'UNAVAILABLE';
      statusMessage =
        err instanceof Error
          ? `News scraper unavailable (${err.message}). No synthetic articles are fabricated.`
          : 'News scraper unavailable.';
    }
    res.json({
      articles,
      activeSources,
      feedStatus,
      statusMessage,
      source:
        activeSources.length > 0
          ? activeSources.join(' · ')
          : 'EGX0 · Google News (EGX) · Daily News Egypt · Yahoo Finance (.CA) · GDELT',
    });
  });

  // AI Research Analyst (Server-side Gemini API grounded strictly in verified platform data)
  app.post('/api/ai/analyze', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in server secrets.',
      });
      return;
    }

    const prompt = String(req.body?.prompt ?? '').trim().slice(0, 1500);
    const symbol = String(req.body?.symbol ?? 'COMI.EGX').trim().toUpperCase();
    const language = req.body?.language === 'ar' ? 'ar' : 'en';

    if (!prompt) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const stock = archive.stockMap.get(symbol);
    const egx30 = archive.barsByKey.get('EGX30.INDX:1d') ?? [];
    const egxLast = egx30[egx30.length - 1];
    const bars = (await resolveSymbolBars(symbol, '1d')) ?? [];
    let indicatorSnippet = '';
    if (bars.length > 30) {
      const inds = computeFullIndicators(bars.slice(-120));
      const lastInd = inds[inds.length - 1];
      indicatorSnippet = `RSI14=${lastInd.rsi14?.toFixed(2)}, MACD=${lastInd.macd?.toFixed(3)}, ATR14=${lastInd.atr14?.toFixed(2)}, ADX14=${lastInd.adx14?.toFixed(2)}, SuperTrendDir=${lastInd.supertrendDir ?? 'N/A'}, HistVol20=${lastInd.histVol20?.toFixed(2)}%`;
    }

    const contextSummary = {
      asOfDate: archive.stocks[0]?.date ?? '2026-12-02',
      egx30Close: egxLast?.close ?? null,
      usdEgpRate: usdEgpMacro,
      cbeDepositRatePct: 20,
      cbeLendingRatePct: 21,
      selectedStock: stock ?? null,
      technicalIndicators: indicatorSnippet || 'Snapshot EMA50/EMA200/RelVol available in selectedStock',
      topSectors: archive.sectors.slice(0, 5),
      topAnomalies: events.slice(0, 5),
    };

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const systemInstruction = `You are the FMIP Quantitative & Financial Research Analyst.
Language requested: ${language === 'ar' ? 'Arabic (العربية الفصحى المالية الدقيقة)' : 'English'}.
STRICT GROUNDING RULES:
1. Rely ONLY on the verified JSON context provided below. Do NOT invent prices, dates, or fundamentals not in the context. If a metric is null/missing, explicitly note it is unavailable in the current feed.
2. NEVER promise investment returns, give guaranteed financial advice, or recommend unconditional buying/selling.
3. Structure every answer clearly into these 5 distinct labeled sections:
   - [1. Verified Facts] (exact figures from the EGX/CBE dataset with dates and units)
   - [2. Calculated Results] (technical indicators, ratios, relative volume, sector breadth)
   - [3. Statistical Interpretations] (volatility, trend alignment, correlation/dispersion context)
   - [4. Research Hypotheses] (testable drivers or risk factors to monitor)
   - [5. Probabilistic Outlook & Risks] (scenario possibilities without guarantees, plus a brief non-advisory disclaimer).`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `VERIFIED PLATFORM CONTEXT:\n${JSON.stringify(contextSummary)}\n\nUSER RESEARCH QUESTION:\n${prompt}`,
        config: {
          systemInstruction,
        },
      });

      res.json({
        analysis: response.text ?? '',
        groundedSymbol: stock?.symbol ?? 'EGX30.INDX',
        asOfDate: contextSummary.asOfDate,
        model: 'gemini-4-hydrogen',
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'AI analysis service failed',
      });
    }
  });

  const server = http.createServer(app);

  // WebSocket live telemetry & market event stream
  const wss = new WebSocketServer({ server, path: '/ws/market' });
  wss.on('connection', (ws) => {
    void getLiveDetectedEvents().then((liveEvents) => {
      if (ws.readyState !== ws.OPEN) return;
      ws.send(
        JSON.stringify({
          type: 'SNAPSHOT_SYNC',
          asOfDate: archive.stocks[0]?.date ?? '2026-12-03',
          totalStocks: archive.stocks.length,
          topEvents: liveEvents.slice(0, 8),
          timestamp: new Date().toISOString(),
        }),
      );
    });
  });

  // Vite dev middleware or static dist serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`FMIP server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FMIP server:', err);
  process.exit(1);
});
