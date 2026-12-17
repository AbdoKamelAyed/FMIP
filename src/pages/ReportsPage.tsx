import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Flame,
  Globe2,
  Newspaper,
  Printer,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { useFirebase } from '../contexts/FirebaseContext.tsx';
import { INTERNATIONAL_MARKETS } from '../data/internationalMarketsData.ts';
import { analyzePortfolioAndRisk } from '../engines/portfolioRisk.ts';
import { buildStandaloneClosingReportHtml } from '../engines/closingReportExporter.ts';
import {
  generateAndDownloadClosingPdf,
  generateAndDownloadGenericReportPdf,
} from '../engines/pdfReportExporter.ts';
import { translateSectorAr } from '../engines/newsParser.ts';
import { ChartFrame } from '../components/common/ChartFrame.tsx';
import { EChartBox } from '../components/charts/EChartBox.tsx';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import { StockSearchBar } from '../components/common/StockSearchBar.tsx';
import { QuickReportDownloadModal } from '../components/common/QuickReportDownloadModal.tsx';
import { CoolSpinner } from '../components/common/CoolSpinner.tsx';
import {
  downloadTextFile,
  formatCompactNumber,
  formatRegionalCompact,
  formatRegionalPrice,
  formatSignedPct,
} from '../utils/formatters.ts';
import { apiFetchJson } from '../utils/apiClient.ts';
import type { DailySessionReportPayload, LanguageCode, MarketRegion } from '../shared/types.ts';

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
    liveTicks,
    stocks,
    sectors,
    cbeAndFx,
    selectedSymbol,
    marketRegion,
    theme,
    currency,
    language,
    setSelectedSymbol,
    setMarketRegion,
  } = useAppStore();
  const { portfolios, transactions, savedReports, saveReportSnapshot } = useFirebase();
  const isAr = language === 'ar';
  const usdEgp = liveTicks?.fx?.usdEgp ?? overview?.usdEgpRate ?? 53.96;

  const [reportRegion, setReportRegion] = useState<MarketRegion>(marketRegion);
  const [reportType, setReportType] = useState<ReportType>('DAILY_CONCLUSION');
  const [sessionReport, setSessionReport] = useState<DailySessionReportPayload | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [stocksFilter, setStocksFilter] = useState('');
  const [quickModalOpen, setQuickModalOpen] = useState(false);
  const [pdfProgress, setPdfProgress] = useState<{ lang: LanguageCode; pct: number } | null>(null);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);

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
      `/api/market/session-report?region=${encodeURIComponent(reportRegion)}&force=1`,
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
    const isDark = theme === 'dark';
    const labelColor = isDark ? '#CBD5E1' : '#334155';
    const splitColor = isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.08)';
    const sorted = [...secs].sort((a, b) => b.weightedChange1dPct - a.weightedChange1dPct);
    return {
      tooltip: { trigger: 'axis' as const },
      grid: { left: 132, right: 24, top: 14, bottom: 28 },
      xAxis: {
        type: 'value' as const,
        axisLabel: { formatter: '{value}%', fontSize: 10, color: labelColor },
        splitLine: { lineStyle: { color: splitColor } },
      },
      yAxis: {
        type: 'category' as const,
        inverse: true,
        data: sorted.map((s) => s.sector),
        axisLabel: { fontSize: 10, width: 122, overflow: 'truncate' as const, color: labelColor },
        axisLine: { lineStyle: { color: splitColor } },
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
  }, [sessionReport?.sectors, sectors, theme]);

  // ECharts Option 3: Top Active / Top Gainers Bar
  const mostActiveChartOption = useMemo(() => {
    const list = sessionReport?.mostActive ?? [];
    if (list.length === 0) return null;
    const isDark = theme === 'dark';
    const labelColor = isDark ? '#CBD5E1' : '#334155';
    const splitColor = isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.08)';
    return {
      tooltip: { trigger: 'axis' as const },
      grid: { left: 60, right: 20, top: 24, bottom: 32 },
      xAxis: {
        type: 'category' as const,
        data: list.map((r) => r.code),
        axisLabel: { fontSize: 10, color: labelColor },
        axisLine: { lineStyle: { color: splitColor } },
      },
      yAxis: {
        type: 'value' as const,
        axisLabel: { fontSize: 10, color: labelColor, formatter: (v: number) => formatCompactNumber(v) },
        splitLine: { lineStyle: { color: splitColor } },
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
  }, [sessionReport?.mostActive, theme]);

  // ECharts Option 4: All 9 Markets Global Daily Digest Comparison
  const globalDigestBarOption = useMemo(() => {
    if (globalDigest.length === 0) return null;
    const isDark = theme === 'dark';
    const labelColor = isDark ? '#CBD5E1' : '#334155';
    const splitColor = isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.08)';
    return {
      tooltip: { trigger: 'axis' as const },
      legend: { top: 0, textStyle: { color: labelColor } },
      grid: { left: 48, right: 20, top: 34, bottom: 30 },
      xAxis: {
        type: 'category' as const,
        axisLabel: { color: labelColor },
        axisLine: { lineStyle: { color: splitColor } },
        data: globalDigest.map((d) => `${INTERNATIONAL_MARKETS[d.region ?? 'EGX'].flag} ${d.region}`),
      },
      yAxis: [
        {
          type: 'value' as const,
          name: 'Index %',
          nameTextStyle: { color: labelColor },
          axisLabel: { formatter: '{value}%', color: labelColor },
          splitLine: { lineStyle: { color: splitColor } },
        },
        {
          type: 'value' as const,
          name: 'Breadth %',
          min: 0,
          max: 100,
          nameTextStyle: { color: labelColor },
          axisLabel: { formatter: '{value}%', color: labelColor },
          splitLine: { show: false },
        },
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
  }, [globalDigest, theme]);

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
        summary: `USD/EGP spot: ${usdEgp.toFixed(2)} EGP. Gold 24K/g: ${cbeAndFx.find((m) => m.name.includes('24K'))?.value ?? '—'} EGP.`,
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
    if (reportType === 'DAILY_CONCLUSION' || reportType === 'SESSION_REPORTS') {
      return {
        title: isAr
          ? `جاري إعداد تقرير الإغلاق اليومي — ${regionProfile.countryNameAr || reportRegion}`
          : `Preparing Post-Market Closing Report — ${regionProfile.countryName}`,
        summary: isAr
          ? 'يتم الآن تجميع كافة الأسهم المدرجة وأسعار الذهب والمعادن والنفط والأخبار الحصرية للسوق...'
          : 'Aggregating all listed stocks, live metals & oils, and market-specific news headlines...',
        rows: [],
      };
    }
    return {
      title: isAr
        ? `تقرير الإشارات والاختراقات الفنية (${date})`
        : `Technical Signal & Breakout Report (${date})`,
      summary: isAr
        ? `تم رصد ${overview?.events.length ?? 0} إشارة اختراق فني وسيولة غير اعتيادية حتى تاريخ ${date}.`
        : `Detected ${overview?.events.length ?? 0} technical breakouts, volume spikes, and EMA alignments as of ${date}.`,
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

  const handleDownloadPdfReport = async (targetLang: LanguageCode) => {
    if (pdfProgress) return;
    setPdfNotice(null);
    setPdfProgress({ lang: targetLang, pct: 5 });
    try {
      let filename = '';
      if (isDailyView && sessionReport) {
        filename = await generateAndDownloadClosingPdf(
          sessionReport,
          { lang: targetLang, currency, usdEgp },
          (pct) => setPdfProgress({ lang: targetLang, pct }),
        );
      } else {
        filename = await generateAndDownloadGenericReportPdf(
          {
            title: exportPayload.title,
            summary: exportPayload.summary,
            region: reportRegion,
            reportType,
            lang: targetLang,
            rows: exportPayload.rows,
          },
          (pct) => setPdfProgress({ lang: targetLang, pct }),
        );
      }
      setPdfNotice(
        isAr ? `تم تنزيل ملف PDF: ${filename}` : `Downloaded PDF report: ${filename}`,
      );
      setTimeout(() => setPdfNotice(null), 3500);
    } catch {
      setPdfNotice(
        isAr ? 'تعذر إنشاء ملف PDF الآن، حاول مرة أخرى.' : 'Failed to render PDF report.',
      );
    } finally {
      setPdfProgress(null);
    }
  };

  const handleDownloadStandaloneClosingReport = (targetLang: LanguageCode) => {
    if (!sessionReport) return;
    const html = buildStandaloneClosingReportHtml(sessionReport, {
      lang: targetLang,
      currency,
      usdEgp,
    });
    const date = sessionReport.conclusion.date || 'latest';
    downloadTextFile(
      `${reportRegion.toLowerCase()}_closing_report_${targetLang}_${date}.html`,
      html,
      'text/html;charset=utf-8',
    );
  };

  const handleDownloadAllStocksCsv = () => {
    if (!sessionReport) return;
    const stocksList = sessionReport.allStocks || [];
    if (stocksList.length === 0) return;
    const headers = ['Symbol', 'Code', 'Name', 'Close', 'ChangePercent', 'DollarVolume', 'Sector'];
    const rows = stocksList.map((s) => [
      JSON.stringify(s.symbol),
      JSON.stringify(s.code),
      JSON.stringify(s.name),
      s.close,
      s.changePercent,
      s.dollarVolume,
      JSON.stringify(s.sector || ''),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const date = sessionReport.conclusion.date || 'latest';
    downloadTextFile(`${reportRegion.toLowerCase()}_all_stocks_${date}.csv`, csv, 'text/csv;charset=utf-8');
  };

  const handleDownloadSectorsCsv = () => {
    if (!sessionReport) return;
    const secs = sessionReport.sectors || [];
    if (secs.length === 0) return;
    const headers = ['Sector', 'WeightedChange1dPct', 'TurnoverTotal', 'Advancers', 'Decliners'];
    const rows = secs.map((s) => [
      JSON.stringify(s.sector),
      s.weightedChange1dPct,
      s.totalTurnoverEGP,
      s.advancers,
      s.decliners,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const date = sessionReport.conclusion.date || 'latest';
    downloadTextFile(`${reportRegion.toLowerCase()}_sectors_${date}.csv`, csv, 'text/csv;charset=utf-8');
  };

  const handleExportHtml = () => {
    if (isDailyView && sessionReport) {
      handleDownloadStandaloneClosingReport(language);
      return;
    }
    const rows = exportPayload.rows;
    const keys = rows.length > 0 ? Object.keys(rows[0]) : [];
    const safeEsc = (v: unknown) =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    const tableHtml =
      keys.length > 0
        ? `<table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:16px;">
            <thead><tr>${keys.map((k) => `<th style="border:1px solid #cbd5e1;padding:6px 8px;background:#0f172a;color:#f8fafc;text-align:start;">${safeEsc(k)}</th>`).join('')}</tr></thead>
            <tbody>${rows.map((r) => `<tr>${keys.map((k) => `<td style="border:1px solid #e2e8f0;padding:6px 8px;">${safeEsc(r[k])}</td>`).join('')}</tr>`).join('')}</tbody>
          </table>`
        : '';
    const html = `<!doctype html><html lang="${language}" dir="${isAr ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><title>${safeEsc(exportPayload.title)}</title><link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet"></head><body style="font-family:'Tajawal',sans-serif;padding:28px;color:#0f172a;max-width:1100px;margin:auto;">
      <div style="background:#0f172a;color:#fff;padding:18px 22px;border-radius:10px;">
        <div style="font-size:11px;color:#38bdf8;">FMIP ANALYTICAL REPORT · ${safeEsc(reportRegion)}</div>
        <h1 style="margin:6px 0 4px;font-size:20px;">${safeEsc(exportPayload.title)}</h1>
        <p style="margin:0;color:#cbd5e1;font-size:13px;">${safeEsc(exportPayload.summary)}</p>
      </div>
      ${tableHtml}
      <p style="color:#64748b;font-size:11px;margin-top:24px;">Generated by FMIP Analytical Engine — Informational analysis only.</p>
    </body></html>`;
    downloadTextFile(`${reportRegion.toLowerCase()}_${reportType.toLowerCase()}_fmip.html`, html, 'text/html;charset=utf-8');
  };

  const isDailyView = reportType === 'DAILY_CONCLUSION' || reportType === 'SESSION_REPORTS';
  const curCode = sessionReport?.currencyCode ?? regionProfile.currencyCode;

  return (
    <div className="space-y-6">
      {/* Hero Quick Reports & PDF Executive Download Deck */}
      <div className="p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-slate-800/90 bg-slate-900 dark:bg-[#080E1B] text-white space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-sky-500/15 text-sky-400 border border-sky-500/25 shrink-0">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold tracking-tight">
                  {isAr ? 'مركز تصدير تقارير الإغلاق التنفيذية (.PDF)' : 'Executive Closing Reports & PDF Export Deck'}
                </h2>
                <span className="text-xs font-mono text-sky-400 font-semibold">
                  {regionProfile.flag} {reportRegion}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {isAr
                  ? 'ملفات PDF منسقة متعددة الصفحات جاهزة فوراً بالعربية والإنجليزية، إضافة لملفات Excel CSV و HTML'
                  : 'Prepared multi-page A4 PDF dossiers in English LTR & Arabic RTL, plus Excel CSV & HTML bundles'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setQuickModalOpen(true)}
              className="px-3.5 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isAr ? 'نافذة التصدير الشاملة' : 'Export Modal'}</span>
            </button>
          </div>
        </div>

        {(pdfProgress || pdfNotice) && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border border-sky-500/30 bg-sky-500/10 text-xs text-sky-200">
            {pdfProgress ? (
              <div className="flex items-center gap-2">
                <CoolSpinner size="xs" variant="cyber" />
                <span>
                  {pdfProgress.lang === 'ar'
                    ? `جاري تصدير ملف PDF العربي... (${pdfProgress.pct}%)`
                    : `Generating designed PDF pages... (${pdfProgress.pct}%)`}
                </span>
              </div>
            ) : (
              <span>{pdfNotice}</span>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Card 1: English Executive PDF */}
          <button
            type="button"
            onClick={() => void handleDownloadPdfReport('en')}
            disabled={(!sessionReport && isDailyView) || Boolean(pdfProgress)}
            className="p-3.5 rounded-lg border border-emerald-500/30 bg-emerald-500/5 hover:bg-emerald-500/15 text-start flex flex-col justify-between gap-2 transition group disabled:opacity-50"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-emerald-400" />
                <span>English Executive PDF</span>
              </span>
              <span className="text-[10px] font-mono font-bold text-emerald-400">
                A4 .PDF
              </span>
            </div>
            <p className="text-[11px] text-slate-300 leading-snug">
              Cover banner, KPIs, metals/oils, sector flows, paginated equities & news brief.
            </p>
            <div className="text-xs font-semibold text-emerald-400 flex items-center gap-1 pt-1">
              <Download className="w-3 h-3" />
              <span>Download PDF (EN)</span>
            </div>
          </button>

          {/* Card 2: Arabic RTL Executive PDF */}
          <button
            type="button"
            onClick={() => void handleDownloadPdfReport('ar')}
            disabled={(!sessionReport && isDailyView) || Boolean(pdfProgress)}
            className="p-3.5 rounded-lg border border-indigo-500/30 bg-indigo-500/5 hover:bg-indigo-500/15 text-start flex flex-col justify-between gap-2 transition group disabled:opacity-50"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-indigo-400" />
                <span>تقرير PDF عربي متكامل</span>
              </span>
              <span className="text-[10px] font-mono font-bold text-indigo-300">
                RTL .PDF
              </span>
            </div>
            <p className="text-[11px] text-slate-300 leading-snug">
              تقرير PDF مصمم بالكامل بخط تجوال مع المؤشرات وكافة الأسهم والمعادن والأخبار.
            </p>
            <div className="text-xs font-semibold text-indigo-400 flex items-center gap-1 pt-1">
              <Download className="w-3 h-3" />
              <span>تحميل ملف PDF (عربي)</span>
            </div>
          </button>

          {/* Card 3: All Equities CSV */}
          <button
            type="button"
            onClick={handleDownloadAllStocksCsv}
            disabled={!sessionReport || !sessionReport.allStocks?.length}
            className="p-3.5 rounded-lg border border-sky-500/30 bg-sky-500/5 hover:bg-sky-500/15 text-start flex flex-col justify-between gap-2 transition group disabled:opacity-50"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-sky-400" />
                <span>{isAr ? 'كافة أسهم السوق (.CSV)' : 'All Listed Equities (.CSV)'}</span>
              </span>
              <span className="text-[10px] font-mono font-bold text-sky-400">
                EXCEL
              </span>
            </div>
            <p className="text-[11px] text-slate-300 leading-snug">
              {isAr ? 'أسعار الإغلاق ونسب التغير والسيولة والحجم لكافة شركات السوق.' : 'Full prices, 1D changes, volume and dollar turnover for all stocks.'}
            </p>
            <div className="text-xs font-semibold text-sky-400 flex items-center gap-1 pt-1">
              <Download className="w-3 h-3" />
              <span>{isAr ? 'تصدير الأسهم' : 'Export Equities'}</span>
            </div>
          </button>

          {/* Card 4: Sector Flows CSV */}
          <button
            type="button"
            onClick={handleDownloadSectorsCsv}
            disabled={!sessionReport || !sessionReport.sectors?.length}
            className="p-3.5 rounded-lg border border-purple-500/30 bg-purple-500/5 hover:bg-purple-500/15 text-start flex flex-col justify-between gap-2 transition group disabled:opacity-50"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-purple-400" />
                <span>{isAr ? 'سيولة القطاعات (.CSV)' : 'Sector Dispersion (.CSV)'}</span>
              </span>
              <span className="text-[10px] font-mono font-bold text-purple-400">
                CSV
              </span>
            </div>
            <p className="text-[11px] text-slate-300 leading-snug">
              {isAr ? 'الأداء المرجح لكل قطاع والسيولة وعدد الأسهم الصاعدة والهابطة.' : 'Weighted sector returns, net turnover, and advancer/decliner count.'}
            </p>
            <div className="text-xs font-semibold text-purple-400 flex items-center gap-1 pt-1">
              <Download className="w-3 h-3" />
              <span>{isAr ? 'تصدير القطاعات' : 'Export Sectors'}</span>
            </div>
          </button>
        </div>
      </div>

      {/* Control Header & 9-Market Selector */}
      <div className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1424] rounded-xl space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as ReportType)}
              aria-label="Report template"
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#060A13]"
            >
              <option value="DAILY_CONCLUSION">
                {isAr ? '0. تقرير الإغلاق اليومي الشامل (الأسهم والمعادن والأخبار)' : '0. Post-Market Closing Report (Stocks, Metals & News)'}
              </option>
              <option value="GLOBAL_9_DIGEST">
                {isAr ? '1. الملخص اليومي للأسواق العالمية التسع' : '1. All 9 Markets Global Daily Digest'}
              </option>
              <option value="SESSION_REPORTS">
                {isAr ? '2. مراحل الجلسة اليومية (الافتتاح / المنتصف / الإغلاق)' : '2. Session Phase Timeline (Pre / Mid / Close)'}
              </option>
              <option value="COMPANY_RESEARCH">
                {isAr ? '3. ملف أبحاث الشركة المحدد' : '3. Company Research Dossier'}
              </option>
              <option value="SECTOR">
                {isAr ? '4. تقرير أداء القطاعات' : '4. Sector Dispersion Report'}
              </option>
              <option value="ECONOMIC">
                {isAr ? '5. تقرير الاقتصاد الكلي وأسعار الصرف' : '5. Macro & FX Brief'}
              </option>
              <option value="TECHNICAL">
                {isAr ? '6. مسح الإشارات الفنية' : '6. Technical Signal Scan'}
              </option>
              <option value="PORTFOLIO">
                {isAr ? '7. تقرير أداء المحفظة' : '7. Portfolio Performance'}
              </option>
              <option value="RISK">
                {isAr ? '8. تحليل المخاطر والقيمة المعرضة للخطر' : '8. Portfolio Risk & VaR'}
              </option>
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
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingReport ? 'animate-spin' : ''}`} />
              <span>{isAr ? 'تحديث' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              disabled={Boolean(pdfProgress)}
              onClick={() => void handleDownloadPdfReport('en')}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 font-semibold disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isAr ? 'PDF إنجليزي' : 'Download PDF (EN)'}</span>
            </button>
            <button
              type="button"
              disabled={Boolean(pdfProgress)}
              onClick={() => void handleDownloadPdfReport('ar')}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-semibold disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isAr ? 'PDF عربي' : 'Download PDF (AR)'}</span>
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
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-sky-600 text-white rounded-lg hover:bg-sky-700 font-medium"
            >
              <Save className="w-3.5 h-3.5" /> {isAr ? 'حفظ' : 'Save'}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              CSV
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              JSON
            </button>
            <button
              type="button"
              onClick={handleExportHtml}
              className="px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              HTML
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Printer className="w-3.5 h-3.5" /> {isAr ? 'طباعة' : 'Print'}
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
          <div className="fmip-panel border-s-2 border-s-sky-500 p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-sky-600 dark:text-sky-400">
                {isAr ? 'التقرير اليومي التلقائي الشامل' : 'AUTOMATED 9-MARKET DAILY EXECUTIVE DIGEST'}
              </div>
              <h2 className="text-base font-bold mt-1 text-slate-900 dark:text-white">
                {isAr
                  ? 'مقارنة الأداء اليومي واتساع السيولة عبر البورصات العالمية التسع'
                  : 'Cross-Exchange Daily Performance, Breadth & Sector Leadership'}
              </h2>
            </div>
            {loadingDigest && (
              <span className="text-xs font-mono text-sky-500 flex items-center gap-1.5">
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
          <div className="fmip-panel border-s-2 border-s-sky-500 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-sky-600 dark:text-sky-400">
                  <span>
                    {regionProfile.flag} {sessionReport.exchangeName ?? regionProfile.exchangeName} · {sessionReport.conclusion.date}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-semibold ${
                      sessionReport.isAfterClose
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                    }`}
                  >
                    {isAr
                      ? sessionReport.closingStatusLabelAr ??
                        (sessionReport.isAfterClose ? 'تقرير ما بعد الإغلاق المعتمد' : 'تحديث أثناء الجلسة')
                      : sessionReport.closingStatusLabelEn ??
                        (sessionReport.isAfterClose ? 'Post-Market Closing Verified' : 'Intraday Snapshot')}
                  </span>
                </div>
                <h2 className="text-base font-bold mt-1 text-slate-900 dark:text-white">
                  {isAr ? sessionReport.conclusion.regimeLabelAr : sessionReport.conclusion.regimeLabelEn}
                </h2>
              </div>
              <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                <span
                  className={`px-2.5 py-1 rounded border font-semibold ${
                    (sessionReport.benchmarkChangePct ?? 0) >= 0
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/35'
                      : 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/35'
                  }`}
                >
                  {sessionReport.benchmarkName ?? regionProfile.mainIndexName}:{' '}
                  {sessionReport.benchmarkClose?.toLocaleString('en-US', { maximumFractionDigits: 2 }) ?? '—'}{' '}
                  ({(sessionReport.benchmarkChangePct ?? 0) >= 0 ? '▲ ' : '▼ '}
                  {formatSignedPct(sessionReport.benchmarkChangePct ?? 0)})
                </span>
              </div>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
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
                {sessionReport.conclusion.breadthAdvancers} {isAr ? 'صاعد' : '↑'} / {sessionReport.conclusion.breadthDecliners} {isAr ? 'هابط' : '↓'}
              </div>
            </div>
            <div className="p-3.5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg">
              <div className="text-[11px] uppercase text-slate-500">
                {isAr ? `قيمة التداول (${currency})` : `Session Turnover (${currency})`}
              </div>
              <div className="text-lg font-bold font-mono tabular-nums mt-0.5">
                {(() => {
                  const list = sessionReport.allStocks?.length ? sessionReport.allStocks : sessionReport.mostActive ?? [];
                  const rawTurnover = list.reduce((acc, s) => acc + (s.dollarVolume ?? 0), 0);
                  return rawTurnover > 0
                    ? formatRegionalCompact(rawTurnover, curCode, currency, usdEgp)
                    : sessionReport.conclusion.turnoverText;
                })()}
              </div>
              <div className="text-[11px] text-slate-400">
                {isAr
                  ? `القطاع القائد: ${translateSectorAr(sessionReport.conclusion.topSectorName)}`
                  : `Leader: ${sessionReport.conclusion.topSectorName}`}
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
                    <th className="text-start px-3 py-2">{isAr ? 'الرمز' : 'Symbol'}</th>
                    <th className="text-start px-3 py-2">{isAr ? 'القطاع' : 'Sector'}</th>
                    <th className="text-end px-3 py-2">{isAr ? `الإغلاق (${currency})` : `Close (${currency})`}</th>
                    <th className="text-end px-3 py-2">{isAr ? 'التغير اليومي' : '1D %'}</th>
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
                      <td className="px-3 py-2 text-slate-500 truncate max-w-[140px]">
                        {isAr ? translateSectorAr(r.sector) : r.sector}
                      </td>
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
                <h3 className="text-sm font-semibold">{isAr ? 'أكثر الأسهم تراجعاً عند الإغلاق' : `${reportRegion} Top Daily Decliners`}</h3>
              </div>
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500">
                  <tr>
                    <th className="text-start px-3 py-2">{isAr ? 'الرمز' : 'Symbol'}</th>
                    <th className="text-start px-3 py-2">{isAr ? 'القطاع' : 'Sector'}</th>
                    <th className="text-end px-3 py-2">{isAr ? `الإغلاق (${currency})` : `Close (${currency})`}</th>
                    <th className="text-end px-3 py-2">{isAr ? 'التغير اليومي' : '1D %'}</th>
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
                      <td className="px-3 py-2 text-slate-500 truncate max-w-[140px]">
                        {isAr ? translateSectorAr(r.sector) : r.sector}
                      </td>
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

          {/* Live Precious Metals & Energy Oils Snapshot */}
          {(sessionReport.commodities?.length ?? 0) > 0 && (
            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4 text-amber-500" />
                  <h3 className="text-sm font-semibold">
                    {isAr ? `أسعار المعادن الثمينة والطاقة والنفط (${currency})` : `Precious Metals & Energy Oils (${currency})`}
                  </h3>
                </div>
                <span className="text-[11px] text-slate-400">
                  {sessionReport.commodities!.length} {isAr ? 'سلعة' : 'commodities'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4">
                {sessionReport.commodities!.map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F172A] space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-mono font-semibold">{c.symbol}</span>
                      <span>{c.unit}</span>
                    </div>
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                      {isAr ? c.nameAr : c.name}
                    </div>
                    <div className="flex items-baseline justify-between pt-1">
                      <span className="font-mono font-bold text-sm tabular-nums text-sky-600 dark:text-sky-400">
                        {formatRegionalPrice(c.priceUsd, 'USD', currency, usdEgp)}
                      </span>
                      <span
                        className={`font-mono text-xs font-semibold ${
                          c.change24hPct >= 0 ? 'text-emerald-500' : 'text-rose-500'
                        }`}
                      >
                        {formatSignedPct(c.change24hPct)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Region-Pure Market News Digest */}
          {(sessionReport.marketNews?.length ?? 0) > 0 && (
            <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Newspaper className="w-4 h-4 text-sky-500" />
                  <h3 className="text-sm font-semibold">
                    {isAr
                      ? `أخبار السوق الحصرية — ${regionProfile.countryNameAr || regionProfile.countryName}`
                      : `${reportRegion} Market-Specific Closing News`}
                  </h3>
                </div>
                <span className="text-[11px] text-slate-400">
                  {sessionReport.marketNews!.length} {isAr ? 'خبراً' : 'articles'}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-4 max-h-[380px] overflow-y-auto">
                {sessionReport.marketNews!.map((n) => (
                  <a
                    key={n.id}
                    href={/^https?:\/\//i.test(n.url) ? n.url : '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] hover:border-sky-500/50 transition space-y-1.5 block"
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-medium truncate">{n.source}</span>
                      <span className="flex items-center gap-1 shrink-0">
                        <span>{isAr ? n.sectorAr ?? translateSectorAr(n.sector) : n.sector}</span>
                        <ExternalLink className="w-3 h-3 text-sky-500" />
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-relaxed line-clamp-2">
                      {isAr && n.titleAr ? n.titleAr : n.title}
                    </div>
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Complete All-Stocks Market Table (Searchable & Converted to Display Currency) */}
          {(() => {
            const fullList =
              sessionReport.allStocks && sessionReport.allStocks.length > 0
                ? sessionReport.allStocks
                : sessionReport.mostActive ?? [];
            if (fullList.length === 0) return null;
            const q = stocksFilter.trim().toLowerCase();
            const filtered = q
              ? fullList.filter(
                  (r) =>
                    r.symbol.toLowerCase().includes(q) ||
                    r.code.toLowerCase().includes(q) ||
                    r.name.toLowerCase().includes(q) ||
                    r.sector.toLowerCase().includes(q),
                )
              : fullList;
            return (
              <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold">
                    {isAr
                      ? `جميع أسهم ${regionProfile.countryNameAr || reportRegion} عند الإغلاق (${filtered.length} من ${fullList.length})`
                      : `Complete ${reportRegion} Equities Table (${filtered.length} of ${fullList.length} Stocks)`}
                  </h3>
                  <div className="relative w-64 no-print">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-2.5" />
                    <input
                      type="text"
                      value={stocksFilter}
                      onChange={(e) => setStocksFilter(e.target.value)}
                      placeholder={isAr ? 'ابحث في أسهم التقرير...' : 'Filter equities in report...'}
                      className="w-full ps-8 pe-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                    />
                  </div>
                </div>
                <div className="overflow-x-auto max-h-[460px]">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 sticky top-0">
                      <tr>
                        <th className="text-start px-3 py-2">{isAr ? 'الرمز' : 'Symbol'}</th>
                        <th className="text-start px-3 py-2">{isAr ? 'الشركة' : 'Company'}</th>
                        <th className="text-start px-3 py-2">{isAr ? 'القطاع' : 'Sector'}</th>
                        <th className="text-end px-3 py-2">{isAr ? `الإغلاق (${currency})` : `Close (${currency})`}</th>
                        <th className="text-end px-3 py-2">{isAr ? 'تغير اليوم' : '1D %'}</th>
                        <th className="text-end px-3 py-2">{isAr ? 'تغير 5 أيام' : '5D %'}</th>
                        <th className="text-end px-3 py-2">{isAr ? `السيولة (${currency})` : `Turnover (${currency})`}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {filtered.map((r) => (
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
                          <td className="px-3 py-2 truncate max-w-[200px]">{r.name}</td>
                          <td className="px-3 py-2 text-slate-500">
                            {isAr ? translateSectorAr(r.sector) : r.sector}
                          </td>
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
            );
          })()}
        </div>
      ) : isDailyView ? (
        <div className="p-8 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-xl text-center space-y-3">
          {loadingReport ? (
            <>
              <RefreshCw className="w-6 h-6 text-sky-500 animate-spin mx-auto" />
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isAr
                  ? `جاري تجهيز تقرير الإغلاق الشامل لسوق ${regionProfile.countryNameAr || reportRegion}...`
                  : `Compiling ${reportRegion} Post-Market Closing Report...`}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'يتم تحميل جميع الأسهم، المعادن الثمينة، النفط، والأخبار الحصرية للسوق.'
                  : 'Fetching complete equities list, precious metals, energy oils, and market-specific news.'}
              </p>
            </>
          ) : (
            <>
              <div className="text-sm font-bold text-slate-800 dark:text-slate-200">
                {isAr ? 'تعذر تحميل تقرير الجلسة حالياً' : 'Closing Report Currently Unavailable'}
              </div>
              <button
                type="button"
                onClick={refreshActiveReport}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-600 text-white rounded text-xs font-semibold hover:bg-sky-700"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{isAr ? 'إعادة تحميل التقرير' : 'Reload Closing Report'}</span>
              </button>
            </>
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

      {/* Quick Report Download Modal */}
      <QuickReportDownloadModal
        isOpen={quickModalOpen}
        onClose={() => setQuickModalOpen(false)}
        defaultRegion={reportRegion}
      />
    </div>
  );
};
