import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Globe2, Layers, Search, TrendingUp } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import { MarketSectorsHeatmap } from '../components/visualizations/MarketSectorsHeatmap.tsx';
import {
  buildGlobalSectorMatrix,
  computeLiveSectorsFromStocks,
} from '../engines/sectorAnalytics.ts';
import {
  formatCompactNumber,
  formatRegionalCompact,
  formatRegionalPrice,
  formatSignedPct,
} from '../utils/formatters.ts';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';

type SectorSortKey = 'TURNOVER' | 'CHANGE_1D' | 'CHANGE_5D' | 'ADVANCERS';

export const SectorsPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    sectors: storeSectors,
    stocks,
    baseEgxStocks,
    regionalStocksCache,
    overview,
    liveTicks,
    currency,
    language,
    marketRegion,
    setMarketRegion,
    setSelectedSymbol,
  } = useAppStore();
  const isAr = language === 'ar';
  const usdEgp = liveTicks?.fx?.usdEgp ?? overview?.usdEgpRate ?? 54.07;
  const regionProfile = INTERNATIONAL_MARKETS[marketRegion] ?? INTERNATIONAL_MARKETS.EGX;
  const nativeCurrency = stocks[0]?.currency ?? regionProfile.currencyCode;
  const isRegionOpen = liveTicks?.marketOpenMap?.[marketRegion] === true;

  const [viewTab, setViewTab] = useState<'ACTIVE_MARKET' | 'GLOBAL_MATRIX'>('ACTIVE_MARKET');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SectorSortKey>('TURNOVER');

  const liveSectors = useMemo(
    () =>
      computeLiveSectorsFromStocks({
        stocks,
        baseSectors: storeSectors,
        liveEquities: liveTicks?.equities,
        applyLiveTicks: isRegionOpen,
      }),
    [stocks, storeSectors, liveTicks?.equities, isRegionOpen],
  );

  const sortedSectors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? liveSectors.filter(
          (s) =>
            s.sector.toLowerCase().includes(q) ||
            s.leaderSymbol.toLowerCase().includes(q),
        )
      : liveSectors;
    return [...filtered].sort((a, b) => {
      if (sortBy === 'CHANGE_1D') return b.weightedChange1dPct - a.weightedChange1dPct;
      if (sortBy === 'CHANGE_5D') return b.weightedChange5dPct - a.weightedChange5dPct;
      if (sortBy === 'ADVANCERS') return b.advancers - a.advancers;
      return b.totalTurnoverEGP - a.totalTurnoverEGP;
    });
  }, [liveSectors, searchQuery, sortBy]);

  const globalMatrix = useMemo(() => {
    const cacheWithEgx = {
      ...regionalStocksCache,
      EGX:
        regionalStocksCache.EGX && regionalStocksCache.EGX.length > 0
          ? regionalStocksCache.EGX
          : baseEgxStocks,
    };
    const all = buildGlobalSectorMatrix(
      cacheWithEgx,
      liveTicks?.equities,
      liveTicks?.marketOpenMap,
    );
    const q = searchQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (r) =>
        r.sector.toLowerCase().includes(q) ||
        r.leaderSymbol.toLowerCase().includes(q) ||
        r.countryName.toLowerCase().includes(q) ||
        r.region.toLowerCase().includes(q),
    );
  }, [regionalStocksCache, liveTicks?.equities, liveTicks?.marketOpenMap, searchQuery]);

  const [selectedSector, setSelectedSector] = useState<string>(liveSectors[0]?.sector ?? 'Technology');

  useEffect(() => {
    if (liveSectors.length > 0 && !liveSectors.some((s) => s.sector === selectedSector)) {
      setSelectedSector(liveSectors[0].sector);
    }
  }, [liveSectors, selectedSector]);

  const topGainingSector = useMemo(
    () => [...liveSectors].sort((a, b) => b.weightedChange1dPct - a.weightedChange1dPct)[0] ?? null,
    [liveSectors],
  );
  const topTurnoverSector = useMemo(
    () => [...liveSectors].sort((a, b) => b.totalTurnoverEGP - a.totalTurnoverEGP)[0] ?? null,
    [liveSectors],
  );

  const rotationOpt = useMemo(
    () => ({
      tooltip: { trigger: 'item' as const },
      grid: { left: 50, right: 24, top: 24, bottom: 36 },
      xAxis: { type: 'value' as const, name: '5D %' },
      yAxis: { type: 'value' as const, name: '1D %' },
      series: [
        {
          type: 'scatter' as const,
          symbolSize: (val: number[]) => Math.max(10, Math.min(34, (val[2] ?? 1) * 1.1)),
          data: liveSectors.map((s) => ({
            name: s.sector,
            value: [s.weightedChange5dPct, s.weightedChange1dPct, s.stockCount],
            itemStyle: {
              color: s.weightedChange1dPct >= 0 ? '#10B981' : '#EF4444',
            },
          })),
        },
      ],
    }),
    [liveSectors],
  );

  const sectorTurnoverBarOpt = useMemo(() => {
    const sorted = [...liveSectors].sort((a, b) => b.totalTurnoverEGP - a.totalTurnoverEGP);
    return {
      tooltip: { trigger: 'axis' as const },
      grid: { left: 145, right: 20, top: 14, bottom: 28 },
      xAxis: {
        type: 'value' as const,
        axisLabel: {
          fontSize: 10,
          formatter: (v: number) =>
            marketRegion === 'EGX'
              ? formatCompactNumber(v, currency, usdEgp)
              : formatCompactNumber(v),
        },
      },
      yAxis: {
        type: 'category' as const,
        inverse: true,
        data: sorted.map((s) => s.sector),
        axisLabel: { fontSize: 10, width: 135, overflow: 'truncate' as const },
      },
      series: [
        {
          type: 'bar' as const,
          data: sorted.map((s) => ({
            value: s.totalTurnoverEGP,
            itemStyle: { color: s.weightedChange1dPct >= 0 ? '#059669' : '#BE123C' },
          })),
        },
      ],
    };
  }, [liveSectors, currency, usdEgp, marketRegion]);

  const sectorStocks = useMemo(
    () =>
      stocks
        .filter((s) => (s.sector || 'Other').trim() === selectedSector)
        .sort((a, b) => b.dollarVolume - a.dollarVolume),
    [stocks, selectedSector],
  );

  const displayCurLabel = marketRegion === 'EGX' ? currency : currency === 'USD' ? 'USD' : nativeCurrency;

  return (
    <div className="space-y-6">
      {/* KPI & Controls Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg">
          <div className="text-[11px] uppercase text-slate-500">{isAr ? 'القطاعات النشطة' : 'Active Sectors'}</div>
          <div className="text-lg font-bold font-mono tabular-nums mt-0.5">
            {liveSectors.length} · {regionProfile.flag} {marketRegion}
          </div>
          <div className="text-[11px] text-slate-400">
            {isRegionOpen ? (isAr ? 'محدّثة لحظياً' : 'Live tick updated') : (isAr ? 'إغلاق الجلسة الرسمي' : 'Official session close')}
          </div>
        </div>
        <div className="p-3.5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg">
          <div className="text-[11px] uppercase text-slate-500">{isAr ? 'أفضل قطاع اليوم' : 'Top 1D Sector'}</div>
          <div className="text-sm font-bold truncate mt-0.5">{topGainingSector?.sector ?? '—'}</div>
          <div className={`text-xs font-mono font-semibold tabular-nums ${(topGainingSector?.weightedChange1dPct ?? 0) >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
            {topGainingSector ? formatSignedPct(topGainingSector.weightedChange1dPct) : '—'}
          </div>
        </div>
        <div className="p-3.5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg">
          <div className="text-[11px] uppercase text-slate-500">{isAr ? 'الأكثر سيولة' : 'Liquidity Leader Sector'}</div>
          <div className="text-sm font-bold truncate mt-0.5">{topTurnoverSector?.sector ?? '—'}</div>
          <div className="text-xs font-mono text-sky-500 tabular-nums">
            {topTurnoverSector
              ? marketRegion === 'EGX'
                ? formatCompactNumber(topTurnoverSector.totalTurnoverEGP, currency, usdEgp)
                : formatRegionalCompact(topTurnoverSector.totalTurnoverEGP, nativeCurrency, currency, usdEgp)
              : '—'}
          </div>
        </div>
        <div className="p-3.5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg">
          <div className="text-[11px] uppercase text-slate-500">{isAr ? 'الأسواق المغطاة عالمياً' : 'Global Sector Matrix'}</div>
          <div className="text-lg font-bold font-mono tabular-nums mt-0.5">{globalMatrix.length}</div>
          <div className="text-[11px] text-slate-400">{isAr ? 'عبر 9 أسواق عالمية' : 'Across 9 global markets'}</div>
        </div>
      </div>

      {/* Mode Switch + Search + Sort Bar */}
      <div className="p-3.5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewTab('ACTIVE_MARKET')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border ${
              viewTab === 'ACTIVE_MARKET'
                ? 'bg-sky-600 text-white border-sky-600'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{isAr ? `قطاعات ${regionProfile.countryNameAr || regionProfile.countryName}` : `${marketRegion} Live Sectors (${liveSectors.length})`}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewTab('GLOBAL_MATRIX')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border ${
              viewTab === 'GLOBAL_MATRIX'
                ? 'bg-sky-600 text-white border-sky-600'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Globe2 className="w-3.5 h-3.5" />
            <span>{isAr ? 'مصفوفة قطاعات الـ 9 أسواق' : `Global 9-Market Sector Leaders (${globalMatrix.length})`}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isAr ? 'ابحث بالقطاع أو الرمز القيادي...' : 'Filter sector or leader...'}
              className="ps-8 pe-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] w-52"
            />
          </div>
          {viewTab === 'ACTIVE_MARKET' && (
            <div className="inline-flex border border-slate-200 dark:border-slate-700 rounded overflow-hidden text-[11px] font-mono">
              {(
                [
                  ['TURNOVER', isAr ? 'السيولة' : 'Turnover'],
                  ['CHANGE_1D', '1D %'],
                  ['CHANGE_5D', '5D %'],
                  ['ADVANCERS', isAr ? 'الصاعدون' : 'Advancers'],
                ] as [SectorSortKey, string][]
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSortBy(k)}
                  className={`px-2.5 py-1 ${
                    sortBy === k
                      ? 'bg-sky-600 text-white font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {viewTab === 'GLOBAL_MATRIX' ? (
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-sky-500" />
              <span>
                {isAr
                  ? 'مصفوفة قيادات القطاعات عبر الأسواق العالمية التسعة (اضغط للانتقال للسهم)'
                  : 'Global 9-Market Sector Leaders Matrix (Click row to inspect sector leader)'}
              </span>
            </h3>
          </div>
          <div className="overflow-x-auto max-h-[640px]">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400 sticky top-0">
                <tr>
                  <th className="text-start px-3 py-2 font-medium">{isAr ? 'السوق' : 'Market'}</th>
                  <th className="text-start px-3 py-2 font-medium">{isAr ? 'القطاع' : 'Sector'}</th>
                  <th className="text-start px-3 py-2 font-medium">{isAr ? 'القائد' : 'Leader'}</th>
                  <th className="text-end px-3 py-2 font-medium">{isAr ? 'الأسهم' : 'Stocks'}</th>
                  <th className="text-end px-3 py-2 font-medium">1D %</th>
                  <th className="text-end px-3 py-2 font-medium">5D %</th>
                  <th className="text-end px-3 py-2 font-medium">{isAr ? 'الصعود / الهبوط' : 'Adv / Dec'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {globalMatrix.map((row) => (
                  <tr
                    key={`${row.region}-${row.sector}`}
                    onClick={() => {
                      setMarketRegion(row.region);
                      if (row.leaderSymbol) {
                        setSelectedSymbol(row.leaderSymbol);
                        navigate('/stocks');
                      }
                    }}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <td className="px-3 py-2 font-mono whitespace-nowrap">
                      <span>{row.flag}</span>{' '}
                      <span className="font-semibold text-slate-700 dark:text-slate-200">{row.region}</span>
                    </td>
                    <td className="px-3 py-2 font-medium">{row.sector}</td>
                    <td className="px-3 py-2 font-mono text-sky-600 dark:text-sky-400">
                      <div className="flex items-center gap-1.5">
                        <CompanyLogo
                          code={row.leaderSymbol.split('.')[0]}
                          symbol={row.leaderSymbol}
                          size="xs"
                        />
                        <span>{row.leaderSymbol}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums">{row.stockCount}</td>
                    <td
                      className={`px-3 py-2 text-end font-mono tabular-nums ${
                        row.weightedChange1dPct >= 0 ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    >
                      {formatSignedPct(row.weightedChange1dPct)}
                    </td>
                    <td
                      className={`px-3 py-2 text-end font-mono tabular-nums ${
                        row.weightedChange5dPct >= 0 ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    >
                      {formatSignedPct(row.weightedChange5dPct)}
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums">
                      {row.advancers} / {row.decliners}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <>
          <MarketSectorsHeatmap
            stocks={stocks}
            sectors={liveSectors}
            currency={currency}
            usdEgp={usdEgp}
            asOfDate={overview?.asOfDate ?? '2026-12-07'}
          />

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <ChartFrame
              title={`${regionProfile.countryName} Sector Turnover Concentration (Ranked)`}
              subtitle={`Liquidity distribution across ${liveSectors.length} ${regionProfile.countryName} sectors colored by 1D direction`}
              footer={{
                dataSource: `${marketRegion}_Sectors_Live`,
                lastUpdated: overview?.asOfDate ?? '2026-12-07',
                timeframe: '1D',
                currency: displayCurLabel,
                units: `Turnover (${displayCurLabel})`,
                dataStatus: 'VERIFIED',
              }}
            >
              <EChartBox option={sectorTurnoverBarOpt} height={340} />
            </ChartFrame>

            <ChartFrame
              title="Sector Rotation Quadrant (1D vs 5D Momentum)"
              subtitle="Bubble size proportional to constituent stock count"
              footer={{
                dataSource: `${marketRegion}_Sectors_Live`,
                lastUpdated: overview?.asOfDate ?? '2026-12-07',
                timeframe: '1D vs 5D',
                currency: 'PCT',
                units: 'Weighted % Return',
                dataStatus: 'VERIFIED',
              }}
            >
              <EChartBox option={rotationOpt} height={340} />
            </ChartFrame>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="xl:col-span-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-semibold">
                  {isAr
                    ? `جميع قطاعات ${regionProfile.countryNameAr || regionProfile.countryName} (${sortedSectors.length})`
                    : `All ${sortedSectors.length} ${regionProfile.countryName} Sectors (Click row to inspect constituents)`}
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="text-start px-3 py-2 font-medium">{isAr ? 'القطاع' : 'Sector'}</th>
                      <th className="text-start px-3 py-2 font-medium">{isAr ? 'القائد' : 'Leader'}</th>
                      <th className="text-end px-3 py-2 font-medium">{isAr ? 'الأسهم' : 'Stocks'}</th>
                      <th className="text-end px-3 py-2 font-medium">{isAr ? 'السيولة' : `Turnover (${displayCurLabel})`}</th>
                      <th className="text-end px-3 py-2 font-medium">1D %</th>
                      <th className="text-end px-3 py-2 font-medium">5D %</th>
                      <th className="text-end px-3 py-2 font-medium">{isAr ? 'صاعد / هابط' : 'Adv / Dec'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {sortedSectors.map((s) => (
                      <tr
                        key={s.sector}
                        onClick={() => setSelectedSector(s.sector)}
                        className={`cursor-pointer ${
                          selectedSector === s.sector
                            ? 'bg-sky-50/70 dark:bg-sky-500/10'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="px-3 py-2 font-medium">{s.sector}</td>
                        <td className="px-3 py-2 font-mono text-sky-600 dark:text-sky-400">
                          <div className="flex items-center gap-1.5">
                            <CompanyLogo
                              code={s.leaderSymbol.split('.')[0]}
                              symbol={s.leaderSymbol}
                              size="xs"
                            />
                            <span>{s.leaderSymbol}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-end font-mono tabular-nums">{s.stockCount}</td>
                        <td className="px-3 py-2 text-end font-mono tabular-nums">
                          {marketRegion === 'EGX'
                            ? formatCompactNumber(s.totalTurnoverEGP, currency, usdEgp)
                            : formatRegionalCompact(s.totalTurnoverEGP, nativeCurrency, currency, usdEgp)}
                        </td>
                        <td
                          className={`px-3 py-2 text-end font-mono tabular-nums ${
                            s.weightedChange1dPct >= 0 ? 'text-emerald-500' : 'text-rose-500'
                          }`}
                        >
                          {formatSignedPct(s.weightedChange1dPct)}
                        </td>
                        <td
                          className={`px-3 py-2 text-end font-mono tabular-nums ${
                            s.weightedChange5dPct >= 0 ? 'text-emerald-500' : 'text-rose-500'
                          }`}
                        >
                          {formatSignedPct(s.weightedChange5dPct)}
                        </td>
                        <td className="px-3 py-2 text-end font-mono tabular-nums">
                          {s.advancers} / {s.decliners}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-semibold truncate">{selectedSector} Constituents</h3>
              </div>
              <div className="max-h-[460px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                {sectorStocks.map((st) => (
                  <button
                    key={st.symbol}
                    type="button"
                    onClick={() => {
                      setSelectedSymbol(st.symbol);
                      navigate('/stocks');
                    }}
                    className="w-full text-start px-4 py-2.5 flex items-center justify-between text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CompanyLogo code={st.code} symbol={st.symbol} name={st.name} logoid={st.logoid} size="xs" />
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-sky-600 dark:text-sky-400">
                          {st.symbol}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[150px]">
                          {isAr && st.nameAr ? st.nameAr : st.name}
                        </div>
                      </div>
                    </div>
                    <div className="text-end font-mono tabular-nums">
                      <div>{formatRegionalPrice(st.close, st.currency, currency, usdEgp)}</div>
                      <div className={st.changePercent >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
                        {formatSignedPct(st.changePercent)}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
