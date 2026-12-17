import { FX_PER_USD } from '../utils/formatters.ts';

export type CompoundingFrequency = 'MONTHLY' | 'QUARTERLY' | 'SEMI_ANNUAL' | 'ANNUAL';

export interface EconomicProjectionInput {
  principal: number;
  monthlyContribution: number;
  annualNominalRatePct: number;
  annualInflationPct: number;
  annualFxDepreciationPct: number; // positive = local currency loses value vs USD
  years: number;
  compounding: CompoundingFrequency;
  fxSpotUsdRate: number; // local currency units per 1 USD (e.g. 54.07 EGP/USD)
}

export interface EconomicYearPoint {
  year: number;
  contributed: number;
  nominalBalance: number;
  realBalance: number; // inflation-adjusted purchasing power
  usdEquivalent: number;
  cumulativeInterest: number;
}

export interface EconomicProjectionResult {
  totalContributed: number;
  nominalFinal: number;
  realFinal: number;
  nominalInterestEarned: number;
  inflationErosion: number;
  effectiveAnnualYieldPct: number;
  fisherRealRatePct: number;
  projectedFxRate: number;
  finalUsdEquivalent: number;
  initialUsdEquivalent: number;
  usdRealReturnPct: number;
  schedule: EconomicYearPoint[];
}

export interface LoanAmortizationInput {
  principal: number;
  annualRatePct: number;
  months: number;
  annualInflationPct: number;
}

export interface LoanAmortizationResult {
  monthlyPayment: number;
  totalPayment: number;
  totalInterest: number;
  interestToPrincipalPct: number;
  realPresentValueBurden: number;
  effectiveAprPct: number;
}

export interface StockPositionInput {
  accountCapital: number;
  riskPct: number;
  entryPrice: number;
  stopLossPrice: number;
  targetPrice: number;
  feeRoundTripPct: number; // total buy + sell brokerage & stamp %
}

export interface StockPositionResult {
  riskBudget: number;
  riskPerShare: number;
  recommendedShares: number;
  grossPositionCost: number;
  capitalAllocationPct: number;
  entryFees: number;
  exitFeesAtTarget: number;
  grossProfitAtTarget: number;
  netProfitAtTarget: number;
  netLossAtStop: number;
  rewardToRiskRatio: number;
  breakevenPrice: number;
  returnOnCapitalPct: number;
  scenarios: {
    label: string;
    price: number;
    changePct: number;
    netPnl: number;
  }[];
}

export interface StockDcaInput {
  initialInvestment: number;
  monthlyContribution: number;
  annualPriceGrowthPct: number;
  annualDividendYieldPct: number;
  reinvestDividends: boolean;
  years: number;
}

export interface StockDcaPoint {
  year: number;
  contributed: number;
  portfolioValue: number;
  cumulativeDividends: number;
}

export interface StockDcaResult {
  totalContributed: number;
  finalValue: number;
  totalDividendsEarned: number;
  capitalGain: number;
  totalReturnPct: number;
  schedule: StockDcaPoint[];
}

export interface StockValuationInput {
  currentPrice: number;
  eps: number;
  bookValuePerShare: number;
  annualDividendPerShare: number;
  requiredReturnPct: number; // WACC / Ke
  dividendGrowthPct: number;
}

export interface StockValuationResult {
  grahamNumber: number | null;
  grahamMarginOfSafetyPct: number | null;
  ddmFairValue: number | null;
  ddmMarginOfSafetyPct: number | null;
  impliedPe: number | null;
  impliedPb: number | null;
  impliedDivYieldPct: number;
  verdict: 'UNDERVALUED' | 'FAIRLY_VALUED' | 'OVERVALUED' | 'INSUFFICIENT_DATA';
}

export type MetalPurityId =
  | 'GOLD_24K'
  | 'GOLD_22K'
  | 'GOLD_21K'
  | 'GOLD_18K'
  | 'GOLD_14K'
  | 'GOLD_POUND_8G_21K'
  | 'SILVER_999'
  | 'SILVER_925'
  | 'PLATINUM_999'
  | 'PALLADIUM_999';

export type MetalWeightUnit = 'GRAM' | 'TROY_OZ' | 'KILOGRAM' | 'POUND_8G';

export interface MetalValuationInput {
  metalId: MetalPurityId;
  quantity: number;
  weightUnit: MetalWeightUnit;
  spotGoldUsdPerOz: number;
  spotSilverUsdPerOz: number;
  spotPlatinumUsdPerOz: number;
  spotPalladiumUsdPerOz: number;
  usdToDisplayRate: number; // e.g., 54.07 for EGP, 1 for USD, 3.75 for SAR
  makingChargePerGramDisplay: number; // المصنعية / fabrication fee per gram in display currency
  dealerSpreadPct: number; // buyback / bid-ask spread %
  localMarketPremiumPct: number; // Egypt/local bullion premium % over global spot (e.g. 1.2%)
}

export interface MetalValuationResult {
  grossGrams: number;
  pureMetalGrams: number;
  pureTroyOz: number;
  purityFraction: number;
  rawSpotPerGramDisplay: number;
  rawSpotValueDisplay: number;
  totalMakingChargesDisplay: number;
  totalPurchaseCostDisplay: number;
  instantResaleValueDisplay: number;
  instantSpreadLossDisplay: number;
  breakevenPriceGainPct: number;
  goldSilverRatio: number;
  zakatNisabPureGoldGrams: number;
  meetsZakatNisab: boolean;
  estimatedZakatDisplay: number;
}

export interface MetalBudgetAllocationResult {
  budgetDisplay: number;
  gold24kGrams: number;
  gold21kGrams: number;
  gold18kGrams: number;
  goldPoundsCount: number;
  silver999Grams: number;
  silver999Oz: number;
  goldSilverRatio: number;
}

export const TROY_OUNCE_IN_GRAMS = 31.1034768;
export const ZAKAT_NISAB_GOLD_GRAMS = 85;
export const ZAKAT_RATE = 0.025;

export const CURRENCY_RATES_PER_USD: Record<string, number> = {
  USD: 1.0,
  EGP: 53.96,
  SAR: 3.75,
  AED: 3.6725,
  CNY: 6.671,
  HKD: 7.829,
  JPY: 160.94,
  INR: 92.43,
  GBP: 0.767,
  EUR: 0.918,
};

export const METAL_SPECS: Record<
  MetalPurityId,
  {
    baseMetal: 'GOLD' | 'SILVER' | 'PLATINUM' | 'PALLADIUM';
    purity: number;
    labelEn: string;
    labelAr: string;
    defaultGramsPerUnit?: number;
  }
> = {
  GOLD_24K: { baseMetal: 'GOLD', purity: 1.0, labelEn: 'Gold 24K (999.9 Pure)', labelAr: 'ذهب عيار 24 (نقي 999.9)' },
  GOLD_22K: { baseMetal: 'GOLD', purity: 22 / 24, labelEn: 'Gold 22K (916)', labelAr: 'ذهب عيار 22 (916)' },
  GOLD_21K: { baseMetal: 'GOLD', purity: 21 / 24, labelEn: 'Gold 21K (875 Benchmark)', labelAr: 'ذهب عيار 21 (875 المعيار المصري)' },
  GOLD_18K: { baseMetal: 'GOLD', purity: 18 / 24, labelEn: 'Gold 18K (750)', labelAr: 'ذهب عيار 18 (750)' },
  GOLD_14K: { baseMetal: 'GOLD', purity: 14 / 24, labelEn: 'Gold 14K (585)', labelAr: 'ذهب عيار 14 (585)' },
  GOLD_POUND_8G_21K: {
    baseMetal: 'GOLD',
    purity: 21 / 24,
    labelEn: 'Egyptian Gold Pound (8g · 21K)',
    labelAr: 'جنيه ذهب (8 غرام · عيار 21)',
    defaultGramsPerUnit: 8,
  },
  SILVER_999: { baseMetal: 'SILVER', purity: 0.999, labelEn: 'Silver 999 (Fine Bullion)', labelAr: 'فضة عيار 999 (سبائك نقية)' },
  SILVER_925: { baseMetal: 'SILVER', purity: 0.925, labelEn: 'Silver 925 (Sterling)', labelAr: 'فضة عيار 925 (سترليني)' },
  PLATINUM_999: { baseMetal: 'PLATINUM', purity: 0.9995, labelEn: 'Platinum 999.5', labelAr: 'بلاتين 999.5' },
  PALLADIUM_999: { baseMetal: 'PALLADIUM', purity: 0.9995, labelEn: 'Palladium 999.5', labelAr: 'بلاديوم 999.5' },
};

function sanitizeNonNeg(n: number): number {
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function getCompoundingPeriods(freq: CompoundingFrequency): number {
  switch (freq) {
    case 'MONTHLY':
      return 12;
    case 'QUARTERLY':
      return 4;
    case 'SEMI_ANNUAL':
      return 2;
    case 'ANNUAL':
      return 1;
  }
}

export function calculateEconomicProjection(
  input: EconomicProjectionInput,
): EconomicProjectionResult {
  const principal = sanitizeNonNeg(input.principal);
  const monthly = sanitizeNonNeg(input.monthlyContribution);
  const nominalRate = Math.max(-0.5, (Number.isFinite(input.annualNominalRatePct) ? input.annualNominalRatePct : 0) / 100);
  const inflation = Math.max(-0.5, (Number.isFinite(input.annualInflationPct) ? input.annualInflationPct : 0) / 100);
  const fxDep = Math.max(-0.5, (Number.isFinite(input.annualFxDepreciationPct) ? input.annualFxDepreciationPct : 0) / 100);
  const years = Math.max(1, Math.min(50, Math.round(input.years || 1)));
  const n = getCompoundingPeriods(input.compounding);
  const fxSpot = Math.max(0.0001, sanitizeNonNeg(input.fxSpotUsdRate) || 1);

  const effectiveAnnualRate = Math.pow(1 + nominalRate / n, n) - 1;
  const monthlyEffectiveRate = Math.pow(1 + effectiveAnnualRate, 1 / 12) - 1;
  const fisherRealRate = (1 + effectiveAnnualRate) / Math.max(0.01, 1 + inflation) - 1;

  let balance = principal;
  let contributed = principal;
  const schedule: EconomicYearPoint[] = [
    {
      year: 0,
      contributed: Number(contributed.toFixed(2)),
      nominalBalance: Number(balance.toFixed(2)),
      realBalance: Number(balance.toFixed(2)),
      usdEquivalent: Number((balance / fxSpot).toFixed(2)),
      cumulativeInterest: 0,
    },
  ];

  for (let yr = 1; yr <= years; yr++) {
    for (let m = 0; m < 12; m++) {
      balance = balance * (1 + monthlyEffectiveRate) + monthly;
      contributed += monthly;
    }
    const inflationDiscount = Math.pow(1 + inflation, yr);
    const fxAtYear = fxSpot * Math.pow(1 + fxDep, yr);
    const realBalance = balance / Math.max(0.0001, inflationDiscount);
    schedule.push({
      year: yr,
      contributed: Number(contributed.toFixed(2)),
      nominalBalance: Number(balance.toFixed(2)),
      realBalance: Number(realBalance.toFixed(2)),
      usdEquivalent: Number((balance / Math.max(0.0001, fxAtYear)).toFixed(2)),
      cumulativeInterest: Number((balance - contributed).toFixed(2)),
    });
  }

  const last = schedule[schedule.length - 1];
  const projectedFxRate = fxSpot * Math.pow(1 + fxDep, years);
  const initialUsdEquivalent = principal / fxSpot;
  const totalContributedUsdEstimate =
    initialUsdEquivalent +
    Array.from({ length: years }, (_, idx) => (monthly * 12) / (fxSpot * Math.pow(1 + fxDep, idx + 0.5))).reduce(
      (a, b) => a + b,
      0,
    );
  const usdRealReturnPct =
    totalContributedUsdEstimate > 0
      ? ((last.usdEquivalent - totalContributedUsdEstimate) / totalContributedUsdEstimate) * 100
      : 0;

  return {
    totalContributed: last.contributed,
    nominalFinal: last.nominalBalance,
    realFinal: last.realBalance,
    nominalInterestEarned: Number((last.nominalBalance - last.contributed).toFixed(2)),
    inflationErosion: Number((last.nominalBalance - last.realBalance).toFixed(2)),
    effectiveAnnualYieldPct: Number((effectiveAnnualRate * 100).toFixed(2)),
    fisherRealRatePct: Number((fisherRealRate * 100).toFixed(2)),
    projectedFxRate: Number(projectedFxRate.toFixed(3)),
    finalUsdEquivalent: last.usdEquivalent,
    initialUsdEquivalent: Number(initialUsdEquivalent.toFixed(2)),
    usdRealReturnPct: Number(usdRealReturnPct.toFixed(2)),
    schedule,
  };
}

export function calculateLoanAmortization(input: LoanAmortizationInput): LoanAmortizationResult {
  const principal = sanitizeNonNeg(input.principal);
  const months = Math.max(1, Math.min(480, Math.round(input.months || 12)));
  const annualRate = sanitizeNonNeg(input.annualRatePct) / 100;
  const monthlyRate = annualRate / 12;
  const inflation = sanitizeNonNeg(input.annualInflationPct) / 100;
  const monthlyInflation = Math.pow(1 + inflation, 1 / 12) - 1;

  if (principal === 0) {
    return {
      monthlyPayment: 0,
      totalPayment: 0,
      totalInterest: 0,
      interestToPrincipalPct: 0,
      realPresentValueBurden: 0,
      effectiveAprPct: 0,
    };
  }

  const monthlyPayment =
    monthlyRate === 0
      ? principal / months
      : (principal * monthlyRate * Math.pow(1 + monthlyRate, months)) /
        (Math.pow(1 + monthlyRate, months) - 1);

  const totalPayment = monthlyPayment * months;
  const totalInterest = totalPayment - principal;

  let realPv = 0;
  for (let m = 1; m <= months; m++) {
    realPv += monthlyPayment / Math.pow(1 + monthlyInflation, m);
  }

  const effectiveApr = (Math.pow(1 + monthlyRate, 12) - 1) * 100;

  return {
    monthlyPayment: Number(monthlyPayment.toFixed(2)),
    totalPayment: Number(totalPayment.toFixed(2)),
    totalInterest: Number(totalInterest.toFixed(2)),
    interestToPrincipalPct: Number(((totalInterest / principal) * 100).toFixed(2)),
    realPresentValueBurden: Number(realPv.toFixed(2)),
    effectiveAprPct: Number(effectiveApr.toFixed(2)),
  };
}

export function convertCurrencyAmount(
  amount: number,
  fromCode: string,
  toCode: string,
  liveUsdEgpRate?: number,
): number {
  const clean = Number.isFinite(amount) ? amount : 0;
  const from = fromCode.toUpperCase();
  const to = toCode.toUpperCase();
  if (from === to) return clean;
  const rates: Record<string, number> = {
    ...CURRENCY_RATES_PER_USD,
    ...FX_PER_USD,
    ...(liveUsdEgpRate && liveUsdEgpRate > 0 ? { EGP: liveUsdEgpRate } : {}),
  };
  const fromRate = rates[from] ?? 1;
  const toRate = rates[to] ?? 1;
  return (clean / Math.max(0.0001, fromRate)) * toRate;
}

export function calculateStockPosition(input: StockPositionInput): StockPositionResult {
  const capital = sanitizeNonNeg(input.accountCapital);
  const riskPct = Math.min(100, sanitizeNonNeg(input.riskPct));
  const entry = sanitizeNonNeg(input.entryPrice);
  const stop = sanitizeNonNeg(input.stopLossPrice);
  const target = sanitizeNonNeg(input.targetPrice);
  const feePct = Math.min(10, sanitizeNonNeg(input.feeRoundTripPct)) / 100;
  const halfFee = feePct / 2;

  const riskBudget = capital * (riskPct / 100);
  const rawRiskPerShare = Math.abs(entry - stop);
  const feePerShareEstimate = entry * feePct;
  const riskPerShareWithFees = Math.max(0.0001, rawRiskPerShare + feePerShareEstimate);

  const recommendedShares =
    entry > 0 && rawRiskPerShare > 0
      ? Math.max(0, Math.floor(riskBudget / riskPerShareWithFees))
      : 0;

  const grossPositionCost = recommendedShares * entry;
  const entryFees = grossPositionCost * halfFee;
  const exitFeesAtTarget = recommendedShares * target * halfFee;
  const grossProfitAtTarget = recommendedShares * (target - entry);
  const netProfitAtTarget = grossProfitAtTarget - entryFees - exitFeesAtTarget;
  const exitFeesAtStop = recommendedShares * stop * halfFee;
  const netLossAtStop = recommendedShares * (entry - stop) + entryFees + exitFeesAtStop;
  const rewardToRiskRatio = netLossAtStop > 0 ? netProfitAtTarget / netLossAtStop : 0;
  const breakevenPrice = entry > 0 ? entry * ((1 + halfFee) / Math.max(0.0001, 1 - halfFee)) : 0;
  const capitalAllocationPct = capital > 0 ? (grossPositionCost / capital) * 100 : 0;
  const returnOnCapitalPct = grossPositionCost > 0 ? (netProfitAtTarget / grossPositionCost) * 100 : 0;

  const scenarioDeltas = [-15, -10, -5, 0, 5, 10, 15, 25];
  const scenarios = scenarioDeltas.map((pct) => {
    const px = entry * (1 + pct / 100);
    const exitFee = recommendedShares * px * halfFee;
    const netPnl = recommendedShares * (px - entry) - entryFees - exitFee;
    return {
      label: `${pct > 0 ? '+' : ''}${pct}%`,
      price: Number(px.toFixed(2)),
      changePct: pct,
      netPnl: Number(netPnl.toFixed(2)),
    };
  });

  return {
    riskBudget: Number(riskBudget.toFixed(2)),
    riskPerShare: Number(rawRiskPerShare.toFixed(3)),
    recommendedShares,
    grossPositionCost: Number(grossPositionCost.toFixed(2)),
    capitalAllocationPct: Number(capitalAllocationPct.toFixed(2)),
    entryFees: Number(entryFees.toFixed(2)),
    exitFeesAtTarget: Number(exitFeesAtTarget.toFixed(2)),
    grossProfitAtTarget: Number(grossProfitAtTarget.toFixed(2)),
    netProfitAtTarget: Number(netProfitAtTarget.toFixed(2)),
    netLossAtStop: Number(netLossAtStop.toFixed(2)),
    rewardToRiskRatio: Number(rewardToRiskRatio.toFixed(2)),
    breakevenPrice: Number(breakevenPrice.toFixed(3)),
    returnOnCapitalPct: Number(returnOnCapitalPct.toFixed(2)),
    scenarios,
  };
}

export function calculateStockDca(input: StockDcaInput): StockDcaResult {
  const initial = sanitizeNonNeg(input.initialInvestment);
  const monthly = sanitizeNonNeg(input.monthlyContribution);
  const priceGrowth = Math.max(-0.5, (Number.isFinite(input.annualPriceGrowthPct) ? input.annualPriceGrowthPct : 0) / 100);
  const divYield = sanitizeNonNeg(input.annualDividendYieldPct) / 100;
  const years = Math.max(1, Math.min(40, Math.round(input.years || 1)));

  const monthlyGrowth = Math.pow(1 + priceGrowth, 1 / 12) - 1;
  const monthlyDiv = divYield / 12;

  let value = initial;
  let contributed = initial;
  let cashDividends = 0;
  let totalDividends = 0;

  const schedule: StockDcaPoint[] = [
    {
      year: 0,
      contributed: Number(contributed.toFixed(2)),
      portfolioValue: Number(value.toFixed(2)),
      cumulativeDividends: 0,
    },
  ];

  for (let yr = 1; yr <= years; yr++) {
    for (let m = 0; m < 12; m++) {
      value = value * (1 + monthlyGrowth) + monthly;
      contributed += monthly;
      const divPaid = value * monthlyDiv;
      totalDividends += divPaid;
      if (input.reinvestDividends) {
        value += divPaid;
      } else {
        cashDividends += divPaid;
      }
    }
    const totalVal = input.reinvestDividends ? value : value + cashDividends;
    schedule.push({
      year: yr,
      contributed: Number(contributed.toFixed(2)),
      portfolioValue: Number(totalVal.toFixed(2)),
      cumulativeDividends: Number(totalDividends.toFixed(2)),
    });
  }

  const last = schedule[schedule.length - 1];
  const capitalGain = last.portfolioValue - last.contributed;
  const totalReturnPct = last.contributed > 0 ? (capitalGain / last.contributed) * 100 : 0;

  return {
    totalContributed: last.contributed,
    finalValue: last.portfolioValue,
    totalDividendsEarned: Number(totalDividends.toFixed(2)),
    capitalGain: Number(capitalGain.toFixed(2)),
    totalReturnPct: Number(totalReturnPct.toFixed(2)),
    schedule,
  };
}

export function calculateStockIntrinsicValuation(
  input: StockValuationInput,
): StockValuationResult {
  const price = sanitizeNonNeg(input.currentPrice);
  const eps = Number.isFinite(input.eps) ? input.eps : 0;
  const bvps = Number.isFinite(input.bookValuePerShare) ? input.bookValuePerShare : 0;
  const dps = sanitizeNonNeg(input.annualDividendPerShare);
  const ke = sanitizeNonNeg(input.requiredReturnPct) / 100;
  const g = Math.max(-0.2, (Number.isFinite(input.dividendGrowthPct) ? input.dividendGrowthPct : 0) / 100);

  const grahamNumber =
    eps > 0 && bvps > 0 ? Number(Math.sqrt(22.5 * eps * bvps).toFixed(2)) : null;

  const ddmFairValue =
    dps > 0 && ke > g + 0.005 ? Number(((dps * (1 + g)) / (ke - g)).toFixed(2)) : null;

  const grahamMarginOfSafetyPct =
    grahamNumber && price > 0 ? Number((((grahamNumber - price) / grahamNumber) * 100).toFixed(2)) : null;

  const ddmMarginOfSafetyPct =
    ddmFairValue && price > 0 ? Number((((ddmFairValue - price) / ddmFairValue) * 100).toFixed(2)) : null;

  const impliedPe = eps > 0 && price > 0 ? Number((price / eps).toFixed(2)) : null;
  const impliedPb = bvps > 0 && price > 0 ? Number((price / bvps).toFixed(2)) : null;
  const impliedDivYieldPct = price > 0 ? Number(((dps / price) * 100).toFixed(2)) : 0;

  const anchorFair =
    grahamNumber && ddmFairValue
      ? (grahamNumber + ddmFairValue) / 2
      : grahamNumber ?? ddmFairValue;

  let verdict: StockValuationResult['verdict'] = 'INSUFFICIENT_DATA';
  if (anchorFair && price > 0) {
    const mos = ((anchorFair - price) / anchorFair) * 100;
    if (mos >= 12) verdict = 'UNDERVALUED';
    else if (mos <= -12) verdict = 'OVERVALUED';
    else verdict = 'FAIRLY_VALUED';
  }

  return {
    grahamNumber,
    grahamMarginOfSafetyPct,
    ddmFairValue,
    ddmMarginOfSafetyPct,
    impliedPe,
    impliedPb,
    impliedDivYieldPct,
    verdict,
  };
}

export function convertWeightToGrams(
  quantity: number,
  unit: MetalWeightUnit,
): number {
  const q = sanitizeNonNeg(quantity);
  switch (unit) {
    case 'GRAM':
      return q;
    case 'TROY_OZ':
      return q * TROY_OUNCE_IN_GRAMS;
    case 'KILOGRAM':
      return q * 1000;
    case 'POUND_8G':
      return q * 8;
  }
}

export function calculateMetalValuation(input: MetalValuationInput): MetalValuationResult {
  const spec = METAL_SPECS[input.metalId];
  const grossGrams = convertWeightToGrams(input.quantity, input.weightUnit);
  const pureMetalGrams = grossGrams * spec.purity;
  const pureTroyOz = pureMetalGrams / TROY_OUNCE_IN_GRAMS;

  const spotOzUsd =
    spec.baseMetal === 'GOLD'
      ? sanitizeNonNeg(input.spotGoldUsdPerOz)
      : spec.baseMetal === 'SILVER'
        ? sanitizeNonNeg(input.spotSilverUsdPerOz)
        : spec.baseMetal === 'PLATINUM'
          ? sanitizeNonNeg(input.spotPlatinumUsdPerOz)
          : sanitizeNonNeg(input.spotPalladiumUsdPerOz);

  const fx = Math.max(0.0001, sanitizeNonNeg(input.usdToDisplayRate) || 1);
  const localPremiumFactor = 1 + sanitizeNonNeg(input.localMarketPremiumPct) / 100;
  const spotPerPureGramDisplay = (spotOzUsd / TROY_OUNCE_IN_GRAMS) * fx * localPremiumFactor;
  const rawSpotPerGramDisplay = spotPerPureGramDisplay * spec.purity;
  const rawSpotValueDisplay = grossGrams * rawSpotPerGramDisplay;

  const makingPerGram = sanitizeNonNeg(input.makingChargePerGramDisplay);
  const totalMakingChargesDisplay = grossGrams * makingPerGram;
  const totalPurchaseCostDisplay = rawSpotValueDisplay + totalMakingChargesDisplay;

  const spreadFraction = Math.min(0.4, sanitizeNonNeg(input.dealerSpreadPct) / 100);
  const instantResaleValueDisplay = rawSpotValueDisplay * (1 - spreadFraction);
  const instantSpreadLossDisplay = Math.max(0, totalPurchaseCostDisplay - instantResaleValueDisplay);

  const breakevenPriceGainPct =
    instantResaleValueDisplay > 0
      ? ((totalPurchaseCostDisplay - instantResaleValueDisplay) / instantResaleValueDisplay) * 100
      : 0;

  const goldSilverRatio =
    input.spotSilverUsdPerOz > 0
      ? Number((input.spotGoldUsdPerOz / input.spotSilverUsdPerOz).toFixed(2))
      : 0;

  const gold24SpotPerGramDisplay =
    (sanitizeNonNeg(input.spotGoldUsdPerOz) / TROY_OUNCE_IN_GRAMS) * fx * localPremiumFactor;
  const nisabThresholdDisplay = ZAKAT_NISAB_GOLD_GRAMS * gold24SpotPerGramDisplay;
  const meetsZakatNisab =
    spec.baseMetal === 'GOLD'
      ? pureMetalGrams >= ZAKAT_NISAB_GOLD_GRAMS
      : rawSpotValueDisplay >= nisabThresholdDisplay && nisabThresholdDisplay > 0;
  const estimatedZakatDisplay = meetsZakatNisab ? rawSpotValueDisplay * ZAKAT_RATE : 0;

  return {
    grossGrams: Number(grossGrams.toFixed(3)),
    pureMetalGrams: Number(pureMetalGrams.toFixed(3)),
    pureTroyOz: Number(pureTroyOz.toFixed(4)),
    purityFraction: Number(spec.purity.toFixed(4)),
    rawSpotPerGramDisplay: Number(rawSpotPerGramDisplay.toFixed(2)),
    rawSpotValueDisplay: Number(rawSpotValueDisplay.toFixed(2)),
    totalMakingChargesDisplay: Number(totalMakingChargesDisplay.toFixed(2)),
    totalPurchaseCostDisplay: Number(totalPurchaseCostDisplay.toFixed(2)),
    instantResaleValueDisplay: Number(instantResaleValueDisplay.toFixed(2)),
    instantSpreadLossDisplay: Number(instantSpreadLossDisplay.toFixed(2)),
    breakevenPriceGainPct: Number(breakevenPriceGainPct.toFixed(2)),
    goldSilverRatio,
    zakatNisabPureGoldGrams: ZAKAT_NISAB_GOLD_GRAMS,
    meetsZakatNisab,
    estimatedZakatDisplay: Number(estimatedZakatDisplay.toFixed(2)),
  };
}

export function calculateMetalBudgetAllocation(params: {
  budgetDisplay: number;
  spotGoldUsdPerOz: number;
  spotSilverUsdPerOz: number;
  usdToDisplayRate: number;
  localMarketPremiumPct?: number;
}): MetalBudgetAllocationResult {
  const budget = sanitizeNonNeg(params.budgetDisplay);
  const fx = Math.max(0.0001, sanitizeNonNeg(params.usdToDisplayRate) || 1);
  const prem = 1 + sanitizeNonNeg(params.localMarketPremiumPct ?? 1.2) / 100;

  const g24Gram = Math.max(0.0001, (sanitizeNonNeg(params.spotGoldUsdPerOz) / TROY_OUNCE_IN_GRAMS) * fx * prem);
  const g21Gram = g24Gram * (21 / 24);
  const g18Gram = g24Gram * (18 / 24);
  const goldPound = g21Gram * 8;
  const silver999OzPrice = Math.max(0.0001, sanitizeNonNeg(params.spotSilverUsdPerOz) * fx * prem);
  const silver999Gram = silver999OzPrice / TROY_OUNCE_IN_GRAMS;

  return {
    budgetDisplay: Number(budget.toFixed(2)),
    gold24kGrams: Number((budget / g24Gram).toFixed(2)),
    gold21kGrams: Number((budget / g21Gram).toFixed(2)),
    gold18kGrams: Number((budget / g18Gram).toFixed(2)),
    goldPoundsCount: Number((budget / goldPound).toFixed(2)),
    silver999Grams: Number((budget / silver999Gram).toFixed(2)),
    silver999Oz: Number((budget / silver999OzPrice).toFixed(2)),
    goldSilverRatio:
      params.spotSilverUsdPerOz > 0
        ? Number((params.spotGoldUsdPerOz / params.spotSilverUsdPerOz).toFixed(2))
        : 0,
  };
}
