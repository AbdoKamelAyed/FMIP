import type { DetectedEvent, MarketRegion, NewsArticle, StockSnapshot } from '../shared/types.ts';

export type DensityMode = 'compact' | 'standard' | 'expanded';

export type WorkspacePanelId =
  | 'KPI_STRIP'
  | 'HERO_CHART'
  | 'MARKET_HEATMAP'
  | 'SECTOR_CHART'
  | 'TOP_MOVERS'
  | 'MOST_ACTIVE'
  | 'INTELLIGENCE_FEED'
  | 'NEWS_WIRE'
  | 'MARKET_MECHANICS';

export interface WorkspaceLayoutConfig {
  id: string;
  name: string;
  nameAr: string;
  description: string;
  descriptionAr: string;
  panels: WorkspacePanelId[];
  isPreset?: boolean;
}

export interface PriceAlertRule {
  id: string;
  symbol: string;
  condition: 'ABOVE' | 'BELOW' | 'PCT_CHANGE_ABS';
  threshold: number;
  currency: string;
  active: boolean;
  note?: string;
  createdAt: string;
  triggeredAt?: string;
  triggeredValue?: number;
}

export interface HeatmapTile {
  symbol: string;
  code: string;
  name: string;
  nameAr: string;
  sector: string;
  close: number;
  currency: string;
  changePct: number;
  change5dPct: number;
  weightValue: number;
  weightSharePct: number;
  bucket: 'STRONG_UP' | 'UP' | 'FLAT' | 'DOWN' | 'STRONG_DOWN';
}

export interface MergedNewsArticle extends NewsArticle {
  duplicateCount: number;
  relatedPublishers: string[];
  collectedAt: string;
  verificationStatus: 'REGULATORY_VERIFIED' | 'WIRE_VERIFIED' | 'AGGREGATED';
}

export interface EnrichedIntelligenceSignal {
  id: string;
  symbol: string;
  name: string;
  classification:
    | 'VOLUME_ANOMALY'
    | 'BREAKOUT_EXTREME'
    | 'TREND_ALIGNMENT'
    | 'PRICE_SHOCK'
    | 'INCOME_YIELD';
  impactLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  affectedMarket: MarketRegion;
  metricLabel: string;
  metricValue: number;
  confidencePct: number;
  detectedAt: string;
  sourceReference: string;
  supportingEvidence: string;
  relatedNewsHeadline?: string;
  relatedNewsUrl?: string;
}

export const ALL_WORKSPACE_PANELS: {
  id: WorkspacePanelId;
  labelEn: string;
  labelAr: string;
}[] = [
  { id: 'KPI_STRIP', labelEn: 'Market Telemetry Strip', labelAr: 'شريط المؤشرات الفورية' },
  { id: 'HERO_CHART', labelEn: 'Benchmark & Instrument Chart', labelAr: 'الشارت الرئيسي للمؤشر' },
  { id: 'MARKET_HEATMAP', labelEn: 'Market & Sector Heatmap', labelAr: 'خريطة حرارة السوق' },
  { id: 'SECTOR_CHART', labelEn: 'Sector Dispersion Chart', labelAr: 'مقارنة أداء القطاعات' },
  { id: 'TOP_MOVERS', labelEn: 'Top Daily Movers', labelAr: 'الأسهم الأكثر تحركاً' },
  { id: 'MOST_ACTIVE', labelEn: 'Most Active by Liquidity', labelAr: 'الأكثر تداولاً بالسيولة' },
  { id: 'INTELLIGENCE_FEED', labelEn: 'Financial Intelligence Feed', labelAr: 'تدفق التنبيهات والذكاء المالي' },
  { id: 'NEWS_WIRE', labelEn: 'Regional News Wire', labelAr: 'موجز الأخبار المالي' },
  { id: 'MARKET_MECHANICS', labelEn: 'Session Mechanics & Rules', labelAr: 'قواعد الجلسة والتسوية' },
];

export function getDefaultWorkspaces(): WorkspaceLayoutConfig[] {
  return [
    {
      id: 'global-markets',
      name: 'Global Markets',
      nameAr: 'الأسواق العالمية',
      description: 'Multi-asset overview, benchmark curve, heatmap, breadth & wire',
      descriptionAr: 'نظرة شاملة على المؤشرات وخريطة الحرارة والقطاعات والأخبار',
      panels: [
        'KPI_STRIP',
        'HERO_CHART',
        'SECTOR_CHART',
        'MARKET_HEATMAP',
        'TOP_MOVERS',
        'MOST_ACTIVE',
        'INTELLIGENCE_FEED',
        'NEWS_WIRE',
        'MARKET_MECHANICS',
      ],
      isPreset: true,
    },
    {
      id: 'trading-desk',
      name: 'Trading Desk',
      nameAr: 'مكتب التداول',
      description: 'High-density tape, active liquidity, price shocks & live chart',
      descriptionAr: 'تركيز عالٍ على الشارت والسيولة والأكثر تحركاً والإشارات',
      panels: ['KPI_STRIP', 'HERO_CHART', 'TOP_MOVERS', 'MOST_ACTIVE', 'INTELLIGENCE_FEED', 'NEWS_WIRE'],
      isPreset: true,
    },
    {
      id: 'technical-analysis',
      name: 'Technical Analysis',
      nameAr: 'التحليل الفني',
      description: 'Price trajectory, breadth dispersion, anomaly signals & heatmap',
      descriptionAr: 'مسار الأسعار وخريطة الحرارة وإشارات الاختراق والمتوسطات',
      panels: ['HERO_CHART', 'KPI_STRIP', 'MARKET_HEATMAP', 'INTELLIGENCE_FEED', 'TOP_MOVERS'],
      isPreset: true,
    },
    {
      id: 'fundamental-research',
      name: 'Fundamental Research',
      nameAr: 'التحليل الأساسي',
      description: 'Sector breakdown, capitalization heatmap, liquidity & filings wire',
      descriptionAr: 'تحليل القطاعات وخريطة القيمة السوقية والأخبار التنظيمية',
      panels: ['KPI_STRIP', 'MARKET_HEATMAP', 'SECTOR_CHART', 'MOST_ACTIVE', 'NEWS_WIRE'],
      isPreset: true,
    },
    {
      id: 'quantitative-research',
      name: 'Quantitative Research',
      nameAr: 'الأبحاث الكمية',
      description: 'Statistical anomalies, sector dispersion, liquidity distribution',
      descriptionAr: 'الشذوذ الإحصائي وتوزيع السيولة والمؤشرات القياسية',
      panels: ['KPI_STRIP', 'INTELLIGENCE_FEED', 'SECTOR_CHART', 'HERO_CHART', 'MOST_ACTIVE'],
      isPreset: true,
    },
    {
      id: 'economic-intelligence',
      name: 'Economic Intelligence',
      nameAr: 'الذكاء الاقتصادي',
      description: 'FX rates, central bank policy, market rules & macro wire',
      descriptionAr: 'أسعار الصرف والسياسة النقدية وقواعد الأسواق وأخبار البنوك المركزية',
      panels: ['KPI_STRIP', 'NEWS_WIRE', 'MARKET_MECHANICS', 'HERO_CHART'],
      isPreset: true,
    },
    {
      id: 'portfolio-management',
      name: 'Portfolio Management',
      nameAr: 'إدارة المحافظ',
      description: 'Benchmark tracking, risk signals, top movers & macro context',
      descriptionAr: 'متابعة المؤشر وإشارات المخاطر والأسهم الأكثر تحركاً',
      panels: ['KPI_STRIP', 'INTELLIGENCE_FEED', 'TOP_MOVERS', 'NEWS_WIRE'],
      isPreset: true,
    },
    {
      id: 'news-monitoring',
      name: 'News Monitoring',
      nameAr: 'رصد الأخبار',
      description: 'Live publisher-attributed stream, intelligence alerts & movers',
      descriptionAr: 'متابعة حية للأخبار الموثقة والإشارات الفورية',
      panels: ['NEWS_WIRE', 'INTELLIGENCE_FEED', 'KPI_STRIP', 'TOP_MOVERS'],
      isPreset: true,
    },
    {
      id: 'custom-research',
      name: 'Custom Research',
      nameAr: 'مساحة مخصصة',
      description: 'User-customized modular analytical panel arrangement',
      descriptionAr: 'ترتيب مرن للوحات التحليل وفق تفضيلات المستخدم',
      panels: ['KPI_STRIP', 'HERO_CHART', 'MARKET_HEATMAP', 'INTELLIGENCE_FEED', 'NEWS_WIRE'],
      isPreset: true,
    },
  ];
}

export function sanitizeWorkspaceLayout(
  input: Partial<WorkspaceLayoutConfig> | null | undefined,
): WorkspaceLayoutConfig {
  const validIds = new Set(ALL_WORKSPACE_PANELS.map((p) => p.id));
  const panels: WorkspacePanelId[] = Array.isArray(input?.panels)
    ? Array.from(new Set(input.panels.filter((p): p is WorkspacePanelId => validIds.has(p))))
    : ['KPI_STRIP', 'HERO_CHART', 'MARKET_HEATMAP', 'TOP_MOVERS', 'NEWS_WIRE'];
  return {
    id: input?.id && typeof input.id === 'string' ? input.id : `ws-${Date.now()}`,
    name: input?.name && typeof input.name === 'string' ? input.name : 'Custom Workspace',
    nameAr: input?.nameAr && typeof input.nameAr === 'string' ? input.nameAr : 'مساحة عمل مخصصة',
    description: input?.description ?? 'Custom workstation configuration',
    descriptionAr: input?.descriptionAr ?? 'إعداد مساحة عمل مخصص',
    panels: panels.length > 0 ? panels : ['KPI_STRIP', 'HERO_CHART'],
    isPreset: Boolean(input?.isPreset),
  };
}

export function togglePanelInWorkspace(
  ws: WorkspaceLayoutConfig,
  panelId: WorkspacePanelId,
): WorkspaceLayoutConfig {
  const exists = ws.panels.includes(panelId);
  if (exists) {
    // Keep at least one panel active so workspace never renders blank
    if (ws.panels.length <= 1) return ws;
    return { ...ws, panels: ws.panels.filter((p) => p !== panelId) };
  }
  return { ...ws, panels: [...ws.panels, panelId] };
}

export function movePanelInWorkspace(
  ws: WorkspaceLayoutConfig,
  panelId: WorkspacePanelId,
  direction: 'UP' | 'DOWN',
): WorkspaceLayoutConfig {
  const idx = ws.panels.indexOf(panelId);
  if (idx === -1) return ws;
  const targetIdx = direction === 'UP' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= ws.panels.length) return ws;
  const next = [...ws.panels];
  [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
  return { ...ws, panels: next };
}

export function duplicateWorkspace(
  ws: WorkspaceLayoutConfig,
  suffix = 'Copy',
): WorkspaceLayoutConfig {
  return {
    ...ws,
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name: `${ws.name} (${suffix})`,
    nameAr: `${ws.nameAr} (نسخة)`,
    isPreset: false,
    panels: [...ws.panels],
  };
}

export function pushRecentSymbol(
  current: string[],
  symbol: string,
  maxItems = 10,
): string[] {
  const trimmed = symbol.trim();
  if (!trimmed) return current;
  return [trimmed, ...current.filter((s) => s !== trimmed)].slice(0, maxItems);
}

export function buildMarketHeatmapTiles(
  stocks: StockSnapshot[],
  opts: {
    sector?: string;
    timeframe?: '1D' | '5D';
    maxTiles?: number;
  } = {},
): HeatmapTile[] {
  const sectorFilter = opts.sector && opts.sector !== 'ALL' ? opts.sector : null;
  const tf = opts.timeframe ?? '1D';
  const maxTiles = opts.maxTiles ?? 32;

  const filtered = stocks
    .filter((s) => s.close > 0 && (!sectorFilter || s.sector === sectorFilter))
    .map((s) => ({
      stock: s,
      weightValue: Math.max(1, s.marketCap > 0 ? s.marketCap : s.dollarVolume > 0 ? s.dollarVolume : s.close * 1000),
      pct: tf === '5D' ? s.change5dPercent : s.changePercent,
    }))
    .sort((a, b) => b.weightValue - a.weightValue)
    .slice(0, maxTiles);

  const totalWeight = filtered.reduce((acc, x) => acc + x.weightValue, 0);

  return filtered.map(({ stock, weightValue, pct }) => {
    const bucket: HeatmapTile['bucket'] =
      pct >= 2.5
        ? 'STRONG_UP'
        : pct > 0.05
          ? 'UP'
          : pct <= -2.5
            ? 'STRONG_DOWN'
            : pct < -0.05
              ? 'DOWN'
              : 'FLAT';
    return {
      symbol: stock.symbol,
      code: stock.code,
      name: stock.name,
      nameAr: stock.nameAr,
      sector: stock.sector,
      close: stock.close,
      currency: stock.currency,
      changePct: stock.changePercent,
      change5dPct: stock.change5dPercent,
      weightValue,
      weightSharePct: totalWeight > 0 ? Number(((weightValue / totalWeight) * 100).toFixed(2)) : 0,
      bucket,
    };
  });
}

export function evaluatePriceAlerts(
  rules: PriceAlertRule[],
  stocks: StockSnapshot[],
  nowIso = new Date().toISOString(),
): { updatedRules: PriceAlertRule[]; newlyTriggered: PriceAlertRule[] } {
  const bySymbol = new Map<string, StockSnapshot>();
  for (const s of stocks) bySymbol.set(s.symbol, s);

  const newlyTriggered: PriceAlertRule[] = [];
  const updatedRules = rules.map((rule) => {
    if (!rule.active || rule.triggeredAt) return rule;
    const snap = bySymbol.get(rule.symbol);
    if (!snap || snap.close <= 0) return rule;

    let hit = false;
    let measured = snap.close;
    if (rule.condition === 'ABOVE') {
      hit = snap.close >= rule.threshold;
      measured = snap.close;
    } else if (rule.condition === 'BELOW') {
      hit = snap.close <= rule.threshold;
      measured = snap.close;
    } else if (rule.condition === 'PCT_CHANGE_ABS') {
      hit = Math.abs(snap.changePercent) >= Math.abs(rule.threshold);
      measured = snap.changePercent;
    }

    if (!hit) return rule;
    const triggered: PriceAlertRule = {
      ...rule,
      triggeredAt: nowIso,
      triggeredValue: measured,
    };
    newlyTriggered.push(triggered);
    return triggered;
  });

  return { updatedRules, newlyTriggered };
}

function tokenizeHeadline(title: string): Set<string> {
  const cleaned = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  return new Set(cleaned);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union > 0 ? intersection / union : 0;
}

export function mergeRelatedNewsCoverage(
  articles: NewsArticle[],
  fetchedAtFallback?: string | null,
): MergedNewsArticle[] {
  const collected = fetchedAtFallback || new Date().toISOString();
  const clusters: {
    primary: MergedNewsArticle;
    tokens: Set<string>;
  }[] = [];

  for (const art of articles) {
    const tokens = tokenizeHeadline(art.title);
    const verificationStatus: MergedNewsArticle['verificationStatus'] =
      art.sourceCategory === 'government'
        ? 'REGULATORY_VERIFIED'
        : art.dataSource.toLowerCase().includes('rss') || art.sourceCategory === 'global' || art.sourceCategory === 'local'
          ? 'WIRE_VERIFIED'
          : 'AGGREGATED';

    const match = clusters.find((c) => jaccardSimilarity(c.tokens, tokens) >= 0.62);
    if (match) {
      match.primary.duplicateCount += 1;
      if (art.sourceDomain && !match.primary.relatedPublishers.includes(art.sourceDomain)) {
        match.primary.relatedPublishers.push(art.sourceDomain);
      }
      for (const sym of art.relatedSymbols) {
        if (!match.primary.relatedSymbols.includes(sym)) {
          match.primary.relatedSymbols.push(sym);
        }
      }
    } else {
      clusters.push({
        tokens,
        primary: {
          ...art,
          duplicateCount: 1,
          relatedPublishers: art.sourceDomain ? [art.sourceDomain] : [],
          collectedAt: collected,
          verificationStatus,
        },
      });
    }
  }

  return clusters.map((c) => c.primary);
}

export function enrichIntelligenceEvents(
  events: DetectedEvent[],
  news: NewsArticle[],
  region: MarketRegion,
): EnrichedIntelligenceSignal[] {
  return events.map((ev) => {
    let classification: EnrichedIntelligenceSignal['classification'] = 'VOLUME_ANOMALY';
    let confidencePct = 68;
    if (ev.eventType === 'VOLUME_SPIKE') {
      classification = 'VOLUME_ANOMALY';
      confidencePct = Math.min(92, Math.round(64 + Math.min(ev.metricValue, 6) * 4));
    } else if (ev.eventType === 'BREAKOUT_52W_HIGH' || ev.eventType === 'BREAKDOWN_52W_LOW') {
      classification = 'BREAKOUT_EXTREME';
      confidencePct = 76;
    } else if (ev.eventType === 'EMA_GOLDEN_ALIGN' || ev.eventType === 'EMA_DEATH_ALIGN') {
      classification = 'TREND_ALIGNMENT';
      confidencePct = 72;
    } else if (ev.eventType === 'EXTREME_MOVE') {
      classification = 'PRICE_SHOCK';
      confidencePct = Math.min(90, Math.round(65 + Math.min(Math.abs(ev.metricValue), 10) * 2.2));
    } else if (ev.eventType === 'HIGH_DIVIDEND_YIELD') {
      classification = 'INCOME_YIELD';
      confidencePct = 80;
    }

    const code = ev.symbol.split('.')[0];
    const matchedNews = news.find(
      (n) =>
        n.relatedSymbols.includes(ev.symbol) ||
        n.title.toUpperCase().includes(code.toUpperCase()),
    );

    return {
      id: ev.id,
      symbol: ev.symbol,
      name: ev.name,
      classification,
      impactLevel: ev.severity === 'HIGH' ? 'HIGH' : ev.severity === 'MEDIUM' ? 'MEDIUM' : 'LOW',
      affectedMarket: region,
      metricLabel: ev.metricLabel,
      metricValue: ev.metricValue,
      confidencePct,
      detectedAt: ev.date,
      sourceReference: `${region} Exchange Feed + Quantitative Scanner`,
      supportingEvidence: ev.description,
      relatedNewsHeadline: matchedNews?.title,
      relatedNewsUrl: matchedNews?.url,
    };
  });
}
