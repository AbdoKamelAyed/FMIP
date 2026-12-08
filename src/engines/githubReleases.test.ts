import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import {
  buildTarGzBuffer,
  classifyReleaseAsset,
  formatFileSizeBytes,
  isSafeGithubReleaseUrl,
  normalizeGithubReleases,
  parseGithubRepoSlug,
} from './githubReleases';

test('parseGithubRepoSlug accepts owner/repo and full github URLs, rejects unsafe paths', () => {
  assert.equal(parseGithubRepoSlug('abdokamel/FMIP-Terminal'), 'abdokamel/FMIP-Terminal');
  assert.equal(
    parseGithubRepoSlug('https://github.com/abdokamel/FMIP-Terminal.git'),
    'abdokamel/FMIP-Terminal',
  );
  assert.equal(parseGithubRepoSlug('https://github.com/my_org/my.repo/'), 'my_org/my.repo');
  assert.equal(parseGithubRepoSlug(''), null);
  assert.equal(parseGithubRepoSlug('only-one-part'), null);
  assert.equal(parseGithubRepoSlug('https://evil.example.com/a/b'), null);
  assert.equal(parseGithubRepoSlug('../etc/passwd'), null);
  assert.equal(parseGithubRepoSlug('owner/repo/extra'), null);
});

test('classifyReleaseAsset detects Windows .exe installer, portable .exe, Android .apk, macOS, and Linux assets', () => {
  assert.equal(classifyReleaseAsset('FMIP-Setup-2.6.0.exe'), 'WINDOWS_EXE_INSTALLER');
  assert.equal(classifyReleaseAsset('FMIP-Portable-2.6.0.exe'), 'WINDOWS_EXE_PORTABLE');
  assert.equal(classifyReleaseAsset('FMIP-v2.6.0-android.apk'), 'ANDROID_APK');
  assert.equal(classifyReleaseAsset('FMIP-2.6.0.dmg'), 'MAC_DMG');
  assert.equal(classifyReleaseAsset('FMIP-2.6.0.AppImage'), 'LINUX_APPIMAGE');
  assert.equal(classifyReleaseAsset('SHA256SUMS.txt'), 'CHECKSUMS');
  assert.equal(classifyReleaseAsset('notes.txt'), 'OTHER');
});

test('isSafeGithubReleaseUrl strictly permits GitHub HTTPS URLs only', () => {
  assert.equal(
    isSafeGithubReleaseUrl('https://github.com/org/repo/releases/download/v2.6.0/FMIP.apk'),
    true,
  );
  assert.equal(
    isSafeGithubReleaseUrl('https://objects.githubusercontent.com/github-production-release-asset-123/file.exe'),
    true,
  );
  assert.equal(isSafeGithubReleaseUrl('http://github.com/org/repo/file.exe'), false);
  assert.equal(isSafeGithubReleaseUrl('javascript:alert(1)'), false);
  assert.equal(isSafeGithubReleaseUrl('https://evil.com/malware.exe'), false);
});

test('normalizeGithubReleases skips drafts and groups featured .exe and .apk downloads', () => {
  const normalized = normalizeGithubReleases([
    {
      id: 1,
      tag_name: 'v2.6.0-draft',
      draft: true,
      assets: [],
    },
    {
      id: 2,
      tag_name: 'v2.6.0',
      name: 'FMIP v2.6.0 Desktop & Android Release',
      published_at: '2026-12-08T01:00:00Z',
      html_url: 'https://github.com/acme/fmip/releases/tag/v2.6.0',
      assets: [
        {
          id: 101,
          name: 'FMIP-Setup-2.6.0.exe',
          browser_download_url: 'https://github.com/acme/fmip/releases/download/v2.6.0/FMIP-Setup-2.6.0.exe',
          size: 89_500_000,
          download_count: 12,
        },
        {
          id: 102,
          name: 'FMIP-Portable-2.6.0.exe',
          browser_download_url: 'https://github.com/acme/fmip/releases/download/v2.6.0/FMIP-Portable-2.6.0.exe',
          size: 86_100_000,
          download_count: 4,
        },
        {
          id: 103,
          name: 'FMIP-v2.6.0-android.apk',
          browser_download_url: 'https://github.com/acme/fmip/releases/download/v2.6.0/FMIP-v2.6.0-android.apk',
          size: 18_400_000,
          download_count: 25,
        },
        {
          id: 104,
          name: 'bad-host.exe',
          browser_download_url: 'https://notgithub.example/bad.exe',
          size: 1234,
        },
      ],
    },
  ]);

  assert.equal(normalized.length, 1);
  const rel = normalized[0];
  assert.equal(rel.tagName, 'v2.6.0');
  assert.equal(rel.assets.length, 3);
  assert.equal(rel.featured.exeInstaller?.name, 'FMIP-Setup-2.6.0.exe');
  assert.equal(rel.featured.exePortable?.name, 'FMIP-Portable-2.6.0.exe');
  assert.equal(rel.featured.apk?.name, 'FMIP-v2.6.0-android.apk');
  assert.equal(formatFileSizeBytes(18_400_000), '17.5 MB');
});

test('buildTarGzBuffer creates a valid gzipped POSIX ustar archive with checksum and header fields', () => {
  const gz = buildTarGzBuffer([
    { path: 'hello.txt', content: Buffer.from('FMIP v2.6.0 Release Kit\n', 'utf8'), mode: 0o644 },
  ]);
  const tar = zlib.gunzipSync(gz);
  assert.ok(tar.length >= 2048);
  assert.equal(tar.length % 512, 0);
  assert.equal(tar.subarray(0, 9).toString('utf8'), 'hello.txt');
  assert.equal(tar.subarray(257, 262).toString('ascii'), 'ustar');
  assert.equal(tar.subarray(512, 536).toString('utf8'), 'FMIP v2.6.0 Release Kit\n');
});
