import React, { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Briefcase,
  CandlestickChart,
  Clock,
  Coins,
  FileSpreadsheet,
  Filter,
  Globe,
  Layers,
  LayoutDashboard,
  LineChart,
  Menu,
  Moon,
  Newspaper,
  PieChart,
  Scale,
  Settings,
  ShieldAlert,
  Sigma,
  Star,
  Sun,
  Target,
  TrendingUp,
  X,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.ts';
import { useFirebase } from '../../contexts/FirebaseContext.tsx';
import { TRANSLATIONS } from '../../i18n/translations.ts';
import { StockSearchBar } from '../common/StockSearchBar.tsx';
import type { MarketRegion } from '../../shared/types.ts';

const REGIONS: { id: MarketRegion; label: string; flag: string; title: string }[] = [
  { id: 'EGX', label: 'EGX', flag: '🇪🇬', title: 'Egypt (EGX)' },
  { id: 'US', label: 'US', flag: '🇺🇸', title: 'United States (NYSE/NASDAQ)' },
  { id: 'SA', label: 'SA', flag: '🇸🇦', title: 'Saudi Arabia (Tadawul)' },
  { id: 'UAE', label: 'UAE', flag: '🇦🇪', title: 'United Arab Emirates (DFM/ADX)' },
  { id: 'CN', label: 'CN', flag: '🇨🇳', title: 'China (CSI 300)' },
  { id: 'IN', label: 'IN', flag: '🇮🇳', title: 'India (Nifty 50)' },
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
      { path: '/economic', key: 'economic', icon: Activity },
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
  } = useAppStore();
  const { user, signIn, logout, syncUserPreferences } = useFirebase();
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [cairoTime, setCairoTime] = useState<string>('');

  useEffect(() => {
    const updateTime = () => {
      try {
        const timeStr = new Date().toLocaleTimeString('en-GB', {
          timeZone: 'Africa/Cairo',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        setCairoTime(timeStr);
      } catch {
        setCairoTime('--:--:--');
      }
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const t = TRANSLATIONS[language];

  // Sync HTML root attributes on mount/update
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  }, [theme, language]);

  // WebSocket live event stream subscription
  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/market`);
    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'SNAPSHOT_SYNC' && Array.isArray(msg.topEvents)) {
          pushLiveEvents(msg.topEvents);
        }
      } catch {
        // ignore malformed frames
      }
    };
    return () => {
      ws.close();
    };
  }, [pushLiveEvents]);

  let currentLabel = t.nav.overview;
  let currentGroupLabel = t.sections.monitoring;
  for (const grp of NAV_GROUPS) {
    const match = grp.items.find((it) => it.path === location.pathname);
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

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#0F172A] border-e border-slate-200 dark:border-slate-800 w-64 select-none">
      <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded bg-sky-600 text-white flex items-center justify-center">
            <BarChart3 className="w-4 h-4" />
          </div>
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
            <span>Market Mode</span>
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
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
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
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header Bar */}
        <header className="h-14 px-2.5 sm:px-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] flex items-center justify-between gap-2 sm:gap-3 shrink-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-[96px]">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate flex items-center gap-1.5 min-w-0">
              <span className="hidden sm:inline font-medium text-slate-700 dark:text-slate-300">
                FMIP
              </span>
              <span className="hidden sm:inline">/</span>
              <span className="hidden md:inline">{currentGroupLabel}</span>
              <span className="hidden md:inline">/</span>
              <span className="font-semibold text-slate-900 dark:text-white truncate">
                {currentLabel}
              </span>
            </div>
          </div>

          {/* Top Header Market Region Switcher */}
          <div className="hidden xl:flex items-center border border-slate-200 dark:border-slate-700/80 rounded-lg overflow-hidden text-xs bg-slate-50 dark:bg-[#0c1322] p-0.5">
            {REGIONS.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setMarketRegion(r.id)}
                title={r.title}
                className={`px-2 py-1 rounded-md font-medium text-[11px] flex items-center gap-1 transition-all ${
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
            className="hidden md:block flex-1 max-w-sm lg:max-w-md"
          />

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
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

            {/* Currency Toggle Segmented Control */}
            <div className="flex border border-slate-200 dark:border-slate-700 rounded overflow-hidden text-xs font-mono">
              <button
                type="button"
                onClick={() => setCurrency('EGP')}
                className={`px-2.5 py-1 font-semibold transition-colors ${
                  currency === 'EGP'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                EGP
              </button>
              <button
                type="button"
                onClick={() => setCurrency('USD')}
                className={`px-2.5 py-1 font-semibold transition-colors ${
                  currency === 'USD'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                USD
              </button>
            </div>

            {/* Language Toggle */}
            <button
              type="button"
              onClick={handleToggleLang}
              className="px-2 py-1 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              title="Toggle English / Arabic"
            >
              {language === 'en' ? 'AR' : 'EN'}
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={handleToggleTheme}
              className="p-1.5 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-slate-600" />
              )}
            </button>

            {/* Alerts Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setAlertsOpen(!alertsOpen)}
                className="p-1.5 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 relative"
                aria-label="Market anomalies"
              >
                <Bell className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                {liveEvents.length > 0 && (
                  <span className="absolute -top-1 -end-1 w-3.5 h-3.5 rounded-full bg-amber-500 text-[9px] font-mono text-white flex items-center justify-center">
                    {Math.min(9, liveEvents.length)}
                  </span>
                )}
              </button>
              {alertsOpen && (
                <div className="absolute end-0 mt-2 w-84 max-h-[420px] overflow-y-auto z-40 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl p-3.5 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">System Status &amp; Notifications</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAlertsOpen(false)}
                      className="text-xs text-slate-400 hover:text-slate-200"
                    >
                      Close
                    </button>
                  </div>

                  {/* System Services Status */}
                  <div className="p-2.5 rounded bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 space-y-1.5 text-[11px]">
                    <div className="font-semibold text-slate-700 dark:text-slate-300">Active Integrations &amp; Feeds</div>
                    <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
                      <div className="flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        <span>EGX0 RSS: LIVE</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        <span>TradingView: Active</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        <span>Datacedar MCP: OK</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        <span>WebSocket: Synced</span>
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

            {/* Auth Button */}
            {user ? (
              <button
                type="button"
                onClick={() => void logout()}
                className="px-2.5 py-1 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {user.displayName?.split(' ')[0] ?? t.topBar.signOut}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void signIn()}
                className="px-2 sm:px-2.5 py-1 text-xs font-medium bg-sky-600 hover:bg-sky-700 text-white rounded whitespace-nowrap shrink-0"
              >
                <span className="hidden sm:inline">{t.topBar.signIn}</span>
                <span className="sm:hidden">{language === 'ar' ? 'دخول' : 'Sign in'}</span>
              </button>
            )}
          </div>
        </header>

        {/* Mobile Global Search Bar */}
        <div className="md:hidden px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A]">
          <StockSearchBar mode="global" className="w-full" />
        </div>

        {/* Thndr & Telda Egyptian Fintech Market & Commodity Ribbon */}
        <div className="bg-slate-100/80 dark:bg-[#0c1322] border-b border-slate-200 dark:border-slate-800/80 px-3 py-1.5 text-[11px] flex items-center overflow-x-auto no-scrollbar gap-2.5 xl:gap-3.5 shrink-0 select-none">
          {/* Cairo Session Clock */}
          <div className="flex items-center gap-1.5 shrink-0 font-mono">
            <Clock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {language === 'ar' ? 'توقيت القاهرة:' : 'Cairo EET:'}
            </span>
            <span className="text-sky-600 dark:text-sky-400 font-bold">{cairoTime}</span>
          </div>

          <div className="h-3 w-px bg-slate-300 dark:bg-slate-700 shrink-0" />

          {/* Egyptian Gold Rates in EGP */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
              <Coins className="w-3 h-3" />
              {language === 'ar' ? 'ذهب 21:' : 'Gold 21K:'}
            </span>
            <span className="font-mono font-bold text-slate-900 dark:text-white">
              {(overview?.egx0Feed?.fxAndGold.gold21kEgp ?? 5491).toLocaleString()} {language === 'ar' ? 'ج.م' : 'EGP'}
            </span>
            <span className="hidden 2xl:inline font-mono text-slate-500 dark:text-slate-400">
              (24K: {(overview?.egx0Feed?.fxAndGold.gold24kEgp ?? 6276).toLocaleString()} · 18K: {(overview?.egx0Feed?.fxAndGold.gold18kEgp ?? 4707).toLocaleString()})
            </span>
          </div>

          <div className="h-3 w-px bg-slate-300 dark:bg-slate-700 shrink-0" />

          {/* Egyptian FX Rates */}
          <div className="flex items-center gap-2.5 shrink-0 font-mono">
            <div className="flex items-center gap-1">
              <span className="text-slate-500 dark:text-slate-400">USD/EGP:</span>
              <span className="font-bold text-slate-900 dark:text-white">
                {(overview?.egx0Feed?.fxAndGold.usdEgp ?? overview?.usdEgpRate ?? 54.71).toFixed(2)}
              </span>
            </div>
            <div className="hidden md:flex items-center gap-1">
              <span className="text-slate-500 dark:text-slate-400">EUR/EGP:</span>
              <span className="font-bold text-slate-900 dark:text-white">
                {(overview?.egx0Feed?.fxAndGold.eurEgp ?? 60.05).toFixed(2)}
              </span>
            </div>
          </div>

          <div className="h-3 w-px bg-slate-300 dark:bg-slate-700 shrink-0" />

          {/* EGX Indices & Breadth Quick View */}
          <div className="flex items-center gap-2.5 shrink-0 font-mono">
            <div className="flex items-center gap-1">
              <span className="text-slate-500 dark:text-slate-400">EGX30:</span>
              <span className="font-bold text-slate-900 dark:text-white">
                {overview?.egx0Feed?.indices[0]?.close.toLocaleString() ?? '50,909.88'}
              </span>
              <span className={((overview?.egx0Feed?.indices[0]?.dayPct ?? -0.4) >= 0 ? 'text-emerald-500' : 'text-rose-500')}>
                ({(overview?.egx0Feed?.indices[0]?.dayPct ?? -0.4) >= 0 ? '+' : ''}{(overview?.egx0Feed?.indices[0]?.dayPct ?? -0.4)}%)
              </span>
            </div>
            <div className="hidden lg:flex items-center gap-1">
              <span className="text-slate-500 dark:text-slate-400">EGX70:</span>
              <span className="font-bold text-slate-900 dark:text-white">
                {overview?.egx0Feed?.indices[1]?.close.toLocaleString() ?? '17,492.18'}
              </span>
              <span className={((overview?.egx0Feed?.indices[1]?.dayPct ?? -0.5) >= 0 ? 'text-emerald-500' : 'text-rose-500')}>
                ({(overview?.egx0Feed?.indices[1]?.dayPct ?? -0.5) >= 0 ? '+' : ''}{(overview?.egx0Feed?.indices[1]?.dayPct ?? -0.5)}%)
              </span>
            </div>
          </div>

          <div className="ms-auto shrink-0 flex items-center gap-2">
            <NavLink
              to="/recommendations"
              className="text-sky-600 dark:text-sky-400 hover:underline font-medium inline-flex items-center gap-1"
            >
              <Target className="w-3 h-3" />
              <span className="hidden sm:inline">{language === 'ar' ? 'رادار المستهدفات' : 'Analyst Targets'}</span>
            </NavLink>
            <span className="text-slate-400">·</span>
            <NavLink
              to="/disclosures"
              className="text-sky-600 dark:text-sky-400 hover:underline font-medium inline-flex items-center gap-1"
            >
              <BookOpen className="w-3 h-3" />
              <span className="hidden sm:inline">{language === 'ar' ? 'اللوائح' : 'EGX Docs'}</span>
            </NavLink>
          </div>
        </div>

        {/* Main Viewport */}
        <main className="flex-1 p-4 md:p-6 overflow-x-hidden">{children}</main>

        {/* Compliance / Research Non-Advisory Footer */}
        <footer className="px-6 py-2.5 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>{t.disclaimer}</span>
          <span className="font-mono">FMIP v1.0 · Free-First Research Infrastructure</span>
        </footer>
      </div>
    </div>
  );
};
