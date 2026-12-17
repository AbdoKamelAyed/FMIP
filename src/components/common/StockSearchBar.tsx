import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, Search, X } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.ts';
import { INTERNATIONAL_MARKETS } from '../../data/internationalMarketsData.ts';
import { inferMarketRegionFromSymbol } from '../../engines/shariahEngine.ts';
import { CompanyLogo } from './CompanyLogo.tsx';
import { formatRegionalPrice, formatSignedPct } from '../../utils/formatters.ts';
import type { MarketRegion, StockSnapshot } from '../../shared/types.ts';

export interface BenchmarkOption {
  symbol: string;
  code: string;
  name: string;
  nameAr: string;
  sector: string;
}

const REGIONAL_BENCHMARKS: Record<MarketRegion, BenchmarkOption[]> = {
  EGX: [
    { symbol: 'EGX30.INDX', code: 'EGX30', name: 'EGX 30 Benchmark Index', nameAr: 'مؤشر البورصة المصرية الرئيسي EGX 30', sector: 'Index' },
    { symbol: 'EGX70.INDX', code: 'EGX70', name: 'EGX 70 EWI Index', nameAr: 'مؤشر الأسهم الصغيرة والمتوسطة EGX 70 EWI', sector: 'Index' },
    { symbol: 'EGX100.INDX', code: 'EGX100', name: 'EGX 100 EWI Index', nameAr: 'مؤشر البورصة الأوسع EGX 100 EWI', sector: 'Index' },
    { symbol: 'SHARIAH.INDX', code: 'EGX33', name: 'EGX 33 Shariah Index', nameAr: 'مؤشر الشريعة الإسلامية EGX 33', sector: 'Index' },
    { symbol: 'USDEGP.FOREX', code: 'USDEGP', name: 'USD / EGP Official Spot Rate', nameAr: 'سعر صرف الدولار مقابل الجنيه المصري', sector: 'FX' },
  ],
  US: [
    { symbol: 'SPX.INDX', code: 'SPX', name: 'S&P 500 Benchmark Index', nameAr: 'مؤشر ستاندرد آند بورز 500', sector: 'Index' },
    { symbol: 'NDX.INDX', code: 'NDX', name: 'NASDAQ 100 Index', nameAr: 'مؤشر ناسداك 100', sector: 'Index' },
    { symbol: 'IXIC.INDX', code: 'IXIC', name: 'NASDAQ Composite Index', nameAr: 'مؤشر ناسداك المركب', sector: 'Index' },
    { symbol: 'DJI.INDX', code: 'DJI', name: 'Dow Jones Industrial Avg', nameAr: 'مؤشر داو جونز الصناعي', sector: 'Index' },
  ],
  SA: [
    { symbol: 'TASI.INDX', code: 'TASI', name: 'Tadawul All Share Index (TASI)', nameAr: 'المؤشر العام للسوق السعودي تاسي', sector: 'Index' },
    { symbol: 'BRENT/USD', code: 'BRENT', name: 'Brent Crude Oil Futures', nameAr: 'خام برنت القياسي', sector: 'Commodity' },
  ],
  UAE: [
    { symbol: 'DFMGI.INDX', code: 'DFMGI', name: 'Dubai Financial Market Index', nameAr: 'مؤشر سوق دبي المالي العام', sector: 'Index' },
    { symbol: 'BRENT/USD', code: 'BRENT', name: 'Brent Crude Oil Futures', nameAr: 'خام برنت القياسي', sector: 'Commodity' },
  ],
  CN: [
    { symbol: 'CSI300.INDX', code: 'CSI300', name: 'CSI 300 China Benchmark', nameAr: 'مؤشر سي إس آي 300 الصيني', sector: 'Index' },
    { symbol: 'SSEC.INDX', code: 'SSEC', name: 'Shanghai Composite Index', nameAr: 'مؤشر شنغهاي المركب', sector: 'Index' },
  ],
  HK: [
    { symbol: 'HSI.INDX', code: 'HSI', name: 'Hang Seng Index (HKEX)', nameAr: 'مؤشر هانغ سنغ هونغ كونغ', sector: 'Index' },
  ],
  JP: [
    { symbol: 'N225.INDX', code: 'N225', name: 'Nikkei 225 Index (Tokyo TSE)', nameAr: 'مؤشر نيكي 225 الياباني', sector: 'Index' },
    { symbol: 'TOPIX.INDX', code: 'TOPIX', name: 'TOPIX Core Index (Tokyo TSE)', nameAr: 'مؤشر توبكس الياباني', sector: 'Index' },
  ],
  IN: [
    { symbol: 'NIFTY50.INDX', code: 'NIFTY50', name: 'NSE Nifty 50 Index', nameAr: 'مؤشر نيفتي 50 الهندي', sector: 'Index' },
    { symbol: 'SENSEX.INDX', code: 'SENSEX', name: 'BSE Sensex Index', nameAr: 'مؤشر سينسكس بومباي', sector: 'Index' },
  ],
  UK: [
    { symbol: 'FTSE.INDX', code: 'FTSE', name: 'FTSE 100 Index (London LSE)', nameAr: 'مؤشر فوتسي 100 البريطاني', sector: 'Index' },
  ],
};

export function filterInstrumentsByCodeOrName(
  stocks: StockSnapshot[],
  query: string,
  includeBenchmarks = true,
  limit = 16,
  region: MarketRegion = 'EGX',
): Array<{
  symbol: string;
  code: string;
  name: string;
  nameAr: string;
  sector: string;
  currency: string;
  close?: number;
  changePercent?: number;
  logoid?: string | null;
  isBenchmark: boolean;
}> {
  const q = query.trim().toLowerCase();
  const benchmarks = REGIONAL_BENCHMARKS[region] ?? REGIONAL_BENCHMARKS.EGX;
  const benchItems = includeBenchmarks
    ? benchmarks.map((b) => ({ ...b, currency: 'PTS', isBenchmark: true }))
    : [];
  const stockItems = stocks.map((s) => ({
    symbol: s.symbol,
    code: s.code,
    name: s.name,
    nameAr: s.nameAr,
    sector: s.sector,
    currency: s.currency || 'EGP',
    close: s.close,
    changePercent: s.changePercent,
    logoid: s.logoid ?? null,
    isBenchmark: false,
  }));

  const combined = [...stockItems, ...benchItems];
  if (!q) {
    return [
      ...stockItems.slice(0, Math.max(4, limit - benchItems.length)),
      ...benchItems,
    ].slice(0, limit);
  }

  const scored: { item: (typeof combined)[number]; rank: number }[] = [];
  for (const item of combined) {
    const codeL = item.code.toLowerCase();
    const symL = item.symbol.toLowerCase();
    const nameL = item.name.toLowerCase();
    const arL = (item.nameAr || '').toLowerCase();
    const secL = item.sector.toLowerCase();

    let rank = 99;
    const isWallStQuery = q.includes('wall st') || q.includes('wall street') || q.includes('وول ستريت') || q === 'nyse' || q === 'nasdaq';
    if (isWallStQuery && (item.symbol === 'SPX.INDX' || item.symbol === 'NDX.INDX' || item.symbol === 'DJI.INDX' || item.symbol === 'IXIC.INDX')) {
      rank = 0;
    } else if (codeL === q || symL === q) rank = 0;
    else if (codeL.startsWith(q)) rank = 1;
    else if (symL.startsWith(q)) rank = 2;
    else if (nameL.startsWith(q) || arL.startsWith(q)) rank = 3;
    else if (codeL.includes(q) || nameL.includes(q) || arL.includes(q) || secL.includes(q)) rank = 4;

    if (rank < 99) scored.push({ item, rank });
  }

  scored.sort((a, b) => a.rank - b.rank);
  return scored.slice(0, limit).map((s) => s.item);
}

interface StockSearchBarProps {
  mode?: 'global' | 'selector';
  value?: string;
  onSelect?: (symbol: string) => void;
  includeBenchmarks?: boolean;
  includeAllRegions?: boolean;
  placeholder?: string;
  className?: string;
}

export const StockSearchBar: React.FC<StockSearchBarProps> = ({
  mode = 'selector',
  value,
  onSelect,
  includeBenchmarks = true,
  includeAllRegions = false,
  placeholder,
  className = '',
}) => {
  const navigate = useNavigate();
  const {
    stocks,
    baseEgxStocks,
    regionalStocksCache,
    overview,
    currency,
    language,
    marketRegion,
    selectedSymbol,
    setSelectedSymbol,
    setChartSymbol,
  } = useAppStore();
  const usdEgp = overview?.usdEgpRate ?? 54.07;
  const activeBenchmarks = REGIONAL_BENCHMARKS[marketRegion] ?? REGIONAL_BENCHMARKS.EGX;

  const searchableStocks = useMemo(() => {
    if (!includeAllRegions) return stocks;
    const map = new Map<string, StockSnapshot>();
    for (const m of Object.values(INTERNATIONAL_MARKETS)) {
      for (const s of m.stocks) map.set(s.symbol, s);
    }
    for (const list of Object.values(regionalStocksCache)) {
      if (!list) continue;
      for (const s of list) map.set(s.symbol, s);
    }
    for (const s of baseEgxStocks) map.set(s.symbol, s);
    for (const s of stocks) map.set(s.symbol, s);
    return Array.from(map.values());
  }, [includeAllRegions, stocks, baseEgxStocks, regionalStocksCache]);

  const activeSym = value ?? selectedSymbol;
  const activeStock = useMemo(
    () => searchableStocks.find((s) => s.symbol === activeSym) ?? null,
    [searchableStocks, activeSym],
  );
  const activeBench = useMemo(
    () =>
      Object.values(REGIONAL_BENCHMARKS)
        .flat()
        .find((b) => b.symbol === activeSym) ?? null,
    [activeSym],
  );

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const results = useMemo(
    () =>
      filterInstrumentsByCodeOrName(
        searchableStocks,
        query,
        includeBenchmarks,
        includeAllRegions ? 20 : 14,
        marketRegion,
      ),
    [searchableStocks, query, includeBenchmarks, includeAllRegions, marketRegion],
  );

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    setHighlightIdx(0);
  }, [query]);

  const handleChoose = (symbol: string) => {
    if (onSelect) {
      onSelect(symbol);
    } else {
      setSelectedSymbol(symbol);
      if (!symbol.endsWith('.FOREX')) {
        setChartSymbol(symbol);
      }
      if (mode === 'global') {
        navigate('/stocks');
      }
    }
    setQuery('');
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setHighlightIdx((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && results.length > 0) {
      e.preventDefault();
      const target = results[highlightIdx] ?? results[0];
      if (target) handleChoose(target.symbol);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const sampleHint = stocks[0]?.code ?? activeBenchmarks[0]?.code ?? 'COMI';
  const defaultPlaceholder =
    mode === 'global'
      ? language === 'ar'
        ? `ابحث بكود الشركة أو الاسم (${sampleHint})...`
        : `Search ticker or company (${sampleHint})...`
      : language === 'ar'
        ? 'اختر أو ابحث بالكود...'
        : 'Search code / ticker...';

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      {mode === 'selector' && !open ? (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setTimeout(() => inputRef.current?.focus(), 20);
          }}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] hover:border-sky-500/60 transition-colors"
        >
          <span className="flex items-center gap-2 min-w-0">
            <CompanyLogo
              code={activeStock?.code ?? activeBench?.code ?? activeSym}
              symbol={activeSym}
              name={activeStock?.name ?? activeBench?.name}
              logoid={activeStock?.logoid ?? null}
              size="xs"
            />
            <span className="font-mono font-semibold text-sky-600 dark:text-sky-400 shrink-0">
              {activeSym}
            </span>
            <span className="text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
              {language === 'ar' && activeStock?.nameAr
                ? activeStock.nameAr
                : activeStock?.name ?? activeBench?.name ?? ''}
            </span>
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        </button>
      ) : (
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            aria-label={mode === 'global' ? 'Global search by company code or name' : 'Search equity by code'}
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder ?? defaultPlaceholder}
            className="w-full ps-8 pe-7 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-sky-500"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute end-2 text-slate-400 hover:text-slate-200"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      )}

      {open && (
        <div className="absolute start-0 end-0 min-w-[290px] mt-1.5 z-50 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl overflow-hidden">
          <div className="px-3 py-1.5 bg-slate-50 dark:bg-[#0F172A] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-[10px] font-mono text-slate-400">
            <span>
              {query.trim()
                ? `${results.length} matches for "${query.trim().toUpperCase()}"`
                : includeAllRegions
                  ? `All 9 Markets (${searchableStocks.length} equities)`
                  : `${marketRegion} Universe (${stocks.length} equities)`}
            </span>
            <span>Enter ↵</span>
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
            {results.length === 0 ? (
              <div className="p-3 text-xs text-slate-400 text-center">
                {language === 'ar' ? 'لا توجد شركة مطابقة للكود' : `No matching ${includeAllRegions ? 'global' : marketRegion} code or company`}
              </div>
            ) : (
              results.map((item, idx) => (
                <button
                  key={item.symbol}
                  type="button"
                  onClick={() => handleChoose(item.symbol)}
                  className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-xs text-start transition-colors ${
                    idx === highlightIdx
                      ? 'bg-sky-50 dark:bg-sky-500/15'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CompanyLogo
                      code={item.code}
                      symbol={item.symbol}
                      name={item.name}
                      logoid={item.logoid}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-sky-600 dark:text-sky-400">
                          {item.code}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">{item.symbol}</span>
                        {includeAllRegions && !item.isBenchmark && (
                          <span className="text-[9px] font-mono text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 px-1 rounded">
                            {inferMarketRegionFromSymbol(item.symbol)}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate max-w-[180px]">
                        {language === 'ar' && item.nameAr ? item.nameAr : item.name}
                      </div>
                    </div>
                  </div>

                  <div className="text-end font-mono tabular-nums shrink-0">
                    {item.close !== undefined ? (
                      <>
                        <div className="text-slate-900 dark:text-slate-100 font-medium">
                          {formatRegionalPrice(item.close, item.currency, currency, usdEgp)}
                        </div>
                        <div
                          className={`text-[10px] ${
                            (item.changePercent ?? 0) >= 0 ? 'text-emerald-500' : 'text-rose-500'
                          }`}
                        >
                          {formatSignedPct(item.changePercent ?? 0)}
                        </div>
                      </>
                    ) : (
                      <span className="text-[10px] text-slate-400">{item.sector}</span>
                    )}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
