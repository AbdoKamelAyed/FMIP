import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  BellRing,
  BookOpen,
  Clock,
  Copy,
  ExternalLink,
  FileCheck2,
  Globe2,
  LayoutGrid,
  Newspaper,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import { StockSearchBar } from '../components/common/StockSearchBar.tsx';
import { LightweightPriceChart } from '../components/charts/LightweightPriceChart.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import {
  convertBetweenCurrencies,
  formatRegionalCompact,
  formatRegionalPrice,
  formatSignedPct,
} from '../utils/formatters.ts';
import { IntelligenceSpinner, IntelligenceSkeleton } from '../components/common/IntelligenceLoader.tsx';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';
import { MARKET_NATURE_PROFILES } from '../data/marketNatureData.ts';
import { computeMarketSchedule } from '../engines/marketCalendar.ts';
import {
  inferRegionFromSymbol,
  isContinuous24hInstrument,
  upsertLiveSessionBar,
} from '../engines/barMerger.ts';
import { apiFetchJson } from '../utils/apiClient.ts';
import { formatNewsTimestamp, translateSectorAr } from '../engines/newsParser.ts';
import {
  ALL_WORKSPACE_PANELS,
  buildMarketHeatmapTiles,
  enrichIntelligenceEvents,
  type WorkspacePanelId,
} from '../engines/workstationEngine.ts';
import { DirectionalValue, WorkstationPanel } from '../components/common/WorkstationPrimitives.tsx';
import type {
  DailySessionReportPayload,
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
    cbePolicy,
    news,
    newsSources,
    newsLoading,
    liveEvents,
    loading,
    theme,
    currency,
    language,
    viewMode,
    marketRegion,
    workspaces,
    activeWorkspaceId,
    setMarketRegion,
    setSelectedSymbol,
    setChartSymbol,
    setActiveWorkspaceId,
    toggleWorkspacePanel,
    moveWorkspacePanel,
    duplicateActiveWorkspace,
    resetActiveWorkspace,
  } = useAppStore();
  const isAr = language === 'ar';
  const regionProfile = INTERNATIONAL_MARKETS[marketRegion] ?? INTERNATIONAL_MARKETS.EGX;
  const [egx30Bars, setEgx30Bars] = useState<NormalizedBar[]>([]);
  const [indexSymbol, setIndexSymbol] = useState<string>(regionProfile.mainIndexSymbol);
  const [barSource, setBarSource] = useState<string>('Live Market Feed');
  const [sessionReport, setSessionReport] = useState<DailySessionReportPayload | null>(null);
  const [nowDate, setNowDate] = useState<Date>(() => new Date());

  const [customizing, setCustomizing] = useState(false);
  const [heatmapSector, setHeatmapSector] = useState<string>('ALL');
  const [heatmapTf, setHeatmapTf] = useState<'1D' | '5D'>('1D');

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];

  useEffect(() => {
    const t = setInterval(() => setNowDate(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const target = INTERNATIONAL_MARKETS[marketRegion]?.mainIndexSymbol ?? 'EGX30.INDX';
    setIndexSymbol(target);
    setHeatmapSector('ALL');
  }, [marketRegion]);

  useEffect(() => {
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
    const isDark = theme === 'dark';
    const labelColor = isDark ? '#CBD5E1' : '#334155';
    const splitColor = isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.08)';
    return {
      tooltip: { trigger: 'axis' as const },
      grid: { left: 128, right: 20, top: 10, bottom: 26 },
      xAxis: {
        type: 'value' as const,
        splitNumber: 4,
        axisLabel: { formatter: '{value}%', fontSize: 10, color: labelColor },
        splitLine: { lineStyle: { color: splitColor } },
      },
      yAxis: {
        type: 'category' as const,
        inverse: true,
        axisLabel: { fontSize: 10, width: 120, overflow: 'truncate' as const, color: labelColor },
        axisLine: { lineStyle: { color: splitColor } },
        data: secs.map((s) => shortSector(s.sector)),
      },
      series: [
        {
          name: '1D Weighted %',
          type: 'bar' as const,
          barMaxWidth: 16,
          data: secs.map((s) => ({
            value: s.weightedChange1dPct,
            itemStyle: {
              color: s.weightedChange1dPct >= 0 ? '#10B981' : '#EF4444',
            },
          })),
        },
      ],
    };
  }, [overview, theme]);

  const heatmapSectors = useMemo(
    () => ['ALL', ...Array.from(new Set(stocks.map((s) => s.sector).filter(Boolean))).sort()],
    [stocks],
  );

  const heatmapTiles = useMemo(
    () =>
      buildMarketHeatmapTiles(stocks, {
        sector: heatmapSector,
        timeframe: heatmapTf,
        maxTiles: 24,
      }),
    [stocks, heatmapSector, heatmapTf],
  );

  const intelligenceFeed = useMemo(() => {
    const sourceEvents = liveEvents.length > 0 ? liveEvents : overview?.events ?? [];
    return enrichIntelligenceEvents(sourceEvents, news, marketRegion).slice(0, 6);
  }, [liveEvents, overview?.events, news, marketRegion]);

  if (loading || !overview) {
    return (
      <div className="space-y-4">
        <IntelligenceSpinner label="Initializing Financial Intelligence Workstation..." />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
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
  const eurEgp = liveTicks?.fx.eurEgp ?? overview.macroHighlights.find((m) => m.name === 'EUR / EGP')?.value;
  const liveCbePolicy = overview.cbePolicy ?? cbePolicy;
  const cbeDep =
    liveCbePolicy?.depositRatePct ??
    overview.macroHighlights.find((m) => m.name.toLowerCase().includes('deposit'))?.value ??
    20.0;
  const cbeLend =
    liveCbePolicy?.lendingRatePct ??
    overview.macroHighlights.find((m) => m.name.toLowerCase().includes('lending'))?.value ??
    21.0;
  const cbeSpread = Number((cbeLend - cbeDep).toFixed(2));

  const calcPct = (latest?: number | null, prev?: number | null): number | null =>
    latest && prev && prev > 0 ? Number((((latest - prev) / prev) * 100).toFixed(2)) : null;

  const egx70Tick = liveTicks?.indices?.EGX70;
  const egx70Close =
    (activeSched.isOpen ? egx70Tick?.price : undefined) ??
    overview.egx70Latest?.close ??
    egx70Tick?.price ??
    overview.egx0Feed?.indices.find((i) => i.name.includes('70'))?.close ??
    15979.8;
  const egx70Pct =
    (activeSched.isOpen ? egx70Tick?.changePct : undefined) ??
    calcPct(overview.egx70Latest?.close, overview.egx70Prev?.close) ??
    egx70Tick?.changePct ??
    overview.egx0Feed?.indices.find((i) => i.name.includes('70'))?.dayPct ??
    0;

  const egx100Tick = liveTicks?.indices?.EGX100;
  const egx100Close =
    (activeSched.isOpen ? egx100Tick?.price : undefined) ??
    overview.egx100Latest?.close ??
    egx100Tick?.price ??
    overview.egx0Feed?.indices.find((i) => i.name.includes('100'))?.close ??
    21485.2;
  const egx100Pct =
    (activeSched.isOpen ? egx100Tick?.changePct : undefined) ??
    calcPct(overview.egx100Latest?.close, overview.egx100Prev?.close) ??
    egx100Tick?.changePct ??
    overview.egx0Feed?.indices.find((i) => i.name.includes('100'))?.dayPct ??
    0;

  const openStock = (s: StockSnapshot) => {
    setSelectedSymbol(s.symbol);
    navigate('/stocks');
  };

  const conclusion = marketRegion === 'EGX' ? sessionReport?.conclusion : null;
  const marketTz = activeSched.timezoneShort;

  const panelHandlers = (panelId: WorkspacePanelId) => ({
    customizing,
    onMoveUp: () => moveWorkspacePanel(panelId, 'UP'),
    onMoveDown: () => moveWorkspacePanel(panelId, 'DOWN'),
    onHide: () => toggleWorkspacePanel(panelId),
  });

  const renderPanel = (panelId: WorkspacePanelId) => {
    switch (panelId) {
      case 'KPI_STRIP':
        return (
          <WorkstationPanel
            key={panelId}
            title={
              <>
                <Activity className="w-3.5 h-3.5 text-sky-500" />
                <span>{isAr ? 'مؤشرات السوق القياسية' : 'Market Telemetry Strip'}</span>
              </>
            }
            source={`${regionProfile.exchangeName} Live`}
            timestamp={overview.asOfDate}
            timezone={marketTz}
            unitLabel={currency}
            bodyClassName="p-3"
            {...panelHandlers(panelId)}
          >
            {marketRegion === 'EGX' ? (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
                <button
                  type="button"
                  onClick={() => setIndexSymbol('EGX30.INDX')}
                  className={`text-start p-2.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)] hover:border-sky-500/50 ${
                    indexSymbol === 'EGX30.INDX' ? 'border-t-2 border-t-sky-500' : ''
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    <span className="font-semibold uppercase">{isAr ? 'مؤشر EGX 30' : 'EGX 30'}</span>
                    <span className={activeSched.isOpen ? 'text-emerald-500 font-bold' : ''}>
                      {activeSched.isOpen ? 'LIVE' : 'CLOSE'}
                    </span>
                  </div>
                  <div className="text-base font-mono font-bold mt-1 tabular-nums">
                    {(overview.egx30Latest?.close ?? 31450).toLocaleString('en-US', { maximumFractionDigits: 2 })}
                  </div>
                  <div className="mt-0.5 text-[11px]">
                    <DirectionalValue value={egxChangePct} formatted={`${formatSignedPct(egxChangePct)} (1D)`} />
                  </div>
                </button>

                <div
                  className={`p-2.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)] ${
                    indexSymbol === 'EGX70.INDX' || indexSymbol === 'EGX100.INDX' ? 'border-t-2 border-t-sky-500' : ''
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    <button type="button" onClick={() => setIndexSymbol('EGX70.INDX')} className="font-semibold hover:text-sky-500">
                      EGX 70
                    </button>
                    <button type="button" onClick={() => setIndexSymbol('EGX100.INDX')} className="hover:text-sky-500">
                      EGX 100
                    </button>
                  </div>
                  <div className="flex items-baseline justify-between gap-1 mt-1">
                    <span className="text-base font-mono font-bold tabular-nums">
                      {egx70Close.toLocaleString('en-US', { maximumFractionDigits: 1 })}
                    </span>
                    <DirectionalValue value={egx70Pct} formatted={formatSignedPct(egx70Pct)} className="text-[10.5px]" />
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[10.5px] font-mono mt-0.5 text-slate-500 dark:text-slate-400">
                    <span className="tabular-nums">100: {egx100Close.toLocaleString('en-US', { maximumFractionDigits: 0 })}</span>
                    <DirectionalValue value={egx100Pct} formatted={formatSignedPct(egx100Pct)} />
                  </div>
                </div>

                <div className="p-2.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)]">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    <span className="font-semibold uppercase">{isAr ? 'السيولة' : 'Turnover'}</span>
                    <span className="text-sky-500">{currency}</span>
                  </div>
                  <div className="text-base font-mono font-bold mt-1 tabular-nums truncate">
                    {formatRegionalCompact(overview.totalTurnoverEGP, 'EGP', currency, usdEgp)}
                  </div>
                  <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {overview.advancers + overview.decliners} {isAr ? 'سهماً' : 'active equities'}
                  </div>
                </div>

                <div className="p-2.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)]">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    <span className="font-semibold uppercase">USD / EGP</span>
                    <span className="text-amber-500">FX Spot</span>
                  </div>
                  <div className="text-base font-mono font-bold mt-1 tabular-nums">
                    {usdEgp.toFixed(4)}
                  </div>
                  <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate tabular-nums">
                    {eurEgp ? `EUR/EGP ${eurEgp.toFixed(4)}` : 'Official FX'}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/economic')}
                  className="text-start p-2.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)] hover:border-sky-500/50"
                >
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    <span className="font-semibold uppercase">{isAr ? 'فائدة المركزي' : 'CBE Policy'}</span>
                    <span>O/N</span>
                  </div>
                  <div className="text-base font-mono font-bold mt-1 tabular-nums">
                    {cbeDep.toFixed(2)}% <span className="text-xs text-slate-400">/ {cbeLend.toFixed(2)}%</span>
                  </div>
                  <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {isAr ? `الهامش ${cbeSpread.toFixed(2)}%` : `Spread ${cbeSpread.toFixed(2)}%`}
                  </div>
                </button>

                <div className="p-2.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)]">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    <span className="font-semibold uppercase">{isAr ? 'اتساع السوق' : 'Breadth'}</span>
                    <span>Adv/Dec</span>
                  </div>
                  <div className="text-base font-mono font-bold mt-1 tabular-nums">
                    <span className="text-emerald-500">▲ {overview.advancers}</span>{' '}
                    <span className="text-slate-500">/</span>{' '}
                    <span className="text-rose-500">▼ {overview.decliners}</span>
                  </div>
                  <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                    {stocks.length} {isAr ? 'أداة مالية' : 'tracked'}
                  </div>
                </div>
              </div>
            ) : (
              (() => {
                const m = INTERNATIONAL_MARKETS[marketRegion] ?? INTERNATIONAL_MARKETS.US;
                const leader = stocks[0] ?? m.stocks[0];
                const policyRates: Record<MarketRegion, { label: string; rate: string }> = {
                  EGX: { label: 'CBE Policy', rate: `${cbeDep.toFixed(2)}% / ${cbeLend.toFixed(2)}%` },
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

                return (
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setIndexSymbol(m.mainIndexSymbol)}
                      className="text-start p-2.5 rounded border border-[var(--border-hairline)] border-t-2 border-t-sky-500 bg-[var(--surface-elevated)]"
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        <span className="font-semibold uppercase truncate">{m.mainIndexName}</span>
                        <span className={activeSched.isOpen ? 'text-emerald-500 font-bold' : ''}>
                          {activeSched.isOpen ? 'LIVE' : 'CLOSE'}
                        </span>
                      </div>
                      <div className="text-base font-mono font-bold mt-1 tabular-nums truncate">
                        {activeIndexClose.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                      <div className="mt-0.5 text-[11px]">
                        <DirectionalValue value={activeIndexChangePct} formatted={formatSignedPct(activeIndexChangePct)} />
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => leader && openStock(leader)}
                      className="text-start p-2.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)] hover:border-sky-500/50"
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        <span className="font-semibold uppercase">{isAr ? 'القيادي' : 'Leader'}</span>
                        <span className="text-sky-500">{leader?.code}</span>
                      </div>
                      <div className="text-base font-mono font-bold mt-1 tabular-nums truncate">
                        {formatRegionalPrice(leader?.close ?? 0, leader?.currency ?? m.currencyCode, currency, usdEgp)}
                      </div>
                      <div className="mt-0.5 text-[11px]">
                        <DirectionalValue value={leader?.changePercent ?? 0} formatted={formatSignedPct(leader?.changePercent ?? 0)} />
                      </div>
                    </button>

                    <div className="p-2.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)]">
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        <span className="font-semibold uppercase">{isAr ? 'السيولة' : 'Turnover'}</span>
                        <span className="text-sky-500">{currency}</span>
                      </div>
                      <div className="text-base font-mono font-bold mt-1 tabular-nums truncate">
                        {formatRegionalCompact(
                          stocks.reduce((sum, st) => sum + (st.dollarVolume ?? 0), 0) || overview.totalTurnoverEGP,
                          m.currencyCode,
                          currency,
                          usdEgp,
                        )}
                      </div>
                      <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                        {stocks.length.toLocaleString()} {isAr ? 'شركة' : 'Equities'}
                      </div>
                    </div>

                    <div className="p-2.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)]">
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        <span className="font-semibold uppercase">{isAr ? 'الصرف' : 'FX Cross'}</span>
                        <span className="text-amber-500">{m.currencyCode}/{currency}</span>
                      </div>
                      <div className="text-base font-mono font-bold mt-1 tabular-nums truncate">
                        {currency === m.currencyCode
                          ? convertBetweenCurrencies(1, 'USD', currency, usdEgp).toFixed(currency === 'JPY' ? 1 : 3)
                          : convertBetweenCurrencies(1, m.currencyCode, currency, usdEgp).toFixed(3)}
                      </div>
                      <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        USD/EGP: {usdEgp.toFixed(2)}
                      </div>
                    </div>

                    <div className="p-2.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)]">
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        <span className="font-semibold uppercase truncate">{pol.label}</span>
                        <span>Rate</span>
                      </div>
                      <div className="text-base font-mono font-bold mt-1 tabular-nums">{pol.rate}</div>
                      <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                        {isAr ? 'السياسة النقدية' : 'Monetary Policy'}
                      </div>
                    </div>

                    <div className="p-2.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)]">
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        <span className="font-semibold uppercase">{isAr ? 'الاتساع' : 'Breadth'}</span>
                        <span>Adv/Dec</span>
                      </div>
                      <div className="text-base font-mono font-bold mt-1 tabular-nums">
                        <span className="text-emerald-500">▲ {adv}</span>{' '}
                        <span className="text-slate-500">/</span>{' '}
                        <span className="text-rose-500">▼ {dec}</span>
                      </div>
                      <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                        {adv + dec > 0 ? Math.round((adv / (adv + dec)) * 100) : 50}% {isAr ? 'صاعد' : 'Bullish'}
                      </div>
                    </div>
                  </div>
                );
              })()
            )}
          </WorkstationPanel>
        );

      case 'HERO_CHART':
        return (
          <WorkstationPanel
            key={panelId}
            className="xl:col-span-2"
            title={
              <>
                <CompanyLogo
                  code={indexSymbol.replace(/\.(EGX|INDX|FOREX|US|SR|DFM|ADX|SS|SZ|HK|NS|BO|ND|T|NAG|FSE|SAP|L)$/, '')}
                  symbol={indexSymbol}
                  name={activeHeroStock?.name ?? regionProfile.mainIndexName}
                  logoid={activeHeroStock?.logoid}
                  size="xs"
                />
                <span>{isAr ? `المسار اليومي — ${indexSymbol}` : `${indexSymbol} Trajectory`}</span>
              </>
            }
            subtitle={
              isAr
                ? `سلسلة أسعار تاريخية ومباشرة (${regionProfile.exchangeName})`
                : `OHLCV candlestick trajectory (${regionProfile.exchangeName})`
            }
            actions={
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <StockSearchBar
                  mode="selector"
                  value={indexSymbol}
                  onSelect={setIndexSymbol}
                  includeBenchmarks={true}
                  className="w-44 sm:w-52"
                />
                {Array.from(
                  new Set(
                    [
                      regionProfile.mainIndexSymbol,
                      marketRegion === 'EGX' ? 'EGX70.INDX' : null,
                      marketRegion === 'EGX' ? 'EGX100.INDX' : null,
                      marketRegion === 'US' ? 'NDX.INDX' : null,
                      stocks[0]?.symbol ?? regionProfile.stocks[0]?.symbol,
                    ].filter((x): x is string => Boolean(x)),
                  ),
                )
                  .slice(0, marketRegion === 'EGX' ? 4 : 3)
                  .map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => setIndexSymbol(sym)}
                      className={`px-2 py-0.5 rounded border text-[11px] font-mono ${
                        indexSymbol === sym
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'border-[var(--border-hairline)] text-slate-600 dark:text-slate-300'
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
                  className="px-2 py-0.5 rounded border border-[var(--border-hairline)] text-sky-600 dark:text-sky-400 hover:bg-[var(--surface-hover)] text-[11px] font-mono"
                >
                  {isAr ? 'التحليل الفني' : 'Pro Chart'}
                </button>
              </div>
            }
            source={`${liveMergedHeroBars[liveMergedHeroBars.length - 1]?.source ?? barSource} (${indexSymbol})`}
            timestamp={liveMergedHeroBars[liveMergedHeroBars.length - 1]?.date ?? overview.asOfDate}
            timezone={marketTz}
            unitLabel={indexSymbol.includes('INDX') ? 'PTS' : regionProfile.currencyCode}
            bodyClassName="p-2.5"
            {...panelHandlers(panelId)}
          >
            <LightweightPriceChart
              bars={liveMergedHeroBars}
              symbol={indexSymbol}
              chartStyle="CANDLESTICK"
              nativeCurrency={indexSymbol.includes('INDX') ? currency : regionProfile.currencyCode}
              height={320}
            />
          </WorkstationPanel>
        );

      case 'SECTOR_CHART':
        return (
          <WorkstationPanel
            key={panelId}
            title={isAr ? 'أداء القطاعات اليومي' : 'Sector 1D Dispersion'}
            subtitle={
              isAr
                ? `أبرز ${(overview.sectors ?? []).slice(0, 10).length} قطاعات`
                : `Top ${(overview.sectors ?? []).slice(0, 10).length} ${regionProfile.countryName} sectors`
            }
            source={`${marketRegion}_Sectors`}
            timestamp={overview.asOfDate}
            timezone={marketTz}
            unitLabel="% Change"
            bodyClassName="p-2"
            {...panelHandlers(panelId)}
          >
            <EChartBox option={sectorChartOpt} height={320} />
          </WorkstationPanel>
        );

      case 'MARKET_HEATMAP':
        return (
          <WorkstationPanel
            key={panelId}
            className="xl:col-span-3"
            title={
              <>
                <LayoutGrid className="w-3.5 h-3.5 text-sky-500" />
                <span>{isAr ? 'خريطة حرارة السوق حسب الوزن' : 'Market Cap & Liquidity Heatmap'}</span>
              </>
            }
            subtitle={
              isAr
                ? 'مرتبة حسب القيمة السوقية والسيولة — اضغط على أي سهم لفتح محطة التداول'
                : 'Weighted by capitalization & turnover — click any block to inspect in Trading Workstation'
            }
            actions={
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <select
                  aria-label="Heatmap sector filter"
                  value={heatmapSector}
                  onChange={(e) => setHeatmapSector(e.target.value)}
                  className="px-2 py-0.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-panel)] text-slate-700 dark:text-slate-200 max-w-[160px]"
                >
                  {heatmapSectors.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec === 'ALL' ? (isAr ? 'كل القطاعات' : 'All Sectors') : isAr ? translateSectorAr(sec) : sec}
                    </option>
                  ))}
                </select>
                <div className="inline-flex border border-[var(--border-hairline)] rounded overflow-hidden font-mono">
                  {(['1D', '5D'] as const).map((tf) => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => setHeatmapTf(tf)}
                      className={`px-2 py-0.5 ${
                        heatmapTf === tf
                          ? 'bg-sky-600 text-white font-semibold'
                          : 'text-slate-500 dark:text-slate-300'
                      }`}
                    >
                      {tf}
                    </button>
                  ))}
                </div>
              </div>
            }
            source={`${marketRegion} Equities Screener`}
            timestamp={overview.asOfDate}
            timezone={marketTz}
            unitLabel={`${heatmapTf} %`}
            bodyClassName="p-3"
            {...panelHandlers(panelId)}
          >
            {heatmapTiles.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 font-mono">
                {isAr ? 'لا توجد بيانات متاحة للقطاع المحدد.' : 'No equities matched the selected sector filter.'}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-1.5">
                {heatmapTiles.map((tile, idx) => {
                  const pct = heatmapTf === '5D' ? tile.change5dPct : tile.changePct;
                  const toneClass =
                    tile.bucket === 'STRONG_UP'
                      ? 'bg-emerald-900/80 border-emerald-500/50 text-emerald-100'
                      : tile.bucket === 'UP'
                        ? 'bg-emerald-950/75 border-emerald-500/35 text-emerald-200'
                        : tile.bucket === 'STRONG_DOWN'
                          ? 'bg-rose-900/80 border-rose-500/50 text-rose-100'
                          : tile.bucket === 'DOWN'
                            ? 'bg-rose-950/75 border-rose-500/35 text-rose-200'
                            : 'bg-slate-800/85 border-slate-600/40 text-slate-200';
                  const spanLarge = idx < 2 || tile.weightSharePct >= 10;
                  return (
                    <button
                      key={tile.symbol}
                      type="button"
                      onClick={() => {
                        setSelectedSymbol(tile.symbol);
                        navigate('/stocks');
                      }}
                      className={`text-start p-2 rounded border hover:brightness-110 transition-none flex flex-col justify-between min-h-[68px] ${
                        spanLarge ? 'col-span-2' : 'col-span-1'
                      } ${toneClass}`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[10.5px] font-mono font-bold">
                        <span className="truncate">{tile.code}</span>
                        <span className="shrink-0">
                          {pct > 0.05 ? '▲' : pct < -0.05 ? '▼' : '•'} {formatSignedPct(pct)}
                        </span>
                      </div>
                      <div className="text-[10px] opacity-80 truncate">
                        {isAr && tile.nameAr ? tile.nameAr : tile.name}
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-mono opacity-90 tabular-nums mt-0.5">
                        <span>{formatRegionalPrice(tile.close, tile.currency, currency, usdEgp)}</span>
                        <span>{tile.weightSharePct.toFixed(1)}% wt</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </WorkstationPanel>
        );

      case 'TOP_MOVERS':
        return (
          <WorkstationPanel
            key={panelId}
            title={isAr ? 'الأكثر تحركاً (صعوداً وهبوطاً)' : 'Top Daily Movers'}
            source={`${marketRegion} Exchange Tape`}
            timestamp={overview.asOfDate}
            timezone={marketTz}
            unitLabel={currency}
            {...panelHandlers(panelId)}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[var(--surface-elevated)] text-slate-500 dark:text-slate-400 border-b border-[var(--border-hairline)]">
                  <tr>
                    <th className="text-start px-3 py-2 font-medium">{isAr ? 'الرمز' : 'Symbol'}</th>
                    <th className="text-start px-3 py-2 font-medium">{isAr ? 'القطاع' : 'Sector'}</th>
                    <th className="text-end px-3 py-2 font-medium">{isAr ? `الإغلاق` : `Price`}</th>
                    <th className="text-end px-3 py-2 font-medium">1D %</th>
                    <th className="text-end px-3 py-2 font-medium">Rel Vol</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {Array.from(
                    new Map(
                      [...overview.topGainers.slice(0, 4), ...overview.topLosers.slice(0, 4)].map((s) => [s.symbol, s]),
                    ).values(),
                  )
                    .slice(0, 8)
                    .map((s) => (
                      <tr
                        key={s.symbol}
                        onClick={() => openStock(s)}
                        className="hover:bg-[var(--surface-hover)] cursor-pointer"
                      >
                        <td className="px-3 py-1.5 font-mono font-semibold text-sky-600 dark:text-sky-400">
                          <div className="flex items-center gap-2">
                            <CompanyLogo code={s.code} symbol={s.symbol} logoid={s.logoid} size="xs" />
                            <span>{s.symbol}</span>
                          </div>
                        </td>
                        <td className="px-3 py-1.5 text-slate-600 dark:text-slate-300 truncate max-w-[130px]">
                          {isAr ? translateSectorAr(s.sector) : s.sector}
                        </td>
                        <td className="px-3 py-1.5 text-end font-mono tabular-nums">
                          {formatRegionalPrice(s.close, s.currency, currency, usdEgp)}
                        </td>
                        <td className="px-3 py-1.5 text-end">
                          <DirectionalValue value={s.changePercent} formatted={formatSignedPct(s.changePercent)} />
                        </td>
                        <td className="px-3 py-1.5 text-end font-mono tabular-nums">
                          {s.relVolume ? `${s.relVolume.toFixed(2)}x` : '—'}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </WorkstationPanel>
        );

      case 'MOST_ACTIVE':
        return (
          <WorkstationPanel
            key={panelId}
            title={
              isAr
                ? 'الأسهم الأكثر تداولاً بالسيولة'
                : viewMode === 'research'
                  ? 'Highest Turnover & Liquidity'
                  : 'Most Active by Turnover'
            }
            source={`${marketRegion} Liquidity Feed`}
            timestamp={overview.asOfDate}
            timezone={marketTz}
            unitLabel={currency}
            {...panelHandlers(panelId)}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[var(--surface-elevated)] text-slate-500 dark:text-slate-400 border-b border-[var(--border-hairline)]">
                  <tr>
                    <th className="text-start px-3 py-2 font-medium">{isAr ? 'الرمز' : 'Symbol'}</th>
                    <th className="text-end px-3 py-2 font-medium">{isAr ? `السعر` : `Price`}</th>
                    <th className="text-end px-3 py-2 font-medium">{isAr ? `السيولة` : 'Turnover'}</th>
                    <th className="text-end px-3 py-2 font-medium">5D %</th>
                    <th className="text-end px-3 py-2 font-medium">Rel Vol</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {overview.mostActiveTurnover.slice(0, 8).map((s) => (
                    <tr
                      key={s.symbol}
                      onClick={() => openStock(s)}
                      className="hover:bg-[var(--surface-hover)] cursor-pointer"
                    >
                      <td className="px-3 py-1.5 font-mono font-semibold text-sky-600 dark:text-sky-400">
                        <div className="flex items-center gap-2">
                          <CompanyLogo code={s.code} symbol={s.symbol} logoid={s.logoid} size="xs" />
                          <span>{s.symbol}</span>
                        </div>
                      </td>
                      <td className="px-3 py-1.5 text-end font-mono tabular-nums">
                        {formatRegionalPrice(s.close, s.currency, currency, usdEgp)}
                      </td>
                      <td className="px-3 py-1.5 text-end font-mono tabular-nums">
                        {formatRegionalCompact(s.dollarVolume, s.currency, currency, usdEgp)}
                      </td>
                      <td className="px-3 py-1.5 text-end">
                        <DirectionalValue value={s.change5dPercent} formatted={formatSignedPct(s.change5dPercent)} />
                      </td>
                      <td className="px-3 py-1.5 text-end font-mono tabular-nums">
                        {s.relVolume ? `${s.relVolume.toFixed(2)}x` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </WorkstationPanel>
        );

      case 'INTELLIGENCE_FEED':
        return (
          <WorkstationPanel
            key={panelId}
            className="xl:col-span-3"
            title={
              <>
                <BellRing className="w-3.5 h-3.5 text-amber-500" />
                <span>{isAr ? 'مركز الذكاء المالي والإشارات المرصودة' : 'Financial Intelligence Feed'}</span>
              </>
            }
            subtitle={
              isAr
                ? 'رصد كمي آلي للتحركات غير الاعتيادية — نتائج غير مضمونة ومسندة بالمصادر'
                : 'Quantitative anomaly & event monitoring linked to news wires (probabilistic, never guaranteed)'
            }
            actions={
              <button
                type="button"
                onClick={() => navigate('/alerts')}
                className="text-xs font-mono text-sky-600 dark:text-sky-400 hover:underline"
              >
                {isAr ? 'فتح مركز الإشارات ←' : 'Full Intelligence & Alerts →'}
              </button>
            }
            source="FMIP Intelligence Layer"
            timestamp={overview.asOfDate}
            timezone={marketTz}
            unitLabel="Confidence %"
            {...panelHandlers(panelId)}
          >
            {intelligenceFeed.length === 0 ? (
              <div className="p-4 text-xs text-slate-500 font-mono">
                {isAr ? 'لم يتم رصد شذوذ إحصائي حاد في الجلسة الحالية.' : 'No quantitative anomalies triggered in active session.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--border-hairline)]">
                {intelligenceFeed.map((sig) => (
                  <div key={sig.id} className="p-3 space-y-1.5 border-b border-[var(--border-hairline)]">
                    <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSymbol(sig.symbol);
                          navigate('/stocks');
                        }}
                        className="font-bold text-sky-600 dark:text-sky-400 hover:underline"
                      >
                        {sig.symbol}
                      </button>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          sig.impactLevel === 'HIGH'
                            ? 'bg-rose-500/15 text-rose-500'
                            : sig.impactLevel === 'MEDIUM'
                              ? 'bg-amber-500/15 text-amber-500'
                              : 'bg-slate-500/15 text-slate-400'
                        }`}
                      >
                        {sig.impactLevel} · {sig.confidencePct}%
                      </span>
                    </div>
                    <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                      {sig.classification.replace(/_/g, ' ')} — {sig.metricLabel}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                      {sig.supportingEvidence}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </WorkstationPanel>
        );

      case 'NEWS_WIRE':
        return (
          <WorkstationPanel
            key={panelId}
            className="xl:col-span-3"
            title={
              <>
                <Newspaper className="w-3.5 h-3.5 text-sky-500" />
                <span>
                  {isAr
                    ? `${regionProfile.flag} موجز أخبار ${regionProfile.countryNameAr}`
                    : `${regionProfile.flag} ${regionProfile.countryName} News Wire`}
                </span>
              </>
            }
            actions={
              <button
                type="button"
                onClick={() => navigate('/news')}
                className="text-xs font-mono text-sky-600 dark:text-sky-400 hover:underline"
              >
                {isAr ? 'كامل الأخبار ←' : `Full ${marketRegion} Wire →`}
              </button>
            }
            source={newsSources.slice(0, 3).join(' · ') || `${marketRegion} Wires`}
            timestamp={overview.asOfDate}
            timezone={marketTz}
            {...panelHandlers(panelId)}
          >
            {newsLoading && news.length === 0 ? (
              <div className="p-4 text-xs text-slate-500 font-mono">
                {isAr ? `جاري تحميل أخبار ${regionProfile.countryNameAr}...` : `Loading live ${regionProfile.countryName} headlines...`}
              </div>
            ) : news.length === 0 ? (
              <div className="p-4 text-xs text-slate-500">
                {isAr ? 'لا توجد أخبار متاحة حالياً.' : 'No headlines returned for active market.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--border-hairline)]">
                {news.slice(0, 6).map((art) => (
                  <a
                    key={art.id}
                    href={art.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-3 hover:bg-[var(--surface-hover)] flex flex-col justify-between gap-2 border-b border-[var(--border-hairline)]"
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
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400">
                      <span>{formatNewsTimestamp(art.publishedAt, language)}</span>
                      <span>{art.relatedSector}</span>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </WorkstationPanel>
        );

      case 'MARKET_MECHANICS': {
        const nature = MARKET_NATURE_PROFILES[marketRegion];
        if (!conclusion && !nature) return null;
        return (
          <WorkstationPanel
            key={panelId}
            className="xl:col-span-3"
            title={
              <>
                <BookOpen className="w-3.5 h-3.5 text-sky-500" />
                <span>
                  {isAr
                    ? `بنية السوق والخلاصة اليومية — ${regionProfile.countryNameAr}`
                    : `Session Conclusion & ${regionProfile.countryName} Market Mechanics`}
                </span>
              </>
            }
            source={`${regionProfile.exchangeName} Rulebook`}
            timestamp={overview.asOfDate}
            timezone={marketTz}
            bodyClassName="p-3.5"
            {...panelHandlers(panelId)}
          >
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {conclusion && (
                <div className="space-y-2 border-b xl:border-b-0 xl:border-e border-[var(--border-hairline)] pb-3 xl:pb-0 xl:pe-4">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <FileCheck2 className="w-3.5 h-3.5 text-sky-500" />
                      {isAr ? 'الخلاصة اليومية للسوق' : 'Daily Session Conclusion'}
                    </span>
                    <button
                      type="button"
                      onClick={() => navigate('/reports')}
                      className="text-sky-600 dark:text-sky-400 hover:underline font-mono text-[11px]"
                    >
                      {isAr ? 'تقارير PDF ←' : 'PDF Reports →'}
                    </button>
                  </div>
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-200 leading-relaxed">
                    {isAr ? conclusion.headlineAr : conclusion.headlineEn}
                  </p>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {(isAr ? conclusion.conclusionPointsAr : conclusion.conclusionPointsEn)
                      .slice(0, 3)
                      .map((pt, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="font-mono text-[10.5px] font-bold text-sky-500 shrink-0">0{idx + 1}</span>
                          <span>{pt}</span>
                        </li>
                      ))}
                  </ul>
                </div>
              )}

              {nature && (
                <div className={`space-y-2 ${!conclusion ? 'xl:col-span-2' : ''}`}>
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>{isAr ? `قواعد التداول (${regionProfile.countryNameAr})` : `${regionProfile.exchangeName} Rules`}</span>
                    <button
                      type="button"
                      onClick={() => navigate('/markets')}
                      className="text-sky-600 dark:text-sky-400 hover:underline font-mono text-[11px]"
                    >
                      {isAr ? 'دليل البورصات ←' : 'All Markets →'}
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {isAr ? nature.overviewAr : nature.overviewEn}
                  </p>
                  <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
                    <div>
                      <span className="text-[10px] font-mono uppercase text-slate-400 block">
                        {isAr ? 'دورة التسوية' : 'Settlement'}
                      </span>
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {nature.settlementCycle}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-mono uppercase text-slate-400 block">
                        {isAr ? 'الحدود السعرية' : 'Price Limits'}
                      </span>
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                        {isAr ? nature.priceLimitRuleAr : nature.priceLimitRuleEn}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </WorkstationPanel>
        );
      }

      default:
        return null;
    }
  };

  return (
    <div className="space-y-3.5 w-full max-w-full overflow-x-hidden">
      {/* Workspace Configuration & Exchange Bar */}
      <div className="fmip-panel p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Clock className="w-3.5 h-3.5 text-sky-500 shrink-0" />
            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
              {isAr
                ? `${regionProfile.countryNameAr} · ${activeSched.localTimeStr} ${activeSched.timezoneShort}`
                : `${regionProfile.flag} ${regionProfile.exchangeName} · ${activeSched.localTimeStr} ${activeSched.timezoneShort}`}
            </span>
            <span
              className={`font-mono text-[10.5px] font-bold ${
                activeSched.isOpen ? 'text-emerald-500' : 'text-amber-500'
              }`}
            >
              {isAr ? activeSched.statusLabelAr : activeSched.statusLabelEn}
            </span>
            <span className="hidden md:inline font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              · {isAr ? activeSched.nextEventLabelAr : activeSched.nextEventLabelEn}
            </span>
          </div>

          {/* Modular Workspace Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Active workstation layout"
              value={activeWorkspace.id}
              onChange={(e) => setActiveWorkspaceId(e.target.value)}
              className="px-2 py-1 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[11px] font-medium"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {isAr ? ws.nameAr : ws.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setCustomizing((v) => !v)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-mono ${
                customizing
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-slate-600 dark:text-slate-300'
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>{isAr ? 'تخصيص اللوحات' : 'Customize'}</span>
            </button>
            <button
              type="button"
              onClick={duplicateActiveWorkspace}
              title={isAr ? 'نسخ مساحة العمل' : 'Duplicate workspace'}
              className="p-1 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-slate-500 hover:text-sky-500"
              aria-label="Duplicate workspace"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={resetActiveWorkspace}
              title={isAr ? 'استعادة الإعدادات الافتراضية' : 'Reset workspaces'}
              className="p-1 rounded border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-slate-500 hover:text-amber-500"
              aria-label="Reset workspaces"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Panel Toggle Drawer when Customizing */}
        {customizing && (
          <div className="pt-2 border-t border-[var(--border-hairline)] flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="font-mono uppercase text-[10px] text-slate-500 me-1">
              {isAr ? 'اللوحات الظاهرة:' : 'Active Panels:'}
            </span>
            {ALL_WORKSPACE_PANELS.map((p) => {
              const enabled = activeWorkspace.panels.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggleWorkspacePanel(p.id)}
                  className={`px-2 py-0.5 rounded border font-mono ${
                    enabled
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'border-[var(--border-hairline)] text-slate-500 dark:text-slate-400 bg-[var(--surface-elevated)]'
                  }`}
                >
                  {enabled ? '✓ ' : '+ '}
                  {isAr ? p.labelAr : p.labelEn}
                </button>
              );
            })}
          </div>
        )}

        {/* 9-Exchange Selector Strip */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--border-hairline)]">
          <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-wider text-slate-500 me-1">
            <Globe2 className="w-3.5 h-3.5 text-sky-500" />
            <span>{isAr ? 'البورصة:' : 'Market:'}</span>
          </span>
          {([
            { id: 'EGX', flag: '🇪🇬', label: 'Egypt EGX', labelAr: 'مصر EGX' },
            { id: 'US', flag: '🇺🇸', label: 'Wall St', labelAr: 'وول ستريت' },
            { id: 'SA', flag: '🇸🇦', label: 'Tadawul', labelAr: 'تداول' },
            { id: 'UAE', flag: '🇦🇪', label: 'UAE', labelAr: 'الإمارات' },
            { id: 'CN', flag: '🇨🇳', label: 'China', labelAr: 'الصين' },
            { id: 'HK', flag: '🇭🇰', label: 'HKEX', labelAr: 'هونغ كونغ' },
            { id: 'JP', flag: '🇯🇵', label: 'Tokyo TSE', labelAr: 'طوكيو' },
            { id: 'IN', flag: '🇮🇳', label: 'India NSE', labelAr: 'الهند' },
            { id: 'UK', flag: '🇬🇧', label: 'London LSE', labelAr: 'لندن' },
          ] as const).map((reg) => {
            const isActive = marketRegion === reg.id;
            return (
              <button
                key={reg.id}
                type="button"
                onClick={() => setMarketRegion(reg.id)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium whitespace-nowrap ${
                  isActive
                    ? 'bg-sky-600 text-white border-sky-500 font-semibold'
                    : 'border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-slate-600 dark:text-slate-300 hover:bg-[var(--surface-hover)]'
                }`}
              >
                <span>{reg.flag}</span>
                <span>{isAr ? reg.labelAr : reg.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Modular Workspace Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3.5">
        {activeWorkspace.panels.map((pid) => {
          const wide =
            pid === 'KPI_STRIP' ||
            pid === 'MARKET_HEATMAP' ||
            pid === 'INTELLIGENCE_FEED' ||
            pid === 'NEWS_WIRE' ||
            pid === 'MARKET_MECHANICS';
          if (pid === 'HERO_CHART') {
            return renderPanel(pid);
          }
          if (pid === 'SECTOR_CHART') {
            return renderPanel(pid);
          }
          if (pid === 'TOP_MOVERS' || pid === 'MOST_ACTIVE') {
            return (
              <div key={pid} className="xl:col-span-3 grid grid-cols-1 lg:grid-cols-1">
                {renderPanel(pid)}
              </div>
            );
          }
          return (
            <div key={pid} className={wide ? 'xl:col-span-3' : 'xl:col-span-1'}>
              {renderPanel(pid)}
            </div>
          );
        })}
      </div>
    </div>
  );
};
