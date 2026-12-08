import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStandaloneClosingReportHtml } from './closingReportExporter.ts';
import type { DailySessionReportPayload } from '../shared/types.ts';

const MOCK_REPORT: DailySessionReportPayload = {
  region: 'EGX',
  exchangeName: 'Egyptian Exchange (EGX)',
  currencyCode: 'EGP',
  benchmarkSymbol: 'EGX30.INDX',
  benchmarkName: 'EGX 30',
  benchmarkClose: 31450.25,
  benchmarkChangePct: 1.15,
  isAfterClose: true,
  closingStatusLabelEn: 'Post-Market Closing Verified (Market Closed)',
  closingStatusLabelAr: 'تقرير ما بعد الإغلاق المعتمد (السوق مغلق)',
  schedule: {
    cairoNowIso: '2026-12-07T15:00:00Z',
    cairoDisplayTime: '15:00',
    cairoDayName: 'Monday',
    phase: 'CLOSED',
    isTradingDay: true,
    nextSessionDate: '2026-12-08',
    nextSessionDayName: 'Tuesday',
    preOpenTimeCairo: '09:30',
    marketOpenTimeCairo: '10:00',
    marketCloseTimeCairo: '14:30',
    minutesUntilNextOpen: 1140,
  },
  phaseWindows: [],
  sessionProgressPct: 100,
  conclusion: {
    date: '2026-12-07',
    regime: 'RISK_ON_RALLY',
    regimeLabelEn: 'Broad Risk-On Expansion',
    regimeLabelAr: 'زخم صعودي واسع النطاق',
    headlineEn: 'EGX 30 closed higher at 31,450.25 (+1.15%).',
    headlineAr: 'أغلق مؤشر EGX 30 مرتفعاً عند 31,450.25 (+1.15%).',
    conclusionPointsEn: ['Banks led liquidity.', 'Gold remained firm.'],
    conclusionPointsAr: ['قادت البنوك سيولة الجلسة.', 'استقرت أسعار الذهب.'],
    topSectorName: 'Banks',
    topSectorPct: 1.8,
    laggingSectorName: 'Utilities',
    laggingSectorPct: -0.4,
    breadthAdvancers: 140,
    breadthDecliners: 55,
    breadthRatioPct: 72,
    turnoverText: '4.85B EGP',
    usdEgp: 54.07,
    gold21kEgp: 4090,
  },
  sessionReports: [],
  allStocks: [
    {
      symbol: 'COMI.EGX',
      code: 'COMI',
      name: 'Commercial International Bank',
      sector: 'Banks',
      close: 84.5,
      changePercent: 1.9,
      change5dPercent: 3.1,
      dollarVolume: 420_000_000,
      currency: 'EGP',
      peRatio: 7.4,
    },
  ],
  commodities: [
    {
      id: 'gold-spot',
      symbol: 'XAU/USD',
      name: 'Gold Spot',
      nameAr: 'الذهب الفوري (أوقية)',
      category: 'PRECIOUS_METALS',
      priceUsd: 2685.4,
      change24hPct: 0.68,
      unit: 'oz',
    },
    {
      id: 'brent-crude',
      symbol: 'BZ=F',
      name: 'Brent Crude Oil',
      nameAr: 'خام برنت القياسي',
      category: 'ENERGY_OILS',
      priceUsd: 72.6,
      change24hPct: 1.15,
      unit: 'bbl',
    },
  ],
  marketNews: [
    {
      id: 'n1',
      title: 'Egypt central bank maintains reserve stability <script>alert(1)</script>',
      source: 'egypttoday.com',
      sector: 'Macro',
      sentiment: 'POSITIVE',
      publishedAt: '2026-12-07T14:40:00Z',
      url: 'https://egypttoday.com/example',
    },
    {
      id: 'n2',
      title: 'Bad link test',
      source: 'test.com',
      sector: 'Macro',
      sentiment: 'NEUTRAL',
      publishedAt: '2026-12-07T14:40:00Z',
      url: 'javascript:alert(1)',
    },
  ],
  shariahCompliantCount: 33,
  totalUniverseCount: 220,
};

test('buildStandaloneClosingReportHtml generates separate EN LTR and AR RTL Tajawal reports safely', () => {
  const enHtml = buildStandaloneClosingReportHtml(MOCK_REPORT, {
    lang: 'en',
    currency: 'SAR',
    usdEgp: 54.07,
  });
  assert.ok(enHtml.includes('<html lang="en" dir="ltr">'));
  assert.ok(enHtml.includes('Tajawal'));
  assert.ok(enHtml.includes('COMI.EGX'));
  assert.ok(enHtml.includes('Gold Spot'));
  assert.ok(enHtml.includes('Brent Crude Oil'));
  assert.ok(!enHtml.includes('<script>alert(1)</script>'));
  assert.ok(!enHtml.includes('javascript:alert(1)'));

  const arHtml = buildStandaloneClosingReportHtml(MOCK_REPORT, {
    lang: 'ar',
    currency: 'EGP',
    usdEgp: 54.07,
  });
  assert.ok(arHtml.includes('<html lang="ar" dir="rtl">'));
  assert.ok(arHtml.includes('تقرير ما بعد الإغلاق المعتمد'));
  assert.ok(arHtml.includes('الذهب الفوري'));
  assert.ok(arHtml.includes('خام برنت القياسي'));
  assert.ok(arHtml.includes('طباعة / حفظ بصيغة PDF'));
});
