import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowUpCircle,
  Bell,
  BellRing,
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
  GraduationCap,
  History,
  Layers,
  LayoutDashboard,
  LineChart,
  Menu,
  Moon,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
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
import {
  DEFAULT_SPOT_GOLD_USD,
  DEFAULT_USD_EGP,
  TROY_OZ_GRAMS,
} from '../../engines/goldPricing.ts';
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
    groupKey: 'overview',
    items: [
      { path: '/', key: 'overview', icon: LayoutDashboard },
      { path: '/markets', key: 'markets', icon: Globe },
      { path: '/sectors', key: 'sectors', icon: Layers },
    ],
  },
  {
    groupKey: 'trading',
    items: [
      { path: '/stocks', key: 'stocks', icon: CandlestickChart },
      { path: '/gold', key: 'gold', icon: Coins },
    ],
  },
  {
    groupKey: 'analytics',
    items: [
      { path: '/technical', key: 'technical', icon: LineChart },
      { path: '/fundamental', key: 'fundamental', icon: Scale },
      { path: '/statistical', key: 'statistical', icon: Sigma },
      { path: '/calculators', key: 'calculators', icon: Calculator },
    ],
  },
  {
    groupKey: 'research',
    items: [
      { path: '/ai-analyst', key: 'ai', icon: Bot },
      { path: '/disclosures', key: 'disclosures', icon: BookOpen },
      { path: '/reports', key: 'reports', icon: FileSpreadsheet },
      { path: '/learning', key: 'learning', icon: GraduationCap },
    ],
  },
  {
    groupKey: 'intelligence',
    items: [
      { path: '/recommendations', key: 'recommendations', icon: Target },
      { path: '/scanner', key: 'scanner', icon: Filter },
      { path: '/forecasting', key: 'forecasting', icon: TrendingUp },
      { path: '/visualizations', key: 'visualizations', icon: PieChart },
    ],
  },
  {
    groupKey: 'portfolio',
    items: [
      { path: '/portfolio', key: 'portfolio', icon: Briefcase },
      { path: '/risk', key: 'risk', icon: ShieldAlert },
    ],
  },
  {
    groupKey: 'economic',
    items: [{ path: '/economic', key: 'economic', icon: Activity }],
  },
  {
    groupKey: 'news',
    items: [{ path: '/news', key: 'news', icon: Newspaper }],
  },
  {
    groupKey: 'watchlists',
    items: [{ path: '/watchlists', key: 'watchlists', icon: Star }],
  },
  {
    groupKey: 'alerts',
    items: [{ path: '/alerts', key: 'alerts', icon: BellRing }],
  },
  {
    groupKey: 'system',
    items: [
      { path: '/shariah', key: 'shariah', icon: ShieldCheck },
      { path: '/updates', key: 'updates', icon: History },
      { path: '/admin', key: 'admin', icon: Shield },
      { path: '/settings', key: 'settings', icon: Settings },
    ],
  },
];

export const TerminalLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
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
    densityMode,
    workspaces,
    activeWorkspaceId,
    recentSymbols,
    lastDataSyncIso,
    setTheme,
    setLanguage,
    setViewMode,
    setCurrency,
    setMarketRegion,
    setSidebarOpen,
    setSelectedSymbol,
    setDensityMode,
    setActiveWorkspaceId,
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
  const [railCollapsed, setRailCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('fmip_rail_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const toggleRailCollapsed = () => {
    setRailCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('fmip_rail_collapsed', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };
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
  const mainScrollRef = useRef<HTMLDivElement | null>(null);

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
    try {
      const params = new URLSearchParams(window.location.search);
      const versionKey = `${GUIDER_STORAGE_KEY}_${siteSettings.guiderVersion || 'v2.6'}`;
      if (params.get('autostart') === '1') {
        localStorage.setItem(GUIDER_STORAGE_KEY, '1');
        localStorage.setItem(versionKey, '1');
        setGuiderOpen(false);
        return;
      }
      if (!siteSettings.guiderEnabled) return;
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
    document.documentElement.setAttribute('data-density', densityMode);
  }, [theme, language, densityMode]);

  const surgeNotifMapRef = useRef<Map<string, number>>(new Map());

  // Intraday price surge (>3%) notification watcher with cooldown (sound permanently cancelled)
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
          { sound: false },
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
                  { sound: false },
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
  let currentGroupLabel = t.sections.overview;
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
    mainScrollRef.current?.scrollTo({ top: 0 });
    window.scrollTo(0, 0);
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

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
  const freshnessTimeStr = lastDataSyncIso
    ? new Date(lastDataSyncIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : nowDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const buildSidebarContent = (isCollapsed: boolean) => (
    <div
      className={`flex flex-col h-full bg-[var(--surface-panel)] border-e border-[var(--border-hairline)] select-none ${
        isCollapsed ? 'w-[60px]' : 'w-60'
      }`}
    >
      {/* Brand Row */}
      <div className="h-12 px-3 border-b border-[var(--border-hairline)] flex items-center justify-between shrink-0">
        <div className={`flex items-center gap-2 min-w-0 ${isCollapsed ? 'mx-auto' : ''}`}>
          <img
            src={`${import.meta.env.BASE_URL || '/'}icon.svg`}
            alt="FMIP Workstation"
            className="w-7 h-7 rounded border border-[var(--border-strong)] shrink-0 object-contain bg-[var(--surface-canvas)]"
          />
          {!isCollapsed && (
            <div className="min-w-0">
              <div className="text-xs font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-none truncate font-mono">
                {t.brandTitle} <span className="text-sky-500">WS</span>
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-[148px]">
                {t.brandSubtitle}
              </div>
            </div>
          )}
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

      <nav className="flex-1 overflow-y-auto px-2 py-2.5 space-y-3">
        {/* Contextual Market Exchange Switcher */}
        {!isCollapsed ? (
          <div className="px-1 space-y-1.5">
            <div className="flex items-center justify-between px-1 text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <span>{t.topBar.marketMode}</span>
              <span className="text-sky-500 font-bold">{marketRegion}</span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {REGIONS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setMarketRegion(r.id)}
                  title={r.title}
                  className={`py-1 px-1 rounded text-[10px] font-medium flex items-center justify-center gap-1 border ${
                    marketRegion === r.id
                      ? 'bg-sky-600 text-white border-sky-500 font-semibold'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-slate-600 dark:text-slate-300 hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <span>{r.flag}</span>
                  <span className="font-mono">{r.label}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={toggleRailCollapsed}
              title={`${marketRegion} — Expand sidebar`}
              className="w-9 h-8 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-sm flex items-center justify-center"
            >
              {activeProfile?.flag ?? '🌐'}
            </button>
          </div>
        )}

        {/* Contextual Saved Workspaces & Recent Instruments */}
        {!isCollapsed && (
          <div className="px-1 space-y-2 border-t border-[var(--border-hairline)] pt-2">
            <div>
              <div className="px-1 mb-1 text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t.topBar.workspace}
              </div>
              <select
                aria-label="Sidebar workspace selector"
                value={activeWorkspace?.id ?? 'global-markets'}
                onChange={(e) => {
                  setActiveWorkspaceId(e.target.value);
                  if (normalizedPathname !== '/') navigate('/');
                }}
                className="w-full px-2 py-1 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[11px] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-sky-500"
              >
                {workspaces.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {language === 'ar' ? ws.nameAr : ws.name}
                  </option>
                ))}
              </select>
            </div>

            {recentSymbols.length > 0 && (
              <div>
                <div className="px-1 mb-1 text-[10px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {language === 'ar' ? 'الأدوات الأخيرة' : 'Recent Tickers'}
                </div>
                <div className="flex flex-wrap gap-1">
                  {recentSymbols.slice(0, 6).map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => {
                        setSelectedSymbol(sym);
                        setSidebarOpen(false);
                        navigate('/stocks');
                      }}
                      className="px-1.5 py-0.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)] hover:border-sky-500/50 text-[10px] font-mono text-sky-600 dark:text-sky-400"
                    >
                      {sym.replace(/\.(EGX|INDX|FOREX|US)$/, '')}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {NAV_GROUPS.map((group) => (
          <div key={group.groupKey}>
            {!isCollapsed && (
              <div className="px-2 mb-1 text-[10px] font-mono font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t.sections[group.groupKey]}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const label = t.nav[item.key];
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    title={isCollapsed ? label : undefined}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center ${isCollapsed ? 'justify-center px-1.5 py-1.5' : 'gap-2 px-2 py-1'} rounded text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-sky-500/12 text-sky-600 dark:text-sky-400 border-s-2 border-sky-500 font-semibold'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-[var(--surface-hover)] border-s-2 border-transparent'
                      }`
                    }
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    {!isCollapsed && <span className="truncate">{label}</span>}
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
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex bg-[var(--surface-canvas)] text-slate-900 dark:text-slate-100 w-full max-w-full overflow-x-hidden">
      {/* Desktop Collapsible Command Rail */}
      <aside className="hidden lg:block lg:h-full shrink-0">{buildSidebarContent(railCollapsed)}</aside>

      {/* Mobile Drawer Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="relative z-10 h-full">{buildSidebarContent(false)}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col w-full max-w-full lg:h-full overflow-x-hidden">
        {/* Structured Institutional Single-Row Command Header */}
        <header className="h-12 px-2 sm:px-3 border-b border-[var(--border-hairline)] bg-[var(--surface-panel)] flex items-center justify-between gap-1.5 shrink-0 w-full max-w-full min-w-0">
          <div className="flex items-center gap-1.5 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={toggleRailCollapsed}
              className="hidden lg:inline-flex p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-sky-500 hover:border-sky-500/40 transition shrink-0"
              aria-label={railCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={railCollapsed ? 'Expand Navigation Rail' : 'Collapse Navigation Rail'}
            >
              {railCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate flex items-center gap-1.5 min-w-0">
              <span className="font-mono font-bold text-xs tracking-tight text-slate-900 dark:text-white shrink-0">
                FMIP
              </span>
              <span className="hidden sm:inline text-slate-400 dark:text-slate-600">/</span>
              <span className="hidden 2xl:inline truncate">{currentGroupLabel}</span>
              <span className="hidden 2xl:inline text-slate-400 dark:text-slate-600">/</span>
              <span className="hidden sm:inline font-semibold text-sky-600 dark:text-sky-400 truncate max-w-[115px]">
                {currentLabel}
              </span>
            </div>
          </div>

          {/* Active Workspace Switcher & Exchange Selector */}
          <div className="hidden lg:flex shrink-0 items-center gap-1.5">
            <select
              aria-label={t.topBar.workspace}
              value={activeWorkspace?.id ?? 'global-markets'}
              onChange={(e) => {
                setActiveWorkspaceId(e.target.value);
                if (normalizedPathname !== '/') navigate('/');
              }}
              className="px-2 py-1 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[11px] font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-sky-500 max-w-[125px]"
              title={t.topBar.workspace}
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {language === 'ar' ? ws.nameAr : ws.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Select active market region"
              value={marketRegion}
              onChange={(e) => setMarketRegion(e.target.value as MarketRegion)}
              className="px-1.5 py-1 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:border-sky-500"
            >
              {REGIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.flag} {r.label}
                </option>
              ))}
            </select>

            <span
              className={`hidden 2xl:inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-mono ${
                activeSchedule.isOpen
                  ? 'border-emerald-500/30 text-emerald-500 bg-emerald-500/5'
                  : 'border-[var(--border-hairline)] text-slate-500 dark:text-slate-400 bg-[var(--surface-elevated)]'
              }`}
              title={`Last synced at ${freshnessTimeStr}`}
            >
              <span>{activeSchedule.isOpen ? 'OPEN' : 'CLOSED'}</span>
              <span className="opacity-50">·</span>
              <span className="tabular-nums">{freshnessTimeStr}</span>
            </span>
          </div>

          <StockSearchBar
            mode="global"
            className="hidden md:block flex-1 min-w-[120px] max-w-[210px] xl:max-w-[230px]"
          />

          <div className="flex items-center gap-1 shrink-0">
            {/* Density Control (Compact | Standard | Expanded) */}
            <div
              className="hidden xl:flex border border-[var(--border-hairline)] rounded overflow-hidden text-[10.5px] font-mono bg-[var(--surface-elevated)]"
              role="group"
              aria-label={t.topBar.density}
              title={t.topBar.density}
            >
              {(
                [
                  ['compact', 'C', t.topBar.compact],
                  ['standard', 'S', t.topBar.standard],
                  ['expanded', 'E', t.topBar.expanded],
                ] as const
              ).map(([mode, shortLbl, fullLbl]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setDensityMode(mode)}
                  title={fullLbl}
                  aria-label={`${t.topBar.density}: ${fullLbl}`}
                  className={`px-2 py-1 font-semibold ${
                    densityMode === mode
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-500 dark:text-slate-300 hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  {shortLbl}
                </button>
              ))}
            </div>

            {/* Executive vs Research Mode */}
            <div className="hidden 2xl:flex border border-[var(--border-hairline)] rounded overflow-hidden text-[10.5px] bg-[var(--surface-elevated)]">
              <button
                type="button"
                onClick={() => setViewMode('executive')}
                className={`px-2 py-1 font-medium whitespace-nowrap ${
                  viewMode === 'executive'
                    ? 'bg-sky-600 text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-[var(--surface-hover)]'
                }`}
              >
                {t.topBar.executive}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('research')}
                className={`px-2 py-1 font-medium whitespace-nowrap ${
                  viewMode === 'research'
                    ? 'bg-sky-600 text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-[var(--surface-hover)]'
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
              className="px-1.5 sm:px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1221] text-[11px] sm:text-xs font-mono font-bold text-sky-600 dark:text-sky-400 focus:outline-none focus:border-sky-500 shrink-0"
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
              className="px-1.5 sm:px-2 py-1 text-[11px] sm:text-xs font-medium border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              title={language === 'ar' ? 'التبديل بين العربية والإنجليزية' : 'Toggle English / Arabic'}
            >
              {language === 'en' ? 'عربي' : 'EN'}
            </button>

            {/* Interactive Guider / Tour */}
            <button
              type="button"
              onClick={() => setGuiderOpen(true)}
              className="hidden sm:inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 text-sky-600 dark:text-sky-400"
              aria-label={t.topBar.tour}
              title={t.topBar.tour}
            >
              <Sparkles className="w-3.5 h-3.5" />
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={handleToggleTheme}
              className="p-1 sm:p-1.5 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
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
              className="p-1 sm:p-1.5 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 text-sky-600 dark:text-sky-400 inline-flex items-center justify-center transition"
              aria-label={language === 'ar' ? 'تحديث فوري للأسواق' : 'Refresh Market Data'}
              title={language === 'ar' ? 'تحديث فوري لأسعار الأسهم والمؤشرات' : 'Instant Refresh Live Market Data'}
            >
              {isRefreshingGlobal ? (
                <CoolSpinner size="xs" variant="cyber" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
            </button>

            {/* In-App OTA Updater Trigger */}
            <button
              type="button"
              onClick={() => setUpdateModalOpen(true)}
              className={`relative p-1 sm:px-2 sm:py-1 border rounded-lg shrink-0 inline-flex items-center gap-1 text-[11px] font-medium whitespace-nowrap transition ${
                updateAvailable
                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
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
              <span className="hidden 2xl:inline">
                {updateAvailable
                  ? language === 'ar'
                    ? 'تحديث متاح'
                    : 'Update Ready'
                  : language === 'ar'
                    ? 'تحديث'
                    : 'Update'}
              </span>
            </button>

            {/* PWA Install Button */}
            <div className="hidden sm:block shrink-0">
              <PWAInstallButton compact />
            </div>

            {/* Live Notification Center Trigger */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotificationCenterOpen(true)}
                className="p-1 sm:p-1.5 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 relative transition"
                aria-label="Open Live Notification Center"
                title={language === 'ar' ? 'الإشعارات والتنبيهات الفورية' : 'Notifications & Live Alerts'}
              >
                <Bell className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                {(unreadCount > 0 || liveEvents.length > 0) && (
                  <span className="absolute -top-1 -end-1 w-3.5 h-3.5 rounded-full bg-rose-500 text-[9px] font-mono text-white font-bold flex items-center justify-center">
                    {unreadCount > 0 ? unreadCount : Math.min(9, liveEvents.length)}
                  </span>
                )}
              </button>
              {alertsOpen && (
                <div className="absolute end-0 mt-2 w-84 max-h-[420px] overflow-y-auto z-40 bg-white dark:bg-[#0B1221] border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl p-3.5 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      {language === 'ar' ? 'حالة المنصة والتنبيهات' : 'System Status & Alerts'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAlertsOpen(false)}
                      className="text-xs text-slate-400 hover:text-slate-200"
                    >
                      {language === 'ar' ? 'إغلاق' : 'Close'}
                    </button>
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
              className={`px-1.5 sm:px-2.5 py-1 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                user
                  ? 'border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                  : 'bg-sky-600 hover:bg-sky-500 text-white'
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
        <div className="md:hidden px-3 py-1.5 border-b border-[var(--border-hairline)] bg-[var(--surface-panel)] w-full max-w-full">
          <StockSearchBar mode="global" className="w-full" />
        </div>

        {/* Live Multi-Market 1-Second Telemetry Ribbon */}
        <div className="bg-[var(--surface-elevated)] border-b border-[var(--border-hairline)] px-3 sm:px-4 py-1 text-[11px] flex items-center overflow-x-auto no-scrollbar gap-x-3 shrink-0 select-none w-full max-w-full">
          {/* Active Market Local Clock (1s Live) & Open/Closed Status */}
          <div className="flex items-center gap-2 shrink-0 font-mono">
            <Clock className={`w-3.5 h-3.5 shrink-0 ${activeSchedule.isOpen ? 'text-emerald-500' : 'text-amber-500'}`} />
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {activeProfile?.flag} {activeSchedule.timezoneShort}
            </span>
            <span className="text-sky-600 dark:text-sky-400 font-bold tabular-nums">
              {activeSchedule.localTimeStr}
            </span>
            <span
              className={`text-[10px] font-bold tracking-wide ${
                activeSchedule.isOpen
                  ? 'text-emerald-500'
                  : activeSchedule.phase === 'PRE_OPEN' || activeSchedule.phase === 'LUNCH_BREAK'
                    ? 'text-amber-500'
                    : 'text-rose-500'
              }`}
            >
              · {language === 'ar' ? activeSchedule.statusLabelAr : activeSchedule.statusLabelEn}
            </span>
          </div>

          <div className="h-3 w-px bg-slate-300 dark:bg-slate-800 shrink-0" />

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
                <span
                  dir="ltr"
                  className={pct >= 0 ? 'text-emerald-500 font-semibold' : 'text-rose-500 font-semibold'}
                >
                  ({pct >= 0 ? '▲ +' : '▼ '}
                  {pct.toFixed(2)}%)
                </span>
              );
            })()}
          </div>

          <div className="h-3 w-px bg-slate-300 dark:bg-slate-800 shrink-0" />

          {/* Live 24K Primary Gold & XAU Spot Converted to Active App Currency */}
          <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
            <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
              <Coins className="w-3 h-3" />
              {language === 'ar' ? 'ذهب 24K' : '24K/g'}:
            </span>
            <span className="font-bold text-slate-900 dark:text-white">
              {formatRegionalPrice(
                liveTicks?.commodities['gold-24k-eg']?.priceUsd ??
                  (liveTicks?.commodities['gold-spot']?.priceUsd ?? DEFAULT_SPOT_GOLD_USD) / TROY_OZ_GRAMS,
                'USD',
                currency,
                liveTicks?.fx.usdEgp ?? overview?.usdEgpRate ?? DEFAULT_USD_EGP,
              )}
            </span>
            <span className="hidden xl:inline text-slate-500 dark:text-slate-400">
              ({language === 'ar' ? 'الأونصة:' : 'XAU/oz:'}{' '}
              {formatRegionalPrice(
                liveTicks?.commodities['gold-spot']?.priceUsd ?? DEFAULT_SPOT_GOLD_USD,
                'USD',
                currency,
                liveTicks?.fx.usdEgp ?? overview?.usdEgpRate ?? DEFAULT_USD_EGP,
              )}
              )
            </span>
          </div>

          <div className="h-3 w-px bg-slate-300 dark:bg-slate-800 shrink-0" />

          {/* Live FX Cross */}
          <div className="flex items-center gap-1 shrink-0 font-mono tabular-nums">
            <span className="text-slate-500 dark:text-slate-400">USD/EGP:</span>
            <span className="font-bold text-slate-900 dark:text-white">
              {(liveTicks?.fx.usdEgp ?? overview?.usdEgpRate ?? DEFAULT_USD_EGP).toFixed(4)}
            </span>
          </div>

          <div className="ms-auto shrink-0 flex items-center gap-2.5 ps-2">
            <button
              type="button"
              onClick={() => setQuickReportsOpen(true)}
              className="text-emerald-600 dark:text-emerald-400 hover:underline font-semibold inline-flex items-center gap-1 text-[11px] whitespace-nowrap"
              title={language === 'ar' ? 'تحميل تقارير PDF الشاملة وملفات Excel و CSV' : 'Download Prepared Executive PDF Reports & CSV'}
            >
              <Download className="w-3 h-3" />
              <span>{language === 'ar' ? 'تقارير PDF' : 'PDF Reports'}</span>
            </button>
            <span className="text-slate-400">·</span>
            <NavLink
              to="/markets"
              className="text-sky-600 dark:text-sky-400 hover:underline font-medium inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Clock className="w-3 h-3" />
              <span className="hidden sm:inline">{language === 'ar' ? 'التقويم' : 'Calendar'}</span>
            </NavLink>
            <span className="text-slate-400">·</span>
            <NavLink
              to="/gold"
              className="text-amber-600 dark:text-amber-400 hover:underline font-medium inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Coins className="w-3 h-3" />
              <span className="hidden sm:inline">{language === 'ar' ? 'المعادن' : 'Metals'}</span>
            </NavLink>
          </div>
        </div>

        {/* Scrollable Workspace Body */}
        <div ref={mainScrollRef} className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden flex flex-col">
          {/* Main Viewport with Smooth Pull-To-Refresh */}
          <PullToRefresh onRefresh={handleManualRefresh} refreshing={isRefreshingGlobal}>
            <main className="flex-1 p-2.5 sm:p-3.5 md:p-4 pb-16 lg:pb-5 overflow-x-hidden w-full max-w-full">{children}</main>
          </PullToRefresh>

          {/* Compliance / Research Non-Advisory Footer */}
          <footer className="px-4 sm:px-6 py-2 pb-16 lg:pb-2 border-t border-[var(--border-hairline)] bg-[var(--surface-panel)] text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2 mt-auto">
            <span>{t.disclaimer}</span>
            <span className="font-mono">
              FMIP Workstation v2.6 · {language === 'ar' ? '9 أسواق عالمية · ذكاء مؤسسي' : '9 Global Markets · Institutional Intelligence'}
            </span>
          </footer>
        </div>

        {/* Mobile Thumb-Zone Bottom Bar (<= 5 items, >=44px touch targets) */}
        <nav
          aria-label="Mobile quick navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-[var(--surface-panel)] border-t border-[var(--border-hairline)] grid grid-cols-5 items-center"
        >
          {[
            { path: '/', label: language === 'ar' ? 'السوق' : 'Market', icon: LayoutDashboard },
            { path: '/stocks', label: language === 'ar' ? 'التداول' : 'Trade', icon: CandlestickChart },
            { path: '/news', label: language === 'ar' ? 'الأخبار' : 'News', icon: Newspaper },
            { path: '/watchlists', label: language === 'ar' ? 'المتابعة' : 'Watch', icon: Star },
            { path: '/alerts', label: language === 'ar' ? 'الإشارات' : 'Alerts', icon: BellRing },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                    isActive
                      ? 'text-sky-500 font-semibold border-t-2 border-sky-500 bg-[var(--surface-elevated)]'
                      : 'text-slate-500 dark:text-slate-400'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate max-w-[68px]">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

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
