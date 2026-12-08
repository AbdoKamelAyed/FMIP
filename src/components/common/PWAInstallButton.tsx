import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Download, HelpCircle, Monitor, Package, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../../utils/usePWAInstall.ts';
import { useAppStore } from '../../store/useAppStore.ts';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const navigate = useNavigate();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { language } = useAppStore();
  const isAr = language === 'ar';
  const [modalOpen, setModalOpen] = useState(false);
  const [installStatus, setInstallStatus] = useState<string | null>(null);

  const handleInstallClick = async () => {
    if (isInstallable) {
      const res = await install();
      if (res === 'accepted') {
        setInstallStatus(isAr ? 'تم بدء تثبيت التطبيق بنجاح!' : 'App installation started successfully!');
        return;
      }
    }
    // If inside iframe or browser doesn't expose deferred prompt directly, open guided modal
    setModalOpen(true);
  };

  if (isInstalled) {
    return (
      <div
        title={isAr ? 'مثبّت كـ PWA' : 'Installed PWA'}
        className={`inline-flex items-center gap-1 font-mono text-emerald-500 bg-emerald-500/10 border border-emerald-500/20 rounded shrink-0 ${
          compact ? 'px-1.5 sm:px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs'
        }`}
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span className={compact ? 'hidden md:inline' : ''}>{isAr ? 'مثبّت كـ PWA' : 'Installed PWA'}</span>
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        aria-label="Install FMIP as Native Application"
        title={isAr ? 'تثبيت التطبيق' : 'Install App'}
        className={`inline-flex items-center gap-1 rounded transition-all font-medium shrink-0 ${
          compact
            ? 'px-1.5 sm:px-2 py-1 text-xs bg-sky-500/15 hover:bg-sky-500/25 text-sky-400 border border-sky-500/30'
            : 'px-3 py-1.5 text-xs bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white font-semibold shadow-sm'
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className={compact ? 'hidden sm:inline' : ''}>{isAr ? 'تثبيت التطبيق' : 'Install App'}</span>
      </button>

      {/* Guided PWA Installation Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <div className="relative w-full max-w-md bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl p-5 space-y-4 text-slate-800 dark:text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <img
                  src={`${import.meta.env.BASE_URL || '/'}icon.svg`}
                  alt="FMIP icon"
                  className="w-9 h-9 rounded-lg shadow-sm border border-sky-500/30 shrink-0"
                />
                <div>
                  <h3 className="text-sm font-bold">
                    {isAr ? 'تثبيت منصة FMIP كتطبيق أصلي' : 'Install FMIP as Native App'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isAr
                      ? 'يعمل بكامل المزايا بدون شريط المتصفح وبدعم التحديثات اللحظية'
                      : 'Runs standalone without browser bars with second-by-second updates'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {installStatus && (
              <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded text-xs text-emerald-400">
                {installStatus}
              </div>
            )}

            {isInstallable ? (
              <div className="p-3 bg-sky-500/10 border border-sky-500/20 rounded-lg space-y-2">
                <p className="text-xs text-sky-300">
                  {isAr
                    ? 'متصفحك يدعم التثبيت المباشر بنقرة واحدة:'
                    : 'Your browser supports one-click direct installation:'}
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await install();
                    if (res === 'accepted') setModalOpen(false);
                  }}
                  className="w-full py-2 bg-sky-600 hover:bg-sky-500 text-white font-semibold rounded text-xs flex items-center justify-center gap-1.5 shadow"
                >
                  <Download className="w-4 h-4" />
                  {isAr ? 'تأكيد التثبيت على جهازك' : 'Confirm Native Installation'}
                </button>
              </div>
            ) : isIOS ? (
              <div className="space-y-3 text-xs bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2 font-semibold text-sky-400">
                  <Smartphone className="w-4 h-4" />
                  <span>{isAr ? 'طريقة التثبيت على أجهزة iPhone / iPad (Safari):' : 'Installation on iPhone / iPad (Safari):'}</span>
                </div>
                <ol className="list-decimal list-inside space-y-1.5 text-slate-600 dark:text-slate-300 text-[11px]">
                  <li>
                    {isAr
                      ? 'اضغط على زر المشاركة (Share) في أسفل شاشة Safari.'
                      : 'Tap the Share icon at the bottom of your Safari browser.'}
                  </li>
                  <li>
                    {isAr
                      ? 'مرر للأسفل واضغط على "إضافة إلى الشاشة الرئيسية" (Add to Home Screen).'
                      : 'Scroll down and tap "Add to Home Screen".'}
                  </li>
                  <li>
                    {isAr
                      ? 'اضغط على "إضافة" (Add) في الزاوية العلوية لتثبيت أيقونة التطبيق.'
                      : 'Tap "Add" in the top-right corner to finish.'}
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3 text-xs bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2 font-semibold text-sky-400">
                  <Monitor className="w-4 h-4" />
                  <span>{isAr ? 'التثبيت على أجهزة الكمبيوتر و Chrome / Edge:' : 'Installation on Desktop Chrome & Edge:'}</span>
                </div>
                <ol className="list-decimal list-inside space-y-1.5 text-slate-600 dark:text-slate-300 text-[11px]">
                  <li>
                    {isAr
                      ? 'إذا كنت داخل نافذة العرض المضمنة (Preview Frame)، افتح الرابط في نافذة جديدة مستقلة.'
                      : 'If inside the preview frame, open the shared URL in a full browser tab.'}
                  </li>
                  <li>
                    {isAr
                      ? 'اضغط على أيقونة التثبيت (🖥️ أو ⬇️) في نهاية شريط العنوان بجوار النجمة.'
                      : 'Click the Install icon (computer/down arrow) in the address bar.'}
                  </li>
                  <li>
                    {isAr
                      ? 'أو من قائمة المتصفح (⋮) اختر "حفظ ومشاركة" ثم "تثبيت FMIP".'
                      : 'Or click the browser menu (⋮) -> "Save & share" -> "Install FMIP".'}
                  </li>
                </ol>
              </div>
            )}

            <div className="p-3 rounded-lg bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Package className="w-4 h-4 text-sky-500 shrink-0" />
                <span className="text-slate-700 dark:text-slate-200 truncate">
                  {isAr
                    ? 'هل تبحث عن ملف .EXE أو .APK؟'
                    : 'Looking for Windows .EXE or Android .APK?'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  navigate('/updates');
                }}
                className="px-2.5 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded text-[11px] font-semibold shrink-0"
              >
                {isAr ? 'مركز التحميلات' : 'Open Downloads'}
              </button>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
              <span className="flex items-center gap-1 font-mono">
                <HelpCircle className="w-3 h-3 text-sky-400" />
                <span>PWA &amp; GitHub Releases v2.6</span>
              </span>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-3 py-1 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded text-xs"
              >
                {isAr ? 'إغلاق' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
