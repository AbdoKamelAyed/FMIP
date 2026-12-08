import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  GitBranch,
  Monitor,
  Smartphone,
  Sparkles,
  Tag,
} from 'lucide-react';
import { VERSION_RELEASES } from '../data/versionTimelineData.ts';
import { useAppStore } from '../store/useAppStore.ts';
import { PWAInstallButton } from '../components/common/PWAInstallButton.tsx';

export const VersionTimelinePage: React.FC = () => {
  const navigate = useNavigate();
  const { language, setMarketRegion } = useAppStore();
  const isAr = language === 'ar';

  const [activeFilter, setActiveFilter] = useState<'ALL' | 'LIVE' | 'STABLE'>('ALL');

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
              {isAr
                ? 'سجل التحديثات وإصدارات التطبيق'
                : 'Platform Updates, Releases & Packaging'}
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              {isAr
                ? 'تتبع شامل لإصدار v2.6.0: تحويل العملات العالمي (10 عملات)، تقارير الإغلاق الكاملة، لوحة الإدارة المؤمنة، تطبيق سطح المكتب Electron وحزمة أندرويد APK.'
                : 'Full milestone changelog of FMIP v2.6.0: 10-currency global conversion, full post-market closing reports, hardened Admin Workspace, and Electron Desktop + Android APK packaging.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
            <span className="text-sm font-bold text-sky-400">9 Exchanges · 10 FX</span>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-700/60">
            <span className="text-[10px] text-slate-400 block">{isAr ? 'حزم الإصدار' : 'Release Targets'}</span>
            <span className="text-sm font-bold text-emerald-400">Web + Electron + APK</span>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-700/60">
            <span className="text-[10px] text-slate-400 block">{isAr ? 'تحديث الأسهم والأخبار' : 'Update Frequency'}</span>
            <span className="text-sm font-bold text-purple-400">1s WS + 3s Ticks</span>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-700/60">
            <span className="text-[10px] text-slate-400 block">{isAr ? 'تقارير الإغلاق' : 'Closing Reports'}</span>
            <span className="text-sm font-bold text-amber-400">EN (LTR) + AR (RTL)</span>
          </div>
        </div>
      </div>

      {/* Desktop (Electron) & Android APK Release Packaging Center */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-sky-500/10 text-sky-500">
                <Monitor className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {isAr ? 'إصدار سطح المكتب (Electron Framework)' : 'Desktop Release (Electron Framework)'}
                </h2>
                <div className="text-[11px] font-mono text-slate-500">
                  com.fmip.terminal · Windows / macOS / Linux
                </div>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/30">
              v2.6.0 READY
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {isAr
              ? 'غلاف سطح مكتب معزول ومؤمن باستخدام Electron مع تعطيل nodeIntegration وتفعيل contextIsolation لتشغيل كافة ميزات المنصة والتنبيهات والأخبار والشارت كبرنامج مستقل.'
              : 'Hardened Electron desktop runtime with contextIsolation and bundled dist/ fallback, supporting full multi-market charts, calculators, and Firebase sync.'}
          </p>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
            <div>npm run build &amp;&amp; npm run electron:start</div>
            <div className="text-slate-400">electron-builder --config electron/electron-builder.json</div>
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
                  {isAr ? 'إصدار تطبيق أندرويد (APK Release)' : 'Android APK Release Packaging'}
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
              ? 'إعداد كامل لحزمة أندرويد APK عبر Capacitor أو Trusted Web Activity (Bubblewrap) مع جميع المزايا والعمل في الوضع المستقل وإشعارات النظام واختصارات الشاشة الرئيسية.'
              : 'Complete Android APK packaging blueprints (capacitor.config.ts, twa-manifest.json, Digital Asset Links, and build script) preserving every platform feature.'}
          </p>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
            <div>npm run apk:build</div>
            <div className="text-slate-400">npx @bubblewrap/cli build --manifest=twa-manifest.json</div>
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
          <span>production/main</span>
        </span>
      </div>

      {/* Timeline List */}
      <div className="relative border-s-2 border-slate-200 dark:border-slate-800 ms-4 md:ms-6 space-y-8 pb-8">
        {filteredReleases.map((rel, index) => {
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
    </div>
  );
};
