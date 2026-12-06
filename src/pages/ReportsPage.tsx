import React, { useEffect, useMemo, useState } from 'react';
import { Download, Printer, Save } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { useFirebase } from '../contexts/FirebaseContext.tsx';
import { analyzePortfolioAndRisk } from '../engines/portfolioRisk.ts';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import { StockSearchBar } from '../components/common/StockSearchBar.tsx';
import { downloadTextFile } from '../utils/formatters.ts';
import { apiFetchJson } from '../utils/apiClient.ts';
import type { DailySessionReportPayload } from '../shared/types.ts';

type ReportType =
  | 'DAILY_CONCLUSION'
  | 'SESSION_REPORTS'
  | 'DAILY_MARKET'
  | 'COMPANY_RESEARCH'
  | 'SECTOR'
  | 'ECONOMIC'
  | 'TECHNICAL'
  | 'PORTFOLIO'
  | 'RISK';

export const ReportsPage: React.FC = () => {
  const { overview, stocks, sectors, cbeAndFx, selectedSymbol, language, setSelectedSymbol } =
    useAppStore();
  const { portfolios, transactions, savedReports, saveReportSnapshot } = useFirebase();
  const [reportType, setReportType] = useState<ReportType>('DAILY_CONCLUSION');
  const [sessionReport, setSessionReport] = useState<DailySessionReportPayload | null>(null);

  useEffect(() => {
    apiFetchJson<DailySessionReportPayload>('/api/market/session-report')
      .then((json) => setSessionReport(json))
      .catch(() => {});
  }, []);

  const stockMap = useMemo(() => new Map(stocks.map((s) => [s.symbol, s])), [stocks]);
  const activeStock = stockMap.get(selectedSymbol) ?? stocks[0];

  const reportContent = useMemo(() => {
    const date = overview?.asOfDate ?? '2026-12-02';
    if (reportType === 'DAILY_CONCLUSION' && sessionReport) {
      const c = sessionReport.conclusion;
      return {
        title:
          language === 'ar'
            ? `الخلاصة اليومية لاجتماع السوق (${c.date})`
            : `Daily Market Conclusion & Summary (${c.date})`,
        rows: [
          {
            sessionDate: c.date,
            regime: c.regime,
            regimeLabel: language === 'ar' ? c.regimeLabelAr : c.regimeLabelEn,
            turnoverText: c.turnoverText,
            advancers: c.breadthAdvancers,
            decliners: c.breadthDecliners,
            breadthRatioPct: c.breadthRatioPct,
            topSector: c.topSectorName,
            topSectorPct: c.topSectorPct,
            laggingSector: c.laggingSectorName,
            laggingSectorPct: c.laggingSectorPct,
            usdEgp: c.usdEgp,
            gold21kEgp: c.gold21kEgp,
          },
          ...c.conclusionPointsEn.map((pt, idx) => ({
            point: idx + 1,
            en: pt,
            ar: c.conclusionPointsAr[idx] ?? '',
          })),
        ],
        summary: `${language === 'ar' ? c.headlineAr : c.headlineEn} ${(language === 'ar' ? c.conclusionPointsAr : c.conclusionPointsEn).join(' ')}`,
      };
    }
    if (reportType === 'SESSION_REPORTS' && sessionReport) {
      return {
        title: `EGX Daily Intraday & Closing Session Reports (${sessionReport.conclusion.date})`,
        rows: sessionReport.sessionReports,
        summary: sessionReport.sessionReports
          .map((r) => `[${r.sessionPhase} · ${r.generatedAtCairo}] ${r.titleEn}: ${r.summaryEn}`)
          .join(' | '),
      };
    }
    if (reportType === 'DAILY_MARKET' && overview) {
      return {
        title: `EGX Daily Market Intelligence Report (${date})`,
        rows: overview.mostActiveTurnover.map((s) => ({
          symbol: s.symbol,
          name: s.name,
          close: s.close,
          change1dPct: s.changePercent,
          turnoverEGP: s.dollarVolume,
        })),
        summary: `As of ${date}, EGX30 closed at ${overview.egx30Latest?.close.toFixed(2) ?? '—'} pts. Breadth: ${overview.advancers} advancers vs ${overview.decliners} decliners across ${overview.totalStocks} listed equities. Total turnover reached ${(overview.totalTurnoverEGP / 1e9).toFixed(2)}B EGP with USD/EGP at ${overview.usdEgpRate.toFixed(2)}.`,
      };
    }
    if (reportType === 'COMPANY_RESEARCH' && activeStock) {
      return {
        title: `Company Research Dossier: ${activeStock.symbol}`,
        rows: [activeStock],
        summary: `${activeStock.name} (${activeStock.symbol}) in ${activeStock.sector} closed at ${activeStock.close} ${activeStock.currency} (${activeStock.changePercent.toFixed(2)}% 1D, ${activeStock.change5dPercent.toFixed(2)}% 5D). EMA50: ${activeStock.ema50 ?? '—'}, EMA200: ${activeStock.ema200 ?? '—'}, Beta: ${activeStock.beta ?? '—'}, P/E: ${activeStock.peRatio ?? '—'}.`,
      };
    }
    if (reportType === 'SECTOR') {
      return {
        title: `EGX Sector Dispersion & Liquidity Report (${date})`,
        rows: sectors,
        summary: `Top sector by turnover: ${sectors[0]?.sector ?? '—'} (${((sectors[0]?.totalTurnoverEGP ?? 0) / 1e9).toFixed(2)}B EGP, 1D ${sectors[0]?.weightedChange1dPct ?? 0}%). Covering ${sectors.length} official EGX sectors.`,
      };
    }
    if (reportType === 'ECONOMIC') {
      return {
        title: `Egypt Macroeconomic & FX Intelligence Brief (${date})`,
        rows: cbeAndFx,
        summary: `CBE Overnight Deposit: 20%, Overnight Lending: 21%. USD/EGP spot: ${(overview?.usdEgpRate ?? 54.07).toFixed(2)} EGP. Gold 24K/g: ${cbeAndFx.find((m) => m.name.includes('24K'))?.value ?? '—'} EGP.`,
      };
    }
    if (reportType === 'PORTFOLIO' || reportType === 'RISK') {
      const pf = portfolios[0];
      const pfTxs = transactions.filter((t) => t.portfolioId === pf?.id);
      const summary = analyzePortfolioAndRisk(pfTxs, stockMap, pf?.cashBalance ?? 0, [0.01, -0.008, 0.006, -0.012, 0.009], 20);
      return {
        title: `${reportType === 'RISK' ? 'Portfolio Risk & VaR Report' : 'Portfolio Performance Report'}: ${pf?.name ?? 'Core'}`,
        rows: summary.holdings,
        summary: `Total Value: ${summary.totalPortfolioValue.toFixed(2)} EGP. Unrealized P&L: ${summary.totalUnrealizedPnl.toFixed(2)} EGP. Portfolio Beta: ${summary.portfolioBeta.toFixed(2)}, Historical VaR(95%): -${summary.var95DailyPct.toFixed(2)}%, Max Drawdown: -${summary.maxDrawdownPct.toFixed(2)}%.`,
      };
    }
    return {
      title: `Technical Structure Report: ${activeStock?.symbol ?? 'EGX30.INDX'}`,
      rows: overview?.events.slice(0, 15) ?? [],
      summary: `Detected ${overview?.events.length ?? 0} technical breakouts, volume spikes, and EMA alignments as of ${date}.`,
    };
  }, [reportType, overview, activeStock, sectors, cbeAndFx, portfolios, transactions, stockMap, sessionReport, language]);

  const handleExportCsv = () => {
    const rows = reportContent.rows as Record<string, unknown>[];
    if (rows.length === 0) return;
    const keys = Object.keys(rows[0]);
    const csv = [
      keys.join(','),
      ...rows.map((r) => keys.map((k) => JSON.stringify(r[k] ?? '')).join(',')),
    ].join('\n');
    downloadTextFile(`${reportType.toLowerCase()}_fmip.csv`, csv, 'text/csv;charset=utf-8');
  };

  const handleExportJson = () => {
    downloadTextFile(
      `${reportType.toLowerCase()}_fmip.json`,
      JSON.stringify(reportContent, null, 2),
      'application/json',
    );
  };

  const handleExportHtml = () => {
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${reportContent.title}</title></head><body style="font-family:sans-serif;padding:24px;"><h1>${reportContent.title}</h1><p>${reportContent.summary}</p><pre>${JSON.stringify(reportContent.rows, null, 2)}</pre><p style="color:#666;font-size:12px;">FMIP Research System — Analytical output only, not financial advice.</p></body></html>`;
    downloadTextFile(`${reportType.toLowerCase()}_fmip.html`, html, 'text/html');
  };

  return (
    <div className="space-y-6">
      <div className="p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value as ReportType)}
            className="px-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
          >
            <option value="DAILY_CONCLUSION">0. Daily Conclusion &amp; Summary</option>
            <option value="SESSION_REPORTS">1. Daily Session Reports (Pre/Mid/Close)</option>
            <option value="DAILY_MARKET">2. Daily Market Report</option>
            <option value="COMPANY_RESEARCH">3. Company Research Report</option>
            <option value="SECTOR">4. Sector Report</option>
            <option value="ECONOMIC">5. Economic Report</option>
            <option value="TECHNICAL">6. Technical Report</option>
            <option value="PORTFOLIO">7. Portfolio Report</option>
            <option value="RISK">8. Risk Report</option>
          </select>

          <StockSearchBar
            mode="selector"
            value={selectedSymbol}
            onSelect={setSelectedSymbol}
            includeBenchmarks={true}
            className="w-64"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() =>
              void saveReportSnapshot({
                title: reportContent.title,
                reportType,
                symbol: activeStock?.symbol ?? '',
                summary: reportContent.summary,
              })
            }
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-sky-600 text-white rounded hover:bg-sky-700"
          >
            <Save className="w-3.5 h-3.5" /> Save Snapshot
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            JSON
          </button>
          <button
            type="button"
            onClick={handleExportHtml}
            className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            HTML
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Printer className="w-3.5 h-3.5" /> Print / PDF
          </button>
        </div>
      </div>

      {/* Printable Preview Card */}
      <div className="p-6 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg space-y-4">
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
            <div className="text-[11px] font-mono text-slate-400">
              FMIP ANALYTICAL REPORT · {reportType}
            </div>
            <h2 className="text-lg font-bold mt-1">{reportContent.title}</h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
              {reportContent.summary}
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <pre className="text-[11px] font-mono bg-slate-50 dark:bg-[#0F172A] p-4 rounded border border-slate-200 dark:border-slate-800 max-h-[360px] overflow-auto">
            {JSON.stringify(reportContent.rows.slice(0, 20), null, 2)}
          </pre>
        </div>
      </div>

      {savedReports.length > 0 && (
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg p-4 space-y-2 no-print">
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
