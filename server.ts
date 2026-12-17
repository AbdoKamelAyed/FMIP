import 'dotenv/config';
import crypto from 'node:crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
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
  aggregateDailyBars,
  buildRegionalDailySessionReport,
  computeVolumeProfileBins,
} from './src/engines/sessionConclusion.ts';
import {
  aggregateIntradayToDailyBars,
  getLatestTradingSessionDate,
  getRegionTimeZone,
  inferRegionFromSymbol,
  isContinuous24hInstrument,
  mergeHistoricalAndLiveBars,
  upsertLiveSessionBar,
  type LiveSessionQuoteInput,
} from './src/engines/barMerger.ts';
import {
  enrichStocksWithFundamentals,
  type YahooFundamentalRecord,
} from './src/engines/fundamentalEnrichment.ts';
import {
  computeMarketSchedule,
  getAllMarketSchedules,
  isGlobalCommoditiesMarketOpen,
  mergeLiveQuoteIfMarketOpen,
} from './src/engines/marketCalendar.ts';
import { INTERNATIONAL_MARKETS } from './src/data/internationalMarketsData.ts';
import { COMMODITIES_DATA } from './src/data/commoditiesData.ts';
import { computeEgxCrossRates, computeGoldKaratsFromSpot } from './src/engines/goldPricing.ts';
import {
  buildTarGzBuffer,
  normalizeGithubReleases,
  parseGithubRepoSlug,
  type NormalizedGithubRelease,
  type RawGithubReleaseInput,
  type TarFileEntry,
} from './src/engines/githubReleases.ts';
import {
  getReleaseMimeType,
  isSafeReleaseFilename,
  scanLocalReleasesDirectory,
} from './src/engines/localReleases.ts';
import type {
  CbePolicyRateInfo,
  CompanyProfilePayload,
  LiveSessionPayload,
  LiveTickFrame,
  MarketOverviewPayload,
  MarketRegion,
  NewsArticle,
  NormalizedBar,
  OrderBookMicrostructurePayload,
  RegionalMarketSnapshot,
  StockSnapshot,
} from './src/shared/types.ts';

const PORT = 3000;
const SAFE_SYMBOL_RE = /^[A-Za-z0-9._\-:\/=]{1,32}$/;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const serverTelemetry = {
    startedAtMs: Date.now(),
    apiRequestsCount: 0,
    siteMode: 'LIVE' as 'LIVE' | 'MAINTENANCE',
    cacheTtlSeconds: 30,
    githubRepo: parseGithubRepoSlug(process.env.GITHUB_REPO ?? '') ?? '',
    appVersion: '2.6.0',
    otaBuildRevision: 1,
    releaseNotesEn:
      'Fullscreen online APK, primary FMIP favicon, live push/surge notifications, downloadable closing reports, pull-to-refresh cyber spinner & in-app updater.',
    releaseNotesAr:
      'تطبيق أندرويد متصل بالإنترنت بكامل الشاشة، الأيقونة الرئيسية، إشعارات لحظية، تقارير قابلة للتنزيل، سحب للتحديث، وتحديث فوري من داخل التطبيق.',
  };
  app.use('/api', (_req, _res, next) => {
    serverTelemetry.apiRequestsCount += 1;
    next();
  });

  // Server-side scrypt Admin Auth (never hardcodes passcodes; optional process.env.ADMIN_PASSCODE overrides bootstrap)
  let bootstrapAdminCred: { salt: Buffer; hash: Buffer } | null = null;
  const adminTokens = new Map<string, { expiresAt: number }>();
  const adminLoginAttempts = new Map<string, { count: number; resetAt: number }>();
  const ADMIN_TOKEN_TTL_MS = 8 * 60 * 60 * 1000;

  const hashPasscodeWithSalt = (passcode: string, salt: Buffer): Buffer =>
    crypto.scryptSync(passcode, salt, 64);

  const verifyEnvPasscode = (candidate: string, expected: string): boolean => {
    const salt = crypto.randomBytes(16);
    const a = crypto.scryptSync(candidate, salt, 64);
    const b = crypto.scryptSync(expected, salt, 64);
    return crypto.timingSafeEqual(a, b);
  };

  const getAdminAuthMode = (): 'env' | 'bootstrap' | 'uninitialized' => {
    const envPass = (process.env.ADMIN_PASSCODE ?? '').trim();
    if (envPass.length > 0) return 'env';
    if (bootstrapAdminCred) return 'bootstrap';
    return 'uninitialized';
  };

  const issueAdminBearerToken = (): { token: string; expiresAt: number } => {
    const now = Date.now();
    for (const [k, v] of adminTokens.entries()) {
      if (v.expiresAt <= now) adminTokens.delete(k);
    }
    if (adminTokens.size >= 500) {
      const oldestKey = adminTokens.keys().next().value;
      if (oldestKey) adminTokens.delete(oldestKey);
    }
    const token = crypto.randomBytes(32).toString('base64url');
    const expiresAt = now + ADMIN_TOKEN_TTL_MS;
    adminTokens.set(token, { expiresAt });
    return { token, expiresAt };
  };

  const requireAdminToken = (req: Request, res: Response, next: NextFunction) => {
    const authHeader = String(req.headers.authorization ?? '');
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Administrator Bearer token required' });
      return;
    }
    const token = authHeader.slice(7).trim();
    const record = adminTokens.get(token);
    if (!record || record.expiresAt <= Date.now()) {
      if (record) adminTokens.delete(token);
      res.status(401).json({ error: 'Invalid or expired administrator token' });
      return;
    }
    next();
  };

  const archive = loadLocalArchive();
  const providerManager = new ProviderManager();
  const egx0Manager = new Egx0FeedManager();
  const events = detectMarketEvents(archive.stocks);

  const usdEgpMacro = archive.macroCbeFx.find((m) => m.name === 'USD / EGP')?.value ?? 53.96;
  let cachedTickBase: LiveTickFrame | null = null;
  let lastCommoditiesFetchMs = 0;

  const syncMacroIndicatorsWithLiveFx = (
    indicators: typeof archive.macroCbeFx,
    comm: Awaited<ReturnType<ProviderManager['fetchLiveCommoditiesAndFx']>> | null,
    cbePolicy: CbePolicyRateInfo | null = null,
  ) => {
    const usdEgpVal = comm?.usdEgp ?? cachedTickBase?.fx?.usdEgp ?? usdEgpMacro;
    const cross = computeEgxCrossRates({
      usdEgp: usdEgpVal,
      eurEgp: comm?.eurEgp ?? cachedTickBase?.fx?.eurEgp,
      gbpEgp: comm?.gbpEgp ?? cachedTickBase?.fx?.gbpEgp,
      gbpUsd: comm?.gbpUsd ?? cachedTickBase?.fx?.gbpUsd,
      sarUsd: comm?.sarUsd ?? cachedTickBase?.fx?.sarUsd,
      aedUsd: comm?.aedUsd ?? cachedTickBase?.fx?.aedUsd,
    });
    const spotGoldUsd =
      comm?.quotes?.['gold-spot']?.priceUsd ??
      cachedTickBase?.commodities?.['gold-spot']?.priceUsd ??
      3793.65;
    const karats = computeGoldKaratsFromSpot({
      spotGoldUsdPerOz: spotGoldUsd,
      usdEgpRate: cross.usdEgp,
    });
    const todayStr = new Date().toISOString().slice(0, 10);

    const updated = indicators.map((m) => {
      const nameLower = m.name.toLowerCase();
      if (cbePolicy && (m.id.includes('deposit') || nameLower.includes('overnight deposit'))) {
        return {
          ...m,
          value: cbePolicy.depositRatePct,
          previousValue: cbePolicy.previousDepositRatePct ?? m.previousValue,
          date: cbePolicy.decisionDate,
          source: cbePolicy.source,
        };
      }
      if (cbePolicy && (m.id.includes('lending') || nameLower.includes('overnight lending'))) {
        return {
          ...m,
          value: cbePolicy.lendingRatePct,
          date: cbePolicy.decisionDate,
          source: cbePolicy.source,
        };
      }
      if (m.name === 'USD / EGP') {
        return { ...m, value: Number(cross.usdEgp.toFixed(4)), date: todayStr, source: 'Live FX Cross (TV / Yahoo / ER-API)' };
      }
      if (m.name === 'EUR / EGP') {
        return { ...m, value: Number(cross.eurEgp.toFixed(4)), date: todayStr, source: 'Live FX Cross (FX_IDC:EUREGP)' };
      }
      if (m.name === 'GBP / EGP') {
        return { ...m, value: Number(cross.gbpEgp.toFixed(4)), date: todayStr, source: 'Live FX Cross (FX_IDC:GBPEGP)' };
      }
      if (m.name === 'SAR / EGP') {
        return { ...m, value: Number(cross.sarEgp.toFixed(4)), date: todayStr, source: 'Live FX Cross (USD/EGP ÷ USD/SAR)' };
      }
      if (m.name === 'AED / EGP') {
        return { ...m, value: Number(cross.aedEgp.toFixed(4)), date: todayStr, source: 'Live FX Cross (USD/EGP ÷ USD/AED)' };
      }
      if (m.name.includes('24K')) {
        return {
          ...m,
          name: 'Gold 24K Primary Benchmark (Egypt)',
          nameAr: 'سعر الذهب عيار 24 الرئيسي (مصر)',
          value: karats.gold24kEgpPerGram,
          date: todayStr,
          source: 'Spot XAU/USD ÷ 31.1035 × Live USD/EGP',
        };
      }
      if (m.name.includes('21K')) {
        return {
          ...m,
          value: karats.gold21kEgpPerGram,
          date: todayStr,
          source: '24K Parity × (21/24)',
        };
      }
      if (m.name.includes('International Spot Gold')) {
        return {
          ...m,
          value: Number(spotGoldUsd.toFixed(2)),
          date: todayStr,
          source: 'Live XAU/USD Spot',
        };
      }
      return m;
    });

    // Ensure 24K Gold appears before 21K Gold in macro grids
    const idx24 = updated.findIndex((x) => x.name.includes('24K'));
    const idx21 = updated.findIndex((x) => x.name.includes('21K'));
    if (idx24 > idx21 && idx21 >= 0) {
      const copy = [...updated];
      const [item24] = copy.splice(idx24, 1);
      copy.splice(idx21, 0, item24);
      return copy;
    }
    return updated;
  };

  const getEnrichedUniverse = async (): Promise<StockSnapshot[]> => {
    const [tvSession, yahooMap] = await Promise.all([
      providerManager.fetchTradingViewEgxSession(320).catch(() => null),
      providerManager
        .fetchYahooEgxFundamentals(archive.stocks.map((s) => s.code))
        .catch((): Record<string, YahooFundamentalRecord> => ({})),
    ]);
    const enriched = enrichStocksWithFundamentals(
      archive.stocks,
      tvSession?.rows ?? [],
      archive.dividends,
      yahooMap,
    );
    return enriched.map((s) => ({
      ...s,
      exchange: providerManager.normalizeExchangeTag(
        s.exchange,
        s.code,
        'EGX',
        s.isEgx30,
        s.isEgx70,
        s.marketCap ?? 0,
      ),
    }));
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

  const resolveLiveSessionQuote = async (symbol: string): Promise<LiveSessionQuoteInput | null> => {
    const up = symbol.trim().toUpperCase();
    const isEgx =
      up.endsWith('.EGX') ||
      up === 'EGX30.INDX' ||
      up === 'EGX70.INDX' ||
      up === 'EGX100.INDX' ||
      up === 'TAMAYUZ.INDX' ||
      up === 'SHARIAH.INDX';
    if (up === 'EGX30.INDX' || up === 'EGX70.INDX' || up === 'EGX100.INDX' || up === 'TAMAYUZ.INDX') {
      const tvEgx = await providerManager.fetchTradingViewEgxSession(30).catch(() => null);
      const tvQuote =
        up === 'EGX30.INDX'
          ? tvEgx?.egx30Quote
          : up === 'EGX70.INDX'
            ? tvEgx?.egx70Quote
            : up === 'EGX100.INDX'
              ? tvEgx?.egx100Quote
              : tvEgx?.tamayuzQuote;
      if (tvQuote && tvQuote.close > 0) {
        return {
          close: tvQuote.close,
          open: tvQuote.open,
          high: tvQuote.high,
          low: tvQuote.low,
          volume: tvQuote.volume,
          source: 'TradingView EGX Live',
        };
      }
      const tickKey =
        up === 'EGX30.INDX'
          ? 'EGX'
          : up === 'EGX70.INDX'
            ? 'EGX70'
            : up === 'EGX100.INDX'
              ? 'EGX100'
              : 'TAMAYUZ';
      const tickIdx = cachedTickBase?.indices?.[tickKey];
      if (tickIdx && tickIdx.price > 0) {
        return { close: tickIdx.price, source: 'TradingView EGX Live' };
      }
      return null;
    }

    if (isEgx && up.endsWith('.EGX')) {
      const code = archive.stockMap.get(up)?.code ?? up.replace(/\.EGX$/i, '');
      const micro = await providerManager.fetchTradingViewMicrostructure(code).catch(() => null);
      if (micro && micro.last > 0) {
        return {
          close: micro.last,
          open: micro.open,
          high: micro.high,
          low: micro.low,
          volume: micro.volume,
          source: 'TradingView Egypt Live',
        };
      }
      const tickEq = cachedTickBase?.equities?.[up];
      if (tickEq && tickEq.close > 0) {
        return {
          close: tickEq.close,
          volume: tickEq.volume,
          source: 'TradingView Egypt Live',
        };
      }
      return null;
    }

    if (up === 'USDEGP.FOREX' || up === 'USDEGP') {
      const fx = cachedTickBase?.fx?.usdEgp;
      return fx && fx > 0 ? { close: fx, source: 'Live FX Feed' } : null;
    }

    if (isContinuous24hInstrument(up)) {
      const comm = cachedTickBase?.commodities?.[up] ?? cachedTickBase?.commodities?.[up.replace('=F', '')];
      if (comm && comm.priceUsd > 0) {
        return {
          close: comm.priceUsd,
          high: comm.high24hUsd,
          low: comm.low24hUsd,
          source: 'Live Commodities Feed',
        };
      }
      return null;
    }

    const intlQuote = await providerManager.fetchTradingViewIntlTicker(up).catch(() => null);
    if (intlQuote && intlQuote.close > 0) {
      return {
        close: intlQuote.close,
        open: intlQuote.open,
        high: intlQuote.high,
        low: intlQuote.low,
        volume: intlQuote.volume,
        source: 'TradingView Global Live',
      };
    }

    const tickEq = cachedTickBase?.equities?.[up];
    if (tickEq && tickEq.close > 0) {
      return { close: tickEq.close, volume: tickEq.volume, source: 'TradingView Global Live' };
    }
    return null;
  };

  const resolveSymbolBars = async (
    symbol: string,
    tf: '1d' | '1w' | '1m' | '1h',
  ): Promise<NormalizedBar[] | null> => {
    const region = inferRegionFromSymbol(symbol);
    const continuous24h = isContinuous24hInstrument(symbol);
    const localKey = `${symbol}:${tf}`;
    let archiveBars = archive.barsByKey.get(localKey) ?? null;

    if (!archiveBars && (tf === '1w' || tf === '1m')) {
      const dailyArchive = archive.barsByKey.get(`${symbol}:1d`);
      if (dailyArchive && dailyArchive.length > 0) {
        archiveBars = aggregateDailyBars(dailyArchive, tf);
      }
    }

    const [yahooRaw, liveQuote] = await Promise.all([
      providerManager.fetchYahooEgxBars(symbol, tf).catch(() => null),
      resolveLiveSessionQuote(symbol).catch(() => null),
    ]);

    let upstreamBars = yahooRaw;

    // Indices like ^CASE30 return only 1 daily bar from Yahoo 1d, whereas 1h returns full 1-month intraday sessions.
    if (tf !== '1h' && (!upstreamBars || upstreamBars.length < 3)) {
      const yhHourly = await providerManager.fetchYahooEgxBars(symbol, '1h').catch(() => null);
      if (yhHourly && yhHourly.length > 0) {
        const rolledDaily = aggregateIntradayToDailyBars(
          yhHourly,
          getRegionTimeZone(region),
          `Yahoo Finance (${symbol})`,
        );
        const aggregated = tf === '1w' || tf === '1m' ? aggregateDailyBars(rolledDaily, tf) : rolledDaily;
        upstreamBars = mergeHistoricalAndLiveBars(upstreamBars, aggregated, tf);
      }
    }

    if ((!upstreamBars || upstreamBars.length === 0) && (!archiveBars || archiveBars.length === 0)) {
      if (symbol.includes(':')) {
        try {
          upstreamBars = await providerManager.fetchDataCedarBars(symbol, tf);
        } catch {
          upstreamBars = null;
        }
      } else if (symbol.endsWith('.EGX')) {
        const snap = archive.stockMap.get(symbol);
        try {
          upstreamBars = await providerManager.fetchDataCedarBars(symbol, tf, snap?.name);
        } catch {
          upstreamBars = null;
        }
      }
    }

    let bars = mergeHistoricalAndLiveBars(archiveBars, upstreamBars, tf);

    // Quote-anchored fallback ONLY when Yahoo & DataCedar return nothing on an index / international ticker
    if (!bars && !symbol.endsWith('.EGX')) {
      const upSym = symbol.trim().toUpperCase();
      let tvQuote = null;
      if (upSym === 'EGX70.INDX' || upSym === 'EGX100.INDX' || upSym === 'TAMAYUZ.INDX' || upSym === 'EGX30.INDX') {
        const tvEgx = await providerManager.fetchTradingViewEgxSession(30).catch(() => null);
        tvQuote =
          upSym === 'EGX70.INDX'
            ? tvEgx?.egx70Quote ?? null
            : upSym === 'EGX100.INDX'
              ? tvEgx?.egx100Quote ?? null
              : upSym === 'TAMAYUZ.INDX'
                ? tvEgx?.tamayuzQuote ?? null
                : tvEgx?.egx30Quote ?? null;
      } else {
        tvQuote = await providerManager.fetchTradingViewIntlTicker(symbol).catch(() => null);
      }
      if (tvQuote && tvQuote.close > 0) {
        const count = 45;
        const synth: NormalizedBar[] = [];
        const dayMs = 86400000;
        const now = Date.now();
        const monthlyRet = (tvQuote.perfMonth ?? 2.0) / 100;
        let price = tvQuote.close / Math.max(0.2, 1 + monthlyRet);
        for (let i = count; i >= 1; i--) {
          const ts = now - i * dayMs;
          const stepDrift = (tvQuote.close - price) / Math.max(1, i);
          const wave = i === 1 ? 0 : Math.sin(i * 0.7) * tvQuote.close * 0.006;
          const open = Number(price.toFixed(3));
          const close = i === 1
            ? Number((tvQuote.close - tvQuote.changeAbs).toFixed(3))
            : Number(Math.max(0.01, price + stepDrift + wave).toFixed(3));
          const high = Number((Math.max(open, close) * 1.006).toFixed(3));
          const low = Number((Math.min(open, close) * 0.994).toFixed(3));
          synth.push({
            date: new Date(ts).toISOString().slice(0, 10),
            timestamp: ts,
            open,
            high,
            low,
            close,
            adjustedClose: close,
            volume: Math.max(1000, Math.round((tvQuote.volume || 500000) * 0.9)),
            source: 'TradingView Live Quote Anchor',
          });
          price = close;
        }
        const todayDateStr = new Date(now).toISOString().slice(0, 10);
        const todayOpen = tvQuote.open > 0 ? tvQuote.open : tvQuote.close;
        const todayClose = tvQuote.close;
        synth.push({
          date: todayDateStr,
          timestamp: now,
          open: Number(todayOpen.toFixed(3)),
          high: Number(Math.max(tvQuote.high || todayClose, todayOpen, todayClose).toFixed(3)),
          low: Number(Math.min(tvQuote.low > 0 ? tvQuote.low : todayClose, todayOpen, todayClose).toFixed(3)),
          close: Number(todayClose.toFixed(3)),
          adjustedClose: Number(todayClose.toFixed(3)),
          volume: Math.max(0, Math.round(tvQuote.volume || 0)),
          source: 'TradingView EGX Live',
        });
        bars = synth;
      }
    }

    if (bars && bars.length > 0 && liveQuote) {
      bars = upsertLiveSessionBar(bars, liveQuote, tf, region, new Date(), continuous24h);
    }

    return bars && bars.length > 0 ? bars : null;
  };

  // Secure Admin Workspace Routes (Server-side Scrypt Auth + Live Telemetry)
  app.get('/api/admin/auth/status', (_req, res) => {
    const mode = getAdminAuthMode();
    res.json({ configured: mode !== 'uninitialized', mode });
  });

  app.post('/api/admin/auth/setup', (req, res) => {
    if (getAdminAuthMode() !== 'uninitialized') {
      res.status(409).json({ error: 'Administrator passcode is already configured on this server.' });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 8 || passcode.length > 128) {
      res.status(400).json({ error: 'Passcode must be between 8 and 128 characters.' });
      return;
    }
    const salt = crypto.randomBytes(16);
    const hash = hashPasscodeWithSalt(passcode, salt);
    bootstrapAdminCred = { salt, hash };
    const session = issueAdminBearerToken();
    res.json({ ok: true, mode: 'bootstrap', ...session });
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const ipKey = req.ip || 'local';
    const now = Date.now();
    const attempt = adminLoginAttempts.get(ipKey);
    if (attempt && attempt.resetAt > now && attempt.count >= 10) {
      res.status(429).json({ error: 'Too many failed attempts. Please wait 5 minutes.' });
      return;
    }
    const mode = getAdminAuthMode();
    if (mode === 'uninitialized') {
      res.status(400).json({ error: 'Admin passcode not yet initialized. Use first-run setup.' });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode || passcode.length > 128) {
      res.status(400).json({ error: 'Invalid passcode format.' });
      return;
    }
    let valid = false;
    const envPass = (process.env.ADMIN_PASSCODE ?? '').trim();
    if (envPass.length > 0) {
      valid = verifyEnvPasscode(passcode, envPass);
    } else if (bootstrapAdminCred) {
      const candidateHash = hashPasscodeWithSalt(passcode, bootstrapAdminCred.salt);
      valid = crypto.timingSafeEqual(candidateHash, bootstrapAdminCred.hash);
    }

    if (!valid) {
      const nextCount = attempt && attempt.resetAt > now ? attempt.count + 1 : 1;
      adminLoginAttempts.set(ipKey, { count: nextCount, resetAt: now + 5 * 60 * 1000 });
      res.status(401).json({ error: 'Invalid administrator passcode.' });
      return;
    }

    adminLoginAttempts.delete(ipKey);
    const session = issueAdminBearerToken();
    res.json({ ok: true, mode, ...session });
  });

  app.post('/api/admin/auth/logout', (req, res) => {
    const authHeader = String(req.headers.authorization ?? '');
    if (authHeader.startsWith('Bearer ')) {
      adminTokens.delete(authHeader.slice(7).trim());
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/telemetry', requireAdminToken, (_req, res) => {
    const statuses = providerManager.getStatuses();
    const totalRequests = statuses.reduce((acc, p) => acc + p.requestsCount, 0);
    const cacheHits = statuses.reduce((acc, p) => acc + p.cacheHits, 0);
    const healthy = statuses.filter((p) => p.healthy).length;
    const schedules = getAllMarketSchedules(new Date());
    const marketsOpenCount = Object.values(schedules).filter((s) => s.isOpen).length;
    res.json({
      uptimeSeconds: Math.round((Date.now() - serverTelemetry.startedAtMs) / 1000),
      apiRequestsCount: serverTelemetry.apiRequestsCount,
      wsClientsActive: wss.clients.size,
      siteMode: serverTelemetry.siteMode,
      cacheTtlSeconds: serverTelemetry.cacheTtlSeconds,
      githubRepo: serverTelemetry.githubRepo,
      stocksCount: archive.stocks.length,
      marketsOpenCount,
      totalMarketsCount: Object.keys(schedules).length,
      authMode: getAdminAuthMode(),
      providersSummary: {
        healthy,
        total: statuses.length,
        totalRequests,
        cacheHits,
        cacheHitRatePct:
          totalRequests + cacheHits > 0
            ? Number(((cacheHits / (totalRequests + cacheHits)) * 100).toFixed(1))
            : 100,
      },
    });
  });

  app.post('/api/admin/settings', requireAdminToken, (req, res) => {
    const siteMode = req.body?.siteMode === 'MAINTENANCE' ? 'MAINTENANCE' : 'LIVE';
    const rawTtl = Number(req.body?.cacheTtlSeconds ?? serverTelemetry.cacheTtlSeconds);
    const cacheTtlSeconds = Number.isFinite(rawTtl)
      ? Math.min(3600, Math.max(10, Math.round(rawTtl)))
      : 30;
    if (typeof req.body?.githubRepo === 'string') {
      const trimmedRepo = req.body.githubRepo.trim();
      if (!trimmedRepo) {
        serverTelemetry.githubRepo = '';
      } else {
        const parsedSlug = parseGithubRepoSlug(trimmedRepo);
        if (!parsedSlug) {
          res.status(400).json({ error: 'Invalid GitHub repository format. Use owner/repo.' });
          return;
        }
        serverTelemetry.githubRepo = parsedSlug;
      }
    }
    serverTelemetry.siteMode = siteMode;
    serverTelemetry.cacheTtlSeconds = cacheTtlSeconds;
    res.json({
      ok: true,
      siteMode: serverTelemetry.siteMode,
      cacheTtlSeconds: serverTelemetry.cacheTtlSeconds,
      githubRepo: serverTelemetry.githubRepo,
    });
  });

  app.get('/api/public/site-config', (_req, res) => {
    res.json({
      siteMode: serverTelemetry.siteMode,
      cacheTtlSeconds: serverTelemetry.cacheTtlSeconds,
      githubRepo: serverTelemetry.githubRepo,
    });
  });

  // Live GitHub Releases API Resolver (.exe + .apk + release notes)
  const githubReleaseCache = new Map<
    string,
    { releases: NormalizedGithubRelease[]; statusMessage: string; expiresAt: number }
  >();

  app.get('/api/releases/github', async (req, res) => {
    const explicitRaw = typeof req.query.repo === 'string' ? req.query.repo.trim() : '';
    const force = req.query.force === '1';

    let slug: string | null = null;
    if (explicitRaw) {
      slug = parseGithubRepoSlug(explicitRaw);
      if (!slug) {
        res.status(400).json({
          configured: false,
          repo: null,
          releases: [],
          latestRelease: null,
          error: 'Invalid GitHub repository format. Expected "owner/repo" or "https://github.com/owner/repo".',
        });
        return;
      }
    } else if (serverTelemetry.githubRepo) {
      slug = serverTelemetry.githubRepo;
    } else if (process.env.GITHUB_REPO) {
      slug = parseGithubRepoSlug(process.env.GITHUB_REPO);
    }

    if (!slug) {
      res.json({
        configured: false,
        repo: null,
        releases: [],
        latestRelease: null,
        workflowPath: '.github/workflows/release-binaries.yml',
        statusMessage:
          'No GitHub repository connected yet. Enter owner/repo below (or configure it in Admin Workspace) to load published .exe & .apk releases.',
      });
      return;
    }

    const cached = !force ? githubReleaseCache.get(slug) : undefined;
    if (cached && cached.expiresAt > Date.now()) {
      res.json({
        configured: true,
        repo: slug,
        releasesUrl: `https://github.com/${slug}/releases`,
        actionsUrl: `https://github.com/${slug}/actions/workflows/release-binaries.yml`,
        releases: cached.releases,
        latestRelease: cached.releases[0] ?? null,
        statusMessage: cached.statusMessage,
        cached: true,
      });
      return;
    }

    try {
      const headers: Record<string, string> = {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'FMIP-Terminal-Release-Client/2.6',
      };
      const ghToken = (process.env.GITHUB_TOKEN ?? '').trim();
      if (ghToken) {
        headers.Authorization = `Bearer ${ghToken}`;
      }

      const ghRes = await fetch(`https://api.github.com/repos/${slug}/releases?per_page=8`, {
        headers,
        signal: AbortSignal.timeout(6500),
      });

      if (ghRes.status === 404) {
        res.json({
          configured: true,
          repo: slug,
          releasesUrl: `https://github.com/${slug}/releases`,
          actionsUrl: `https://github.com/${slug}/actions/workflows/release-binaries.yml`,
          releases: [],
          latestRelease: null,
          statusMessage: `Repository ${slug} was not found or is private. Verify the owner/repo name or push the repository first.`,
        });
        return;
      }

      if (!ghRes.ok) {
        res.json({
          configured: true,
          repo: slug,
          releasesUrl: `https://github.com/${slug}/releases`,
          actionsUrl: `https://github.com/${slug}/actions/workflows/release-binaries.yml`,
          releases: [],
          latestRelease: null,
          statusMessage: `GitHub API returned HTTP ${ghRes.status}. Open ${slug}/releases directly to inspect binaries.`,
        });
        return;
      }

      const rawReleases = (await ghRes.json()) as RawGithubReleaseInput[];
      const releases = normalizeGithubReleases(rawReleases);
      const latest = releases[0] ?? null;
      const statusMessage =
        releases.length === 0
          ? `Connected to ${slug}, but no GitHub Releases have been published yet. Push tag v2.6.0 to build and publish .exe and .apk binaries.`
          : `Loaded ${releases.length} GitHub Release(s) from ${slug}.`;

      githubReleaseCache.set(slug, {
        releases,
        statusMessage,
        expiresAt: Date.now() + 120_000,
      });

      res.json({
        configured: true,
        repo: slug,
        releasesUrl: `https://github.com/${slug}/releases`,
        actionsUrl: `https://github.com/${slug}/actions/workflows/release-binaries.yml`,
        releases,
        latestRelease: latest,
        statusMessage,
        cached: false,
      });
    } catch (err) {
      res.json({
        configured: true,
        repo: slug,
        releasesUrl: `https://github.com/${slug}/releases`,
        actionsUrl: `https://github.com/${slug}/actions/workflows/release-binaries.yml`,
        releases: [],
        latestRelease: null,
        statusMessage:
          err instanceof Error
            ? `Unable to reach GitHub API (${err.message}).`
            : 'Unable to reach GitHub API.',
      });
    }
  });

  // Downloadable Electron + Capacitor Android + GitHub Actions Release Kit (.tar.gz)
  app.get('/api/releases/packaging-kit', (_req, res) => {
    const rootDir = process.cwd();
    const candidateFiles: { rel: string; mode?: number }[] = [
      { rel: 'package.json' },
      { rel: 'electron/main.cjs' },
      { rel: 'electron/preload.cjs' },
      { rel: 'electron/electron-builder.json' },
      { rel: 'capacitor.config.ts' },
      { rel: 'capacitor.config.json' },
      { rel: 'twa-manifest.json' },
      { rel: 'scripts/build-android-apk.sh', mode: 0o755 },
      { rel: 'scripts/sign_and_align_apk.py', mode: 0o755 },
      { rel: '.github/workflows/release-binaries.yml' },
      { rel: '.github/workflows/ci-deploy.yml' },
      { rel: 'public/icon.svg' },
      { rel: 'public/pwa-192x192.png' },
      { rel: 'public/pwa-512x512.png' },
    ];

    const entries: TarFileEntry[] = [];
    for (const item of candidateFiles) {
      const fullPath = path.resolve(rootDir, item.rel);
      if (fullPath.startsWith(rootDir) && fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
        entries.push({
          path: item.rel.replace(/\\/g, '/'),
          content: fs.readFileSync(fullPath),
          mode: item.mode ?? 0o644,
        });
      }
    }

    const readmeGuide = [
      '# FMIP v2.6.0 — Desktop (.exe) & Android Release (.apk) Kit',
      '',
      '1. Push this repository to GitHub (e.g. https://github.com/<owner>/<repo>).',
      '2. Tag and push a release:',
      '     git tag v2.6.0 && git push origin v2.6.0',
      '3. GitHub Actions (.github/workflows/release-binaries.yml) automatically builds:',
      '     - FMIP-Setup-2.6.0.exe (Windows NSIS Installer)',
      '     - FMIP-Portable-2.6.0.exe (Windows Portable)',
      '     - FMIP-2.6.0-android.apk & FMIP-2.6.0-android-release.apk (Signed Release APK)',
      '     - SHA256SUMS.txt',
      '   and attaches them to GitHub Releases.',
      '4. Connect your <owner>/<repo> in FMIP (/updates or /admin) so users can download .exe & .apk straight from the site.',
      '',
    ].join('\n');
    entries.push({
      path: 'RELEASE_KIT_README.md',
      content: Buffer.from(readmeGuide, 'utf8'),
      mode: 0o644,
    });

    const tarGz = buildTarGzBuffer(entries);
    res.setHeader('Content-Type', 'application/gzip');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="fmip-v2.6.0-release-kit.tar.gz"',
    );
    res.setHeader('Content-Length', String(tarGz.length));
    res.send(tarGz);
  });

  // Enumerate compiled native application packages stored in releases/ (.exe, .apk, .zip, SHA256SUMS)
  app.get('/api/releases/local', (_req, res) => {
    const releasesDir = path.resolve(process.cwd(), 'releases');
    const manifest = scanLocalReleasesDirectory(releasesDir, '2.6.0');
    res.json(manifest);
  });

  // Stream compiled installer/package binary directly from releases/
  app.get('/api/releases/download/:filename', (req, res) => {
    const requested = String(req.params.filename ?? '').trim();
    if (!isSafeReleaseFilename(requested)) {
      res.status(400).json({ error: 'Invalid release package filename.' });
      return;
    }
    const releasesDir = path.resolve(process.cwd(), 'releases');
    const resolved = path.resolve(releasesDir, requested);
    if (!resolved.startsWith(releasesDir + path.sep) || !fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      res.status(404).json({ error: `Release package "${requested}" was not found.` });
      return;
    }

    res.setHeader('Content-Type', getReleaseMimeType(requested));
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.download(resolved, requested);
  });

  const computeServerBuildId = (): string => {
    const hash = crypto.createHash('sha256');
    hash.update(serverTelemetry.appVersion);
    hash.update(String(serverTelemetry.otaBuildRevision));
    const distHtml = path.resolve(process.cwd(), 'dist', 'index.html');
    const pubIcon = path.resolve(process.cwd(), 'public', 'icon.svg');
    if (fs.existsSync(distHtml)) {
      const stat = fs.statSync(distHtml);
      hash.update(`${stat.size}:${Math.floor(stat.mtimeMs)}`);
    }
    if (fs.existsSync(pubIcon)) {
      const stat = fs.statSync(pubIcon);
      hash.update(`icon:${stat.size}:${Math.floor(stat.mtimeMs)}`);
    }
    return hash.digest('hex').slice(0, 12);
  };

  // In-App Update Manifest Endpoint (Web OTA, Online Android APK & Electron Desktop)
  app.get('/api/app/version', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const releasesDir = path.resolve(process.cwd(), 'releases');
    const localManifest = scanLocalReleasesDirectory(releasesDir, serverTelemetry.appVersion);
    res.json({
      version: serverTelemetry.appVersion,
      buildId: computeServerBuildId(),
      releasedAt: new Date(serverTelemetry.startedAtMs).toISOString(),
      channel: 'production',
      otaWebUpdateAvailable: true,
      releaseNotesEn: serverTelemetry.releaseNotesEn,
      releaseNotesAr: serverTelemetry.releaseNotesAr,
      highlightsEn: [
        'Fullscreen online Capacitor Android APK connected to live server & WebSocket feeds',
        'Real-time price surge (>3%) and post-market closing report notifications',
        'Downloadable English & Arabic HTML/PDF closing reports + full equities & sectors CSV',
        'Pull-to-refresh gesture & top-bar refresh radar with CoolSpinner',
        'One-click in-app OTA web & native release updater',
      ],
      highlightsAr: [
        'تطبيق أندرويد APK متصل بالإنترنت بكامل الشاشة مع بث الأسعار الحي',
        'إشعارات فورية للقفزات السعرية (>3%) وجاهزية تقارير الإغلاق',
        'تقارير إغلاق عربية وإنجليزية قابلة للتنزيل مع ملفات CSV للأسهم والقطاعات',
        'سحب الشاشة للتحديث وزر تحديث سريع بمؤشر دوار متطور',
        'نظام تحديث مباشر للتطبيق من داخل الواجهة مع التحقق من البصمة الرقمية',
      ],
      packages: {
        apk: localManifest.featured.apk
          ? {
              fileName: localManifest.featured.apk.fileName,
              downloadUrl: localManifest.featured.apk.downloadUrl,
              sizeLabel: localManifest.featured.apk.sizeLabel,
              sha256: localManifest.featured.apk.sha256,
            }
          : null,
        exePortable: localManifest.featured.exePortable
          ? {
              fileName: localManifest.featured.exePortable.fileName,
              downloadUrl: localManifest.featured.exePortable.downloadUrl,
              sizeLabel: localManifest.featured.exePortable.sizeLabel,
              sha256: localManifest.featured.exePortable.sha256,
            }
          : null,
        exeInstaller: localManifest.featured.exeInstaller
          ? {
              fileName: localManifest.featured.exeInstaller.fileName,
              downloadUrl: localManifest.featured.exeInstaller.downloadUrl,
              sizeLabel: localManifest.featured.exeInstaller.sizeLabel,
              sha256: localManifest.featured.exeInstaller.sha256,
            }
          : null,
      },
      githubRepo: serverTelemetry.githubRepo || null,
    });
  });

  // Admin OTA Version & Release Publisher (triggers client update prompts)
  app.post('/api/admin/publish-update', requireAdminToken, (req, res) => {
    const rawVer = typeof req.body?.version === 'string' ? req.body.version.trim().replace(/^v/i, '') : '';
    if (rawVer && /^\d+\.\d+\.\d+(?:-[A-Za-z0-9.]+)?$/.test(rawVer)) {
      serverTelemetry.appVersion = rawVer;
    }
    if (typeof req.body?.releaseNotesEn === 'string' && req.body.releaseNotesEn.trim()) {
      serverTelemetry.releaseNotesEn = req.body.releaseNotesEn.trim().slice(0, 500);
    }
    if (typeof req.body?.releaseNotesAr === 'string' && req.body.releaseNotesAr.trim()) {
      serverTelemetry.releaseNotesAr = req.body.releaseNotesAr.trim().slice(0, 500);
    }
    serverTelemetry.otaBuildRevision += 1;
    res.json({
      ok: true,
      version: serverTelemetry.appVersion,
      buildId: computeServerBuildId(),
      otaBuildRevision: serverTelemetry.otaBuildRevision,
    });
  });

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

  // Overview Summary with Live TradingView + Yahoo Bar Merge, EGX70/EGX100, Live CBE & EGX0 Integration
  app.get('/api/market/overview', async (_req, res) => {
    providerManager.recordLocalHit();
    const shariahBars = archive.barsByKey.get('SHARIAH.INDX:1m') ?? [];

    const [
      egx0Feed,
      enrichedUniverse,
      resolvedEgx30,
      resolvedEgx70,
      resolvedEgx100,
      liveComm,
      cbePolicy,
      tvSession,
    ] = await Promise.all([
      egx0Manager.getFeed().catch(() => null),
      getEnrichedUniverse(),
      resolveSymbolBars('EGX30.INDX', '1d').catch(() => null),
      resolveSymbolBars('EGX70.INDX', '1d').catch(() => null),
      resolveSymbolBars('EGX100.INDX', '1d').catch(() => null),
      providerManager.fetchLiveCommoditiesAndFx().catch(() => null),
      providerManager.fetchLiveCbePolicyRates().catch(() => null),
      providerManager.fetchTradingViewEgxSession(30).catch(() => null),
    ]);

    if (liveComm && cachedTickBase) {
      cachedTickBase.fx = {
        ...cachedTickBase.fx,
        usdEgp: liveComm.usdEgp,
        eurEgp: liveComm.eurEgp,
        gbpEgp: liveComm.gbpEgp,
        sarEgp: liveComm.sarEgp,
        aedEgp: liveComm.aedEgp,
        sarUsd: liveComm.sarUsd,
        aedUsd: liveComm.aedUsd,
        cnyUsd: liveComm.cnyUsd,
        hkdUsd: liveComm.hkdUsd,
        jpyUsd: liveComm.jpyUsd,
        inrUsd: liveComm.inrUsd,
        gbpUsd: liveComm.gbpUsd,
      };
      cachedTickBase.commodities = liveComm.quotes;
    }

    const egx30Bars = resolvedEgx30 ?? archive.barsByKey.get('EGX30.INDX:1d') ?? [];
    const buildIdxPair = (
      bars: NormalizedBar[] | null,
      tvQuote: { close: number; changeAbs: number; open: number; high: number; low: number; volume: number } | null | undefined,
      symName: string,
    ): { latest: NormalizedBar | null; prev: NormalizedBar | null } => {
      if (bars && bars.length >= 2) {
        return {
          latest: bars[bars.length - 1] ?? null,
          prev: bars[bars.length - 2] ?? null,
        };
      }
      if (tvQuote && tvQuote.close > 0) {
        const nowTs = Date.now();
        const todayDate = new Date(nowTs).toISOString().slice(0, 10);
        const prevDate = new Date(nowTs - 86400000).toISOString().slice(0, 10);
        const prevClose = Number((tvQuote.close - tvQuote.changeAbs).toFixed(2));
        return {
          latest: {
            date: todayDate,
            timestamp: nowTs,
            open: tvQuote.open > 0 ? tvQuote.open : tvQuote.close,
            high: tvQuote.high > 0 ? tvQuote.high : tvQuote.close,
            low: tvQuote.low > 0 ? tvQuote.low : tvQuote.close,
            close: tvQuote.close,
            adjustedClose: tvQuote.close,
            volume: tvQuote.volume || 0,
            source: `TradingView ${symName}`,
          },
          prev: {
            date: prevDate,
            timestamp: nowTs - 86400000,
            open: prevClose,
            high: prevClose,
            low: prevClose,
            close: prevClose,
            adjustedClose: prevClose,
            volume: 0,
            source: `TradingView ${symName}`,
          },
        };
      }
      return {
        latest: bars?.[bars.length - 1] ?? null,
        prev: bars?.[bars.length - 2] ?? null,
      };
    };

    const egx30Pair = buildIdxPair(egx30Bars, tvSession?.egx30Quote, 'EGX30');
    const egx70Pair = buildIdxPair(resolvedEgx70, tvSession?.egx70Quote, 'EGX70');
    const egx100Pair = buildIdxPair(resolvedEgx100, tvSession?.egx100Quote, 'EGX100');

    const latestLiveDate =
      egx30Pair.latest?.date ??
      enrichedUniverse[0]?.date ??
      getLatestTradingSessionDate('EGX');
    const egx0IsCurrent = Boolean(egx0Feed && egx0Feed.lastUpdated >= latestLiveDate);

    const active = enrichedUniverse.filter((s) => s.volume > 0);
    const advancers = egx0IsCurrent && egx0Feed ? egx0Feed.breadth.advancers : active.filter((s) => s.changePercent > 0).length;
    const decliners = egx0IsCurrent && egx0Feed ? egx0Feed.breadth.decliners : active.filter((s) => s.changePercent < 0).length;
    const unchanged = egx0IsCurrent && egx0Feed ? egx0Feed.breadth.unchanged : Math.max(0, enrichedUniverse.length - advancers - decliners);
    const totalTurnoverEGP = enrichedUniverse.reduce((a, s) => a + s.dollarVolume, 0);

    const topGainers = [...active].sort((a, b) => b.changePercent - a.changePercent).slice(0, 8);
    const topLosers = [...active].sort((a, b) => a.changePercent - b.changePercent).slice(0, 8);
    const mostActiveTurnover = [...active].sort((a, b) => b.dollarVolume - a.dollarVolume).slice(0, 8);
    const mostActiveRelVol = [...active]
      .filter((s) => (s.relVolume ?? 0) > 0)
      .sort((a, b) => (b.relVolume ?? 0) - (a.relVolume ?? 0))
      .slice(0, 8);

    const liveEvents = detectMarketEvents(enrichedUniverse, egx0Feed);
    const syncedUsdEgp = liveComm?.usdEgp ?? cachedTickBase?.fx?.usdEgp ?? usdEgpMacro;
    const syncedMacroHighlights = syncMacroIndicatorsWithLiveFx(archive.macroCbeFx, liveComm, cbePolicy);

    const payload: MarketOverviewPayload = {
      asOfDate: latestLiveDate,
      usdEgpRate: syncedUsdEgp,
      totalStocks: enrichedUniverse.length,
      advancers,
      decliners,
      unchanged,
      totalTurnoverEGP,
      egx30Latest: egx30Pair.latest,
      egx30Prev: egx30Pair.prev,
      egx70Latest: egx70Pair.latest,
      egx70Prev: egx70Pair.prev,
      egx100Latest: egx100Pair.latest,
      egx100Prev: egx100Pair.prev,
      shariahLatest: shariahBars[shariahBars.length - 1] ?? null,
      cbePolicy,
      topGainers,
      topLosers,
      mostActiveTurnover,
      mostActiveRelVol,
      sectors: archive.sectors,
      events: liveEvents.slice(0, 30),
      macroHighlights: syncedMacroHighlights,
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

  // Regional Live Market Snapshot (All Exchanges & Full Equities: EGX, US, SA, UAE, CN, HK, JP, IN, UK)
  app.get('/api/market/region/:region', async (req, res) => {
    const raw = String(req.params.region ?? 'US').toUpperCase() as MarketRegion;
    const allowed: MarketRegion[] = ['EGX', 'US', 'SA', 'UAE', 'CN', 'HK', 'JP', 'IN', 'UK'];
    const region: MarketRegion = allowed.includes(raw) ? raw : 'US';
    const rawLimit = Number(req.query.limit ?? 1400);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(2000, rawLimit) : 1400;
    try {
      const snapshot = await providerManager.fetchRegionalLiveMarketSnapshot(
        region,
        limit,
        region === 'EGX' ? archive.stocks : [],
      );
      res.json(snapshot);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Regional market feed error' });
    }
  });

  // Full-Country Live Equity Search across All Exchanges (US 8000+, JP 4300+, HK 2660+, UK 3780+, IN 8000+, CN 5300+, SA 407, UAE 156, EGX 316)
  app.get('/api/market/search', async (req, res) => {
    const raw = String(req.query.region ?? 'US').toUpperCase() as MarketRegion;
    const allowed: MarketRegion[] = ['EGX', 'US', 'SA', 'UAE', 'CN', 'HK', 'JP', 'IN', 'UK'];
    const region: MarketRegion = allowed.includes(raw) ? raw : 'US';
    const q = String(req.query.q ?? '').trim();
    if (!q) {
      res.json({ region, stocks: [] });
      return;
    }
    try {
      const stocks = await providerManager.searchRegionalStocks(region, q);
      res.json({ region, stocks });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Search error' });
    }
  });

  // Live Multi-Market Calendars & Open/Closed Status
  app.get('/api/market/schedules', (_req, res) => {
    res.json({
      serverUtc: new Date().toISOString(),
      schedules: getAllMarketSchedules(),
    });
  });

  // Live Global Commodities, Precious Metals, Energy & FX
  app.get('/api/market/commodities', async (_req, res) => {
    try {
      const payload = await providerManager.fetchLiveCommoditiesAndFx();
      if (cachedTickBase) {
        cachedTickBase.fx = {
          ...cachedTickBase.fx,
          usdEgp: payload.usdEgp,
          eurEgp: payload.eurEgp,
          gbpEgp: payload.gbpEgp,
          sarEgp: payload.sarEgp,
          aedEgp: payload.aedEgp,
          sarUsd: payload.sarUsd,
          aedUsd: payload.aedUsd,
          cnyUsd: payload.cnyUsd,
          hkdUsd: payload.hkdUsd,
          jpyUsd: payload.jpyUsd,
          inrUsd: payload.inrUsd,
          gbpUsd: payload.gbpUsd,
        };
        cachedTickBase.commodities = payload.quotes;
      }
      const commodities = COMMODITIES_DATA.map((asset) => {
        const q = payload.quotes[asset.id];
        if (!q) return asset;
        return {
          ...asset,
          priceUsd: q.priceUsd,
          change24hPct: q.change24hPct,
          high24hUsd: q.high24hUsd,
          low24hUsd: q.low24hUsd,
        };
      });
      res.json({
        fetchedAt: new Date().toISOString(),
        usdEgpRate: payload.usdEgp,
        ...payload,
        commodities,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Commodities feed error' });
    }
  });

  // Daily Multi-Market Session Schedule, Reports & Conclusion (All 9 Markets + Metals/Oils + All Stocks + Pure Market News)
  const sessionReportCache = new Map<MarketRegion, { payload: unknown; expiresAt: number }>();
  const withTimeoutFallback = <T>(p: Promise<T>, ms: number, fallback: T): Promise<T> =>
    Promise.race([p, new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))]);

  app.get('/api/market/session-report', async (req, res) => {
    const rawRegion = String(req.query.region ?? 'EGX').toUpperCase() as MarketRegion;
    const region: MarketRegion = INTERNATIONAL_MARKETS[rawRegion] ? rawRegion : 'EGX';
    const forceRefresh = req.query.force === '1';
    const cached = !forceRefresh ? sessionReportCache.get(region) : undefined;
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    const profile = INTERNATIONAL_MARKETS[region];
    const usdEgpNow = cachedTickBase?.fx?.usdEgp ?? usdEgpMacro;

    const mapCommoditiesList = (
      commRes: Awaited<ReturnType<ProviderManager['fetchLiveCommoditiesAndFx']>> | null,
    ) => {
      const q = commRes?.quotes ?? {};
      const defs = [
        { id: 'gold-24k-eg', symbol: 'GOLD-24K', name: 'Gold 24K (Primary Pure Bullion /g)', nameAr: 'ذهب عيار 24 (المعيار الرئيسي / جم)', category: 'PRECIOUS_METALS', unit: 'g' },
        { id: 'gold-spot', symbol: 'XAU/USD', name: 'Gold Spot (Troy Ounce)', nameAr: 'الذهب الفوري (أوقية)', category: 'PRECIOUS_METALS', unit: 'oz' },
        { id: 'gold-21k-eg', symbol: 'GOLD-21K', name: 'Gold 21K (/g)', nameAr: 'ذهب عيار 21 (للغرام)', category: 'PRECIOUS_METALS', unit: 'g' },
        { id: 'silver-spot', symbol: 'XAG/USD', name: 'Silver Spot', nameAr: 'الفضة الفورية (أوقية)', category: 'PRECIOUS_METALS', unit: 'oz' },
        { id: 'platinum-spot', symbol: 'XPT/USD', name: 'Platinum', nameAr: 'البلاتين (أوقية)', category: 'PRECIOUS_METALS', unit: 'oz' },
        { id: 'copper-spot', symbol: 'HG/USD', name: 'Copper', nameAr: 'النحاس (رطل)', category: 'PRECIOUS_METALS', unit: 'lb' },
        { id: 'brent-crude', symbol: 'BZ=F', name: 'Brent Crude Oil', nameAr: 'خام برنت القياسي', category: 'ENERGY_OILS', unit: 'bbl' },
        { id: 'wti-crude', symbol: 'CL=F', name: 'WTI Crude Oil', nameAr: 'خام غرب تكساس (WTI)', category: 'ENERGY_OILS', unit: 'bbl' },
        { id: 'nat-gas', symbol: 'NG=F', name: 'Natural Gas', nameAr: 'الغاز الطبيعي', category: 'ENERGY_OILS', unit: 'MMBtu' },
      ];
      return defs
        .filter((d) => q[d.id] && q[d.id].priceUsd > 0)
        .map((d) => ({
          ...d,
          priceUsd: q[d.id].priceUsd,
          change24hPct: q[d.id].change24hPct,
        }));
    };

    if (region !== 'EGX') {
      const [snap, commRes, newsAgg] = await Promise.all([
        withTimeoutFallback(
          providerManager.fetchRegionalLiveMarketSnapshot(region, 500).catch(() => null),
          5500,
          null,
        ),
        withTimeoutFallback(
          providerManager.fetchLiveCommoditiesAndFx().catch(() => null),
          3500,
          null,
        ),
        withTimeoutFallback(
          providerManager
            .fetchAggregatedRegionNews(region, profile.newsQuery, profile.stocks, egx0Manager)
            .catch(() => null),
          4500,
          null,
        ),
      ]);
      const marketSchedule = snap?.schedule ?? computeMarketSchedule(region, new Date());
      const stocks = snap?.stocks?.length ? snap.stocks : profile.stocks;
      const sectors = snap?.sectors?.length ? snap.sectors : profile.sectors;
      const totalTurnoverLocal = stocks.reduce((sum, st) => sum + (st.dollarVolume ?? 0), 0);
      const advancers = snap?.advancers ?? stocks.filter((s) => s.changePercent > 0).length;
      const decliners = snap?.decliners ?? stocks.filter((s) => s.changePercent < 0).length;
      const marketNews = (newsAgg?.articles ?? []).slice(0, 30).map((a) => ({
        id: a.id,
        title: a.title,
        titleAr: a.titleAr,
        source: a.sourceDomain,
        sector: a.relatedSector,
        sectorAr: a.relatedSectorAr,
        sentiment: a.sentimentLabel,
        publishedAt: a.publishedAt,
        url: a.url,
      }));

      const payload = buildRegionalDailySessionReport({
        region,
        marketSchedule,
        asOfDate: snap?.asOfDate ?? getLatestTradingSessionDate(region),
        benchmarkSymbol: snap?.mainIndexSymbol ?? profile.mainIndexSymbol,
        benchmarkName: snap?.mainIndexName ?? profile.mainIndexName,
        benchmarkClose: snap?.mainIndexClose ?? profile.mainIndexClose,
        benchmarkChangePct: snap?.mainIndexChangePct ?? profile.mainIndexChangePct,
        exchangeName: profile.exchangeName,
        currencyCode: snap?.currencyCode ?? profile.currencyCode,
        rateToUsd: snap?.rateToUsd ?? profile.rateToUsd,
        usdEgp: commRes?.usdEgp ?? usdEgpNow,
        advancers,
        decliners,
        totalTurnoverLocal,
        sectors,
        stocks,
        commodities: mapCommoditiesList(commRes),
        marketNews,
      });
      sessionReportCache.set(region, { payload, expiresAt: Date.now() + 90_000 });
      res.json(payload);
      return;
    }

    const schedule = providerManager.computeEgxSessionSchedule();
    const marketSchedule = computeMarketSchedule('EGX', new Date());
    const [egx0Feed, enrichedUniverse, resolvedEgx30, commRes, newsAgg] = await Promise.all([
      withTimeoutFallback(egx0Manager.getFeed().catch(() => null), 3500, null),
      getEnrichedUniverse(),
      withTimeoutFallback(resolveSymbolBars('EGX30.INDX', '1d').catch(() => null), 3500, null),
      withTimeoutFallback(providerManager.fetchLiveCommoditiesAndFx().catch(() => null), 3500, null),
      withTimeoutFallback(
        providerManager
          .fetchAggregatedRegionNews('EGX', profile.newsQuery, archive.stocks, egx0Manager)
          .catch(() => null),
        4500,
        null,
      ),
    ]);
    const egx30Bars = resolvedEgx30 ?? archive.barsByKey.get('EGX30.INDX:1d') ?? [];
    const lastIdx = egx30Bars[egx30Bars.length - 1];
    const prevIdx = egx30Bars[egx30Bars.length - 2];
    const asOfDate = lastIdx?.date ?? enrichedUniverse[0]?.date ?? getLatestTradingSessionDate('EGX');
    const egx0IsCurrent = Boolean(egx0Feed && egx0Feed.lastUpdated >= asOfDate);
    const idxPct =
      egx0IsCurrent && egx0Feed?.indices[0]
        ? egx0Feed.indices[0].dayPct
        : lastIdx && prevIdx && prevIdx.close > 0
          ? Number((((lastIdx.close - prevIdx.close) / prevIdx.close) * 100).toFixed(2))
          : 0;

    const active = enrichedUniverse.filter((s) => s.volume > 0);
    const advancers = egx0IsCurrent && egx0Feed ? egx0Feed.breadth.advancers : active.filter((s) => s.changePercent > 0).length;
    const decliners = egx0IsCurrent && egx0Feed ? egx0Feed.breadth.decliners : active.filter((s) => s.changePercent < 0).length;
    const totalTurnoverEGP = enrichedUniverse.reduce((a, s) => a + s.dollarVolume, 0);
    const marketNews = (newsAgg?.articles ?? []).slice(0, 30).map((a) => ({
      id: a.id,
      title: a.title,
      titleAr: a.titleAr,
      source: a.sourceDomain,
      sector: a.relatedSector,
      sectorAr: a.relatedSectorAr,
      sentiment: a.sentimentLabel,
      publishedAt: a.publishedAt,
      url: a.url,
    }));

    const effectiveUsdEgp = commRes?.usdEgp ?? cachedTickBase?.fx?.usdEgp ?? usdEgpNow;
    const spotGoldUsd = commRes?.quotes?.['gold-spot']?.priceUsd ?? cachedTickBase?.commodities?.['gold-spot']?.priceUsd ?? 3793.65;
    const karats = computeGoldKaratsFromSpot({
      spotGoldUsdPerOz: spotGoldUsd,
      usdEgpRate: effectiveUsdEgp,
    });
    const syncedEgx0Feed = egx0Feed
      ? {
          ...egx0Feed,
          fxAndGold: {
            ...egx0Feed.fxAndGold,
            usdEgp: effectiveUsdEgp,
            goldOunceUsd: spotGoldUsd,
            gold24kEgp: karats.gold24kEgpPerGram,
            gold21kEgp: karats.gold21kEgpPerGram,
            gold18kEgp: karats.gold18kEgpPerGram,
          },
        }
      : null;

    const payload = buildRegionalDailySessionReport({
      region: 'EGX',
      marketSchedule,
      egxSchedule: schedule,
      asOfDate,
      benchmarkSymbol: 'EGX30.INDX',
      benchmarkName: 'EGX 30',
      benchmarkClose: (egx0IsCurrent ? egx0Feed?.indices[0]?.close : null) ?? lastIdx?.close ?? null,
      benchmarkChangePct: idxPct,
      exchangeName: profile.exchangeName,
      currencyCode: 'EGP',
      rateToUsd: effectiveUsdEgp,
      usdEgp: effectiveUsdEgp,
      advancers,
      decliners,
      totalTurnoverLocal: totalTurnoverEGP,
      sectors: archive.sectors,
      stocks: enrichedUniverse,
      egx0Feed: syncedEgx0Feed,
      commodities: mapCommoditiesList(commRes),
      marketNews,
    });
    sessionReportCache.set('EGX', { payload, expiresAt: Date.now() + 90_000 });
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
    const code =
      archive.stockMap.get(sym)?.code ??
      sym.replace(/\.(EGX|INDX|FOREX|US|SR|DFM|ADX|ND|SS|SZ|HK|T|NAG|FSE|SAP|NS|BO|L)$/i, '');
    const snap = archive.stockMap.get(sym);
    const isEgx = sym.endsWith('.EGX') || sym === 'EGX30.INDX' || sym === 'SHARIAH.INDX';
    const [tvMicro, tvIntlMicro, yahooTape, dailyBars] = await Promise.all([
      isEgx ? providerManager.fetchTradingViewMicrostructure(code).catch(() => null) : Promise.resolve(null),
      !isEgx ? providerManager.fetchTradingViewIntlTicker(sym).catch(() => null) : Promise.resolve(null),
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
      : tvIntlMicro
        ? {
            last: tvIntlMicro.close,
            open: tvIntlMicro.open,
            high: tvIntlMicro.high,
            low: tvIntlMicro.low,
            changePercent: tvIntlMicro.changePercent,
            volume: tvIntlMicro.volume,
            turnover: tvIntlMicro.turnover,
            vwap:
              tvIntlMicro.volume > 0 && tvIntlMicro.turnover > 0
                ? Number((tvIntlMicro.turnover / tvIntlMicro.volume).toFixed(3))
                : null,
            recommendScore: null,
            source: 'TradingView Global Live Feed',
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
        egx70Quote: tv.egx70Quote,
        egx100Quote: tv.egx100Quote,
        tamayuzQuote: tv.tamayuzQuote,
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
        egx70Quote: null,
        egx100Quote: null,
        tamayuzQuote: null,
        totalInstruments: 0,
        rows: [],
        statusMessage: `TradingView live scanner unavailable (${
          err instanceof Error ? err.message : 'Network error'
        }). Showing Cairo session schedule and verified archive snapshots.`,
      };
      res.json(payload);
    }
  });

  // Company Profile, Corporate History & Official Logo (Supports EGX & International Markets)
  app.get('/api/market/company/:symbol', async (req, res) => {
    const sym = String(req.params.symbol ?? '').toUpperCase();
    if (!SAFE_SYMBOL_RE.test(sym)) {
      res.status(400).json({ error: 'Invalid symbol parameter' });
      return;
    }
    const stock = archive.stockMap.get(sym);
    const intlStocksAll = Object.values(INTERNATIONAL_MARKETS).flatMap((m) => m.stocks);
    const intlFallback = intlStocksAll.find((s) => s.symbol.toUpperCase() === sym) ?? null;

    const isEgx = sym.endsWith('.EGX') || sym === 'EGX30.INDX' || sym === 'SHARIAH.INDX';
    const code = (stock?.code ?? intlFallback?.code ?? sym.replace(/\.(EGX|INDX|US|SR|DFM|ADX|ND|SS|SZ|HK|T|NAG|FSE|SAP|NS|BO|L)$/i, ''));

    const regionCountryMap = (s: string): { country: string; ex: string } => {
      if (s.endsWith('.US')) return { country: 'United States', ex: 'NASDAQ/NYSE' };
      if (s.endsWith('.SR')) return { country: 'Saudi Arabia', ex: 'Tadawul' };
      if (s.endsWith('.DFM') || s.endsWith('.ADX') || s.endsWith('.ND')) return { country: 'United Arab Emirates', ex: s.endsWith('.ADX') ? 'ADX' : s.endsWith('.ND') ? 'Nasdaq Dubai' : 'DFM' };
      if (s.endsWith('.SS') || s.endsWith('.SZ')) return { country: 'China', ex: 'SSE/SZSE' };
      if (s.endsWith('.HK')) return { country: 'Hong Kong', ex: 'HKEX' };
      if (s.endsWith('.T') || s.endsWith('.NAG') || s.endsWith('.FSE') || s.endsWith('.SAP')) return { country: 'Japan', ex: 'TSE/Tokyo' };
      if (s.endsWith('.NS') || s.endsWith('.BO')) return { country: 'India', ex: 'NSE/BSE' };
      if (s.endsWith('.L')) return { country: 'United Kingdom', ex: 'LSE' };
      return { country: 'Egypt', ex: 'EGX' };
    };
    const metaInfo = regionCountryMap(sym);

    const [liveQuoteRaw, yahooMap] = await Promise.all([
      isEgx
        ? providerManager.fetchTradingViewSingleTicker(code).catch(() => null)
        : providerManager.fetchTradingViewIntlTicker(sym).catch(() => null),
      isEgx
        ? providerManager
            .fetchYahooEgxFundamentals(archive.stocks.map((s) => s.code))
            .catch((): Record<string, YahooFundamentalRecord> => ({}))
        : Promise.resolve({} as Record<string, YahooFundamentalRecord>),
    ]);
    if (!stock && !intlFallback && !liveQuoteRaw) {
      res.status(404).json({ error: `Symbol ${sym} not found in regional snapshot or TradingView` });
      return;
    }

    const displayName = liveQuoteRaw?.description ?? stock?.name ?? intlFallback?.name ?? sym;
    const wiki = await providerManager.fetchWikipediaCompanySummary(displayName, metaInfo.country);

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
      symbol: stock?.symbol ?? intlFallback?.symbol ?? sym,
      code,
      name: liveQuote?.description || displayName,
      nameAr: stock?.nameAr ?? intlFallback?.nameAr ?? '',
      exchange: stock?.exchange ?? intlFallback?.exchange ?? metaInfo.ex,
      sector: stock?.sector ?? liveQuote?.sector ?? intlFallback?.sector ?? `${metaInfo.ex} Listed`,
      industry: liveQuote?.industry || stock?.industry || intlFallback?.industry || 'Equities',
      country: metaInfo.country,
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

  // Hardened Company SVG Logo Proxy (TradingView logoid CDN + live code fallback + clean SVG monogram)
  app.get('/api/market/logo', async (req, res) => {
    const id = String(req.query.id ?? '').trim();
    const rawCode = String(req.query.code ?? '').trim().toUpperCase();
    const safeCode = /^[A-Z0-9._\-]{1,16}$/.test(rawCode) ? rawCode : '';
    if (!/^[a-z0-9][a-z0-9\-\/]{0,96}$/.test(id)) {
      res.status(400).end();
      return;
    }
    let svg = await providerManager.fetchTradingViewLogoSvg(id);
    if (!svg && safeCode) {
      const egxLogoMap = await providerManager.getEgxLogoMap().catch(() => ({} as Record<string, string>));
      const mappedId = egxLogoMap[safeCode];
      if (mappedId && mappedId !== id) {
        svg = await providerManager.fetchTradingViewLogoSvg(mappedId);
      }
    }
    if (!svg) {
      const label = (safeCode || id).replace(/[^A-Z0-9]/gi, '').slice(0, 4).toUpperCase() || 'EQ';
      let hash = 0;
      for (let i = 0; i < label.length; i++) hash = (hash * 31 + label.charCodeAt(i)) >>> 0;
      const palettes = [
        ['#0284c7', '#1e3a8a'],
        ['#059669', '#064e3b'],
        ['#7c3aed', '#3b0764'],
        ['#d97706', '#78350f'],
        ['#0891b2', '#164e63'],
      ];
      const [c1, c2] = palettes[hash % palettes.length];
      const fontSize = label.length <= 2 ? 22 : label.length === 3 ? 17 : 13;
      svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="64" height="64" rx="14" fill="url(#g)"/><text x="32" y="34" text-anchor="middle" dominant-baseline="central" fill="#ffffff" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-weight="700" font-size="${fontSize}">${label}</text></svg>`;
    }
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=3600');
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
      source: sliced[sliced.length - 1]?.source ?? sliced[0]?.source ?? 'Local Verified Archive',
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

  // Macroeconomic Intelligence (Local CBE/FX + Live Synced FX/Gold/CBE Policy + World Bank Live)
  app.get('/api/macro', async (_req, res) => {
    providerManager.recordLocalHit();
    let worldBank: Awaited<ReturnType<ProviderManager['fetchWorldBankEgyptMacro']>> = [];
    let worldBankStatus: 'LIVE' | 'UNAVAILABLE' = 'LIVE';
    const [wbRes, liveComm, cbePolicy, yahooFxDaily] = await Promise.all([
      providerManager.fetchWorldBankEgyptMacro().catch(() => []),
      providerManager.fetchLiveCommoditiesAndFx().catch(() => null),
      providerManager.fetchLiveCbePolicyRates().catch(() => null),
      providerManager.fetchYahooEgxBars('USDEGP.FOREX', '1d').catch(() => null),
    ]);
    worldBank = wbRes;
    if (worldBank.length === 0) worldBankStatus = 'UNAVAILABLE';

    const usdEgpSeries = archive.barsByKey.get('USDEGP.FOREX:1m') ?? [];
    const syncedCbeAndFx = syncMacroIndicatorsWithLiveFx(archive.macroCbeFx, liveComm, cbePolicy);
    const liveUsdEgp = liveComm?.usdEgp ?? cachedTickBase?.fx?.usdEgp ?? usdEgpMacro;
    const todayStr = new Date().toISOString().slice(0, 10);

    // Combine monthly historical bars with recent Yahoo Finance EGP=X points + live today rate
    const byMonth = new Map<string, { date: string; close: number }>();
    for (const pt of usdEgpSeries.slice(-115)) {
      byMonth.set(pt.date.slice(0, 7), { date: pt.date, close: pt.close });
    }
    if (yahooFxDaily && yahooFxDaily.length > 0) {
      for (const b of yahooFxDaily.slice(-60)) {
        if (b.close > 0) {
          byMonth.set(b.date.slice(0, 7), { date: b.date, close: Number(b.close.toFixed(4)) });
        }
      }
    }
    byMonth.set(todayStr.slice(0, 7), { date: todayStr, close: Number(liveUsdEgp.toFixed(4)) });
    const usdEgpHistory = Array.from(byMonth.values()).sort((a, b) => a.date.localeCompare(b.date));

    res.json({
      cbeAndFx: syncedCbeAndFx,
      cbePolicy,
      worldBank,
      worldBankStatus,
      usdEgpHistory,
    });
  });

  // News Intelligence (Multi-Source Live RSS + Google News + Yahoo Finance + GDELT per Market Region)
  app.get('/api/news', async (req, res) => {
    const rawRegion = String(req.query.region ?? 'EGX').toUpperCase();
    const validRegions: MarketRegion[] = ['EGX', 'US', 'SA', 'UAE', 'CN', 'HK', 'JP', 'IN', 'UK'];
    const region: MarketRegion = validRegions.includes(rawRegion as MarketRegion)
      ? (rawRegion as MarketRegion)
      : 'EGX';
    const profile = INTERNATIONAL_MARKETS[region] ?? INTERNATIONAL_MARKETS.EGX;
    const q = String(req.query.q ?? '').trim() || profile.newsQuery;
    const forceLive = String(req.query.live ?? '') === '1';
    const bypassCache = String(req.query.refresh ?? '') === '1';
    const regionStocks = region === 'EGX' ? archive.stocks : profile.stocks;

    let articles: NewsArticle[] = [];
    let activeSources: string[] = [];
    let liveFeedCount = 0;
    let feedStatus: 'LIVE' | 'UNAVAILABLE' = 'LIVE';
    let statusMessage = '';
    try {
      const agg = await providerManager.fetchAggregatedRegionNews(
        region,
        q,
        regionStocks,
        egx0Manager,
        { forceLive, bypassCache },
      );
      articles = agg.articles;
      activeSources = agg.activeSources;
      liveFeedCount = agg.liveFeedCount;
      if (articles.length === 0) {
        feedStatus = 'UNAVAILABLE';
        statusMessage =
          `No live ${profile.countryName} news articles returned right now. Check query or external feed connectivity.`;
      } else {
        statusMessage = `Live ${region} feeds active (${liveFeedCount} live wires: ${activeSources.slice(0, 4).join(' · ')}).`;
      }
    } catch (err) {
      feedStatus = 'UNAVAILABLE';
      statusMessage =
        err instanceof Error
          ? `${region} news scraper unavailable (${err.message}). No synthetic articles are fabricated.`
          : `${region} news scraper unavailable.`;
    }
    res.json({
      region,
      articles,
      activeSources,
      liveFeedCount,
      fetchedAt: new Date().toISOString(),
      feedStatus,
      statusMessage,
      source:
        activeSources.length > 0
          ? activeSources.slice(0, 6).join(' · ')
          : `${region} Live News Feeds`,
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
    const [bars, cbePolicy, liveComm, tvSession] = await Promise.all([
      resolveSymbolBars(symbol, '1d').then((b) => b ?? []),
      providerManager.fetchLiveCbePolicyRates().catch(() => null),
      providerManager.fetchLiveCommoditiesAndFx().catch(() => null),
      providerManager.fetchTradingViewEgxSession(30).catch(() => null),
    ]);
    const egx30 = archive.barsByKey.get('EGX30.INDX:1d') ?? [];
    const egxLast = egx30[egx30.length - 1];
    let indicatorSnippet = '';
    if (bars.length > 30) {
      const inds = computeFullIndicators(bars.slice(-120));
      const lastInd = inds[inds.length - 1];
      indicatorSnippet = `RSI14=${lastInd.rsi14?.toFixed(2)}, MACD=${lastInd.macd?.toFixed(3)}, ATR14=${lastInd.atr14?.toFixed(2)}, ADX14=${lastInd.adx14?.toFixed(2)}, SuperTrendDir=${lastInd.supertrendDir ?? 'N/A'}, HistVol20=${lastInd.histVol20?.toFixed(2)}%`;
    }

    const contextSummary = {
      asOfDate: new Date().toISOString().slice(0, 10),
      egx30Close: tvSession?.egx30Quote?.close ?? egxLast?.close ?? null,
      egx70Close: tvSession?.egx70Quote?.close ?? null,
      egx100Close: tvSession?.egx100Quote?.close ?? null,
      usdEgpRate: liveComm?.usdEgp ?? cachedTickBase?.fx?.usdEgp ?? usdEgpMacro,
      cbeDepositRatePct: cbePolicy?.depositRatePct ?? 20,
      cbeLendingRatePct: cbePolicy?.lendingRatePct ?? 21,
      cbePolicyDecisionDate: cbePolicy?.decisionDate ?? '2026-10-29',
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

  // WebSocket live 1-second telemetry & market event stream (noServer avoids tearing down Vite client upgrades)
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    try {
      const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
      if (pathname === '/ws/market') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  const refreshLiveTickBase = async () => {
    try {
      const nowDate = new Date();
      const schedules = getAllMarketSchedules(nowDate);
      const commOpen = isGlobalCommoditiesMarketOpen(nowDate);
      const marketOpenMap: Record<MarketRegion, boolean> = {
        EGX: schedules.EGX.isOpen,
        US: schedules.US.isOpen,
        SA: schedules.SA.isOpen,
        UAE: schedules.UAE.isOpen,
        CN: schedules.CN.isOpen,
        HK: schedules.HK.isOpen,
        JP: schedules.JP.isOpen,
        IN: schedules.IN.isOpen,
        UK: schedules.UK.isOpen,
      };

      // Only re-fetch open equities markets; refresh FX/Commodities periodically even off-hours so USD/EGP never drifts
      const isInitial = cachedTickBase === null;
      const shouldSyncCommFx =
        isInitial || commOpen || nowDate.getTime() - lastCommoditiesFetchMs > 30_000;
      const needEgxIdxInit =
        !cachedTickBase?.indices?.EGX70 || !cachedTickBase?.indices?.EGX100;
      const [comm, us, sa, uae, cn, hk, jp, inRes, ukRes, egxTv] = await Promise.all([
        shouldSyncCommFx ? providerManager.fetchLiveCommoditiesAndFx() : Promise.resolve(null),
        isInitial || marketOpenMap.US ? providerManager.fetchRegionalLiveMarketSnapshot('US', 45).catch(() => null) : Promise.resolve(null),
        isInitial || marketOpenMap.SA ? providerManager.fetchRegionalLiveMarketSnapshot('SA', 45).catch(() => null) : Promise.resolve(null),
        isInitial || marketOpenMap.UAE ? providerManager.fetchRegionalLiveMarketSnapshot('UAE', 45).catch(() => null) : Promise.resolve(null),
        isInitial || marketOpenMap.CN ? providerManager.fetchRegionalLiveMarketSnapshot('CN', 45).catch(() => null) : Promise.resolve(null),
        isInitial || marketOpenMap.HK ? providerManager.fetchRegionalLiveMarketSnapshot('HK', 45).catch(() => null) : Promise.resolve(null),
        isInitial || marketOpenMap.JP ? providerManager.fetchRegionalLiveMarketSnapshot('JP', 45).catch(() => null) : Promise.resolve(null),
        isInitial || marketOpenMap.IN ? providerManager.fetchRegionalLiveMarketSnapshot('IN', 45).catch(() => null) : Promise.resolve(null),
        isInitial || marketOpenMap.UK ? providerManager.fetchRegionalLiveMarketSnapshot('UK', 45).catch(() => null) : Promise.resolve(null),
        isInitial || marketOpenMap.EGX || needEgxIdxInit
          ? providerManager.fetchTradingViewEgxSession(320).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (comm) lastCommoditiesFetchMs = nowDate.getTime();

      const eqMap: LiveTickFrame['equities'] = { ...(cachedTickBase?.equities ?? {}) };
      if (isInitial || marketOpenMap.EGX) {
        for (const s of archive.stocks.slice(0, 100)) {
          eqMap[s.symbol] = mergeLiveQuoteIfMarketOpen(
            eqMap[s.symbol] ?? {
              close: s.close,
              changePercent: s.changePercent,
              volume: s.volume,
              high: s.high,
              low: s.low,
              change: s.change,
              dollarVolume: s.dollarVolume,
            },
            {
              close: s.close,
              changePercent: s.changePercent,
              volume: s.volume,
              high: s.high,
              low: s.low,
              change: s.change,
              dollarVolume: s.dollarVolume,
            },
            isInitial || marketOpenMap.EGX,
          );
        }
        if (egxTv) {
          for (const r of egxTv.rows) {
            eqMap[r.symbol] = {
              close: r.close,
              changePercent: r.changePercent,
              volume: r.volume,
              high: r.high,
              low: r.low,
              change: r.changeAbs,
              dollarVolume: r.turnover,
            };
          }
        }
      }
      const regionalPairs: [MarketRegion, RegionalMarketSnapshot | null][] = [
        ['US', us],
        ['SA', sa],
        ['UAE', uae],
        ['CN', cn],
        ['HK', hk],
        ['JP', jp],
        ['IN', inRes],
        ['UK', ukRes],
      ];
      for (const [regCode, regSnap] of regionalPairs) {
        if (!regSnap) continue;
        if (!isInitial && !marketOpenMap[regCode]) continue;
        for (const st of regSnap.stocks.slice(0, 60)) {
          eqMap[st.symbol] = {
            close: st.close,
            changePercent: st.changePercent,
            volume: st.volume,
            high: st.high,
            low: st.low,
            change: st.change,
            dollarVolume: st.dollarVolume,
          };
        }
      }

      const egxIdxClose =
        egxTv?.egx30Quote?.close ?? archive.barsByKey.get('EGX30.INDX:1d')?.slice(-1)[0]?.close ?? 49364;
      const egxIdxChg = egxTv?.egx30Quote?.changePercent ?? 0;
      const egx70Close = egxTv?.egx70Quote?.close ?? cachedTickBase?.indices?.EGX70?.price ?? 15979.8;
      const egx70Chg = egxTv?.egx70Quote?.changePercent ?? cachedTickBase?.indices?.EGX70?.changePct ?? 0;
      const egx100Close = egxTv?.egx100Quote?.close ?? cachedTickBase?.indices?.EGX100?.price ?? 21485.2;
      const egx100Chg = egxTv?.egx100Quote?.changePercent ?? cachedTickBase?.indices?.EGX100?.changePct ?? 0;
      const tamayuzClose = egxTv?.tamayuzQuote?.close ?? cachedTickBase?.indices?.TAMAYUZ?.price ?? 44762.4;
      const tamayuzChg = egxTv?.tamayuzQuote?.changePercent ?? cachedTickBase?.indices?.TAMAYUZ?.changePct ?? 0;

      const prevIndices = cachedTickBase?.indices;
      cachedTickBase = {
        type: 'LIVE_TICKS',
        timestamp: nowDate.toISOString(),
        serverEpochMs: nowDate.getTime(),
        marketOpenMap,
        commoditiesOpen: commOpen,
        indices: {
          EGX: mergeLiveQuoteIfMarketOpen(
            prevIndices?.EGX ?? { symbol: 'EGX30.INDX', name: 'EGX 30', price: egxIdxClose, changePct: egxIdxChg },
            { symbol: 'EGX30.INDX', name: 'EGX 30', price: egxIdxClose, changePct: egxIdxChg },
            isInitial || marketOpenMap.EGX,
          ),
          EGX70: mergeLiveQuoteIfMarketOpen(
            prevIndices?.EGX70 ?? { symbol: 'EGX70.INDX', name: 'EGX 70 EWI', price: egx70Close, changePct: egx70Chg },
            { symbol: 'EGX70.INDX', name: 'EGX 70 EWI', price: egx70Close, changePct: egx70Chg },
            isInitial || marketOpenMap.EGX || Boolean(egxTv?.egx70Quote),
          ),
          EGX100: mergeLiveQuoteIfMarketOpen(
            prevIndices?.EGX100 ?? { symbol: 'EGX100.INDX', name: 'EGX 100 EWI', price: egx100Close, changePct: egx100Chg },
            { symbol: 'EGX100.INDX', name: 'EGX 100 EWI', price: egx100Close, changePct: egx100Chg },
            isInitial || marketOpenMap.EGX || Boolean(egxTv?.egx100Quote),
          ),
          TAMAYUZ: mergeLiveQuoteIfMarketOpen(
            prevIndices?.TAMAYUZ ?? { symbol: 'TAMAYUZ.INDX', name: 'Tamayuz', price: tamayuzClose, changePct: tamayuzChg },
            { symbol: 'TAMAYUZ.INDX', name: 'Tamayuz', price: tamayuzClose, changePct: tamayuzChg },
            isInitial || marketOpenMap.EGX || Boolean(egxTv?.tamayuzQuote),
          ),
          US: mergeLiveQuoteIfMarketOpen(
            prevIndices?.US ?? { symbol: 'SPX.INDX', name: 'S&P 500', price: us?.mainIndexClose ?? 6045.2, changePct: us?.mainIndexChangePct ?? 0.62 },
            { symbol: 'SPX.INDX', name: 'S&P 500', price: us?.mainIndexClose ?? prevIndices?.US?.price ?? 6045.2, changePct: us?.mainIndexChangePct ?? prevIndices?.US?.changePct ?? 0.62 },
            isInitial || marketOpenMap.US,
          ),
          SA: mergeLiveQuoteIfMarketOpen(
            prevIndices?.SA ?? { symbol: 'TASI.INDX', name: 'TASI', price: sa?.mainIndexClose ?? 11840.5, changePct: sa?.mainIndexChangePct ?? 0.85 },
            { symbol: 'TASI.INDX', name: 'TASI', price: sa?.mainIndexClose ?? prevIndices?.SA?.price ?? 11840.5, changePct: sa?.mainIndexChangePct ?? prevIndices?.SA?.changePct ?? 0.85 },
            isInitial || marketOpenMap.SA,
          ),
          UAE: mergeLiveQuoteIfMarketOpen(
            prevIndices?.UAE ?? { symbol: 'DFMGI.INDX', name: 'DFMGI', price: uae?.mainIndexClose ?? 4780.2, changePct: uae?.mainIndexChangePct ?? 0.72 },
            { symbol: 'DFMGI.INDX', name: 'DFMGI', price: uae?.mainIndexClose ?? prevIndices?.UAE?.price ?? 4780.2, changePct: uae?.mainIndexChangePct ?? prevIndices?.UAE?.changePct ?? 0.72 },
            isInitial || marketOpenMap.UAE,
          ),
          CN: mergeLiveQuoteIfMarketOpen(
            prevIndices?.CN ?? { symbol: 'CSI300.INDX', name: 'CSI 300', price: cn?.mainIndexClose ?? 3985.4, changePct: cn?.mainIndexChangePct ?? 1.28 },
            { symbol: 'CSI300.INDX', name: 'CSI 300', price: cn?.mainIndexClose ?? prevIndices?.CN?.price ?? 3985.4, changePct: cn?.mainIndexChangePct ?? prevIndices?.CN?.changePct ?? 1.28 },
            isInitial || marketOpenMap.CN,
          ),
          HK: mergeLiveQuoteIfMarketOpen(
            prevIndices?.HK ?? { symbol: 'HSI.INDX', name: 'Hang Seng', price: hk?.mainIndexClose ?? 22272.52, changePct: hk?.mainIndexChangePct ?? -1.17 },
            { symbol: 'HSI.INDX', name: 'Hang Seng', price: hk?.mainIndexClose ?? prevIndices?.HK?.price ?? 22272.52, changePct: hk?.mainIndexChangePct ?? prevIndices?.HK?.changePct ?? -1.17 },
            isInitial || marketOpenMap.HK,
          ),
          JP: mergeLiveQuoteIfMarketOpen(
            prevIndices?.JP ?? { symbol: 'N225.INDX', name: 'Nikkei 225', price: jp?.mainIndexClose ?? 59944.51, changePct: jp?.mainIndexChangePct ?? -2.70 },
            { symbol: 'N225.INDX', name: 'Nikkei 225', price: jp?.mainIndexClose ?? prevIndices?.JP?.price ?? 59944.51, changePct: jp?.mainIndexChangePct ?? prevIndices?.JP?.changePct ?? -2.70 },
            isInitial || marketOpenMap.JP,
          ),
          IN: mergeLiveQuoteIfMarketOpen(
            prevIndices?.IN ?? { symbol: 'NIFTY50.INDX', name: 'Nifty 50', price: inRes?.mainIndexClose ?? 24650.8, changePct: inRes?.mainIndexChangePct ?? 0.94 },
            { symbol: 'NIFTY50.INDX', name: 'Nifty 50', price: inRes?.mainIndexClose ?? prevIndices?.IN?.price ?? 24650.8, changePct: inRes?.mainIndexChangePct ?? prevIndices?.IN?.changePct ?? 0.94 },
            isInitial || marketOpenMap.IN,
          ),
          UK: mergeLiveQuoteIfMarketOpen(
            prevIndices?.UK ?? { symbol: 'FTSE.INDX', name: 'FTSE 100', price: ukRes?.mainIndexClose ?? 10976.25, changePct: ukRes?.mainIndexChangePct ?? 0.46 },
            { symbol: 'FTSE.INDX', name: 'FTSE 100', price: ukRes?.mainIndexClose ?? prevIndices?.UK?.price ?? 10976.25, changePct: ukRes?.mainIndexChangePct ?? prevIndices?.UK?.changePct ?? 0.46 },
            isInitial || marketOpenMap.UK,
          ),
        },
        commodities: comm ? comm.quotes : cachedTickBase?.commodities ?? {},
        fx: comm
          ? {
              usdEgp: comm.usdEgp,
              eurEgp: comm.eurEgp,
              gbpEgp: comm.gbpEgp,
              sarEgp: comm.sarEgp,
              aedEgp: comm.aedEgp,
              sarUsd: comm.sarUsd,
              aedUsd: comm.aedUsd,
              cnyUsd: comm.cnyUsd,
              hkdUsd: comm.hkdUsd,
              jpyUsd: comm.jpyUsd,
              inrUsd: comm.inrUsd,
              gbpUsd: comm.gbpUsd,
            }
          : cachedTickBase?.fx ?? {
              usdEgp: 54.09,
              eurEgp: 57.95,
              gbpEgp: 69.04,
              sarEgp: 14.42,
              aedEgp: 14.73,
              sarUsd: 3.751,
              aedUsd: 3.6725,
              cnyUsd: 6.6712,
              hkdUsd: 7.8286,
              jpyUsd: 160.94,
              inrUsd: 92.43,
              gbpUsd: 0.784,
            },
        equities: eqMap,
      };
    } catch {
      // keep last known base
    }
  };

  void refreshLiveTickBase();
  const baseRefreshTimer = setInterval(() => {
    void refreshLiveTickBase();
  }, 3_000);
  baseRefreshTimer.unref();

  const secondTickTimer = setInterval(() => {
    if (wss.clients.size === 0 || !cachedTickBase) return;
    const nowDate = new Date();
    const schedules = getAllMarketSchedules(nowDate);
    const commOpen = isGlobalCommoditiesMarketOpen(nowDate);
    const marketOpenMap: Record<MarketRegion, boolean> = {
      EGX: schedules.EGX.isOpen,
      US: schedules.US.isOpen,
      SA: schedules.SA.isOpen,
      UAE: schedules.UAE.isOpen,
      CN: schedules.CN.isOpen,
      HK: schedules.HK.isOpen,
      JP: schedules.JP.isOpen,
      IN: schedules.IN.isOpen,
      UK: schedules.UK.isOpen,
    };

    // Emit genuine quotes with zero synthetic jitter — closed markets remain strictly frozen at close
    const frame: LiveTickFrame = {
      ...cachedTickBase,
      type: 'LIVE_TICKS',
      timestamp: nowDate.toISOString(),
      serverEpochMs: nowDate.getTime(),
      marketOpenMap,
      commoditiesOpen: commOpen,
    };

    const payload = JSON.stringify(frame);
    for (const client of wss.clients) {
      if (client.readyState === client.OPEN) {
        client.send(payload);
      }
    }
  }, 1000);
  secondTickTimer.unref();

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
      if (cachedTickBase) {
        ws.send(JSON.stringify(cachedTickBase));
      }
    });
  });

  // Vite dev middleware or static dist serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const publicDir = path.resolve(process.cwd(), 'public');
    app.use(express.static(distDir));
    app.use(express.static(publicDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`  ➜  Local:   http://localhost:${PORT}/`);
    console.log(`  ➜  Network: http://0.0.0.0:${PORT}/`);
    console.log(`FMIP server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start FMIP server:', err);
  process.exit(1);
});
