import {
  classifyNewsSentimentAndSector,
  decodeHtmlEntities,
  formatPublishedDate,
  matchEgxSymbolsInText,
  parseRssItems,
  stripHtmlTags,
} from '../src/engines/newsParser.ts';
import type {
  Egx0FeedPayload,
  Egx0FxAndGold,
  Egx0IndexRecord,
  Egx0MarketBreadth,
  Egx0MoverItem,
  Egx0SectorRow,
  Egx0StockToWatch,
  NewsArticle,
  StockSnapshot,
} from '../src/shared/types.ts';

function parsePct(s: string): number {
  if (!s) return 0;
  const cleaned = s.replace(/[+−–%]/g, (m) => (m === '−' || m === '–' ? '-' : '')).trim();
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function parseNum(s: string): number {
  if (!s) return 0;
  const cleaned = s.replace(/[,\sEGP$]/g, '').trim();
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export class Egx0FeedManager {
  private cache: Egx0FeedPayload | null = null;
  private cachedRawXml: string | null = null;
  private lastFetchedAt = 0;
  private readonly ttlMs = 1000 * 60 * 15; // 15 minutes
  private readonly feedUrl = 'https://www.egx0.com/en/feed.xml';

  public async getFeed(): Promise<Egx0FeedPayload> {
    const now = Date.now();
    if (this.cache && now - this.lastFetchedAt < this.ttlMs) {
      return this.cache;
    }

    try {
      const res = await fetch(this.feedUrl, {
        headers: { 'User-Agent': 'FMIP-Financial-Intelligence/1.0 (+https://ais-dev)' },
        signal: AbortSignal.timeout(9000),
      });

      if (!res.ok) {
        throw new Error(`EGX0 Feed HTTP ${res.status}`);
      }

      const xml = await res.text();
      this.cachedRawXml = xml;
      const parsed = this.parseXmlFeed(xml);
      this.cache = parsed;
      this.lastFetchedAt = now;
      return parsed;
    } catch (err) {
      if (this.cache) return this.cache;
      return this.buildFallbackPayload(err instanceof Error ? err.message : 'Network error');
    }
  }

  public async getFeedArticles(stocks: StockSnapshot[]): Promise<NewsArticle[]> {
    await this.getFeed();
    if (!this.cachedRawXml) return [];

    const rssItems = parseRssItems(this.cachedRawXml, 'egx0.com').slice(0, 24);
    return rssItems.map((it, idx) => {
      const combinedText = `${it.title} ${it.description}`;
      const relatedSymbols = matchEgxSymbolsInText(combinedText, stocks, it.contentHtml);
      const { sentimentLabel, relatedSector, tone } = classifyNewsSentimentAndSector(combinedText);
      const slugDate = it.link.match(/\/reports\/(\d{4}-\d{2}-\d{2})-/)?.[1];
      const publishedAt = slugDate || formatPublishedDate(it.pubDate);

      return {
        id: `egx0-${idx}-${publishedAt}`,
        title: it.title,
        url: it.link,
        sourceDomain: 'egx0.com',
        publishedAt,
        language: 'English',
        tone,
        sentimentLabel,
        relatedSector,
        relatedSymbols,
        dataSource: 'EGX0 Official Feed (RSS)',
        summary: stripHtmlTags(it.contentHtml).slice(0, 220),
      };
    });
  }

  private parseXmlFeed(xml: string): Egx0FeedPayload {
    const items = xml.match(/<item>[\s\S]*?<\/item>/g) || [];

    // Find daily close update item
    const dailyItem =
      items.find(
        (it) =>
          it.includes('Egyptian Exchange close') || it.includes('EGX daily update'),
      ) ||
      items[0] ||
      '';

    const sourceTitle = decodeHtmlEntities(
      dailyItem.match(/<title>([\s\S]*?)<\/title>/)?.[1] ??
        'Egyptian Exchange Close & Market Breadth Digest',
    );
    const dailyLink = decodeHtmlEntities(
      dailyItem.match(/<link>([\s\S]*?)<\/link>/)?.[1] ?? '',
    );
    const slugDate = dailyLink.match(/\/reports\/(\d{4}-\d{2}-\d{2})-/)?.[1];
    const pubDate =
      dailyItem.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] ?? new Date().toUTCString();

    const cdataMatch = dailyItem.match(
      /<content:encoded><!\[CDATA\[([\s\S]*?)\]\]><\/content:encoded>/,
    );
    const html = cdataMatch ? cdataMatch[1] : '';

    // Extract summary paragraph
    const pMatch = html.match(/<p>([\s\S]*?)<\/p>/);
    const dailySummaryText = pMatch
      ? stripHtmlTags(pMatch[1])
      : 'EGX trading session completed with multi-index tracking and volume analysis.';

    // Parse Breadth
    let tradedStocks = 230;
    let advancers = 60;
    let decliners = 146;
    let unchanged = 24;
    let pctAbove50d = 19;
    let pctAbove200d = 42;
    let totalTurnoverEGPText = 'EGP 7.73 billion';
    let turnoverVsAverageText = '15% below 20-session average';

    const breadthMatch = html.match(
      /Of (\d+) stocks traded, (\d+) rose, (\d+) fell and (\d+) were unchanged/i,
    );
    if (breadthMatch) {
      tradedStocks = Number(breadthMatch[1]);
      advancers = Number(breadthMatch[2]);
      decliners = Number(breadthMatch[3]);
      unchanged = Number(breadthMatch[4]);
    }

    const maMatch = html.match(
      /(\d+)% of traded stocks closed above their 50-day average and (\d+)% above their 200-day average/i,
    );
    if (maMatch) {
      pctAbove50d = Number(maMatch[1]);
      pctAbove200d = Number(maMatch[2]);
    }

    const turnoverMatch = html.match(
      /about (EGP [\d.]+\s*(?:billion|million)) of stock changed hands(?:, ([\d%]+ (?:below|above)[^.<]+))?/i,
    );
    if (turnoverMatch) {
      totalTurnoverEGPText = turnoverMatch[1];
      if (turnoverMatch[2]) turnoverVsAverageText = turnoverMatch[2];
    }

    // Parse Indices Table
    const indices: Egx0IndexRecord[] = [];
    const indexTableMatch = html.match(
      /<h2>Indices<\/h2>[\s\S]*?<table>[\s\S]*?<tbody>([\s\S]*?)<\/tbody><\/table>/i,
    );
    if (indexTableMatch) {
      const rows = indexTableMatch[1].match(/<tr>([\s\S]*?)<\/tr>/g) || [];
      for (const row of rows) {
        const cols = (row.match(/<td[^>]*>([\s\S]*?)<\/td>/g) || []).map((c) =>
          stripHtmlTags(c),
        );
        if (cols.length >= 6) {
          const name = cols[0];
          let symbol = `${name}.INDX`;
          if (name === 'EGX30') symbol = 'EGX30.INDX';
          if (name.includes('Shariah')) symbol = 'SHARIAH.INDX';
          indices.push({
            name,
            symbol,
            close: parseNum(cols[1]),
            dayPct: parsePct(cols[2]),
            fiveDaysPct: parsePct(cols[3]),
            oneMonthPct: parsePct(cols[4]),
            ytdPct: parsePct(cols[5]),
          });
        }
      }
    }

    // Parse Sectors Table
    const sectors: Egx0SectorRow[] = [];
    const sectorTableMatch = html.match(
      /<h2>Sectors<\/h2>[\s\S]*?<table>[\s\S]*?<tbody>([\s\S]*?)<\/tbody><\/table>/i,
    );
    if (sectorTableMatch) {
      const rows = sectorTableMatch[1].match(/<tr>([\s\S]*?)<\/tr>/g) || [];
      for (const row of rows) {
        const cols = (row.match(/<td[^>]*>([\s\S]*?)<\/td>/g) || []).map((c) =>
          stripHtmlTags(c),
        );
        if (cols.length >= 5) {
          sectors.push({
            sector: cols[0],
            averageChangePct: parsePct(cols[1]),
            advancers: Number(cols[2]) || 0,
            decliners: Number(cols[3]) || 0,
            valueTradedEGP: cols[4],
          });
        }
      }
    }

    // Parse Gainers, Losers, Most Traded
    const topGainers = this.parseMoverTable(html, 'Top gainers');
    const topLosers = this.parseMoverTable(html, 'Top losers');
    const mostTradedByValue = this.parseMoverTable(html, 'Most traded by value');

    // Parse FX and Gold
    let usdEgp = 54.71;
    let usdEgpChangePct = 1.0;
    let eurEgp = 60.05;
    let eurEgpChangePct = 1.1;
    let goldOunceUsd = 3567.99;
    let goldOunceChangePct = -0.2;
    let gold24kEgp = 6276;
    let gold21kEgp = 5491;
    let gold18kEgp = 4707;

    const usdMatch = html.match(/US dollar:\s*EGP\s*([\d.]+)(?:\s*\(([+−–\d.%]+)\))?/i);
    if (usdMatch) {
      usdEgp = parseNum(usdMatch[1]);
      if (usdMatch[2]) usdEgpChangePct = parsePct(usdMatch[2]);
    }

    const eurMatch = html.match(/Euro:\s*EGP\s*([\d.]+)(?:\s*\(([+−–\d.%]+)\))?/i);
    if (eurMatch) {
      eurEgp = parseNum(eurMatch[1]);
      if (eurMatch[2]) eurEgpChangePct = parsePct(eurMatch[2]);
    }

    const goldOzMatch = html.match(
      /Gold,\s*international price per ounce:\s*US\$([\d.,]+)(?:\s*\(([+−–\d.%]+)\))?/i,
    );
    if (goldOzMatch) {
      goldOunceUsd = parseNum(goldOzMatch[1]);
      if (goldOzMatch[2]) goldOunceChangePct = parsePct(goldOzMatch[2]);
    }

    const g24Match = html.match(/EGP\s*([\d.,]+)\s*for 24-karat/i);
    if (g24Match) gold24kEgp = parseNum(g24Match[1]);

    const g21Match = html.match(/EGP\s*([\d.,]+)\s*for 21-karat/i);
    if (g21Match) gold21kEgp = parseNum(g21Match[1]);

    const g18Match = html.match(/EGP\s*([\d.,]+)\s*for 18-karat/i);
    if (g18Match) gold18kEgp = parseNum(g18Match[1]);

    // Parse Stocks to Watch from feed items (with extracted /stock/CODE.EGX symbols & report links)
    const stocksToWatch: Egx0StockToWatch[] = [];
    for (const it of items) {
      const title = decodeHtmlEntities(it.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '');
      if (
        title.toLowerCase().includes('stocks to watch') ||
        title.toLowerCase().includes('unusual volume') ||
        title.toLowerCase().includes('one-year high')
      ) {
        const itemPubDate = it.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] ?? '';
        const link = decodeHtmlEntities(it.match(/<link>([\s\S]*?)<\/link>/)?.[1] ?? '');
        const itemCdata =
          it.match(/<content:encoded><!\[CDATA\[([\s\S]*?)\]\]><\/content:encoded>/)?.[1] ?? '';
        const cleanSnippet = stripHtmlTags(itemCdata).slice(0, 320);
        const syms = Array.from(
          new Set(
            Array.from(itemCdata.matchAll(/\/stock\/([A-Z0-9]{2,12}\.EGX)/gi)).map((m) =>
              m[1].toUpperCase(),
            ),
          ),
        );
        stocksToWatch.push({
          title,
          snippet: cleanSnippet,
          publishedAt: formatPublishedDate(itemPubDate),
          link: link || undefined,
          symbols: syms.length > 0 ? syms : undefined,
        });
      }
    }

    const breadth: Egx0MarketBreadth = {
      tradedStocks,
      advancers,
      decliners,
      unchanged,
      pctAbove50d,
      pctAbove200d,
      totalTurnoverEGPText,
      turnoverVsAverageText,
    };

    const fxAndGold: Egx0FxAndGold = {
      usdEgp,
      usdEgpChangePct,
      eurEgp,
      eurEgpChangePct,
      goldOunceUsd,
      goldOunceChangePct,
      gold24kEgp,
      gold21kEgp,
      gold18kEgp,
    };

    return {
      lastUpdated: slugDate || formatPublishedDate(pubDate),
      sourceTitle,
      dailySummaryText,
      breadth,
      indices: indices.length > 0 ? indices : this.defaultIndices(),
      sectors,
      topGainers,
      topLosers,
      mostTradedByValue,
      fxAndGold,
      stocksToWatch: stocksToWatch.slice(0, 6),
      status: 'LIVE',
    };
  }

  private parseMoverTable(html: string, sectionHeading: string): Egx0MoverItem[] {
    const list: Egx0MoverItem[] = [];
    const re = new RegExp(
      `<h2>${sectionHeading}<\\/h2>[\\s\\S]*?<table>[\\s\\S]*?<tbody>([\\s\\S]*?)<\\/tbody><\\/table>`,
      'i',
    );
    const tableMatch = html.match(re);
    if (!tableMatch) return list;

    const rows = tableMatch[1].match(/<tr>([\s\S]*?)<\/tr>/g) || [];
    for (const row of rows) {
      const linkMatch = row.match(/href="[^"]*\/stock\/([^"]+)"[^>]*>([^<]+)<\/a>/i);
      const symbol = linkMatch ? linkMatch[1] : '';
      const name = linkMatch ? decodeHtmlEntities(linkMatch[2]) : '';
      const code = symbol.replace('.EGX', '');

      const cols = (row.match(/<td[^>]*>([\s\S]*?)<\/td>/g) || []).map((c) =>
        stripHtmlTags(c),
      );
      if (cols.length >= 2) {
        list.push({
          code,
          name: name || cols[0],
          symbol: symbol || `${code}.EGX`,
          closeEGP: parseNum(cols[1]),
          changePct: parsePct(cols[2] || cols[1]),
          valueTradedEGP: cols[3],
        });
      }
    }
    return list;
  }

  private defaultIndices(): Egx0IndexRecord[] {
    return [
      {
        name: 'EGX30',
        symbol: 'EGX30.INDX',
        close: 50909.88,
        dayPct: -0.4,
        fiveDaysPct: 1.2,
        oneMonthPct: 0.5,
        ytdPct: 21.7,
      },
      {
        name: 'EGX70',
        symbol: 'EGX70.INDX',
        close: 17492.18,
        dayPct: -0.5,
        fiveDaysPct: 3.6,
        oneMonthPct: 2.8,
        ytdPct: 28.7,
      },
      {
        name: 'EGX100',
        symbol: 'EGX100.INDX',
        close: 23150.4,
        dayPct: -0.3,
        fiveDaysPct: 2.1,
        oneMonthPct: 1.9,
        ytdPct: 30.1,
      },
      {
        name: 'EGX33 Shariah',
        symbol: 'SHARIAH.INDX',
        close: 6088.89,
        dayPct: -0.1,
        fiveDaysPct: -2.1,
        oneMonthPct: 4.4,
        ytdPct: 32.4,
      },
    ];
  }

  private buildFallbackPayload(reason: string): Egx0FeedPayload {
    return {
      lastUpdated: '2026-12-03',
      sourceTitle: `EGX0 Feed Snapshot (${reason})`,
      dailySummaryText:
        "Egypt's benchmark EGX30 ended Thursday 3 December at 50,909.88 points, down 0.4%, while EGX70 fell 0.5%. Losers outnumbered gainers 146 to 60, and about EGP 7.73 billion of stock changed hands.",
      breadth: {
        tradedStocks: 230,
        advancers: 60,
        decliners: 146,
        unchanged: 24,
        pctAbove50d: 19,
        pctAbove200d: 42,
        totalTurnoverEGPText: 'EGP 7.73 billion',
        turnoverVsAverageText: '15% below 20-session average',
      },
      indices: this.defaultIndices(),
      sectors: [
        {
          sector: 'Telecom, Media & IT',
          averageChangePct: 1.5,
          advancers: 4,
          decliners: 1,
          valueTradedEGP: 'EGP 259M',
        },
        {
          sector: 'Non-Bank Financial Services',
          averageChangePct: 0.5,
          advancers: 17,
          decliners: 18,
          valueTradedEGP: 'EGP 1.33B',
        },
        {
          sector: 'Real Estate',
          averageChangePct: 0.1,
          advancers: 20,
          decliners: 22,
          valueTradedEGP: 'EGP 1.78B',
        },
        {
          sector: 'Basic Resources & Fertilizers',
          averageChangePct: -0.1,
          advancers: 5,
          decliners: 12,
          valueTradedEGP: 'EGP 374M',
        },
        {
          sector: 'Banks',
          averageChangePct: -0.6,
          advancers: 2,
          decliners: 9,
          valueTradedEGP: 'EGP 291M',
        },
      ],
      topGainers: [
        { code: 'ACAP', name: 'A Capital Holding', symbol: 'ACAP.EGX', closeEGP: 6.84, changePct: 12.9 },
        { code: 'VERT', name: 'Vertika for Industry & Trade', symbol: 'VERT.EGX', closeEGP: 3.85, changePct: 6.9 },
        { code: 'LUTS', name: 'Lotus for Agricultural Investments', symbol: 'LUTS.EGX', closeEGP: 0.67, changePct: 6.5 },
        { code: 'MAAL', name: 'Egyptian Gulf Marseilia', symbol: 'MAAL.EGX', closeEGP: 6.18, changePct: 5.6 },
        { code: 'RAYA', name: 'Raya Holding', symbol: 'RAYA.EGX', closeEGP: 6.06, changePct: 5.2 },
      ],
      topLosers: [
        { code: 'MPCI', name: 'Memphis Pharmaceuticals', symbol: 'MPCI.EGX', closeEGP: 314.33, changePct: -6.2 },
        { code: 'CRST', name: 'Creast Mark Contracting', symbol: 'CRST.EGX', closeEGP: 1.39, changePct: -6.1 },
        { code: 'ZEOT', name: 'Extracted Oils', symbol: 'ZEOT.EGX', closeEGP: 12.77, changePct: -4.1 },
        { code: 'GTWL', name: 'Golden Textiles & Wool', symbol: 'GTWL.EGX', closeEGP: 124.0, changePct: -3.3 },
      ],
      mostTradedByValue: [
        { code: 'CRST', name: 'Creast Mark Contracting', symbol: 'CRST.EGX', closeEGP: 1.39, changePct: -6.1, valueTradedEGP: 'EGP 668M' },
        { code: 'HRHO', name: 'EFG Holding', symbol: 'HRHO.EGX', closeEGP: 26.98, changePct: 2.5, valueTradedEGP: 'EGP 629M' },
        { code: 'ORAS', name: 'Orascom Construction', symbol: 'ORAS.EGX', closeEGP: 790.0, changePct: 3.5, valueTradedEGP: 'EGP 506M' },
        { code: 'TMGH', name: 'Talaat Moustafa Group (TMG)', symbol: 'TMGH.EGX', closeEGP: 79.24, changePct: 0.4, valueTradedEGP: 'EGP 262M' },
        { code: 'COMI', name: 'Commercial International Bank (CIB)', symbol: 'COMI.EGX', closeEGP: 124.25, changePct: -1.4, valueTradedEGP: 'EGP 203M' },
      ],
      fxAndGold: {
        usdEgp: 54.71,
        usdEgpChangePct: 1.0,
        eurEgp: 60.05,
        eurEgpChangePct: 1.1,
        goldOunceUsd: 3567.99,
        goldOunceChangePct: -0.2,
        gold24kEgp: 6276,
        gold21kEgp: 5491,
        gold18kEgp: 4707,
      },
      stocksToWatch: [],
      status: 'FALLBACK',
    };
  }
}
