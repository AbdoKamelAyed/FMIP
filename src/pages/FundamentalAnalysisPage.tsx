import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import {
  formatCompactNumber,
  formatPrice,
  formatRegionalCompact,
  formatRegionalPrice,
} from '../utils/formatters.ts';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';
import {
  MethodologyDisclosure,
  ResearchWorkflowBar,
} from '../components/common/WorkstationPrimitives.tsx';
import { deriveShariahInputsFromStock, evaluateAaoifiStandard21 } from '../engines/shariahEngine.ts';

type FundamentalTab = 'VALUATION' | 'DIVIDENDS';
type CoverageFilter = 'ALL' | 'COMPLETE' | 'HIGH_YIELD';

export const FundamentalAnalysisPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    stocks,
    dividends,
    comiDividends,
    overview,
    liveTicks,
    marketRegion,
    currency,
    loading,
    setSelectedSymbol,
  } = useAppStore();
  const usdEgp = liveTicks?.fx?.usdEgp ?? overview?.usdEgpRate ?? 53.96;
  const regionProfile = INTERNATIONAL_MARKETS[marketRegion] ?? INTERNATIONAL_MARKETS.EGX;
  const [sectorFilter, setSectorFilter] = useState('ALL');
  const [activeTab, setActiveTab] = useState<FundamentalTab>('VALUATION');
  const [coverageFilter, setCoverageFilter] = useState<CoverageFilter>('ALL');
  const [clipYieldOutliers, setClipYieldOutliers] = useState(true);

  useEffect(() => {
    setSectorFilter('ALL');
    setActiveTab('VALUATION');
  }, [marketRegion]);

  const sectorStocks = useMemo(
    () => stocks.filter((s) => sectorFilter === 'ALL' || s.sector === sectorFilter),
    [stocks, sectorFilter],
  );

  const coverageStats = useMemo(() => {
    const withPe = sectorStocks.filter((s) => s.peRatio !== null && s.peRatio > 0);
    const egx30Stocks = sectorStocks.filter((s) => s.isEgx30);
    const egx30WithPe = egx30Stocks.filter((s) => s.peRatio !== null && s.peRatio > 0);
    const withPositiveYield = sectorStocks.filter(
      (s) => s.dividendYield !== null && s.dividendYield > 0,
    );
    const sortedPe = withPe.map((s) => s.peRatio as number).sort((a, b) => a - b);
    const medianPe =
      sortedPe.length > 0 ? sortedPe[Math.floor(sortedPe.length / 2)] : null;
    const avgYield =
      withPositiveYield.length > 0
        ? withPositiveYield.reduce((acc, s) => acc + (s.dividendYield ?? 0), 0) /
          withPositiveYield.length
        : null;
    const bothCount = sectorStocks.filter(
      (s) => s.peRatio !== null && s.peRatio > 0 && s.dividendYield !== null && s.dividendYield > 0,
    ).length;

    return {
      total: sectorStocks.length,
      withPeCount: withPe.length,
      egx30Count: egx30Stocks.length,
      egx30PeCount: egx30WithPe.length,
      withPositiveYieldCount: withPositiveYield.length,
      bothCount,
      medianPe,
      avgYield,
    };
  }, [sectorStocks]);

  const valuedStocks = useMemo(() => {
    const base = sectorStocks.filter((s) => {
      if (coverageFilter === 'COMPLETE') {
        return s.peRatio !== null && s.peRatio > 0 && s.dividendYield !== null && s.dividendYield > 0;
      }
      if (coverageFilter === 'HIGH_YIELD') {
        return s.dividendYield !== null && s.dividendYield >= 3;
      }
      return s.peRatio !== null || s.dividendYield !== null || s.eps !== null;
    });

    return base.sort((a, b) => {
      const aComplete = a.peRatio !== null && a.peRatio > 0 && a.dividendYield !== null && a.dividendYield > 0 ? 2 : a.peRatio !== null && a.peRatio > 0 ? 1 : 0;
      const bComplete = b.peRatio !== null && b.peRatio > 0 && b.dividendYield !== null && b.dividendYield > 0 ? 2 : b.peRatio !== null && b.peRatio > 0 ? 1 : 0;
      if (bComplete !== aComplete) return bComplete - aComplete;
      return (b.dollarVolume ?? 0) - (a.dollarVolume ?? 0);
    });
  }, [sectorStocks, coverageFilter]);

  const scatterEquities = useMemo(
    () =>
      sectorStocks.filter(
        (s) =>
          s.peRatio !== null &&
          s.peRatio > 0 &&
          s.peRatio <= 80 &&
          (s.dividendYield ?? 0) >= 0 &&
          (!clipYieldOutliers || (s.dividendYield ?? 0) <= 25),
      ),
    [sectorStocks, clipYieldOutliers],
  );

  const outlierCount = useMemo(
    () =>
      sectorStocks.filter(
        (s) =>
          s.peRatio !== null &&
          s.peRatio > 0 &&
          s.peRatio <= 80 &&
          (s.dividendYield ?? 0) > 25,
      ).length,
    [sectorStocks],
  );

  const valuationScatterOpt = useMemo(() => {
    const pts = scatterEquities.map((s) => ({
      name: s.symbol,
      companyName: s.name,
      sector: s.sector,
      eps: s.eps,
      cur: s.currency,
      dataSource: s.dataSource,
      value: [s.peRatio as number, s.dividendYield ?? 0, s.eps ?? 0],
      itemStyle: { color: s.isEgx30 ? '#0EA5E9' : '#10B981' },
    }));
    return {
      tooltip: {
        trigger: 'item' as const,
        formatter: (p: {
          name?: string;
          data?: {
            companyName?: string;
            sector?: string;
            eps?: number | null;
            cur?: string;
            dataSource?: string;
          };
          value?: number[];
        }) => {
          const epsText =
            p.data?.eps !== null && p.data?.eps !== undefined ? p.data.eps.toFixed(2) : '—';
          return [
            `<strong>${p.name ?? ''}</strong> · ${p.data?.companyName ?? ''}`,
            `Sector: ${p.data?.sector ?? marketRegion}`,
            `P/E Ratio: <strong>${(p.value?.[0] ?? 0).toFixed(2)}x</strong>`,
            `Dividend Yield: <strong>${(p.value?.[1] ?? 0).toFixed(2)}%</strong>`,
            `EPS: ${epsText} ${p.data?.cur ?? regionProfile.currencyCode}`,
            `<span style="font-size:10px;opacity:0.75">${p.data?.dataSource ?? marketRegion}</span>`,
          ].join('<br/>');
        },
      },
      grid: { left: 52, right: 24, top: 24, bottom: 40 },
      xAxis: {
        type: 'value' as const,
        name: 'P/E Ratio (x)',
        nameLocation: 'middle' as const,
        nameGap: 25,
      },
      yAxis: {
        type: 'value' as const,
        name: 'Div Yield %',
        min: 0,
      },
      series: [
        {
          type: 'scatter' as const,
          symbolSize: 10,
          data: pts,
          emphasis: { scale: 1.5 },
        },
      ],
    };
  }, [scatterEquities]);

  const comiDivOpt = useMemo(() => {
    const sorted = [...comiDividends].sort((a, b) => a.exDate.localeCompare(b.exDate));
    return {
      tooltip: { trigger: 'axis' as const },
      grid: { left: 48, right: 20, top: 20, bottom: 28 },
      xAxis: { type: 'category' as const, data: sorted.map((d) => d.exDate.slice(0, 4)) },
      yAxis: { type: 'value' as const, name: 'EGP / Share' },
      series: [
        {
          name: 'COMI Dividend (Unadjusted EGP)',
          type: 'bar' as const,
          data: sorted.map((d) => d.dividend),
          itemStyle: { color: '#10B981' },
        },
      ],
    };
  }, [comiDividends]);

  const uniqueSectors = useMemo(
    () => ['ALL', ...Array.from(new Set(stocks.map((s) => s.sector))).sort()],
    [stocks],
  );

  const filteredDividends = useMemo(
    () => dividends.filter((d) => sectorFilter === 'ALL' || d.sector === sectorFilter),
    [dividends, sectorFilter],
  );

  return (
    <div className="space-y-4">
      <ResearchWorkflowBar activeStep="compare" />

      <MethodologyDisclosure
        title="Valuation Multiples, Yields & AAOIFI Screen"
        titleAr="مضاعفات التقييم والعوائد وفحص AAOIFI"
        methodology="Trailing P/E, EPS, dividend yield, market cap weighting, and AAOIFI Standard No. 21 screening thresholds (interest debt <=30%, deposits <=30%, impermissible revenue <=5%)."
        methodologyAr="مكرر الربحية لآخر ١٢ شهراً، ربحية السهم، عائد التوزيع، وضوابط معيار أيوفي رقم ٢١ الشرعي."
        assumptions="Relies on latest reported TTM filings from TradingView/Yahoo screeners; missing multiples are excluded rather than imputed."
        assumptionsAr="يعتمد على أحدث الإفصاحات المنشورة؛ يتم استبعاد المضاعفات غير المتوفرة دون تقديرها."
        period="TTM / Annual"
        source={`${marketRegion} Exchange Screener`}
      />

      {/* Valuation & Yield Coverage Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="fmip-panel p-3.5">
          <div className="text-[11px] uppercase text-slate-400">Valued Equities (P/E)</div>
          <div className="text-xl font-mono font-bold mt-1 text-sky-600 dark:text-sky-400 tabular-nums">
            {loading ? '…' : `${coverageStats.withPeCount} / ${coverageStats.total}`}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {coverageStats.bothCount} with both P/E &amp; Yield
          </div>
        </div>
        <div className="fmip-panel p-3.5">
          <div className="text-[11px] uppercase text-slate-400">
            {marketRegion === 'EGX' ? 'EGX30 P/E Coverage' : `${regionProfile.mainIndexName} Leaders P/E`}
          </div>
          <div className="text-xl font-mono font-bold mt-1 text-emerald-500 tabular-nums">
            {loading
              ? '…'
              : `${coverageStats.egx30PeCount} / ${coverageStats.egx30Count || coverageStats.total}`}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {regionProfile.exchangeName} Live
          </div>
        </div>
        <div className="fmip-panel p-3.5">
          <div className="text-[11px] uppercase text-slate-400">
            Median {marketRegion} P/E
          </div>
          <div className="text-xl font-mono font-bold mt-1 tabular-nums">
            {coverageStats.medianPe !== null ? `${coverageStats.medianPe.toFixed(2)}x` : '—'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {sectorFilter === 'ALL' ? `All active ${marketRegion} sectors` : sectorFilter}
          </div>
        </div>
        <div className="fmip-panel p-3.5">
          <div className="text-[11px] uppercase text-slate-400">Paying Dividend Yield</div>
          <div className="text-xl font-mono font-bold mt-1 text-emerald-500 tabular-nums">
            {coverageStats.avgYield !== null ? `${coverageStats.avgYield.toFixed(2)}%` : '—'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {coverageStats.withPositiveYieldCount} dividend-paying equities
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartFrame
          title={`${regionProfile.flag} Valuation Matrix: P/E Ratio vs Dividend Yield %`}
          subtitle={`${scatterEquities.length} equities plotted (P/E ≤ 80x)`}
          actions={
            outlierCount > 0 ? (
              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={clipYieldOutliers}
                  onChange={(e) => setClipYieldOutliers(e.target.checked)}
                />
                <span>Focus ≤ 25% Yield ({outlierCount} outliers)</span>
              </label>
            ) : undefined
          }
          footer={{
            dataSource: `${marketRegion} TradingView & Yahoo Fundamentals`,
            lastUpdated: overview?.asOfDate ?? '2026-12-03',
            timeframe: 'TTM / FY',
            currency: 'MULTIPLES',
            units: 'x / %',
            dataStatus: loading
              ? 'CALCULATED'
              : scatterEquities.length > 0
                ? 'VERIFIED'
                : 'UNAVAILABLE',
          }}
        >
          {loading && stocks.length === 0 ? (
            <div className="h-[320px] flex items-center justify-center text-xs text-slate-400">
              Synchronizing live P/E &amp; dividend yields for {regionProfile.countryName}…
            </div>
          ) : scatterEquities.length > 0 ? (
            <EChartBox option={valuationScatterOpt} height={320} />
          ) : (
            <div className="h-[320px] flex items-center justify-center text-xs text-slate-400">
              No equities in {sectorFilter} currently have positive trailing P/E multiples.
            </div>
          )}
        </ChartFrame>

        {marketRegion === 'EGX' ? (
          <ChartFrame
            title="COMI.EGX Multi-Year Dividend History"
            subtitle="Annual cash distributions per share (2022–2026)"
            footer={{
              dataSource: 'COMI.EGX_dividends Archive',
              lastUpdated: '2026-04-07',
              timeframe: 'Annual',
              currency: 'EGP',
              units: 'EGP / Share',
              dataStatus: 'VERIFIED',
            }}
          >
            <EChartBox option={comiDivOpt} height={320} />
          </ChartFrame>
        ) : (
          <ChartFrame
            title={`${regionProfile.countryName} Top Market Cap & Dividend Leaders`}
            subtitle={`Largest equities on ${regionProfile.exchangeName} sorted by capitalization`}
            footer={{
              dataSource: `${marketRegion} TradingView Live Screener`,
              lastUpdated: overview?.asOfDate ?? '2026-12-03',
              timeframe: 'TTM',
              currency: regionProfile.currencyCode,
              units: 'Market Cap',
              dataStatus: 'VERIFIED',
            }}
          >
            <EChartBox
              option={{
                tooltip: { trigger: 'axis' as const },
                grid: { left: 95, right: 20, top: 20, bottom: 28 },
                xAxis: {
                  type: 'value' as const,
                  axisLabel: { fontSize: 10, formatter: (v: number) => formatCompactNumber(v) },
                },
                yAxis: {
                  type: 'category' as const,
                  inverse: true,
                  data: [...stocks]
                    .sort((a, b) => b.marketCap - a.marketCap)
                    .slice(0, 10)
                    .map((s) => s.code),
                },
                series: [
                  {
                    type: 'bar' as const,
                    data: [...stocks]
                      .sort((a, b) => b.marketCap - a.marketCap)
                      .slice(0, 10)
                      .map((s) => ({
                        value: s.marketCap,
                        itemStyle: { color: s.changePercent >= 0 ? '#10B981' : '#EF4444' },
                      })),
                  },
                ],
              }}
              height={320}
            />
          </ChartFrame>
        )}
      </div>

      {/* Valuation Multiples & Corporate Dividend Calendar */}
      <div className="fmip-panel overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold me-2">
              {regionProfile.countryName} Valuation &amp; Fundamentals ({valuedStocks.length} Valued)
            </h3>
            <button
              type="button"
              onClick={() => setActiveTab('VALUATION')}
              className={`px-2.5 py-1 text-xs rounded font-medium border transition ${
                activeTab === 'VALUATION'
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-slate-200 dark:border-slate-700'
              }`}
            >
              P/E &amp; Yield Table ({valuedStocks.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('DIVIDENDS')}
              className={`px-2.5 py-1 text-xs rounded font-medium border transition ${
                activeTab === 'DIVIDENDS'
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-slate-200 dark:border-slate-700'
              }`}
            >
              Dividend Calendar ({filteredDividends.length})
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'VALUATION' && (
              <div className="flex items-center gap-1 text-[11px]">
                {(
                  [
                    ['ALL', 'All Valued'],
                    ['COMPLETE', 'P/E + Yield'],
                    ['HIGH_YIELD', 'Yield ≥ 3%'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCoverageFilter(key)}
                    className={`px-2 py-1 rounded border ${
                      coverageFilter === key
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            <select
              aria-label="Filter fundamentals by sector"
              value={sectorFilter}
              onChange={(e) => setSectorFilter(e.target.value)}
              className="px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
            >
              {uniqueSectors.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[380px]">
          {activeTab === 'VALUATION' ? (
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="text-start px-3 py-2 font-medium">Symbol</th>
                  <th className="text-start px-3 py-2 font-medium">Company</th>
                  <th className="text-start px-3 py-2 font-medium">Sector</th>
                  <th className="text-end px-3 py-2 font-medium">
                    Close ({marketRegion === 'EGX' ? currency : regionProfile.currencyCode})
                  </th>
                  <th className="text-end px-3 py-2 font-medium">P/E Ratio</th>
                  <th className="text-end px-3 py-2 font-medium">EPS</th>
                  <th className="text-end px-3 py-2 font-medium">Dividend Yield %</th>
                  <th className="text-end px-3 py-2 font-medium">Market Cap</th>
                  <th className="text-end px-3 py-2 font-medium">AAOIFI Shariah</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {valuedStocks.map((s) => (
                  <tr
                    key={s.symbol}
                    onClick={() => {
                      setSelectedSymbol(s.symbol);
                      navigate('/stocks');
                    }}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <td className="px-3 py-2 font-mono font-semibold text-sky-600 dark:text-sky-400">
                      <div className="flex items-center gap-2">
                        <CompanyLogo code={s.code} symbol={s.symbol} logoid={s.logoid} size="xs" />
                        <span>{s.symbol}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 truncate max-w-[200px]">{s.name}</td>
                    <td className="px-3 py-2 text-slate-500 truncate max-w-[160px]">{s.sector}</td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums">
                      {formatRegionalPrice(s.close, s.currency, currency, usdEgp)}
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums font-medium">
                      {s.peRatio !== null ? `${s.peRatio.toFixed(2)}x` : '—'}
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums">
                      {s.eps !== null ? `${s.eps.toFixed(2)} ${s.currency}` : '—'}
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums text-emerald-500 font-medium">
                      {s.dividendYield !== null ? `${s.dividendYield.toFixed(2)}%` : '—'}
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums text-slate-500">
                      {s.marketCap > 0
                        ? formatRegionalCompact(s.marketCap, s.currency, currency, usdEgp)
                        : '—'}
                    </td>
                    <td className="px-3 py-2 text-end font-mono text-[11px] whitespace-nowrap">
                      {(() => {
                        const sh = evaluateAaoifiStandard21(deriveShariahInputsFromStock(s));
                        return (
                          <span
                            className={
                              sh.status === 'COMPLIANT'
                                ? 'text-emerald-500 font-semibold'
                                : sh.status === 'REVIEW_REQUIRED'
                                  ? 'text-amber-500 font-semibold'
                                  : 'text-rose-500'
                            }
                          >
                            {sh.status === 'COMPLIANT' ? 'Compliant' : sh.status === 'REVIEW_REQUIRED' ? 'Watch' : 'Excluded'}
                          </span>
                        );
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="text-start px-3 py-2 font-medium">Symbol</th>
                  <th className="text-start px-3 py-2 font-medium">Company</th>
                  <th className="text-start px-3 py-2 font-medium">Sector</th>
                  <th className="text-start px-3 py-2 font-medium">Ex-Date</th>
                  <th className="text-end px-3 py-2 font-medium">Dividend</th>
                  <th className="text-end px-3 py-2 font-medium">Close ({currency})</th>
                  <th className="text-end px-3 py-2 font-medium">Yield %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredDividends.map((d, i) => (
                  <tr
                    key={`${d.symbol}-${d.exDate}-${i}`}
                    onClick={() => {
                      setSelectedSymbol(d.symbol);
                      navigate('/stocks');
                    }}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <td className="px-3 py-2 font-mono font-semibold text-sky-600 dark:text-sky-400">
                      <div className="flex items-center gap-2">
                        <CompanyLogo code={d.code} symbol={d.symbol} size="xs" />
                        <span>{d.symbol}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 truncate max-w-[200px]">{d.name}</td>
                    <td className="px-3 py-2 text-slate-500">{d.sector}</td>
                    <td className="px-3 py-2 font-mono">{d.exDate}</td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums">
                      {d.dividend.toFixed(3)} {d.currency}
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums">
                      {formatPrice(d.closePrice, currency, usdEgp)}
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums text-emerald-500 font-medium">
                      {d.yieldPct !== null ? `${d.yieldPct.toFixed(2)}%` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
