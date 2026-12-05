import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { useFirebase } from '../contexts/FirebaseContext.tsx';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import { StockSearchBar } from '../components/common/StockSearchBar.tsx';
import {
  formatRegionalCompact,
  formatRegionalPrice,
  formatSignedPct,
} from '../utils/formatters.ts';

export const WatchlistsPage: React.FC = () => {
  const { stocks, overview, liveTicks, marketRegion, selectedSymbol, currency, setSelectedSymbol } =
    useAppStore();
  const { watchlists, saveWatchlist, deleteWatchlist, user } = useFirebase();
  const usdEgp = liveTicks?.fx?.usdEgp ?? overview?.usdEgpRate ?? 54.07;

  const [activeId, setActiveId] = useState<string>(watchlists[0]?.id ?? '');
  const [newListName, setNewListName] = useState('');
  const [addSym, setAddSym] = useState(selectedSymbol || 'COMI.EGX');

  useEffect(() => {
    if (selectedSymbol) setAddSym(selectedSymbol);
  }, [selectedSymbol, marketRegion]);

  const activeWl = watchlists.find((w) => w.id === activeId) ?? watchlists[0];
  const stockMap = useMemo(() => {
    const eq = liveTicks?.equities ?? {};
    return new Map(
      stocks.map((s) => {
        const tk = eq[s.symbol];
        return [
          s.symbol,
          tk ? { ...s, close: tk.close, changePercent: tk.changePercent, volume: tk.volume } : s,
        ];
      }),
    );
  }, [stocks, liveTicks]);
  const wlStocks = useMemo(
    () => (activeWl?.symbols ?? []).map((sym) => stockMap.get(sym)).filter((x): x is NonNullable<typeof x> => Boolean(x)),
    [activeWl, stockMap],
  );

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
      symbols: ['COMI.EGX', 'EGX30.INDX'].filter((s) => stockMap.has(s)),
    });
    setActiveId(id);
    setNewListName('');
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg p-4">
        <div className="flex flex-wrap items-center gap-2">
          {watchlists.map((wl) => (
            <button
              key={wl.id}
              type="button"
              onClick={() => setActiveId(wl.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium border ${
                activeWl?.id === wl.id
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {wl.name} ({wl.symbols.length})
            </button>
          ))}
        </div>

        <form onSubmit={handleCreate} className="flex items-center gap-2">
          <input
            type="text"
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            placeholder="New watchlist name..."
            className="px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-sky-600 text-white rounded hover:bg-sky-700"
          >
            <Plus className="w-3.5 h-3.5" /> Create
          </button>
        </form>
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
                  className="w-60"
                />
                <button
                  type="button"
                  onClick={() => void handleAddSymbol()}
                  className="px-2.5 py-1 text-xs font-medium bg-emerald-600 text-white rounded hover:bg-emerald-700"
                >
                  Add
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
                    <th className="text-start px-3 py-2 font-medium">Symbol</th>
                    <th className="text-start px-3 py-2 font-medium">Name</th>
                    <th className="text-end px-3 py-2 font-medium">Close</th>
                    <th className="text-end px-3 py-2 font-medium">1D %</th>
                    <th className="text-end px-3 py-2 font-medium">5D %</th>
                    <th className="text-end px-3 py-2 font-medium">Turnover</th>
                    <th className="text-end px-3 py-2 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {wlStocks.map((s) => (
                    <tr
                      key={s.symbol}
                      onClick={() => setSelectedSymbol(s.symbol)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                    >
                      <td className="px-3 py-2 font-mono font-semibold text-sky-600 dark:text-sky-400">
                        <div className="flex items-center gap-2">
                          <CompanyLogo code={s.code} symbol={s.symbol} logoid={s.logoid} size="xs" />
                          <span>{s.symbol}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2 truncate max-w-[180px]">{s.name}</td>
                      <td className="px-3 py-2 text-end font-mono tabular-nums">
                        {formatRegionalPrice(s.close, s.currency, currency, usdEgp)}
                      </td>
                      <td
                        className={`px-3 py-2 text-end font-mono tabular-nums ${
                          s.changePercent >= 0 ? 'text-emerald-500' : 'text-rose-500'
                        }`}
                      >
                        {formatSignedPct(s.changePercent)}
                      </td>
                      <td
                        className={`px-3 py-2 text-end font-mono tabular-nums ${
                          s.change5dPercent >= 0 ? 'text-emerald-500' : 'text-rose-500'
                        }`}
                      >
                        {formatSignedPct(s.change5dPercent)}
                      </td>
                      <td className="px-3 py-2 text-end font-mono tabular-nums">
                        {formatRegionalCompact(s.dollarVolume, s.currency, currency, usdEgp)}
                      </td>
                      <td className="px-3 py-2 text-end">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleRemoveSymbol(s.symbol);
                          }}
                          className="text-rose-500 hover:underline font-mono"
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <ChartFrame
            title="Watchlist 1D vs 5D Return Comparison"
            footer={{
              dataSource: 'EGX_latest Archive',
              lastUpdated: overview?.asOfDate ?? '2026-12-02',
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
