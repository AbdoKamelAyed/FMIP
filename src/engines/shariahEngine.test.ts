import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDividendPurification,
  deriveShariahInputsFromStock,
  evaluateAaoifiStandard21,
  screenUniverseAaoifi,
} from './shariahEngine.ts';
import type { StockSnapshot } from '../shared/types.ts';

function makeStock(overrides: Partial<StockSnapshot>): StockSnapshot {
  return {
    symbol: 'TEST.EGX',
    code: 'TEST',
    exchange: 'EGX',
    name: 'Test Industrial Co',
    nameAr: 'شركة اختبار صناعية',
    type: 'Common Stock',
    isEgx30: true,
    isShariah: false,
    isEgx70: false,
    date: '2026-12-06',
    open: 100,
    high: 102,
    low: 99,
    close: 100,
    previousClose: 99,
    change: 1,
    changePercent: 1.01,
    change5dPercent: 2.5,
    volume: 1_000_000,
    currency: 'EGP',
    dollarVolume: 100_000_000,
    marketCap: 20_000_000_000,
    beta: 1,
    ema50: 95,
    ema200: 90,
    high52w: 110,
    low52w: 75,
    avgVol14d: 800_000,
    avgVol50d: 750_000,
    avgVol200d: 700_000,
    relVolume: 1.33,
    sector: 'Industrials',
    industry: 'Electrical Equipment',
    dividendYield: 4.0,
    eps: 12,
    peRatio: 8.33,
    dataSource: 'TEST',
    dataQualityFlag: 'VERIFIED',
    ...overrides,
  };
}

test('AAOIFI No. 21: Certified Islamic bank passes qualitative and quantitative screens', () => {
  const adib = makeStock({
    symbol: 'ADIB.EGX',
    code: 'ADIB',
    name: 'Abu Dhabi Islamic Bank Egypt',
    sector: 'Banks',
    industry: 'Islamic Banking',
    isShariah: true,
  });
  const res = evaluateAaoifiStandard21(deriveShariahInputsFromStock(adib));
  assert.equal(res.status, 'COMPLIANT');
  assert.equal(res.qualitativePassed, true);
  assert.equal(res.quantitativePassed, true);
  assert.equal(res.isIslamicEntity, true);
});

test('AAOIFI No. 21: Conventional bank and tobacco/liquor stocks fail qualitative screen', () => {
  const comi = makeStock({
    symbol: 'COMI.EGX',
    code: 'COMI',
    name: 'Commercial International Bank',
    sector: 'Banks',
    industry: 'Regional Banks',
  });
  const east = makeStock({
    symbol: 'EAST.EGX',
    code: 'EAST',
    name: 'Eastern Company',
    sector: 'Consumer Staples',
    industry: 'Tobacco',
  });
  const moutai = makeStock({
    symbol: '600519.SS',
    code: '600519',
    name: 'Kweichow Moutai Co Ltd',
    sector: 'Consumer Staples',
    industry: 'Distillers & Vintners',
    currency: 'CNY',
  });

  const [rComi, rEast, rMoutai] = screenUniverseAaoifi([comi, east, moutai]);
  assert.equal(rComi.status, 'NON_COMPLIANT');
  assert.equal(rComi.qualitativePassed, false);
  assert.equal(rEast.status, 'NON_COMPLIANT');
  assert.equal(rEast.qualitativePassed, false);
  assert.equal(rMoutai.status, 'NON_COMPLIANT');
  assert.equal(rMoutai.qualitativePassed, false);
});

test('AAOIFI No. 21: Debt >= 30%, Cash >= 30%, or Illiquid < 33% triggers quantitative fail', () => {
  const highDebt = evaluateAaoifiStandard21({
    symbol: 'DEBT.US',
    code: 'DEBT',
    name: 'Leveraged Tech Corp',
    nameAr: '',
    sector: 'Technology',
    industry: 'Software',
    currency: 'USD',
    close: 50,
    marketCap: 10_000_000_000,
    dividendYield: 2,
    interestBearingDebtPct: 34.5,
    interestDepositsCashPct: 5,
    impermissibleRevenuePct: 1,
    illiquidAssetsPct: 60,
    dataBasis: 'MANUAL_OVERRIDE',
  });
  assert.equal(highDebt.qualitativePassed, true);
  assert.equal(highDebt.quantitativePassed, false);
  assert.equal(highDebt.status, 'NON_COMPLIANT');

  const highCash = evaluateAaoifiStandard21({
    symbol: 'CASH.US',
    code: 'CASH',
    name: 'Cash Pile Holdings',
    nameAr: '',
    sector: 'Technology',
    industry: 'Software',
    currency: 'USD',
    close: 50,
    marketCap: 10_000_000_000,
    dividendYield: 2,
    interestBearingDebtPct: 4,
    interestDepositsCashPct: 32.1,
    impermissibleRevenuePct: 1,
    illiquidAssetsPct: 60,
    dataBasis: 'MANUAL_OVERRIDE',
  });
  assert.equal(highCash.quantitativePassed, false);
  assert.equal(highCash.status, 'NON_COMPLIANT');

  const compliantPass = evaluateAaoifiStandard21(
    deriveShariahInputsFromStock(
      makeStock({
        symbol: 'AAPL.US',
        code: 'AAPL',
        name: 'Apple Inc',
        sector: 'Technology',
        industry: 'Consumer Electronics',
        currency: 'USD',
      }),
    ),
  );
  assert.equal(compliantPass.status, 'COMPLIANT');
  assert.equal(compliantPass.dataBasis, 'AUDITED_FILING');
});

test('AAOIFI No. 21: Dividend purification computes exact charity purge amount', () => {
  const purge = computeDividendPurification({
    sharesHeld: 1000,
    dividendPerShare: 5.0,
    impermissibleRevenuePct: 1.8,
  });
  assert.equal(purge.grossDividend, 5000);
  assert.equal(purge.purificationAmount, 90);
  assert.equal(purge.netHalalDividend, 4910);
});
