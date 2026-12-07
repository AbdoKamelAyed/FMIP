import React, { useState } from 'react';
import { X, ChevronRight, ChevronLeft, Sparkles, CheckCircle2 } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.ts';

interface InteractiveGuiderModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const InteractiveGuiderModal: React.FC<InteractiveGuiderModalProps> = ({ isOpen, onClose }) => {
  const language = useAppStore((s) => s.language);
  const [stepIndex, setStepIndex] = useState(0);

  if (!isOpen) return null;

  const steps = [
    {
      titleEn: 'Welcome to FMIP v2.5 Terminal',
      titleAr: 'مرحباً بك في منصة FMIP الإصدار 2.5',
      descEn: 'Institutional-grade multi-market intelligence across 9 global exchanges, AAOIFI Shariah compliance screening, and real-time WebSocket feeds.',
      descAr: 'محطة ذكاء أسواق مالية مؤسسية عبر 9 بورصات عالمية، وفحص الشريعة وفق معايير أسوة، وبث لحظي عبر WebSocket.',
      icon: '🚀',
    },
    {
      titleEn: 'Universal Currency Switcher & Multi-Currency Pricing',
      titleAr: 'محول العملات الشامل وأسعار العملات المتعددة',
      descEn: 'Instantly toggle your display currency (EGP, USD, SAR, AED, EUR, GBP, JPY, CNY, INR, HKD) in the top bar. View any stock or metal priced in your preferred currency.',
      descAr: 'قم بتبديل عملة العرض فوراً (جنيه مصري، دولار، ريال، درهم، يورو، إسترليني، ين، يوان، روبية، هونغ كونغ) من الشريط العلوي لعرض أي سهم أو معدن بعمله مفضلة.',
      icon: '💱',
    },
    {
      titleEn: 'Admin Workspace & User Accounts',
      titleAr: 'مساحة عمل المدير وحسابات المستخدمين',
      descEn: 'Secure admin login (PIN/Credential gated) allows managing user profiles, tracking active sessions, and configuring site-wide parameters.',
      descAr: 'تسجيل دخول آمن للمدير (محمي برمز مرور) يتيح إداراة ملفات المستخدمين، تتبع الجلسات النشطة، وضبط إعدادات الموقع.',
      icon: '🛡️',
    },
    {
      titleEn: 'EOD Closing Reports & Bilingual Exports',
      titleAr: 'تقارير الإغلاق اليومية والتصدير ثنائي اللغة',
      descEn: 'Comprehensive market closing reports covering all equities, sectors, metals, and energy, available in standalone English and Arabic versions ready to print or download as PDF.',
      descAr: 'تقارير إغلاق سوق شاملة تغطي كافة الأسهم والقطاعات والمعادن والطاقة، متوفرة بنسختين منفصلتين بالإنجليزية والعربية جاهزة للطباعة والتنزيل.',
      icon: '📊',
    },
    {
      titleEn: 'Electron Desktop App & Android APK Release',
      titleAr: 'تطبيق سطح المكتب Electron وإصدار APK لأندرويد',
      descEn: 'Run FMIP as a native desktop terminal via Electron with hardware acceleration, or package as an Android APK with native background notification push support.',
      descAr: 'شغل FMIP كمحطة سطح مكتب أصلية عبر Electron مع تسريع الأجهزة، أو قم بتثبيته كـ APK لأندرويد مع دعم التنبيهات الفورية.',
      icon: '📱',
    },
  ];

  const current = steps[stepIndex];
  const isLast = stepIndex === steps.length - 1;

  const handleFinish = () => {
    localStorage.setItem('fmip_guider_seen_v25', '1');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs select-none">
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-[#0f172a]/80">
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-sky-500/10 text-sky-500 rounded-lg">
              <Sparkles className="w-4 h-4" />
            </span>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {language === 'ar' ? 'دليل التحديثات التفاعلي' : 'Interactive Release Guider'} ({stepIndex + 1}/{steps.length})
            </span>
          </div>
          <button
            type="button"
            onClick={handleFinish}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg"
            aria-label="Skip guider"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-8 text-center space-y-4">
          <div className="text-5xl mb-2 animate-bounce">{current.icon}</div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {language === 'ar' ? current.titleAr : current.titleEn}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {language === 'ar' ? current.descAr : current.descEn}
          </p>
        </div>

        <div className="px-6 py-4 bg-slate-50 dark:bg-[#0f172a] border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <button
            type="button"
            onClick={handleFinish}
            className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-medium px-2 py-1"
          >
            {language === 'ar' ? 'تخطّ الدليل' : 'Skip Guider'}
          </button>

          <div className="flex items-center gap-2">
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={() => setStepIndex((i) => i - 1)}
                className="px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                {language === 'ar' ? 'السابق' : 'Prev'}
              </button>
            )}

            {!isLast ? (
              <button
                type="button"
                onClick={() => setStepIndex((i) => i + 1)}
                className="px-4 py-1.5 text-xs font-medium bg-sky-600 hover:bg-sky-700 text-white rounded-lg flex items-center gap-1 shadow-xs"
              >
                {language === 'ar' ? 'التالي' : 'Next'}
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                className="px-4 py-1.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center gap-1 shadow-xs"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {language === 'ar' ? 'ابدأ الاستخدام' : 'Get Started'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
