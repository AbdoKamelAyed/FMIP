import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, FileText, RefreshCw, Globe2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import { formatCompactNumber, formatPrice, formatSignedPct } from '../utils/formatters.ts';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';
import type {
  DailySessionReportPayload,
  LiveSessionPayload,
  MarketRegion,
  NormalizedBar,
} from '../shared/types.ts';

function formatCountdown(totalMins: number): string {
  const days = Math.floor(totalMins / 1440);
  const hours = Math.floor((totalMins % 1440) / 60);
  const mins = totalMins % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  return `${hours}h ${mins}m`;
}

export const MarketsPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    stocks,
    overview,
    currency,
    language,
    marketRegion,
    setMarketRegion,
    setSelectedSymbol,
  } = useAppStore();
  const [egx30, setEgx30] = useState<NormalizedBar[]>([]);
  const [shariah, setShariah] = useState<NormalizedBar[]>([]);
  const [usdegp, setUsdegp] = useState<NormalizedBar[]>([]);
  const [sessionData, setSessionData] = useState<LiveSessionPayload | null>(null);
  const [sessionReport, setSessionReport] = useState<DailySessionReportPayload | null>(null);
  const [loadingSession, setLoadingSession] = useState(false);

  const loadSession = async () => {
    setLoadingSession(true);
    try {
      const [sessRes, repRes] = await Promise.all([
        fetch('/api/market/live-session?limit=40'),
        fetch('/api/market/session-report'),
      ]);
      if (sessRes.ok) {
        setSessionData((await sessRes.json()) as LiveSessionPayload);
      }
      if (repRes.ok) {
        setSessionReport((await repRes.json()) as DailySessionReportPayload);
      }
    } catch {
      // ignore transient network failure
    } finally {
      setLoadingSession(false);
    }
  };

  useEffect(() => {
    void loadSession();
    Promise.all([
      fetch('/api/market/bars?symbol=EGX30.INDX&timeframe=1m&limit=24').then((r) => r.json()),
      fetch('/api/market/bars?symbol=SHARIAH.INDX&timeframe=1m&limit=24').then((r) => r.json()),
      fetch('/api/market/bars?symbol=USDEGP.FOREX&timeframe=1m&limit=24').then((r) => r.json()),
    ])
      .then(([a, b, c]) => {
        setEgx30(a.bars ?? []);
        setShariah(b.bars ?? []);
        setUsdegp(c.bars ?? []);
      })
      .catch(() => {});
  }, []);

  const normalizedChartOpt = useMemo(() => {
    const commonDates = shariah.map((b) => b.date.slice(0, 7));
    const baseRebase = (series: NormalizedBar[]) => {
      const map = new Map(series.map((b) => [b.date.slice(0, 7), b.close]));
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
        { name: 'EGX30.INDX', type: 'line' as const, smooth: true, data: baseRebase(egx30), itemStyle: { color: '#0EA5E9' } },
        { name: 'SHARIAH.INDX', type: 'line' as const, smooth: true, data: baseRebase(shariah), itemStyle: { color: '#10B981' } },
        { name: 'USD/EGP', type: 'line' as const, smooth: true, data: baseRebase(usdegp), itemStyle: { color: '#F59E0B' } },
      ],
    };
  }, [egx30, shariah, usdegp]);

  const marketStocks = useMemo(() => {
    if (stocks.length > 0) return stocks;
    return INTERNATIONAL_MARKETS[marketRegion]?.stocks ?? [];
  }, [stocks, marketRegion]);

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
      const activeM = INTERNATIONAL_MARKETS[marketRegion];
      const groups = [
        { name: `${activeM?.countryName ?? marketRegion} Full Universe`, list: marketStocks },
        { name: `${activeM?.mainIndexName ?? 'Main Index'} Benchmark Leaders`, list: marketStocks.slice(0, 10) },
        { name: 'High Dollar/Local Turnover', list: [...marketStocks].sort((a, b) => b.dollarVolume - a.dollarVolume).slice(0, 8) },
        { name: 'Top Momentum Movers', list: [...marketStocks].sort((a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent)).slice(0, 8) },
      ];
      return groups.map((g) => {
        const turnover = g.list.reduce((a, s) => a + s.dollarVolume, 0);
        const avgChg =
          g.list.length > 0
            ? g.list.reduce((a, s) => a + s.changePercent, 0) / g.list.length
            : 0;
        const adv = g.list.filter((s) => s.changePercent > 0).length;
        const dec = g.list.filter((s) => s.changePercent < 0).length;
        return { name: g.name, count: g.list.length, turnover, avgChg, adv, dec };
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
      return { name: g.name, count: g.list.length, turnover, avgChg, adv, dec };
    });
  }, [marketStocks, marketRegion]);

  const usdEgp = overview?.usdEgpRate ?? 54.07;
  const sched = sessionData?.schedule;
  const phaseWindows = sessionReport?.phaseWindows ?? [];
  const conclusion = sessionReport?.conclusion;
  const dailyReports = sessionReport?.sessionReports ?? [];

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
            <span className="ml-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {INTERNATIONAL_MARKETS[marketRegion]?.exchangeName ?? 'Global Exchange'}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {([
            { id: 'EGX', flag: '🇪🇬', label: 'Egypt EGX', labelAr: 'مصر EGX' },
            { id: 'US', flag: '🇺🇸', label: 'USA Wall St', labelAr: 'أمريكا US' },
            { id: 'SA', flag: '🇸🇦', label: 'Saudi Tadawul', labelAr: 'السعودية تداول' },
            { id: 'UAE', flag: '🇦🇪', label: 'UAE DFM/ADX', labelAr: 'الإمارات دبي' },
            { id: 'CN', flag: '🇨🇳', label: 'China CSI 300', labelAr: 'الصين شنغهاي' },
            { id: 'IN', flag: '🇮🇳', label: 'India Nifty 50', labelAr: 'الهند مومباي' },
          ] as const).map((reg) => {
            const isActive = marketRegion === reg.id;
            return (
              <button
                key={reg.id}
                type="button"
                onClick={() => setMarketRegion(reg.id)}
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

      {/* Upcoming EGX Session Clock & Daily Work-Hours Timeline */}
      <div className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Clock className="w-4 h-4 text-sky-500" />
            <div>
              <h2 className="text-sm font-semibold">
                {language === 'ar'
                  ? 'جدول جلسة البورصة المصرية اليومية وساعات التداول المباشرة (TradingView)'
                  : 'EGX Daily Live Work-Hours Session Tracker & Updated Platform Feed (TradingView)'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Cairo Exchange Hours: Sun–Thu · Pre-Open 09:30 · Continuous 10:00–14:15 · Closing Auction 14:15–14:30 EET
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
            Sync Updated Feed
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A]">
            <div className="text-[10px] uppercase text-slate-400">Cairo Local Time &amp; Status</div>
            <div className="mt-1 font-mono font-semibold text-sm">
              {sched ? `${sched.cairoDayName} · ${sched.cairoDisplayTime}` : 'Loading...'}
            </div>
            <div className="mt-1 font-mono text-[11px] text-sky-600 dark:text-sky-400">
              Phase: {sched?.phase.replace(/_/g, ' ') ?? '—'}
            </div>
          </div>

          <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A]">
            <div className="text-[10px] uppercase text-slate-400">Next Upcoming EGX Session</div>
            <div className="mt-1 font-mono font-semibold text-sm">
              {sched ? `${sched.nextSessionDayName}, ${sched.nextSessionDate}` : '—'}
            </div>
            <div className="mt-1 font-mono text-[11px] text-emerald-500">
              {sched ? `Opens in ${formatCountdown(sched.minutesUntilNextOpen)} (${sched.marketOpenTimeCairo})` : '—'}
            </div>
          </div>

          <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A]">
            <div className="text-[10px] uppercase text-slate-400">TradingView EGX30 Index</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="font-mono font-semibold text-sm tabular-nums">
                {sessionData?.egx30Quote
                  ? sessionData.egx30Quote.close.toLocaleString('en-US', {
                      maximumFractionDigits: 2,
                    })
                  : '—'}
              </span>
              {sessionData?.egx30Quote && (
                <span
                  className={`font-mono text-xs tabular-nums ${
                    sessionData.egx30Quote.changePercent >= 0
                      ? 'text-emerald-500'
                      : 'text-rose-500'
                  }`}
                >
                  {formatSignedPct(sessionData.egx30Quote.changePercent)}
                </span>
              )}
            </div>
            <div className="mt-1 font-mono text-[11px] text-slate-400">
              Feed: {sessionData?.feedStatus ?? 'LOADING'} ({sessionData?.totalInstruments ?? 0} tickers)
            </div>
          </div>

          <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A]">
            <div className="text-[10px] uppercase text-slate-400">Session Auction Windows</div>
            <div className="mt-1 font-mono text-[11px] space-y-0.5">
              <div>Pre-Open Discovery: {sched?.preOpenTimeCairo ?? '09:30'}</div>
              <div>Closing Auction: 14:15 – {sched?.marketCloseTimeCairo ?? '14:30'}</div>
            </div>
          </div>
        </div>

        {/* Daily Work-Hours Session Timeline */}
        {phaseWindows.length > 0 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {language === 'ar'
                ? 'مراحل جلسة التداول اليومية (بتوقيت القاهرة EET)'
                : 'Daily EGX Work-Hours Session Timeline (Cairo EET)'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
              {phaseWindows.map((pw) => {
                const barPct =
                  pw.status === 'COMPLETED'
                    ? 100
                    : pw.status === 'ACTIVE'
                      ? Math.max(25, sessionReport?.sessionProgressPct ?? 60)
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
                        {pw.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      {pw.startCairo} – {pw.endCairo} EET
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

      {/* Daily Session Conclusion & Pre-Open / Mid-Session / Closing EOD Reports */}
      {(conclusion || dailyReports.length > 0) && (
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/80 pb-2.5">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-sky-500" />
              <h3 className="text-sm font-semibold">
                {language === 'ar'
                  ? 'تقارير الجلسات اليومية والخلاصة التحليلية'
                  : 'Daily Session Reports & End-of-Day Conclusion'}
              </h3>
            </div>
            {conclusion && (
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                Leader Sector: <strong>{conclusion.topSectorName}</strong> ({formatSignedPct(conclusion.topSectorPct)}) · Lagging:{' '}
                <strong>{conclusion.laggingSectorName}</strong> ({formatSignedPct(conclusion.laggingSectorPct)})
              </span>
            )}
          </div>

          {conclusion && (
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] space-y-2">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                {language === 'ar' ? conclusion.headlineAr : conclusion.headlineEn}
              </div>
              <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc ps-5">
                {(language === 'ar' ? conclusion.conclusionPointsAr : conclusion.conclusionPointsEn).map(
                  (pt, i) => (
                    <li key={i}>{pt}</li>
                  ),
                )}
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
                    <span className="text-emerald-500 font-semibold">
                      {rep.generatedAtCairo}
                    </span>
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
                      <span className="font-semibold text-slate-800 dark:text-slate-200 text-end">{km.value}</span>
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
                {formatCompactNumber(u.turnover, currency, usdEgp)} {currency}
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

      {/* Updated TradingView EGX Session Watchboard */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">
              Updated EGX Session Watchboard (TradingView Egypt Feed)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any company to open its full Corporate Profile, History, and Official Vector Logo
            </p>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            {sessionData?.feedStatus === 'LIVE'
              ? `Synced ${sessionData.fetchedAt.slice(11, 19)} UTC`
              : sessionData?.statusMessage ?? 'Feed Unavailable'}
          </span>
        </div>

        {sessionData && sessionData.rows.length > 0 ? (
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
                {sessionData.rows.map((r) => (
                  <tr
                    key={r.symbol}
                    onClick={() => {
                      setSelectedSymbol(r.symbol);
                      navigate('/stocks');
                    }}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedSymbol(r.symbol);
                          navigate('/stocks');
                        }}
                        className="flex items-center gap-2.5 text-start w-full"
                      >
                        <CompanyLogo code={r.code} symbol={r.symbol} name={r.description} logoid={r.logoid} size="sm" />
                        <div className="min-w-0">
                          <div className="font-mono font-semibold text-sky-600 dark:text-sky-400">
                            {r.symbol}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate max-w-[190px]">
                            {r.description}
                          </div>
                        </div>
                      </button>
                    </td>
                    <td className="px-3 py-2 text-slate-500 truncate max-w-[140px]">
                      {r.sector ?? '—'}
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums font-medium">
                      {formatPrice(r.close, currency, usdEgp)}
                    </td>
                    <td
                      className={`px-3 py-2 text-end font-mono tabular-nums font-medium ${
                        r.changePercent >= 0 ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    >
                      {formatSignedPct(r.changePercent)}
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
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-4 text-xs text-slate-500 dark:text-slate-400">
            {sessionData?.statusMessage ?? 'Loading TradingView EGX session quotes...'}
          </div>
        )}
      </div>

      {/* Multi-Index & Dispersion Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartFrame
          title="Multi-Index & FX Normalized Trajectory (Base 100)"
          subtitle="Monthly cumulative performance since SHARIAH.INDX inception"
          footer={{
            dataSource: 'EGX30.INDX_1m + SHARIAH.INDX_1m + USDEGP.FOREX_1m',
            lastUpdated: overview?.asOfDate ?? '2026-12-02',
            timeframe: '1M',
            currency: 'INDEX',
            units: 'Rebased = 100',
            dataStatus: 'CALCULATED',
          }}
        >
          <EChartBox option={normalizedChartOpt} height={340} />
        </ChartFrame>

        <ChartFrame
          title="EGX Cross-Sectional Return Dispersion (1D)"
          subtitle="Distribution of daily percentage returns across all listed equities"
          footer={{
            dataSource: 'EGX_latest Archive',
            lastUpdated: overview?.asOfDate ?? '2026-12-02',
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
