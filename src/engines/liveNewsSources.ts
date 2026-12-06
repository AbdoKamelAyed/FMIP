import type {
  MacroIndicator,
  MarketRegion,
  NewsArticle,
  StockSnapshot,
} from '../shared/types.ts';
import {
  categorizeNewsSource,
  classifyNewsSentimentAndSector,
  deduplicateAndSortNews,
  formatPublishedDate,
  matchRegionSymbolsInText,
  SECTOR_ARABIC_NAMES,
  stripHtmlTags,
} from './newsParser.ts';

export interface LiveRssSourceSpec {
  idPrefix: string;
  label: string;
  url: string;
  defaultDomain: string;
  dataSource: string;
  language: 'English' | 'Arabic';
  categoryOverride?: 'government' | 'local' | 'global';
  limit?: number;
  preserveSourceDomain?: string;
}

export interface Rss2JsonResponse {
  status?: string;
  feed?: {
    url?: string;
    title?: string;
    link?: string;
  };
  items?: {
    title?: string;
    pubDate?: string;
    link?: string;
    guid?: string;
    author?: string;
    description?: string;
    content?: string;
  }[];
}

export const REGIONAL_UNIVERSAL_RSS_FEEDS: Record<MarketRegion, LiveRssSourceSpec[]> = {
  EGX: [
    {
      idPrefix: 'dne-biz',
      label: 'Daily News Egypt Business',
      url: 'https://www.dailynewsegypt.com/category/business/feed/',
      defaultDomain: 'dailynewsegypt.com',
      dataSource: 'Daily News Egypt Business RSS',
      language: 'English',
      categoryOverride: 'local',
      preserveSourceDomain: 'dailynewsegypt.com',
      limit: 15,
    },
    {
      idPrefix: 'dne-main',
      label: 'Daily News Egypt Wire',
      url: 'https://www.dailynewsegypt.com/feed/',
      defaultDomain: 'dailynewsegypt.com',
      dataSource: 'Daily News Egypt Main RSS',
      language: 'English',
      categoryOverride: 'local',
      preserveSourceDomain: 'dailynewsegypt.com',
      limit: 12,
    },
    {
      idPrefix: 'skynews-ar-biz',
      label: 'Sky News Arabia Business',
      url: 'https://www.skynewsarabia.com/rss/business.xml',
      defaultDomain: 'skynewsarabia.com',
      dataSource: 'Sky News Arabia Business RSS',
      language: 'Arabic',
      categoryOverride: 'local',
      preserveSourceDomain: 'skynewsarabia.com',
      limit: 15,
    },
    {
      idPrefix: 'thenational-mena',
      label: 'The National MENA Business',
      url: 'https://www.thenationalnews.com/arc/outboundfeeds/rss/category/business/?outputType=xml',
      defaultDomain: 'thenationalnews.com',
      dataSource: 'The National MENA Business RSS',
      language: 'English',
      categoryOverride: 'local',
      preserveSourceDomain: 'thenationalnews.com',
      limit: 12,
    },
    {
      idPrefix: 'yhoo-egx',
      label: 'Yahoo Finance (.CA EGX)',
      url: 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=COMI.CA,TMGH.CA,ABUK.CA,ETEL.CA,HRHO.CA,ORAS.CA&region=US&lang=en-US',
      defaultDomain: 'finance.yahoo.com',
      dataSource: 'Yahoo Finance (.CA) RSS',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'finance.yahoo.com',
      limit: 12,
    },
    {
      idPrefix: 'inv-news-egx',
      label: 'Investing.com Markets',
      url: 'https://www.investing.com/rss/news.rss',
      defaultDomain: 'investing.com',
      dataSource: 'Investing.com Markets RSS',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'investing.com',
      limit: 12,
    },
    {
      idPrefix: 'inv-fx-egx',
      label: 'Investing.com FX & USD/EGP',
      url: 'https://www.investing.com/rss/forex.rss',
      defaultDomain: 'investing.com',
      dataSource: 'Investing.com Forex RSS',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'investing.com',
      limit: 10,
    },
    {
      idPrefix: 'cnbc-world-egx',
      label: 'CNBC World & EM Economy',
      url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362',
      defaultDomain: 'cnbc.com',
      dataSource: 'CNBC World Economy RSS',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'cnbc.com',
      limit: 10,
    },
  ],
  US: [
    {
      idPrefix: 'sec-press',
      label: 'SEC Official Filings & Press',
      url: 'https://www.sec.gov/news/pressreleases.rss',
      defaultDomain: 'sec.gov',
      dataSource: 'U.S. SEC Press Releases',
      language: 'English',
      categoryOverride: 'government',
      preserveSourceDomain: 'sec.gov',
      limit: 12,
    },
    {
      idPrefix: 'fed-monetary',
      label: 'Federal Reserve FOMC',
      url: 'https://www.federalreserve.gov/feeds/press_monetary.xml',
      defaultDomain: 'federalreserve.gov',
      dataSource: 'Federal Reserve FOMC Feed',
      language: 'English',
      categoryOverride: 'government',
      preserveSourceDomain: 'federalreserve.gov',
      limit: 10,
    },
    {
      idPrefix: 'fed-press',
      label: 'Federal Reserve Press',
      url: 'https://www.federalreserve.gov/feeds/press_all.xml',
      defaultDomain: 'federalreserve.gov',
      dataSource: 'Federal Reserve All Press RSS',
      language: 'English',
      categoryOverride: 'government',
      preserveSourceDomain: 'federalreserve.gov',
      limit: 10,
    },
    {
      idPrefix: 'nasdaq-mkt',
      label: 'NASDAQ Markets Wire',
      url: 'https://www.nasdaq.com/feed/rssoutbound?category=Markets',
      defaultDomain: 'nasdaq.com',
      dataSource: 'NASDAQ Markets RSS',
      language: 'English',
      categoryOverride: 'local',
      preserveSourceDomain: 'nasdaq.com',
      limit: 15,
    },
    {
      idPrefix: 'mw-top',
      label: 'MarketWatch Wall St Wire',
      url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories',
      defaultDomain: 'marketwatch.com',
      dataSource: 'MarketWatch Top Stories RSS',
      language: 'English',
      categoryOverride: 'local',
      preserveSourceDomain: 'marketwatch.com',
      limit: 15,
    },
    {
      idPrefix: 'wsj-mkt',
      label: 'Wall Street Journal Markets',
      url: 'https://feeds.content.dowjones.io/public/rss/RSSMarketsMain',
      defaultDomain: 'wsj.com',
      dataSource: 'WSJ Markets RSS',
      language: 'English',
      categoryOverride: 'local',
      preserveSourceDomain: 'wsj.com',
      limit: 15,
    },
    {
      idPrefix: 'cnbc-us',
      label: 'CNBC Markets',
      url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664',
      defaultDomain: 'cnbc.com',
      dataSource: 'CNBC Markets RSS',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'cnbc.com',
      limit: 15,
    },
    {
      idPrefix: 'yhoo-us',
      label: 'Yahoo Finance (US)',
      url: 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=SPY,QQQ,DIA,NVDA,AAPL,MSFT,JPM&region=US&lang=en-US',
      defaultDomain: 'finance.yahoo.com',
      dataSource: 'Yahoo Finance (US) RSS',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'finance.yahoo.com',
      limit: 15,
    },
  ],
  SA: [
    {
      idPrefix: 'skynews-sa',
      label: 'Sky News Arabia Business',
      url: 'https://www.skynewsarabia.com/rss/business.xml',
      defaultDomain: 'skynewsarabia.com',
      dataSource: 'Sky News Arabia Business RSS',
      language: 'Arabic',
      categoryOverride: 'local',
      preserveSourceDomain: 'skynewsarabia.com',
      limit: 15,
    },
    {
      idPrefix: 'thenational-sa',
      label: 'The National GCC Business',
      url: 'https://www.thenationalnews.com/arc/outboundfeeds/rss/category/business/?outputType=xml',
      defaultDomain: 'thenationalnews.com',
      dataSource: 'The National GCC Business RSS',
      language: 'English',
      categoryOverride: 'local',
      preserveSourceDomain: 'thenationalnews.com',
      limit: 15,
    },
    {
      idPrefix: 'yhoo-sa',
      label: 'Yahoo Finance (.SR Tadawul)',
      url: 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=2222.SR,1120.SR,1180.SR,2010.SR,7010.SR,1211.SR&region=US&lang=en-US',
      defaultDomain: 'finance.yahoo.com',
      dataSource: 'Yahoo Finance (Tadawul .SR)',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'finance.yahoo.com',
      limit: 15,
    },
    {
      idPrefix: 'inv-comm-sa',
      label: 'Investing.com Energy & Oil',
      url: 'https://www.investing.com/rss/commodities.rss',
      defaultDomain: 'investing.com',
      dataSource: 'Investing.com Commodities RSS',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'investing.com',
      limit: 12,
    },
    {
      idPrefix: 'cnbc-econ-sa',
      label: 'CNBC Global Economy',
      url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258',
      defaultDomain: 'cnbc.com',
      dataSource: 'CNBC Economy RSS',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'cnbc.com',
      limit: 12,
    },
  ],
  UAE: [
    {
      idPrefix: 'thenational-ae',
      label: 'The National UAE Business',
      url: 'https://www.thenationalnews.com/arc/outboundfeeds/rss/category/business/?outputType=xml',
      defaultDomain: 'thenationalnews.com',
      dataSource: 'The National UAE Business RSS',
      language: 'English',
      categoryOverride: 'local',
      preserveSourceDomain: 'thenationalnews.com',
      limit: 15,
    },
    {
      idPrefix: 'skynews-ae',
      label: 'Sky News Arabia Business',
      url: 'https://www.skynewsarabia.com/rss/business.xml',
      defaultDomain: 'skynewsarabia.com',
      dataSource: 'Sky News Arabia Business RSS',
      language: 'Arabic',
      categoryOverride: 'local',
      preserveSourceDomain: 'skynewsarabia.com',
      limit: 15,
    },
    {
      idPrefix: 'yhoo-ae',
      label: 'Yahoo Finance (DFM/ADX)',
      url: 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=EMAAR.AE,DIB.AE,FAB.AE,ADNOCDIST.AE,ALDAR.AE&region=US&lang=en-US',
      defaultDomain: 'finance.yahoo.com',
      dataSource: 'Yahoo Finance (UAE .AE)',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'finance.yahoo.com',
      limit: 15,
    },
    {
      idPrefix: 'inv-news-ae',
      label: 'Investing.com Markets',
      url: 'https://www.investing.com/rss/news.rss',
      defaultDomain: 'investing.com',
      dataSource: 'Investing.com Markets RSS',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'investing.com',
      limit: 12,
    },
  ],
  CN: [
    {
      idPrefix: 'scmp-cn',
      label: 'SCMP Business & China',
      url: 'https://www.scmp.com/rss/92/feed',
      defaultDomain: 'scmp.com',
      dataSource: 'SCMP Business RSS',
      language: 'English',
      categoryOverride: 'local',
      preserveSourceDomain: 'scmp.com',
      limit: 18,
    },
    {
      idPrefix: 'yhoo-cn',
      label: 'Yahoo Finance (China)',
      url: 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=600519.SS,300750.SZ,601398.SS,002594.SZ,FXI&region=US&lang=en-US',
      defaultDomain: 'finance.yahoo.com',
      dataSource: 'Yahoo Finance (China)',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'finance.yahoo.com',
      limit: 15,
    },
    {
      idPrefix: 'wsj-world-cn',
      label: 'WSJ Asia & World Markets',
      url: 'https://feeds.content.dowjones.io/public/rss/RSSWorldNews',
      defaultDomain: 'wsj.com',
      dataSource: 'WSJ World Markets RSS',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'wsj.com',
      limit: 12,
    },
    {
      idPrefix: 'cnbc-world-cn',
      label: 'CNBC World Business',
      url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362',
      defaultDomain: 'cnbc.com',
      dataSource: 'CNBC World Business RSS',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'cnbc.com',
      limit: 12,
    },
  ],
  HK: [
    {
      idPrefix: 'scmp-hk',
      label: 'SCMP HKEX & Markets',
      url: 'https://www.scmp.com/rss/92/feed',
      defaultDomain: 'scmp.com',
      dataSource: 'SCMP Markets RSS',
      language: 'English',
      categoryOverride: 'local',
      preserveSourceDomain: 'scmp.com',
      limit: 18,
    },
    {
      idPrefix: 'yhoo-hk',
      label: 'Yahoo Finance (.HK HKEX)',
      url: 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=0700.HK,9988.HK,1211.HK,3690.HK,0005.HK,1299.HK&region=US&lang=en-US',
      defaultDomain: 'finance.yahoo.com',
      dataSource: 'Yahoo Finance (HKEX .HK)',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'finance.yahoo.com',
      limit: 15,
    },
    {
      idPrefix: 'ft-hk',
      label: 'Financial Times Markets',
      url: 'https://www.ft.com/markets?format=rss',
      defaultDomain: 'ft.com',
      dataSource: 'FT Markets RSS',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'ft.com',
      limit: 12,
    },
    {
      idPrefix: 'inv-stock-hk',
      label: 'Investing.com Equities',
      url: 'https://www.investing.com/rss/stock.rss',
      defaultDomain: 'investing.com',
      dataSource: 'Investing.com Stocks RSS',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'investing.com',
      limit: 12,
    },
  ],
  JP: [
    {
      idPrefix: 'jt-jp',
      label: 'Japan Times Business',
      url: 'https://www.japantimes.co.jp/feed/',
      defaultDomain: 'japantimes.co.jp',
      dataSource: 'Japan Times RSS',
      language: 'English',
      categoryOverride: 'local',
      preserveSourceDomain: 'japantimes.co.jp',
      limit: 18,
    },
    {
      idPrefix: 'yhoo-jp',
      label: 'Yahoo Finance (.T Tokyo)',
      url: 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=7203.T,6758.T,9984.T,8035.T,8306.T,%5EN225&region=US&lang=en-US',
      defaultDomain: 'finance.yahoo.com',
      dataSource: 'Yahoo Finance (Tokyo .T)',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'finance.yahoo.com',
      limit: 15,
    },
    {
      idPrefix: 'inv-fx-jp',
      label: 'Investing.com USD/JPY & FX',
      url: 'https://www.investing.com/rss/forex.rss',
      defaultDomain: 'investing.com',
      dataSource: 'Investing.com Forex RSS',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'investing.com',
      limit: 12,
    },
    {
      idPrefix: 'cnbc-world-jp',
      label: 'CNBC Global Markets',
      url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362',
      defaultDomain: 'cnbc.com',
      dataSource: 'CNBC World Markets RSS',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'cnbc.com',
      limit: 12,
    },
  ],
  IN: [
    {
      idPrefix: 'et-in',
      label: 'Economic Times Markets India',
      url: 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms',
      defaultDomain: 'economictimes.indiatimes.com',
      dataSource: 'Economic Times Markets RSS',
      language: 'English',
      categoryOverride: 'local',
      preserveSourceDomain: 'economictimes.indiatimes.com',
      limit: 20,
    },
    {
      idPrefix: 'yhoo-in',
      label: 'Yahoo Finance (.NS NSE)',
      url: 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=RELIANCE.NS,TCS.NS,HDFCBANK.NS,INFY.NS,ICICIBANK.NS,SBIN.NS&region=US&lang=en-US',
      defaultDomain: 'finance.yahoo.com',
      dataSource: 'Yahoo Finance (NSE .NS)',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'finance.yahoo.com',
      limit: 15,
    },
    {
      idPrefix: 'inv-stock-in',
      label: 'Investing.com Global Stocks',
      url: 'https://www.investing.com/rss/stock.rss',
      defaultDomain: 'investing.com',
      dataSource: 'Investing.com Stocks RSS',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'investing.com',
      limit: 12,
    },
    {
      idPrefix: 'cnbc-econ-in',
      label: 'CNBC Macro Economy',
      url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258',
      defaultDomain: 'cnbc.com',
      dataSource: 'CNBC Macro Economy RSS',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'cnbc.com',
      limit: 12,
    },
  ],
  UK: [
    {
      idPrefix: 'boe-uk',
      label: 'Bank of England Official',
      url: 'https://www.bankofengland.co.uk/rss/news',
      defaultDomain: 'bankofengland.co.uk',
      dataSource: 'Bank of England RSS',
      language: 'English',
      categoryOverride: 'government',
      preserveSourceDomain: 'bankofengland.co.uk',
      limit: 12,
    },
    {
      idPrefix: 'bbc-uk',
      label: 'BBC Business RSS',
      url: 'https://feeds.bbci.co.uk/news/business/rss.xml',
      defaultDomain: 'bbc.co.uk',
      dataSource: 'BBC Business RSS',
      language: 'English',
      categoryOverride: 'local',
      preserveSourceDomain: 'bbc.co.uk',
      limit: 18,
    },
    {
      idPrefix: 'ft-uk',
      label: 'Financial Times Markets',
      url: 'https://www.ft.com/markets?format=rss',
      defaultDomain: 'ft.com',
      dataSource: 'FT Markets RSS',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'ft.com',
      limit: 15,
    },
    {
      idPrefix: 'yhoo-uk',
      label: 'Yahoo Finance (.L FTSE)',
      url: 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=AZN.L,SHEL.L,HSBA.L,BP.L,ULVR.L,RIO.L&region=US&lang=en-US',
      defaultDomain: 'finance.yahoo.com',
      dataSource: 'Yahoo Finance (LSE .L)',
      language: 'English',
      categoryOverride: 'global',
      preserveSourceDomain: 'finance.yahoo.com',
      limit: 15,
    },
  ],
};

export function parseRss2JsonItems(
  payload: Rss2JsonResponse,
  spec: LiveRssSourceSpec,
  region: MarketRegion,
  stocks: StockSnapshot[],
): NewsArticle[] {
  const items = payload.items ?? [];
  const maxItems = spec.limit ?? 15;
  const out: NewsArticle[] = [];

  for (let idx = 0; idx < Math.min(items.length, maxItems); idx++) {
    const it = items[idx];
    const title = stripHtmlTags(String(it.title ?? ''));
    const link = String(it.link ?? it.guid ?? '').trim();
    if (!title || !link) continue;

    const desc = stripHtmlTags(String(it.description ?? it.content ?? ''));
    const text = `${title} ${desc}`.trim();
    const cls = classifyNewsSentimentAndSector(text);
    let resolvedDomain = spec.preserveSourceDomain ?? spec.defaultDomain;
    if (!spec.preserveSourceDomain) {
      try {
        resolvedDomain = new URL(link).hostname.replace(/^www\./, '') || spec.defaultDomain;
      } catch {
        resolvedDomain = spec.defaultDomain;
      }
    }

    const publishedAt = formatPublishedDate(String(it.pubDate ?? ''));
    out.push({
      id: `${spec.idPrefix}-${idx}-${publishedAt}-${title.slice(0, 16).replace(/\W+/g, '')}`,
      title,
      url: link,
      sourceDomain: resolvedDomain,
      sourceCategory:
        spec.categoryOverride ?? categorizeNewsSource(resolvedDomain, spec.dataSource),
      publishedAt,
      language: spec.language,
      tone: cls.tone,
      sentimentLabel: cls.sentimentLabel,
      relatedSector: cls.relatedSector,
      relatedSectorAr: SECTOR_ARABIC_NAMES[cls.relatedSector] ?? cls.relatedSector,
      relatedSymbols: matchRegionSymbolsInText(
        text,
        stocks,
        region,
        String(it.content ?? it.description ?? ''),
      ),
      dataSource: spec.dataSource,
      summary: desc ? desc.slice(0, 220) : undefined,
    });
  }
  return out;
}

export function filterAndSortRegionalNews(
  articles: NewsArticle[],
  rawQuery: string,
  isDefaultQuery: boolean,
  maxItems = 80,
): NewsArticle[] {
  let filtered = articles;
  if (!isDefaultQuery && rawQuery.trim()) {
    const qLower = rawQuery.toLowerCase();
    const qTokens = qLower
      .split(/\s+/)
      .filter((t) => t.length >= 2 && t !== 'or' && t !== 'and');
    const matched = articles.filter((a) => {
      const hay = `${a.title} ${a.summary ?? ''} ${a.relatedSymbols.join(' ')} ${a.relatedSector} ${a.dataSource}`.toLowerCase();
      return (
        a.dataSource.startsWith('Google News') ||
        a.dataSource.startsWith('GDELT') ||
        qTokens.some((tok) => hay.includes(tok))
      );
    });
    if (matched.length > 0) filtered = matched;
  }
  return deduplicateAndSortNews(filtered).slice(0, maxItems);
}

export interface BrowserLiveNewsResult {
  region: MarketRegion;
  articles: NewsArticle[];
  activeSources: string[];
  liveFeedCount: number;
  feedStatus: 'LIVE' | 'UNAVAILABLE';
  statusMessage: string;
  fetchedAt: string;
}

const browserNewsCache = new Map<
  string,
  { expiresAt: number; payload: BrowserLiveNewsResult }
>();
const browserNewsInflight = new Map<string, Promise<BrowserLiveNewsResult>>();
const lastGoodBrowserNews = new Map<MarketRegion, BrowserLiveNewsResult>();

async function fetchSingleFeedViaRss2Json(
  spec: LiveRssSourceSpec,
  region: MarketRegion,
  stocks: StockSnapshot[],
  timeoutMs = 5500,
): Promise<NewsArticle[]> {
  const signal =
    typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(timeoutMs)
      : undefined;
  const endpoint = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(spec.url)}`;
  const res = await fetch(endpoint, { signal });
  if (!res.ok) throw new Error(`rss2json HTTP ${res.status}`);
  const json = (await res.json()) as Rss2JsonResponse;
  if (json.status && json.status !== 'ok') {
    throw new Error(`rss2json status=${json.status}`);
  }
  return parseRss2JsonItems(json, spec, region, stocks);
}

export async function fetchBrowserLiveNews(
  region: MarketRegion,
  query: string,
  defaultRegionQuery: string,
  stocks: StockSnapshot[],
  verifiedNames: string[] = [],
  opts: { force?: boolean } = {},
): Promise<BrowserLiveNewsResult> {
  const rawQuery = query.trim() || defaultRegionQuery;
  const isDefaultQuery =
    rawQuery.toLowerCase() === defaultRegionQuery.toLowerCase() ||
    (region === 'EGX' &&
      (rawQuery.toLowerCase() === 'egypt economy or egx or cairo banking' ||
        rawQuery.toLowerCase() === 'egypt economy or egx'));
  const cacheKey = `${region}:${rawQuery.toLowerCase()}`;
  const now = Date.now();
  const ttlMs = opts.force ? 10_000 : 25_000;

  const cached = browserNewsCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.payload;
  }

  const existingPromise = browserNewsInflight.get(cacheKey);
  if (existingPromise) return existingPromise;

  const runPromise = (async (): Promise<BrowserLiveNewsResult> => {
    const specs = REGIONAL_UNIVERSAL_RSS_FEEDS[region] ?? REGIONAL_UNIVERSAL_RSS_FEEDS.US;
    const activeSources: string[] = [];
    const collected: NewsArticle[] = [];

    // Fetch in two modest parallel batches so api.rss2json.com returns HTTP 200 reliably without throttling
    const batchSize = 4;
    for (let i = 0; i < specs.length; i += batchSize) {
      const slice = specs.slice(i, i + batchSize);
      const settled = await Promise.allSettled(
        slice.map((spec) => fetchSingleFeedViaRss2Json(spec, region, stocks)),
      );
      settled.forEach((r, idx) => {
        if (r.status === 'fulfilled' && r.value.length > 0) {
          activeSources.push(slice[idx].label);
          collected.push(...r.value);
        }
      });
    }

    const finalArticles = filterAndSortRegionalNews(collected, rawQuery, isDefaultQuery, 80);
    const mergedSources = Array.from(new Set([...activeSources, ...verifiedNames]));
    const fetchedAt = new Date().toISOString();

    if (finalArticles.length > 0) {
      const payload: BrowserLiveNewsResult = {
        region,
        articles: finalArticles,
        activeSources: mergedSources,
        liveFeedCount: activeSources.length,
        feedStatus: 'LIVE',
        statusMessage: `Live ${region} browser-CORS RSS feeds active (${activeSources.length} wires: ${activeSources.slice(0, 4).join(' · ')}).`,
        fetchedAt,
      };
      browserNewsCache.set(cacheKey, { expiresAt: Date.now() + ttlMs, payload });
      lastGoodBrowserNews.set(region, payload);
      return payload;
    }

    const fallback = lastGoodBrowserNews.get(region);
    if (fallback && fallback.articles.length > 0) {
      return { ...fallback, fetchedAt };
    }

    return {
      region,
      articles: [],
      activeSources: verifiedNames,
      liveFeedCount: 0,
      feedStatus: 'UNAVAILABLE',
      statusMessage: `No live ${region} headlines returned from CORS RSS feeds right now.`,
      fetchedAt,
    };
  })();

  browserNewsInflight.set(cacheKey, runPromise);
  try {
    return await runPromise;
  } finally {
    browserNewsInflight.delete(cacheKey);
  }
}

export interface WorldBankMetaSpec {
  id: string;
  wbCode: string;
  name: string;
  nameAr: string;
  unit: string;
}

export const EGYPT_WORLDBANK_INDICATORS: WorldBankMetaSpec[] = [
  {
    id: 'wb-cpi-inflation',
    wbCode: 'FP.CPI.TOTL.ZG',
    name: 'Egypt CPI Inflation (Annual %)',
    nameAr: 'التضخم السنوي لأسعار المستهلكين',
    unit: '%',
  },
  {
    id: 'wb-gdp-growth',
    wbCode: 'NY.GDP.MKTP.KD.ZG',
    name: 'Egypt Real GDP Growth (%)',
    nameAr: 'نمو الناتج المحلي الإجمالي الحقيقي',
    unit: '%',
  },
  {
    id: 'wb-lending-rate',
    wbCode: 'FR.INR.LEND',
    name: 'Egypt Commercial Lending Rate (%)',
    nameAr: 'متوسط سعر فائدة الإقراض التجاري',
    unit: '%',
  },
  {
    id: 'wb-reserves',
    wbCode: 'FI.RES.TOTL.CD',
    name: 'Total International Reserves ($ USD)',
    nameAr: 'إجمالي الاحتياطيات الدولية (دولار)',
    unit: 'USD Bn',
  },
  {
    id: 'wb-current-account',
    wbCode: 'BN.CAB.XOKA.GD.ZS',
    name: 'Current Account Balance (% of GDP)',
    nameAr: 'ميزان الحساب الجاري (% من الناتج)',
    unit: '% GDP',
  },
];

export function parseWorldBankIndicatorPayload(
  rawJson: unknown,
  meta: WorldBankMetaSpec,
): MacroIndicator | null {
  if (!Array.isArray(rawJson)) return null;
  const rowsRaw = rawJson[1];
  if (!Array.isArray(rowsRaw)) return null;

  const valid = rowsRaw
    .filter(
      (r): r is { date: string; value: number } =>
        Boolean(r && typeof r === 'object' && (r as { value?: unknown }).value !== null && Number.isFinite(Number((r as { value?: unknown }).value))),
    )
    .sort((a, b) => Number(a.date) - Number(b.date));

  if (valid.length === 0) return null;
  const latest = valid[valid.length - 1];
  const prev = valid.length > 1 ? valid[valid.length - 2] : null;
  const isReserves = meta.wbCode === 'FI.RES.TOTL.CD';
  const scale = (v: number) => (isReserves ? Number((v / 1e9).toFixed(2)) : Number(v.toFixed(2)));

  return {
    id: meta.id,
    name: meta.name,
    nameAr: meta.nameAr,
    category: 'MACRO_WORLDBANK',
    value: scale(latest.value),
    previousValue: prev ? scale(prev.value) : null,
    unit: meta.unit,
    date: `${latest.date}-12-31`,
    source: 'World Bank Open Data API v2',
    history: valid.map((v) => ({ date: v.date, value: scale(v.value) })),
  };
}

let wbMacroCache: { expiresAt: number; data: MacroIndicator[] } | null = null;
let wbMacroInflight: Promise<MacroIndicator[]> | null = null;

export async function fetchBrowserWorldBankMacro(): Promise<MacroIndicator[]> {
  const now = Date.now();
  if (wbMacroCache && wbMacroCache.expiresAt > now) {
    return wbMacroCache.data;
  }
  if (wbMacroInflight) return wbMacroInflight;

  wbMacroInflight = (async () => {
    const signal =
      typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(7000)
        : undefined;
    const results = await Promise.allSettled(
      EGYPT_WORLDBANK_INDICATORS.map(async (meta) => {
        const res = await fetch(
          `https://api.worldbank.org/v2/country/EGY/indicator/${meta.wbCode}?format=json&per_page=8`,
          { signal },
        );
        if (!res.ok) throw new Error(`WB HTTP ${res.status}`);
        const json = await res.json();
        return parseWorldBankIndicatorPayload(json, meta);
      }),
    );
    const items = results
      .filter((r): r is PromiseFulfilledResult<MacroIndicator | null> => r.status === 'fulfilled')
      .map((r) => r.value)
      .filter((x): x is MacroIndicator => x !== null);
    if (items.length > 0) {
      wbMacroCache = { expiresAt: Date.now() + 1000 * 60 * 30, data: items };
    }
    return items;
  })();

  try {
    return await wbMacroInflight;
  } finally {
    wbMacroInflight = null;
  }
}
