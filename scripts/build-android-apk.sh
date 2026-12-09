#!/usr/bin/env bash
set -euo pipefail

echo "=================================================="
echo "FMIP v2.6.0 — Desktop (Electron) & Android APK Build"
echo "=================================================="

echo "[1/3] Building production web bundle (dist/)..."
npm run build

echo "[2/3] Verifying Electron, Capacitor & GitHub Release configurations..."
if [[ ! -f "capacitor.config.ts" || ! -f "twa-manifest.json" || ! -f "electron/main.cjs" ]]; then
  echo "Error: Missing Electron or Android release config files."
  exit 1
fi

echo "[3/3] Packaging commands:"
echo "  -> Automated GitHub Release (.exe + .apk):"
echo "       git tag v2.6.0 && git push origin v2.6.0"
echo "       (Runs .github/workflows/release-binaries.yml on GitHub Actions)"
echo "  -> Local Android Capacitor APK (requires JDK 21 + Android SDK):"
echo "       npm install --no-save @capacitor/core @capacitor/cli @capacitor/android"
echo "       npx cap add android && npx cap sync android && (cd android && ./gradlew assembleDebug)"
echo "  -> Re-pack, 4-byte align & v1+v2 sign existing APK with updated dist/:"
echo "       python3 scripts/sign_and_align_apk.py --version-code 20601"
echo "  -> Local Desktop Electron .exe (requires electron + electron-builder on Windows):"
echo "       npm install --no-save electron electron-builder"
echo "       npx electron-builder --win nsis portable --config electron/electron-builder.json"
