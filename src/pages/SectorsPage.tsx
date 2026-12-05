import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import { MarketSectorsHeatmap } from '../components/visualizations/MarketSectorsHeatmap.tsx';
import {
  formatCompactNumber,
  formatRegionalCompact,
  formatRegionalPrice,
  formatSignedPct,
} from '../utils/formatters.ts';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';

export const SectorsPage: React.FC = () => {
  const navigate = useNavigate();
  const { sectors, stocks, overview, currency, marketRegion, setSelectedSymbol } = useAppStore();
  const usdEgp = overview?.usdEgpRate ?? 54.07;
  const regionProfile = INTERNATIONAL_MARKETS[marketRegion] ?? INTERNATIONAL_MARKETS.EGX;
  const nativeCurrency = stocks[0]?.currency ?? regionProfile.currencyCode;
  const [selectedSector, setSelectedSector] = useState<string>(sectors[0]?.sector ?? 'Technology');

  useEffect(() => {
    if (sectors.length > 0 && !sectors.some((s) => s.sector === selectedSector)) {
      setSelectedSector(sectors[0].sector);
    }
  }, [sectors, selectedSector]);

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
          data: sectors.map((s) => ({
            name: s.sector,
            value: [s.weightedChange5dPct, s.weightedChange1dPct, s.stockCount],
            itemStyle: {
              color: s.weightedChange1dPct >= 0 ? '#10B981' : '#EF4444',
            },
          })),
        },
      ],
    }),
    [sectors],
  );

  const sectorTurnoverBarOpt = useMemo(() => {
    const sorted = [...sectors].sort((a, b) => b.totalTurnoverEGP - a.totalTurnoverEGP);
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
  }, [sectors, currency, usdEgp, marketRegion]);

  const sectorStocks = useMemo(
    () =>
      stocks
        .filter((s) => s.sector === selectedSector)
        .sort((a, b) => b.dollarVolume - a.dollarVolume),
    [stocks, selectedSector],
  );

  const displayCurLabel = marketRegion === 'EGX' ? currency : currency === 'USD' ? 'USD' : nativeCurrency;

  return (
    <div className="space-y-6">
      <MarketSectorsHeatmap
        stocks={stocks}
        sectors={sectors}
        currency={currency}
        usdEgp={usdEgp}
        asOfDate={overview?.asOfDate ?? '2026-12-03'}
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartFrame
          title={`${regionProfile.countryName} Sector Turnover Concentration (Ranked)`}
          subtitle={`Liquidity distribution across ${sectors.length} ${regionProfile.countryName} sectors colored by 1D direction`}
          footer={{
            dataSource: `${marketRegion}_Sectors_Live`,
            lastUpdated: overview?.asOfDate ?? '2026-12-03',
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
            lastUpdated: overview?.asOfDate ?? '2026-12-03',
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
              All {sectors.length} {regionProfile.countryName} Sectors (Click row to inspect constituents)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="text-start px-3 py-2 font-medium">Sector</th>
                  <th className="text-start px-3 py-2 font-medium">Leader</th>
                  <th className="text-end px-3 py-2 font-medium">Stocks</th>
                  <th className="text-end px-3 py-2 font-medium">Turnover ({displayCurLabel})</th>
                  <th className="text-end px-3 py-2 font-medium">1D %</th>
                  <th className="text-end px-3 py-2 font-medium">5D %</th>
                  <th className="text-end px-3 py-2 font-medium">Adv / Dec</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {sectors.map((s) => (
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
                          code={s.leaderSymbol.replace(/\.(EGX|US|SR|DFM|ADX|SS|SZ|HK|NS|BO)$/, '')}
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
                  <CompanyLogo code={st.code} symbol={st.symbol} logoid={st.logoid} size="xs" />
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-sky-600 dark:text-sky-400">
                      {st.symbol}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate max-w-[150px]">{st.name}</div>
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
    </div>
  );
};
