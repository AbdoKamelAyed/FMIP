import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Cpu,
  Database,
  Globe,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  Terminal,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { useFirebase, type UserSessionDoc } from '../contexts/FirebaseContext.tsx';

interface AdminAuthStatus {
  configured: boolean;
  mode: 'env' | 'bootstrap' | 'uninitialized';
}

interface AdminTelemetryPayload {
  uptimeSeconds: number;
  apiRequestsCount: number;
  wsClientsActive: number;
  siteMode: 'LIVE' | 'MAINTENANCE';
  cacheTtlSeconds: number;
  stocksCount: number;
  marketsOpenCount: number;
  totalMarketsCount: number;
  authMode: 'env' | 'bootstrap' | 'uninitialized';
  providersSummary: {
    healthy: number;
    total: number;
    totalRequests: number;
    cacheHits: number;
    cacheHitRatePct: number;
  };
}

export const AdminWorkspacePage: React.FC = () => {
  const language = useAppStore((s) => s.language);
  const isAr = language === 'ar';
  const {
    user,
    isFirebaseAdmin,
    signIn,
    siteSettings,
    saveSiteSettings,
    refreshSiteSettings,
    adminProfiles,
    adminSessions,
    loadAdminCollections,
  } = useFirebase();

  const [authStatus, setAuthStatus] = useState<AdminAuthStatus>({
    configured: false,
    mode: 'uninitialized',
  });
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmInput, setConfirmInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [telemetry, setTelemetry] = useState<AdminTelemetryPayload | null>(null);
  const [loadingTelemetry, setLoadingTelemetry] = useState(false);

  const [siteMode, setSiteMode] = useState<'LIVE' | 'MAINTENANCE'>(siteSettings.siteMode);
  const [cacheTtlSeconds, setCacheTtlSeconds] = useState<number>(siteSettings.cacheTtlSeconds);
  const [guiderEnabled, setGuiderEnabled] = useState<boolean>(siteSettings.guiderEnabled);
  const [guiderVersion, setGuiderVersion] = useState<string>(siteSettings.guiderVersion);
  const [bannerEn, setBannerEn] = useState<string>(siteSettings.bannerMessageEn);
  const [bannerAr, setBannerAr] = useState<string>(siteSettings.bannerMessageAr);
  const [githubRepo, setGithubRepo] = useState<string>(siteSettings.githubRepo ?? '');
  const [savingSettings, setSavingSettings] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    setSiteMode(siteSettings.siteMode);
    setCacheTtlSeconds(siteSettings.cacheTtlSeconds);
    setGuiderEnabled(siteSettings.guiderEnabled);
    setGuiderVersion(siteSettings.guiderVersion);
    setBannerEn(siteSettings.bannerMessageEn);
    setBannerAr(siteSettings.bannerMessageAr);
    setGithubRepo(siteSettings.githubRepo ?? '');
  }, [siteSettings]);

  const fetchAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/auth/status');
      if (res.ok) {
        const data = (await res.json()) as AdminAuthStatus;
        setAuthStatus(data);
      }
    } catch {
      // keep fallback state
    }
  }, []);

  useEffect(() => {
    void fetchAuthStatus();
  }, [fetchAuthStatus]);

  const fetchTelemetry = useCallback(async (token: string) => {
    setLoadingTelemetry(true);
    try {
      const res = await fetch('/api/admin/telemetry', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        setAdminToken(null);
        setTelemetry(null);
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as AdminTelemetryPayload;
        setTelemetry(data);
      }
    } catch {
      // ignore transient network failure
    } finally {
      setLoadingTelemetry(false);
    }
  }, []);

  useEffect(() => {
    if (adminToken) {
      void fetchTelemetry(adminToken);
    }
  }, [adminToken, fetchTelemetry]);

  useEffect(() => {
    if (isFirebaseAdmin) {
      void loadAdminCollections();
    }
  }, [isFirebaseAdmin, loadAdminCollections]);

  const hasAccess = Boolean(adminToken || isFirebaseAdmin);

  const localSession: UserSessionDoc | null = (() => {
    try {
      const raw = localStorage.getItem('fmip_current_session');
      return raw ? (JSON.parse(raw) as UserSessionDoc) : null;
    } catch {
      return null;
    }
  })();

  const handleServerSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (passcodeInput.trim().length < 8) {
      setAuthError(
        isAr
          ? 'يجب أن يتكون رمز المرور الإداري من 8 أحرف على الأقل.'
          : 'Admin passcode must be at least 8 characters.',
      );
      return;
    }
    if (passcodeInput !== confirmInput) {
      setAuthError(isAr ? 'كلمتا المرور غير متطابقتين.' : 'Passcodes do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error ?? (isAr ? 'تعذر إتمام الإعداد.' : 'Setup failed.'));
        await fetchAuthStatus();
        return;
      }
      setAdminToken(data.token);
      setPasscodeInput('');
      setConfirmInput('');
      await fetchAuthStatus();
    } catch {
      setAuthError(isAr ? 'خطأ في الاتصال بالخادم.' : 'Server connection error.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleServerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!passcodeInput.trim()) {
      setAuthError(isAr ? 'الرجاء إدخال رمز المرور الإداري.' : 'Please enter admin passcode.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(
          data.error ?? (isAr ? 'رمز المرور الإداري غير صحيح.' : 'Invalid admin passcode.'),
        );
        return;
      }
      setAdminToken(data.token);
      setPasscodeInput('');
    } catch {
      setAuthError(isAr ? 'خطأ في الاتصال بالخادم.' : 'Server connection error.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleServerLogout = async () => {
    if (adminToken) {
      try {
        await fetch('/api/admin/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
      } catch {
        // ignore logout cleanup error
      }
    }
    setAdminToken(null);
    setTelemetry(null);
  };

  const handleSaveAllSettings = async () => {
    setSavingSettings(true);
    setSavedNotice('');
    try {
      await saveSiteSettings({
        siteMode,
        cacheTtlSeconds,
        guiderEnabled,
        guiderVersion,
        bannerMessageEn: bannerEn,
        bannerMessageAr: bannerAr,
        githubRepo,
      });

      if (adminToken) {
        const res = await fetch('/api/admin/settings', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ siteMode, cacheTtlSeconds, githubRepo }),
        });
        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as { error?: string };
          setSavedNotice(errJson.error ?? (isAr ? 'تنسيق مستودع GitHub غير صالح.' : 'Invalid GitHub repo format.'));
          return;
        }
        await fetchTelemetry(adminToken);
      }
      await refreshSiteSettings();
      setSavedNotice(
        isAr
          ? 'تم حفظ ونشر إعدادات المنصة بنجاح.'
          : 'Platform settings saved and applied.',
      );
      setTimeout(() => setSavedNotice(''), 3000);
    } finally {
      setSavingSettings(false);
    }
  };

  const formatUptime = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${h}h ${m}m ${s}s`;
  };

  const renderServerPasscodeBox = (compact = false) => {
    const isSetup = authStatus.mode === 'uninitialized';
    return (
      <form
        onSubmit={isSetup ? handleServerSetup : handleServerLogin}
        className={compact ? 'space-y-3' : 'space-y-4'}
      >
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
            <KeyRound className="w-4 h-4 text-sky-500" />
            {isSetup
              ? isAr
                ? 'إعداد رمز المدير للخادم (للمرة الأولى)'
                : 'First-Run Server Admin Setup'
              : isAr
                ? 'دخول رمز أمان الخادم'
                : 'Server Admin Passcode Sign-In'}
          </span>
          <span className="text-[11px] font-mono text-slate-500">
            {authStatus.mode === 'env'
              ? 'ENV_SECRET'
              : authStatus.mode === 'bootstrap'
                ? 'SCRYPT_CLAIMED'
                : 'UNCLAIMED'}
          </span>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          {isSetup
            ? isAr
              ? 'أنشئ رمز أمان إداري مكوناً من 8 أحرف على الأقل لحماية مسارات الخادم والإحصائيات الحية.'
              : 'Create a strong admin passcode (minimum 8 characters). Stored in memory with per-record scrypt hashing; configure ADMIN_PASSCODE in Secrets before deploying.'
            : isAr
              ? 'أدخل رمز الأمان الإداري للوصول إلى إحصائيات الخادم وإدارة الإعدادات.'
              : 'Enter the server admin passcode to issue an in-memory Bearer token and load live server metrics.'}
        </p>

        <div className={compact ? 'grid grid-cols-1 sm:grid-cols-2 gap-2' : 'space-y-3'}>
          <input
            type="password"
            value={passcodeInput}
            onChange={(e) => setPasscodeInput(e.target.value)}
            placeholder={
              isSetup
                ? isAr
                  ? 'رمز المرور الجديد (8+ أحرف)'
                  : 'New passcode (8+ characters)'
                : isAr
                  ? 'أدخل رمز المرور الإداري'
                  : 'Enter admin passcode'
            }
            className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0b1120] border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
            autoComplete={isSetup ? 'new-password' : 'current-password'}
          />

          {isSetup && (
            <input
              type="password"
              value={confirmInput}
              onChange={(e) => setConfirmInput(e.target.value)}
              placeholder={isAr ? 'تأكيد رمز المرور' : 'Confirm passcode'}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0b1120] border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              autoComplete="new-password"
            />
          )}
        </div>

        {authError && (
          <div className="p-2 rounded bg-rose-500/10 border border-rose-500/30 text-xs text-rose-500 text-center font-medium">
            {authError}
          </div>
        )}

        <button
          type="submit"
          disabled={authBusy}
          className="w-full py-2.5 bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white rounded-lg text-xs font-semibold"
        >
          {authBusy
            ? isAr
              ? 'جاري التحقق...'
              : 'Verifying...'
            : isSetup
              ? isAr
                ? 'اعتماد رمز المدير وتفعيل الجلسة'
                : 'Claim Admin Passcode & Unlock'
              : isAr
                ? 'فتح مساحة تحكم الخادم'
                : 'Authenticate Server Admin'}
        </button>
      </form>
    );
  };

  if (!hasAccess) {
    return (
      <div className="max-w-lg mx-auto mt-10 p-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 bg-rose-500/10 text-rose-500 rounded-xl flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            {isAr ? 'مساحة عمل الإدارة الآمنة' : 'Secure Admin Workspace'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAr
              ? 'الوصول مقتصر على الحساب الإداري المعتمد أو عبر التحقق المشفر على الخادم.'
              : 'Protected by server-side scrypt verification and verified Firebase administrator credentials.'}
          </p>
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1120] space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              {isAr ? 'التحقق عبر حساب Firebase الإداري' : 'Firebase Verified Admin Account'}
            </span>
            <span className="text-[11px] font-mono text-slate-500">
              {user ? (user.emailVerified ? 'VERIFIED' : 'UNVERIFIED') : 'GUEST'}
            </span>
          </div>
          {user && !isFirebaseAdmin && (
            <div className="text-[11px] text-amber-500">
              {isAr
                ? `الحساب الحالي (${user.email}) لا يملك صلاحيات الإدارة المركزيّة.`
                : `Current account (${user.email}) does not have administrator privileges.`}
            </div>
          )}
          <button
            type="button"
            onClick={() => void signIn()}
            className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2"
          >
            <UserCheck className="w-4 h-4" />
            <span>
              {isAr ? 'تسجيل الدخول بحساب المدير (Google)' : 'Sign In with Admin Google Account'}
            </span>
          </button>
        </div>

        <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
          {renderServerPasscodeBox(false)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Admin Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-[#111827] p-5 border border-slate-200 dark:border-slate-800 rounded-xl">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-emerald-500/10 text-emerald-500 rounded-xl">
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              {isAr ? 'لوحة الإدارة والأمان المركزية' : 'Master Admin & Governance Console'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isAr
                ? 'مراقبة جلسات المستخدمين في Firebase، إحصائيات الخادم الفعلية، وإعدادات المنصة العامة.'
                : 'Live server telemetry, Firebase user profile & session monitoring, and global site configuration.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isFirebaseAdmin && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{isAr ? 'مشرف Firebase معتمد' : 'Firebase Admin Verified'}</span>
            </span>
          )}
          {adminToken && (
            <>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium bg-sky-500/10 text-sky-500 border border-sky-500/20">
                <KeyRound className="w-3.5 h-3.5" />
                <span>{isAr ? 'جلسة خادم موثقة' : 'Server Token Active'}</span>
              </span>
              <button
                type="button"
                onClick={() => void fetchTelemetry(adminToken)}
                disabled={loadingTelemetry}
                className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded text-xs hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingTelemetry ? 'animate-spin' : ''}`} />
                <span>{isAr ? 'تحديث' : 'Refresh'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleServerLogout()}
                className="inline-flex items-center gap-1 px-2.5 py-1 border border-rose-500/30 text-rose-500 rounded text-xs hover:bg-rose-500/10"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{isAr ? 'إنهاء جلسة الخادم' : 'Lock Server Session'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Optional inline server unlock if logged in via Firebase Admin only */}
      {!adminToken && (
        <div className="p-5 bg-white dark:bg-[#111827] border border-sky-500/30 rounded-xl">
          {renderServerPasscodeBox(true)}
        </div>
      )}

      {/* Live Telemetry KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#111827] p-5 border border-slate-200 dark:border-slate-800 rounded-xl space-y-1.5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">
              {isAr ? 'حسابات المستخدمين المسجلة' : 'Tracked User Profiles'}
            </span>
            <Users className="w-4 h-4 text-sky-500" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {isFirebaseAdmin ? adminProfiles.length : localSession ? 1 : 0}
          </div>
          <div className="text-[11px] text-slate-500">
            {isFirebaseAdmin
              ? isAr
                ? `${adminSessions.length} جلسة مسجلة في Firestore`
                : `${adminSessions.length} recorded Firestore sessions`
              : isAr
                ? 'فعّل حساب المشرف لعرض جميع السجلات السحابية'
                : 'Sign in as Firebase Admin for full cloud records'}
          </div>
        </div>

        <div className="bg-white dark:bg-[#111827] p-5 border border-slate-200 dark:border-slate-800 rounded-xl space-y-1.5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">
              {isAr ? 'طلبات الواجهة البرمجية (API)' : 'Server API Requests'}
            </span>
            <Activity className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {telemetry ? telemetry.apiRequestsCount.toLocaleString('en-US') : '—'}
          </div>
          <div className="text-[11px] text-emerald-500">
            {telemetry
              ? isAr
                ? `نسبة استجابة الذاكرة المخبأة ${telemetry.providersSummary.cacheHitRatePct}%`
                : `${telemetry.providersSummary.cacheHitRatePct}% Cache Hit Rate (${telemetry.providersSummary.healthy}/${telemetry.providersSummary.total} feeds)`
              : isAr
                ? 'يتطلب مصادقة الخادم لعرض العداد الحي'
                : 'Unlock server token to view live counter'}
          </div>
        </div>

        <div className="bg-white dark:bg-[#111827] p-5 border border-slate-200 dark:border-slate-800 rounded-xl space-y-1.5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">
              {isAr ? 'وقت تشغيل الخادم والاتصال' : 'Server Uptime & Markets'}
            </span>
            <Server className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-500">
            {telemetry ? formatUptime(telemetry.uptimeSeconds) : 'READY'}
          </div>
          <div className="text-[11px] text-slate-500">
            {telemetry
              ? isAr
                ? `${telemetry.marketsOpenCount}/${telemetry.totalMarketsCount} أسواق مفتوحة الآن`
                : `${telemetry.marketsOpenCount}/${telemetry.totalMarketsCount} exchanges currently open`
              : isAr
                ? 'حالة وضع التشغيل: ' + siteSettings.siteMode
                : `Configured Mode: ${siteSettings.siteMode}`}
          </div>
        </div>

        <div className="bg-white dark:bg-[#111827] p-5 border border-slate-200 dark:border-slate-800 rounded-xl space-y-1.5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">
              {isAr ? 'اتصالات البث الحي (WebSocket)' : 'Active WebSocket Clients'}
            </span>
            <Terminal className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-indigo-500">
            {telemetry ? telemetry.wsClientsActive : '—'}
          </div>
          <div className="text-[11px] text-slate-500">
            {telemetry
              ? isAr
                ? `${telemetry.stocksCount} ورقة مالية محملة بالذاكرة`
                : `${telemetry.stocksCount} primary equities cached in RAM`
              : isAr
                ? 'بث الأسعار الحي كل ثانية'
                : '1-second live telemetry stream'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: User Profiles & Live Usage Sessions */}
        <div className="lg:col-span-2 space-y-6">
          {/* Active Sessions Table */}
          <div className="bg-white dark:bg-[#111827] p-5 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-sky-500" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {isAr ? 'تتبع الجلسات والاستخدام (Firebase Sessions)' : 'Usage & Session Tracking Log'}
                </h2>
              </div>
              {isFirebaseAdmin && (
                <button
                  type="button"
                  onClick={() => void loadAdminCollections()}
                  className="text-xs text-sky-500 hover:underline flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{isAr ? 'تحديث السجلات' : 'Reload Firestore'}</span>
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-[#0b1120] text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="p-2.5 text-start font-medium">{isAr ? 'المستخدم' : 'User'}</th>
                    <th className="p-2.5 text-start font-medium">{isAr ? 'المنصة' : 'Platform'}</th>
                    <th className="p-2.5 text-start font-medium">{isAr ? 'السوق / العملة' : 'Market / Currency'}</th>
                    <th className="p-2.5 text-start font-medium">{isAr ? 'المسار النشط' : 'Active Route'}</th>
                    <th className="p-2.5 text-end font-medium">{isAr ? 'النشاط' : 'Actions'}</th>
                    <th className="p-2.5 text-end font-medium">{isAr ? 'آخر ظهور' : 'Last Seen'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(isFirebaseAdmin && adminSessions.length > 0
                    ? adminSessions
                    : localSession
                      ? [localSession]
                      : []
                  ).map((sess) => (
                    <tr key={sess.sessionId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="p-2.5 font-medium text-slate-900 dark:text-slate-100">
                        <div>{sess.userLabel}</div>
                        <div className="text-[10px] font-mono text-slate-400">{sess.sessionId}</div>
                      </td>
                      <td className="p-2.5 font-mono text-[11px]">{sess.platform}</td>
                      <td className="p-2.5 font-mono text-[11px]">
                        {sess.marketRegion} · {sess.currency} ({sess.language.toUpperCase()})
                      </td>
                      <td className="p-2.5 font-mono text-[11px] text-sky-500">{sess.activeRoute}</td>
                      <td className="p-2.5 text-end font-mono tabular-nums">{sess.actionCount}</td>
                      <td className="p-2.5 text-end font-mono text-[11px] text-slate-500">
                        {sess.lastSeenAtLabel || '—'}
                      </td>
                    </tr>
                  ))}
                  {(!isFirebaseAdmin || adminSessions.length === 0) && !localSession && (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-slate-400">
                        {isAr ? 'لا توجد جلسات مسجلة حالياً.' : 'No recorded sessions yet.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Registered User Profiles Table */}
          <div className="bg-white dark:bg-[#111827] p-5 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-emerald-500" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {isAr ? 'ملفات حسابات المستخدمين (Firebase Profiles)' : 'Registered User Profiles'}
                </h2>
              </div>
              <span className="text-xs font-mono text-slate-500">
                {adminProfiles.length} {isAr ? 'ملفات' : 'profiles'}
              </span>
            </div>

            {isFirebaseAdmin ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-[#0b1120] text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="p-2.5 text-start font-medium">{isAr ? 'الاسم' : 'Display Name'}</th>
                      <th className="p-2.5 text-start font-medium">{isAr ? 'الدور / المسمى' : 'Title'}</th>
                      <th className="p-2.5 text-start font-medium">{isAr ? 'الدولة' : 'Country'}</th>
                      <th className="p-2.5 text-start font-medium">{isAr ? 'العملة المفضلة' : 'Currency'}</th>
                      <th className="p-2.5 text-end font-medium">{isAr ? 'آخر تحديث' : 'Updated'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {adminProfiles.map((prof) => (
                      <tr key={prof.uid} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="p-2.5 font-medium text-slate-900 dark:text-slate-100">
                          <div>{prof.displayName}</div>
                          {prof.handle && <div className="text-[10px] text-slate-400">@{prof.handle}</div>}
                        </td>
                        <td className="p-2.5 text-slate-600 dark:text-slate-300">{prof.roleTitle || 'User'}</td>
                        <td className="p-2.5 text-slate-500">{prof.country || '—'}</td>
                        <td className="p-2.5 font-mono text-sky-500">{prof.preferredCurrency}</td>
                        <td className="p-2.5 text-end font-mono text-[11px] text-slate-500">
                          {prof.updatedAtLabel || '—'}
                        </td>
                      </tr>
                    ))}
                    {adminProfiles.length === 0 && (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-slate-400">
                          {isAr
                            ? 'لم يقم أي مستخدم بحفظ ملف شخصي سحابي حتى الآن.'
                            : 'No cloud user profiles saved yet.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#0b1120] text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'سجل الدخول بحساب المشرف (Google) لعرض قائمة جميع حسابات المستخدمين في قاعدة بيانات Firebase.'
                  : 'Sign in with the verified Firebase Admin Google account to inspect cloud user profiles.'}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Global Site Settings & Control */}
        <div className="bg-white dark:bg-[#111827] p-6 border border-slate-200 dark:border-slate-800 rounded-xl space-y-4 h-fit">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <Settings className="w-4 h-4 text-sky-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {isAr ? 'إعدادات الموقع العامة' : 'Global Site Settings'}
            </h2>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                {isAr ? 'حالة تشغيل المنصة' : 'Platform Operating Mode'}
              </label>
              <select
                value={siteMode}
                onChange={(e) => setSiteMode(e.target.value as 'LIVE' | 'MAINTENANCE')}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0b1120] border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              >
                <option value="LIVE">
                  {isAr ? 'وضع التشغيل المباشر (LIVE)' : 'Live Production Mode'}
                </option>
                <option value="MAINTENANCE">
                  {isAr ? 'وضع الصيانة المجدولة (MAINTENANCE)' : 'Scheduled Maintenance Banner'}
                </option>
              </select>
            </div>

            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                {isAr ? 'مدة الذاكرة المؤقتة للبيانات' : 'Market Data Cache TTL'}
              </label>
              <select
                value={cacheTtlSeconds}
                onChange={(e) => setCacheTtlSeconds(Number(e.target.value))}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0b1120] border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              >
                <option value={15}>{isAr ? '15 ثانية (تحديث فائق)' : '15 Seconds (High Frequency)'}</option>
                <option value={30}>{isAr ? '30 ثانية (متوازن)' : '30 Seconds (Balanced)'}</option>
                <option value={60}>{isAr ? '60 ثانية (اقتصادي)' : '60 Seconds (Conservative)'}</option>
                <option value={120}>{isAr ? '120 ثانية (منخفض الاستهلاك)' : '120 Seconds (Low Bandwidth)'}</option>
              </select>
            </div>

            <div className="flex items-center justify-between py-2 border-y border-slate-100 dark:border-slate-800">
              <div>
                <div className="font-medium text-slate-700 dark:text-slate-200">
                  {isAr ? 'تفعيل جولة الإرشاد التفاعلية' : 'Enable Interactive Tour'}
                </div>
                <div className="text-[11px] text-slate-400">
                  {isAr ? 'إظهار الدليل تلقائياً للمستخدمين الجدد' : 'Auto-open guide for new users & updates'}
                </div>
              </div>
              <input
                type="checkbox"
                checked={guiderEnabled}
                onChange={(e) => setGuiderEnabled(e.target.checked)}
                className="w-4 h-4 accent-sky-600"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                {isAr ? 'إصدار الدليل التفاعلي' : 'Active Guider Version'}
              </label>
              <input
                type="text"
                value={guiderVersion}
                onChange={(e) => setGuiderVersion(e.target.value)}
                maxLength={20}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0b1120] border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                {isAr ? 'رسالة الشريط العلوي (عربي)' : 'Announcement Banner (Arabic)'}
              </label>
              <input
                type="text"
                value={bannerAr}
                onChange={(e) => setBannerAr(e.target.value)}
                maxLength={200}
                placeholder={isAr ? 'رسالة إدارية اختيارية للجميع...' : 'Optional Arabic notice...'}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0b1120] border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                {isAr ? 'رسالة الشريط العلوي (إنجليزي)' : 'Announcement Banner (English)'}
              </label>
              <input
                type="text"
                value={bannerEn}
                onChange={(e) => setBannerEn(e.target.value)}
                maxLength={200}
                placeholder={isAr ? 'رسالة بالإنجليزية اختيارية...' : 'Optional English notice...'}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0b1120] border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="admin-github-repo-input"
                className="block font-medium text-slate-600 dark:text-slate-300 mb-1"
              >
                {isAr
                  ? 'مستودع GitHub لإصدارات التطبيق (.exe / .apk)'
                  : 'GitHub Releases Repository (owner/repo)'}
              </label>
              <input
                id="admin-github-repo-input"
                type="text"
                dir="ltr"
                value={githubRepo}
                onChange={(e) => setGithubRepo(e.target.value)}
                maxLength={120}
                placeholder="owner/fmip-terminal"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-[#0b1120] border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-slate-900 dark:text-white"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                {isAr
                  ? 'يربط صفحة التنزيلات (/updates) تلقائياً بإصدارات GitHub Releases الخاصة بك.'
                  : 'Connects /updates Download Center directly to your published GitHub Releases.'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleSaveAllSettings()}
              disabled={savingSettings}
              className="w-full py-2.5 bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white rounded-lg font-semibold flex items-center justify-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {savingSettings
                  ? isAr
                    ? 'جاري الحفظ...'
                    : 'Saving...'
                  : isAr
                    ? 'حفظ وتطبيق الإعدادات'
                    : 'Save & Broadcast Settings'}
              </span>
            </button>

            {savedNotice && (
              <div className="p-2 bg-emerald-500/10 text-emerald-500 rounded text-center font-semibold flex items-center justify-center gap-1.5">
                <Cpu className="w-3.5 h-3.5" />
                <span>{savedNotice}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
