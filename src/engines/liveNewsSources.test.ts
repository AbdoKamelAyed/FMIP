import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EGYPT_WORLDBANK_INDICATORS,
  filterAndSortRegionalNews,
  parseRss2JsonItems,
  parseWorldBankIndicatorPayload,
  REGIONAL_UNIVERSAL_RSS_FEEDS,
} from './liveNewsSources.ts';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';

test('REGIONAL_UNIVERSAL_RSS_FEEDS provides live RSS coverage for all 9 market regions', () => {
  const regions = ['EGX', 'US', 'SA', 'UAE', 'CN', 'HK', 'JP', 'IN', 'UK'] as const;
  let totalSpecs = 0;
  for (const r of regions) {
    const list = REGIONAL_UNIVERSAL_RSS_FEEDS[r];
    assert.ok(Array.isArray(list) && list.length >= 4, `Expected >= 4 feeds for ${r}`);
    totalSpecs += list.length;
    for (const spec of list) {
      assert.ok(spec.url.startsWith('https://'), `Expected https feed URL for ${spec.label}`);
      assert.ok(spec.label.length > 2);
    }
  }
  assert.ok(totalSpecs >= 30, `Expected >= 30 configured RSS feed definitions across markets, got ${totalSpecs}`);
});

test('parseRss2JsonItems maps rss2json payload into typed NewsArticle entries with symbols and sentiment', () => {
  const egxSpec = REGIONAL_UNIVERSAL_RSS_FEEDS.EGX[0];
  const stocks = INTERNATIONAL_MARKETS.EGX.stocks;
  const articles = parseRss2JsonItems(
    {
      status: 'ok',
      items: [
        {
          title: 'Commercial International Bank (CIB Egypt) posts record quarterly profit growth',
          link: 'https://www.dailynewsegypt.com/2026/12/06/cib-record-profit/',
          pubDate: '2026-12-06 09:30:00',
          description: '<p>CIB Egypt COMI.EGX surges on strong banking net interest margin expansion.</p>',
        },
        {
          title: 'Central Bank of Egypt maintains tight liquidity stance',
          link: 'https://www.dailynewsegypt.com/2026/12/06/cbe-liquidity/',
          pubDate: '2026-12-06 08:15:00',
          description: 'Monetary policy review.',
        },
      ],
    },
    egxSpec,
    'EGX',
    stocks,
  );

  assert.equal(articles.length, 2);
  assert.equal(articles[0].sourceDomain, 'dailynewsegypt.com');
  assert.equal(articles[0].sentimentLabel, 'POSITIVE');
  assert.equal(articles[0].relatedSector, 'Banks');
  assert.ok(articles[0].relatedSymbols.includes('COMI.EGX'));
  assert.equal(articles[0].publishedAt, '2026-12-06T09:30:00Z');
});

test('filterAndSortRegionalNews respects custom topic queries and deduplicates identical titles', () => {
  const usSpec = REGIONAL_UNIVERSAL_RSS_FEEDS.US[0];
  const sample = parseRss2JsonItems(
    {
      status: 'ok',
      items: [
        {
          title: 'Federal Reserve signals rate stability ahead of FOMC meeting',
          link: 'https://www.sec.gov/news/1',
          pubDate: '2026-12-06 10:00:00',
          description: 'Jerome Powell remarks.',
        },
        {
          title: 'Nvidia launches next-gen AI architecture',
          link: 'https://www.nasdaq.com/news/2',
          pubDate: '2026-12-06 09:00:00',
          description: 'NVDA chip demand.',
        },
        {
          title: 'Nvidia launches next-gen AI architecture',
          link: 'https://www.nasdaq.com/news/2-dup',
          pubDate: '2026-12-06 09:05:00',
          description: 'Duplicate story.',
        },
      ],
    },
    usSpec,
    'US',
    INTERNATIONAL_MARKETS.US.stocks,
  );

  const nvidiaFiltered = filterAndSortRegionalNews(sample, 'Nvidia NVDA', false, 50);
  assert.equal(nvidiaFiltered.length, 1);
  assert.ok(nvidiaFiltered[0].title.includes('Nvidia'));

  const defaultFiltered = filterAndSortRegionalNews(sample, 'Wall Street', true, 50);
  assert.equal(defaultFiltered.length, 2);
});

test('parseWorldBankIndicatorPayload parses real World Bank JSON array and scales reserves to USD billions', () => {
  const reservesMeta = EGYPT_WORLDBANK_INDICATORS.find((m) => m.wbCode === 'FI.RES.TOTL.CD')!;
  const indicator = parseWorldBankIndicatorPayload(
    [
      { page: 1, pages: 1 },
      [
        { date: '2024', value: 46120000000 },
        { date: '2023', value: 35220000000 },
        { date: '2025', value: null },
      ],
    ],
    reservesMeta,
  );

  assert.ok(indicator);
  assert.equal(indicator.value, 46.12);
  assert.equal(indicator.previousValue, 35.22);
  assert.equal(indicator.date, '2024-12-31');
  assert.equal(indicator.history?.length, 2);
});
