import type { MarketRegion, NewsArticle, StockSnapshot } from '../shared/types.ts';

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
  const decodeOnce = (str: string) =>
    str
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
      );
  return decodeOnce(decodeOnce(input)).replace(/\u00A0/g, ' ').trim();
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
  if (!rawDate) return new Date().toISOString().slice(0, 19) + 'Z';
  const trimmed = rawDate.trim();
  // GDELT compact UTC timestamp: e.g. 20261217T113000Z or 20261217T113000
  const compactMatch = trimmed.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/);
  if (compactMatch) {
    return `${compactMatch[1]}-${compactMatch[2]}-${compactMatch[3]}T${compactMatch[4]}:${compactMatch[5]}:${compactMatch[6]}Z`;
  }
  const spaceDateMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})$/);
  if (spaceDateMatch) {
    return `${spaceDateMatch[1]}T${spaceDateMatch[2]}Z`;
  }
  const ts = Date.parse(trimmed);
  if (Number.isFinite(ts)) {
    return new Date(ts).toISOString().slice(0, 19) + 'Z';
  }
  return new Date().toISOString().slice(0, 19) + 'Z';
}

export function formatNewsTimestamp(
  publishedAt: string,
  language: 'en' | 'ar' = 'en',
  nowMs: number = Date.now(),
): string {
  if (!publishedAt) return '';
  const hasTime = publishedAt.includes('T') || /\d{2}:\d{2}/.test(publishedAt);
  const normalized = publishedAt.includes('T') ? publishedAt : publishedAt.replace(' ', 'T');
  const ts = Date.parse(normalized);
  if (!Number.isFinite(ts)) return publishedAt;

  const datePart = new Date(ts).toISOString().slice(0, 10);
  if (!hasTime) return datePart;

  const hm = new Date(ts).toISOString().slice(11, 16);
  const diffMin = Math.round((nowMs - ts) / 60_000);
  if (diffMin >= 0 && diffMin < 60) {
    const rel = language === 'ar' ? (diffMin <= 1 ? 'الآن' : `منذ ${diffMin} د`) : diffMin <= 1 ? 'Just now' : `${diffMin}m ago`;
    return `${rel} · ${datePart} ${hm} UTC`;
  }
  if (diffMin >= 60 && diffMin < 24 * 60) {
    const hrs = Math.floor(diffMin / 60);
    const rel = language === 'ar' ? `منذ ${hrs} س` : `${hrs}h ago`;
    return `${rel} · ${datePart} ${hm} UTC`;
  }
  return `${datePart} ${hm} UTC`;
}

const SECTOR_KEYWORDS: [string, string[]][] = [
  [
    'Banks',
    [
      'bank', 'cbe', 'fed', 'fomc', 'federal reserve', 'central bank', 'rbi', 'pboc', 'sama', 'boj', 'boe', 'hkma',
      'credit', 'interest rate', 'treasury', 'yield', 'cib', 'jpmorgan', 'al rajhi', 'hdfc', 'hsbc', 'mufg', 'barclays',
      'بنك', 'البنك المركزي', 'مصرف', 'فائدة', 'الراجحي',
    ],
  ],
  [
    'Technology & Semiconductors',
    [
      'ai ', 'artificial intelligence', 'nvidia', 'apple', 'microsoft', 'alphabet', 'google',
      'semiconductor', 'chip', 'cloud', 'software', 'tcs', 'infosys', 'tencent', 'alibaba',
      'telecom', 'fintech', 'digital', 'mobile', 'fawry', 'e-finance', 'stc',
      'اتصالات', 'فوري', 'تكنولوجيا', 'ذكاء اصطناعي',
    ],
  ],
  [
    'Real Estate',
    [
      'real estate', 'property', 'housing', 'development', 'talaat', 'madinet', 'palm hills',
      'emaar', 'aldar', 'orascom', 'dar al arkan',
      'عقار', 'عقارات', 'طلعت مصطفى', 'بالم هيلز', 'إعمار', 'الدار',
    ],
  ],
  [
    'Energy & Support Services',
    [
      'gas', 'oil', 'brent', 'wti', 'opec', 'aramco', 'adnoc', 'energy', 'power', 'solar',
      'petrol', 'exxon', 'reliance', 'طاقة', 'بترول', 'غاز', 'كهرباء', 'أرامكو', 'أدنوك', 'نفط',
    ],
  ],
  [
    'Basic Resources & Materials',
    [
      'gold', 'silver', 'copper', 'fertilizer', 'steel', 'aluminum', 'commodity', 'mopco',
      'abu qir', 'sidi kerir', 'ezz steel', 'sabic', 'maaden', 'mining',
      'أسمدة', 'حديد', 'موبكو', 'أبو قير', 'سابك', 'معادن', 'ذهب',
    ],
  ],
  [
    'Consumer & Healthcare',
    [
      'food', 'beverage', 'tobacco', 'retail', 'consumer', 'pharma', 'healthcare', 'amazon',
      'tesla', 'ev ', 'byd', 'moutai', 'eastern', 'juhayna', 'edita',
      'أغذية', 'الشرقية للدخان', 'جهينة', 'إيديتا', 'تجزئة', 'دواء',
    ],
  ],
  [
    'Financial Services',
    [
      'efg', 'hermes', 'beltone', 'ci capital', 'leasing', 'insurance', 'etf', 'ipo',
      'hedge fund', 'private equity', 'ihc', 'هيرميس', 'بلتون', 'سي آي كابيتال', 'تأمين',
    ],
  ],
];

const REGIONAL_ALIASES: Record<MarketRegion, Record<string, string[]>> = {
  EGX: {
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
  },
  US: {
    'NVDA.US': ['nvidia', 'geforce', 'blackwell'],
    'AAPL.US': ['apple', 'iphone', 'cupertino'],
    'MSFT.US': ['microsoft', 'azure', 'copilot'],
    'AMZN.US': ['amazon', 'aws'],
    'GOOGL.US': ['alphabet', 'google', 'gemini'],
    'META.US': ['meta platforms', 'facebook', 'instagram'],
    'TSLA.US': ['tesla', 'elon musk'],
    'JPM.US': ['jpmorgan', 'jp morgan', 'jamie dimon'],
    'XOM.US': ['exxon', 'exxonmobil'],
    'AVGO.US': ['broadcom'],
  },
  SA: {
    '2222.SR': ['aramco', 'saudi aramco', 'أرامكو'],
    '1120.SR': ['al rajhi', 'alrajhi', 'الراجحي'],
    '1180.SR': ['saudi national bank', 'snb', 'الأهلي السعودي'],
    '2010.SR': ['sabic', 'سابك'],
    '7010.SR': ['stc', 'saudi telecom', 'إس تي سي', 'الاتصالات السعودية'],
    '1211.SR': ['maaden', "ma'aden", 'معادن'],
    '2082.SR': ['acwa power', 'أكوا باور'],
  },
  UAE: {
    'EMAAR.AE': ['emaar', 'إعمار'],
    'FAB.AE': ['first abu dhabi', 'أبوظبي الأول'],
    'IHC.AE': ['ihc', 'international holding company', 'العالمية القابضة'],
    'ADNOCDIST.AE': ['adnoc', 'أدنوك'],
    'ALDAR.AE': ['aldar', 'الدار العقارية'],
    'DIB.AE': ['dubai islamic bank', 'دبي الإسلامي'],
    'EMIRATESNBD.AE': ['emirates nbd', 'الإمارات دبي الوطني'],
  },
  CN: {
    '600519.SS': ['kweichow moutai', 'moutai'],
    '300750.SZ': ['catl', 'contemporary amperex'],
    '601398.SS': ['icbc'],
    '002594.SZ': ['byd'],
    '600036.SS': ['china merchants bank'],
  },
  HK: {
    '0700.HK': ['tencent', 'wechat'],
    '9988.HK': ['alibaba', 'jack ma'],
    '1211.HK': ['byd'],
    '3690.HK': ['meituan'],
    '0005.HK': ['hsbc'],
    '1299.HK': ['aia group', 'aia'],
    '9618.HK': ['jd.com'],
  },
  JP: {
    '7203.T': ['toyota', 'toyota motor'],
    '6758.T': ['sony', 'playstation'],
    '9984.T': ['softbank', 'masayoshi son'],
    '8035.T': ['tokyo electron'],
    '9983.T': ['fast retailing', 'uniqlo'],
    '8306.T': ['mitsubishi ufj', 'mufg'],
    '6861.T': ['keyence'],
  },
  IN: {
    'RELIANCE.NS': ['reliance industries', 'mukesh ambani', 'reliance'],
    'TCS.NS': ['tata consultancy', 'tcs'],
    'HDFCBANK.NS': ['hdfc bank', 'hdfc'],
    'INFY.NS': ['infosys'],
    'ICICIBANK.NS': ['icici bank', 'icici'],
    'SBIN.NS': ['state bank of india', 'sbi'],
    'BHARTIARTL.NS': ['bharti airtel', 'airtel'],
  },
  UK: {
    'AZN.L': ['astrazeneca'],
    'SHEL.L': ['shell', 'royal dutch shell'],
    'HSBA.L': ['hsbc'],
    'BP.L': ['bp plc', 'british petroleum'],
    'ULVR.L': ['unilever'],
    'RIO.L': ['rio tinto'],
    'BARC.L': ['barclays'],
  },
};

const STOPWORD_CODES = new Set([
  'EGX', 'CBE', 'EGP', 'USD', 'EUR', 'GDP', 'IPO', 'ETF', 'NEWS', 'INFO', 'ARAB', 'MISR', 'EAST',
  'EGYPT', 'CAIRO', 'NYSE', 'NASDAQ', 'FED', 'FOMC', 'SEC', 'TASI', 'SAMA', 'DFM', 'ADX', 'UAE',
  'PBOC', 'CSI', 'NSE', 'BSE', 'RBI', 'SEBI', 'SAR', 'AED', 'CNY', 'INR', 'AI', 'IT', 'US', 'UK',
]);

export function matchRegionSymbolsInText(
  text: string,
  stocks: StockSnapshot[],
  region: MarketRegion = 'EGX',
  htmlContent = '',
): string[] {
  const found = new Set<string>();

  // 1. Direct /stock/CODE links (EGX0 RSS feeds)
  if (htmlContent) {
    const linkMatches = htmlContent.matchAll(/\/stock\/([A-Z0-9]{2,12}\.EGX)/gi);
    for (const m of linkMatches) {
      found.add(m[1].toUpperCase());
    }
  }

  const lower = text.toLowerCase();

  // 2. Explicit regional ticker suffixes (.EGX, .CA, .US, .SR, .AE, .SS, .SZ, .HK, .T, .NS, .L)
  const tickerMatches = text.matchAll(/\b([A-Z0-9]{2,10})\.(EGX|CA|US|SR|AE|SS|SZ|HK|T|NS|L)\b/g);
  for (const m of tickerMatches) {
    const suf = m[2] === 'CA' ? 'EGX' : m[2];
    found.add(`${m[1]}.${suf}`);
  }

  // 3. Curated company aliases for the requested region
  const regionAliases = REGIONAL_ALIASES[region] ?? {};
  for (const [sym, aliases] of Object.entries(regionAliases)) {
    if (aliases.some((alias) => lower.includes(alias))) {
      found.add(sym);
    }
  }

  // 4. Match against active region stock universe
  for (const s of stocks) {
    if (found.size >= 6) break;
    if (s.code.length >= 3 && !STOPWORD_CODES.has(s.code) && !/^\d+$/.test(s.code)) {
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
      .replace(/\(.*?\)|\b(?:S\.?A\.?E\.?|Co\.?|Company|Holding|Holdings|For|Group|Corp\.?|Inc\.?|Ltd\.?|PLC|Egypt|Industries)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    if (cleanName.length >= 6 && lower.includes(cleanName)) {
      found.add(s.symbol);
    }
  }

  return Array.from(found).slice(0, 6);
}

export function matchEgxSymbolsInText(
  text: string,
  stocks: StockSnapshot[],
  htmlContent = '',
): string[] {
  return matchRegionSymbolsInText(text, stocks, 'EGX', htmlContent);
}

export function classifyNewsSentimentAndSector(
  text: string,
  toneHint: number | null = null,
): { sentimentLabel: NewsArticle['sentimentLabel']; relatedSector: string; tone: number | null } {
  const lower = text.toLowerCase();
  const positiveTerms = [
    'surge', 'surges', 'gain', 'gains', 'rally', 'rises', 'rose', 'growth', 'profit', 'profits',
    'dividend', 'record', 'high', 'expansion', 'deal', 'investment', 'upgrade', 'bullish', 'jumps',
    'soars', 'beats', 'outperform', 'ارتفاع', 'صعود', 'نمو', 'أرباح', 'توزيعات', 'استثمار', 'صفقة', 'انتعاش',
  ];
  const negativeTerms = [
    'drop', 'drops', 'fall', 'falls', 'fell', 'decline', 'loss', 'losses', 'crisis', 'deficit',
    'slump', 'down', 'downgrade', 'warning', 'halt', 'suspend', 'pressure', 'bearish', 'plunges',
    'tumbles', 'cut', 'miss', 'انخفاض', 'هبوط', 'تراجع', 'خسائر', 'أزمة', 'عجز', 'إيقاف', 'ضغوط',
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

export const SECTOR_ARABIC_NAMES: Record<string, string> = {
  Banks: 'البنوك والمصارف',
  'Banking & Financial Services': 'البنوك والخدمات المالية',
  'Financial Services': 'الخدمات المالية غير المصرفية',
  'Non-bank Financial Services': 'الخدمات المالية غير المصرفية',
  'Technology & Semiconductors': 'التكنولوجيا والاتصالات والرقائق',
  'Technology, AI & Media': 'التكنولوجيا والذكاء الاصطناعي والإعلام',
  'Telecom, Media & IT': 'الاتصالات وتقنية المعلومات',
  'Real Estate': 'التطوير العقاري والإسكان',
  'Real Estate & Construction': 'العقارات والإنشاءات',
  'Contracting & Construction Eng': 'المقاولات والإنشاءات الهندسية',
  'Energy & Support Services': 'الطاقة والنفط والخدمات البترولية',
  'Energy, Oil & Utilities': 'الطاقة والنفط والمرافق',
  'Basic Resources & Materials': 'الموارد الأساسية والتعدين والأسمدة',
  'Basic Materials & Chemicals': 'المواد الأساسية والكيماويات',
  'Consumer & Healthcare': 'السلع الاستهلاكية والرعاية الصحية',
  'Consumer, Retail & Food': 'التجزئة والأغذية والمشروبات',
  'Food, Beverages & Tobacco': 'الأغذية والمشروبات',
  'Healthcare & Pharmaceuticals': 'الرعاية الصحية والأدوية',
  'Health Care & Pharma': 'الرعاية الصحية والأدوية',
  'Industrial Goods & Services': 'السلع والخدمات الصناعية',
  'Transportation & Logistics': 'النقل والشحن والخدمات اللوجستية',
  'Shipping & Transportation': 'الشحن والنقل البحري',
  'Trade & Distributors': 'التجارة والتوزيع',
  'Textiles & Durables': 'المنسوجات والسلع المعمرة',
  'Travel & Tourism': 'السياحة والفنادق',
  Telecommunications: 'الاتصالات',
  Utilities: 'المرافق العامة',
  'Macro & Broad Market': 'الاقتصاد الكلي وأخبار السوق العامة',
};

export function translateSectorAr(sector: string): string {
  const clean = (sector || '').trim();
  if (!clean) return 'الاقتصاد الكلي وأخبار السوق العامة';
  if (SECTOR_ARABIC_NAMES[clean]) return SECTOR_ARABIC_NAMES[clean];
  const lower = clean.toLowerCase();
  for (const [k, v] of Object.entries(SECTOR_ARABIC_NAMES)) {
    if (lower.includes(k.toLowerCase()) || k.toLowerCase().includes(lower)) {
      return v;
    }
  }
  return clean;
}

export function categorizeNewsSource(
  domain: string,
  dataSource: string = '',
): 'government' | 'local' | 'global' {
  const d = (domain + ' ' + dataSource).toLowerCase();
  if (
    d.includes('sec.gov') ||
    d.includes('federalreserve') ||
    d.includes('treasury.gov') ||
    d.includes('cftc.gov') ||
    d.includes('finra.org') ||
    d.includes('cbe.org.eg') ||
    d.includes('fra.gov.eg') ||
    d.includes('cma.org.sa') ||
    d.includes('sama.gov.sa') ||
    d.includes('sca.gov.ae') ||
    d.includes('centralbank.ae') ||
    d.includes('pbc.gov.cn') ||
    d.includes('csrc.gov.cn') ||
    d.includes('hkma.gov.hk') ||
    d.includes('sfc.hk') ||
    d.includes('boj.or.jp') ||
    d.includes('fsa.go.jp') ||
    d.includes('rbi.org.in') ||
    d.includes('sebi.gov.in') ||
    d.includes('bankofengland') ||
    d.includes('fca.org.uk') ||
    d.includes('regulatory') ||
    d.includes('government') ||
    d.includes('central bank') ||
    d.includes('الهيئة') ||
    d.includes('المركزي') ||
    d.includes('الحكومة')
  ) {
    return 'government';
  }

  if (
    d.includes('bloomberg') ||
    d.includes('reuters') ||
    d.includes('ft.com') ||
    d.includes('financial times') ||
    d.includes('cnbc') ||
    d.includes('yahoo') ||
    d.includes('forbes') ||
    d.includes('investing.com') ||
    d.includes('tradingview') ||
    d.includes('apnews') ||
    d.includes('cnn') ||
    d.includes('gdelt') ||
    d.includes('global')
  ) {
    return 'global';
  }

  return 'local';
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
    if (lowerTitle.includes('dividend') || lowerTitle.includes('earnings') || lowerTitle.includes('أرباح') || lowerTitle.includes('توزيعات')) {
      importanceScore += 6;
    }
    if (
      lowerTitle.includes('cbe') ||
      lowerTitle.includes('central bank') ||
      lowerTitle.includes('federal reserve') ||
      lowerTitle.includes('fed ') ||
      lowerTitle.includes('rbi') ||
      lowerTitle.includes('pboc') ||
      lowerTitle.includes('sama') ||
      lowerTitle.includes('البنك المركزي') ||
      lowerTitle.includes('interest rate') ||
      lowerTitle.includes('فائدة')
    ) {
      importanceScore += 7;
    }
    if (lowerTitle.includes('acquisition') || lowerTitle.includes('deal') || lowerTitle.includes('صفقة') || lowerTitle.includes('استحواذ')) {
      importanceScore += 6;
    }
    if (
      lowerTitle.includes('egx30') ||
      lowerTitle.includes('s&p 500') ||
      lowerTitle.includes('nasdaq') ||
      lowerTitle.includes('tadawul') ||
      lowerTitle.includes('nifty') ||
      lowerTitle.includes('csi 300') ||
      lowerTitle.includes('hang seng') ||
      lowerTitle.includes('nikkei') ||
      lowerTitle.includes('topix') ||
      lowerTitle.includes('ftse') ||
      lowerTitle.includes('بورصة')
    ) {
      importanceScore += 3;
    }

    scored.push({ article: art, score: importanceScore });
  }

  const toTs = (raw: string): number => {
    const norm = raw.includes('T') ? raw : raw.replace(' ', 'T');
    const ms = Date.parse(norm);
    return Number.isFinite(ms) ? ms : 0;
  };

  return scored
    .sort((a, b) => {
      const tsA = toTs(a.article.publishedAt);
      const tsB = toTs(b.article.publishedAt);
      const minA = Math.floor(tsA / 60_000);
      const minB = Math.floor(tsB / 60_000);
      if (minB !== minA) return minB - minA;
      if (b.score !== a.score) return b.score - a.score;
      return b.article.publishedAt.localeCompare(a.article.publishedAt);
    })
    .map((s) => s.article);
}
