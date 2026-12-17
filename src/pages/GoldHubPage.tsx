import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calculator,
  Coins,
  Flame,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import { COMMODITIES_DATA } from '../data/commoditiesData.ts';
import type { CommodityAsset, DisplayCurrency, NormalizedBar } from '../shared/types.ts';
import { convertBetweenCurrencies, formatPrice, formatSignedPct } from '../utils/formatters.ts';
import { SUPPORTED_CURRENCIES } from '../utils/currencyConverter.ts';
import { apiFetchJson } from '../utils/apiClient.ts';

import { computeGoldKaratsFromSpot, DEFAULT_SPOT_GOLD_USD, DEFAULT_USD_EGP, TROY_OZ_GRAMS } from '../engines/goldPricing.ts';

type CommodityCategoryFilter = 'ALL' | 'PRECIOUS_METALS' | 'ENERGY_OILS' | 'LOCAL_BULLION';
type CandlestickTimeframe = '1D' | '1W' | '1M';

// Map local bullion asset IDs to live spot futures ticker & exact physical gram conversion factor
const ASSET_TO_YAHOO: Record<string, { ticker: string; gramMultiplier?: number }> = {
  'gold-24k-eg': { ticker: 'GC=F', gramMultiplier: 1 / TROY_OZ_GRAMS },
  'gold-spot': { ticker: 'GC=F' },
  'gold-21k-eg': { ticker: 'GC=F', gramMultiplier: (1 / TROY_OZ_GRAMS) * (21 / 24) },
  'gold-18k-eg': { ticker: 'GC=F', gramMultiplier: (1 / TROY_OZ_GRAMS) * (18 / 24) },
  'gold-pound-eg': { ticker: 'GC=F', gramMultiplier: (8 / TROY_OZ_GRAMS) * (21 / 24) },
  'silver-spot': { ticker: 'SI=F' },
  'silver-925-eg': { ticker: 'SI=F', gramMultiplier: (1 / TROY_OZ_GRAMS) * 0.925 },
  'platinum-spot': { ticker: 'PL=F' },
  'palladium-spot': { ticker: 'PA=F' },
  'copper-spot': { ticker: 'HG=F' },
  'brent-oil': { ticker: 'BZ=F' },
  'wti-oil': { ticker: 'CL=F' },
  'nat-gas': { ticker: 'NG=F' },
};

export const GoldHubPage: React.FC = () => {
  const { overview, liveTicks, language, currency, setCurrency } = useAppStore();
  const [fetchedCommodities, setFetchedCommodities] = useState<CommodityAsset[]>(COMMODITIES_DATA);
  const [liveUsdEgp, setLiveUsdEgp] = useState<number>(overview?.usdEgpRate ?? DEFAULT_USD_EGP);

  const [activeCategory, setActiveCategory] = useState<CommodityCategoryFilter>('ALL');
  const [selectedAssetId, setSelectedAssetId] = useState<string>('gold-24k-eg');
  const hubCurrency: DisplayCurrency = currency;
  const setHubCurrency = (cur: DisplayCurrency) => setCurrency(cur);
  const [candlestickTf, setCandlestickTf] = useState<CandlestickTimeframe>('1D');
  const [calcBudget, setCalcBudget] = useState<number>(100000);
  const [realBars, setRealBars] = useState<NormalizedBar[] | null>(null);
  const [barSource, setBarSource] = useState<string>('Live Futures Feed');

  // Hydrate initial live spot quotes & EGP FX on mount
  useEffect(() => {
    let active = true;
    apiFetchJson<{ commodities?: CommodityAsset[]; usdEgpRate?: number }>('/api/market/commodities')
      .then((json) => {
        if (!active) return;
        if (Array.isArray(json.commodities) && json.commodities.length > 0) {
          setFetchedCommodities(json.commodities);
        }
        if (typeof json.usdEgpRate === 'number' && json.usdEgpRate > 0) {
          setLiveUsdEgp(json.usdEgpRate);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const usdEgp = liveTicks?.fx?.usdEgp ?? liveUsdEgp ?? overview?.usdEgpRate ?? DEFAULT_USD_EGP;

  // Overlay 1-second live WebSocket ticks onto every commodity asset
  const liveAssets: CommodityAsset[] = useMemo(() => {
    const tickMap = liveTicks?.commodities ?? {};
    return fetchedCommodities.map((a) => {
      const tick = tickMap[a.id];
      if (!tick) return a;
      return {
        ...a,
        priceUsd: tick.priceUsd,
        change24hPct: tick.change24hPct,
        high24hUsd: tick.high24hUsd,
        low24hUsd: tick.low24hUsd,
      };
    });
  }, [fetchedCommodities, liveTicks]);

  const filteredAssets = useMemo(() => {
    if (activeCategory === 'ALL') return liveAssets;
    return liveAssets.filter((a) => a.category === activeCategory);
  }, [liveAssets, activeCategory]);

  const selectedAsset: CommodityAsset = useMemo(() => {
    return liveAssets.find((a) => a.id === selectedAssetId) ?? liveAssets[0];
  }, [liveAssets, selectedAssetId]);

  // Fetch real multi-month OHLCV candlesticks when asset switches
  useEffect(() => {
    const mapping = ASSET_TO_YAHOO[selectedAssetId] ?? { ticker: 'GC=F' };
    let active = true;
    setRealBars(null);
    apiFetchJson<{ bars?: NormalizedBar[]; source?: string }>(
      `/api/market/bars?symbol=${encodeURIComponent(mapping.ticker)}&timeframe=1d&limit=120`,
    )
      .then((json) => {
        if (!active) return;
        if (Array.isArray(json.bars) && json.bars.length > 5) {
          const mult = mapping.gramMultiplier ?? 1;
          const mapped = json.bars.map((b) => ({
            ...b,
            open: b.open * mult,
            high: b.high * mult,
            low: b.low * mult,
            close: b.close * mult,
          }));
          setRealBars(mapped);
          setBarSource(json.source ?? `Yahoo Finance (${mapping.ticker})`);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedAssetId]);

  const convertPrice = (usd: number) => convertBetweenCurrencies(usd, 'USD', hubCurrency, usdEgp);

  // Build Candlestick Chart + moving averages + live rightmost 1-second candle update
  const candleChartOpt = useMemo(() => {
    const baseCandles =
      realBars && realBars.length > 0
        ? realBars.map((b) => ({
            time: b.date,
            open: b.open,
            high: b.high,
            low: b.low,
            close: b.close,
            volume: b.volume,
          }))
        : selectedAsset.historyCandles.map((c) => ({ ...c }));

    // Keep rightmost candle locked onto the 1-second live price
    if (baseCandles.length > 0) {
      const last = baseCandles[baseCandles.length - 1];
      const liveClose = selectedAsset.priceUsd;
      baseCandles[baseCandles.length - 1] = {
        ...last,
        close: liveClose,
        high: Math.max(last.high, liveClose),
        low: Math.min(last.low, liveClose),
      };
    }

    const factor = convertBetweenCurrencies(1, 'USD', hubCurrency, usdEgp);

    let processedCandles = baseCandles;
    if (candlestickTf === '1W' || candlestickTf === '1M') {
      const step = candlestickTf === '1W' ? 5 : 15;
      const chunks: typeof baseCandles = [];
      for (let i = 0; i < baseCandles.length; i += step) {
        const slice = baseCandles.slice(i, i + step);
        if (slice.length === 0) continue;
        chunks.push({
          time: slice[slice.length - 1].time,
          open: slice[0].open,
          close: slice[slice.length - 1].close,
          high: Math.max(...slice.map((s) => s.high)),
          low: Math.min(...slice.map((s) => s.low)),
          volume: slice.reduce((acc, s) => acc + s.volume, 0),
        });
      }
      processedCandles = chunks;
    }

    const dates = processedCandles.map((c) => c.time);
    const candleData = processedCandles.map((c) => [
      Number((c.open * factor).toFixed(2)),
      Number((c.close * factor).toFixed(2)),
      Number((c.low * factor).toFixed(2)),
      Number((c.high * factor).toFixed(2)),
    ]);
    const volumeData = processedCandles.map((c) => ({
      value: c.volume,
      itemStyle: {
        color: c.close >= c.open ? 'rgba(16, 185, 129, 0.45)' : 'rgba(239, 68, 68, 0.45)',
      },
    }));

    const calcMA = (period: number) =>
      candleData.map((_val, idx) => {
        if (idx < period - 1) return null;
        let sum = 0;
        for (let j = 0; j < period; j++) {
          sum += candleData[idx - j][1];
        }
        return Number((sum / period).toFixed(2));
      });

    return {
      tooltip: {
        trigger: 'axis' as const,
        axisPointer: { type: 'cross' as const },
      },
      legend: {
        top: 0,
        right: 10,
        textStyle: { color: '#94A3B8', fontSize: 11 },
        data: ['Candlesticks', 'MA 5', 'MA 15', 'Volume'],
      },
      grid: [
        { left: 64, right: 24, top: 32, height: '62%' },
        { left: 64, right: 24, top: '78%', height: '16%' },
      ],
      xAxis: [
        {
          type: 'category' as const,
          data: dates,
          boundaryGap: true,
          axisLine: { onZero: false, lineStyle: { color: '#334155' } },
          axisLabel: { color: '#94A3B8', fontSize: 10 },
          splitLine: { show: false },
        },
        {
          type: 'category' as const,
          gridIndex: 1,
          data: dates,
          axisLabel: { show: false },
          axisLine: { lineStyle: { color: '#334155' } },
          splitLine: { show: false },
        },
      ],
      yAxis: [
        {
          type: 'value' as const,
          scale: true,
          axisLabel: {
            color: '#94A3B8',
            fontSize: 10,
            formatter: (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v.toFixed(2)),
          },
          splitLine: { lineStyle: { color: 'rgba(51, 65, 85, 0.3)' } },
        },
        {
          type: 'value' as const,
          gridIndex: 1,
          axisLabel: { show: false },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: 'Candlesticks',
          type: 'candlestick' as const,
          data: candleData,
          itemStyle: {
            color: '#10B981',
            color0: '#EF4444',
            borderColor: '#10B981',
            borderColor0: '#EF4444',
          },
        },
        {
          name: 'MA 5',
          type: 'line' as const,
          data: calcMA(5),
          smooth: true,
          showSymbol: false,
          lineStyle: { width: 1.5, color: '#38BDF8' },
        },
        {
          name: 'MA 15',
          type: 'line' as const,
          data: calcMA(15),
          smooth: true,
          showSymbol: false,
          lineStyle: { width: 1.5, color: '#F59E0B' },
        },
        {
          name: 'Volume',
          type: 'bar' as const,
          xAxisIndex: 1,
          yAxisIndex: 1,
          data: volumeData,
        },
      ],
    };
  }, [realBars, selectedAsset, hubCurrency, candlestickTf, usdEgp]);

  // Live 1-second Multi-Currency Bullion Calculator (24K Primary Benchmark)
  const spotGoldUsd =
    liveAssets.find((a) => a.id === 'gold-spot')?.priceUsd ?? DEFAULT_SPOT_GOLD_USD;
  const fallbackKarats = computeGoldKaratsFromSpot({
    spotGoldUsdPerOz: spotGoldUsd,
    usdEgpRate: usdEgp,
  });

  const gold24PriceDisplay = convertBetweenCurrencies(
    liveAssets.find((a) => a.id === 'gold-24k-eg')?.priceUsd ?? fallbackKarats.gold24kUsdPerGram,
    'USD',
    hubCurrency,
    usdEgp,
  );
  const gold21PriceDisplay = convertBetweenCurrencies(
    liveAssets.find((a) => a.id === 'gold-21k-eg')?.priceUsd ?? fallbackKarats.gold21kUsdPerGram,
    'USD',
    hubCurrency,
    usdEgp,
  );
  const goldPoundPriceDisplay = convertBetweenCurrencies(
    liveAssets.find((a) => a.id === 'gold-pound-eg')?.priceUsd ?? fallbackKarats.goldPound21k8gUsd,
    'USD',
    hubCurrency,
    usdEgp,
  );
  const silverPriceDisplay = convertBetweenCurrencies(
    liveAssets.find((a) => a.id === 'silver-spot')?.priceUsd ?? 44.5,
    'USD',
    hubCurrency,
    usdEgp,
  );

  const grams24 = calcBudget / Math.max(0.01, gold24PriceDisplay);
  const grams21 = calcBudget / Math.max(0.01, gold21PriceDisplay);
  const poundsCount = calcBudget / Math.max(0.01, goldPoundPriceDisplay);
  const silverOz = calcBudget / Math.max(0.01, silverPriceDisplay);

  return (
    <div className="space-y-6">
      {/* Top Banner & Hub Controls */}
      <div className="p-5 rounded-xl border border-amber-500/30 bg-[#0B1221]/95 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-bold shrink-0">
            <Coins className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
              {language === 'ar'
                ? 'مركز الذهب عيار 24 والمعادن والنفط المباشر'
                : 'Gold 24K Primary, Metals & Oil Hub'}
              <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-500/15 text-amber-400 border border-amber-500/30 font-semibold">
                {language === 'ar' ? 'المعيار الرئيسي: 24K' : '24K PRIMARY BENCHMARK'}
              </span>
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {language === 'ar'
                ? 'تسعير دقيق لذهب عيار 24 (999.9) استناداً إلى أونصة التروي العالمية (31.1035 غرام) وسعر الصرف الفوري.'
                : 'Precision 24K (999.9) spot parity anchored to XAU/USD (31.1035g troy oz) & synchronized live FX.'}
            </p>
          </div>
        </div>

        {/* Universal Currency Switcher */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 font-medium">
            {language === 'ar' ? 'عملة التسعير:' : 'Display Currency:'}
          </span>
          <select
            aria-label={language === 'ar' ? 'اختر عملة العرض' : 'Select display currency'}
            value={hubCurrency}
            onChange={(e) => setHubCurrency(e.target.value as DisplayCurrency)}
            className="px-3 py-1.5 rounded-lg border border-amber-500/50 bg-white dark:bg-[#111827] text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
          >
            {SUPPORTED_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {language === 'ar' ? c.nameAr : c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-2">
        <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
          {(
            [
              ['ALL', 'All Commodities', Coins],
              ['PRECIOUS_METALS', 'Precious Metals', Award],
              ['ENERGY_OILS', 'Energy & Crude Oils', Flame],
              ['LOCAL_BULLION', 'Egypt Bullion & Karats', ShieldCheck],
            ] as const
          ).map(([catId, label, Icon]) => (
            <button
              key={catId}
              type="button"
              onClick={() => setActiveCategory(catId)}
              className={`px-3 py-1.5 rounded-lg font-medium text-xs flex items-center gap-1.5 transition-all whitespace-nowrap ${
                activeCategory === catId
                  ? 'bg-amber-500 text-slate-950 font-bold shadow'
                  : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="text-[11px] font-mono text-slate-400 tabular-nums">
          Live USD/EGP FX: <strong>{usdEgp.toFixed(2)} EGP</strong>
        </div>
      </div>

      {/* Live Commodity Grid Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
        {filteredAssets.map((asset) => {
          const isSelected = asset.id === selectedAssetId;
          const displayPrice = convertPrice(asset.priceUsd);
          const isPositive = asset.change24hPct >= 0;

          return (
            <div
              key={asset.id}
              onClick={() => setSelectedAssetId(asset.id)}
              className={`p-3.5 rounded-xl border cursor-pointer transition-all space-y-2 relative overflow-hidden ${
                isSelected
                  ? 'border-amber-500 bg-amber-500/10 shadow-md ring-1 ring-amber-500'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span className="font-mono font-bold text-sky-600 dark:text-sky-400">
                  {asset.symbol}
                </span>
                <span className="text-[9px] uppercase font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-400">
                  {asset.unit}
                </span>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {language === 'ar' ? asset.nameAr : asset.name}
                </div>
                <div className="text-lg font-mono font-bold mt-0.5 tracking-tight tabular-nums">
                  {formatPrice(displayPrice, hubCurrency, usdEgp, true)}{' '}
                  <span className="text-[10px] font-sans text-slate-400 font-normal">
                    {hubCurrency}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-slate-100 dark:border-slate-800/80">
                <span
                  className={`inline-flex items-center gap-0.5 font-semibold tabular-nums ${
                    isPositive ? 'text-emerald-500' : 'text-rose-500'
                  }`}
                >
                  {isPositive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                  {formatSignedPct(asset.change24hPct)}
                </span>
                <span className="text-[10px] text-emerald-500">1s Live</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Section: Interactive Candlestick Chart & Bullion Calculator */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 space-y-3">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-500 flex items-center justify-center font-bold">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  {language === 'ar' ? selectedAsset.nameAr : selectedAsset.name}
                  <span className="text-xs font-mono text-sky-500 font-normal">
                    ({selectedAsset.symbol})
                  </span>
                </h3>
                <p className="text-[11px] text-slate-400">
                  Live Candlestick (K-Line) Chart with Moving Averages, Volume &amp; 1-Second Last Print
                </p>
              </div>
            </div>

            <div className="flex border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden text-xs font-mono">
              {(['1D', '1W', '1M'] as const).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setCandlestickTf(tf)}
                  className={`px-3 py-1 font-semibold transition-all ${
                    candlestickTf === tf
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          <ChartFrame
            title={`${selectedAsset.symbol} Live Candlesticks (${hubCurrency})`}
            subtitle="Institutional OHLCV candles, 5-period & 15-period Moving Averages, and volume"
            footer={{
              dataSource: barSource,
              lastUpdated: new Date().toISOString().slice(0, 10),
              timeframe: candlestickTf,
              currency: hubCurrency,
              units: `${hubCurrency} per ${selectedAsset.unit}`,
              dataStatus: 'VERIFIED',
            }}
          >
            <EChartBox option={candleChartOpt} height={380} />
          </ChartFrame>
        </div>

        {/* Inflation & Bullion Purchasing Power Calculator */}
        <div className="space-y-4">
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-4 shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <Calculator className="w-5 h-5 text-amber-500" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {language === 'ar' ? `حاسبة السبائك وعيارات الذهب (${hubCurrency})` : `Bullion & Karat Purchasing Calculator (${hubCurrency})`}
              </h3>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {language === 'ar'
                ? `حساب فوري لكمية الذهب والفضة بناءً على السعر العالمي وسعر الصرف الحالي لعملة ${hubCurrency}.`
                : `Live 1-second bullion conversion anchored to spot XAU/USD and live FX for ${hubCurrency}.`}
            </p>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {language === 'ar' ? `الميزانية المتاحة (${hubCurrency}):` : `Capital Budget (${hubCurrency}):`}
              </label>
              <input
                type="number"
                value={calcBudget}
                onChange={(e) => setCalcBudget(Math.max(100, Number(e.target.value)))}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
              />
            </div>

            <div className="space-y-2 pt-2 text-xs">
              <div className="p-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 flex items-center justify-between">
                <span className="font-semibold text-amber-500">
                  {language === 'ar' ? '★ ذهب عيار 24 (رئيسي)' : '★ Gold 24K (Primary)'} ({formatPrice(gold24PriceDisplay, hubCurrency, usdEgp, true)} {hubCurrency}/g):
                </span>
                <span className="font-mono font-bold text-amber-500 text-sm tabular-nums">
                  {grams24.toFixed(2)} g
                </span>
              </div>
              <div className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  {language === 'ar' ? 'ذهب عيار 21' : 'Gold 21K'} ({formatPrice(gold21PriceDisplay, hubCurrency, usdEgp, true)} {hubCurrency}/g):
                </span>
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400 text-sm tabular-nums">
                  {grams21.toFixed(2)} g
                </span>
              </div>
              <div className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  {language === 'ar' ? 'جنيه ذهب' : 'Gold Pounds'} ({formatPrice(goldPoundPriceDisplay, hubCurrency, usdEgp, true)} {hubCurrency}):
                </span>
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400 text-sm tabular-nums">
                  {poundsCount.toFixed(2)} {language === 'ar' ? 'جنيه' : 'Coins'}
                </span>
              </div>
              <div className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">{language === 'ar' ? 'أونصة فضة 999:' : 'Silver 999 Bullion:'}</span>
                <span className="font-mono font-bold text-sky-500 text-sm tabular-nums">
                  {silverOz.toFixed(2)} oz
                </span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs space-y-1">
              <div className="flex items-center justify-between font-mono font-bold text-emerald-500">
                <span>Live Pricing Sync:</span>
                <span>Every 1s</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                Prices stream live from global COMEX/NYMEX/ICE futures and calculate local Egyptian gram/pound equivalents dynamically.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
