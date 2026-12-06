import React, { useEffect, useMemo, useState } from 'react';
import { useAppStore } from '../store/useAppStore.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import { StockSearchBar } from '../components/common/StockSearchBar.tsx';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';
import { apiFetchJson } from '../utils/apiClient.ts';
import type { ForecastModelType, ForecastResult } from '../engines/forecastingEngine.ts';

export const ForecastingPage: React.FC = () => {
  const { stocks, selectedSymbol, marketRegion, currency } = useAppStore();
  const regionProfile = INTERNATIONAL_MARKETS[marketRegion] ?? INTERNATIONAL_MARKETS.EGX;
  const [symbol, setSymbol] = useState<string>(selectedSymbol || 'COMI.EGX');
  const [model, setModel] = useState<ForecastModelType>('ENSEMBLE');
  const [horizon, setHorizon] = useState<number>(20);
  const [historyDates, setHistoryDates] = useState<string[]>([]);
  const [historyCloses, setHistoryCloses] = useState<number[]>([]);
  const [forecast, setForecast] = useState<ForecastResult | null>(null);
  const [barsAvailable, setBarsAvailable] = useState<boolean>(true);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [sourceLabel, setSourceLabel] = useState<string>('Market OHLCV + FMIP Forecasting Engine');
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    if (selectedSymbol) setSymbol(selectedSymbol);
  }, [selectedSymbol, marketRegion]);

  const activeStock = useMemo(
    () => stocks.find((s) => s.symbol === symbol),
    [stocks, symbol],
  );
  const displayCur = symbol.includes('INDX') ? 'PTS' : activeStock?.currency ?? (marketRegion === 'EGX' ? currency : regionProfile.currencyCode);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setStatusMsg('');
    apiFetchJson<{
      barsAvailable?: boolean;
      historyDates?: string[];
      historyCloses?: number[];
      forecast?: ForecastResult | null;
      source?: string;
      message?: string;
    }>(
      `/api/analytics/forecast?symbol=${encodeURIComponent(symbol)}&timeframe=1d&horizon=${horizon}&model=${model}`,
    )
      .then((json) => {
        if (!active) return;
        setBarsAvailable(json.barsAvailable !== false);
        setHistoryDates(json.historyDates ?? []);
        setHistoryCloses(json.historyCloses ?? []);
        setForecast(json.forecast ?? null);
        if (json.source) setSourceLabel(`${json.source} + FMIP Forecasting Engine`);
        if (json.barsAvailable === false) {
          setStatusMsg(json.message ?? 'Insufficient historical bars for quantitative forecasting.');
        }
      })
      .catch(() => {
        if (active) {
          setBarsAvailable(false);
          setStatusMsg('Unable to reach forecasting endpoint.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [symbol, model, horizon]);

  const forecastOpt = useMemo(() => {
    if (!forecast) return {};
    const labels = [...historyDates, ...forecast.points.map((p) => p.label)];
    const padHist = new Array(forecast.points.length).fill(null);
    const padFut = new Array(Math.max(0, historyDates.length - 1)).fill(null);
    const bridge = historyCloses[historyCloses.length - 1] ?? forecast.lastObserved;

    return {
      tooltip: { trigger: 'axis' as const },
      legend: { top: 0, textStyle: { color: '#94A3B8' } },
      grid: { left: 52, right: 20, top: 34, bottom: 28 },
      xAxis: { type: 'category' as const, data: labels },
      yAxis: { type: 'value' as const, scale: true },
      series: [
        {
          name: 'Historical Close',
          type: 'line' as const,
          showSymbol: false,
          data: [...historyCloses, ...padHist],
          itemStyle: { color: '#94A3B8' },
        },
        {
          name: 'Point Projection',
          type: 'line' as const,
          showSymbol: false,
          data: [...padFut, bridge, ...forecast.points.map((p) => Number(p.pointForecast.toFixed(2)))],
          itemStyle: { color: '#0EA5E9' },
        },
        {
          name: 'Upper 95% Band',
          type: 'line' as const,
          showSymbol: false,
          lineStyle: { type: 'dashed' as const, width: 1 },
          data: [...padFut, bridge, ...forecast.points.map((p) => Number(p.upper95.toFixed(2)))],
          itemStyle: { color: '#10B981' },
        },
        {
          name: 'Lower 95% Band',
          type: 'line' as const,
          showSymbol: false,
          lineStyle: { type: 'dashed' as const, width: 1 },
          data: [...padFut, bridge, ...forecast.points.map((p) => Number(p.lower95.toFixed(2)))],
          itemStyle: { color: '#EF4444' },
        },
      ],
    };
  }, [historyDates, historyCloses, forecast]);

  const garchOpt = useMemo(() => {
    if (!forecast) return {};
    const vol = forecast.garchVolatilitySeries.slice(-100);
    return {
      tooltip: { trigger: 'axis' as const },
      grid: { left: 48, right: 20, top: 20, bottom: 28 },
      xAxis: { type: 'category' as const, data: vol.map((_, i) => `T-${vol.length - i}`) },
      yAxis: { type: 'value' as const, axisLabel: { formatter: '{value}%' } },
      series: [
        {
          name: 'GARCH(1,1) Ann. Vol %',
          type: 'line' as const,
          showSymbol: false,
          areaStyle: { opacity: 0.16 },
          data: vol.map((v) => Number(v.toFixed(2))),
          itemStyle: { color: '#A855F7' },
        },
      ],
    };
  }, [forecast]);

  const mcOpt = useMemo(() => {
    if (!forecast) return {};
    const mc = forecast.monteCarloPercentiles;
    return {
      tooltip: { trigger: 'axis' as const },
      legend: { top: 0, textStyle: { color: '#94A3B8' } },
      grid: { left: 52, right: 20, top: 34, bottom: 28 },
      xAxis: { type: 'category' as const, data: mc.map((m) => `+${m.step}d`) },
      yAxis: { type: 'value' as const, scale: true },
      series: [
        { name: 'P95', type: 'line' as const, showSymbol: false, data: mc.map((m) => Number(m.p95.toFixed(2))), itemStyle: { color: '#10B981' } },
        { name: 'P75', type: 'line' as const, showSymbol: false, data: mc.map((m) => Number(m.p75.toFixed(2))), itemStyle: { color: '#38BDF8' } },
        { name: 'P50 Median', type: 'line' as const, showSymbol: false, data: mc.map((m) => Number(m.p50.toFixed(2))), itemStyle: { color: '#F59E0B' } },
        { name: 'P25', type: 'line' as const, showSymbol: false, data: mc.map((m) => Number(m.p25.toFixed(2))), itemStyle: { color: '#FB7185' } },
        { name: 'P5', type: 'line' as const, showSymbol: false, data: mc.map((m) => Number(m.p5.toFixed(2))), itemStyle: { color: '#EF4444' } },
      ],
    };
  }, [forecast]);

  return (
    <div className="space-y-6">
      <div className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <CompanyLogo
              code={symbol.replace(/\.(EGX|INDX|FOREX|US|SR|DFM|ADX|SS|SZ|HK|NS|BO)$/, '')}
              symbol={symbol}
              name={activeStock?.name}
              logoid={activeStock?.logoid}
              size="md"
            />
            <StockSearchBar
              mode="selector"
              value={symbol}
              onSelect={setSymbol}
              includeBenchmarks={true}
              className="w-64"
            />
          </div>

          <select
            value={model}
            onChange={(e) => setModel(e.target.value as ForecastModelType)}
            className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] font-mono"
          >
            <option value="ENSEMBLE">Ensemble (Holt + Trend + AR)</option>
            <option value="HOLT_EXPONENTIAL">Holt Damped Exponential</option>
            <option value="AR_P">AR(3) Return Autoregressive</option>
            <option value="LINEAR_TREND">Linear Trend Regression</option>
            <option value="MOVING_AVERAGE">Damped Moving Average</option>
          </select>

          <label className="flex items-center gap-2 font-mono">
            <span>Horizon: {horizon}d</span>
            <input
              type="range"
              min={5}
              max={60}
              step={5}
              value={horizon}
              onChange={(e) => setHorizon(Number(e.target.value))}
            />
          </label>
        </div>

        <span className="text-[11px] text-amber-500">
          Probabilistic statistical estimate only — never guaranteed future performance
        </span>
      </div>

      {loading && (
        <div className="p-6 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg text-xs font-mono text-slate-400">
          Loading historical OHLCV trajectory & computing walk-forward diagnostics for {symbol}...
        </div>
      )}

      {!loading && !barsAvailable && (
        <div className="p-6 border border-amber-500/40 bg-white dark:bg-[#111827] rounded-lg text-xs space-y-1.5">
          <div className="font-semibold text-amber-500">
            Forecast Unavailable for {symbol}
          </div>
          <p className="text-slate-600 dark:text-slate-300">{statusMsg}</p>
        </div>
      )}

      {!loading && forecast && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 text-xs">
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <div className="text-slate-400">Walk-Forward MAE</div>
              <div className="mt-1 text-lg font-mono font-semibold tabular-nums">
                {forecast.walkForward.mae.toFixed(2)}
              </div>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <div className="text-slate-400">Out-of-Sample RMSE</div>
              <div className="mt-1 text-lg font-mono font-semibold tabular-nums">
                {forecast.walkForward.outOfSampleRmse.toFixed(2)}
              </div>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <div className="text-slate-400">MAPE Error</div>
              <div className="mt-1 text-lg font-mono font-semibold tabular-nums">
                {forecast.walkForward.mape.toFixed(2)}%
              </div>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <div className="text-slate-400">Directional Accuracy</div>
              <div className="mt-1 text-lg font-mono font-semibold tabular-nums">
                {forecast.walkForward.directionalAccuracyPct.toFixed(1)}%
              </div>
            </div>
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
              <div className="text-slate-400">Overfit Ratio (OOS/IS)</div>
              <div className="mt-1 text-lg font-mono font-semibold tabular-nums">
                {forecast.walkForward.overfittingRatio.toFixed(2)}x
              </div>
            </div>
          </div>

          <ChartFrame
            title={`${symbol}${activeStock ? ` · ${activeStock.name}` : ''} — ${model} Projection & 95% GARCH Confidence Cone`}
            subtitle={forecast.methodologyNote}
            footer={{
              dataSource: sourceLabel,
              lastUpdated: historyDates[historyDates.length - 1] ?? '2026-12-02',
              timeframe: `1D (+${horizon}D Horizon)`,
              currency: displayCur,
              units: 'Projected Level',
              dataStatus: 'STATISTICAL_ESTIMATE',
            }}
          >
            <EChartBox option={forecastOpt} height={340} />
          </ChartFrame>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <ChartFrame
              title="GARCH(1,1) Conditional Volatility Regime"
              footer={{
                dataSource: 'FMIP GARCH(1,1)',
                lastUpdated: historyDates[historyDates.length - 1] ?? '2026-12-03',
                timeframe: 'Trailing 100 Days',
                currency: 'PCT',
                units: 'Annualized Vol %',
                dataStatus: 'CALCULATED',
              }}
            >
              <EChartBox option={garchOpt} height={280} />
            </ChartFrame>

            <ChartFrame
              title="Monte Carlo GBM Scenario Fan (120 Seeded Paths)"
              subtitle="P5, P25, P50 Median, P75, P95 statistical quantiles"
              footer={{
                dataSource: 'FMIP Monte Carlo GBM',
                lastUpdated: historyDates[historyDates.length - 1] ?? '2026-12-03',
                timeframe: `+${horizon}D Simulation`,
                currency: displayCur,
                units: 'Percentile Price',
                dataStatus: 'STATISTICAL_ESTIMATE',
              }}
            >
              <EChartBox option={mcOpt} height={280} />
            </ChartFrame>
          </div>
        </>
      )}
    </div>
  );
};
