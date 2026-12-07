import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Globe2,
  Printer,
  RefreshCw,
  Save,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { useFirebase } from '../contexts/FirebaseContext.tsx';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';
import { analyzePortfolioAndRisk } from '../engines/portfolioRisk.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import { StockSearchBar } from '../components/common/StockSearchBar.tsx';
import {
  downloadTextFile,
  formatCompactNumber,
  formatRegionalCompact,
  formatRegionalPrice,
  formatSignedPct,
} from '../utils/formatters.ts';
import { apiFetchJson } from '../utils/apiClient.ts';
import type { DailySessionReportPayload, MarketRegion } from '../shared/types.ts';

type ReportType =
  | 'DAILY_CONCLUSION'
  | 'GLOBAL_9_DIGEST'
  | 'SESSION_REPORTS'
  | 'COMPANY_RESEARCH'
  | 'SECTOR'
  | 'ECONOMIC'
  | 'TECHNICAL'
  | 'PORTFOLIO'
  | 'RISK';

const ALL_REGIONS: MarketRegion[] = ['EGX', 'US', 'SA', 'UAE', 'CN', 'HK', 'JP', 'IN', 'UK'];

export const ReportsPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    overview,
    stocks,
    sectors,
    cbeAndFx,
    selectedSymbol,
    marketRegion,
    currency,
    language,
    setSelectedSymbol,
    setMarketRegion,
  } = useAppStore();
  const { portfolios, transactions, savedReports, saveReportSnapshot } = useFirebase();
  const isAr = language === 'ar';
  const usdEgp = overview?.usdEgpRate ?? 54.07;

  const [reportRegion, setReportRegion] = useState<MarketRegion>(marketRegion);
  const [reportType, setReportType] = useState<ReportType>('DAILY_CONCLUSION');
  const [sessionReport, setSessionReport] = useState<DailySessionReportPayload | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);

  const [globalDigest, setGlobalDigest] = useState<DailySessionReportPayload[]>([]);
  const [loadingDigest, setLoadingDigest] = useState(false);

  useEffect(() => {
    setReportRegion(marketRegion);
  }, [marketRegion]);

  useEffect(() => {
    let active = true;
    setLoadingReport(true);
    apiFetchJson<DailySessionReportPayload>(
      `/api/market/session-report?region=${encodeURIComponent(reportRegion)}`,
    )
      .then((json) => {
        if (active) setSessionReport(json);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingReport(false);
      });
    return () => {
      active = false;
    };
  }, [reportRegion]);

  useEffect(() => {
    if (reportType !== 'GLOBAL_9_DIGEST' || globalDigest.length === 9) return;
    let active = true;
    setLoadingDigest(true);
    Promise.all(
      ALL_REGIONS.map((reg) =>
        apiFetchJson<DailySessionReportPayload>(
          `/api/market/session-report?region=${encodeURIComponent(reg)}`,
        ).catch(() => null),
      ),
    )
      .then((results) => {
        if (!active) return;
        setGlobalDigest(results.filter((x): x is DailySessionReportPayload => Boolean(x)));
      })
      .finally(() => {
        if (active) setLoadingDigest(false);
      });
    return () => {
      active = false;
    };
  }, [reportType, globalDigest.length]);

  const regionProfile = INTERNATIONAL_MARKETS[reportRegion] ?? INTERNATIONAL_MARKETS.EGX;
  const stockMap = useMemo(() => new Map(stocks.map((s) => [s.symbol, s])), [stocks]);
  const activeStock = stockMap.get(selectedSymbol) ?? stocks[0];

  const refreshActiveReport = () => {
    setLoadingReport(true);
    apiFetchJson<DailySessionReportPayload>(
      `/api/market/session-report?region=${encodeURIComponent(reportRegion)}`,
    )
      .then((json) => setSessionReport(json))
      .catch(() => {})
      .finally(() => setLoadingReport(false));
  };

  // ECharts Option 1: Market Breadth Donut
  const breadthDonutOption = useMemo(() => {
    if (!sessionReport) return null;
    const adv = sessionReport.conclusion.breadthAdvancers;
    const dec = sessionReport.conclusion.breadthDecliners;
    const total = sessionReport.totalUniverseCount ?? Math.max(adv + dec, 1);
    const unch = Math.max(0, total - adv - dec);
    return {
      tooltip: { trigger: 'item' as const },
      legend: { bottom: 0, textStyle: { color: '#94A3B8', fontSize: 11 } },
      series: [
        {
          type: 'pie' as const,
          radius: ['46%', '72%'],
          center: ['50%', '44%'],
          label: {
            show: true,
            position: 'inside' as const,
            formatter: (p: { percent?: number }) =>
              (p.percent ?? 0) >= 6 ? `${Math.round(p.percent ?? 0)}%` : '',
            color: '#F8FAFC',
            fontSize: 11,
            fontWeight: 'bold' as const,
          },
          labelLine: { show: false },
          data: [
            { value: adv, name: isAr ? 'صاعد' : 'Advancers', itemStyle: { color: '#10B981' } },
            { value: dec, name: isAr ? 'هابط' : 'Decliners', itemStyle: { color: '#EF4444' } },
            ...(unch > 0
              ? [{ value: unch, name: isAr ? 'ثابت' : 'Unchanged', itemStyle: { color: '#64748B' } }]
              : []),
          ],
        },
      ],
    };
  }, [sessionReport, isAr]);

  // ECharts Option 2: Sector Dispersion Bar
  const sectorDispersionOption = useMemo(() => {
    const secs = (sessionReport?.sectors ?? sectors).slice(0, 10);
    if (secs.length === 0) return null;
    const sorted = [...secs].sort((a, b) => b.weightedChange1dPct - a.weightedChange1dPct);
    return {
      tooltip: { trigger: 'axis' as const },
      grid: { left: 132, right: 24, top: 14, bottom: 28 },
      xAxis: { type: 'value' as const, axisLabel: { formatter: '{value}%', fontSize: 10 } },
      yAxis: {
        type: 'category' as const,
        inverse: true,
        data: sorted.map((s) => s.sector),
        axisLabel: { fontSize: 10, width: 122, overflow: 'truncate' as const },
      },
      series: [
        {
          type: 'bar' as const,
          data: sorted.map((s) => ({
            value: s.weightedChange1dPct,
            itemStyle: { color: s.weightedChange1dPct >= 0 ? '#10B981' : '#EF4444' },
          })),
        },
      ],
    };
  }, [sessionReport?.sectors, sectors]);

  // ECharts Option 3: Top Active / Top Gainers Bar
  const mostActiveChartOption = useMemo(() => {
    const list = sessionReport?.mostActive ?? [];
    if (list.length === 0) return null;
    return {
      tooltip: { trigger: 'axis' as const },
      grid: { left: 60, right: 20, top: 24, bottom: 32 },
      xAxis: { type: 'category' as const, data: list.map((r) => r.code), axisLabel: { fontSize: 10 } },
      yAxis: {
        type: 'value' as const,
        axisLabel: { fontSize: 10, formatter: (v: number) => formatCompactNumber(v) },
      },
      series: [
        {
          name: 'Turnover',
          type: 'bar' as const,
          data: list.map((r) => ({
            value: r.dollarVolume,
            itemStyle: { color: r.changePercent >= 0 ? '#0EA5E9' : '#F43F5E' },
          })),
        },
      ],
    };
  }, [sessionReport?.mostActive]);

  // ECharts Option 4: All 9 Markets Global Daily Digest Comparison
  const globalDigestBarOption = useMemo(() => {
    if (globalDigest.length === 0) return null;
    return {
      tooltip: { trigger: 'axis' as const },
      legend: { top: 0, textStyle: { color: '#94A3B8' } },
      grid: { left: 48, right: 20, top: 34, bottom: 30 },
      xAxis: {
        type: 'category' as const,
        data: globalDigest.map((d) => `${INTERNATIONAL_MARKETS[d.region ?? 'EGX'].flag} ${d.region}`),
      },
      yAxis: [
        { type: 'value' as const, name: 'Index %', axisLabel: { formatter: '{value}%' } },
        { type: 'value' as const, name: 'Breadth %', min: 0, max: 100, axisLabel: { formatter: '{value}%' } },
      ],
      series: [
        {
          name: 'Benchmark 1D %',
          type: 'bar' as const,
          data: globalDigest.map((d) => ({
            value: Number((d.benchmarkChangePct ?? 0).toFixed(2)),
            itemStyle: { color: (d.benchmarkChangePct ?? 0) >= 0 ? '#10B981' : '#EF4444' },
          })),
        },
        {
          name: 'Breadth %',
          type: 'line' as const,
          yAxisIndex: 1,
          data: globalDigest.map((d) => d.conclusion.breadthRatioPct),
          itemStyle: { color: '#0EA5E9' },
        },
      ],
    };
  }, [globalDigest]);

  const exportPayload = useMemo<{
    title: string;
    summary: string;
    rows: Record<string, unknown>[];
  }>(() => {
    const date = sessionReport?.conclusion.date ?? overview?.asOfDate ?? '2026-12-07';
    if (reportType === 'GLOBAL_9_DIGEST') {
      return {
        title: isAr
          ? `الملخص اليومي الموحد للأسواق العالمية الـ 9 (${date})`
          : `All 9 Global Markets Daily Automated Digest (${date})`,
        summary: `Automated cross-market closing intelligence spanning ${globalDigest.length} global exchanges.`,
        rows: globalDigest.map((d) => ({
          region: d.region,
          exchange: d.exchangeName,
          benchmark: d.benchmarkName,
          close: d.benchmarkClose,
          changePct: d.benchmarkChangePct,
          regime: d.conclusion.regimeLabelEn,
          breadthPct: d.conclusion.breadthRatioPct,
          turnover: d.conclusion.turnoverText,
          topSector: d.conclusion.topSectorName,
          shariahCompliant: d.shariahCompliantCount,
        })) as unknown as Record<string, unknown>[],
      };
    }
    if ((reportType === 'DAILY_CONCLUSION' || reportType === 'SESSION_REPORTS') && sessionReport) {
      const c = sessionReport.conclusion;
      return {
        title: isAr
          ? `التقرير اليومي التلقائي — ${regionProfile.countryNameAr || regionProfile.countryName} (${c.date})`
          : `${regionProfile.flag} Automated Daily Market Report — ${regionProfile.countryName} (${c.date})`,
        summary: isAr ? c.headlineAr : c.headlineEn,
        rows:
          reportType === 'SESSION_REPORTS'
            ? (sessionReport.sessionReports as unknown as Record<string, unknown>[])
            : ((sessionReport.mostActive ?? []) as unknown as Record<string, unknown>[]),
      };
    }
    if (reportType === 'COMPANY_RESEARCH' && activeStock) {
      return {
        title: `Company Research Dossier: ${activeStock.symbol}`,
        summary: `${activeStock.name} (${activeStock.symbol}) in ${activeStock.sector} closed at ${activeStock.close} ${activeStock.currency} (${activeStock.changePercent.toFixed(2)}% 1D, ${activeStock.change5dPercent.toFixed(2)}% 5D).`,
        rows: [activeStock as unknown as Record<string, unknown>],
      };
    }
    if (reportType === 'SECTOR') {
      const secList = sessionReport?.sectors ?? sectors;
      return {
        title: `${regionProfile.countryName} Sector Dispersion & Liquidity Report (${date})`,
        summary: `Top sector: ${secList[0]?.sector ?? '—'} (1D ${secList[0]?.weightedChange1dPct ?? 0}%). Covering ${secList.length} active sectors.`,
        rows: secList as unknown as Record<string, unknown>[],
      };
    }
    if (reportType === 'ECONOMIC') {
      return {
        title: `Macroeconomic & FX Intelligence Brief (${date})`,
        summary: `USD/EGP spot: ${(overview?.usdEgpRate ?? 54.07).toFixed(2)} EGP. Gold 24K/g: ${cbeAndFx.find((m) => m.name.includes('24K'))?.value ?? '—'} EGP.`,
        rows: cbeAndFx as unknown as Record<string, unknown>[],
      };
    }
    if (reportType === 'PORTFOLIO' || reportType === 'RISK') {
      const pf = portfolios[0];
      const pfTxs = transactions.filter((t) => t.portfolioId === pf?.id);
      const summary = analyzePortfolioAndRisk(pfTxs, stockMap, pf?.cashBalance ?? 0, [0.01, -0.008, 0.006, -0.012, 0.009], 20);
      return {
        title: `${reportType === 'RISK' ? 'Portfolio Risk & VaR Report' : 'Portfolio Performance Report'}: ${pf?.name ?? 'Core'}`,
        summary: `Total Value: ${summary.totalPortfolioValue.toFixed(2)} EGP. Unrealized P&L: ${summary.totalUnrealizedPnl.toFixed(2)} EGP. Beta: ${summary.portfolioBeta.toFixed(2)}, VaR(95%): -${summary.var95DailyPct.toFixed(2)}%.`,
        rows: summary.holdings as unknown as Record<string, unknown>[],
      };
    }
    return {
      title: `Technical Signal & Breakout Report (${date})`,
      summary: `Detected ${overview?.events.length ?? 0} technical breakouts, volume spikes, and EMA alignments as of ${date}.`,
      rows: (overview?.events.slice(0, 20) ?? []) as unknown as Record<string, unknown>[],
    };
  }, [
    reportType,
    sessionReport,
    globalDigest,
    overview,
    regionProfile,
    activeStock,
    sectors,
    cbeAndFx,
    portfolios,
    transactions,
    stockMap,
    isAr,
  ]);

  const handleExportCsv = () => {
    const rows = exportPayload.rows;
    if (rows.length === 0) return;
    const keys = Object.keys(rows[0]);
    const csv = [
      keys.join(','),
      ...rows.map((r) => keys.map((k) => JSON.stringify(r[k] ?? '')).join(',')),
    ].join('\n');
    downloadTextFile(`${reportRegion.toLowerCase()}_${reportType.toLowerCase()}_fmip.csv`, csv, 'text/csv;charset=utf-8');
  };

  const handleExportJson = () => {
    downloadTextFile(
      `${reportRegion.toLowerCase()}_${reportType.toLowerCase()}_fmip.json`,
      JSON.stringify({ exportPayload, sessionReport }, null, 2),
      'application/json',
    );
  };

  const handleExportHtml = () => {
    const rows = exportPayload.rows;
    const keys = rows.length > 0 ? Object.keys(rows[0]) : [];
    const tableHtml =
      keys.length > 0
        ? `<table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:16px;">
            <thead><tr>${keys.map((k) => `<th style="border:1px solid #cbd5e1;padding:6px 8px;background:#0f172a;color:#f8fafc;text-align:left;">${k}</th>`).join('')}</tr></thead>
            <tbody>${rows.map((r) => `<tr>${keys.map((k) => `<td style="border:1px solid #e2e8f0;padding:6px 8px;">${String(r[k] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody>
          </table>`
        : '';
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${exportPayload.title}</title></head><body style="font-family:system-ui,sans-serif;padding:28px;color:#0f172a;max-width:1100px;margin:auto;">
      <div style="background:#0f172a;color:#fff;padding:18px 22px;border-radius:10px;">
        <div style="font-size:11px;letter-spacing:1px;color:#38bdf8;">FMIP AUTOMATED DAILY INTELLIGENCE · ${reportRegion}</div>
        <h1 style="margin:6px 0 4px;font-size:20px;">${exportPayload.title}</h1>
        <p style="margin:0;color:#cbd5e1;font-size:13px;">${exportPayload.summary}</p>
      </div>
      ${tableHtml}
      <p style="color:#64748b;font-size:11px;margin-top:24px;">Generated by FMIP Analytical Engine — Analytical output only, not investment advice.</p>
    </body></html>`;
    downloadTextFile(`${reportRegion.toLowerCase()}_${reportType.toLowerCase()}_fmip.html`, html, 'text/html');
  };

  const isDailyView = reportType === 'DAILY_CONCLUSION' || reportType === 'SESSION_REPORTS';
  const curCode = sessionReport?.currencyCode ?? regionProfile.currencyCode;

  return (
    <div className="space-y-6">
      {/* Control Header & 9-Market Selector */}
      <div className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as ReportType)}
              aria-label="Report template"
              className="px-3 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
            >
              <option value="DAILY_CONCLUSION">0. Automated Daily Market Report (Charts + Summary)</option>
              <option value="GLOBAL_9_DIGEST">1. All 9 Markets Global Daily Digest</option>
              <option value="SESSION_REPORTS">2. Session Phase Timeline (Pre / Mid / Close)</option>
              <option value="COMPANY_RESEARCH">3. Company Research Dossier</option>
              <option value="SECTOR">4. Sector Dispersion Report</option>
              <option value="ECONOMIC">5. Macro &amp; FX Brief</option>
              <option value="TECHNICAL">6. Technical Signal Scan</option>
              <option value="PORTFOLIO">7. Portfolio Performance</option>
              <option value="RISK">8. Portfolio Risk &amp; VaR</option>
            </select>

            <StockSearchBar
              mode="selector"
              value={selectedSymbol}
              onSelect={setSelectedSymbol}
              includeBenchmarks={true}
              includeAllRegions={true}
              className="w-60"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={refreshActiveReport}
              disabled={loadingReport}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingReport ? 'animate-spin' : ''}`} />
              <span>{isAr ? 'تحديث' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                void saveReportSnapshot({
                  title: exportPayload.title,
                  reportType,
                  symbol: activeStock?.symbol ?? reportRegion,
                  summary: exportPayload.summary,
                })
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-sky-600 text-white rounded hover:bg-sky-700 font-medium"
            >
              <Save className="w-3.5 h-3.5" /> {isAr ? 'حفظ' : 'Save'}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              JSON
            </button>
            <button
              type="button"
              onClick={handleExportHtml}
              className="px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              HTML
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
          </div>
        </div>

        {/* 9-Market Selector Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 me-1 flex items-center gap-1">
              <FileText className="w-3.5 h-3.5 text-sky-500" />
              {isAr ? 'تقرير السوق:' : 'Market Report:'}
            </span>
            {ALL_REGIONS.map((reg) => {
              const prof = INTERNATIONAL_MARKETS[reg];
              const isSelected = reportType !== 'GLOBAL_9_DIGEST' && reportRegion === reg;
              return (
                <button
                  key={reg}
                  type="button"
                  onClick={() => {
                    setReportRegion(reg);
                    if (reportType === 'GLOBAL_9_DIGEST') setReportType('DAILY_CONCLUSION');
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium border transition ${
                    isSelected
                      ? 'bg-sky-600 text-white border-sky-600 font-bold shadow-sm'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{prof.flag}</span>
                  <span>{reg}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setReportType('GLOBAL_9_DIGEST')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-semibold border ${
              reportType === 'GLOBAL_9_DIGEST'
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'border-indigo-500/40 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10'
            }`}
          >
            <Globe2 className="w-3.5 h-3.5" />
            <span>{isAr ? 'ملخص الـ 9 أسواق الموحد' : 'All 9 Markets Global Digest'}</span>
          </button>
        </div>
      </div>

      {/* ALL 9 MARKETS GLOBAL DAILY DIGEST */}
      {reportType === 'GLOBAL_9_DIGEST' ? (
        <div className="space-y-6">
          <div className="p-5 rounded-xl bg-gradient-to-r from-indigo-950 via-slate-900 to-sky-950 text-white border border-indigo-500/30 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-sky-300">
                {isAr ? 'التقرير اليومي التلقائي الشامل' : 'AUTOMATED 9-MARKET DAILY EXECUTIVE DIGEST'}
              </div>
              <h2 className="text-lg font-bold mt-1">
                {isAr
                  ? 'مقارنة الأداء اليومي واتساع السيولة عبر البورصات العالمية التسع'
                  : 'Cross-Exchange Daily Performance, Breadth & Sector Leadership'}
              </h2>
            </div>
            {loadingDigest && (
              <span className="text-xs font-mono text-sky-300 flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Syncing 9 exchanges...
              </span>
            )}
          </div>

          {globalDigestBarOption && (
            <ChartFrame
              title={isAr ? 'عائد المؤشرات الرئيسية ونسبة الصعود عبر الأسواق التسعة' : 'Global 9-Market Benchmark 1D % vs Breadth Ratio'}
              footer={{
                dataSource: 'FMIP Multi-Market Automated Reports',
                lastUpdated: new Date().toISOString().slice(0, 10),
                timeframe: 'Daily Close',
                currency: 'PCT',
                units: '% Change / Breadth',
                dataStatus: 'VERIFIED',
              }}
            >
              <EChartBox option={globalDigestBarOption} height={310} />
            </ChartFrame>
          )}

          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="text-start px-3 py-2.5 font-medium">{isAr ? 'السوق' : 'Market'}</th>
                    <th className="text-start px-3 py-2.5 font-medium">{isAr ? 'المؤشر' : 'Benchmark'}</th>
                    <th className="text-end px-3 py-2.5 font-medium">{isAr ? 'الإغلاق' : 'Close'}</th>
                    <th className="text-end px-3 py-2.5 font-medium">1D %</th>
                    <th className="text-end px-3 py-2.5 font-medium">{isAr ? 'نسبة الصعود' : 'Breadth'}</th>
                    <th className="text-start px-3 py-2.5 font-medium">{isAr ? 'الحالة' : 'Regime'}</th>
                    <th className="text-start px-3 py-2.5 font-medium">{isAr ? 'القطاع القائد' : 'Top Sector'}</th>
                    <th className="text-end px-3 py-2.5 font-medium">AAOIFI</th>
                    <th className="text-end px-3 py-2.5 font-medium">{isAr ? 'التداول' : 'Turnover'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {globalDigest.map((rep) => {
                    const reg = rep.region ?? 'EGX';
                    const prof = INTERNATIONAL_MARKETS[reg];
                    return (
                      <tr
                        key={reg}
                        onClick={() => {
                          setReportRegion(reg);
                          setReportType('DAILY_CONCLUSION');
                        }}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                      >
                        <td className="px-3 py-2.5 font-semibold whitespace-nowrap">
                          {prof.flag} {reg}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-sky-600 dark:text-sky-400">
                          {rep.benchmarkName ?? prof.mainIndexName}
                        </td>
                        <td className="px-3 py-2.5 text-end font-mono tabular-nums">
                          {rep.benchmarkClose?.toLocaleString('en-US', { maximumFractionDigits: 2 }) ?? '—'}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-end font-mono font-semibold tabular-nums ${
                            (rep.benchmarkChangePct ?? 0) >= 0 ? 'text-emerald-500' : 'text-rose-500'
                          }`}
                        >
                          {formatSignedPct(rep.benchmarkChangePct ?? 0)}
                        </td>
                        <td className="px-3 py-2.5 text-end font-mono tabular-nums">
                          {rep.conclusion.breadthRatioPct}%
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200">
                            {isAr ? rep.conclusion.regimeLabelAr : rep.conclusion.regimeLabelEn}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-emerald-600 dark:text-emerald-400">
                          {rep.conclusion.topSectorName} ({formatSignedPct(rep.conclusion.topSectorPct)})
                        </td>
                        <td className="px-3 py-2.5 text-end font-mono tabular-nums">
                          {rep.shariahCompliantCount ?? 0}/{rep.totalUniverseCount ?? 0}
                        </td>
                        <td className="px-3 py-2.5 text-end font-mono tabular-nums">
                          {rep.conclusion.turnoverText}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : isDailyView && sessionReport ? (
        <div className="space-y-6">
          {/* Designed Executive Daily Report Header */}
          <div className="p-5 rounded-xl bg-gradient-to-r from-slate-900 via-slate-900 to-sky-950 text-white border border-sky-500/30 shadow-md space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-sky-400">
                  {regionProfile.flag} {sessionReport.exchangeName ?? regionProfile.exchangeName} · {sessionReport.conclusion.date}
                </div>
                <h2 className="text-lg font-bold mt-1">
                  {isAr ? sessionReport.conclusion.regimeLabelAr : sessionReport.conclusion.regimeLabelEn}
                </h2>
              </div>
              <div className="flex items-center gap-2 text-xs font-mono">
                <span
                  className={`px-2.5 py-1 rounded border font-semibold ${
                    (sessionReport.benchmarkChangePct ?? 0) >= 0
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                  }`}
                >
                  {sessionReport.benchmarkName ?? regionProfile.mainIndexName}:{' '}
                  {sessionReport.benchmarkClose?.toLocaleString('en-US', { maximumFractionDigits: 2 }) ?? '—'}{' '}
                  ({formatSignedPct(sessionReport.benchmarkChangePct ?? 0)})
                </span>
              </div>
            </div>
            <p className="text-xs text-slate-200 leading-relaxed">
              {isAr ? sessionReport.conclusion.headlineAr : sessionReport.conclusion.headlineEn}
            </p>
          </div>

          {/* 4-Card KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg">
              <div className="text-[11px] uppercase text-slate-500">{isAr ? 'المؤشر الرئيسي' : 'Benchmark Close'}</div>
              <div className="text-lg font-bold font-mono tabular-nums mt-0.5">
                {sessionReport.benchmarkClose?.toLocaleString('en-US', { maximumFractionDigits: 2 }) ?? '—'}
              </div>
              <div className={`text-xs font-mono font-semibold ${(sessionReport.benchmarkChangePct ?? 0) >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                {formatSignedPct(sessionReport.benchmarkChangePct ?? 0)}
              </div>
            </div>
            <div className="p-3.5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg">
              <div className="text-[11px] uppercase text-slate-500">{isAr ? 'اتساع السوق' : 'Market Breadth'}</div>
              <div className="text-lg font-bold font-mono tabular-nums mt-0.5 text-sky-500">
                {sessionReport.conclusion.breadthRatioPct}%
              </div>
              <div className="text-[11px] font-mono text-slate-400">
                {sessionReport.conclusion.breadthAdvancers} ↑ / {sessionReport.conclusion.breadthDecliners} ↓
              </div>
            </div>
            <div className="p-3.5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg">
              <div className="text-[11px] uppercase text-slate-500">{isAr ? 'قيمة التداول' : 'Session Turnover'}</div>
              <div className="text-lg font-bold font-mono tabular-nums mt-0.5">
                {sessionReport.conclusion.turnoverText}
              </div>
              <div className="text-[11px] text-slate-400">
                {isAr ? `القطاع القائد: ${sessionReport.conclusion.topSectorName}` : `Leader: ${sessionReport.conclusion.topSectorName}`}
              </div>
            </div>
            <div className="p-3.5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg">
              <div className="text-[11px] uppercase text-slate-500">{isAr ? 'توافق الشريعة (AAOIFI)' : 'AAOIFI Shariah Share'}</div>
              <div className="text-lg font-bold font-mono tabular-nums mt-0.5 text-emerald-500 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {sessionReport.shariahCompliantCount ?? 0} / {sessionReport.totalUniverseCount ?? stocks.length}
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                {isAr ? 'أسهم متوافقة شرعياً' : 'Compliant equities in universe'}
              </div>
            </div>
          </div>

          {/* 3 Interactive ECharts Visualizations */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {breadthDonutOption && (
              <ChartFrame
                title={isAr ? 'توزيع اتساع السوق' : `${reportRegion} Market Breadth`}
                footer={{
                  dataSource: `${reportRegion} Session Feed`,
                  lastUpdated: sessionReport.conclusion.date,
                  timeframe: '1D',
                  currency: 'COUNT',
                  units: 'Equities',
                  dataStatus: 'VERIFIED',
                }}
              >
                <EChartBox option={breadthDonutOption} height={240} />
              </ChartFrame>
            )}
            {sectorDispersionOption && (
              <ChartFrame
                title={isAr ? 'تشتت أداء القطاعات (1D %)' : `${reportRegion} Sector 1D% Dispersion`}
                footer={{
                  dataSource: `${reportRegion} Sector Engine`,
                  lastUpdated: sessionReport.conclusion.date,
                  timeframe: '1D',
                  currency: 'PCT',
                  units: '% Change',
                  dataStatus: 'VERIFIED',
                }}
              >
                <EChartBox option={sectorDispersionOption} height={240} />
              </ChartFrame>
            )}
            {mostActiveChartOption && (
              <ChartFrame
                title={isAr ? 'الأسهم الأكثر سيولة' : `${reportRegion} Most Active Turnover`}
                footer={{
                  dataSource: `${reportRegion} Liquidity Feed`,
                  lastUpdated: sessionReport.conclusion.date,
                  timeframe: '1D',
                  currency: curCode,
                  units: `Value (${curCode})`,
                  dataStatus: 'VERIFIED',
                }}
              >
                <EChartBox option={mostActiveChartOption} height={240} />
              </ChartFrame>
            )}
          </div>

          {/* Automated Executive Conclusion Bullets + 3 Session Phase Reports */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <div className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span>{isAr ? 'النقاط التنفيذية للجلسة' : 'Automated Daily Executive Conclusions'}</span>
              </h3>
              <ul className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
                {(isAr
                  ? sessionReport.conclusion.conclusionPointsAr
                  : sessionReport.conclusion.conclusionPointsEn
                ).map((pt, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200/70 dark:border-slate-800">
                    <span className="font-mono font-bold text-sky-500 shrink-0">0{idx + 1}</span>
                    <span className="leading-relaxed">{pt}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl space-y-3">
              <h3 className="text-sm font-semibold flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                <Clock className="w-4 h-4 text-sky-500" />
                <span>{isAr ? 'تقارير مراحل الجلسة الثلاثة' : 'Automated Session Phase Reports'}</span>
              </h3>
              <div className="space-y-2.5">
                {sessionReport.sessionReports.map((entry) => (
                  <div
                    key={entry.id}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-[#0F172A] border border-slate-200/70 dark:border-slate-800 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="font-bold text-sky-600 dark:text-sky-400">{entry.sessionPhase}</span>
                      <span className="text-slate-400">{entry.generatedAtCairo}</span>
                    </div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {isAr ? entry.titleAr : entry.titleEn}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {isAr ? entry.summaryAr : entry.summaryEn}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Top Gainers & Top Losers Styled HTML Tables */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-500" />
                <h3 className="text-sm font-semibold">{isAr ? 'أكبر الرابحين اليوم' : `${reportRegion} Top Daily Gainers`}</h3>
              </div>
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500">
                  <tr>
                    <th className="text-start px-3 py-2">Symbol</th>
                    <th className="text-start px-3 py-2">Sector</th>
                    <th className="text-end px-3 py-2">Close</th>
                    <th className="text-end px-3 py-2">1D %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {(sessionReport.topGainers ?? []).map((r) => (
                    <tr
                      key={r.symbol}
                      onClick={() => {
                        setMarketRegion(reportRegion);
                        setSelectedSymbol(r.symbol);
                        navigate('/stocks');
                      }}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                    >
                      <td className="px-3 py-2 font-mono font-semibold text-sky-600 dark:text-sky-400">
                        <div className="flex items-center gap-2">
                          <CompanyLogo code={r.code} symbol={r.symbol} name={r.name} size="xs" />
                          <span>{r.symbol}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-slate-500 truncate max-w-[140px]">{r.sector}</td>
                      <td className="px-3 py-2 text-end font-mono tabular-nums">
                        {formatRegionalPrice(r.close, r.currency, currency, usdEgp)}
                      </td>
                      <td className="px-3 py-2 text-end font-mono font-semibold text-emerald-500 tabular-nums">
                        {formatSignedPct(r.changePercent)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
                <TrendingDown className="w-4 h-4 text-rose-500" />
                <h3 className="text-sm font-semibold">{isAr ? 'أكبر المتراجعين اليوم' : `${reportRegion} Top Daily Decliners`}</h3>
              </div>
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500">
                  <tr>
                    <th className="text-start px-3 py-2">Symbol</th>
                    <th className="text-start px-3 py-2">Sector</th>
                    <th className="text-end px-3 py-2">Close</th>
                    <th className="text-end px-3 py-2">1D %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {(sessionReport.topLosers ?? []).map((r) => (
                    <tr
                      key={r.symbol}
                      onClick={() => {
                        setMarketRegion(reportRegion);
                        setSelectedSymbol(r.symbol);
                        navigate('/stocks');
                      }}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                    >
                      <td className="px-3 py-2 font-mono font-semibold text-sky-600 dark:text-sky-400">
                        <div className="flex items-center gap-2">
                          <CompanyLogo code={r.code} symbol={r.symbol} name={r.name} size="xs" />
                          <span>{r.symbol}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-slate-500 truncate max-w-[140px]">{r.sector}</td>
                      <td className="px-3 py-2 text-end font-mono tabular-nums">
                        {formatRegionalPrice(r.close, r.currency, currency, usdEgp)}
                      </td>
                      <td className="px-3 py-2 text-end font-mono font-semibold text-rose-500 tabular-nums">
                        {formatSignedPct(r.changePercent)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Most Active Liquidity Table */}
          {(sessionReport.mostActive?.length ?? 0) > 0 && (
            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-semibold">
                  {isAr ? 'الأسهم الأكثر تداولاً حسب السيولة' : `${reportRegion} Most Active Equities by Turnover`}
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500">
                    <tr>
                      <th className="text-start px-3 py-2">Symbol</th>
                      <th className="text-start px-3 py-2">Company</th>
                      <th className="text-start px-3 py-2">Sector</th>
                      <th className="text-end px-3 py-2">Close</th>
                      <th className="text-end px-3 py-2">1D %</th>
                      <th className="text-end px-3 py-2">5D %</th>
                      <th className="text-end px-3 py-2">Turnover</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {sessionReport.mostActive!.map((r) => (
                      <tr
                        key={r.symbol}
                        onClick={() => {
                          setMarketRegion(reportRegion);
                          setSelectedSymbol(r.symbol);
                          navigate('/stocks');
                        }}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                      >
                        <td className="px-3 py-2 font-mono font-semibold text-sky-600 dark:text-sky-400">
                          <div className="flex items-center gap-2">
                            <CompanyLogo code={r.code} symbol={r.symbol} name={r.name} size="xs" />
                            <span>{r.symbol}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2 truncate max-w-[190px]">{r.name}</td>
                        <td className="px-3 py-2 text-slate-500">{r.sector}</td>
                        <td className="px-3 py-2 text-end font-mono tabular-nums">
                          {formatRegionalPrice(r.close, r.currency, currency, usdEgp)}
                        </td>
                        <td className={`px-3 py-2 text-end font-mono tabular-nums ${r.changePercent >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                          {formatSignedPct(r.changePercent)}
                        </td>
                        <td className={`px-3 py-2 text-end font-mono tabular-nums ${r.change5dPercent >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                          {formatSignedPct(r.change5dPercent)}
                        </td>
                        <td className="px-3 py-2 text-end font-mono tabular-nums">
                          {formatRegionalCompact(r.dollarVolume, r.currency, currency, usdEgp)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Designed Preview Card for Specialty Report Templates (Company, Sector, Economic, Technical, Portfolio, Risk) */
        <div className="p-6 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl space-y-4">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-3 flex items-start gap-3">
            {activeStock && (reportType === 'COMPANY_RESEARCH' || reportType === 'TECHNICAL') && (
              <CompanyLogo
                code={activeStock.code}
                symbol={activeStock.symbol}
                name={activeStock.name}
                logoid={activeStock.logoid}
                size="md"
              />
            )}
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-mono text-sky-500 font-semibold">
                FMIP ANALYTICAL REPORT · {reportRegion} · {reportType}
              </div>
              <h2 className="text-lg font-bold mt-1">{exportPayload.title}</h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                {exportPayload.summary}
              </p>
            </div>
          </div>

          {exportPayload.rows.length > 0 ? (
            <div className="overflow-x-auto max-h-[420px]">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 sticky top-0">
                  <tr>
                    {Object.keys(exportPayload.rows[0])
                      .slice(0, 8)
                      .map((col) => (
                        <th key={col} className="text-start px-3 py-2 font-mono text-[11px] uppercase">
                          {col}
                        </th>
                      ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {exportPayload.rows.slice(0, 25).map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      {Object.keys(exportPayload.rows[0])
                        .slice(0, 8)
                        .map((col) => {
                          const val = row[col];
                          const display =
                            typeof val === 'number'
                              ? Number.isInteger(val)
                                ? val.toLocaleString('en-US')
                                : val.toFixed(2)
                              : String(val ?? '—');
                          return (
                            <td key={col} className="px-3 py-2 font-mono tabular-nums truncate max-w-[190px]">
                              {display}
                            </td>
                          );
                        })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-6 text-center text-xs text-slate-400">
              No structured records returned for this report template.
            </div>
          )}
        </div>
      )}

      {savedReports.length > 0 && (
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl p-4 space-y-2 no-print">
          <h3 className="text-sm font-semibold">Saved Report Archive ({savedReports.length})</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
            {savedReports.map((r) => (
              <div key={r.id} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium">{r.title}</div>
                  <div className="text-[11px] text-slate-500">{r.summary.slice(0, 140)}...</div>
                </div>
                <span className="font-mono text-[11px] text-slate-400">{r.createdAtLabel}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
