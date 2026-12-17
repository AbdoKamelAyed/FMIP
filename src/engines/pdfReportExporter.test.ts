import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExecutivePdfPageFragmentsHtml,
  buildGenericPdfPageFragmentsHtml,
  paginateReportRows,
} from './pdfReportExporter.ts';
import type { DailySessionReportPayload } from '../shared/types.ts';

function makeMockStocks(count: number): DailySessionReportPayload['allStocks'] {
  return Array.from({ length: count }, (_, idx) => ({
    symbol: `STK${idx + 1}.EGX`,
    code: `STK${idx + 1}`,
    name: `Mock Equity ${idx + 1}`,
    sector: idx % 2 === 0 ? 'Banks' : 'Real Estate',
    close: 25 + idx,
    changePercent: idx % 3 === 0 ? -1.4 : 2.1,
    change5dPercent: 3.4,
    dollarVolume: 12_000_000 + idx * 1000,
    currency: 'EGP',
    peRatio: 8.5,
  }));
}

const SAMPLE_REPORT: DailySessionReportPayload = {
  region: 'EGX',
  exchangeName: 'Egyptian Exchange (EGX)',
  currencyCode: 'EGP',
  benchmarkSymbol: 'EGX30.INDX',
  benchmarkName: 'EGX 30',
  benchmarkClose: 31450.25,
  benchmarkChangePct: 1.25,
  isAfterClose: true,
  closingStatusLabelEn: 'Post-Market Closing Verified',
  closingStatusLabelAr: 'تقرير ما بعد الإغلاق المعتمد',
  schedule: {
    cairoNowIso: '2026-12-09T15:00:00Z',
    cairoDisplayTime: '15:00',
    cairoDayName: 'Wednesday',
    phase: 'CLOSED',
    isTradingDay: true,
    nextSessionDate: '2026-12-10',
    nextSessionDayName: 'Thursday',
    preOpenTimeCairo: '09:30',
    marketOpenTimeCairo: '10:00',
    marketCloseTimeCairo: '14:30',
    minutesUntilNextOpen: 1140,
  },
  phaseWindows: [],
  sessionProgressPct: 100,
  conclusion: {
    date: '2026-12-09',
    regime: 'RISK_ON_RALLY',
    regimeLabelEn: 'Broad Risk-On Expansion',
    regimeLabelAr: 'زخم صعودي واسع النطاق',
    headlineEn: 'EGX 30 rose +1.25% on strong banking turnover.',
    headlineAr: 'ارتفع مؤشر EGX 30 بنسبة +1.25% بدعم سيولة البنوك.',
    conclusionPointsEn: ['Point 1', 'Point 2 <script>alert(1)</script>'],
    conclusionPointsAr: ['النقطة الأولى', 'النقطة الثانية'],
    topSectorName: 'Banks',
    topSectorPct: 2.1,
    laggingSectorName: 'Utilities',
    laggingSectorPct: -0.5,
    breadthAdvancers: 120,
    breadthDecliners: 45,
    breadthRatioPct: 73,
    turnoverText: '4.5B EGP',
    usdEgp: 54.07,
    gold21kEgp: 4120,
  },
  sessionReports: [],
  sectors: [
    {
      sector: 'Banks',
      stockCount: 12,
      weightedChange1dPct: 1.85,
      weightedChange5dPct: 3.2,
      advancers: 10,
      decliners: 2,
      totalTurnoverEGP: 1_500_000_000,
      leaderSymbol: 'COMI.EGX',
    },
  ],
  topGainers: makeMockStocks(3),
  topLosers: makeMockStocks(3),
  allStocks: makeMockStocks(52),
  commodities: [
    {
      id: 'gold-spot',
      symbol: 'XAU/USD',
      name: 'Gold Spot',
      nameAr: 'الذهب الفوري',
      category: 'PRECIOUS_METALS',
      priceUsd: 2690,
      change24hPct: 0.9,
      unit: 'oz',
    },
  ],
  marketNews: [
    {
      id: 'n1',
      title: 'Market ends higher on bank flows',
      titleAr: 'السوق يغلق على ارتفاع بدعم البنوك',
      source: 'reuters.com',
      sector: 'Banks',
      sentiment: 'POSITIVE',
      publishedAt: '2026-12-09T14:45:00Z',
      url: 'https://reuters.com/example',
    },
  ],
  shariahCompliantCount: 28,
  totalUniverseCount: 52,
};

test('paginateReportRows splits rows cleanly with bounded page sizes', () => {
  const chunks = paginateReportRows([1, 2, 3, 4, 5], 2);
  assert.deepEqual(chunks, [[1, 2], [3, 4], [5]]);
  assert.deepEqual(paginateReportRows([], 10), []);
});

test('buildExecutivePdfPageFragmentsHtml paginates 52 stocks cleanly into EN LTR & AR RTL A4 pages without raw hex/oklch leaks or XSS', () => {
  const enBundle = buildExecutivePdfPageFragmentsHtml(SAMPLE_REPORT, {
    lang: 'en',
    currency: 'USD',
    usdEgp: 54.07,
  });

  assert.equal(enBundle.dir, 'ltr');
  assert.equal(enBundle.filename, 'egx_closing_report_en_2026-12-09.pdf');
  // Page 1 (Cover) + Page 2 (Sectors/Movers) + Pages 3-5 (52 stocks / 24 per page = 3 pages) + Page 6 (News) = 6 pages
  assert.equal(enBundle.pagesHtml.length, 6);
  assert.ok(enBundle.pagesHtml[0].includes('FMIP TERMINAL'));
  assert.ok(enBundle.pagesHtml[0].includes('Page 1 of 6'));
  assert.ok(!enBundle.pagesHtml[0].includes('<script>alert(1)</script>'));
  assert.ok(!enBundle.pagesHtml.some((html) => html.includes('oklch(')));
  assert.ok(enBundle.pagesHtml[2].includes('STK1.EGX'));
  assert.ok(enBundle.pagesHtml[4].includes('STK52.EGX'));

  const arBundle = buildExecutivePdfPageFragmentsHtml(SAMPLE_REPORT, {
    lang: 'ar',
    currency: 'EGP',
    usdEgp: 54.07,
  });

  assert.equal(arBundle.dir, 'rtl');
  assert.equal(arBundle.filename, 'egx_closing_report_ar_2026-12-09.pdf');
  assert.equal(arBundle.pagesHtml.length, 6);
  assert.ok(arBundle.pagesHtml[0].includes('dir="rtl"'));
  assert.ok(arBundle.pagesHtml[0].includes('Tajawal'));
  assert.ok(arBundle.pagesHtml[0].includes('صفحة 1 من 6'));
});

test('buildGenericPdfPageFragmentsHtml produces multi-page PDF bundle for custom tables', () => {
  const rows = Array.from({ length: 30 }, (_, i) => ({ Market: `M${i}`, ReturnPct: 1.5 + i }));
  const generic = buildGenericPdfPageFragmentsHtml({
    title: 'Global 9 Markets Digest',
    summary: 'Cross-market summary.',
    region: 'US',
    reportType: 'GLOBAL_9_DIGEST',
    lang: 'en',
    rows,
  });
  assert.equal(generic.pagesHtml.length, 2);
  assert.ok(generic.filename.endsWith('.pdf'));
  assert.ok(generic.pagesHtml[0].includes('Global 9 Markets Digest'));
});
