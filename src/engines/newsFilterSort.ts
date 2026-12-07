import type { NewsArticle } from '../shared/types.ts';

export type NewsSortOption =
  | 'NEWEST'
  | 'OLDEST'
  | 'MOST_BULLISH'
  | 'MOST_BEARISH'
  | 'MOST_SYMBOLS'
  | 'REGULATORY_FIRST';

export type NewsTimeWindow = 'ALL' | '1H' | '24H' | '7D';

export interface NewsFilterCriteria {
  sentimentFilter?: 'ALL' | 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE';
  sourceCategoryFilter?: 'ALL' | 'government' | 'local' | 'global';
  sectorFilter?: string;
  symbolFilter?: string;
  timeWindow?: NewsTimeWindow;
  textFilter?: string;
  sortBy?: NewsSortOption;
  nowMs?: number;
}

export function parseNewsTimestampMs(raw: string): number {
  if (!raw) return 0;
  const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T');
  const parsed = Date.parse(normalized);
  if (!Number.isNaN(parsed)) return parsed;
  const fallback = Date.parse(raw);
  return Number.isNaN(fallback) ? 0 : fallback;
}

function categoryPriority(cat?: NewsArticle['sourceCategory']): number {
  if (cat === 'government') return 3;
  if (cat === 'local') return 2;
  return 1;
}

export function sortAndFilterNewsArticles(
  articles: NewsArticle[],
  criteria: NewsFilterCriteria = {},
): NewsArticle[] {
  const {
    sentimentFilter = 'ALL',
    sourceCategoryFilter = 'ALL',
    sectorFilter = 'ALL',
    symbolFilter = 'ALL',
    timeWindow = 'ALL',
    textFilter = '',
    sortBy = 'NEWEST',
    nowMs = Date.now(),
  } = criteria;

  const q = textFilter.trim().toLowerCase();
  const cutoffMs =
    timeWindow === '1H'
      ? nowMs - 3_600_000
      : timeWindow === '24H'
        ? nowMs - 86_400_000
        : timeWindow === '7D'
          ? nowMs - 7 * 86_400_000
          : 0;

  const filtered = articles.filter((a) => {
    if (sentimentFilter !== 'ALL' && a.sentimentLabel !== sentimentFilter) return false;
    if (sourceCategoryFilter !== 'ALL' && (a.sourceCategory ?? 'local') !== sourceCategoryFilter) return false;
    if (sectorFilter !== 'ALL' && a.relatedSector !== sectorFilter) return false;
    if (symbolFilter !== 'ALL' && !a.relatedSymbols.includes(symbolFilter)) return false;

    if (cutoffMs > 0) {
      const ts = parseNewsTimestampMs(a.publishedAt);
      if (ts > 0 && ts < cutoffMs) return false;
    }

    if (q) {
      const hay = `${a.title} ${a.titleAr ?? ''} ${a.summary ?? ''} ${a.sourceDomain} ${a.relatedSector} ${a.relatedSymbols.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (sortBy === 'OLDEST') {
      return parseNewsTimestampMs(a.publishedAt) - parseNewsTimestampMs(b.publishedAt);
    }
    if (sortBy === 'MOST_BULLISH') {
      const diff = (b.tone ?? 0) - (a.tone ?? 0);
      if (diff !== 0) return diff;
    } else if (sortBy === 'MOST_BEARISH') {
      const diff = (a.tone ?? 0) - (b.tone ?? 0);
      if (diff !== 0) return diff;
    } else if (sortBy === 'MOST_SYMBOLS') {
      const diff = b.relatedSymbols.length - a.relatedSymbols.length;
      if (diff !== 0) return diff;
    } else if (sortBy === 'REGULATORY_FIRST') {
      const diff = categoryPriority(b.sourceCategory) - categoryPriority(a.sourceCategory);
      if (diff !== 0) return diff;
    }
    return parseNewsTimestampMs(b.publishedAt) - parseNewsTimestampMs(a.publishedAt);
  });

  return sorted;
}
