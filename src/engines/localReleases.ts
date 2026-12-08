import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { formatFileSizeBytes } from './githubReleases.ts';

export type LocalPackagePlatform = 'WINDOWS' | 'ANDROID' | 'LINUX' | 'MACOS' | 'CHECKSUM' | 'ARCHIVE';

export interface LocalReleasePackage {
  fileName: string;
  platform: LocalPackagePlatform;
  kind:
    | 'WINDOWS_EXE_INSTALLER'
    | 'WINDOWS_EXE_PORTABLE'
    | 'WINDOWS_ZIP'
    | 'ANDROID_APK'
    | 'CHECKSUMS'
    | 'OTHER';
  titleEn: string;
  titleAr: string;
  sizeBytes: number;
  sizeLabel: string;
  sha256: string;
  updatedAt: string;
  downloadUrl: string;
  contentType: string;
}

export interface LocalReleasesManifest {
  version: string;
  directory: string;
  count: number;
  packages: LocalReleasePackage[];
  featured: {
    exeInstaller: LocalReleasePackage | null;
    exePortable: LocalReleasePackage | null;
    winZip: LocalReleasePackage | null;
    apk: LocalReleasePackage | null;
    checksums: LocalReleasePackage | null;
  };
}

const SAFE_RELEASE_FILENAME_RE = /^[A-Za-z0-9._-]+$/;

export function isSafeReleaseFilename(fileName: string | null | undefined): boolean {
  if (!fileName) return false;
  const trimmed = fileName.trim();
  if (!trimmed || trimmed === '.' || trimmed === '..' || trimmed.includes('..')) {
    return false;
  }
  return SAFE_RELEASE_FILENAME_RE.test(trimmed) && trimmed.length <= 140;
}

export function getReleaseMimeType(fileName: string): string {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.apk')) return 'application/vnd.android.package-archive';
  if (lower.endsWith('.exe')) return 'application/vnd.microsoft.portable-executable';
  if (lower.endsWith('.zip')) return 'application/zip';
  if (lower.endsWith('.tar.gz') || lower.endsWith('.tgz')) return 'application/gzip';
  if (lower.endsWith('.dmg')) return 'application/x-apple-diskimage';
  if (lower.endsWith('.txt')) return 'text/plain; charset=utf-8';
  return 'application/octet-stream';
}

export function classifyLocalPackage(fileName: string): Pick<
  LocalReleasePackage,
  'platform' | 'kind' | 'titleEn' | 'titleAr'
> {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.apk')) {
    return {
      platform: 'ANDROID',
      kind: 'ANDROID_APK',
      titleEn: 'Android Application (.APK)',
      titleAr: 'تطبيق أندرويد (.APK)',
    };
  }
  if (lower.endsWith('.exe')) {
    if (lower.includes('portable')) {
      return {
        platform: 'WINDOWS',
        kind: 'WINDOWS_EXE_PORTABLE',
        titleEn: 'Windows Portable (.EXE)',
        titleAr: 'نسخة ويندوز المحمولة (.EXE)',
      };
    }
    return {
      platform: 'WINDOWS',
      kind: 'WINDOWS_EXE_INSTALLER',
      titleEn: 'Windows Installer (.EXE)',
      titleAr: 'مثبت ويندوز (.EXE)',
    };
  }
  if (lower.endsWith('.zip') && lower.includes('win')) {
    return {
      platform: 'WINDOWS',
      kind: 'WINDOWS_ZIP',
      titleEn: 'Windows Standalone Bundle (.ZIP)',
      titleAr: 'حزمة ويندوز المضغوطة (.ZIP)',
    };
  }
  if (lower.includes('sha256') || lower.includes('checksum')) {
    return {
      platform: 'CHECKSUM',
      kind: 'CHECKSUMS',
      titleEn: 'SHA-256 Verification Checksums',
      titleAr: 'بصمات التحقق الرقمي SHA-256',
    };
  }
  return {
    platform: 'ARCHIVE',
    kind: 'OTHER',
    titleEn: fileName,
    titleAr: fileName,
  };
}

export function parseSha256SumsText(raw: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const match = trimmed.match(/^([a-fA-F0-9]{64})\s+\*?([^\s]+)$/);
    if (match) {
      map[path.basename(match[2])] = match[1].toLowerCase();
    }
  }
  return map;
}

export function scanLocalReleasesDirectory(
  releasesDir: string,
  version = '2.6.0',
): LocalReleasesManifest {
  if (!fs.existsSync(releasesDir)) {
    return {
      version,
      directory: 'releases/',
      count: 0,
      packages: [],
      featured: {
        exeInstaller: null,
        exePortable: null,
        winZip: null,
        apk: null,
        checksums: null,
      },
    };
  }

  const sumsPath = path.join(releasesDir, 'SHA256SUMS.txt');
  const checksumMap = fs.existsSync(sumsPath)
    ? parseSha256SumsText(fs.readFileSync(sumsPath, 'utf8'))
    : {};

  const entries = fs.readdirSync(releasesDir, { withFileTypes: true });
  const packages: LocalReleasePackage[] = [];

  for (const entry of entries) {
    if (!entry.isFile() || !isSafeReleaseFilename(entry.name)) continue;
    if (entry.name.startsWith('.')) continue;

    const fullPath = path.join(releasesDir, entry.name);
    const stat = fs.statSync(fullPath);
    if (stat.size <= 0) continue;

    const meta = classifyLocalPackage(entry.name);
    let sha256 = checksumMap[entry.name] ?? '';
    if (!sha256 && stat.size <= 25 * 1024 * 1024) {
      sha256 = crypto.createHash('sha256').update(fs.readFileSync(fullPath)).digest('hex');
    }

    packages.push({
      fileName: entry.name,
      platform: meta.platform,
      kind: meta.kind,
      titleEn: meta.titleEn,
      titleAr: meta.titleAr,
      sizeBytes: stat.size,
      sizeLabel: formatFileSizeBytes(stat.size),
      sha256,
      updatedAt: stat.mtime.toISOString(),
      downloadUrl: `/api/releases/download/${encodeURIComponent(entry.name)}`,
      contentType: getReleaseMimeType(entry.name),
    });
  }

  const orderWeight: Record<LocalReleasePackage['kind'], number> = {
    WINDOWS_EXE_PORTABLE: 1,
    WINDOWS_EXE_INSTALLER: 2,
    ANDROID_APK: 3,
    WINDOWS_ZIP: 4,
    CHECKSUMS: 5,
    OTHER: 6,
  };
  packages.sort((a, b) => orderWeight[a.kind] - orderWeight[b.kind] || a.fileName.localeCompare(b.fileName));

  return {
    version,
    directory: 'releases/',
    count: packages.length,
    packages,
    featured: {
      exeInstaller: packages.find((p) => p.kind === 'WINDOWS_EXE_INSTALLER') ?? null,
      exePortable: packages.find((p) => p.kind === 'WINDOWS_EXE_PORTABLE') ?? null,
      winZip: packages.find((p) => p.kind === 'WINDOWS_ZIP') ?? null,
      apk: packages.find((p) => p.kind === 'ANDROID_APK') ?? null,
      checksums: packages.find((p) => p.kind === 'CHECKSUMS') ?? null,
    },
  };
}
