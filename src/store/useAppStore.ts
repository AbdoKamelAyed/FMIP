import { create } from 'zustand';
import type {
  CbePolicyRateInfo,
  DetectedEvent,
  DisplayCurrency,
  DividendEvent,
  LanguageCode,
  LiveTickFrame,
  MacroIndicator,
  MarketOverviewPayload,
  MarketRegion,
  NewsArticle,
  ProviderStatus,
  RegionalMarketSnapshot,
  SectorSummary,
  StockSnapshot,
  ThemeMode,
  ViewMode,
} from '../shared/types.ts';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';
import { detectMarketEvents } from '../engines/eventDetection.ts';
import { inferMarketRegionFromSymbol } from '../engines/shariahEngine.ts';
import { computeEgxCrossRates, computeGoldKaratsFromSpot } from '../engines/goldPricing.ts';
import { syncLiveFxRatesMap } from '../utils/formatters.ts';
import { apiFetchJson } from '../utils/apiClient.ts';
import {
  duplicateWorkspace,
  evaluatePriceAlerts,
  getDefaultWorkspaces,
  movePanelInWorkspace,
  pushRecentSymbol,
  sanitizeWorkspaceLayout,
  togglePanelInWorkspace,
  type DensityMode,
  type PriceAlertRule,
  type WorkspaceLayoutConfig,
  type WorkspacePanelId,
} from '../engines/workstationEngine.ts';
import { pushAppNotificationAndDispatch } from '../utils/notificationService.ts';

function syncMacroListWithLiveFx(
  indicators: MacroIndicator[],
  fx: Partial<{
    usdEgp: number;
    eurEgp: number;
    gbpEgp: number;
    sarEgp: number;
    aedEgp: number;
    gbpUsd: number;
    sarUsd: number;
    aedUsd: number;
  }>,
  spotGoldUsd?: number,
  cbePolicy?: CbePolicyRateInfo | null,
): MacroIndicator[] {
  const usdEgp = fx.usdEgp;
  if (!indicators || indicators.length === 0 || !usdEgp || !Number.isFinite(usdEgp) || usdEgp <= 0) {
    return indicators;
  }
  const cross = computeEgxCrossRates({
    usdEgp,
    eurEgp: fx.eurEgp,
    gbpEgp: fx.gbpEgp,
    gbpUsd: fx.gbpUsd,
    sarUsd: fx.sarUsd,
    aedUsd: fx.aedUsd,
  });
  const sarEgp = fx.sarEgp && fx.sarEgp > 0 ? fx.sarEgp : cross.sarEgp;
  const aedEgp = fx.aedEgp && fx.aedEgp > 0 ? fx.aedEgp : cross.aedEgp;
  const gbpEgp = fx.gbpEgp && fx.gbpEgp > 0 ? fx.gbpEgp : cross.gbpEgp;
  const eurEgp = fx.eurEgp && fx.eurEgp > 0 ? fx.eurEgp : cross.eurEgp;
  const todayStr = new Date().toISOString().slice(0, 10);

  const karats =
    spotGoldUsd && spotGoldUsd > 0
      ? computeGoldKaratsFromSpot({ spotGoldUsdPerOz: spotGoldUsd, usdEgpRate: usdEgp })
      : null;

  return indicators.map((m) => {
    const lower = m.name.toLowerCase();
    if (cbePolicy && (m.id.includes('deposit') || lower.includes('overnight deposit'))) {
      return {
        ...m,
        value: cbePolicy.depositRatePct,
        previousValue: cbePolicy.previousDepositRatePct ?? m.previousValue,
        date: cbePolicy.decisionDate,
        source: cbePolicy.source,
      };
    }
    if (cbePolicy && (m.id.includes('lending') || lower.includes('overnight lending'))) {
      return {
        ...m,
        value: cbePolicy.lendingRatePct,
        date: cbePolicy.decisionDate,
        source: cbePolicy.source,
      };
    }
    if (m.name === 'USD / EGP') {
      return { ...m, value: Number(usdEgp.toFixed(4)), date: todayStr };
    }
    if (m.name === 'EUR / EGP') {
      return { ...m, value: Number(eurEgp.toFixed(4)), date: todayStr };
    }
    if (m.name === 'GBP / EGP') {
      return { ...m, value: Number(gbpEgp.toFixed(4)), date: todayStr };
    }
    if (m.name === 'SAR / EGP') {
      return { ...m, value: Number(sarEgp.toFixed(4)), date: todayStr };
    }
    if (m.name === 'AED / EGP') {
      return { ...m, value: Number(aedEgp.toFixed(4)), date: todayStr };
    }
    if (karats && m.name.includes('24K')) {
      return { ...m, value: karats.gold24kEgpPerGram, date: todayStr };
    }
    if (karats && m.name.includes('21K')) {
      return { ...m, value: karats.gold21kEgpPerGram, date: todayStr };
    }
    if (spotGoldUsd && spotGoldUsd > 0 && m.name.includes('International Spot Gold')) {
      return { ...m, value: Number(spotGoldUsd.toFixed(2)), date: todayStr };
    }
    return m;
  });
}

const INITIAL_REGIONAL_CACHE: Partial<Record<MarketRegion, StockSnapshot[]>> = {
  US: INTERNATIONAL_MARKETS.US.stocks,
  SA: INTERNATIONAL_MARKETS.SA.stocks,
  UAE: INTERNATIONAL_MARKETS.UAE.stocks,
  CN: INTERNATIONAL_MARKETS.CN.stocks,
  HK: INTERNATIONAL_MARKETS.HK.stocks,
  JP: INTERNATIONAL_MARKETS.JP.stocks,
  IN: INTERNATIONAL_MARKETS.IN.stocks,
  UK: INTERNATIONAL_MARKETS.UK.stocks,
};

function buildOverviewFromRegionalSnapshot(
  snap: RegionalMarketSnapshot,
  macroHighlights: MacroIndicator[],
): MarketOverviewPayload {
  const active = snap.stocks.filter((s) => s.volume > 0 || s.close > 0);
  const totalTurnoverEGP = snap.stocks.reduce(
    (sum, s) => sum + Math.round((s.dollarVolume / Math.max(snap.rateToUsd, 0.01)) * snap.usdEgpRate),
    0,
  );
  const events = detectMarketEvents(snap.stocks);

  return {
    asOfDate: snap.asOfDate,
    usdEgpRate: snap.usdEgpRate,
    totalStocks: snap.stocks.length,
    advancers: snap.advancers,
    decliners: snap.decliners,
    unchanged: snap.unchanged,
    totalTurnoverEGP,
    egx30Latest: null,
    egx30Prev: null,
    shariahLatest: null,
    topGainers: [...active].sort((a, b) => b.changePercent - a.changePercent).slice(0, 8),
    topLosers: [...active].sort((a, b) => a.changePercent - b.changePercent).slice(0, 8),
    mostActiveTurnover: [...active].sort((a, b) => b.dollarVolume - a.dollarVolume).slice(0, 8),
    mostActiveRelVol: [...active].sort((a, b) => (b.relVolume ?? 0) - (a.relVolume ?? 0)).slice(0, 8),
    sectors: snap.sectors,
    events: events.slice(0, 20),
    macroHighlights,
    egx0Feed: null,
    dataStatus: 'VERIFIED_EOD_SNAPSHOT',
  };
}

interface AppState {
  theme: ThemeMode;
  language: LanguageCode;
  viewMode: ViewMode;
  currency: DisplayCurrency;
  marketRegion: MarketRegion;
  selectedSymbol: string;
  chartSymbol: string;
  timeframe: '1h' | '1d' | '1w' | '1m';
  sidebarOpen: boolean;

  // Base EGX cache & multi-region cache for merged cross-market watchlists
  baseEgxStocks: StockSnapshot[];
  baseEgxSectors: SectorSummary[];
  baseEgxOverview: MarketOverviewPayload | null;
  regionalStocksCache: Partial<Record<MarketRegion, StockSnapshot[]>>;

  // Regional live state
  regionSnapshot: RegionalMarketSnapshot | null;
  liveTicks: LiveTickFrame | null;

  // Market State
  loading: boolean;
  regionLoading: boolean;
  error: string | null;
  overview: MarketOverviewPayload | null;
  stocks: StockSnapshot[];
  sectors: SectorSummary[];
  dividends: DividendEvent[];
  comiDividends: DividendEvent[];
  cbeAndFx: MacroIndicator[];
  cbePolicy: CbePolicyRateInfo | null;
  worldBankMacro: MacroIndicator[];
  worldBankStatus: 'LIVE' | 'UNAVAILABLE' | null;
  usdEgpHistory: { date: string; close: number }[];
  news: NewsArticle[];
  newsSources: string[];
  newsLiveCount: number;
  newsLastUpdated: string | null;
  newsStatus: 'LIVE' | 'UNAVAILABLE' | null;
  newsMessage: string;
  newsRegion: MarketRegion | null;
  newsLoading: boolean;
  providers: ProviderStatus[];
  liveEvents: DetectedEvent[];
  lastDataSyncIso: string | null;

  // Institutional Workstation State
  densityMode: DensityMode;
  workspaces: WorkspaceLayoutConfig[];
  activeWorkspaceId: string;
  recentSymbols: string[];
  priceAlerts: PriceAlertRule[];

  // Actions
  setTheme: (theme: ThemeMode) => void;
  setLanguage: (lang: LanguageCode) => void;
  setViewMode: (mode: ViewMode) => void;
  setCurrency: (curr: DisplayCurrency) => void;
  setSelectedSymbol: (sym: string) => void;
  setChartSymbol: (sym: string) => void;
  setTimeframe: (tf: '1h' | '1d' | '1w' | '1m') => void;
  setSidebarOpen: (open: boolean) => void;
  setMarketRegion: (region: MarketRegion) => void;
  setDensityMode: (density: DensityMode) => void;
  setActiveWorkspaceId: (id: string) => void;
  toggleWorkspacePanel: (panelId: WorkspacePanelId) => void;
  moveWorkspacePanel: (panelId: WorkspacePanelId, direction: 'UP' | 'DOWN') => void;
  duplicateActiveWorkspace: () => void;
  resetActiveWorkspace: () => void;
  addPriceAlert: (input: Omit<PriceAlertRule, 'id' | 'createdAt' | 'active'>) => void;
  togglePriceAlert: (id: string) => void;
  deletePriceAlert: (id: string) => void;
  bootstrapMarketData: () => Promise<void>;
  refreshNews: (
    q?: string,
    region?: MarketRegion,
    opts?: { silent?: boolean; live?: boolean; refresh?: boolean },
  ) => Promise<void>;
  refreshProviders: () => Promise<void>;
  pushLiveEvents: (ev: DetectedEvent[]) => void;
  applyLiveTicks: (frame: LiveTickFrame) => void;
}

const WS_STORAGE_KEY = 'fmip_workspaces_v1';
const WS_ACTIVE_KEY = 'fmip_active_workspace_v1';
const RECENT_SYMS_KEY = 'fmip_recent_symbols_v1';
const ALERTS_STORAGE_KEY = 'fmip_price_alerts_v1';

function loadInitialWorkspaces(): WorkspaceLayoutConfig[] {
  const defaults = getDefaultWorkspaces();
  if (typeof localStorage === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(WS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<WorkspaceLayoutConfig>[];
    if (!Array.isArray(parsed) || parsed.length === 0) return defaults;
    return parsed.map((item) => sanitizeWorkspaceLayout(item));
  } catch {
    return defaults;
  }
}

function loadInitialRecentSymbols(): string[] {
  const fallback = ['COMI.EGX', 'EGX30.INDX', 'AAPL.US', 'NVDA.US', '2222.SR'];
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(RECENT_SYMS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function loadInitialPriceAlerts(): PriceAlertRule[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(ALERTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PriceAlertRule[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  theme: (localStorage.getItem('fmip_theme') as ThemeMode) || 'dark',
  language: (localStorage.getItem('fmip_lang') as LanguageCode) || 'en',
  viewMode: (localStorage.getItem('fmip_mode') as ViewMode) || 'research',
  currency: (localStorage.getItem('fmip_curr') as DisplayCurrency) || 'EGP',
  marketRegion: (localStorage.getItem('fmip_market_region') as MarketRegion) || 'EGX',
  selectedSymbol: 'COMI.EGX',
  chartSymbol: 'COMI.EGX',
  timeframe: '1d',
  sidebarOpen: false,

  baseEgxStocks: [],
  baseEgxSectors: [],
  baseEgxOverview: null,
  regionalStocksCache: INITIAL_REGIONAL_CACHE,
  regionSnapshot: null,
  liveTicks: null,

  loading: true,
  regionLoading: false,
  error: null,
  overview: null,
  stocks: [],
  sectors: [],
  dividends: [],
  comiDividends: [],
  cbeAndFx: [],
  cbePolicy: null,
  worldBankMacro: [],
  worldBankStatus: null,
  usdEgpHistory: [],
  news: [],
  newsSources: [],
  newsLiveCount: 0,
  newsLastUpdated: null,
  newsStatus: null,
  newsMessage: '',
  newsRegion: null,
  newsLoading: false,
  providers: [],
  liveEvents: [],
  lastDataSyncIso: null,

  densityMode: (localStorage.getItem('fmip_density') as DensityMode) || 'standard',
  workspaces: loadInitialWorkspaces(),
  activeWorkspaceId: localStorage.getItem(WS_ACTIVE_KEY) || 'global-markets',
  recentSymbols: loadInitialRecentSymbols(),
  priceAlerts: loadInitialPriceAlerts(),

  setTheme: (theme) => {
    localStorage.setItem('fmip_theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
    set({ theme });
  },

  setLanguage: (language) => {
    localStorage.setItem('fmip_lang', language);
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    set({ language });
  },

  setViewMode: (viewMode) => {
    localStorage.setItem('fmip_mode', viewMode);
    set({ viewMode });
  },

  setCurrency: (currency) => {
    localStorage.setItem('fmip_curr', currency);
    set({ currency });
  },

  setSelectedSymbol: (selectedSymbol) => {
    const nextRecent = pushRecentSymbol(get().recentSymbols, selectedSymbol, 10);
    try {
      localStorage.setItem(RECENT_SYMS_KEY, JSON.stringify(nextRecent));
    } catch {
      // ignore storage quota
    }
    set({ selectedSymbol, recentSymbols: nextRecent });
  },
  setChartSymbol: (chartSymbol) => {
    const nextRecent = pushRecentSymbol(get().recentSymbols, chartSymbol, 10);
    try {
      localStorage.setItem(RECENT_SYMS_KEY, JSON.stringify(nextRecent));
    } catch {
      // ignore storage quota
    }
    set({ chartSymbol, recentSymbols: nextRecent });
  },
  setTimeframe: (timeframe) => set({ timeframe }),
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),

  setDensityMode: (densityMode) => {
    localStorage.setItem('fmip_density', densityMode);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-density', densityMode);
    }
    set({ densityMode });
  },

  setActiveWorkspaceId: (id) => {
    localStorage.setItem(WS_ACTIVE_KEY, id);
    set({ activeWorkspaceId: id });
  },

  toggleWorkspacePanel: (panelId) => {
    const { workspaces, activeWorkspaceId } = get();
    const updated = workspaces.map((w) =>
      w.id === activeWorkspaceId ? togglePanelInWorkspace(w, panelId) : w,
    );
    try {
      localStorage.setItem(WS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
    set({ workspaces: updated });
  },

  moveWorkspacePanel: (panelId, direction) => {
    const { workspaces, activeWorkspaceId } = get();
    const updated = workspaces.map((w) =>
      w.id === activeWorkspaceId ? movePanelInWorkspace(w, panelId, direction) : w,
    );
    try {
      localStorage.setItem(WS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
    set({ workspaces: updated });
  },

  duplicateActiveWorkspace: () => {
    const { workspaces, activeWorkspaceId } = get();
    const current = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
    if (!current) return;
    const copy = duplicateWorkspace(current);
    const updated = [...workspaces, copy];
    try {
      localStorage.setItem(WS_STORAGE_KEY, JSON.stringify(updated));
      localStorage.setItem(WS_ACTIVE_KEY, copy.id);
    } catch {
      // ignore
    }
    set({ workspaces: updated, activeWorkspaceId: copy.id });
  },

  resetActiveWorkspace: () => {
    const defaults = getDefaultWorkspaces();
    const { workspaces, activeWorkspaceId } = get();
    const defaultMatch = defaults.find((d) => d.id === activeWorkspaceId);
    const updated = defaultMatch
      ? workspaces.map((w) => (w.id === activeWorkspaceId ? defaultMatch : w))
      : defaults;
    try {
      localStorage.setItem(WS_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
    set({ workspaces: updated });
  },

  addPriceAlert: (input) => {
    const rule: PriceAlertRule = {
      ...input,
      id: `alert-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      active: true,
      createdAt: new Date().toISOString(),
    };
    const next = [rule, ...get().priceAlerts].slice(0, 60);
    try {
      localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    set({ priceAlerts: next });
  },

  togglePriceAlert: (id) => {
    const next = get().priceAlerts.map((a) =>
      a.id === id ? { ...a, active: !a.active, triggeredAt: a.active ? a.triggeredAt : undefined } : a,
    );
    try {
      localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    set({ priceAlerts: next });
  },

  deletePriceAlert: (id) => {
    const next = get().priceAlerts.filter((a) => a.id !== id);
    try {
      localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    set({ priceAlerts: next });
  },

  setMarketRegion: (region: MarketRegion) => {
    localStorage.setItem('fmip_market_region', region);
    if (region === 'EGX') {
      const { baseEgxStocks, baseEgxSectors, baseEgxOverview } = get();
      const egxQuery = INTERNATIONAL_MARKETS.EGX.newsQuery;
      set({
        marketRegion: 'EGX',
        regionSnapshot: null,
        regionLoading: true,
        stocks: baseEgxStocks.length > 0 ? baseEgxStocks : get().stocks,
        sectors: baseEgxSectors.length > 0 ? baseEgxSectors : get().sectors,
        overview: baseEgxOverview ?? get().overview,
        liveEvents: baseEgxOverview?.events ?? get().liveEvents,
        selectedSymbol: 'COMI.EGX',
        chartSymbol: 'COMI.EGX',
        news: [],
        newsSources: [],
        newsStatus: null,
        newsMessage: '',
        newsRegion: 'EGX',
        newsLoading: true,
      });
      void get().refreshNews(egxQuery, 'EGX');

      apiFetchJson<RegionalMarketSnapshot>('/api/market/region/EGX?limit=400')
        .then((egxSnap) => {
          if (!egxSnap || get().marketRegion !== 'EGX') return;
          const existing = get().baseEgxStocks.length > 0 ? get().baseEgxStocks : get().stocks;
          const bySym = new Map(existing.map((s) => [s.symbol, s]));
          for (const st of egxSnap.stocks) {
            if (!bySym.has(st.symbol)) {
              bySym.set(st.symbol, st);
            }
          }
          const mergedStocks = Array.from(bySym.values());
          set({
            regionLoading: false,
            regionSnapshot: { ...egxSnap, stocks: mergedStocks },
            stocks: mergedStocks,
            regionalStocksCache: { ...get().regionalStocksCache, EGX: mergedStocks },
          });
        })
        .catch(() => {
          if (get().marketRegion === 'EGX') set({ regionLoading: false });
        });
      return;
    }

    const market = INTERNATIONAL_MARKETS[region];
    if (!market) return;

    const currentOverview = get().overview;
    const initialSnap: RegionalMarketSnapshot = {
      region,
      asOfDate: new Date().toISOString().slice(0, 10),
      fetchedAt: new Date().toISOString(),
      feedStatus: 'CACHED_FALLBACK',
      mainIndexSymbol: market.mainIndexSymbol,
      mainIndexName: market.mainIndexName,
      mainIndexClose: market.mainIndexClose,
      mainIndexChangePct: market.mainIndexChangePct,
      currencyCode: market.currencyCode,
      rateToUsd: market.rateToUsd,
      usdEgpRate: get().liveTicks?.fx?.usdEgp ?? currentOverview?.usdEgpRate ?? 53.96,
      turnoverLocalFormatted: market.turnoverLocalFormatted,
      advancers: market.advancers,
      decliners: market.decliners,
      unchanged: market.unchanged,
      stocks: market.stocks,
      sectors: market.sectors,
      schedule: {
        region,
        exchangeName: market.exchangeName,
        timezone: 'UTC',
        timezoneShort: 'UTC',
        localTimeStr: '--:--:--',
        localDateStr: new Date().toISOString().slice(0, 10),
        localDayName: '',
        tradingDaysLabel: 'Mon – Fri',
        tradingDaysLabelAr: 'الإثنين – الجمعة',
        tradingHoursLabel: '',
        isTradingDay: true,
        isHoliday: false,
        holidayName: null,
        isOpen: false,
        phase: 'CLOSED',
        statusLabelEn: 'LOADING',
        statusLabelAr: 'جاري التحميل',
        nextEventLabelEn: '',
        nextEventLabelAr: '',
        countdownSeconds: 0,
        nextSessionDate: '',
        nextSessionDayName: '',
        sessionProgressPct: 0,
        windows: [],
        upcomingHolidays: [],
      },
    };

    const initialOverview = buildOverviewFromRegionalSnapshot(
      initialSnap,
      currentOverview?.macroHighlights ?? [],
    );

    set({
      marketRegion: region,
      regionLoading: true,
      regionSnapshot: initialSnap,
      stocks: market.stocks,
      sectors: market.sectors,
      overview: initialOverview,
      liveEvents: initialOverview.events,
      selectedSymbol: market.stocks[0]?.symbol ?? market.mainIndexSymbol,
      chartSymbol: market.stocks[0]?.symbol ?? market.mainIndexSymbol,
      news: [],
      newsSources: [],
      newsStatus: null,
      newsMessage: '',
      newsRegion: region,
      newsLoading: true,
    });
    void get().refreshNews(market.newsQuery, region);

    // Fetch live real-time TradingView + Yahoo snapshot for the region
    apiFetchJson<RegionalMarketSnapshot>(`/api/market/region/${encodeURIComponent(region)}`)
      .then((liveSnap) => {
        if (!liveSnap || get().marketRegion !== region) return;
        const liveOv = buildOverviewFromRegionalSnapshot(
          liveSnap,
          get().overview?.macroHighlights ?? [],
        );
        const curSel = get().selectedSymbol;
        const hasCurSel = liveSnap.stocks.some((s) => s.symbol === curSel);
        const firstSym = liveSnap.stocks[0]?.symbol ?? market.mainIndexSymbol;
        set({
          regionLoading: false,
          regionSnapshot: liveSnap,
          stocks: liveSnap.stocks,
          sectors: liveSnap.sectors,
          overview: liveOv,
          liveEvents: liveOv.events,
          selectedSymbol: hasCurSel ? curSel : firstSym,
          chartSymbol: hasCurSel ? curSel : firstSym,
          regionalStocksCache: { ...get().regionalStocksCache, [region]: liveSnap.stocks },
        });
      })
      .catch(() => {
        if (get().marketRegion === region) {
          set({ regionLoading: false });
        }
      });
  },

  bootstrapMarketData: async () => {
    set({ loading: true, error: null });
    try {
      const [overview, stJson, divJson, provJson, commJson] = await Promise.all([
        apiFetchJson<MarketOverviewPayload>('/api/market/overview'),
        apiFetchJson<{ stocks: StockSnapshot[] }>('/api/market/stocks?universe=ALL'),
        apiFetchJson<{ calendar: DividendEvent[]; comiHistory: DividendEvent[] }>('/api/market/dividends'),
        apiFetchJson<{ providers: ProviderStatus[] }>('/api/providers'),
        apiFetchJson<{
          usdEgp?: number;
          usdEgpRate?: number;
          eurEgp?: number;
          gbpEgp?: number;
          sarEgp?: number;
          aedEgp?: number;
          sarUsd?: number;
          aedUsd?: number;
          cnyUsd?: number;
          hkdUsd?: number;
          jpyUsd?: number;
          inrUsd?: number;
          gbpUsd?: number;
          quotes?: Record<string, { priceUsd: number; change24hPct: number; high24hUsd: number; low24hUsd: number }>;
        }>('/api/market/commodities').catch(() => null),
      ]);

      const syncedUsdEgp = commJson?.usdEgp ?? commJson?.usdEgpRate ?? overview.usdEgpRate;
      const syncedFxObj = {
        usdEgp: syncedUsdEgp,
        eurEgp: commJson?.eurEgp,
        gbpEgp: commJson?.gbpEgp,
        sarEgp: commJson?.sarEgp,
        aedEgp: commJson?.aedEgp,
        sarUsd: commJson?.sarUsd,
        aedUsd: commJson?.aedUsd,
        cnyUsd: commJson?.cnyUsd,
        hkdUsd: commJson?.hkdUsd,
        jpyUsd: commJson?.jpyUsd,
        inrUsd: commJson?.inrUsd,
        gbpUsd: commJson?.gbpUsd,
      };
      if (commJson) {
        syncLiveFxRatesMap(syncedFxObj);
      }
      const syncedOverview: MarketOverviewPayload = {
        ...overview,
        usdEgpRate: syncedUsdEgp,
        macroHighlights: syncMacroListWithLiveFx(
          overview.macroHighlights,
          syncedFxObj,
          commJson?.quotes?.['gold-spot']?.priceUsd,
          overview.cbePolicy ?? null,
        ),
      };

      const activeRegion = get().marketRegion;
      const isEgx = activeRegion === 'EGX';

      set({
        loading: false,
        baseEgxStocks: stJson.stocks,
        baseEgxSectors: syncedOverview.sectors,
        baseEgxOverview: syncedOverview,
        regionalStocksCache: { ...get().regionalStocksCache, EGX: stJson.stocks },
        overview: isEgx ? syncedOverview : get().overview,
        stocks: isEgx ? stJson.stocks : get().stocks,
        sectors: isEgx ? syncedOverview.sectors : get().sectors,
        dividends: divJson.calendar,
        comiDividends: divJson.comiHistory,
        cbeAndFx: syncedOverview.macroHighlights,
        cbePolicy: overview.cbePolicy ?? get().cbePolicy,
        providers: provJson.providers,
        liveEvents: syncedOverview.events,
        lastDataSyncIso: new Date().toISOString(),
        ...(commJson && !get().liveTicks
          ? {
              liveTicks: {
                type: 'LIVE_TICKS',
                timestamp: new Date().toISOString(),
                serverEpochMs: Date.now(),
                indices: {},
                commodities: commJson.quotes ?? {},
                fx: {
                  usdEgp: syncedUsdEgp,
                  eurEgp: commJson.eurEgp ?? Number((syncedUsdEgp * 1.071).toFixed(4)),
                  gbpEgp: commJson.gbpEgp,
                  sarEgp: commJson.sarEgp,
                  aedEgp: commJson.aedEgp,
                  sarUsd: commJson.sarUsd ?? 3.751,
                  aedUsd: commJson.aedUsd ?? 3.6725,
                  cnyUsd: commJson.cnyUsd ?? 6.6712,
                  hkdUsd: commJson.hkdUsd ?? 7.8286,
                  jpyUsd: commJson.jpyUsd ?? 160.94,
                  inrUsd: commJson.inrUsd ?? 92.43,
                  gbpUsd: commJson.gbpUsd ?? 0.784,
                },
                equities: {},
              },
            }
          : {}),
      });

      if (!isEgx) {
        get().setMarketRegion(activeRegion);
      } else {
        if (get().newsStatus === null) {
          void get().refreshNews(INTERNATIONAL_MARKETS.EGX.newsQuery, 'EGX');
        }
        apiFetchJson<RegionalMarketSnapshot>('/api/market/region/EGX?limit=400')
          .then((egxSnap) => {
            if (!egxSnap || get().marketRegion !== 'EGX') return;
            const bySym = new Map(stJson.stocks.map((s) => [s.symbol, s]));
            for (const st of egxSnap.stocks) {
              if (!bySym.has(st.symbol)) {
                bySym.set(st.symbol, st);
              }
            }
            const mergedStocks = Array.from(bySym.values());
            set({
              regionSnapshot: {
                ...egxSnap,
                usdEgpRate: syncedUsdEgp,
                stocks: mergedStocks,
              },
              stocks: mergedStocks,
              regionalStocksCache: { ...get().regionalStocksCache, EGX: mergedStocks },
            });
          })
          .catch(() => {});
      }

      // Fetch live World Bank + FX history + live CBE policy asynchronously without blocking UI
      apiFetchJson<{
        cbeAndFx?: MacroIndicator[];
        cbePolicy?: CbePolicyRateInfo | null;
        worldBank?: MacroIndicator[];
        worldBankStatus?: 'LIVE' | 'UNAVAILABLE';
        usdEgpHistory?: { date: string; close: number }[];
      }>('/api/macro')
        .then((macJson) => {
          if (!macJson) return;
          const liveNowFx = get().liveTicks?.fx;
          const rawList = macJson.cbeAndFx ?? syncedOverview.macroHighlights;
          const livePolicy = macJson.cbePolicy ?? overview.cbePolicy ?? get().cbePolicy;
          const patchedCbeFx = syncMacroListWithLiveFx(
            rawList,
            {
              usdEgp: liveNowFx?.usdEgp ?? syncedUsdEgp,
              eurEgp: liveNowFx?.eurEgp ?? commJson?.eurEgp,
              gbpEgp: liveNowFx?.gbpEgp ?? commJson?.gbpEgp,
              sarEgp: liveNowFx?.sarEgp ?? commJson?.sarEgp,
              aedEgp: liveNowFx?.aedEgp ?? commJson?.aedEgp,
              gbpUsd: liveNowFx?.gbpUsd ?? commJson?.gbpUsd,
              sarUsd: liveNowFx?.sarUsd ?? commJson?.sarUsd,
              aedUsd: liveNowFx?.aedUsd ?? commJson?.aedUsd,
            },
            get().liveTicks?.commodities?.['gold-spot']?.priceUsd ?? commJson?.quotes?.['gold-spot']?.priceUsd,
            livePolicy,
          );
          set({
            cbeAndFx: patchedCbeFx,
            cbePolicy: livePolicy ?? null,
            worldBankMacro: macJson.worldBank ?? [],
            worldBankStatus: macJson.worldBankStatus ?? 'UNAVAILABLE',
            usdEgpHistory: macJson.usdEgpHistory ?? [],
          });
        })
        .catch(() => {});
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Market bootstrap error',
      });
    }
  },

  refreshNews: async (
    q?: string,
    regionOverride?: MarketRegion,
    opts: { silent?: boolean; live?: boolean; refresh?: boolean } = {},
  ) => {
    const targetRegion = regionOverride ?? get().marketRegion;
    const defaultQuery = INTERNATIONAL_MARKETS[targetRegion]?.newsQuery ?? 'Egypt economy OR EGX';
    const effectiveQuery = q?.trim() || defaultQuery;
    const silent = Boolean(opts.silent);
    const liveParam = opts.live !== false ? '&live=1' : '';
    const refreshParam = opts.refresh ? '&refresh=1' : '';

    if (!silent) {
      set({ newsLoading: true });
    }
    try {
      const url = `/api/news?region=${encodeURIComponent(targetRegion)}&q=${encodeURIComponent(effectiveQuery)}${liveParam}${refreshParam}`;
      const json = await apiFetchJson<{
        region?: MarketRegion;
        articles: NewsArticle[];
        activeSources?: string[];
        liveFeedCount?: number;
        fetchedAt?: string;
        feedStatus: 'LIVE' | 'UNAVAILABLE';
        statusMessage: string;
      }>(url);
      if (get().marketRegion !== targetRegion) return;

      const incoming = json.articles ?? [];
      if (silent && incoming.length === 0 && get().news.length > 0) {
        set({
          newsLastUpdated: json.fetchedAt ?? new Date().toISOString(),
        });
        return;
      }

      set({
        news: incoming,
        newsSources: json.activeSources ?? [],
        newsLiveCount: json.liveFeedCount ?? (json.activeSources?.length ?? 0),
        newsLastUpdated: json.fetchedAt ?? new Date().toISOString(),
        newsStatus: json.feedStatus,
        newsMessage: json.statusMessage ?? '',
        newsRegion: json.region ?? targetRegion,
        newsLoading: false,
      });
    } catch (err) {
      if (get().marketRegion !== targetRegion) return;
      if (silent && get().news.length > 0) {
        return;
      }
      set({
        news: [],
        newsSources: [],
        newsLiveCount: 0,
        newsLastUpdated: new Date().toISOString(),
        newsStatus: 'UNAVAILABLE',
        newsMessage: err instanceof Error ? err.message : 'Unable to reach news feed',
        newsRegion: targetRegion,
        newsLoading: false,
      });
    }
  },

  refreshProviders: async () => {
    try {
      const json = await apiFetchJson<{ providers: ProviderStatus[] }>('/api/providers');
      set({ providers: json.providers });
    } catch {
      // ignore transient
    }
  },

  pushLiveEvents: (ev) => set({ liveEvents: ev }),

  applyLiveTicks: (frame: LiveTickFrame) => {
    const state = get();
    const isRegionOpen = frame.marketOpenMap?.[state.marketRegion] === true;
    const hasValidFx = typeof frame.fx?.usdEgp === 'number' && Number.isFinite(frame.fx.usdEgp) && frame.fx.usdEgp > 0;
    if (hasValidFx) {
      syncLiveFxRatesMap(frame.fx);
    }

    const patchStock = (s: StockSnapshot): StockSnapshot => {
      const t = frame.equities[s.symbol];
      if (!t) return s;
      return {
        ...s,
        close: t.close,
        changePercent: t.changePercent,
        volume: t.volume,
        high: t.high ?? Math.max(s.high, t.close),
        low: t.low ?? Math.min(s.low > 0 ? s.low : t.close, t.close),
        change: t.change ?? s.change,
        dollarVolume: t.dollarVolume ?? s.dollarVolume,
      };
    };

    const patchList = (list: StockSnapshot[]) => {
      if (!isRegionOpen) return list;
      return list.map(patchStock);
    };

    const nextStocks = patchList(state.stocks);
    const nextRegionalCache: Partial<Record<MarketRegion, StockSnapshot[]>> = {
      ...state.regionalStocksCache,
    };
    for (const regKey of Object.keys(nextRegionalCache) as MarketRegion[]) {
      if (frame.marketOpenMap?.[regKey] === true && nextRegionalCache[regKey]) {
        nextRegionalCache[regKey] = nextRegionalCache[regKey]!.map(patchStock);
      }
    }
    if (isRegionOpen) {
      nextRegionalCache[state.marketRegion] = nextStocks;
    } else if (frame.marketOpenMap) {
      for (const s of Object.values(state.regionalStocksCache).flat()) {
        if (!s) continue;
        const r = inferMarketRegionFromSymbol(s.symbol);
        if (frame.marketOpenMap[r] === true && nextRegionalCache[r]) {
          break;
        }
      }
    }

    const regIdx = frame.indices[state.marketRegion];
    const nextUsdEgp = hasValidFx ? frame.fx.usdEgp : state.overview?.usdEgpRate ?? 54.09;
    const spotGoldUsd = frame.commodities?.['gold-spot']?.priceUsd;
    const fxPatch = {
      usdEgp: nextUsdEgp,
      eurEgp: frame.fx?.eurEgp,
      gbpEgp: frame.fx?.gbpEgp,
      sarEgp: frame.fx?.sarEgp,
      aedEgp: frame.fx?.aedEgp,
      gbpUsd: frame.fx?.gbpUsd,
      sarUsd: frame.fx?.sarUsd,
      aedUsd: frame.fx?.aedUsd,
    };

    const nextRegionSnap = state.regionSnapshot
      ? {
          ...state.regionSnapshot,
          usdEgpRate: hasValidFx ? frame.fx.usdEgp : state.regionSnapshot.usdEgpRate,
          mainIndexClose: isRegionOpen && regIdx?.price ? regIdx.price : state.regionSnapshot.mainIndexClose,
          mainIndexChangePct: isRegionOpen && regIdx ? regIdx.changePct : state.regionSnapshot.mainIndexChangePct,
          stocks: patchList(state.regionSnapshot.stocks),
        }
      : null;

    const nextOverview = state.overview
      ? {
          ...state.overview,
          usdEgpRate: hasValidFx ? frame.fx.usdEgp : state.overview.usdEgpRate,
          macroHighlights: syncMacroListWithLiveFx(
            state.overview.macroHighlights,
            fxPatch,
            spotGoldUsd,
            state.cbePolicy,
          ),
          topGainers: patchList(state.overview.topGainers),
          topLosers: patchList(state.overview.topLosers),
          mostActiveTurnover: patchList(state.overview.mostActiveTurnover),
          mostActiveRelVol: patchList(state.overview.mostActiveRelVol),
        }
      : null;

    const nextCbeAndFx = syncMacroListWithLiveFx(
      state.cbeAndFx,
      fxPatch,
      spotGoldUsd,
      state.cbePolicy,
    );

    const alertEval = evaluatePriceAlerts(state.priceAlerts, nextStocks, frame.timestamp);
    if (alertEval.newlyTriggered.length > 0) {
      try {
        localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(alertEval.updatedRules));
      } catch {
        // ignore
      }
      for (const hit of alertEval.newlyTriggered) {
        void pushAppNotificationAndDispatch(
          {
            id: `alert-hit-${hit.id}`,
            title: `Price Alert Triggered: ${hit.symbol}`,
            titleAr: `تحقق تنبيه السعر: ${hit.symbol}`,
            body: `${hit.symbol} crossed ${hit.condition} ${hit.threshold} ${hit.currency} (observed ${hit.triggeredValue?.toFixed(2)})`,
            bodyAr: `تجاوز ${hit.symbol} المستوى المحدد ${hit.threshold} ${hit.currency} (السعر المرصود ${hit.triggeredValue?.toFixed(2)})`,
            category: 'MARKET_ALERT',
            link: '/alerts',
          },
          { sound: false },
        );
      }
    }

    set({
      liveTicks: frame,
      stocks: nextStocks,
      regionalStocksCache: nextRegionalCache,
      regionSnapshot: nextRegionSnap,
      overview: nextOverview,
      cbeAndFx: nextCbeAndFx,
      lastDataSyncIso: frame.timestamp || new Date().toISOString(),
      ...(alertEval.newlyTriggered.length > 0 ? { priceAlerts: alertEval.updatedRules } : {}),
    });
  },
}));
