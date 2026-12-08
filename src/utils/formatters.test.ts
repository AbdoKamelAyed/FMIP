import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertBetweenCurrencies,
  formatCompactNumber,
  formatRegionalCompact,
  formatRegionalPrice,
  FX_PER_USD,
} from './formatters.ts';
import { convertCurrency, DISPLAY_CURRENCY_CODES, normalizeDisplayCurrency } from './currencyConverter.ts';

test('All 10 display currencies convert accurately and invert symmetrically', () => {
  assert.equal(DISPLAY_CURRENCY_CODES.length, 10);
  const usdEgp = 54.0;
  const amountUsd = 100;
  for (const cur of DISPLAY_CURRENCY_CODES) {
    const inTarget = convertBetweenCurrencies(amountUsd, 'USD', cur, usdEgp);
    const backToUsd = convertBetweenCurrencies(inTarget, cur, 'USD', usdEgp);
    assert.ok(Math.abs(backToUsd - amountUsd) < 1e-6, `Roundtrip failed for ${cur}`);
  }
});

test('convertCurrency fixes GBP and EUR conversion consistently with FX_PER_USD', () => {
  const gbpRes = convertCurrency(100, 'USD', 'GBP');
  assert.ok(Math.abs(gbpRes.converted - 100 * FX_PER_USD.GBP) < 0.05);
  const eurRes = convertCurrency(100, 'USD', 'EUR');
  assert.ok(Math.abs(eurRes.converted - 100 * FX_PER_USD.EUR) < 0.05);
  const sarToEgp = convertCurrency(100, 'SAR', 'EGP', { usdEgp: 54 });
  assert.ok(Math.abs(sarToEgp.converted - (100 / 3.75) * 54) < 0.1);
});

test('formatRegionalPrice and formatRegionalCompact emit target currency label cleanly without duplicates', () => {
  const formatted = formatRegionalPrice(200, 'USD', 'SAR', 54);
  assert.ok(formatted.endsWith(' SAR'), `Expected SAR suffix, got ${formatted}`);
  assert.ok(!formatted.includes('SAR SAR'));

  const compact = formatRegionalCompact(1_000_000, 'USD', 'AED', 54);
  assert.ok(compact.endsWith(' AED'));
  assert.ok(formatCompactNumber(1_500_000).includes('1.50M'));
  assert.equal(normalizeDisplayCurrency('sar'), 'SAR');
  assert.equal(normalizeDisplayCurrency('INVALID', 'USD'), 'USD');
});
