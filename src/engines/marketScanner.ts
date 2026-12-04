import type { ScannerRuleSet, StockSnapshot } from '../shared/types.ts';

export function filterStocksByScanner(
  stocks: StockSnapshot[],
  rules: ScannerRuleSet,
): StockSnapshot[] {
  const q = (rules.searchQuery ?? '').trim().toLowerCase();

  return stocks.filter((s) => {
    if (rules.universe === 'EGX30' && !s.isEgx30) return false;
    if (rules.universe === 'EGX70' && !s.isEgx70) return false;
    if (rules.universe === 'SHARIAH' && !s.isShariah) return false;
    if (rules.sector && rules.sector !== 'ALL' && s.sector !== rules.sector) return false;
    if (s.changePercent < rules.minChangePct) return false;
    if (rules.maxPe > 0 && s.peRatio !== null && s.peRatio > rules.maxPe) return false;
    if (rules.minRelVol > 0 && (s.relVolume === null || s.relVolume < rules.minRelVol)) return false;
    if (rules.aboveEma50 && (s.ema50 === null || s.close <= s.ema50)) return false;
    if (rules.aboveEma200 && (s.ema200 === null || s.close <= s.ema200)) return false;
    if (rules.minYieldPct > 0 && (s.dividendYield === null || s.dividendYield < rules.minYieldPct)) {
      return false;
    }
    if (q) {
      const hay = `${s.symbol} ${s.code} ${s.name} ${s.nameAr} ${s.sector}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
