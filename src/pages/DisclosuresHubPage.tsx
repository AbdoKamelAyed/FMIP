import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  Download,
  ExternalLink,
  FileText,
  Info,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { apiFetchJson } from '../utils/apiClient.ts';
import { resolveRuntimeAssetBase } from '../utils/staticMarketFallback.ts';
import type { EgxOfficialDocument } from '../shared/types.ts';

export const DisclosuresHubPage: React.FC = () => {
  const { language } = useAppStore();
  const [documents, setDocuments] = useState<EgxOfficialDocument[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetchJson<{ documents?: EgxOfficialDocument[] }>('/api/market/docs')
      .then((data) => {
        setDocuments(data.documents ?? []);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load documents');
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded bg-sky-600/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Scale className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                {language === 'ar'
                  ? 'اللوائح التنظيمية والإفصاحات الرسمية للبورصة المصرية'
                  : 'EGX Regulatory Framework & Official Disclosure Hub'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {language === 'ar'
                  ? 'قواعد القيد والشطب بالهيئة العامة للرقابة المالية، قواعد بورصة النيل للمشروعات الصغيرة، وآليات التداول وإيقاف الجلسة'
                  : 'FRA listing/delisting decrees, NileX SME requirements, trading circuit breakers & official PDF library'}
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
          <ShieldCheck className="w-4 h-4 text-emerald-500" />
          <span>FRA & EGX Regulatory Repository</span>
        </div>
      </div>

      {/* Main Market vs NileX SMEs Comparator */}
      <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-sky-500" />
            {language === 'ar'
              ? 'مقارنة شروط القيد: السوق الرئيسي مقابل سوق الشركات الصغيرة والمتوسطة (بورصة النيل)'
              : 'Listing Requirements Comparator: EGX Main Market vs NileX SMEs'}
          </h2>
          <span className="text-[11px] font-mono text-slate-400">FRA Decree 108/2021 & Guides</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400">
              <tr>
                <th className="text-start px-3 py-2 font-medium">Requirement / Condition</th>
                <th className="text-start px-3 py-2 font-medium text-sky-600 dark:text-sky-400">
                  EGX Main Market (السوق الرئيسي)
                </th>
                <th className="text-start px-3 py-2 font-medium text-amber-600 dark:text-amber-400">
                  NileX SMEs Market (سوق الشركات الصغيرة)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              <tr>
                <td className="px-3 py-2.5 font-semibold text-slate-700 dark:text-slate-300">
                  Minimum Issued & Paid-in Capital
                </td>
                <td className="px-3 py-2.5 font-mono text-slate-900 dark:text-white">
                  EGP 100 Million (or EGP 50M with FRA waiver)
                </td>
                <td className="px-3 py-2.5 font-mono text-slate-900 dark:text-white">
                  EGP 5 Million up to EGP 100 Million max
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2.5 font-semibold text-slate-700 dark:text-slate-300">
                  Minimum Public Free Float %
                </td>
                <td className="px-3 py-2.5 font-mono text-slate-900 dark:text-white">
                  10% of total shares or EGP 100 Million market cap
                </td>
                <td className="px-3 py-2.5 font-mono text-slate-900 dark:text-white">
                  10% of total shares or EGP 5 Million market cap
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2.5 font-semibold text-slate-700 dark:text-slate-300">
                  Minimum Number of Shareholders
                </td>
                <td className="px-3 py-2.5 font-mono text-slate-900 dark:text-white">
                  At least 300 public shareholders
                </td>
                <td className="px-3 py-2.5 font-mono text-slate-900 dark:text-white">
                  At least 50 public shareholders
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2.5 font-semibold text-slate-700 dark:text-slate-300">
                  Audited Financial History
                </td>
                <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                  3 consecutive financial years with audited positive net profit
                </td>
                <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                  At least 1 operating financial year with audited accounts
                </td>
              </tr>
              <tr>
                <td className="px-3 py-2.5 font-semibold text-slate-700 dark:text-slate-300">
                  Governance & Compliance Sponsor
                </td>
                <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                  Direct Board Audit & Governance Committees, Form 39 quarterly
                </td>
                <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                  Mandatory Nominated Advisor (الراعي المعتمد) for 3 years post-listing
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Trading Mechanics, Circuit Breakers & Price Limits */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-2">
          <div className="flex items-center gap-2 text-rose-500 font-semibold text-xs">
            <AlertTriangle className="w-4 h-4" />
            <span>Circuit Breakers (إيقاف الجلسة)</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Trading is suspended for <strong>10 minutes</strong> across the entire exchange if the <strong>EGX100 index</strong> shifts by <strong>±5%</strong>. If movement reaches <strong>±10%</strong>, trading is halted for <strong>30 minutes</strong> or for the remainder of the session.
          </p>
        </div>

        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-2">
          <div className="flex items-center gap-2 text-sky-600 dark:text-sky-400 font-semibold text-xs">
            <Info className="w-4 h-4" />
            <span>Daily Price Fluctuation Limits</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Standard main market stocks are restricted to a <strong>±10%</strong> maximum daily band relative to the previous closing price, or <strong>±20%</strong> for liquid instruments having registered certified market makers.
          </p>
        </div>

        <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-2">
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold text-xs">
            <ShieldCheck className="w-4 h-4" />
            <span>Settlement Cycles (MCDR Clearing)</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Standard equity settlement operates on <strong>T+2</strong>. Qualified active brokers offer <strong>T+0 (same-day intraday roundtrip)</strong> and <strong>T+1</strong> trading on high-turnover instruments under FRA risk-controlled margin rules.
          </p>
        </div>
      </div>

      {/* Official PDF Document Catalog */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-sky-500" />
            {language === 'ar'
              ? 'مكتبة الوثائق واللوائح الرسمية المرفقة (تحميل مباشر)'
              : 'Official Regulatory Document Library (Attached PDFs)'}
          </h2>
          <span className="text-xs font-mono text-slate-400">
            {documents.length} verified documents
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {documents.map((doc) => (
            <div
              key={doc.id}
              className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-col justify-between space-y-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                      <FileText className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                        {language === 'ar' ? doc.titleAr : doc.titleEn}
                      </h3>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                        {language === 'ar' ? doc.authorityAr : doc.authorityEn} · {doc.date} · {doc.fileSizeFormatted}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    PDF
                  </span>
                </div>

                <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {language === 'ar' ? doc.summaryAr : doc.summaryEn}
                </p>

                {doc.keyArticles && doc.keyArticles.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {doc.keyArticles.map((art) => (
                      <span
                        key={art.number}
                        title={language === 'ar' ? art.ruleAr : art.ruleEn}
                        className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700/60"
                      >
                        {art.number}: {language === 'ar' ? art.topicAr : art.topicEn}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span className="text-[10px] font-mono text-slate-400">
                  {doc.fileName}
                </span>
                <a
                  href={`${resolveRuntimeAssetBase()}${doc.filePath.replace(/^\//, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  download
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-sky-600 hover:bg-sky-700 text-white rounded transition-colors"
                >
                  <Download className="w-3 h-3" />
                  <span>{language === 'ar' ? 'عرض / تنزيل PDF' : 'View / Download PDF'}</span>
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
