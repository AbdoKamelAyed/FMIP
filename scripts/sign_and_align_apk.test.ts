import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();
const APK_PATH = path.join(ROOT, 'releases', 'FMIP-2.6.0-android.apk');
const SCRIPT_PATH = path.join(ROOT, 'scripts', 'sign_and_align_apk.py');

test('FMIP Android APK exists, is 4-byte aligned, and passes v1+v2 signature verification', () => {
  assert.equal(fs.existsSync(APK_PATH), true, 'releases/FMIP-2.6.0-android.apk should exist');
  assert.equal(fs.existsSync(SCRIPT_PATH), true, 'scripts/sign_and_align_apk.py should exist');

  const out = execFileSync(
    'python3',
    [SCRIPT_PATH, '--verify-only', '--apk', APK_PATH, '--key-dir', path.join(ROOT, '.android')],
    { encoding: 'utf-8' },
  );

  assert.match(out, /'valid': True/);
  assert.match(out, /'v1Verified': True/);
  assert.match(out, /'v2Verified': True/);
  assert.match(out, /'aligned': True/);
});

test('FMIP Android APK embeds updated versionCode (>= 20601) and fullscreen online config', () => {
  const pyCheck = `
import zipfile, struct, json
z = zipfile.ZipFile(${JSON.stringify(APK_PATH)})
cfg = json.loads(z.read("assets/capacitor.config.json").decode("utf-8"))
assert cfg["appId"] == "com.fmip.terminal"
assert cfg["plugins"]["SplashScreen"]["splashFullScreen"] is True
assert cfg["plugins"]["SplashScreen"]["splashImmersive"] is True
assert cfg["server"]["url"].startswith("https://")
am = z.read("AndroidManifest.xml")
vc = struct.unpack_from("<I", am, 3464)[0]
dbg = struct.unpack_from("<I", am, 4060)[0]
assert vc >= 20601, f"Unexpected versionCode {vc}"
assert dbg == 0, f"Expected release APK (debuggable=0), got {dbg}"
idx_html = z.read("assets/public/index.html").decode("utf-8")
assert "/icon.svg?v=2.6.0" in idx_html
print(f"OK vc={vc} debuggable={dbg}")
`;
  const out = execFileSync('python3', ['-c', pyCheck], { encoding: 'utf-8' });
  assert.match(out, /OK vc=20601/);
});
