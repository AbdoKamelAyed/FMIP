import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { useFirebase } from '../contexts/FirebaseContext.tsx';
import { analyzePortfolioAndRisk } from '../engines/portfolioRisk.ts';
import { computeLogReturns } from '../engines/statisticalAnalysis.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import { StockSearchBar } from '../components/common/StockSearchBar.tsx';
import { formatPrice, formatSignedPct } from '../utils/formatters.ts';
import { normalizeDisplayCurrency } from '../utils/currencyConverter.ts';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';
import { apiFetchJson } from '../utils/apiClient.ts';
import { DataOriginNotice, DirectionalValue } from '../components/common/WorkstationPrimitives.tsx';
import type { NormalizedBar } from '../shared/types.ts';

export const PortfolioPage: React.FC = () => {
  const { stocks, overview, liveTicks, marketRegion, selectedSymbol, currency } = useAppStore();
  const { portfolios, transactions, addTransaction, deleteTransaction, savePortfolio, user } =
    useFirebase();
  const usdEgp = liveTicks?.fx?.usdEgp ?? overview?.usdEgpRate ?? 53.96;
  const regionProfile = INTERNATIONAL_MARKETS[marketRegion] ?? INTERNATIONAL_MARKETS.EGX;
  const benchSym = regionProfile.mainIndexSymbol;

  const [activePfId, setActivePfId] = useState(portfolios[0]?.id ?? 'egx-research-model');
  const [egxBars, setEgxBars] = useState<NormalizedBar[]>([]);
  const [barsBySymbol, setBarsBySymbol] = useState<Record<string, NormalizedBar[]>>({});

  const [newPfName, setNewPfName] = useState('');
  const [txSym, setTxSym] = useState(selectedSymbol || 'COMI.EGX');
  const [txSide, setTxSide] = useState<'BUY' | 'SELL' | 'DIVIDEND'>('BUY');
  const [txQty, setTxQty] = useState('100');
  const [txPrice, setTxPrice] = useState('100');
  const [txDate, setTxDate] = useState('2026-12-03');
  const [txNotes, setTxNotes] = useState('');

  useEffect(() => {
    if (selectedSymbol) setTxSym(selectedSymbol);
  }, [selectedSymbol, marketRegion]);

  const activePf = portfolios.find((p) => p.id === activePfId) ?? portfolios[0];
  const pfTxs = useMemo(
    () => transactions.filter((t) => t.portfolioId === activePf?.id),
    [transactions, activePf],
  );
  const stockMap = useMemo(() => new Map(stocks.map((s) => [s.symbol, s])), [stocks]);

  const heldSymbolsKey = useMemo(
    () => Array.from(new Set(pfTxs.map((t) => t.symbol))).sort().join(','),
    [pfTxs],
  );

  useEffect(() => {
    let active = true;
    apiFetchJson<{ bars?: NormalizedBar[] }>(
      `/api/market/bars?symbol=${encodeURIComponent(benchSym)}&timeframe=1d&limit=260`,
    )
      .then((e) => {
        if (active) setEgxBars(e.bars ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [benchSym]);

  useEffect(() => {
    const syms = heldSymbolsKey ? heldSymbolsKey.split(',').filter(Boolean) : [];
    if (syms.length === 0) return;
    let active = true;
    Promise.all(
      syms.slice(0, 12).map((sym) =>
        apiFetchJson<{ bars?: NormalizedBar[] }>(
          `/api/market/bars?symbol=${encodeURIComponent(sym)}&timeframe=1d&limit=260`,
        )
          .then((j) => [sym, Array.isArray(j.bars) ? j.bars : []] as const)
          .catch(() => [sym, [] as NormalizedBar[]] as const),
      ),
    ).then((entries) => {
      if (!active) return;
      const next: Record<string, NormalizedBar[]> = {};
      for (const [sym, b] of entries) {
        if (b.length > 0) next[sym] = b;
      }
      setBarsBySymbol(next);
    });
    return () => {
      active = false;
    };
  }, [heldSymbolsKey]);

  const analytics = useMemo(() => {
    const benchRets = computeLogReturns(egxBars.map((b) => b.close));
    const customMap = new Map<string, number[]>();
    for (const [sym, bars] of Object.entries(barsBySymbol)) {
      customMap.set(sym, computeLogReturns(bars.map((b) => b.close)));
    }
    return analyzePortfolioAndRisk(
      pfTxs,
      stockMap,
      activePf?.cashBalance ?? 0,
      benchRets,
      20,
      customMap,
    );
  }, [pfTxs, stockMap, activePf, egxBars, barsBySymbol]);

  const allocOpt = useMemo(
    () => ({
      tooltip: { trigger: 'item' as const },
      series: [
        {
          type: 'pie' as const,
          radius: ['42%', '72%'],
          data: [
            ...analytics.sectorExposure.map((s) => ({ name: s.sector, value: Math.round(s.value) })),
            { name: 'Cash Balance', value: Math.round(analytics.cashBalance), itemStyle: { color: '#64748B' } },
          ],
        },
      ],
    }),
    [analytics],
  );

  const handleCreatePf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPfName.trim()) return;
    const id = `pf_${Date.now()}`;
    await savePortfolio({
      id,
      name: newPfName.trim(),
      baseCurrency: currency,
      cashBalance: 100000,
      benchmarkSymbol: regionProfile.mainIndexSymbol,
    });
    setActivePfId(id);
    setNewPfName('');
  };

  const handleAddTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePf) return;
    const q = Number(txQty);
    const p = Number(txPrice);
    if (!Number.isFinite(q) || q <= 0 || !Number.isFinite(p) || p < 0) return;
    await addTransaction({
      portfolioId: activePf.id,
      symbol: txSym,
      side: txSide,
      quantity: q,
      price: p,
      fees: 0,
      currency: normalizeDisplayCurrency(stockMap.get(txSym)?.currency, currency),
      executedAt: txDate,
      notes: txNotes || `${txSide} ${txSym}`,
    });
    setTxNotes('');
  };

  return (
    <div className="space-y-4">
      <DataOriginNotice
        mode="USER_LEDGER"
        titleEn="User Portfolio Ledger & Research Model"
        titleAr="سجل المحفظة اليدوي والمحفظة البحثية"
        detailEn="Holdings, cost basis, and P&L metrics reflect recorded ledger transactions and live/delayed market quotes; no live brokerage custody account is connected."
        detailAr="يتم احتساب المراكز وتكلفة الحيازة والأرباح من المعاملات المسجلة وأسعار السوق؛ لا يوجد ربط مباشر بحساب تداول أو أمين حفظ."
      />

      {/* Portfolio Selector & Create */}
      <div className="p-4 fmip-panel flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {portfolios.map((pf) => (
            <button
              key={pf.id}
              type="button"
              onClick={() => setActivePfId(pf.id)}
              className={`px-3 py-1.5 rounded text-xs font-medium border ${
                activePf?.id === pf.id
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              {pf.name}
            </button>
          ))}
          <span className="text-[11px] font-mono text-slate-400">
            {user ? 'Firestore Sync Active' : 'Local Ledger'}
          </span>
        </div>

        <form onSubmit={handleCreatePf} className="flex items-center gap-2">
          <input
            type="text"
            value={newPfName}
            onChange={(e) => setNewPfName(e.target.value)}
            placeholder="New portfolio name..."
            className="px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-sky-600 text-white rounded"
          >
            <Plus className="w-3.5 h-3.5" /> Portfolio
          </button>
        </form>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="p-4 fmip-panel">
          <div className="text-[11px] font-mono uppercase text-slate-400">Total Portfolio Value</div>
          <div className="mt-1 text-xl font-mono font-semibold tabular-nums">
            {formatPrice(analytics.totalPortfolioValue, currency, usdEgp)} {currency}
          </div>
          <div className="text-[11px] font-mono text-slate-400 mt-1">
            Equities: {formatPrice(analytics.totalEquityValue, currency, usdEgp)} · Cash:{' '}
            {formatPrice(analytics.cashBalance, currency, usdEgp)}
          </div>
        </div>

        <div className="p-4 fmip-panel">
          <div className="text-[11px] font-mono uppercase text-slate-400">Unrealized P&amp;L</div>
          <div className="mt-1 text-xl font-mono font-semibold">
            <DirectionalValue
              value={analytics.totalUnrealizedPnl}
              formatted={`${formatPrice(analytics.totalUnrealizedPnl, currency, usdEgp)} ${currency}`}
            />
          </div>
          <div className="text-[11px] font-mono text-slate-400 mt-1">
            Cost Basis: {formatPrice(analytics.totalCostBasis, currency, usdEgp)}
          </div>
        </div>

        <div className="p-4 fmip-panel">
          <div className="text-[11px] font-mono uppercase text-slate-400">Realized P&amp;L &amp; Dividends</div>
          <div className="mt-1 text-xl font-mono font-semibold tabular-nums text-sky-500">
            {formatPrice(
              analytics.totalRealizedPnl + analytics.totalDividends,
              currency,
              usdEgp,
            )}{' '}
            {currency}
          </div>
          <div className="text-[11px] font-mono text-slate-400 mt-1">
            Dividends: {formatPrice(analytics.totalDividends, currency, usdEgp)}
          </div>
        </div>

        <div className="p-4 fmip-panel">
          <div className="text-[11px] font-mono uppercase text-slate-400">Portfolio Beta / Sharpe</div>
          <div className="mt-1 text-xl font-mono font-semibold tabular-nums">
            {analytics.portfolioBeta.toFixed(2)} / {analytics.sharpeRatio.toFixed(2)}
          </div>
          <div className="text-[11px] font-mono text-slate-400 mt-1">
            Benchmark: {activePf?.benchmarkSymbol ?? 'EGX30.INDX'}
          </div>
        </div>
      </div>

      {/* Holdings & Allocation */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold">Current Holdings &amp; Position Weights</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="text-start px-3 py-2 font-medium">Symbol</th>
                  <th className="text-end px-3 py-2 font-medium">Qty</th>
                  <th className="text-end px-3 py-2 font-medium">Avg Cost</th>
                  <th className="text-end px-3 py-2 font-medium">Last</th>
                  <th className="text-end px-3 py-2 font-medium">Value ({currency})</th>
                  <th className="text-end px-3 py-2 font-medium">Unrealized %</th>
                  <th className="text-end px-3 py-2 font-medium">Weight</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {analytics.holdings.map((h) => (
                  <tr key={h.symbol}>
                    <td className="px-3 py-2 font-mono font-semibold text-sky-600 dark:text-sky-400">
                      <div className="flex items-center gap-2">
                        <CompanyLogo
                          code={h.symbol.replace(/\.(EGX|US|SR|DFM|ADX|SS|SZ|HK|NS|BO)$/, '')}
                          symbol={h.symbol}
                          logoid={stockMap.get(h.symbol)?.logoid}
                          size="xs"
                        />
                        <span>{h.symbol}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums">
                      {h.quantity.toLocaleString()}
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums">
                      {formatPrice(h.avgCost, currency, usdEgp)}
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums">
                      {formatPrice(h.currentPrice, currency, usdEgp)}
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums">
                      {formatPrice(h.marketValue, currency, usdEgp)}
                    </td>
                    <td className="px-3 py-2 text-end">
                      <DirectionalValue value={h.unrealizedPnlPct} formatted={formatSignedPct(h.unrealizedPnlPct)} />
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums">
                      {h.weightPct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <ChartFrame
          title="Sector & Cash Allocation"
          footer={{
            dataSource: 'FMIP Portfolio Accounting Engine',
            lastUpdated: overview?.asOfDate ?? '2026-12-02',
            timeframe: 'Spot',
            currency,
            units: 'Market Value',
            dataStatus: 'CALCULATED',
          }}
        >
          <EChartBox option={allocOpt} height={280} />
        </ChartFrame>
      </div>

      {/* Add Transaction & Ledger */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg p-4 space-y-4">
        <h3 className="text-sm font-semibold">Record Transaction (BUY / SELL / DIVIDEND)</h3>
        <form onSubmit={handleAddTx} className="grid grid-cols-1 sm:grid-cols-7 gap-2 text-xs">
          <div className="sm:col-span-2">
            <StockSearchBar
              mode="selector"
              value={txSym}
              onSelect={(sym) => {
                setTxSym(sym);
                const snap = stockMap.get(sym);
                if (snap) setTxPrice(String(snap.close));
              }}
              includeBenchmarks={false}
              className="w-full"
            />
          </div>
          <select
            value={txSide}
            onChange={(e) => setTxSide(e.target.value as 'BUY' | 'SELL' | 'DIVIDEND')}
            className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] font-mono"
          >
            <option value="BUY">BUY</option>
            <option value="SELL">SELL</option>
            <option value="DIVIDEND">DIVIDEND</option>
          </select>
          <input
            type="number"
            min="1"
            step="any"
            value={txQty}
            onChange={(e) => setTxQty(e.target.value)}
            placeholder="Quantity"
            className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] font-mono"
          />
          <input
            type="number"
            min="0"
            step="any"
            value={txPrice}
            onChange={(e) => setTxPrice(e.target.value)}
            placeholder={`Price (${stockMap.get(txSym)?.currency ?? currency})`}
            className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] font-mono"
          />
          <input
            type="date"
            value={txDate}
            onChange={(e) => setTxDate(e.target.value)}
            className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] font-mono"
          />
          <button
            type="submit"
            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded"
          >
            Add Entry
          </button>
        </form>

        <div className="overflow-x-auto max-h-[260px]">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500">
              <tr>
                <th className="text-start px-3 py-2">Date</th>
                <th className="text-start px-3 py-2">Side</th>
                <th className="text-start px-3 py-2">Symbol</th>
                <th className="text-end px-3 py-2">Qty</th>
                <th className="text-end px-3 py-2">Price ({currency})</th>
                <th className="text-end px-3 py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {pfTxs.map((tx) => (
                <tr key={tx.id}>
                  <td className="px-3 py-2 font-mono">{tx.executedAt}</td>
                  <td className="px-3 py-2 font-mono">{tx.side}</td>
                  <td className="px-3 py-2 font-mono font-semibold text-sky-500">
                    <div className="flex items-center gap-2">
                      <CompanyLogo
                        code={tx.symbol.replace(/\.EGX$/, '')}
                        symbol={tx.symbol}
                        logoid={stockMap.get(tx.symbol)?.logoid}
                        size="xs"
                      />
                      <span>{tx.symbol}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-end font-mono tabular-nums">{tx.quantity}</td>
                  <td className="px-3 py-2 text-end font-mono tabular-nums">{tx.price.toFixed(2)}</td>
                  <td className="px-3 py-2 text-end">
                    <button
                      type="button"
                      onClick={() => void deleteTransaction(tx.portfolioId, tx.id)}
                      className="text-rose-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5 inline" />
                    </button>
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
