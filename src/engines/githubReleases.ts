import zlib from 'node:zlib';

export type ReleaseAssetKind =
  | 'WINDOWS_EXE_INSTALLER'
  | 'WINDOWS_EXE_PORTABLE'
  | 'ANDROID_APK'
  | 'MAC_DMG'
  | 'LINUX_APPIMAGE'
  | 'CHECKSUMS'
  | 'OTHER';

export interface ReleasePlatformAsset {
  id: number;
  name: string;
  kind: ReleaseAssetKind;
  downloadUrl: string;
  sizeBytes: number;
  sizeLabel: string;
  downloadCount: number;
  contentType: string;
}

export interface NormalizedGithubRelease {
  id: number;
  tagName: string;
  name: string;
  publishedAt: string;
  prerelease: boolean;
  releaseUrl: string;
  body: string;
  assets: ReleasePlatformAsset[];
  featured: {
    exeInstaller: ReleasePlatformAsset | null;
    exePortable: ReleasePlatformAsset | null;
    apk: ReleasePlatformAsset | null;
    macDmg: ReleasePlatformAsset | null;
    linuxAppImage: ReleasePlatformAsset | null;
    checksums: ReleasePlatformAsset | null;
  };
}

export interface RawGithubAssetInput {
  id?: number;
  name?: string;
  browser_download_url?: string;
  size?: number;
  download_count?: number;
  content_type?: string;
}

export interface RawGithubReleaseInput {
  id?: number;
  tag_name?: string;
  name?: string;
  published_at?: string;
  created_at?: string;
  draft?: boolean;
  prerelease?: boolean;
  html_url?: string;
  body?: string;
  assets?: RawGithubAssetInput[];
}

const OWNER_REPO_SEGMENT_RE = /^[A-Za-z0-9._-]+$/;

/**
 * Validates and normalizes a GitHub repository identifier ("owner/repo" or full github.com URL).
 * Prevents SSRF / path-traversal by allowing strictly two safe segments.
 */
export function parseGithubRepoSlug(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let cleaned = raw.trim();
  if (!cleaned) return null;

  if (/^https?:\/\//i.test(cleaned)) {
    try {
      const parsed = new URL(cleaned);
      if (parsed.hostname.toLowerCase() !== 'github.com') return null;
      cleaned = parsed.pathname;
    } catch {
      return null;
    }
  }

  cleaned = cleaned.replace(/^\/+|\/+$/g, '').replace(/\.git$/i, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length !== 2) return null;

  const [owner, repo] = parts;
  if (
    owner === '.' ||
    owner === '..' ||
    repo === '.' ||
    repo === '..' ||
    !OWNER_REPO_SEGMENT_RE.test(owner) ||
    !OWNER_REPO_SEGMENT_RE.test(repo)
  ) {
    return null;
  }

  return `${owner}/${repo}`;
}

export function isSafeGithubReleaseUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'github.com' ||
      host.endsWith('.github.com') ||
      host.endsWith('.githubusercontent.com')
    );
  } catch {
    return false;
  }
}

export function formatFileSizeBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

export function classifyReleaseAsset(fileName: string): ReleaseAssetKind {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.apk')) return 'ANDROID_APK';
  if (lower.endsWith('.exe')) {
    if (lower.includes('portable')) return 'WINDOWS_EXE_PORTABLE';
    return 'WINDOWS_EXE_INSTALLER';
  }
  if (lower.endsWith('.dmg')) return 'MAC_DMG';
  if (lower.endsWith('.appimage')) return 'LINUX_APPIMAGE';
  if (lower.includes('sha256') || lower.includes('checksum')) return 'CHECKSUMS';
  return 'OTHER';
}

export function normalizeGithubReleases(
  rawList: RawGithubReleaseInput[],
): NormalizedGithubRelease[] {
  if (!Array.isArray(rawList)) return [];
  const results: NormalizedGithubRelease[] = [];

  for (const rel of rawList) {
    if (!rel || rel.draft) continue;
    const tagName = String(rel.tag_name ?? '').trim();
    if (!tagName) continue;

    const releaseUrl = isSafeGithubReleaseUrl(rel.html_url)
      ? String(rel.html_url)
      : '';

    const rawAssets = Array.isArray(rel.assets) ? rel.assets : [];
    const assets: ReleasePlatformAsset[] = rawAssets
      .filter((a) => a && typeof a.name === 'string' && isSafeGithubReleaseUrl(a.browser_download_url))
      .map((a, idx) => {
        const name = String(a.name ?? `asset-${idx}`);
        const sizeBytes = Math.max(0, Number(a.size ?? 0));
        return {
          id: Number(a.id ?? idx + 1),
          name,
          kind: classifyReleaseAsset(name),
          downloadUrl: String(a.browser_download_url),
          sizeBytes,
          sizeLabel: formatFileSizeBytes(sizeBytes),
          downloadCount: Math.max(0, Number(a.download_count ?? 0)),
          contentType: String(a.content_type ?? 'application/octet-stream'),
        };
      });

    const pickByKind = (kind: ReleaseAssetKind): ReleasePlatformAsset | null =>
      assets.find((a) => a.kind === kind) ?? null;

    results.push({
      id: Number(rel.id ?? results.length + 1),
      tagName,
      name: String(rel.name ?? tagName).trim() || tagName,
      publishedAt: String(rel.published_at ?? rel.created_at ?? ''),
      prerelease: Boolean(rel.prerelease),
      releaseUrl,
      body: String(rel.body ?? '').slice(0, 2000),
      assets,
      featured: {
        exeInstaller: pickByKind('WINDOWS_EXE_INSTALLER'),
        exePortable: pickByKind('WINDOWS_EXE_PORTABLE'),
        apk: pickByKind('ANDROID_APK'),
        macDmg: pickByKind('MAC_DMG'),
        linuxAppImage: pickByKind('LINUX_APPIMAGE'),
        checksums: pickByKind('CHECKSUMS'),
      },
    });
  }

  return results;
}

export interface TarFileEntry {
  path: string;
  content: Buffer;
  mode?: number;
}

/**
 * Pure POSIX ustar archive builder + gzip compression for streaming the FMIP packaging & workflow kit.
 */
export function buildTarBuffer(entries: TarFileEntry[]): Buffer {
  const chunks: Buffer[] = [];

  for (const entry of entries) {
    const cleanPath = entry.path.replace(/^\/+/, '').slice(0, 99);
    const data = entry.content;
    const header = Buffer.alloc(512, 0);

    header.write(cleanPath, 0, 100, 'utf8');
    const modeOctal = (entry.mode ?? 0o644).toString(8).padStart(7, '0') + '\0';
    header.write(modeOctal, 100, 8, 'ascii');
    header.write('0000000\0', 108, 8, 'ascii'); // uid
    header.write('0000000\0', 116, 8, 'ascii'); // gid
    header.write(data.length.toString(8).padStart(11, '0') + '\0', 124, 12, 'ascii');
    const mtime = Math.floor(Date.now() / 1000).toString(8).padStart(11, '0') + '\0';
    header.write(mtime, 136, 12, 'ascii');
    header.fill(' ', 148, 156, 'ascii'); // checksum placeholder
    header.write('0', 156, 1, 'ascii'); // regular file
    header.write('ustar\0', 257, 6, 'ascii');
    header.write('00', 263, 2, 'ascii');

    let checksum = 0;
    for (let i = 0; i < 512; i++) {
      checksum += header[i];
    }
    header.write(checksum.toString(8).padStart(6, '0') + '\0 ', 148, 8, 'ascii');

    chunks.push(header);
    chunks.push(data);

    const remainder = data.length % 512;
    if (remainder !== 0) {
      chunks.push(Buffer.alloc(512 - remainder, 0));
    }
  }

  // Two 512-byte zero blocks terminate a POSIX tar archive
  chunks.push(Buffer.alloc(1024, 0));
  return Buffer.concat(chunks);
}

export function buildTarGzBuffer(entries: TarFileEntry[]): Buffer {
  return zlib.gzipSync(buildTarBuffer(entries), { level: 6 });
}
