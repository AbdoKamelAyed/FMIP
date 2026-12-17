import { escapeReportHtml } from './closingReportExporter.ts';
import { translateSectorAr } from './newsParser.ts';
import {
  convertBetweenCurrencies,
  formatRegionalCompact,
  formatRegionalPrice,
  formatSignedPct,
} from '../utils/formatters.ts';
import type {
  DailySessionReportPayload,
  DisplayCurrency,
  LanguageCode,
} from '../shared/types.ts';

export interface PdfGenerationOptions {
  lang: LanguageCode;
  currency: DisplayCurrency;
  usdEgp: number;
}

export interface PdfPageFragmentsBundle {
  lang: LanguageCode;
  dir: 'ltr' | 'rtl';
  title: string;
  filename: string;
  pagesHtml: string[];
}

export function paginateReportRows<T>(rows: T[], rowsPerPage: number): T[][] {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const size = Math.max(1, Math.floor(rowsPerPage));
  const pages: T[][] = [];
  for (let i = 0; i < rows.length; i += size) {
    pages.push(rows.slice(i, i + size));
  }
  return pages;
}

function buildPageShell(params: {
  dir: 'ltr' | 'rtl';
  isAr: boolean;
  pageNumber: number;
  totalPages: number;
  headerTitle: string;
  dateStr: string;
  region: string;
  bodyHtml: string;
  isCover?: boolean;
}): string {
  const {
    dir,
    isAr,
    pageNumber,
    totalPages,
    headerTitle,
    dateStr,
    region,
    bodyHtml,
    isCover = false,
  } = params;
  const pageLabel = isAr
    ? `صفحة ${pageNumber} من ${totalPages}`
    : `Page ${pageNumber} of ${totalPages}`;
  const disclaimer = isAr
    ? 'منصة FMIP للتحليل المالي المؤسسي — تقرير تحليلي فقط ولا يمثل توصية استثمارية'
    : 'FMIP Institutional Market Intelligence — Analytical brief only, not investment advice';

  return `<div dir="${dir}" class="fmip-pdf-page" style="
    width:794px;
    height:1123px;
    background:#ffffff;
    color:#0f172a;
    font-family:'Tajawal','Cairo','Plus Jakarta Sans',system-ui,-apple-system,sans-serif;
    padding:${isCover ? '28px 32px 46px' : '26px 32px 46px'};
    box-sizing:border-box;
    position:relative;
    overflow:hidden;
    line-height:1.45;
  ">
    ${
      !isCover
        ? `<div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:14px;">
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="display:inline-block;background:#060a13;color:#38bdf8;font-weight:800;font-size:11px;padding:3px 8px;border-radius:4px;letter-spacing:0.05em;">FMIP</span>
              <span style="font-size:12px;font-weight:800;color:#0f172a;">${escapeReportHtml(headerTitle)}</span>
            </div>
            <div style="font-size:10.5px;color:#475569;font-weight:700;">${escapeReportHtml(region)} · ${escapeReportHtml(dateStr)}</div>
          </div>`
        : ''
    }
    <div style="width:100%;">${bodyHtml}</div>
    <div style="
      position:absolute;
      left:32px;
      right:32px;
      bottom:18px;
      border-top:1px solid #cbd5e1;
      padding-top:8px;
      display:flex;
      align-items:center;
      justify-content:space-between;
      font-size:9.5px;
      color:#64748b;
    ">
      <span>${escapeReportHtml(disclaimer)}</span>
      <span style="font-weight:700;color:#0f172a;">${escapeReportHtml(pageLabel)}</span>
    </div>
  </div>`;
}

export function buildExecutivePdfPageFragmentsHtml(
  report: DailySessionReportPayload,
  options: PdfGenerationOptions,
): PdfPageFragmentsBundle {
  const isAr = options.lang === 'ar';
  const dir: 'ltr' | 'rtl' = isAr ? 'rtl' : 'ltr';
  const { currency, usdEgp } = options;
  const region = report.region ?? 'EGX';
  const exchangeLabel = report.exchangeName ?? region;
  const baseCur = report.currencyCode ?? 'EGP';
  const date = report.conclusion.date || new Date().toISOString().slice(0, 10);
  const textAlign = isAr ? 'right' : 'left';
  const numAlign = isAr ? 'left' : 'right';

  const statusText = isAr
    ? report.closingStatusLabelAr ??
      (report.isAfterClose ? 'تقرير ما بعد الإغلاق المعتمد' : 'تقرير الجلسة اللحظي')
    : report.closingStatusLabelEn ??
      (report.isAfterClose ? 'Post-Market Closing Verified' : 'Intraday Session Snapshot');

  const title = isAr
    ? `تقرير إغلاق السوق الشامل — ${exchangeLabel}`
    : `Post-Market Closing Intelligence Report — ${exchangeLabel}`;

  const headline = isAr ? report.conclusion.headlineAr : report.conclusion.headlineEn;
  const points = (isAr ? report.conclusion.conclusionPointsAr : report.conclusion.conclusionPointsEn).slice(0, 6);
  const commodities = (report.commodities ?? []).slice(0, 8);
  const sectors = report.sectors ?? [];
  const gainers = (report.topGainers ?? []).slice(0, 6);
  const losers = (report.topLosers ?? []).slice(0, 6);
  const allStocks = (report.allStocks?.length ? report.allStocks : report.mostActive) ?? [];
  const news = report.marketNews ?? [];

  const totalTurnoverVal = allStocks.reduce((acc, s) => acc + (s.dollarVolume ?? 0), 0);
  const convertedTurnoverStr =
    totalTurnoverVal > 0
      ? formatRegionalCompact(totalTurnoverVal, baseCur, currency, usdEgp)
      : report.conclusion.turnoverText;

  const benchmarkStr =
    report.benchmarkClose !== null && report.benchmarkClose !== undefined
      ? report.benchmarkClose.toLocaleString('en-US', { maximumFractionDigits: 2 })
      : '—';
  const fxUsdRate = convertBetweenCurrencies(1, 'USD', currency, usdEgp);

  // Page 1 Content: Futuristic Cover Banner + 4 KPI Cards + Executive Bullets + Commodities
  const commoditiesSectionHtml =
    commodities.length > 0
      ? `<div style="margin-top:14px;border:1px solid #dbe4f0;border-radius:10px;overflow:hidden;background:#ffffff;">
          <div style="background:#f8fafc;padding:9px 14px;border-bottom:1px solid #dbe4f0;font-size:12px;font-weight:800;color:#0f172a;">
            ${isAr ? `أسعار المعادن الثمينة والطاقة والنفط (${escapeReportHtml(currency)})` : `Precious Metals & Energy Benchmark Snapshot (${escapeReportHtml(currency)})`}
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:10.5px;">
            <thead>
              <tr style="background:#0f172a;color:#f8fafc;">
                <th style="padding:6px 10px;text-align:${textAlign};">${isAr ? 'الأصل / الرمز' : 'Asset / Symbol'}</th>
                <th style="padding:6px 10px;text-align:${textAlign};">${isAr ? 'التصنيف' : 'Category'}</th>
                <th style="padding:6px 10px;text-align:${numAlign};">${isAr ? `السعر (${currency})` : `Spot (${currency})`}</th>
                <th style="padding:6px 10px;text-align:${numAlign};">${isAr ? 'التغير 24س' : '24h %'}</th>
                <th style="padding:6px 10px;text-align:${textAlign};">${isAr ? 'الوحدة' : 'Unit'}</th>
              </tr>
            </thead>
            <tbody>
              ${commodities
                .map((c, idx) => {
                  const rowBg = idx % 2 === 1 ? '#f8fafc' : '#ffffff';
                  const pctColor = c.change24hPct >= 0 ? '#059669' : '#e11d48';
                  const catLabel = isAr
                    ? c.category === 'PRECIOUS_METALS'
                      ? 'معادن ثمينة'
                      : 'طاقة ونفط'
                    : c.category === 'PRECIOUS_METALS'
                      ? 'Precious Metal'
                      : 'Energy / Oil';
                  return `<tr style="background:${rowBg};border-bottom:1px solid #e2e8f0;">
                    <td style="padding:5.5px 10px;font-weight:700;">${escapeReportHtml(isAr ? c.nameAr : c.name)} <span style="color:#64748b;font-weight:500;">(${escapeReportHtml(c.symbol)})</span></td>
                    <td style="padding:5.5px 10px;color:#475569;">${escapeReportHtml(catLabel)}</td>
                    <td style="padding:5.5px 10px;text-align:${numAlign};font-variant-numeric:tabular-nums;font-weight:700;">${escapeReportHtml(formatRegionalPrice(c.priceUsd, 'USD', currency, usdEgp))}</td>
                    <td style="padding:5.5px 10px;text-align:${numAlign};font-variant-numeric:tabular-nums;font-weight:700;color:${pctColor};">${escapeReportHtml(formatSignedPct(c.change24hPct))}</td>
                    <td style="padding:5.5px 10px;color:#64748b;">${escapeReportHtml(c.unit)}</td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>`
      : '';

  const page1Body = `
    <div style="
      background:linear-gradient(135deg,#060a13 0%,#0b1326 62%,#082f49 100%);
      color:#f8fafc;
      padding:20px 24px;
      border-radius:12px;
      border-top:4px solid #0ea5e9;
      margin-bottom:14px;
    ">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px;">
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="background:#0ea5e9;color:#ffffff;font-weight:800;font-size:10px;padding:3px 8px;border-radius:4px;letter-spacing:0.06em;">FMIP TERMINAL</span>
          <span style="color:#6ee7b7;font-size:10.5px;font-weight:700;background:rgba(16,185,129,0.16);border:1px solid rgba(16,185,129,0.4);padding:2px 8px;border-radius:4px;">${escapeReportHtml(statusText)}</span>
        </div>
        <span style="font-size:10.5px;color:#94a3b8;font-weight:700;">${escapeReportHtml(date)}</span>
      </div>
      <h1 style="margin:4px 0 6px;font-size:19px;font-weight:800;color:#ffffff;">${escapeReportHtml(title)}</h1>
      <p style="margin:0;font-size:11.5px;color:#cbd5e1;line-height:1.5;">${escapeReportHtml(headline)}</p>
      <div style="margin-top:10px;padding-top:8px;border-top:1px solid rgba(148,163,184,0.22);display:flex;flex-wrap:wrap;gap:16px;font-size:10.5px;color:#94a3b8;">
        <span>${isAr ? `السوق: ${escapeReportHtml(region)}` : `Exchange: ${escapeReportHtml(region)}`}</span>
        <span>${isAr ? `العملة: ${escapeReportHtml(currency)}` : `Currency: ${escapeReportHtml(currency)}`}</span>
        <span>1 USD = ${fxUsdRate.toFixed(2)} ${escapeReportHtml(currency)}</span>
        <span>${isAr ? `حالة الاتجاه: ${escapeReportHtml(report.conclusion.regimeLabelAr)}` : `Regime: ${escapeReportHtml(report.conclusion.regimeLabelEn)}`}</span>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:14px;">
      <div style="background:#f8fafc;border:1px solid #dbe4f0;border-top:3px solid #0284c7;border-radius:8px;padding:10px 12px;">
        <div style="font-size:9.5px;font-weight:700;color:#64748b;text-transform:uppercase;">${isAr ? 'المؤشر الرئيسي' : 'Benchmark Close'}</div>
        <div style="font-size:17px;font-weight:800;margin-top:2px;font-variant-numeric:tabular-nums;">${escapeReportHtml(benchmarkStr)}</div>
        <div style="font-size:10.5px;font-weight:700;color:${(report.benchmarkChangePct ?? 0) >= 0 ? '#059669' : '#e11d48'};">${escapeReportHtml(formatSignedPct(report.benchmarkChangePct ?? 0))}</div>
      </div>
      <div style="background:#f8fafc;border:1px solid #dbe4f0;border-top:3px solid #10b981;border-radius:8px;padding:10px 12px;">
        <div style="font-size:9.5px;font-weight:700;color:#64748b;text-transform:uppercase;">${isAr ? 'اتساع السوق' : 'Market Breadth'}</div>
        <div style="font-size:17px;font-weight:800;margin-top:2px;font-variant-numeric:tabular-nums;color:#0284c7;">${report.conclusion.breadthRatioPct}%</div>
        <div style="font-size:10px;color:#475569;">${report.conclusion.breadthAdvancers} ${isAr ? 'صاعد' : 'Up'} / ${report.conclusion.breadthDecliners} ${isAr ? 'هابط' : 'Down'}</div>
      </div>
      <div style="background:#f8fafc;border:1px solid #dbe4f0;border-top:3px solid #6366f1;border-radius:8px;padding:10px 12px;">
        <div style="font-size:9.5px;font-weight:700;color:#64748b;text-transform:uppercase;">${isAr ? 'إجمالي التداول' : 'Session Turnover'}</div>
        <div style="font-size:17px;font-weight:800;margin-top:2px;font-variant-numeric:tabular-nums;">${escapeReportHtml(convertedTurnoverStr)}</div>
        <div style="font-size:10px;color:#475569;">${isAr ? `القطاع القائد: ${escapeReportHtml(translateSectorAr(report.conclusion.topSectorName))}` : `Leader: ${escapeReportHtml(report.conclusion.topSectorName)}`}</div>
      </div>
      <div style="background:#f8fafc;border:1px solid #dbe4f0;border-top:3px solid #059669;border-radius:8px;padding:10px 12px;">
        <div style="font-size:9.5px;font-weight:700;color:#64748b;text-transform:uppercase;">${isAr ? 'الأسهم والتوافق' : 'Equities & AAOIFI'}</div>
        <div style="font-size:17px;font-weight:800;margin-top:2px;font-variant-numeric:tabular-nums;">${allStocks.length}</div>
        <div style="font-size:10px;color:#059669;font-weight:700;">${isAr ? `متوافق شرعياً: ${report.shariahCompliantCount ?? 0}` : `Shariah Compliant: ${report.shariahCompliantCount ?? 0}`}</div>
      </div>
    </div>

    <div style="border:1px solid #dbe4f0;border-radius:10px;padding:12px 14px;background:#ffffff;">
      <div style="font-size:12px;font-weight:800;color:#0f172a;border-bottom:1px solid #e2e8f0;padding-bottom:6px;margin-bottom:8px;">
        ${isAr ? 'الخلاصة التنفيذية للجلسة' : 'Executive Session Takeaways'}
      </div>
      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;">
        ${points
          .map(
            (pt, i) => `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:7px 9px;font-size:10.5px;color:#1e293b;display:flex;gap:6px;align-items:flex-start;">
              <span style="color:#0284c7;font-weight:800;flex-shrink:0;">0${i + 1}</span>
              <span>${escapeReportHtml(pt)}</span>
            </div>`,
          )
          .join('')}
      </div>
    </div>

    ${commoditiesSectionHtml}
  `;

  const rawPages: { bodyHtml: string; isCover?: boolean }[] = [
    { bodyHtml: page1Body, isCover: true },
  ];

  // Page 2: Sectors + Gainers/Losers if present
  if (sectors.length > 0 || gainers.length > 0 || losers.length > 0) {
    const sectorChunks = paginateReportRows(sectors, 11);
    const firstSectors = sectorChunks[0] ?? [];
    const moversTable = (rows: typeof gainers, heading: string, badgeColor: string) =>
      rows.length > 0
        ? `<div style="border:1px solid #dbe4f0;border-radius:10px;overflow:hidden;background:#ffffff;">
            <div style="background:#f8fafc;padding:8px 12px;border-bottom:1px solid #dbe4f0;font-size:11.5px;font-weight:800;color:${badgeColor};">${escapeReportHtml(heading)}</div>
            <table style="width:100%;border-collapse:collapse;font-size:10px;">
              <thead>
                <tr style="background:#0f172a;color:#f8fafc;">
                  <th style="padding:5.5px 8px;text-align:${textAlign};">${isAr ? 'السهم' : 'Stock'}</th>
                  <th style="padding:5.5px 8px;text-align:${numAlign};">${isAr ? 'الإغلاق' : 'Close'}</th>
                  <th style="padding:5.5px 8px;text-align:${numAlign};">${isAr ? 'التغير' : '1D %'}</th>
                </tr>
              </thead>
              <tbody>
                ${rows
                  .map((r, i) => {
                    const clr = r.changePercent >= 0 ? '#059669' : '#e11d48';
                    return `<tr style="background:${i % 2 === 1 ? '#f8fafc' : '#ffffff'};border-bottom:1px solid #e2e8f0;">
                      <td style="padding:5px 8px;"><strong>${escapeReportHtml(r.code)}</strong> <span style="color:#64748b;">${escapeReportHtml(r.name.slice(0, 22))}</span></td>
                      <td style="padding:5px 8px;text-align:${numAlign};font-variant-numeric:tabular-nums;">${escapeReportHtml(formatRegionalPrice(r.close, r.currency, currency, usdEgp))}</td>
                      <td style="padding:5px 8px;text-align:${numAlign};font-variant-numeric:tabular-nums;font-weight:700;color:${clr};">${escapeReportHtml(formatSignedPct(r.changePercent))}</td>
                    </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>`
        : '';

    const page2Body = `
      ${
        firstSectors.length > 0
          ? `<div style="border:1px solid #dbe4f0;border-radius:10px;overflow:hidden;background:#ffffff;margin-bottom:14px;">
              <div style="background:#f8fafc;padding:9px 14px;border-bottom:1px solid #dbe4f0;font-size:12px;font-weight:800;color:#0f172a;">
                ${isAr ? 'تشتت أداء القطاعات والسيولة' : 'Sector Dispersion & Institutional Liquidity'}
              </div>
              <table style="width:100%;border-collapse:collapse;font-size:10.5px;">
                <thead>
                  <tr style="background:#0f172a;color:#f8fafc;">
                    <th style="padding:6px 10px;text-align:${textAlign};">${isAr ? 'القطاع' : 'Sector'}</th>
                    <th style="padding:6px 10px;text-align:${numAlign};">${isAr ? 'الشركات' : 'Count'}</th>
                    <th style="padding:6px 10px;text-align:${numAlign};">${isAr ? 'اليوم %' : '1D %'}</th>
                    <th style="padding:6px 10px;text-align:${numAlign};">${isAr ? '5 أيام %' : '5D %'}</th>
                    <th style="padding:6px 10px;text-align:${numAlign};">${isAr ? 'صاعد / هابط' : 'Adv / Dec'}</th>
                    <th style="padding:6px 10px;text-align:${numAlign};">${isAr ? `السيولة (${currency})` : `Turnover (${currency})`}</th>
                  </tr>
                </thead>
                <tbody>
                  ${firstSectors
                    .map((s, idx) => {
                      const c1 = s.weightedChange1dPct >= 0 ? '#059669' : '#e11d48';
                      const c5 = s.weightedChange5dPct >= 0 ? '#059669' : '#e11d48';
                      return `<tr style="background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};border-bottom:1px solid #e2e8f0;">
                        <td style="padding:5.5px 10px;font-weight:700;">${escapeReportHtml(isAr ? translateSectorAr(s.sector) : s.sector)}</td>
                        <td style="padding:5.5px 10px;text-align:${numAlign};font-variant-numeric:tabular-nums;">${s.stockCount}</td>
                        <td style="padding:5.5px 10px;text-align:${numAlign};font-variant-numeric:tabular-nums;font-weight:700;color:${c1};">${escapeReportHtml(formatSignedPct(s.weightedChange1dPct))}</td>
                        <td style="padding:5.5px 10px;text-align:${numAlign};font-variant-numeric:tabular-nums;font-weight:700;color:${c5};">${escapeReportHtml(formatSignedPct(s.weightedChange5dPct))}</td>
                        <td style="padding:5.5px 10px;text-align:${numAlign};font-variant-numeric:tabular-nums;">${s.advancers} / ${s.decliners}</td>
                        <td style="padding:5.5px 10px;text-align:${numAlign};font-variant-numeric:tabular-nums;">${escapeReportHtml(formatRegionalCompact(s.totalTurnoverEGP, baseCur, currency, usdEgp))}</td>
                      </tr>`;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>`
          : ''
      }
      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;">
        ${moversTable(gainers, isAr ? 'أبرز الأسهم الصاعدة عند الإغلاق' : 'Top Daily Closing Gainers', '#059669')}
        ${moversTable(losers, isAr ? 'أبرز الأسهم المتراجعة عند الإغلاق' : 'Top Daily Closing Decliners', '#e11d48')}
      </div>
    `;
    rawPages.push({ bodyHtml: page2Body });
  }

  // Pages 3..N: Paginated Complete Equities Closing Table (24 rows per page, clean repeating headers)
  const equityPages = paginateReportRows(allStocks, 24);
  equityPages.forEach((chunk, chunkIdx) => {
    const startRank = chunkIdx * 24 + 1;
    const eqBody = `
      <div style="border:1px solid #dbe4f0;border-radius:10px;overflow:hidden;background:#ffffff;">
        <div style="background:#f8fafc;padding:9px 14px;border-bottom:1px solid #dbe4f0;display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:12px;font-weight:800;color:#0f172a;">
            ${isAr ? `الجدول الكامل لأسهم السوق (${allStocks.length} شركة)` : `Complete Market Equities Closing Table (${allStocks.length} Listed)`}
          </span>
          <span style="font-size:10px;color:#64748b;font-weight:700;">
            ${isAr ? `الترتيب ${startRank} – ${startRank + chunk.length - 1}` : `Rows ${startRank} – ${startRank + chunk.length - 1}`}
          </span>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:10px;">
          <thead>
            <tr style="background:#0f172a;color:#f8fafc;">
              <th style="padding:6px 7px;text-align:${numAlign};">#</th>
              <th style="padding:6px 7px;text-align:${textAlign};">${isAr ? 'الرمز' : 'Symbol'}</th>
              <th style="padding:6px 7px;text-align:${textAlign};">${isAr ? 'الشركة' : 'Company'}</th>
              <th style="padding:6px 7px;text-align:${textAlign};">${isAr ? 'القطاع' : 'Sector'}</th>
              <th style="padding:6px 7px;text-align:${numAlign};">${isAr ? `الإغلاق (${currency})` : `Close (${currency})`}</th>
              <th style="padding:6px 7px;text-align:${numAlign};">${isAr ? 'يومي %' : '1D %'}</th>
              <th style="padding:6px 7px;text-align:${numAlign};">${isAr ? 'أسبوعي %' : '5D %'}</th>
              <th style="padding:6px 7px;text-align:${numAlign};">${isAr ? `السيولة (${currency})` : `Turnover`}</th>
              <th style="padding:6px 7px;text-align:${numAlign};">P/E</th>
            </tr>
          </thead>
          <tbody>
            ${chunk
              .map((r, idx) => {
                const c1 = r.changePercent >= 0 ? '#059669' : '#e11d48';
                const c5 = r.change5dPercent >= 0 ? '#059669' : '#e11d48';
                const sectorLabel = isAr ? translateSectorAr(r.sector) : r.sector;
                return `<tr style="background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};border-bottom:1px solid #e2e8f0;">
                  <td style="padding:5.5px 7px;text-align:${numAlign};color:#64748b;font-variant-numeric:tabular-nums;">${startRank + idx}</td>
                  <td style="padding:5.5px 7px;font-weight:800;color:#0369a1;white-space:nowrap;">${escapeReportHtml(r.symbol)}</td>
                  <td style="padding:5.5px 7px;max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeReportHtml(r.name)}</td>
                  <td style="padding:5.5px 7px;color:#475569;max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeReportHtml(sectorLabel)}</td>
                  <td style="padding:5.5px 7px;text-align:${numAlign};font-variant-numeric:tabular-nums;font-weight:700;">${escapeReportHtml(formatRegionalPrice(r.close, r.currency, currency, usdEgp))}</td>
                  <td style="padding:5.5px 7px;text-align:${numAlign};font-variant-numeric:tabular-nums;font-weight:700;color:${c1};">${escapeReportHtml(formatSignedPct(r.changePercent))}</td>
                  <td style="padding:5.5px 7px;text-align:${numAlign};font-variant-numeric:tabular-nums;font-weight:700;color:${c5};">${escapeReportHtml(formatSignedPct(r.change5dPercent))}</td>
                  <td style="padding:5.5px 7px;text-align:${numAlign};font-variant-numeric:tabular-nums;">${escapeReportHtml(formatRegionalCompact(r.dollarVolume, r.currency, currency, usdEgp))}</td>
                  <td style="padding:5.5px 7px;text-align:${numAlign};font-variant-numeric:tabular-nums;color:#475569;">${r.peRatio !== null ? r.peRatio.toFixed(1) : '—'}</td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `;
    rawPages.push({ bodyHtml: eqBody });
  });

  // Final News Page(s) if news present
  const newsChunks = paginateReportRows(news.slice(0, 20), 10);
  newsChunks.forEach((nChunk, nIdx) => {
    const newsBody = `
      <div style="border:1px solid #dbe4f0;border-radius:10px;padding:12px 14px;background:#ffffff;">
        <div style="font-size:12px;font-weight:800;color:#0f172a;border-bottom:1px solid #e2e8f0;padding-bottom:7px;margin-bottom:10px;display:flex;justify-content:space-between;">
          <span>${isAr ? `أخبار السوق الحصرية — ${escapeReportHtml(exchangeLabel)}` : `Verified Market News Brief — ${escapeReportHtml(exchangeLabel)}`}</span>
          <span style="color:#64748b;font-size:10.5px;">${nIdx + 1} / ${newsChunks.length}</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;">
          ${nChunk
            .map((n) => {
              const nTitle = isAr && n.titleAr ? n.titleAr : n.title;
              const nSector = isAr ? n.sectorAr ?? translateSectorAr(n.sector) : n.sector;
              const sentColor =
                n.sentiment === 'POSITIVE' ? '#059669' : n.sentiment === 'NEGATIVE' ? '#e11d48' : '#64748b';
              const sentLabel = isAr
                ? n.sentiment === 'POSITIVE'
                  ? 'إيجابي'
                  : n.sentiment === 'NEGATIVE'
                    ? 'سلبي'
                    : 'محايد'
                : n.sentiment;
              return `<div style="border:1px solid #e2e8f0;border-radius:8px;padding:9px 11px;background:#f8fafc;">
                <div style="display:flex;justify-content:space-between;gap:6px;font-size:9.5px;color:#64748b;margin-bottom:4px;">
                  <span style="font-weight:700;color:#0369a1;">${escapeReportHtml(n.source)} · ${escapeReportHtml(nSector)}</span>
                  <span style="font-weight:800;color:${sentColor};">${escapeReportHtml(sentLabel)}</span>
                </div>
                <div style="font-size:11px;font-weight:700;color:#0f172a;line-height:1.4;">${escapeReportHtml(nTitle)}</div>
                <div style="font-size:9px;color:#64748b;margin-top:4px;">${escapeReportHtml(n.publishedAt.slice(0, 16).replace('T', ' '))}</div>
              </div>`;
            })
            .join('')}
        </div>
      </div>
    `;
    rawPages.push({ bodyHtml: newsBody });
  });

  const totalPages = rawPages.length;
  const pagesHtml = rawPages.map((pg, idx) =>
    buildPageShell({
      dir,
      isAr,
      pageNumber: idx + 1,
      totalPages,
      headerTitle: title,
      dateStr: date,
      region,
      bodyHtml: pg.bodyHtml,
      isCover: pg.isCover,
    }),
  );

  return {
    lang: options.lang,
    dir,
    title,
    filename: `${region.toLowerCase()}_closing_report_${options.lang}_${date}.pdf`,
    pagesHtml,
  };
}

export function buildGenericPdfPageFragmentsHtml(params: {
  title: string;
  summary: string;
  region: string;
  reportType: string;
  lang: LanguageCode;
  rows: Record<string, unknown>[];
}): PdfPageFragmentsBundle {
  const isAr = params.lang === 'ar';
  const dir: 'ltr' | 'rtl' = isAr ? 'rtl' : 'ltr';
  const dateStr = new Date().toISOString().slice(0, 10);
  const textAlign = isAr ? 'right' : 'left';
  const cols = params.rows.length > 0 ? Object.keys(params.rows[0]).slice(0, 7) : [];
  const rowPages = paginateReportRows(params.rows, 22);
  const chunks = rowPages.length > 0 ? rowPages : [[]];
  const totalPages = chunks.length;

  const pagesHtml = chunks.map((chunk, idx) => {
    const isCover = idx === 0;
    const coverHtml = isCover
      ? `<div style="background:linear-gradient(135deg,#060a13 0%,#0b1326 65%,#082f49 100%);color:#f8fafc;padding:20px 24px;border-radius:12px;border-top:4px solid #0ea5e9;margin-bottom:14px;">
          <div style="font-size:10px;color:#38bdf8;font-weight:800;letter-spacing:0.06em;">FMIP ANALYTICAL REPORT · ${escapeReportHtml(params.region)} · ${escapeReportHtml(params.reportType)}</div>
          <h1 style="margin:6px 0;font-size:19px;font-weight:800;">${escapeReportHtml(params.title)}</h1>
          <p style="margin:0;font-size:11.5px;color:#cbd5e1;">${escapeReportHtml(params.summary)}</p>
        </div>`
      : '';

    const tableHtml =
      cols.length > 0 && chunk.length > 0
        ? `<div style="border:1px solid #dbe4f0;border-radius:10px;overflow:hidden;background:#ffffff;">
            <table style="width:100%;border-collapse:collapse;font-size:10px;">
              <thead>
                <tr style="background:#0f172a;color:#f8fafc;">
                  ${cols.map((c) => `<th style="padding:6px 8px;text-align:${textAlign};">${escapeReportHtml(c)}</th>`).join('')}
                </tr>
              </thead>
              <tbody>
                ${chunk
                  .map(
                    (r, rIdx) => `<tr style="background:${rIdx % 2 === 1 ? '#f8fafc' : '#ffffff'};border-bottom:1px solid #e2e8f0;">
                      ${cols
                        .map((col) => {
                          const v = r[col];
                          const display =
                            typeof v === 'number'
                              ? Number.isInteger(v)
                                ? v.toLocaleString('en-US')
                                : v.toFixed(2)
                              : String(v ?? '—');
                          return `<td style="padding:5.5px 8px;max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeReportHtml(display)}</td>`;
                        })
                        .join('')}
                    </tr>`,
                  )
                  .join('')}
              </tbody>
            </table>
          </div>`
        : '';

    return buildPageShell({
      dir,
      isAr,
      pageNumber: idx + 1,
      totalPages,
      headerTitle: params.title,
      dateStr,
      region: params.region,
      bodyHtml: `${coverHtml}${tableHtml}`,
      isCover,
    });
  });

  return {
    lang: params.lang,
    dir,
    title: params.title,
    filename: `${params.region.toLowerCase()}_${params.reportType.toLowerCase()}_${params.lang}_${dateStr}.pdf`,
    pagesHtml,
  };
}

async function renderHtmlPagesToPdfDownload(
  bundle: PdfPageFragmentsBundle,
  onProgress?: (pct: number) => void,
): Promise<void> {
  const [{ jsPDF }, html2canvasMod] = await Promise.all([
    import('jspdf'),
    import('html2canvas-pro'),
  ]);
  const html2canvas = html2canvasMod.default;

  // Ensure webfonts (Tajawal Arabic & Plus Jakarta Sans) are settled before rasterizing
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise((resolve) => setTimeout(resolve, 650)),
    ]);
  } catch {
    // ignore fonts API issues in headless environments
  }

  const sandbox = document.createElement('div');
  sandbox.setAttribute('aria-hidden', 'true');
  sandbox.style.position = 'fixed';
  sandbox.style.left = '-12000px';
  sandbox.style.top = '0';
  sandbox.style.width = '794px';
  sandbox.style.background = '#ffffff';
  sandbox.style.zIndex = '-1';
  document.body.appendChild(sandbox);

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  try {
    const total = bundle.pagesHtml.length;
    for (let i = 0; i < total; i++) {
      sandbox.innerHTML = bundle.pagesHtml[i];
      const pageEl = sandbox.firstElementChild as HTMLElement | null;
      if (!pageEl) continue;

      const canvas = await html2canvas(pageEl, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
        width: 794,
        height: 1123,
        windowWidth: 794,
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.94);
      if (i > 0) pdf.addPage('a4', 'portrait');
      pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
      onProgress?.(Math.round(((i + 1) / total) * 100));
    }

    try {
      pdf.save(bundle.filename);
    } catch {
      const blob = pdf.output('blob');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = bundle.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }
  } finally {
    sandbox.remove();
  }
}

export async function generateAndDownloadClosingPdf(
  report: DailySessionReportPayload,
  options: PdfGenerationOptions,
  onProgress?: (pct: number) => void,
): Promise<string> {
  const bundle = buildExecutivePdfPageFragmentsHtml(report, options);
  await renderHtmlPagesToPdfDownload(bundle, onProgress);
  return bundle.filename;
}

export async function generateAndDownloadGenericReportPdf(
  params: {
    title: string;
    summary: string;
    region: string;
    reportType: string;
    lang: LanguageCode;
    rows: Record<string, unknown>[];
  },
  onProgress?: (pct: number) => void,
): Promise<string> {
  const bundle = buildGenericPdfPageFragmentsHtml(params);
  await renderHtmlPagesToPdfDownload(bundle, onProgress);
  return bundle.filename;
}
