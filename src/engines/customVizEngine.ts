import {
  computeHistogram,
  computeLinearRegression,
  pearsonCorrelation,
} from './statisticalAnalysis.ts';
import { convertBetweenCurrencies } from '../utils/formatters.ts';
import type {
  DisplayCurrency,
  NormalizedBar,
  SectorSummary,
  StockSnapshot,
  UniverseFilter,
} from '../shared/types.ts';

export type MetricKey =
  | 'changePercent'
  | 'change5dPercent'
  | 'relVolume'
  | 'pos52w'
  | 'ema50Dist'
  | 'ema200Dist'
  | 'dollarVolume'
  | 'avgDollarVol50d'
  | 'volume'
  | 'close'
  | 'intradayRangePct'
  | 'drawdown52wPct'
  | 'volAccel'
  | 'openClosePct'
  | 'peRatio'
  | 'dividendYield'
  | 'eps'
  | 'marketCap';

export type VizCategory = 'HEATMAP' | 'CHART' | 'RELATION';

export type CustomVizKind =
  | 'SECTOR_ONLY_HEATMAP'
  | 'SECTOR_TREEMAP_HEATMAP'
  | 'SECTOR_MATRIX_HEATMAP'
  | 'STOCK_FACTOR_HEATMAP'
  | 'BINNED_2D_HEATMAP'
  | 'RANKED_BAR_CHART'
  | 'MULTI_METRIC_LINE'
  | 'HISTOGRAM_CHART'
  | 'RADAR_CHART'
  | 'SCATTER_OLS_RELATION'
  | 'BUBBLE_RELATION'
  | 'NETWORK_GRAPH_RELATION'
  | 'SANKEY_FLOW_RELATION'
  | 'PARALLEL_COORDS_RELATION'
  | 'CORRELATION_MATRIX_HEATMAP';

export type PaletteScheme = 'DIVERGING_EMERALD_ROSE' | 'OCEAN_SLATE' | 'QUANT_AMBER_TEAL';

export interface CustomVizConfig {
  id: string;
  name: string;
  description: string;
  category: VizCategory;
  kind: CustomVizKind;
  universe: UniverseFilter;
  sectorFilter: string; // 'ALL' or sector name
  limit: number;
  xMetric: MetricKey;
  yMetric: MetricKey;
  colorMetric: MetricKey;
  sizeMetric: MetricKey;
  factorSequence: MetricKey[];
  bins: number;
  palette: PaletteScheme;
}

export interface MetricDefinition {
  key: MetricKey;
  label: string;
  shortLabel: string;
  unit: '%' | 'x' | 'EGP' | 'ratio' | 'shares';
  divergingZero: boolean;
  defaultScaleMax: number;
}

export const METRIC_CATALOG: MetricDefinition[] = [
  { key: 'changePercent', label: '1D Price Change %', shortLabel: '1D %', unit: '%', divergingZero: true, defaultScaleMax: 6 },
  { key: 'change5dPercent', label: '5D Price Change %', shortLabel: '5D %', unit: '%', divergingZero: true, defaultScaleMax: 12 },
  { key: 'relVolume', label: 'Relative Volume (vs 50D)', shortLabel: 'Rel Vol', unit: 'x', divergingZero: false, defaultScaleMax: 4 },
  { key: 'pos52w', label: '52-Week Range Position %', shortLabel: '52W Pos', unit: '%', divergingZero: false, defaultScaleMax: 100 },
  { key: 'ema50Dist', label: 'Distance from EMA 50 %', shortLabel: 'vs EMA50', unit: '%', divergingZero: true, defaultScaleMax: 15 },
  { key: 'ema200Dist', label: 'Distance from EMA 200 %', shortLabel: 'vs EMA200', unit: '%', divergingZero: true, defaultScaleMax: 25 },
  { key: 'dollarVolume', label: 'Turnover (EGP)', shortLabel: 'Turnover', unit: 'EGP', divergingZero: false, defaultScaleMax: 5e8 },
  { key: 'avgDollarVol50d', label: '50D Avg Turnover (EGP)', shortLabel: '50D Turn', unit: 'EGP', divergingZero: false, defaultScaleMax: 3e8 },
  { key: 'volume', label: 'Share Volume', shortLabel: 'Volume', unit: 'shares', divergingZero: false, defaultScaleMax: 2e7 },
  { key: 'close', label: 'Close Price', shortLabel: 'Close', unit: 'EGP', divergingZero: false, defaultScaleMax: 200 },
  { key: 'intradayRangePct', label: 'Intraday High-Low Spread %', shortLabel: 'Day Spread', unit: '%', divergingZero: false, defaultScaleMax: 10 },
  { key: 'drawdown52wPct', label: 'Drawdown from 52W High %', shortLabel: '52W DD', unit: '%', divergingZero: true, defaultScaleMax: 50 },
  { key: 'volAccel', label: 'Volume Acceleration (14D / 200D)', shortLabel: 'Vol Accel', unit: 'x', divergingZero: false, defaultScaleMax: 3 },
  { key: 'openClosePct', label: 'Intraday Candle Return %', shortLabel: 'Candle %', unit: '%', divergingZero: true, defaultScaleMax: 6 },
  { key: 'peRatio', label: 'P/E Ratio (TTM / FY)', shortLabel: 'P/E', unit: 'x', divergingZero: false, defaultScaleMax: 40 },
  { key: 'dividendYield', label: 'Dividend Yield %', shortLabel: 'Div Yield %', unit: '%', divergingZero: false, defaultScaleMax: 15 },
  { key: 'eps', label: 'Earnings Per Share (EGP)', shortLabel: 'EPS', unit: 'EGP', divergingZero: true, defaultScaleMax: 25 },
  { key: 'marketCap', label: 'Market Capitalization (EGP)', shortLabel: 'Mkt Cap', unit: 'EGP', divergingZero: false, defaultScaleMax: 1e11 },
];

export const METRIC_MAP: Record<MetricKey, MetricDefinition> = Object.fromEntries(
  METRIC_CATALOG.map((m) => [m.key, m]),
) as Record<MetricKey, MetricDefinition>;

export const SEQUENCE_PRESETS: CustomVizConfig[] = [
  {
    id: 'seq-sector-names-only',
    name: '00. EGX Sector Names Only Heatmap',
    description: 'Pure 15 EGX sector tiles showing only official sector names weighted by liquidity and colored by sector return.',
    category: 'HEATMAP',
    kind: 'SECTOR_ONLY_HEATMAP',
    universe: 'ALL',
    sectorFilter: 'ALL',
    limit: 15,
    xMetric: 'dollarVolume',
    yMetric: 'changePercent',
    colorMetric: 'changePercent',
    sizeMetric: 'dollarVolume',
    factorSequence: ['changePercent', 'change5dPercent', 'relVolume'],
    bins: 5,
    palette: 'DIVERGING_EMERALD_ROSE',
  },
  {
    id: 'seq-sector-treemap',
    name: '01. Market Sectors Liquidity Heatmap',
    description: 'Hierarchical sector blocks sized by turnover and colored by performance or valuation.',
    category: 'HEATMAP',
    kind: 'SECTOR_TREEMAP_HEATMAP',
    universe: 'ALL',
    sectorFilter: 'ALL',
    limit: 60,
    xMetric: 'dollarVolume',
    yMetric: 'changePercent',
    colorMetric: 'changePercent',
    sizeMetric: 'dollarVolume',
    factorSequence: ['changePercent', 'change5dPercent', 'relVolume', 'pos52w', 'ema50Dist'],
    bins: 5,
    palette: 'DIVERGING_EMERALD_ROSE',
  },
  {
    id: 'seq-sector-factor-matrix',
    name: '02. All 15 Sectors × Multi-Factor Matrix',
    description: 'Cross-sector heatmap comparing 1D %, 5D %, Rel Vol, 52W Pos, vs EMA50, and Day Spread across all EGX sectors.',
    category: 'HEATMAP',
    kind: 'SECTOR_MATRIX_HEATMAP',
    universe: 'ALL',
    sectorFilter: 'ALL',
    limit: 15,
    xMetric: 'changePercent',
    yMetric: 'change5dPercent',
    colorMetric: 'changePercent',
    sizeMetric: 'dollarVolume',
    factorSequence: ['changePercent', 'change5dPercent', 'relVolume', 'pos52w', 'ema50Dist', 'intradayRangePct'],
    bins: 5,
    palette: 'DIVERGING_EMERALD_ROSE',
  },
  {
    id: 'seq-stock-multifactor',
    name: '03. Top Equities Factor Grid',
    description: 'Stock-by-factor sequence matrix showing short-term momentum, volume surge, and trend extension.',
    category: 'HEATMAP',
    kind: 'STOCK_FACTOR_HEATMAP',
    universe: 'EGX30',
    sectorFilter: 'ALL',
    limit: 16,
    xMetric: 'changePercent',
    yMetric: 'relVolume',
    colorMetric: 'changePercent',
    sizeMetric: 'dollarVolume',
    factorSequence: ['changePercent', 'change5dPercent', 'relVolume', 'pos52w', 'ema50Dist', 'ema200Dist'],
    bins: 5,
    palette: 'DIVERGING_EMERALD_ROSE',
  },
  {
    id: 'seq-binned-52w-relvol',
    name: '04. 2D Density: 52W Position × Rel Volume',
    description: 'Binned 2D heatmap grouping stocks by 52W range quintiles vs relative volume activity.',
    category: 'HEATMAP',
    kind: 'BINNED_2D_HEATMAP',
    universe: 'ALL',
    sectorFilter: 'ALL',
    limit: 264,
    xMetric: 'pos52w',
    yMetric: 'relVolume',
    colorMetric: 'changePercent',
    sizeMetric: 'dollarVolume',
    factorSequence: ['pos52w', 'relVolume', 'changePercent'],
    bins: 5,
    palette: 'DIVERGING_EMERALD_ROSE',
  },
  {
    id: 'seq-binned-dd-spread',
    name: '05. 2D Density: 52W Drawdown × Day Spread',
    description: 'Volatility & drawdown surface mapping average 5D return across 52W High Drawdown and Day Spread buckets.',
    category: 'HEATMAP',
    kind: 'BINNED_2D_HEATMAP',
    universe: 'ALL',
    sectorFilter: 'ALL',
    limit: 264,
    xMetric: 'drawdown52wPct',
    yMetric: 'intradayRangePct',
    colorMetric: 'change5dPercent',
    sizeMetric: 'avgDollarVol50d',
    factorSequence: ['drawdown52wPct', 'intradayRangePct', 'change5dPercent'],
    bins: 5,
    palette: 'QUANT_AMBER_TEAL',
  },
  {
    id: 'seq-cross-factor-corr',
    name: '06. Cross-Factor Correlation Heatmap',
    description: 'Pairwise Pearson r correlation matrix across selected equity momentum, trend & volatility metrics.',
    category: 'RELATION',
    kind: 'CORRELATION_MATRIX_HEATMAP',
    universe: 'ALL',
    sectorFilter: 'ALL',
    limit: 264,
    xMetric: 'changePercent',
    yMetric: 'change5dPercent',
    colorMetric: 'changePercent',
    sizeMetric: 'dollarVolume',
    factorSequence: ['changePercent', 'change5dPercent', 'relVolume', 'pos52w', 'ema50Dist', 'volAccel', 'intradayRangePct'],
    bins: 5,
    palette: 'OCEAN_SLATE',
  },
  {
    id: 'seq-scatter-pos52w-5d',
    name: '07. Relation: 52W Pos vs 5D Return (+ OLS Fit)',
    description: 'Linear regression scatter testing whether equities near 52W highs outperformed over trailing 5 sessions.',
    category: 'RELATION',
    kind: 'SCATTER_OLS_RELATION',
    universe: 'EGX30',
    sectorFilter: 'ALL',
    limit: 30,
    xMetric: 'pos52w',
    yMetric: 'change5dPercent',
    colorMetric: 'changePercent',
    sizeMetric: 'dollarVolume',
    factorSequence: ['pos52w', 'change5dPercent'],
    bins: 5,
    palette: 'DIVERGING_EMERALD_ROSE',
  },
  {
    id: 'seq-bubble-ema-pos',
    name: '08. Relation: EMA50 Dist × 52W Pos × Turnover',
    description: 'Three-dimensional bubble relation linking trend stretch, annual position, and liquidity weight.',
    category: 'RELATION',
    kind: 'BUBBLE_RELATION',
    universe: 'ALL',
    sectorFilter: 'ALL',
    limit: 45,
    xMetric: 'pos52w',
    yMetric: 'ema50Dist',
    colorMetric: 'changePercent',
    sizeMetric: 'dollarVolume',
    factorSequence: ['pos52w', 'ema50Dist', 'dollarVolume'],
    bins: 5,
    palette: 'DIVERGING_EMERALD_ROSE',
  },
  {
    id: 'seq-network-sectors',
    name: '09. Relation: Sector → Constituent Network',
    description: 'Circular ecosystem network connecting EGX sectors with top constituent leaders and momentum.',
    category: 'RELATION',
    kind: 'NETWORK_GRAPH_RELATION',
    universe: 'ALL',
    sectorFilter: 'ALL',
    limit: 28,
    xMetric: 'dollarVolume',
    yMetric: 'changePercent',
    colorMetric: 'changePercent',
    sizeMetric: 'dollarVolume',
    factorSequence: ['dollarVolume', 'changePercent'],
    bins: 5,
    palette: 'DIVERGING_EMERALD_ROSE',
  },
  {
    id: 'seq-sankey-flow',
    name: '10. Relation: Market → Sector → Equity Sankey',
    description: 'Directed capital weight flow from Exchange Universe through Top Sectors into top equities.',
    category: 'RELATION',
    kind: 'SANKEY_FLOW_RELATION',
    universe: 'ALL',
    sectorFilter: 'ALL',
    limit: 18,
    xMetric: 'dollarVolume',
    yMetric: 'changePercent',
    colorMetric: 'changePercent',
    sizeMetric: 'dollarVolume',
    factorSequence: ['dollarVolume', 'avgDollarVol50d'],
    bins: 5,
    palette: 'OCEAN_SLATE',
  },
  {
    id: 'seq-parallel-egx30',
    name: '11. Relation: Multi-Axis Parallel Sequence',
    description: 'Trace multi-dimensional factor signatures simultaneously across top EGX instruments.',
    category: 'RELATION',
    kind: 'PARALLEL_COORDS_RELATION',
    universe: 'EGX30',
    sectorFilter: 'ALL',
    limit: 20,
    xMetric: 'changePercent',
    yMetric: 'change5dPercent',
    colorMetric: 'changePercent',
    sizeMetric: 'dollarVolume',
    factorSequence: ['changePercent', 'change5dPercent', 'relVolume', 'pos52w', 'ema50Dist'],
    bins: 5,
    palette: 'OCEAN_SLATE',
  },
  {
    id: 'seq-bar-leaders',
    name: '12. Chart: Ranked Metric Leaders Bar',
    description: 'Ranked comparative bar chart sorted by any selected fundamental, liquidity, or technical metric.',
    category: 'CHART',
    kind: 'RANKED_BAR_CHART',
    universe: 'ALL',
    sectorFilter: 'ALL',
    limit: 18,
    xMetric: 'ema50Dist',
    yMetric: 'changePercent',
    colorMetric: 'changePercent',
    sizeMetric: 'dollarVolume',
    factorSequence: ['ema50Dist', 'changePercent'],
    bins: 10,
    palette: 'DIVERGING_EMERALD_ROSE',
  },
  {
    id: 'seq-histogram-dist',
    name: '13. Chart: Cross-Sectional Distribution Histogram',
    description: 'Frequency histogram revealing skewness and tail dispersion across any selected stock metric.',
    category: 'CHART',
    kind: 'HISTOGRAM_CHART',
    universe: 'ALL',
    sectorFilter: 'ALL',
    limit: 264,
    xMetric: 'change5dPercent',
    yMetric: 'changePercent',
    colorMetric: 'change5dPercent',
    sizeMetric: 'dollarVolume',
    factorSequence: ['change5dPercent'],
    bins: 14,
    palette: 'DIVERGING_EMERALD_ROSE',
  },
  {
    id: 'seq-multi-line',
    name: '14. Chart: Dual-Metric Sequence Comparison',
    description: 'Compare two metrics side by side across the top ranked stocks in the chosen universe.',
    category: 'CHART',
    kind: 'MULTI_METRIC_LINE',
    universe: 'EGX30',
    sectorFilter: 'ALL',
    limit: 16,
    xMetric: 'changePercent',
    yMetric: 'change5dPercent',
    colorMetric: 'changePercent',
    sizeMetric: 'dollarVolume',
    factorSequence: ['changePercent', 'change5dPercent', 'ema50Dist'],
    bins: 10,
    palette: 'QUANT_AMBER_TEAL',
  },
  {
    id: 'seq-radar-profile',
    name: '15. Chart: Top 4 Leaders Factor Radar',
    description: 'Normalized multi-factor radar comparison of top 4 liquid stocks across 5 dimensions.',
    category: 'CHART',
    kind: 'RADAR_CHART',
    universe: 'EGX30',
    sectorFilter: 'ALL',
    limit: 4,
    xMetric: 'changePercent',
    yMetric: 'relVolume',
    colorMetric: 'changePercent',
    sizeMetric: 'dollarVolume',
    factorSequence: ['changePercent', 'change5dPercent', 'relVolume', 'pos52w', 'intradayRangePct'],
    bins: 5,
    palette: 'OCEAN_SLATE',
  },
  {
    id: 'seq-relation-pe-yield',
    name: '16. Relation: P/E Ratio vs Dividend Yield %',
    description: 'Cross-sectional valuation regression comparing trailing P/E multiples against verified dividend yields.',
    category: 'RELATION',
    kind: 'SCATTER_OLS_RELATION',
    universe: 'ALL',
    sectorFilter: 'ALL',
    limit: 120,
    xMetric: 'peRatio',
    yMetric: 'dividendYield',
    colorMetric: 'changePercent',
    sizeMetric: 'marketCap',
    factorSequence: ['peRatio', 'dividendYield'],
    bins: 5,
    palette: 'DIVERGING_EMERALD_ROSE',
  },
];

export function extractStockMetric(s: StockSnapshot, metric: MetricKey): number | null {
  switch (metric) {
    case 'changePercent':
      return Number.isFinite(s.changePercent) ? s.changePercent : null;
    case 'change5dPercent':
      return Number.isFinite(s.change5dPercent) ? s.change5dPercent : null;
    case 'relVolume':
      return s.relVolume !== null && Number.isFinite(s.relVolume) ? s.relVolume : null;
    case 'pos52w': {
      if (s.high52w !== null && s.low52w !== null && s.high52w > s.low52w) {
        return ((s.close - s.low52w) / (s.high52w - s.low52w)) * 100;
      }
      return null;
    }
    case 'ema50Dist':
      return s.ema50 && s.ema50 > 0 ? ((s.close - s.ema50) / s.ema50) * 100 : null;
    case 'ema200Dist':
      return s.ema200 && s.ema200 > 0 ? ((s.close - s.ema200) / s.ema200) * 100 : null;
    case 'dollarVolume':
      return Number.isFinite(s.dollarVolume) ? s.dollarVolume : null;
    case 'avgDollarVol50d':
      return s.avgVol50d !== null && Number.isFinite(s.avgVol50d) && s.close > 0
        ? s.avgVol50d * s.close
        : null;
    case 'volume':
      return Number.isFinite(s.volume) ? s.volume : null;
    case 'close':
      return Number.isFinite(s.close) && s.close > 0 ? s.close : null;
    case 'intradayRangePct':
      return s.low > 0 && s.high >= s.low ? ((s.high - s.low) / s.low) * 100 : null;
    case 'drawdown52wPct':
      return s.high52w !== null && s.high52w > 0 && s.close > 0
        ? ((s.close - s.high52w) / s.high52w) * 100
        : null;
    case 'volAccel':
      return s.avgVol14d !== null && s.avgVol200d !== null && s.avgVol200d > 0
        ? s.avgVol14d / s.avgVol200d
        : null;
    case 'openClosePct':
      return s.open > 0 && s.close > 0 ? ((s.close - s.open) / s.open) * 100 : null;
    case 'peRatio':
      return s.peRatio !== null && Number.isFinite(s.peRatio) && s.peRatio > 0 && s.peRatio <= 100
        ? s.peRatio
        : null;
    case 'dividendYield':
      return s.dividendYield !== null && Number.isFinite(s.dividendYield) && s.dividendYield >= 0
        ? s.dividendYield
        : null;
    case 'eps':
      return s.eps !== null && Number.isFinite(s.eps) ? s.eps : null;
    case 'marketCap':
      return Number.isFinite(s.marketCap) && s.marketCap > 0 ? s.marketCap : null;
  }
}

export function formatMetricValue(val: number | null, metric: MetricKey): string {
  if (val === null || !Number.isFinite(val)) return '—';
  const def = METRIC_MAP[metric];
  if (def.unit === '%') {
    const sign = def.divergingZero && val >= 0 ? '+' : '';
    return `${sign}${val.toFixed(2)}%`;
  }
  if (def.unit === 'x') return `${val.toFixed(2)}x`;
  if (def.unit === 'EGP' || def.unit === 'shares') {
    const abs = Math.abs(val);
    if (abs >= 1e9) return `${(val / 1e9).toFixed(2)}B`;
    if (abs >= 1e6) return `${(val / 1e6).toFixed(2)}M`;
    if (abs >= 1e3) return `${(val / 1e3).toFixed(1)}K`;
    return val.toFixed(2);
  }
  return val.toFixed(2);
}

export function filterStocksForConfig(
  stocks: StockSnapshot[],
  universe: UniverseFilter,
  sectorFilter: string,
): StockSnapshot[] {
  return stocks.filter((s) => {
    if (universe === 'EGX30' && !s.isEgx30) return false;
    if (universe === 'EGX70' && !s.isEgx70) return false;
    if (universe === 'SHARIAH' && !s.isShariah) return false;
    if (sectorFilter !== 'ALL' && s.sector !== sectorFilter) return false;
    return true;
  });
}

export function getPaletteColors(palette: PaletteScheme): [string, string, string] {
  if (palette === 'OCEAN_SLATE') return ['#9F1239', '#334155', '#0284C7'];
  if (palette === 'QUANT_AMBER_TEAL') return ['#B45309', '#334155', '#0D9488'];
  return ['#BE123C', '#334155', '#059669'];
}

export function interpolateColor(
  val: number,
  min: number,
  max: number,
  palette: PaletteScheme,
): string {
  const [negHex, midHex, posHex] = getPaletteColors(palette);
  if (max === min) return midHex;
  const clamped = Math.max(min, Math.min(max, val));
  const mid = (min + max) / 2;
  const parseHex = (h: string) => [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
  const lerp = (a: number[], b: number[], t: number) => {
    const r = Math.round(a[0] + (b[0] - a[0]) * t);
    const g = Math.round(a[1] + (b[1] - a[1]) * t);
    const bl = Math.round(a[2] + (b[2] - a[2]) * t);
    return `rgb(${r}, ${g}, ${bl})`;
  };
  if (clamped <= mid) {
    const t = mid === min ? 0 : (clamped - min) / (mid - min);
    return lerp(parseHex(negHex), parseHex(midHex), t);
  }
  const t = max === mid ? 1 : (clamped - mid) / (max - mid);
  return lerp(parseHex(midHex), parseHex(posHex), t);
}

export function shortenSectorLabel(name: string): string {
  return name
    .replace('Basic Resources & Fertilizers', 'Basic Resources')
    .replace('Food, Beverages & Tobacco', 'Food & Beverages')
    .replace('Non-Bank Financial Services', 'Non-Bank Finance')
    .replace('Industrial Goods & Construction', 'Industrial & Const.')
    .replace('Energy & Support Services', 'Energy & Support')
    .replace('Shipping & Transportation', 'Shipping & Trans.')
    .replace('Education & Services', 'Education')
    .replace('Healthcare & Pharma', 'Healthcare & Pharma')
    .replace('Telecom, Media & IT', 'Telecom & IT')
    .replace('Textiles & Durables', 'Textiles & Durables');
}

export interface SectorTreemapNode {
  name: string;
  shortName: string;
  value: number;
  weightedColorVal: number;
  stockCount: number;
  children: {
    name: string;
    symbol: string;
    fullName: string;
    sector: string;
    value: number;
    colorVal: number;
    itemStyle: { color: string };
  }[];
  itemStyle: { borderColor: string; borderWidth: number };
}

export function buildSectorTreemapData(
  stocks: StockSnapshot[],
  colorMetric: MetricKey,
  sizeMetric: MetricKey,
  palette: PaletteScheme,
  maxPerSector = 12,
): SectorTreemapNode[] {
  const bySector = new Map<string, StockSnapshot[]>();
  for (const s of stocks) {
    const arr = bySector.get(s.sector) ?? [];
    arr.push(s);
    bySector.set(s.sector, arr);
  }

  const def = METRIC_MAP[colorMetric];
  const colorVals = stocks
    .map((s) => extractStockMetric(s, colorMetric))
    .filter((v): v is number => v !== null);
  const minC = def.divergingZero
    ? -Math.min(def.defaultScaleMax, Math.max(1, ...colorVals.map(Math.abs)))
    : Math.min(0, ...(colorVals.length ? colorVals : [0]));
  const maxC = def.divergingZero
    ? Math.min(def.defaultScaleMax, Math.max(1, ...colorVals.map(Math.abs)))
    : Math.min(def.defaultScaleMax, Math.max(1, ...(colorVals.length ? colorVals : [1])));

  const nodes: SectorTreemapNode[] = [];
  for (const [sector, list] of bySector.entries()) {
    const sorted = [...list].sort(
      (a, b) => (extractStockMetric(b, sizeMetric) ?? b.dollarVolume) - (extractStockMetric(a, sizeMetric) ?? a.dollarVolume),
    );
    const picked = sorted.slice(0, maxPerSector);
    let totalSize = 0;
    let weightedColorSum = 0;
    let weightSum = 0;

    const children = picked.map((st) => {
      const sz = Math.max(1, extractStockMetric(st, sizeMetric) ?? st.dollarVolume ?? 1);
      const cv = extractStockMetric(st, colorMetric) ?? 0;
      totalSize += sz;
      weightedColorSum += cv * sz;
      weightSum += sz;
      return {
        name: st.code,
        symbol: st.symbol,
        fullName: st.name,
        sector,
        value: sz,
        colorVal: cv,
        itemStyle: {
          color: interpolateColor(cv, minC, maxC, palette),
        },
      };
    });

    if (children.length === 0) continue;
    const weightedColorVal = weightSum > 0 ? weightedColorSum / weightSum : 0;
    nodes.push({
      name: sector,
      shortName: shortenSectorLabel(sector),
      value: totalSize,
      weightedColorVal,
      stockCount: list.length,
      children,
      itemStyle: {
        color: interpolateColor(weightedColorVal, minC, maxC, palette),
        borderColor: '#0B1220',
        borderWidth: 2,
      } as { borderColor: string; borderWidth: number; color?: string },
    });
  }

  return nodes.sort((a, b) => b.value - a.value);
}

export interface Binned2DResult {
  xLabels: string[];
  yLabels: string[];
  cells: [number, number, number, number, string][]; // [xIdx, yIdx, avgColor, count, tooltipText]
  minColor: number;
  maxColor: number;
}

export function buildBinned2DHeatmap(
  stocks: StockSnapshot[],
  xMetric: MetricKey,
  yMetric: MetricKey,
  colorMetric: MetricKey,
  bins = 5,
): Binned2DResult {
  const valid = stocks
    .map((s) => ({
      stock: s,
      x: extractStockMetric(s, xMetric),
      y: extractStockMetric(s, yMetric),
      c: extractStockMetric(s, colorMetric),
    }))
    .filter((r): r is { stock: StockSnapshot; x: number; y: number; c: number } =>
      r.x !== null && r.y !== null && r.c !== null,
    );

  const clampedBins = Math.max(3, Math.min(8, bins));
  if (valid.length < clampedBins) {
    return { xLabels: [], yLabels: [], cells: [], minColor: -1, maxColor: 1 };
  }

  const xs = valid.map((v) => v.x);
  const ys = valid.map((v) => v.y);
  const xMin = Math.min(...xs);
  const xMax = Math.max(...xs);
  const yMin = Math.min(...ys);
  const yMax = Math.max(...ys);
  const xStep = (xMax - xMin) / clampedBins || 1;
  const yStep = (yMax - yMin) / clampedBins || 1;

  const xLabels = Array.from({ length: clampedBins }, (_, i) => {
    const a = xMin + i * xStep;
    const b = a + xStep;
    return `${formatMetricValue(a, xMetric)}..${formatMetricValue(b, xMetric)}`;
  });
  const yLabels = Array.from({ length: clampedBins }, (_, i) => {
    const a = yMin + i * yStep;
    const b = a + yStep;
    return `${formatMetricValue(a, yMetric)}..${formatMetricValue(b, yMetric)}`;
  });

  const grid: { sum: number; count: number; samples: string[] }[][] = Array.from(
    { length: clampedBins },
    () => Array.from({ length: clampedBins }, () => ({ sum: 0, count: 0, samples: [] })),
  );

  for (const row of valid) {
    let xi = Math.floor((row.x - xMin) / xStep);
    let yi = Math.floor((row.y - yMin) / yStep);
    xi = Math.max(0, Math.min(clampedBins - 1, xi));
    yi = Math.max(0, Math.min(clampedBins - 1, yi));
    grid[yi][xi].sum += row.c;
    grid[yi][xi].count++;
    if (grid[yi][xi].samples.length < 3) {
      grid[yi][xi].samples.push(row.stock.code);
    }
  }

  const cells: [number, number, number, number, string][] = [];
  let minColor = Infinity;
  let maxColor = -Infinity;
  for (let yi = 0; yi < clampedBins; yi++) {
    for (let xi = 0; xi < clampedBins; xi++) {
      const cell = grid[yi][xi];
      const avg = cell.count > 0 ? cell.sum / cell.count : 0;
      if (cell.count > 0) {
        if (avg < minColor) minColor = avg;
        if (avg > maxColor) maxColor = avg;
      }
      const label =
        cell.count > 0
          ? `${formatMetricValue(avg, colorMetric)}\n(${cell.count})`
          : '—';
      cells.push([xi, yi, Number(avg.toFixed(2)), cell.count, label]);
    }
  }

  if (!Number.isFinite(minColor)) minColor = -1;
  if (!Number.isFinite(maxColor)) maxColor = 1;
  if (minColor === maxColor) {
    minColor -= 1;
    maxColor += 1;
  }

  return { xLabels, yLabels, cells, minColor, maxColor };
}

export interface ScatterRelationSummary {
  points: {
    symbol: string;
    name: string;
    sector: string;
    x: number;
    y: number;
    size: number;
    colorVal: number;
  }[];
  slope: number;
  intercept: number;
  rSquared: number;
  pearsonR: number;
  linePoints: [number, number][];
}

export function buildScatterRelationWithRegression(
  stocks: StockSnapshot[],
  xMetric: MetricKey,
  yMetric: MetricKey,
  sizeMetric: MetricKey,
  colorMetric: MetricKey,
  limit = 60,
): ScatterRelationSummary {
  const sorted = [...stocks].sort((a, b) => b.dollarVolume - a.dollarVolume).slice(0, limit);
  const points = sorted
    .map((s) => {
      const x = extractStockMetric(s, xMetric);
      const y = extractStockMetric(s, yMetric);
      const size = extractStockMetric(s, sizeMetric) ?? s.dollarVolume ?? 1;
      const colorVal = extractStockMetric(s, colorMetric) ?? 0;
      if (x === null || y === null) return null;
      return {
        symbol: s.symbol,
        name: s.name,
        sector: s.sector,
        x,
        y,
        size: Math.max(1, size),
        colorVal,
      };
    })
    .filter((p): p is NonNullable<typeof p> => p !== null);

  if (points.length < 2) {
    return { points, slope: 0, intercept: 0, rSquared: 0, pearsonR: 0, linePoints: [] };
  }

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const reg = computeLinearRegression(xs, ys);
  const pearsonR = pearsonCorrelation(xs, ys);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);

  return {
    points,
    slope: reg.slope,
    intercept: reg.intercept,
    rSquared: reg.rSquared,
    pearsonR,
    linePoints: [
      [minX, reg.intercept + reg.slope * minX],
      [maxX, reg.intercept + reg.slope * maxX],
    ],
  };
}

export interface CustomVizRenderOutput {
  option: Record<string, unknown>;
  statsSummary: string[];
  exportRows: Record<string, string | number | null>[];
}

export function buildCustomVizEChartOption(
  config: CustomVizConfig,
  stocks: StockSnapshot[],
  sectors: SectorSummary[],
  currency: DisplayCurrency,
  usdEgp: number,
  _extraBars?: Record<string, NormalizedBar[]>,
): CustomVizRenderOutput {
  const filtered = filterStocksForConfig(stocks, config.universe, config.sectorFilter);
  const limited = [...filtered]
    .sort((a, b) => b.dollarVolume - a.dollarVolume)
    .slice(0, Math.max(3, config.limit));
  const paletteColors = getPaletteColors(config.palette);

  if (config.kind === 'SECTOR_ONLY_HEATMAP') {
    const colorDef = METRIC_MAP[config.colorMetric];
    const sizeDef = METRIC_MAP[config.sizeMetric];
    const targetSectors =
      config.sectorFilter === 'ALL'
        ? sectors
        : sectors.filter((s) => s.sector === config.sectorFilter);

    const sectorRows = targetSectors
      .map((sec) => {
        const secStocks = filtered.filter((s) => s.sector === sec.sector);
        if (config.universe !== 'ALL' && secStocks.length === 0) return null;
        let colorVal = sec.weightedChange1dPct;
        if (config.colorMetric === 'change5dPercent') {
          colorVal = sec.weightedChange5dPct;
        } else if (config.colorMetric !== 'changePercent') {
          const vals = secStocks
            .map((st) => extractStockMetric(st, config.colorMetric))
            .filter((v): v is number => v !== null);
          colorVal = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
        } else if (config.universe !== 'ALL' && secStocks.length > 0) {
          const wSum = secStocks.reduce((a, st) => a + Math.max(1, st.dollarVolume), 0);
          colorVal =
            wSum > 0
              ? secStocks.reduce((a, st) => a + st.changePercent * Math.max(1, st.dollarVolume), 0) / wSum
              : sec.weightedChange1dPct;
        }

        const sizeVal =
          secStocks.length > 0
            ? secStocks.reduce(
                (acc, st) => acc + Math.max(1, extractStockMetric(st, config.sizeMetric) ?? st.dollarVolume ?? 1),
                0,
              )
            : Math.max(1, sec.totalTurnoverEGP);

        return {
          sector: sec.sector,
          shortName: shortenSectorLabel(sec.sector),
          stockCount: config.universe === 'ALL' ? sec.stockCount : secStocks.length,
          colorVal,
          sizeVal,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    const cVals = sectorRows.map((r) => r.colorVal);
    const minC = colorDef.divergingZero
      ? -Math.min(colorDef.defaultScaleMax, Math.max(1, ...cVals.map(Math.abs)))
      : Math.min(0, ...(cVals.length ? cVals : [0]));
    const maxC = colorDef.divergingZero
      ? Math.min(colorDef.defaultScaleMax, Math.max(1, ...cVals.map(Math.abs)))
      : Math.min(colorDef.defaultScaleMax, Math.max(1, ...(cVals.length ? cVals : [1])));

    const leafNodes = sectorRows
      .sort((a, b) => b.sizeVal - a.sizeVal)
      .map((r) => ({
        name: r.shortName,
        fullSector: r.sector,
        value: r.sizeVal,
        colorVal: r.colorVal,
        stockCount: r.stockCount,
        itemStyle: {
          color: interpolateColor(r.colorVal, minC, maxC, config.palette),
          borderColor: '#0B1220',
          borderWidth: 2,
          gapWidth: 2,
        },
      }));

    return {
      option: {
        tooltip: {
          formatter: (info: {
            name?: string;
            value?: number;
            data?: { fullSector?: string; colorVal?: number; stockCount?: number };
          }) => {
            const d = info.data;
            return `<strong>${d?.fullSector ?? info.name ?? ''}</strong> (${d?.stockCount ?? 0} stocks)<br/>${colorDef.shortLabel}: ${formatMetricValue(d?.colorVal ?? 0, config.colorMetric)}<br/>${sizeDef.shortLabel}: ${formatMetricValue(info.value ?? 0, config.sizeMetric)}`;
          },
        },
        series: [
          {
            type: 'treemap',
            left: 4,
            right: 4,
            top: 4,
            bottom: 4,
            roam: false,
            nodeClick: false,
            breadcrumb: { show: false },
            label: {
              show: true,
              formatter: (p: { name?: string; data?: { colorVal?: number; stockCount?: number } }) =>
                `${p.name ?? ''}\n${formatMetricValue(p.data?.colorVal ?? 0, config.colorMetric)} · ${p.data?.stockCount ?? 0} equities`,
              fontSize: 11,
              fontWeight: 600,
              lineHeight: 16,
              color: '#F8FAFC',
            },
            data: leafNodes,
          },
        ],
      },
      statsSummary: [
        `EGX Sectors: ${leafNodes.length}`,
        `Mode: Pure Sector Names`,
        `Color: ${colorDef.shortLabel}`,
        `Tile Area: ${sizeDef.shortLabel}`,
      ],
      exportRows: leafNodes.map((n) => ({
        sector: n.fullSector,
        stockCount: n.stockCount,
        colorMetric: Number(n.colorVal.toFixed(3)),
        sizeMetric: n.value,
      })),
    };
  }

  if (config.kind === 'SECTOR_TREEMAP_HEATMAP') {
    const treeData = buildSectorTreemapData(
      filtered,
      config.colorMetric,
      config.sizeMetric,
      config.palette,
      10,
    );
    const colorDef = METRIC_MAP[config.colorMetric];
    const sizeDef = METRIC_MAP[config.sizeMetric];
    return {
      option: {
        tooltip: {
          formatter: (info: {
            name?: string;
            value?: number;
            data?: { fullName?: string; colorVal?: number; weightedColorVal?: number; stockCount?: number };
          }) => {
            const d = info.data;
            if (d?.fullName) {
              return `<strong>${info.name}</strong> · ${d.fullName}<br/>${colorDef.shortLabel}: ${formatMetricValue(d.colorVal ?? 0, config.colorMetric)}<br/>${sizeDef.shortLabel}: ${formatMetricValue(info.value ?? 0, config.sizeMetric)}`;
            }
            return `<strong>${info.name ?? ''}</strong> (${d?.stockCount ?? ''} stocks)<br/>Weighted ${colorDef.shortLabel}: ${formatMetricValue(d?.weightedColorVal ?? 0, config.colorMetric)}`;
          },
        },
        series: [
          {
            type: 'treemap',
            left: 4,
            right: 4,
            top: 4,
            bottom: 4,
            roam: false,
            nodeClick: false,
            breadcrumb: { show: false },
            visibleMin: 20,
            childrenVisibleMin: 20,
            label: {
              show: true,
              formatter: (p: { name?: string; data?: { colorVal?: number } }) =>
                p.data?.colorVal !== undefined
                  ? `${p.name}\n${formatMetricValue(p.data.colorVal, config.colorMetric)}`
                  : String(p.name ?? ''),
              fontSize: 10,
              lineHeight: 13,
              color: '#F8FAFC',
            },
            upperLabel: {
              show: true,
              height: 20,
              color: '#E2E8F0',
              backgroundColor: '#0F172A',
              fontSize: 10,
              fontWeight: 600,
              padding: [0, 4],
              formatter: (p: { data?: { shortName?: string } }) => p.data?.shortName ?? '',
            },
            levels: [
              {
                upperLabel: { show: false },
                itemStyle: { borderColor: '#0B1220', borderWidth: 0, gapWidth: 2 },
              },
              {
                itemStyle: { borderColor: '#0F172A', borderWidth: 2, gapWidth: 2 },
                upperLabel: { show: true, height: 20 },
              },
              {
                itemStyle: { borderColor: '#1E293B', borderWidth: 1, gapWidth: 1 },
              },
            ],
            data: treeData,
          },
        ],
      },
      statsSummary: [
        `Sectors: ${treeData.length}`,
        `Equities Mapped: ${filtered.length}`,
        `Color: ${colorDef.shortLabel}`,
        `Tile Area: ${sizeDef.shortLabel}`,
      ],
      exportRows: treeData.flatMap((sec) =>
        sec.children.map((ch) => ({
          sector: sec.name,
          symbol: ch.symbol,
          name: ch.fullName,
          sizeMetric: ch.value,
          colorMetric: Number(ch.colorVal.toFixed(3)),
        })),
      ),
    };
  }

  if (config.kind === 'SECTOR_MATRIX_HEATMAP') {
    const seq: MetricKey[] = config.factorSequence.length > 0 ? config.factorSequence : ['changePercent', 'change5dPercent', 'relVolume'];
    const targetSectors = config.sectorFilter === 'ALL' ? sectors : sectors.filter((s) => s.sector === config.sectorFilter);
    const cells: [number, number, number, string][] = [];
    const exportRows: Record<string, string | number | null>[] = [];

    targetSectors.forEach((sec, yIdx) => {
      const secStocks = filtered.filter((s) => s.sector === sec.sector);
      const rowObj: Record<string, string | number | null> = {
        sector: sec.sector,
        stockCount: secStocks.length,
      };
      seq.forEach((mKey, xIdx) => {
        const def = METRIC_MAP[mKey];
        let val = 0;
        if (mKey === 'changePercent') val = sec.weightedChange1dPct;
        else if (mKey === 'change5dPercent') val = sec.weightedChange5dPct;
        else {
          const vals = secStocks.map((st) => extractStockMetric(st, mKey)).filter((v): v is number => v !== null);
          val = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
        }
        const norm = def.divergingZero
          ? Math.max(-1, Math.min(1, val / def.defaultScaleMax))
          : Math.max(-1, Math.min(1, (val / def.defaultScaleMax) * 2 - 1));
        cells.push([xIdx, yIdx, Number(norm.toFixed(2)), formatMetricValue(val, mKey)]);
        rowObj[mKey] = Number(val.toFixed(3));
      });
      exportRows.push(rowObj);
    });

    return {
      option: {
        tooltip: {
          formatter: (p: { value?: (number | string)[] }) =>
            `${targetSectors[Number(p.value?.[1] ?? 0)]?.sector ?? ''} · ${METRIC_MAP[seq[Number(p.value?.[0] ?? 0)]]?.shortLabel}: ${p.value?.[3]}`,
        },
        grid: { left: 132, right: 16, top: 28, bottom: 16 },
        xAxis: {
          type: 'category',
          position: 'top',
          data: seq.map((k) => METRIC_MAP[k].shortLabel),
          axisLabel: { fontSize: 10, color: '#94A3B8' },
        },
        yAxis: {
          type: 'category',
          inverse: true,
          data: targetSectors.map((s) => shortenSectorLabel(s.sector)),
          axisLabel: { fontSize: 10, color: '#94A3B8' },
        },
        visualMap: { min: -1, max: 1, dimension: 2, show: false, inRange: { color: paletteColors } },
        series: [
          {
            type: 'heatmap',
            data: cells,
            itemStyle: { borderColor: '#0F172A', borderWidth: 2, borderRadius: 3 },
            label: {
              show: true,
              fontSize: 10,
              color: '#F8FAFC',
              formatter: (p: { value?: (number | string)[] }) => String(p.value?.[3] ?? ''),
            },
          },
        ],
      },
      statsSummary: [
        `Sectors: ${targetSectors.length}`,
        `Factors: ${seq.length}`,
        `Universe: ${config.universe}`,
      ],
      exportRows,
    };
  }

  if (config.kind === 'STOCK_FACTOR_HEATMAP') {
    const seq: MetricKey[] = config.factorSequence.length > 0 ? config.factorSequence : ['changePercent', 'change5dPercent', 'relVolume', 'pos52w'];
    const cells: [number, number, number, string][] = [];
    const exportRows: Record<string, string | number | null>[] = [];

    limited.forEach((st, yIdx) => {
      const rowObj: Record<string, string | number | null> = { symbol: st.symbol, sector: st.sector };
      seq.forEach((mKey, xIdx) => {
        const def = METRIC_MAP[mKey];
        const raw = extractStockMetric(st, mKey);
        const norm =
          raw === null
            ? 0
            : def.divergingZero
              ? Math.max(-1, Math.min(1, raw / def.defaultScaleMax))
              : Math.max(-1, Math.min(1, (raw / def.defaultScaleMax) * 2 - 1));
        cells.push([xIdx, yIdx, Number(norm.toFixed(2)), formatMetricValue(raw, mKey)]);
        rowObj[mKey] = raw !== null ? Number(raw.toFixed(3)) : null;
      });
      exportRows.push(rowObj);
    });

    return {
      option: {
        tooltip: {
          formatter: (p: { value?: (number | string)[] }) =>
            `${limited[Number(p.value?.[1] ?? 0)]?.symbol ?? ''} · ${METRIC_MAP[seq[Number(p.value?.[0] ?? 0)]]?.label}: ${p.value?.[3]}`,
        },
        grid: { left: 76, right: 16, top: 28, bottom: 16 },
        xAxis: {
          type: 'category',
          position: 'top',
          data: seq.map((k) => METRIC_MAP[k].shortLabel),
          axisLabel: { fontSize: 10, color: '#94A3B8' },
        },
        yAxis: {
          type: 'category',
          inverse: true,
          data: limited.map((s) => s.code),
          axisLabel: { fontSize: 10, color: '#94A3B8' },
        },
        visualMap: { min: -1, max: 1, dimension: 2, show: false, inRange: { color: paletteColors } },
        series: [
          {
            type: 'heatmap',
            data: cells,
            itemStyle: { borderColor: '#0F172A', borderWidth: 2, borderRadius: 3 },
            label: {
              show: true,
              fontSize: 10,
              color: '#F8FAFC',
              formatter: (p: { value?: (number | string)[] }) => String(p.value?.[3] ?? ''),
            },
          },
        ],
      },
      statsSummary: [
        `Equities: ${limited.length}`,
        `Factor Sequence: ${seq.map((k) => METRIC_MAP[k].shortLabel).join(' · ')}`,
      ],
      exportRows,
    };
  }

  if (config.kind === 'BINNED_2D_HEATMAP') {
    const binned = buildBinned2DHeatmap(
      filtered,
      config.xMetric,
      config.yMetric,
      config.colorMetric,
      config.bins,
    );
    return {
      option: {
        tooltip: {
          formatter: (p: { value?: (number | string)[] }) =>
            `X (${METRIC_MAP[config.xMetric].shortLabel}): ${binned.xLabels[Number(p.value?.[0] ?? 0)]}<br/>Y (${METRIC_MAP[config.yMetric].shortLabel}): ${binned.yLabels[Number(p.value?.[1] ?? 0)]}<br/>Avg ${METRIC_MAP[config.colorMetric].shortLabel}: ${formatMetricValue(Number(p.value?.[2] ?? 0), config.colorMetric)}<br/>Equities: ${p.value?.[3]}`,
        },
        grid: { left: 105, right: 16, top: 20, bottom: 48 },
        xAxis: {
          type: 'category',
          data: binned.xLabels,
          name: METRIC_MAP[config.xMetric].shortLabel,
          nameLocation: 'middle',
          nameGap: 28,
          axisLabel: { fontSize: 9, color: '#94A3B8', rotate: 12 },
        },
        yAxis: {
          type: 'category',
          data: binned.yLabels,
          axisLabel: { fontSize: 9, color: '#94A3B8' },
        },
        visualMap: {
          min: binned.minColor,
          max: binned.maxColor,
          dimension: 2,
          show: false,
          inRange: { color: paletteColors },
        },
        series: [
          {
            type: 'heatmap',
            data: binned.cells,
            itemStyle: { borderColor: '#0F172A', borderWidth: 2, borderRadius: 3 },
            label: {
              show: true,
              fontSize: 10,
              lineHeight: 13,
              color: '#F8FAFC',
              formatter: (p: { value?: (number | string)[] }) => String(p.value?.[4] ?? ''),
            },
          },
        ],
      },
      statsSummary: [
        `Grid: ${config.bins}×${config.bins}`,
        `X: ${METRIC_MAP[config.xMetric].shortLabel}`,
        `Y: ${METRIC_MAP[config.yMetric].shortLabel}`,
        `Cell Avg: ${METRIC_MAP[config.colorMetric].shortLabel}`,
      ],
      exportRows: binned.cells.map((c) => ({
        xBin: binned.xLabels[c[0]],
        yBin: binned.yLabels[c[1]],
        avgColorValue: c[2],
        stockCount: c[3],
      })),
    };
  }

  if (config.kind === 'CORRELATION_MATRIX_HEATMAP') {
    const seq: MetricKey[] = config.factorSequence.length >= 2 ? config.factorSequence : ['changePercent', 'change5dPercent', 'relVolume', 'pos52w', 'intradayRangePct'];
    const labels = seq.map((k) => METRIC_MAP[k].shortLabel);
    const data: [number, number, number][] = [];
    const exportRows: Record<string, string | number | null>[] = [];

    for (let i = 0; i < seq.length; i++) {
      const rowObj: Record<string, string | number | null> = { factor: labels[i] };
      for (let j = 0; j < seq.length; j++) {
        let corr = 1;
        if (i !== j) {
          const xs: number[] = [];
          const ys: number[] = [];
          for (const st of filtered) {
            const xv = extractStockMetric(st, seq[i]);
            const yv = extractStockMetric(st, seq[j]);
            if (xv !== null && yv !== null) {
              xs.push(xv);
              ys.push(yv);
            }
          }
          corr = xs.length >= 5 ? pearsonCorrelation(xs, ys) : 0;
        }
        const rounded = Number(corr.toFixed(2));
        data.push([i, j, rounded]);
        rowObj[labels[j]] = rounded;
      }
      exportRows.push(rowObj);
    }

    return {
      option: {
        tooltip: {
          formatter: (p: { value?: number[] }) =>
            `${labels[p.value?.[0] ?? 0]} vs ${labels[p.value?.[1] ?? 0]}: r = ${Number(p.value?.[2] ?? 0).toFixed(2)}`,
        },
        grid: { left: 92, right: 20, top: 20, bottom: 32 },
        xAxis: { type: 'category', data: labels, axisLabel: { fontSize: 10, color: '#94A3B8' } },
        yAxis: { type: 'category', data: labels, inverse: true, axisLabel: { fontSize: 10, color: '#94A3B8' } },
        visualMap: { min: -1, max: 1, dimension: 2, show: false, inRange: { color: paletteColors } },
        series: [
          {
            type: 'heatmap',
            data,
            itemStyle: { borderColor: '#0F172A', borderWidth: 3, borderRadius: 4 },
            label: {
              show: true,
              fontSize: 10,
              fontWeight: 600,
              color: '#F8FAFC',
              formatter: (p: { value?: number[] }) => Number(p.value?.[2] ?? 0).toFixed(2),
            },
          },
        ],
      },
      statsSummary: [
        `Sample Size: ${filtered.length} equities`,
        `Factors: ${labels.length}`,
        `Metric: Cross-sectional Pearson r`,
      ],
      exportRows,
    };
  }

  if (config.kind === 'SCATTER_OLS_RELATION' || config.kind === 'BUBBLE_RELATION') {
    const rel = buildScatterRelationWithRegression(
      filtered,
      config.xMetric,
      config.yMetric,
      config.sizeMetric,
      config.colorMetric,
      Math.max(15, config.limit),
    );
    const maxSize = Math.max(1, ...rel.points.map((p) => p.size));
    const isBubble = config.kind === 'BUBBLE_RELATION';
    return {
      option: {
        tooltip: {
          formatter: (p: { data?: { symbol?: string; name?: string; sector?: string; value?: number[] } }) => {
            const v = p.data?.value ?? [];
            return `<strong>${p.data?.symbol ?? 'OLS Fit'}</strong>${p.data?.name ? ` · ${p.data.name}` : ''}<br/>${METRIC_MAP[config.xMetric].shortLabel}: ${formatMetricValue(v[0] ?? 0, config.xMetric)}<br/>${METRIC_MAP[config.yMetric].shortLabel}: ${formatMetricValue(v[1] ?? 0, config.yMetric)}`;
          },
        },
        grid: { left: 56, right: 24, top: 20, bottom: 42 },
        xAxis: {
          type: 'value',
          scale: true,
          name: METRIC_MAP[config.xMetric].shortLabel,
          nameLocation: 'middle',
          nameGap: 24,
          axisLabel: { fontSize: 10, color: '#94A3B8' },
        },
        yAxis: {
          type: 'value',
          scale: true,
          name: METRIC_MAP[config.yMetric].shortLabel,
          axisLabel: { fontSize: 10, color: '#94A3B8' },
        },
        series: [
          {
            type: 'scatter',
            symbolSize: (val: number[]) =>
              isBubble ? Math.max(8, Math.min(36, Math.sqrt((val[2] ?? 1) / maxSize) * 34)) : 10,
            data: rel.points.map((pt) => ({
              symbol: pt.symbol,
              name: pt.name,
              sector: pt.sector,
              value: [Number(pt.x.toFixed(3)), Number(pt.y.toFixed(3)), pt.size],
              itemStyle: {
                color: pt.colorVal >= 0 ? '#10B981' : '#EF4444',
                opacity: 0.85,
              },
            })),
          },
          ...(rel.linePoints.length === 2
            ? [
                {
                  type: 'line',
                  name: 'OLS Regression',
                  symbol: 'none',
                  lineStyle: { color: '#38BDF8', width: 2, type: 'dashed' },
                  data: rel.linePoints,
                },
              ]
            : []),
        ],
      },
      statsSummary: [
        `Points: ${rel.points.length}`,
        `Pearson r: ${rel.pearsonR.toFixed(3)}`,
        `OLS R²: ${rel.rSquared.toFixed(3)}`,
        `Slope: ${rel.slope.toFixed(3)}`,
      ],
      exportRows: rel.points.map((p) => ({
        symbol: p.symbol,
        sector: p.sector,
        x: p.x,
        y: p.y,
        size: p.size,
      })),
    };
  }

  if (config.kind === 'NETWORK_GRAPH_RELATION') {
    const pickedSectors = (config.sectorFilter === 'ALL'
      ? sectors.slice(0, 7)
      : sectors.filter((s) => s.sector === config.sectorFilter)
    );
    const nodes: { name: string; symbolSize: number; itemStyle: { color: string }; category: number }[] = [
      { name: config.universe === 'ALL' ? 'EGX Market' : config.universe, symbolSize: 30, itemStyle: { color: '#0EA5E9' }, category: 0 },
    ];
    const links: { source: string; target: string }[] = [];
    const seen = new Set<string>([nodes[0].name]);

    for (const sec of pickedSectors) {
      const sLabel = shortenSectorLabel(sec.sector);
      if (!seen.has(sLabel)) {
        seen.add(sLabel);
        nodes.push({
          name: sLabel,
          symbolSize: 20,
          itemStyle: { color: sec.weightedChange1dPct >= 0 ? '#10B981' : '#F43F5E' },
          category: 1,
        });
        links.push({ source: nodes[0].name, target: sLabel });
      }
      const secStocks = filtered
        .filter((st) => st.sector === sec.sector)
        .sort((a, b) => b.dollarVolume - a.dollarVolume)
        .slice(0, Math.max(2, Math.floor(config.limit / Math.max(1, pickedSectors.length))));

      for (const st of secStocks) {
        if (seen.has(st.code)) continue;
        seen.add(st.code);
        const cv = extractStockMetric(st, config.colorMetric) ?? 0;
        nodes.push({
          name: st.code,
          symbolSize: 13,
          itemStyle: { color: cv >= 0 ? '#34D399' : '#FB7185' },
          category: 2,
        });
        links.push({ source: sLabel, target: st.code });
      }
    }

    return {
      option: {
        tooltip: {},
        series: [
          {
            type: 'graph',
            layout: 'circular',
            roam: true,
            label: { show: true, position: 'right', color: '#CBD5E1', fontSize: 10 },
            lineStyle: { color: '#475569', curveness: 0.15, opacity: 0.7 },
            data: nodes,
            links,
          },
        ],
      },
      statsSummary: [
        `Nodes: ${nodes.length}`,
        `Relations: ${links.length}`,
        `Universe: ${config.universe}`,
      ],
      exportRows: links.map((l) => ({ source: l.source, target: l.target })),
    };
  }

  if (config.kind === 'SANKEY_FLOW_RELATION') {
    const topSecs = (config.sectorFilter === 'ALL'
      ? sectors.slice(0, 6)
      : sectors.filter((s) => s.sector === config.sectorFilter));
    const rootName = `${config.universe} Liquidity (${currency})`;
    const nodes: { name: string }[] = [{ name: rootName }];
    const nodeNames = new Set([rootName]);
    const links: { source: string; target: string; value: number }[] = [];
    const fxScale = convertBetweenCurrencies(1, 'EGP', currency, usdEgp);
    const fxDiv = fxScale > 0 ? 1 / fxScale : 1;

    for (const sec of topSecs) {
      const sLabel = shortenSectorLabel(sec.sector);
      if (!nodeNames.has(sLabel)) {
        nodeNames.add(sLabel);
        nodes.push({ name: sLabel });
      }
      const secStocks = filtered
        .filter((st) => st.sector === sec.sector)
        .sort((a, b) => (extractStockMetric(b, config.sizeMetric) ?? b.dollarVolume) - (extractStockMetric(a, config.sizeMetric) ?? a.dollarVolume))
        .slice(0, 3);
      const secTotal = Math.max(
        1,
        secStocks.reduce((acc, st) => acc + (extractStockMetric(st, config.sizeMetric) ?? st.dollarVolume), 0) /
          (config.sizeMetric === 'dollarVolume' || config.sizeMetric === 'avgDollarVol50d' ? 1e6 * fxDiv : 1),
      );
      links.push({ source: rootName, target: sLabel, value: Number(secTotal.toFixed(1)) });

      for (const st of secStocks) {
        if (!nodeNames.has(st.symbol)) {
          nodeNames.add(st.symbol);
          nodes.push({ name: st.symbol });
        }
        const v = Math.max(
          0.5,
          (extractStockMetric(st, config.sizeMetric) ?? st.dollarVolume) /
            (config.sizeMetric === 'dollarVolume' || config.sizeMetric === 'avgDollarVol50d' ? 1e6 * fxDiv : 1),
        );
        links.push({ source: sLabel, target: st.symbol, value: Number(v.toFixed(1)) });
      }
    }

    return {
      option: {
        tooltip: { trigger: 'item' },
        series: [
          {
            type: 'sankey',
            layout: 'none',
            left: 12,
            right: 90,
            top: 12,
            bottom: 12,
            nodeGap: 10,
            data: nodes,
            links,
            label: { color: '#CBD5E1', fontSize: 10 },
          },
        ],
      },
      statsSummary: [
        `Nodes: ${nodes.length}`,
        `Flows: ${links.length}`,
        `Weight: ${METRIC_MAP[config.sizeMetric].shortLabel}`,
      ],
      exportRows: links,
    };
  }

  if (config.kind === 'PARALLEL_COORDS_RELATION') {
    const seq: MetricKey[] = config.factorSequence.length >= 3 ? config.factorSequence.slice(0, 6) : ['changePercent', 'change5dPercent', 'relVolume', 'pos52w', 'ema50Dist'];
    const data = limited.map((st) => seq.map((k) => Number((extractStockMetric(st, k) ?? 0).toFixed(2))));
    return {
      option: {
        parallelAxis: seq.map((k, idx) => ({ dim: idx, name: METRIC_MAP[k].shortLabel })),
        parallel: { left: 48, right: 48, top: 36, bottom: 24 },
        series: {
          type: 'parallel',
          lineStyle: { width: 1.5, opacity: 0.72, color: '#0EA5E9' },
          data,
        },
      },
      statsSummary: [
        `Equities Traced: ${limited.length}`,
        `Axes: ${seq.map((k) => METRIC_MAP[k].shortLabel).join(' → ')}`,
      ],
      exportRows: limited.map((st, idx) => {
        const row: Record<string, string | number | null> = { symbol: st.symbol };
        seq.forEach((k, j) => {
          row[k] = data[idx][j];
        });
        return row;
      }),
    };
  }

  if (config.kind === 'HISTOGRAM_CHART') {
    const vals = filtered
      .map((s) => extractStockMetric(s, config.xMetric))
      .filter((v): v is number => v !== null);
    const hist = computeHistogram(
      vals.map((v) => (METRIC_MAP[config.xMetric].unit === '%' ? v / 100 : v)),
      Math.max(5, Math.min(24, config.bins)),
    );
    return {
      option: {
        tooltip: { trigger: 'axis' },
        grid: { left: 48, right: 20, top: 20, bottom: 56 },
        xAxis: {
          type: 'category',
          data: hist.map((b) =>
            METRIC_MAP[config.xMetric].unit === '%'
              ? b.rangeLabel
              : b.midpoint.toFixed(2),
          ),
          axisLabel: { fontSize: 9, color: '#94A3B8', rotate: 24 },
        },
        yAxis: { type: 'value', name: 'Equities', axisLabel: { fontSize: 10, color: '#94A3B8' } },
        series: [
          {
            type: 'bar',
            data: hist.map((b) => ({
              value: b.count,
              itemStyle: { color: b.midpoint >= 0 ? '#10B981' : '#EF4444' },
            })),
          },
        ],
      },
      statsSummary: [
        `Metric: ${METRIC_MAP[config.xMetric].shortLabel}`,
        `Observations: ${vals.length}`,
        `Bins: ${hist.length}`,
      ],
      exportRows: hist.map((h) => ({ bin: h.rangeLabel, midpoint: h.midpoint, count: h.count })),
    };
  }

  if (config.kind === 'RADAR_CHART') {
    const seq: MetricKey[] = config.factorSequence.length >= 3 ? config.factorSequence.slice(0, 6) : ['changePercent', 'change5dPercent', 'relVolume', 'pos52w', 'intradayRangePct'];
    const topPicks = limited.slice(0, Math.min(5, Math.max(2, config.limit)));
    const maxPerDim = seq.map((k) => {
      const def = METRIC_MAP[k];
      const vals = topPicks.map((s) => Math.abs(extractStockMetric(s, k) ?? 0));
      return Math.max(def.defaultScaleMax * 0.5, ...vals, 1);
    });
    return {
      option: {
        tooltip: {},
        legend: { top: 0, textStyle: { color: '#94A3B8' } },
        radar: {
          indicator: seq.map((k, idx) => ({
            name: METRIC_MAP[k].shortLabel,
            max: Number((maxPerDim[idx] * 1.15).toFixed(2)),
          })),
        },
        series: [
          {
            type: 'radar',
            data: topPicks.map((p) => ({
              name: p.code,
              value: seq.map((k, idx) => {
                const raw = extractStockMetric(p, k) ?? 0;
                return Number(Math.max(0, Math.min(maxPerDim[idx] * 1.1, Math.abs(raw))).toFixed(2));
              }),
            })),
          },
        ],
      },
      statsSummary: [
        `Equities Compared: ${topPicks.map((p) => p.code).join(', ')}`,
        `Dimensions: ${seq.length}`,
      ],
      exportRows: topPicks.map((p) => {
        const row: Record<string, string | number | null> = { symbol: p.symbol };
        seq.forEach((k) => {
          row[k] = extractStockMetric(p, k);
        });
        return row;
      }),
    };
  }

  if (config.kind === 'MULTI_METRIC_LINE') {
    const seq: MetricKey[] = config.factorSequence.length >= 2 ? config.factorSequence.slice(0, 4) : [config.xMetric, config.yMetric];
    const lineColors = ['#0EA5E9', '#10B981', '#F59E0B', '#A855F7'];
    return {
      option: {
        tooltip: { trigger: 'axis' },
        legend: { top: 0, textStyle: { color: '#94A3B8' } },
        grid: { left: 48, right: 20, top: 34, bottom: 36 },
        xAxis: {
          type: 'category',
          data: limited.map((s) => s.code),
          axisLabel: { fontSize: 10, color: '#94A3B8', rotate: 20 },
        },
        yAxis: { type: 'value', axisLabel: { fontSize: 10, color: '#94A3B8' } },
        series: seq.map((k, idx) => ({
          name: METRIC_MAP[k].shortLabel,
          type: 'line',
          smooth: true,
          itemStyle: { color: lineColors[idx % lineColors.length] },
          data: limited.map((s) => {
            const v = extractStockMetric(s, k);
            return v !== null ? Number(v.toFixed(2)) : null;
          }),
        })),
      },
      statsSummary: [
        `Series: ${seq.map((k) => METRIC_MAP[k].shortLabel).join(' vs ')}`,
        `Equities: ${limited.length}`,
      ],
      exportRows: limited.map((s) => {
        const row: Record<string, string | number | null> = { symbol: s.symbol };
        seq.forEach((k) => {
          row[k] = extractStockMetric(s, k);
        });
        return row;
      }),
    };
  }

  // Default: RANKED_BAR_CHART
  const ranked = [...filtered]
    .filter((s) => extractStockMetric(s, config.xMetric) !== null)
    .sort((a, b) => (extractStockMetric(b, config.xMetric) ?? 0) - (extractStockMetric(a, config.xMetric) ?? 0))
    .slice(0, config.limit);

  return {
    option: {
      tooltip: {
        trigger: 'axis',
        formatter: (params: { name?: string; value?: number }[]) => {
          const item = params[0];
          return `${item?.name ?? ''}: ${formatMetricValue(item?.value ?? 0, config.xMetric)}`;
        },
      },
      grid: { left: 60, right: 20, top: 18, bottom: 40 },
      xAxis: {
        type: 'category',
        data: ranked.map((s) => s.code),
        axisLabel: { fontSize: 10, color: '#94A3B8', rotate: 24 },
      },
      yAxis: {
        type: 'value',
        name: METRIC_MAP[config.xMetric].shortLabel,
        axisLabel: { fontSize: 10, color: '#94A3B8' },
      },
      series: [
        {
          type: 'bar',
          data: ranked.map((s) => {
            const v = extractStockMetric(s, config.xMetric) ?? 0;
            return {
              value: Number(v.toFixed(3)),
              itemStyle: { color: v >= 0 ? '#10B981' : '#EF4444' },
            };
          }),
        },
      ],
    },
    statsSummary: [
      `Ranked By: ${METRIC_MAP[config.xMetric].shortLabel}`,
      `Equities: ${ranked.length}`,
      `Top: ${ranked[0]?.code ?? '—'}`,
    ],
    exportRows: ranked.map((s) => ({
      symbol: s.symbol,
      sector: s.sector,
      value: extractStockMetric(s, config.xMetric),
    })),
  };
}
