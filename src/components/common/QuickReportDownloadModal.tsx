import React, { useEffect, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  Sparkles,
  X,
  Globe2,
  Check,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.ts';
import { INTERNATIONAL_MARKETS } from '../../data/internationalMarketsData.ts';
import { buildStandaloneClosingReportHtml } from '../../engines/closingReportExporter.ts';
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
  const [downloadSuccess, setDownloadSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (defaultRegion) setTargetRegion(defaultRegion);
    else setTargetRegion(marketRegion);
  }, [defaultRegion, marketRegion]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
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
    setDownloadSuccess(label);
    setTimeout(() => setDownloadSuccess(null), 2500);
  };

  const handleDownloadClosingReport = (lang: LanguageCode) => {
    if (!sessionReport) return;
    const html = buildStandaloneClosingReportHtml(sessionReport, {
      lang,
      currency,
      usdEgp,
    });
    const filename = `${targetRegion.toLowerCase()}_closing_report_${lang}_${dateStr}.html`;
    downloadTextFile(filename, html, 'text/html;charset=utf-8');
    notifyDownloaded(lang === 'ar' ? 'التقرير العربي (HTML/PDF)' : 'English Closing Report');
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
    downloadTextFile(`${targetRegion.toLowerCase()}_all_stocks_${dateStr}.csv`, csv, 'text/csv;charset=utf-8');
    notifyDownloaded(isAr ? 'بيانات كافة الأسهم (.CSV)' : 'All Equities CSV');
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
    downloadTextFile(`${targetRegion.toLowerCase()}_sectors_${dateStr}.csv`, csv, 'text/csv;charset=utf-8');
    notifyDownloaded(isAr ? 'سيولة القطاعات (.CSV)' : 'Sector Flows CSV');
  };

  const handleDownloadJson = () => {
    if (!sessionReport) return;
    downloadTextFile(
      `${targetRegion.toLowerCase()}_session_report_${dateStr}.json`,
      JSON.stringify(sessionReport, null, 2),
      'application/json',
    );
    notifyDownloaded('JSON Dataset');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
      <div className="relative w-full max-w-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl p-5 space-y-4 text-slate-800 dark:text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-sky-500/15 text-sky-400">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold flex items-center gap-1.5">
                <span>{isAr ? 'مركز تحميل التقارير اليومية' : 'Market Reports Download Center'}</span>
                <span className="text-xs font-mono text-sky-400">({profile.flag} {targetRegion})</span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'تقارير إغلاق شاملة، جداول الأسهم، وحركات السيولة بصيغ HTML و CSV و JSON'
                  : 'Standalone closing reports, all-equities tables & liquidity flows in HTML, CSV & JSON'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Region Selector Bar */}
        <div className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 text-xs">
          <Globe2 className="w-4 h-4 text-sky-400 shrink-0" />
          <span className="text-slate-600 dark:text-slate-300 shrink-0 font-medium">
            {isAr ? 'اختر السوق:' : 'Select Market:'}
          </span>
          <select
            aria-label="Select report market region"
            value={targetRegion}
            onChange={(e) => setTargetRegion(e.target.value as MarketRegion)}
            className="flex-1 px-2.5 py-1 rounded bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white"
          >
            {(Object.keys(INTERNATIONAL_MARKETS) as MarketRegion[]).map((reg) => (
              <option key={reg} value={reg}>
                {INTERNATIONAL_MARKETS[reg].flag} {reg} — {INTERNATIONAL_MARKETS[reg].countryName} ({INTERNATIONAL_MARKETS[reg].mainIndexName})
              </option>
            ))}
          </select>
        </div>

        {/* Success Alert */}
        {downloadSuccess && (
          <div className="p-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2 animate-in fade-in">
            <Check className="w-4 h-4 shrink-0" />
            <span>{isAr ? `تم بدء تحميل: ${downloadSuccess}` : `Download started: ${downloadSuccess}`}</span>
          </div>
        )}

        {/* Loading Spinner */}
        {loading && (
          <div className="py-8 flex flex-col items-center justify-center gap-2">
            <CoolSpinner size="lg" variant="cyber" />
            <span className="text-xs text-slate-400 font-mono">
              {isAr ? 'جارٍ تجميع بيانات التقرير والأسهم...' : 'Compiling session report & equity data...'}
            </span>
          </div>
        )}

        {/* 1-Click Download Grid */}
        {!loading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* 1. English Closing Report HTML / PDF */}
            <button
              type="button"
              onClick={() => handleDownloadClosingReport('en')}
              className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 hover:bg-emerald-500/10 text-start flex flex-col justify-between gap-2.5 transition group"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    English Closing Report
                  </span>
                </div>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-emerald-500/20 text-emerald-400 font-semibold">
                  HTML / PDF
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                Complete all-stocks table, spot gold/oil, sector flows, and verified news in clean LTR layout with auto print styles.
              </p>
              <div className="text-xs font-semibold text-emerald-400 flex items-center gap-1 pt-1">
                <Download className="w-3.5 h-3.5 group-hover:translate-y-0.5 transition-transform" />
                <span>Download Report (EN)</span>
              </div>
            </button>

            {/* 2. Arabic Closing Report HTML / PDF */}
            <button
              type="button"
              onClick={() => handleDownloadClosingReport('ar')}
              className="p-3.5 rounded-xl border border-indigo-500/30 bg-indigo-500/5 hover:bg-indigo-500/10 text-start flex flex-col justify-between gap-2.5 transition group"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-indigo-400 shrink-0" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    تقرير الإغلاق الشامل (عربي)
                  </span>
                </div>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-indigo-500/20 text-indigo-300 font-semibold">
                  RTL / PDF
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                تقرير منسق ومصمم بالكامل بخط تجوال مع جدول كامل لجميع الشركات المتداولة، أسعار الذهب والمعادن، وحصاد الأخبار.
              </p>
              <div className="text-xs font-semibold text-indigo-400 flex items-center gap-1 pt-1">
                <Download className="w-3.5 h-3.5 group-hover:translate-y-0.5 transition-transform" />
                <span>تحميل التقرير (عربي)</span>
              </div>
            </button>

            {/* 3. All Stocks CSV Table */}
            <button
              type="button"
              onClick={handleDownloadAllStocksCsv}
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1120] hover:border-sky-500/40 text-start flex flex-col justify-between gap-2.5 transition group"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-sky-400 shrink-0" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {isAr ? 'جدول كافة الأسهم (.CSV)' : 'All Listed Equities (.CSV)'}
                  </span>
                </div>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-sky-500/15 text-sky-400 font-semibold">
                  EXCEL / CSV
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                {isAr
                  ? 'بيانات الإغلاق، التغير اليومي، السيولة بالعملة المحلية، والحجم لكافة شركات السوق.'
                  : 'Full closing price, 1D %, turnover, and volume for all equities in the active exchange.'}
              </p>
              <div className="text-xs font-semibold text-sky-400 flex items-center gap-1 pt-1">
                <Download className="w-3.5 h-3.5 group-hover:translate-y-0.5 transition-transform" />
                <span>{isAr ? 'تصدير ملف CSV' : 'Export Equities CSV'}</span>
              </div>
            </button>

            {/* 4. Sector Dispersion CSV */}
            <button
              type="button"
              onClick={handleDownloadSectorsCsv}
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1120] hover:border-purple-500/40 text-start flex flex-col justify-between gap-2.5 transition group"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-purple-400 shrink-0" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {isAr ? 'سيولة القطاعات (.CSV)' : 'Sector Dispersion (.CSV)'}
                  </span>
                </div>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-purple-500/15 text-purple-400 font-semibold">
                  CSV
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                {isAr
                  ? 'الأداء المرجح لكل قطاع ونسبة الشركات الصاعدة والهابطة وإجمالي التداول.'
                  : 'Weighted sector percentage change, total turnover, and advancer/decliner distribution.'}
              </p>
              <div className="text-xs font-semibold text-purple-400 flex items-center gap-1 pt-1">
                <Download className="w-3.5 h-3.5 group-hover:translate-y-0.5 transition-transform" />
                <span>{isAr ? 'تصدير قطاعات CSV' : 'Export Sectors CSV'}</span>
              </div>
            </button>
          </div>
        )}

        {/* Footer info & JSON export */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={handleDownloadJson}
            className="text-[11px] font-mono text-slate-500 hover:text-sky-400 flex items-center gap-1"
          >
            <span>{isAr ? 'تحميل بيانات JSON المفتوحة' : 'Export Raw JSON Snapshot'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded text-xs font-medium"
          >
            {isAr ? 'إغلاق' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
