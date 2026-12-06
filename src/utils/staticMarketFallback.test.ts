import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildStaticArchiveFromRawCsv,
  resolveRuntimeAssetBase,
  resolveStaticApiEndpoint,
  resolveStaticBars,
  type StaticCsvRawBundle,
} from './staticMarketFallback.ts';
import { apiFetchResult, setStaticDeploymentForTest } from './apiClient.ts';
import {
  buildGhPages404Redirect,
  resolveBrowserRouterBasename,
  resolveRestoredSpaPath,
} from './spaRouting.ts';
import { parseCsvRecords } from './csvMarketParser.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const assetsDir = path.resolve(__dirname, '../../public/assets/aistudio');

function loadRealCsvBundle(): StaticCsvRawBundle {
  const read = (fileName: string) => fs.readFileSync(path.join(assetsDir, fileName), 'utf8');
  return {
    egxLatest: read('EGX_latest_74e9199d.csv'),
    egxSectors: read('EGX_Sectors_latest_150161dd.csv'),
    dividendsCalendar: read('EGX_calendar_dividends_3e2c4125.csv'),
    comiDividends: read('COMI.EGX_dividends_6846caf4.csv'),
    macroCbeFx: read('Egypt_Macro_CBE_FX_latest_ec610594.csv'),
    comiDaily: read('COMI.EGX_1d_5a846e9e.csv'),
    egx30Daily: read('EGX30.INDX_1d_8acce9bd.csv'),
    egx30Weekly: read('EGX30.INDX_1w_7b01c226.csv'),
    egx30Monthly: read('EGX30.INDX_1m_08c1067f.csv'),
    shariahMonthly: read('SHARIAH.INDX_1m_1e6094ec.csv'),
    usdEgpMonthly: read('USDEGP.FOREX_1m_213e2bbf.csv'),
  };
}

const archive = buildStaticArchiveFromRawCsv(loadRealCsvBundle());

test('parseCsvRecords handles quoted fields and escaped quotes', () => {
  const rows = parseCsvRecords('symbol,name,close\n"COMI.EGX","Commercial ""CIB"" Bank",84.50\n');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].symbol, 'COMI.EGX');
  assert.equal(rows[0].name, 'Commercial "CIB" Bank');
  assert.equal(rows[0].close, '84.50');
});

test('static archive loads bundled EGX equities, sectors, macro, and historical bars', () => {
  assert.ok(archive.stocks.length >= 200, `expected >= 200 EGX stocks, got ${archive.stocks.length}`);
  assert.ok(archive.stockMap.has('COMI.EGX'));
  assert.ok(archive.sectors.length >= 10);
  assert.ok(archive.macroCbeFx.length >= 3);
  assert.ok((archive.barsByKey.get('EGX30.INDX:1d')?.length ?? 0) > 100);
  assert.ok((archive.barsByKey.get('COMI.EGX:1d')?.length ?? 0) > 100);
});

test('resolveStaticApiEndpoint serves full EGX overview, region, and stocks payloads', () => {
  const overviewRes = resolveStaticApiEndpoint(archive, '/api/market/overview');
  assert.equal(overviewRes.status, 200);
  const overview = overviewRes.data as {
    totalStocks: number;
    egx30Latest: { close: number } | null;
    sectors: unknown[];
  };
  assert.ok(overview.totalStocks >= 200);
  assert.ok(overview.egx30Latest && overview.egx30Latest.close > 1000);
  assert.ok(overview.sectors.length >= 10);

  const egxRegion = resolveStaticApiEndpoint(archive, '/api/market/region/EGX?limit=400');
  assert.equal(egxRegion.status, 200);
  const egxSnap = egxRegion.data as { region: string; stocks: unknown[]; mainIndexSymbol: string };
  assert.equal(egxSnap.region, 'EGX');
  assert.equal(egxSnap.mainIndexSymbol, 'EGX30.INDX');
  assert.ok(egxSnap.stocks.length >= 200);

  const egx30List = resolveStaticApiEndpoint(archive, '/api/market/stocks?universe=EGX30');
  assert.equal(egx30List.status, 200);
  const listData = egx30List.data as { stocks: { isEgx30: boolean }[]; count: number };
  assert.ok(listData.count > 0 && listData.count <= 40);
  assert.ok(listData.stocks.every((s) => s.isEgx30));
});

test('resolveStaticBars provides real archive bars and deterministic quote-anchored bars', () => {
  const comiDaily = resolveStaticBars(archive, 'COMI.EGX', '1d');
  assert.ok(comiDaily && comiDaily.length > 500);

  const tmghDaily = resolveStaticBars(archive, 'TMGH.EGX', '1d');
  assert.ok(tmghDaily && tmghDaily.length === 90);
  const tmghSnap = archive.stockMap.get('TMGH.EGX')!;
  assert.equal(tmghDaily[tmghDaily.length - 1].close, Number(tmghSnap.close.toFixed(4)));

  const goldBars = resolveStaticBars(archive, 'GC=F', '1d');
  assert.ok(goldBars && goldBars.length === 90);

  const appleBars = resolveStaticBars(archive, 'AAPL.US', '1d');
  assert.ok(appleBars && appleBars.length === 90);
});

test('resolveStaticApiEndpoint handles bars, forecast, orderbook, company, recommendations, docs, and US region', () => {
  const barsRes = resolveStaticApiEndpoint(archive, '/api/market/bars?symbol=COMI.EGX&timeframe=1d&limit=120');
  assert.equal(barsRes.status, 200);
  const barsJson = barsRes.data as { barsAvailable: boolean; bars: unknown[]; indicators: { rsi14: number | null }[] };
  assert.equal(barsJson.barsAvailable, true);
  assert.equal(barsJson.bars.length, 120);
  assert.equal(barsJson.indicators.length, 120);
  assert.ok('rsi14' in barsJson.indicators[barsJson.indicators.length - 1]);

  const forecastRes = resolveStaticApiEndpoint(
    archive,
    '/api/analytics/forecast?symbol=TMGH.EGX&timeframe=1d&horizon=15&model=ENSEMBLE',
  );
  assert.equal(forecastRes.status, 200);
  const forecastJson = forecastRes.data as { barsAvailable: boolean; forecast: { points: unknown[]; horizon: number } };
  assert.equal(forecastJson.barsAvailable, true);
  assert.equal(forecastJson.forecast.horizon, 15);
  assert.equal(forecastJson.forecast.points.length, 15);

  const obRes = resolveStaticApiEndpoint(archive, '/api/market/orderbook/COMI.EGX');
  assert.equal(obRes.status, 200);
  const obJson = obRes.data as { symbol: string; topOfBook: { last: number }; volumeProfile: unknown[] };
  assert.equal(obJson.symbol, 'COMI.EGX');
  assert.ok(obJson.topOfBook.last > 0);
  assert.ok(obJson.volumeProfile.length > 0);

  const companyRes = resolveStaticApiEndpoint(archive, '/api/market/company/COMI.EGX');
  assert.equal(companyRes.status, 200);
  const companyJson = companyRes.data as { symbol: string; dividends: unknown[] };
  assert.equal(companyJson.symbol, 'COMI.EGX');
  assert.ok(companyJson.dividends.length > 0);

  const recsRes = resolveStaticApiEndpoint(archive, '/api/market/recommendations');
  assert.equal(recsRes.status, 200);
  assert.ok(((recsRes.data as { calls: unknown[] }).calls ?? []).length > 0);

  const docsRes = resolveStaticApiEndpoint(archive, '/api/market/docs');
  assert.equal(docsRes.status, 200);
  assert.ok(((docsRes.data as { documents: unknown[] }).documents ?? []).length > 0);

  const usRes = resolveStaticApiEndpoint(archive, '/api/market/region/US');
  assert.equal(usRes.status, 200);
  assert.equal((usRes.data as { region: string }).region, 'US');
});

test('SPA routing preserves /FMIP base path across 404 redirects and root deployments', () => {
  const redirectUrl = buildGhPages404Redirect({
    protocol: 'https:',
    hostname: 'abdokamelayed.github.io',
    pathname: '/FMIP/stocks',
    search: '?universe=EGX30',
    hash: '#top',
  });
  assert.equal(
    redirectUrl,
    'https://abdokamelayed.github.io/FMIP/?p=%2Fstocks%3Funiverse%3DEGX30#top',
  );

  const parsed = new URL(redirectUrl);
  const restored = resolveRestoredSpaPath({
    pathname: parsed.pathname,
    search: parsed.search,
    hash: parsed.hash,
  });
  assert.equal(restored, '/FMIP/stocks?universe=EGX30#top');

  const rootRedirect = buildGhPages404Redirect({
    protocol: 'https:',
    hostname: 'example.run.app',
    pathname: '/technical',
    search: '?symbol=COMI.EGX',
    hash: '',
  });
  assert.equal(rootRedirect, 'https://example.run.app/?p=%2Ftechnical%3Fsymbol%3DCOMI.EGX');
  const rootParsed = new URL(rootRedirect);
  assert.equal(
    resolveRestoredSpaPath({
      pathname: rootParsed.pathname,
      search: rootParsed.search,
      hash: rootParsed.hash,
    }),
    '/technical?symbol=COMI.EGX',
  );

  assert.equal(resolveBrowserRouterBasename('/FMIP/stocks', '/'), '/FMIP');
  assert.equal(resolveBrowserRouterBasename('/fmip/stocks', '/FMIP/'), '/fmip');
  assert.equal(resolveBrowserRouterBasename('/FMIP', '/'), '/FMIP');
  assert.equal(resolveBrowserRouterBasename('/stocks', '/FMIP/'), '/FMIP');
  assert.equal(resolveBrowserRouterBasename('/stocks', '/'), '/');

  const lowerRedirect = buildGhPages404Redirect(
    {
      protocol: 'https:',
      hostname: 'abdokamelayed.github.io',
      pathname: '/fmip/technical',
      search: '?symbol=COMI.EGX',
      hash: '',
    },
    '/FMIP',
  );
  assert.equal(
    lowerRedirect,
    'https://abdokamelayed.github.io/FMIP/?p=%2Ftechnical%3Fsymbol%3DCOMI.EGX',
  );

  const configuredBaseRedirect = buildGhPages404Redirect(
    {
      protocol: 'https:',
      hostname: 'abdokamelayed.github.io',
      pathname: '/custom-missing',
      search: '',
      hash: '',
    },
    '/FMIP',
  );
  assert.equal(
    configuredBaseRedirect,
    'https://abdokamelayed.github.io/FMIP/?p=%2Fcustom-missing',
  );
});

test('resolveRuntimeAssetBase handles /FMIP and lowercase /fmip paths cleanly', () => {
  assert.equal(resolveRuntimeAssetBase('/FMIP/stocks', '/'), '/FMIP/');
  assert.equal(resolveRuntimeAssetBase('/fmip/technical', '/'), '/fmip/');
  assert.equal(resolveRuntimeAssetBase('/FMIP', '/'), '/FMIP/');
  assert.equal(resolveRuntimeAssetBase('/technical', '/FMIP/'), '/FMIP/');
  assert.equal(resolveRuntimeAssetBase('/technical', '/'), '/');
  assert.equal(typeof apiFetchResult, 'function');
  assert.equal(typeof setStaticDeploymentForTest, 'function');
});

