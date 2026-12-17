import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyNewsSentimentAndSector,
  deduplicateAndSortNews,
  formatNewsTimestamp,
  formatPublishedDate,
  matchEgxSymbolsInText,
  matchRegionSymbolsInText,
  parseRssItems,
} from './newsParser.ts';
import { detectMarketEvents } from './eventDetection.ts';
import type { Egx0FeedPayload, NewsArticle, StockSnapshot } from '../shared/types.ts';

function makeStock(overrides: Partial<StockSnapshot>): StockSnapshot {
  return {
    symbol: 'COMI.EGX',
    code: 'COMI',
    exchange: 'EGX',
    name: 'Commercial International Bank',
    nameAr: 'البنك التجاري الدولي',
    type: 'Common Stock',
    isEgx30: true,
    isShariah: false,
    isEgx70: false,
    date: '2026-12-03',
    open: 125,
    high: 127,
    low: 124,
    close: 126,
    previousClose: 125,
    change: 1,
    changePercent: 0.8,
    change5dPercent: 2.0,
    volume: 1_000_000,
    currency: 'EGP',
    dollarVolume: 126_000_000,
    marketCap: 428_000_000_000,
    beta: 0.9,
    ema50: 120,
    ema200: 110,
    high52w: 130,
    low52w: 90,
    avgVol14d: 900_000,
    avgVol50d: 800_000,
    avgVol200d: 750_000,
    relVolume: 1.25,
    sector: 'Banks',
    industry: 'Regional Banks',
    dividendYield: 4.77,
    eps: 20.1,
    peRatio: 6.38,
    dataSource: 'Archive',
    dataQualityFlag: 'VERIFIED',
    ...overrides,
  };
}

test('NewsParser: parseRssItems extracts CDATA, decodes entities, and detects domain', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0"><channel>
    <item>
      <title><![CDATA[Talaat Moustafa Group &amp; CIB surge on EGX30]]></title>
      <link>https://news.google.com/rss/articles/123</link>
      <pubDate>Thu, 03 Dec 2026 14:40:57 GMT</pubDate>
      <source url="https://www.dailynewsegypt.com">Dailynewsegypt</source>
      <description><![CDATA[<p>Strong real estate &amp; banking inflows.</p>]]></description>
    </item>
  </channel></rss>`;

  const items = parseRssItems(xml, 'fallback.org');
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'Talaat Moustafa Group & CIB surge on EGX30');
  assert.equal(items[0].sourceDomain, 'Dailynewsegypt');
  assert.equal(formatPublishedDate(items[0].pubDate), '2026-12-03T14:40:57Z');
});

test('NewsParser: matchEgxSymbolsInText detects English, Arabic, and /stock/ links across archive stocks', () => {
  const stocks = [
    makeStock({ symbol: 'COMI.EGX', code: 'COMI', name: 'Commercial International Bank', nameAr: 'البنك التجاري الدولي' }),
    makeStock({ symbol: 'TMGH.EGX', code: 'TMGH', name: 'Talaat Moustafa Group', nameAr: 'مجموعة طلعت مصطفى' }),
    makeStock({ symbol: 'ABUK.EGX', code: 'ABUK', name: 'Abou Kir Fertilizers', nameAr: 'أبو قير للأسمدة' }),
  ];

  const syms1 = matchEgxSymbolsInText(
    'Unusual volume in Copper Commercial; طلعت مصطفى leads real estate rally',
    stocks,
    'See <a href="https://egx0.com/en/stock/COPR.EGX">Copper</a>',
  );
  assert.ok(syms1.includes('COPR.EGX'));
  assert.ok(syms1.includes('TMGH.EGX'));

  const syms2 = matchEgxSymbolsInText('ABUK.EGX dividend boosts fertilizer sector', stocks);
  assert.ok(syms2.includes('ABUK.EGX'));
});

test('NewsParser: matchRegionSymbolsInText tags US, SA, UAE, CN, HK, JP, IN, and UK equities cleanly', () => {
  assert.ok(matchRegionSymbolsInText('Nvidia Blackwell GPU demand lifts Apple shares', [], 'US').includes('NVDA.US'));
  assert.ok(matchRegionSymbolsInText('أرامكو السعودية تعلن عن توزيعات وارتفاع سهم الراجحي', [], 'SA').includes('2222.SR'));
  assert.ok(matchRegionSymbolsInText('Emaar Properties and ADNOC boost DFM turnover', [], 'UAE').includes('EMAAR.AE'));
  assert.ok(matchRegionSymbolsInText('Kweichow Moutai and CATL lead Shanghai Shenzhen gains', [], 'CN').includes('600519.SS'));
  assert.ok(matchRegionSymbolsInText('Alibaba Cloud and Tencent AI lead Hang Seng gains', [], 'HK').includes('0700.HK'));
  assert.ok(matchRegionSymbolsInText('Toyota Motor and Sony boost Tokyo Nikkei 225', [], 'JP').includes('7203.T'));
  assert.ok(matchRegionSymbolsInText('Reliance Industries and HDFC Bank drive Nifty 50 higher', [], 'IN').includes('RELIANCE.NS'));
  assert.ok(matchRegionSymbolsInText('AstraZeneca and Shell lift FTSE 100 in London', [], 'UK').includes('AZN.L'));
});

test('NewsParser: classifyNewsSentimentAndSector and deduplicateAndSortNews handle bilingual news cleanly', () => {
  const pos = classifyNewsSentimentAndSector('CIB Bank reports record profit growth and dividend');
  assert.equal(pos.sentimentLabel, 'POSITIVE');
  assert.equal(pos.relatedSector, 'Banks');

  const neg = classifyNewsSentimentAndSector('تراجع حاد وخسائر في الأسهم العقارية');
  assert.equal(neg.sentimentLabel, 'NEGATIVE');
  assert.equal(neg.relatedSector, 'Real Estate');

  const articles: NewsArticle[] = [
    {
      id: '1',
      title: 'EGX30 rallies 2% on banking flows',
      url: 'https://example.com/a',
      sourceDomain: 'example.com',
      publishedAt: '2026-12-01',
      language: 'English',
      tone: 1.5,
      sentimentLabel: 'POSITIVE',
      relatedSector: 'Banks',
      relatedSymbols: ['COMI.EGX'],
      dataSource: 'Google News',
    },
    {
      id: '2',
      title: 'EGX30 rallies 2% on banking flows!',
      url: 'https://example.com/b',
      sourceDomain: 'other.com',
      publishedAt: '2026-12-03',
      language: 'English',
      tone: 1.5,
      sentimentLabel: 'POSITIVE',
      relatedSector: 'Banks',
      relatedSymbols: ['COMI.EGX'],
      dataSource: 'Daily News Egypt',
    },
  ];
  const deduped = deduplicateAndSortNews(articles);
  assert.equal(deduped.length, 1);
});

test('NewsParser: deduplicateAndSortNews puts latest timestamps first and formatNewsTimestamp renders UTC timestamps', () => {
  const olderHighImportance: NewsArticle = {
    id: 'old-cbe',
    title: 'Central Bank of Egypt cuts interest rate in October decision',
    url: 'https://example.com/old',
    sourceDomain: 'example.com',
    publishedAt: '2026-10-29T16:00:00Z',
    language: 'English',
    tone: 0,
    sentimentLabel: 'NEUTRAL',
    relatedSector: 'Banks',
    relatedSymbols: ['COMI.EGX'],
    dataSource: 'Google News',
  };
  const freshStory: NewsArticle = {
    id: 'fresh-1',
    title: 'EGX intraday turnover accelerates in afternoon trading',
    url: 'https://example.com/fresh',
    sourceDomain: 'example.com',
    publishedAt: '2026-12-17T10:15:00Z',
    language: 'English',
    tone: 1.2,
    sentimentLabel: 'POSITIVE',
    relatedSector: 'Financial Services',
    relatedSymbols: [],
    dataSource: 'Daily News Egypt',
  };

  const sorted = deduplicateAndSortNews([olderHighImportance, freshStory]);
  assert.equal(sorted.length, 2);
  assert.equal(sorted[0].id, 'fresh-1');
  assert.equal(sorted[1].id, 'old-cbe');

  const nowMs = Date.parse('2026-12-17T10:35:00Z');
  assert.equal(formatNewsTimestamp('2026-12-17T10:15:00Z', 'en', nowMs), '20m ago · 2026-12-17 10:15 UTC');
  assert.equal(formatNewsTimestamp('2026-12-17T10:15:00Z', 'ar', nowMs), 'منذ 20 د · 2026-12-17 10:15 UTC');
  assert.equal(formatNewsTimestamp('2026-12-03', 'en', nowMs), '2026-12-03');
});

test('EventDetection: detects HIGH_DIVIDEND_YIELD and EGX0 feed watch signals', () => {
  const stocks = [
    makeStock({
      symbol: 'EAST.EGX',
      code: 'EAST',
      name: 'Eastern Company',
      dividendYield: 12.84,
      peRatio: 7.96,
      dollarVolume: 50_000_000,
    }),
  ];
  const fakeFeed: Egx0FeedPayload = {
    lastUpdated: '2026-12-03',
    sourceTitle: 'EGX Close',
    dailySummaryText: 'Summary',
    breadth: {
      tradedStocks: 230,
      advancers: 60,
      decliners: 146,
      unchanged: 24,
      pctAbove50d: 19,
      pctAbove200d: 42,
      totalTurnoverEGPText: 'EGP 7.73B',
    },
    indices: [],
    sectors: [],
    topGainers: [],
    topLosers: [],
    mostTradedByValue: [],
    fxAndGold: {
      usdEgp: 54.71,
      eurEgp: 60.05,
      goldOunceUsd: 3567.99,
      gold24kEgp: 6276,
      gold21kEgp: 5491,
      gold18kEgp: 4707,
    },
    stocksToWatch: [
      {
        title: 'Unusual volume in COPR.EGX',
        snippet: 'Copper Commercial unusual volume',
        publishedAt: '2026-12-03',
        symbols: ['COPR.EGX'],
      },
    ],
    status: 'LIVE',
  };

  const detected = detectMarketEvents(stocks, fakeFeed);
  assert.ok(detected.some((e) => e.eventType === 'HIGH_DIVIDEND_YIELD' && e.symbol === 'EAST.EGX'));
  assert.ok(detected.some((e) => e.id === 'egx0-watch-COPR.EGX'));
});
