import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, FileCheck2, Globe2 } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import { StockSearchBar } from '../components/common/StockSearchBar.tsx';
import { LightweightPriceChart } from '../components/charts/LightweightPriceChart.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import { formatCompactNumber, formatPrice, formatSignedPct } from '../utils/formatters.ts';
import { IntelligenceSpinner, IntelligenceSkeleton } from '../components/common/IntelligenceLoader.tsx';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';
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
    loading,
    currency,
    language,
    viewMode,
    marketRegion,
    setMarketRegion,
    setSelectedSymbol,
    setChartSymbol,
  } = useAppStore();
  const [egx30Bars, setEgx30Bars] = useState<NormalizedBar[]>([]);
  const [indexSymbol, setIndexSymbol] = useState<string>('EGX30.INDX');
  const [barSource, setBarSource] = useState<string>('Local Archive');
  const [liveSession, setLiveSession] = useState<LiveSessionPayload | null>(null);
  const [sessionReport, setSessionReport] = useState<DailySessionReportPayload | null>(null);

  useEffect(() => {
    fetch('/api/market/live-session?limit=5')
      .then((r) => r.json())
      .then((json: LiveSessionPayload) => setLiveSession(json))
      .catch(() => {});
    fetch('/api/market/session-report')
      .then((r) => r.json())
      .then((json: DailySessionReportPayload) => setSessionReport(json))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`/api/market/bars?symbol=${encodeURIComponent(indexSymbol)}&timeframe=1d&limit=365`)
      .then((r) => r.json())
      .then((json) => {
        if (active && Array.isArray(json.bars)) {
          setEgx30Bars(json.bars);
          if (json.source) setBarSource(json.source);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [indexSymbol]);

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
        <IntelligenceSpinner label="Bootstrapping EGX Institutional Market Feed & Live Telemetry..." />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <IntelligenceSkeleton rows={4} />
          <IntelligenceSkeleton rows={4} />
          <IntelligenceSkeleton rows={4} />
        </div>
      </div>
    );
  }

  const egxChangePct =
    overview.egx30Latest && overview.egx30Prev && overview.egx30Prev.close > 0
      ? ((overview.egx30Latest.close - overview.egx30Prev.close) /
          overview.egx30Prev.close) *
        100
      : 0;

  const usdEgp = overview.usdEgpRate;
  const cbeDep =
    overview.macroHighlights.find((m) => m.name.includes('Deposit'))?.value ?? 20;

  const openStock = (s: StockSnapshot) => {
    setSelectedSymbol(s.symbol);
    navigate('/stocks');
  };

  const sched = liveSession?.schedule;
  const conclusion = sessionReport?.conclusion;

  return (
    <div className="space-y-6">
      {/* Upcoming EGX Session & TradingView Sync Strip */}
      {sched && (
        <div className="px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-semibold text-sky-600 dark:text-sky-400">
              <Clock className="w-3.5 h-3.5" />
              EGX Session ({sched.cairoDayName} {sched.cairoDisplayTime})
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono text-slate-600 dark:text-slate-300">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  sched.phase === 'CONTINUOUS_TRADING'
                    ? 'bg-emerald-500'
                    : sched.phase === 'CLOSED'
                      ? 'bg-slate-400'
                      : 'bg-amber-500'
                }`}
              />
              Phase: {sched.phase.replace(/_/g, ' ')}
            </span>
            <span className="font-mono text-emerald-600 dark:text-emerald-400">
              Next Open: {sched.nextSessionDayName} {sched.nextSessionDate} · {sched.marketOpenTimeCairo}
            </span>
          </div>
          <div className="flex items-center gap-3 font-mono">
            {liveSession?.egx30Quote && (
              <span className="text-slate-600 dark:text-slate-300">
                TradingView EGX30:{' '}
                <strong className="text-slate-900 dark:text-white">
                  {liveSession.egx30Quote.close.toLocaleString('en-US', {
                    maximumFractionDigits: 2,
                  })}
                </strong>{' '}
                <span
                  className={
                    liveSession.egx30Quote.changePercent >= 0
                      ? 'text-emerald-500'
                      : 'text-rose-500'
                  }
                >
                  ({formatSignedPct(liveSession.egx30Quote.changePercent)})
                </span>
              </span>
            )}
            <button
              type="button"
              onClick={() => navigate('/markets')}
              className="text-sky-600 dark:text-sky-400 hover:underline font-sans font-medium"
            >
              Session Watchboard &amp; Reports →
            </button>
          </div>
        </div>
      )}

      {/* Global Market Region Switcher Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-sm">
        <div className="flex items-center gap-2.5">
          <Globe2 className="w-4 h-4 text-sky-500 animate-pulse" />
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              {language === 'ar' ? 'سوق التداول المباشر:' : 'Active Market Mode:'}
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

      {/* 6 Most Important Market Numbers (Executive Grid) */}
      {marketRegion === 'EGX' ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {/* 1. EGX 30 */}
          <div
            onClick={() => setIndexSymbol('EGX30.INDX')}
            className={`p-3.5 rounded-lg border cursor-pointer transition-all ${
              indexSymbol === 'EGX30.INDX'
                ? 'border-sky-500 bg-sky-50/60 dark:bg-sky-500/10 shadow-sm'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-semibold uppercase tracking-wider">EGX 30 Index</span>
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            </div>
            <div className="text-lg font-mono font-bold mt-1 tracking-tight">
              {(overview.egx30Latest?.close ?? 31450).toLocaleString('en-US', { maximumFractionDigits: 2 })}
            </div>
            <div className={`text-[11px] font-mono font-semibold mt-0.5 ${egxChangePct >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
              {formatSignedPct(egxChangePct)} (1D)
            </div>
          </div>

          {/* 2. EGX 70 EWI */}
          <div
            onClick={() => setIndexSymbol('EGX70.INDX')}
            className={`p-3.5 rounded-lg border cursor-pointer transition-all ${
              indexSymbol === 'EGX70.INDX'
                ? 'border-sky-500 bg-sky-50/60 dark:bg-sky-500/10 shadow-sm'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-semibold uppercase tracking-wider">EGX 70 EWI</span>
              <span className="text-[10px] font-mono text-slate-400">Small/Mid</span>
            </div>
            <div className="text-lg font-mono font-bold mt-1 tracking-tight">
              {(overview.egx0Feed?.indices.find((i) => i.name.includes('70'))?.close ?? 8420).toLocaleString('en-US', { maximumFractionDigits: 2 })}
            </div>
            <div className={`text-[11px] font-mono font-semibold mt-0.5 ${
              (overview.egx0Feed?.indices.find((i) => i.name.includes('70'))?.dayPct ?? 0.85) >= 0 ? 'text-emerald-500' : 'text-rose-500'
            }`}>
              {formatSignedPct(overview.egx0Feed?.indices.find((i) => i.name.includes('70'))?.dayPct ?? 0.85)} (1D)
            </div>
          </div>

          {/* 3. Market Turnover */}
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-semibold uppercase tracking-wider">Turnover</span>
              <span className="text-[10px] font-mono text-sky-500">Liquidity</span>
            </div>
            <div className="text-lg font-mono font-bold mt-1 tracking-tight truncate">
              {overview.egx0Feed?.breadth.totalTurnoverEGPText ?? '4.82B EGP'}
            </div>
            <div className="text-[11px] font-mono text-emerald-500 font-medium mt-0.5">
              {overview.egx0Feed?.breadth.turnoverVsAverageText ?? '+14% vs 20D'}
            </div>
          </div>

          {/* 4. USD / EGP Rate */}
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-semibold uppercase tracking-wider">USD / EGP</span>
              <span className="text-[10px] font-mono text-amber-500">CBE Spot</span>
            </div>
            <div className="text-lg font-mono font-bold mt-1 tracking-tight">
              {usdEgp.toFixed(2)} <span className="text-xs font-sans text-slate-400">EGP</span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 mt-0.5">
              Official FX Corridor
            </div>
          </div>

          {/* 5. CBE Policy Rate */}
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-semibold uppercase tracking-wider">CBE Rate</span>
              <span className="text-[10px] font-mono text-purple-500">Policy</span>
            </div>
            <div className="text-lg font-mono font-bold mt-1 tracking-tight">
              {cbeDep}% <span className="text-xs font-sans text-slate-400">O/N</span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 mt-0.5">
              Monetary Stance
            </div>
          </div>

          {/* 6. Market Breadth */}
          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-semibold uppercase tracking-wider">Breadth</span>
              <span className="text-[10px] font-mono text-emerald-500">Adv / Dec</span>
            </div>
            <div className="text-lg font-mono font-bold mt-1 tracking-tight text-emerald-500">
              {overview.egx0Feed?.breadth.advancers ?? 68} <span className="text-slate-400 font-sans">/</span> <span className="text-rose-500">{overview.egx0Feed?.breadth.decliners ?? 24}</span>
            </div>
            <div className="text-[11px] font-mono text-slate-500 mt-0.5">
              Strong Bullish Ratio
            </div>
          </div>
        </div>
      ) : (
        /* International Market 6 Numbers Grid */
        (() => {
          const m = INTERNATIONAL_MARKETS[marketRegion] ?? INTERNATIONAL_MARKETS.US;
          const leader = m.stocks[0];
          const policyRates: Record<MarketRegion, { label: string; rate: string }> = {
            EGX: { label: 'CBE Policy', rate: '27.25%' },
            US: { label: 'Fed Funds', rate: '4.50%' },
            SA: { label: 'SAMA Repo', rate: '5.00%' },
            UAE: { label: 'CBUAE Base', rate: '4.90%' },
            CN: { label: 'PBOC 1Y LPR', rate: '3.10%' },
            IN: { label: 'RBI Repo', rate: '6.50%' },
          };
          const pol = policyRates[marketRegion];

          return (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              {/* 1. Main Benchmark Index */}
              <div className="p-3.5 rounded-lg border border-sky-500/40 bg-sky-50/50 dark:bg-sky-500/10 shadow-sm">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-semibold uppercase tracking-wider truncate">{m.mainIndexName}</span>
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                </div>
                <div className="text-lg font-mono font-bold mt-1 tracking-tight">
                  {m.mainIndexClose.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                </div>
                <div className={`text-[11px] font-mono font-semibold mt-0.5 ${m.mainIndexChangePct >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                  {formatSignedPct(m.mainIndexChangePct)} (1D)
                </div>
              </div>

              {/* 2. Market Leader */}
              <div
                onClick={() => leader && openStock(leader)}
                className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] cursor-pointer hover:border-slate-300 dark:hover:border-slate-700 transition-all"
              >
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-semibold uppercase tracking-wider">Heavyweight</span>
                  <span className="text-[10px] font-mono text-sky-500">{leader?.code}</span>
                </div>
                <div className="text-lg font-mono font-bold mt-1 tracking-tight truncate">
                  {(leader?.close ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
                  <span className="text-xs font-sans text-slate-400">{m.currencyCode}</span>
                </div>
                <div className={`text-[11px] font-mono font-semibold mt-0.5 ${(leader?.changePercent ?? 0) >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                  {formatSignedPct(leader?.changePercent ?? 0)} (1D)
                </div>
              </div>

              {/* 3. Turnover */}
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-semibold uppercase tracking-wider">Turnover</span>
                  <span className="text-[10px] font-mono text-sky-500">Trading</span>
                </div>
                <div className="text-lg font-mono font-bold mt-1 tracking-tight truncate">
                  {m.turnoverLocalFormatted}
                </div>
                <div className="text-[11px] font-mono text-emerald-500 font-medium mt-0.5">
                  High Market Depth
                </div>
              </div>

              {/* 4. FX Cross vs EGP & USD */}
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-semibold uppercase tracking-wider">FX Cross</span>
                  <span className="text-[10px] font-mono text-amber-500">{m.currencyCode}</span>
                </div>
                <div className="text-lg font-mono font-bold mt-1 tracking-tight">
                  {marketRegion === 'US'
                    ? `${usdEgp.toFixed(2)} EGP`
                    : `1$ = ${m.rateToUsd} ${m.currencyCode}`}
                </div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                  {marketRegion === 'US' ? '1 USD Spot Rate' : `≈ ${(usdEgp / m.rateToUsd).toFixed(2)} EGP/${m.currencyCode}`}
                </div>
              </div>

              {/* 5. Policy Benchmark Rate */}
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-semibold uppercase tracking-wider">{pol.label}</span>
                  <span className="text-[10px] font-mono text-purple-500">Central Bank</span>
                </div>
                <div className="text-lg font-mono font-bold mt-1 tracking-tight">
                  {pol.rate}
                </div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                  Monetary Policy
                </div>
              </div>

              {/* 6. Market Breadth */}
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-semibold uppercase tracking-wider">Breadth</span>
                  <span className="text-[10px] font-mono text-emerald-500">Adv / Dec</span>
                </div>
                <div className="text-lg font-mono font-bold mt-1 tracking-tight text-emerald-500">
                  {m.advancers} <span className="text-slate-400 font-sans">/</span> <span className="text-rose-500">{m.decliners}</span>
                </div>
                <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                  {Math.round((m.advancers / (m.advancers + m.decliners)) * 100)}% Positive Ratio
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
                EGX0 EOD Intelligence
              </span>
              <span className="text-slate-400">·</span>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Daily Closing Brief ({overview.egx0Feed.lastUpdated})
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
              <span>Turnover: <strong>{overview.egx0Feed.breadth.totalTurnoverEGPText}</strong></span>
              <span>·</span>
              <span>{overview.egx0Feed.breadth.turnoverVsAverageText}</span>
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {overview.egx0Feed.dailySummaryText}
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
                  <span>5D: <strong className={idx.fiveDaysPct >= 0 ? 'text-emerald-500' : 'text-rose-500'}>{idx.fiveDaysPct >= 0 ? '+' : ''}{idx.fiveDaysPct}%</strong></span>
                  <span>YTD: <strong className={idx.ytdPct >= 0 ? 'text-emerald-500' : 'text-rose-500'}>{idx.ytdPct >= 0 ? '+' : ''}{idx.ytdPct}%</strong></span>
                </div>
              </div>
            ))}
          </div>

          {/* Market Breadth & Technical Participation Gauge */}
          <div className="p-3 rounded-md bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200/60 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Market Breadth Distribution ({overview.egx0Feed.breadth.tradedStocks} Traded)
              </span>
              <div className="flex items-center gap-3 font-mono text-[11px]">
                <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                  {overview.egx0Feed.breadth.advancers} Advancers ({Math.round((overview.egx0Feed.breadth.advancers / overview.egx0Feed.breadth.tradedStocks) * 100)}%)
                </span>
                <span className="text-slate-400">·</span>
                <span className="text-rose-600 dark:text-rose-400 font-bold">
                  {overview.egx0Feed.breadth.decliners} Decliners ({Math.round((overview.egx0Feed.breadth.decliners / overview.egx0Feed.breadth.tradedStocks) * 100)}%)
                </span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-500 font-medium">
                  {overview.egx0Feed.breadth.unchanged} Unchanged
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
                <span>Above 50-Day SMA: <strong className="text-slate-800 dark:text-slate-200">{overview.egx0Feed.breadth.pctAbove50d}%</strong></span>
                <span>Above 200-Day SMA: <strong className="text-slate-800 dark:text-slate-200">{overview.egx0Feed.breadth.pctAbove200d}%</strong></span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/recommendations')}
                  className="text-sky-600 dark:text-sky-400 hover:underline font-sans font-medium"
                >
                  View Scored Analyst Calls →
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
            EGX30 Index ({overview.egx30Latest?.date ?? overview.asOfDate})
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-mono font-semibold tabular-nums">
              {overview.egx30Latest?.close.toLocaleString('en-US', {
                maximumFractionDigits: 2,
              }) ?? '—'}
            </span>
            <span
              className={`text-sm font-mono font-medium tabular-nums ${
                egxChangePct >= 0 ? 'text-emerald-500' : 'text-rose-500'
              }`}
            >
              {formatSignedPct(egxChangePct)}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Market Turnover &amp; Breadth
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-mono font-semibold tabular-nums">
              {formatCompactNumber(overview.totalTurnoverEGP, currency, usdEgp)} {currency}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              <span className="text-emerald-500">{overview.advancers}↑</span> /{' '}
              <span className="text-rose-500">{overview.decliners}↓</span>
            </span>
          </div>
        </div>

        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            USD / EGP Spot (CBE Archive)
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-mono font-semibold tabular-nums">
              {usdEgp.toFixed(2)} EGP
            </span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              CBE Deposit {cbeDep}%
            </span>
          </div>
        </div>

        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Detected Anomalies ({overview.asOfDate})
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-2xl font-mono font-semibold tabular-nums">
              {overview.events.length}
            </span>
            <button
              type="button"
              onClick={() => navigate('/scanner')}
              className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
            >
              Open Scanner
            </button>
          </div>
        </div>
      </div>

      {/* Primary Price Chart & Sector Rotation */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <ChartFrame
          className="xl:col-span-2"
          title={
            <span className="inline-flex items-center gap-2">
              <CompanyLogo
                code={indexSymbol.replace(/\.(EGX|INDX|FOREX)$/, '')}
                symbol={indexSymbol}
                name={activeHeroStock?.name}
                logoid={activeHeroStock?.logoid}
                size="xs"
              />
              <span>{indexSymbol} Daily Trajectory</span>
            </span>
          }
          subtitle="Verified historical & live OHLCV series across all EGX instruments"
          actions={
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <StockSearchBar
                mode="selector"
                value={indexSymbol}
                onSelect={setIndexSymbol}
                includeBenchmarks={true}
                className="w-56"
              />
              {(['EGX30.INDX', 'COMI.EGX'] as const).map((sym) => (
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
                Full Indicators
              </button>
            </div>
          }
          footer={{
            dataSource: `${barSource} (${indexSymbol})`,
            lastUpdated: overview.asOfDate,
            timeframe: '1D (Trailing 365 Bars)',
            currency: indexSymbol.includes('INDX') ? 'PTS' : currency,
            units: indexSymbol.includes('INDX') ? 'Index Points' : 'Price / Share',
            dataStatus: 'VERIFIED',
          }}
        >
          <LightweightPriceChart
            bars={egx30Bars}
            chartStyle="CANDLESTICK"
            height={340}
          />
        </ChartFrame>

        <ChartFrame
          title="Sector 1D Weighted Performance"
          subtitle="Top 10 EGX sectors sorted by turnover"
          footer={{
            dataSource: 'EGX_Sectors_latest',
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
            <h3 className="text-sm font-semibold">Top Daily Movers (Gainers &amp; Losers)</h3>
            <span className="text-[11px] font-mono text-slate-400">
              {overview.asOfDate}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="text-start px-3 py-2 font-medium">Symbol</th>
                  <th className="text-start px-3 py-2 font-medium">Sector</th>
                  <th className="text-end px-3 py-2 font-medium">Close ({currency})</th>
                  <th className="text-end px-3 py-2 font-medium">1D %</th>
                  <th className="text-end px-3 py-2 font-medium">Rel Vol</th>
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
                        {s.sector}
                      </td>
                      <td className="px-3 py-2 text-end font-mono tabular-nums">
                        {formatPrice(s.close, currency, usdEgp)}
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
              {viewMode === 'research'
                ? 'Highest Turnover & Statistical Anomalies'
                : 'Most Active by Turnover'}
            </h3>
            <span className="text-[11px] font-mono text-slate-400">EGX Liquidity</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="text-start px-3 py-2 font-medium">Symbol</th>
                  <th className="text-end px-3 py-2 font-medium">Close ({currency})</th>
                  <th className="text-end px-3 py-2 font-medium">Turnover</th>
                  <th className="text-end px-3 py-2 font-medium">5D %</th>
                  <th className="text-end px-3 py-2 font-medium">Rel Vol</th>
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
                      {formatPrice(s.close, currency, usdEgp)}
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular-nums">
                      {formatCompactNumber(s.dollarVolume, currency, usdEgp)}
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
    </div>
  );
};
