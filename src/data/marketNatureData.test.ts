import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GLOBAL_MARKET_COMPARISON_MATRIX,
  MARKET_NATURE_PROFILES,
} from './marketNatureData.ts';
import type { MarketRegion } from '../shared/types.ts';

const ALL_REGIONS: MarketRegion[] = ['EGX', 'US', 'SA', 'UAE', 'CN', 'HK', 'JP', 'IN', 'UK'];

test('MARKET_NATURE_PROFILES defines rich bilingual mechanics for all 9 markets including NASDAQ, HK, JP, UK', () => {
  assert.equal(Object.keys(MARKET_NATURE_PROFILES).length, ALL_REGIONS.length);
  for (const r of ALL_REGIONS) {
    const p = MARKET_NATURE_PROFILES[r];
    assert.ok(p, `Missing nature profile for ${r}`);
    assert.ok(p.settlementCycle.length > 0);
    assert.ok(p.priceLimitRuleEn.length > 0);
    assert.ok(p.priceLimitRuleAr.length > 0);
    assert.ok(p.sessionMechanicsEn.length > 0);
    assert.ok(p.fxAndMacroEn.length > 0);
    assert.ok(p.exchangesDetail.length >= 1);
  }

  assert.ok(MARKET_NATURE_PROFILES.US.exchangesDetail.some((e) => e.code === 'NASDAQ'));
  assert.ok(MARKET_NATURE_PROFILES.HK.exchangesDetail.some((e) => e.code === 'HKEX'));
  assert.ok(MARKET_NATURE_PROFILES.JP.exchangesDetail.some((e) => e.code === 'TSE'));
  assert.ok(MARKET_NATURE_PROFILES.JP.exchangesDetail.some((e) => e.code === 'NAG'));
  assert.ok(MARKET_NATURE_PROFILES.UK.exchangesDetail.some((e) => e.code === 'LSE'));
});

test('GLOBAL_MARKET_COMPARISON_MATRIX covers all 9 markets in matching order', () => {
  assert.deepEqual(
    GLOBAL_MARKET_COMPARISON_MATRIX.map((r) => r.region),
    ALL_REGIONS,
  );
  for (const row of GLOBAL_MARKET_COMPARISON_MATRIX) {
    assert.ok(row.settlement && row.priceBand && row.fxRegime && row.lotSize);
  }
});
