import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  CheckCircle2,
  Download,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.ts';
import {
  APP_CURRENT_VERSION,
  applyInAppOtaUpdate,
  checkForAppUpdates,
  type AppVersionManifest,
  type UpdateEvaluationResult,
} from '../../utils/appUpdater.ts';
import { CoolSpinner } from './CoolSpinner.tsx';

interface AppUpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialManifest?: AppVersionManifest | null;
  initialEvaluation?: UpdateEvaluationResult | null;
  onStatusSynced?: (hasUpdate: boolean) => void;
}

export const AppUpdateModal: React.FC<AppUpdateModalProps> = ({
  isOpen,
  onClose,
  initialManifest = null,
  initialEvaluation = null,
  onStatusSynced,
}) => {
  const { language } = useAppStore();
  const isAr = language === 'ar';

  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applyStage, setApplyStage] = useState<string>('');
  const [manifest, setManifest] = useState<AppVersionManifest | null>(initialManifest);
  const [evaluation, setEvaluation] = useState<UpdateEvaluationResult | null>(initialEvaluation);
  const [lastCheckedLabel, setLastCheckedLabel] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const runCheck = useCallback(async () => {
    setChecking(true);
    setErrorMsg('');
    try {
      const res = await checkForAppUpdates({ notifyIfAvailable: false, isAr });
      setManifest(res.manifest);
      setEvaluation(res.evaluation);
      setLastCheckedLabel(new Date(res.checkedAt).toLocaleTimeString(isAr ? 'ar-EG' : 'en-US'));
      onStatusSynced?.(res.evaluation.hasUpdate);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر فحص التحديثات من الخادم.'
            : 'Unable to check update manifest from server.',
      );
    } finally {
      setChecking(false);
    }
  }, [isAr, onStatusSynced]);

  useEffect(() => {
    if (isOpen) {
      void runCheck();
    }
  }, [isOpen, runCheck]);

  if (!isOpen) return null;

  const handleApplyUpdate = async () => {
    setApplying(true);
    setApplyStage(isAr ? 'جاري تحديث حزم التطبيق ومسح الذاكرة المؤقتة...' : 'Syncing service worker & clearing stale cache...');
    await new Promise((r) => setTimeout(r, 450));
    setApplyStage(isAr ? 'جاري إعادة تحميل النسخة المحدثة...' : 'Activating latest build & reloading...');
    await applyInAppOtaUpdate(manifest?.buildId ?? null);
  };

  const platformBadge = (() => {
    switch (evaluation?.platform) {
      case 'ANDROID_APK':
        return isAr ? 'أندرويد (APK متصل)' : 'Android Online APK';
      case 'ELECTRON':
        return isAr ? 'سطح المكتب (Electron)' : 'Electron Desktop';
      case 'PWA_STANDALONE':
        return isAr ? 'تطبيق ويب (PWA)' : 'Standalone PWA';
      default:
        return isAr ? 'متصفح الويب المباشر' : 'Live Web Client';
    }
  })();

  const hasUpdate = Boolean(evaluation?.hasUpdate);
  const latestVersion = manifest?.version || evaluation?.latestVersion || APP_CURRENT_VERSION;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80"
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? 'تحديث التطبيق من الداخل' : 'In-App Software Updater'}
    >
      <div className="relative w-full max-w-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl p-5 space-y-4 text-slate-800 dark:text-slate-100 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-sky-500/15 text-sky-500 border border-sky-500/30">
              <ArrowUpCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold flex items-center gap-2">
                <span>{isAr ? 'مركز تحديث التطبيق المباشر (OTA)' : 'In-App Software Updater (OTA)'}</span>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-sky-500/15 text-sky-400">
                  v{APP_CURRENT_VERSION}
                </span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'تحديث واجهة التطبيق وحزم البيانات مباشرة دون الحاجة لإعادة التثبيت اليدوي'
                  : 'Check, sync, and apply live platform updates directly inside the app'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق نافذة التحديث' : 'Close updater'}
            className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status Card */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1120] space-y-3">
          {checking || applying ? (
            <div className="py-4 flex flex-col items-center justify-center gap-2.5">
              <CoolSpinner size="lg" variant={applying ? 'emerald' : 'cyber'} />
              <div className="text-xs font-semibold text-sky-400">
                {applying
                  ? applyStage
                  : isAr
                    ? 'جاري الاتصال بالخادم للتحقق من أحدث إصدار...'
                    : 'Checking online server manifest & service worker...'}
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {hasUpdate ? (
                    <Sparkles className="w-5 h-5 text-amber-400 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                  )}
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {hasUpdate
                        ? isAr
                          ? `يتوفر تحديث جديد جاهز للتطبيق (v${latestVersion})`
                          : `New Update Available to Apply (v${latestVersion})`
                        : isAr
                          ? 'التطبيق محدث لأحدث إصدار مباشر'
                          : 'Your App Is Up to Date'}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {platformBadge} · {isAr ? 'معرّف البناء:' : 'Build:'} {manifest?.buildId || 'live'}
                      {lastCheckedLabel ? ` · ${isAr ? 'آخر فحص:' : 'Checked:'} ${lastCheckedLabel}` : ''}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void runCheck()}
                  className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-200/60 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
                  <span>{isAr ? 'إعادة الفحص' : 'Check Now'}</span>
                </button>
              </div>

              {errorMsg && (
                <div className="p-2 rounded bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400">
                  {errorMsg}
                </div>
              )}

              {/* Primary In-App OTA Update Action */}
              <div className="pt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleApplyUpdate()}
                  className={`flex-1 py-2 px-4 rounded-lg text-xs font-bold text-white shadow flex items-center justify-center gap-2 transition active:scale-[0.99] ${
                    hasUpdate
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : 'bg-sky-600 hover:bg-sky-500'
                  }`}
                >
                  <ArrowUpCircle className="w-4 h-4 shrink-0" />
                  <span>
                    {hasUpdate
                      ? isAr
                        ? 'تثبيت التحديث الآن وإعادة التشغيل'
                        : 'Install In-App Update & Reload'
                      : isAr
                        ? 'مزامنة وتحديث الملفات الحية الآن'
                        : 'Force Sync Latest Live Build'}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>

        {/* Highlights / Release Notes */}
        {manifest && (
          <div className="space-y-2 text-xs">
            <div className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>
                {isAr ? `ملاحظات الإصدار v${manifest.version}:` : `Release v${manifest.version} Notes:`}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              {isAr ? manifest.releaseNotesAr : manifest.releaseNotesEn}
            </p>
            <ul className="space-y-1 pt-1">
              {(isAr ? manifest.highlightsAr : manifest.highlightsEn).map((hl, idx) => (
                <li key={idx} className="text-[11px] text-slate-600 dark:text-slate-300 flex items-start gap-1.5">
                  <span className="text-sky-400 font-bold">•</span>
                  <span>{hl}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Native Package Upgrades (.APK & .EXE) */}
        {manifest?.packages && (manifest.packages.apk || manifest.packages.exePortable || manifest.packages.exeInstaller) && (
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120] space-y-2.5">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
              {isAr ? 'حزم التحديث الأصلية للأجهزة:' : 'Native Binary Package Upgrades:'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {manifest.packages.apk && (
                <a
                  href={manifest.packages.apk.downloadUrl}
                  download={manifest.packages.apk.fileName}
                  className="p-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 flex items-center justify-between gap-2 text-xs transition"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div className="truncate">
                      <div className="font-bold text-emerald-400 truncate">{manifest.packages.apk.fileName}</div>
                      <div className="text-[10px] font-mono text-slate-400">{manifest.packages.apk.sizeLabel}</div>
                    </div>
                  </div>
                  <Download className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                </a>
              )}
              {(manifest.packages.exePortable || manifest.packages.exeInstaller) && (
                <a
                  href={(manifest.packages.exePortable || manifest.packages.exeInstaller)!.downloadUrl}
                  download={(manifest.packages.exePortable || manifest.packages.exeInstaller)!.fileName}
                  className="p-2.5 rounded-lg border border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/20 flex items-center justify-between gap-2 text-xs transition"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Monitor className="w-4 h-4 text-sky-400 shrink-0" />
                    <div className="truncate">
                      <div className="font-bold text-sky-400 truncate">
                        {(manifest.packages.exePortable || manifest.packages.exeInstaller)!.fileName}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {(manifest.packages.exePortable || manifest.packages.exeInstaller)!.sizeLabel}
                      </div>
                    </div>
                  </div>
                  <Download className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                </a>
              )}
            </div>
            {manifest.packages.apk && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
                {isAr
                  ? 'موقّع رسمياً (v1 + v2) ومتوافق مع أندرويد 11–15 (بناء 20601). إذا فشل التثبيت فوق نسخة اختبار قديمة بسبب اختلاف التوقيع، احذف النسخة القديمة مرة واحدة فقط ثم ثبّت هذا الملف وستعمل جميع التحديثات القادمة مباشرة.'
                  : 'Signed (APK v1+v2) & 4-byte aligned (Build 20601) for Android 11–15. If installing over an older pre-v2.6 test APK fails due to a key mismatch, uninstall the old test APK once before installing — future updates will install in-place.'}
              </p>
            )}
          </div>
        )}

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
          <span className="font-mono text-[10px] text-slate-400">
            FMIP OTA Engine · Auto-Sync Online
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded text-xs font-medium"
          >
            {isAr ? 'إغلاق' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
