import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Archive,
  ArrowUpCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  GitBranch,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
} from 'lucide-react';
import { VERSION_RELEASES } from '../data/versionTimelineData.ts';
import { useAppStore } from '../store/useAppStore.ts';
import { useFirebase } from '../contexts/FirebaseContext.tsx';
import { PWAInstallButton } from '../components/common/PWAInstallButton.tsx';
import { AppUpdateModal } from '../components/common/AppUpdateModal.tsx';

interface ReleaseAssetDto {
  id: number;
  name: string;
  kind:
    | 'WINDOWS_EXE_INSTALLER'
    | 'WINDOWS_EXE_PORTABLE'
    | 'ANDROID_APK'
    | 'MAC_DMG'
    | 'LINUX_APPIMAGE'
    | 'CHECKSUMS'
    | 'OTHER';
  downloadUrl: string;
  sizeBytes: number;
  sizeLabel: string;
  downloadCount: number;
  contentType: string;
}

interface GithubReleaseDto {
  id: number;
  tagName: string;
  name: string;
  publishedAt: string;
  prerelease: boolean;
  releaseUrl: string;
  body: string;
  assets: ReleaseAssetDto[];
  featured: {
    exeInstaller: ReleaseAssetDto | null;
    exePortable: ReleaseAssetDto | null;
    apk: ReleaseAssetDto | null;
    macDmg: ReleaseAssetDto | null;
    linuxAppImage: ReleaseAssetDto | null;
    checksums: ReleaseAssetDto | null;
  };
}

interface GithubReleasesApiResponse {
  configured: boolean;
  repo: string | null;
  releasesUrl?: string;
  actionsUrl?: string;
  releases: GithubReleaseDto[];
  latestRelease: GithubReleaseDto | null;
  statusMessage?: string;
  error?: string;
}

interface LocalReleasePackageDto {
  fileName: string;
  platform: string;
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

interface LocalReleasesManifestDto {
  version: string;
  directory: string;
  count: number;
  packages: LocalReleasePackageDto[];
  featured: {
    exeInstaller: LocalReleasePackageDto | null;
    exePortable: LocalReleasePackageDto | null;
    winZip: LocalReleasePackageDto | null;
    apk: LocalReleasePackageDto | null;
    checksums: LocalReleasePackageDto | null;
  };
}

const LOCAL_REPO_KEY = 'fmip_github_repo_preview';

export const VersionTimelinePage: React.FC = () => {
  const navigate = useNavigate();
  const { language, setMarketRegion } = useAppStore();
  const { siteSettings } = useFirebase();
  const isAr = language === 'ar';

  const [activeFilter, setActiveFilter] = useState<'ALL' | 'LIVE' | 'STABLE'>('ALL');
  const [repoInput, setRepoInput] = useState<string>(() => {
    try {
      return localStorage.getItem(LOCAL_REPO_KEY) || siteSettings.githubRepo || '';
    } catch {
      return siteSettings.githubRepo || '';
    }
  });
  const [releaseState, setReleaseState] = useState<GithubReleasesApiResponse>({
    configured: false,
    repo: null,
    releases: [],
    latestRelease: null,
  });
  const [localReleases, setLocalReleases] = useState<LocalReleasesManifestDto>({
    version: '2.6.0',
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
  });
  const [loadingReleases, setLoadingReleases] = useState<boolean>(false);
  const [repoError, setRepoError] = useState<string>('');
  const [copiedCmd, setCopiedCmd] = useState<boolean>(false);
  const [updateModalOpen, setUpdateModalOpen] = useState<boolean>(false);

  const loadGithubReleases = useCallback(
    async (explicitRepo?: string, force = false) => {
      setLoadingReleases(true);
      setRepoError('');
      try {
        const targetRepo = (explicitRepo ?? '').trim();
        const params = new URLSearchParams();
        if (targetRepo) params.set('repo', targetRepo);
        if (force) params.set('force', '1');
        const qs = params.toString();
        const res = await fetch(`/api/releases/github${qs ? `?${qs}` : ''}`);
        const data = (await res.json()) as GithubReleasesApiResponse;
        if (!res.ok) {
          setRepoError(
            data.error ||
              (isAr ? 'تنسيق مستودع GitHub غير صحيح.' : 'Invalid GitHub repository format.'),
          );
          return;
        }
        setReleaseState(data);
        if (data.repo && !explicitRepo) {
          setRepoInput(data.repo);
        }
      } catch {
        setRepoError(
          isAr
            ? 'تعذر الاتصال بخدمة إصدارات GitHub.'
            : 'Unable to reach server GitHub Releases resolver.',
        );
      } finally {
        setLoadingReleases(false);
      }
    },
    [isAr],
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const localRes = await fetch('/api/releases/local');
        if (localRes.ok && active) {
          const manifest = (await localRes.json()) as LocalReleasesManifestDto;
          setLocalReleases(manifest);
        }
      } catch {
        // ignore local manifest fetch errors
      }

      let preferredRepo = '';
      try {
        preferredRepo = localStorage.getItem(LOCAL_REPO_KEY) || '';
      } catch {
        preferredRepo = '';
      }
      if (!preferredRepo && siteSettings.githubRepo) {
        preferredRepo = siteSettings.githubRepo;
      }
      if (!preferredRepo) {
        try {
          const cfgRes = await fetch('/api/public/site-config');
          if (cfgRes.ok) {
            const cfg = (await cfgRes.json()) as { githubRepo?: string };
            if (cfg.githubRepo) preferredRepo = cfg.githubRepo;
          }
        } catch {
          // ignore initial config probe failure
        }
      }
      if (!active) return;
      if (preferredRepo) setRepoInput(preferredRepo);
      await loadGithubReleases(preferredRepo);
    })();
    return () => {
      active = false;
    };
  }, [siteSettings.githubRepo, loadGithubReleases]);

  const handleConnectRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = repoInput.trim();
    try {
      if (cleaned) {
        localStorage.setItem(LOCAL_REPO_KEY, cleaned);
      } else {
        localStorage.removeItem(LOCAL_REPO_KEY);
      }
    } catch {
      // ignore storage failure
    }
    await loadGithubReleases(cleaned, true);
  };

  const handleClearRepo = async () => {
    setRepoInput('');
    setRepoError('');
    try {
      localStorage.removeItem(LOCAL_REPO_KEY);
    } catch {
      // ignore
    }
    await loadGithubReleases('', true);
  };

  const handleCopyTagCommand = async () => {
    const cmd = 'git tag v2.6.0 && git push origin v2.6.0';
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const latest = releaseState.latestRelease;
  const exePortableDownload = latest?.featured.exePortable
    ? {
        name: latest.featured.exePortable.name,
        url: latest.featured.exePortable.downloadUrl,
        sizeLabel: latest.featured.exePortable.sizeLabel,
        badge: latest.tagName,
        external: true,
      }
    : localReleases.featured.exePortable
      ? {
          name: localReleases.featured.exePortable.fileName,
          url: localReleases.featured.exePortable.downloadUrl,
          sizeLabel: localReleases.featured.exePortable.sizeLabel,
          badge: `v${localReleases.version} READY`,
          external: false,
        }
      : null;

  const exeDesktopBundle = latest?.featured.exeInstaller
    ? {
        name: latest.featured.exeInstaller.name,
        url: latest.featured.exeInstaller.downloadUrl,
        sizeLabel: latest.featured.exeInstaller.sizeLabel,
        badge: latest.tagName,
        external: true,
        isZipFallback: false,
      }
    : localReleases.featured.exeInstaller
      ? {
          name: localReleases.featured.exeInstaller.fileName,
          url: localReleases.featured.exeInstaller.downloadUrl,
          sizeLabel: localReleases.featured.exeInstaller.sizeLabel,
          badge: `v${localReleases.version} READY`,
          external: false,
          isZipFallback: false,
        }
      : localReleases.featured.winZip
        ? {
            name: localReleases.featured.winZip.fileName,
            url: localReleases.featured.winZip.downloadUrl,
            sizeLabel: localReleases.featured.winZip.sizeLabel,
            badge: `v${localReleases.version} READY`,
            external: false,
            isZipFallback: true,
          }
        : null;

  const androidApkDownload = latest?.featured.apk
    ? {
        name: latest.featured.apk.name,
        url: latest.featured.apk.downloadUrl,
        sizeLabel: latest.featured.apk.sizeLabel,
        badge: latest.tagName,
        external: true,
      }
    : localReleases.featured.apk
      ? {
          name: localReleases.featured.apk.fileName,
          url: localReleases.featured.apk.downloadUrl,
          sizeLabel: localReleases.featured.apk.sizeLabel,
          badge: `v${localReleases.version} READY`,
          external: false,
        }
      : null;

  const filteredReleases = VERSION_RELEASES.filter((rel) => {
    if (activeFilter === 'LIVE') return rel.isLatest;
    if (activeFilter === 'STABLE') return rel.status === 'STABLE' || rel.isLatest;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner / Hero */}
      <div className="relative overflow-hidden p-6 rounded-xl border border-sky-500/30 bg-gradient-to-r from-sky-950 via-slate-900 to-indigo-950 text-white shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase rounded bg-sky-500 text-white flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                {isAr ? 'الإصدار النشط v2.6.0' : 'Production Release v2.6.0'}
              </span>
              <span className="text-xs font-mono text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {isAr ? 'مباشر ويعمل بكفاءة' : 'Verified & Fully Operational'}
              </span>
            </div>
            <h1 className="text-xl md:text-2xl font-black text-white tracking-tight">
              {isAr ? (
                <>
                  مركز تنزيل التطبيق وإصدارات GitHub{' '}
                  <span dir="ltr" className="inline-block">
                    (.EXE &amp; .APK)
                  </span>
                </>
              ) : (
                'Application Downloads & GitHub Releases (.EXE & .APK)'
              )}
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              {isAr
                ? 'نزّل حزم Windows (.exe) و Android (.apk) مباشرة من إصدارات GitHub Releases المرتبطة، أو حمّل حزمة التجهيز والربط التلقائي GitHub Actions لبناء ملفاتك بنقرة واحدة.'
                : 'Download compiled Windows Desktop (.exe) and Android (.apk) installers directly from connected GitHub Releases, or grab the complete Electron + Capacitor + GitHub Actions Packaging Kit.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setUpdateModalOpen(true)}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs rounded shadow flex items-center gap-1.5"
            >
              <ArrowUpCircle className="w-3.5 h-3.5" />
              <span>{isAr ? 'فحص وتحديث التطبيق' : 'Check & Apply In-App Update'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMarketRegion('US');
                navigate('/markets');
              }}
              className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs rounded shadow flex items-center gap-1.5"
            >
              <span>🇺🇸</span>
              <span>{isAr ? 'السوق الأمريكي' : 'US Market Hub'}</span>
            </button>
            <PWAInstallButton />
          </div>
        </div>

        {/* Quick Highlights Summary Badges */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-800/80 text-xs font-mono">
          <div className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-700/60">
            <span className="text-[10px] text-slate-400 block">{isAr ? 'تغطية الأسواق' : 'Global Markets'}</span>
            <span className="text-sm font-bold text-sky-400">
              {isAr ? '9 بورصات · 10 عملات' : '9 Exchanges · 10 FX'}
            </span>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-700/60">
            <span className="text-[10px] text-slate-400 block">{isAr ? 'حزم الإصدار' : 'Release Targets'}</span>
            <span dir="ltr" className="inline-block text-sm font-bold text-emerald-400">
              Win .EXE + Android .APK
            </span>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-700/60">
            <span className="text-[10px] text-slate-400 block">{isAr ? 'تحديث الأسهم والأخبار' : 'Update Frequency'}</span>
            <span className="text-sm font-bold text-purple-400">
              {isAr ? 'تحديث لحظي (1ث / 3ث)' : '1s WS + 3s Ticks'}
            </span>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-700/60">
            <span className="text-[10px] text-slate-400 block">{isAr ? 'تقارير الإغلاق' : 'Closing Reports'}</span>
            <span dir="ltr" className="inline-block text-sm font-bold text-amber-400">
              EN (LTR) + AR (RTL)
            </span>
          </div>
        </div>
      </div>

      {/* Live GitHub Releases & Direct Application Download Center */}
      <section
        aria-label={isAr ? 'مركز التنزيلات وإصدارات GitHub' : 'GitHub Releases Download Center'}
        className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-5 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Download className="w-4 h-4 text-sky-500" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {isAr ? (
                  <>
                    التنزيلات المباشرة للتطبيق{' '}
                    <span dir="ltr" className="inline-block">
                      (Windows .EXE · Android .APK)
                    </span>
                  </>
                ) : (
                  'Official Application Downloads (Windows .EXE · Android .APK)'
                )}
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isAr
                ? 'تُبنى الملفات التنفيذية تلقائياً عبر GitHub Actions (.github/workflows/release-binaries.yml) وتُرفق في GitHub Releases.'
                : 'Compiled automatically on GitHub Actions runners (.github/workflows/release-binaries.yml) and streamed straight from GitHub Releases.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/api/releases/packaging-kit"
              download="fmip-v2.6.0-release-kit.tar.gz"
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>
                {isAr ? 'تنزيل حزمة البناء (.tar.gz)' : 'Download Packaging Kit (.tar.gz)'}
              </span>
            </a>
            {releaseState.releasesUrl && (
              <a
                href={releaseState.releasesUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5 text-sky-500" />
                <span>{isAr ? 'صفحة GitHub Releases' : 'GitHub Releases'}</span>
              </a>
            )}
          </div>
        </div>

        {/* Connect / Check GitHub Repository Bar */}
        <form
          onSubmit={handleConnectRepo}
          className="flex flex-wrap items-center gap-2 p-3 rounded-lg bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800"
        >
          <label
            htmlFor="github-repo-connector"
            className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 shrink-0"
          >
            <GitBranch className="w-3.5 h-3.5 text-sky-500" />
            <span>{isAr ? 'مستودع GitHub:' : 'GitHub Repo:'}</span>
          </label>
          <input
            id="github-repo-connector"
            type="text"
            dir="ltr"
            value={repoInput}
            onChange={(e) => setRepoInput(e.target.value)}
            placeholder="owner/repo (e.g. abdokamel/fmip-terminal)"
            className="flex-1 min-w-[210px] px-3 py-1.5 rounded bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
          />
          <button
            type="submit"
            disabled={loadingReleases}
            className="px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingReleases ? 'animate-spin' : ''}`} />
            <span>{isAr ? 'فحص الإصدارات' : 'Load Releases'}</span>
          </button>
          {repoInput && (
            <button
              type="button"
              onClick={() => void handleClearRepo()}
              className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 text-xs text-slate-500 hover:text-slate-200"
            >
              {isAr ? 'مسح' : 'Clear'}
            </button>
          )}
        </form>

        {repoError && (
          <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500">
            {repoError}
          </div>
        )}

        {(releaseState.configured || localReleases.packages.length === 0) && releaseState.statusMessage && (
          <div className="p-3 rounded-lg bg-sky-500/10 border border-sky-500/20 text-xs text-slate-700 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
            <span>{releaseState.statusMessage}</span>
            {releaseState.actionsUrl && (
              <a
                href={releaseState.actionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-500 hover:underline font-semibold inline-flex items-center gap-1 shrink-0"
              >
                <span>{isAr ? 'سير عمل البناء' : 'Actions Workflow'}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}

        {/* 3 Target Download Cards: Windows Portable (.exe), Windows Desktop (.exe / .zip), Android (.apk) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Card 1: Windows Portable .exe */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1120] flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-sky-500/10 text-sky-500">
                    <Monitor className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                      {isAr ? 'تطبيق ويندوز المباشر (.EXE)' : 'Windows Portable (.EXE)'}
                    </h3>
                    <div className="text-[11px] font-mono text-slate-500">Electron Standalone · x64</div>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold ${
                    exePortableDownload
                      ? 'bg-emerald-500/15 text-emerald-500'
                      : 'bg-amber-500/15 text-amber-500'
                  }`}
                >
                  {exePortableDownload ? exePortableDownload.badge : 'CI READY'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                {isAr
                  ? 'ملف تنفيذي مستقل يعمل مباشرة على ويندوز بخادم محلي مدمج بدون تثبيت.'
                  : 'Standalone single-file Windows Electron executable with embedded local server and zero install.'}
              </p>
            </div>

            {exePortableDownload ? (
              <a
                href={exePortableDownload.url}
                download={!exePortableDownload.external ? exePortableDownload.name : undefined}
                target={exePortableDownload.external ? '_blank' : undefined}
                rel={exePortableDownload.external ? 'noopener noreferrer' : undefined}
                className="w-full py-2 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center justify-between shadow-sm"
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{exePortableDownload.name}</span>
                </span>
                <span className="font-mono text-[11px] opacity-90 shrink-0 ms-2">
                  {exePortableDownload.sizeLabel}
                </span>
              </a>
            ) : (
              <div className="text-[11px] font-mono text-slate-500 p-2 rounded border border-dashed border-slate-300 dark:border-slate-700">
                {isAr
                  ? 'FMIP-Portable-2.6.0.exe — يُبنى تلقائياً عبر GitHub Actions'
                  : 'FMIP-Portable-2.6.0.exe — built automatically via GitHub Actions'}
              </div>
            )}
          </div>

          {/* Card 2: Windows Installer (.exe) or Desktop Bundle (.zip) */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1120] flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-500">
                    <Monitor className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                      {exeDesktopBundle?.isZipFallback
                        ? isAr
                          ? 'حزمة ويندوز الكاملة (.ZIP)'
                          : 'Windows Desktop Bundle (.ZIP)'
                        : isAr
                          ? 'مثبت ويندوز (.EXE)'
                          : 'Windows Installer (.EXE)'}
                    </h3>
                    <div className="text-[11px] font-mono text-slate-500">
                      {exeDesktopBundle?.isZipFallback ? 'Electron x64 Unpacked' : 'Electron NSIS · x64'}
                    </div>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold ${
                    exeDesktopBundle
                      ? 'bg-emerald-500/15 text-emerald-500'
                      : 'bg-amber-500/15 text-amber-500'
                  }`}
                >
                  {exeDesktopBundle ? exeDesktopBundle.badge : 'CI READY'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                {exeDesktopBundle?.isZipFallback
                  ? isAr
                    ? 'نسخة ويندوز المضغوطة الجاهزة للتشغيل الفوري بعد فك الضغط (مثبت Setup يُبنى أيضاً على GitHub Actions).'
                    : 'Ready-to-extract Windows Electron bundle (NSIS Setup .exe also builds via GitHub Actions).'
                  : isAr
                    ? 'مثبت سطح المكتب الكامل مع اختصارات قائمة ابدأ وخادم محلي مدمج.'
                    : 'Full Windows desktop installer with Start Menu integration and embedded local server.'}
              </p>
            </div>

            {exeDesktopBundle ? (
              <a
                href={exeDesktopBundle.url}
                download={!exeDesktopBundle.external ? exeDesktopBundle.name : undefined}
                target={exeDesktopBundle.external ? '_blank' : undefined}
                rel={exeDesktopBundle.external ? 'noopener noreferrer' : undefined}
                className="w-full py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center justify-between shadow-sm"
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{exeDesktopBundle.name}</span>
                </span>
                <span className="font-mono text-[11px] opacity-90 shrink-0 ms-2">
                  {exeDesktopBundle.sizeLabel}
                </span>
              </a>
            ) : (
              <div className="text-[11px] font-mono text-slate-500 p-2 rounded border border-dashed border-slate-300 dark:border-slate-700">
                {isAr
                  ? 'FMIP-Setup-2.6.0.exe — يُنشر بعد ربط GitHub ودفع وسم v2.6.0'
                  : 'FMIP-Setup-2.6.0.exe — published when tag v2.6.0 runs in GitHub Actions'}
              </div>
            )}
          </div>

          {/* Card 3: Android APK */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1120] flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-500">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                      {isAr ? 'تطبيق أندرويد (.APK)' : 'Android Application (.APK)'}
                    </h3>
                    <div className="text-[11px] font-mono text-slate-500">Capacitor + Gradle</div>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold ${
                    androidApkDownload
                      ? 'bg-emerald-500/15 text-emerald-500'
                      : 'bg-amber-500/15 text-amber-500'
                  }`}
                >
                  {androidApkDownload ? androidApkDownload.badge : 'CI READY'}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                {isAr
                  ? 'ملف APK بشاشة كاملة وموقّع (v1+v2) ومحاذى 4-byte لأندرويد 11–15 (بناء 20601). إذا ظهر تعارض فوق نسخة اختبار سابقة، احذف النسخة القديمة مرة واحدة ثم ثبّت هذا الإصدار.'
                  : 'Fullscreen online APK, signed (v1+v2) & 4-byte aligned (Build 20601) for Android 11–15. If upgrading over an older test APK fails, uninstall the older APK once first.'}
              </p>
            </div>

            {androidApkDownload ? (
              <a
                href={androidApkDownload.url}
                download={!androidApkDownload.external ? androidApkDownload.name : undefined}
                target={androidApkDownload.external ? '_blank' : undefined}
                rel={androidApkDownload.external ? 'noopener noreferrer' : undefined}
                className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-between shadow-sm"
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{androidApkDownload.name}</span>
                </span>
                <span className="font-mono text-[11px] opacity-90 shrink-0 ms-2">
                  {androidApkDownload.sizeLabel}
                </span>
              </a>
            ) : (
              <div className="text-[11px] font-mono text-slate-500 p-2 rounded border border-dashed border-slate-300 dark:border-slate-700">
                {isAr
                  ? 'FMIP-2.6.0-android.apk — يُرفق تلقائياً في إصدارات GitHub'
                  : 'FMIP-2.6.0-android.apk — compiled cleanly via Ubuntu + Android SDK runner'}
              </div>
            )}
          </div>
        </div>

        {/* Built Release Files & Checksums List */}
        {localReleases.packages.length > 0 && (
          <div className="p-3.5 rounded-xl bg-emerald-500/5 border border-emerald-500/20 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                {isAr
                  ? `الحزم المبنية الجاهزة للتنزيل المباشر (${localReleases.count} ملفات في releases/)`
                  : `Built Release Packages Ready for Direct Download (${localReleases.count} files in releases/)`}
              </span>
              <span className="text-[11px] font-mono text-slate-500">v{localReleases.version}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {localReleases.packages.map((pkg) => (
                <a
                  key={pkg.fileName}
                  href={pkg.downloadUrl}
                  download={pkg.fileName}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] hover:border-emerald-500/60 text-[11px] font-mono text-slate-700 dark:text-slate-200 shadow-sm"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>{pkg.fileName}</span>
                  <span className="text-slate-400">({pkg.sizeLabel})</span>
                </a>
              ))}
            </div>
          </div>
        )}

        {/* GitHub Actions Release Trigger Instructions */}
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              {isAr
                ? 'مزامنة إصدارات .APK و .EXE على GitHub Releases'
                : 'Publish & Mirror Binaries on GitHub Releases'}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyTagCommand()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800"
            >
              {copiedCmd ? (
                <>
                  <Check className="w-3 h-3 text-emerald-500" />
                  <span>{isAr ? 'تم النسخ' : 'Copied'}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>{isAr ? 'نسخ أمر الإصدار' : 'Copy Tag Command'}</span>
                </>
              )}
            </button>
          </div>
          <ol className="list-decimal list-inside text-xs text-slate-600 dark:text-slate-300 space-y-1">
            <li>
              {isAr
                ? 'ارفع المشروع إلى مستودع GitHub الخاص بك (يتضمن سير العمل .github/workflows/release-binaries.yml).'
                : 'Push the project to your GitHub repository (includes .github/workflows/release-binaries.yml).'}
            </li>
            <li>
              {isAr
                ? 'أنشئ وسم الإصدار وادفعه: git tag v2.6.0 && git push origin v2.6.0 (أو شغّل Workflow من تبويب Actions).'
                : 'Push release tag: git tag v2.6.0 && git push origin v2.6.0 (or trigger manually from GitHub Actions).'}
            </li>
            <li>
              {isAr
                ? 'أدخل اسم المستودع (owner/repo) في الخانة أعلاه أو في لوحة الإدارة لتظهر أزرار التنزيل المباشرة لجميع المستخدمين.'
                : 'Save owner/repo above or in /admin Global Site Settings so every visitor can download .EXE & .APK right here.'}
            </li>
          </ol>
        </div>

        {/* Live GitHub Releases Assets List (when releases exist) */}
        {releaseState.releases.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {isAr ? 'أرشيف تنزيلات GitHub Releases' : 'Published GitHub Release Assets'}
            </h3>
            <div className="space-y-2.5">
              {releaseState.releases.slice(0, 5).map((rel) => (
                <div
                  key={rel.id}
                  className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0B1120] space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sky-500">{rel.tagName}</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-100">{rel.name}</span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[11px] text-slate-500">
                      <span>{rel.publishedAt ? rel.publishedAt.slice(0, 10) : ''}</span>
                      {rel.releaseUrl && (
                        <a
                          href={rel.releaseUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sky-500 hover:underline inline-flex items-center gap-1"
                        >
                          <span>Release Notes</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {rel.assets.map((asset) => (
                      <a
                        key={asset.id}
                        href={asset.downloadUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] hover:border-sky-500/50 text-[11px] font-mono text-slate-700 dark:text-slate-200"
                      >
                        <Download className="w-3 h-3 text-sky-500" />
                        <span>{asset.name}</span>
                        <span className="text-slate-400">({asset.sizeLabel})</span>
                      </a>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Packaging Technical Blueprint Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-sky-500/10 text-sky-500">
                <Monitor className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {isAr ? 'معمارية سطح المكتب (Electron Framework)' : 'Desktop Architecture (Electron Framework)'}
                </h2>
                <div className="text-[11px] font-mono text-slate-500">
                  com.fmip.terminal · Windows .exe / macOS .dmg / Linux
                </div>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/30">
              v2.6.0 READY
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {isAr
              ? 'غلاف Electron مع خادم محلي مدمج على 127.0.0.1 وتشغيل آمن عبر contextIsolation ليعمل التوجيه والمسارات والأصول بسلاسة داخل حزمة .EXE المستقلة.'
              : 'Hardened Electron runtime with contextIsolation and an embedded loopback HTTP server so BrowserRouter and bundled dist/ assets run cleanly inside standalone .EXE packages.'}
          </p>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
            <div>npm run build &amp;&amp; npm run electron:start</div>
            <div className="text-slate-400">npx electron-builder --win nsis portable --config electron/electron-builder.json</div>
          </div>
        </div>

        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-500">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {isAr ? 'معمارية تطبيق أندرويد (Capacitor APK)' : 'Android APK Architecture (Capacitor + Gradle)'}
                </h2>
                <div className="text-[11px] font-mono text-slate-500">
                  Capacitor + Bubblewrap TWA · Android 8+
                </div>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/30">
              APK CONFIGURED
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {isAr
              ? 'إعداد كامل لحزمة أندرويد APK عبر Capacitor و Gradle و Trusted Web Activity (Bubblewrap) متضمنة في حزمة البناء القابلة للتنزيل وسير عمل GitHub.'
              : 'Complete Capacitor + Gradle and Bubblewrap TWA blueprints preserving every market screener, currency switcher, notification engine, and Firebase cloud sync.'}
          </p>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
            <div>npm run apk:build</div>
            <div className="text-slate-400">npx cap add android &amp;&amp; npx cap sync android &amp;&amp; ./gradlew assembleDebug</div>
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
        <div className="flex items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setActiveFilter('ALL')}
            className={`px-3 py-1 rounded font-medium ${
              activeFilter === 'ALL'
                ? 'bg-sky-600 text-white font-semibold'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            {isAr ? 'كافة الإصدارات' : 'All Releases'} ({VERSION_RELEASES.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveFilter('LIVE')}
            className={`px-3 py-1 rounded font-medium ${
              activeFilter === 'LIVE'
                ? 'bg-sky-600 text-white font-semibold'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            {isAr ? 'الإصدار المباشر' : 'Live Production'}
          </button>
          <button
            type="button"
            onClick={() => setActiveFilter('STABLE')}
            className={`px-3 py-1 rounded font-medium ${
              activeFilter === 'STABLE'
                ? 'bg-sky-600 text-white font-semibold'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            {isAr ? 'المستقرة' : 'Stable'}
          </button>
        </div>

        <span className="text-xs text-slate-400 font-mono flex items-center gap-1">
          <GitBranch className="w-3.5 h-3.5 text-sky-400" />
          <span>{releaseState.repo || 'production/main'}</span>
        </span>
      </div>

      {/* Timeline List */}
      <div className="relative border-s-2 border-slate-200 dark:border-slate-800 ms-4 md:ms-6 space-y-8 pb-8">
        {filteredReleases.map((rel) => {
          const isLatest = rel.isLatest;

          return (
            <div key={rel.version} className="relative ps-6 md:ps-8">
              {/* Timeline Marker Dot */}
              <div
                className={`absolute -start-[9px] top-1.5 w-4 h-4 rounded-full border-2 ${
                  isLatest
                    ? 'bg-sky-500 border-sky-300 ring-4 ring-sky-500/20'
                    : 'bg-slate-700 border-slate-500'
                }`}
              />

              <div
                className={`p-5 rounded-xl border transition-all ${
                  isLatest
                    ? 'border-sky-500/40 bg-white dark:bg-[#111827] shadow-lg'
                    : 'border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0F172A]'
                }`}
              >
                {/* Header Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/80 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="text-base font-black font-mono text-sky-600 dark:text-sky-400">
                      {rel.version}
                    </span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      {rel.codename}
                    </span>
                    {isLatest && (
                      <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 rounded-full">
                        {isAr ? 'الإصدار الحالي' : 'CURRENT ACTIVE'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-xs font-mono text-slate-400">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{rel.releaseDate}</span>
                    </span>
                  </div>
                </div>

                {/* Summary */}
                <p className="mt-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
                  {isAr ? rel.summaryAr : rel.summaryEn}
                </p>

                {/* Highlights List */}
                <div className="mt-4 space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                    {isAr ? 'أبرز الإضافات والتحسينات:' : 'Key Milestone Features & Fixes:'}
                  </span>
                  <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                    {(isAr ? rel.highlightsAr : rel.highlightsEn).map((hl, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{hl}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Tags Badges */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-1.5">
                  <Tag className="w-3 h-3 text-slate-400 me-1" />
                  {rel.tags.map((t) => (
                    <span
                      key={t}
                      className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700/60"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <AppUpdateModal
        isOpen={updateModalOpen}
        onClose={() => setUpdateModalOpen(false)}
      />
    </div>
  );
};
