import React, { useEffect, useMemo, useState } from 'react';
import { useAppStore } from '../store/useAppStore.ts';
import { useFirebase } from '../contexts/FirebaseContext.tsx';
import { analyzePortfolioAndRisk } from '../engines/portfolioRisk.ts';
import { computeLogReturns } from '../engines/statisticalAnalysis.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import { apiFetchJson } from '../utils/apiClient.ts';
import type { NormalizedBar } from '../shared/types.ts';

export const RiskAnalysisPage: React.FC = () => {
  const { stocks, overview } = useAppStore();
  const { portfolios, transactions } = useFirebase();
  const [egxBars, setEgxBars] = useState<NormalizedBar[]>([]);
  const [barsBySymbol, setBarsBySymbol] = useState<Record<string, NormalizedBar[]>>({});

  const activePf = portfolios[0];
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
    apiFetchJson<{ bars?: NormalizedBar[] }>('/api/market/bars?symbol=EGX30.INDX&timeframe=1d&limit=260')
      .then((e) => {
        if (active) setEgxBars(e.bars ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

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

  const risk = useMemo(() => {
    const benchRets = computeLogReturns(egxBars.map((b) => b.close));
    const map = new Map<string, number[]>();
    for (const [sym, bars] of Object.entries(barsBySymbol)) {
      map.set(sym, computeLogReturns(bars.map((b) => b.close)));
    }
    return analyzePortfolioAndRisk(pfTxs, stockMap, activePf?.cashBalance ?? 0, benchRets, 20, map);
  }, [pfTxs, stockMap, activePf, egxBars, barsBySymbol]);

  const drawdownOpt = useMemo(
    () => ({
      tooltip: { trigger: 'axis' as const },
      grid: { left: 48, right: 20, top: 20, bottom: 28 },
      xAxis: { type: 'category' as const, data: risk.drawdownSeries.map((d) => `D${d.step}`) },
      yAxis: { type: 'value' as const, axisLabel: { formatter: '{value}%' } },
      series: [
        {
          name: 'Drawdown %',
          type: 'line' as const,
          showSymbol: false,
          areaStyle: { color: 'rgba(239, 68, 68, 0.22)' },
          itemStyle: { color: '#EF4444' },
          data: risk.drawdownSeries.map((d) => Number(d.drawdownPct.toFixed(2))),
        },
      ],
    }),
    [risk],
  );

  const frontierOpt = useMemo(
    () => ({
      tooltip: {
        trigger: 'item' as const,
        formatter: (p: { name?: string; value?: number[] }) =>
          `${p.name ?? ''}<br/>Volatility: ${p.value?.[0]}%<br/>Expected Return: ${p.value?.[1]}%`,
      },
      grid: { left: 48, right: 20, top: 24, bottom: 36 },
      xAxis: { type: 'value' as const, name: 'Ann. Vol %' },
      yAxis: { type: 'value' as const, name: 'Ann. Return %' },
      series: [
        {
          type: 'scatter' as const,
          symbolSize: (_val: number[], params: { name?: string }) =>
            params.name === 'Current Portfolio' ? 16 : 9,
          data: risk.efficientFrontier.map((pt) => ({
            name: pt.label,
            value: [pt.volPct, pt.returnPct],
            itemStyle: {
              color: pt.label === 'Current Portfolio' ? '#F59E0B' : '#0EA5E9',
            },
          })),
        },
      ],
    }),
    [risk],
  );

  const riskContribOpt = useMemo(
    () => ({
      tooltip: { trigger: 'axis' as const },
      legend: { top: 0, textStyle: { color: '#94A3B8' } },
      grid: { left: 48, right: 20, top: 34, bottom: 28 },
      xAxis: { type: 'category' as const, data: risk.riskContribution.map((r) => r.symbol) },
      yAxis: { type: 'value' as const, axisLabel: { formatter: '{value}%' } },
      series: [
        {
          name: 'Capital Weight %',
          type: 'bar' as const,
          data: risk.riskContribution.map((r) => Number(r.weightPct.toFixed(1))),
          itemStyle: { color: '#0EA5E9' },
        },
        {
          name: 'Beta-Weighted Risk Share %',
          type: 'bar' as const,
          data: risk.riskContribution.map((r) => Number(r.marginalRiskPct.toFixed(1))),
          itemStyle: { color: '#EF4444' },
        },
      ],
    }),
    [risk],
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4 text-xs">
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="text-slate-400">Ann. Volatility</div>
          <div className="mt-1 text-lg font-mono font-semibold tabular-nums">
            {risk.annualizedVolatilityPct.toFixed(2)}%
          </div>
        </div>
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="text-slate-400">Sharpe / Sortino</div>
          <div className="mt-1 text-lg font-mono font-semibold tabular-nums">
            {risk.sharpeRatio.toFixed(2)} / {risk.sortinoRatio.toFixed(2)}
          </div>
        </div>
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="text-slate-400">Max Drawdown</div>
          <div className="mt-1 text-lg font-mono font-semibold tabular-nums text-rose-500">
            -{risk.maxDrawdownPct.toFixed(2)}%
          </div>
        </div>
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="text-slate-400">Daily VaR (95%)</div>
          <div className="mt-1 text-lg font-mono font-semibold tabular-nums text-amber-500">
            -{risk.var95DailyPct.toFixed(2)}%
          </div>
        </div>
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="text-slate-400">Expected Shortfall CVaR</div>
          <div className="mt-1 text-lg font-mono font-semibold tabular-nums text-rose-500">
            -{risk.cvar95DailyPct.toFixed(2)}%
          </div>
        </div>
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="text-slate-400">Diversification Ratio</div>
          <div className="mt-1 text-lg font-mono font-semibold tabular-nums">
            {risk.diversificationRatio.toFixed(2)}x
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartFrame
          title="Portfolio Underwater Drawdown Curve"
          subtitle="Peak-to-trough trailing 252-session loss profile (Rf = 20% CBE)"
          footer={{
            dataSource: 'EGX30 & Multi-Asset Historical Returns',
            lastUpdated: overview?.asOfDate ?? '2026-12-02',
            timeframe: '252 Trading Sessions',
            currency: 'PCT',
            units: 'Drawdown %',
            dataStatus: 'CALCULATED',
          }}
        >
          <EChartBox option={drawdownOpt} height={300} />
        </ChartFrame>

        <ChartFrame
          title="Efficient Frontier Risk-Return Map"
          subtitle="Amber = Current Portfolio · Blue = Simulated Allocations"
          footer={{
            dataSource: 'FMIP Markowitz Risk Engine',
            lastUpdated: overview?.asOfDate ?? '2026-12-02',
            timeframe: 'Annualized',
            currency: 'PCT',
            units: 'Vol vs Expected Return',
            dataStatus: 'STATISTICAL_ESTIMATE',
          }}
        >
          <EChartBox option={frontierOpt} height={300} />
        </ChartFrame>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <ChartFrame
          className="xl:col-span-2"
          title="Capital Weight vs Beta-Adjusted Risk Contribution"
          footer={{
            dataSource: 'FMIP Risk Decomposition',
            lastUpdated: overview?.asOfDate ?? '2026-12-02',
            timeframe: 'Spot Weights',
            currency: 'PCT',
            units: '% Share',
            dataStatus: 'CALCULATED',
          }}
        >
          <EChartBox option={riskContribOpt} height={260} />
        </ChartFrame>

        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold">Position Risk Attribution</h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[300px] overflow-y-auto text-xs">
            {risk.riskContribution.map((rc) => (
              <div key={rc.symbol} className="px-4 py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <CompanyLogo
                    code={rc.symbol.replace(/\.EGX$/, '')}
                    symbol={rc.symbol}
                    logoid={stockMap.get(rc.symbol)?.logoid}
                    size="xs"
                  />
                  <span className="font-mono font-semibold text-sky-600 dark:text-sky-400">
                    {rc.symbol}
                  </span>
                </div>
                <div className="font-mono tabular-nums text-end">
                  <span className="text-slate-500">Wt: {rc.weightPct.toFixed(1)}%</span> ·{' '}
                  <span className="text-rose-500 font-semibold">
                    Risk: {rc.marginalRiskPct.toFixed(1)}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
