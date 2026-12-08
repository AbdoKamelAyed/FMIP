#!/usr/bin/env bash
set -euo pipefail

echo "=================================================="
echo "FMIP v2.6.0 — Desktop (Electron) & Android APK Build"
echo "=================================================="

echo "[1/3] Building production web bundle (dist/)..."
npm run build

echo "[2/3] Verifying Capacitor & TWA configurations..."
if [[ ! -f "capacitor.config.ts" || ! -f "twa-manifest.json" || ! -f "electron/main.cjs" ]]; then
  echo "Error: Missing Electron or Android release config files."
  exit 1
fi

echo "[3/3] Ready for packaging targets:"
echo "  -> Android Capacitor APK (requires Android SDK + @capacitor/android):"
echo "       npx cap add android && npx cap sync android && (cd android && ./gradlew assembleRelease)"
echo "  -> Android TWA APK (requires @bubblewrap/cli + JDK 17):"
echo "       npx @bubblewrap/cli build --manifest=twa-manifest.json"
echo "  -> Desktop Electron App (requires electron & electron-builder):"
echo "       npx electron electron/main.cjs"
echo "       npx electron-builder --config electron/electron-builder.json"
