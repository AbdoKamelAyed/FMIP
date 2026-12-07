import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';
import type {
  LiveTickFrame,
  MarketRegion,
  SectorSummary,
  StockSnapshot,
} from '../shared/types.ts';

export interface GlobalSectorMatrixRow {
  region: MarketRegion;
  countryName: string;
  countryNameAr: string;
  flag: string;
  currencyCode: string;
  sector: string;
  leaderSymbol: string;
  weightedChange1dPct: number;
  weightedChange5dPct: number;
  totalTurnoverLocal: number;
  stockCount: number;
  advancers: number;
  decliners: number;
}

export function computeLiveSectorsFromStocks(params: {
  stocks: StockSnapshot[];
  baseSectors?: SectorSummary[];
  liveEquities?: LiveTickFrame['equities'];
  applyLiveTicks?: boolean;
}): SectorSummary[] {
  const { stocks, baseSectors = [], liveEquities, applyLiveTicks = true } = params;

  const grouped = new Map<string, StockSnapshot[]>();
  for (const raw of stocks) {
    const tk = applyLiveTicks && liveEquities ? liveEquities[raw.symbol] : undefined;
    const st: StockSnapshot = tk
      ? {
          ...raw,
          close: tk.close,
          changePercent: tk.changePercent,
          volume: tk.volume,
          dollarVolume: tk.dollarVolume ?? raw.dollarVolume,
        }
      : raw;
    const key = (st.sector || 'Other').trim() || 'Other';
    const arr = grouped.get(key) ?? [];
    arr.push(st);
    grouped.set(key, arr);
  }

  const baseMap = new Map(baseSectors.map((b) => [b.sector, b]));
  const computed: SectorSummary[] = [];

  for (const [sector, members] of grouped.entries()) {
    let totalTurnover = 0;
    let weighted1dSum = 0;
    let weighted5dSum = 0;
    let eq1dSum = 0;
    let eq5dSum = 0;
    let advancers = 0;
    let decliners = 0;
    let leader = members[0];
    let leaderScore = -1;

    for (const m of members) {
      const tv =
        m.dollarVolume > 0
          ? m.dollarVolume
          : m.close > 0 && m.volume > 0
            ? m.close * m.volume
            : 0;
      totalTurnover += tv;
      weighted1dSum += m.changePercent * tv;
      weighted5dSum += m.change5dPercent * tv;
      eq1dSum += m.changePercent;
      eq5dSum += m.change5dPercent;

      if (m.changePercent > 0) advancers++;
      else if (m.changePercent < 0) decliners++;

      const score = tv > 0 ? tv : m.marketCap;
      if (score > leaderScore) {
        leaderScore = score;
        leader = m;
      }
    }

    const base = baseMap.get(sector);
    const effectiveTurnover =
      totalTurnover > 0 ? Math.round(totalTurnover) : (base?.totalTurnoverEGP ?? 0);

    const w1d =
      totalTurnover > 0
        ? weighted1dSum / totalTurnover
        : members.length > 0
          ? eq1dSum / members.length
          : 0;

    const w5d =
      totalTurnover > 0
        ? weighted5dSum / totalTurnover
        : members.length > 0
          ? eq5dSum / members.length
          : 0;

    computed.push({
      sector,
      leaderSymbol: leader?.symbol ?? base?.leaderSymbol ?? '',
      stockCount: members.length,
      totalTurnoverEGP: effectiveTurnover,
      weightedChange1dPct: Number(w1d.toFixed(2)),
      weightedChange5dPct: Number(w5d.toFixed(2)),
      advancers,
      decliners,
    });
  }

  // Keep any remaining base sectors that aren't represented in stocks
  for (const b of baseSectors) {
    if (!grouped.has(b.sector)) {
      computed.push(b);
    }
  }

  return computed.sort((a, b) => b.totalTurnoverEGP - a.totalTurnoverEGP);
}

const REGION_ORDER: MarketRegion[] = ['EGX', 'US', 'SA', 'UAE', 'CN', 'HK', 'JP', 'IN', 'UK'];

export function buildGlobalSectorMatrix(
  regionalCache: Partial<Record<MarketRegion, StockSnapshot[]>>,
  liveEquities?: LiveTickFrame['equities'],
  marketOpenMap?: Record<MarketRegion, boolean>,
): GlobalSectorMatrixRow[] {
  const rows: GlobalSectorMatrixRow[] = [];

  for (const reg of REGION_ORDER) {
    const profile = INTERNATIONAL_MARKETS[reg];
    if (!profile) continue;
    const regionStocks =
      regionalCache[reg] && regionalCache[reg]!.length > 0
        ? regionalCache[reg]!
        : profile.stocks;
    const sectors = computeLiveSectorsFromStocks({
      stocks: regionStocks,
      baseSectors: profile.sectors,
      liveEquities,
      applyLiveTicks: marketOpenMap ? marketOpenMap[reg] === true : true,
    });

    for (const sec of sectors) {
      rows.push({
        region: reg,
        countryName: profile.countryName,
        countryNameAr: profile.countryNameAr,
        flag: profile.flag,
        currencyCode: profile.currencyCode,
        sector: sec.sector,
        leaderSymbol: sec.leaderSymbol,
        weightedChange1dPct: sec.weightedChange1dPct,
        weightedChange5dPct: sec.weightedChange5dPct,
        totalTurnoverLocal: sec.totalTurnoverEGP,
        stockCount: sec.stockCount,
        advancers: sec.advancers,
        decliners: sec.decliners,
      });
    }
  }

  return rows;
}
