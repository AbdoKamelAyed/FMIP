import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowUpDown, BellPlus, Bot, Building2, ChevronLeft, ChevronRight, ExternalLink, History, LineChart, Search, Star } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { useFirebase } from '../contexts/FirebaseContext.tsx';
import { TRANSLATIONS } from '../i18n/translations.ts';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import { LightweightPriceChart } from '../components/charts/LightweightPriceChart.tsx';
import { DataOriginNotice, DirectionalValue } from '../components/common/WorkstationPrimitives.tsx';
import {
  formatCompactNumber,
  formatRegionalCompact,
  formatRegionalPrice,
  formatSignedPct,
} from '../utils/formatters.ts';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';
import { MARKET_NATURE_PROFILES } from '../data/marketNatureData.ts';
import { COUNTRY_EXCHANGES, computeMarketSchedule } from '../engines/marketCalendar.ts';
import { deriveShariahInputsFromStock, evaluateAaoifiStandard21 } from '../engines/shariahEngine.ts';
import { apiFetchJson } from '../utils/apiClient.ts';
import type {
  CompanyProfilePayload,
  NormalizedBar,
  OrderBookMicrostructurePayload,
  StockSnapshot,
  UniverseFilter,
} from '../shared/types.ts';

type SortKey = 'symbol' | 'close' | 'changePercent' | 'change5dPercent' | 'dollarVolume' | 'relVolume';
type DossierTab = 'PROFILE' | 'METRICS' | 'DIVIDENDS' | 'NEWS';

const isInflationHedge = (s: StockSnapshot) => {
  const sec = (s.sector || '').toLowerCase();
  const ind = (s.industry || '').toLowerCase();
  return (
    sec.includes('resource') ||
    sec.includes('chemical') ||
    sec.includes('fertilizer') ||
    sec.includes('real estate') ||
    sec.includes('construction') ||
    sec.includes('basic') ||
    ind.includes('steel') ||
    ind.includes('cement') ||
    ind.includes('fertilizer') ||
    ind.includes('real estate')
  );
};

const PAGE_SIZE = 100;

export const StocksPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    stocks,
    overview,
    regionSnapshot,
    regionLoading,
    news,
    liveTicks,
    marketRegion,
    language,
    currency,
    selectedSymbol,
    setSelectedSymbol,
    setChartSymbol,
    addPriceAlert,
  } = useAppStore();
  const { watchlists, saveWatchlist } = useFirebase();
  const t = TRANSLATIONS[language];
  const usdEgp = liveTicks?.fx?.usdEgp ?? overview?.usdEgpRate ?? 53.96;
  const regionProfile = INTERNATIONAL_MARKETS[marketRegion] ?? INTERNATIONAL_MARKETS.EGX;
  const marketSched = useMemo(() => computeMarketSchedule(marketRegion, new Date()), [marketRegion]);

  const [universe, setUniverse] = useState<UniverseFilter>('ALL');
  const [exchangeFilter, setExchangeFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [remoteMatches, setRemoteMatches] = useState<StockSnapshot[]>([]);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('dollarVolume');
  const [sortAsc, setSortAsc] = useState(false);
  const [dossierTab, setDossierTab] = useState<DossierTab>('PROFILE');
  const [profile, setProfile] = useState<CompanyProfilePayload | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [chartTf, setChartTf] = useState<'1h' | '1d' | '1w' | '1m'>('1d');
  const [chartBars, setChartBars] = useState<NormalizedBar[]>([]);
  const [microstructure, setMicrostructure] = useState<OrderBookMicrostructurePayload | null>(null);
  const [quickStatus, setQuickStatus] = useState<string | null>(null);

  const countryExchanges = COUNTRY_EXCHANGES[marketRegion] ?? [];

  useEffect(() => {
    const paramEx = searchParams.get('exchange')?.toUpperCase();
    const validEx = countryExchanges.some((e) => e.id === paramEx);
    setUniverse('ALL');
    setExchangeFilter(validEx && paramEx ? paramEx : 'ALL');
    setSearch('');
    setRemoteMatches([]);
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marketRegion]);

  useEffect(() => {
    const paramEx = searchParams.get('exchange')?.toUpperCase();
    if (paramEx && countryExchanges.some((e) => e.id === paramEx)) {
      setExchangeFilter(paramEx);
      setPage(1);
    }
  }, [searchParams, countryExchanges]);

  useEffect(() => {
    setPage(1);
  }, [exchangeFilter, universe, search, sortKey, sortAsc]);

  // Live debounced full-country exchange search when user types 2+ chars
  useEffect(() => {
    const q = search.trim();
    if (q.length < 2) {
      setRemoteMatches([]);
      setSearchingRemote(false);
      return;
    }
    let active = true;
    setSearchingRemote(true);
    const timer = setTimeout(() => {
      apiFetchJson<{ stocks?: StockSnapshot[] }>(
        `/api/market/search?region=${encodeURIComponent(marketRegion)}&q=${encodeURIComponent(q)}`,
      )
        .then((json) => {
          if (active && Array.isArray(json?.stocks)) {
            setRemoteMatches(json.stocks);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (active) setSearchingRemote(false);
        });
    }, 280);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, marketRegion]);

  const liveStocks = useMemo(() => {
    const isMarketOpen =
      liveTicks?.marketOpenMap?.[marketRegion] !== undefined
        ? liveTicks.marketOpenMap[marketRegion]
        : marketSched.isOpen;
    const eqTicks = isMarketOpen ? (liveTicks?.equities ?? {}) : {};

    const baseMap = new Map<string, StockSnapshot>();
    for (const s of stocks) baseMap.set(s.symbol, s);
    for (const rm of remoteMatches) {
      if (!baseMap.has(rm.symbol)) baseMap.set(rm.symbol, rm);
    }

    return Array.from(baseMap.values()).map((s) => {
      const tk = eqTicks[s.symbol];
      if (!tk) return s;
      return {
        ...s,
        close: tk.close,
        changePercent: tk.changePercent,
        volume: tk.volume,
        high: tk.high ?? Math.max(s.high, tk.close),
        low: tk.low ?? Math.min(s.low, tk.close),
        change: tk.change ?? s.change,
        dollarVolume: tk.dollarVolume ?? s.dollarVolume,
      };
    });
  }, [stocks, remoteMatches, liveTicks, marketRegion, marketSched.isOpen]);

  const exchangeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of liveStocks) {
      const ex = (s.exchange || regionProfile.exchangeName).toUpperCase();
      counts.set(ex, (counts.get(ex) ?? 0) + 1);
    }
    return counts;
  }, [liveStocks, regionProfile.exchangeName]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return liveStocks
      .filter((s) => {
        if (exchangeFilter !== 'ALL' && s.exchange.toUpperCase() !== exchangeFilter) return false;
        if (universe === 'EGX30' && !s.isEgx30) return false;
        if (universe === 'EGX70' && !s.isEgx70) return false;
        if (universe === 'SHARIAH' && !s.isShariah) return false;
        if (universe === 'HIGH_DIV' && (s.dividendYield === null || s.dividendYield < 3.0)) return false;
        if (universe === 'INFLATION_HEDGE' && !isInflationHedge(s)) return false;
        if (q) {
          const hay = `${s.symbol} ${s.code} ${s.name} ${s.nameAr} ${s.sector} ${s.exchange}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const av = a[sortKey] ?? 0;
        const bv = b[sortKey] ?? 0;
        if (typeof av === 'string' && typeof bv === 'string') {
          return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
        }
        return sortAsc ? Number(av) - Number(bv) : Number(bv) - Number(av);
      });
  }, [liveStocks, exchangeFilter, universe, search, sortKey, sortAsc]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const paginatedStocks = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage],
  );

  const activeStock = useMemo(
    () => liveStocks.find((s) => s.symbol === selectedSymbol) ?? null,
    [liveStocks, selectedSymbol],
  );
  const targetSymbol =
    activeStock?.symbol || filtered[0]?.symbol || (marketRegion === 'EGX' ? 'COMI.EGX' : regionProfile.stocks[0]?.symbol ?? 'AAPL.US');

  useEffect(() => {
    if (!targetSymbol) {
      setProfile(null);
      return;
    }
    let active = true;
    setProfile(null);
    setLoadingProfile(true);
    apiFetchJson<CompanyProfilePayload>(`/api/market/company/${encodeURIComponent(targetSymbol)}`)
      .then((json) => {
        if (active && json.symbol) setProfile(json);
      })
      .catch(() => {
        if (active) setProfile(null);
      })
      .finally(() => {
        if (active) setLoadingProfile(false);
      });
    return () => {
      active = false;
    };
  }, [targetSymbol]);

  useEffect(() => {
    if (!targetSymbol) return;
    let active = true;
    apiFetchJson<{ bars?: NormalizedBar[] }>(
      `/api/market/bars?symbol=${encodeURIComponent(targetSymbol)}&timeframe=${chartTf}&limit=160`,
    )
      .then((json) => {
        if (active) setChartBars(Array.isArray(json.bars) ? json.bars : []);
      })
      .catch(() => {
        if (active) setChartBars([]);
      });
    apiFetchJson<OrderBookMicrostructurePayload>(
      `/api/market/orderbook/${encodeURIComponent(targetSymbol)}`,
    )
      .then((json) => {
        if (active) setMicrostructure(json);
      })
      .catch(() => {
        if (active) setMicrostructure(null);
      });
    return () => {
      active = false;
    };
  }, [targetSymbol, chartTf]);

  const currentProfile =
    profile && profile.symbol === targetSymbol ? profile : null;

  const displayStock = useMemo(() => {
    if (activeStock) return activeStock;
    if (currentProfile?.liveQuote) {
      const q = currentProfile.liveQuote;
      return {
        symbol: currentProfile.symbol,
        code: currentProfile.code,
        name: currentProfile.name,
        nameAr: currentProfile.nameAr,
        exchange: currentProfile.exchange,
        type: 'Common Stock',
        sector: currentProfile.sector,
        industry: currentProfile.industry,
        date: currentProfile.fetchedAt.slice(0, 10),
        close: q.close,
        previousClose: Number((q.close - q.changeAbs).toFixed(4)),
        change: q.changeAbs,
        open: q.open,
        high: q.high,
        low: q.low,
        changePercent: q.changePercent,
        change5dPercent: q.perfWeek ?? 0,
        volume: q.volume,
        dollarVolume: q.turnover,
        marketCap: q.marketCap ?? 0,
        relVolume: null,
        avgVol14d: null,
        avgVol50d: null,
        avgVol200d: null,
        high52w: q.high,
        low52w: q.low,
        ema50: null,
        ema200: null,
        peRatio: q.peRatio,
        eps: q.eps,
        dividendYield: q.dividendYield,
        beta: null,
        isEgx30: false,
        isEgx70: false,
        isShariah: false,
        currency: regionProfile.currencyCode,
        logoid: q.logoid ?? currentProfile.logoid ?? null,
        dataSource: 'TradingView',
        dataQualityFlag: 'VERIFIED' as const,
      };
    }
    return filtered[0] ?? null;
  }, [activeStock, currentProfile, filtered, regionProfile.currencyCode]);

  const stockNews = useMemo(() => {
    if (!displayStock) return [];
    return news.filter((n) =>
      n.relatedSymbols.includes(displayStock.symbol) ||
      n.title.toLowerCase().includes(displayStock.code.toLowerCase()) ||
      n.title.toLowerCase().includes(displayStock.name.toLowerCase()) ||
      (displayStock.nameAr && n.title.includes(displayStock.nameAr))
    );
  }, [news, displayStock]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const primaryWatchlist = watchlists[0];
  const isWatched = Boolean(displayStock && primaryWatchlist?.symbols.includes(displayStock.symbol));

  const handleToggleWatchlist = async () => {
    if (!displayStock || !primaryWatchlist) return;
    const exists = primaryWatchlist.symbols.includes(displayStock.symbol);
    const nextSymbols = exists
      ? primaryWatchlist.symbols.filter((s) => s !== displayStock.symbol)
      : [...primaryWatchlist.symbols, displayStock.symbol];
    await saveWatchlist({ ...primaryWatchlist, symbols: nextSymbols });
    setQuickStatus(
      exists
        ? `${displayStock.symbol} removed from ${primaryWatchlist.name}`
        : `${displayStock.symbol} added to ${primaryWatchlist.name}`,
    );
    setTimeout(() => setQuickStatus(null), 2500);
  };

  const handleQuickAlert = () => {
    if (!displayStock) return;
    addPriceAlert({
      symbol: displayStock.symbol,
      condition: 'PCT_CHANGE_ABS',
      threshold: 2.5,
      currency: displayStock.currency,
      note: 'Quick Trading Desk volatility rule (>= 2.5% 1D move)',
    });
    setQuickStatus(`Alert rule armed for ${displayStock.symbol} (±2.5% 1D)`);
    setTimeout(() => setQuickStatus(null), 2800);
  };

  return (
    <div className="space-y-3.5">
      <DataOriginNotice
        mode="SIMULATED_DESK"
        titleEn="Research & Simulated Trading Workstation"
        titleAr="محطة تداول وأبحاث محاكاة"
        detailEn="Exchange quotes, candlesticks, top-of-book VWAP & tape are live/delayed market telemetry; no live broker routing is connected."
        detailAr="الأسعار والشموع وشريط الصفقات لأغراض البحث والمراقبة فقط؛ لا يوجد ربط مباشر لتنفيذ أوامر التداول لدى وسيط."
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 fmip-panel flex flex-col overflow-hidden">
          {/* Market Universe Header & Closed/Live Freeze Banner */}
          <div className="px-4 py-2.5 border-b border-[var(--border-hairline)] bg-[var(--surface-elevated)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-900 dark:text-white">
              {regionProfile.flag} {regionProfile.countryName} Equities
            </span>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {regionLoading
                ? 'Loading full exchange universe...'
                : `${filtered.length.toLocaleString()} shown${
                    regionSnapshot?.totalListedCount && regionSnapshot.totalListedCount > liveStocks.length
                      ? ` of ${regionSnapshot.totalListedCount.toLocaleString()}+ listed`
                      : ` stocks`
                  }`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {searchingRemote && (
              <span className="text-[11px] font-mono text-sky-500">Searching exchanges...</span>
            )}
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border font-mono text-[10px] font-bold ${
                marketSched.isOpen
                  ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                  : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  marketSched.isOpen ? 'bg-emerald-500 animate-pulse' : 'bg-rose-400'
                }`}
              />
              {marketSched.isOpen
                ? 'LIVE SESSION QUOTES'
                : `FROZEN AT CLOSE · ${marketSched.statusLabelEn}`}
            </span>
          </div>
        </div>

        {/* Active Exchange Mechanics & Microstructure Bar */}
        {MARKET_NATURE_PROFILES[marketRegion] && (
          <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-sky-50/40 dark:bg-sky-950/20 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono">
            <span>
              <strong className="text-sky-600 dark:text-sky-400">Settlement:</strong>{' '}
              {MARKET_NATURE_PROFILES[marketRegion].settlementCycle}
            </span>
            <span>
              <strong className="text-amber-600 dark:text-amber-400">Limits:</strong>{' '}
              {language === 'ar'
                ? MARKET_NATURE_PROFILES[marketRegion].priceLimitRuleAr
                : MARKET_NATURE_PROFILES[marketRegion].priceLimitRuleEn}
            </span>
            <span className="text-slate-500 dark:text-slate-400 truncate max-w-md">
              <strong className="text-slate-700 dark:text-slate-200">Lot/Tick:</strong>{' '}
              {language === 'ar'
                ? MARKET_NATURE_PROFILES[marketRegion].lotAndTickAr
                : MARKET_NATURE_PROFILES[marketRegion].lotAndTickEn}
            </span>
          </div>
        )}

        {/* Search & Universe Filters */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`${t.common.searchPlaceholder} (${countryExchanges.map((e) => e.id).join(' / ')})`}
                className="w-full ps-8 pe-3 py-1.5 text-xs bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:border-sky-500"
              />
            </div>
            <div className="flex items-center gap-1 text-xs overflow-x-auto pb-0.5">
              {(
                marketRegion === 'EGX'
                  ? ([
                      ['ALL', 'ALL'],
                      ['EGX30', 'EGX30'],
                      ['EGX70', 'EGX70'],
                      ['SHARIAH', 'SHARIAH'],
                      ['HIGH_DIV', 'High Div (≥3%)'],
                      ['INFLATION_HEDGE', 'Inflation Hedge'],
                    ] as const)
                  : ([
                      ['ALL', 'ALL'],
                      ['EGX30', 'Index Leaders'],
                      ['HIGH_DIV', 'High Div (≥3%)'],
                      ['INFLATION_HEDGE', 'Real Assets'],
                    ] as const)
              ).map(([u, lbl]) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setUniverse(u)}
                  className={`px-2.5 py-1 rounded border font-mono text-[11px] whitespace-nowrap ${
                    universe === u
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* All Country Exchanges Selector */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-mono uppercase text-[10px] text-slate-400 me-1">Exchanges:</span>
            <button
              type="button"
              onClick={() => {
                setExchangeFilter('ALL');
                if (searchParams.has('exchange')) setSearchParams({});
              }}
              className={`px-2 py-0.5 rounded border font-mono whitespace-nowrap transition-colors ${
                exchangeFilter === 'ALL'
                  ? 'bg-slate-800 text-white border-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100 font-semibold'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              ALL ({liveStocks.length.toLocaleString()})
            </button>
            {countryExchanges.map((ex) => {
              const cnt = exchangeCounts.get(ex.id) ?? 0;
              const snapEx = regionSnapshot?.exchanges?.find((e) => e.id === ex.id);
              const totalCnt = snapEx?.totalCount && snapEx.totalCount > cnt ? snapEx.totalCount : null;
              return (
                <button
                  key={ex.id}
                  type="button"
                  title={`${ex.name} — ${ex.description}`}
                  onClick={() => {
                    setExchangeFilter(ex.id);
                    setSearchParams({ exchange: ex.id });
                  }}
                  className={`px-2 py-0.5 rounded border font-mono whitespace-nowrap transition-colors ${
                    exchangeFilter === ex.id
                      ? 'bg-sky-600 text-white border-sky-600 font-semibold'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {ex.id} ({cnt.toLocaleString()}
                  {totalCnt ? `/${totalCnt.toLocaleString()}` : ''})
                </button>
              );
            })}
          </div>
        </div>

        <div className="overflow-x-auto max-h-[680px]">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th
                  onClick={() => toggleSort('symbol')}
                  className="text-start px-2.5 py-2.5 font-medium cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1">
                    {t.common.symbol} <ArrowUpDown className="w-3 h-3" />
                  </span>
                </th>
                <th className="text-start px-2 py-2.5 font-medium">{t.common.name}</th>
                <th className="text-start px-2 py-2.5 font-medium">Exch</th>
                <th
                  onClick={() => toggleSort('close')}
                  className="text-end px-2 py-2.5 font-medium cursor-pointer"
                >
                  {t.common.close}
                </th>
                <th
                  onClick={() => toggleSort('changePercent')}
                  className="text-end px-2 py-2.5 font-medium cursor-pointer"
                >
                  {t.common.change1d}
                </th>
                <th
                  onClick={() => toggleSort('change5dPercent')}
                  className="text-end px-2 py-2.5 font-medium cursor-pointer"
                >
                  {t.common.change5d}
                </th>
                <th
                  onClick={() => toggleSort('dollarVolume')}
                  className="text-end px-2 py-2.5 font-medium cursor-pointer"
                >
                  {t.common.turnover}
                </th>
                <th
                  onClick={() => toggleSort('relVolume')}
                  className="text-end px-2.5 py-2.5 font-medium cursor-pointer"
                >
                  {t.common.relVol}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {paginatedStocks.map((s) => (
                <tr
                  key={s.symbol}
                  onClick={() => setSelectedSymbol(s.symbol)}
                  className={`cursor-pointer transition-colors ${
                    displayStock?.symbol === s.symbol
                      ? 'bg-sky-50/70 dark:bg-sky-500/10'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <td className="px-2.5 py-2 font-mono font-semibold text-sky-600 dark:text-sky-400 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <CompanyLogo code={s.code} symbol={s.symbol} logoid={s.logoid} size="xs" />
                      <span>{s.symbol}</span>
                    </div>
                  </td>
                  <td className="px-2 py-2 truncate max-w-[155px]">
                    {language === 'ar' && s.nameAr ? s.nameAr : s.name}
                  </td>
                  <td className="px-2 py-2">
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono text-[10px]">
                      {s.exchange}
                    </span>
                  </td>
                  <td className="px-2 py-2 text-end font-mono tabular-nums whitespace-nowrap">
                    {formatRegionalPrice(s.close, s.currency, currency, usdEgp)}
                  </td>
                  <td className="px-2 py-2 text-end">
                    <DirectionalValue value={s.changePercent} formatted={formatSignedPct(s.changePercent)} />
                  </td>
                  <td className="px-2 py-2 text-end">
                    <DirectionalValue value={s.change5dPercent} formatted={formatSignedPct(s.change5dPercent)} />
                  </td>
                  <td className="px-2 py-2 text-end font-mono tabular-nums whitespace-nowrap">
                    {formatRegionalCompact(s.dollarVolume, s.currency, currency, usdEgp)}
                  </td>
                  <td className="px-2.5 py-2 text-end font-mono tabular-nums whitespace-nowrap">
                    {s.relVolume !== null ? `${s.relVolume.toFixed(2)}x` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {filtered.length > PAGE_SIZE && (
          <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] flex items-center justify-between text-xs font-mono">
            <span className="text-slate-500 dark:text-slate-400">
              Showing {((safePage - 1) * PAGE_SIZE + 1).toLocaleString()}–
              {Math.min(safePage * PAGE_SIZE, filtered.length).toLocaleString()} of{' '}
              {filtered.length.toLocaleString()} equities
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <span className="px-2 text-slate-600 dark:text-slate-300">
                Page {safePage} / {pageCount}
              </span>
              <button
                type="button"
                disabled={safePage >= pageCount}
                onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Right Column: Interactive Trading Chart + Orderbook Tape + Dossier */}
      <div className="space-y-4">
        {/* Trading Chart & Depth Dock */}
        {displayStock && (
          <div className="fmip-panel overflow-hidden">
            <div className="px-3.5 py-2 border-b border-[var(--border-hairline)] bg-[var(--surface-elevated)] flex items-center justify-between gap-2">
              <span className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-100">
                {displayStock.symbol} · {chartTf.toUpperCase()} Chart &amp; Tape
              </span>
              <div className="inline-flex border border-[var(--border-hairline)] rounded overflow-hidden text-[10.5px] font-mono">
                {(['1h', '1d', '1w', '1m'] as const).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => setChartTf(tf)}
                    className={`px-2 py-0.5 ${
                      chartTf === tf
                        ? 'bg-sky-600 text-white font-semibold'
                        : 'text-slate-500 dark:text-slate-300'
                    }`}
                  >
                    {tf.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            <div className="p-2">
              {chartBars.length > 0 ? (
                <LightweightPriceChart
                  bars={chartBars}
                  symbol={displayStock.symbol}
                  chartStyle="CANDLESTICK"
                  nativeCurrency={displayStock.currency}
                  height={210}
                />
              ) : (
                <div className="h-[210px] flex items-center justify-center text-xs font-mono text-slate-500">
                  OHLCV bar feed unavailable for {displayStock.symbol} ({chartTf.toUpperCase()})
                </div>
              )}
            </div>
            {microstructure?.topOfBook && (
              <div className="px-3.5 py-2 border-t border-[var(--border-hairline)] bg-[var(--surface-elevated)] grid grid-cols-4 gap-2 text-[10.5px] font-mono tabular-nums">
                <div>
                  <span className="text-slate-400 block">LAST</span>
                  <span className="font-semibold">
                    {formatRegionalPrice(microstructure.topOfBook.last, displayStock.currency, currency, usdEgp)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">VWAP</span>
                  <span className="text-sky-500 font-semibold">
                    {microstructure.topOfBook.vwap !== null
                      ? formatRegionalPrice(microstructure.topOfBook.vwap, displayStock.currency, currency, usdEgp)
                      : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">HIGH</span>
                  <span>{formatRegionalPrice(microstructure.topOfBook.high, displayStock.currency, currency, usdEgp)}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">LOW</span>
                  <span>{formatRegionalPrice(microstructure.topOfBook.low, displayStock.currency, currency, usdEgp)}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Single Stock Company Profile, History & Logo Dossier */}
        <div className="fmip-panel p-4 space-y-4 h-fit">
          {displayStock ? (
            <>
              {/* Header with Official Vector Logo & Quick Desk Actions */}
              <div className="border-b border-[var(--border-hairline)] pb-3">
                <div className="flex items-start gap-3">
                  <CompanyLogo
                    code={displayStock.code}
                    symbol={displayStock.symbol}
                    name={displayStock.name}
                    logoid={currentProfile?.logoid ?? displayStock.logoid ?? null}
                    logoUrl={currentProfile?.logoUrl ?? null}
                    size="lg"
                  />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold text-sky-600 dark:text-sky-400">
                      {displayStock.symbol}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {displayStock.exchange} ·{' '}
                      <span className={marketSched.isOpen ? 'text-emerald-500' : 'text-rose-400'}>
                        {marketSched.statusLabelEn}
                      </span>
                    </span>
                  </div>
                  <h2 className="text-sm font-semibold mt-0.5 leading-snug">
                    {language === 'ar' && displayStock.nameAr
                      ? displayStock.nameAr
                      : currentProfile?.name ?? displayStock.name}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {displayStock.sector} · {currentProfile?.industry ?? displayStock.industry}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2.5">
                  <span className="text-2xl font-mono font-bold tabular-nums">
                    {formatRegionalPrice(
                      activeStock?.close ?? currentProfile?.liveQuote?.close ?? displayStock.close,
                      displayStock.currency,
                      currency,
                      usdEgp,
                    )}
                  </span>
                  <span
                    className={`text-sm font-mono font-medium tabular-nums ${
                      (activeStock?.changePercent ?? currentProfile?.liveQuote?.changePercent ?? displayStock.changePercent) >= 0
                        ? 'text-emerald-500'
                        : 'text-rose-500'
                    }`}
                  >
                    {formatSignedPct(
                      activeStock?.changePercent ??
                        currentProfile?.liveQuote?.changePercent ??
                        displayStock.changePercent,
                    )}
                  </span>
                </div>
                {activeStock && currentProfile?.liveQuote && (
                  <span className="text-[10px] font-mono text-slate-400">
                    Session Open:{' '}
                    {formatRegionalPrice(
                      currentProfile.liveQuote.open ?? activeStock.open,
                      displayStock.currency,
                      currency,
                      usdEgp,
                    )}
                  </span>
                )}
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleToggleWatchlist()}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[11px] font-mono ${
                    isWatched
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-500 font-semibold'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Star className="w-3 h-3" />
                  <span>{isWatched ? (language === 'ar' ? 'في المتابعة' : 'Watching') : (language === 'ar' ? '+ متابعة' : '+ Watchlist')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleQuickAlert}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-slate-600 dark:text-slate-300 hover:border-sky-500/50 text-[11px] font-mono"
                >
                  <BellPlus className="w-3 h-3 text-sky-500" />
                  <span>{language === 'ar' ? '+ تنبيه سعر' : '+ Price Alert'}</span>
                </button>
                {quickStatus && (
                  <span className="text-[10.5px] font-mono text-emerald-500">{quickStatus}</span>
                )}
              </div>
            </div>

            {/* Dossier Sub-Navigation */}
            <div className="flex flex-wrap gap-1.5 text-[11px] border-b border-slate-200 dark:border-slate-800 pb-2.5">
              {(
                [
                  ['PROFILE', 'Profile & History'],
                  ['METRICS', 'Metrics'],
                  ['DIVIDENDS', `Dividends (${currentProfile?.dividends.length ?? 0})`],
                  ['NEWS', `News (${stockNews.length})`],
                ] as const
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setDossierTab(tabKey)}
                  className={`px-2.5 py-1 rounded border font-medium whitespace-nowrap ${
                    dossierTab === tabKey
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {dossierTab === 'PROFILE' && (
              <div className="space-y-3 text-xs">
                <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                      <Building2 className="w-3.5 h-3.5 text-sky-500" />
                      Company Profile & Background
                    </span>
                    {currentProfile?.wikiUrl && (
                      <a
                        href={currentProfile.wikiUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-sky-600 dark:text-sky-400 hover:underline"
                      >
                        Wikipedia <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  {loadingProfile ? (
                    <div className="h-14 animate-pulse rounded bg-slate-200/60 dark:bg-slate-800/60" />
                  ) : currentProfile?.wikiExtract ? (
                    <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {currentProfile.wikiExtract}
                    </p>
                  ) : (
                    <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      {displayStock.name} ({displayStock.symbol}) is listed on{' '}
                      {regionProfile.exchangeName} under the {displayStock.sector} sector (
                      {displayStock.industry}). Live institutional pricing and historical OHLCV
                      charts are active.
                    </p>
                  )}
                </div>

                {/* Multi-Horizon Performance & Capitalization (TradingView) */}
                {currentProfile?.liveQuote && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] uppercase text-slate-400">Market Cap</div>
                      <div className="font-mono font-semibold mt-0.5 tabular-nums">
                        {currentProfile.liveQuote.marketCap
                          ? formatRegionalCompact(
                              currentProfile.liveQuote.marketCap,
                              displayStock.currency,
                              currency,
                              usdEgp,
                            )
                          : '—'}
                      </div>
                    </div>
                    <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] uppercase text-slate-400">1W / 1M / YTD</div>
                      <div className="font-mono text-[11px] mt-0.5 tabular-nums">
                        {currentProfile.liveQuote.perfWeek !== null
                          ? formatSignedPct(currentProfile.liveQuote.perfWeek)
                          : '—'}{' '}
                        /{' '}
                        {currentProfile.liveQuote.perfMonth !== null
                          ? formatSignedPct(currentProfile.liveQuote.perfMonth)
                          : '—'}{' '}
                        /{' '}
                        {currentProfile.liveQuote.perfYtd !== null
                          ? formatSignedPct(currentProfile.liveQuote.perfYtd)
                          : '—'}
                      </div>
                    </div>
                  </div>
                )}

                {/* Verified Historical Track Record */}
                <div className="p-3 rounded border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                    <History className="w-3.5 h-3.5 text-emerald-500" />
                    Exchange Price &amp; Distribution History
                  </div>
                  {currentProfile?.historicalStats ? (
                    <div className="grid grid-cols-2 gap-2 text-[11px] font-mono pt-1">
                      <div>
                        <span className="text-slate-400">Archive Window: </span>
                        {currentProfile.historicalStats.earliestDate} →{' '}
                        {currentProfile.historicalStats.latestDate}
                      </div>
                      <div>
                        <span className="text-slate-400">Sessions: </span>
                        {currentProfile.historicalStats.barsCount.toLocaleString()}
                      </div>
                      <div>
                        <span className="text-slate-400">Hist Low / High: </span>
                        {formatRegionalPrice(
                          currentProfile.historicalStats.allTimeLow,
                          displayStock.currency,
                          currency,
                          usdEgp,
                        )}{' '}
                        –{' '}
                        {formatRegionalPrice(
                          currentProfile.historicalStats.allTimeHigh,
                          displayStock.currency,
                          currency,
                          usdEgp,
                        )}
                      </div>
                      <div>
                        <span className="text-slate-400">Cumulative: </span>
                        <span className="text-emerald-500">
                          {currentProfile.historicalStats.totalReturnPct !== null
                            ? formatSignedPct(currentProfile.historicalStats.totalReturnPct)
                            : '—'}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Snapshot coverage as of {displayStock.date} (52W range:{' '}
                      {formatRegionalPrice(displayStock.low52w, displayStock.currency, currency, usdEgp)} –{' '}
                      {formatRegionalPrice(displayStock.high52w, displayStock.currency, currency, usdEgp)}).
                      Multi-timeframe OHLCV candlesticks (1H / 1D / 1W / 1M) are live via TradingView &amp; Yahoo Finance.
                    </p>
                  )}
                </div>
              </div>
            )}

            {dossierTab === 'METRICS' && (
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-400 text-[10px] uppercase">Open / High / Low</div>
                  <div className="font-mono tabular-nums mt-0.5">
                    {formatRegionalPrice(displayStock.open, displayStock.currency, currency, usdEgp)} /{' '}
                    {formatRegionalPrice(displayStock.high, displayStock.currency, currency, usdEgp)} /{' '}
                    {formatRegionalPrice(displayStock.low, displayStock.currency, currency, usdEgp)}
                  </div>
                </div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-400 text-[10px] uppercase">52W Range</div>
                  <div className="font-mono tabular-nums mt-0.5">
                    {formatRegionalPrice(displayStock.low52w, displayStock.currency, currency, usdEgp)} –{' '}
                    {formatRegionalPrice(displayStock.high52w, displayStock.currency, currency, usdEgp)}
                  </div>
                </div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-400 text-[10px] uppercase">EMA 50 / EMA 200</div>
                  <div className="font-mono tabular-nums mt-0.5">
                    {formatRegionalPrice(displayStock.ema50, displayStock.currency, currency, usdEgp)} /{' '}
                    {formatRegionalPrice(displayStock.ema200, displayStock.currency, currency, usdEgp)}
                  </div>
                </div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-400 text-[10px] uppercase">P/E · EPS · Yield</div>
                  <div className="font-mono tabular-nums mt-0.5">
                    {(() => {
                      const pe = currentProfile?.liveQuote?.peRatio ?? displayStock.peRatio;
                      const eps = currentProfile?.liveQuote?.eps ?? displayStock.eps;
                      const divYield =
                        currentProfile?.liveQuote?.dividendYield ?? displayStock.dividendYield;
                      return (
                        <>
                          {pe !== null && pe !== undefined ? `${pe.toFixed(2)}x` : '—'} ·{' '}
                          {eps !== null && eps !== undefined ? eps.toFixed(2) : '—'} ·{' '}
                          {divYield !== null && divYield !== undefined
                            ? `${divYield.toFixed(2)}%`
                            : '—'}
                        </>
                      );
                    })()}
                  </div>
                </div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-400 text-[10px] uppercase">Beta · AvgVol 50D</div>
                  <div className="font-mono tabular-nums mt-0.5">
                    {displayStock.beta?.toFixed(2) ?? '—'} ·{' '}
                    {formatCompactNumber(displayStock.avgVol50d)}
                  </div>
                </div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-400 text-[10px] uppercase">Index Membership</div>
                  <div className="font-mono mt-0.5">
                    {[
                      displayStock.isEgx30 ? (marketRegion === 'EGX' ? 'EGX30' : regionProfile.mainIndexName) : '',
                      displayStock.isShariah ? 'SHARIAH' : '',
                      displayStock.isEgx70 ? 'EGX70' : '',
                    ]
                      .filter(Boolean)
                      .join(' · ') || regionProfile.exchangeName}
                  </div>
                </div>
                {(() => {
                  const sh = evaluateAaoifiStandard21(deriveShariahInputsFromStock(displayStock));
                  return (
                    <div className="col-span-2 p-2.5 rounded border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-slate-400 text-[10px] uppercase">AAOIFI No. 21 Shariah Screen</div>
                        <div className="font-mono text-[11px] mt-0.5 tabular-nums">
                          <span
                            className={
                              sh.status === 'COMPLIANT'
                                ? 'text-emerald-500 font-bold'
                                : sh.status === 'REVIEW_REQUIRED'
                                  ? 'text-amber-500 font-bold'
                                  : 'text-rose-500 font-bold'
                            }
                          >
                            {sh.status.replace('_', ' ')}
                          </span>{' '}
                          · Debt {sh.interestBearingDebtPct.toFixed(1)}% · Cash {sh.interestDepositsCashPct.toFixed(1)}% · ImpRev {sh.impermissibleRevenuePct.toFixed(1)}%
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate('/shariah')}
                        className="px-2 py-1 text-[11px] font-medium border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                      >
                        Full Screen
                      </button>
                    </div>
                  );
                })()}
              </div>
            )}

            {dossierTab === 'DIVIDENDS' && (
              <div className="max-h-56 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded">
                {currentProfile && currentProfile.dividends.length > 0 ? (
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500">
                      <tr>
                        <th className="text-start px-2.5 py-1.5 font-medium">Ex-Date</th>
                        <th className="text-end px-2.5 py-1.5 font-medium">Dividend</th>
                        <th className="text-end px-2.5 py-1.5 font-medium">Yield</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {currentProfile.dividends.map((d, idx) => (
                        <tr key={`${d.exDate}-${idx}`}>
                          <td className="px-2.5 py-1.5 font-mono">{d.exDate}</td>
                          <td className="px-2.5 py-1.5 text-end font-mono tabular-nums">
                            {d.dividend.toFixed(3)} {d.currency}
                          </td>
                          <td className="px-2.5 py-1.5 text-end font-mono text-emerald-500">
                            {d.yieldPct ? `${d.yieldPct.toFixed(2)}%` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="p-3 text-xs text-slate-500 dark:text-slate-400">
                    No cash dividend events recorded in the local dividend calendar for{' '}
                    {displayStock.symbol}.
                  </div>
                )}
              </div>
            )}

            {dossierTab === 'NEWS' && (
              <div className="max-h-64 overflow-y-auto space-y-2 text-xs">
                {stockNews.length > 0 ? (
                  stockNews.map((article) => (
                    <div
                      key={article.id}
                      className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] space-y-1"
                    >
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span className="font-mono text-sky-600 dark:text-sky-400 font-medium">
                          {article.dataSource}
                        </span>
                        <span>{article.publishedAt.slice(0, 16)}</span>
                      </div>
                      <a
                        href={article.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium hover:text-sky-500 line-clamp-2 leading-snug flex items-start gap-1"
                      >
                        {article.title}
                        <ExternalLink className="w-3 h-3 shrink-0 mt-0.5 text-slate-400" />
                      </a>
                      <div className="flex items-center gap-2 pt-0.5 text-[10px]">
                        <span
                          className={`px-1.5 py-0.5 rounded font-mono font-medium ${
                            article.sentimentLabel === 'POSITIVE'
                              ? 'bg-emerald-500/10 text-emerald-500'
                              : article.sentimentLabel === 'NEGATIVE'
                              ? 'bg-rose-500/10 text-rose-500'
                              : 'bg-slate-500/10 text-slate-400'
                          }`}
                        >
                          {article.sentimentLabel}
                        </span>
                        <span className="text-slate-400">{article.relatedSector}</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-4 text-center text-slate-500 text-xs">
                    No recent news articles matched {displayStock.symbol} in live {regionProfile.countryName} feeds.
                  </div>
                )}
              </div>
            )}

            <div className="pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setChartSymbol(displayStock.symbol);
                  navigate('/technical');
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-sky-600 hover:bg-sky-700 text-white rounded"
              >
                <LineChart className="w-3.5 h-3.5" />
                Technical Chart
              </button>
              <button
                type="button"
                onClick={() => navigate('/ai-analyst')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
              >
                <Bot className="w-3.5 h-3.5" />
                AI Research Memo
              </button>
            </div>
          </>
        ) : (
          <p className="text-xs text-slate-500">{t.common.noData}</p>
        )}
        </div>
      </div>
      </div>
    </div>
  );
};
