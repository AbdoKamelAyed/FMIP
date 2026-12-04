import type { StockSnapshot } from '../src/shared/types.ts';

export type RecommendationAction = 'BUY' | 'ACCUMULATE' | 'SPECULATIVE_BUY';
export type RecommendationHorizon = 'SHORT' | 'MEDIUM' | 'LONG';
export type RecommendationVerdict =
  | 'TARGET_2_HIT'
  | 'TARGET_1_HIT'
  | 'IN_PROGRESS'
  | 'STOPPED_OUT'
  | 'EXPIRED';

export interface RawAnalystCall {
  id: string;
  symbol: string;
  code: string;
  name: string;
  nameAr: string;
  sector: string;
  channelName: string;
  channelAvatar?: string;
  action: RecommendationAction;
  callDate: string;
  entryPriceMin: number;
  entryPriceMax: number;
  target1: number;
  target2: number;
  stopLoss: number;
  horizon: RecommendationHorizon;
  catalystEn: string;
  catalystAr: string;
}

export interface PriceLadder {
  stopLoss: number;
  entryMin: number;
  entryMax: number;
  currentPrice: number;
  target1: number;
  target2: number;
  currentPositionPct: number; // 0 at stop, 30 at entry, 65 at T1, 100 at T2
}

export interface ScoredAnalystCall extends RawAnalystCall {
  logoid?: string | null;
  currentPrice: number;
  currentReturnPct: number;
  target1ReturnPct: number;
  target2ReturnPct: number;
  stopLossRiskPct: number;
  riskRewardRatio: number;
  verdict: RecommendationVerdict;
  verdictLabelEn: string;
  verdictLabelAr: string;
  ladder: PriceLadder;
  standingNoteEn: string;
  standingNoteAr: string;
  heldDays: number;
}

export interface ChannelPerformanceLeaderboard {
  channelName: string;
  totalCalls: number;
  wins: number;
  losses: number;
  winRatePct: number;
  avgReturnPct: number;
  activeCalls: number;
  bestCallSymbol: string;
  bestCallGainPct: number;
}

export const INITIAL_ANALYST_CALLS: RawAnalystCall[] = [
  {
    id: 'call-comi-hermes-01',
    symbol: 'COMI.EGX',
    code: 'COMI',
    name: 'Commercial International Bank (CIB)',
    nameAr: 'البنك التجاري الدولي',
    sector: 'Banks',
    channelName: 'EFG Hermes Alpha Calls',
    action: 'BUY',
    callDate: '2026-11-15',
    entryPriceMin: 121.5,
    entryPriceMax: 123.5,
    target1: 128.0,
    target2: 135.0,
    stopLoss: 118.0,
    horizon: 'MEDIUM',
    catalystEn: 'Record net interest margin expansion and robust loan growth in Egypt corporate banking.',
    catalystAr: 'اتساع قياسي لهامش الفائدة الصافي ونمو قوي لمحفظة الائتمان بالشركات الكبرى.',
  },
  {
    id: 'call-tmgh-beltone-02',
    symbol: 'TMGH.EGX',
    code: 'TMGH',
    name: 'Talaat Moustafa Group Holding',
    nameAr: 'مجموعة طلعت مصطفى القابضة',
    sector: 'Real Estate',
    channelName: 'Beltone Financial Insights',
    action: 'BUY',
    callDate: '2026-11-18',
    entryPriceMin: 72.0,
    entryPriceMax: 74.5,
    target1: 82.0,
    target2: 90.0,
    stopLoss: 68.0,
    horizon: 'LONG',
    catalystEn: 'SouthMED Ras El Hekma coastal project bookings & international recurring revenues.',
    catalystAr: 'حجوزات مشروع ساوث ميد والمبيعات التعاقدية الضخمة وإيرادات الفنادق بالدولار.',
  },
  {
    id: 'call-mfpc-cicap-03',
    symbol: 'MFPC.EGX',
    code: 'MFPC',
    name: 'Misr Fertilizers Production (MOPCO)',
    nameAr: 'مصر لإنتاج الأسمدة - موبكو',
    sector: 'Basic Resources & Fertilizers',
    channelName: 'CI Capital Research Direct',
    action: 'BUY',
    callDate: '2026-11-20',
    entryPriceMin: 38.0,
    entryPriceMax: 40.0,
    target1: 44.5,
    target2: 48.0,
    stopLoss: 36.5,
    horizon: 'SHORT',
    catalystEn: 'Global urea and ammonia export price rebound with stable natural gas feed.',
    catalystAr: 'ارتفاع أسعار تصدير اليوريا العالمية واستقرار إمدادات الغاز للمجمعات الصناعية.',
  },
  {
    id: 'call-etel-mubasher-04',
    symbol: 'ETEL.EGX',
    code: 'ETEL',
    name: 'Telecom Egypt',
    nameAr: 'المصرية للاتصالات',
    sector: 'Telecom, Media & IT',
    channelName: 'Mubasher Trade Research',
    action: 'ACCUMULATE',
    callDate: '2026-11-22',
    entryPriceMin: 130.0,
    entryPriceMax: 133.0,
    target1: 142.0,
    target2: 155.0,
    stopLoss: 124.0,
    horizon: 'MEDIUM',
    catalystEn: 'Submarine cable transit revenues and Vodafone Egypt dividend cash generation.',
    catalystAr: 'عوائد الكوابل البحرية الدولية وتدفقات توزيعات أرباح فودافون مصر النقدية.',
  },
  {
    id: 'call-fwry-thndr-05',
    symbol: 'FWRY.EGX',
    code: 'FWRY',
    name: 'Fawry for Banking & Payment Technology',
    nameAr: 'فوري لتكنولوجيا البنوك والمدفوعات الإلكترونية',
    sector: 'Non-Bank Financial Services',
    channelName: 'Thndr Community Pulse',
    action: 'SPECULATIVE_BUY',
    callDate: '2026-11-25',
    entryPriceMin: 8.9,
    entryPriceMax: 9.3,
    target1: 10.4,
    target2: 11.5,
    stopLoss: 8.4,
    horizon: 'SHORT',
    catalystEn: 'Digital microfinance volume expansion and new merchant acquiring network surge.',
    catalystAr: 'نمو متسارع في محفظة التمويل متناهي الصغر وزيادة نقاط البيع وشبكة التجار.',
  },
  {
    id: 'call-oras-hermes-06',
    symbol: 'ORAS.EGX',
    code: 'ORAS',
    name: 'Orascom Construction PLC',
    nameAr: 'أوراسكوم كونستراكشون بي إل سي',
    sector: 'Industrial Goods & Construction',
    channelName: 'EFG Hermes Alpha Calls',
    action: 'BUY',
    callDate: '2026-11-10',
    entryPriceMin: 720.0,
    entryPriceMax: 745.0,
    target1: 810.0,
    target2: 860.0,
    stopLoss: 690.0,
    horizon: 'MEDIUM',
    catalystEn: 'USD backlog in transport/water infrastructure and strong dividend yield payout.',
    catalystAr: 'عقود بنية تحتية مقومة بالدولار وتوزيعات نقدية قوية مدعومة بمشاريع النقل والمياه.',
  },
  {
    id: 'call-abuk-beltone-07',
    symbol: 'ABUK.EGX',
    code: 'ABUK',
    name: 'Abu Qir Fertilizers',
    nameAr: 'أبوقير للأسمدة والصناعات الكيماوية',
    sector: 'Basic Resources & Fertilizers',
    channelName: 'Beltone Financial Insights',
    action: 'ACCUMULATE',
    callDate: '2026-11-12',
    entryPriceMin: 52.0,
    entryPriceMax: 54.0,
    target1: 60.0,
    target2: 66.0,
    stopLoss: 49.5,
    horizon: 'MEDIUM',
    catalystEn: 'Expansion in green hydrogen ammonia production and high dividend track record.',
    catalystAr: 'مشروع إنتاج الأمونيا الخضراء وتاريخ توزيعات أرباح منتظم واستثنائي للمساهمين.',
  },
  {
    id: 'call-swdy-cicap-08',
    symbol: 'SWDY.EGX',
    code: 'SWDY',
    name: 'Elsewedy Electric',
    nameAr: 'السويدي إليكتريك',
    sector: 'Industrial Goods & Construction',
    channelName: 'CI Capital Research Direct',
    action: 'BUY',
    callDate: '2026-11-05',
    entryPriceMin: 68.0,
    entryPriceMax: 71.0,
    target1: 78.0,
    target2: 85.0,
    stopLoss: 64.0,
    horizon: 'LONG',
    catalystEn: 'Export revenue dominance across Africa and Gulf power grid modernization projects.',
    catalystAr: 'هيمنة الصادرات على الإيرادات وتوسعات الربط الكهربائي في الخليج وإفريقيا.',
  },
];

export function computePriceLadder(
  stopLoss: number,
  entryMin: number,
  entryMax: number,
  target1: number,
  target2: number,
  currentPrice: number,
): PriceLadder {
  const entryAvg = (entryMin + entryMax) / 2;
  let pct = 30;

  if (currentPrice <= stopLoss) {
    pct = 0;
  } else if (currentPrice < entryAvg) {
    const range = entryAvg - stopLoss || 1;
    pct = Math.max(0, Math.min(30, ((currentPrice - stopLoss) / range) * 30));
  } else if (currentPrice <= target1) {
    const range = target1 - entryAvg || 1;
    pct = 30 + ((currentPrice - entryAvg) / range) * 35;
  } else if (currentPrice <= target2) {
    const range = target2 - target1 || 1;
    pct = 65 + ((currentPrice - target1) / range) * 35;
  } else {
    pct = 100;
  }

  return {
    stopLoss,
    entryMin,
    entryMax,
    target1,
    target2,
    currentPrice,
    currentPositionPct: Math.round(pct),
  };
}

export function scoreAnalystCalls(
  rawCalls: RawAnalystCall[],
  stockMap: Map<string, StockSnapshot>,
): {
  scoredCalls: ScoredAnalystCall[];
  channels: ChannelPerformanceLeaderboard[];
} {
  const scoredCalls: ScoredAnalystCall[] = rawCalls.map((c) => {
    const stock = stockMap.get(c.symbol);
    const currentPrice = stock?.close ?? (c.entryPriceMin + c.entryPriceMax) / 2;
    const entryAvg = (c.entryPriceMin + c.entryPriceMax) / 2;
    const currentReturnPct = Number((((currentPrice - entryAvg) / entryAvg) * 100).toFixed(2));
    const target1ReturnPct = Number((((c.target1 - entryAvg) / entryAvg) * 100).toFixed(2));
    const target2ReturnPct = Number((((c.target2 - entryAvg) / entryAvg) * 100).toFixed(2));
    const stopLossRiskPct = Number((((entryAvg - c.stopLoss) / entryAvg) * 100).toFixed(2));
    const riskRewardRatio =
      stopLossRiskPct > 0 ? Number((target1ReturnPct / stopLossRiskPct).toFixed(2)) : 2.0;

    let verdict: RecommendationVerdict = 'IN_PROGRESS';
    let verdictLabelEn = 'In Progress';
    let verdictLabelAr = 'قيد المتابعة';

    if (currentPrice >= c.target2) {
      verdict = 'TARGET_2_HIT';
      verdictLabelEn = 'Target 2 Achieved';
      verdictLabelAr = 'حقق الهدف الثاني';
    } else if (currentPrice >= c.target1) {
      verdict = 'TARGET_1_HIT';
      verdictLabelEn = 'Target 1 Achieved';
      verdictLabelAr = 'حقق الهدف الأول';
    } else if (currentPrice <= c.stopLoss) {
      verdict = 'STOPPED_OUT';
      verdictLabelEn = 'Stopped Out';
      verdictLabelAr = 'وقف خسارة';
    }

    const heldDays = Math.max(
      1,
      Math.floor((Date.now() - new Date(c.callDate).getTime()) / (1000 * 60 * 60 * 24)),
    );

    const ladder = computePriceLadder(c.stopLoss, c.entryPriceMin, c.entryPriceMax, c.target1, c.target2, currentPrice);

    const standingNoteEn = `${c.code} trades at ${currentPrice.toFixed(2)} EGP (${currentReturnPct >= 0 ? '+' : ''}${currentReturnPct}% since ${c.callDate}). R:R is 1:${riskRewardRatio}.`;
    const standingNoteAr = `يتداول سهم ${c.nameAr} عند ${currentPrice.toFixed(2)} ج.م (${currentReturnPct >= 0 ? '+' : ''}${currentReturnPct}٪ منذ ${c.callDate}). نسبة العائد للمخاطرة 1:${riskRewardRatio}.`;

    return {
      ...c,
      currentPrice,
      currentReturnPct,
      target1ReturnPct,
      target2ReturnPct,
      stopLossRiskPct,
      riskRewardRatio,
      verdict,
      verdictLabelEn,
      verdictLabelAr,
      ladder,
      standingNoteEn,
      standingNoteAr,
      heldDays,
    };
  });

  // Calculate Channel Leaderboards
  const channelMap = new Map<string, ScoredAnalystCall[]>();
  for (const c of scoredCalls) {
    const arr = channelMap.get(c.channelName) ?? [];
    arr.push(c);
    channelMap.set(c.channelName, arr);
  }

  const channels: ChannelPerformanceLeaderboard[] = Array.from(channelMap.entries()).map(
    ([channelName, calls]) => {
      const wins = calls.filter((c) => c.verdict === 'TARGET_1_HIT' || c.verdict === 'TARGET_2_HIT')
        .length;
      const losses = calls.filter((c) => c.verdict === 'STOPPED_OUT').length;
      const activeCalls = calls.filter((c) => c.verdict === 'IN_PROGRESS').length;
      const winRatePct = calls.length > 0 ? Number(((wins / calls.length) * 100).toFixed(1)) : 0;
      const avgReturnPct =
        calls.length > 0
          ? Number((calls.reduce((acc, c) => acc + c.currentReturnPct, 0) / calls.length).toFixed(2))
          : 0;

      const sortedByGain = [...calls].sort((a, b) => b.currentReturnPct - a.currentReturnPct);
      const best = sortedByGain[0];

      return {
        channelName,
        totalCalls: calls.length,
        wins,
        losses,
        winRatePct,
        avgReturnPct,
        activeCalls,
        bestCallSymbol: best ? best.code : '—',
        bestCallGainPct: best ? best.currentReturnPct : 0,
      };
    },
  ).sort((a, b) => b.winRatePct - a.winRatePct || b.avgReturnPct - a.avgReturnPct);

  return { scoredCalls, channels };
}
