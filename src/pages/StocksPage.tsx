import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpDown, Bot, Building2, ExternalLink, History, LineChart, Search } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { TRANSLATIONS } from '../i18n/translations.ts';
import { CompanyLogo } from '../components/common/CompanyLogo.tsx';
import { formatCompactNumber, formatPrice, formatSignedPct } from '../utils/formatters.ts';
import type { CompanyProfilePayload, StockSnapshot, UniverseFilter } from '../shared/types.ts';

type SortKey = 'symbol' | 'close' | 'changePercent' | 'change5dPercent' | 'dollarVolume' | 'relVolume';
type DossierTab = 'PROFILE' | 'METRICS' | 'DIVIDENDS' | 'NEWS';

const isInflationHedge = (s: StockSnapshot) => {
  const sec = (s.sector || '').toLowerCase();
  const ind = (s.industry || '').toLowerCase();
  return (
    sec.includes('resource') ||
    sec.includes('chemical') ||
    sec.includes('fertilizer') ||
    sec.includes('real estate') ||
    sec.includes('construction') ||
    sec.includes('basic') ||
    ind.includes('steel') ||
    ind.includes('cement') ||
    ind.includes('fertilizer') ||
    ind.includes('real estate')
  );
};

export const StocksPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    stocks,
    overview,
    news,
    language,
    currency,
    selectedSymbol,
    setSelectedSymbol,
    setChartSymbol,
  } = useAppStore();
  const t = TRANSLATIONS[language];
  const usdEgp = overview?.usdEgpRate ?? 54.07;

  const [universe, setUniverse] = useState<UniverseFilter>('ALL');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('dollarVolume');
  const [sortAsc, setSortAsc] = useState(false);
  const [dossierTab, setDossierTab] = useState<DossierTab>('PROFILE');
  const [profile, setProfile] = useState<CompanyProfilePayload | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stocks
      .filter((s) => {
        if (universe === 'EGX30' && !s.isEgx30) return false;
        if (universe === 'EGX70' && !s.isEgx70) return false;
        if (universe === 'SHARIAH' && !s.isShariah) return false;
        if (universe === 'HIGH_DIV' && (s.dividendYield === null || s.dividendYield < 3.0)) return false;
        if (universe === 'INFLATION_HEDGE' && !isInflationHedge(s)) return false;
        if (q) {
          const hay = `${s.symbol} ${s.code} ${s.name} ${s.nameAr} ${s.sector}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const av = a[sortKey] ?? 0;
        const bv = b[sortKey] ?? 0;
        if (typeof av === 'string' && typeof bv === 'string') {
          return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
        }
        return sortAsc ? Number(av) - Number(bv) : Number(bv) - Number(av);
      });
  }, [stocks, universe, search, sortKey, sortAsc]);

  const activeStock = useMemo(
    () => stocks.find((s) => s.symbol === selectedSymbol) ?? null,
    [stocks, selectedSymbol],
  );
  const targetSymbol = selectedSymbol || filtered[0]?.symbol || 'COMI.EGX';

  useEffect(() => {
    if (!targetSymbol) {
      setProfile(null);
      return;
    }
    let active = true;
    setProfile(null);
    setLoadingProfile(true);
    fetch(`/api/market/company/${encodeURIComponent(targetSymbol)}`)
      .then((r) => r.json())
      .then((json: CompanyProfilePayload) => {
        if (active && json.symbol) setProfile(json);
      })
      .catch(() => {
        if (active) setProfile(null);
      })
      .finally(() => {
        if (active) setLoadingProfile(false);
      });
    return () => {
      active = false;
    };
  }, [targetSymbol]);

  const currentProfile =
    profile && profile.symbol === targetSymbol ? profile : null;

  const displayStock = useMemo(() => {
    if (activeStock) return activeStock;
    if (currentProfile?.liveQuote) {
      const q = currentProfile.liveQuote;
      return {
        symbol: currentProfile.symbol,
        code: currentProfile.code,
        name: currentProfile.name,
        nameAr: currentProfile.nameAr,
        exchange: currentProfile.exchange,
        sector: currentProfile.sector,
        industry: currentProfile.industry,
        date: currentProfile.fetchedAt.slice(0, 10),
        close: q.close,
        open: q.open,
        high: q.high,
        low: q.low,
        changePercent: q.changePercent,
        change5dPercent: q.perfWeek ?? 0,
        volume: q.volume,
        dollarVolume: q.turnover,
        relVolume: null,
        avgVol50d: null,
        high52w: q.high,
        low52w: q.low,
        ema50: null,
        ema200: null,
        peRatio: q.peRatio,
        eps: q.eps,
        dividendYield: q.dividendYield,
        beta: null,
        isEgx30: false,
        isEgx70: false,
        isShariah: false,
        logoid: q.logoid ?? currentProfile.logoid ?? null,
      };
    }
    return filtered[0] ?? null;
  }, [activeStock, currentProfile, filtered]);

  const stockNews = useMemo(() => {
    if (!displayStock) return [];
    return news.filter((n) =>
      n.relatedSymbols.includes(displayStock.symbol) ||
      n.title.toLowerCase().includes(displayStock.code.toLowerCase()) ||
      n.title.toLowerCase().includes(displayStock.name.toLowerCase()) ||
      (displayStock.nameAr && n.title.includes(displayStock.nameAr))
    );
  }, [news, displayStock]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      <div className="xl:col-span-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg flex flex-col overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.common.searchPlaceholder}
              className="w-full ps-8 pe-3 py-1.5 text-xs bg-slate-50 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:border-sky-500"
            />
          </div>
          <div className="flex items-center gap-1 text-xs overflow-x-auto pb-1">
            {(['ALL', 'EGX30', 'EGX70', 'SHARIAH', 'HIGH_DIV', 'INFLATION_HEDGE'] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setUniverse(u)}
                className={`px-2.5 py-1 rounded border font-mono text-[11px] whitespace-nowrap ${
                  universe === u
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {u === 'HIGH_DIV' ? 'High Div (≥3%)' : u === 'INFLATION_HEDGE' ? 'Inflation Hedge' : u}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto max-h-[680px]">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th
                  onClick={() => toggleSort('symbol')}
                  className="text-start px-3 py-2.5 font-medium cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1">
                    {t.common.symbol} <ArrowUpDown className="w-3 h-3" />
                  </span>
                </th>
                <th className="text-start px-3 py-2.5 font-medium">{t.common.name}</th>
                <th
                  onClick={() => toggleSort('close')}
                  className="text-end px-3 py-2.5 font-medium cursor-pointer"
                >
                  {t.common.close}
                </th>
                <th
                  onClick={() => toggleSort('changePercent')}
                  className="text-end px-3 py-2.5 font-medium cursor-pointer"
                >
                  {t.common.change1d}
                </th>
                <th
                  onClick={() => toggleSort('change5dPercent')}
                  className="text-end px-3 py-2.5 font-medium cursor-pointer"
                >
                  {t.common.change5d}
                </th>
                <th
                  onClick={() => toggleSort('dollarVolume')}
                  className="text-end px-3 py-2.5 font-medium cursor-pointer"
                >
                  {t.common.turnover}
                </th>
                <th
                  onClick={() => toggleSort('relVolume')}
                  className="text-end px-3 py-2.5 font-medium cursor-pointer"
                >
                  {t.common.relVol}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filtered.map((s) => (
                <tr
                  key={s.symbol}
                  onClick={() => setSelectedSymbol(s.symbol)}
                  className={`cursor-pointer transition-colors ${
                    displayStock?.symbol === s.symbol
                      ? 'bg-sky-50/70 dark:bg-sky-500/10'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <td className="px-3 py-2 font-mono font-semibold text-sky-600 dark:text-sky-400">
                    <div className="flex items-center gap-2">
                      <CompanyLogo code={s.code} symbol={s.symbol} logoid={s.logoid} size="xs" />
                      <span>{s.symbol}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 truncate max-w-[200px]">
                    {language === 'ar' && s.nameAr ? s.nameAr : s.name}
                  </td>
                  <td className="px-3 py-2 text-end font-mono tabular-nums">
                    {formatPrice(s.close, currency, usdEgp)}
                  </td>
                  <td
                    className={`px-3 py-2 text-end font-mono tabular-nums font-medium ${
                      s.changePercent >= 0 ? 'text-emerald-500' : 'text-rose-500'
                    }`}
                  >
                    {formatSignedPct(s.changePercent)}
                  </td>
                  <td
                    className={`px-3 py-2 text-end font-mono tabular-nums ${
                      s.change5dPercent >= 0 ? 'text-emerald-500' : 'text-rose-500'
                    }`}
                  >
                    {formatSignedPct(s.change5dPercent)}
                  </td>
                  <td className="px-3 py-2 text-end font-mono tabular-nums">
                    {formatCompactNumber(s.dollarVolume, currency, usdEgp)}
                  </td>
                  <td className="px-3 py-2 text-end font-mono tabular-nums">
                    {s.relVolume !== null ? `${s.relVolume.toFixed(2)}x` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Single Stock Company Profile, History & Logo Dossier */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg p-5 space-y-4 h-fit">
        {displayStock ? (
          <>
            {/* Header with Official Vector Logo */}
            <div className="border-b border-slate-200 dark:border-slate-800 pb-3.5">
              <div className="flex items-start gap-3">
                <CompanyLogo
                  code={displayStock.code}
                  symbol={displayStock.symbol}
                  name={displayStock.name}
                  logoid={currentProfile?.logoid ?? displayStock.logoid ?? null}
                  logoUrl={currentProfile?.logoUrl ?? null}
                  size="lg"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold text-sky-600 dark:text-sky-400">
                      {displayStock.symbol}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {displayStock.exchange} ·{' '}
                      {currentProfile?.liveQuote ? 'TradingView Session' : displayStock.date}
                    </span>
                  </div>
                  <h2 className="text-sm font-semibold mt-0.5 leading-snug">
                    {language === 'ar' && displayStock.nameAr
                      ? displayStock.nameAr
                      : currentProfile?.name ?? displayStock.name}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {displayStock.sector} · {currentProfile?.industry ?? displayStock.industry}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2.5">
                  <span className="text-2xl font-mono font-bold tabular-nums">
                    {formatPrice(
                      currentProfile?.liveQuote
                        ? currentProfile.liveQuote.close
                        : displayStock.close,
                      currency,
                      usdEgp,
                    )}{' '}
                    {currency}
                  </span>
                  <span
                    className={`text-sm font-mono font-medium tabular-nums ${
                      (currentProfile?.liveQuote?.changePercent ?? displayStock.changePercent) >= 0
                        ? 'text-emerald-500'
                        : 'text-rose-500'
                    }`}
                  >
                    {formatSignedPct(
                      currentProfile?.liveQuote
                        ? currentProfile.liveQuote.changePercent
                        : displayStock.changePercent,
                    )}
                  </span>
                </div>
                {activeStock && currentProfile?.liveQuote && (
                  <span className="text-[10px] font-mono text-slate-400">
                    Archive ({activeStock.date}): {formatPrice(activeStock.close, currency, usdEgp)}
                  </span>
                )}
              </div>
            </div>

            {/* Dossier Sub-Navigation */}
            <div className="flex flex-wrap gap-1.5 text-[11px] border-b border-slate-200 dark:border-slate-800 pb-2.5">
              {(
                [
                  ['PROFILE', 'Profile & History'],
                  ['METRICS', 'Metrics'],
                  ['DIVIDENDS', `Dividends (${currentProfile?.dividends.length ?? 0})`],
                  ['NEWS', `News (${stockNews.length})`],
                ] as const
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setDossierTab(tabKey)}
                  className={`px-2.5 py-1 rounded border font-medium whitespace-nowrap ${
                    dossierTab === tabKey
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {dossierTab === 'PROFILE' && (
              <div className="space-y-3 text-xs">
                <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                      <Building2 className="w-3.5 h-3.5 text-sky-500" />
                      Company Profile & Background
                    </span>
                    {currentProfile?.wikiUrl && (
                      <a
                        href={currentProfile.wikiUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-sky-600 dark:text-sky-400 hover:underline"
                      >
                        Wikipedia <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  {loadingProfile ? (
                    <div className="h-14 animate-pulse rounded bg-slate-200/60 dark:bg-slate-800/60" />
                  ) : currentProfile?.wikiExtract ? (
                    <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {currentProfile.wikiExtract}
                    </p>
                  ) : (
                    <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      {displayStock.name} ({displayStock.symbol}) is listed on the Egyptian Exchange
                      (EGX) under the {displayStock.sector} sector ({displayStock.industry}). Public
                      encyclopedia biography is unavailable for this ticker.
                    </p>
                  )}
                </div>

                {/* Multi-Horizon Performance & Capitalization (TradingView) */}
                {currentProfile?.liveQuote && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] uppercase text-slate-400">Market Cap (TV)</div>
                      <div className="font-mono font-semibold mt-0.5 tabular-nums">
                        {currentProfile.liveQuote.marketCap
                          ? `${formatCompactNumber(currentProfile.liveQuote.marketCap, currency, usdEgp)} ${currency}`
                          : '—'}
                      </div>
                    </div>
                    <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] uppercase text-slate-400">1W / 1M / YTD</div>
                      <div className="font-mono text-[11px] mt-0.5 tabular-nums">
                        {currentProfile.liveQuote.perfWeek !== null
                          ? formatSignedPct(currentProfile.liveQuote.perfWeek)
                          : '—'}{' '}
                        /{' '}
                        {currentProfile.liveQuote.perfMonth !== null
                          ? formatSignedPct(currentProfile.liveQuote.perfMonth)
                          : '—'}{' '}
                        /{' '}
                        {currentProfile.liveQuote.perfYtd !== null
                          ? formatSignedPct(currentProfile.liveQuote.perfYtd)
                          : '—'}
                      </div>
                    </div>
                  </div>
                )}

                {/* Verified Historical Track Record */}
                <div className="p-3 rounded border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                    <History className="w-3.5 h-3.5 text-emerald-500" />
                    Exchange Price & Distribution History
                  </div>
                  {currentProfile?.historicalStats ? (
                    <div className="grid grid-cols-2 gap-2 text-[11px] font-mono pt-1">
                      <div>
                        <span className="text-slate-400">Archive Window: </span>
                        {currentProfile.historicalStats.earliestDate} →{' '}
                        {currentProfile.historicalStats.latestDate}
                      </div>
                      <div>
                        <span className="text-slate-400">Sessions: </span>
                        {currentProfile.historicalStats.barsCount.toLocaleString()}
                      </div>
                      <div>
                        <span className="text-slate-400">Hist Low / High: </span>
                        {formatPrice(currentProfile.historicalStats.allTimeLow, currency, usdEgp)} –{' '}
                        {formatPrice(currentProfile.historicalStats.allTimeHigh, currency, usdEgp)}
                      </div>
                      <div>
                        <span className="text-slate-400">Cumulative: </span>
                        <span className="text-emerald-500">
                          {currentProfile.historicalStats.totalReturnPct !== null
                            ? formatSignedPct(currentProfile.historicalStats.totalReturnPct)
                            : '—'}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Snapshot coverage as of {displayStock.date} (52W range:{' '}
                      {formatPrice(displayStock.low52w, currency, usdEgp)} –{' '}
                      {formatPrice(displayStock.high52w, currency, usdEgp)}). Multi-timeframe OHLCV
                      charts (1H / 1D / 1W / 1M) are live via Yahoo Finance EGX (.CA) and local archive.
                    </p>
                  )}
                </div>
              </div>
            )}

            {dossierTab === 'METRICS' && (
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-400 text-[10px] uppercase">Open / High / Low</div>
                  <div className="font-mono tabular-nums mt-0.5">
                    {formatPrice(displayStock.open, currency, usdEgp)} /{' '}
                    {formatPrice(displayStock.high, currency, usdEgp)} /{' '}
                    {formatPrice(displayStock.low, currency, usdEgp)}
                  </div>
                </div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-400 text-[10px] uppercase">52W Range</div>
                  <div className="font-mono tabular-nums mt-0.5">
                    {formatPrice(displayStock.low52w, currency, usdEgp)} –{' '}
                    {formatPrice(displayStock.high52w, currency, usdEgp)}
                  </div>
                </div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-400 text-[10px] uppercase">EMA 50 / EMA 200</div>
                  <div className="font-mono tabular-nums mt-0.5">
                    {formatPrice(displayStock.ema50, currency, usdEgp)} /{' '}
                    {formatPrice(displayStock.ema200, currency, usdEgp)}
                  </div>
                </div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-400 text-[10px] uppercase">P/E · EPS · Yield</div>
                  <div className="font-mono tabular-nums mt-0.5">
                    {(() => {
                      const pe = currentProfile?.liveQuote?.peRatio ?? displayStock.peRatio;
                      const eps = currentProfile?.liveQuote?.eps ?? displayStock.eps;
                      const divYield =
                        currentProfile?.liveQuote?.dividendYield ?? displayStock.dividendYield;
                      return (
                        <>
                          {pe !== null && pe !== undefined ? `${pe.toFixed(2)}x` : '—'} ·{' '}
                          {eps !== null && eps !== undefined ? eps.toFixed(2) : '—'} ·{' '}
                          {divYield !== null && divYield !== undefined
                            ? `${divYield.toFixed(2)}%`
                            : '—'}
                        </>
                      );
                    })()}
                  </div>
                </div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-400 text-[10px] uppercase">Beta · AvgVol 50D</div>
                  <div className="font-mono tabular-nums mt-0.5">
                    {displayStock.beta?.toFixed(2) ?? '—'} ·{' '}
                    {formatCompactNumber(displayStock.avgVol50d)}
                  </div>
                </div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                  <div className="text-slate-400 text-[10px] uppercase">Index Membership</div>
                  <div className="font-mono mt-0.5">
                    {[
                      displayStock.isEgx30 ? 'EGX30' : '',
                      displayStock.isShariah ? 'SHARIAH' : '',
                      displayStock.isEgx70 ? 'EGX70' : '',
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Broad EGX'}
                  </div>
                </div>
              </div>
            )}

            {dossierTab === 'DIVIDENDS' && (
              <div className="max-h-56 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded">
                {currentProfile && currentProfile.dividends.length > 0 ? (
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500">
                      <tr>
                        <th className="text-start px-2.5 py-1.5 font-medium">Ex-Date</th>
                        <th className="text-end px-2.5 py-1.5 font-medium">Dividend</th>
                        <th className="text-end px-2.5 py-1.5 font-medium">Yield</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {currentProfile.dividends.map((d, idx) => (
                        <tr key={`${d.exDate}-${idx}`}>
                          <td className="px-2.5 py-1.5 font-mono">{d.exDate}</td>
                          <td className="px-2.5 py-1.5 text-end font-mono tabular-nums">
                            {d.dividend.toFixed(3)} {d.currency}
                          </td>
                          <td className="px-2.5 py-1.5 text-end font-mono text-emerald-500">
                            {d.yieldPct ? `${d.yieldPct.toFixed(2)}%` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="p-3 text-xs text-slate-500 dark:text-slate-400">
                    No cash dividend events recorded in the 2026 EGX dividend calendar for{' '}
                    {displayStock.symbol}.
                  </div>
                )}
              </div>
            )}

            {dossierTab === 'NEWS' && (
              <div className="max-h-64 overflow-y-auto space-y-2 text-xs">
                {stockNews.length > 0 ? (
                  stockNews.map((article) => (
                    <div
                      key={article.id}
                      className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] space-y-1"
                    >
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span className="font-mono text-sky-600 dark:text-sky-400 font-medium">
                          {article.dataSource}
                        </span>
                        <span>{article.publishedAt.slice(0, 16)}</span>
                      </div>
                      <a
                        href={article.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium hover:text-sky-500 line-clamp-2 leading-snug flex items-start gap-1"
                      >
                        {article.title}
                        <ExternalLink className="w-3 h-3 shrink-0 mt-0.5 text-slate-400" />
                      </a>
                      <div className="flex items-center gap-2 pt-0.5 text-[10px]">
                        <span
                          className={`px-1.5 py-0.5 rounded font-mono font-medium ${
                            article.sentimentLabel === 'POSITIVE'
                              ? 'bg-emerald-500/10 text-emerald-500'
                              : article.sentimentLabel === 'NEGATIVE'
                              ? 'bg-rose-500/10 text-rose-500'
                              : 'bg-slate-500/10 text-slate-400'
                          }`}
                        >
                          {article.sentimentLabel}
                        </span>
                        <span className="text-slate-400">{article.relatedSector}</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-4 text-center text-slate-500 text-xs">
                    No recent news articles matched {displayStock.symbol} in live EGX feeds. Check the News Intelligence center for broader market coverage.
                  </div>
                )}
              </div>
            )}

            <div className="pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setChartSymbol(displayStock.symbol);
                  navigate('/technical');
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-sky-600 hover:bg-sky-700 text-white rounded"
              >
                <LineChart className="w-3.5 h-3.5" />
                Technical Chart
              </button>
              <button
                type="button"
                onClick={() => navigate('/ai-analyst')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
              >
                <Bot className="w-3.5 h-3.5" />
                AI Research Memo
              </button>
            </div>
          </>
        ) : (
          <p className="text-xs text-slate-500">{t.common.noData}</p>
        )}
      </div>
    </div>
  );
};
