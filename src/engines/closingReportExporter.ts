import { translateSectorAr } from './newsParser.ts';
import {
  convertBetweenCurrencies,
  formatRegionalCompact,
  formatRegionalPrice,
  formatSignedPct,
} from '../utils/formatters.ts';
import type { DailySessionReportPayload, DisplayCurrency, LanguageCode } from '../shared/types.ts';

export function escapeReportHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeReportHttpUrl(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (/^https?:\/\//i.test(s)) return escapeReportHtml(s);
  return '#';
}

export function buildStandaloneClosingReportHtml(
  report: DailySessionReportPayload,
  options: {
    lang: LanguageCode;
    currency: DisplayCurrency;
    usdEgp: number;
  },
): string {
  const isAr = options.lang === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';
  const { currency, usdEgp } = options;
  const region = report.region ?? 'EGX';
  const exchangeLabel = report.exchangeName ?? region;
  const baseCur = report.currencyCode ?? 'EGP';
  const date = report.conclusion.date;

  const statusText = isAr
    ? report.closingStatusLabelAr ??
      (report.isAfterClose ? 'تقرير ما بعد الإغلاق المعتمد' : 'تقرير الجلسة اللحظي')
    : report.closingStatusLabelEn ??
      (report.isAfterClose ? 'Post-Market Closing Verified' : 'Intraday Session Snapshot');

  const title = isAr
    ? `تقرير إغلاق السوق الشامل — ${exchangeLabel} (${date})`
    : `Post-Market Closing Intelligence Report — ${exchangeLabel} (${date})`;

  const headline = isAr ? report.conclusion.headlineAr : report.conclusion.headlineEn;
  const points = isAr ? report.conclusion.conclusionPointsAr : report.conclusion.conclusionPointsEn;

  const commodities = report.commodities ?? [];
  const sectors = report.sectors ?? [];
  const gainers = report.topGainers ?? [];
  const losers = report.topLosers ?? [];
  const allStocks = (report.allStocks?.length ? report.allStocks : report.mostActive) ?? [];
  const news = report.marketNews ?? [];

  const totalTurnoverVal = allStocks.reduce((acc, s) => acc + (s.dollarVolume ?? 0), 0);
  const convertedTurnoverStr =
    totalTurnoverVal > 0
      ? formatRegionalCompact(totalTurnoverVal, baseCur, currency, usdEgp)
      : report.conclusion.turnoverText;

  const metalsRowsHtml = commodities
    .map((c) => {
      const converted = formatRegionalPrice(c.priceUsd, 'USD', currency, usdEgp);
      const cls = c.change24hPct >= 0 ? 'pos' : 'neg';
      const catLabel = isAr
        ? c.category === 'PRECIOUS_METALS'
          ? 'معادن ثمينة'
          : 'طاقة ونفط'
        : c.category === 'PRECIOUS_METALS'
          ? 'Precious Metal'
          : 'Energy / Oil';
      return `<tr>
        <td><strong>${escapeReportHtml(isAr ? c.nameAr : c.name)}</strong> <span class="muted">(${escapeReportHtml(c.symbol)})</span></td>
        <td>${escapeReportHtml(catLabel)}</td>
        <td class="num">${escapeReportHtml(converted)}</td>
        <td class="num ${cls}">${escapeReportHtml(formatSignedPct(c.change24hPct))}</td>
        <td class="muted">${escapeReportHtml(c.unit)}</td>
      </tr>`;
    })
    .join('');

  const sectorRowsHtml = sectors
    .map((s) => {
      const secName = isAr ? translateSectorAr(s.sector) : s.sector;
      const cls = s.weightedChange1dPct >= 0 ? 'pos' : 'neg';
      const cls5d = s.weightedChange5dPct >= 0 ? 'pos' : 'neg';
      return `<tr>
        <td><strong>${escapeReportHtml(secName)}</strong></td>
        <td class="num">${s.stockCount}</td>
        <td class="num ${cls}">${escapeReportHtml(formatSignedPct(s.weightedChange1dPct))}</td>
        <td class="num ${cls5d}">${escapeReportHtml(formatSignedPct(s.weightedChange5dPct))}</td>
        <td class="num">${s.advancers} / ${s.decliners}</td>
        <td class="num">${escapeReportHtml(formatRegionalCompact(s.totalTurnoverEGP, baseCur, currency, usdEgp))}</td>
      </tr>`;
    })
    .join('');

  const moverRow = (r: (typeof gainers)[number]) => {
    const cls = r.changePercent >= 0 ? 'pos' : 'neg';
    return `<tr>
      <td><strong>${escapeReportHtml(r.code)}</strong> <span class="muted">${escapeReportHtml(r.name)}</span></td>
      <td>${escapeReportHtml(isAr ? translateSectorAr(r.sector) : r.sector)}</td>
      <td class="num">${escapeReportHtml(formatRegionalPrice(r.close, r.currency, currency, usdEgp))}</td>
      <td class="num ${cls}">${escapeReportHtml(formatSignedPct(r.changePercent))}</td>
    </tr>`;
  };

  const allStocksRowsHtml = allStocks
    .map((r, idx) => {
      const cls1d = r.changePercent >= 0 ? 'pos' : 'neg';
      const cls5d = r.change5dPercent >= 0 ? 'pos' : 'neg';
      const convTurnover = formatRegionalCompact(r.dollarVolume, r.currency, currency, usdEgp);
      return `<tr>
        <td class="num muted">${idx + 1}</td>
        <td><strong>${escapeReportHtml(r.symbol)}</strong></td>
        <td>${escapeReportHtml(r.name)}</td>
        <td>${escapeReportHtml(isAr ? translateSectorAr(r.sector) : r.sector)}</td>
        <td class="num">${escapeReportHtml(formatRegionalPrice(r.close, r.currency, currency, usdEgp))}</td>
        <td class="num ${cls1d}">${escapeReportHtml(formatSignedPct(r.changePercent))}</td>
        <td class="num ${cls5d}">${escapeReportHtml(formatSignedPct(r.change5dPercent))}</td>
        <td class="num">${escapeReportHtml(convTurnover)}</td>
        <td class="num">${r.peRatio !== null ? r.peRatio.toFixed(1) : '—'}</td>
      </tr>`;
    })
    .join('');

  const newsCardsHtml = news
    .map((n) => {
      const nTitle = isAr && n.titleAr ? n.titleAr : n.title;
      const nSector = isAr ? n.sectorAr ?? translateSectorAr(n.sector) : n.sector;
      const sentClass =
        n.sentiment === 'POSITIVE' ? 'pos' : n.sentiment === 'NEGATIVE' ? 'neg' : 'muted';
      const sentLabel = isAr
        ? n.sentiment === 'POSITIVE'
          ? 'إيجابي'
          : n.sentiment === 'NEGATIVE'
            ? 'سلبي'
            : 'محايد'
        : n.sentiment;
      return `<div class="news-item">
        <div class="news-meta">
          <span>${escapeReportHtml(n.source)}</span>
          <span>${escapeReportHtml(nSector)}</span>
          <span class="${sentClass}">${escapeReportHtml(sentLabel)}</span>
          <span>${escapeReportHtml(n.publishedAt.slice(0, 16).replace('T', ' '))}</span>
        </div>
        <a href="${sanitizeReportHttpUrl(n.url)}" target="_blank" rel="noopener noreferrer" class="news-title">${escapeReportHtml(nTitle)}</a>
      </div>`;
    })
    .join('');

  const benchmarkStr =
    report.benchmarkClose !== null && report.benchmarkClose !== undefined
      ? report.benchmarkClose.toLocaleString('en-US', { maximumFractionDigits: 2 })
      : '—';
  const fxUsdEgp = convertBetweenCurrencies(1, 'USD', currency, usdEgp);

  return `<!doctype html>
<html lang="${options.lang}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeReportHtml(title)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: 'Tajawal', system-ui, -apple-system, sans-serif;
      background: #f1f5f9;
      color: #0f172a;
      line-height: 1.5;
    }
    .container { max-width: 1120px; margin: 0 auto; }
    .hero {
      background: linear-gradient(135deg, #060a13 0%, #0b1326 60%, #082f49 100%);
      color: #f8fafc;
      padding: 26px 30px;
      border-radius: 14px;
      border: 1px solid #1e293b;
      margin-bottom: 18px;
      position: relative;
      overflow: hidden;
    }
    .hero-accent {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 3px;
      background: linear-gradient(90deg, #0ea5e9, #10b981, #38bdf8);
    }
    .hero-top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; }
    .badge {
      display: inline-block;
      background: rgba(16, 185, 129, 0.14);
      border: 1px solid rgba(16, 185, 129, 0.45);
      color: #6ee7b7;
      padding: 4px 10px;
      border-radius: 6px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.03em;
    }
    .print-btn {
      background: #0284c7;
      color: #fff;
      border: 0;
      border-radius: 6px;
      padding: 8px 16px;
      font-family: inherit;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    h1 { margin: 12px 0 6px; font-size: 22px; font-weight: 800; letter-spacing: -0.01em; }
    .hero p { margin: 0; font-size: 13.5px; color: #cbd5e1; }
    .hero-meta {
      margin-top: 12px;
      padding-top: 10px;
      border-top: 1px solid rgba(148, 163, 184, 0.2);
      font-size: 11.5px;
      color: #94a3b8;
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
      margin-bottom: 18px;
    }
    .card {
      background: #ffffff;
      border: 1px solid #dbe4f0;
      border-radius: 10px;
      padding: 14px 16px;
      margin-bottom: 16px;
    }
    .kpi-card {
      background: #ffffff;
      border: 1px solid #dbe4f0;
      border-top: 3px solid #0284c7;
      border-radius: 10px;
      padding: 12px 14px;
    }
    .kpi-label { font-size: 11px; color: #64748b; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; }
    .kpi-val { font-size: 20px; font-weight: 800; margin-top: 4px; font-variant-numeric: tabular-nums; color: #0f172a; }
    h2 {
      margin: 0 0 12px;
      font-size: 14px;
      font-weight: 800;
      color: #0b1326;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 8px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    ul.bullets { margin: 0; padding: 0; list-style: none; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    ul.bullets li { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 9px 12px; font-size: 12.5px; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    th, td { padding: 7px 10px; border-bottom: 1px solid #e2e8f0; text-align: ${isAr ? 'right' : 'left'}; }
    th { background: #0f172a; color: #f8fafc; font-weight: 700; font-size: 10.5px; letter-spacing: 0.02em; }
    tbody tr:nth-child(even) { background: #f8fafc; }
    td.num, th.num { text-align: ${isAr ? 'left' : 'right'}; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .pos { color: #059669; font-weight: 700; }
    .neg { color: #e11d48; font-weight: 700; }
    .muted { color: #64748b; font-size: 11px; }
    .two-col { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
    .news-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .news-item { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; background: #f8fafc; }
    .news-meta { display: flex; flex-wrap: wrap; gap: 8px; font-size: 10.5px; color: #64748b; margin-bottom: 4px; }
    .news-title { color: #0f172a; font-weight: 700; font-size: 12.5px; text-decoration: none; }
    .footer-note { text-align: center; font-size: 11px; color: #64748b; margin-top: 22px; padding-top: 12px; border-top: 1px solid #cbd5e1; }
    @media print {
      body { background: #ffffff; padding: 0; }
      .no-print { display: none !important; }
      .card, .hero, .kpi-card { break-inside: avoid; }
    }
    @media (max-width: 760px) {
      .kpi-grid, .two-col, .news-grid, ul.bullets { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="hero">
      <div class="hero-accent"></div>
      <div class="hero-top">
        <span class="badge">${escapeReportHtml(statusText)}</span>
        <button class="print-btn no-print" onclick="window.print()">${
          isAr ? 'طباعة / حفظ بصيغة PDF' : 'Print / Save as PDF'
        }</button>
      </div>
      <h1>${escapeReportHtml(title)}</h1>
      <p>${escapeReportHtml(headline)}</p>
      <div class="hero-meta">
        <span>${isAr ? `السوق: ${escapeReportHtml(region)}` : `Market: ${escapeReportHtml(region)}`}</span>
        <span>${isAr ? `العملة: ${escapeReportHtml(currency)}` : `Currency: ${escapeReportHtml(currency)}`}</span>
        <span>1 USD = ${fxUsdEgp.toFixed(2)} ${escapeReportHtml(currency)}</span>
        <span>${isAr ? `التاريخ: ${escapeReportHtml(date)}` : `Session: ${escapeReportHtml(date)}`}</span>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">${isAr ? 'إغلاق المؤشر الرئيسي' : 'Benchmark Close'}</div>
        <div class="kpi-val">${escapeReportHtml(benchmarkStr)}</div>
        <div class="${(report.benchmarkChangePct ?? 0) >= 0 ? 'pos' : 'neg'}">${escapeReportHtml(
          formatSignedPct(report.benchmarkChangePct ?? 0),
        )}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${isAr ? 'اتساع السوق' : 'Market Breadth'}</div>
        <div class="kpi-val">${report.conclusion.breadthRatioPct}%</div>
        <div class="muted">${report.conclusion.breadthAdvancers} ${isAr ? 'صاعد' : 'Up'} / ${report.conclusion.breadthDecliners} ${isAr ? 'هابط' : 'Down'}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${isAr ? 'إجمالي قيمة التداول' : 'Total Session Turnover'}</div>
        <div class="kpi-val">${escapeReportHtml(convertedTurnoverStr)}</div>
        <div class="muted">${isAr ? 'مقومة بعملة العرض المختارة' : `Denominated in ${currency}`}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${isAr ? 'الشركات المشمولة بالتقرير' : 'Equities Covered'}</div>
        <div class="kpi-val">${allStocks.length}</div>
        <div class="muted">${isAr ? `متوافق شرعياً: ${report.shariahCompliantCount ?? 0}` : `Shariah Compliant: ${report.shariahCompliantCount ?? 0}`}</div>
      </div>
    </div>

    <div class="card">
      <h2>${isAr ? 'الخلاصة التنفيذية للجلسة' : 'Executive Session Summary'}</h2>
      <ul class="bullets">
        ${points.map((pt) => `<li>${escapeReportHtml(pt)}</li>`).join('')}
      </ul>
    </div>

    ${
      commodities.length > 0
        ? `<div class="card">
      <h2>${isAr ? 'أسعار المعادن الثمينة والطاقة والنفط' : 'Precious Metals & Energy Oils'}</h2>
      <table>
        <thead>
          <tr>
            <th>${isAr ? 'الأصل / الرمز' : 'Asset / Symbol'}</th>
            <th>${isAr ? 'التصنيف' : 'Category'}</th>
            <th class="num">${isAr ? `السعر (${currency})` : `Price (${currency})`}</th>
            <th class="num">${isAr ? 'التغير 24س' : '24h Change'}</th>
            <th>${isAr ? 'الوحدة' : 'Unit'}</th>
          </tr>
        </thead>
        <tbody>${metalsRowsHtml}</tbody>
      </table>
    </div>`
        : ''
    }

    ${
      sectors.length > 0
        ? `<div class="card">
      <h2>${isAr ? 'أداء القطاعات وتدفق السيولة' : 'Sector Performance & Liquidity'}</h2>
      <table>
        <thead>
          <tr>
            <th>${isAr ? 'القطاع' : 'Sector'}</th>
            <th class="num">${isAr ? 'الشركات' : 'Stocks'}</th>
            <th class="num">${isAr ? 'تغير اليوم' : '1D %'}</th>
            <th class="num">${isAr ? 'تغير 5 أيام' : '5D %'}</th>
            <th class="num">${isAr ? 'صاعد / هابط' : 'Adv / Dec'}</th>
            <th class="num">${isAr ? `السيولة (${currency})` : `Turnover (${currency})`}</th>
          </tr>
        </thead>
        <tbody>${sectorRowsHtml}</tbody>
      </table>
    </div>`
        : ''
    }

    <div class="two-col">
      <div class="card">
        <h2>${isAr ? 'أبرز الأسهم الصاعدة عند الإغلاق' : 'Top Closing Gainers'}</h2>
        <table>
          <thead>
            <tr>
              <th>${isAr ? 'السهم' : 'Stock'}</th>
              <th>${isAr ? 'القطاع' : 'Sector'}</th>
              <th class="num">${isAr ? 'الإغلاق' : 'Close'}</th>
              <th class="num">${isAr ? 'التغير' : '1D %'}</th>
            </tr>
          </thead>
          <tbody>${gainers.map(moverRow).join('')}</tbody>
        </table>
      </div>
      <div class="card">
        <h2>${isAr ? 'أبرز الأسهم المتراجعة عند الإغلاق' : 'Top Closing Decliners'}</h2>
        <table>
          <thead>
            <tr>
              <th>${isAr ? 'السهم' : 'Stock'}</th>
              <th>${isAr ? 'القطاع' : 'Sector'}</th>
              <th class="num">${isAr ? 'الإغلاق' : 'Close'}</th>
              <th class="num">${isAr ? 'التغير' : '1D %'}</th>
            </tr>
          </thead>
          <tbody>${losers.map(moverRow).join('')}</tbody>
        </table>
      </div>
    </div>

    ${
      allStocks.length > 0
        ? `<div class="card">
      <h2>${isAr ? `الجدول الكامل لجميع أسهم السوق (${allStocks.length} شركة)` : `Complete Market Equities Closing Table (${allStocks.length} Stocks)`}</h2>
      <table>
        <thead>
          <tr>
            <th class="num">#</th>
            <th>${isAr ? 'الرمز' : 'Symbol'}</th>
            <th>${isAr ? 'الشركة' : 'Company'}</th>
            <th>${isAr ? 'القطاع' : 'Sector'}</th>
            <th class="num">${isAr ? `الإغلاق (${currency})` : `Close (${currency})`}</th>
            <th class="num">${isAr ? 'يومي %' : '1D %'}</th>
            <th class="num">${isAr ? 'أسبوعي %' : '5D %'}</th>
            <th class="num">${isAr ? `التداول (${currency})` : `Turnover (${currency})`}</th>
            <th class="num">${isAr ? 'مضاعف الربحية' : 'P/E'}</th>
          </tr>
        </thead>
        <tbody>${allStocksRowsHtml}</tbody>
      </table>
    </div>`
        : ''
    }

    ${
      news.length > 0
        ? `<div class="card">
      <h2>${isAr ? `أخبار السوق الحصرية — ${exchangeLabel} (${news.length})` : `Market-Specific News Brief — ${exchangeLabel} (${news.length})`}</h2>
      <div class="news-grid">${newsCardsHtml}</div>
    </div>`
        : ''
    }

    <div class="footer-note">
      ${
        isAr
          ? 'تم توليد هذا التقرير آلياً من منصة FMIP للتحليل المالي — لأغراض المعلومات والتحليل فقط ولا يمثل توصية استثمارية.'
          : 'Generated by Financial Market Intelligence Platform (FMIP) — Analytical closing summary only, not investment advice.'
      }
    </div>
  </div>
</body>
</html>`;
}
