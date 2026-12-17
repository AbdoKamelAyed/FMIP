import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEgxCrossRates,
  computeGoldKaratsFromSpot,
  parseCbePolicyRatesFromHtml,
  reconcileLiveSpotGoldUsd,
  reconcileLiveUsdEgp,
  TROY_OZ_GRAMS,
} from './goldPricing.ts';

test('computeGoldKaratsFromSpot derives exact 24K primary price and proportional karats', () => {
  const res = computeGoldKaratsFromSpot({
    spotGoldUsdPerOz: 3793.91,
    usdEgpRate: 53.96,
    spotSilverUsdPerOz: 44.2,
  });

  const expected24Usd = 3793.91 / TROY_OZ_GRAMS;
  assert.ok(Math.abs(res.gold24kUsdPerGram - expected24Usd) < 0.001);
  assert.ok(Math.abs(res.gold24kEgpPerGram - expected24Usd * 53.96) < 0.05);
  assert.ok(Math.abs(res.gold21kEgpPerGram - res.gold24kEgpPerGram * (21 / 24)) < 0.05);
  assert.ok(Math.abs(res.gold18kEgpPerGram - res.gold24kEgpPerGram * (18 / 24)) < 0.05);
  assert.ok(Math.abs(res.goldPound21k8gEgp - res.gold21kEgpPerGram * 8) < 0.5);
  assert.ok(res.gold24kEgpPerGram > res.gold21kEgpPerGram);
  assert.ok(res.gold21kEgpPerGram > res.gold18kEgpPerGram);
});

test('reconcileLiveSpotGoldUsd blends close spot feeds and rejects bogus/null quotes', () => {
  const blended = reconcileLiveSpotGoldUsd({
    tvSpotGold: 3794.0,
    oandaSpotGold: 3793.0,
    yahooFuturesGold: 3810.7,
  });
  assert.equal(blended, 3793.5);

  const yfFallback = reconcileLiveSpotGoldUsd({
    tvSpotGold: 0,
    oandaSpotGold: null,
    yahooFuturesGold: 3810.7,
  });
  assert.equal(yfFallback, 3810.7);
});

test('reconcileLiveUsdEgp keeps 4-decimal FX precision and reconciles feeds consistently', () => {
  const synced = reconcileLiveUsdEgp({
    tvUsdEgp: 53.96,
    yahooUsdEgp: 53.96,
    erApiUsdEgp: 54.0723,
  });
  assert.equal(synced, 53.96);

  const fallbackEr = reconcileLiveUsdEgp({
    tvUsdEgp: null,
    yahooUsdEgp: null,
    erApiUsdEgp: 54.072342,
  });
  assert.equal(fallbackEr, 54.0723);
});

test('parseCbePolicyRatesFromHtml extracts live Deposit/Lending/Interbank corridor and MPC dates', () => {
  const sampleHtml = `
    <table>
      <tr><td>Interest Rate</td><td>20.00</td><td>21.00</td><td>percent</td></tr>
      <tr><td>Overnight Lending Rate</td><td>21.00</td><td>22.00</td><td>percent</td></tr>
      <tr><td>Interbank Rate</td><td>20.43</td><td>20.51</td><td>percent</td></tr>
    </table>
    <table>
      <tr><td>2026-10-29</td><td>04:00 PM</td><td>Interest Rate Decision</td><td>20%</td><td>21%</td><td>20%</td><td>20.5%</td></tr>
      <tr><td>2026-12-17</td><td>04:00 PM</td><td>Interest Rate Decision</td><td>20%</td><td>19.5%</td><td>19%</td></tr>
    </table>
  `;

  const parsed = parseCbePolicyRatesFromHtml(sampleHtml);
  assert.ok(parsed);
  assert.equal(parsed.depositRatePct, 20.0);
  assert.equal(parsed.lendingRatePct, 21.0);
  assert.equal(parsed.interbankRatePct, 20.43);
  assert.equal(parsed.spreadPct, 1.0);
  assert.equal(parsed.previousDepositRatePct, 21.0);
  assert.equal(parsed.decisionDate, '2026-10-29');
  assert.equal(parsed.nextMeetingDate, '2026-12-17');
});

test('computeEgxCrossRates computes synchronized EGP crosses across USD, EUR, GBP, SAR, AED', () => {
  const crosses = computeEgxCrossRates({
    usdEgp: 54.09,
    eurEgp: 62.12,
    gbpEgp: 72.18,
    sarUsd: 3.75,
    aedUsd: 3.6725,
  });

  assert.equal(crosses.usdEgp, 54.09);
  assert.equal(crosses.eurEgp, 62.12);
  assert.equal(crosses.gbpEgp, 72.18);
  assert.equal(crosses.sarEgp, Number((54.09 / 3.75).toFixed(4)));
  assert.equal(crosses.aedEgp, Number((54.09 / 3.6725).toFixed(4)));
});
