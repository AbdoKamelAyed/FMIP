import React, { useEffect, useState } from 'react';
import {
  Check,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Globe2,
  X,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.ts';
import { INTERNATIONAL_MARKETS } from '../../data/internationalMarketsData.ts';
import { buildStandaloneClosingReportHtml } from '../../engines/closingReportExporter.ts';
import { generateAndDownloadClosingPdf } from '../../engines/pdfReportExporter.ts';
import { downloadTextFile } from '../../utils/formatters.ts';
import { apiFetchJson } from '../../utils/apiClient.ts';
import type { DailySessionReportPayload, LanguageCode, MarketRegion } from '../../shared/types.ts';
import { CoolSpinner } from './CoolSpinner.tsx';

interface QuickReportDownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultRegion?: MarketRegion;
}

export const QuickReportDownloadModal: React.FC<QuickReportDownloadModalProps> = ({
  isOpen,
  onClose,
  defaultRegion,
}) => {
  const { marketRegion, currency, language, overview } = useAppStore();
  const isAr = language === 'ar';
  const usdEgp = overview?.usdEgpRate ?? 54.07;

  const [targetRegion, setTargetRegion] = useState<MarketRegion>(defaultRegion || marketRegion);
  const [sessionReport, setSessionReport] = useState<DailySessionReportPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [pdfProgress, setPdfProgress] = useState<{ lang: LanguageCode; pct: number } | null>(null);
  const [downloadSuccess, setDownloadSuccess] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    if (defaultRegion) setTargetRegion(defaultRegion);
    else setTargetRegion(marketRegion);
  }, [defaultRegion, marketRegion]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
    setDownloadError(null);
    apiFetchJson<DailySessionReportPayload>(
      `/api/market/session-report?region=${encodeURIComponent(targetRegion)}`,
    )
      .then((json) => {
        if (active) setSessionReport(json);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, targetRegion]);

  if (!isOpen) return null;

  const profile = INTERNATIONAL_MARKETS[targetRegion] || INTERNATIONAL_MARKETS.EGX;
  const dateStr = sessionReport?.conclusion.date || overview?.asOfDate || 'latest';

  const notifyDownloaded = (label: string) => {
    setDownloadError(null);
    setDownloadSuccess(label);
    setTimeout(() => setDownloadSuccess(null), 3200);
  };

  const handleDownloadPdf = async (lang: LanguageCode) => {
    if (!sessionReport || pdfProgress) return;
    setDownloadError(null);
    setPdfProgress({ lang, pct: 5 });
    try {
      const filename = await generateAndDownloadClosingPdf(
        sessionReport,
        { lang, currency, usdEgp },
        (pct) => setPdfProgress({ lang, pct }),
      );
      notifyDownloaded(filename);
    } catch {
      setDownloadError(
        isAr
          ? 'تعذر تجهيز ملف PDF مباشرة، يمكنك استخدام صيغة HTML أو إعادة المحاولة.'
          : 'Unable to compile PDF file right now. Please try again or use HTML export.',
      );
    } finally {
      setPdfProgress(null);
    }
  };

  const handleDownloadHtmlReport = (lang: LanguageCode) => {
    if (!sessionReport) return;
    const html = buildStandaloneClosingReportHtml(sessionReport, {
      lang,
      currency,
      usdEgp,
    });
    const filename = `${targetRegion.toLowerCase()}_closing_report_${lang}_${dateStr}.html`;
    downloadTextFile(filename, html, 'text/html;charset=utf-8');
    notifyDownloaded(filename);
  };

  const handleDownloadAllStocksCsv = () => {
    if (!sessionReport) return;
    const stocks = sessionReport.allStocks || [];
    if (stocks.length === 0) return;
    const headers = ['Symbol', 'Code', 'Name', 'Close', 'ChangePercent', 'DollarVolume', 'Sector'];
    const rows = stocks.map((s) => [
      JSON.stringify(s.symbol),
      JSON.stringify(s.code),
      JSON.stringify(s.name),
      s.close,
      s.changePercent,
      s.dollarVolume,
      JSON.stringify(s.sector || ''),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const filename = `${targetRegion.toLowerCase()}_all_stocks_${dateStr}.csv`;
    downloadTextFile(filename, csv, 'text/csv;charset=utf-8');
    notifyDownloaded(filename);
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
    const filename = `${targetRegion.toLowerCase()}_sectors_${dateStr}.csv`;
    downloadTextFile(filename, csv, 'text/csv;charset=utf-8');
    notifyDownloaded(filename);
  };

  const handleDownloadJson = () => {
    if (!sessionReport) return;
    const filename = `${targetRegion.toLowerCase()}_session_report_${dateStr}.json`;
    downloadTextFile(
      filename,
      JSON.stringify(sessionReport, null, 2),
      'application/json',
    );
    notifyDownloaded(filename);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80">
      <div className="relative w-full max-w-2xl bg-white dark:bg-[#0A101D] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl p-5 space-y-4 text-slate-800 dark:text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-sky-500/15 text-sky-500 border border-sky-500/25">
              <Download className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <span>{isAr ? 'مركز تصدير التقارير التنفيذية (PDF & البيانات)' : 'Executive Report & Data Export Center'}</span>
                <span className="text-xs font-mono text-sky-500">({profile.flag} {targetRegion})</span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'ملفات PDF مصممة متعددة الصفحات بالعربية والإنجليزية + جداول CSV و HTML و JSON'
                  : 'Prepared multi-page A4 PDF dossiers (EN & AR RTL), interactive HTML, Excel CSV & JSON'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close download modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Region Selector Bar */}
        <div className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-[#060A13] border border-slate-200 dark:border-slate-800 text-xs">
          <Globe2 className="w-4 h-4 text-sky-500 shrink-0" />
          <span className="text-slate-600 dark:text-slate-300 shrink-0 font-medium">
            {isAr ? 'اختر السوق:' : 'Target Exchange:'}
          </span>
          <select
            aria-label="Select report market region"
            value={targetRegion}
            onChange={(e) => setTargetRegion(e.target.value as MarketRegion)}
            className="flex-1 px-2.5 py-1.5 rounded-md bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
          >
            {(Object.keys(INTERNATIONAL_MARKETS) as MarketRegion[]).map((reg) => (
              <option key={reg} value={reg}>
                {INTERNATIONAL_MARKETS[reg].flag} {reg} — {INTERNATIONAL_MARKETS[reg].countryName} ({INTERNATIONAL_MARKETS[reg].mainIndexName})
              </option>
            ))}
          </select>
        </div>

        {/* PDF Progress Indicator */}
        {pdfProgress && (
          <div className="p-3 rounded-lg bg-sky-500/10 border border-sky-500/30 text-sky-600 dark:text-sky-300 text-xs flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CoolSpinner size="xs" variant="cyber" />
              <span className="font-semibold">
                {pdfProgress.lang === 'ar'
                  ? `جارٍ بناء صفحات تقرير PDF العربي المنسق... (${pdfProgress.pct}%)`
                  : `Rendering formatted multi-page PDF dossier... (${pdfProgress.pct}%)`}
              </span>
            </div>
            <div className="w-24 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-sky-500 transition-all duration-200"
                style={{ width: `${pdfProgress.pct}%` }}
              />
            </div>
          </div>
        )}

        {/* Success / Error Alerts */}
        {downloadSuccess && (
          <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span className="truncate font-mono">{isAr ? `تم التنزيل: ${downloadSuccess}` : `Downloaded: ${downloadSuccess}`}</span>
          </div>
        )}
        {downloadError && (
          <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs">
            {downloadError}
          </div>
        )}

        {/* Loading Spinner */}
        {loading && (
          <div className="py-8 flex flex-col items-center justify-center gap-2.5">
            <CoolSpinner size="lg" variant="cyber" />
            <span className="text-xs text-slate-400 font-mono">
              {isAr ? 'جارٍ تجميع بيانات التقرير والأسهم...' : 'Compiling session dossier & equity data...'}
            </span>
          </div>
        )}

        {/* 1-Click Download Grid */}
        {!loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* 1. English Executive PDF */}
            <button
              type="button"
              disabled={!sessionReport || Boolean(pdfProgress)}
              onClick={() => void handleDownloadPdf('en')}
              className="p-3.5 rounded-xl border border-emerald-500/35 bg-emerald-500/5 hover:bg-emerald-500/10 text-start flex flex-col justify-between gap-2 transition group disabled:opacity-50"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    English Executive PDF
                  </span>
                </div>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-bold">
                  A4 .PDF
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                Multi-page executive cover, 4 KPI metrics, commodities, sector flows, paginated equities & news.
              </p>
              <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 pt-0.5">
                <Download className="w-3.5 h-3.5" />
                <span>Download English PDF</span>
              </div>
            </button>

            {/* 2. Arabic Executive RTL PDF */}
            <button
              type="button"
              disabled={!sessionReport || Boolean(pdfProgress)}
              onClick={() => void handleDownloadPdf('ar')}
              className="p-3.5 rounded-xl border border-indigo-500/35 bg-indigo-500/5 hover:bg-indigo-500/10 text-start flex flex-col justify-between gap-2 transition group disabled:opacity-50"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-indigo-500 shrink-0" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    تقرير الإغلاق التنفيذي (عربي)
                  </span>
                </div>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-indigo-500/20 text-indigo-600 dark:text-indigo-300 font-bold">
                  RTL .PDF
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                ملف PDF عربي منسق متعدد الصفحات بخط تجوال يشمل غلاف الجلسة والمعادن وكافة الأسهم والأخبار.
              </p>
              <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 flex items-center gap-1 pt-0.5">
                <Download className="w-3.5 h-3.5" />
                <span>تحميل التقرير العربي PDF</span>
              </div>
            </button>

            {/* 3. All Stocks CSV Table */}
            <button
              type="button"
              disabled={!sessionReport || !sessionReport.allStocks?.length}
              onClick={handleDownloadAllStocksCsv}
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#060A13] hover:border-sky-500/40 text-start flex flex-col justify-between gap-2 transition disabled:opacity-50"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-sky-500 shrink-0" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {isAr ? 'جدول كافة الأسهم (.CSV)' : 'All Listed Equities (.CSV)'}
                  </span>
                </div>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-sky-500/15 text-sky-600 dark:text-sky-400 font-semibold">
                  EXCEL / CSV
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                {isAr
                  ? 'بيانات الإغلاق، التغير اليومي، السيولة، والحجم لكافة شركات السوق.'
                  : 'Full closing price, 1D %, turnover, and volume for all equities in the active exchange.'}
              </p>
              <div className="text-xs font-semibold text-sky-600 dark:text-sky-400 flex items-center gap-1 pt-0.5">
                <Download className="w-3.5 h-3.5" />
                <span>{isAr ? 'تصدير ملف CSV' : 'Export Equities CSV'}</span>
              </div>
            </button>

            {/* 4. Interactive HTML / Sectors */}
            <button
              type="button"
              disabled={!sessionReport || !sessionReport.sectors?.length}
              onClick={handleDownloadSectorsCsv}
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#060A13] hover:border-purple-500/40 text-start flex flex-col justify-between gap-2 transition disabled:opacity-50"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-purple-500 shrink-0" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {isAr ? 'سيولة القطاعات (.CSV)' : 'Sector Dispersion (.CSV)'}
                  </span>
                </div>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-purple-500/15 text-purple-600 dark:text-purple-400 font-semibold">
                  CSV
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                {isAr
                  ? 'الأداء المرجح لكل قطاع ونسبة الشركات الصاعدة والهابطة وإجمالي التداول.'
                  : 'Weighted sector percentage change, total turnover, and advancer/decliner distribution.'}
              </p>
              <div className="text-xs font-semibold text-purple-600 dark:text-purple-400 flex items-center gap-1 pt-0.5">
                <Download className="w-3.5 h-3.5" />
                <span>{isAr ? 'تصدير قطاعات CSV' : 'Export Sectors CSV'}</span>
              </div>
            </button>
          </div>
        )}

        {/* Footer HTML / JSON / Close */}
        <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!sessionReport}
              onClick={() => handleDownloadHtmlReport('en')}
              className="text-[11px] font-mono text-slate-500 hover:text-sky-500 inline-flex items-center gap-1 disabled:opacity-40"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>HTML (EN)</span>
            </button>
            <button
              type="button"
              disabled={!sessionReport}
              onClick={() => handleDownloadHtmlReport('ar')}
              className="text-[11px] font-mono text-slate-500 hover:text-sky-500 inline-flex items-center gap-1 disabled:opacity-40"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>HTML (AR)</span>
            </button>
            <button
              type="button"
              disabled={!sessionReport}
              onClick={handleDownloadJson}
              className="text-[11px] font-mono text-slate-500 hover:text-sky-500 disabled:opacity-40"
            >
              {isAr ? 'ملف JSON' : 'Raw JSON'}
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-md text-xs font-medium"
          >
            {isAr ? 'إغلاق' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
