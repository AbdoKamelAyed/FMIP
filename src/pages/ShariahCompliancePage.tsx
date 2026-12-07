import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Calculator, Search, ShieldCheck, XCircle } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import { formatRegionalPrice } from '../utils/formatters.ts';
import {
  AAOIFI_STANDARD_21_THRESHOLDS,
  computeDividendPurification,
  deriveShariahInputsFromStock,
  evaluateAaoifiStandard21,
  screenUniverseAaoifi,
  type AaoifiComplianceStatus,
  type AaoifiEvaluationResult,
} from '../engines/shariahEngine.ts';
import type { MarketRegion, StockSnapshot } from '../shared/types.ts';

const REGION_FLAGS: Record<MarketRegion, string> = {
  EGX: '🇪🇬',
  US: '🇺🇸',
  SA: '🇸🇦',
  UAE: '🇦🇪',
  CN: '🇨🇳',
  HK: '🇭🇰',
  JP: '🇯🇵',
  IN: '🇮🇳',
  UK: '🇬🇧',
};

export const ShariahCompliancePage: React.FC = () => {
  const navigate = useNavigate();
  const {
    stocks,
    baseEgxStocks,
    overview,
    liveTicks,
    marketRegion,
    currency,
    language,
    selectedSymbol,
    setSelectedSymbol,
  } = useAppStore();
  const isAr = language === 'ar';
  const usdEgp = liveTicks?.fx?.usdEgp ?? overview?.usdEgpRate ?? 54.07;

  const [scope, setScope] = useState<'ACTIVE_REGION' | 'ALL_GLOBAL'>('ALL_GLOBAL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AaoifiComplianceStatus>('ALL');
  const [basisFilter, setBasisFilter] = useState<'ALL' | 'AUDITED_FILING'>('ALL');
  const [search, setSearch] = useState('');
  const [inspectedSymbol, setInspectedSymbol] = useState<string>(selectedSymbol || 'ADIB.EGX');

  // Interactive Custom AAOIFI Analyst Calculator & Dividend Purification
  const [useCustomRatios, setUseCustomRatios] = useState(false);
  const [customDebt, setCustomDebt] = useState<string>('12.0');
  const [customCash, setCustomCash] = useState<string>('8.5');
  const [customImpRev, setCustomImpRev] = useState<string>('1.4');
  const [customIlliquid, setCustomIlliquid] = useState<string>('68.0');
  const [sharesHeld, setSharesHeld] = useState<string>('1000');
  const [dividendPerShare, setDividendPerShare] = useState<string>('4.50');

  const mergedGlobalUniverse = useMemo(() => {
    const map = new Map<string, StockSnapshot>();
    const eqTicks = liveTicks?.equities ?? {};
    const upsert = (st: StockSnapshot) => {
      const tk = eqTicks[st.symbol];
      map.set(
        st.symbol,
        tk ? { ...st, close: tk.close, changePercent: tk.changePercent, volume: tk.volume } : st,
      );
    };
    baseEgxStocks.forEach(upsert);
    Object.values(INTERNATIONAL_MARKETS).forEach((m) => m.stocks.forEach(upsert));
    stocks.forEach(upsert);
    return Array.from(map.values());
  }, [baseEgxStocks, stocks, liveTicks]);

  const activeStocks = scope === 'ALL_GLOBAL' ? mergedGlobalUniverse : stocks;

  const screened = useMemo(() => screenUniverseAaoifi(activeStocks), [activeStocks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return screened.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (basisFilter === 'AUDITED_FILING' && r.dataBasis !== 'AUDITED_FILING') return false;
      if (q) {
        const hay = `${r.symbol} ${r.code} ${r.name} ${r.nameAr} ${r.sector} ${r.region}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [screened, statusFilter, basisFilter, search]);

  const stats = useMemo(() => {
    const compliant = screened.filter((r) => r.status === 'COMPLIANT').length;
    const review = screened.filter((r) => r.status === 'REVIEW_REQUIRED').length;
    const nonCompliant = screened.filter((r) => r.status === 'NON_COMPLIANT').length;
    const audited = screened.filter((r) => r.dataBasis === 'AUDITED_FILING').length;
    return { total: screened.length, compliant, review, nonCompliant, audited };
  }, [screened]);

  const inspectedBaseStock = useMemo(() => {
    return (
      mergedGlobalUniverse.find((s) => s.symbol === inspectedSymbol) ??
      filtered[0] ??
      mergedGlobalUniverse[0] ??
      null
    );
  }, [mergedGlobalUniverse, inspectedSymbol, filtered]);

  const inspectedEval: AaoifiEvaluationResult | null = useMemo(() => {
    const stockMatch = mergedGlobalUniverse.find(
      (s) => s.symbol === (inspectedBaseStock?.symbol ?? inspectedSymbol),
    );
    if (!stockMatch) return null;
    const baseInputs = deriveShariahInputsFromStock(stockMatch);
    if (!useCustomRatios) {
      return evaluateAaoifiStandard21(baseInputs);
    }
    return evaluateAaoifiStandard21({
      ...baseInputs,
      interestBearingDebtPct: Math.max(0, Number(customDebt) || 0),
      interestDepositsCashPct: Math.max(0, Number(customCash) || 0),
      impermissibleRevenuePct: Math.max(0, Number(customImpRev) || 0),
      illiquidAssetsPct: Math.max(0, Number(customIlliquid) || 0),
      dataBasis: 'MANUAL_OVERRIDE',
    });
  }, [
    mergedGlobalUniverse,
    inspectedBaseStock,
    inspectedSymbol,
    useCustomRatios,
    customDebt,
    customCash,
    customImpRev,
    customIlliquid,
  ]);

  const handleSelectRow = (row: AaoifiEvaluationResult) => {
    setInspectedSymbol(row.symbol);
    setUseCustomRatios(false);
    setCustomDebt(String(row.interestBearingDebtPct));
    setCustomCash(String(row.interestDepositsCashPct));
    setCustomImpRev(String(row.impermissibleRevenuePct));
    setCustomIlliquid(String(row.illiquidAssetsPct));
    if (row.estimatedAnnualDivPerShare > 0) {
      setDividendPerShare(row.estimatedAnnualDivPerShare.toFixed(2));
    }
  };

  const purificationCalc = useMemo(
    () =>
      computeDividendPurification({
        sharesHeld: Number(sharesHeld) || 0,
        dividendPerShare: Number(dividendPerShare) || 0,
        impermissibleRevenuePct: inspectedEval?.impermissibleRevenuePct ?? 0,
      }),
    [sharesHeld, dividendPerShare, inspectedEval],
  );

  const statusDonutOpt = useMemo(
    () => ({
      tooltip: { trigger: 'item' as const },
      legend: { bottom: 0, textStyle: { color: '#94A3B8', fontSize: 11 } },
      series: [
        {
          type: 'pie' as const,
          radius: ['44%', '70%'],
          center: ['50%', '43%'],
          label: {
            show: true,
            position: 'inside' as const,
            formatter: (p: { percent?: number }) => ((p.percent ?? 0) >= 6 ? `${Math.round(p.percent ?? 0)}%` : ''),
            color: '#F8FAFC',
            fontSize: 11,
            fontWeight: 'bold' as const,
          },
          labelLine: { show: false },
          data: [
            { value: stats.compliant, name: isAr ? 'متوافق (AAOIFI)' : 'Compliant', itemStyle: { color: '#10B981' } },
            { value: stats.review, name: isAr ? 'مراقبة قريبة من الحد' : 'Watch / Near Limit', itemStyle: { color: '#F59E0B' } },
            { value: stats.nonCompliant, name: isAr ? 'غير متوافق' : 'Non-Compliant', itemStyle: { color: '#EF4444' } },
          ],
        },
      ],
    }),
    [stats, isAr],
  );

  const sectorComplianceOpt = useMemo(() => {
    const bySector = new Map<string, { compliant: number; nonCompliant: number }>();
    for (const r of screened) {
      const cur = bySector.get(r.sector) ?? { compliant: 0, nonCompliant: 0 };
      if (r.status === 'NON_COMPLIANT') cur.nonCompliant++;
      else cur.compliant++;
      bySector.set(r.sector, cur);
    }
    const rows = Array.from(bySector.entries())
      .map(([sector, c]) => ({ sector, ...c, total: c.compliant + c.nonCompliant }))
      .sort((a, b) => b.compliant - a.compliant)
      .slice(0, 10);

    return {
      tooltip: { trigger: 'axis' as const },
      legend: { top: 0, textStyle: { color: '#94A3B8', fontSize: 11 } },
      grid: { left: 135, right: 20, top: 30, bottom: 24 },
      xAxis: { type: 'value' as const },
      yAxis: {
        type: 'category' as const,
        inverse: true,
        data: rows.map((r) => r.sector),
        axisLabel: { fontSize: 10, width: 125, overflow: 'truncate' as const },
      },
      series: [
        {
          name: isAr ? 'متوافق' : 'Compliant',
          type: 'bar' as const,
          stack: 'total',
          data: rows.map((r) => r.compliant),
          itemStyle: { color: '#10B981' },
        },
        {
          name: isAr ? 'غير متوافق' : 'Non-Compliant',
          type: 'bar' as const,
          stack: 'total',
          data: rows.map((r) => r.nonCompliant),
          itemStyle: { color: '#EF4444' },
        },
      ],
    };
  }, [screened, isAr]);

  const statusBadge = (status: AaoifiComplianceStatus) => {
    if (status === 'COMPLIANT') {
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{isAr ? 'متوافق شرعياً' : 'COMPLIANT'}</span>
        </span>
      );
    }
    if (status === 'REVIEW_REQUIRED') {
      return (
        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-amber-600 dark:text-amber-400">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{isAr ? 'مراجعة / قريب من الحد' : 'NEAR LIMIT'}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-rose-600 dark:text-rose-400">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{isAr ? 'غير متوافق' : 'NON-COMPLIANT'}</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Scope Controls */}
      <div className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-emerald-500/15 text-emerald-500 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base md:text-lg font-bold text-slate-900 dark:text-white">
              {isAr
                ? 'محرك التوافق الشرعي وفق معيار أيوفي (AAOIFI رقم 21)'
                : 'AAOIFI Shariah Standard No. 21 Screening Engine'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isAr
                ? 'فحص النشاط التجاري الأساسي (مع اعتماد البنوك الإسلامية) + النسب المالية الكمية وحاسبة تطهير التوزيعات عبر 9 أسواق عالمية.'
                : 'Qualitative activity screening (Islamic banking verified) + 4 quantitative balance-sheet ratios & dividend purification across 9 markets.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-[#0F172A]">
            <button
              type="button"
              onClick={() => setScope('ALL_GLOBAL')}
              className={`px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                scope === 'ALL_GLOBAL'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isAr ? 'كل الأسواق الـ 9' : 'All 9 Markets Merged'} ({mergedGlobalUniverse.length})
            </button>
            <button
              type="button"
              onClick={() => setScope('ACTIVE_REGION')}
              className={`px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                scope === 'ACTIVE_REGION'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {REGION_FLAGS[marketRegion]} {marketRegion} ({stocks.length})
            </button>
          </div>
        </div>
      </div>

      {/* AAOIFI Threshold KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isAr ? 'متوافق مع AAOIFI' : 'AAOIFI Compliant'}
          </div>
          <div className="text-xl font-mono font-bold text-emerald-500 mt-1 tabular-nums">
            {stats.compliant} / {stats.total}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
            {stats.audited} {isAr ? 'ملف مدقق' : 'audited filings'}
          </div>
        </div>
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isAr ? 'سقف الديون الربوية' : 'Max Interest Debt'}
          </div>
          <div className="text-xl font-mono font-bold text-sky-500 mt-1 tabular-nums">
            &lt; {AAOIFI_STANDARD_21_THRESHOLDS.maxDebtToMcapPct}%
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {isAr ? 'من متوسط القيمة السوقية' : 'of trailing market cap'}
          </div>
        </div>
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isAr ? 'سقف الودائع الربوية' : 'Max Interest Cash'}
          </div>
          <div className="text-xl font-mono font-bold text-sky-500 mt-1 tabular-nums">
            &lt; {AAOIFI_STANDARD_21_THRESHOLDS.maxInterestCashToMcapPct}%
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {isAr ? 'من القيمة السوقية' : 'deposits & bonds / MCap'}
          </div>
        </div>
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isAr ? 'سقف الإيراد المحرم' : 'Impermissible Rev Cap'}
          </div>
          <div className="text-xl font-mono font-bold text-amber-500 mt-1 tabular-nums">
            &lt; {AAOIFI_STANDARD_21_THRESHOLDS.maxImpermissibleRevPct}%
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {isAr ? 'مع التزام التطهير' : 'of total revenue + purge'}
          </div>
        </div>
        <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {isAr ? 'الحد الأدنى للأصول العينية' : 'Min Illiquid Assets'}
          </div>
          <div className="text-xl font-mono font-bold text-emerald-500 mt-1 tabular-nums">
            &ge; {AAOIFI_STANDARD_21_THRESHOLDS.minIlliquidAssetsPct}%
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {isAr ? 'شرط جواز تداول الأسهم' : 'tangibles / total assets'}
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartFrame
          title={isAr ? 'توزيع الامتثال لمعيار AAOIFI 21' : 'AAOIFI Standard No. 21 Universe Split'}
          subtitle={`${stats.total} equities screened across qualitative & 4 quantitative criteria`}
          footer={{
            dataSource: 'FMIP AAOIFI Shariah Engine',
            lastUpdated: overview?.asOfDate ?? '2026-12-07',
            timeframe: 'Standard No. 21',
            currency: 'COUNT',
            units: 'Equities',
            dataStatus: 'VERIFIED',
          }}
        >
          <EChartBox option={statusDonutOpt} height={270} />
        </ChartFrame>

        <ChartFrame
          title={isAr ? 'الامتثال الشرعي حسب القطاع' : 'Sector Compliance Breakdown (Top 10 Sectors)'}
          subtitle={isAr ? 'الأسهم المتوافقة مقابل المستبعدة لكل قطاع' : 'Compliant vs excluded equities by sector'}
          footer={{
            dataSource: 'FMIP AAOIFI Shariah Engine',
            lastUpdated: overview?.asOfDate ?? '2026-12-07',
            timeframe: 'Sector',
            currency: 'COUNT',
            units: 'Equities',
            dataStatus: 'VERIFIED',
          }}
        >
          <EChartBox option={sectorComplianceOpt} height={270} />
        </ChartFrame>
      </div>

      {/* Main Screener Table + Stock AAOIFI Inspector / Calculator */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg overflow-hidden flex flex-col">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search Shariah screened stocks"
                placeholder={
                  isAr
                    ? 'ابحث بالرمز أو الشركة أو القطاع...'
                    : 'Filter ticker, company, sector, or region...'
                }
                className="w-full ps-8 pe-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(
                [
                  ['ALL', isAr ? 'الكل' : 'All'],
                  ['COMPLIANT', isAr ? 'متوافق' : 'Compliant'],
                  ['REVIEW_REQUIRED', isAr ? 'قريب من الحد' : 'Watch'],
                  ['NON_COMPLIANT', isAr ? 'غير متوافق' : 'Excluded'],
                ] as const
              ).map(([st, lbl]) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded border text-[11px] font-medium whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {lbl}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setBasisFilter(basisFilter === 'ALL' ? 'AUDITED_FILING' : 'ALL')}
                className={`px-2.5 py-1 rounded border text-[11px] font-medium whitespace-nowrap ${
                  basisFilter === 'AUDITED_FILING'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {isAr ? 'البيانات المدققة فقط' : 'Audited Only'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[600px]">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="text-start px-3 py-2.5 font-medium">{isAr ? 'السهم' : 'Symbol'}</th>
                  <th className="text-start px-2 py-2.5 font-medium">{isAr ? 'الشركة' : 'Company'}</th>
                  <th className="text-start px-2 py-2.5 font-medium">{isAr ? 'الحكم الشرعي' : 'AAOIFI Status'}</th>
                  <th className="text-end px-2 py-2.5 font-medium">{isAr ? 'الديون%' : 'Debt%'}</th>
                  <th className="text-end px-2 py-2.5 font-medium">{isAr ? 'النقد%' : 'Cash%'}</th>
                  <th className="text-end px-2 py-2.5 font-medium">{isAr ? 'محرم%' : 'Imp.Rev%'}</th>
                  <th className="text-end px-2 py-2.5 font-medium">{isAr ? 'عيني%' : 'Illiq%'}</th>
                  <th className="text-end px-3 py-2.5 font-medium">{isAr ? 'الأساس' : 'Basis'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filtered.slice(0, 180).map((r) => (
                  <tr
                    key={r.symbol}
                    onClick={() => handleSelectRow(r)}
                    className={`cursor-pointer transition-colors ${
                      inspectedEval?.symbol === r.symbol
                        ? 'bg-sky-50/70 dark:bg-sky-500/10'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="px-3 py-2 font-mono font-semibold text-sky-600 dark:text-sky-400 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <CompanyLogo code={r.code} symbol={r.symbol} size="xs" />
                        <span>{REGION_FLAGS[r.region]}</span>
                        <span>{r.symbol}</span>
                      </div>
                    </td>
                    <td className="px-2 py-2 truncate max-w-[155px]">
                      {isAr && r.nameAr ? r.nameAr : r.name}
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">{statusBadge(r.status)}</td>
                    <td
                      className={`px-2 py-2 text-end font-mono tabular-nums ${
                        !r.isIslamicEntity && r.interestBearingDebtPct >= 30 ? 'text-rose-500 font-semibold' : ''
                      }`}
                    >
                      {r.interestBearingDebtPct.toFixed(1)}%
                    </td>
                    <td
                      className={`px-2 py-2 text-end font-mono tabular-nums ${
                        !r.isIslamicEntity && r.interestDepositsCashPct >= 30 ? 'text-rose-500 font-semibold' : ''
                      }`}
                    >
                      {r.interestDepositsCashPct.toFixed(1)}%
                    </td>
                    <td
                      className={`px-2 py-2 text-end font-mono tabular-nums ${
                        r.impermissibleRevenuePct >= 5 ? 'text-rose-500 font-semibold' : ''
                      }`}
                    >
                      {r.impermissibleRevenuePct.toFixed(1)}%
                    </td>
                    <td
                      className={`px-2 py-2 text-end font-mono tabular-nums ${
                        !r.isIslamicEntity && r.illiquidAssetsPct < 33 ? 'text-rose-500 font-semibold' : ''
                      }`}
                    >
                      {r.illiquidAssetsPct.toFixed(0)}%
                    </td>
                    <td className="px-3 py-2 text-end text-[11px] font-mono text-slate-400 whitespace-nowrap">
                      {r.dataBasis === 'AUDITED_FILING'
                        ? isAr ? 'مدقق' : 'Audited'
                        : isAr ? 'تقدير قطاعي' : 'Sector Proxy'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Inspector: 5-Rule Breakdown + Custom Ratio Simulator + Dividend Purification */}
        <div className="space-y-6">
          {inspectedEval && (
            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg p-5 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CompanyLogo code={inspectedEval.code} symbol={inspectedEval.symbol} size="md" />
                  <div className="min-w-0">
                    <div className="font-mono text-sm font-bold text-sky-600 dark:text-sky-400">
                      {REGION_FLAGS[inspectedEval.region]} {inspectedEval.symbol}
                    </div>
                    <div className="text-xs font-semibold truncate">
                      {isAr && inspectedEval.nameAr ? inspectedEval.nameAr : inspectedEval.name}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {formatRegionalPrice(inspectedEval.close, inspectedEval.currency, currency, usdEgp)} ·{' '}
                      {inspectedEval.sector}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSymbol(inspectedEval.symbol);
                    navigate('/stocks');
                  }}
                  className="px-2.5 py-1 text-[11px] font-medium border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  {isAr ? 'ملف السهم' : 'Stock Dossier'}
                </button>
              </div>

              <div className="flex items-center justify-between text-xs">
                <span>{statusBadge(inspectedEval.status)}</span>
                <span className="font-mono text-[11px] text-slate-400">
                  {inspectedEval.dataBasis === 'AUDITED_FILING'
                    ? 'Audited Balance Sheet'
                    : inspectedEval.dataBasis === 'MANUAL_OVERRIDE'
                      ? 'Manual Analyst Override'
                      : 'Sector Estimate'}
                </span>
              </div>

              {/* 5 AAOIFI Criteria Checklist */}
              <div className="space-y-2.5 text-xs">
                {inspectedEval.checks.map((chk) => (
                  <div
                    key={chk.id}
                    className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {isAr ? chk.labelAr : chk.labelEn}
                      </span>
                      <span
                        className={`font-mono font-bold shrink-0 ${
                          chk.passed ? 'text-emerald-500' : 'text-rose-500'
                        }`}
                      >
                        {chk.actualValuePct !== null ? `${chk.actualValuePct.toFixed(1)}%` : chk.passed ? 'PASS' : 'FAIL'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
                      <span>{isAr ? chk.noteAr : chk.noteEn}</span>
                      <span className="font-mono shrink-0 text-slate-400">({chk.thresholdLabel})</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Custom Financial Statement Override */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                <label className="flex items-center justify-between cursor-pointer font-medium">
                  <span>{isAr ? 'اختبار بيانات مالية مخصصة (أيوفي)' : 'Custom Balance Sheet Override'}</span>
                  <input
                    type="checkbox"
                    checked={useCustomRatios}
                    onChange={(e) => setUseCustomRatios(e.target.checked)}
                    className="rounded border-slate-400"
                  />
                </label>
                {useCustomRatios && (
                  <div className="grid grid-cols-2 gap-2 font-mono">
                    <label className="space-y-1">
                      <span className="text-[10px] text-slate-400 block">Debt / MCap % (&lt;30)</span>
                      <input
                        type="number"
                        step="0.1"
                        value={customDebt}
                        onChange={(e) => setCustomDebt(e.target.value)}
                        className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-slate-400 block">Cash / MCap % (&lt;30)</span>
                      <input
                        type="number"
                        step="0.1"
                        value={customCash}
                        onChange={(e) => setCustomCash(e.target.value)}
                        className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-slate-400 block">Imp. Rev % (&lt;5)</span>
                      <input
                        type="number"
                        step="0.1"
                        value={customImpRev}
                        onChange={(e) => setCustomImpRev(e.target.value)}
                        className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-slate-400 block">Illiquid % (&ge;33)</span>
                      <input
                        type="number"
                        step="0.1"
                        value={customIlliquid}
                        onChange={(e) => setCustomIlliquid(e.target.value)}
                        className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Dividend Purification Calculator */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
                  <Calculator className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{isAr ? 'حاسبة تطهير التوزيعات النقدية' : 'Dividend Purification Calculator'}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono">
                  <label className="space-y-1">
                    <span className="text-[10px] text-slate-400 block">{isAr ? 'عدد الأسهم' : 'Shares Held'}</span>
                    <input
                      type="number"
                      value={sharesHeld}
                      onChange={(e) => setSharesHeld(e.target.value)}
                      className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-slate-400 block">{isAr ? 'توزيع السهم' : 'Div / Share'}</span>
                    <input
                      type="number"
                      step="0.01"
                      value={dividendPerShare}
                      onChange={(e) => setDividendPerShare(e.target.value)}
                      className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                    />
                  </label>
                </div>
                <div className="p-3 rounded border border-emerald-500/30 bg-emerald-500/5 space-y-1 font-mono tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-500">{isAr ? 'إجمالي التوزيع:' : 'Gross Dividend:'}</span>
                    <span>{purificationCalc.grossDividend.toLocaleString()} {inspectedEval.currency}</span>
                  </div>
                  <div className="flex justify-between text-amber-500 font-semibold">
                    <span>
                      {isAr ? 'مبلغ التطهير للصدقة' : 'Charity Purge'} ({purificationCalc.purificationRatioPct}%):
                    </span>
                    <span>{purificationCalc.purificationAmount.toLocaleString()} {inspectedEval.currency}</span>
                  </div>
                  <div className="flex justify-between text-emerald-500 font-bold border-t border-emerald-500/20 pt-1">
                    <span>{isAr ? 'صافي التوزيع الحلال:' : 'Net Halal Dividend:'}</span>
                    <span>{purificationCalc.netHalalDividend.toLocaleString()} {inspectedEval.currency}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
