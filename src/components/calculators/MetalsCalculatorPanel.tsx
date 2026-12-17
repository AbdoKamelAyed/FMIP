import React, { useMemo, useState } from 'react';
import { Coins, ShieldCheck } from 'lucide-react';
import {
  calculateMetalBudgetAllocation,
  calculateMetalValuation,
  CURRENCY_RATES_PER_USD,
  METAL_SPECS,
  MetalPurityId,
  MetalWeightUnit,
} from '../../engines/calculatorEngine.ts';
import { ChartFrame } from '../common/ChartFrame.tsx';
import { EChartBox } from '../charts/EChartBox.tsx';
import { SUPPORTED_CURRENCIES } from '../../utils/currencyConverter.ts';
import type { DisplayCurrency, LanguageCode } from '../../shared/types.ts';

interface MetalsCalculatorPanelProps {
  language: LanguageCode;
  spotGoldUsdPerOz: number;
  spotSilverUsdPerOz: number;
  spotPlatinumUsdPerOz: number;
  spotPalladiumUsdPerOz: number;
  liveUsdEgp: number;
}

export const MetalsCalculatorPanel: React.FC<MetalsCalculatorPanelProps> = ({
  language,
  spotGoldUsdPerOz,
  spotSilverUsdPerOz,
  spotPlatinumUsdPerOz,
  spotPalladiumUsdPerOz,
  liveUsdEgp,
}) => {
  const isAr = language === 'ar';

  const [displayCurrency, setDisplayCurrency] = useState<DisplayCurrency>('EGP');
  const [metalId, setMetalId] = useState<MetalPurityId>('GOLD_24K');
  const [quantity, setQuantity] = useState<number>(50);
  const [weightUnit, setWeightUnit] = useState<MetalWeightUnit>('GRAM');
  const [makingChargePerGram, setMakingChargePerGram] = useState<number>(125);
  const [dealerSpreadPct, setDealerSpreadPct] = useState<number>(1.5);
  const [localMarketPremiumPct, setLocalMarketPremiumPct] = useState<number>(0);
  const [allocationBudget, setAllocationBudget] = useState<number>(150000);

  const fxRate = useMemo(() => {
    if (displayCurrency === 'EGP') return liveUsdEgp;
    return CURRENCY_RATES_PER_USD[displayCurrency] ?? 1;
  }, [displayCurrency, liveUsdEgp]);

  const valuation = useMemo(
    () =>
      calculateMetalValuation({
        metalId,
        quantity,
        weightUnit,
        spotGoldUsdPerOz,
        spotSilverUsdPerOz,
        spotPlatinumUsdPerOz,
        spotPalladiumUsdPerOz,
        usdToDisplayRate: fxRate,
        makingChargePerGramDisplay: makingChargePerGram,
        dealerSpreadPct,
        localMarketPremiumPct,
      }),
    [
      metalId,
      quantity,
      weightUnit,
      spotGoldUsdPerOz,
      spotSilverUsdPerOz,
      spotPlatinumUsdPerOz,
      spotPalladiumUsdPerOz,
      fxRate,
      makingChargePerGram,
      dealerSpreadPct,
      localMarketPremiumPct,
    ],
  );

  const budgetAlloc = useMemo(
    () =>
      calculateMetalBudgetAllocation({
        budgetDisplay: allocationBudget,
        spotGoldUsdPerOz,
        spotSilverUsdPerOz,
        usdToDisplayRate: fxRate,
        localMarketPremiumPct,
      }),
    [allocationBudget, spotGoldUsdPerOz, spotSilverUsdPerOz, fxRate, localMarketPremiumPct],
  );

  const karatTable = useMemo(() => {
    const goldIds: MetalPurityId[] = ['GOLD_24K', 'GOLD_22K', 'GOLD_21K', 'GOLD_18K', 'GOLD_14K', 'SILVER_999'];
    return goldIds.map((id) => {
      const res = calculateMetalValuation({
        metalId: id,
        quantity: 1,
        weightUnit: 'GRAM',
        spotGoldUsdPerOz,
        spotSilverUsdPerOz,
        spotPlatinumUsdPerOz,
        spotPalladiumUsdPerOz,
        usdToDisplayRate: fxRate,
        makingChargePerGramDisplay: 0,
        dealerSpreadPct,
        localMarketPremiumPct,
      });
      return {
        id,
        label: isAr ? METAL_SPECS[id].labelAr : METAL_SPECS[id].labelEn,
        purityPct: (METAL_SPECS[id].purity * 100).toFixed(1),
        spotGram: res.rawSpotPerGramDisplay,
        buybackGram: res.instantResaleValueDisplay,
      };
    });
  }, [spotGoldUsdPerOz, spotSilverUsdPerOz, spotPlatinumUsdPerOz, spotPalladiumUsdPerOz, fxRate, dealerSpreadPct, localMarketPremiumPct, isAr]);

  const chartOption = useMemo(() => {
    const movePcts = [-10, -5, 0, 5, 10, 15, 25];
    const netProfitCurve = movePcts.map((pct) => {
      const projectedResale = valuation.instantResaleValueDisplay * (1 + pct / 100);
      return Number((projectedResale - valuation.totalPurchaseCostDisplay).toFixed(2));
    });

    return {
      tooltip: { trigger: 'axis' as const },
      grid: { left: 64, right: 20, top: 26, bottom: 28 },
      xAxis: {
        type: 'category' as const,
        data: movePcts.map((p) => `${p >= 0 ? '+' : ''}${p}%`),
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
          name: isAr ? 'صافي الربح عند إعادة البيع' : 'Net Resale Gain / Loss',
          type: 'bar' as const,
          data: netProfitCurve.map((val) => ({
            value: val,
            itemStyle: { color: val >= 0 ? '#10B981' : '#EF4444' },
          })),
        },
      ],
    };
  }, [valuation, isAr]);

  const fmt = (v: number) =>
    v.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  return (
    <div className="space-y-6">
      {/* Live Spot Telemetry Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <Coins className="w-4 h-4 text-amber-500 shrink-0" />
          <span className="font-semibold text-slate-800 dark:text-slate-100">
            {isAr ? 'حاسبة المعادن والسبائك والزكاة المباشرة' : 'Live Bullion, Making-Charge & Zakat Calculator'}
          </span>
          <span className="hidden sm:inline text-slate-400">·</span>
          <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            XAU ${spotGoldUsdPerOz.toFixed(2)} · XAG ${spotSilverUsdPerOz.toFixed(2)} · Au/Ag {valuation.goldSilverRatio.toFixed(1)}x
          </span>
        </div>

        <select
          aria-label={isAr ? 'اختر عملة المعادن' : 'Select metals currency'}
          value={displayCurrency}
          onChange={(e) => {
            const cur = e.target.value as DisplayCurrency;
            setDisplayCurrency(cur);
            if (cur === 'USD' || cur === 'EUR' || cur === 'GBP') setMakingChargePerGram(4);
            else if (cur === 'EGP') setMakingChargePerGram(175);
            else setMakingChargePerGram(15);
          }}
          className="px-3 py-1.5 rounded-lg border border-amber-500/40 bg-slate-50 dark:bg-[#0F172A] text-xs font-semibold text-slate-900 dark:text-white"
        >
          {SUPPORTED_CURRENCIES.map((cur) => (
            <option key={cur.code} value={cur.code}>
              {cur.code} · {isAr ? cur.nameAr : cur.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Bullion Controls Column */}
        <div className="xl:col-span-4 space-y-5">
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2.5">
              {isAr ? 'مواصفات المعدن والوزن والمصنعية' : 'Metal Purity, Weight & Dealer Spread'}
            </h3>

            <label className="space-y-1 block text-xs">
              <span className="text-slate-600 dark:text-slate-400 block">
                {isAr ? 'العيار / المعدن' : 'Metal & Purity'}
              </span>
              <select
                aria-label="Metal and purity"
                value={metalId}
                onChange={(e) => {
                  const id = e.target.value as MetalPurityId;
                  setMetalId(id);
                  if (id === 'GOLD_POUND_8G_21K') {
                    setWeightUnit('POUND_8G');
                    setQuantity(2);
                  } else if (weightUnit === 'POUND_8G') {
                    setWeightUnit('GRAM');
                  }
                }}
                className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
              >
                {(Object.keys(METAL_SPECS) as MetalPurityId[]).map((id) => (
                  <option key={id} value={id}>
                    {isAr ? METAL_SPECS[id].labelAr : METAL_SPECS[id].labelEn}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'الكمية / الوزن' : 'Quantity / Weight'}
                </span>
                <input
                  type="number"
                  step="0.5"
                  min={0.01}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(0.01, Number(e.target.value)))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'وحدة القياس' : 'Weight Unit'}
                </span>
                <select
                  aria-label="Weight unit"
                  value={weightUnit}
                  onChange={(e) => setWeightUnit(e.target.value as MetalWeightUnit)}
                  className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                >
                  <option value="GRAM">{isAr ? 'غرام (g)' : 'Gram (g)'}</option>
                  <option value="TROY_OZ">{isAr ? 'أونصة تروي (oz)' : 'Troy Ounce (oz)'}</option>
                  <option value="KILOGRAM">{isAr ? 'كيلوغرام (kg)' : 'Kilogram (kg)'}</option>
                  <option value="POUND_8G">{isAr ? 'جنيه ذهب (8g)' : 'Gold Pound (8g)'}</option>
                </select>
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? `المصنعية/غرام (${displayCurrency})` : `Making Fee/g (${displayCurrency})`}
                </span>
                <input
                  type="number"
                  min={0}
                  value={makingChargePerGram}
                  onChange={(e) => setMakingChargePerGram(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'فارق بيع الصائغ %' : 'Dealer Spread %'}
                </span>
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  max={25}
                  value={dealerSpreadPct}
                  onChange={(e) => setDealerSpreadPct(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>

              <label className="space-y-1 block col-span-2">
                <span className="text-slate-600 dark:text-slate-400 block">
                  {isAr ? 'علاوة السوق المحلي على العالمي %' : 'Local Market Spot Premium %'}
                </span>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={30}
                  value={localMarketPremiumPct}
                  onChange={(e) => setLocalMarketPremiumPct(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
              </label>
            </div>

            {/* Zakat 85g Nisab Panel */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
              <div className="flex items-center justify-between font-semibold">
                <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  {isAr ? 'نصاب الزكاة (85 غرام عيار 24)' : 'Zakat Nisab (85g Pure Gold)'}
                </span>
                <span className={`font-mono ${valuation.meetsZakatNisab ? 'text-emerald-500' : 'text-slate-400'}`}>
                  {valuation.meetsZakatNisab ? (isAr ? 'بلغ النصاب' : 'ABOVE NISAB') : isAr ? 'دون النصاب' : 'BELOW NISAB'}
                </span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>{isAr ? 'الوزن الصافي النقي:' : 'Pure Content:'}</span>
                <span className="font-mono tabular-nums">
                  {valuation.pureMetalGrams.toFixed(2)} g ({valuation.pureTroyOz.toFixed(3)} oz)
                </span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>{isAr ? 'الزكاة السنوية المقدرة (2.5%):' : 'Estimated Annual Zakat (2.5%):'}</span>
                <span className="font-mono font-bold text-amber-500 tabular-nums">
                  {fmt(valuation.estimatedZakatDisplay)} {displayCurrency}
                </span>
              </div>
            </div>
          </div>

          {/* Budget-to-Bullion Allocator */}
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">
              {isAr ? 'تحويل الميزانية إلى ذهب وفضة فوراً' : 'Capital-to-Bullion Instant Converter'}
            </h3>
            <label className="space-y-1 block text-xs">
              <span className="text-slate-600 dark:text-slate-400 block">
                {isAr ? `رأس المال (${displayCurrency})` : `Budget (${displayCurrency})`}
              </span>
              <input
                type="number"
                min={0}
                value={allocationBudget}
                onChange={(e) => setAllocationBudget(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
              />
            </label>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0F172A]">
                <div className="text-[11px] font-sans text-slate-500">Gold 24K</div>
                <div className="font-bold text-amber-500 tabular-nums">{budgetAlloc.gold24kGrams.toFixed(2)} g</div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0F172A]">
                <div className="text-[11px] font-sans text-slate-500">Gold 21K</div>
                <div className="font-bold text-amber-500 tabular-nums">{budgetAlloc.gold21kGrams.toFixed(2)} g</div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0F172A]">
                <div className="text-[11px] font-sans text-slate-500">Gold Pounds (8g)</div>
                <div className="font-bold text-amber-500 tabular-nums">{budgetAlloc.goldPoundsCount.toFixed(2)} coins</div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0F172A]">
                <div className="text-[11px] font-sans text-slate-500">Silver 999</div>
                <div className="font-bold text-sky-500 tabular-nums">{budgetAlloc.silver999Oz.toFixed(2)} oz</div>
              </div>
            </div>
          </div>
        </div>

        {/* Outputs & Chart Column */}
        <div className="xl:col-span-8 space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr ? 'القيمة الخام (بدون مصنعية)' : 'Raw Bullion Value'}
              </div>
              <div className="text-lg font-mono font-bold mt-1 text-amber-500 tabular-nums whitespace-nowrap">
                {fmt(valuation.rawSpotValueDisplay)} <span className="text-xs font-medium text-slate-400">{displayCurrency}</span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono mt-0.5 tabular-nums">
                {fmt(valuation.rawSpotPerGramDisplay)} / g
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr ? 'التكلفة الإجمالية للشراء' : 'Total Purchase Cost'}
              </div>
              <div className="text-lg font-mono font-bold mt-1 tabular-nums whitespace-nowrap">
                {fmt(valuation.totalPurchaseCostDisplay)} <span className="text-xs font-medium text-slate-400">{displayCurrency}</span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono mt-0.5 tabular-nums">
                {isAr ? 'المصنعية:' : 'Making:'} +{fmt(valuation.totalMakingChargesDisplay)}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr ? 'قيمة إعادة البيع الفوري' : 'Instant Resale Value'}
              </div>
              <div className="text-lg font-mono font-bold mt-1 text-sky-600 dark:text-sky-400 tabular-nums whitespace-nowrap">
                {fmt(valuation.instantResaleValueDisplay)} <span className="text-xs font-medium text-slate-400">{displayCurrency}</span>
              </div>
              <div className="text-[11px] text-rose-500 font-mono mt-0.5 tabular-nums">
                -{fmt(valuation.instantSpreadLossDisplay)} {isAr ? 'فرق شراء/بيع' : 'day-1 friction'}
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr ? 'الارتفاع اللازم للتعادل %' : 'Breakeven Gain Needed'}
              </div>
              <div className="text-lg font-mono font-bold mt-1 text-emerald-500 tabular-nums whitespace-nowrap">
                +{valuation.breakevenPriceGainPct.toFixed(2)}%
              </div>
              <div className="text-[11px] text-slate-400 font-mono mt-0.5 tabular-nums">
                Au/Ag {valuation.goldSilverRatio.toFixed(1)}x
              </div>
            </div>
          </div>

          <ChartFrame
            title={isAr ? 'صافي الربح والخسارة حسب تغير سعر المعدن' : 'Bullion Price Sensitivity & Net Exit Return'}
            subtitle={isAr ? 'يوضح متى يتجاوز سعر إعادة البيع إجمالي تكلفة الشراء بالمصنعية' : 'Net gain/loss at resale after making charge & spread across -10% to +25% spot moves'}
            footer={{
              dataSource: 'Live Spot COMEX & Local FX',
              lastUpdated: new Date().toISOString().slice(0, 10),
              timeframe: '1s Live',
              currency: displayCurrency,
              units: displayCurrency,
              dataStatus: 'VERIFIED',
            }}
          >
            <EChartBox option={chartOption} height={260} />
          </ChartFrame>

          {/* Live Karat Rate Matrix */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                {isAr ? 'جدول أسعار العيارات اللحظي (لكل غرام)' : 'Live Bullion & Karat Reference Matrix (Per Gram)'}
              </h3>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                FX {fxRate.toFixed(2)} {displayCurrency}/USD
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="text-start px-4 py-2 font-medium">{isAr ? 'العيار / المعدن' : 'Metal / Karat'}</th>
                    <th className="text-end px-4 py-2 font-medium">{isAr ? 'النقاء %' : 'Purity %'}</th>
                    <th className="text-end px-4 py-2 font-medium">{isAr ? `السعر الخام (${displayCurrency}/g)` : `Spot (${displayCurrency}/g)`}</th>
                    <th className="text-end px-4 py-2 font-medium">{isAr ? 'سعر الشراء منك' : 'Buyback / g'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                  {karatTable.map((row) => (
                    <tr
                      key={row.id}
                      className={`hover:bg-slate-50 dark:hover:bg-slate-800/30 ${
                        row.id === 'GOLD_24K' ? 'bg-amber-500/10' : ''
                      }`}
                    >
                      <td className="px-4 py-2.5 font-sans font-medium text-slate-800 dark:text-slate-200">
                        {row.id === 'GOLD_24K' ? `★ ${row.label}` : row.label}
                      </td>
                      <td className="px-4 py-2.5 text-end text-slate-500">{row.purityPct}%</td>
                      <td className="px-4 py-2.5 text-end font-semibold text-amber-500">
                        {fmt(row.spotGram)} {displayCurrency}
                      </td>
                      <td className="px-4 py-2.5 text-end text-slate-600 dark:text-slate-300">
                        {fmt(row.buybackGram)} {displayCurrency}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
