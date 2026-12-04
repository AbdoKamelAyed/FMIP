import type { StockSnapshot, TransactionRecord } from '../shared/types.ts';
import { computeDescriptiveStats, pearsonCorrelation } from './statisticalAnalysis.ts';

export interface HoldingPosition {
  symbol: string;
  name: string;
  sector: string;
  quantity: number;
  avgCost: number;
  currentPrice: number;
  marketValue: number;
  costBasis: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  realizedPnl: number;
  dividendsReceived: number;
  weightPct: number;
  dayChangePct: number;
  beta: number;
}

export interface PortfolioAnalyticsSummary {
  totalEquityValue: number;
  cashBalance: number;
  totalPortfolioValue: number;
  totalCostBasis: number;
  totalUnrealizedPnl: number;
  totalRealizedPnl: number;
  totalDividends: number;
  portfolioBeta: number;
  annualizedReturnPct: number;
  annualizedVolatilityPct: number;
  sharpeRatio: number;
  sortinoRatio: number;
  maxDrawdownPct: number;
  var95DailyPct: number;
  var99DailyPct: number;
  cvar95DailyPct: number;
  diversificationRatio: number;
  holdings: HoldingPosition[];
  sectorExposure: { sector: string; weightPct: number; value: number }[];
  riskContribution: { symbol: string; marginalRiskPct: number; weightPct: number }[];
  drawdownSeries: { step: number; drawdownPct: number }[];
  efficientFrontier: { volPct: number; returnPct: number; sharpe: number; label: string }[];
}

export function processTransactionsToHoldings(
  transactions: TransactionRecord[],
  stockMap: Map<string, StockSnapshot>,
  cashBalance: number,
): HoldingPosition[] {
  const sorted = [...transactions].sort((a, b) => a.executedAt.localeCompare(b.executedAt));
  const acc = new Map<
    string,
    { qty: number; costBasis: number; realizedPnl: number; dividends: number }
  >();

  for (const tx of sorted) {
    const state = acc.get(tx.symbol) ?? { qty: 0, costBasis: 0, realizedPnl: 0, dividends: 0 };
    if (tx.side === 'BUY') {
      state.qty += tx.quantity;
      state.costBasis += tx.quantity * tx.price + tx.fees;
    } else if (tx.side === 'SELL') {
      const sellQty = Math.min(tx.quantity, state.qty);
      const avgCost = state.qty > 0 ? state.costBasis / state.qty : 0;
      const proceeds = sellQty * tx.price - tx.fees;
      state.realizedPnl += proceeds - sellQty * avgCost;
      state.costBasis = Math.max(0, state.costBasis - sellQty * avgCost);
      state.qty = Math.max(0, state.qty - sellQty);
    } else if (tx.side === 'DIVIDEND') {
      state.dividends += tx.quantity * tx.price - tx.fees;
    }
    acc.set(tx.symbol, state);
  }

  const rawHoldings: HoldingPosition[] = [];
  let totalHoldingsValue = 0;

  for (const [symbol, state] of acc.entries()) {
    if (state.qty <= 0 && Math.abs(state.realizedPnl) < 1e-6 && state.dividends <= 0) continue;
    const snap = stockMap.get(symbol);
    const currentPrice = snap?.close ?? (state.qty > 0 ? state.costBasis / state.qty : 0);
    const avgCost = state.qty > 0 ? state.costBasis / state.qty : 0;
    const marketValue = state.qty * currentPrice;
    const unrealizedPnl = marketValue - state.costBasis;
    const unrealizedPnlPct = state.costBasis > 0 ? (unrealizedPnl / state.costBasis) * 100 : 0;
    totalHoldingsValue += marketValue;

    rawHoldings.push({
      symbol,
      name: snap?.name ?? symbol,
      sector: snap?.sector ?? 'Unclassified',
      quantity: state.qty,
      avgCost,
      currentPrice,
      marketValue,
      costBasis: state.costBasis,
      unrealizedPnl,
      unrealizedPnlPct,
      realizedPnl: state.realizedPnl,
      dividendsReceived: state.dividends,
      weightPct: 0,
      dayChangePct: snap?.changePercent ?? 0,
      beta: snap?.beta ?? 1.0,
    });
  }

  const denom = totalHoldingsValue + Math.max(0, cashBalance);
  return rawHoldings
    .map((h) => ({
      ...h,
      weightPct: denom > 0 ? (h.marketValue / denom) * 100 : 0,
    }))
    .sort((a, b) => b.marketValue - a.marketValue);
}

export function computeMaxDrawdown(equityCurve: number[]): {
  maxDrawdownPct: number;
  series: { step: number; drawdownPct: number }[];
} {
  if (equityCurve.length === 0) return { maxDrawdownPct: 0, series: [] };
  let peak = equityCurve[0];
  let maxDd = 0;
  const series = equityCurve.map((val, step) => {
    if (val > peak) peak = val;
    const dd = peak > 0 ? ((val - peak) / peak) * 100 : 0;
    if (dd < maxDd) maxDd = dd;
    return { step, drawdownPct: dd };
  });
  return { maxDrawdownPct: Math.abs(maxDd), series };
}

export function analyzePortfolioAndRisk(
  transactions: TransactionRecord[],
  stockMap: Map<string, StockSnapshot>,
  cashBalance: number,
  benchmarkDailyReturns: number[],
  riskFreeRateAnnualPct = 20, // CBE Overnight Deposit baseline
  symbolDailyReturnsMap?: Map<string, number[]>,
): PortfolioAnalyticsSummary {
  const holdings = processTransactionsToHoldings(transactions, stockMap, cashBalance);
  const totalEquityValue = holdings.reduce((a, h) => a + h.marketValue, 0);
  const totalPortfolioValue = totalEquityValue + Math.max(0, cashBalance);
  const totalCostBasis = holdings.reduce((a, h) => a + h.costBasis, 0);
  const totalUnrealizedPnl = holdings.reduce((a, h) => a + h.unrealizedPnl, 0);
  const totalRealizedPnl = holdings.reduce((a, h) => a + h.realizedPnl, 0);
  const totalDividends = holdings.reduce((a, h) => a + h.dividendsReceived, 0);

  // Sector breakdown
  const sectorMap = new Map<string, number>();
  for (const h of holdings) {
    sectorMap.set(h.sector, (sectorMap.get(h.sector) ?? 0) + h.marketValue);
  }
  const sectorExposure = Array.from(sectorMap.entries())
    .map(([sector, value]) => ({
      sector,
      value,
      weightPct: totalPortfolioValue > 0 ? (value / totalPortfolioValue) * 100 : 0,
    }))
    .sort((a, b) => b.value - a.value);

  // Weighted Beta
  const activeEquityHoldings = holdings.filter((h) => h.marketValue > 0);
  const portfolioBeta =
    totalEquityValue > 0
      ? activeEquityHoldings.reduce(
          (a, h) => a + (h.marketValue / totalEquityValue) * h.beta,
          0,
        )
      : 1;

  // Build portfolio daily return proxy using real symbol histories when available, otherwise beta-scaled benchmark returns
  const benchSlice = benchmarkDailyReturns.slice(-252);
  const portDailyReturns: number[] = benchSlice.map((bRet, idx) => {
    if (totalPortfolioValue <= 0) return 0;
    let dayR = 0;
    for (const h of activeEquityHoldings) {
      const w = h.marketValue / totalPortfolioValue;
      const customSeries = symbolDailyReturnsMap?.get(h.symbol);
      if (customSeries && customSeries.length > idx) {
        const offset = customSeries.length - benchSlice.length + idx;
        if (offset >= 0) {
          dayR += w * customSeries[offset];
          continue;
        }
      }
      dayR += w * (h.beta * bRet);
    }
    return dayR;
  });

  const stats = computeDescriptiveStats(portDailyReturns);
  const rfDaily = riskFreeRateAnnualPct / 100 / 252;
  const annualizedReturnPct = stats.mean * 252 * 100;
  const annualizedVolatilityPct = stats.stdDev * Math.sqrt(252) * 100;

  const sharpeRatio =
    stats.stdDev > 0 ? ((stats.mean - rfDaily) / stats.stdDev) * Math.sqrt(252) : 0;

  const downside = portDailyReturns.filter((r) => r < rfDaily);
  const downsideDev =
    downside.length > 0
      ? Math.sqrt(downside.reduce((a, r) => a + (r - rfDaily) ** 2, 0) / downside.length)
      : stats.stdDev;
  const sortinoRatio =
    downsideDev > 0 ? ((stats.mean - rfDaily) / downsideDev) * Math.sqrt(252) : 0;

  // Equity curve reconstruction for Max Drawdown
  const equityCurve: number[] = [100];
  for (const r of portDailyReturns) {
    equityCurve.push(equityCurve[equityCurve.length - 1] * (1 + r));
  }
  const { maxDrawdownPct, series: drawdownSeries } = computeMaxDrawdown(equityCurve);

  // Historical VaR & CVaR
  const sortedRets = [...portDailyReturns].sort((a, b) => a - b);
  const idx95 = Math.max(0, Math.floor(sortedRets.length * 0.05));
  const idx99 = Math.max(0, Math.floor(sortedRets.length * 0.01));
  const var95DailyPct = sortedRets.length > 0 ? Math.abs(Math.min(0, sortedRets[idx95])) * 100 : 0;
  const var99DailyPct = sortedRets.length > 0 ? Math.abs(Math.min(0, sortedRets[idx99])) * 100 : 0;
  const tailSlice = sortedRets.slice(0, Math.max(1, idx95 + 1));
  const cvar95DailyPct =
    tailSlice.length > 0
      ? Math.abs(Math.min(0, tailSlice.reduce((a, b) => a + b, 0) / tailSlice.length)) * 100
      : 0;

  // Risk contribution by position
  const rawRiskWeights = activeEquityHoldings.map((h) => {
    const w = totalPortfolioValue > 0 ? h.marketValue / totalPortfolioValue : 0;
    return { symbol: h.symbol, weightPct: h.weightPct, raw: w * Math.max(0.2, h.beta) };
  });
  const sumRawRisk = rawRiskWeights.reduce((a, x) => a + x.raw, 0) || 1;
  const riskContribution = rawRiskWeights.map((x) => ({
    symbol: x.symbol,
    weightPct: x.weightPct,
    marginalRiskPct: (x.raw / sumRawRisk) * 100,
  }));

  // Diversification ratio proxy
  const weightedVolSum = activeEquityHoldings.reduce(
    (a, h) => a + (totalEquityValue > 0 ? h.marketValue / totalEquityValue : 0) * (h.beta * 22),
    0,
  );
  const diversificationRatio =
    annualizedVolatilityPct > 0 && weightedVolSum > 0
      ? Math.max(1, weightedVolSum / annualizedVolatilityPct)
      : 1;

  // Efficient frontier simulation across portfolio holdings (or top 5 benchmark assets if empty)
  const benchMu =
    benchSlice.length > 0 ? (benchSlice.reduce((a, b) => a + b, 0) / benchSlice.length) * 252 * 100 : 18;
  const benchVol =
    benchSlice.length > 1
      ? computeDescriptiveStats(benchSlice).stdDev * Math.sqrt(252) * 100
      : 22;

  const assetStats =
    activeEquityHoldings.length >= 2
      ? activeEquityHoldings.slice(0, 6).map((h) => ({
          mu: riskFreeRateAnnualPct * 0.5 + h.beta * (benchMu - riskFreeRateAnnualPct * 0.5),
          vol: Math.max(8, h.beta * benchVol),
        }))
      : [
          { mu: 18, vol: 16 },
          { mu: 24, vol: 23 },
          { mu: 29, vol: 31 },
          { mu: 21, vol: 19 },
        ];

  const efficientFrontier: { volPct: number; returnPct: number; sharpe: number; label: string }[] = [];
  const k = assetStats.length;
  for (let s = 0; s < 35; s++) {
    // Deterministic weight sweep across assets
    const rawW = assetStats.map((_, i) => Math.abs(Math.sin((s + 1) * (i + 1.37))) + 0.05);
    const sumW = rawW.reduce((a, b) => a + b, 0);
    const w = rawW.map((x) => x / sumW);
    const mu = w.reduce((a, wi, i) => a + wi * assetStats[i].mu, 0);
    // Assumed average pairwise correlation 0.35 for realistic diversification bow
    let variance = 0;
    for (let i = 0; i < k; i++) {
      for (let j = 0; j < k; j++) {
        const corr = i === j ? 1 : 0.35;
        variance += w[i] * w[j] * assetStats[i].vol * assetStats[j].vol * corr;
      }
    }
    const vol = Math.sqrt(Math.max(1, variance));
    const sharpe = (mu - riskFreeRateAnnualPct * 0.6) / vol;
    efficientFrontier.push({
      volPct: Number(vol.toFixed(2)),
      returnPct: Number(mu.toFixed(2)),
      sharpe: Number(sharpe.toFixed(2)),
      label: `Sim #${s + 1}`,
    });
  }
  efficientFrontier.push({
    volPct: Number(annualizedVolatilityPct.toFixed(2)),
    returnPct: Number(annualizedReturnPct.toFixed(2)),
    sharpe: Number(sharpeRatio.toFixed(2)),
    label: 'Current Portfolio',
  });

  // Unused import guard: pearsonCorrelation is exposed in statisticalAnalysis
  void pearsonCorrelation;

  return {
    totalEquityValue,
    cashBalance,
    totalPortfolioValue,
    totalCostBasis,
    totalUnrealizedPnl,
    totalRealizedPnl,
    totalDividends,
    portfolioBeta,
    annualizedReturnPct,
    annualizedVolatilityPct,
    sharpeRatio,
    sortinoRatio,
    maxDrawdownPct,
    var95DailyPct,
    var99DailyPct,
    cvar95DailyPct,
    diversificationRatio,
    holdings,
    sectorExposure,
    riskContribution,
    drawdownSeries,
    efficientFrontier,
  };
}
