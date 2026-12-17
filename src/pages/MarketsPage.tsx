import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, CalendarDays, Clock, FileText, Globe2, Layers, RefreshCw, Scale, Shield } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import {
  formatCompactNumber,
  formatPrice,
  formatRegionalCompact,
  formatRegionalPrice,
  formatSignedPct,
} from '../utils/formatters.ts';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';
import { GLOBAL_MARKET_COMPARISON_MATRIX, MARKET_NATURE_PROFILES } from '../data/marketNatureData.ts';
import { COUNTRY_EXCHANGES, computeMarketSchedule, getAllMarketSchedules } from '../engines/marketCalendar.ts';
import { apiFetchJson } from '../utils/apiClient.ts';
import type {
  DailySessionReportPayload,
  LiveSessionPayload,
  MarketPhaseCode,
  MarketRegion,
  NormalizedBar,
} from '../shared/types.ts';

function statusBadgeClasses(phase: MarketPhaseCode): string {
  switch (phase) {
    case 'OPEN':
    case 'CLOSING_AUCTION':
      return 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30';
    case 'PRE_OPEN':
      return 'bg-sky-500/15 text-sky-400 border-sky-500/30';
    case 'LUNCH_BREAK':
      return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
    case 'HOLIDAY':
      return 'bg-purple-500/15 text-purple-400 border-purple-500/30';
    default:
      return 'bg-rose-500/15 text-rose-400 border-rose-500/30';
  }
}

export const MarketsPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    stocks,
    overview,
    regionSnapshot,
    liveTicks,
    currency,
    language,
    marketRegion,
    setMarketRegion,
    setSelectedSymbol,
  } = useAppStore();

  const [nowDate, setNowDate] = useState<Date>(() => new Date());
  const [seriesA, setSeriesA] = useState<NormalizedBar[]>([]);
  const [seriesB, setSeriesB] = useState<NormalizedBar[]>([]);
  const [seriesC, setSeriesC] = useState<NormalizedBar[]>([]);
  const [seriesLabels, setSeriesLabels] = useState<[string, string, string]>([
    'EGX30.INDX',
    'SHARIAH.INDX',
    'USD/EGP',
  ]);
  const [sessionData, setSessionData] = useState<LiveSessionPayload | null>(null);
  const [sessionReport, setSessionReport] = useState<DailySessionReportPayload | null>(null);
  const [loadingSession, setLoadingSession] = useState(false);

  // Live 1-second clock for all 6 global exchanges & countdown timers
  useEffect(() => {
    const timer = setInterval(() => setNowDate(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const regionProfile = INTERNATIONAL_MARKETS[marketRegion] ?? INTERNATIONAL_MARKETS.EGX;
  const activeSchedule = useMemo(
    () => computeMarketSchedule(marketRegion, nowDate),
    [marketRegion, nowDate],
  );
  const allSchedules = useMemo(() => getAllMarketSchedules(nowDate), [nowDate]);

  const marketStocks = useMemo(() => {
    const raw =
      marketRegion !== 'EGX' && regionSnapshot && regionSnapshot.region === marketRegion
        ? regionSnapshot.stocks
        : stocks.length > 0
          ? stocks
          : regionProfile.stocks;
    const isMarketOpen =
      liveTicks?.marketOpenMap?.[marketRegion] !== undefined
        ? liveTicks.marketOpenMap[marketRegion]
        : activeSchedule.isOpen;
    if (!isMarketOpen || !liveTicks?.equities) return raw;
    return raw.map((s) => {
      const tick = liveTicks.equities[s.symbol];
      if (!tick) return s;
      return {
        ...s,
        close: tick.close,
        changePercent: tick.changePercent,
        volume: tick.volume,
      };
    });
  }, [marketRegion, regionSnapshot, stocks, regionProfile.stocks, liveTicks, activeSchedule.isOpen]);

  const loadSession = async () => {
    setLoadingSession(true);
    try {
      if (marketRegion === 'EGX') {
        const [sessData, repData] = await Promise.all([
          apiFetchJson<LiveSessionPayload>('/api/market/live-session?limit=40'),
          apiFetchJson<DailySessionReportPayload>('/api/market/session-report'),
        ]);
        setSessionData(sessData);
        setSessionReport(repData);
      } else {
        await useAppStore.getState().setMarketRegion(marketRegion);
      }
    } catch {
      // ignore transient network failure
    } finally {
      setLoadingSession(false);
    }
  };

  useEffect(() => {
    let active = true;
    const top1 = regionProfile.stocks[0]?.symbol ?? 'AAPL.US';
    const top2 = regionProfile.stocks[1]?.symbol ?? 'MSFT.US';

    if (marketRegion === 'EGX') {
      void loadSession();
      setSeriesLabels(['EGX30.INDX', 'SHARIAH.INDX', 'USD/EGP']);
      Promise.all([
        apiFetchJson<{ bars?: NormalizedBar[] }>('/api/market/bars?symbol=EGX30.INDX&timeframe=1m&limit=24'),
        apiFetchJson<{ bars?: NormalizedBar[] }>('/api/market/bars?symbol=SHARIAH.INDX&timeframe=1m&limit=24'),
        apiFetchJson<{ bars?: NormalizedBar[] }>('/api/market/bars?symbol=USDEGP.FOREX&timeframe=1m&limit=24'),
      ])
        .then(([a, b, c]) => {
          if (!active) return;
          setSeriesA(a.bars ?? []);
          setSeriesB(b.bars ?? []);
          setSeriesC(c.bars ?? []);
        })
        .catch(() => {});
    } else {
      setSeriesLabels([regionProfile.mainIndexSymbol, top1, top2]);
      Promise.all([
        apiFetchJson<{ bars?: NormalizedBar[] }>(
          `/api/market/bars?symbol=${encodeURIComponent(regionProfile.mainIndexSymbol)}&timeframe=1d&limit=90`,
        ),
        apiFetchJson<{ bars?: NormalizedBar[] }>(
          `/api/market/bars?symbol=${encodeURIComponent(top1)}&timeframe=1d&limit=90`,
        ),
        apiFetchJson<{ bars?: NormalizedBar[] }>(
          `/api/market/bars?symbol=${encodeURIComponent(top2)}&timeframe=1d&limit=90`,
        ),
      ])
        .then(([a, b, c]) => {
          if (!active) return;
          setSeriesA(a.bars ?? []);
          setSeriesB(b.bars ?? []);
          setSeriesC(c.bars ?? []);
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marketRegion]);

  const normalizedChartOpt = useMemo(() => {
    const sliceLen = marketRegion === 'EGX' ? 7 : 10;
    const anchor = seriesA.length > 0 ? seriesA : seriesB.length > 0 ? seriesB : seriesC;
    const commonDates = anchor.map((b) => b.date.slice(0, sliceLen));
    const baseRebase = (series: NormalizedBar[]) => {
      const map = new Map(series.map((b) => [b.date.slice(0, sliceLen), b.close]));
      const vals = commonDates.map((d) => map.get(d) ?? null);
      const firstValid = vals.find((v) => v !== null && v > 0) ?? 1;
      return vals.map((v) => (v !== null ? Number(((v / firstValid) * 100).toFixed(2)) : null));
    };

    return {
      tooltip: { trigger: 'axis' as const },
      legend: { top: 0, textStyle: { color: '#94A3B8' } },
      grid: { left: 48, right: 20, top: 36, bottom: 28 },
      xAxis: { type: 'category' as const, data: commonDates },
      yAxis: { type: 'value' as const, scale: true, name: 'Base 100' },
      series: [
        {
          name: seriesLabels[0],
          type: 'line' as const,
          smooth: true,
          showSymbol: false,
          data: baseRebase(seriesA),
          itemStyle: { color: '#0EA5E9' },
        },
        {
          name: seriesLabels[1],
          type: 'line' as const,
          smooth: true,
          showSymbol: false,
          data: baseRebase(seriesB),
          itemStyle: { color: '#10B981' },
        },
        {
          name: seriesLabels[2],
          type: 'line' as const,
          smooth: true,
          showSymbol: false,
          data: baseRebase(seriesC),
          itemStyle: { color: '#F59E0B' },
        },
      ],
    };
  }, [marketRegion, seriesA, seriesB, seriesC, seriesLabels]);

  const breadthOpt = useMemo(() => {
    const buckets = [
      { label: '< -5%', count: 0 },
      { label: '-5%..-2%', count: 0 },
      { label: '-2%..0%', count: 0 },
      { label: '0%..+2%', count: 0 },
      { label: '+2%..+5%', count: 0 },
      { label: '> +5%', count: 0 },
    ];
    for (const s of marketStocks) {
      const c = s.changePercent;
      if (c < -5) buckets[0].count++;
      else if (c < -2) buckets[1].count++;
      else if (c < 0) buckets[2].count++;
      else if (c <= 2) buckets[3].count++;
      else if (c <= 5) buckets[4].count++;
      else buckets[5].count++;
    }
    return {
      tooltip: { trigger: 'axis' as const },
      grid: { left: 40, right: 16, top: 20, bottom: 28 },
      xAxis: { type: 'category' as const, data: buckets.map((b) => b.label) },
      yAxis: { type: 'value' as const },
      series: [
        {
          type: 'bar' as const,
          data: buckets.map((b, i) => ({
            value: b.count,
            itemStyle: { color: i < 3 ? '#EF4444' : '#10B981' },
          })),
        },
      ],
    };
  }, [marketStocks]);

  const universes = useMemo(() => {
    if (marketRegion !== 'EGX') {
      const groups = [
        { name: `${regionProfile.countryName} Full Universe`, list: marketStocks },
        { name: `${regionProfile.mainIndexName} Leaders`, list: marketStocks.slice(0, 10) },
        {
          name: 'High Liquidity Leaders',
          list: [...marketStocks].sort((a, b) => b.dollarVolume - a.dollarVolume).slice(0, 8),
        },
        {
          name: 'Top Momentum Movers',
          list: [...marketStocks]
            .sort((a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent))
            .slice(0, 8),
        },
      ];
      return groups.map((g) => {
        const turnover = g.list.reduce((a, s) => a + s.dollarVolume, 0);
        const avgChg =
          g.list.length > 0
            ? g.list.reduce((a, s) => a + s.changePercent, 0) / g.list.length
            : 0;
        const adv = g.list.filter((s) => s.changePercent > 0).length;
        const dec = g.list.filter((s) => s.changePercent < 0).length;
        const nativeCur = g.list[0]?.currency ?? regionProfile.currencyCode;
        return { name: g.name, count: g.list.length, turnover, avgChg, adv, dec, nativeCur };
      });
    }

    const groups = [
      { name: 'EGX Full Universe', list: marketStocks },
      { name: 'EGX30 Constituents', list: marketStocks.filter((s) => s.isEgx30) },
      { name: 'EGX33 Shariah', list: marketStocks.filter((s) => s.isShariah) },
      { name: 'EGX70 EWI', list: marketStocks.filter((s) => s.isEgx70) },
    ];
    return groups.map((g) => {
      const turnover = g.list.reduce((a, s) => a + s.dollarVolume, 0);
      const avgChg =
        g.list.length > 0
          ? g.list.reduce((a, s) => a + s.changePercent, 0) / g.list.length
          : 0;
      const adv = g.list.filter((s) => s.changePercent > 0).length;
      const dec = g.list.filter((s) => s.changePercent < 0).length;
      return {
        name: g.name,
        count: g.list.length,
        turnover,
        avgChg,
        adv,
        dec,
        nativeCur: 'EGP',
      };
    });
  }, [marketStocks, marketRegion, regionProfile]);

  const usdEgp = liveTicks?.fx?.usdEgp ?? overview?.usdEgpRate ?? 54.09;
  const activeIdxTick = liveTicks?.indices?.[regionProfile.mainIndexSymbol] ?? liveTicks?.indices?.[marketRegion];
  const egx30ChangePct =
    overview?.egx30Latest && overview?.egx30Prev && overview.egx30Prev.close > 0
      ? ((overview.egx30Latest.close - overview.egx30Prev.close) / overview.egx30Prev.close) * 100
      : 0;
  const liveIndexClose =
    activeIdxTick?.price ??
    (marketRegion === 'EGX'
      ? sessionData?.egx30Quote?.close ?? overview?.egx30Latest?.close ?? regionProfile.mainIndexClose
      : regionSnapshot?.mainIndexClose ?? regionProfile.mainIndexClose);
  const liveIndexPct =
    activeIdxTick?.changePct ??
    (marketRegion === 'EGX'
      ? sessionData?.egx30Quote?.changePercent ?? egx30ChangePct
      : regionSnapshot?.mainIndexChangePct ?? regionProfile.mainIndexChangePct);

  const calcIdxChg = (latest?: number | null, prev?: number | null): number | null =>
    latest && prev && prev > 0 ? Number((((latest - prev) / prev) * 100).toFixed(2)) : null;

  const egx70Close =
    liveTicks?.indices?.EGX70?.price ??
    sessionData?.egx70Quote?.close ??
    overview?.egx70Latest?.close ??
    15979.8;
  const egx70Pct =
    liveTicks?.indices?.EGX70?.changePct ??
    sessionData?.egx70Quote?.changePercent ??
    calcIdxChg(overview?.egx70Latest?.close, overview?.egx70Prev?.close) ??
    0;
  const egx100Close =
    liveTicks?.indices?.EGX100?.price ??
    sessionData?.egx100Quote?.close ??
    overview?.egx100Latest?.close ??
    21485.2;
  const egx100Pct =
    liveTicks?.indices?.EGX100?.changePct ??
    sessionData?.egx100Quote?.changePercent ??
    calcIdxChg(overview?.egx100Latest?.close, overview?.egx100Prev?.close) ??
    0;

  const conclusion = marketRegion === 'EGX' ? sessionReport?.conclusion : null;
  const dailyReports = marketRegion === 'EGX' ? sessionReport?.sessionReports ?? [] : [];

  return (
    <div className="space-y-6">
      {/* Global Market Region Switcher Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-sm">
        <div className="flex items-center gap-2.5">
          <Globe2 className="w-4 h-4 text-sky-500 animate-pulse" />
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              {language === 'ar' ? 'سوق التداول المباشر:' : 'Active Market Region:'}
            </span>
            <span className="ms-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {regionProfile.exchangeName}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'EGX', flag: '🇪🇬', label: 'Egypt EGX', labelAr: 'مصر EGX' },
              { id: 'US', flag: '🇺🇸', label: 'Wall St (NYSE/NASDAQ)', labelAr: 'وول ستريت (نيويورك وناسداك)' },
              { id: 'SA', flag: '🇸🇦', label: 'Saudi Tadawul', labelAr: 'السعودية تداول' },
              { id: 'UAE', flag: '🇦🇪', label: 'UAE DFM/ADX', labelAr: 'الإمارات دبي' },
              { id: 'CN', flag: '🇨🇳', label: 'China SSE/SZSE', labelAr: 'الصين شنغهاي' },
              { id: 'HK', flag: '🇭🇰', label: 'Hong Kong HKEX', labelAr: 'هونغ كونغ HKEX' },
              { id: 'JP', flag: '🇯🇵', label: 'Tokyo TSE', labelAr: 'طوكيو اليابان' },
              { id: 'IN', flag: '🇮🇳', label: 'India NSE/BSE', labelAr: 'الهند مومباي' },
              { id: 'UK', flag: '🇬🇧', label: 'London LSE', labelAr: 'لندن LSE' },
            ] as const
          ).map((reg) => {
            const isActive = marketRegion === reg.id;
            return (
              <button
                key={reg.id}
                type="button"
                onClick={() => void setMarketRegion(reg.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-sky-500 text-white font-semibold shadow-sm ring-2 ring-sky-400/30'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <span>{reg.flag}</span>
                <span>{language === 'ar' ? reg.labelAr : reg.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Market 1-Second Live Clock, Session Windows & Feed Card */}
      <div className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clock className="w-4 h-4 text-sky-500" />
            <div>
              <h2 className="text-sm font-semibold flex flex-wrap items-center gap-2">
                <span>
                  {language === 'ar'
                    ? `جدول جلسة ${regionProfile.countryNameAr} وساعات التداول (${regionProfile.exchangeName})`
                    : `${regionProfile.flag} ${regionProfile.exchangeName} — Live Session Clock & Calendar`}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${statusBadgeClasses(
                    activeSchedule.phase,
                  )}`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      activeSchedule.isOpen ? 'bg-emerald-500 animate-pulse' : 'bg-current'
                    }`}
                  />
                  {language === 'ar' ? activeSchedule.statusLabelAr : activeSchedule.statusLabelEn}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Trading Days: {activeSchedule.tradingDaysLabel} · Hours: {activeSchedule.tradingHoursLabel} (
                {activeSchedule.timezone})
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loadingSession}
            onClick={() => void loadSession()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingSession ? 'animate-spin' : ''}`} />
            Sync Live Feed
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A]">
            <div className="text-[10px] uppercase text-slate-400">
              {regionProfile.countryName} Local Time (1s Live)
            </div>
            <div className="mt-1 font-mono font-semibold text-sm tabular-nums">
              {activeSchedule.localDayName} · {activeSchedule.localTimeStr} {activeSchedule.timezoneShort}
            </div>
            <div className="mt-1 font-mono text-[11px] text-sky-600 dark:text-sky-400">
              {activeSchedule.localDateStr} · {activeSchedule.phase.replace(/_/g, ' ')}
            </div>
          </div>

          <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A]">
            <div className="text-[10px] uppercase text-slate-400">Next Exchange Event (Live)</div>
            <div className="mt-1 font-mono font-semibold text-sm">
              {activeSchedule.nextSessionDayName}, {activeSchedule.nextSessionDate}
            </div>
            <div className="mt-1 font-mono text-[11px] text-emerald-500 tabular-nums">
              {language === 'ar' ? activeSchedule.nextEventLabelAr : activeSchedule.nextEventLabelEn}
            </div>
          </div>

          <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A]">
            <div className="text-[10px] uppercase text-slate-400">
              {regionProfile.mainIndexName} ({activeSchedule.isOpen ? 'Live 1s' : 'Frozen Close'})
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="font-mono font-semibold text-sm tabular-nums">
                {liveIndexClose.toLocaleString('en-US', { maximumFractionDigits: 2 })}
              </span>
              <span
                className={`font-mono text-xs tabular-nums ${
                  liveIndexPct >= 0 ? 'text-emerald-500' : 'text-rose-500'
                }`}
              >
                {formatSignedPct(liveIndexPct)}
              </span>
            </div>
            {marketRegion === 'EGX' && (
              <div className="mt-1 flex items-center justify-between font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                <span>
                  EGX70: {egx70Close.toLocaleString('en-US', { maximumFractionDigits: 1 })}{' '}
                  <span className={egx70Pct >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
                    ({formatSignedPct(egx70Pct)})
                  </span>
                </span>
                <span>
                  EGX100: {egx100Close.toLocaleString('en-US', { maximumFractionDigits: 1 })}{' '}
                  <span className={egx100Pct >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
                    ({formatSignedPct(egx100Pct)})
                  </span>
                </span>
              </div>
            )}
            <div className="mt-1 font-mono text-[11px] text-slate-400">
              {marketStocks.length.toLocaleString()} loaded
              {regionSnapshot?.totalListedCount && regionSnapshot.totalListedCount > marketStocks.length
                ? ` / ${regionSnapshot.totalListedCount.toLocaleString()}+ listed`
                : ''}{' '}
              · {regionProfile.currencyCode}
            </div>
          </div>

          <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A]">
            <div className="text-[10px] uppercase text-slate-400">Exchange Calendar Schedule</div>
            <div className="mt-1 font-mono text-[11px] space-y-0.5">
              <div>Days: {activeSchedule.tradingDaysLabel}</div>
              <div>
                Hours: {activeSchedule.tradingHoursLabel}
                {activeSchedule.holidayName ? ` · Holiday: ${activeSchedule.holidayName}` : ''}
              </div>
            </div>
          </div>
        </div>

        {/* All Domestic & Connected Exchanges for Active Country */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {language === 'ar'
                ? `جميع البورصات المسجلة في ${regionProfile.countryNameAr}`
                : `All Listed Exchanges in ${regionProfile.countryName} (${(COUNTRY_EXCHANGES[marketRegion] ?? []).length})`}
            </div>
            <button
              type="button"
              onClick={() => navigate('/stocks')}
              className="text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline"
            >
              Open Full Stock Directory ({marketStocks.length.toLocaleString()} equities) →
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {(COUNTRY_EXCHANGES[marketRegion] ?? []).map((ex) => {
              const loadedCnt = marketStocks.filter((s) => s.exchange.toUpperCase() === ex.id).length;
              const exInfo = regionSnapshot?.exchanges?.find((e) => e.id === ex.id);
              const totalCnt = exInfo?.totalCount && exInfo.totalCount > loadedCnt ? exInfo.totalCount : loadedCnt;
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => navigate(`/stocks?exchange=${encodeURIComponent(ex.id)}`)}
                  className="text-start p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0c1322] hover:border-sky-500/60 transition-colors space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-sky-600 dark:text-sky-400">{ex.id}</span>
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {loadedCnt.toLocaleString()}
                      {totalCnt > loadedCnt ? ` / ${totalCnt.toLocaleString()}` : ''} equities
                    </span>
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-white truncate">
                    {language === 'ar' ? ex.nameAr : ex.name}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {ex.description}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Daily Work-Hours Session Timeline for Active Exchange */}
        {activeSchedule.windows.length > 0 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {language === 'ar'
                ? `مراحل جلسة التداول اليومية (${activeSchedule.timezoneShort})`
                : `Daily ${regionProfile.exchangeName} Work-Hours Timeline (${activeSchedule.timezoneShort})`}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
              {activeSchedule.windows.map((pw) => {
                const barPct =
                  pw.status === 'COMPLETED'
                    ? 100
                    : pw.status === 'ACTIVE'
                      ? Math.max(25, activeSchedule.sessionProgressPct || 50)
                      : 0;
                return (
                  <div
                    key={pw.id}
                    className={`p-3 rounded border ${
                      pw.status === 'ACTIVE'
                        ? 'border-emerald-500/70 bg-emerald-50/40 dark:bg-emerald-950/20'
                        : pw.status === 'COMPLETED'
                          ? 'border-sky-500/40 bg-slate-50/60 dark:bg-[#0F172A]'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-[#0c1322]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {language === 'ar' ? pw.labelAr : pw.labelEn}
                      </span>
                      <span
                        className={`font-mono text-[10px] font-bold ${
                          pw.status === 'ACTIVE'
                            ? 'text-emerald-500'
                            : pw.status === 'COMPLETED'
                              ? 'text-sky-500'
                              : 'text-slate-400'
                        }`}
                      >
                        {pw.status}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      {pw.startLocal} – {pw.endLocal} {activeSchedule.timezoneShort}
                    </div>
                    <div className="mt-2 h-1.5 w-full rounded bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          pw.status === 'ACTIVE'
                            ? 'bg-emerald-500'
                            : pw.status === 'COMPLETED'
                              ? 'bg-sky-500'
                              : 'bg-slate-400'
                        }`}
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* All 6 Global Exchanges Live Status Matrix & 2026-2027 Holiday Calendar */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <div className="flex items-center gap-2">
              <Globe2 className="w-4 h-4 text-sky-500" />
              <h3 className="text-sm font-semibold">
                Global Exchange Hours &amp; Live Open/Closed Matrix (1s Clock)
              </h3>
            </div>
            <span className="text-[11px] font-mono text-slate-400">Click any market to activate</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(['EGX', 'US', 'SA', 'UAE', 'CN', 'HK', 'JP', 'IN', 'UK'] as MarketRegion[]).map((regId) => {
              const prof = INTERNATIONAL_MARKETS[regId];
              const sc = allSchedules[regId];
              const tick = liveTicks?.indices?.[prof.mainIndexSymbol];
              const isSelected = marketRegion === regId;
              return (
                <button
                  key={regId}
                  type="button"
                  onClick={() => void setMarketRegion(regId)}
                  className={`text-start p-3 rounded-lg border transition-all space-y-1.5 ${
                    isSelected
                      ? 'border-sky-500 bg-sky-500/5 ring-1 ring-sky-500/30'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0F172A] hover:border-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      <span>{prof.flag}</span>
                      <span>{prof.countryName}</span>
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold ${statusBadgeClasses(
                        sc.phase,
                      )}`}
                    >
                      {sc.statusLabelEn}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {(COUNTRY_EXCHANGES[regId] ?? []).map((e) => e.id).join(' · ')}
                  </div>
                  <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {sc.localTimeStr} {sc.timezoneShort}
                    </span>
                    {tick && (
                      <span className={tick.changePct >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
                        {tick.price.toLocaleString('en-US', { maximumFractionDigits: 1 })} (
                        {formatSignedPct(tick.changePct)})
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">
                    {sc.tradingDaysLabel} · {sc.tradingHoursLabel}
                  </div>
                  <div className="text-[10px] font-mono text-sky-600 dark:text-sky-400 tabular-nums">
                    {sc.nextEventLabelEn}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Upcoming Official Holidays Calendar for Active Exchange */}
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg p-4 space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <CalendarDays className="w-4 h-4 text-sky-500" />
            <h3 className="text-sm font-semibold">
              {regionProfile.flag} {regionProfile.countryName} Trading Holidays (2026–2027)
            </h3>
          </div>
          <div className="space-y-2 max-h-[290px] overflow-y-auto text-xs">
            {activeSchedule.upcomingHolidays.length > 0 ? (
              activeSchedule.upcomingHolidays.map((h) => (
                <div
                  key={`${h.date}-${h.name}`}
                  className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0F172A] flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      {language === 'ar' ? h.nameAr : h.name}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {regionProfile.exchangeName} Closed
                    </div>
                  </div>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-purple-500/10 text-purple-400 shrink-0">
                    {h.date}
                  </span>
                </div>
              ))
            ) : (
              <div className="text-slate-500 text-xs">No remaining scheduled holidays listed.</div>
            )}
          </div>
        </div>
      </div>

      {/* Market Nature & Working Mechanics Knowledge Section */}
      {(() => {
        const nature = MARKET_NATURE_PROFILES[marketRegion];
        if (!nature) return null;
        return (
          <div
            id="market-nature"
            className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg p-4 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-sky-500" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {language === 'ar'
                      ? `طبيعة عمل ${regionProfile.countryNameAr} وآليات التداول (${regionProfile.exchangeName})`
                      : `${regionProfile.flag} How ${regionProfile.countryName} Works — Market Mechanics, Rules & Microstructure`}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {language === 'ar' ? nature.overviewAr : nature.overviewEn}
                  </p>
                </div>
              </div>
              <span className="font-mono text-[11px] px-2.5 py-1 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400 font-semibold">
                {nature.settlementCycle}
              </span>
            </div>

            {/* 6 Core Microstructure Pillars */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-sky-600 dark:text-sky-400">
                  <Scale className="w-3.5 h-3.5" />
                  <span>{language === 'ar' ? 'نظام التسوية والمقاصة' : 'Settlement & Clearing Cycle'}</span>
                </div>
                <div className="font-mono font-bold text-slate-900 dark:text-white">{nature.settlementCycle}</div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {language === 'ar' ? nature.settlementDetailAr : nature.settlementDetailEn}
                </p>
              </div>

              <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-amber-600 dark:text-amber-400">
                  <Shield className="w-3.5 h-3.5" />
                  <span>{language === 'ar' ? 'الحدود السعرية وكوابح التقلب' : 'Price Limits & Circuit Breakers'}</span>
                </div>
                <div className="font-mono font-bold text-slate-900 dark:text-white">
                  {language === 'ar' ? nature.priceLimitRuleAr : nature.priceLimitRuleEn}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {language === 'ar' ? nature.circuitBreakerAr : nature.circuitBreakerEn}
                </p>
              </div>

              <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] space-y-1">
                <div className="flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
                  <Layers className="w-3.5 h-3.5" />
                  <span>{language === 'ar' ? 'حجم اللوت ووحدة التغير السعري' : 'Board Lot & Tick Rules'}</span>
                </div>
                <p className="text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed pt-0.5">
                  {language === 'ar' ? nature.lotAndTickAr : nature.lotAndTickEn}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {language === 'ar' ? nature.sessionMechanicsAr : nature.sessionMechanicsEn}
                </p>
              </div>

              <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] space-y-1">
                <div className="font-semibold text-purple-600 dark:text-purple-400">
                  {language === 'ar' ? 'نظام العملة والمحركات الكلية' : 'FX Regime & Macro Drivers'}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {language === 'ar' ? nature.fxAndMacroAr : nature.fxAndMacroEn}
                </p>
              </div>

              <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] space-y-1">
                <div className="font-semibold text-rose-600 dark:text-rose-400">
                  {language === 'ar' ? 'تركيبة المستثمرين والهامش والبيع على المكشوف' : 'Investor Mix, Margin & Short Rules'}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {language === 'ar' ? nature.investorMixAr : nature.investorMixEn}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {language === 'ar' ? nature.shortSellingAndMarginAr : nature.shortSellingAndMarginEn}
                </p>
              </div>

              <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] space-y-1">
                <div className="font-semibold text-sky-600 dark:text-sky-400">
                  {language === 'ar' ? 'منهجية بناء المؤشر الرئيسي' : 'Benchmark Index Methodology'}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {language === 'ar' ? nature.benchmarkMethodologyAr : nature.benchmarkMethodologyEn}
                </p>
              </div>
            </div>

            {/* Exchange Micro-Breakdown (e.g. NASDAQ vs NYSE vs AMEX, TSE vs NAG vs FSE vs SAP) */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {language === 'ar'
                  ? `تفاصيل منصات وبورصات ${regionProfile.countryNameAr}`
                  : `${regionProfile.countryName} Venue Breakdown`}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                {nature.exchangesDetail.map((vd) => (
                  <button
                    key={vd.code}
                    type="button"
                    onClick={() => navigate(`/stocks?exchange=${encodeURIComponent(vd.code)}`)}
                    className="text-start p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0c1322] hover:border-sky-500/60 transition-colors space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-sky-600 dark:text-sky-400">{vd.code}</span>
                      <span className="text-[10px] font-mono text-slate-400">View Stocks →</span>
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {language === 'ar' ? vd.nameAr : vd.nameEn}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      {language === 'ar' ? vd.focusAr : vd.focusEn}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Global 9-Market Cross-Comparison Table */}
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <span>
                  {language === 'ar'
                    ? 'مقارنة شاملة لطبيعة عمل الـ 9 أسواق العالمية (اضغط على أي صف للتفعيل)'
                    : 'Global 9-Market Microstructure Comparison Matrix (Click Any Market Row to Switch)'}
                </span>
              </div>
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
                <table className="w-full text-[11px]">
                  <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="text-start px-3 py-2 font-medium">Market</th>
                      <th className="text-start px-3 py-2 font-medium">Settlement</th>
                      <th className="text-start px-3 py-2 font-medium">Daily Price Band</th>
                      <th className="text-start px-3 py-2 font-medium">Midday Break</th>
                      <th className="text-start px-3 py-2 font-medium">Trading Week</th>
                      <th className="text-start px-3 py-2 font-medium">Lot Size</th>
                      <th className="text-start px-3 py-2 font-medium">FX Regime</th>
                      <th className="text-start px-3 py-2 font-medium">Benchmark Weighting</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono">
                    {GLOBAL_MARKET_COMPARISON_MATRIX.map((row) => {
                      const prof = INTERNATIONAL_MARKETS[row.region];
                      const active = row.region === marketRegion;
                      return (
                        <tr
                          key={row.region}
                          onClick={() => void setMarketRegion(row.region)}
                          className={`cursor-pointer transition-colors ${
                            active
                              ? 'bg-sky-50/70 dark:bg-sky-500/15 font-semibold'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="px-3 py-2 whitespace-nowrap font-sans font-semibold text-slate-900 dark:text-white">
                            {prof.flag} {prof.countryName} ({row.region})
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap text-sky-600 dark:text-sky-400">
                            {row.settlement}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">{row.priceBand}</td>
                          <td className="px-3 py-2 whitespace-nowrap text-slate-500 dark:text-slate-400">
                            {row.lunchBreak}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">{row.weekDays}</td>
                          <td className="px-3 py-2 whitespace-nowrap">{row.lotSize}</td>
                          <td className="px-3 py-2 whitespace-nowrap">{row.fxRegime}</td>
                          <td className="px-3 py-2 whitespace-nowrap text-slate-500 dark:text-slate-400">
                            {row.benchmarkType}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}

      {/* EGX Daily Session Reports & Conclusion (Only shown when EGX is active) */}
      {marketRegion === 'EGX' && (conclusion || dailyReports.length > 0) && (
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/80 pb-2.5">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-sky-500" />
              <h3 className="text-sm font-semibold">
                {language === 'ar'
                  ? 'تقارير الجلسات اليومية والخلاصة التحليلية'
                  : 'EGX Daily Session Reports & End-of-Day Conclusion'}
              </h3>
            </div>
            {conclusion && (
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Leader Sector: <strong>{conclusion.topSectorName}</strong> (
                {formatSignedPct(conclusion.topSectorPct)}) · Lagging:{' '}
                <strong>{conclusion.laggingSectorName}</strong> (
                {formatSignedPct(conclusion.laggingSectorPct)})
              </span>
            )}
          </div>

          {conclusion && (
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] space-y-2">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                {language === 'ar' ? conclusion.headlineAr : conclusion.headlineEn}
              </div>
              <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc ps-5">
                {(language === 'ar'
                  ? conclusion.conclusionPointsAr
                  : conclusion.conclusionPointsEn
                ).map((pt, i) => (
                  <li key={i}>{pt}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {dailyReports.map((rep) => (
              <div
                key={rep.id}
                className="p-3.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0c1322] flex flex-col justify-between space-y-2.5 text-xs"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between font-mono text-[10px]">
                    <span className="font-bold text-sky-600 dark:text-sky-400">
                      {rep.sessionPhase.replace('_', ' ')}
                    </span>
                    <span className="text-emerald-500 font-semibold">{rep.generatedAtCairo}</span>
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {language === 'ar' ? rep.titleAr : rep.titleEn}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    {language === 'ar' ? rep.summaryAr : rep.summaryEn}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-1 font-mono text-[11px]">
                  {rep.highlights.map((km) => (
                    <div key={km.label} className="flex items-center justify-between gap-3">
                      <span className="text-slate-400 shrink-0">{km.label}</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 text-end">
                        {km.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Universe Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {universes.map((u) => (
          <div
            key={u.name}
            className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]"
          >
            <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {u.name} ({u.count} Equities)
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-lg font-mono font-semibold tabular-nums">
                {marketRegion === 'EGX'
                  ? `${formatCompactNumber(u.turnover, currency, usdEgp)} ${currency}`
                  : formatRegionalCompact(u.turnover, u.nativeCur, currency, usdEgp)}
              </span>
              <span
                className={`text-sm font-mono tabular-nums ${
                  u.avgChg >= 0 ? 'text-emerald-500' : 'text-rose-500'
                }`}
              >
                Avg {formatSignedPct(u.avgChg)}
              </span>
            </div>
            <div className="mt-1 text-[11px] font-mono text-slate-400">
              Advancers: {u.adv} · Decliners: {u.dec}
            </div>
          </div>
        ))}
      </div>

      {/* Region-Aware Live Session Watchboard */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">
              {regionProfile.flag} {regionProfile.countryName} Session Watchboard (Top 100 of{' '}
              {marketStocks.length.toLocaleString()})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any company for its full Profile &amp; Chart, or view all{' '}
              {marketStocks.length.toLocaleString()} stocks in the Equities Directory
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                activeSchedule.isOpen
                  ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                  : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
              }`}
            >
              {activeSchedule.isOpen ? 'LIVE 1S QUOTES' : 'FROZEN AT CLOSE'} · {activeSchedule.localTimeStr}{' '}
              {activeSchedule.timezoneShort}
            </span>
            <button
              type="button"
              onClick={() => navigate('/stocks')}
              className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
            >
              All Stocks →
            </button>
          </div>
        </div>

        {marketRegion === 'EGX' && sessionData && sessionData.rows.length > 0 ? (
          <div className="overflow-x-auto max-h-[420px]">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="text-start px-3 py-2.5 font-medium">Company</th>
                  <th className="text-start px-3 py-2.5 font-medium">Sector</th>
                  <th className="text-end px-3 py-2.5 font-medium">Close ({currency})</th>
                  <th className="text-end px-3 py-2.5 font-medium">1D %</th>
                  <th className="text-end px-3 py-2.5 font-medium">1W %</th>
                  <th className="text-end px-3 py-2.5 font-medium">1M %</th>
                  <th className="text-end px-3 py-2.5 font-medium">YTD %</th>
                  <th className="text-end px-3 py-2.5 font-medium">Turnover</th>
                  <th className="text-end px-3 py-2.5 font-medium">Market Cap</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {sessionData.rows.map((r) => {
                  const liveEq = liveTicks?.equities?.[r.symbol];
                  const px = liveEq?.close ?? r.close;
                  const chg = liveEq?.changePercent ?? r.changePercent;
                  return (
                    <tr
                      key={r.symbol}
                      onClick={() => {
                        setSelectedSymbol(r.symbol);
                        navigate('/stocks');
                      }}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                    >
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2.5 text-start">
                          <CompanyLogo
                            code={r.code}
                            symbol={r.symbol}
                            name={r.description}
                            logoid={r.logoid}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="font-mono font-semibold text-sky-600 dark:text-sky-400">
                              {r.symbol}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate max-w-[190px]">
                              {r.description}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-slate-500 truncate max-w-[140px]">
                        {r.sector ?? '—'}
                      </td>
                      <td className="px-3 py-2 text-end font-mono tabular-nums font-medium">
                        {formatPrice(px, currency, usdEgp)}
                      </td>
                      <td
                        className={`px-3 py-2 text-end font-mono tabular-nums font-medium ${
                          chg >= 0 ? 'text-emerald-500' : 'text-rose-500'
                        }`}
                      >
                        {formatSignedPct(chg)}
                      </td>
                      <td
                        className={`px-3 py-2 text-end font-mono tabular-nums ${
                          (r.perfWeek ?? 0) >= 0 ? 'text-emerald-500' : 'text-rose-500'
                        }`}
                      >
                        {r.perfWeek !== null ? formatSignedPct(r.perfWeek) : '—'}
                      </td>
                      <td
                        className={`px-3 py-2 text-end font-mono tabular-nums ${
                          (r.perfMonth ?? 0) >= 0 ? 'text-emerald-500' : 'text-rose-500'
                        }`}
                      >
                        {r.perfMonth !== null ? formatSignedPct(r.perfMonth) : '—'}
                      </td>
                      <td
                        className={`px-3 py-2 text-end font-mono tabular-nums ${
                          (r.perfYtd ?? 0) >= 0 ? 'text-emerald-500' : 'text-rose-500'
                        }`}
                      >
                        {r.perfYtd !== null ? formatSignedPct(r.perfYtd) : '—'}
                      </td>
                      <td className="px-3 py-2 text-end font-mono tabular-nums">
                        {formatCompactNumber(r.turnover, currency, usdEgp)}
                      </td>
                      <td className="px-3 py-2 text-end font-mono tabular-nums">
                        {r.marketCap ? formatCompactNumber(r.marketCap, currency, usdEgp) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[420px]">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="text-start px-3 py-2.5 font-medium">Company</th>
                  <th className="text-start px-3 py-2.5 font-medium">Sector</th>
                  <th className="text-end px-3 py-2.5 font-medium">
                    Close ({currency})
                  </th>
                  <th className="text-end px-3 py-2.5 font-medium">1D %</th>
                  <th className="text-end px-3 py-2.5 font-medium">5D %</th>
                  <th className="text-end px-3 py-2.5 font-medium">P/E Ratio</th>
                  <th className="text-end px-3 py-2.5 font-medium">Turnover</th>
                  <th className="text-end px-3 py-2.5 font-medium">Market Cap</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {marketStocks.slice(0, 100).map((s) => (
                  <tr
                    key={s.symbol}
                    onClick={() => {
                      setSelectedSymbol(s.symbol);
                      navigate('/stocks');
                    }}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2.5 text-start">
                        <CompanyLogo
                          code={s.code}
                          symbol={s.symbol}
                          name={s.name}
                          logoid={s.logoid}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-semibold text-sky-600 dark:text-sky-400">
                              {s.symbol}
                            </span>
                            <span className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9px] font-mono text-slate-500">
                              {s.exchange}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 truncate max-w-[190px]">
                            {language === 'ar' && s.nameAr ? s.nameAr : s.name}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-slate-500 truncate max-w-[140px]">
                      {s.sector ?? '—'}
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums font-medium">
                      {formatRegionalPrice(s.close, s.currency, currency, usdEgp)}
                    </td>
                    <td
                      className={`px-3 py-2 text-end font-mono tabular-nums font-medium ${
                        s.changePercent >= 0 ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    >
                      {formatSignedPct(s.changePercent)}
                    </td>
                    <td
                      className={`px-3 py-2 text-end font-mono tabular-nums ${
                        s.change5dPercent >= 0 ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    >
                      {formatSignedPct(s.change5dPercent)}
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums">
                      {s.peRatio !== null ? `${s.peRatio.toFixed(1)}x` : '—'}
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums">
                      {formatRegionalCompact(s.dollarVolume, s.currency, currency, usdEgp)}
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums">
                      {s.marketCap > 0
                        ? formatRegionalCompact(s.marketCap, s.currency, currency, usdEgp)
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Multi-Index & Dispersion Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartFrame
          title={`${regionProfile.countryName} Multi-Asset Normalized Trajectory (Base 100)`}
          subtitle={
            marketRegion === 'EGX'
              ? 'Monthly cumulative performance: EGX30 vs Shariah vs USD/EGP'
              : `Daily 90-session relative trajectory: ${seriesLabels.join(' vs ')}`
          }
          footer={{
            dataSource: seriesLabels.join(' + '),
            lastUpdated: overview?.asOfDate ?? activeSchedule.localDateStr,
            timeframe: marketRegion === 'EGX' ? '1M' : '1D',
            currency: 'INDEX',
            units: 'Rebased = 100',
            dataStatus: 'VERIFIED',
          }}
        >
          <EChartBox option={normalizedChartOpt} height={340} />
        </ChartFrame>

        <ChartFrame
          title={`${regionProfile.countryName} Cross-Sectional Return Dispersion (1D)`}
          subtitle={`Distribution of daily percentage returns across ${regionProfile.exchangeName}`}
          footer={{
            dataSource: `${marketRegion} Live Feed`,
            lastUpdated: overview?.asOfDate ?? activeSchedule.localDateStr,
            timeframe: '1D',
            currency: 'COUNT',
            units: 'Stocks per Return Bucket',
            dataStatus: 'CALCULATED',
          }}
        >
          <EChartBox option={breadthOpt} height={340} />
        </ChartFrame>
      </div>
    </div>
  );
};
