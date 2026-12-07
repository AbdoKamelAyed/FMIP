import { create } from 'zustand';
import type {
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
import { apiFetchJson } from '../utils/apiClient.ts';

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
  bootstrapMarketData: () => Promise<void>;
  refreshNews: (
    q?: string,
    region?: MarketRegion,
    opts?: { silent?: boolean; live?: boolean },
  ) => Promise<void>;
  refreshProviders: () => Promise<void>;
  pushLiveEvents: (ev: DetectedEvent[]) => void;
  applyLiveTicks: (frame: LiveTickFrame) => void;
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

  setSelectedSymbol: (selectedSymbol) => set({ selectedSymbol }),
  setChartSymbol: (chartSymbol) => set({ chartSymbol }),
  setTimeframe: (timeframe) => set({ timeframe }),
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),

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
      usdEgpRate: currentOverview?.usdEgpRate ?? 54.07,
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
      const [overview, stJson, divJson, provJson] = await Promise.all([
        apiFetchJson<MarketOverviewPayload>('/api/market/overview'),
        apiFetchJson<{ stocks: StockSnapshot[] }>('/api/market/stocks?universe=ALL'),
        apiFetchJson<{ calendar: DividendEvent[]; comiHistory: DividendEvent[] }>('/api/market/dividends'),
        apiFetchJson<{ providers: ProviderStatus[] }>('/api/providers'),
      ]);

      const activeRegion = get().marketRegion;
      const isEgx = activeRegion === 'EGX';

      set({
        loading: false,
        baseEgxStocks: stJson.stocks,
        baseEgxSectors: overview.sectors,
        baseEgxOverview: overview,
        regionalStocksCache: { ...get().regionalStocksCache, EGX: stJson.stocks },
        overview: isEgx ? overview : get().overview,
        stocks: isEgx ? stJson.stocks : get().stocks,
        sectors: isEgx ? overview.sectors : get().sectors,
        dividends: divJson.calendar,
        comiDividends: divJson.comiHistory,
        cbeAndFx: overview.macroHighlights,
        providers: provJson.providers,
        liveEvents: overview.events,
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
              regionSnapshot: { ...egxSnap, stocks: mergedStocks },
              stocks: mergedStocks,
              regionalStocksCache: { ...get().regionalStocksCache, EGX: mergedStocks },
            });
          })
          .catch(() => {});
      }

      // Fetch live World Bank + FX history asynchronously without blocking UI
      apiFetchJson<{
        cbeAndFx?: MacroIndicator[];
        worldBank?: MacroIndicator[];
        worldBankStatus?: 'LIVE' | 'UNAVAILABLE';
        usdEgpHistory?: { date: string; close: number }[];
      }>('/api/macro')
        .then((macJson) => {
          if (!macJson) return;
          set({
            cbeAndFx: macJson.cbeAndFx ?? overview.macroHighlights,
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
    opts: { silent?: boolean; live?: boolean } = {},
  ) => {
    const targetRegion = regionOverride ?? get().marketRegion;
    const defaultQuery = INTERNATIONAL_MARKETS[targetRegion]?.newsQuery ?? 'Egypt economy OR EGX';
    const effectiveQuery = q?.trim() || defaultQuery;
    const silent = Boolean(opts.silent);
    const liveParam = opts.live !== false ? '&live=1' : '';

    if (!silent) {
      set({ newsLoading: true });
    }
    try {
      const url = `/api/news?region=${encodeURIComponent(targetRegion)}&q=${encodeURIComponent(effectiveQuery)}${liveParam}`;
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
    const isCommOpen = frame.commoditiesOpen === true;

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
      // Also patch open markets even if user is viewing another closed market
      for (const s of Object.values(state.regionalStocksCache).flat()) {
        if (!s) continue;
        const r = inferMarketRegionFromSymbol(s.symbol);
        if (frame.marketOpenMap[r] === true && nextRegionalCache[r]) {
          break;
        }
      }
    }

    const regIdx = frame.indices[state.marketRegion];
    const nextRegionSnap = state.regionSnapshot
      ? {
          ...state.regionSnapshot,
          usdEgpRate: isCommOpen && frame.fx.usdEgp ? frame.fx.usdEgp : state.regionSnapshot.usdEgpRate,
          mainIndexClose: isRegionOpen && regIdx?.price ? regIdx.price : state.regionSnapshot.mainIndexClose,
          mainIndexChangePct: isRegionOpen && regIdx ? regIdx.changePct : state.regionSnapshot.mainIndexChangePct,
          stocks: patchList(state.regionSnapshot.stocks),
        }
      : null;

    const nextOverview = state.overview
      ? {
          ...state.overview,
          usdEgpRate: isCommOpen && frame.fx.usdEgp ? frame.fx.usdEgp : state.overview.usdEgpRate,
          topGainers: patchList(state.overview.topGainers),
          topLosers: patchList(state.overview.topLosers),
          mostActiveTurnover: patchList(state.overview.mostActiveTurnover),
          mostActiveRelVol: patchList(state.overview.mostActiveRelVol),
        }
      : null;

    set({
      liveTicks: frame,
      stocks: nextStocks,
      regionalStocksCache: nextRegionalCache,
      regionSnapshot: nextRegionSnap,
      overview: nextOverview,
    });
  },
}));
