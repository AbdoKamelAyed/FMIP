import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Globe2, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { GLOBAL_MERGED_WATCHLIST_PRESET, useFirebase } from '../contexts/FirebaseContext.tsx';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';
import {
  deriveShariahInputsFromStock,
  evaluateAaoifiStandard21,
  inferMarketRegionFromSymbol,
} from '../engines/shariahEngine.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import { StockSearchBar } from '../components/common/StockSearchBar.tsx';
import {
  formatRegionalCompact,
  formatRegionalPrice,
  formatSignedPct,
} from '../utils/formatters.ts';
import type { MarketRegion, StockSnapshot } from '../shared/types.ts';

const ALL_REGIONS: MarketRegion[] = ['EGX', 'US', 'SA', 'UAE', 'CN', 'HK', 'JP', 'IN', 'UK'];

export const WatchlistsPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    stocks,
    baseEgxStocks,
    regionalStocksCache,
    overview,
    liveTicks,
    marketRegion,
    selectedSymbol,
    currency,
    language,
    setMarketRegion,
    setSelectedSymbol,
    setChartSymbol,
  } = useAppStore();
  const { watchlists, saveWatchlist, deleteWatchlist, user } = useFirebase();
  const isAr = language === 'ar';
  const usdEgp = liveTicks?.fx?.usdEgp ?? overview?.usdEgpRate ?? 54.07;

  const [activeId, setActiveId] = useState<string>(watchlists[0]?.id ?? '');
  const [regionFilter, setRegionFilter] = useState<'ALL' | MarketRegion>('ALL');
  const [newListName, setNewListName] = useState('');
  const [addSym, setAddSym] = useState(selectedSymbol || 'COMI.EGX');

  useEffect(() => {
    if (selectedSymbol) setAddSym(selectedSymbol);
  }, [selectedSymbol, marketRegion]);

  const activeWl = watchlists.find((w) => w.id === activeId) ?? watchlists[0];

  // Unified multi-market equity map covering all 9 global exchanges + live WS ticks
  const globalStockMap = useMemo(() => {
    const map = new Map<string, StockSnapshot>();
    for (const m of Object.values(INTERNATIONAL_MARKETS)) {
      for (const s of m.stocks) map.set(s.symbol, s);
    }
    for (const list of Object.values(regionalStocksCache)) {
      if (!list) continue;
      for (const s of list) map.set(s.symbol, s);
    }
    for (const s of baseEgxStocks) map.set(s.symbol, s);
    for (const s of stocks) map.set(s.symbol, s);

    const eq = liveTicks?.equities ?? {};
    const openMap = liveTicks?.marketOpenMap;
    for (const [sym, base] of map.entries()) {
      const tk = eq[sym];
      const reg = inferMarketRegionFromSymbol(sym);
      if (tk && (!openMap || openMap[reg] === true)) {
        map.set(sym, {
          ...base,
          close: tk.close,
          changePercent: tk.changePercent,
          volume: tk.volume,
          high: tk.high ?? base.high,
          low: tk.low ?? base.low,
          change: tk.change ?? base.change,
          dollarVolume: tk.dollarVolume ?? base.dollarVolume,
        });
      }
    }
    return map;
  }, [stocks, baseEgxStocks, regionalStocksCache, liveTicks]);

  const wlStocksAll = useMemo(
    () =>
      (activeWl?.symbols ?? [])
        .map((sym) => globalStockMap.get(sym))
        .filter((x): x is StockSnapshot => Boolean(x)),
    [activeWl, globalStockMap],
  );

  const wlStocks = useMemo(() => {
    if (regionFilter === 'ALL') return wlStocksAll;
    return wlStocksAll.filter((s) => inferMarketRegionFromSymbol(s.symbol) === regionFilter);
  }, [wlStocksAll, regionFilter]);

  const representedRegions = useMemo(() => {
    const set = new Set<MarketRegion>();
    for (const s of wlStocksAll) set.add(inferMarketRegionFromSymbol(s.symbol));
    return set;
  }, [wlStocksAll]);

  const shariahMap = useMemo(() => {
    const out = new Map<string, ReturnType<typeof evaluateAaoifiStandard21>>();
    for (const s of wlStocksAll) {
      out.set(s.symbol, evaluateAaoifiStandard21(deriveShariahInputsFromStock(s)));
    }
    return out;
  }, [wlStocksAll]);

  const compOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' as const },
      legend: { top: 0, textStyle: { color: '#94A3B8' } },
      grid: { left: 48, right: 20, top: 32, bottom: 28 },
      xAxis: { type: 'category' as const, data: wlStocks.map((s) => s.code) },
      yAxis: { type: 'value' as const, axisLabel: { formatter: '{value}%' } },
      series: [
        { name: '1D %', type: 'bar' as const, data: wlStocks.map((s) => s.changePercent), itemStyle: { color: '#0EA5E9' } },
        { name: '5D %', type: 'bar' as const, data: wlStocks.map((s) => s.change5dPercent), itemStyle: { color: '#10B981' } },
      ],
    }),
    [wlStocks],
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;
    const id = `wl_${Date.now()}`;
    await saveWatchlist({
      id,
      name: newListName.trim(),
      symbols: ['COMI.EGX', 'AAPL.US', '2222.SR', 'EMAAR.DFM'].filter((s) => globalStockMap.has(s)),
    });
    setActiveId(id);
    setRegionFilter('ALL');
    setNewListName('');
  };

  const handleRestoreGlobalPreset = async () => {
    localStorage.removeItem('fmip_merged_wl_dismissed');
    await saveWatchlist(GLOBAL_MERGED_WATCHLIST_PRESET);
    setActiveId(GLOBAL_MERGED_WATCHLIST_PRESET.id);
    setRegionFilter('ALL');
  };

  const handleAddSymbol = async () => {
    if (!activeWl || !addSym) return;
    if (activeWl.symbols.includes(addSym)) return;
    await saveWatchlist({
      ...activeWl,
      symbols: [...activeWl.symbols, addSym],
    });
  };

  const handleRemoveSymbol = async (sym: string) => {
    if (!activeWl) return;
    await saveWatchlist({
      ...activeWl,
      symbols: activeWl.symbols.filter((s) => s !== sym),
    });
  };

  const handleRowInspect = (sym: string) => {
    const reg = inferMarketRegionFromSymbol(sym);
    if (reg !== marketRegion) {
      setMarketRegion(reg);
    }
    setSelectedSymbol(sym);
    setChartSymbol(sym);
    navigate('/stocks');
  };

  const hasMergedPreset = watchlists.some((w) => w.id === GLOBAL_MERGED_WATCHLIST_PRESET.id);

  return (
    <div className="space-y-6">
      {/* Watchlist Tabs + Global Preset + New Watchlist */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg p-4">
        <div className="flex flex-wrap items-center gap-2">
          {watchlists.map((wl) => (
            <button
              key={wl.id}
              type="button"
              onClick={() => {
                setActiveId(wl.id);
                setRegionFilter('ALL');
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border ${
                activeWl?.id === wl.id
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {wl.id === GLOBAL_MERGED_WATCHLIST_PRESET.id && <Globe2 className="w-3.5 h-3.5" />}
              <span>{wl.name} ({wl.symbols.length})</span>
            </button>
          ))}
          {!hasMergedPreset && (
            <button
              type="button"
              onClick={() => void handleRestoreGlobalPreset()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border border-sky-500/40 text-sky-600 dark:text-sky-400 hover:bg-sky-500/10"
            >
              <Globe2 className="w-3.5 h-3.5" />
              <span>{isAr ? 'تحميل قائمة الأسواق الـ 9 المدمجة' : 'Load 9-Market Merged Preset'}</span>
            </button>
          )}
        </div>

        <form onSubmit={handleCreate} className="flex items-center gap-2">
          <input
            type="text"
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            placeholder={isAr ? 'اسم قائمة متابعة جديدة...' : 'New watchlist name...'}
            className="px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-sky-600 text-white rounded hover:bg-sky-700"
          >
            <Plus className="w-3.5 h-3.5" /> {isAr ? 'إنشاء' : 'Create'}
          </button>
        </form>
      </div>

      {/* Multi-Market Region Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 me-1">
            {isAr ? 'تصفية السوق المدمج:' : 'Merged Markets Filter:'}
          </span>
          <button
            type="button"
            onClick={() => setRegionFilter('ALL')}
            className={`px-2.5 py-1 rounded text-[11px] font-medium border ${
              regionFilter === 'ALL'
                ? 'bg-sky-600 text-white border-sky-600'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {isAr ? `كل الأسواق (${wlStocksAll.length})` : `All 9 Markets (${wlStocksAll.length})`}
          </button>
          {ALL_REGIONS.map((reg) => {
            const prof = INTERNATIONAL_MARKETS[reg];
            const count = wlStocksAll.filter((s) => inferMarketRegionFromSymbol(s.symbol) === reg).length;
            if (count === 0 && !representedRegions.has(reg) && regionFilter !== reg) return null;
            return (
              <button
                key={reg}
                type="button"
                onClick={() => setRegionFilter(reg)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-mono border ${
                  regionFilter === reg
                    ? 'bg-sky-600 text-white border-sky-600 font-bold'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span>{prof.flag}</span>
                <span>{reg}</span>
                <span className="opacity-75">({count})</span>
              </button>
            );
          })}
        </div>
        <div className="text-[11px] font-mono text-slate-400">
          {representedRegions.size} {isAr ? 'أسواق ممثلة' : 'markets tracked'}
        </div>
      </div>

      {activeWl && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <h3 className="text-sm font-semibold">{activeWl.name}</h3>
                <span className="text-[11px] font-mono text-slate-400">
                  {user ? 'Synced to Firestore' : 'Local Workspace'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <StockSearchBar
                  mode="selector"
                  value={addSym}
                  onSelect={setAddSym}
                  includeBenchmarks={false}
                  includeAllRegions={true}
                  className="w-64"
                />
                <button
                  type="button"
                  onClick={() => void handleAddSymbol()}
                  className="px-2.5 py-1 text-xs font-medium bg-emerald-600 text-white rounded hover:bg-emerald-700"
                >
                  {isAr ? 'إضافة' : 'Add'}
                </button>
                {watchlists.length > 1 && (
                  <button
                    type="button"
                    onClick={() => void deleteWatchlist(activeWl.id)}
                    className="p-1.5 text-rose-500 hover:bg-rose-500/10 rounded"
                    title="Delete watchlist"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="text-start px-2.5 py-2 font-medium whitespace-nowrap">{isAr ? 'السوق' : 'Market'}</th>
                    <th className="text-start px-2.5 py-2 font-medium whitespace-nowrap">{isAr ? 'الرمز' : 'Symbol'}</th>
                    <th className="text-start px-2.5 py-2 font-medium">{isAr ? 'الشركة' : 'Name'}</th>
                    <th className="text-center px-2 py-2 font-medium whitespace-nowrap">AAOIFI</th>
                    <th className="text-end px-2.5 py-2 font-medium whitespace-nowrap">{isAr ? 'الإغلاق' : 'Close'}</th>
                    <th className="text-end px-2.5 py-2 font-medium whitespace-nowrap">1D %</th>
                    <th className="text-end px-2.5 py-2 font-medium whitespace-nowrap">5D %</th>
                    <th className="text-end px-2.5 py-2 font-medium whitespace-nowrap">{isAr ? 'السيولة' : 'Turnover'}</th>
                    <th className="text-end px-2.5 py-2 font-medium whitespace-nowrap">{isAr ? 'إجراء' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {wlStocks.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                        {isAr
                          ? 'لا توجد أسهم في هذا السوق ضمن القائمة الحالية. أضف أسهماً من شريط البحث أعلاه.'
                          : 'No symbols match this market filter. Add global tickers from the search bar above.'}
                      </td>
                    </tr>
                  ) : (
                    wlStocks.map((s) => {
                      const reg = inferMarketRegionFromSymbol(s.symbol);
                      const prof = INTERNATIONAL_MARKETS[reg];
                      const sh = shariahMap.get(s.symbol);
                      return (
                        <tr
                          key={s.symbol}
                          onClick={() => handleRowInspect(s.symbol)}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                        >
                          <td className="px-2.5 py-2 font-mono text-[11px] whitespace-nowrap">
                            <span>{prof.flag}</span>{' '}
                            <span className="text-slate-500 dark:text-slate-400">{reg}</span>
                          </td>
                          <td className="px-2.5 py-2 font-mono font-semibold text-sky-600 dark:text-sky-400 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <CompanyLogo code={s.code} symbol={s.symbol} name={s.name} logoid={s.logoid} size="xs" />
                              <span>{s.symbol}</span>
                            </div>
                          </td>
                          <td className="px-2.5 py-2 truncate max-w-[150px]">
                            {isAr && s.nameAr ? s.nameAr : s.name}
                          </td>
                          <td className="px-2 py-2 text-center whitespace-nowrap">
                            {sh && (
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold ${
                                  sh.status === 'COMPLIANT'
                                    ? 'bg-emerald-500/15 text-emerald-500'
                                    : sh.status === 'REVIEW_REQUIRED'
                                      ? 'bg-amber-500/15 text-amber-500'
                                      : 'bg-rose-500/15 text-rose-500'
                                }`}
                                title={`Debt: ${sh.interestBearingDebtPct}% · Imp.Rev: ${sh.impermissibleRevenuePct}%`}
                              >
                                <ShieldCheck className="w-2.5 h-2.5" />
                                {sh.status === 'COMPLIANT'
                                  ? 'HALAL'
                                  : sh.status === 'REVIEW_REQUIRED'
                                    ? 'REVIEW'
                                    : 'EXCLUDED'}
                              </span>
                            )}
                          </td>
                          <td className="px-2.5 py-2 text-end font-mono tabular-nums whitespace-nowrap">
                            {formatRegionalPrice(s.close, s.currency, currency, usdEgp)}
                          </td>
                          <td
                            className={`px-2.5 py-2 text-end font-mono tabular-nums whitespace-nowrap ${
                              s.changePercent >= 0 ? 'text-emerald-500' : 'text-rose-500'
                            }`}
                          >
                            {formatSignedPct(s.changePercent)}
                          </td>
                          <td
                            className={`px-2.5 py-2 text-end font-mono tabular-nums whitespace-nowrap ${
                              s.change5dPercent >= 0 ? 'text-emerald-500' : 'text-rose-500'
                            }`}
                          >
                            {formatSignedPct(s.change5dPercent)}
                          </td>
                          <td className="px-2.5 py-2 text-end font-mono tabular-nums whitespace-nowrap">
                            {formatRegionalCompact(s.dollarVolume, s.currency, currency, usdEgp)}
                          </td>
                          <td className="px-2.5 py-2 text-end whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleRemoveSymbol(s.symbol);
                              }}
                              className="text-rose-500 hover:underline font-mono"
                            >
                              {isAr ? 'حذف' : 'Remove'}
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <ChartFrame
            title={isAr ? 'مقارنة عائد قائمة المتابعة المدمجة (1D / 5D)' : 'Merged Watchlist 1D vs 5D Return'}
            footer={{
              dataSource: 'Multi-Market Live Feed (9 Exchanges)',
              lastUpdated: overview?.asOfDate ?? '2026-12-07',
              timeframe: '1D / 5D',
              currency: 'PCT',
              units: '% Return',
              dataStatus: 'VERIFIED',
            }}
          >
            <EChartBox option={compOption} height={320} />
          </ChartFrame>
        </div>
      )}
    </div>
  );
};
