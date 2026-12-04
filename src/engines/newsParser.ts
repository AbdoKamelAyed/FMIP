import type { NewsArticle, StockSnapshot } from '../shared/types.ts';

export interface ParsedRssItem {
  title: string;
  link: string;
  pubDate: string;
  sourceDomain: string;
  description: string;
  contentHtml: string;
}

const HTML_ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
  '&ndash;': '–',
  '&mdash;': '—',
  '&rsquo;': '’',
  '&lsquo;': '‘',
  '&rdquo;': '”',
  '&ldquo;': '“',
};

export function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(
      /&(?:amp|lt|gt|quot|#39|apos|nbsp|ndash|mdash|rsquo|lsquo|rdquo|ldquo);/g,
      (entity) => HTML_ENTITIES[entity] ?? entity,
    )
    .trim();
}

export function stripHtmlTags(html: string): string {
  return decodeHtmlEntities(html)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseRssItems(xml: string, defaultDomain = 'rss'): ParsedRssItem[] {
  if (!xml || typeof xml !== 'string') return [];
  const rawItems = xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) ?? [];
  const parsed: ParsedRssItem[] = [];

  const extractTag = (block: string, tag: string): string => {
    const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i');
    const m = block.match(re);
    return m ? m[1].trim() : '';
  };

  for (const item of rawItems) {
    const rawTitle = extractTag(item, 'title');
    const rawLink = extractTag(item, 'link');
    const pubDate = decodeHtmlEntities(extractTag(item, 'pubDate'));
    const rawSource = extractTag(item, 'source');
    const rawDesc = extractTag(item, 'description');
    const rawContent = extractTag(item, 'content:encoded');

    const title = stripHtmlTags(rawTitle);
    const link = decodeHtmlEntities(rawLink).replace(/\s+/g, '');
    if (!title || !link) continue;

    let domain = stripHtmlTags(rawSource);
    if (!domain) {
      const urlAttr = rawSource.match(/url=["']([^"']+)["']/i)?.[1];
      if (urlAttr) {
        try {
          domain = new URL(urlAttr).hostname.replace(/^www\./, '');
        } catch {
          domain = '';
        }
      }
    }
    if (!domain) {
      try {
        domain = new URL(link).hostname.replace(/^www\./, '');
      } catch {
        domain = defaultDomain;
      }
    }

    parsed.push({
      title,
      link,
      pubDate,
      sourceDomain: domain || defaultDomain,
      description: stripHtmlTags(rawDesc),
      contentHtml: rawContent || rawDesc,
    });
  }

  return parsed;
}

export function formatPublishedDate(rawDate: string): string {
  if (!rawDate) return new Date().toISOString().slice(0, 10);
  const compactMatch = rawDate.match(/^(\d{4})(\d{2})(\d{2})T/);
  if (compactMatch) {
    return `${compactMatch[1]}-${compactMatch[2]}-${compactMatch[3]}`;
  }
  const ts = Date.parse(rawDate);
  if (Number.isFinite(ts)) {
    return new Date(ts).toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

const SECTOR_KEYWORDS: [string, string[]][] = [
  ['Banks', ['bank', 'cbe', 'central bank', 'credit', 'interest rate', 'cib', 'بنك', 'البنك المركزي', 'مصرف', 'فائدة']],
  ['Real Estate', ['real estate', 'property', 'housing', 'development', 'talaat', 'madinet', 'palm hills', 'emaar', 'orascom', 'عقار', 'عقارات', 'طلعت مصطفى', 'بالم هيلز', 'إعمار']],
  ['Energy & Support Services', ['gas', 'oil', 'energy', 'power', 'solar', 'petrol', 'طاقة', 'بترول', 'غاز', 'كهرباء']],
  ['Basic Resources & Fertilizers', ['fertilizer', 'steel', 'aluminum', 'commodity', 'mopco', 'abu qir', 'sidi kerir', 'ezz steel', 'أسمدة', 'حديد', 'موبكو', 'أبو قير']],
  ['Telecom, Media & IT', ['telecom', 'fintech', 'digital', 'mobile', 'vodafone', 'fawry', 'e-finance', 'اتصالات', 'فوري', 'تكنولوجيا']],
  ['Food, Beverages & Tobacco', ['food', 'beverage', 'tobacco', 'eastern', 'juhayna', 'edita', 'domty', 'أغذية', 'الشرقية للدخان', 'جهينة', 'إيديتا']],
  ['Non-Bank Financial Services', ['efg', 'hermes', 'beltone', 'ci capital', 'leasing', 'insurance', 'هيرميس', 'بلتون', 'سي آي كابيتال', 'تأمين']],
];

const EXTRA_ALIASES: Record<string, string[]> = {
  'COMI.EGX': ['commercial international bank', 'cib egypt', 'التجاري الدولي'],
  'TMGH.EGX': ['talaat moustafa', 'tmg holding', 'طلعت مصطفى'],
  'ETEL.EGX': ['telecom egypt', 'المصرية للاتصالات'],
  'ABUK.EGX': ['abu qir', 'abou kir', 'أبو قير للأسمدة'],
  'MFPC.EGX': ['mopco', 'misr fertilizers', 'موبكو'],
  'FWRY.EGX': ['fawry', 'فوري'],
  'HRHO.EGX': ['efg holding', 'efg hermes', 'هيرميس'],
  'ORAS.EGX': ['orascom construction', 'أوراسكوم للإنشاء'],
  'SWDY.EGX': ['elsewedy', 'el sewedy', 'السويدي اليكتريك', 'السويدي'],
  'EAST.EGX': ['eastern company', 'الشرقية للدخان'],
  'EMFD.EGX': ['emaar misr', 'إعمار مصر'],
  'PHDC.EGX': ['palm hills', 'بالم هيلز'],
  'EFIH.EGX': ['e-finance', 'اي فاينانس'],
  'BTFH.EGX': ['beltone', 'بلتون'],
  'JUFO.EGX': ['juhayna', 'جهينة'],
  'EFID.EGX': ['edita', 'إيديتا'],
  'AMOC.EGX': ['amoc', 'alexandria mineral oils', 'أموك'],
  'SKPC.EGX': ['sidpec', 'sidi kerir', 'سيدي كرير'],
  'MASR.EGX': ['madinet masr', 'مدينة مصر'],
  'HELI.EGX': ['heliopolis housing', 'مصر الجديدة للإسكان'],
  'EKHO.EGX': ['egypt kuwait holding', 'القابضة المصرية الكويتية'],
  'CCAP.EGX': ['qalaa', 'citadel capital', 'القلعة'],
};

const STOPWORD_CODES = new Set(['EGX', 'CBE', 'EGP', 'USD', 'EUR', 'GDP', 'IPO', 'ETF', 'NEWS', 'INFO', 'ARAB', 'MISR', 'EAST', 'EGYPT', 'CAIRO']);

export function matchEgxSymbolsInText(
  text: string,
  stocks: StockSnapshot[],
  htmlContent = '',
): string[] {
  const found = new Set<string>();

  // 1. Direct /stock/CODE.EGX links (common in EGX0 feeds)
  if (htmlContent) {
    const linkMatches = htmlContent.matchAll(/\/stock\/([A-Z0-9]{2,12}\.EGX)/gi);
    for (const m of linkMatches) {
      found.add(m[1].toUpperCase());
    }
  }

  const lower = text.toLowerCase();

  // 2. Explicit CODE.EGX or CODE.CA ticker mentions
  const tickerMatches = text.matchAll(/\b([A-Z]{3,6})\.(?:EGX|CA)\b/g);
  for (const m of tickerMatches) {
    found.add(`${m[1]}.EGX`);
  }

  // 3. Curated prominent EGX company aliases (EN + AR)
  for (const [sym, aliases] of Object.entries(EXTRA_ALIASES)) {
    if (aliases.some((alias) => lower.includes(alias))) {
      found.add(sym);
    }
  }

  // 4. Match against full 264-stock archive (name, Arabic name, and uppercase standalone codes)
  for (const s of stocks) {
    if (found.size >= 6) break;
    if (s.code.length >= 4 && !STOPWORD_CODES.has(s.code)) {
      const codeRe = new RegExp(`\\b${s.code}\\b`);
      if (codeRe.test(text)) {
        found.add(s.symbol);
        continue;
      }
    }
    if (s.nameAr && s.nameAr.length >= 5 && text.includes(s.nameAr)) {
      found.add(s.symbol);
      continue;
    }
    const cleanName = s.name
      .replace(/\(.*?\)|\b(?:S\.?A\.?E\.?|Co\.?|Company|Holding|For|Group|Egypt)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    if (cleanName.length >= 8 && lower.includes(cleanName)) {
      found.add(s.symbol);
    }
  }

  return Array.from(found).slice(0, 6);
}

export function classifyNewsSentimentAndSector(
  text: string,
  toneHint: number | null = null,
): { sentimentLabel: NewsArticle['sentimentLabel']; relatedSector: string; tone: number | null } {
  const lower = text.toLowerCase();
  const positiveTerms = [
    'surge', 'surges', 'gain', 'gains', 'rally', 'rises', 'rose', 'growth', 'profit', 'profits',
    'dividend', 'record', 'high', 'expansion', 'deal', 'investment', 'upgrade', 'bullish', 'jumps',
    'ارتفاع', 'صعود', 'نمو', 'أرباح', 'توزيعات', 'استثمار', 'صفقة', 'انتعاش',
  ];
  const negativeTerms = [
    'drop', 'drops', 'fall', 'falls', 'fell', 'decline', 'loss', 'losses', 'crisis', 'deficit',
    'slump', 'down', 'downgrade', 'warning', 'halt', 'suspend', 'pressure', 'bearish',
    'انخفاض', 'هبوط', 'تراجع', 'خسائر', 'أزمة', 'عجز', 'إيقاف', 'ضغوط',
  ];

  let score = 0;
  for (const w of positiveTerms) if (lower.includes(w)) score += 1;
  for (const w of negativeTerms) if (lower.includes(w)) score -= 1;

  let sentimentLabel: NewsArticle['sentimentLabel'] = 'NEUTRAL';
  if (toneHint !== null) {
    sentimentLabel = toneHint > 1.0 ? 'POSITIVE' : toneHint < -1.0 ? 'NEGATIVE' : 'NEUTRAL';
  } else if (score > 0) {
    sentimentLabel = 'POSITIVE';
  } else if (score < 0) {
    sentimentLabel = 'NEGATIVE';
  }

  let relatedSector = 'Macro & Broad Market';
  for (const [sec, kws] of SECTOR_KEYWORDS) {
    if (kws.some((k) => lower.includes(k))) {
      relatedSector = sec;
      break;
    }
  }

  const computedTone = toneHint !== null ? toneHint : score !== 0 ? Number((score * 1.5).toFixed(2)) : 0;
  return { sentimentLabel, relatedSector, tone: computedTone };
}

export function deduplicateAndSortNews(articles: NewsArticle[]): NewsArticle[] {
  const titleCounts = new Map<string, number>();
  for (const art of articles) {
    const key = art.title
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 48);
    titleCounts.set(key, (titleCounts.get(key) ?? 0) + 1);
  }

  const seenUrls = new Set<string>();
  const seenNormTitles = new Set<string>();
  const scored: { article: NewsArticle; score: number }[] = [];

  for (const art of articles) {
    const normUrl = art.url.trim().toLowerCase();
    const normTitle = art.title
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 48);

    if (seenUrls.has(normUrl) || seenNormTitles.has(normTitle)) continue;
    seenUrls.add(normUrl);
    seenNormTitles.add(normTitle);

    const repetitionCount = titleCounts.get(normTitle) ?? 1;
    let importanceScore = repetitionCount * 4;

    if (art.relatedSymbols.length > 0) importanceScore += 4;
    const lowerTitle = art.title.toLowerCase();
    if (lowerTitle.includes('dividend') || lowerTitle.includes('أرباح') || lowerTitle.includes('توزيعات')) importanceScore += 6;
    if (lowerTitle.includes('cbe') || lowerTitle.includes('central bank') || lowerTitle.includes('البنك المركزي') || lowerTitle.includes('interest rate') || lowerTitle.includes('فائدة')) importanceScore += 7;
    if (lowerTitle.includes('acquisition') || lowerTitle.includes('deal') || lowerTitle.includes('صفقة') || lowerTitle.includes('استحواذ')) importanceScore += 6;
    if (lowerTitle.includes('egx30') || lowerTitle.includes('بورصة')) importanceScore += 3;

    scored.push({ article: art, score: importanceScore });
  }

  return scored
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.article.publishedAt.localeCompare(a.article.publishedAt);
    })
    .map((s) => s.article);
}
