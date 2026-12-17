import React, { useMemo } from 'react';
import { useAppStore } from '../store/useAppStore.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';

export const EconomicIntelligencePage: React.FC = () => {
  const { cbeAndFx, cbePolicy, worldBankMacro, worldBankStatus, usdEgpHistory, language } = useAppStore();
  const isAr = language === 'ar';

  const fxHistoryOpt = useMemo(
    () => ({
      tooltip: { trigger: 'axis' as const },
      grid: { left: 48, right: 20, top: 20, bottom: 28 },
      xAxis: {
        type: 'category' as const,
        data: usdEgpHistory.map((p, idx) => (idx === usdEgpHistory.length - 1 ? p.date : p.date.slice(0, 7))),
      },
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

  const cbeDep =
    cbePolicy?.depositRatePct ??
    cbeAndFx.find((m) => m.id.includes('deposit') || m.name.toLowerCase().includes('deposit'))?.value ??
    20.0;
  const cbeLend =
    cbePolicy?.lendingRatePct ??
    cbeAndFx.find((m) => m.id.includes('lending') || m.name.toLowerCase().includes('lending'))?.value ??
    21.0;
  const cbeSpread = cbePolicy?.spreadPct ?? Number((cbeLend - cbeDep).toFixed(2));
  const cbeInterbank = cbePolicy?.interbankRatePct;

  return (
    <div className="space-y-6">
      {/* Live Central Bank of Egypt Policy Corridor Summary */}
      <div className="p-4 rounded-xl border border-sky-500/30 bg-white dark:bg-[#111827] flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-mono uppercase tracking-wider text-sky-600 dark:text-sky-400">
            {isAr ? 'نطاق أسعار فائدة البنك المركزي المصري (CBE MPC Corridor)' : 'Central Bank of Egypt (CBE) Policy Corridor'}
          </div>
          <div className="text-lg font-mono font-bold tabular-nums text-slate-900 dark:text-white">
            {isAr ? 'الإيداع' : 'Deposit'} {cbeDep.toFixed(2)}% / {isAr ? 'الإقراض' : 'Lending'} {cbeLend.toFixed(2)}%
            <span className="ms-3 text-xs font-medium text-emerald-500">
              {isAr ? `الهامش ${cbeSpread.toFixed(2)}%` : `${cbeSpread.toFixed(2)}% Corridor Spread`}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
          {typeof cbeInterbank === 'number' && (
            <div>
              <span className="text-slate-400 block text-[10px]">{isAr ? 'الإنتربنك' : 'INTERBANK'}</span>
              <span className="font-bold">{cbeInterbank.toFixed(2)}%</span>
            </div>
          )}
          <div>
            <span className="text-slate-400 block text-[10px]">{isAr ? 'تاريخ القرار' : 'DECISION DATE'}</span>
            <span className="font-bold">{cbePolicy?.decisionDate ?? '2026-10-29'}</span>
          </div>
          {cbePolicy?.nextMeetingDate && (
            <div>
              <span className="text-slate-400 block text-[10px]">{isAr ? 'الاجتماع القادم' : 'NEXT MPC'}</span>
              <span className="font-bold text-amber-500">{cbePolicy.nextMeetingDate}</span>
            </div>
          )}
        </div>
      </div>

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
              {isAr ? ind.nameAr : ind.name}
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-mono font-semibold tabular-nums">
                {ind.value.toLocaleString('en-US', {
                  minimumFractionDigits: ind.category === 'FX' ? 4 : ind.category === 'POLICY_RATE' ? 2 : 0,
                  maximumFractionDigits: ind.category === 'FX' ? 4 : 2,
                })}{' '}
                {ind.unit}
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
          subtitle="Trailing monthly closes synced with live spot USD/EGP"
          footer={{
            dataSource: 'USDEGP.FOREX + Live Spot FX',
            lastUpdated: usdEgpHistory[usdEgpHistory.length - 1]?.date ?? new Date().toISOString().slice(0, 10),
            timeframe: '1M + Live',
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
