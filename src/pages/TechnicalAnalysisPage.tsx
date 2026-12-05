import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import { StockSearchBar } from '../components/common/StockSearchBar.tsx';
import {
  LightweightPriceChart,
  type PriceChartStyle,
} from '../components/charts/LightweightPriceChart.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import {
  transformToKagi,
  transformToPointAndFigure,
  transformToRenko,
  transformToThreeLineBreak,
} from '../engines/technicalAnalysis.ts';
import { computeVolumeProfileBins } from '../engines/sessionConclusion.ts';
import {
  formatCompactNumber,
  formatRegionalCompact,
  formatRegionalPrice,
  formatSignedPct,
} from '../utils/formatters.ts';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';
import { computeMarketSchedule } from '../engines/marketCalendar.ts';
import type {
  NormalizedBar,
  OrderBookMicrostructurePayload,
  PriceStructureLevels,
  StockSnapshot,
  TechnicalIndicatorPoint,
} from '../shared/types.ts';

type SpecializedMode =
  | 'STANDARD'
  | 'RENKO'
  | 'KAGI'
  | 'THREE_LINE_BREAK'
  | 'PNF'
  | 'VOLUME_PROFILE';

type SubIndicatorMode =
  | 'RSI'
  | 'MACD'
  | 'ADX'
  | 'STOCH'
  | 'STOCH_RSI'
  | 'BB_PCTB'
  | 'CCI'
  | 'WILLR'
  | 'ROC'
  | 'ATR'
  | 'OBV'
  | 'MFI';

export const TechnicalAnalysisPage: React.FC = () => {
  const {
    stocks,
    overview,
    liveTicks,
    marketRegion,
    chartSymbol,
    timeframe,
    currency,
    setChartSymbol,
    setTimeframe,
  } = useAppStore();
  const usdEgp = liveTicks?.fx?.usdEgp ?? overview?.usdEgpRate ?? 54.07;
  const regionProfile = INTERNATIONAL_MARKETS[marketRegion] ?? INTERNATIONAL_MARKETS.EGX;
  const marketSched = useMemo(() => computeMarketSchedule(marketRegion, new Date()), [marketRegion]);
  const activeStock = useMemo(() => {
    const found = stocks.find((s) => s.symbol === chartSymbol);
    if (!found) return undefined;
    const tk = liveTicks?.equities?.[found.symbol];
    return tk ? { ...found, close: tk.close, changePercent: tk.changePercent, volume: tk.volume } : found;
  }, [stocks, chartSymbol, liveTicks]);
  const nativeCur = activeStock?.currency ?? (marketRegion === 'EGX' ? 'EGP' : regionProfile.currencyCode);

  const [chartStyle, setChartStyle] = useState<PriceChartStyle>('CANDLESTICK');
  const [specMode, setSpecMode] = useState<SpecializedMode>('STANDARD');
  const [subMode, setSubMode] = useState<SubIndicatorMode>('RSI');
  const [overlays, setOverlays] = useState({
    sma20: true,
    ema50: true,
    ema200: false,
    bollinger: false,
    vwap: false,
    supertrend: false,
    psar: false,
    ichimoku: false,
    levels: true,
    fib: false,
  });

  const [bars, setBars] = useState<NormalizedBar[]>([]);
  const [indicators, setIndicators] = useState<TechnicalIndicatorPoint[]>([]);
  const [structure, setStructure] = useState<PriceStructureLevels | null>(null);
  const [barsAvailable, setBarsAvailable] = useState(true);
  const [fallbackSnap, setFallbackSnap] = useState<StockSnapshot | null>(null);
  const [msg, setMsg] = useState('');
  const [source, setSource] = useState('Live Market Feed');
  const [loadingBars, setLoadingBars] = useState(false);

  const [microstructure, setMicrostructure] = useState<OrderBookMicrostructurePayload | null>(null);
  const [loadingOrderbook, setLoadingOrderbook] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingBars(true);
    setBars([]);
    fetch(`/api/market/bars?symbol=${encodeURIComponent(chartSymbol)}&timeframe=${timeframe}&limit=400`)
      .then((r) => r.json())
      .then((json) => {
        if (!active) return;
        setBarsAvailable(Boolean(json.barsAvailable));
        setBars(json.bars ?? []);
        setIndicators(json.indicators ?? []);
        setStructure(json.structure ?? null);
        setFallbackSnap(json.snapshotFallback ?? null);
        setMsg(json.message ?? '');
        setSource(json.source ?? 'Local Archive');
      })
      .catch(() => {
        if (active) setBarsAvailable(false);
      })
      .finally(() => {
        if (active) setLoadingBars(false);
      });
    return () => {
      active = false;
    };
  }, [chartSymbol, timeframe]);

  const loadOrderbook = async () => {
    setLoadingOrderbook(true);
    try {
      const res = await fetch(`/api/market/orderbook/${encodeURIComponent(chartSymbol)}`);
      if (res.ok) {
        const json = (await res.json()) as OrderBookMicrostructurePayload;
        setMicrostructure(json);
      } else {
        setMicrostructure(null);
      }
    } catch {
      setMicrostructure(null);
    } finally {
      setLoadingOrderbook(false);
    }
  };

  useEffect(() => {
    void loadOrderbook();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chartSymbol]);

  const specializedOption = useMemo(() => {
    if (bars.length === 0 || specMode === 'STANDARD') return null;

    if (specMode === 'VOLUME_PROFILE') {
      const { bins: vp, valueAreaLow, valueAreaHigh } = computeVolumeProfileBins(bars.slice(-160), 18);
      return {
        tooltip: {
          trigger: 'axis' as const,
          axisPointer: { type: 'shadow' as const },
        },
        legend: { top: 0, textStyle: { color: '#94A3B8' } },
        grid: { left: 72, right: 24, top: 34, bottom: 26 },
        xAxis: {
          type: 'value' as const,
          axisLabel: {
            fontSize: 10,
            formatter: (v: number) => formatCompactNumber(v),
          },
        },
        yAxis: {
          type: 'category' as const,
          data: vp.map((b) => {
            const inVa =
              valueAreaLow !== null &&
              valueAreaHigh !== null &&
              b.priceMid >= valueAreaLow &&
              b.priceMid <= valueAreaHigh;
            return `${b.priceMid.toFixed(2)}${b.isPoc ? ' (POC)' : inVa ? ' *' : ''}`;
          }),
          axisLabel: { fontSize: 10 },
        },
        series: [
          {
            name: 'Up-Bar Vol',
            type: 'bar' as const,
            stack: 'vp',
            data: vp.map((b) => ({
              value: Math.round(b.upVolume),
              itemStyle: { color: b.isPoc ? '#F59E0B' : '#10B981' },
            })),
          },
          {
            name: 'Down-Bar Vol',
            type: 'bar' as const,
            stack: 'vp',
            data: vp.map((b) => ({
              value: Math.round(b.downVolume),
              itemStyle: { color: b.isPoc ? '#D97706' : '#EF4444' },
            })),
          },
        ],
      };
    }

    if (specMode === 'RENKO') {
      const bricks = transformToRenko(bars).slice(-60);
      return {
        tooltip: { trigger: 'axis' as const },
        grid: { left: 52, right: 20, top: 20, bottom: 28 },
        xAxis: { type: 'category' as const, data: bricks.map((b) => b.date) },
        yAxis: { type: 'value' as const, scale: true },
        series: [
          {
            type: 'custom' as const,
            renderItem: (
              _params: unknown,
              api: {
                value: (idx: number) => number;
                coord: (pt: [number, number]) => [number, number];
              },
            ) => {
              const xIdx = api.value(0);
              const open = api.value(1);
              const close = api.value(2);
              const yOpen = api.coord([xIdx, open])[1];
              const yClose = api.coord([xIdx, close])[1];
              const xCenter = api.coord([xIdx, open])[0];
              return {
                type: 'rect',
                shape: {
                  x: xCenter - 5,
                  y: Math.min(yOpen, yClose),
                  width: 10,
                  height: Math.max(3, Math.abs(yClose - yOpen)),
                },
                style: { fill: close >= open ? '#10B981' : '#EF4444' },
              };
            },
            data: bricks.map((b, idx) => [idx, b.open, b.close]),
          },
        ],
      };
    }

    if (specMode === 'THREE_LINE_BREAK') {
      const tlb = transformToThreeLineBreak(bars).slice(-60);
      return {
        tooltip: { trigger: 'axis' as const },
        grid: { left: 52, right: 20, top: 20, bottom: 28 },
        xAxis: { type: 'category' as const, data: tlb.map((b) => b.date) },
        yAxis: { type: 'value' as const, scale: true },
        series: [
          {
            type: 'bar' as const,
            data: tlb.map((b) => ({
              value: b.close,
              itemStyle: { color: b.direction === 'UP' ? '#10B981' : '#EF4444' },
            })),
          },
        ],
      };
    }

    if (specMode === 'KAGI') {
      const kagi = transformToKagi(bars, 3).slice(-80);
      return {
        tooltip: { trigger: 'axis' as const },
        grid: { left: 52, right: 20, top: 20, bottom: 28 },
        xAxis: { type: 'category' as const, data: kagi.map((k) => k.date) },
        yAxis: { type: 'value' as const, scale: true },
        series: [
          {
            type: 'line' as const,
            step: 'end' as const,
            data: kagi.map((k) => k.value),
            lineStyle: { width: 2.5, color: '#0EA5E9' },
          },
        ],
      };
    }

    const pnf = transformToPointAndFigure(bars).slice(-40);
    return {
      tooltip: { trigger: 'axis' as const },
      grid: { left: 52, right: 20, top: 20, bottom: 28 },
      xAxis: { type: 'category' as const, data: pnf.map((c) => `${c.type}#${c.column}`) },
      yAxis: { type: 'value' as const, scale: true },
      series: [
        {
          type: 'bar' as const,
          data: pnf.map((c) => ({
            value: c.high,
            itemStyle: { color: c.type === 'X' ? '#10B981' : '#EF4444' },
          })),
        },
      ],
    };
  }, [bars, specMode]);

  const subIndicatorOption = useMemo(() => {
    const dates = indicators.map((p) => p.date);
    if (subMode === 'MACD') {
      return {
        tooltip: { trigger: 'axis' as const },
        grid: { left: 52, right: 20, top: 20, bottom: 24 },
        xAxis: { type: 'category' as const, data: dates },
        yAxis: { type: 'value' as const },
        series: [
          { name: 'MACD', type: 'line' as const, showSymbol: false, data: indicators.map((p) => p.macd), itemStyle: { color: '#0EA5E9' } },
          { name: 'Signal', type: 'line' as const, showSymbol: false, data: indicators.map((p) => p.macdSignal), itemStyle: { color: '#F59E0B' } },
          {
            name: 'Hist',
            type: 'bar' as const,
            data: indicators.map((p) => ({
              value: p.macdHist,
              itemStyle: { color: (p.macdHist ?? 0) >= 0 ? '#10B981' : '#EF4444' },
            })),
          },
        ],
      };
    }
    if (subMode === 'ADX') {
      return {
        tooltip: { trigger: 'axis' as const },
        grid: { left: 52, right: 20, top: 20, bottom: 24 },
        xAxis: { type: 'category' as const, data: dates },
        yAxis: { type: 'value' as const },
        series: [
          { name: 'ADX14', type: 'line' as const, showSymbol: false, data: indicators.map((p) => p.adx14), itemStyle: { color: '#A855F7' } },
          { name: '+DI', type: 'line' as const, showSymbol: false, data: indicators.map((p) => p.plusDi14), itemStyle: { color: '#10B981' } },
          { name: '-DI', type: 'line' as const, showSymbol: false, data: indicators.map((p) => p.minusDi14), itemStyle: { color: '#EF4444' } },
        ],
      };
    }
    if (subMode === 'STOCH') {
      return {
        tooltip: { trigger: 'axis' as const },
        grid: { left: 52, right: 20, top: 20, bottom: 24 },
        xAxis: { type: 'category' as const, data: dates },
        yAxis: { type: 'value' as const, min: 0, max: 100 },
        series: [
          { name: '%K', type: 'line' as const, showSymbol: false, data: indicators.map((p) => p.stochK), itemStyle: { color: '#0EA5E9' } },
          { name: '%D', type: 'line' as const, showSymbol: false, data: indicators.map((p) => p.stochD), itemStyle: { color: '#F59E0B' } },
        ],
      };
    }
    const keyMap: Record<
      Exclude<SubIndicatorMode, 'MACD' | 'ADX' | 'STOCH'>,
      (p: TechnicalIndicatorPoint) => number | null
    > = {
      RSI: (p) => p.rsi14,
      STOCH_RSI: (p) => p.stochRsiK ?? null,
      BB_PCTB: (p) => p.bbPctB ?? null,
      CCI: (p) => p.cci20,
      WILLR: (p) => p.williamsR14,
      ROC: (p) => p.roc12,
      ATR: (p) => p.atr14,
      OBV: (p) => p.obv,
      MFI: (p) => p.mfi14,
    };
    return {
      tooltip: { trigger: 'axis' as const },
      grid: { left: 56, right: 20, top: 20, bottom: 24 },
      xAxis: { type: 'category' as const, data: dates },
      yAxis: { type: 'value' as const, scale: true },
      series: [
        {
          name: subMode,
          type: 'line' as const,
          showSymbol: false,
          data: indicators.map(keyMap[subMode]),
          itemStyle: { color: '#0EA5E9' },
        },
      ],
    };
  }, [indicators, subMode]);

  const lastInd = indicators[indicators.length - 1];
  const vpBins = microstructure?.volumeProfile ?? [];
  const pocBin = vpBins.find((b) => b.isPoc);

  return (
    <div className="space-y-6">
      {/* Instrument Header with Company Logo & Universal Code Search */}
      <div className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CompanyLogo
              code={chartSymbol.replace(/\.(EGX|INDX|FOREX|US|SR|DFM|ADX|SS|SZ|HK|NS|BO)$/, '')}
              symbol={chartSymbol}
              name={activeStock?.name}
              logoid={activeStock?.logoid}
              size="md"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-sky-600 dark:text-sky-400">
                  {chartSymbol}
                </span>
                {activeStock && (
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {activeStock.name} · {activeStock.sector}
                  </span>
                )}
              </div>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                Close:{' '}
                <strong className="text-slate-900 dark:text-white">
                  {chartSymbol.includes('INDX')
                    ? `${(
                        liveTicks?.indices?.[chartSymbol]?.price ??
                        bars[bars.length - 1]?.close ??
                        0
                      ).toLocaleString('en-US', { maximumFractionDigits: 2 })} PTS`
                    : `${formatRegionalPrice(
                        activeStock?.close ??
                          microstructure?.topOfBook?.last ??
                          bars[bars.length - 1]?.close ??
                          null,
                        nativeCur,
                        currency,
                        usdEgp,
                      )} ${nativeCur === 'EGP' ? currency : ''}`}
                </strong>
                {(activeStock || liveTicks?.indices?.[chartSymbol]) && (
                  <span
                    className={`ms-2 ${
                      (liveTicks?.indices?.[chartSymbol]?.changePct ??
                        activeStock?.changePercent ??
                        microstructure?.topOfBook?.changePercent ??
                        0) >= 0
                        ? 'text-emerald-500'
                        : 'text-rose-500'
                    }`}
                  >
                    {formatSignedPct(
                      liveTicks?.indices?.[chartSymbol]?.changePct ??
                        activeStock?.changePercent ??
                        microstructure?.topOfBook?.changePercent ??
                        0,
                    )}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StockSearchBar
              mode="selector"
              value={chartSymbol}
              onSelect={setChartSymbol}
              includeBenchmarks={true}
              className="w-72"
            />

            <div className="inline-flex border border-slate-200 dark:border-slate-700 rounded overflow-hidden">
              {(['1h', '1d', '1w', '1m'] as const).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  className={`px-2.5 py-1.5 text-xs font-mono ${
                    timeframe === tf
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {tf.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Chart & Kindle Types Selector */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs pt-2 border-t border-slate-100 dark:border-slate-800/80">
          {(
            [
              ['CANDLESTICK', 'Candles'],
              ['HOLLOW_CANDLES', 'Hollow Candles'],
              ['HEIKIN_ASHI', 'Heikin Ashi'],
              ['OHLC', 'OHLC Bars'],
              ['BASELINE', 'Baseline'],
              ['AREA', 'Area'],
              ['LINE', 'Line'],
            ] as [PriceChartStyle, string][]
          ).map(([st, lbl]) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setSpecMode('STANDARD');
                setChartStyle(st);
              }}
              className={`px-2 py-1 rounded border text-[11px] font-mono ${
                specMode === 'STANDARD' && chartStyle === st
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {lbl}
            </button>
          ))}
          {(
            [
              ['RENKO', 'Renko'],
              ['KAGI', 'Kagi'],
              ['THREE_LINE_BREAK', '3-Line Break'],
              ['PNF', 'Point & Figure'],
              ['VOLUME_PROFILE', 'Volume Profile'],
            ] as [SpecializedMode, string][]
          ).map(([sm, lbl]) => (
            <button
              key={sm}
              type="button"
              onClick={() => setSpecMode(sm)}
              className={`px-2 py-1 rounded border text-[11px] font-mono ${
                specMode === sm
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* Overlays Checkboxes */}
      <div className="flex flex-wrap items-center gap-3 text-xs px-1">
        {(
          [
            ['sma20', 'SMA 20'],
            ['ema50', 'EMA 50'],
            ['ema200', 'EMA 200'],
            ['bollinger', 'Bollinger (20,2)'],
            ['vwap', 'VWAP'],
            ['supertrend', 'SuperTrend (10,3)'],
            ['psar', 'Parabolic SAR'],
            ['ichimoku', 'Ichimoku (9/26)'],
            ['levels', 'Support / Resistance'],
            ['fib', 'Fibonacci Retracement'],
          ] as const
        ).map(([k, lbl]) => (
          <label key={k} className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={overlays[k]}
              onChange={(e) => setOverlays({ ...overlays, [k]: e.target.checked })}
              className="rounded border-slate-400"
            />
            <span>{lbl}</span>
          </label>
        ))}
      </div>

      {/* Main Chart */}
      {loadingBars ? (
        <div className="p-6 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg text-xs font-mono text-slate-400">
          Loading {timeframe.toUpperCase()} OHLCV series for {chartSymbol}...
        </div>
      ) : barsAvailable && bars.length > 0 ? (
        <ChartFrame
          title={`${chartSymbol} — ${specMode === 'STANDARD' ? chartStyle.replace(/_/g, ' ') : specMode.replace(/_/g, ' ')}`}
          subtitle="Interactive OHLCV, Kindle transformations & technical overlay workspace"
          footer={{
            dataSource: source,
            lastUpdated: bars[bars.length - 1]?.date ?? '2026-12-02',
            timeframe: timeframe.toUpperCase(),
            currency: chartSymbol.includes('INDX') ? 'PTS' : currency,
            units: specMode === 'VOLUME_PROFILE' ? 'Volume by Price' : 'Price & Volume',
            dataStatus: 'VERIFIED',
          }}
        >
          {specMode === 'STANDARD' ? (
            <LightweightPriceChart
              bars={bars}
              indicators={indicators}
              structure={structure}
              chartStyle={chartStyle}
              overlays={overlays}
              height={420}
            />
          ) : (
            specializedOption && <EChartBox option={specializedOption} height={420} />
          )}
        </ChartFrame>
      ) : (
        <div className="p-6 border border-amber-500/40 bg-white dark:bg-[#111827] rounded-lg text-xs space-y-2">
          <div className="font-semibold text-amber-500">
            Historical Multi-Year Bar Archive Not Present for {chartSymbol} ({timeframe.toUpperCase()})
          </div>
          <p className="text-slate-600 dark:text-slate-300">{msg}</p>
          {fallbackSnap && (
            <div className="font-mono text-slate-400">
              Latest Snapshot: Close {fallbackSnap.close} {fallbackSnap.currency} · EMA50{' '}
              {fallbackSnap.ema50 ?? '—'} · EMA200 {fallbackSnap.ema200 ?? '—'}
            </div>
          )}
        </div>
      )}

      {/* Sub-indicator Pane + Technical Summary */}
      {bars.length > 0 && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <ChartFrame
            className="xl:col-span-2"
            title={`Oscillator & Momentum Subplot — ${subMode}`}
            actions={
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    'RSI',
                    'MACD',
                    'ADX',
                    'STOCH',
                    'STOCH_RSI',
                    'BB_PCTB',
                    'CCI',
                    'WILLR',
                    'ROC',
                    'ATR',
                    'OBV',
                    'MFI',
                  ] as SubIndicatorMode[]
                ).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSubMode(m)}
                    className={`px-2 py-0.5 text-[11px] font-mono rounded border ${
                      subMode === m
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {m.replace('_', ' ')}
                  </button>
                ))}
              </div>
            }
            footer={{
              dataSource: 'FMIP Technical Engine',
              lastUpdated: lastInd?.date ?? '2026-12-02',
              timeframe: timeframe.toUpperCase(),
              currency: 'IND',
              units: 'Oscillator Units',
              dataStatus: 'CALCULATED',
            }}
          >
            <EChartBox option={subIndicatorOption} height={240} />
          </ChartFrame>

          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg p-4 space-y-3 text-xs">
            <h3 className="text-sm font-semibold border-b border-slate-200 dark:border-slate-800 pb-2">
              Latest Technical Readings &amp; Levels
            </h3>
            {lastInd && (
              <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                <div>RSI (14): {lastInd.rsi14?.toFixed(2) ?? '—'}</div>
                <div>StochRSI: {lastInd.stochRsiK?.toFixed(1) ?? '—'}</div>
                <div>MACD: {lastInd.macd?.toFixed(3) ?? '—'}</div>
                <div>BB %B: {lastInd.bbPctB !== null && lastInd.bbPctB !== undefined ? `${lastInd.bbPctB.toFixed(1)}%` : '—'}</div>
                <div>ADX (14): {lastInd.adx14?.toFixed(2) ?? '—'}</div>
                <div>ATR (14): {lastInd.atr14?.toFixed(2) ?? '—'}</div>
                <div>SuperTrend: {lastInd.supertrend?.toFixed(2) ?? '—'}</div>
                <div>PSAR: {lastInd.psar?.toFixed(2) ?? '—'}</div>
                <div>CCI (20): {lastInd.cci20?.toFixed(1) ?? '—'}</div>
                <div>Will %R: {lastInd.williamsR14?.toFixed(1) ?? '—'}</div>
                <div>ROC (12): {lastInd.roc12?.toFixed(2) ?? '—'}%</div>
                <div>HistVol20: {lastInd.histVol20?.toFixed(1) ?? '—'}%</div>
              </div>
            )}
            {structure && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5 font-mono tabular-nums">
                <div className="text-[11px] font-sans font-semibold text-slate-400">
                  Classic Pivot Points
                </div>
                <div>
                  PP: {structure.classicPivots.pp.toFixed(2)} · R1:{' '}
                  {structure.classicPivots.r1.toFixed(2)} · S1:{' '}
                  {structure.classicPivots.s1.toFixed(2)}
                </div>
                <div className="text-[11px] font-sans font-semibold text-slate-400 pt-1">
                  Fibonacci Retracements (120-Bar Swing)
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {structure.fibonacciRetracement.map((f) => (
                    <div key={f.level}>
                      {f.level}: {f.price.toFixed(2)}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live Session Microstructure, 5m Intraday Trade Tape & Volume Profile Depth */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">
              Session Top-of-Book, Updated Intraday Tape &amp; Volume Profile Depth ({chartSymbol})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {microstructure?.l2NoticeEn ??
                'Live TradingView session top-of-book & Yahoo Finance 5-minute intraday prints.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadOrderbook()}
            disabled={loadingOrderbook}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingOrderbook ? 'animate-spin' : ''}`} />
            Refresh Tape
          </button>
        </div>

        {/* TradingView Top-of-Book Strip */}
        {microstructure?.topOfBook && (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0F172A] text-xs font-mono">
            <div>
              <div className="text-[10px] uppercase text-slate-400 font-sans">TV Last</div>
              <div className="font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {formatRegionalPrice(microstructure.topOfBook.last, nativeCur, currency, usdEgp)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400 font-sans">Open</div>
              <div className="mt-0.5 tabular-nums">
                {formatRegionalPrice(microstructure.topOfBook.open, nativeCur, currency, usdEgp)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400 font-sans">High / Low</div>
              <div className="mt-0.5 tabular-nums">
                {formatRegionalPrice(microstructure.topOfBook.high, nativeCur, currency, usdEgp)} /{' '}
                {formatRegionalPrice(microstructure.topOfBook.low, nativeCur, currency, usdEgp)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400 font-sans">Session VWAP</div>
              <div className="mt-0.5 tabular-nums text-sky-600 dark:text-sky-400 font-semibold">
                {microstructure.topOfBook.vwap !== null
                  ? formatRegionalPrice(microstructure.topOfBook.vwap, nativeCur, currency, usdEgp)
                  : '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400 font-sans">Volume</div>
              <div className="mt-0.5 tabular-nums">
                {formatCompactNumber(microstructure.topOfBook.volume)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400 font-sans">Turnover</div>
              <div className="mt-0.5 tabular-nums">
                {formatRegionalCompact(microstructure.topOfBook.turnover, nativeCur, currency, usdEgp)}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400 font-sans">TV Tech Rating</div>
              <div
                className={`mt-0.5 font-semibold ${
                  (microstructure.topOfBook.recommendScore ?? 0) >= 0.1
                    ? 'text-emerald-500'
                    : (microstructure.topOfBook.recommendScore ?? 0) <= -0.1
                      ? 'text-rose-500'
                      : 'text-amber-500'
                }`}
              >
                {microstructure.topOfBook.recommendScore === null
                  ? 'N/A'
                  : microstructure.topOfBook.recommendScore >= 0.5
                    ? 'Strong Buy'
                    : microstructure.topOfBook.recommendScore >= 0.1
                      ? 'Buy'
                      : microstructure.topOfBook.recommendScore <= -0.5
                        ? 'Strong Sell'
                        : microstructure.topOfBook.recommendScore <= -0.1
                          ? 'Sell'
                          : 'Neutral'}
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800 text-xs">
          {/* Volume Profile Liquidity Depth Ladder */}
          <div className="p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold">OHLCV Price-by-Volume Depth Ladder</span>
              {pocBin && (
                <span className="font-mono text-[11px] text-amber-500 font-semibold">
                  POC: {pocBin.priceMid.toFixed(2)} {nativeCur} ({pocBin.pctOfTotal.toFixed(1)}%)
                </span>
              )}
            </div>
            {vpBins.length > 0 ? (
              <div className="space-y-1 max-h-72 overflow-y-auto pe-1">
                {vpBins
                  .slice()
                  .reverse()
                  .map((b, idx) => {
                    const inVa =
                      microstructure?.valueAreaLow !== null &&
                      microstructure?.valueAreaLow !== undefined &&
                      microstructure?.valueAreaHigh !== null &&
                      microstructure?.valueAreaHigh !== undefined &&
                      b.priceMid >= microstructure.valueAreaLow &&
                      b.priceMid <= microstructure.valueAreaHigh;
                    return (
                      <div
                        key={`${b.priceLow}-${idx}`}
                        className="grid grid-cols-12 items-center gap-2 font-mono text-[11px]"
                      >
                        <span
                          className={`col-span-3 tabular-nums ${
                            b.isPoc
                              ? 'text-amber-500 font-bold'
                              : inVa
                                ? 'text-sky-600 dark:text-sky-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {b.priceMid.toFixed(2)} {b.isPoc ? 'POC' : ''}
                        </span>
                        <div className="col-span-6 h-2.5 bg-slate-100 dark:bg-slate-800 rounded overflow-hidden flex">
                          <div
                            className="bg-emerald-500/80 h-full"
                            style={{
                              width: `${b.totalVolume > 0 ? (b.upVolume / Math.max(...vpBins.map((x) => x.totalVolume), 1)) * 100 : 0}%`,
                            }}
                          />
                          <div
                            className="bg-rose-500/80 h-full"
                            style={{
                              width: `${b.totalVolume > 0 ? (b.downVolume / Math.max(...vpBins.map((x) => x.totalVolume), 1)) * 100 : 0}%`,
                            }}
                          />
                        </div>
                        <span className="col-span-3 text-end tabular-nums text-slate-600 dark:text-slate-300">
                          {formatCompactNumber(b.totalVolume)}
                        </span>
                      </div>
                    );
                  })}
              </div>
            ) : (
              <div className="text-slate-500 dark:text-slate-400 py-4">
                Volume profile ladder requires historical or intraday volume bars for this symbol.
              </div>
            )}
          </div>

          {/* Real 5-Minute Intraday Trade Prints Tape */}
          <div className="p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold">
                Intraday 5m Executed Prints ({microstructure?.intradaySource ?? 'Yahoo Finance'})
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                {microstructure?.intradayTape.length ?? 0} latest prints
              </span>
            </div>
            {microstructure && microstructure.intradayTape.length > 0 ? (
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-[11px] font-mono">
                  <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 sticky top-0">
                    <tr>
                      <th className="text-start px-2 py-1.5">Time ({marketSched.timezoneShort})</th>
                      <th className="text-end px-2 py-1.5">Price</th>
                      <th className="text-end px-2 py-1.5">Δ Bar</th>
                      <th className="text-center px-2 py-1.5">Side</th>
                      <th className="text-end px-2 py-1.5">Volume</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {microstructure.intradayTape.map((tr, i) => (
                      <tr key={`${tr.timestamp}-${i}`}>
                        <td className="px-2 py-1 text-slate-500">{tr.timeLabel}</td>
                        <td className="px-2 py-1 text-end font-semibold tabular-nums">
                          {formatRegionalPrice(tr.close, nativeCur, currency, usdEgp)}
                        </td>
                        <td
                          className={`px-2 py-1 text-end tabular-nums ${
                            tr.changePct >= 0 ? 'text-emerald-500' : 'text-rose-500'
                          }`}
                        >
                          {formatSignedPct(tr.changePct)}
                        </td>
                        <td
                          className={`px-2 py-1 text-center font-semibold ${
                            tr.direction === 'UP'
                              ? 'text-emerald-500'
                              : tr.direction === 'DOWN'
                                ? 'text-rose-500'
                                : 'text-slate-400'
                          }`}
                        >
                          {tr.direction === 'UP'
                            ? 'BUY'
                            : tr.direction === 'DOWN'
                              ? 'SELL'
                              : 'FLAT'}
                        </td>
                        <td className="px-2 py-1 text-end tabular-nums">
                          {tr.volume.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-slate-500 dark:text-slate-400 py-4">
                No recent 5-minute intraday bars returned for {chartSymbol} outside active exchange sessions or unsupported index symbol.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
