import { create } from 'zustand';
import type {
  DetectedEvent,
  DisplayCurrency,
  DividendEvent,
  LanguageCode,
  MacroIndicator,
  MarketOverviewPayload,
  NewsArticle,
  ProviderStatus,
  SectorSummary,
  StockSnapshot,
  ThemeMode,
  ViewMode,
  MarketRegion,
} from '../shared/types.ts';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';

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

  // Base EGX cache for clean switching
  baseEgxStocks: StockSnapshot[];
  baseEgxSectors: SectorSummary[];
  baseEgxOverview: MarketOverviewPayload | null;

  // Market State
  loading: boolean;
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
  newsStatus: 'LIVE' | 'UNAVAILABLE' | null;
  newsMessage: string;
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
  refreshNews: (q?: string) => Promise<void>;
  refreshProviders: () => Promise<void>;
  pushLiveEvents: (ev: DetectedEvent[]) => void;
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

  loading: true,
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
  newsStatus: null,
  newsMessage: '',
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
      set({
        marketRegion: 'EGX',
        stocks: baseEgxStocks.length > 0 ? baseEgxStocks : get().stocks,
        sectors: baseEgxSectors.length > 0 ? baseEgxSectors : get().sectors,
        overview: baseEgxOverview ?? get().overview,
        selectedSymbol: 'COMI.EGX',
        chartSymbol: 'COMI.EGX',
      });
      void get().refreshNews('Egypt economy OR EGX OR Cairo banking');
      return;
    }

    const market = INTERNATIONAL_MARKETS[region];
    if (!market) return;

    const currentOverview = get().overview;
    const regionOverview: MarketOverviewPayload = {
      asOfDate: new Date().toISOString().slice(0, 10),
      usdEgpRate: currentOverview?.usdEgpRate ?? 54.07,
      totalStocks: market.stocks.length,
      advancers: market.advancers,
      decliners: market.decliners,
      unchanged: market.unchanged,
      totalTurnoverEGP: 5000000000,
      egx30Latest: null,
      egx30Prev: null,
      shariahLatest: null,
      topGainers: [...market.stocks].sort((a, b) => b.changePercent - a.changePercent).slice(0, 8),
      topLosers: [...market.stocks].sort((a, b) => a.changePercent - b.changePercent).slice(0, 8),
      mostActiveTurnover: [...market.stocks].sort((a, b) => b.dollarVolume - a.dollarVolume).slice(0, 8),
      mostActiveRelVol: [...market.stocks].sort((a, b) => (b.relVolume ?? 0) - (a.relVolume ?? 0)).slice(0, 8),
      sectors: market.sectors,
      events: [],
      macroHighlights: currentOverview?.macroHighlights ?? [],
      egx0Feed: null,
      dataStatus: 'VERIFIED_EOD_SNAPSHOT',
    };

    set({
      marketRegion: region,
      stocks: market.stocks,
      sectors: market.sectors,
      overview: regionOverview,
      selectedSymbol: market.stocks[0]?.symbol ?? get().selectedSymbol,
      chartSymbol: market.stocks[0]?.symbol ?? get().chartSymbol,
    });
    void get().refreshNews(market.newsQuery);
  },

  bootstrapMarketData: async () => {
    set({ loading: true, error: null });
    try {
      const [ovRes, stRes, divRes, provRes] = await Promise.all([
        fetch('/api/market/overview'),
        fetch('/api/market/stocks?universe=ALL'),
        fetch('/api/market/dividends'),
        fetch('/api/providers'),
      ]);
      if (!ovRes.ok || !stRes.ok) throw new Error('Failed to load EGX market endpoints');

      const overview = (await ovRes.json()) as MarketOverviewPayload;
      const stJson = (await stRes.json()) as { stocks: StockSnapshot[] };
      const divJson = (await divRes.json()) as {
        calendar: DividendEvent[];
        comiHistory: DividendEvent[];
      };
      const provJson = (await provRes.json()) as { providers: ProviderStatus[] };

      const activeRegion = get().marketRegion;
      const isEgx = activeRegion === 'EGX';
      const intlMarket = !isEgx ? INTERNATIONAL_MARKETS[activeRegion] : null;

      set({
        loading: false,
        baseEgxStocks: stJson.stocks,
        baseEgxSectors: overview.sectors,
        baseEgxOverview: overview,
        overview: isEgx || !intlMarket ? overview : get().overview,
        stocks: isEgx || !intlMarket ? stJson.stocks : intlMarket.stocks,
        sectors: isEgx || !intlMarket ? overview.sectors : intlMarket.sectors,
        dividends: divJson.calendar,
        comiDividends: divJson.comiHistory,
        cbeAndFx: overview.macroHighlights,
        providers: provJson.providers,
        liveEvents: overview.events,
      });

      // Fetch live World Bank + FX history asynchronously without blocking UI
      fetch('/api/macro')
        .then((r) => (r.ok ? r.json() : null))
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

  refreshNews: async (q?: string) => {
    try {
      const queryParam = q ? `?q=${encodeURIComponent(q)}` : '';
      const res = await fetch(`/api/news${queryParam}`);
      const json = (await res.json()) as {
        articles: NewsArticle[];
        activeSources?: string[];
        feedStatus: 'LIVE' | 'UNAVAILABLE';
        statusMessage: string;
      };
      set({
        news: json.articles ?? [],
        newsSources: json.activeSources ?? [],
        newsStatus: json.feedStatus,
        newsMessage: json.statusMessage ?? '',
      });
    } catch (err) {
      set({
        news: [],
        newsSources: [],
        newsStatus: 'UNAVAILABLE',
        newsMessage: err instanceof Error ? err.message : 'Unable to reach news feed',
      });
    }
  },

  refreshProviders: async () => {
    try {
      const res = await fetch('/api/providers');
      if (!res.ok) return;
      const json = (await res.json()) as { providers: ProviderStatus[] };
      set({ providers: json.providers });
    } catch {
      // ignore transient
    }
  },

  pushLiveEvents: (ev) => set({ liveEvents: ev }),
}));
