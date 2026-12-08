import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  classifyLocalPackage,
  getReleaseMimeType,
  isSafeReleaseFilename,
  parseSha256SumsText,
  scanLocalReleasesDirectory,
} from './localReleases.ts';

test('isSafeReleaseFilename accepts valid binary filenames and rejects traversal', () => {
  assert.equal(isSafeReleaseFilename('FMIP-Portable-2.6.0.exe'), true);
  assert.equal(isSafeReleaseFilename('FMIP-2.6.0-android.apk'), true);
  assert.equal(isSafeReleaseFilename('SHA256SUMS.txt'), true);
  assert.equal(isSafeReleaseFilename('../package.json'), false);
  assert.equal(isSafeReleaseFilename('foo/bar.exe'), false);
  assert.equal(isSafeReleaseFilename('..'), false);
  assert.equal(isSafeReleaseFilename(''), false);
});

test('classifyLocalPackage and getReleaseMimeType identify .exe, .apk, .zip, and checksums cleanly', () => {
  assert.equal(classifyLocalPackage('FMIP-Portable-2.6.0.exe').kind, 'WINDOWS_EXE_PORTABLE');
  assert.equal(classifyLocalPackage('FMIP-Setup-2.6.0.exe').kind, 'WINDOWS_EXE_INSTALLER');
  assert.equal(classifyLocalPackage('FMIP-2.6.0-android.apk').kind, 'ANDROID_APK');
  assert.equal(classifyLocalPackage('FMIP-2.6.0-win-x64.zip').kind, 'WINDOWS_ZIP');
  assert.equal(classifyLocalPackage('SHA256SUMS.txt').kind, 'CHECKSUMS');

  assert.equal(getReleaseMimeType('app.apk'), 'application/vnd.android.package-archive');
  assert.equal(getReleaseMimeType('app.exe'), 'application/vnd.microsoft.portable-executable');
  assert.equal(getReleaseMimeType('bundle.zip'), 'application/zip');
});

test('parseSha256SumsText extracts SHA-256 digests cleanly', () => {
  const hashA = 'a'.repeat(64);
  const hashB = 'b'.repeat(64);
  const parsed = parseSha256SumsText(`${hashA}  FMIP-Portable-2.6.0.exe\n${hashB} *FMIP-2.6.0-android.apk\n`);
  assert.equal(parsed['FMIP-Portable-2.6.0.exe'], hashA);
  assert.equal(parsed['FMIP-2.6.0-android.apk'], hashB);
});

test('scanLocalReleasesDirectory enumerates real packages and matches checksums', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fmip-rel-'));
  try {
    fs.writeFileSync(path.join(tmpDir, 'FMIP-Portable-2.6.0.exe'), Buffer.from('MZfakepeheader'));
    fs.writeFileSync(path.join(tmpDir, 'FMIP-2.6.0-android.apk'), Buffer.from('PKfakeapk'));
    fs.writeFileSync(path.join(tmpDir, 'FMIP-2.6.0-win-x64.zip'), Buffer.from('PKfakezip'));
    fs.writeFileSync(
      path.join(tmpDir, 'SHA256SUMS.txt'),
      `${'c'.repeat(64)}  FMIP-Portable-2.6.0.exe\n`,
    );

    const manifest = scanLocalReleasesDirectory(tmpDir, '2.6.0');
    assert.equal(manifest.count, 4);
    assert.equal(manifest.featured.exePortable?.fileName, 'FMIP-Portable-2.6.0.exe');
    assert.equal(manifest.featured.exePortable?.sha256, 'c'.repeat(64));
    assert.equal(manifest.featured.apk?.downloadUrl, '/api/releases/download/FMIP-2.6.0-android.apk');
    assert.equal(manifest.featured.winZip?.fileName, 'FMIP-2.6.0-win-x64.zip');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
