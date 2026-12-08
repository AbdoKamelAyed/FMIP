import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  LogIn,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  UserCircle2,
  UserPlus,
  X,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore.ts';
import { useFirebase } from '../../contexts/FirebaseContext.tsx';
import { SUPPORTED_CURRENCIES } from '../../utils/currencyConverter.ts';
import type { DisplayCurrency } from '../../shared/types.ts';

interface AccountProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AccountProfileModal: React.FC<AccountProfileModalProps> = ({ isOpen, onClose }) => {
  const { language, currency, setCurrency } = useAppStore();
  const isAr = language === 'ar';
  const {
    user,
    userProfile,
    signIn,
    registerWithEmail,
    signInWithEmail,
    resendVerificationEmail,
    refreshAuthUser,
    logout,
    saveUserProfile,
  } = useFirebase();

  const [authTab, setAuthTab] = useState<'SIGNIN' | 'REGISTER'>('REGISTER');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');

  const [displayName, setDisplayName] = useState(userProfile?.displayName ?? user?.displayName ?? '');
  const [handle, setHandle] = useState(userProfile?.handle ?? '');
  const [country, setCountry] = useState(userProfile?.country ?? 'Egypt');
  const [roleTitle, setRoleTitle] = useState(userProfile?.roleTitle ?? (isAr ? 'مستثمر' : 'Investor'));
  const [bio, setBio] = useState(userProfile?.bio ?? '');
  const [preferredCurrency, setPreferredCurrency] = useState<DisplayCurrency>(
    userProfile?.preferredCurrency ?? currency,
  );
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setDisplayName(userProfile?.displayName ?? user?.displayName ?? '');
    setHandle(userProfile?.handle ?? '');
    setCountry(userProfile?.country ?? 'Egypt');
    setRoleTitle(userProfile?.roleTitle ?? (isAr ? 'مستثمر' : 'Investor'));
    setBio(userProfile?.bio ?? '');
    setPreferredCurrency(userProfile?.preferredCurrency ?? currency);
    setAuthError('');
    setAuthSuccess('');
    setProfileSaved(false);
    setProfileError('');
  }, [isOpen, userProfile, user, currency, isAr]);

  if (!isOpen) return null;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    if (!email.trim() || password.length < 6) {
      setAuthError(
        isAr
          ? 'يرجى إدخال بريد إلكتروني صحيح وكلمة مرور لا تقل عن 6 أحرف.'
          : 'Please enter a valid email and a password of at least 6 characters.',
      );
      return;
    }
    setAuthLoading(true);
    try {
      if (authTab === 'REGISTER') {
        const res = await registerWithEmail(email, password, regName || email.split('@')[0]);
        setAuthSuccess(
          res.verificationSent
            ? isAr
              ? 'تم إنشاء الحساب وإرسال رابط التفعيل إلى بريدك الإلكتروني.'
              : 'Account created! A verification link has been sent to your email.'
            : isAr
              ? 'تم إنشاء الحساب محلياً. يرجى تأكيد البريد الإلكتروني لتفعيل المزامنة السحابية.'
              : 'Account created. Please verify your email to enable cloud sync.',
        );
      } else {
        await signInWithEmail(email, password);
        setAuthSuccess(isAr ? 'تم تسجيل الدخول بنجاح.' : 'Signed in successfully.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed')) {
        setAuthError(
          isAr
            ? 'تسجيل البريد/كلمة المرور غير مفعّل في مشروع Firebase حالياً. يمكنك الدخول فوراً عبر Google أو تفعيل Email/Password من Firebase Console.'
            : 'Email/Password sign-in is not yet enabled in Firebase Console. Use Google Sign-In below or enable Email/Password in Firebase Auth.',
        );
      } else if (msg.includes('email-already-in-use')) {
        setAuthError(isAr ? 'هذا البريد مسجّل بالفعل، انتقل لتسجيل الدخول.' : 'This email is already registered.');
      } else {
        setAuthError(msg);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');
    if (!displayName.trim()) {
      setProfileError(isAr ? 'يرجى كتابة الاسم الظاهر.' : 'Display name is required.');
      return;
    }
    try {
      await saveUserProfile({
        displayName,
        handle,
        country,
        roleTitle,
        bio,
        preferredCurrency,
      });
      setCurrency(preferredCurrency);
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 2500);
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? 'الحساب والملف الشخصي' : 'Account & User Profile'}
    >
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-[#0F172A]">
          <div className="flex items-center gap-2.5">
            <UserCircle2 className="w-5 h-5 text-sky-500" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {isAr ? 'حسابي والملف الشخصي' : 'My Account & User Profile'}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'أنشئ حسابك، فعّل المزامنة السحابية عبر Firebase، وحدد عملتك المفضلة.'
                  : 'Create an account, sync preferences via Firebase, and customize your currency profile.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
            aria-label={isAr ? 'إغلاق نافذة الحساب' : 'Close profile modal'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 text-xs">
          {/* Authentication Status Card */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1120] space-y-3">
            {user ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white">
                      {user.displayName || userProfile?.displayName || user.email}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 ${
                        user.emailVerified
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : 'bg-amber-500/15 text-amber-500'
                      }`}
                    >
                      <ShieldCheck className="w-3 h-3" />
                      {user.emailVerified
                        ? isAr
                          ? 'موثّق ومتزامن'
                          : 'Verified & Synced'
                        : isAr
                          ? 'بانتظار تفعيل البريد'
                          : 'Verification Pending'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">{user.email}</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!user.emailVerified && (
                    <>
                      <button
                        type="button"
                        onClick={() => void resendVerificationEmail()}
                        className="px-2.5 py-1.5 rounded border border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 inline-flex items-center gap-1"
                      >
                        <MailCheck className="w-3.5 h-3.5" />
                        {isAr ? 'إعادة إرسال التفعيل' : 'Resend Link'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void refreshAuthUser()}
                        className="px-2.5 py-1.5 rounded border border-sky-500/40 text-sky-600 dark:text-sky-400 hover:bg-sky-500/10 inline-flex items-center gap-1"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        {isAr ? 'تحديث الحالة' : 'Check Verified'}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 font-medium"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    {isAr ? 'تسجيل الخروج' : 'Sign Out'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAuthTab('REGISTER')}
                      className={`px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 ${
                        authTab === 'REGISTER'
                          ? 'bg-sky-600 text-white'
                          : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      {isAr ? 'إنشاء حساب جديد' : 'Create Account'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthTab('SIGNIN')}
                      className={`px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 ${
                        authTab === 'SIGNIN'
                          ? 'bg-sky-600 text-white'
                          : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      {isAr ? 'تسجيل الدخول' : 'Sign In'}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => void signIn()}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                  >
                    {isAr ? 'دخول سريع عبر Google' : 'Continue with Google'}
                  </button>
                </div>

                <form onSubmit={handleAuthSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {authTab === 'REGISTER' && (
                    <input
                      type="text"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder={isAr ? 'الاسم الكامل' : 'Full Name'}
                      className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827]"
                    />
                  )}
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={isAr ? 'البريد الإلكتروني' : 'Email Address'}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827]"
                  />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isAr ? 'كلمة المرور (6+ أحرف)' : 'Password (6+ chars)'}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827]"
                  />
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="sm:col-span-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold disabled:opacity-50"
                  >
                    {authLoading
                      ? isAr
                        ? 'جاري التنفيذ...'
                        : 'Processing...'
                      : authTab === 'REGISTER'
                        ? isAr
                          ? 'إنشاء الحساب بالبريد الإلكتروني'
                          : 'Create Account with Email'
                        : isAr
                          ? 'تسجيل الدخول بالبريد'
                          : 'Sign In with Email'}
                  </button>
                </form>

                {authError && <p className="text-rose-500 font-medium">{authError}</p>}
                {authSuccess && <p className="text-emerald-500 font-medium">{authSuccess}</p>}
              </div>
            )}
          </div>

          {/* Profile Customization Form */}
          <form onSubmit={handleProfileSave} className="space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isAr ? 'بيانات الملف الشخصي' : 'User Profile Details'}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-slate-500">{isAr ? 'الاسم الظاهر' : 'Display Name'}</span>
                <input
                  type="text"
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={isAr ? 'مثال: أحمد محمد' : 'e.g. Alex Morgan'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120]"
                />
              </label>

              <label className="space-y-1">
                <span className="text-slate-500">{isAr ? 'المعرّف المختصر' : 'Handle'}</span>
                <input
                  type="text"
                  maxLength={40}
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="investor_egx"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120]"
                />
              </label>

              <label className="space-y-1">
                <span className="text-slate-500">{isAr ? 'الدولة' : 'Country'}</span>
                <input
                  type="text"
                  maxLength={60}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120]"
                />
              </label>

              <label className="space-y-1">
                <span className="text-slate-500">{isAr ? 'الصفة / الاهتمام' : 'Role / Focus'}</span>
                <input
                  type="text"
                  maxLength={80}
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                  placeholder={isAr ? 'مستثمر أسهم ومعادن' : 'Equities & Gold Analyst'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120]"
                />
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="text-slate-500">{isAr ? 'العملة المفضلة في الملف' : 'Preferred Display Currency'}</span>
                <select
                  value={preferredCurrency}
                  onChange={(e) => setPreferredCurrency(e.target.value as DisplayCurrency)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120] font-semibold"
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} · {isAr ? c.nameAr : c.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="text-slate-500">{isAr ? 'نبذة مختصرة' : 'Short Bio'}</span>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder={
                    isAr
                      ? 'اهتماماتك في الأسهم أو الذهب أو الأسواق العالمية...'
                      : 'Notes on your market strategy, sectors, or preferred exchanges...'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1120]"
                />
              </label>
            </div>

            {profileError && <p className="text-rose-500 font-medium">{profileError}</p>}

            <div className="flex items-center justify-between gap-3 pt-2">
              {profileSaved ? (
                <span className="text-emerald-500 font-semibold inline-flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" />
                  {isAr ? 'تم حفظ الملف الشخصي بنجاح' : 'Profile saved successfully'}
                </span>
              ) : (
                <span className="text-[11px] text-slate-400">
                  {user?.emailVerified
                    ? isAr
                      ? 'يتم الحفظ تلقائياً في سحابة Firebase.'
                      : 'Syncs directly to your verified Firebase profile.'
                    : isAr
                      ? 'محفوظ محلياً؛ سجل الدخول بحساب موثق للمزامنة.'
                      : 'Saved locally; sign in with a verified account for cloud sync.'}
                </span>
              )}
              <button
                type="submit"
                className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-lg font-bold"
              >
                {isAr ? 'حفظ الملف الشخصي' : 'Save Profile'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
