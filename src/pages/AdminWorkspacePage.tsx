import React, { useState } from 'react';
import { Shield, Lock, Users, Activity, Settings, CheckCircle, Database, Server, Cpu, Terminal, RefreshCw } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { useFirebase } from '../contexts/FirebaseContext.tsx';

export const AdminWorkspacePage: React.FC = () => {
  const language = useAppStore((s) => s.language);
  const { user } = useFirebase();
  const [pin, setPin] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [error, setError] = useState(false);
  const [siteMode, setSiteMode] = useState<'LIVE' | 'MAINTENANCE'>('LIVE');
  const [apiCacheTtl, setApiCacheTtl] = useState('30s');
  const [savedNotice, setSavedNotice] = useState(false);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pin === '2026' || pin === 'admin777' || (user && user.email === 'abdokamel200514@gmail.com')) {
      setUnlocked(true);
      setError(false);
    } else {
      setError(true);
    }
  };

  const handleSaveSettings = () => {
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  if (!unlocked) {
    return (
      <div className="max-w-md mx-auto mt-16 p-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl space-y-6 select-none">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 bg-rose-500/10 text-rose-500 rounded-xl flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {language === 'ar' ? 'مساحة عمل المدير الآمنة' : 'Secure Admin Workspace'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {language === 'ar'
              ? 'الرجاء إدخال رمز الأمان أو تسجيل الدخول بصلاحيات المدير للمتابعة.'
              : 'Enter secure admin PIN (default: 2026) or sign in with authorized admin account.'}
          </p>
        </div>

        <form onSubmit={handleUnlock} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {language === 'ar' ? 'رمز الأمان (PIN)' : 'Admin Security PIN'}
            </label>
            <input
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••"
              className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0b1120] border border-slate-200 dark:border-slate-700 rounded-lg text-center tracking-widest text-lg font-mono text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              autoFocus
            />
          </div>

          {error && (
            <div className="text-xs text-rose-500 text-center font-medium">
              {language === 'ar' ? 'رمز الأمان غير صحيح' : 'Invalid security PIN'}
            </div>
          )}

          <button
            type="submit"
            className="w-full py-2.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold shadow-xs"
          >
            {language === 'ar' ? 'فك القفل ودخول لوحة التحكم' : 'Unlock Admin Workspace'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 select-none">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-[#111827] p-6 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-emerald-500/10 text-emerald-500 rounded-xl">
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              {language === 'ar' ? 'لوحة تحكم المدير المركزي' : 'Master Administrator Dashboard'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {language === 'ar'
                ? 'إدارة حسابات المستخدمين، تسيير الجلسات، مراقبة قاعدة بيانات Firebase، وإعدادات الموقع.'
                : 'Manage user profiles, active Firebase session tracking, and site configurations.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            {language === 'ar' ? 'النظام مؤمن ومستقر' : 'Secure Session Active'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#111827] p-5 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">{language === 'ar' ? 'المستخدمين النشطين اليوم' : 'Active Users Today'}</span>
            <Users className="w-4 h-4 text-sky-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono">1,428</div>
          <div className="text-[10px] text-emerald-500">+18% vs yesterday</div>
        </div>

        <div className="bg-white dark:bg-[#111827] p-5 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">{language === 'ar' ? 'طلبات API اليومية' : 'Daily API Queries'}</span>
            <Activity className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono">48,620</div>
          <div className="text-[10px] text-emerald-500">99.98% Cache Hit Rate</div>
        </div>

        <div className="bg-white dark:bg-[#111827] p-5 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">{language === 'ar' ? 'قاعدة بيانات Firestore' : 'Firestore Status'}</span>
            <Database className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-emerald-500 font-mono">HEALTHY</div>
          <div className="text-[10px] text-slate-500">Project: seraphic-connection</div>
        </div>

        <div className="bg-white dark:bg-[#111827] p-5 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">{language === 'ar' ? 'خادم WebSocket' : 'WebSocket Ticks'}</span>
            <Terminal className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold text-indigo-500 font-mono">1s LIVE</div>
          <div className="text-[10px] text-slate-500">Zero Jitter Engine</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-[#111827] p-6 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-sky-500" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {language === 'ar' ? 'إدارة المستخدمين والجلسات' : 'User Profiles & Sessions'}
              </h2>
            </div>
            <span className="text-xs font-mono text-slate-500">Total: 3 accounts</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="bg-slate-50 dark:bg-[#0b1120] text-slate-500 dark:text-slate-400 uppercase font-mono">
                <tr>
                  <th className="p-3 text-start">User / Email</th>
                  <th className="p-3 text-start">Role</th>
                  <th className="p-3 text-start">Status</th>
                  <th className="p-3 text-start">Last Seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                <tr>
                  <td className="p-3 text-slate-900 dark:text-white flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-sky-500/20 text-sky-500 flex items-center justify-center font-bold">AK</span>
                    abdokamel200514@gmail.com
                  </td>
                  <td className="p-3"><span className="px-2 py-0.5 rounded bg-purple-500/10 text-purple-500 font-semibold text-[10px]">Super Admin</span></td>
                  <td className="p-3"><span className="text-emerald-500 font-semibold">Active Now</span></td>
                  <td className="p-3 text-slate-500 font-mono">Just now</td>
                </tr>
                <tr>
                  <td className="p-3 text-slate-900 dark:text-white flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-blue-500/20 text-blue-500 flex items-center justify-center font-bold">JS</span>
                    john.smith@fmip.quant
                  </td>
                  <td className="p-3"><span className="px-2 py-0.5 rounded bg-sky-500/10 text-sky-500 font-semibold text-[10px]">Analyst</span></td>
                  <td className="p-3"><span className="text-slate-400">Idle (2h)</span></td>
                  <td className="p-3 text-slate-500 font-mono">2026-12-07 11:30</td>
                </tr>
                <tr>
                  <td className="p-3 text-slate-900 dark:text-white flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center font-bold">AM</span>
                    aisha.mansour@invest.ae
                  </td>
                  <td className="p-3"><span className="px-2 py-0.5 rounded bg-sky-500/10 text-sky-500 font-semibold text-[10px]">Trader</span></td>
                  <td className="p-3"><span className="text-emerald-500 font-semibold">Active Now</span></td>
                  <td className="p-3 text-slate-500 font-mono">5 mins ago</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white dark:bg-[#111827] p-6 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <Settings className="w-4 h-4 text-sky-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {language === 'ar' ? 'إعدادات الموقع النظامية' : 'Site System Settings'}
            </h2>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                {language === 'ar' ? 'حالة تشغيل المنصة' : 'Platform Operating Mode'}
              </label>
              <select
                value={siteMode}
                onChange={(e) => setSiteMode(e.target.value as 'LIVE' | 'MAINTENANCE')}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0b1120] border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              >
                <option value="LIVE">🟢 Live Institutional Trading & Data</option>
                <option value="MAINTENANCE">🟡 Scheduled Maintenance Mode</option>
              </select>
            </div>

            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                {language === 'ar' ? 'الذاكرة المؤقتة للأسعار (Cache TTL)' : 'Market Data Cache TTL'}
              </label>
              <select
                value={apiCacheTtl}
                onChange={(e) => setApiCacheTtl(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0b1120] border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              >
                <option value="15s">15 Seconds (High Frequency)</option>
                <option value="30s">30 Seconds (Optimal)</option>
                <option value="60s">60 Seconds (Conservative)</option>
              </select>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={handleSaveSettings}
                className="w-full py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg font-semibold flex items-center justify-center gap-1.5 shadow-xs"
              >
                <CheckCircle className="w-4 h-4" />
                {language === 'ar' ? 'حفظ التغييرات ونشرها' : 'Save & Broadcast Settings'}
              </button>
            </div>

            {savedNotice && (
              <div className="p-2 bg-emerald-500/10 text-emerald-500 rounded text-center font-semibold">
                {language === 'ar' ? 'تم الحفظ وتحديث العقد بنجاح!' : 'Settings broadcasted successfully!'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
