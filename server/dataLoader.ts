import fs from 'node:fs';
import path from 'node:path';
import type {
  DividendEvent,
  MacroIndicator,
  NormalizedBar,
  SectorSummary,
  StockSnapshot,
} from '../src/shared/types.ts';

export function parseCsvRecords(raw: string): Record<string, string>[] {
  const table: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '"') {
      if (inQuotes && raw[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      row.push(cell.trim());
      cell = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && raw[i + 1] === '\n') i++;
      row.push(cell.trim());
      cell = '';
      if (row.some((c) => c.length > 0)) table.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c.length > 0)) table.push(row);
  }
  if (table.length === 0) return [];

  const headers = table[0].map((h) => h.replace(/^\uFEFF/, ''));
  const rows: Record<string, string>[] = [];

  for (let i = 1; i < table.length; i++) {
    const cols = table[i];
    if (cols.length === 0) continue;
    const obj: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = cols[j] ?? '';
    }
    rows.push(obj);
  }
  return rows;
}

function numOrNull(v: string | undefined): number | null {
  if (!v || v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function numOrZero(v: string | undefined): number {
  return numOrNull(v) ?? 0;
}

function boolFlag(v: string | undefined): boolean {
  return String(v).toLowerCase() === 'true';
}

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

function parseBars(fileName: string, source: string): NormalizedBar[] {
  const rows = parseCsvRecords(readAsset(fileName));
  return rows
    .map((r) => {
      const date = r.date ?? '';
      const close = numOrZero(r.close);
      const open = numOrNull(r.open) ?? close;
      const high = numOrNull(r.high) ?? Math.max(open, close);
      const low = numOrNull(r.low) ?? Math.min(open, close);
      return {
        date,
        timestamp: Date.parse(date) || 0,
        open,
        high,
        low,
        close,
        adjustedClose: numOrNull(r.adjusted_close) ?? close,
        volume: numOrZero(r.volume),
        source,
      };
    })
    .filter((b) => b.date.length >= 8 && b.close > 0)
    .sort((a, b) => a.timestamp - b.timestamp);
}

export function loadLocalArchive(): LocalArchiveStore {
  const stockRows = parseCsvRecords(readAsset('EGX_latest_74e9199d.csv'));
  const stocks: StockSnapshot[] = stockRows
    .map((r): StockSnapshot => {
      const close = numOrZero(r.close);
      return {
        symbol: r.symbol ?? '',
        code: r.code ?? '',
        exchange: r.exchange ?? 'EGX',
        name: r.name ?? r.symbol ?? '',
        nameAr: r.nameAr ?? '',
        type: r.type ?? 'Common Stock',
        isEgx30: boolFlag(r.isEgx30),
        isShariah: boolFlag(r.isShariah),
        isEgx70: boolFlag(r.isEgx70),
        date: r.date ?? '2026-12-02',
        open: numOrNull(r.open) ?? close,
        high: numOrNull(r.high) ?? close,
        low: numOrNull(r.low) ?? close,
        close,
        previousClose: numOrNull(r.previousClose) ?? close,
        change: numOrZero(r.change),
        changePercent: numOrZero(r.changePercent),
        change5dPercent: numOrZero(r.change5dPercent),
        volume: numOrZero(r.volume),
        currency: r.currency || 'EGP',
        dollarVolume: numOrZero(r.dollarVolume),
        marketCap: numOrZero(r.marketCap),
        beta: numOrNull(r.beta),
        ema50: numOrNull(r.ema50),
        ema200: numOrNull(r.ema200),
        high52w: numOrNull(r.high52w),
        low52w: numOrNull(r.low52w),
        avgVol14d: numOrNull(r.avgVol14d),
        avgVol50d: numOrNull(r.avgVol50d),
        avgVol200d: numOrNull(r.avgVol200d),
        relVolume: numOrNull(r.relVolume),
        sector: r.sector || 'Other',
        industry: r.industry || 'Other',
        dividendYield: numOrNull(r.dividendYield),
        eps: numOrNull(r.eps),
        peRatio: numOrNull(r.peRatio),
        dataSource: 'EGX_latest Archive (DataCedar/EGX0)',
        dataQualityFlag:
          numOrNull(r.peRatio) !== null || numOrNull(r.beta) !== null ? 'VERIFIED' : 'PARTIAL',
      };
    })
    .filter((s) => s.symbol.length > 0 && s.close > 0);

  const stockMap = new Map<string, StockSnapshot>();
  for (const s of stocks) stockMap.set(s.symbol, s);

  const sectorRows = parseCsvRecords(readAsset('EGX_Sectors_latest_150161dd.csv'));
  const sectors: SectorSummary[] = sectorRows.map((r) => ({
    sector: r.sector ?? 'Other',
    leaderSymbol: r.leaderSymbol ?? '',
    stockCount: numOrZero(r.stockCount),
    totalTurnoverEGP: numOrZero(r.totalTurnoverEGP),
    weightedChange1dPct: numOrZero(r.weightedChange1dPct),
    weightedChange5dPct: numOrZero(r.weightedChange5dPct),
    advancers: numOrZero(r.advancers),
    decliners: numOrZero(r.decliners),
  }));

  const divRows = parseCsvRecords(readAsset('EGX_calendar_dividends_3e2c4125.csv'));
  const dividends: DividendEvent[] = divRows.map((r) => ({
    code: r.code ?? '',
    symbol: r.symbol ?? '',
    name: r.name ?? '',
    nameAr: r.nameAr ?? '',
    sector: r.sector ?? 'Other',
    exDate: r.exDate ?? '',
    dividend: numOrZero(r.dividend),
    currency: r.currency || 'EGP',
    paymentDate: r.paymentDate ?? '',
    closePrice: numOrNull(r.closePrice),
    priceCurrency: r.priceCurrency || 'EGP',
    yieldPct: numOrNull(r.yieldPct),
  }));

  const comiDivRows = parseCsvRecords(readAsset('COMI.EGX_dividends_6846caf4.csv'));
  const comiDividends: DividendEvent[] = comiDivRows.map((r) => ({
    code: 'COMI',
    symbol: 'COMI.EGX',
    name: 'Commercial International Bank (Egypt)',
    nameAr: 'البنك التجاري الدولي (مصر)',
    sector: 'Banks',
    exDate: r.date ?? '',
    dividend: numOrZero(r.unadjustedValue || r.value),
    currency: r.currency || 'EGP',
    paymentDate: r.paymentDate ?? '',
    closePrice: stockMap.get('COMI.EGX')?.close ?? null,
    priceCurrency: 'EGP',
    yieldPct: null,
  }));

  const macroRows = parseCsvRecords(readAsset('Egypt_Macro_CBE_FX_latest_ec610594.csv'));
  const macroArMap: Record<string, string> = {
    'CBE Overnight Deposit': 'سعر الإيداع لليلة واحدة (المركزي المصري)',
    'CBE Overnight Lending': 'سعر الإقراض لليلة واحدة (المركزي المصري)',
    'USD / EGP': 'الدولار الأمريكي / الجنيه المصري',
    'EUR / EGP': 'اليورو / الجنيه المصري',
    'GBP / EGP': 'الجنيه الإسترليني / الجنيه المصري',
    'SAR / EGP': 'الريال السعودي / الجنيه المصري',
    'AED / EGP': 'الدرهم الإماراتي / الجنيه المصري',
    'Egypt Gold 24K / Gram': 'سعر الذهب عيار 24 / جرام',
    'Egypt Gold 21K / Gram': 'سعر الذهب عيار 21 / جرام',
  };
  const macroCbeFx: MacroIndicator[] = macroRows.map((r) => {
    const ind = r.indicator ?? '';
    const unit = r.unit ?? '';
    let category: MacroIndicator['category'] = 'FX';
    if (ind.includes('CBE')) category = 'POLICY_RATE';
    else if (ind.includes('Gold')) category = 'COMMODITY';
    return {
      id: ind.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
      name: ind,
      nameAr: macroArMap[ind] ?? ind,
      category,
      value: numOrZero(r.value),
      unit,
      date: '2026-12-02',
      source: 'CBE / Egypt Macro Archive',
    };
  });

  const barsByKey = new Map<string, NormalizedBar[]>();
  barsByKey.set('COMI.EGX:1d', parseBars('COMI.EGX_1d_5a846e9e.csv', 'Archive Daily (COMI.EGX)'));
  barsByKey.set('EGX30.INDX:1d', parseBars('EGX30.INDX_1d_8acce9bd.csv', 'Archive Daily (EGX30.INDX)'));
  barsByKey.set('EGX30.INDX:1w', parseBars('EGX30.INDX_1w_7b01c226.csv', 'Archive Weekly (EGX30.INDX)'));
  barsByKey.set('EGX30.INDX:1m', parseBars('EGX30.INDX_1m_08c1067f.csv', 'Archive Monthly (EGX30.INDX)'));
  barsByKey.set('SHARIAH.INDX:1m', parseBars('SHARIAH.INDX_1m_1e6094ec.csv', 'Archive Monthly (SHARIAH.INDX)'));
  barsByKey.set('USDEGP.FOREX:1m', parseBars('USDEGP.FOREX_1m_213e2bbf.csv', 'Archive Monthly (USDEGP.FOREX)'));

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
