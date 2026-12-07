import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNewsTimestampMs, sortAndFilterNewsArticles } from './newsFilterSort.ts';
import type { NewsArticle } from '../shared/types.ts';

const NOW = Date.UTC(2026, 11, 7, 12, 0, 0);

const SAMPLE_NEWS: NewsArticle[] = [
  {
    id: 'n1',
    title: 'Central Bank holds rates steady amid easing core inflation',
    url: 'https://example.com/1',
    sourceDomain: 'cbe.org.eg',
    sourceCategory: 'government',
    publishedAt: new Date(NOW - 20 * 60_000).toISOString(),
    language: 'en',
    tone: 1.5,
    sentimentLabel: 'POSITIVE',
    relatedSector: 'Banking & Macro',
    relatedSymbols: ['COMI.EGX'],
    dataSource: 'CBE Feed',
  },
  {
    id: 'n2',
    title: 'Tech shares slide after hawkish treasury auction',
    url: 'https://example.com/2',
    sourceDomain: 'reuters.com',
    sourceCategory: 'global',
    publishedAt: new Date(NOW - 3 * 3_600_000).toISOString(),
    language: 'en',
    tone: -3.2,
    sentimentLabel: 'NEGATIVE',
    relatedSector: 'Technology',
    relatedSymbols: ['AAPL.US', 'NVDA.US'],
    dataSource: 'Reuters',
  },
  {
    id: 'n3',
    title: 'Al Rajhi and Aramco expand energy sukuk allocation',
    url: 'https://example.com/3',
    sourceDomain: 'argaam.com',
    sourceCategory: 'local',
    publishedAt: new Date(NOW - 48 * 3_600_000).toISOString(),
    language: 'en',
    tone: 4.1,
    sentimentLabel: 'POSITIVE',
    relatedSector: 'Energy',
    relatedSymbols: ['2222.SR', '1120.SR', '2010.SR'],
    dataSource: 'Argaam',
  },
];

test('NewsFilterSort: sorts by newest, oldest, bullish, bearish, most symbols, and regulatory priority', () => {
  assert.deepEqual(
    sortAndFilterNewsArticles(SAMPLE_NEWS, { sortBy: 'NEWEST', nowMs: NOW }).map((a) => a.id),
    ['n1', 'n2', 'n3'],
  );
  assert.deepEqual(
    sortAndFilterNewsArticles(SAMPLE_NEWS, { sortBy: 'OLDEST', nowMs: NOW }).map((a) => a.id),
    ['n3', 'n2', 'n1'],
  );
  assert.deepEqual(
    sortAndFilterNewsArticles(SAMPLE_NEWS, { sortBy: 'MOST_BULLISH', nowMs: NOW }).map((a) => a.id),
    ['n3', 'n1', 'n2'],
  );
  assert.deepEqual(
    sortAndFilterNewsArticles(SAMPLE_NEWS, { sortBy: 'MOST_BEARISH', nowMs: NOW }).map((a) => a.id),
    ['n2', 'n1', 'n3'],
  );
  assert.deepEqual(
    sortAndFilterNewsArticles(SAMPLE_NEWS, { sortBy: 'MOST_SYMBOLS', nowMs: NOW }).map((a) => a.id),
    ['n3', 'n2', 'n1'],
  );
  assert.deepEqual(
    sortAndFilterNewsArticles(SAMPLE_NEWS, { sortBy: 'REGULATORY_FIRST', nowMs: NOW }).map((a) => a.id),
    ['n1', 'n3', 'n2'],
  );
});

test('NewsFilterSort: filters by time window, sector, symbol, and keyword', () => {
  assert.equal(
    sortAndFilterNewsArticles(SAMPLE_NEWS, { timeWindow: '1H', nowMs: NOW }).length,
    1,
  );
  assert.equal(
    sortAndFilterNewsArticles(SAMPLE_NEWS, { timeWindow: '24H', nowMs: NOW }).length,
    2,
  );
  assert.equal(
    sortAndFilterNewsArticles(SAMPLE_NEWS, { sectorFilter: 'Technology', nowMs: NOW })[0]?.id,
    'n2',
  );
  assert.equal(
    sortAndFilterNewsArticles(SAMPLE_NEWS, { symbolFilter: 'NVDA.US', nowMs: NOW })[0]?.id,
    'n2',
  );
  assert.equal(
    sortAndFilterNewsArticles(SAMPLE_NEWS, { textFilter: 'sukuk', nowMs: NOW })[0]?.id,
    'n3',
  );
  assert.ok(parseNewsTimestampMs('2026-12-07 10:00:00') > 0);
});
