import React, { useEffect, useMemo, useState } from 'react';
import { EChartBox } from '../charts/EChartBox.tsx';
import { ChartFrame } from '../common/ChartFrame.tsx';
import { useAppStore } from '../../store/useAppStore.ts';
import { INTERNATIONAL_MARKETS } from '../../data/internationalMarketsData.ts';
import {
  buildCustomVizEChartOption,
  type CustomVizConfig,
  type MetricKey,
  type PaletteScheme,
} from '../../engines/customVizEngine.ts';
import type { DisplayCurrency, SectorSummary, StockSnapshot, UniverseFilter } from '../../shared/types.ts';

interface MarketSectorsHeatmapProps {
  stocks: StockSnapshot[];
  sectors: SectorSummary[];
  currency: DisplayCurrency;
  usdEgp: number;
  asOfDate: string;
}

type SectorHeatmapMode =
  | 'SECTOR_ONLY_HEATMAP'
  | 'SECTOR_TREEMAP_HEATMAP'
  | 'SECTOR_MATRIX_HEATMAP';

const COLOR_OPTIONS: { key: MetricKey; label: string }[] = [
  { key: 'changePercent', label: '1D %' },
  { key: 'change5dPercent', label: '5D %' },
  { key: 'ema50Dist', label: 'vs EMA50' },
  { key: 'pos52w', label: '52W Pos' },
  { key: 'relVolume', label: 'Rel Vol' },
  { key: 'intradayRangePct', label: 'Day Spread' },
];

const SIZE_OPTIONS: { key: MetricKey; label: string }[] = [
  { key: 'dollarVolume', label: 'Turnover' },
  { key: 'avgDollarVol50d', label: '50D Avg Turnover' },
  { key: 'volume', label: 'Volume' },
];

export const MarketSectorsHeatmap: React.FC<MarketSectorsHeatmapProps> = ({
  stocks,
  sectors,
  currency,
  usdEgp,
  asOfDate,
}) => {
  const { marketRegion } = useAppStore();
  const regionProfile = INTERNATIONAL_MARKETS[marketRegion] ?? INTERNATIONAL_MARKETS.EGX;
  const [mode, setMode] = useState<SectorHeatmapMode>('SECTOR_ONLY_HEATMAP');
  const [universe, setUniverse] = useState<UniverseFilter>('ALL');
  const [colorMetric, setColorMetric] = useState<MetricKey>('changePercent');
  const [sizeMetric, setSizeMetric] = useState<MetricKey>('dollarVolume');
  const [palette, setPalette] = useState<PaletteScheme>('DIVERGING_EMERALD_ROSE');

  useEffect(() => {
    setUniverse('ALL');
  }, [marketRegion]);

  const renderOut = useMemo(() => {
    const cfg: CustomVizConfig = {
      id: 'market-sectors-heatmap',
      name: 'Market Sectors Heatmap',
      description: `${regionProfile.countryName} Sector Heatmap`,
      category: 'HEATMAP',
      kind: mode,
      universe,
      sectorFilter: 'ALL',
      limit: 15,
      xMetric: colorMetric,
      yMetric: 'change5dPercent',
      colorMetric,
      sizeMetric,
      factorSequence: ['changePercent', 'change5dPercent', 'relVolume', 'pos52w', 'ema50Dist', 'intradayRangePct'],
      bins: 5,
      palette,
    };
    return buildCustomVizEChartOption(cfg, stocks, sectors, currency, usdEgp);
  }, [mode, universe, colorMetric, sizeMetric, palette, stocks, sectors, currency, usdEgp, regionProfile.countryName]);

  return (
    <ChartFrame
      title={`${regionProfile.flag} ${regionProfile.countryName} Market Sectors Heatmap`}
      subtitle={
        mode === 'SECTOR_ONLY_HEATMAP'
          ? `Sector-name heatmap across ${sectors.length} ${regionProfile.countryName} sectors weighted by turnover`
          : mode === 'SECTOR_TREEMAP_HEATMAP'
            ? `${regionProfile.countryName} sectors grouped with top liquid constituents · Hover tiles for breakdown`
            : `${regionProfile.countryName} sectors compared across 1D %, 5D %, Rel Vol, 52W Pos, vs EMA50, and Day Spread`
      }
      actions={
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex border border-slate-200 dark:border-slate-700 rounded overflow-hidden">
            <button
              type="button"
              onClick={() => setMode('SECTOR_ONLY_HEATMAP')}
              className={`px-2.5 py-1 whitespace-nowrap font-medium ${
                mode === 'SECTOR_ONLY_HEATMAP'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Sector Names Only
            </button>
            <button
              type="button"
              onClick={() => setMode('SECTOR_TREEMAP_HEATMAP')}
              className={`px-2.5 py-1 whitespace-nowrap font-medium ${
                mode === 'SECTOR_TREEMAP_HEATMAP'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Sector Tiles
            </button>
            <button
              type="button"
              onClick={() => setMode('SECTOR_MATRIX_HEATMAP')}
              className={`px-2.5 py-1 whitespace-nowrap font-medium ${
                mode === 'SECTOR_MATRIX_HEATMAP'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Sector Matrix
            </button>
          </div>

          <select
            aria-label="Universe filter"
            value={universe}
            onChange={(e) => setUniverse(e.target.value as UniverseFilter)}
            className="px-2 py-1 text-xs bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded"
          >
            <option value="ALL">All {marketRegion}</option>
            {marketRegion === 'EGX' && (
              <>
                <option value="EGX30">EGX30</option>
                <option value="SHARIAH">Shariah</option>
                <option value="EGX70">EGX70</option>
              </>
            )}
          </select>

          {mode !== 'SECTOR_MATRIX_HEATMAP' && (
            <>
              <select
                aria-label="Color heatmap by metric"
                value={colorMetric}
                onChange={(e) => setColorMetric(e.target.value as MetricKey)}
                className="px-2 py-1 text-xs bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded"
              >
                {COLOR_OPTIONS.map((o) => (
                  <option key={o.key} value={o.key}>
                    Color: {o.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Size tiles by metric"
                value={sizeMetric}
                onChange={(e) => setSizeMetric(e.target.value as MetricKey)}
                className="px-2 py-1 text-xs bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded"
              >
                {SIZE_OPTIONS.map((o) => (
                  <option key={o.key} value={o.key}>
                    Size: {o.label}
                  </option>
                ))}
              </select>
            </>
          )}

          <select
            aria-label="Heatmap palette"
            value={palette}
            onChange={(e) => setPalette(e.target.value as PaletteScheme)}
            className="px-2 py-1 text-xs bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded"
          >
            <option value="DIVERGING_EMERALD_ROSE">Emerald / Crimson</option>
            <option value="OCEAN_SLATE">Ocean / Crimson</option>
            <option value="QUANT_AMBER_TEAL">Teal / Amber</option>
          </select>
        </div>
      }
      footer={{
        dataSource: `${marketRegion}_Live + ${marketRegion}_Sectors (${renderOut.statsSummary.join(' · ')})`,
        lastUpdated: asOfDate,
        timeframe: mode === 'SECTOR_MATRIX_HEATMAP' ? 'Multi-Factor' : colorMetric,
        currency,
        units: 'Sector Heatmap',
        dataStatus: 'CALCULATED',
      }}
    >
      <EChartBox option={renderOut.option} height={mode === 'SECTOR_MATRIX_HEATMAP' ? 410 : 420} />
    </ChartFrame>
  );
};
