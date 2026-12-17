import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calculator, CandlestickChart, Coins, Download, Landmark } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { COMMODITIES_DATA } from '../data/commoditiesData.ts';
import { EconomicCalculatorPanel } from '../components/calculators/EconomicCalculatorPanel.tsx';
import { StocksCalculatorPanel } from '../components/calculators/StocksCalculatorPanel.tsx';
import { MetalsCalculatorPanel } from '../components/calculators/MetalsCalculatorPanel.tsx';
import { apiFetchJson } from '../utils/apiClient.ts';
import { downloadTextFile } from '../utils/formatters.ts';
import { DEFAULT_SPOT_GOLD_USD, DEFAULT_USD_EGP } from '../engines/goldPricing.ts';
import type { CommodityAsset, StockSnapshot } from '../shared/types.ts';

type CalculatorDomain = 'ECONOMIC' | 'STOCKS' | 'METALS';

export const CalculatorEnginePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTabParam = (searchParams.get('tab') || '').toUpperCase();
  const [activeDomain, setActiveDomain] = useState<CalculatorDomain>(() => {
    if (initialTabParam === 'STOCKS' || initialTabParam === 'METALS' || initialTabParam === 'ECONOMIC') {
      return initialTabParam;
    }
    return 'ECONOMIC';
  });

  const {
    language,
    overview,
    liveTicks,
    cbeAndFx,
    worldBankMacro,
    stocks,
    regionalStocksCache,
    selectedSymbol,
  } = useAppStore();
  const isAr = language === 'ar';

  const [fetchedCommodities, setFetchedCommodities] = useState<CommodityAsset[]>(COMMODITIES_DATA);
  const [fetchedUsdEgp, setFetchedUsdEgp] = useState<number>(overview?.usdEgpRate ?? DEFAULT_USD_EGP);

  useEffect(() => {
    let active = true;
    apiFetchJson<{ commodities?: CommodityAsset[]; usdEgpRate?: number }>('/api/market/commodities')
      .then((json) => {
        if (!active) return;
        if (Array.isArray(json.commodities) && json.commodities.length > 0) {
          setFetchedCommodities(json.commodities);
        }
        if (typeof json.usdEgpRate === 'number' && json.usdEgpRate > 0) {
          setFetchedUsdEgp(json.usdEgpRate);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const liveUsdEgp = liveTicks?.fx?.usdEgp ?? fetchedUsdEgp ?? overview?.usdEgpRate ?? DEFAULT_USD_EGP;

  const spotRates = useMemo(() => {
    const map = new Map(fetchedCommodities.map((c) => [c.id, c.priceUsd]));
    const tickMap = liveTicks?.commodities ?? {};
    return {
      gold: tickMap['gold-spot']?.priceUsd ?? map.get('gold-spot') ?? DEFAULT_SPOT_GOLD_USD,
      silver: tickMap['silver-spot']?.priceUsd ?? map.get('silver-spot') ?? 44.5,
      platinum: tickMap['platinum-spot']?.priceUsd ?? map.get('platinum-spot') ?? 1380.0,
      palladium: tickMap['palladium-spot']?.priceUsd ?? map.get('palladium-spot') ?? 1165.0,
    };
  }, [fetchedCommodities, liveTicks]);

  const mergedStocks = useMemo(() => {
    const bySym = new Map<string, StockSnapshot>();
    for (const s of stocks) bySym.set(s.symbol, s);
    for (const list of Object.values(regionalStocksCache)) {
      if (!Array.isArray(list)) continue;
      for (const s of list) {
        if (!bySym.has(s.symbol)) bySym.set(s.symbol, s);
      }
    }
    return Array.from(bySym.values());
  }, [stocks, regionalStocksCache]);

  const handleTabChange = (domain: CalculatorDomain) => {
    setActiveDomain(domain);
    setSearchParams({ tab: domain.toLowerCase() }, { replace: true });
  };

  const handleExportSnapshot = () => {
    const today = new Date().toISOString().slice(0, 10);
    const lines = [
      'Category,Metric,Value',
      `Live_FX,USD_EGP,${liveUsdEgp.toFixed(4)}`,
      `Spot_Metals,XAU_USD_oz,${spotRates.gold.toFixed(2)}`,
      `Spot_Metals,XAG_USD_oz,${spotRates.silver.toFixed(2)}`,
      `Spot_Metals,XPT_USD_oz,${spotRates.platinum.toFixed(2)}`,
      `Spot_Metals,XPD_USD_oz,${spotRates.palladium.toFixed(2)}`,
      `Equities,Tracked_Universe,${mergedStocks.length}`,
      `Engine,Active_Module,${activeDomain}`,
    ];
    downloadTextFile(`fmip-calculator-snapshot-${today}.csv`, lines.join('\n'), 'text/csv;charset=utf-8');
  };

  return (
    <div className="space-y-6">
      {/* Unified Header */}
      <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-sky-600/15 text-sky-500 flex items-center justify-center shrink-0">
            <Calculator className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">
              {isAr
                ? 'محرك الحاسبات الاقتصادية والأسهم والمعادن'
                : 'Economic, Stocks & Metals Calculator Engine'}
            </h1>
            <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
              <span>{isAr ? 'تحليلات التضخم والعملات' : 'Inflation & FX Parity'}</span>
              <span aria-hidden="true">·</span>
              <span>{isAr ? 'حجم الصفقات والقيمة العادلة' : 'Position Sizing & Intrinsic Value'}</span>
              <span aria-hidden="true">·</span>
              <span>{isAr ? 'سبائك الذهب والعيارات والزكاة' : 'Bullion Purity & Zakat'}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Calculator domain selector"
            className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-xs"
          >
            {(
              [
                ['ECONOMIC', isAr ? 'الاقتصاد والعملات' : 'Economic', Landmark],
                ['STOCKS', isAr ? 'الأسهم والتقييم' : 'Stocks', CandlestickChart],
                ['METALS', isAr ? 'المعادن والذهب' : 'Metals & Bullion', Coins],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                role="tab"
                aria-selected={activeDomain === id}
                type="button"
                onClick={() => handleTabChange(id)}
                className={`px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  activeDomain === id
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportSnapshot}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isAr ? 'تصدير CSV' : 'Export CSV'}</span>
          </button>
        </div>
      </div>

      {/* Active Engine Panel */}
      {activeDomain === 'ECONOMIC' && (
        <EconomicCalculatorPanel
          language={language}
          liveUsdEgp={liveUsdEgp}
          cbeAndFx={cbeAndFx}
          worldBankMacro={worldBankMacro}
        />
      )}

      {activeDomain === 'STOCKS' && (
        <StocksCalculatorPanel
          language={language}
          stocks={mergedStocks}
          selectedSymbol={selectedSymbol}
        />
      )}

      {activeDomain === 'METALS' && (
        <MetalsCalculatorPanel
          language={language}
          spotGoldUsdPerOz={spotRates.gold}
          spotSilverUsdPerOz={spotRates.silver}
          spotPlatinumUsdPerOz={spotRates.platinum}
          spotPalladiumUsdPerOz={spotRates.palladium}
          liveUsdEgp={liveUsdEgp}
        />
      )}
    </div>
  );
};
