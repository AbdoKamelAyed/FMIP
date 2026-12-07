import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEconomicProjection,
  calculateLoanAmortization,
  calculateMetalBudgetAllocation,
  calculateMetalValuation,
  calculateStockDca,
  calculateStockIntrinsicValuation,
  calculateStockPosition,
  convertCurrencyAmount,
} from './calculatorEngine';

test('economic projection computes nominal, Fisher real rate, inflation erosion, and FX impact', () => {
  const res = calculateEconomicProjection({
    principal: 100_000,
    monthlyContribution: 0,
    annualNominalRatePct: 27,
    annualInflationPct: 24,
    annualFxDepreciationPct: 5,
    years: 3,
    compounding: 'MONTHLY',
    fxSpotUsdRate: 50,
  });

  assert.equal(res.totalContributed, 100_000);
  assert.ok(res.effectiveAnnualYieldPct > 30); // Monthly compounding of 27% nominal (~30.6%)
  assert.ok(res.fisherRealRatePct > 4 && res.fisherRealRatePct < 7);
  assert.ok(res.nominalFinal > 220_000);
  assert.ok(res.realFinal < res.nominalFinal);
  assert.equal(res.schedule.length, 4); // Year 0..3
  assert.ok(res.projectedFxRate > 57);
});

test('loan amortization returns exact monthly payment and handles zero-interest loans', () => {
  const zeroInterest = calculateLoanAmortization({
    principal: 120_000,
    annualRatePct: 0,
    months: 24,
    annualInflationPct: 20,
  });
  assert.equal(zeroInterest.monthlyPayment, 5000);
  assert.equal(zeroInterest.totalInterest, 0);
  assert.ok(zeroInterest.realPresentValueBurden < 120_000);

  const amortizing = calculateLoanAmortization({
    principal: 500_000,
    annualRatePct: 18,
    months: 36,
    annualInflationPct: 15,
  });
  assert.ok(amortizing.monthlyPayment > 18000 && amortizing.monthlyPayment < 18150);
  assert.ok(amortizing.totalInterest > 140_000);
});

test('currency converter honors live USD/EGP rate across regional currencies', () => {
  const sarToEgp = convertCurrencyAmount(100, 'SAR', 'EGP', 54);
  assert.equal(Number(sarToEgp.toFixed(2)), 1440);
  const same = convertCurrencyAmount(250, 'USD', 'USD', 54);
  assert.equal(same, 250);
});

test('stock position sizing computes share count, fees, R:R ratio, and breakeven', () => {
  const pos = calculateStockPosition({
    accountCapital: 200_000,
    riskPct: 2,
    entryPrice: 100,
    stopLossPrice: 92,
    targetPrice: 124,
    feeRoundTripPct: 0.4,
  });

  // Risk budget = 4,000; risk/share incl. 0.40 fee = 8.40 => 476 shares
  assert.equal(pos.riskBudget, 4000);
  assert.equal(pos.recommendedShares, 476);
  assert.ok(pos.netProfitAtTarget > 11_000);
  assert.ok(pos.rewardToRiskRatio > 2.5);
  assert.ok(pos.breakevenPrice > 100);
  assert.equal(pos.scenarios.length, 8);
});

test('stock DCA and intrinsic valuation calculate compounding and Graham/DDM fair values', () => {
  const dca = calculateStockDca({
    initialInvestment: 50_000,
    monthlyContribution: 2_000,
    annualPriceGrowthPct: 10,
    annualDividendYieldPct: 4,
    reinvestDividends: true,
    years: 5,
  });
  assert.equal(dca.totalContributed, 170_000);
  assert.ok(dca.finalValue > 235_000);
  assert.ok(dca.totalDividendsEarned > 20_000);

  const val = calculateStockIntrinsicValuation({
    currentPrice: 80,
    eps: 12,
    bookValuePerShare: 60,
    annualDividendPerShare: 4,
    requiredReturnPct: 14,
    dividendGrowthPct: 6,
  });
  // Graham = sqrt(22.5 * 12 * 60) = 127.28; DDM = 4 * 1.06 / 0.08 = 53
  assert.equal(val.grahamNumber, 127.28);
  assert.equal(val.ddmFairValue, 53);
  assert.equal(val.verdict, 'FAIRLY_VALUED');
});

test('metal valuation computes 21K karat purity, making charges, breakeven, and Zakat Nisab', () => {
  const gold21 = calculateMetalValuation({
    metalId: 'GOLD_21K',
    quantity: 100,
    weightUnit: 'GRAM',
    spotGoldUsdPerOz: 2700,
    spotSilverUsdPerOz: 30,
    spotPlatinumUsdPerOz: 950,
    spotPalladiumUsdPerOz: 980,
    usdToDisplayRate: 54,
    makingChargePerGramDisplay: 180,
    dealerSpreadPct: 1.5,
    localMarketPremiumPct: 1.2,
  });

  assert.equal(gold21.grossGrams, 100);
  assert.equal(gold21.pureMetalGrams, 87.5);
  assert.equal(gold21.meetsZakatNisab, true); // 87.5g >= 85g Nisab
  assert.equal(gold21.goldSilverRatio, 90);
  assert.equal(gold21.totalMakingChargesDisplay, 18_000);
  assert.ok(gold21.totalPurchaseCostDisplay > gold21.rawSpotValueDisplay);
  assert.ok(gold21.breakevenPriceGainPct > 4);
  assert.ok(gold21.estimatedZakatDisplay > 0);
});

test('metal budget allocation splits capital across karats and silver accurately', () => {
  const alloc = calculateMetalBudgetAllocation({
    budgetDisplay: 100_000,
    spotGoldUsdPerOz: 2700,
    spotSilverUsdPerOz: 30,
    usdToDisplayRate: 54,
    localMarketPremiumPct: 0,
  });

  assert.ok(alloc.gold21kGrams > alloc.gold24kGrams);
  assert.ok(alloc.gold18kGrams > alloc.gold21kGrams);
  assert.ok(alloc.goldPoundsCount > 0);
  assert.equal(alloc.goldSilverRatio, 90);
});
