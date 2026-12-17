import React, { useEffect, useMemo, useState } from 'react';
import { useAppStore } from '../store/useAppStore.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import { StockSearchBar } from '../components/common/StockSearchBar.tsx';
import {
  computeACF,
  computeCorrelationMatrix,
  computeDescriptiveStats,
  computeHistogram,
  computeKMeans2D,
  computeLinearRegression,
  computeLogReturns,
  computePACF,
  computeQQPoints,
  computeStationarityDiagnostic,
  decomposeTimeSeries,
  detectOutliers,
} from '../engines/statisticalAnalysis.ts';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';
import {
  MethodologyDisclosure,
  ResearchWorkflowBar,
} from '../components/common/WorkstationPrimitives.tsx';
import { apiFetchJson } from '../utils/apiClient.ts';
import type { NormalizedBar } from '../shared/types.ts';

export const StatisticalResearchPage: React.FC = () => {
  const { stocks, overview, selectedSymbol, marketRegion } = useAppStore();
  const regionProfile = INTERNATIONAL_MARKETS[marketRegion] ?? INTERNATIONAL_MARKETS.EGX;
  const benchSym = regionProfile.mainIndexSymbol;
  const [targetSym, setTargetSym] = useState<string>(selectedSymbol || 'COMI.EGX');
  const [bars, setBars] = useState<NormalizedBar[]>([]);
  const [egxBars, setEgxBars] = useState<NormalizedBar[]>([]);
  const [fxBars, setFxBars] = useState<NormalizedBar[]>([]);

  useEffect(() => {
    if (selectedSymbol) setTargetSym(selectedSymbol);
  }, [selectedSymbol, marketRegion]);

  const activeStock = useMemo(
    () => stocks.find((s) => s.symbol === targetSym),
    [stocks, targetSym],
  );

  useEffect(() => {
    const tf = targetSym === 'USDEGP.FOREX' || targetSym === 'SHARIAH.INDX' ? '1m' : '1d';
    apiFetchJson<{ bars?: NormalizedBar[] }>(
      `/api/market/bars?symbol=${encodeURIComponent(targetSym)}&timeframe=${tf}&limit=360`,
    )
      .then((json) => setBars(json.bars ?? []))
      .catch(() => setBars([]));
  }, [targetSym]);

  useEffect(() => {
    Promise.all([
      apiFetchJson<{ bars?: NormalizedBar[] }>(
        `/api/market/bars?symbol=${encodeURIComponent(benchSym)}&timeframe=1d&limit=180`,
      ),
      apiFetchJson<{ bars?: NormalizedBar[] }>('/api/market/bars?symbol=USDEGP.FOREX&timeframe=1m&limit=120'),
    ])
      .then(([e, f]) => {
        setEgxBars(e.bars ?? []);
        setFxBars(f.bars ?? []);
      })
      .catch(() => {});
  }, [benchSym]);

  const returns = useMemo(() => computeLogReturns(bars.map((b) => b.close)), [bars]);
  const stats = useMemo(() => computeDescriptiveStats(returns), [returns]);
  const stationarityPrice = useMemo(
    () => computeStationarityDiagnostic(bars.map((b) => b.close)),
    [bars],
  );
  const stationarityRet = useMemo(() => computeStationarityDiagnostic(returns), [returns]);
  const outliers = useMemo(
    () =>
      detectOutliers(
        returns,
        bars.slice(1).map((b) => b.date),
        2.5,
      ).slice(-12),
    [returns, bars],
  );

  const histOpt = useMemo(() => {
    const bins = computeHistogram(returns, 18);
    return {
      tooltip: { trigger: 'axis' as const },
      grid: { left: 40, right: 16, top: 20, bottom: 36 },
      xAxis: { type: 'category' as const, data: bins.map((b) => `${(b.midpoint * 100).toFixed(1)}%`) },
      yAxis: { type: 'value' as const },
      series: [{ type: 'bar' as const, data: bins.map((b) => b.count), itemStyle: { color: '#0EA5E9' } }],
    };
  }, [returns]);

  const qqOpt = useMemo(() => {
    const pts = computeQQPoints(returns);
    return {
      tooltip: { trigger: 'item' as const },
      grid: { left: 46, right: 20, top: 20, bottom: 36 },
      xAxis: { type: 'value' as const, name: 'Normal Z' },
      yAxis: { type: 'value' as const, name: 'Sample Z' },
      series: [
        {
          type: 'scatter' as const,
          symbolSize: 5,
          data: pts.map((p) => [p.theoretical, p.sample]),
          itemStyle: { color: '#10B981' },
        },
      ],
    };
  }, [returns]);

  const acfOpt = useMemo(() => {
    const acf = computeACF(returns, 12);
    const pacf = computePACF(returns, 12);
    return {
      tooltip: { trigger: 'axis' as const },
      legend: { top: 0, textStyle: { color: '#94A3B8' } },
      grid: { left: 44, right: 20, top: 32, bottom: 28 },
      xAxis: { type: 'category' as const, data: acf.map((a) => `Lag ${a.lag}`) },
      yAxis: { type: 'value' as const, min: -0.5, max: 0.5 },
      series: [
        { name: 'ACF', type: 'bar' as const, data: acf.map((a) => Number(a.acf.toFixed(3))), itemStyle: { color: '#0EA5E9' } },
        { name: 'PACF', type: 'bar' as const, data: pacf.map((p) => Number(p.pacf.toFixed(3))), itemStyle: { color: '#F59E0B' } },
      ],
    };
  }, [returns]);

  const corrHeatmapOpt = useMemo(() => {
    const rTarget = returns;
    const rEgx = computeLogReturns(egxBars.map((b) => b.close));
    const rFx = computeLogReturns(fxBars.map((b) => b.close));
    const len = Math.max(2, Math.min(rTarget.length || 2, rEgx.length || 2, rFx.length || 2));
    const labelA = targetSym === benchSym ? benchSym.replace('.INDX', '') : targetSym === 'USDEGP.FOREX' ? 'USD/EGP Spot' : targetSym;
    const cm = computeCorrelationMatrix({
      [labelA]: rTarget.slice(-len),
      [benchSym]: rEgx.slice(-len),
      'USD/EGP': rFx.slice(-len),
    });
    const cells: [number, number, number][] = [];
    cm.matrix.forEach((row, i) => row.forEach((val, j) => cells.push([i, j, val])));

    return {
      tooltip: { position: 'top' as const },
      grid: { left: 96, right: 20, top: 20, bottom: 36 },
      xAxis: { type: 'category' as const, data: cm.labels },
      yAxis: { type: 'category' as const, data: cm.labels },
      visualMap: { min: -1, max: 1, show: false, inRange: { color: ['#EF4444', '#64748B', '#10B981'] } },
      series: [{ type: 'heatmap' as const, data: cells, label: { show: true, color: '#FFF' } }],
    };
  }, [targetSym, returns, egxBars, fxBars]);

  const clusterOpt = useMemo(() => {
    const pts = stocks
      .filter((s) => s.beta !== null && Math.abs(s.change5dPercent) < 40)
      .slice(0, 80)
      .map((s) => ({ id: s.symbol, label: s.symbol, x: s.beta as number, y: s.change5dPercent }));
    const clustered = computeKMeans2D(pts, 4);
    const palette = ['#0EA5E9', '#10B981', '#F59E0B', '#A855F7'];
    return {
      tooltip: {
        trigger: 'item' as const,
        formatter: (p: { name?: string; value?: number[] }) =>
          `${p.name ?? ''}<br/>Beta: ${(p.value?.[0] ?? 0).toFixed(2)} · 5D: ${(p.value?.[1] ?? 0).toFixed(2)}%`,
      },
      grid: { left: 48, right: 20, top: 24, bottom: 36 },
      xAxis: { type: 'value' as const, name: 'Beta' },
      yAxis: { type: 'value' as const, name: '5D Return %' },
      series: [
        {
          type: 'scatter' as const,
          symbolSize: 9,
          data: clustered.map((c) => ({
            name: c.label,
            value: [c.x, c.y],
            itemStyle: { color: palette[c.cluster % palette.length] },
          })),
        },
      ],
    };
  }, [stocks]);

  const decompOpt = useMemo(() => {
    const closes = bars.slice(-100).map((b) => b.close);
    const dates = bars.slice(-100).map((b) => b.date);
    const d = decomposeTimeSeries(closes, 5);
    return {
      tooltip: { trigger: 'axis' as const },
      legend: { top: 0, textStyle: { color: '#94A3B8' } },
      grid: { left: 52, right: 20, top: 32, bottom: 28 },
      xAxis: { type: 'category' as const, data: dates },
      yAxis: { type: 'value' as const, scale: true },
      series: [
        { name: 'Observed Close', type: 'line' as const, showSymbol: false, data: closes, itemStyle: { color: '#64748B' } },
        { name: 'Trend (MA5)', type: 'line' as const, showSymbol: false, data: d.trend, itemStyle: { color: '#0EA5E9' } },
      ],
    };
  }, [bars]);

  const betaReg = useMemo(() => {
    const rE = computeLogReturns(egxBars.map((b) => b.close));
    const len = Math.min(returns.length, rE.length);
    return computeLinearRegression(rE.slice(-len), returns.slice(-len));
  }, [returns, egxBars]);

  return (
    <div className="space-y-4">
      <ResearchWorkflowBar activeStep="analyze" />

      <MethodologyDisclosure
        title="Quantitative & Econometric Diagnostics"
        titleAr="الاختبارات القياسية والإحصائية"
        methodology="Log-returns r_t = ln(P_t / P_{t-1}), sample moments, ADF-style stationarity t-stat, OLS CAPM beta, ACF/PACF lags 1–12, Pearson correlation matrix, and 4-centroid K-Means."
        methodologyAr="العوائد اللوغاريتمية، العزوم الإحصائية، اختبار السكون، انحدار بيتا OLS، دوال الارتباط الذاتي، مصفوفة بيرسون، وتجميع K-Means."
        assumptions="Evaluated over trailing 360 bars; stationary return assumptions do not guarantee regime stability."
        assumptionsAr="محسوبة على آخر ٣٦٠ شمعة متاحة؛ افتراض السكون الإحصائي لا يضمن ثبات النظام السوقي."
        period="Trailing 360 Bars"
        source={`${targetSym} · FMIP Statistical Engine`}
      />

      <div className="fmip-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <CompanyLogo
            code={targetSym.replace(/\.(EGX|INDX|FOREX|US|SR|DFM|ADX|SS|SZ|HK|NS|BO)$/, '')}
            symbol={targetSym}
            name={activeStock?.name}
            logoid={activeStock?.logoid}
            size="md"
          />
          <div>
            <h2 className="text-sm font-semibold">
              Quantitative &amp; Statistical Intelligence Lab — {targetSym}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              OLS Regression, Stationarity ADF, ACF/PACF, Normality Q-Q, Correlation Matrix &amp; K-Means Clustering
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StockSearchBar
            mode="selector"
            value={targetSym}
            onSelect={setTargetSym}
            includeBenchmarks={true}
            className="w-72"
          />
          {([benchSym, 'USDEGP.FOREX'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setTargetSym(s)}
              className={`px-2.5 py-1.5 text-xs font-mono rounded border ${
                targetSym === s
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Descriptive Summary + Stationarity + OLS Beta */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
        <div className="fmip-panel p-4 space-y-2">
          <div className="font-semibold">Return Distribution Moments ({targetSym})</div>
          <div className="grid grid-cols-2 gap-1.5 font-mono tabular-nums">
            <div>Count: {stats.count}</div>
            <div>Mean: {(stats.mean * 100).toFixed(3)}%</div>
            <div>Std Dev: {(stats.stdDev * 100).toFixed(3)}%</div>
            <div>Median: {(stats.median * 100).toFixed(3)}%</div>
            <div>Skewness: {stats.skewness.toFixed(3)}</div>
            <div>Excess Kurt: {stats.kurtosis.toFixed(3)}</div>
            <div>P5: {(stats.p5 * 100).toFixed(2)}%</div>
            <div>P95: {(stats.p95 * 100).toFixed(2)}%</div>
          </div>
        </div>

        <div className="fmip-panel p-4 space-y-2">
          <div className="font-semibold">Unit-Root Stationarity Diagnostic</div>
          <div className="font-mono">
            Price Level t-stat: {stationarityPrice.tStat.toFixed(2)} (
            {stationarityPrice.isLikelyStationary ? 'Stationary' : 'Non-Stationary'})
          </div>
          <div className="font-mono">
            Log-Returns t-stat: {stationarityRet.tStat.toFixed(2)} (
            {stationarityRet.isLikelyStationary ? 'Stationary' : 'Non-Stationary'})
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {stationarityRet.interpretation}
          </p>
        </div>

        <div className="fmip-panel p-4 space-y-2">
          <div className="font-semibold">CAPM OLS Regression ({targetSym} vs {benchSym})</div>
          <div className="font-mono tabular-nums">
            Beta (Slope): {betaReg.slope.toFixed(3)} · R²: {betaReg.rSquared.toFixed(3)}
          </div>
          <div className="font-mono tabular-nums">
            Daily Alpha: {(betaReg.intercept * 100).toFixed(4)}% · Resid SD:{' '}
            {(betaReg.residualStdDev * 100).toFixed(2)}%
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Z-score Outliers (&ge;2.5σ): {outliers.length} detected in trailing window.
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartFrame
          title={`Log-Return Frequency Histogram — ${targetSym}`}
          footer={{
            dataSource: `${targetSym} Archive / Live`,
            lastUpdated: overview?.asOfDate ?? '2026-12-03',
            timeframe: targetSym === 'USDEGP.FOREX' || targetSym === 'SHARIAH.INDX' ? '1M' : '1D',
            currency: 'LOG-RET',
            units: 'Frequency',
            dataStatus: 'CALCULATED',
          }}
        >
          <EChartBox option={histOpt} height={270} />
        </ChartFrame>

        <ChartFrame
          title="Q-Q Normal Quantile Diagnostic"
          subtitle="Sample standardized returns vs theoretical Normal quantiles"
          footer={{
            dataSource: 'FMIP Statistical Engine',
            lastUpdated: overview?.asOfDate ?? '2026-12-03',
            timeframe: 'Trailing 360 Bars',
            currency: 'Z-SCORE',
            units: 'Quantiles',
            dataStatus: 'CALCULATED',
          }}
        >
          <EChartBox option={qqOpt} height={270} />
        </ChartFrame>

        <ChartFrame
          title="ACF & PACF Correlogram (Lags 1–12)"
          footer={{
            dataSource: 'FMIP Statistical Engine',
            lastUpdated: overview?.asOfDate ?? '2026-12-03',
            timeframe: 'Lags 1–12',
            currency: 'CORR',
            units: 'Autocorrelation',
            dataStatus: 'CALCULATED',
          }}
        >
          <EChartBox option={acfOpt} height={270} />
        </ChartFrame>

        <ChartFrame
          title={`Cross-Asset Correlation Matrix (${targetSym}, ${benchSym}, USD/EGP)`}
          footer={{
            dataSource: `${targetSym} + ${benchSym} + USD/EGP`,
            lastUpdated: overview?.asOfDate ?? '2026-12-03',
            timeframe: 'Aligned Returns',
            currency: 'PEARSON R',
            units: '-1 to +1',
            dataStatus: 'CALCULATED',
          }}
        >
          <EChartBox option={corrHeatmapOpt} height={270} />
        </ChartFrame>

        <ChartFrame
          title={`K-Means Risk-Momentum Clustering (${regionProfile.countryName} Equities)`}
          subtitle="4 clusters segmented by Beta vs 5-Day Return %"
          footer={{
            dataSource: `${marketRegion} Live Equities`,
            lastUpdated: overview?.asOfDate ?? '2026-12-03',
            timeframe: '5D / Beta',
            currency: 'CLUSTER',
            units: 'Beta vs %',
            dataStatus: 'STATISTICAL_ESTIMATE',
          }}
        >
          <EChartBox option={clusterOpt} height={270} />
        </ChartFrame>

        <ChartFrame
          title={`Trend-Cycle Decomposition (MA5) — ${targetSym}`}
          footer={{
            dataSource: `${targetSym} Archive / Live`,
            lastUpdated: overview?.asOfDate ?? '2026-12-02',
            timeframe: 'Trailing 100 Bars',
            currency: 'PRICE',
            units: 'Level',
            dataStatus: 'CALCULATED',
          }}
        >
          <EChartBox option={decompOpt} height={270} />
        </ChartFrame>
      </div>
    </div>
  );
};
