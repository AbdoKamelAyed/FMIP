import React, { useState } from 'react';
import { X, ChevronRight, ChevronLeft, Sparkles, CheckCircle2 } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.ts';

export const CURRENT_GUIDER_VERSION = 'v2.6';
export const GUIDER_STORAGE_KEY = 'fmip_guider_seen_v26';

interface InteractiveGuiderModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const InteractiveGuiderModal: React.FC<InteractiveGuiderModalProps> = ({ isOpen, onClose }) => {
  const language = useAppStore((s) => s.language);
  const isAr = language === 'ar';
  const [stepIndex, setStepIndex] = useState(0);

  if (!isOpen) return null;

  const steps = [
    {
      badgeEn: 'Release v2.6 · Platform Tour',
      badgeAr: 'الإصدار 2.6 · نظرة عامة',
      titleEn: 'Welcome to FMIP — Global Markets & Metals Platform',
      titleAr: 'مرحباً بك في منصة FMIP للأسواق العالمية والذهب والمعادن',
      descEn:
        'Track 9 global stock exchanges, spot gold & oil prices, currency rates, Halal screening (AAOIFI), and financial calculators in one clean workspace.',
      descAr:
        'تابع 9 أسواق أسهم عالمية وعربية، وأسعار الذهب والنفط والمعادن، وأسعار الصرف، وفحص الأسهم المتوافقة شرعياً (AAOIFI)، والحاسبات المالية في منصة واحدة سهلة الاستخدام.',
      icon: '🚀',
    },
    {
      badgeEn: 'New Feature · Universal Currency',
      badgeAr: 'ميزة جديدة · عملة موحدة للمنصة',
      titleEn: 'Price Every Company, Metal & Report in Any Currency',
      titleAr: 'اعرض أسعار جميع الشركات والمعادن والتقارير بأي عملة تختارها',
      descEn:
        'Switch between 10 currencies (EGP, USD, SAR, AED, EUR, GBP, JPY, CNY, INR, HKD) right from the top bar. All stock tables, gold prices, portfolios, and calculators update instantly.',
      descAr:
        'بدّل بين 10 عملات عالمية وعربية (الجنيه، الدولار، الريال، الدرهم، اليورو، الإسترليني، الين، اليوان، الروبية، دولار هونغ كونغ) من الشريط العلوي لتحديث أسعار كل الشركات والمعادن والمحفظة فوراً.',
      icon: '💱',
    },
    {
      badgeEn: 'Accounts & Security · Admin & Profiles',
      badgeAr: 'الحسابات والأمان · الملفات الشخصية والإدارة',
      titleEn: 'Personal User Profiles, Session Tracking & Protected Admin Workspace',
      titleAr: 'ملفات المستخدمين الشخصية وتتبع الجلسات ولوحة الإدارة المحمية',
      descEn:
        'Create and customize your user profile with Firebase sync, track active sessions safely, and access the protected Admin Workspace (/admin) for site-wide settings and maintenance controls.',
      descAr:
        'أنشئ ملفك الشخصي واحفظ تفضيلاتك عبر Firebase، وتابع الجلسات النشطة بأمان، مع لوحة إدارة محمية (/admin) للتحكم في إعدادات المنصة وحالة التشغيل.',
      icon: '🛡️',
    },
    {
      badgeEn: 'Upgrade · Accurate Closing Reports',
      badgeAr: 'تحديث رئيسي · تقارير الإغلاق الدقيقة',
      titleEn: 'Complete Post-Close Reports in Separate English & Arabic Downloads',
      titleAr: 'تقارير إغلاق يومية متكاملة بنسختين منفصلتين عربية وإنجليزية',
      descEn:
        'Download well-designed, print-ready closing reports featuring every stock in the market, live metals & oils, sector dispersion, and isolated region-pure news — in separate English and Arabic editions.',
      descAr:
        'حمّل أو اطبع تقارير إغلاق احترافية تشمل جميع أسهم السوق، والذهب والنفط والمعادن، وأداء القطاعات، والأخبار المنفصلة لكل سوق بدون تداخل — بنسختين منفصلتين بالعربية والإنجليزية.',
      icon: '📊',
    },
    {
      badgeEn: 'Fixes & Packaging · Desktop & Android APK',
      badgeAr: 'الإصلاحات والمنصات · سطح المكتب والأندرويد APK',
      titleEn: 'Tajawal Font Everywhere, Region-Pure News & Electron + Android APK',
      titleAr: 'خط Tajawal الشامل، عزل أخبار الأسواق، وإصدارات Electron و APK',
      descEn:
        'v2.6 applies Google Font Tajawal across the entire app, fixes cross-market news overlap, improves Arabic translations, and includes Electron desktop + Android APK release builders.',
      descAr:
        'يعتمد الإصدار 2.6 خط Google Tajawal في كل أجزاء التطبيق، ويعالج تداخل أخبار الأسواق، ويحسّن التعريب بالكامل، مع حزم تشغيل لسطح المكتب Electron وإصدار APK لأندرويد.',
      icon: '📱',
    },
  ];

  const current = steps[stepIndex];
  const isLast = stepIndex === steps.length - 1;

  const handleFinish = () => {
    try {
      localStorage.setItem(GUIDER_STORAGE_KEY, '1');
    } catch {
      // ignore storage errors
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs select-none"
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? 'دليل المنصة والتحديثات التفاعلي' : 'Interactive Platform & Updates Guider'}
    >
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-[#0f172a]/80">
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-sky-500/10 text-sky-500 rounded-lg">
              <Sparkles className="w-4 h-4" />
            </span>
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {isAr ? 'جولة التحديثات والمميزات' : 'Platform Tour & Updates'} ({stepIndex + 1}/{steps.length})
            </span>
          </div>
          <button
            type="button"
            onClick={handleFinish}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg"
            aria-label={isAr ? 'إغلاق الدليل' : 'Skip tour'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-7 sm:p-8 text-center space-y-4">
          <div className="text-5xl mb-1">{current.icon}</div>
          <div className="inline-block px-3 py-1 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 text-[11px] font-bold">
            {isAr ? current.badgeAr : current.badgeEn}
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
            {isAr ? current.titleAr : current.titleEn}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {isAr ? current.descAr : current.descEn}
          </p>

          <div className="flex items-center justify-center gap-1.5 pt-2">
            {steps.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setStepIndex(i)}
                aria-label={`Step ${i + 1}`}
                className={`h-1.5 rounded-full transition-all ${
                  i === stepIndex ? 'w-6 bg-sky-600' : 'w-2 bg-slate-300 dark:bg-slate-700'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 dark:bg-[#0f172a] border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <button
            type="button"
            onClick={handleFinish}
            className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-semibold px-2.5 py-1.5 rounded-lg hover:bg-slate-200/50 dark:hover:bg-slate-800"
          >
            {isAr ? 'تخطي الجولة' : 'Skip Tour'}
          </button>

          <div className="flex items-center gap-2">
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={() => setStepIndex((i) => i - 1)}
                className="px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                {isAr ? 'السابق' : 'Previous'}
              </button>
            )}

            {!isLast ? (
              <button
                type="button"
                onClick={() => setStepIndex((i) => i + 1)}
                className="px-4 py-1.5 text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white rounded-lg flex items-center gap-1 shadow-xs"
              >
                {isAr ? 'التالي' : 'Next'}
                <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                className="px-4 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center gap-1 shadow-xs"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {isAr ? 'ابدأ التصفح' : 'Start Exploring'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
