import React, { useMemo } from 'react';
import { useAppStore } from '../store/useAppStore.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';

export const EconomicIntelligencePage: React.FC = () => {
  const { cbeAndFx, worldBankMacro, worldBankStatus, usdEgpHistory, language } = useAppStore();

  const fxHistoryOpt = useMemo(
    () => ({
      tooltip: { trigger: 'axis' as const },
      grid: { left: 48, right: 20, top: 20, bottom: 28 },
      xAxis: { type: 'category' as const, data: usdEgpHistory.map((p) => p.date.slice(0, 7)) },
      yAxis: { type: 'value' as const, scale: true, name: 'EGP' },
      series: [
        {
          name: 'USD/EGP',
          type: 'line' as const,
          smooth: true,
          showSymbol: false,
          areaStyle: { opacity: 0.14 },
          data: usdEgpHistory.map((p) => p.close),
          itemStyle: { color: '#F59E0B' },
        },
      ],
    }),
    [usdEgpHistory],
  );

  const wbChartOpt = useMemo(() => {
    const cpi = worldBankMacro.find((m) => m.id === 'wb_egy_cpi')?.history ?? [];
    const gdp = worldBankMacro.find((m) => m.id === 'wb_egy_gdp_growth')?.history ?? [];
    const years = Array.from(new Set([...cpi.map((x) => x.date), ...gdp.map((x) => x.date)])).sort();
    const mapCpi = new Map(cpi.map((x) => [x.date, x.value]));
    const mapGdp = new Map(gdp.map((x) => [x.date, x.value]));

    return {
      tooltip: { trigger: 'axis' as const },
      legend: { top: 0, textStyle: { color: '#94A3B8' } },
      grid: { left: 48, right: 20, top: 32, bottom: 28 },
      xAxis: { type: 'category' as const, data: years },
      yAxis: { type: 'value' as const, axisLabel: { formatter: '{value}%' } },
      series: [
        {
          name: 'CPI Inflation %',
          type: 'line' as const,
          data: years.map((y) => mapCpi.get(y) ?? null),
          itemStyle: { color: '#EF4444' },
        },
        {
          name: 'Real GDP Growth %',
          type: 'bar' as const,
          data: years.map((y) => mapGdp.get(y) ?? null),
          itemStyle: { color: '#10B981' },
        },
      ],
    };
  }, [worldBankMacro]);

  return (
    <div className="space-y-6">
      {/* CBE Policy Rates, FX & Local Gold Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {cbeAndFx.map((ind) => (
          <div
            key={ind.id}
            className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]"
          >
            <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {ind.category.replace('_', ' ')}
            </div>
            <div className="text-sm font-semibold mt-0.5">
              {language === 'ar' ? ind.nameAr : ind.name}
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-mono font-semibold tabular-nums">
                {ind.value.toLocaleString('en-US', { maximumFractionDigits: 2 })} {ind.unit}
              </span>
              <span className="text-[11px] font-mono text-slate-400">{ind.date}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartFrame
          title="USD / EGP Historical Regime Trajectory"
          subtitle="Trailing 120 monthly spot closes"
          footer={{
            dataSource: 'USDEGP.FOREX_1m Archive',
            lastUpdated: usdEgpHistory[usdEgpHistory.length - 1]?.date ?? '2026-12-02',
            timeframe: '1M',
            currency: 'EGP',
            units: 'EGP per 1 USD',
            dataStatus: 'VERIFIED',
          }}
        >
          <EChartBox option={fxHistoryOpt} height={320} />
        </ChartFrame>

        <ChartFrame
          title="Egypt Macro: CPI Inflation vs Real GDP Growth"
          subtitle={
            worldBankStatus === 'LIVE'
              ? 'Live open data retrieved from World Bank API v2'
              : 'World Bank Open API temporarily unreachable from runtime'
          }
          footer={{
            dataSource: 'World Bank Open Data API v2',
            lastUpdated: worldBankMacro[0]?.date ?? 'Annual',
            timeframe: 'Annual',
            currency: 'PCT',
            units: 'Annual % Change',
            dataStatus: worldBankStatus === 'LIVE' ? 'VERIFIED' : 'UNAVAILABLE',
          }}
        >
          {worldBankMacro.length > 0 ? (
            <EChartBox option={wbChartOpt} height={320} />
          ) : (
            <div className="h-[320px] flex items-center justify-center text-xs text-slate-500">
              World Bank Open API returned no live series in this network sandbox.
            </div>
          )}
        </ChartFrame>
      </div>

      {worldBankMacro.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {worldBankMacro.map((m) => (
            <div
              key={m.id}
              className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]"
            >
              <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {language === 'ar' ? m.nameAr : m.name}
              </div>
              <div className="mt-2 text-xl font-mono font-semibold tabular-nums">
                {m.value.toFixed(2)} {m.unit}
              </div>
              <div className="text-[11px] font-mono text-slate-400 mt-1">
                Year {m.date} · {m.source}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
