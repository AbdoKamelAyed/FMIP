import test from 'node:test';
import assert from 'node:assert/strict';
import { REGIONAL_VERIFIED_SOURCES } from './newsSourcesData.ts';
import { VERSION_RELEASES } from './versionTimelineData.ts';
import { categorizeNewsSource } from '../engines/newsParser.ts';

test('REGIONAL_VERIFIED_SOURCES defines rich regulatory, local, and global sources for all 9 markets', () => {
  const regions = ['US', 'EGX', 'SA', 'UAE', 'CN', 'HK', 'JP', 'IN', 'UK'] as const;

  for (const reg of regions) {
    const list = REGIONAL_VERIFIED_SOURCES[reg];
    assert.ok(list, `Missing sources for region ${reg}`);
    assert.ok(list.length >= 12, `Region ${reg} should have extensive verified sources`);

    // Must have at least 1 government/regulator, 1 local wire, and 1 global feed
    const hasGov = list.some((s) => s.category === 'government');
    const hasLocal = list.some((s) => s.category === 'local');
    const hasGlobal = list.some((s) => s.category === 'global');

    assert.ok(hasGov, `Region ${reg} must have official government or regulatory feeds`);
    assert.ok(hasLocal, `Region ${reg} must have domestic local news feeds`);
    assert.ok(hasGlobal, `Region ${reg} must have global financial media feeds`);

    // Check all entries have valid trust scores
    for (const s of list) {
      assert.ok(s.id && s.name && s.domain, `Source ${s.id} in ${reg} is missing basic fields`);
      assert.ok(s.trustScore >= 90, `Source ${s.name} trust score must be >= 90`);
    }
  }

  // Check specific flagship regulators
  const usSources = REGIONAL_VERIFIED_SOURCES.US.map((s) => s.id);
  assert.ok(usSources.includes('us-sec'), 'US must include SEC regulatory feed');
  assert.ok(usSources.includes('us-fed'), 'US must include Federal Reserve feed');

  const egxSources = REGIONAL_VERIFIED_SOURCES.EGX.map((s) => s.id);
  assert.ok(egxSources.includes('eg-cbe'), 'EGX must include Central Bank of Egypt feed');
  assert.ok(egxSources.includes('eg-fra'), 'EGX must include FRA regulatory feed');
});

test('VERSION_RELEASES defines complete chronological history up to latest v2.6.0 with bilingual summaries', () => {
  assert.ok(VERSION_RELEASES.length >= 6, 'Should define at least 6 major version milestones');
  const latest = VERSION_RELEASES[0];
  assert.equal(latest.version, 'v2.6.0');
  assert.equal(latest.isLatest, true);
  assert.ok(latest.summaryEn.includes('10-currency'));
  assert.ok(latest.summaryAr.includes('10 عملات'));
  assert.ok(latest.highlightsEn.length >= 5);
  assert.ok(latest.highlightsAr.length >= 5);
});

test('categorizeNewsSource accurately categorizes government, global, and local domains', () => {
  assert.equal(categorizeNewsSource('sec.gov'), 'government');
  assert.equal(categorizeNewsSource('federalreserve.gov'), 'government');
  assert.equal(categorizeNewsSource('cbe.org.eg'), 'government');
  assert.equal(categorizeNewsSource('cma.org.sa'), 'government');
  assert.equal(categorizeNewsSource('bloomberg.com'), 'global');
  assert.equal(categorizeNewsSource('reuters.com'), 'global');
  assert.equal(categorizeNewsSource('cnbc.com'), 'global');
  assert.equal(categorizeNewsSource('alborsaanews.com'), 'local');
  assert.equal(categorizeNewsSource('dailynewsegypt.com'), 'local');
  assert.equal(categorizeNewsSource('marketwatch.com'), 'local');
});
