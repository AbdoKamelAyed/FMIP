import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LEARNING_HUB_MODULES,
  simulateBankingNimLdr,
  simulateBreakEvenCvp,
  simulateDcfValuation,
  simulateMacroRealYield,
  simulateShariahScreening,
} from './learningHubData.ts';

test('LearningHub curriculum covers all 8 requested domains in English and Arabic', () => {
  assert.equal(LEARNING_HUB_MODULES.length, 8);
  const ids = LEARNING_HUB_MODULES.map((m) => m.id);
  assert.deepEqual(ids, [
    'platform',
    'markets',
    'economic',
    'managerial_accounting',
    'valuation',
    'fundamental',
    'technical',
    'banking_exchange',
  ]);

  for (const mod of LEARNING_HUB_MODULES) {
    assert.ok(mod.titleEn.length > 5 && mod.titleAr.length > 5);
    assert.ok(mod.concepts.length >= 2);
    assert.ok(mod.quiz.length >= 2);
    for (const q of mod.quiz) {
      assert.equal(q.optionsEn.length, 4);
      assert.equal(q.optionsAr.length, 4);
      assert.ok(q.correctIndex >= 0 && q.correctIndex < 4);
    }
  }
});

test('simulateBreakEvenCvp calculates contribution margin, break-even units, target profit & DOL', () => {
  const res = simulateBreakEvenCvp({
    fixedCosts: 1_200_000,
    sellingPricePerUnit: 500,
    variableCostPerUnit: 300,
    targetProfit: 400_000,
    actualUnitsSold: 8_000,
  });

  assert.equal(res.unitContributionMargin, 200);
  assert.equal(res.contributionMarginRatioPct, 40);
  assert.equal(res.breakEvenUnits, 6000);
  assert.equal(res.breakEvenRevenue, 3_000_000);
  assert.equal(res.unitsForTargetProfit, 8000);
  assert.equal(res.operatingProfitAtActual, 400_000);
  assert.equal(res.marginOfSafetyPct, 25);
  assert.equal(res.degreeOfOperatingLeverage, 4);
});

test('simulateDcfValuation discounts 5Y FCF and terminal value properly', () => {
  const res = simulateDcfValuation({
    baseFcf: 100,
    fcfGrowthPct: 10,
    waccPct: 14,
    terminalGrowthPct: 4,
    netDebt: 200,
    sharesOutstanding: 100,
    currentSharePrice: 10,
  });

  assert.ok(res.pvExplicitFcf > 400);
  assert.ok(res.pvTerminalValue > 700);
  assert.equal(Number((res.enterpriseValue - 200).toFixed(2)), res.equityValue);
  assert.equal(Number((res.equityValue / 100).toFixed(2)), res.intrinsicValuePerShare);
  assert.ok(res.upsidePct > 0);
});

test('simulateBankingNimLdr computes NIM, LDR, Basel CAR & FX desk spread profit', () => {
  const res = simulateBankingNimLdr({
    earningAssets: 1000,
    interestYieldPct: 20,
    totalDeposits: 800,
    costOfFundsPct: 12.5,
    totalLoans: 600,
    tier1Equity: 140,
    riskWeightedAssets: 700,
    fxBidRate: 53.85,
    fxAskRate: 54.05,
    fxTurnoverUsd: 1_000_000,
  });

  // Interest income = 200, expense = 100 => NII = 100, NIM = 10%
  assert.equal(res.netInterestIncome, 100);
  assert.equal(res.netInterestMarginPct, 10);
  assert.equal(res.loanToDepositRatioPct, 75);
  assert.equal(res.baselCarPct, 20);
  assert.equal(res.baselCompliant, true);
  assert.equal(res.fxDeskGrossProfitEgp, 200_000);
});

test('simulateMacroRealYield computes exact Fisher real rate and UIP forward FX', () => {
  const res = simulateMacroRealYield({
    nominalPolicyRatePct: 24,
    inflationRatePct: 20,
    spotUsdEgp: 54,
    foreignRatePct: 4.5,
  });

  assert.equal(res.fisherRealRatePct, 3.33);
  assert.equal(res.isRestrictivePolicy, true);
  assert.equal(res.carrySpreadPct, 19.5);
  assert.ok(res.implied1yForwardUsdEgp > 60);
});

test('simulateShariahScreening enforces AAOIFI <30% debt/cash and <=5% impure revenue', () => {
  const pass = simulateShariahScreening({
    marketCap: 1000,
    interestBearingDebt: 200,
    interestBearingCash: 150,
    nonCompliantRevenuePct: 2.5,
  });
  assert.equal(pass.isAaoifiCompliant, true);

  const fail = simulateShariahScreening({
    marketCap: 1000,
    interestBearingDebt: 350,
    interestBearingCash: 100,
    nonCompliantRevenuePct: 1.0,
  });
  assert.equal(fail.isAaoifiCompliant, false);
});
