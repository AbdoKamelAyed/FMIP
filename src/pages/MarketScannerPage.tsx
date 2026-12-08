import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookmarkPlus } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { useFirebase } from '../contexts/FirebaseContext.tsx';
import { filterStocksByScanner } from '../engines/marketScanner.ts';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import {
  formatRegionalCompact,
  formatRegionalPrice,
  formatSignedPct,
} from '../utils/formatters.ts';
import type { ScannerRuleSet } from '../shared/types.ts';

export const MarketScannerPage: React.FC = () => {
  const navigate = useNavigate();
  const { stocks, overview, liveTicks, marketRegion, currency, setSelectedSymbol } = useAppStore();
  const { savedScans, saveScannerPreset } = useFirebase();
  const usdEgp = liveTicks?.fx?.usdEgp ?? overview?.usdEgpRate ?? 54.07;
  const regionProfile = INTERNATIONAL_MARKETS[marketRegion] ?? INTERNATIONAL_MARKETS.EGX;

  const [presetName, setPresetName] = useState('');
  const [rules, setRules] = useState<ScannerRuleSet>({
    universe: 'ALL',
    sector: 'ALL',
    minChangePct: -100,
    maxPe: 0,
    minRelVol: 1.5,
    aboveEma50: false,
    aboveEma200: false,
    minYieldPct: 0,
    searchQuery: '',
  });

  useEffect(() => {
    setRules((prev) => ({ ...prev, universe: 'ALL', sector: 'ALL', minRelVol: marketRegion === 'EGX' ? 1.5 : 0 }));
  }, [marketRegion]);

  const liveStocks = useMemo(() => {
    const eq = liveTicks?.equities ?? {};
    return stocks.map((s) => {
      const tk = eq[s.symbol];
      return tk ? { ...s, close: tk.close, changePercent: tk.changePercent, volume: tk.volume } : s;
    });
  }, [stocks, liveTicks]);

  const sectors = useMemo(
    () => ['ALL', ...Array.from(new Set(liveStocks.map((s) => s.sector))).sort()],
    [liveStocks],
  );

  const matches = useMemo(() => filterStocksByScanner(liveStocks, rules), [liveStocks, rules]);

  const handleSavePreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim()) return;
    await saveScannerPreset({
      id: `scan_${Date.now()}`,
      name: presetName.trim(),
      universe: rules.universe,
      sector: rules.sector,
      minChangePct: rules.minChangePct,
      maxPe: rules.maxPe,
      minRelVol: rules.minRelVol,
      aboveEma50: rules.aboveEma50,
      aboveEma200: rules.aboveEma200,
      minYieldPct: rules.minYieldPct,
    });
    setPresetName('');
  };

  return (
    <div className="space-y-6">
      <div className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Multi-Condition Quantitative Market Scanner</h2>
          <span className="text-xs font-mono text-sky-600 dark:text-sky-400">
            {matches.length} / {stocks.length} Matches
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-500">Index Universe</span>
            <select
              value={rules.universe}
              onChange={(e) =>
                setRules({ ...rules, universe: e.target.value as ScannerRuleSet['universe'] })
              }
              className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
            >
              <option value="ALL">All {marketRegion}</option>
              {marketRegion === 'EGX' && (
                <>
                  <option value="EGX30">EGX30</option>
                  <option value="EGX70">EGX70</option>
                  <option value="SHARIAH">EGX33 Shariah</option>
                </>
              )}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-slate-500">Sector</span>
            <select
              value={rules.sector}
              onChange={(e) => setRules({ ...rules, sector: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
            >
              {sectors.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-slate-500">Min 1D Change %</span>
            <input
              type="number"
              step="0.5"
              value={rules.minChangePct}
              onChange={(e) => setRules({ ...rules, minChangePct: Number(e.target.value) })}
              className="w-full px-2.5 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
            />
          </label>

          <label className="space-y-1">
            <span className="text-slate-500">Min Relative Volume (x)</span>
            <input
              type="number"
              step="0.25"
              min="0"
              value={rules.minRelVol}
              onChange={(e) => setRules({ ...rules, minRelVol: Number(e.target.value) })}
              className="w-full px-2.5 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
            />
          </label>

          <label className="space-y-1">
            <span className="text-slate-500">Max P/E (0 = ignore)</span>
            <input
              type="number"
              min="0"
              value={rules.maxPe}
              onChange={(e) => setRules({ ...rules, maxPe: Number(e.target.value) })}
              className="w-full px-2.5 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
            />
          </label>

          <label className="space-y-1">
            <span className="text-slate-500">Min Dividend Yield %</span>
            <input
              type="number"
              step="0.5"
              min="0"
              value={rules.minYieldPct}
              onChange={(e) => setRules({ ...rules, minYieldPct: Number(e.target.value) })}
              className="w-full px-2.5 py-1.5 font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
            />
          </label>

          <label className="flex items-center gap-2 pt-5 cursor-pointer">
            <input
              type="checkbox"
              checked={rules.aboveEma50}
              onChange={(e) => setRules({ ...rules, aboveEma50: e.target.checked })}
            />
            <span>Price &gt; EMA 50</span>
          </label>

          <label className="flex items-center gap-2 pt-5 cursor-pointer">
            <input
              type="checkbox"
              checked={rules.aboveEma200}
              onChange={(e) => setRules({ ...rules, aboveEma200: e.target.checked })}
            />
            <span>Price &gt; EMA 200</span>
          </label>
        </div>

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-400">Saved Presets:</span>
            {savedScans.length === 0 && <span className="text-slate-500">None saved yet</span>}
            {savedScans.map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => setRules(sc)}
                className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:border-sky-500"
              >
                {sc.name}
              </button>
            ))}
          </div>

          <form onSubmit={handleSavePreset} className="flex items-center gap-2">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Preset name..."
              className="px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-sky-600 text-white rounded hover:bg-sky-700"
            >
              <BookmarkPlus className="w-3.5 h-3.5" /> Save Scan
            </button>
          </form>
        </div>
      </div>

      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg overflow-hidden">
        <div className="overflow-x-auto max-h-[520px]">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400">
              <tr>
                <th className="text-start px-3 py-2 font-medium">Symbol</th>
                <th className="text-start px-3 py-2 font-medium">Company</th>
                <th className="text-start px-3 py-2 font-medium">Sector</th>
                <th className="text-end px-3 py-2 font-medium">
                  Close ({marketRegion === 'EGX' ? currency : regionProfile.currencyCode})
                </th>
                <th className="text-end px-3 py-2 font-medium">1D %</th>
                <th className="text-end px-3 py-2 font-medium">5D %</th>
                <th className="text-end px-3 py-2 font-medium">P/E</th>
                <th className="text-end px-3 py-2 font-medium">Div Yield %</th>
                <th className="text-end px-3 py-2 font-medium">Rel Vol</th>
                <th className="text-end px-3 py-2 font-medium">Turnover</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {matches.map((s) => (
                <tr
                  key={s.symbol}
                  onClick={() => {
                    setSelectedSymbol(s.symbol);
                    navigate('/stocks');
                  }}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <td className="px-3 py-2 font-mono font-semibold text-sky-600 dark:text-sky-400">
                    <div className="flex items-center gap-2">
                      <CompanyLogo code={s.code} symbol={s.symbol} logoid={s.logoid} size="xs" />
                      <span>{s.symbol}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 truncate max-w-[180px]">{s.name}</td>
                  <td className="px-3 py-2 text-slate-500 truncate max-w-[150px]">{s.sector}</td>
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
                    {s.peRatio !== null ? `${s.peRatio.toFixed(2)}x` : '—'}
                  </td>
                  <td className="px-3 py-2 text-end font-mono tabular-nums text-emerald-500">
                    {s.dividendYield !== null ? `${s.dividendYield.toFixed(2)}%` : '—'}
                  </td>
                  <td className="px-3 py-2 text-end font-mono tabular-nums">
                    {s.relVolume?.toFixed(2) ?? '—'}x
                  </td>
                  <td className="px-3 py-2 text-end font-mono tabular-nums">
                    {formatRegionalCompact(s.dollarVolume, s.currency, currency, usdEgp)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
