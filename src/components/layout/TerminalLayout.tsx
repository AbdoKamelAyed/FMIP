import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  ArrowUpCircle,
  Bell,
  BookOpen,
  Bot,
  Briefcase,
  Calculator,
  CandlestickChart,
  Clock,
  Coins,
  Download,
  FileSpreadsheet,
  Filter,
  Globe,
  History,
  Layers,
  LayoutDashboard,
  LineChart,
  Menu,
  Moon,
  Newspaper,
  PieChart,
  RefreshCw,
  Scale,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sigma,
  Sparkles,
  Star,
  Sun,
  Target,
  TrendingUp,
  UserCircle2,
  X,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.ts';
import { useFirebase } from '../../contexts/FirebaseContext.tsx';
import { TRANSLATIONS } from '../../i18n/translations.ts';
import { StockSearchBar } from '../common/StockSearchBar.tsx';
import { computeMarketSchedule } from '../../engines/marketCalendar.ts';
import { INTERNATIONAL_MARKETS } from '../../data/internationalMarketsData.ts';
import { PWAInstallButton } from '../common/PWAInstallButton.tsx';
import { NotificationCenterModal } from '../common/NotificationCenterModal.tsx';
import {
  GUIDER_STORAGE_KEY,
  InteractiveGuiderModal,
} from '../common/InteractiveGuiderModal.tsx';
import { AccountProfileModal } from '../common/AccountProfileModal.tsx';
import { CoolSpinner } from '../common/CoolSpinner.tsx';
import { PullToRefresh } from '../common/PullToRefresh.tsx';
import { QuickReportDownloadModal } from '../common/QuickReportDownloadModal.tsx';
import { AppUpdateModal } from '../common/AppUpdateModal.tsx';
import {
  checkForAppUpdates,
  type AppVersionManifest,
  type UpdateEvaluationResult,
} from '../../utils/appUpdater.ts';
import { SUPPORTED_CURRENCIES } from '../../utils/currencyConverter.ts';
import { formatRegionalPrice } from '../../utils/formatters.ts';
import { detectStaticBackend } from '../../utils/apiClient.ts';
import {
  getActiveNotificationServiceWorker,
  loadNotificationPrefs,
  loadStoredNotifications,
  NOTIFICATION_CHANGED_EVENT,
  pushAppNotificationAndDispatch,
  evaluateMarketTickSurges,
  dispatchClosingReportNotification,
} from '../../utils/notificationService.ts';
import type { DetectedEvent, DisplayCurrency, LiveTickFrame, MarketRegion } from '../../shared/types.ts';

const REGIONS: { id: MarketRegion; label: string; flag: string; title: string }[] = [
  { id: 'US', label: 'Wall St', flag: '🇺🇸', title: 'Wall Street (NYSE & NASDAQ, Dow Jones, S&P 500)' },
  { id: 'EGX', label: 'EGX', flag: '🇪🇬', title: 'Egypt (EGX & NileX)' },
  { id: 'SA', label: 'SA', flag: '🇸🇦', title: 'Saudi Arabia (Tadawul & Nomu)' },
  { id: 'UAE', label: 'UAE', flag: '🇦🇪', title: 'UAE (DFM, ADX & Nasdaq Dubai)' },
  { id: 'CN', label: 'CN', flag: '🇨🇳', title: 'China Mainland (SSE & SZSE)' },
  { id: 'HK', label: 'HK', flag: '🇭🇰', title: 'Hong Kong (HKEX & GEM)' },
  { id: 'JP', label: 'JP', flag: '🇯🇵', title: 'Japan / Tokyo (TSE)' },
  { id: 'IN', label: 'IN', flag: '🇮🇳', title: 'India (NSE & BSE)' },
  { id: 'UK', label: 'UK', flag: '🇬🇧', title: 'United Kingdom (London LSE)' },
];

interface NavItem {
  path: string;
  key: string;
  icon: React.FC<{ className?: string }>;
}

interface NavGroup {
  groupKey: keyof typeof TRANSLATIONS.en.sections;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    groupKey: 'monitoring',
    items: [
      { path: '/', key: 'overview', icon: LayoutDashboard },
      { path: '/markets', key: 'markets', icon: Globe },
      { path: '/stocks', key: 'stocks', icon: CandlestickChart },
      { path: '/gold', key: 'gold', icon: Coins },
      { path: '/watchlists', key: 'watchlists', icon: Star },
      { path: '/sectors', key: 'sectors', icon: Layers },
    ],
  },
  {
    groupKey: 'quantitative',
    items: [
      { path: '/recommendations', key: 'recommendations', icon: Target },
      { path: '/technical', key: 'technical', icon: LineChart },
      { path: '/fundamental', key: 'fundamental', icon: Scale },
      { path: '/shariah', key: 'shariah', icon: ShieldCheck },
      { path: '/economic', key: 'economic', icon: Activity },
      { path: '/calculators', key: 'calculators', icon: Calculator },
      { path: '/news', key: 'news', icon: Newspaper },
      { path: '/scanner', key: 'scanner', icon: Filter },
    ],
  },
  {
    groupKey: 'intelligence',
    items: [
      { path: '/statistical', key: 'statistical', icon: Sigma },
      { path: '/forecasting', key: 'forecasting', icon: TrendingUp },
      { path: '/portfolio', key: 'portfolio', icon: Briefcase },
      { path: '/risk', key: 'risk', icon: ShieldAlert },
      { path: '/visualizations', key: 'visualizations', icon: PieChart },
    ],
  },
  {
    groupKey: 'governance',
    items: [
      { path: '/ai-analyst', key: 'ai', icon: Bot },
      { path: '/reports', key: 'reports', icon: FileSpreadsheet },
      { path: '/disclosures', key: 'disclosures', icon: BookOpen },
      { path: '/updates', key: 'updates', icon: History },
      { path: '/admin', key: 'admin', icon: Shield },
      { path: '/settings', key: 'settings', icon: Settings },
    ],
  },
];

export const TerminalLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const {
    theme,
    language,
    viewMode,
    currency,
    marketRegion,
    regionSnapshot,
    liveTicks,
    stocks,
    sidebarOpen,
    liveEvents,
    overview,
    setTheme,
    setLanguage,
    setViewMode,
    setCurrency,
    setMarketRegion,
    setSidebarOpen,
    pushLiveEvents,
    applyLiveTicks,
  } = useAppStore();
  const {
    user,
    userProfile,
    siteSettings,
    syncUserPreferences,
    trackSessionActivity,
  } = useFirebase();
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [notificationCenterOpen, setNotificationCenterOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [quickReportsOpen, setQuickReportsOpen] = useState(false);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [updateManifest, setUpdateManifest] = useState<AppVersionManifest | null>(null);
  const [updateEvaluation, setUpdateEvaluation] = useState<UpdateEvaluationResult | null>(null);
  const [isRefreshingGlobal, setIsRefreshingGlobal] = useState(false);
  const [guiderOpen, setGuiderOpen] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return false;
      const versionKey = `${GUIDER_STORAGE_KEY}_${siteSettings.guiderVersion || 'v2.6'}`;
      return !localStorage.getItem(GUIDER_STORAGE_KEY) && !localStorage.getItem(versionKey);
    } catch {
      return false;
    }
  });
  const [unreadCount, setUnreadCount] = useState(() =>
    loadStoredNotifications().filter((n) => !n.read).length,
  );
  const [nowDate, setNowDate] = useState<Date>(() => new Date());

  const handleManualRefresh = async () => {
    setIsRefreshingGlobal(true);
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([30, 20, 30]);
      } catch {
        // ignore
      }
    }
    window.dispatchEvent(
      new CustomEvent('fmip:manual-refresh', {
        detail: { region: marketRegion, timestamp: Date.now() },
      }),
    );
    try {
      const store = useAppStore.getState();
      await store.bootstrapMarketData();
      store.setMarketRegion(marketRegion);
    } catch {
      // ignore
    } finally {
      setTimeout(() => setIsRefreshingGlobal(false), 650);
    }
  };

  useEffect(() => {
    if (!siteSettings.guiderEnabled) return;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return;
      const versionKey = `${GUIDER_STORAGE_KEY}_${siteSettings.guiderVersion || 'v2.6'}`;
      if (!localStorage.getItem(versionKey)) {
        setGuiderOpen(true);
      }
    } catch {
      // ignore storage errors
    }
  }, [siteSettings.guiderEnabled, siteSettings.guiderVersion]);

  useEffect(() => {
    void getActiveNotificationServiceWorker();
    const syncUnread = () => {
      setUnreadCount(loadStoredNotifications().filter((n) => !n.read).length);
    };
    window.addEventListener(NOTIFICATION_CHANGED_EVENT, syncUnread);
    return () => window.removeEventListener(NOTIFICATION_CHANGED_EVENT, syncUnread);
  }, []);

  // Periodic & startup in-app OTA update check
  useEffect(() => {
    let active = true;
    const runSilentCheck = async () => {
      try {
        const res = await checkForAppUpdates({
          notifyIfAvailable: true,
          isAr: language === 'ar',
        });
        if (!active) return;
        setUpdateAvailable(res.evaluation.hasUpdate);
        setUpdateManifest(res.manifest);
        setUpdateEvaluation(res.evaluation);
      } catch {
        // ignore transient offline update checks
      }
    };
    void runSilentCheck();
    const timer = setInterval(() => {
      void runSilentCheck();
    }, 5 * 60 * 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [language]);

  useEffect(() => {
    const interval = setInterval(() => {
      setNowDate(new Date());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const activeSchedule = computeMarketSchedule(marketRegion, nowDate);
  const activeProfile = INTERNATIONAL_MARKETS[marketRegion];
  const activeIdxTick = liveTicks?.indices[marketRegion];

  const t = TRANSLATIONS[language];

  // Sync HTML root attributes on mount/update
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  }, [theme, language]);

  const surgeNotifMapRef = useRef<Map<string, number>>(new Map());

  // Intraday price surge (>3%) notification watcher with cooldown
  useEffect(() => {
    if (stocks.length > 0) {
      const surge = evaluateMarketTickSurges(stocks, surgeNotifMapRef.current, 3.0, 60_000);
      if (surge) {
        void pushAppNotificationAndDispatch(
          {
            title: language === 'ar' ? surge.titleAr : surge.titleEn,
            titleAr: surge.titleAr,
            body: language === 'ar' ? surge.bodyAr : surge.bodyEn,
            bodyAr: surge.bodyAr,
            category: 'PRICE_SURGE',
            link: `/stocks?symbol=${encodeURIComponent(surge.symbol)}`,
          },
          { sound: true },
        );
      }
    }
  }, [stocks, liveTicks, language]);

  // Market closing report notification trigger
  useEffect(() => {
    if (!activeSchedule.isOpen) {
      const today = new Date().toISOString().slice(0, 10);
      const key = `fmip_closing_notif_${marketRegion}_${today}`;
      try {
        if (!localStorage.getItem(key)) {
          localStorage.setItem(key, '1');
          void dispatchClosingReportNotification(marketRegion, today, language === 'ar');
        }
      } catch {
        // ignore storage errors
      }
    }
  }, [activeSchedule.isOpen, marketRegion, language]);

  // WebSocket 1-second live telemetry & tick subscription (skipped in static hosting mode)
  useEffect(() => {
    let ws: WebSocket | null = null;
    let closedByUser = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closedByUser) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws/market`);
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data) as
            | { type: 'SNAPSHOT_SYNC'; topEvents?: unknown[] }
            | LiveTickFrame;
          if (msg.type === 'SNAPSHOT_SYNC' && Array.isArray(msg.topEvents)) {
            const incoming = msg.topEvents as DetectedEvent[];
            pushLiveEvents(incoming);
            const prefs = loadNotificationPrefs();
            const topHigh = incoming.find((e) => e.severity === 'HIGH');
            if (
              topHigh &&
              prefs.autoMarketAlerts &&
              typeof Notification !== 'undefined' &&
              Notification.permission === 'granted'
            ) {
              const existing = loadStoredNotifications();
              const eventNotifId = `ws-${topHigh.id}`;
              if (!existing.some((n) => n.id === eventNotifId)) {
                void pushAppNotificationAndDispatch(
                  {
                    id: eventNotifId,
                    title: `🚨 ${topHigh.symbol}: ${topHigh.metricLabel}`,
                    titleAr: `🚨 ${topHigh.symbol}: ${topHigh.metricLabel}`,
                    body: topHigh.description,
                    bodyAr: topHigh.description,
                    category: 'MARKET_ALERT',
                    link: '/stocks',
                  },
                  { sound: prefs.soundEnabled },
                );
              }
            }
          } else if (msg.type === 'LIVE_TICKS') {
            applyLiveTicks(msg);
          }
        } catch {
          // ignore malformed frames
        }
      };
      ws.onclose = () => {
        if (!closedByUser) {
          reconnectTimer = setTimeout(connect, 2500);
        }
      };
    };

    void detectStaticBackend().then((isStatic) => {
      if (!isStatic && !closedByUser) {
        connect();
      }
    });

    return () => {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [pushLiveEvents, applyLiveTicks]);

  let currentLabel = t.nav.overview;
  let currentGroupLabel = t.sections.monitoring;
  const normalizedPathname = location.pathname.replace(/\/+$/, '') || '/';
  for (const grp of NAV_GROUPS) {
    const match = grp.items.find((it) => it.path === normalizedPathname);
    if (match) {
      currentLabel = t.nav[match.key] ?? match.key;
      currentGroupLabel = t.sections[grp.groupKey];
      break;
    }
  }

  const handleToggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    void syncUserPreferences({
      language,
      theme: next,
      viewMode,
      currency,
      defaultSymbol: useAppStore.getState().selectedSymbol,
    });
  };

  const handleToggleLang = () => {
    const next = language === 'en' ? 'ar' : 'en';
    setLanguage(next);
    void syncUserPreferences({
      language: next,
      theme,
      viewMode,
      currency,
      defaultSymbol: useAppStore.getState().selectedSymbol,
    });
  };

  const handleCurrencyChange = (nextCurrency: DisplayCurrency) => {
    setCurrency(nextCurrency);
    void syncUserPreferences({
      language,
      theme,
      viewMode,
      currency: nextCurrency,
      defaultSymbol: useAppStore.getState().selectedSymbol,
    });
  };

  useEffect(() => {
    trackSessionActivity({
      marketRegion,
      currency,
      language,
      activeRoute: normalizedPathname,
    });
  }, [marketRegion, currency, language, normalizedPathname, trackSessionActivity]);

  const handleCloseGuider = () => {
    try {
      localStorage.setItem(GUIDER_STORAGE_KEY, '1');
      const versionKey = `${GUIDER_STORAGE_KEY}_${siteSettings.guiderVersion || 'v2.6'}`;
      localStorage.setItem(versionKey, '1');
    } catch {
      // ignore
    }
    setGuiderOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#0F172A] border-e border-slate-200 dark:border-slate-800 w-64 select-none">
      <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <img
            src={`${import.meta.env.BASE_URL || '/'}icon.svg`}
            alt="FMIP Terminal Logo"
            className="w-8 h-8 rounded-lg shadow-sm border border-sky-500/30 shrink-0 object-contain bg-[#0B1120]"
          />
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-white leading-none">
              {t.brandTitle}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-[160px]">
              {t.brandSubtitle}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {/* Active Market Region Switcher */}
        <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0c1322] space-y-2">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            <span>{t.topBar.marketMode}</span>
            <span className="font-mono text-sky-500 font-bold">{marketRegion}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {REGIONS.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setMarketRegion(r.id)}
                title={r.title}
                className={`py-1.5 px-1 rounded-md text-[11px] font-medium flex items-center justify-center gap-1 border transition-all ${
                  marketRegion === r.id
                    ? 'bg-sky-600 text-white border-sky-600 shadow-sm font-bold'
                    : 'border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                }`}
              >
                <span>{r.flag}</span>
                <span className="font-mono text-[10px]">{r.label}</span>
              </button>
            ))}
          </div>
        </div>

        {NAV_GROUPS.map((group) => (
          <div key={group.groupKey}>
            <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              {t.sections[group.groupKey]}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                      }`
                    }
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{t.nav[item.key]}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 w-full max-w-full overflow-x-hidden">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block shrink-0">{sidebarContent}</aside>

      {/* Mobile Drawer Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col w-full max-w-full overflow-x-hidden">
        {/* Top Header Bar */}
        <header className="h-14 px-2 sm:px-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] flex items-center justify-between gap-1.5 sm:gap-3 shrink-0 w-full max-w-full">
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate flex items-center gap-1.5 min-w-0">
              <span className="font-bold text-sm tracking-tight text-slate-900 dark:text-white shrink-0">
                FMIP
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">/</span>
              <span className="hidden 2xl:inline">{currentGroupLabel}</span>
              <span className="hidden 2xl:inline">/</span>
              <span className="hidden sm:inline font-medium text-slate-700 dark:text-slate-300 truncate max-w-[140px]">
                {currentLabel}
              </span>
            </div>
          </div>

          {/* Top Header Market Region Switcher (compact select below 2xl to prevent 1440px overflow) */}
          <div className="hidden lg:flex 2xl:hidden shrink-0 items-center">
            <select
              aria-label="Select active market region"
              value={marketRegion}
              onChange={(e) => setMarketRegion(e.target.value as MarketRegion)}
              className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0c1322] text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-sky-500"
            >
              {REGIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.flag} {r.label}
                </option>
              ))}
            </select>
          </div>
          <div className="hidden 2xl:flex shrink-0 items-center border border-slate-200 dark:border-slate-700/80 rounded-lg text-xs bg-slate-50 dark:bg-[#0c1322] p-0.5 gap-0.5">
            {REGIONS.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setMarketRegion(r.id)}
                title={r.title}
                className={`px-1.5 py-1 rounded-md font-medium text-[11px] flex items-center gap-1 whitespace-nowrap transition-all ${
                  marketRegion === r.id
                    ? 'bg-sky-600 text-white font-bold shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-slate-800/60'
                }`}
              >
                <span>{r.flag}</span>
                <span className="font-mono">{r.label}</span>
              </button>
            ))}
          </div>

          <StockSearchBar
            mode="global"
            className="hidden md:block flex-1 min-w-[140px] max-w-xs 2xl:max-w-md"
          />

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Executive vs Research Mode */}
            <div className="hidden md:flex border border-slate-200 dark:border-slate-700 rounded overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => setViewMode('executive')}
                className={`px-2.5 py-1 font-medium whitespace-nowrap ${
                  viewMode === 'executive'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {t.topBar.executive}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('research')}
                className={`px-2.5 py-1 font-medium whitespace-nowrap ${
                  viewMode === 'research'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {t.topBar.research}
              </button>
            </div>

            {/* Universal 10-Currency Selector */}
            <select
              aria-label={t.topBar.currencyLabel}
              value={currency}
              onChange={(e) => handleCurrencyChange(e.target.value as DisplayCurrency)}
              className="px-1.5 sm:px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0c1322] text-[11px] sm:text-xs font-mono font-bold text-sky-700 dark:text-sky-300 focus:outline-none focus:border-sky-500 shrink-0"
              title={language === 'ar' ? 'تغيير عملة العرض لكل المنصة' : 'Change app display currency'}
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>

            {/* Language Toggle */}
            <button
              type="button"
              onClick={handleToggleLang}
              className="px-1.5 sm:px-2 py-1 text-[11px] sm:text-xs font-medium border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              title={language === 'ar' ? 'التبديل بين العربية والإنجليزية' : 'Toggle English / Arabic'}
            >
              {language === 'en' ? 'عربي' : 'EN'}
            </button>

            {/* Interactive Guider / Updates Tour */}
            <button
              type="button"
              onClick={() => setGuiderOpen(true)}
              className="hidden sm:inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 text-sky-600 dark:text-sky-400"
              aria-label={t.topBar.tour}
              title={t.topBar.tour}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">{t.topBar.tour}</span>
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={handleToggleTheme}
              className="p-1 sm:p-1.5 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-slate-600" />
              )}
            </button>

            {/* Cool Spinner Manual Market Data Refresh */}
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshingGlobal}
              className="p-1 sm:p-1.5 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 text-sky-600 dark:text-sky-400 inline-flex items-center gap-1 active:scale-95 transition-all"
              aria-label={language === 'ar' ? 'تحديث فوري للأسواق' : 'Refresh Market Data'}
              title={language === 'ar' ? 'تحديث فوري لأسعار الأسهم والمؤشرات' : 'Instant Refresh Live Market Data'}
            >
              {isRefreshingGlobal ? (
                <CoolSpinner size="xs" variant="cyber" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 hover:rotate-180 transition-transform duration-500" />
              )}
            </button>

            {/* In-App OTA Updater Trigger */}
            <button
              type="button"
              onClick={() => setUpdateModalOpen(true)}
              className={`relative p-1 sm:px-2 sm:py-1 border rounded shrink-0 inline-flex items-center gap-1 text-[11px] font-medium transition-all ${
                updateAvailable
                  ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              aria-label={language === 'ar' ? 'فحص وتحديث التطبيق من الداخل' : 'Check for App Updates'}
              title={
                updateAvailable
                  ? language === 'ar'
                    ? 'يوجد تحديث جديد للتطبيق — اضغط للتطبيق فوراً'
                    : 'App update ready — click to apply inside the app'
                  : language === 'ar'
                    ? 'تحديث التطبيق ومزامنة الإصدار الحي'
                    : 'Check for In-App OTA Updates'
              }
            >
              <ArrowUpCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xl:inline">
                {updateAvailable
                  ? language === 'ar'
                    ? 'تحديث متاح'
                    : 'Update Ready'
                  : language === 'ar'
                    ? 'تحديث'
                    : 'Update'}
              </span>
              {updateAvailable && (
                <span className="absolute -top-1 -end-1 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0F172A] animate-pulse" />
              )}
            </button>

            {/* PWA Install Button */}
            <PWAInstallButton compact />

            {/* Live Notification Center Trigger */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotificationCenterOpen(true)}
                className="p-1 sm:p-1.5 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 relative transition-all"
                aria-label="Open Live Notification Center"
                title={language === 'ar' ? 'الإشعارات والتنبيهات الفورية' : 'Notifications & Live Alerts'}
              >
                <Bell className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                {(unreadCount > 0 || liveEvents.length > 0) && (
                  <span className="absolute -top-1 -end-1 w-3.5 h-3.5 rounded-full bg-rose-500 text-[9px] font-mono text-white font-bold flex items-center justify-center animate-pulse">
                    {unreadCount > 0 ? unreadCount : Math.min(9, liveEvents.length)}
                  </span>
                )}
              </button>
              {alertsOpen && (
                <div className="absolute end-0 mt-2 w-84 max-h-[420px] overflow-y-auto z-40 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl p-3.5 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        {language === 'ar' ? 'حالة المنصة والتنبيهات' : 'System Status & Alerts'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAlertsOpen(false)}
                      className="text-xs text-slate-400 hover:text-slate-200"
                    >
                      {language === 'ar' ? 'إغلاق' : 'Close'}
                    </button>
                  </div>

                  {/* System Services Status */}
                  <div className="p-2.5 rounded bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-1.5 text-[11px]">
                    <div className="font-semibold text-slate-700 dark:text-slate-300">
                      {language === 'ar' ? 'حالة الربط وتدفق الأسعار' : 'Active Integrations & Market Feed'}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
                      <div className="flex items-center gap-1.5">
                        <span className={`w-1.5 h-1.5 rounded-full ${activeSchedule.isOpen ? 'bg-emerald-500' : 'bg-rose-400'}`} />
                        <span>{marketRegion}: {activeSchedule.isOpen ? 'LIVE' : 'FROZEN CLOSE'}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className={`w-1.5 h-1.5 rounded-full ${liveTicks?.commoditiesOpen ? 'bg-emerald-500' : 'bg-amber-400'}`} />
                        <span>Metals/FX: {liveTicks?.commoditiesOpen ? 'LIVE' : 'WEEKEND'}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        <span>TradingView: Active</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        <span>Clock Sync: 1s</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 pt-1">
                    Live Market Events &amp; Anomalies ({liveEvents.length})
                  </div>

                  <div className="space-y-2">
                    {liveEvents.slice(0, 8).map((ev) => (
                      <div
                        key={ev.id}
                        className="text-xs border-b border-slate-100 dark:border-slate-800/70 pb-2 last:border-none"
                      >
                        <div className="flex items-center justify-between font-mono">
                          <span className="font-semibold text-sky-600 dark:text-sky-400">
                            {ev.symbol}
                          </span>
                          <span
                            className={
                              ev.severity === 'HIGH'
                                ? 'text-rose-500 font-semibold'
                                : ev.severity === 'MEDIUM'
                                  ? 'text-amber-500 font-semibold'
                                  : 'text-slate-400'
                            }
                          >
                            {ev.metricLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                          {ev.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Account & Profile Modal Trigger */}
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className={`px-2 sm:px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                user
                  ? 'border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  : 'bg-sky-600 hover:bg-sky-700 text-white'
              }`}
              aria-label={t.topBar.profile}
            >
              <UserCircle2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {user
                  ? userProfile?.displayName?.split(' ')[0] || user.displayName?.split(' ')[0] || t.topBar.profile
                  : t.topBar.signIn}
              </span>
            </button>
          </div>
        </header>

        {/* Maintenance / Admin Announcement Banner */}
        {(siteSettings.siteMode === 'MAINTENANCE' || siteSettings.bannerMessageEn || siteSettings.bannerMessageAr) && (
          <div
            className={`px-4 py-1.5 text-xs font-medium flex items-center justify-center gap-2 border-b ${
              siteSettings.siteMode === 'MAINTENANCE'
                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                : 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20'
            }`}
          >
            <span>
              {siteSettings.siteMode === 'MAINTENANCE'
                ? language === 'ar'
                  ? '⚠️ المنصة في وضع الصيانة المجدولة — البيانات للعرض فقط.'
                  : '⚠️ Scheduled Maintenance Mode active — read-only display.'
                : language === 'ar'
                  ? siteSettings.bannerMessageAr || siteSettings.bannerMessageEn
                  : siteSettings.bannerMessageEn || siteSettings.bannerMessageAr}
            </span>
          </div>
        )}

        {/* Mobile Global Search Bar */}
        <div className="md:hidden px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] w-full max-w-full">
          <StockSearchBar mode="global" className="w-full" />
        </div>

        {/* Live Multi-Market 1-Second Telemetry, Status & Commodity Ribbon */}
        <div className="bg-slate-100/90 dark:bg-[#0c1322] border-b border-slate-200 dark:border-slate-800/80 px-3 py-2 text-[11px] flex items-center overflow-x-auto no-scrollbar gap-x-3 shrink-0 select-none w-full max-w-full">
          {/* Active Market Local Clock (1s Live) & Open/Closed Status */}
          <div className="flex items-center gap-2 shrink-0 font-mono">
            <Clock className={`w-3.5 h-3.5 shrink-0 ${activeSchedule.isOpen ? 'text-emerald-500 animate-pulse' : 'text-amber-500'}`} />
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {activeProfile?.flag} {activeSchedule.timezoneShort}:
            </span>
            <span className="text-sky-600 dark:text-sky-400 font-bold tabular-nums">
              {activeSchedule.localTimeStr}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wide ${
                activeSchedule.isOpen
                  ? 'bg-emerald-500/20 text-emerald-500 border border-emerald-500/40'
                  : activeSchedule.phase === 'PRE_OPEN' || activeSchedule.phase === 'LUNCH_BREAK'
                    ? 'bg-amber-500/20 text-amber-500 border border-amber-500/40'
                    : 'bg-rose-500/15 text-rose-500 border border-rose-500/30'
              }`}
            >
              {language === 'ar' ? activeSchedule.statusLabelAr : activeSchedule.statusLabelEn}
            </span>
          </div>

          <div className="h-3.5 w-px bg-slate-300 dark:bg-slate-700 shrink-0" />

          {/* Active Region Benchmark Index (1s Live Tick) */}
          <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
            <span className="text-slate-500 dark:text-slate-400">
              {activeIdxTick?.name ?? activeProfile?.mainIndexName ?? 'Index'}:
            </span>
            <span className="font-bold text-slate-900 dark:text-white">
              {(
                activeIdxTick?.price ??
                (marketRegion === 'EGX'
                  ? overview?.egx0Feed?.indices[0]?.close ?? overview?.egx30Latest?.close ?? 31450.25
                  : regionSnapshot?.mainIndexClose ?? activeProfile?.mainIndexClose ?? 0)
              ).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
            {(() => {
              const pct =
                activeIdxTick?.changePct ??
                (marketRegion === 'EGX'
                  ? overview?.egx0Feed?.indices[0]?.dayPct ?? 0
                  : regionSnapshot?.mainIndexChangePct ?? activeProfile?.mainIndexChangePct ?? 0);
              return (
                <span className={pct >= 0 ? 'text-emerald-500 font-semibold' : 'text-rose-500 font-semibold'}>
                  ({pct >= 0 ? '+' : ''}
                  {pct.toFixed(2)}%)
                </span>
              );
            })()}
          </div>

          <div className="h-3.5 w-px bg-slate-300 dark:bg-slate-700 shrink-0" />

          {/* Live Spot Gold & Egypt 21K Converted to Active App Currency */}
          <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
            <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
              <Coins className="w-3 h-3" />
              {language === 'ar' ? 'الذهب' : 'XAU'}:
            </span>
            <span className="font-bold text-slate-900 dark:text-white">
              {formatRegionalPrice(
                liveTicks?.commodities['gold-spot']?.priceUsd ?? 2685.4,
                'USD',
                currency,
                liveTicks?.fx.usdEgp ?? overview?.usdEgpRate ?? 54.07,
              )}
            </span>
            {liveTicks && liveTicks.commoditiesOpen === false && (
              <span className="text-[9px] px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                {language === 'ar' ? 'مغلق' : 'FROZEN'}
              </span>
            )}
            <span className="hidden xl:inline text-slate-500 dark:text-slate-400">
              ({language === 'ar' ? 'عيار 21:' : '21K:'}{' '}
              {formatRegionalPrice(
                liveTicks?.commodities['gold-21k-eg']?.priceUsd ?? 76.3,
                'USD',
                currency,
                liveTicks?.fx.usdEgp ?? overview?.usdEgpRate ?? 54.07,
              )}
              )
            </span>
          </div>

          <div className="h-3.5 w-px bg-slate-300 dark:bg-slate-700 shrink-0" />

          {/* Live FX Cross (1s Live Tick) */}
          <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
            <div className="flex items-center gap-1">
              <span className="text-slate-500 dark:text-slate-400">USD/EGP:</span>
              <span className="font-bold text-slate-900 dark:text-white">
                {(liveTicks?.fx.usdEgp ?? overview?.usdEgpRate ?? 54.07).toFixed(3)}
              </span>
            </div>
          </div>

          <div className="ms-auto shrink-0 flex items-center gap-2.5 ps-2">
            <button
              type="button"
              onClick={() => setQuickReportsOpen(true)}
              className="text-emerald-600 dark:text-emerald-400 hover:underline font-semibold inline-flex items-center gap-1 text-[11px]"
              title={language === 'ar' ? 'تحميل تقارير الإغلاق الشاملة وملفات Excel و CSV' : 'Download Complete Closing Reports, CSV & Excel Data'}
            >
              <Download className="w-3 h-3" />
              <span>{language === 'ar' ? 'تحميل التقارير' : 'Reports & CSV'}</span>
            </button>
            <span className="text-slate-400">·</span>
            <NavLink
              to="/markets"
              className="text-sky-600 dark:text-sky-400 hover:underline font-medium inline-flex items-center gap-1"
            >
              <Clock className="w-3 h-3" />
              <span className="hidden sm:inline">{language === 'ar' ? 'تقويم السوق' : 'Calendar'}</span>
            </NavLink>
            <span className="text-slate-400">·</span>
            <NavLink
              to="/gold"
              className="text-amber-600 dark:text-amber-400 hover:underline font-medium inline-flex items-center gap-1"
            >
              <Coins className="w-3 h-3" />
              <span className="hidden sm:inline">{language === 'ar' ? 'الذهب والنفط' : 'Metals & Oil'}</span>
            </NavLink>
          </div>
        </div>

        {/* Main Viewport with Smooth Pull-To-Refresh */}
        <PullToRefresh onRefresh={handleManualRefresh} refreshing={isRefreshingGlobal}>
          <main className="flex-1 p-3 sm:p-4 md:p-6 overflow-x-hidden w-full max-w-full">{children}</main>
        </PullToRefresh>

        {/* Compliance / Research Non-Advisory Footer */}
        <footer className="px-6 py-2.5 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>{t.disclaimer}</span>
          <span className="font-mono">
            FMIP v2.6 · {language === 'ar' ? '9 أسواق عالمية، معايير أيوفي الشرعية، وحزم سطح المكتب والأندرويد' : '9 Global Markets, AAOIFI Shariah, Electron & Android APK'}
          </span>
        </footer>

        {/* Global Notification Center Modal */}
        <NotificationCenterModal
          isOpen={notificationCenterOpen}
          onClose={() => setNotificationCenterOpen(false)}
          onUnreadCountChange={setUnreadCount}
        />

        {/* Quick Report Download Modal */}
        <QuickReportDownloadModal
          isOpen={quickReportsOpen}
          onClose={() => setQuickReportsOpen(false)}
          defaultRegion={marketRegion}
        />

        {/* User Account & Profile Modal */}
        <AccountProfileModal
          isOpen={profileModalOpen}
          onClose={() => setProfileModalOpen(false)}
        />

        {/* Interactive Guider & Updates Tour Modal */}
        <InteractiveGuiderModal
          isOpen={guiderOpen}
          onClose={handleCloseGuider}
        />

        {/* In-App OTA Software Updater Modal */}
        <AppUpdateModal
          isOpen={updateModalOpen}
          onClose={() => setUpdateModalOpen(false)}
          initialManifest={updateManifest}
          initialEvaluation={updateEvaluation}
          onStatusSynced={setUpdateAvailable}
        />
      </div>
    </div>
  );
};
