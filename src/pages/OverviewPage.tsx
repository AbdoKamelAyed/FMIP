import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Clock, ExternalLink, FileCheck2, Globe2, Newspaper } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import { StockSearchBar } from '../components/common/StockSearchBar.tsx';
import { LightweightPriceChart } from '../components/charts/LightweightPriceChart.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import {
  convertBetweenCurrencies,
  formatCompactNumber,
  formatRegionalCompact,
  formatRegionalPrice,
  formatSignedPct,
} from '../utils/formatters.ts';
import { IntelligenceSpinner, IntelligenceSkeleton } from '../components/common/IntelligenceLoader.tsx';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';
import { MARKET_NATURE_PROFILES } from '../data/marketNatureData.ts';
import { COUNTRY_EXCHANGES, computeMarketSchedule } from '../engines/marketCalendar.ts';
import {
  inferRegionFromSymbol,
  isContinuous24hInstrument,
  upsertLiveSessionBar,
} from '../engines/barMerger.ts';
import { apiFetchJson } from '../utils/apiClient.ts';
import { translateSectorAr } from '../engines/newsParser.ts';
import type {
  DailySessionReportPayload,
  LiveSessionPayload,
  MarketRegion,
  NormalizedBar,
  StockSnapshot,
} from '../shared/types.ts';

export const OverviewPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    overview,
    stocks,
    regionSnapshot,
    liveTicks,
    news,
    newsSources,
    newsLoading,
    loading,
    currency,
    language,
    viewMode,
    marketRegion,
    setMarketRegion,
    setSelectedSymbol,
    setChartSymbol,
  } = useAppStore();
  const regionProfile = INTERNATIONAL_MARKETS[marketRegion] ?? INTERNATIONAL_MARKETS.EGX;
  const [egx30Bars, setEgx30Bars] = useState<NormalizedBar[]>([]);
  const [indexSymbol, setIndexSymbol] = useState<string>(regionProfile.mainIndexSymbol);
  const [barSource, setBarSource] = useState<string>('Live Market Feed');
  const [liveSession, setLiveSession] = useState<LiveSessionPayload | null>(null);
  const [sessionReport, setSessionReport] = useState<DailySessionReportPayload | null>(null);
  const [nowDate, setNowDate] = useState<Date>(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNowDate(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Automatically switch hero chart symbol when user changes marketRegion
  useEffect(() => {
    const target = INTERNATIONAL_MARKETS[marketRegion]?.mainIndexSymbol ?? 'EGX30.INDX';
    setIndexSymbol(target);
  }, [marketRegion]);

  useEffect(() => {
    apiFetchJson<LiveSessionPayload>('/api/market/live-session?limit=5')
      .then((json) => setLiveSession(json))
      .catch(() => {});
    apiFetchJson<DailySessionReportPayload>('/api/market/session-report')
      .then((json) => setSessionReport(json))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    const loadHeroBars = () => {
      apiFetchJson<{ bars?: NormalizedBar[]; source?: string }>(
        `/api/market/bars?symbol=${encodeURIComponent(indexSymbol)}&timeframe=1d&limit=365`,
      )
        .then((json) => {
          if (!active) return;
          if (Array.isArray(json.bars)) {
            setEgx30Bars(json.bars);
            if (json.source) setBarSource(json.source);
          } else {
            setEgx30Bars([]);
          }
        })
        .catch(() => {
          if (active) setEgx30Bars([]);
        });
    };
    loadHeroBars();
    const timer = setInterval(() => {
      const reg = inferRegionFromSymbol(indexSymbol);
      if (computeMarketSchedule(reg, new Date()).isOpen) {
        loadHeroBars();
      }
    }, 20_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [indexSymbol]);

  const liveMergedHeroBars = useMemo(() => {
    if (egx30Bars.length === 0) return egx30Bars;
    const symRegion = inferRegionFromSymbol(indexSymbol);
    const continuous = isContinuous24hInstrument(indexSymbol);
    const isSymOpen = liveTicks?.marketOpenMap?.[symRegion] ?? false;
    if (!liveTicks || !isSymOpen) return egx30Bars;

    let tickPrice: number | null = null;
    let tickVol: number | undefined;
    if (indexSymbol.includes('INDX')) {
      const matched = Object.values(liveTicks.indices).find((i) => i.symbol === indexSymbol);
      if (matched && matched.price > 0) tickPrice = matched.price;
    } else {
      const eq = liveTicks.equities[indexSymbol];
      if (eq && eq.close > 0) {
        tickPrice = eq.close;
        tickVol = eq.volume;
      }
    }
    if (tickPrice === null) return egx30Bars;
    return upsertLiveSessionBar(
      egx30Bars,
      { close: tickPrice, volume: tickVol, source: `${barSource} · WS Live` },
      '1d',
      symRegion,
      liveTicks.serverEpochMs ? new Date(liveTicks.serverEpochMs) : new Date(),
      continuous,
    );
  }, [egx30Bars, liveTicks, indexSymbol, barSource]);

  const activeHeroStock = useMemo(
    () => stocks.find((s) => s.symbol === indexSymbol),
    [stocks, indexSymbol],
  );

  const sectorChartOpt = useMemo(() => {
    const secs = (overview?.sectors ?? []).slice(0, 10);
    const shortSector = (name: string) =>
      name
        .replace('Basic Resources & Fertilizers', 'Basic Resources')
        .replace('Food, Beverages & Tobacco', 'Food & Beverages')
        .replace('Non-Bank Financial Services', 'Non-Bank Finance')
        .replace('Industrial Goods & Construction', 'Industrial Goods')
        .replace('Energy & Support Services', 'Energy & Support')
        .replace('Textiles & Durables', 'Textiles & Durables')
        .replace('Telecom, Media & IT', 'Telecom & IT')
        .replace('Healthcare & Pharma', 'Healthcare & Pharma');
    return {
      tooltip: { trigger: 'axis' as const },
      grid: { left: 136, right: 20, top: 10, bottom: 26 },
      xAxis: {
        type: 'value' as const,
        splitNumber: 4,
        axisLabel: { formatter: '{value}%', fontSize: 10 },
      },
      yAxis: {
        type: 'category' as const,
        inverse: true,
        axisLabel: { fontSize: 10, width: 128, overflow: 'truncate' as const },
        data: secs.map((s) => shortSector(s.sector)),
      },
      series: [
        {
          name: '1D Weighted %',
          type: 'bar' as const,
          barMaxWidth: 18,
          data: secs.map((s) => ({
            value: s.weightedChange1dPct,
            itemStyle: {
              color: s.weightedChange1dPct >= 0 ? '#10B981' : '#EF4444',
            },
          })),
        },
      ],
    };
  }, [overview]);

  if (loading || !overview) {
    return (
      <div className="space-y-6">
        <IntelligenceSpinner label="Bootstrapping Institutional Market Feed & Live Telemetry..." />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <IntelligenceSkeleton rows={4} />
          <IntelligenceSkeleton rows={4} />
          <IntelligenceSkeleton rows={4} />
        </div>
      </div>
    );
  }

  const activeSched = computeMarketSchedule(marketRegion, nowDate);
  const liveIdx = liveTicks?.indices[marketRegion];

  const egxChangePct =
    liveIdx && marketRegion === 'EGX' && liveIdx.price > 0
      ? liveIdx.changePct
      : overview.egx30Latest && overview.egx30Prev && overview.egx30Prev.close > 0
        ? ((overview.egx30Latest.close - overview.egx30Prev.close) /
            overview.egx30Prev.close) *
          100
        : regionProfile.mainIndexChangePct;

  const activeIndexClose =
    (activeSched.isOpen ? liveIdx?.price : undefined) ??
    (marketRegion === 'EGX'
      ? (overview.egx30Latest?.close ?? liveIdx?.price ?? regionProfile.mainIndexClose)
      : (regionSnapshot?.mainIndexClose ?? liveIdx?.price ?? regionProfile.mainIndexClose));
  const activeIndexChangePct =
    (activeSched.isOpen ? liveIdx?.changePct : undefined) ??
    (marketRegion === 'EGX'
      ? egxChangePct
      : (regionSnapshot?.mainIndexChangePct ?? liveIdx?.changePct ?? regionProfile.mainIndexChangePct));

  const usdEgp = liveTicks?.fx.usdEgp ?? overview.usdEgpRate;
  const cbeDep =
    overview.macroHighlights.find((m) => m.name.includes('Deposit'))?.value ?? 20;

  const openStock = (s: StockSnapshot) => {
    setSelectedSymbol(s.symbol);
    navigate('/stocks');
  };

  const conclusion = marketRegion === 'EGX' ? sessionReport?.conclusion : null;

  return (
    <div className="space-y-6 w-full max-w-full overflow-x-hidden">
      {/* Universal Live Market Status, Exchange Clock & 1s Countdown Strip */}
      <div className="px-3 sm:px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-wrap items-center justify-between gap-2 text-xs w-full max-w-full">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
          <span className="inline-flex items-center gap-1.5 font-semibold text-sky-600 dark:text-sky-400">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {language === 'ar'
                ? `جلسة ${regionProfile.countryNameAr} (${activeSched.localTimeStr} ${activeSched.timezoneShort})`
                : `${regionProfile.flag} ${marketRegion} Session (${activeSched.localDayName} ${activeSched.localTimeStr} ${activeSched.timezoneShort})`}
            </span>
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded font-mono text-[10px] font-bold shrink-0 ${
              activeSched.isOpen
                ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                : activeSched.phase === 'PRE_OPEN' || activeSched.phase === 'LUNCH_BREAK'
                  ? 'bg-amber-500/15 text-amber-500 border border-amber-500/30'
                  : 'bg-rose-500/15 text-rose-500 border border-rose-500/30'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                activeSched.isOpen
                  ? 'bg-emerald-500 animate-pulse'
                  : activeSched.phase === 'PRE_OPEN' || activeSched.phase === 'LUNCH_BREAK'
                    ? 'bg-amber-500'
                    : 'bg-rose-500'
              }`}
            />
            {language === 'ar' ? activeSched.statusLabelAr : activeSched.statusLabelEn}
          </span>
          <span className="font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
            {language === 'ar' ? activeSched.nextEventLabelAr : activeSched.nextEventLabelEn}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 font-mono tabular-nums text-xs">
          <span className="text-slate-600 dark:text-slate-300">
            {regionProfile.mainIndexName}:{' '}
            <strong className="text-slate-900 dark:text-white">
              {activeIndexClose.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </strong>{' '}
            <span className={activeIndexChangePct >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
              ({formatSignedPct(activeIndexChangePct)})
            </span>
          </span>
          <button
            type="button"
            onClick={() => navigate('/markets')}
            className="text-sky-600 dark:text-sky-400 hover:underline font-sans font-medium"
          >
            {language === 'ar' ? 'تقويم الأسواق والمواعيد ←' : 'Market Calendar & Watchboard →'}
          </button>
        </div>
      </div>

      {/* Global Market Region Switcher Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 p-3 sm:p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-sm w-full max-w-full">
        <div className="flex items-center gap-2">
          <Globe2 className="w-4 h-4 text-sky-500 animate-pulse shrink-0" />
          <div className="min-w-0">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              {language === 'ar' ? 'سوق التداول المباشر:' : 'Active Market Mode:'}
            </span>
            <span className="ml-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {INTERNATIONAL_MARKETS[marketRegion]?.exchangeName ?? 'Global Exchange'}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
          {([
            { id: 'EGX', flag: '🇪🇬', label: 'Egypt EGX', labelAr: 'مصر EGX' },
            { id: 'US', flag: '🇺🇸', label: 'Wall St (NYSE/NASDAQ)', labelAr: 'وول ستريت (نيويورك وناسداك)' },
            { id: 'SA', flag: '🇸🇦', label: 'Saudi Tadawul', labelAr: 'السعودية تداول' },
            { id: 'UAE', flag: '🇦🇪', label: 'UAE DFM/ADX', labelAr: 'الإمارات دبي' },
            { id: 'CN', flag: '🇨🇳', label: 'China SSE/SZSE', labelAr: 'الصين شنغهاي' },
            { id: 'HK', flag: '🇭🇰', label: 'Hong Kong HKEX', labelAr: 'هونغ كونغ HKEX' },
            { id: 'JP', flag: '🇯🇵', label: 'Tokyo TSE', labelAr: 'طوكيو اليابان' },
            { id: 'IN', flag: '🇮🇳', label: 'India NSE/BSE', labelAr: 'الهند مومباي' },
            { id: 'UK', flag: '🇬🇧', label: 'London LSE', labelAr: 'لندن LSE' },
          ] as const).map((reg) => {
            const isActive = marketRegion === reg.id;
            return (
              <button
                key={reg.id}
                type="button"
                onClick={() => setMarketRegion(reg.id)}
                className={`inline-flex items-center gap-1 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded text-xs font-medium transition-all min-w-0 ${
                  isActive
                    ? 'bg-sky-500 text-white font-semibold shadow-sm ring-2 ring-sky-400/30'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <span>{reg.flag}</span>
                <span className="truncate">{language === 'ar' ? reg.labelAr : reg.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 6 Most Important Market Numbers (Executive Grid) */}
      {marketRegion === 'EGX' ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 w-full max-w-full">
          {/* 1. EGX 30 */}
          <div
            onClick={() => setIndexSymbol('EGX30.INDX')}
            className={`p-3 sm:p-3.5 rounded-lg border cursor-pointer transition-all min-w-0 overflow-hidden ${
              indexSymbol === 'EGX30.INDX'
                ? 'border-sky-500 bg-sky-50/60 dark:bg-sky-500/10 shadow-sm'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-semibold uppercase tracking-wider">
                {language === 'ar' ? 'مؤشر EGX 30' : 'EGX 30 Index'}
              </span>
              <span
                title={activeSched.isOpen ? 'Live session quotes' : 'Frozen at official close'}
                className={`w-2 h-2 rounded-full ${
                  activeSched.isOpen ? 'bg-emerald-500 animate-pulse' : 'bg-rose-400'
                }`}
              />
            </div>
            <div className="text-lg font-mono font-bold mt-1 tracking-tight">
              {(overview.egx30Latest?.close ?? 31450).toLocaleString('en-US', { maximumFractionDigits: 2 })}
            </div>
            <div className={`text-[11px] font-mono font-semibold mt-0.5 ${egxChangePct >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
              {formatSignedPct(egxChangePct)} ({language === 'ar' ? 'يومي' : '1D'})
            </div>
          </div>

          {/* 2. EGX 70 EWI */}
          <div
            onClick={() => setIndexSymbol('EGX70.INDX')}
            className={`p-3 sm:p-3.5 rounded-lg border cursor-pointer transition-all min-w-0 overflow-hidden ${
              indexSymbol === 'EGX70.INDX'
                ? 'border-sky-500 bg-sky-50/60 dark:bg-sky-500/10 shadow-sm'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-semibold uppercase tracking-wider truncate">
                {language === 'ar' ? 'مؤشر EGX 70' : 'EGX 70 EWI'}
              </span>
              <span className="text-[10px] font-mono text-slate-400 shrink-0">
                {language === 'ar' ? 'شركات متوسطة' : 'Small/Mid'}
              </span>
            </div>
            <div className="text-lg font-mono font-bold mt-1 tracking-tight truncate tabular-nums">
              {(overview.egx0Feed?.indices.find((i) => i.name.includes('70'))?.close ?? 8420).toLocaleString('en-US', { maximumFractionDigits: 2 })}
            </div>
            <div className={`text-[11px] font-mono font-semibold mt-0.5 tabular-nums ${
              (overview.egx0Feed?.indices.find((i) => i.name.includes('70'))?.dayPct ?? 0.85) >= 0 ? 'text-emerald-500' : 'text-rose-500'
            }`}>
              {formatSignedPct(overview.egx0Feed?.indices.find((i) => i.name.includes('70'))?.dayPct ?? 0.85)} ({language === 'ar' ? 'يومي' : '1D'})
            </div>
          </div>

          {/* 3. Market Turnover */}
          <div className="p-3 sm:p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] min-w-0 overflow-hidden">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-semibold uppercase tracking-wider truncate">
                {language === 'ar' ? 'حجم التداول' : 'Turnover'}
              </span>
              <span className="text-[10px] font-mono text-sky-500 shrink-0">
                {language === 'ar' ? 'السيولة' : 'Liquidity'}
              </span>
            </div>
            <div className="text-lg font-mono font-bold mt-1 tracking-tight truncate tabular-nums">
              {formatRegionalCompact(overview.totalTurnoverEGP, 'EGP', currency, usdEgp)}
            </div>
            <div className="text-[11px] font-mono text-emerald-500 font-medium mt-0.5 truncate tabular-nums">
              {language === 'ar' ? `بإجمالي ${overview.advancers + overview.decliners} سهماً` : (overview.egx0Feed?.breadth.turnoverVsAverageText ?? '+14% vs 20D')}
            </div>
          </div>

          {/* 4. USD / EGP Rate */}
          <div className="p-3 sm:p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] min-w-0 overflow-hidden">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-semibold uppercase tracking-wider truncate">
                {language === 'ar' ? 'الدولار / الجنيه' : 'USD / EGP'}
              </span>
              <span className="text-[10px] font-mono text-amber-500 shrink-0">
                {language === 'ar' ? 'سعر الصرف' : 'CBE Spot'}
              </span>
            </div>
            <div className="text-lg font-mono font-bold mt-1 tracking-tight truncate tabular-nums">
              {usdEgp.toFixed(2)} <span className="text-xs font-sans text-slate-400">{language === 'ar' ? 'ج.م' : 'EGP'}</span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">
              {language === 'ar' ? 'السوق المصرفي الرسمي' : 'Official FX Corridor'}
            </div>
          </div>

          {/* 5. CBE Policy Rate */}
          <div className="p-3 sm:p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] min-w-0 overflow-hidden">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-semibold uppercase tracking-wider truncate">
                {language === 'ar' ? 'فائدة المركزي' : 'CBE Rate'}
              </span>
              <span className="text-[10px] font-mono text-purple-500 shrink-0">
                {language === 'ar' ? 'السياسة' : 'Policy'}
              </span>
            </div>
            <div className="text-lg font-mono font-bold mt-1 tracking-tight truncate tabular-nums">
              {cbeDep}% <span className="text-xs font-sans text-slate-400">{language === 'ar' ? 'ليلة' : 'O/N'}</span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">
              {language === 'ar' ? 'الموقف النقدي' : 'Monetary Stance'}
            </div>
          </div>

          {/* 6. Market Breadth */}
          <div className="p-3 sm:p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] min-w-0 overflow-hidden">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-semibold uppercase tracking-wider truncate">
                {language === 'ar' ? 'اتساع السوق' : 'Breadth'}
              </span>
              <span className="text-[10px] font-mono text-emerald-500 shrink-0">
                {language === 'ar' ? 'صاعد / هابط' : 'Adv / Dec'}
              </span>
            </div>
            <div className="text-lg font-mono font-bold mt-1 tracking-tight text-emerald-500 truncate tabular-nums">
              {overview.egx0Feed?.breadth.advancers ?? 68} <span className="text-slate-400 font-sans">/</span> <span className="text-rose-500">{overview.egx0Feed?.breadth.decliners ?? 24}</span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">
              {language === 'ar' ? 'توازن الصعود والهبوط' : 'Strong Bullish Ratio'}
            </div>
          </div>
        </div>
      ) : (
        /* International Market 6 Numbers Grid (Live 1-Second Updates) */
        (() => {
          const m = INTERNATIONAL_MARKETS[marketRegion] ?? INTERNATIONAL_MARKETS.US;
          const leader = stocks[0] ?? m.stocks[0];
          const policyRates: Record<MarketRegion, { label: string; rate: string }> = {
            EGX: { label: 'CBE Policy', rate: '27.25%' },
            US: { label: 'Fed Funds', rate: '4.50%' },
            SA: { label: 'SAMA Repo', rate: '5.00%' },
            UAE: { label: 'CBUAE Base', rate: '4.90%' },
            CN: { label: 'PBOC 1Y LPR', rate: '3.10%' },
            HK: { label: 'HKMA Base', rate: '4.75%' },
            JP: { label: 'BoJ Policy', rate: '0.50%' },
            IN: { label: 'RBI Repo', rate: '6.50%' },
            UK: { label: 'BoE Bank', rate: '4.50%' },
          };
          const pol = policyRates[marketRegion];
          const adv = regionSnapshot?.advancers ?? m.advancers;
          const dec = regionSnapshot?.decliners ?? m.decliners;
          const rateToUsd = regionSnapshot?.rateToUsd ?? m.rateToUsd;

          return (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 w-full max-w-full">
              {/* 1. Main Benchmark Index */}
              <div
                onClick={() => setIndexSymbol(m.mainIndexSymbol)}
                className="p-3 sm:p-3.5 rounded-lg border border-sky-500/40 bg-sky-50/50 dark:bg-sky-500/10 shadow-sm cursor-pointer min-w-0 overflow-hidden"
              >
                <div className="flex items-center justify-between gap-1.5 text-[11px] text-slate-500">
                  <span className="font-semibold uppercase tracking-wider truncate min-w-0 flex-1">{m.mainIndexName}</span>
                  <span
                    title={activeSched.isOpen ? 'Live session quotes' : 'Frozen at official close'}
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      activeSched.isOpen ? 'bg-emerald-500 animate-pulse' : 'bg-rose-400'
                    }`}
                  />
                </div>
                <div className="text-lg font-mono font-bold mt-1 tracking-tight tabular-nums truncate">
                  {activeIndexClose.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <div className={`text-[11px] font-mono font-semibold mt-0.5 tabular-nums truncate ${activeIndexChangePct >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                  {formatSignedPct(activeIndexChangePct)} ({activeSched.isOpen ? (language === 'ar' ? 'مباشر' : '1D Live') : (language === 'ar' ? 'إغلاق' : 'Close')})
                </div>
              </div>

              {/* 2. Market Leader (Live 1s Update) */}
              <div
                onClick={() => leader && openStock(leader)}
                className="p-3 sm:p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] cursor-pointer hover:border-slate-300 dark:hover:border-slate-700 transition-all min-w-0 overflow-hidden"
              >
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-semibold uppercase tracking-wider truncate">
                    {language === 'ar' ? 'السهم القيادي' : 'Heavyweight'}
                  </span>
                  <span className="text-[10px] font-mono text-sky-500 shrink-0">{leader?.code}</span>
                </div>
                <div className="text-lg font-mono font-bold mt-1 tracking-tight truncate tabular-nums">
                  {formatRegionalPrice(
                    leader?.close ?? 0,
                    leader?.currency ?? m.currencyCode,
                    currency,
                    usdEgp,
                  )}
                </div>
                <div className={`text-[11px] font-mono font-semibold mt-0.5 tabular-nums truncate ${(leader?.changePercent ?? 0) >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                  {formatSignedPct(leader?.changePercent ?? 0)} ({activeSched.isOpen ? (language === 'ar' ? 'مباشر' : '1D Live') : (language === 'ar' ? 'مغلق' : 'Frozen')})
                </div>
              </div>

              {/* 3. Turnover */}
              <div className="p-3 sm:p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] min-w-0 overflow-hidden">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-semibold uppercase tracking-wider truncate">
                    {language === 'ar' ? 'حجم التداول' : 'Turnover'}
                  </span>
                  <span className={`text-[10px] font-mono shrink-0 ${activeSched.isOpen ? 'text-emerald-500' : 'text-rose-400'}`}>
                    {activeSched.isOpen ? (language === 'ar' ? 'تحديث مباشر' : 'Live Feed') : (language === 'ar' ? 'إغلاق رسمي' : 'Official Close')}
                  </span>
                </div>
                <div className="text-lg font-mono font-bold mt-1 tracking-tight truncate tabular-nums">
                  {formatRegionalCompact(
                    stocks.reduce((sum, st) => sum + (st.dollarVolume ?? 0), 0) || overview.totalTurnoverEGP,
                    m.currencyCode,
                    currency,
                    usdEgp,
                  )}
                </div>
                <div className="text-[11px] font-mono text-emerald-500 font-medium mt-0.5 truncate">
                  {stocks.length.toLocaleString()} {language === 'ar' ? 'شركة محملة' : 'Equities Loaded'}
                </div>
              </div>

              {/* 4. FX Cross vs Selected Currency */}
              <div className="p-3 sm:p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] min-w-0 overflow-hidden">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-semibold uppercase tracking-wider truncate">
                    {language === 'ar' ? 'سعر الصرف' : 'FX Cross'}
                  </span>
                  <span className="text-[10px] font-mono text-amber-500 shrink-0">{m.currencyCode} → {currency}</span>
                </div>
                <div className="text-lg font-mono font-bold mt-1 tracking-tight tabular-nums truncate">
                  {currency === m.currencyCode
                    ? `1 USD = ${convertBetweenCurrencies(1, 'USD', currency, usdEgp).toFixed(currency === 'JPY' ? 1 : 3)} ${currency}`
                    : `1 ${m.currencyCode} = ${convertBetweenCurrencies(1, m.currencyCode, currency, usdEgp).toFixed(currency === 'JPY' || currency === 'EGP' ? 2 : 3)} ${currency}`}
                </div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums truncate">
                  {`USD/EGP: ${usdEgp.toFixed(2)}`}
                </div>
              </div>

              {/* 5. Policy Benchmark Rate */}
              <div className="p-3 sm:p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] min-w-0 overflow-hidden">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-semibold uppercase tracking-wider truncate">{pol.label}</span>
                  <span className="text-[10px] font-mono text-purple-500 shrink-0">
                    {language === 'ar' ? 'المركزي' : 'Central Bank'}
                  </span>
                </div>
                <div className="text-lg font-mono font-bold mt-1 tracking-tight truncate tabular-nums">
                  {pol.rate}
                </div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">
                  {language === 'ar' ? 'السياسة النقدية' : 'Monetary Policy'}
                </div>
              </div>

              {/* 6. Market Breadth */}
              <div className="p-3 sm:p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] min-w-0 overflow-hidden">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-semibold uppercase tracking-wider truncate">
                    {language === 'ar' ? 'اتساع السوق' : 'Breadth'}
                  </span>
                  <span className="text-[10px] font-mono text-emerald-500 shrink-0">
                    {language === 'ar' ? 'صاعد / هابط' : 'Adv / Dec'}
                  </span>
                </div>
                <div className="text-lg font-mono font-bold mt-1 tracking-tight text-emerald-500 tabular-nums truncate">
                  {adv} <span className="text-slate-400 font-sans">/</span> <span className="text-rose-500">{dec}</span>
                </div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">
                  {adv + dec > 0 ? Math.round((adv / (adv + dec)) * 100) : 50}% {language === 'ar' ? 'نسبة الصعود' : 'Positive Ratio'}
                </div>
              </div>
            </div>
          );
        })()
      )}

      {/* Daily Market Conclusion & Executive Summary */}
      {conclusion && (
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/80 pb-2.5">
            <div className="flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-sky-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {language === 'ar'
                  ? 'الخلاصة اليومية للسوق وتقرير الجلسة'
                  : 'Daily EGX Market Conclusion & Summary'}
              </h2>
              <span className="text-[11px] font-mono font-semibold text-sky-600 dark:text-sky-400 whitespace-nowrap">
                · {conclusion.date}
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-mono">
              <span
                className={
                  conclusion.regime === 'RISK_ON_RALLY'
                    ? 'text-emerald-500 font-semibold'
                    : conclusion.regime === 'BROAD_PULLBACK'
                      ? 'text-rose-500 font-semibold'
                      : 'text-amber-500 font-semibold'
                }
              >
                {language === 'ar' ? conclusion.regimeLabelAr : conclusion.regimeLabelEn}
              </span>
              <button
                type="button"
                onClick={() => navigate('/reports')}
                className="text-sky-600 dark:text-sky-400 hover:underline font-sans font-medium"
              >
                {language === 'ar' ? 'تقرير الجلسة الكامل' : 'Full Session Reports →'}
              </button>
            </div>
          </div>

          <p className="text-xs font-medium text-slate-800 dark:text-slate-200 leading-relaxed">
            {language === 'ar' ? conclusion.headlineAr : conclusion.headlineEn}
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300">
            {(language === 'ar' ? conclusion.conclusionPointsAr : conclusion.conclusionPointsEn).map(
              (pt, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0c1322] flex items-start gap-2"
                >
                  <span className="font-mono text-[11px] font-bold text-sky-500">0{idx + 1}</span>
                  <span>{pt}</span>
                </div>
              ),
            )}
          </div>
        </div>
      )}

      {/* EGX0 Egypt Closing Digest & Multi-Index Horizon Ribbon */}
      {overview.egx0Feed && (
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/80 pb-2.5">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                {language === 'ar' ? 'ملخص إغلاق البورصة المصرية' : 'EGX0 EOD Intelligence'}
              </span>
              <span className="text-slate-400">·</span>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {language === 'ar'
                  ? `النشرة اليومية (${overview.egx0Feed.lastUpdated})`
                  : `Daily Closing Brief (${overview.egx0Feed.lastUpdated})`}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
              <span>
                {language === 'ar' ? 'التداول:' : 'Turnover:'}{' '}
                <strong>{formatRegionalCompact(overview.totalTurnoverEGP, 'EGP', currency, usdEgp)}</strong>
              </span>
              <span>·</span>
              <span>{language === 'ar' ? `${overview.advancers} صاعد / ${overview.decliners} هابط` : overview.egx0Feed.breadth.turnoverVsAverageText}</span>
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {language === 'ar'
              ? `أنهى المؤشر الرئيسي تعاملاته بمشاركة ${overview.egx0Feed.breadth.tradedStocks} سهماً متداولاً (${overview.egx0Feed.breadth.advancers} سهماً صاعداً مقابل ${overview.egx0Feed.breadth.decliners} سهماً هابطاً)، بقيمة تداول ${formatRegionalCompact(overview.totalTurnoverEGP, 'EGP', currency, usdEgp)}، مع بقاء ${overview.egx0Feed.breadth.pctAbove50d}% من الأسهم فوق متوسط 50 يوماً.`
              : overview.egx0Feed.dailySummaryText}
          </p>

          {/* 4 Index Multi-Horizon Performance Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {overview.egx0Feed.indices.map((idx) => (
              <div
                key={idx.name}
                className="p-3 rounded-md border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0c1322] space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                    {idx.name}
                  </span>
                  <span
                    className={`font-mono text-xs font-semibold ${
                      idx.dayPct >= 0 ? 'text-emerald-500' : 'text-rose-500'
                    }`}
                  >
                    {idx.dayPct >= 0 ? '+' : ''}{idx.dayPct}%
                  </span>
                </div>
                <div className="text-sm font-mono font-bold text-slate-800 dark:text-slate-200">
                  {idx.close.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200/60 dark:border-slate-800">
                  <span>{language === 'ar' ? '5 أيام:' : '5D:'} <strong className={idx.fiveDaysPct >= 0 ? 'text-emerald-500' : 'text-rose-500'}>{idx.fiveDaysPct >= 0 ? '+' : ''}{idx.fiveDaysPct}%</strong></span>
                  <span>{language === 'ar' ? 'منذ العام:' : 'YTD:'} <strong className={idx.ytdPct >= 0 ? 'text-emerald-500' : 'text-rose-500'}>{idx.ytdPct >= 0 ? '+' : ''}{idx.ytdPct}%</strong></span>
                </div>
              </div>
            ))}
          </div>

          {/* Market Breadth & Technical Participation Gauge */}
          <div className="p-3 rounded-md bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200/60 dark:border-slate-800 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {language === 'ar'
                  ? `توزيع اتساع السوق (${overview.egx0Feed.breadth.tradedStocks} سهماً متداولاً)`
                  : `Market Breadth Distribution (${overview.egx0Feed.breadth.tradedStocks} Traded)`}
              </span>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
                <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                  {overview.egx0Feed.breadth.advancers} {language === 'ar' ? 'صاعد' : 'Advancers'} ({Math.round((overview.egx0Feed.breadth.advancers / overview.egx0Feed.breadth.tradedStocks) * 100)}%)
                </span>
                <span className="text-slate-400">·</span>
                <span className="text-rose-600 dark:text-rose-400 font-bold">
                  {overview.egx0Feed.breadth.decliners} {language === 'ar' ? 'هابط' : 'Decliners'} ({Math.round((overview.egx0Feed.breadth.decliners / overview.egx0Feed.breadth.tradedStocks) * 100)}%)
                </span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-500 font-medium">
                  {overview.egx0Feed.breadth.unchanged} {language === 'ar' ? 'دون تغيير' : 'Unchanged'}
                </span>
              </div>
            </div>

            {/* Stacked Breadth Bar */}
            <div className="w-full h-2 rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-700">
              <div
                className="bg-emerald-500 h-full transition-all"
                style={{ width: `${(overview.egx0Feed.breadth.advancers / overview.egx0Feed.breadth.tradedStocks) * 100}%` }}
                title="Advancers"
              />
              <div
                className="bg-slate-400 h-full transition-all"
                style={{ width: `${(overview.egx0Feed.breadth.unchanged / overview.egx0Feed.breadth.tradedStocks) * 100}%` }}
                title="Unchanged"
              />
              <div
                className="bg-rose-500 h-full transition-all"
                style={{ width: `${(overview.egx0Feed.breadth.decliners / overview.egx0Feed.breadth.tradedStocks) * 100}%` }}
                title="Decliners"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-1">
              <div className="flex items-center gap-4">
                <span>{language === 'ar' ? 'فوق متوسط 50 يوماً:' : 'Above 50-Day SMA:'} <strong className="text-slate-800 dark:text-slate-200">{overview.egx0Feed.breadth.pctAbove50d}%</strong></span>
                <span>{language === 'ar' ? 'فوق متوسط 200 يوم:' : 'Above 200-Day SMA:'} <strong className="text-slate-800 dark:text-slate-200">{overview.egx0Feed.breadth.pctAbove200d}%</strong></span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/recommendations')}
                  className="text-sky-600 dark:text-sky-400 hover:underline font-sans font-medium"
                >
                  {language === 'ar' ? 'عرض تقييمات المحللين والأهداف ←' : 'View Scored Analyst Calls →'}
                </button>
              </div>
            </div>
          </div>

          {overview.egx0Feed.stocksToWatch && overview.egx0Feed.stocksToWatch.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
              {overview.egx0Feed.stocksToWatch.slice(0, 2).map((w, idx) => (
                <div
                  key={`${w.publishedAt}-${idx}`}
                  className="p-2.5 rounded border border-slate-200/70 dark:border-slate-800 bg-slate-50/40 dark:bg-[#0c1322] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-amber-500">
                    <span className="uppercase font-semibold">EGX0 Watch Signal</span>
                    <span className="text-slate-400">{w.publishedAt}</span>
                  </div>
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-200 line-clamp-2">
                    {w.title}
                  </p>
                  {w.symbols && w.symbols.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {w.symbols.slice(0, 5).map((sym) => (
                        <button
                          key={sym}
                          type="button"
                          onClick={() => {
                            setSelectedSymbol(sym);
                            navigate('/stocks');
                          }}
                          className="px-1.5 py-0.5 text-[10px] font-mono rounded bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-300 border border-sky-200/60 dark:border-sky-500/30 hover:border-sky-500"
                        >
                          {sym}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* KPI Ribbon */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {regionProfile.mainIndexName} ({overview.asOfDate})
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-mono font-semibold tabular-nums">
              {activeIndexClose.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </span>
            <span
              className={`text-sm font-mono font-medium tabular-nums ${
                activeIndexChangePct >= 0 ? 'text-emerald-500' : 'text-rose-500'
              }`}
            >
              {formatSignedPct(activeIndexChangePct)}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {language === 'ar' ? 'حجم التداول واتساع السوق' : 'Market Turnover & Breadth'}
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-mono font-semibold tabular-nums">
              {marketRegion === 'EGX'
                ? `${formatCompactNumber(overview.totalTurnoverEGP, currency, usdEgp)} ${currency}`
                : formatRegionalCompact(
                    stocks.reduce((sum, st) => sum + (st.dollarVolume ?? 0), 0),
                    regionProfile.currencyCode,
                    currency,
                    usdEgp,
                  )}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              <span className="text-emerald-500">{overview.advancers}↑</span> /{' '}
              <span className="text-rose-500">{overview.decliners}↓</span>
            </span>
          </div>
        </div>

        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {marketRegion === 'EGX'
              ? language === 'ar' ? 'الدولار مقابل الجنيه (فوري)' : 'USD / EGP Spot (Live FX)'
              : language === 'ar'
                ? `حالة البورصة (${activeSched.tradingDaysLabel})`
                : `Exchange Status & Hours (${activeSched.tradingDaysLabel})`}
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-mono font-semibold tabular-nums">
              {marketRegion === 'EGX'
                ? `${usdEgp.toFixed(2)} ${language === 'ar' ? 'ج.م' : 'EGP'}`
                : language === 'ar' ? activeSched.statusLabelAr : activeSched.statusLabelEn}
            </span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {marketRegion === 'EGX'
                ? language === 'ar' ? `فائدة الإيداع ${cbeDep}%` : `CBE Deposit ${cbeDep}%`
                : activeSched.tradingHoursLabel}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {language === 'ar' ? 'الأسهم المدرجة بالبورصة' : 'Exchanges & Equities'} ({(COUNTRY_EXCHANGES[marketRegion] ?? []).map((e) => e.id).join(' · ')})
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-mono font-semibold tabular-nums">
              {stocks.length.toLocaleString()}{' '}
              <span className="text-xs text-slate-400 font-normal">
                ({regionSnapshot?.totalListedCount && regionSnapshot.totalListedCount > stocks.length
                  ? `${regionSnapshot.totalListedCount.toLocaleString()}+ ${language === 'ar' ? 'شركة' : 'listed'}`
                  : `${overview.events.length} ${language === 'ar' ? 'إشارة' : 'signals'}`})
              </span>
            </span>
            <button
              type="button"
              onClick={() => navigate('/stocks')}
              className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
            >
              {language === 'ar' ? 'كل الأسهم ←' : 'All Stocks →'}
            </button>
          </div>
        </div>
      </div>

      {/* Market Nature & Working Rules Quick Brief */}
      {(() => {
        const nature = MARKET_NATURE_PROFILES[marketRegion];
        if (!nature) return null;
        return (
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <BookOpen className="w-4 h-4 text-sky-500 shrink-0" />
                <span className="font-semibold text-slate-900 dark:text-white">
                  {language === 'ar'
                    ? `طبيعة عمل ${regionProfile.countryNameAr} وقواعد التداول`
                    : `${regionProfile.flag} How ${regionProfile.countryName} Works — Microstructure & Market Nature`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigate('/markets')}
                className="text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline"
              >
                {language === 'ar' ? 'دليل البورصات والمقارنة العالمية ←' : 'Full Market Mechanics & 9-Market Matrix →'}
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {language === 'ar' ? nature.overviewAr : nature.overviewEn}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
              <div className="p-2 rounded border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A]">
                <span className="text-[10px] uppercase text-slate-400 block">
                  {language === 'ar' ? 'دورة التسوية' : 'Settlement Cycle'}
                </span>
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                  {nature.settlementCycle}
                </span>
              </div>
              <div className="p-2 rounded border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A]">
                <span className="text-[10px] uppercase text-slate-400 block">
                  {language === 'ar' ? 'الحدود السعرية اليومية' : 'Daily Price Band'}
                </span>
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                  {language === 'ar' ? nature.priceLimitRuleAr : nature.priceLimitRuleEn}
                </span>
              </div>
              <div className="p-2 rounded border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A]">
                <span className="text-[10px] uppercase text-slate-400 block">
                  {language === 'ar' ? 'وحدة التداول والعملة' : 'Lot Unit & Tick Scale'}
                </span>
                <span className="text-slate-700 dark:text-slate-300 line-clamp-2">
                  {language === 'ar' ? nature.lotAndTickAr : nature.lotAndTickEn}
                </span>
              </div>
              <div className="p-2 rounded border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A]">
                <span className="text-[10px] uppercase text-slate-400 block">
                  {language === 'ar' ? 'منهجية المؤشر والعملة' : 'FX & Benchmark Rules'}
                </span>
                <span className="text-slate-700 dark:text-slate-300 line-clamp-2">
                  {language === 'ar' ? nature.benchmarkMethodologyAr : nature.benchmarkMethodologyEn}
                </span>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Primary Price Chart & Sector Rotation */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <ChartFrame
          className="xl:col-span-2"
          title={
            <span className="inline-flex items-center gap-2">
              <CompanyLogo
                code={indexSymbol.replace(/\.(EGX|INDX|FOREX|US|SR|DFM|ADX|SS|SZ|HK|NS|BO|ND|T|NAG|FSE|SAP|L)$/, '')}
                symbol={indexSymbol}
                name={activeHeroStock?.name ?? regionProfile.mainIndexName}
                logoid={activeHeroStock?.logoid}
                size="xs"
              />
              <span>
                {language === 'ar' ? `المسار اليومي — ${indexSymbol}` : `${indexSymbol} Daily Trajectory`}
              </span>
            </span>
          }
          subtitle={
            language === 'ar'
              ? `سلسلة أسعار تاريخية ومباشرة (${regionProfile.exchangeName})`
              : `Verified historical & live OHLCV candlestick series (${regionProfile.exchangeName})`
          }
          actions={
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <StockSearchBar
                mode="selector"
                value={indexSymbol}
                onSelect={setIndexSymbol}
                includeBenchmarks={true}
                className="w-56"
              />
              {Array.from(
                new Set(
                  [
                    regionProfile.mainIndexSymbol,
                    marketRegion === 'US' ? 'NDX.INDX' : null,
                    marketRegion === 'US' ? 'IXIC.INDX' : null,
                    marketRegion === 'JP' ? 'TOPIX.INDX' : null,
                    stocks[0]?.symbol ?? regionProfile.stocks[0]?.symbol,
                    stocks[1]?.symbol ?? regionProfile.stocks[1]?.symbol,
                  ].filter((x): x is string => Boolean(x)),
                ),
              )
                .slice(0, 4)
                .map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => setIndexSymbol(sym)}
                    className={`px-2 py-1 rounded border text-xs font-mono ${
                      indexSymbol === sym
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {sym.replace(/\.(EGX|INDX)$/, '')}
                  </button>
                ))}
              <button
                type="button"
                onClick={() => {
                  setChartSymbol(indexSymbol);
                  navigate('/technical');
                }}
                className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-sky-600 dark:text-sky-400"
              >
                {language === 'ar' ? 'المؤشرات الفنية' : 'Full Indicators'}
              </button>
            </div>
          }
          footer={{
            dataSource: `${liveMergedHeroBars[liveMergedHeroBars.length - 1]?.source ?? barSource} (${indexSymbol})`,
            lastUpdated: liveMergedHeroBars[liveMergedHeroBars.length - 1]?.date ?? overview.asOfDate,
            timeframe: '1D (Trailing 365 Bars)',
            currency: indexSymbol.includes('INDX') ? 'PTS' : regionProfile.currencyCode,
            units: indexSymbol.includes('INDX') ? 'Index Points' : 'Price / Share',
            dataStatus: 'VERIFIED',
          }}
        >
          <LightweightPriceChart
            bars={liveMergedHeroBars}
            chartStyle="CANDLESTICK"
            height={340}
          />
        </ChartFrame>

        <ChartFrame
          title={language === 'ar' ? 'أداء القطاعات اليومي' : 'Sector 1D Weighted Performance'}
          subtitle={
            language === 'ar'
              ? `أبرز ${(overview.sectors ?? []).slice(0, 10).length} قطاعات في ${regionProfile.countryNameAr} حسب السيولة`
              : `Top ${(overview.sectors ?? []).slice(0, 10).length} ${regionProfile.countryName} sectors sorted by turnover`
          }
          footer={{
            dataSource: `${marketRegion}_Sectors_Live`,
            lastUpdated: overview.asOfDate,
            timeframe: '1D',
            currency: 'PCT',
            units: '% Change',
            dataStatus: 'VERIFIED',
          }}
        >
          <EChartBox option={sectorChartOpt} height={340} />
        </ChartFrame>
      </div>

      {/* Leaders / Losers / Most Active Grids */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold">
              {language === 'ar' ? 'الأكثر تحركاً (صعوداً وهبوطاً)' : 'Top Daily Movers (Gainers & Losers)'}
            </h3>
            <span className="text-[11px] font-mono text-slate-400">
              {regionProfile.flag} {overview.asOfDate}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="text-start px-3 py-2 font-medium">{language === 'ar' ? 'الرمز' : 'Symbol'}</th>
                  <th className="text-start px-3 py-2 font-medium">{language === 'ar' ? 'القطاع' : 'Sector'}</th>
                  <th className="text-end px-3 py-2 font-medium">{language === 'ar' ? `الإغلاق (${currency})` : `Close (${currency})`}</th>
                  <th className="text-end px-3 py-2 font-medium">{language === 'ar' ? 'اليوم %' : '1D %'}</th>
                  <th className="text-end px-3 py-2 font-medium">{language === 'ar' ? 'الحجم النسبي' : 'Rel Vol'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {Array.from(
                  new Map(
                    [...overview.topGainers.slice(0, 4), ...overview.topLosers.slice(0, 4)].map(
                      (s) => [s.symbol, s],
                    ),
                  ).values(),
                )
                  .slice(0, 8)
                  .map((s) => (
                    <tr
                      key={s.symbol}
                      onClick={() => openStock(s)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                    >
                      <td className="px-3 py-2 font-mono font-semibold text-sky-600 dark:text-sky-400">
                        <div className="flex items-center gap-2">
                          <CompanyLogo code={s.code} symbol={s.symbol} logoid={s.logoid} size="xs" />
                          <span>{s.symbol}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300 truncate max-w-[160px]">
                        {language === 'ar' ? translateSectorAr(s.sector) : s.sector}
                      </td>
                      <td className="px-3 py-2 text-end font-mono tabular-nums">
                        {formatRegionalPrice(s.close, s.currency, currency, usdEgp)}
                      </td>
                      <td
                        className={`px-3 py-2 text-end font-mono tabular-nums font-medium ${
                          s.changePercent >= 0 ? 'text-emerald-500' : 'text-rose-500'
                        }`}
                      >
                        {formatSignedPct(s.changePercent)}
                      </td>
                      <td className="px-3 py-2 text-end font-mono tabular-nums">
                        {s.relVolume ? `${s.relVolume.toFixed(2)}x` : '—'}
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-semibold">
              {language === 'ar'
                ? 'الأسهم الأكثر تداولاً بالسيولة'
                : viewMode === 'research'
                  ? 'Highest Turnover & Statistical Anomalies'
                  : 'Most Active by Turnover'}
            </h3>
            <span className="text-[11px] font-mono text-slate-400">
              {language === 'ar' ? `سيولة ${regionProfile.countryNameAr}` : `${regionProfile.countryName} Liquidity`}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="text-start px-3 py-2 font-medium">{language === 'ar' ? 'الرمز' : 'Symbol'}</th>
                  <th className="text-end px-3 py-2 font-medium">{language === 'ar' ? `الإغلاق (${currency})` : `Close (${currency})`}</th>
                  <th className="text-end px-3 py-2 font-medium">{language === 'ar' ? `السيولة (${currency})` : 'Turnover'}</th>
                  <th className="text-end px-3 py-2 font-medium">{language === 'ar' ? '5 أيام %' : '5D %'}</th>
                  <th className="text-end px-3 py-2 font-medium">{language === 'ar' ? 'الحجم النسبي' : 'Rel Vol'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {overview.mostActiveTurnover.slice(0, 8).map((s) => (
                  <tr
                    key={s.symbol}
                    onClick={() => openStock(s)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <td className="px-3 py-2 font-mono font-semibold text-sky-600 dark:text-sky-400">
                      <div className="flex items-center gap-2">
                        <CompanyLogo code={s.code} symbol={s.symbol} logoid={s.logoid} size="xs" />
                        <span>{s.symbol}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums">
                      {formatRegionalPrice(s.close, s.currency, currency, usdEgp)}
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums">
                      {formatRegionalCompact(s.dollarVolume, s.currency, currency, usdEgp)}
                    </td>
                    <td
                      className={`px-3 py-2 text-end font-mono tabular-nums ${
                        s.change5dPercent >= 0 ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    >
                      {formatSignedPct(s.change5dPercent)}
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums">
                      {s.relVolume ? `${s.relVolume.toFixed(2)}x` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Live Regional News Wire (Every Market) */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Newspaper className="w-4 h-4 text-sky-500" />
            <h3 className="text-sm font-semibold">
              {language === 'ar'
                ? `${regionProfile.flag} أخبار ${regionProfile.countryNameAr} المباشرة`
                : `${regionProfile.flag} ${regionProfile.countryName} Live Market News Wire`}
            </h3>
            {newsSources.length > 0 && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400">
                {newsSources.slice(0, 3).join(' · ')}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => navigate('/news')}
            className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
          >
            {language === 'ar' ? `كامل أخبار ${regionProfile.countryNameAr} ←` : `Full ${marketRegion} News Feed →`}
          </button>
        </div>
        {newsLoading && news.length === 0 ? (
          <div className="p-4 text-xs text-slate-500 font-mono">
            {language === 'ar'
              ? `جاري تحميل أخبار ${regionProfile.countryNameAr} المباشرة...`
              : `Loading live ${regionProfile.countryName} headlines...`}
          </div>
        ) : news.length === 0 ? (
          <div className="p-4 text-xs text-slate-500">
            {language === 'ar'
              ? `لا توجد أخبار حالية لهذا السوق (${regionProfile.countryNameAr}).`
              : `No live headlines currently returned for ${regionProfile.countryName}.`}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-100 dark:divide-slate-800/80">
            {news.slice(0, 6).map((art) => (
              <a
                key={art.id}
                href={art.url}
                target="_blank"
                rel="noopener noreferrer"
                className="p-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 flex flex-col justify-between gap-2 transition-colors border-b border-slate-100 dark:border-slate-800/60"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span className="text-sky-600 dark:text-sky-400 truncate">{art.dataSource}</span>
                    <span
                      className={
                        art.sentimentLabel === 'POSITIVE'
                          ? 'text-emerald-500 font-semibold shrink-0'
                          : art.sentimentLabel === 'NEGATIVE'
                            ? 'text-rose-500 font-semibold shrink-0'
                            : 'text-slate-400 shrink-0'
                      }
                    >
                      {art.sentimentLabel}
                    </span>
                  </div>
                  <div className="text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug flex items-start gap-1">
                    <span className="flex-1">{art.title}</span>
                    <ExternalLink className="w-3 h-3 shrink-0 mt-0.5 opacity-50" />
                  </div>
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span>{art.publishedAt}</span>
                  <span>{art.relatedSector}</span>
                </div>
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
