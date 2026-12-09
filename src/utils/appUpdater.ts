import { pushAppNotificationAndDispatch } from './notificationService.ts';

export const APP_CURRENT_VERSION = '2.6.0';
export const INSTALLED_BUILD_STORAGE_KEY = 'fmip_installed_build_id_v1';
export const LAST_CHECKED_UPDATE_KEY = 'fmip_last_update_check_v1';

export type AppRuntimePlatform = 'ANDROID_APK' | 'ELECTRON' | 'PWA_STANDALONE' | 'WEB';

export interface AppVersionManifest {
  version: string;
  buildId: string;
  releasedAt: string;
  channel: 'production' | 'preview';
  otaWebUpdateAvailable: boolean;
  releaseNotesEn: string;
  releaseNotesAr: string;
  highlightsEn: string[];
  highlightsAr: string[];
  packages: {
    apk: {
      fileName: string;
      downloadUrl: string;
      sizeLabel: string;
      sha256: string;
    } | null;
    exePortable: {
      fileName: string;
      downloadUrl: string;
      sizeLabel: string;
      sha256: string;
    } | null;
    exeInstaller: {
      fileName: string;
      downloadUrl: string;
      sizeLabel: string;
      sha256: string;
    } | null;
  };
  githubLatestTag?: string | null;
  githubReleaseUrl?: string | null;
}

export type UpdateCheckKind =
  | 'UP_TO_DATE'
  | 'OTA_READY'
  | 'NATIVE_PACKAGE_AVAILABLE';

export interface UpdateEvaluationResult {
  kind: UpdateCheckKind;
  hasUpdate: boolean;
  hasVersionBump: boolean;
  hasBuildDiff: boolean;
  hasSwWaiting: boolean;
  installedVersion: string;
  latestVersion: string;
  platform: AppRuntimePlatform;
}

export function normalizeSemverParts(raw: string | null | undefined): [number, number, number] {
  if (!raw) return [0, 0, 0];
  const cleaned = String(raw).trim().replace(/^v/i, '').split('-')[0].split('+')[0];
  const parts = cleaned.split('.').map((p) => {
    const n = Number.parseInt(p, 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  });
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

export function compareSemver(a: string, b: string): -1 | 0 | 1 {
  const pa = normalizeSemverParts(a);
  const pb = normalizeSemverParts(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] > pb[i]) return 1;
    if (pa[i] < pb[i]) return -1;
  }
  return 0;
}

export function detectRuntimePlatform(): AppRuntimePlatform {
  if (typeof window === 'undefined') return 'WEB';
  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
    fmipDesktop?: { platform?: string; clearCacheAndReload?: () => Promise<void> };
  };
  if (win.Capacitor && typeof win.Capacitor.isNativePlatform === 'function' && win.Capacitor.isNativePlatform()) {
    return 'ANDROID_APK';
  }
  if (win.fmipDesktop?.platform === 'ELECTRON') {
    return 'ELECTRON';
  }
  if (typeof navigator !== 'undefined' && /CapacitorWebView|Android.*wv/i.test(navigator.userAgent)) {
    return 'ANDROID_APK';
  }
  if (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: fullscreen)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  ) {
    return 'PWA_STANDALONE';
  }
  return 'WEB';
}

export function evaluateUpdateStatus(input: {
  installedVersion: string;
  latestVersion: string;
  installedBuildId?: string | null;
  serverBuildId?: string | null;
  swWaiting?: boolean;
  platform?: AppRuntimePlatform;
}): UpdateEvaluationResult {
  const platform = input.platform ?? detectRuntimePlatform();
  const hasVersionBump = compareSemver(input.latestVersion, input.installedVersion) > 0;
  const hasBuildDiff = Boolean(
    input.installedBuildId &&
      input.serverBuildId &&
      input.installedBuildId !== input.serverBuildId,
  );
  const hasSwWaiting = Boolean(input.swWaiting);

  const hasOta = hasVersionBump || hasBuildDiff || hasSwWaiting;
  let kind: UpdateCheckKind = 'UP_TO_DATE';
  if (hasOta) {
    kind =
      (platform === 'ANDROID_APK' || platform === 'ELECTRON') && hasVersionBump
        ? 'NATIVE_PACKAGE_AVAILABLE'
        : 'OTA_READY';
  }

  return {
    kind,
    hasUpdate: hasOta,
    hasVersionBump,
    hasBuildDiff,
    hasSwWaiting,
    installedVersion: input.installedVersion,
    latestVersion: input.latestVersion,
    platform,
  };
}

export function getStoredInstalledBuildId(): string | null {
  try {
    return localStorage.getItem(INSTALLED_BUILD_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveStoredInstalledBuildId(buildId: string): void {
  try {
    localStorage.setItem(INSTALLED_BUILD_STORAGE_KEY, buildId);
  } catch {
    // ignore storage restrictions
  }
}

export async function checkServiceWorkerForUpdate(): Promise<{
  hasWaitingWorker: boolean;
  registration: ServiceWorkerRegistration | null;
}> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return { hasWaitingWorker: false, registration: null };
  }
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    const reg = regs[0] ?? null;
    if (!reg) return { hasWaitingWorker: false, registration: null };
    await reg.update().catch(() => {});
    return {
      hasWaitingWorker: Boolean(reg.waiting || reg.installing),
      registration: reg,
    };
  } catch {
    return { hasWaitingWorker: false, registration: null };
  }
}

export async function fetchServerAppVersionManifest(): Promise<AppVersionManifest> {
  const res = await fetch(`/api/app/version?_t=${Date.now()}`, {
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as AppVersionManifest;
}

export async function checkForAppUpdates(options?: {
  notifyIfAvailable?: boolean;
  isAr?: boolean;
}): Promise<{ manifest: AppVersionManifest | null; evaluation: UpdateEvaluationResult; checkedAt: string }> {
  const platform = detectRuntimePlatform();
  const checkedAt = new Date().toISOString();
  try {
    localStorage.setItem(LAST_CHECKED_UPDATE_KEY, checkedAt);
  } catch {
    // ignore
  }

  const swCheck = await checkServiceWorkerForUpdate();
  let manifest: AppVersionManifest | null = null;
  try {
    manifest = await fetchServerAppVersionManifest();
  } catch {
    manifest = null;
  }

  const storedBuildId = getStoredInstalledBuildId();
  if (manifest && !storedBuildId) {
    saveStoredInstalledBuildId(manifest.buildId);
  }

  const evaluation = evaluateUpdateStatus({
    installedVersion: APP_CURRENT_VERSION,
    latestVersion: manifest?.version ?? APP_CURRENT_VERSION,
    installedBuildId: storedBuildId,
    serverBuildId: manifest?.buildId ?? null,
    swWaiting: swCheck.hasWaitingWorker,
    platform,
  });

  if (options?.notifyIfAvailable && evaluation.hasUpdate) {
    const isAr = Boolean(options.isAr);
    void pushAppNotificationAndDispatch(
      {
        title: isAr
          ? `✨ يتوفر تحديث جديد للتطبيق (v${evaluation.latestVersion})`
          : `✨ App Update Ready to Install (v${evaluation.latestVersion})`,
        titleAr: `✨ يتوفر تحديث جديد للتطبيق (v${evaluation.latestVersion})`,
        body: isAr
          ? 'يمكنك تثبيت التحديث الآن مباشرة من داخل التطبيق.'
          : 'Tap to apply the live over-the-air update right inside the app.',
        bodyAr: 'يمكنك تثبيت التحديث الآن مباشرة من داخل التطبيق.',
        category: 'PLATFORM_UPDATE',
        link: '/updates',
      },
      { sound: false },
    );
  }

  return { manifest, evaluation, checkedAt };
}

export async function applyInAppOtaUpdate(newBuildId?: string | null): Promise<void> {
  if (newBuildId) {
    saveStoredInstalledBuildId(newBuildId);
  }

  // 1. Activate waiting service worker if present
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const reg of regs) {
        await reg.update().catch(() => {});
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }
    } catch {
      // ignore SW control errors
    }
  }

  // 2. Purge stale CacheStorage caches so Web/PWA & online Android WebView pull the latest assets
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cacheNames = await window.caches.keys();
      await Promise.all(cacheNames.map((name) => window.caches.delete(name)));
    } catch {
      // ignore cache purge errors
    }
  }

  // 3. Electron desktop cache clear if exposed via preload
  const win = typeof window !== 'undefined'
    ? (window as unknown as { fmipDesktop?: { clearCacheAndReload?: () => Promise<void> } })
    : null;
  if (win?.fmipDesktop?.clearCacheAndReload) {
    await win.fmipDesktop.clearCacheAndReload();
    return;
  }

  // 4. Reload cleanly with cache-busting timestamp if online
  if (typeof window !== 'undefined') {
    window.location.reload();
  }
}
