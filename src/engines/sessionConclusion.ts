import type {
  DailyConclusionSummary,
  DailyReportMoverRow,
  DailySessionReportEntry,
  DailySessionReportPayload,
  Egx0FeedPayload,
  EgxSessionSchedule,
  MarketRegion,
  MarketScheduleInfo,
  NormalizedBar,
  SectorSummary,
  SessionPhaseWindow,
  StockSnapshot,
  VolumeProfileBin,
} from '../shared/types.ts';
import { computeLiveSectorsFromStocks } from './sectorAnalytics.ts';
import { translateSectorAr } from './newsParser.ts';
import { screenUniverseAaoifi } from './shariahEngine.ts';

function parseCairoMinutes(schedule: EgxSessionSchedule): number {
  const match = schedule.cairoDisplayTime.match(/(\d{2}):(\d{2})/);
  if (!match) return 0;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function buildSessionPhaseWindows(schedule: EgxSessionSchedule): {
  phaseWindows: SessionPhaseWindow[];
  sessionProgressPct: number;
} {
  const mins = parseCairoMinutes(schedule);
  const windows: {
    id: SessionPhaseWindow['id'];
    labelEn: string;
    labelAr: string;
    startCairo: string;
    endCairo: string;
    startMin: number;
    endMin: number;
  }[] = [
    {
      id: 'PRE_OPEN_AUCTION',
      labelEn: 'Pre-Open Discovery Auction',
      labelAr: 'مزاد ما قبل الافتتاح',
      startCairo: '09:30',
      endCairo: '10:00',
      startMin: 570,
      endMin: 600,
    },
    {
      id: 'CONTINUOUS_TRADING',
      labelEn: 'Continuous Trading Session',
      labelAr: 'جلسة التداول المستمر',
      startCairo: '10:00',
      endCairo: '14:15',
      startMin: 600,
      endMin: 855,
    },
    {
      id: 'CLOSING_AUCTION',
      labelEn: 'Closing Auction & Price Fixing',
      labelAr: 'مزاد الإغلاق وتحديد السعر',
      startCairo: '14:15',
      endCairo: '14:30',
      startMin: 855,
      endMin: 870,
    },
    {
      id: 'POST_CLOSE',
      labelEn: 'Post-Close Settlement & Reports',
      labelAr: 'التسوية وتقارير ما بعد الجلسة',
      startCairo: '14:30',
      endCairo: '15:00',
      startMin: 870,
      endMin: 900,
    },
  ];

  const phaseWindows: SessionPhaseWindow[] = windows.map((w) => {
    let status: SessionPhaseWindow['status'] = 'UPCOMING';
    if (!schedule.isTradingDay) {
      status = 'WEEKEND_CLOSED';
    } else if (mins >= w.endMin) {
      status = 'COMPLETED';
    } else if (mins >= w.startMin && mins < w.endMin) {
      status = 'ACTIVE';
    }
    return {
      id: w.id,
      labelEn: w.labelEn,
      labelAr: w.labelAr,
      startCairo: w.startCairo,
      endCairo: w.endCairo,
      status,
    };
  });

  let sessionProgressPct = 0;
  if (schedule.isTradingDay) {
    if (mins <= 570) sessionProgressPct = 0;
    else if (mins >= 870) sessionProgressPct = 100;
    else sessionProgressPct = Math.round(((mins - 570) / 300) * 100);
  }

  return { phaseWindows, sessionProgressPct };
}

export function buildDailyConclusionSummary(params: {
  asOfDate: string;
  egx30DayPct: number;
  egx30Close: number | null;
  advancers: number;
  decliners: number;
  totalTurnoverEGP: number;
  usdEgp: number;
  sectors: SectorSummary[];
  stocks: StockSnapshot[];
  egx0Feed?: Egx0FeedPayload | null;
}): DailyConclusionSummary {
  const {
    asOfDate,
    egx30DayPct,
    egx30Close,
    advancers,
    decliners,
    totalTurnoverEGP,
    usdEgp,
    sectors,
    stocks,
    egx0Feed,
  } = params;

  const totalBreadth = Math.max(1, advancers + decliners);
  const breadthRatioPct = Math.round((advancers / totalBreadth) * 100);

  const sortedSectors = [...sectors].sort((a, b) => b.weightedChange1dPct - a.weightedChange1dPct);
  const topSector = sortedSectors[0];
  const laggingSector = sortedSectors[sortedSectors.length - 1];
  const topActive = [...stocks].sort((a, b) => b.dollarVolume - a.dollarVolume)[0];

  let regime: DailyConclusionSummary['regime'] = 'CONSOLIDATION';
  let regimeLabelEn = 'Balanced Consolidation';
  let regimeLabelAr = 'تماسك متوازن بالسوق';
  if (egx30DayPct >= 0.7 && breadthRatioPct >= 56) {
    regime = 'RISK_ON_RALLY';
    regimeLabelEn = 'Broad Risk-On Expansion';
    regimeLabelAr = 'زخم صعودي واسع النطاق';
  } else if (egx30DayPct <= -0.6 && breadthRatioPct <= 44) {
    regime = 'BROAD_PULLBACK';
    regimeLabelEn = 'Broad Risk-Off Pullback';
    regimeLabelAr = 'تراجع جماعي وجني أرباح';
  } else if (Math.abs((topSector?.weightedChange1dPct ?? 0) - (laggingSector?.weightedChange1dPct ?? 0)) >= 2.2) {
    regime = 'SELECTIVE_ROTATION';
    regimeLabelEn = 'Selective Sector Rotation';
    regimeLabelAr = 'تدوير سيولة انتقائي بين القطاعات';
  }

  const turnoverText =
    egx0Feed?.breadth.totalTurnoverEGPText ||
    `${(totalTurnoverEGP / 1e9).toFixed(2)}B EGP`;

  const gold24k = egx0Feed?.fxAndGold.gold24kEgp ?? null;
  const gold21k = egx0Feed?.fxAndGold.gold21kEgp ?? null;

  const egx30Str = egx30Close !== null ? egx30Close.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—';
  const signedIdx = `${egx30DayPct >= 0 ? '+' : ''}${egx30DayPct.toFixed(2)}%`;

  const headlineEn = `EGX30 settled at ${egx30Str} (${signedIdx}) under ${regimeLabelEn.toLowerCase()} with ${breadthRatioPct}% positive market breadth and ${turnoverText} total turnover.`;
  const headlineAr = `أغلق مؤشر EGX30 عند ${egx30Str} (${signedIdx}) ضمن حالة ${regimeLabelAr}، مع نسبة صعود ${breadthRatioPct}% وقيمة تداول إجمالية ${turnoverText}.`;

  const goldNoteEn = gold24k
    ? `, Gold 24K (Primary) at ${gold24k.toLocaleString('en-US')} EGP/g${gold21k ? ` (21K: ${gold21k.toLocaleString('en-US')})` : ''}`
    : gold21k
      ? `, Gold 21K at ${gold21k.toLocaleString('en-US')} EGP/g`
      : '';
  const goldNoteAr = gold24k
    ? `، وعيار 24 الرئيسي عند ${gold24k.toLocaleString('en-US')} ج.م${gold21k ? ` (عيار 21: ${gold21k.toLocaleString('en-US')})` : ''}`
    : gold21k
      ? `، وعيار 21 عند ${gold21k.toLocaleString('en-US')} ج.م`
      : '';

  const conclusionPointsEn = [
    `Breadth & Participation: ${advancers} advancing vs ${decliners} declining equities (${breadthRatioPct}% positive ratio)${egx0Feed ? `; ${egx0Feed.breadth.pctAbove50d}% above 50D SMA and ${egx0Feed.breadth.pctAbove200d}% above 200D SMA.` : '.'}`,
    `Sector Rotation: ${topSector?.sector ?? '—'} led (${(topSector?.weightedChange1dPct ?? 0) >= 0 ? '+' : ''}${(topSector?.weightedChange1dPct ?? 0).toFixed(2)}%), whereas ${laggingSector?.sector ?? '—'} lagged (${(laggingSector?.weightedChange1dPct ?? 0).toFixed(2)}%).`,
    `Liquidity Leader: ${topActive ? `${topActive.code} (${topActive.name}) recorded highest turnover at ${(topActive.dollarVolume / 1e6).toFixed(1)}M EGP.` : `Session turnover totaled ${turnoverText}.`}`,
    `Macro & FX Anchor: USD/EGP spot at ${usdEgp.toFixed(2)} EGP${goldNoteEn}.`,
  ];

  const topSectorAr = translateSectorAr(topSector?.sector ?? '—');
  const laggingSectorAr = translateSectorAr(laggingSector?.sector ?? '—');
  const conclusionPointsAr = [
    `اتساع السوق والمشاركة: ${advancers} سهماً صاعداً مقابل ${decliners} سهماً هابطاً (نسبة الصعود ${breadthRatioPct}%)${egx0Feed ? `؛ ${egx0Feed.breadth.pctAbove50d}% فوق متوسط 50 يوماً و${egx0Feed.breadth.pctAbove200d}% فوق متوسط 200 يوم.` : '.'}`,
    `تدوير القطاعات: تصدر قطاع ${topSectorAr} (${(topSector?.weightedChange1dPct ?? 0).toFixed(2)}%)، فيما جاء قطاع ${laggingSectorAr} في المؤخرة (${(laggingSector?.weightedChange1dPct ?? 0).toFixed(2)}%).`,
    `قيادة السيولة: ${topActive ? `تصدر سهم ${topActive.code} قيم التداول بنحو ${(topActive.dollarVolume / 1e6).toFixed(1)} مليون جنيه.` : `بلغت إجمالي التداولات ${turnoverText}.`}`,
    `مؤشرات الاقتصاد والذهب: سعر صرف الدولار ${usdEgp.toFixed(2)} جنيه${goldNoteAr}.`,
  ];

  return {
    date: asOfDate,
    regime,
    regimeLabelEn,
    regimeLabelAr,
    headlineEn,
    headlineAr,
    conclusionPointsEn,
    conclusionPointsAr,
    topSectorName: topSector?.sector ?? '—',
    topSectorPct: Number((topSector?.weightedChange1dPct ?? 0).toFixed(2)),
    laggingSectorName: laggingSector?.sector ?? '—',
    laggingSectorPct: Number((laggingSector?.weightedChange1dPct ?? 0).toFixed(2)),
    breadthAdvancers: advancers,
    breadthDecliners: decliners,
    breadthRatioPct,
    turnoverText,
    usdEgp,
    gold21kEgp: gold21k,
  };
}

export function buildDailySessionReportPayload(params: {
  schedule: EgxSessionSchedule;
  asOfDate: string;
  egx30DayPct: number;
  egx30Close: number | null;
  advancers: number;
  decliners: number;
  totalTurnoverEGP: number;
  usdEgp: number;
  sectors: SectorSummary[];
  stocks: StockSnapshot[];
  egx0Feed?: Egx0FeedPayload | null;
}): DailySessionReportPayload {
  const { phaseWindows, sessionProgressPct } = buildSessionPhaseWindows(params.schedule);
  const conclusion = buildDailyConclusionSummary(params);
  const relVolLeaders = [...params.stocks]
    .filter((s) => (s.relVolume ?? 0) >= 1.5)
    .sort((a, b) => (b.relVolume ?? 0) - (a.relVolume ?? 0))
    .slice(0, 3)
    .map((s) => `${s.code} (${s.relVolume?.toFixed(1)}x)`)
    .join(', ');

  const gainersTop = [...params.stocks]
    .sort((a, b) => b.changePercent - a.changePercent)
    .slice(0, 2)
    .map((s) => `${s.code} +${s.changePercent.toFixed(1)}%`)
    .join(', ');

  const sessionReports: DailySessionReportEntry[] = [
    {
      id: `preopen-${conclusion.date}`,
      sessionPhase: 'PRE_OPEN',
      titleEn: `Pre-Open Session Watchlist & Anchors (${params.schedule.nextSessionDayName})`,
      titleAr: `تقرير ما قبل الافتتاح ومراقبة السيولة (${params.schedule.nextSessionDayName})`,
      generatedAtCairo: '09:30 Cairo (EET)',
      summaryEn: `Focus opens at 09:30 EET with Continuous Trading at 10:00 EET. Watch high-relative-volume setups (${relVolLeaders || 'EGX30 leaders'}) alongside USD/EGP at ${params.usdEgp.toFixed(2)}.`,
      summaryAr: `يبدأ مزاد الاستكشاف الساعة 09:30 بتوقيت القاهرة والتداول المستمر 10:00. راقب أسهم الزخم النسبي (${relVolLeaders || 'الأسهم القيادية'}) وسعر الدولار عند ${params.usdEgp.toFixed(2)}.`,
      highlights: [
        { label: 'Next Open', value: `${params.schedule.nextSessionDate} 10:00 EET` },
        { label: 'Rel Vol Watch', value: relVolLeaders || '—' },
        { label: 'FX Anchor', value: `${params.usdEgp.toFixed(2)} EGP` },
      ],
    },
    {
      id: `midsession-${conclusion.date}`,
      sessionPhase: 'MID_SESSION',
      titleEn: `Intraday Sector Liquidity & Rotation Check (${conclusion.date})`,
      titleAr: `تقرير منتصف الجلسة وتدوير السيولة بين القطاعات (${conclusion.date})`,
      generatedAtCairo: '12:15 Cairo (EET)',
      summaryEn: `Sector flow favors ${conclusion.topSectorName} (${conclusion.topSectorPct >= 0 ? '+' : ''}${conclusion.topSectorPct}%) while ${conclusion.laggingSectorName} trails (${conclusion.laggingSectorPct}%). Top gainers include ${gainersTop}.`,
      summaryAr: `تتجه السيولة نحو قطاع ${translateSectorAr(conclusion.topSectorName)} (${conclusion.topSectorPct}%) مقابل ضغوط على قطاع ${translateSectorAr(conclusion.laggingSectorName)} (${conclusion.laggingSectorPct}%). أبرز الصاعدين: ${gainersTop}.`,
      highlights: [
        { label: 'Leading Sector', value: `${conclusion.topSectorName} (${conclusion.topSectorPct}%)` },
        { label: 'Breadth Ratio', value: `${conclusion.breadthRatioPct}% Advancers` },
        { label: 'Top Movers', value: gainersTop || '—' },
      ],
    },
    {
      id: `closing-${conclusion.date}`,
      sessionPhase: 'CLOSING_EOD',
      titleEn: `End-of-Session Closing Conclusion & Market Wrap (${conclusion.date})`,
      titleAr: `الخلاصة اليومية وتقرير إغلاق البورصة المصرية (${conclusion.date})`,
      generatedAtCairo: '14:30 Cairo (EET)',
      summaryEn: conclusion.headlineEn,
      summaryAr: conclusion.headlineAr,
      highlights: [
        { label: 'Regime', value: conclusion.regimeLabelEn },
        { label: 'Turnover', value: conclusion.turnoverText },
        { label: 'Adv / Dec', value: `${conclusion.breadthAdvancers} / ${conclusion.breadthDecliners}` },
      ],
    },
  ];

  return {
    schedule: params.schedule,
    phaseWindows,
    sessionProgressPct,
    conclusion,
    sessionReports,
  };
}

export function computeVolumeProfileBins(
  bars: NormalizedBar[],
  numBins = 14,
): {
  bins: VolumeProfileBin[];
  pocPrice: number | null;
  valueAreaLow: number | null;
  valueAreaHigh: number | null;
} {
  const recent = bars.slice(-120);
  if (recent.length === 0) {
    return { bins: [], pocPrice: null, valueAreaLow: null, valueAreaHigh: null };
  }
  let minP = Infinity;
  let maxP = -Infinity;
  for (const b of recent) {
    if (b.low < minP) minP = b.low;
    if (b.high > maxP) maxP = b.high;
  }
  if (!Number.isFinite(minP) || !Number.isFinite(maxP) || maxP <= minP) {
    return { bins: [], pocPrice: null, valueAreaLow: null, valueAreaHigh: null };
  }

  const clampedBins = Math.max(6, Math.min(24, numBins));
  const step = (maxP - minP) / clampedBins;
  const raw = Array.from({ length: clampedBins }, (_, i) => ({
    priceLow: minP + i * step,
    priceHigh: minP + (i + 1) * step,
    priceMid: minP + (i + 0.5) * step,
    totalVolume: 0,
    upVolume: 0,
    downVolume: 0,
  }));

  let grandTotal = 0;
  for (const b of recent) {
    const tp = (b.high + b.low + b.close) / 3;
    let idx = Math.floor((tp - minP) / step);
    idx = Math.max(0, Math.min(clampedBins - 1, idx));
    const v = Math.max(0, b.volume);
    raw[idx].totalVolume += v;
    if (b.close >= b.open) raw[idx].upVolume += v;
    else raw[idx].downVolume += v;
    grandTotal += v;
  }

  let pocIdx = 0;
  for (let i = 1; i < raw.length; i++) {
    if (raw[i].totalVolume > raw[pocIdx].totalVolume) pocIdx = i;
  }

  // Compute ~70% Value Area centered outward from POC
  let vaVol = raw[pocIdx].totalVolume;
  let loIdx = pocIdx;
  let hiIdx = pocIdx;
  const targetVa = grandTotal * 0.7;
  while (vaVol < targetVa && (loIdx > 0 || hiIdx < raw.length - 1)) {
    const below = loIdx > 0 ? raw[loIdx - 1].totalVolume : -1;
    const above = hiIdx < raw.length - 1 ? raw[hiIdx + 1].totalVolume : -1;
    if (above >= below && hiIdx < raw.length - 1) {
      hiIdx++;
      vaVol += raw[hiIdx].totalVolume;
    } else if (loIdx > 0) {
      loIdx--;
      vaVol += raw[loIdx].totalVolume;
    } else {
      break;
    }
  }

  const bins: VolumeProfileBin[] = raw.map((r, i) => ({
    priceLow: Number(r.priceLow.toFixed(3)),
    priceHigh: Number(r.priceHigh.toFixed(3)),
    priceMid: Number(r.priceMid.toFixed(3)),
    totalVolume: Math.round(r.totalVolume),
    upVolume: Math.round(r.upVolume),
    downVolume: Math.round(r.downVolume),
    pctOfTotal: grandTotal > 0 ? Number(((r.totalVolume / grandTotal) * 100).toFixed(1)) : 0,
    isPoc: i === pocIdx,
  }));

  return {
    bins,
    pocPrice: Number(raw[pocIdx].priceMid.toFixed(3)),
    valueAreaLow: Number(raw[loIdx].priceLow.toFixed(3)),
    valueAreaHigh: Number(raw[hiIdx].priceHigh.toFixed(3)),
  };
}

export function aggregateDailyBars(
  dailyBars: NormalizedBar[],
  targetTf: '1w' | '1m',
): NormalizedBar[] {
  if (dailyBars.length === 0) return [];
  const sorted = [...dailyBars].sort((a, b) => a.timestamp - b.timestamp);
  const buckets = new Map<string, NormalizedBar[]>();

  for (const bar of sorted) {
    const d = bar.date.slice(0, 10);
    let key = d;
    if (targetTf === '1m') {
      key = `${d.slice(0, 7)}-01`;
    } else {
      const dt = new Date(`${d}T00:00:00Z`);
      const day = dt.getUTCDay(); // 0=Sun..6=Sat
      // Anchor EGX trading week to Sunday (Sun-Thu)
      const sunday = new Date(dt.getTime() - day * 86_400_000);
      key = sunday.toISOString().slice(0, 10);
    }
    const arr = buckets.get(key) ?? [];
    arr.push(bar);
    buckets.set(key, arr);
  }

  const resampled: NormalizedBar[] = [];
  for (const [bucketDate, group] of buckets.entries()) {
    const first = group[0];
    const last = group[group.length - 1];
    let high = -Infinity;
    let low = Infinity;
    let volume = 0;
    for (const g of group) {
      if (g.high > high) high = g.high;
      if (g.low < low) low = g.low;
      volume += g.volume;
    }
    resampled.push({
      date: bucketDate,
      timestamp: last.timestamp,
      open: first.open,
      high,
      low,
      close: last.close,
      adjustedClose: last.adjustedClose,
      volume,
      source: first.source,
    });
  }
  return resampled;
}

function formatRegionalTurnoverShort(value: number, currencyCode: string): string {
  if (value >= 1e12) return `${(value / 1e12).toFixed(2)}T ${currencyCode}`;
  if (value >= 1e9) return `${(value / 1e9).toFixed(2)}B ${currencyCode}`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(1)}M ${currencyCode}`;
  return `${Math.round(value).toLocaleString('en-US')} ${currencyCode}`;
}

function toMoverRow(s: StockSnapshot): DailyReportMoverRow {
  return {
    symbol: s.symbol,
    code: s.code,
    name: s.name,
    sector: s.sector,
    close: s.close,
    changePercent: Number(s.changePercent.toFixed(2)),
    change5dPercent: Number(s.change5dPercent.toFixed(2)),
    dollarVolume: Math.round(s.dollarVolume),
    currency: s.currency,
    peRatio: s.peRatio ?? null,
  };
}

export function buildRegionalDailySessionReport(params: {
  region: MarketRegion;
  marketSchedule: MarketScheduleInfo;
  egxSchedule?: EgxSessionSchedule;
  asOfDate: string;
  benchmarkSymbol: string;
  benchmarkName: string;
  benchmarkClose: number | null;
  benchmarkChangePct: number;
  exchangeName: string;
  currencyCode: string;
  rateToUsd: number;
  usdEgp: number;
  advancers: number;
  decliners: number;
  totalTurnoverLocal: number;
  sectors: SectorSummary[];
  stocks: StockSnapshot[];
  egx0Feed?: Egx0FeedPayload | null;
  commodities?: DailySessionReportPayload['commodities'];
  marketNews?: DailySessionReportPayload['marketNews'];
}): DailySessionReportPayload {
  const {
    region,
    marketSchedule,
    egxSchedule,
    asOfDate,
    benchmarkSymbol,
    benchmarkName,
    benchmarkClose,
    benchmarkChangePct,
    exchangeName,
    currencyCode,
    rateToUsd,
    usdEgp,
    advancers,
    decliners,
    totalTurnoverLocal,
    sectors,
    stocks,
    egx0Feed,
    commodities,
    marketNews,
  } = params;

  const liveSectors = computeLiveSectorsFromStocks({
    stocks,
    baseSectors: sectors,
    applyLiveTicks: false,
  });

  const compatSchedule: EgxSessionSchedule = egxSchedule ?? {
    cairoNowIso: new Date().toISOString(),
    cairoDisplayTime: marketSchedule.localTimeStr.slice(0, 5),
    cairoDayName: marketSchedule.localDayName,
    phase:
      marketSchedule.phase === 'PRE_OPEN'
        ? 'PRE_OPEN_AUCTION'
        : marketSchedule.phase === 'OPEN'
          ? 'CONTINUOUS_TRADING'
          : marketSchedule.phase === 'CLOSING_AUCTION'
            ? 'CLOSING_AUCTION'
            : 'CLOSED',
    isTradingDay: marketSchedule.isTradingDay && !marketSchedule.isHoliday,
    nextSessionDate: marketSchedule.nextSessionDate,
    nextSessionDayName: marketSchedule.nextSessionDayName,
    preOpenTimeCairo: marketSchedule.windows[0]?.startLocal ?? '09:30',
    marketOpenTimeCairo:
      marketSchedule.windows.find((w) => w.id === 'OPEN')?.startLocal ?? '09:30',
    marketCloseTimeCairo:
      marketSchedule.windows.find((w) => w.id === 'OPEN')?.endLocal ?? '16:00',
    minutesUntilNextOpen: Math.round(marketSchedule.countdownSeconds / 60),
  };

  const phaseWindows: SessionPhaseWindow[] =
    egxSchedule
      ? buildSessionPhaseWindows(egxSchedule).phaseWindows
      : marketSchedule.windows.slice(0, 4).map((w, idx) => ({
          id:
            w.id === 'PRE_OPEN'
              ? 'PRE_OPEN_AUCTION'
              : w.id === 'CLOSING_AUCTION'
                ? 'CLOSING_AUCTION'
                : w.id === 'POST_CLOSE' || idx >= 3
                  ? 'POST_CLOSE'
                  : 'CONTINUOUS_TRADING',
          labelEn: w.labelEn,
          labelAr: w.labelAr,
          startCairo: `${w.startLocal} ${marketSchedule.timezoneShort}`,
          endCairo: `${w.endLocal} ${marketSchedule.timezoneShort}`,
          status:
            !marketSchedule.isTradingDay || marketSchedule.isHoliday
              ? 'WEEKEND_CLOSED'
              : w.status === 'CLOSED'
                ? 'COMPLETED'
                : w.status,
        }));

  const sessionProgressPct = egxSchedule
    ? buildSessionPhaseWindows(egxSchedule).sessionProgressPct
    : marketSchedule.sessionProgressPct;

  const shariahResults = screenUniverseAaoifi(stocks);
  const shariahCompliantCount = shariahResults.filter((r) => r.status === 'COMPLIANT').length;

  const active = stocks.filter((s) => s.volume > 0 || s.close > 0);
  const topGainers = [...active]
    .sort((a, b) => b.changePercent - a.changePercent)
    .slice(0, 6)
    .map(toMoverRow);
  const topLosers = [...active]
    .sort((a, b) => a.changePercent - b.changePercent)
    .slice(0, 6)
    .map(toMoverRow);
  const mostActive = [...active]
    .sort((a, b) => b.dollarVolume - a.dollarVolume)
    .slice(0, 8)
    .map(toMoverRow);

  const allStocks = [...stocks]
    .sort((a, b) => b.dollarVolume - a.dollarVolume)
    .map(toMoverRow);

  const isAfterClose = !marketSchedule.isOpen;
  const closingStatusLabelEn = isAfterClose
    ? `Post-Market Closing Verified (${marketSchedule.statusLabelEn})`
    : `Intraday Snapshot (${marketSchedule.statusLabelEn})`;
  const closingStatusLabelAr = isAfterClose
    ? `تقرير ما بعد الإغلاق المعتمد (${marketSchedule.statusLabelAr})`
    : `لقطة أثناء التداول (${marketSchedule.statusLabelAr})`;
  const closingVerifiedAt = new Date().toISOString();

  if (region === 'EGX' && egxSchedule) {
    const egxPayload = buildDailySessionReportPayload({
      schedule: egxSchedule,
      asOfDate,
      egx30DayPct: benchmarkChangePct,
      egx30Close: benchmarkClose,
      advancers,
      decliners,
      totalTurnoverEGP: totalTurnoverLocal,
      usdEgp,
      sectors: liveSectors,
      stocks,
      egx0Feed,
    });
    return {
      ...egxPayload,
      region,
      exchangeName,
      currencyCode,
      benchmarkSymbol,
      benchmarkName,
      benchmarkClose,
      benchmarkChangePct,
      marketSchedule,
      topGainers,
      topLosers,
      mostActive,
      allStocks,
      sectors: liveSectors,
      commodities: commodities ?? [],
      marketNews: marketNews ?? [],
      isAfterClose,
      closingStatusLabelEn,
      closingStatusLabelAr,
      closingVerifiedAt,
      shariahCompliantCount,
      totalUniverseCount: stocks.length,
    };
  }

  const totalBreadth = Math.max(1, advancers + decliners);
  const breadthRatioPct = Math.round((advancers / totalBreadth) * 100);
  const sortedSectors = [...liveSectors].sort((a, b) => b.weightedChange1dPct - a.weightedChange1dPct);
  const topSector = sortedSectors[0];
  const laggingSector = sortedSectors[sortedSectors.length - 1];

  let regime: DailyConclusionSummary['regime'] = 'CONSOLIDATION';
  let regimeLabelEn = 'Balanced Consolidation';
  let regimeLabelAr = 'تماسك متوازن بالسوق';
  if (benchmarkChangePct >= 0.7 && breadthRatioPct >= 56) {
    regime = 'RISK_ON_RALLY';
    regimeLabelEn = 'Broad Risk-On Expansion';
    regimeLabelAr = 'زخم صعودي واسع النطاق';
  } else if (benchmarkChangePct <= -0.6 && breadthRatioPct <= 44) {
    regime = 'BROAD_PULLBACK';
    regimeLabelEn = 'Broad Risk-Off Pullback';
    regimeLabelAr = 'تراجع جماعي وجني أرباح';
  } else if (
    Math.abs((topSector?.weightedChange1dPct ?? 0) - (laggingSector?.weightedChange1dPct ?? 0)) >= 2.0
  ) {
    regime = 'SELECTIVE_ROTATION';
    regimeLabelEn = 'Selective Sector Rotation';
    regimeLabelAr = 'تدوير سيولة انتقائي بين القطاعات';
  }

  const turnoverText = formatRegionalTurnoverShort(totalTurnoverLocal, currencyCode);
  const idxCloseStr =
    benchmarkClose !== null ? benchmarkClose.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—';
  const signedIdx = `${benchmarkChangePct >= 0 ? '+' : ''}${benchmarkChangePct.toFixed(2)}%`;
  const topActive = mostActive[0];
  const fxNoteEn =
    currencyCode === 'USD'
      ? `FX Anchor: USD base currency · USD/EGP cross at ${usdEgp.toFixed(2)}.`
      : `FX Anchor: ${rateToUsd.toFixed(4)} ${currencyCode} per USD · Shariah Universe: ${shariahCompliantCount}/${stocks.length} AAOIFI compliant.`;
  const fxNoteAr =
    currencyCode === 'USD'
      ? `مرجع الصرف: الدولار الأمريكي الأساسي · الدولار/الجنيه عند ${usdEgp.toFixed(2)}.`
      : `مرجع الصرف: ${rateToUsd.toFixed(4)} ${currencyCode} للدولار · المتوافق شرعياً (AAOIFI): ${shariahCompliantCount}/${stocks.length}.`;

  const conclusion: DailyConclusionSummary = {
    date: asOfDate,
    regime,
    regimeLabelEn,
    regimeLabelAr,
    headlineEn: `${benchmarkName} (${region}) settled at ${idxCloseStr} (${signedIdx}) under ${regimeLabelEn.toLowerCase()} with ${breadthRatioPct}% positive breadth and ${turnoverText} turnover.`,
    headlineAr: `أغلق مؤشر ${benchmarkName} (${region}) عند ${idxCloseStr} (${signedIdx}) ضمن حالة ${regimeLabelAr} مع نسبة صعود ${breadthRatioPct}% وقيمة تداول ${turnoverText}.`,
    conclusionPointsEn: [
      `Breadth & Participation: ${advancers} advancing vs ${decliners} declining issues (${breadthRatioPct}% positive ratio across ${stocks.length} tracked equities).`,
      `Sector Rotation: ${topSector?.sector ?? '—'} led (${(topSector?.weightedChange1dPct ?? 0) >= 0 ? '+' : ''}${(topSector?.weightedChange1dPct ?? 0).toFixed(2)}%), while ${laggingSector?.sector ?? '—'} lagged (${(laggingSector?.weightedChange1dPct ?? 0).toFixed(2)}%).`,
      `Liquidity Leader: ${topActive ? `${topActive.code} (${topActive.name}) topped turnover at ${formatRegionalTurnoverShort(topActive.dollarVolume, currencyCode)}.` : `Turnover totaled ${turnoverText}.`}`,
      fxNoteEn,
    ],
    conclusionPointsAr: [
      `اتساع السوق: ${advancers} سهماً صاعداً مقابل ${decliners} سهماً هابطاً (نسبة الصعود ${breadthRatioPct}% عبر ${stocks.length} سهماً).`,
      `تدوير القطاعات: تصدر قطاع ${translateSectorAr(topSector?.sector ?? '—')} (${(topSector?.weightedChange1dPct ?? 0).toFixed(2)}%) مقابل تراجع ${translateSectorAr(laggingSector?.sector ?? '—')} (${(laggingSector?.weightedChange1dPct ?? 0).toFixed(2)}%).`,
      `قيادة السيولة: ${topActive ? `تصدر سهم ${topActive.code} التداولات بقيمة ${formatRegionalTurnoverShort(topActive.dollarVolume, currencyCode)}.` : `إجمالي السيولة ${turnoverText}.`}`,
      fxNoteAr,
    ],
    topSectorName: topSector?.sector ?? '—',
    topSectorPct: Number((topSector?.weightedChange1dPct ?? 0).toFixed(2)),
    laggingSectorName: laggingSector?.sector ?? '—',
    laggingSectorPct: Number((laggingSector?.weightedChange1dPct ?? 0).toFixed(2)),
    breadthAdvancers: advancers,
    breadthDecliners: decliners,
    breadthRatioPct,
    turnoverText,
    usdEgp,
    gold21kEgp: null,
  };

  const gainersSummary = topGainers
    .slice(0, 2)
    .map((g) => `${g.code} ${g.changePercent >= 0 ? '+' : ''}${g.changePercent.toFixed(1)}%`)
    .join(', ');

  const sessionReports: DailySessionReportEntry[] = [
    {
      id: `${region}-preopen-${asOfDate}`,
      sessionPhase: 'PRE_OPEN',
      titleEn: `${region} Pre-Open Briefing & Liquidity Watch (${marketSchedule.nextSessionDayName})`,
      titleAr: `تقرير ما قبل افتتاح ${exchangeName} (${marketSchedule.nextSessionDayName})`,
      generatedAtCairo: `${marketSchedule.windows[0]?.startLocal ?? '09:00'} ${marketSchedule.timezoneShort}`,
      summaryEn: `${exchangeName} trades ${marketSchedule.tradingHoursLabel}. Monitor active leaders (${mostActive.slice(0, 3).map((m) => m.code).join(', ') || benchmarkSymbol}) and ${shariahCompliantCount} AAOIFI-compliant equities.`,
      summaryAr: `تعمل بورصة ${exchangeName} خلال ساعات ${marketSchedule.tradingHoursLabel}. راقب قيادات السيولة (${mostActive.slice(0, 3).map((m) => m.code).join(', ') || benchmarkSymbol}) و${shariahCompliantCount} سهماً متوافقاً شرعياً.`,
      highlights: [
        { label: 'Hours', value: marketSchedule.tradingHoursLabel },
        { label: 'Benchmark', value: `${benchmarkSymbol} (${idxCloseStr})` },
        { label: 'AAOIFI Halal', value: `${shariahCompliantCount} / ${stocks.length}` },
      ],
    },
    {
      id: `${region}-mid-${asOfDate}`,
      sessionPhase: 'MID_SESSION',
      titleEn: `${region} Sector Dispersion & Breadth Check (${asOfDate})`,
      titleAr: `تقرير منتصف الجلسة وتوزيع القطاعات (${region})`,
      generatedAtCairo: `${marketSchedule.localTimeStr.slice(0, 5)} ${marketSchedule.timezoneShort}`,
      summaryEn: `${conclusion.topSectorName} leads sector gains (${conclusion.topSectorPct >= 0 ? '+' : ''}${conclusion.topSectorPct}%) while ${conclusion.laggingSectorName} trails (${conclusion.laggingSectorPct}%). Top movers: ${gainersSummary || '—'}.`,
      summaryAr: `يتصدر قطاع ${translateSectorAr(conclusion.topSectorName)} المكاسب (${conclusion.topSectorPct}%) مقابل ضغوط على ${translateSectorAr(conclusion.laggingSectorName)} (${conclusion.laggingSectorPct}%). أبرز المحركات: ${gainersSummary || '—'}.`,
      highlights: [
        { label: 'Top Sector', value: `${conclusion.topSectorName} (${conclusion.topSectorPct}%)` },
        { label: 'Breadth', value: `${breadthRatioPct}% Advancers` },
        { label: 'Top Movers', value: gainersSummary || '—' },
      ],
    },
    {
      id: `${region}-close-${asOfDate}`,
      sessionPhase: 'CLOSING_EOD',
      titleEn: `${region} Daily Closing Conclusion & Executive Summary (${asOfDate})`,
      titleAr: `الخلاصة اليومية وإغلاق ${exchangeName} (${asOfDate})`,
      generatedAtCairo: `${compatSchedule.marketCloseTimeCairo} ${marketSchedule.timezoneShort}`,
      summaryEn: conclusion.headlineEn,
      summaryAr: conclusion.headlineAr,
      highlights: [
        { label: 'Regime', value: conclusion.regimeLabelEn },
        { label: 'Turnover', value: turnoverText },
        { label: 'Adv / Dec', value: `${advancers} / ${decliners}` },
      ],
    },
  ];

  return {
    region,
    exchangeName,
    currencyCode,
    benchmarkSymbol,
    benchmarkName,
    benchmarkClose,
    benchmarkChangePct,
    schedule: compatSchedule,
    marketSchedule,
    phaseWindows,
    sessionProgressPct,
    conclusion,
    sessionReports,
    topGainers,
    topLosers,
    mostActive,
    allStocks,
    sectors: liveSectors,
    commodities: commodities ?? [],
    marketNews: marketNews ?? [],
    isAfterClose,
    closingStatusLabelEn,
    closingStatusLabelAr,
    closingVerifiedAt,
    shariahCompliantCount,
    totalUniverseCount: stocks.length,
  };
}


