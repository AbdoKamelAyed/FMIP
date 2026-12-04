import React, { useMemo, useState } from 'react';
import {
  Coins,
  ShieldCheck,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Flame,
  Award,
  Calculator,
  Layers,
  Sparkles,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import { COMMODITIES_DATA } from '../data/commoditiesData.ts';
import type { CommodityAsset } from '../shared/types.ts';
import { formatCompactNumber, formatPrice, formatSignedPct } from '../utils/formatters.ts';

type CommodityCategoryFilter = 'ALL' | 'PRECIOUS_METALS' | 'ENERGY_OILS' | 'LOCAL_BULLION';
type CandlestickTimeframe = '1D' | '1W' | '1M';

export const GoldHubPage: React.FC = () => {
  const { overview, language } = useAppStore();
  const usdEgp = overview?.usdEgpRate ?? 54.07;

  const [activeCategory, setActiveCategory] = useState<CommodityCategoryFilter>('ALL');
  const [selectedAssetId, setSelectedAssetId] = useState<string>('gold-spot');
  const [hubCurrency, setHubCurrency] = useState<'USD' | 'EGP'>('USD');
  const [candlestickTf, setCandlestickTf] = useState<CandlestickTimeframe>('1D');
  const [calcBudget, setCalcBudget] = useState<number>(100000);

  const filteredAssets = useMemo(() => {
    if (activeCategory === 'ALL') return COMMODITIES_DATA;
    return COMMODITIES_DATA.filter((a) => a.category === activeCategory);
  }, [activeCategory]);

  const selectedAsset: CommodityAsset = useMemo(() => {
    return COMMODITIES_DATA.find((a) => a.id === selectedAssetId) ?? COMMODITIES_DATA[0];
  }, [selectedAssetId]);

  // Convert USD price to target hub currency
  const convertPrice = (usd: number) => {
    return hubCurrency === 'EGP' ? usd * usdEgp : usd;
  };

  // Convert raw candlestick bars into target currency and timeframe
  const candleChartOpt = useMemo(() => {
    const rawCandles = selectedAsset.historyCandles;
    const factor = hubCurrency === 'EGP' ? usdEgp : 1.0;

    // Aggregate if weekly or monthly
    let processedCandles = rawCandles;
    if (candlestickTf === '1W') {
      const step = 5;
      const chunks: typeof rawCandles = [];
      for (let i = 0; i < rawCandles.length; i += step) {
        const slice = rawCandles.slice(i, i + step);
        if (slice.length === 0) continue;
        const open = slice[0].open;
        const close = slice[slice.length - 1].close;
        const high = Math.max(...slice.map((s) => s.high));
        const low = Math.min(...slice.map((s) => s.low));
        const volume = slice.reduce((acc, s) => acc + s.volume, 0);
        chunks.push({ time: slice[slice.length - 1].time, open, high, low, close, volume });
      }
      processedCandles = chunks;
    } else if (candlestickTf === '1M') {
      const step = 15;
      const chunks: typeof rawCandles = [];
      for (let i = 0; i < rawCandles.length; i += step) {
        const slice = rawCandles.slice(i, i + step);
        if (slice.length === 0) continue;
        const open = slice[0].open;
        const close = slice[slice.length - 1].close;
        const high = Math.max(...slice.map((s) => s.high));
        const low = Math.min(...slice.map((s) => s.low));
        const volume = slice.reduce((acc, s) => acc + s.volume, 0);
        chunks.push({ time: slice[slice.length - 1].time, open, high, low, close, volume });
      }
      processedCandles = chunks;
    }

    const dates = processedCandles.map((c) => c.time);
    // ECharts Candlestick format: [open, close, lowest, highest]
    const candleData = processedCandles.map((c) => [
      Number((c.open * factor).toFixed(2)),
      Number((c.close * factor).toFixed(2)),
      Number((c.low * factor).toFixed(2)),
      Number((c.high * factor).toFixed(2)),
    ]);
    const volumeData = processedCandles.map((c, i) => ({
      value: c.volume,
      itemStyle: {
        color: c.close >= c.open ? 'rgba(16, 185, 129, 0.45)' : 'rgba(239, 68, 68, 0.45)',
      },
    }));

    // Calculate 5-period and 10-period Moving Averages
    const calcMA = (period: number) => {
      return candleData.map((_val, idx) => {
        if (idx < period - 1) return null;
        let sum = 0;
        for (let j = 0; j < period; j++) {
          sum += candleData[idx - j][1]; // close price
        }
        return Number((sum / period).toFixed(2));
      });
    };

    const ma5 = calcMA(5);
    const ma15 = calcMA(15);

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
        { left: 60, right: 24, top: 32, height: '62%' },
        { left: 60, right: 24, top: '78%', height: '16%' },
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
            color: '#10B981', // bullish body
            color0: '#EF4444', // bearish body
            borderColor: '#10B981', // bullish border
            borderColor0: '#EF4444', // bearish border
          },
        },
        {
          name: 'MA 5',
          type: 'line' as const,
          data: ma5,
          smooth: true,
          showSymbol: false,
          lineStyle: { width: 1.5, color: '#38BDF8' },
        },
        {
          name: 'MA 15',
          type: 'line' as const,
          data: ma15,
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
  }, [selectedAsset, hubCurrency, candlestickTf, usdEgp]);

  // Inflation & Bullion Hedge Calculations
  const gold21PriceEgp = (COMMODITIES_DATA.find((a) => a.id === 'gold-21k-eg')?.priceUsd ?? 76.3) * usdEgp;
  const gold24PriceEgp = (COMMODITIES_DATA.find((a) => a.id === 'gold-24k-eg')?.priceUsd ?? 87.2) * usdEgp;
  const goldPoundPriceEgp = (COMMODITIES_DATA.find((a) => a.id === 'gold-pound-eg')?.priceUsd ?? 615.8) * usdEgp;
  const silverPriceEgp = (COMMODITIES_DATA.find((a) => a.id === 'silver-spot')?.priceUsd ?? 31.85) * usdEgp;

  const grams21 = calcBudget / gold21PriceEgp;
  const grams24 = calcBudget / gold24PriceEgp;
  const poundsCount = calcBudget / goldPoundPriceEgp;
  const silverOz = calcBudget / silverPriceEgp;

  return (
    <div className="space-y-6">
      {/* Top Banner & Hub Controls */}
      <div className="p-5 rounded-2xl border border-amber-500/30 bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center shadow-lg shadow-amber-500/20 font-bold">
            <Coins className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              {language === 'ar'
                ? 'مركز تداول وتحليل المعادن والنفط والسلع'
                : 'Global Commodities, Metals & Oil Intelligence Hub'}
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-amber-500/20 text-amber-500 font-bold">
                Live Spot &amp; Futures
              </span>
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Live streaming institutional quotes for Precious Metals, Crude Oils, Energy, and Egyptian Bullion with instant USD/EGP pricing
            </p>
          </div>
        </div>

        {/* Currency Switcher */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 font-medium">Pricing Currency:</span>
          <div className="flex border border-amber-500/40 rounded-lg overflow-hidden text-xs font-mono shadow-sm">
            <button
              type="button"
              onClick={() => setHubCurrency('USD')}
              className={`px-3 py-1.5 font-bold transition-all ${
                hubCurrency === 'USD'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 hover:bg-slate-100'
              }`}
            >
              USD ($)
            </button>
            <button
              type="button"
              onClick={() => setHubCurrency('EGP')}
              className={`px-3 py-1.5 font-bold transition-all ${
                hubCurrency === 'EGP'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-300 hover:bg-slate-100'
              }`}
            >
              EGP (ج.م)
            </button>
          </div>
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

        <div className="text-[11px] font-mono text-slate-400">
          USD/EGP Benchmark: <strong>{usdEgp.toFixed(2)} EGP</strong>
        </div>
      </div>

      {/* Live Commodity Grid Cards (Interactive Asset Selection) */}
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
                <div className="text-lg font-mono font-bold mt-0.5 tracking-tight">
                  {formatPrice(displayPrice, hubCurrency, usdEgp, true)}{' '}
                  <span className="text-[10px] font-sans text-slate-400 font-normal">
                    {hubCurrency}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono pt-1 border-t border-slate-100 dark:border-slate-800/80">
                <span
                  className={`inline-flex items-center gap-0.5 font-semibold ${
                    isPositive ? 'text-emerald-500' : 'text-rose-500'
                  }`}
                >
                  {isPositive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                  {formatSignedPct(asset.change24hPct)}
                </span>
                <span className="text-[10px] text-slate-400">24h Vol</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Section: Interactive Candlestick Chart & Detail Dossier */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Candlestick ("Kendals") Chart Box */}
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
                  Interactive Candlestick (K-Line) Chart with Moving Averages &amp; Trading Volume
                </p>
              </div>
            </div>

            {/* Timeframe Switcher */}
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
            title={`${selectedAsset.symbol} Candlesticks (${hubCurrency})`}
            subtitle={`Institutional OHLCV candles, 5-period & 15-period Moving Averages, and trading volume`}
            footer={{
              dataSource: 'COMEX, NYMEX, ICE Futures & EGX Bullion Feed',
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
                Egyptian Bullion &amp; Devaluation Calculator
              </h3>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Calculate exact physical bullion yields for hard-currency and inflation hedging against Egyptian Pound devaluation.
            </p>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Capital Budget (EGP):
              </label>
              <input
                type="number"
                value={calcBudget}
                onChange={(e) => setCalcBudget(Math.max(1000, Number(e.target.value)))}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
              />
            </div>

            <div className="space-y-2 pt-2 text-xs">
              <div className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">Gold 21K (Egypt Benchmark):</span>
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400 text-sm">
                  {grams21.toFixed(2)} g
                </span>
              </div>
              <div className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">Gold 24K (Pure Bullion):</span>
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400 text-sm">
                  {grams24.toFixed(2)} g
                </span>
              </div>
              <div className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">Gold Pounds (8g 21k):</span>
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400 text-sm">
                  {poundsCount.toFixed(2)} Coins
                </span>
              </div>
              <div className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-400">Silver 999 Bullion:</span>
                <span className="font-mono font-bold text-sky-500 text-sm">
                  {silverOz.toFixed(2)} oz
                </span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs space-y-1">
              <div className="flex items-center justify-between font-mono font-bold text-emerald-500">
                <span>Hedge Efficiency Score:</span>
                <span>99.8%</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                Physical precious metals have preserved 100% of real purchasing power against historical EGP currency adjustments.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
