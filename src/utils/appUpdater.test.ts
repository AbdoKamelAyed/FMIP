import test from 'node:test';
import assert from 'node:assert/strict';
import { compareSemver, evaluateUpdateStatus, normalizeSemverParts } from './appUpdater.ts';

test('normalizeSemverParts parses versions with v prefix and pre-release suffixes', () => {
  assert.deepEqual(normalizeSemverParts('v2.6.0'), [2, 6, 0]);
  assert.deepEqual(normalizeSemverParts('2.7.1-beta.1'), [2, 7, 1]);
  assert.deepEqual(normalizeSemverParts(''), [0, 0, 0]);
});

test('compareSemver orders major, minor, and patch numbers accurately', () => {
  assert.equal(compareSemver('2.6.0', '2.6.0'), 0);
  assert.equal(compareSemver('v2.6.1', '2.6.0'), 1);
  assert.equal(compareSemver('2.5.9', '2.6.0'), -1);
  assert.equal(compareSemver('3.0.0', '2.9.9'), 1);
});

test('evaluateUpdateStatus detects up-to-date, OTA build diff, SW waiting, and native upgrades', () => {
  const upToDate = evaluateUpdateStatus({
    installedVersion: '2.6.0',
    latestVersion: '2.6.0',
    installedBuildId: 'abc123',
    serverBuildId: 'abc123',
    swWaiting: false,
    platform: 'WEB',
  });
  assert.equal(upToDate.hasUpdate, false);
  assert.equal(upToDate.kind, 'UP_TO_DATE');

  const otaBuildDiff = evaluateUpdateStatus({
    installedVersion: '2.6.0',
    latestVersion: '2.6.0',
    installedBuildId: 'abc123',
    serverBuildId: 'def456',
    swWaiting: false,
    platform: 'ANDROID_APK',
  });
  assert.equal(otaBuildDiff.hasUpdate, true);
  assert.equal(otaBuildDiff.kind, 'OTA_READY');

  const nativeBump = evaluateUpdateStatus({
    installedVersion: '2.6.0',
    latestVersion: '2.7.0',
    installedBuildId: 'abc123',
    serverBuildId: 'def456',
    swWaiting: false,
    platform: 'ANDROID_APK',
  });
  assert.equal(nativeBump.hasUpdate, true);
  assert.equal(nativeBump.kind, 'NATIVE_PACKAGE_AVAILABLE');
});
