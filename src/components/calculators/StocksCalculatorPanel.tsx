import React, { useMemo, useState } from 'react';
import { BarChart3, Scale, TrendingUp } from 'lucide-react';
import {
  calculateStockDca,
  calculateStockIntrinsicValuation,
  calculateStockPosition,
} from '../../engines/calculatorEngine.ts';
import { ChartFrame } from '../common/ChartFrame.tsx';
import { EChartBox } from '../charts/EChartBox.tsx';
import { useAppStore } from '../../store/useAppStore.ts';
import { formatRegionalPrice } from '../../utils/formatters.ts';
import type { LanguageCode, StockSnapshot } from '../../shared/types.ts';

interface StocksCalculatorPanelProps {
  language: LanguageCode;
  stocks: StockSnapshot[];
  selectedSymbol: string;
}

type StockSubTab = 'POSITION' | 'DCA' | 'VALUATION';

export const StocksCalculatorPanel: React.FC<StocksCalculatorPanelProps> = ({
  language,
  stocks,
  selectedSymbol,
}) => {
  const isAr = language === 'ar';
  const appCurrency = useAppStore((s) => s.currency);
  const usdEgp = useAppStore((s) => s.liveTicks?.fx?.usdEgp ?? s.overview?.usdEgpRate ?? 54.07);
  const [subTab, setSubTab] = useState<StockSubTab>('POSITION');
  const [pickedSymbol, setPickedSymbol] = useState<string>(selectedSymbol || stocks[0]?.symbol || 'COMI.EGX');

  const activeStock = useMemo(
    () => stocks.find((s) => s.symbol === pickedSymbol) ?? stocks[0] ?? null,
    [stocks, pickedSymbol],
  );
  const stockCurrency = activeStock?.currency ?? 'EGP';

  // Position Sizing inputs
  const [accountCapital, setAccountCapital] = useState<number>(250000);
  const [riskPct, setRiskPct] = useState<number>(2.0);
  const [entryPrice, setEntryPrice] = useState<number>(() => activeStock?.close ?? 125);
  const [stopLossPrice, setStopLossPrice] = useState<number>(() =>
    Number(((activeStock?.close ?? 125) * 0.93).toFixed(2)),
  );
  const [targetPrice, setTargetPrice] = useState<number>(() =>
    Number(((activeStock?.close ?? 125) * 1.18).toFixed(2)),
  );
  const [feeRoundTripPct, setFeeRoundTripPct] = useState<number>(0.38);

  // DCA / DRIP inputs
  const [dcaInitial, setDcaInitial] = useState<number>(50000);
  const [dcaMonthly, setDcaMonthly] = useState<number>(3000);
  const [dcaGrowthPct, setDcaGrowthPct] = useState<number>(12.0);
  const [dcaYieldPct, setDcaYieldPct] = useState<number>(() => activeStock?.dividendYield ?? 4.5);
  const [reinvestDividends, setReinvestDividends] = useState<boolean>(true);
  const [dcaYears, setDcaYears] = useState<number>(7);

  // Intrinsic Valuation inputs
  const [valPrice, setValPrice] = useState<number>(() => activeStock?.close ?? 125);
  const [valEps, setValEps] = useState<number>(() => {
    if (activeStock?.eps && activeStock.eps > 0) return Number(activeStock.eps.toFixed(2));
    const px = activeStock?.close ?? 125;
    const pe = activeStock?.peRatio && activeStock.peRatio > 0 ? activeStock.peRatio : 8.5;
    return Number((px / pe).toFixed(2));
  });
  const [valBvps, setValBvps] = useState<number>(() => {
    const px = activeStock?.close ?? 125;
    return Number((px / 1.8).toFixed(2));
  });
  const [valDps, setValDps] = useState<number>(() => {
    const px = activeStock?.close ?? 125;
    const y = activeStock?.dividendYield ?? 4.5;
    return Number(((px * y) / 100).toFixed(2));
  });
  const [valKePct, setValKePct] = useState<number>(16.0);
  const [valGrowthPct, setValGrowthPct] = useState<number>(8.0);

  const handleSelectStock = (sym: string) => {
    setPickedSymbol(sym);
    const st = stocks.find((s) => s.symbol === sym);
    if (!st || st.close <= 0) return;
    setEntryPrice(Number(st.close.toFixed(2)));
    setStopLossPrice(Number((st.close * 0.93).toFixed(2)));
    setTargetPrice(Number((st.close * 1.18).toFixed(2)));
    setDcaYieldPct(Number((st.dividendYield ?? 3.5).toFixed(2)));
    setValPrice(Number(st.close.toFixed(2)));
    const pe = st.peRatio && st.peRatio > 0 ? st.peRatio : 10;
    setValEps(st.eps && st.eps > 0 ? Number(st.eps.toFixed(2)) : Number((st.close / pe).toFixed(2)));
    setValBvps(Number((st.close / 1.8).toFixed(2)));
    setValDps(Number(((st.close * (st.dividendYield ?? 3.5)) / 100).toFixed(2)));
  };

  const pos = useMemo(
    () =>
      calculateStockPosition({
        accountCapital,
        riskPct,
        entryPrice,
        stopLossPrice,
        targetPrice,
        feeRoundTripPct,
      }),
    [accountCapital, riskPct, entryPrice, stopLossPrice, targetPrice, feeRoundTripPct],
  );

  const dca = useMemo(
    () =>
      calculateStockDca({
        initialInvestment: dcaInitial,
        monthlyContribution: dcaMonthly,
        annualPriceGrowthPct: dcaGrowthPct,
        annualDividendYieldPct: dcaYieldPct,
        reinvestDividends,
        years: dcaYears,
      }),
    [dcaInitial, dcaMonthly, dcaGrowthPct, dcaYieldPct, reinvestDividends, dcaYears],
  );

  const valuation = useMemo(
    () =>
      calculateStockIntrinsicValuation({
        currentPrice: valPrice,
        eps: valEps,
        bookValuePerShare: valBvps,
        annualDividendPerShare: valDps,
        requiredReturnPct: valKePct,
        dividendGrowthPct: valGrowthPct,
      }),
    [valPrice, valEps, valBvps, valDps, valKePct, valGrowthPct],
  );

  const positionChartOpt = useMemo(
    () => ({
      tooltip: { trigger: 'axis' as const },
      grid: { left: 64, right: 20, top: 24, bottom: 28 },
      xAxis: {
        type: 'category' as const,
        data: pos.scenarios.map((s) => `${s.label} (${s.price})`),
        axisLabel: { color: '#94A3B8', fontSize: 10 },
      },
      yAxis: {
        type: 'value' as const,
        axisLabel: {
          color: '#94A3B8',
          fontSize: 10,
          formatter: (v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(1)}K` : `${v}`),
        },
        splitLine: { lineStyle: { color: 'rgba(51, 65, 85, 0.25)' } },
      },
      series: [
        {
          name: isAr ? 'صافي الربح / الخسارة' : 'Net P&L',
          type: 'bar' as const,
          data: pos.scenarios.map((s) => ({
            value: s.netPnl,
            itemStyle: { color: s.netPnl >= 0 ? '#10B981' : '#EF4444' },
          })),
        },
      ],
    }),
    [pos, isAr],
  );

  const dcaChartOpt = useMemo(
    () => ({
      tooltip: { trigger: 'axis' as const },
      legend: {
        top: 0,
        textStyle: { color: '#94A3B8', fontSize: 11 },
        data: [
          isAr ? 'قيمة المحفظة' : 'Portfolio Value',
          isAr ? 'رأس المال المدفوع' : 'Total Contributed',
          isAr ? 'تراكمي التوزيعات' : 'Cumulative Dividends',
        ],
      },
      grid: { left: 64, right: 20, top: 34, bottom: 28 },
      xAxis: {
        type: 'category' as const,
        data: dca.schedule.map((p) => `${isAr ? 'سنة' : 'Yr'} ${p.year}`),
        axisLabel: { color: '#94A3B8', fontSize: 10 },
      },
      yAxis: {
        type: 'value' as const,
        axisLabel: {
          color: '#94A3B8',
          fontSize: 10,
          formatter: (v: number) =>
            v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : v >= 1000 ? `${(v / 1000).toFixed(0)}K` : `${v}`,
        },
        splitLine: { lineStyle: { color: 'rgba(51, 65, 85, 0.25)' } },
      },
      series: [
        {
          name: isAr ? 'قيمة المحفظة' : 'Portfolio Value',
          type: 'line' as const,
          smooth: true,
          areaStyle: { opacity: 0.14 },
          data: dca.schedule.map((p) => p.portfolioValue),
          itemStyle: { color: '#0EA5E9' },
        },
        {
          name: isAr ? 'رأس المال المدفوع' : 'Total Contributed',
          type: 'line' as const,
          smooth: true,
          data: dca.schedule.map((p) => p.contributed),
          itemStyle: { color: '#64748B' },
          lineStyle: { type: 'dashed' as const },
        },
        {
          name: isAr ? 'تراكمي التوزيعات' : 'Cumulative Dividends',
          type: 'bar' as const,
          data: dca.schedule.map((p) => p.cumulativeDividends),
          itemStyle: { color: '#10B981', opacity: 0.65 },
        },
      ],
    }),
    [dca, isAr],
  );

  const fmt = (v: number) =>
    v.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  return (
    <div className="space-y-6">
      {/* Live Ticker Sync + Sub-Module Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="font-semibold text-slate-700 dark:text-slate-200">
            {isAr ? 'مزامنة سهم حي:' : 'Sync Live Stock:'}
          </label>
          <select
            aria-label="Sync live stock ticker"
            value={activeStock?.symbol ?? pickedSymbol}
            onChange={(e) => handleSelectStock(e.target.value)}
            className="px-3 py-1.5 font-mono text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] max-w-[260px]"
          >
            {stocks.slice(0, 120).map((s) => (
              <option key={s.symbol} value={s.symbol}>
                {s.symbol} · {formatRegionalPrice(s.close, s.currency, appCurrency, usdEgp)} ({s.name.slice(0, 22)})
              </option>
            ))}
          </select>
          {stockCurrency !== appCurrency && activeStock && (
            <span className="px-2 py-1 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400 font-mono text-[11px]">
              {activeStock.close.toFixed(2)} {stockCurrency} ≈ {formatRegionalPrice(activeStock.close, stockCurrency, appCurrency, usdEgp)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-xs">
          {(
            [
              ['POSITION', isAr ? 'حجم الصفقة والمخاطرة' : 'Position Sizing', BarChart3],
              ['DCA', isAr ? 'التراكم والتوزيعات' : 'DCA & DRIP', TrendingUp],
              ['VALUATION', isAr ? 'التقييم العادل' : 'Intrinsic Value', Scale],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                subTab === id
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Sub-tab 1: Position Sizing & Risk/Reward */}
      {subTab === 'POSITION' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-4 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2.5">
              {isAr ? 'مدخلات إدارة المخاطر وحجم المركز' : 'Position Sizing & Fee Parameters'}
            </h3>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? `رأس مال المحفظة (${stockCurrency})` : `Account Capital (${stockCurrency})`}
                </span>
                <input
                  type="number"
                  min={0}
                  value={accountCapital}
                  onChange={(e) => setAccountCapital(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'نسبة المخاطرة %' : 'Risk Per Trade %'}
                </span>
                <input
                  type="number"
                  step="0.25"
                  min={0.1}
                  max={25}
                  value={riskPct}
                  onChange={(e) => setRiskPct(Math.max(0.1, Number(e.target.value)))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'سعر الدخول' : 'Entry Price'}
                </span>
                <input
                  type="number"
                  step="0.01"
                  min={0.01}
                  value={entryPrice}
                  onChange={(e) => setEntryPrice(Math.max(0.01, Number(e.target.value)))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'وقف الخسارة' : 'Stop Loss'}
                </span>
                <input
                  type="number"
                  step="0.01"
                  min={0.01}
                  value={stopLossPrice}
                  onChange={(e) => setStopLossPrice(Math.max(0.01, Number(e.target.value)))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'السعر المستهدف' : 'Target Price'}
                </span>
                <input
                  type="number"
                  step="0.01"
                  min={0.01}
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(Math.max(0.01, Number(e.target.value)))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'العمولة والدمغة (بيع+شراء)%' : 'Round-Trip Fee %'}
                </span>
                <input
                  type="number"
                  step="0.05"
                  min={0}
                  max={5}
                  value={feeRoundTripPct}
                  onChange={(e) => setFeeRoundTripPct(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">{isAr ? 'سعر التعادل بعد العمولات:' : 'Fee Breakeven Price:'}</span>
                <span className="font-mono font-semibold tabular-nums">{pos.breakevenPrice.toFixed(3)} {stockCurrency}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{isAr ? 'أقصى مخاطرة نقدية:' : 'Max Risk Budget:'}</span>
                <span className="font-mono font-semibold text-rose-500 tabular-nums">-{fmt(pos.riskBudget)} {stockCurrency}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{isAr ? 'إجمالي العمولات المتوقعة:' : 'Estimated Fees:'}</span>
                <span className="font-mono tabular-nums">{fmt(pos.entryFees + pos.exitFeesAtTarget)} {stockCurrency}</span>
              </div>
            </div>
          </div>

          <div className="xl:col-span-8 space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isAr ? 'الكمية الموصى بها' : 'Recommended Shares'}
                </div>
                <div className="text-lg font-mono font-bold mt-1 text-sky-600 dark:text-sky-400 tabular-nums whitespace-nowrap">
                  {pos.recommendedShares.toLocaleString('en-US')}
                </div>
                <div className="text-[11px] text-slate-400 font-mono mt-0.5 tabular-nums">
                  {isAr ? 'تخصيص' : 'Alloc'} {pos.capitalAllocationPct.toFixed(1)}%
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isAr ? 'قيمة المركز الإجمالية' : 'Position Value'}
                </div>
                <div className="text-lg font-mono font-bold mt-1 tabular-nums whitespace-nowrap">
                  {fmt(pos.grossPositionCost)} <span className="text-xs font-medium text-slate-400">{stockCurrency}</span>
                </div>
                <div className="text-[11px] text-slate-400 font-mono mt-0.5 tabular-nums">
                  Risk/sh {pos.riskPerShare.toFixed(2)}
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isAr ? 'صافي الربح عند الهدف' : 'Net Profit at Target'}
                </div>
                <div className="text-lg font-mono font-bold mt-1 text-emerald-500 tabular-nums whitespace-nowrap">
                  +{fmt(pos.netProfitAtTarget)} <span className="text-xs font-medium text-slate-400">{stockCurrency}</span>
                </div>
                <div className="text-[11px] text-emerald-500 font-mono mt-0.5 tabular-nums">
                  +{pos.returnOnCapitalPct.toFixed(1)}% ROI
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isAr ? 'نسبة العائد للمخاطرة' : 'Net Reward : Risk'}
                </div>
                <div
                  className={`text-lg font-mono font-bold mt-1 tabular-nums whitespace-nowrap ${
                    pos.rewardToRiskRatio >= 2 ? 'text-emerald-500' : pos.rewardToRiskRatio >= 1 ? 'text-amber-500' : 'text-rose-500'
                  }`}
                >
                  {pos.rewardToRiskRatio.toFixed(2)} : 1
                </div>
                <div className="text-[11px] text-rose-500 font-mono mt-0.5 tabular-nums">
                  Stop -{fmt(pos.netLossAtStop)}
                </div>
              </div>
            </div>

            <ChartFrame
              title={isAr ? 'سلم سيناريوهات الربح والخسارة الصافية' : 'Price Sensitivity & Net P&L Ladder'}
              subtitle={isAr ? 'صافي العائد بعد خصم عمولات التنفيذ' : 'Net P&L across +/-25% price scenarios after round-trip fees'}
              footer={{
                dataSource: activeStock?.symbol ?? 'Equity Sizing',
                lastUpdated: new Date().toISOString().slice(0, 10),
                timeframe: 'Spot',
                currency: stockCurrency,
                units: stockCurrency,
                dataStatus: 'VERIFIED',
              }}
            >
              <EChartBox option={positionChartOpt} height={290} />
            </ChartFrame>
          </div>
        </div>
      )}

      {/* Sub-tab 2: Stock DCA & Dividend Reinvestment */}
      {subTab === 'DCA' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-4 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2.5">
              {isAr ? 'مدخلات الادخار التراكمي وإعادة استثمار التوزيعات' : 'Equity DCA & DRIP Parameters'}
            </h3>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? `استثمار مبدئي (${stockCurrency})` : `Initial (${stockCurrency})`}
                </span>
                <input
                  type="number"
                  min={0}
                  value={dcaInitial}
                  onChange={(e) => setDcaInitial(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'شراء شهري' : 'Monthly Add'}
                </span>
                <input
                  type="number"
                  min={0}
                  value={dcaMonthly}
                  onChange={(e) => setDcaMonthly(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'نمو السهم السنوي %' : 'Price Growth % / yr'}
                </span>
                <input
                  type="number"
                  step="0.5"
                  value={dcaGrowthPct}
                  onChange={(e) => setDcaGrowthPct(Number(e.target.value))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'عائد التوزيعات %' : 'Dividend Yield %'}
                </span>
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  value={dcaYieldPct}
                  onChange={(e) => setDcaYieldPct(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'سنوات الاستثمار' : 'Horizon (Years)'}
                </span>
                <input
                  type="number"
                  min={1}
                  max={40}
                  value={dcaYears}
                  onChange={(e) => setDcaYears(Math.max(1, Math.min(40, Number(e.target.value))))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="flex items-center gap-2 pt-5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={reinvestDividends}
                  onChange={(e) => setReinvestDividends(e.target.checked)}
                  className="accent-sky-500 rounded"
                />
                <span>{isAr ? 'إعادة استثمار التوزيعات' : 'Reinvest Dividends'}</span>
              </label>
            </div>
          </div>

          <div className="xl:col-span-8 space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isAr ? 'القيمة النهائية للمحفظة' : 'Projected Portfolio Value'}
                </div>
                <div className="text-lg font-mono font-bold mt-1 text-sky-600 dark:text-sky-400 tabular-nums whitespace-nowrap">
                  {fmt(dca.finalValue)} <span className="text-xs font-medium text-slate-400">{stockCurrency}</span>
                </div>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isAr ? 'إجمالي المدفوعات' : 'Total Contributed'}
                </div>
                <div className="text-lg font-mono font-bold mt-1 tabular-nums whitespace-nowrap">
                  {fmt(dca.totalContributed)} <span className="text-xs font-medium text-slate-400">{stockCurrency}</span>
                </div>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isAr ? 'إجمالي التوزيعات النقدية' : 'Dividends Generated'}
                </div>
                <div className="text-lg font-mono font-bold mt-1 text-emerald-500 tabular-nums whitespace-nowrap">
                  {fmt(dca.totalDividendsEarned)} <span className="text-xs font-medium text-slate-400">{stockCurrency}</span>
                </div>
              </div>
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isAr ? 'إجمالي العائد %' : 'Total Return %'}
                </div>
                <div className="text-lg font-mono font-bold mt-1 text-emerald-500 tabular-nums whitespace-nowrap">
                  +{dca.totalReturnPct.toFixed(1)}%
                </div>
              </div>
            </div>

            <ChartFrame
              title={isAr ? 'نمو الاستثمار التراكمي في الأسهم' : 'Equity DCA & Dividend Compounding Trajectory'}
              subtitle={`${dcaYears}-year accumulation with ${dcaGrowthPct}% growth & ${dcaYieldPct}% dividend yield`}
              footer={{
                dataSource: activeStock?.symbol ?? 'Equity DCA Engine',
                lastUpdated: new Date().toISOString().slice(0, 10),
                timeframe: `${dcaYears}Y`,
                currency: stockCurrency,
                units: stockCurrency,
                dataStatus: 'VERIFIED',
              }}
            >
              <EChartBox option={dcaChartOpt} height={290} />
            </ChartFrame>
          </div>
        </div>
      )}

      {/* Sub-tab 3: Intrinsic Fair Value (Graham & DDM) */}
      {subTab === 'VALUATION' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-5 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2.5">
              {isAr ? 'مدخلات القيمة العادلة (جراهام + خصم التوزيعات)' : 'Graham Number & Gordon DDM Inputs'}
            </h3>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'السعر السوقي الحالي' : 'Current Market Price'}
                </span>
                <input
                  type="number"
                  step="0.01"
                  value={valPrice}
                  onChange={(e) => setValPrice(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'ربحية السهم (EPS)' : 'Earnings / Share (EPS)'}
                </span>
                <input
                  type="number"
                  step="0.01"
                  value={valEps}
                  onChange={(e) => setValEps(Number(e.target.value))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'القيمة الدفترية للسهم' : 'Book Value / Share'}
                </span>
                <input
                  type="number"
                  step="0.01"
                  value={valBvps}
                  onChange={(e) => setValBvps(Number(e.target.value))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'التوزيع النقدي السنوي' : 'Annual Dividend / Share'}
                </span>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={valDps}
                  onChange={(e) => setValDps(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'العائد المطلوب (Ke %)' : 'Required Return (Ke %)'}
                </span>
                <input
                  type="number"
                  step="0.5"
                  value={valKePct}
                  onChange={(e) => setValKePct(Math.max(1, Number(e.target.value)))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'نمو التوزيعات الدائم %' : 'Dividend Growth %'}
                </span>
                <input
                  type="number"
                  step="0.25"
                  value={valGrowthPct}
                  onChange={(e) => setValGrowthPct(Number(e.target.value))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>
            </div>
          </div>

          <div className="xl:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-2">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {isAr ? 'قيمة بنجامين جراهام العادلة' : 'Benjamin Graham Fair Value'}
              </div>
              <div className="text-2xl font-mono font-bold text-sky-600 dark:text-sky-400 tabular-nums">
                {valuation.grahamNumber !== null ? `${valuation.grahamNumber.toFixed(2)} ${stockCurrency}` : '—'}
              </div>
              {valuation.grahamNumber !== null && stockCurrency !== appCurrency && (
                <div className="text-[11px] font-mono text-sky-500">
                  ≈ {formatRegionalPrice(valuation.grahamNumber, stockCurrency, appCurrency, usdEgp)}
                </div>
              )}
              <div className="text-xs font-mono text-slate-400 tabular-nums">
                {isAr ? 'هامش الأمان:' : 'Margin of Safety:'}{' '}
                {valuation.grahamMarginOfSafetyPct !== null
                  ? `${valuation.grahamMarginOfSafetyPct >= 0 ? '+' : ''}${valuation.grahamMarginOfSafetyPct.toFixed(1)}%`
                  : '—'}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                {isAr
                  ? 'المعادلة: √(22.5 × ربحية السهم × القيمة الدفترية) بسقف مكرر ربحية 15x ومكرر دفترية 1.5x.'
                  : 'Formula: √(22.5 × EPS × BVPS) capping P/E at 15x and P/B at 1.5x.'}
              </p>
            </div>

            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-2">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {isAr ? 'نموذج جوردون لخصم التوزيعات' : 'Gordon Growth DDM Fair Value'}
              </div>
              <div className="text-2xl font-mono font-bold text-emerald-500 tabular-nums">
                {valuation.ddmFairValue !== null ? `${valuation.ddmFairValue.toFixed(2)} ${stockCurrency}` : '—'}
              </div>
              {valuation.ddmFairValue !== null && stockCurrency !== appCurrency && (
                <div className="text-[11px] font-mono text-emerald-500">
                  ≈ {formatRegionalPrice(valuation.ddmFairValue, stockCurrency, appCurrency, usdEgp)}
                </div>
              )}
              <div className="text-xs font-mono text-slate-400 tabular-nums">
                {isAr ? 'هامش الأمان:' : 'Margin of Safety:'}{' '}
                {valuation.ddmMarginOfSafetyPct !== null
                  ? `${valuation.ddmMarginOfSafetyPct >= 0 ? '+' : ''}${valuation.ddmMarginOfSafetyPct.toFixed(1)}%`
                  : isAr
                    ? 'يجب أن يتجاوز العائد المطلوب معدل النمو'
                    : 'Ke must exceed growth'}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                {isAr
                  ? 'المعادلة: D₁ / (Ke - g) لخصم النمو الدائم للتوزيعات النقدية.'
                  : 'Formula: D₁ / (Ke - g) discounting perpetual dividend growth.'}
              </p>
            </div>

            <div className="sm:col-span-2 p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <div className="text-slate-500">{isAr ? 'مضاعف الربحية P/E' : 'Implied P/E'}</div>
                <div className="text-lg font-mono font-bold mt-0.5 tabular-nums">
                  {valuation.impliedPe !== null ? `${valuation.impliedPe.toFixed(2)}x` : '—'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">{isAr ? 'مضاعف الدفترية P/B' : 'Implied P/B'}</div>
                <div className="text-lg font-mono font-bold mt-0.5 tabular-nums">
                  {valuation.impliedPb !== null ? `${valuation.impliedPb.toFixed(2)}x` : '—'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">{isAr ? 'عائد التوزيع' : 'Dividend Yield'}</div>
                <div className="text-lg font-mono font-bold mt-0.5 tabular-nums">
                  {valuation.impliedDivYieldPct.toFixed(2)}%
                </div>
              </div>
              <div>
                <div className="text-slate-500">{isAr ? 'إشارة التقييم' : 'Valuation Signal'}</div>
                <div
                  className={`text-sm font-mono font-bold mt-1 ${
                    valuation.verdict === 'UNDERVALUED'
                      ? 'text-emerald-500'
                      : valuation.verdict === 'OVERVALUED'
                        ? 'text-rose-500'
                        : 'text-amber-500'
                  }`}
                >
                  {valuation.verdict.replace('_', ' ')}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
