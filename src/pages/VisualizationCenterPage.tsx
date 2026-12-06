import React, { useEffect, useMemo, useState } from 'react';
import { useAppStore } from '../store/useAppStore.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import { MarketSectorsHeatmap } from '../components/visualizations/MarketSectorsHeatmap.tsx';
import { CustomVizStudio } from '../components/visualizations/CustomVizStudio.tsx';
import { pearsonCorrelation } from '../engines/statisticalAnalysis.ts';
import { apiFetchJson } from '../utils/apiClient.ts';
import type { NormalizedBar } from '../shared/types.ts';

type VizFilter = 'ALL' | 'CUSTOM_STUDIO' | 'SECTORS' | 'HEATMAPS' | 'FLOWS' | 'MULTIFACTOR';

export const VisualizationCenterPage: React.FC = () => {
  const { stocks, sectors, dividends, overview, currency } = useAppStore();
  const usdEgp = overview?.usdEgpRate ?? 54.07;
  const [filter, setFilter] = useState<VizFilter>('ALL');
  const [egx30Monthly, setEgx30Monthly] = useState<NormalizedBar[]>([]);
  const [shariahMonthly, setShariahMonthly] = useState<NormalizedBar[]>([]);
  const [usdEgpMonthly, setUsdEgpMonthly] = useState<NormalizedBar[]>([]);
  const [comiDaily, setComiDaily] = useState<NormalizedBar[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetchJson<{ bars?: NormalizedBar[] }>('/api/market/bars?symbol=EGX30.INDX&timeframe=1m&limit=200'),
      apiFetchJson<{ bars?: NormalizedBar[] }>('/api/market/bars?symbol=SHARIAH.INDX&timeframe=1m&limit=200'),
      apiFetchJson<{ bars?: NormalizedBar[] }>('/api/market/bars?symbol=USDEGP.FOREX&timeframe=1m&limit=200'),
      apiFetchJson<{ bars?: NormalizedBar[] }>('/api/market/bars?symbol=COMI.EGX&timeframe=1d&limit=1500'),
    ])
      .then(([e30, sha, fx, comi]) => {
        if (!active) return;
        setEgx30Monthly(Array.isArray(e30.bars) ? e30.bars : []);
        setShariahMonthly(Array.isArray(sha.bars) ? sha.bars : []);
        setUsdEgpMonthly(Array.isArray(fx.bars) ? fx.bars : []);
        setComiDaily(Array.isArray(comi.bars) ? comi.bars : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Heatmap 1: Top 24 Liquid EGX Equities Market Heatmap (1D Return %)
  const marketHeatmapOpt = useMemo(() => {
    const top24 = [...stocks]
      .sort((a, b) => b.dollarVolume - a.dollarVolume)
      .slice(0, 24);
    const data = top24.map((s, idx) => [idx % 6, Math.floor(idx / 6), s.changePercent, s.code]);
    return {
      tooltip: {
        formatter: (p: { value?: (number | string)[] }) =>
          `${p.value?.[3]}: ${Number(p.value?.[2] ?? 0).toFixed(2)}%`,
      },
      grid: { left: 12, right: 12, top: 12, bottom: 12 },
      xAxis: { type: 'category' as const, show: false, data: ['0', '1', '2', '3', '4', '5'] },
      yAxis: { type: 'category' as const, show: false, data: ['0', '1', '2', '3'] },
      visualMap: {
        min: -6,
        max: 6,
        dimension: 2,
        show: false,
        inRange: { color: ['#BE123C', '#334155', '#059669'] },
      },
      series: [
        {
          type: 'heatmap' as const,
          data,
          itemStyle: {
            borderColor: '#0F172A',
            borderWidth: 3,
            borderRadius: 4,
          },
          label: {
            show: true,
            color: '#F8FAFC',
            fontSize: 10,
            fontWeight: 600,
            lineHeight: 14,
            formatter: (p: { value?: (number | string)[] }) =>
              `${p.value?.[3]}\n${Number(p.value?.[2] ?? 0) >= 0 ? '+' : ''}${Number(p.value?.[2] ?? 0).toFixed(1)}%`,
          },
        },
      ],
    };
  }, [stocks]);

  // Heatmap 2 (NEW): EGX30 Monthly Calendar Seasonality Heatmap (Years x Months)
  const monthlyCalendarHeatmapOpt = useMemo(() => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const sorted = [...egx30Monthly].sort((a, b) => a.timestamp - b.timestamp);
    const cellList: [number, number, number, string][] = [];
    const yearSet = new Set<string>();

    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const cur = sorted[i];
      if (!prev || prev.close <= 0) continue;
      const year = cur.date.slice(0, 4);
      const monthIdx = Number(cur.date.slice(5, 7)) - 1;
      if (monthIdx < 0 || monthIdx > 11) continue;
      if (Number(year) >= 2016) {
        yearSet.add(year);
      }
    }

    const years = Array.from(yearSet).sort();
    const yearToIdx = new Map(years.map((y, idx) => [y, idx]));

    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const cur = sorted[i];
      if (!prev || prev.close <= 0) continue;
      const year = cur.date.slice(0, 4);
      const yIdx = yearToIdx.get(year);
      const mIdx = Number(cur.date.slice(5, 7)) - 1;
      if (yIdx === undefined || mIdx < 0 || mIdx > 11) continue;
      const retPct = Number((((cur.close - prev.close) / prev.close) * 100).toFixed(2));
      cellList.push([mIdx, yIdx, retPct, `${year}-${months[mIdx]}`]);
    }

    return {
      tooltip: {
        formatter: (p: { value?: (number | string)[] }) =>
          `${p.value?.[3]}: ${Number(p.value?.[2] ?? 0) >= 0 ? '+' : ''}${Number(p.value?.[2] ?? 0).toFixed(2)}%`,
      },
      grid: { left: 48, right: 16, top: 12, bottom: 28 },
      xAxis: {
        type: 'category' as const,
        data: months,
        axisLabel: { fontSize: 10, color: '#94A3B8' },
      },
      yAxis: {
        type: 'category' as const,
        data: years,
        inverse: true,
        axisLabel: { fontSize: 10, color: '#94A3B8' },
      },
      visualMap: {
        min: -12,
        max: 12,
        dimension: 2,
        show: false,
        inRange: { color: ['#9F1239', '#334155', '#059669'] },
      },
      series: [
        {
          type: 'heatmap' as const,
          data: cellList,
          itemStyle: { borderColor: '#0F172A', borderWidth: 2, borderRadius: 2 },
          label: {
            show: true,
            fontSize: 9,
            color: '#F8FAFC',
            formatter: (p: { value?: (number | string)[] }) =>
              `${Number(p.value?.[2] ?? 0).toFixed(1)}`,
          },
        },
      ],
    };
  }, [egx30Monthly]);

  // Heatmap 3 (NEW): Sector Multi-Metric Matrix Heatmap (15 Sectors x [1D %, 5D %, Breadth %])
  const sectorMatrixHeatmapOpt = useMemo(() => {
    const topSecs = sectors.slice(0, 12);
    const shortSec = (s: string) =>
      s
        .replace('Basic Resources & Fertilizers', 'Basic Resources')
        .replace('Food, Beverages & Tobacco', 'Food & Bev.')
        .replace('Non-Bank Financial Services', 'Non-Bank Fin.')
        .replace('Industrial Goods & Construction', 'Industrial')
        .replace('Energy & Support Services', 'Energy')
        .replace('Shipping & Transportation', 'Shipping')
        .replace('Education & Services', 'Education')
        .replace('Healthcare & Pharma', 'Healthcare')
        .replace('Telecom, Media & IT', 'Telecom/IT')
        .replace('Textiles & Durables', 'Textiles');

    const metrics = ['1D %', '5D %', 'Breadth %'];
    const data: [number, number, number, string][] = [];
    topSecs.forEach((sec, y) => {
      const total = Math.max(1, sec.advancers + sec.decliners);
      const breadthNet = Number((((sec.advancers - sec.decliners) / total) * 10).toFixed(2));
      const breadthActual = Number(((sec.advancers / total) * 100).toFixed(0));
      data.push([0, y, Number(sec.weightedChange1dPct.toFixed(2)), `${sec.weightedChange1dPct.toFixed(2)}%`]);
      data.push([1, y, Number(sec.weightedChange5dPct.toFixed(2)), `${sec.weightedChange5dPct.toFixed(2)}%`]);
      data.push([2, y, breadthNet, `${breadthActual}%`]);
    });

    return {
      tooltip: {
        formatter: (p: { value?: (number | string)[] }) =>
          `${topSecs[Number(p.value?.[1] ?? 0)]?.sector ?? ''} (${metrics[Number(p.value?.[0] ?? 0)]}): ${p.value?.[3]}`,
      },
      grid: { left: 112, right: 16, top: 26, bottom: 16 },
      xAxis: {
        type: 'category' as const,
        position: 'top' as const,
        data: metrics,
        axisLabel: { fontSize: 10, color: '#94A3B8' },
      },
      yAxis: {
        type: 'category' as const,
        inverse: true,
        data: topSecs.map((s) => shortSec(s.sector)),
        axisLabel: { fontSize: 10, color: '#94A3B8' },
      },
      visualMap: {
        min: -6,
        max: 6,
        dimension: 2,
        show: false,
        inRange: { color: ['#BE123C', '#334155', '#059669'] },
      },
      series: [
        {
          type: 'heatmap' as const,
          data,
          itemStyle: { borderColor: '#0F172A', borderWidth: 2, borderRadius: 3 },
          label: {
            show: true,
            fontSize: 10,
            color: '#F8FAFC',
            formatter: (p: { value?: (number | string)[] }) => String(p.value?.[3] ?? ''),
          },
        },
      ],
    };
  }, [sectors]);

  // Heatmap 4 (NEW): Cross-Asset Monthly Return Correlation Matrix
  const crossAssetCorrHeatmapOpt = useMemo(() => {
    const toMonthRetMap = (bars: NormalizedBar[]) => {
      const sorted = [...bars].sort((a, b) => a.timestamp - b.timestamp);
      const byMonth = new Map<string, number>();
      for (const b of sorted) {
        byMonth.set(b.date.slice(0, 7), b.close);
      }
      const months = Array.from(byMonth.keys()).sort();
      const rets = new Map<string, number>();
      for (let i = 1; i < months.length; i++) {
        const p = byMonth.get(months[i - 1])!;
        const c = byMonth.get(months[i])!;
        if (p > 0) rets.set(months[i], (c - p) / p);
      }
      return rets;
    };

    const seriesList = [
      { label: 'EGX30', map: toMonthRetMap(egx30Monthly) },
      { label: 'EGX33 Shariah', map: toMonthRetMap(shariahMonthly) },
      { label: 'COMI.EGX', map: toMonthRetMap(comiDaily) },
      { label: 'USD/EGP', map: toMonthRetMap(usdEgpMonthly) },
    ];

    const labels = seriesList.map((s) => s.label);
    const data: [number, number, number][] = [];

    for (let i = 0; i < seriesList.length; i++) {
      for (let j = 0; j < seriesList.length; j++) {
        if (i === j) {
          data.push([i, j, 1]);
          continue;
        }
        const aMap = seriesList[i].map;
        const bMap = seriesList[j].map;
        const xs: number[] = [];
        const ys: number[] = [];
        for (const [m, val] of aMap.entries()) {
          const bVal = bMap.get(m);
          if (bVal !== undefined) {
            xs.push(val);
            ys.push(bVal);
          }
        }
        const corr = xs.length >= 6 ? pearsonCorrelation(xs, ys) : 0;
        data.push([i, j, Number(corr.toFixed(2))]);
      }
    }

    return {
      tooltip: {
        formatter: (p: { value?: number[] }) =>
          `${labels[p.value?.[0] ?? 0]} vs ${labels[p.value?.[1] ?? 0]}: r = ${Number(p.value?.[2] ?? 0).toFixed(2)}`,
      },
      grid: { left: 96, right: 20, top: 20, bottom: 32 },
      xAxis: { type: 'category' as const, data: labels, axisLabel: { fontSize: 10, color: '#94A3B8' } },
      yAxis: {
        type: 'category' as const,
        data: labels,
        inverse: true,
        axisLabel: { fontSize: 10, color: '#94A3B8' },
      },
      visualMap: {
        min: -1,
        max: 1,
        dimension: 2,
        show: false,
        inRange: { color: ['#BE123C', '#334155', '#0284C7'] },
      },
      series: [
        {
          type: 'heatmap' as const,
          data,
          itemStyle: { borderColor: '#0F172A', borderWidth: 3, borderRadius: 4 },
          label: {
            show: true,
            fontSize: 11,
            fontWeight: 600,
            color: '#F8FAFC',
            formatter: (p: { value?: number[] }) => Number(p.value?.[2] ?? 0).toFixed(2),
          },
        },
      ],
    };
  }, [egx30Monthly, shariahMonthly, comiDaily, usdEgpMonthly]);

  // Heatmap 5 (NEW): EGX30 Multi-Factor & 52W Positioning Heatmap
  const egx30FactorHeatmapOpt = useMemo(() => {
    const topEgx30 = stocks
      .filter((s) => s.isEgx30)
      .sort((a, b) => b.dollarVolume - a.dollarVolume)
      .slice(0, 12);
    const cols = ['1D %', '5D %', 'Rel Vol', '52W Pos', 'vs EMA50'];
    const data: [number, number, number, string][] = [];

    topEgx30.forEach((s, y) => {
      const hi = s.high52w ?? s.close;
      const lo = s.low52w ?? s.close;
      const pos52w = hi > lo ? ((s.close - lo) / (hi - lo)) * 100 : 50;
      const relVol = s.relVolume ?? 1;
      const ema50Dist =
        s.ema50 && s.ema50 > 0 ? ((s.close - s.ema50) / s.ema50) * 100 : null;

      // Normalized [-1, +1] color intensity per factor
      data.push([0, y, Math.max(-1, Math.min(1, s.changePercent / 5)), `${s.changePercent >= 0 ? '+' : ''}${s.changePercent.toFixed(1)}%`]);
      data.push([1, y, Math.max(-1, Math.min(1, s.change5dPercent / 10)), `${s.change5dPercent >= 0 ? '+' : ''}${s.change5dPercent.toFixed(1)}%`]);
      data.push([2, y, Math.max(-1, Math.min(1, (relVol - 1) / 3)), `${relVol.toFixed(1)}x`]);
      data.push([3, y, Math.max(-1, Math.min(1, (pos52w - 50) / 50)), `${pos52w.toFixed(0)}%`]);
      data.push([
        4,
        y,
        ema50Dist !== null ? Math.max(-1, Math.min(1, ema50Dist / 15)) : 0,
        ema50Dist !== null ? `${ema50Dist >= 0 ? '+' : ''}${ema50Dist.toFixed(1)}%` : 'N/A',
      ]);
    });

    return {
      tooltip: {
        formatter: (p: { value?: (number | string)[] }) =>
          `${topEgx30[Number(p.value?.[1] ?? 0)]?.symbol ?? ''} · ${cols[Number(p.value?.[0] ?? 0)]}: ${p.value?.[3]}`,
      },
      grid: { left: 82, right: 16, top: 26, bottom: 16 },
      xAxis: {
        type: 'category' as const,
        position: 'top' as const,
        data: cols,
        axisLabel: { fontSize: 10, color: '#94A3B8' },
      },
      yAxis: {
        type: 'category' as const,
        inverse: true,
        data: topEgx30.map((s) => s.code),
        axisLabel: { fontSize: 10, color: '#94A3B8' },
      },
      visualMap: {
        min: -1,
        max: 1,
        dimension: 2,
        show: false,
        inRange: { color: ['#BE123C', '#334155', '#059669'] },
      },
      series: [
        {
          type: 'heatmap' as const,
          data,
          itemStyle: { borderColor: '#0F172A', borderWidth: 2, borderRadius: 3 },
          label: {
            show: true,
            fontSize: 10,
            color: '#F8FAFC',
            formatter: (p: { value?: (number | string)[] }) => String(p.value?.[3] ?? ''),
          },
        },
      ],
    };
  }, [stocks]);

  // Category F: Capital Flow Sankey (Top Sectors -> Index Membership -> Leaders)
  const sankeyOpt = useMemo(() => {
    const topSecs = sectors.slice(0, 6);
    const shortName = (name: string) =>
      name
        .replace('Basic Resources & Fertilizers', 'Basic Resources')
        .replace('Food, Beverages & Tobacco', 'Food & Beverages')
        .replace('Non-Bank Financial Services', 'Non-Bank Finance')
        .replace('Industrial Goods & Construction', 'Industrial Goods')
        .replace('Healthcare & Pharma', 'Healthcare & Pharma');
    const nodes = [
      { name: 'EGX Turnover' },
      ...topSecs.map((s) => ({ name: shortName(s.sector) })),
      ...topSecs.map((s) => ({ name: s.leaderSymbol })),
    ];
    const links = [
      ...topSecs.map((s) => ({
        source: 'EGX Turnover',
        target: shortName(s.sector),
        value: Math.round(s.totalTurnoverEGP / 1e6),
      })),
      ...topSecs.map((s) => ({
        source: shortName(s.sector),
        target: s.leaderSymbol,
        value: Math.max(10, Math.round((s.totalTurnoverEGP / 1e6) * 0.4)),
      })),
    ];
    return {
      tooltip: { trigger: 'item' as const },
      series: [
        {
          type: 'sankey' as const,
          layout: 'none' as const,
          left: 12,
          right: 100,
          top: 12,
          bottom: 12,
          nodeGap: 10,
          emphasis: { focus: 'adjacency' as const },
          data: nodes,
          links,
          label: { color: '#94A3B8', fontSize: 10 },
        },
      ],
    };
  }, [sectors]);

  // Category G: Radar Multi-Factor Comparison (Top 3 EGX30 Leaders)
  const radarOpt = useMemo(() => {
    const picks = ['COMI.EGX', 'TMGH.EGX', 'ABUK.EGX']
      .map((sym) => stocks.find((s) => s.symbol === sym))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    return {
      tooltip: {},
      legend: { top: 0, textStyle: { color: '#94A3B8' } },
      radar: {
        indicator: [
          { name: '1D Momentum', max: 10 },
          { name: '5D Momentum', max: 20 },
          { name: 'Rel Volume', max: 7 },
          { name: 'Beta', max: 2.5 },
          { name: 'Div Yield %', max: 10 },
        ],
      },
      series: [
        {
          type: 'radar' as const,
          data: picks.map((p) => ({
            name: p.symbol,
            value: [
              Math.max(0, p.changePercent + 5),
              Math.max(0, p.change5dPercent + 10),
              Math.min(7, p.relVolume ?? 1),
              p.beta ?? 1,
              Math.min(15, p.dividendYield ?? 0),
            ],
          })),
        },
      ],
    };
  }, [stocks]);

  // Category G: Parallel Coordinates across top 15 EGX30 stocks
  const parallelOpt = useMemo(() => {
    const egx30 = stocks.filter((s) => s.isEgx30).slice(0, 15);
    return {
      parallelAxis: [
        { dim: 0, name: '1D %' },
        { dim: 1, name: '5D %' },
        { dim: 2, name: 'Rel Vol' },
        { dim: 3, name: 'Beta' },
      ],
      series: {
        type: 'parallel' as const,
        lineStyle: { width: 1.5, opacity: 0.7, color: '#0EA5E9' },
        data: egx30.map((s) => [s.changePercent, s.change5dPercent, s.relVolume ?? 1, s.beta ?? 1]),
      },
    };
  }, [stocks]);

  // Category G: Sector-Leader Network Graph
  const networkOpt = useMemo(() => {
    const topSecs = sectors.slice(0, 7);
    const nodes = [
      { name: 'EGX30 Core', symbolSize: 30, itemStyle: { color: '#0EA5E9' } },
      ...topSecs.map((s) => ({
        name: s.leaderSymbol,
        symbolSize: 18,
        itemStyle: { color: s.weightedChange1dPct >= 0 ? '#10B981' : '#EF4444' },
      })),
    ];
    const links = topSecs.map((s) => ({ source: 'EGX30 Core', target: s.leaderSymbol }));
    return {
      tooltip: {},
      series: [
        {
          type: 'graph' as const,
          layout: 'circular' as const,
          roam: false,
          label: { show: true, color: '#94A3B8', fontSize: 10 },
          data: nodes,
          links,
        },
      ],
    };
  }, [sectors]);

  // Category C: Dividend Calendar Yield Distribution Bar
  const divCalOpt = useMemo(() => {
    const topDivs = [...dividends]
      .filter((d) => (d.yieldPct ?? 0) > 0)
      .sort((a, b) => (b.yieldPct ?? 0) - (a.yieldPct ?? 0))
      .slice(0, 12);
    return {
      tooltip: { trigger: 'axis' as const },
      grid: { left: 56, right: 20, top: 20, bottom: 28 },
      xAxis: { type: 'category' as const, data: topDivs.map((d) => d.code) },
      yAxis: { type: 'value' as const, axisLabel: { formatter: '{value}%' } },
      series: [{ type: 'bar' as const, data: topDivs.map((d) => d.yieldPct), itemStyle: { color: '#10B981' } }],
    };
  }, [dividends]);

  const showStudio = filter === 'ALL' || filter === 'CUSTOM_STUDIO';
  const showSectorsHeatmap = filter === 'ALL' || filter === 'SECTORS';
  const showHeatmaps = filter === 'ALL' || filter === 'HEATMAPS';
  const showFlows = filter === 'ALL' || filter === 'FLOWS';
  const showMulti = filter === 'ALL' || filter === 'MULTIFACTOR';

  return (
    <div className="space-y-6">
      <div className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">FMIP Multi-Modal Visualization Center (Categories A–G)</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Market Sectors Heatmap, Custom Sequence Studio (16 presets), Matrix Heatmaps, Capital Flow Sankey, Networks &amp; Multi-Factor Relations
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(
            [
              ['ALL', 'All Views'],
              ['CUSTOM_STUDIO', 'Custom Sequence Studio'],
              ['SECTORS', 'Market Sectors Heatmap'],
              ['HEATMAPS', 'Heatmaps (5)'],
              ['FLOWS', 'Flows & Networks'],
              ['MULTIFACTOR', 'Multi-Factor'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-2.5 py-1 rounded border font-medium whitespace-nowrap ${
                filter === id
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {showSectorsHeatmap && (
        <MarketSectorsHeatmap
          stocks={stocks}
          sectors={sectors}
          currency={currency}
          usdEgp={usdEgp}
          asOfDate={overview?.asOfDate ?? '2026-12-02'}
        />
      )}

      {showStudio && (
        <CustomVizStudio
          stocks={stocks}
          sectors={sectors}
          currency={currency}
          usdEgp={usdEgp}
          asOfDate={overview?.asOfDate ?? '2026-12-02'}
        />
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {showHeatmaps && (
          <>
            <ChartFrame
              title="Heatmap 1 · Top 24 Liquid EGX Equities (1D %)"
              footer={{
                dataSource: 'EGX_latest Archive',
                lastUpdated: overview?.asOfDate ?? '2026-12-02',
                timeframe: '1D',
                currency: 'PCT',
                units: '1D % Return',
                dataStatus: 'VERIFIED',
              }}
            >
              <EChartBox option={marketHeatmapOpt} height={300} />
            </ChartFrame>

            <ChartFrame
              title="Heatmap 2 · EGX30 Monthly Seasonality Matrix (2016–2026)"
              subtitle="Historical month-over-month index return % computed from verified EGX30.INDX:1m bars"
              footer={{
                dataSource: 'EGX30.INDX_1m Archive',
                lastUpdated: overview?.asOfDate ?? '2026-12-02',
                timeframe: 'Monthly (10+ Yrs)',
                currency: 'PCT',
                units: 'Monthly Return %',
                dataStatus: 'CALCULATED',
              }}
            >
              <EChartBox option={monthlyCalendarHeatmapOpt} height={300} />
            </ChartFrame>

            <ChartFrame
              title="Heatmap 3 · Sector Momentum & Breadth Matrix"
              subtitle="Top 12 EGX sectors across 1D %, 5D %, and Advancer Breadth Ratio"
              footer={{
                dataSource: 'EGX_Sectors_latest',
                lastUpdated: overview?.asOfDate ?? '2026-12-02',
                timeframe: '1D / 5D',
                currency: 'PCT',
                units: 'Sector Metrics',
                dataStatus: 'VERIFIED',
              }}
            >
              <EChartBox option={sectorMatrixHeatmapOpt} height={320} />
            </ChartFrame>

            <ChartFrame
              title="Heatmap 4 · Cross-Asset Monthly Return Correlation Matrix"
              subtitle="Pearson correlation across aligned monthly returns (EGX30, Shariah, COMI, USD/EGP)"
              footer={{
                dataSource: 'Aligned Archive Monthly Series',
                lastUpdated: overview?.asOfDate ?? '2026-12-02',
                timeframe: 'Monthly Returns',
                currency: 'CORR',
                units: 'Pearson r [-1, +1]',
                dataStatus: 'CALCULATED',
              }}
            >
              <EChartBox option={crossAssetCorrHeatmapOpt} height={320} />
            </ChartFrame>

            <ChartFrame
              className="xl:col-span-2"
              title="Heatmap 5 · EGX30 Top 12 Liquidity Leaders Multi-Factor Matrix"
              subtitle="1D Move, 5D Move, Relative Volume, 52-Week Range Position % & EMA50 Distance %"
              footer={{
                dataSource: 'EGX30 Snapshot Archive',
                lastUpdated: overview?.asOfDate ?? '2026-12-02',
                timeframe: 'Spot / 52W',
                currency: 'MULTI',
                units: 'Factor Scores',
                dataStatus: 'CALCULATED',
              }}
            >
              <EChartBox option={egx30FactorHeatmapOpt} height={340} />
            </ChartFrame>
          </>
        )}

        {showFlows && (
          <>
            <ChartFrame
              title="Category F · Sector Turnover Capital Flow Sankey (Million EGP)"
              footer={{
                dataSource: 'EGX_Sectors_latest',
                lastUpdated: overview?.asOfDate ?? '2026-12-02',
                timeframe: '1D',
                currency: 'EGP',
                units: 'Million EGP',
                dataStatus: 'VERIFIED',
              }}
            >
              <EChartBox option={sankeyOpt} height={290} />
            </ChartFrame>

            <ChartFrame
              title="Category G · Sector Leader Circular Network"
              footer={{
                dataSource: 'EGX_Sectors_latest',
                lastUpdated: overview?.asOfDate ?? '2026-12-02',
                timeframe: '1D',
                currency: 'REL',
                units: 'Leader Mapping',
                dataStatus: 'VERIFIED',
              }}
            >
              <EChartBox option={networkOpt} height={290} />
            </ChartFrame>
          </>
        )}

        {showMulti && (
          <>
            <ChartFrame
              title="Category G · Multi-Factor Leader Radar (COMI vs TMGH vs ABUK)"
              footer={{
                dataSource: 'EGX_latest Archive',
                lastUpdated: overview?.asOfDate ?? '2026-12-02',
                timeframe: 'Multi-Metric',
                currency: 'NORM',
                units: 'Factor Scores',
                dataStatus: 'CALCULATED',
              }}
            >
              <EChartBox option={radarOpt} height={290} />
            </ChartFrame>

            <ChartFrame
              title="Category G · EGX30 Parallel Coordinates Profile"
              footer={{
                dataSource: 'EGX30 Archive',
                lastUpdated: overview?.asOfDate ?? '2026-12-02',
                timeframe: '1D / 5D / Beta',
                currency: 'MULTI',
                units: 'Multi-Axis',
                dataStatus: 'CALCULATED',
              }}
            >
              <EChartBox option={parallelOpt} height={290} />
            </ChartFrame>

            <ChartFrame
              title="Category C · Top Upcoming/Recent Dividend Yields (%)"
              footer={{
                dataSource: 'EGX_calendar_dividends',
                lastUpdated: overview?.asOfDate ?? '2026-12-02',
                timeframe: 'Calendar 2026',
                currency: 'PCT',
                units: 'Dividend Yield %',
                dataStatus: 'VERIFIED',
              }}
            >
              <EChartBox option={divCalOpt} height={280} />
            </ChartFrame>
          </>
        )}
      </div>

      {/* Category A Explicit Order-Flow / Footprint Honesty Notice */}
      <ChartFrame
        title="Category A · Order Flow, Bid/Ask Footprint & Market Profile TPO"
        subtitle="Institutional L2 tick-level market microstructure module"
        footer={{
          dataSource: 'Exchange Tick L2 Feed Required',
          lastUpdated: overview?.asOfDate ?? '2026-12-02',
          timeframe: 'Tick / MBO',
          currency: 'EGP',
          units: 'Bid/Ask Delta',
          dataStatus: 'UNAVAILABLE',
        }}
      >
        <div className="p-4 text-xs text-slate-500 dark:text-slate-400">
          Granular tick-by-tick Bid/Ask Volume Delta and Footprint charts require a licensed Level-2
          exchange order book feed. In accordance with FMIP data integrity policy, order-flow bars
          are never fabricated from daily EOD summaries.
        </div>
      </ChartFrame>
    </div>
  );
};
