import React, { useMemo, useState } from 'react';
import { ArrowRightLeft, Landmark, RefreshCw } from 'lucide-react';
import {
  calculateEconomicProjection,
  calculateLoanAmortization,
  CompoundingFrequency,
  convertCurrencyAmount,
  CURRENCY_RATES_PER_USD,
} from '../../engines/calculatorEngine.ts';
import { ChartFrame } from '../common/ChartFrame.tsx';
import { EChartBox } from '../charts/EChartBox.tsx';
import { SUPPORTED_CURRENCIES } from '../../utils/currencyConverter.ts';
import { FX_PER_USD } from '../../utils/formatters.ts';
import type { DisplayCurrency, LanguageCode, MacroIndicator } from '../../shared/types.ts';

interface EconomicCalculatorPanelProps {
  language: LanguageCode;
  liveUsdEgp: number;
  cbeAndFx: MacroIndicator[];
  worldBankMacro: MacroIndicator[];
}

const CURRENCY_LIST = Object.keys(CURRENCY_RATES_PER_USD);

export const EconomicCalculatorPanel: React.FC<EconomicCalculatorPanelProps> = ({
  language,
  liveUsdEgp,
  cbeAndFx,
  worldBankMacro,
}) => {
  const isAr = language === 'ar';

  const latestCbeDeposit = useMemo(() => {
    const found = cbeAndFx.find((m) => m.id.includes('deposit') || m.name.toLowerCase().includes('deposit'));
    return found?.value ?? 20.0;
  }, [cbeAndFx]);

  const latestCbeLending = useMemo(() => {
    const found = cbeAndFx.find((m) => m.id.includes('lending') || m.name.toLowerCase().includes('lending'));
    return found?.value ?? Number((latestCbeDeposit + 1.0).toFixed(2));
  }, [cbeAndFx, latestCbeDeposit]);

  const latestCpi = useMemo(() => {
    const wb = worldBankMacro.find((m) => m.id === 'wb_egy_cpi');
    if (wb && wb.value > 0) return Number(wb.value.toFixed(1));
    const cbeInf = cbeAndFx.find((m) => m.name.toLowerCase().includes('inflation'));
    return cbeInf?.value ?? 24.0;
  }, [worldBankMacro, cbeAndFx]);

  const [baseCurrency, setBaseCurrency] = useState<DisplayCurrency>('EGP');
  const [principal, setPrincipal] = useState<number>(250000);
  const [monthlyContribution, setMonthlyContribution] = useState<number>(5000);
  const [annualNominalRatePct, setAnnualNominalRatePct] = useState<number>(latestCbeDeposit);
  const [annualInflationPct, setAnnualInflationPct] = useState<number>(latestCpi);
  const [annualFxDepreciationPct, setAnnualFxDepreciationPct] = useState<number>(6.0);
  const [years, setYears] = useState<number>(5);
  const [compounding, setCompounding] = useState<CompoundingFrequency>('MONTHLY');

  // Loan amortization state
  const [loanPrincipal, setLoanPrincipal] = useState<number>(500000);
  const [loanRatePct, setLoanRatePct] = useState<number>(latestCbeLending);
  const [loanMonths, setLoanMonths] = useState<number>(36);

  // FX parity converter state
  const [fxAmount, setFxAmount] = useState<number>(10000);
  const [fxFrom, setFxFrom] = useState<string>('USD');
  const [fxTo, setFxTo] = useState<string>('EGP');

  const spotRateForBase = useMemo(() => {
    if (baseCurrency === 'USD') return 1;
    if (baseCurrency === 'EGP') return liveUsdEgp;
    return FX_PER_USD[baseCurrency] ?? CURRENCY_RATES_PER_USD[baseCurrency] ?? 1;
  }, [baseCurrency, liveUsdEgp]);

  const projection = useMemo(
    () =>
      calculateEconomicProjection({
        principal,
        monthlyContribution,
        annualNominalRatePct,
        annualInflationPct,
        annualFxDepreciationPct: baseCurrency === 'USD' ? 0 : annualFxDepreciationPct,
        years,
        compounding,
        fxSpotUsdRate: spotRateForBase,
      }),
    [
      principal,
      monthlyContribution,
      annualNominalRatePct,
      annualInflationPct,
      annualFxDepreciationPct,
      years,
      compounding,
      spotRateForBase,
      baseCurrency,
    ],
  );

  const loan = useMemo(
    () =>
      calculateLoanAmortization({
        principal: loanPrincipal,
        annualRatePct: loanRatePct,
        months: loanMonths,
        annualInflationPct,
      }),
    [loanPrincipal, loanRatePct, loanMonths, annualInflationPct],
  );

  const fxConverted = useMemo(
    () => convertCurrencyAmount(fxAmount, fxFrom, fxTo, liveUsdEgp),
    [fxAmount, fxFrom, fxTo, liveUsdEgp],
  );

  const applyPreset = (preset: 'CBE_CD' | 'TREASURY_US' | 'SUKUK_GCC') => {
    if (preset === 'CBE_CD') {
      setBaseCurrency('EGP');
      setAnnualNominalRatePct(latestCbeDeposit);
      setAnnualInflationPct(latestCpi);
      setAnnualFxDepreciationPct(6.0);
      setCompounding('MONTHLY');
    } else if (preset === 'TREASURY_US') {
      setBaseCurrency('USD');
      setAnnualNominalRatePct(4.5);
      setAnnualInflationPct(2.8);
      setAnnualFxDepreciationPct(0);
      setCompounding('SEMI_ANNUAL');
    } else {
      setBaseCurrency('SAR');
      setAnnualNominalRatePct(5.4);
      setAnnualInflationPct(2.1);
      setAnnualFxDepreciationPct(0);
      setCompounding('QUARTERLY');
    }
  };

  const chartOption = useMemo(
    () => ({
      tooltip: { trigger: 'axis' as const },
      legend: {
        top: 0,
        textStyle: { color: '#94A3B8', fontSize: 11 },
        data: [
          isAr ? 'القيمة الاسمية' : 'Nominal Balance',
          isAr ? 'القوة الشرائية الحقيقية' : 'Real (Inflation-Adjusted)',
          isAr ? 'إجمالي المدفوعات' : 'Total Contributed',
        ],
      },
      grid: { left: 64, right: 20, top: 34, bottom: 28 },
      xAxis: {
        type: 'category' as const,
        data: projection.schedule.map((p) => `${isAr ? 'سنة' : 'Yr'} ${p.year}`),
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
          name: isAr ? 'القيمة الاسمية' : 'Nominal Balance',
          type: 'line' as const,
          smooth: true,
          data: projection.schedule.map((p) => p.nominalBalance),
          itemStyle: { color: '#0EA5E9' },
          lineStyle: { width: 2.5 },
        },
        {
          name: isAr ? 'القوة الشرائية الحقيقية' : 'Real (Inflation-Adjusted)',
          type: 'line' as const,
          smooth: true,
          areaStyle: { opacity: 0.12 },
          data: projection.schedule.map((p) => p.realBalance),
          itemStyle: { color: '#10B981' },
          lineStyle: { width: 2.5 },
        },
        {
          name: isAr ? 'إجمالي المدفوعات' : 'Total Contributed',
          type: 'line' as const,
          smooth: true,
          data: projection.schedule.map((p) => p.contributed),
          itemStyle: { color: '#64748B' },
          lineStyle: { width: 1.5, type: 'dashed' as const },
        },
      ],
    }),
    [projection, isAr],
  );

  const fmt = (v: number) =>
    v.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });

  return (
    <div className="space-y-6">
      {/* Macro Presets & Live Sync Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <Landmark className="w-4 h-4 text-sky-500 shrink-0" />
          <span className="font-semibold text-slate-800 dark:text-slate-100">
            {isAr ? 'محرك الحسابات الاقتصادية والتضخم والعملات' : 'Macro, Real Yield & FX Parity Engine'}
          </span>
          <span className="hidden sm:inline text-slate-400">·</span>
          <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            USD/EGP {liveUsdEgp.toFixed(4)} · CBE {latestCbeDeposit.toFixed(2)}% / {latestCbeLending.toFixed(2)}%
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => applyPreset('CBE_CD')}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {isAr ? 'شهادات المركزي المصري' : 'CBE High-Yield CD'}
          </button>
          <button
            type="button"
            onClick={() => applyPreset('TREASURY_US')}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {isAr ? 'أذون الخزانة الأمريكية' : 'US Treasury 4.5%'}
          </button>
          <button
            type="button"
            onClick={() => applyPreset('SUKUK_GCC')}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {isAr ? 'صكوك الخليج (ريال)' : 'GCC Sukuk (SAR)'}
          </button>
        </div>
      </div>

      {/* Main Grid: Inputs + Outputs & Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Inputs Column */}
        <div className="xl:col-span-4 space-y-5">
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {isAr ? 'العائد الاسمي مقابل التضخم' : 'Compound Yield & Inflation'}
              </h3>
              <select
                aria-label={isAr ? 'العملة الأساسية' : 'Base currency'}
                value={baseCurrency}
                onChange={(e) => setBaseCurrency(e.target.value as DisplayCurrency)}
                className="px-2.5 py-1 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
              >
                {SUPPORTED_CURRENCIES.map((cur) => (
                  <option key={cur.code} value={cur.code}>
                    {cur.code} · {isAr ? cur.nameAr : cur.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? `رأس المال (${baseCurrency})` : `Principal (${baseCurrency})`}
                </span>
                <input
                  type="number"
                  min={0}
                  value={principal}
                  onChange={(e) => setPrincipal(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? `إضافة شهرية (${baseCurrency})` : `Monthly Add (${baseCurrency})`}
                </span>
                <input
                  type="number"
                  min={0}
                  value={monthlyContribution}
                  onChange={(e) => setMonthlyContribution(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'العائد السنوي الاسمي %' : 'Nominal Yield % / yr'}
                </span>
                <input
                  type="number"
                  step="0.25"
                  value={annualNominalRatePct}
                  onChange={(e) => setAnnualNominalRatePct(Number(e.target.value))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'معدل التضخم السنوي %' : 'CPI Inflation % / yr'}
                </span>
                <input
                  type="number"
                  step="0.25"
                  value={annualInflationPct}
                  onChange={(e) => setAnnualInflationPct(Number(e.target.value))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'تغير الصرف السنوي %' : 'FX Drift vs USD % / yr'}
                </span>
                <input
                  type="number"
                  step="0.5"
                  disabled={baseCurrency === 'USD'}
                  value={baseCurrency === 'USD' ? 0 : annualFxDepreciationPct}
                  onChange={(e) => setAnnualFxDepreciationPct(Number(e.target.value))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] disabled:opacity-50"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'المدة (سنوات)' : 'Horizon (Years)'}
                </span>
                <input
                  type="number"
                  min={1}
                  max={40}
                  value={years}
                  onChange={(e) => setYears(Math.max(1, Math.min(40, Number(e.target.value))))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>
            </div>

            <label className="space-y-1 block text-xs">
              <span className="text-slate-600 dark:text-slate-400 block">
                {isAr ? 'دورية الرسملة (Compounding)' : 'Compounding Frequency'}
              </span>
              <select
                value={compounding}
                onChange={(e) => setCompounding(e.target.value as CompoundingFrequency)}
                className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
              >
                <option value="MONTHLY">{isAr ? 'شهري (Monthly)' : 'Monthly (12x/yr)'}</option>
                <option value="QUARTERLY">{isAr ? 'ربع سنوي (Quarterly)' : 'Quarterly (4x/yr)'}</option>
                <option value="SEMI_ANNUAL">{isAr ? 'نصف سنوي (Semi-Annual)' : 'Semi-Annual (2x/yr)'}</option>
                <option value="ANNUAL">{isAr ? 'سنوي (Annual)' : 'Annual (1x/yr)'}</option>
              </select>
            </label>
          </div>

          {/* 9-Market FX Parity Converter */}
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ArrowRightLeft className="w-4 h-4 text-sky-500" />
                <span>{isAr ? 'محول عملات الأسواق العالمية' : 'Global Markets FX Converter'}</span>
              </h3>
              <button
                type="button"
                aria-label="Swap currencies"
                onClick={() => {
                  const prevFrom = fxFrom;
                  setFxFrom(fxTo);
                  setFxTo(prevFrom);
                }}
                className="p-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <input
                type="number"
                min={0}
                aria-label="FX amount"
                value={fxAmount}
                onChange={(e) => setFxAmount(Math.max(0, Number(e.target.value)))}
                className="px-2.5 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
              />
              <select
                aria-label="From currency"
                value={fxFrom}
                onChange={(e) => setFxFrom(e.target.value)}
                className="px-2 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
              >
                {CURRENCY_LIST.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                aria-label="To currency"
                value={fxTo}
                onChange={(e) => setFxTo(e.target.value)}
                className="px-2 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
              >
                {CURRENCY_LIST.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-baseline justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {fxAmount.toLocaleString('en-US')} {fxFrom} =
              </span>
              <span className="text-lg font-mono font-bold text-sky-600 dark:text-sky-400 tabular-nums whitespace-nowrap">
                {fxConverted.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
                <span className="text-xs font-medium">{fxTo}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Outputs, KPIs & Chart Column */}
        <div className="xl:col-span-8 space-y-5">
          {/* 4 Summary KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr ? 'الرصيد الاسمي المتوقع' : 'Nominal Maturity'}
              </div>
              <div className="text-lg font-mono font-bold mt-1 text-sky-600 dark:text-sky-400 tabular-nums whitespace-nowrap">
                {fmt(projection.nominalFinal)} <span className="text-xs font-medium text-slate-400">{baseCurrency}</span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono mt-0.5 tabular-nums">
                {isAr ? 'العائد:' : 'Interest:'} +{fmt(projection.nominalInterestEarned)}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr ? 'القوة الشرائية الحقيقية' : 'Real Purchasing Power'}
              </div>
              <div className="text-lg font-mono font-bold mt-1 text-emerald-500 tabular-nums whitespace-nowrap">
                {fmt(projection.realFinal)} <span className="text-xs font-medium text-slate-400">{baseCurrency}</span>
              </div>
              <div className="text-[11px] text-rose-500 font-mono mt-0.5 tabular-nums">
                {isAr ? 'تآكل التضخم:' : 'Erosion:'} -{fmt(projection.inflationErosion)}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr ? 'العائد الحقيقي (معادلة فيشر)' : 'Fisher Real Rate'}
              </div>
              <div
                className={`text-lg font-mono font-bold mt-1 tabular-nums whitespace-nowrap ${
                  projection.fisherRealRatePct >= 0 ? 'text-emerald-500' : 'text-rose-500'
                }`}
              >
                {projection.fisherRealRatePct >= 0 ? '+' : ''}
                {projection.fisherRealRatePct.toFixed(2)}%
              </div>
              <div className="text-[11px] text-slate-400 font-mono mt-0.5 tabular-nums">
                EAR {projection.effectiveAnnualYieldPct.toFixed(2)}%
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr ? 'المعادل بالدولار بنهاية المدة' : 'Projected USD Value'}
              </div>
              <div className="text-lg font-mono font-bold mt-1 text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                ${fmt(projection.finalUsdEquivalent)}
              </div>
              <div
                className={`text-[11px] font-mono mt-0.5 tabular-nums ${
                  projection.usdRealReturnPct >= 0 ? 'text-emerald-500' : 'text-rose-500'
                }`}
              >
                USD Return {projection.usdRealReturnPct >= 0 ? '+' : ''}
                {projection.usdRealReturnPct.toFixed(1)}%
              </div>
            </div>
          </div>

          <ChartFrame
            title={isAr ? 'مسار النمو الاسمي مقابل القوة الشرائية الحقيقية' : 'Nominal Wealth vs Inflation-Adjusted Purchasing Power'}
            subtitle={
              isAr
                ? `محاكاة لمدة ${years} سنوات بمعدل تضخم ${annualInflationPct}% وعائد اسمي ${annualNominalRatePct}%`
                : `${years}-year projection at ${annualNominalRatePct}% nominal yield vs ${annualInflationPct}% inflation`
            }
            footer={{
              dataSource: 'FMIP Macro Fisher Engine',
              lastUpdated: new Date().toISOString().slice(0, 10),
              timeframe: `${years}Y`,
              currency: baseCurrency,
              units: baseCurrency,
              dataStatus: 'VERIFIED',
            }}
          >
            <EChartBox option={chartOption} height={300} />
          </ChartFrame>

          {/* Loan & Debt Real Burden Analyzer */}
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {isAr ? 'حاسبة التمويل والقروض والتكلفة الحقيقية' : 'Loan Amortization & Real Inflation-Adjusted Burden'}
              </h3>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                Effective APR {loan.effectiveAprPct.toFixed(2)}%
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? `مبلغ التمويل (${baseCurrency})` : `Loan Principal (${baseCurrency})`}
                </span>
                <input
                  type="number"
                  min={0}
                  value={loanPrincipal}
                  onChange={(e) => setLoanPrincipal(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'الفائدة السنوية %' : 'Annual Interest Rate %'}
                </span>
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  value={loanRatePct}
                  onChange={(e) => setLoanRatePct(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'المدة (بالأشهر)' : 'Term (Months)'}
                </span>
                <input
                  type="number"
                  min={1}
                  max={360}
                  value={loanMonths}
                  onChange={(e) => setLoanMonths(Math.max(1, Math.min(360, Number(e.target.value))))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200/60 dark:border-slate-800">
                <div className="text-slate-500">{isAr ? 'القسط الشهري' : 'Monthly Payment'}</div>
                <div className="text-base font-mono font-bold mt-0.5 tabular-nums">
                  {loan.monthlyPayment.toLocaleString('en-US', { maximumFractionDigits: 2 })} {baseCurrency}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200/60 dark:border-slate-800">
                <div className="text-slate-500">{isAr ? 'إجمالي الفوائد' : 'Total Interest'}</div>
                <div className="text-base font-mono font-bold text-rose-500 mt-0.5 tabular-nums">
                  {fmt(loan.totalInterest)} {baseCurrency}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200/60 dark:border-slate-800">
                <div className="text-slate-500">{isAr ? 'إجمالي السداد' : 'Total Repayment'}</div>
                <div className="text-base font-mono font-bold mt-0.5 tabular-nums">
                  {fmt(loan.totalPayment)} {baseCurrency}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200/60 dark:border-slate-800">
                <div className="text-slate-500">{isAr ? 'العبء الحقيقي بعد التضخم' : 'Real PV Burden'}</div>
                <div className="text-base font-mono font-bold text-emerald-500 mt-0.5 tabular-nums">
                  {fmt(loan.realPresentValueBurden)} {baseCurrency}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
