import fs from 'node:fs';
import path from 'node:path';
import type {
  DividendEvent,
  MacroIndicator,
  NormalizedBar,
  SectorSummary,
  StockSnapshot,
} from '../src/shared/types.ts';
import {
  parseBarsFromCsv,
  parseComiDividendsFromCsv,
  parseCsvRecords,
  parseDividendsFromCsv,
  parseMacroCbeFxFromCsv,
  parseSectorsFromCsv,
  parseStocksFromCsv,
} from '../src/utils/csvMarketParser.ts';

export { parseCsvRecords };

export interface LocalArchiveStore {
  stocks: StockSnapshot[];
  stockMap: Map<string, StockSnapshot>;
  sectors: SectorSummary[];
  dividends: DividendEvent[];
  comiDividends: DividendEvent[];
  macroCbeFx: MacroIndicator[];
  barsByKey: Map<string, NormalizedBar[]>;
  loadedAt: string;
}

function readAsset(fileName: string): string {
  const baseDir = path.resolve(process.cwd(), 'public', 'assets', 'aistudio');
  const target = path.resolve(baseDir, fileName);
  if (!target.startsWith(baseDir + path.sep)) {
    throw new Error(`Invalid archive path: ${fileName}`);
  }
  return fs.readFileSync(target, 'utf-8');
}

export function loadLocalArchive(): LocalArchiveStore {
  const stocks = parseStocksFromCsv(readAsset('EGX_latest_74e9199d.csv'));
  const stockMap = new Map<string, StockSnapshot>();
  for (const s of stocks) stockMap.set(s.symbol, s);

  const sectors = parseSectorsFromCsv(readAsset('EGX_Sectors_latest_150161dd.csv'));
  const dividends = parseDividendsFromCsv(readAsset('EGX_calendar_dividends_3e2c4125.csv'));
  const comiDividends = parseComiDividendsFromCsv(
    readAsset('COMI.EGX_dividends_6846caf4.csv'),
    stockMap.get('COMI.EGX')?.close ?? null,
  );
  const macroCbeFx = parseMacroCbeFxFromCsv(readAsset('Egypt_Macro_CBE_FX_latest_ec610594.csv'));

  const barsByKey = new Map<string, NormalizedBar[]>();
  barsByKey.set('COMI.EGX:1d', parseBarsFromCsv(readAsset('COMI.EGX_1d_5a846e9e.csv'), 'Archive Daily (COMI.EGX)'));
  barsByKey.set('EGX30.INDX:1d', parseBarsFromCsv(readAsset('EGX30.INDX_1d_8acce9bd.csv'), 'Archive Daily (EGX30.INDX)'));
  barsByKey.set('EGX30.INDX:1w', parseBarsFromCsv(readAsset('EGX30.INDX_1w_7b01c226.csv'), 'Archive Weekly (EGX30.INDX)'));
  barsByKey.set('EGX30.INDX:1m', parseBarsFromCsv(readAsset('EGX30.INDX_1m_08c1067f.csv'), 'Archive Monthly (EGX30.INDX)'));
  barsByKey.set('SHARIAH.INDX:1m', parseBarsFromCsv(readAsset('SHARIAH.INDX_1m_1e6094ec.csv'), 'Archive Monthly (SHARIAH.INDX)'));
  barsByKey.set('USDEGP.FOREX:1m', parseBarsFromCsv(readAsset('USDEGP.FOREX_1m_213e2bbf.csv'), 'Archive Monthly (USDEGP.FOREX)'));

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
