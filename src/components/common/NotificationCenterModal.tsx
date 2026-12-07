import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  Newspaper,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
  TrendingUp,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AppNotification,
  getActiveNotificationServiceWorker,
  loadNotificationPrefs,
  loadStoredNotifications,
  NOTIFICATION_CHANGED_EVENT,
  NotificationPrefs,
  playNotificationSound,
  pushAppNotificationAndDispatch,
  requestDesktopNotificationPermission,
  saveNotificationPrefs,
  saveStoredNotifications,
} from '../../utils/notificationService.ts';
import { INTERNATIONAL_MARKETS } from '../../data/internationalMarketsData.ts';
import { useAppStore } from '../../store/useAppStore.ts';

interface NotificationCenterProps {
  isOpen: boolean;
  onClose: () => void;
  onUnreadCountChange?: (count: number) => void;
}

export const NotificationCenterModal: React.FC<NotificationCenterProps> = ({
  isOpen,
  onClose,
  onUnreadCountChange,
}) => {
  const navigate = useNavigate();
  const { language, marketRegion, liveTicks, overview, regionSnapshot, news, stocks } = useAppStore();
  const isAr = language === 'ar';

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [swReady, setSwReady] = useState<boolean>(false);
  const [prefs, setPrefs] = useState<NotificationPrefs>(() => loadNotificationPrefs());
  const [testSentToast, setTestSentToast] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState<boolean>(false);
  const [customTitle, setCustomTitle] = useState<string>('');
  const [customBody, setCustomBody] = useState<string>('');
  const [customTarget, setCustomTarget] = useState<string>('/');

  const refreshState = () => {
    const list = loadStoredNotifications();
    setNotifications(list);
    onUnreadCountChange?.(list.filter((n) => !n.read).length);
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermission(Notification.permission);
    }
  };

  useEffect(() => {
    refreshState();
    void getActiveNotificationServiceWorker().then((reg) => {
      setSwReady(Boolean(reg));
    });
    const onChanged = () => refreshState();
    window.addEventListener(NOTIFICATION_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(NOTIFICATION_CHANGED_EVENT, onChanged);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (isOpen) {
      refreshState();
      void getActiveNotificationServiceWorker().then((reg) => {
        setSwReady(Boolean(reg));
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const updateNotifications = (newList: AppNotification[]) => {
    setNotifications(newList);
    saveStoredNotifications(newList);
    onUnreadCountChange?.(newList.filter((n) => !n.read).length);
  };

  const updatePrefs = (patch: Partial<NotificationPrefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    saveNotificationPrefs(next);
  };

  const showToast = (msg: string) => {
    setTestSentToast(msg);
    setTimeout(() => setTestSentToast(null), 4000);
  };

  const handleRequestPermission = async () => {
    const res = await requestDesktopNotificationPermission();
    setPermission(res);
    const reg = await getActiveNotificationServiceWorker();
    setSwReady(Boolean(reg));
    if (res === 'granted') {
      await pushAppNotificationAndDispatch(
        {
          title: isAr ? 'تم تفعيل إشعارات FMIP للأندرويد بنجاح!' : 'FMIP Android & Desktop Notifications Enabled!',
          titleAr: 'تم تفعيل إشعارات FMIP للأندرويد بنجاح!',
          body: isAr
            ? 'ستصلك الآن تنبيهات التداول اللحظية والأخبار العاجلة مباشرة عبر عامل الخدمة.'
            : 'Live market updates and breaking news will now be delivered via Service Worker notifications.',
          bodyAr: 'ستصلك الآن تنبيهات التداول اللحظية والأخبار العاجلة مباشرة عبر عامل الخدمة.',
          category: 'PLATFORM_UPDATE',
          link: '/',
        },
        { sound: prefs.soundEnabled },
      );
      showToast(isAr ? 'تم تفعيل الإشعارات وعامل الخدمة بنجاح!' : 'Notifications & Service Worker enabled!');
    }
  };

  const handleSendTestNotification = async () => {
    if (permission === 'default') {
      const res = await requestDesktopNotificationPermission();
      setPermission(res);
    }

    await pushAppNotificationAndDispatch(
      {
        title: isAr ? '🔔 تنبيه تجريبي: إشعار FMIP نشط' : '🔔 Test Alert: FMIP Notification Active',
        titleAr: '🔔 تنبيه تجريبي: إشعار FMIP نشط',
        body: isAr
          ? 'تم إرسال الإشعار عبر Service Worker بنجاح مع دعم الاهتزاز ونغمة التنبيه على أندرويد.'
          : 'Dispatched via Service Worker with vibration and audio chime for Android & desktop.',
        bodyAr: 'تم إرسال الإشعار عبر Service Worker بنجاح مع دعم الاهتزاز ونغمة التنبيه على أندرويد.',
        category: 'MARKET_ALERT',
        link: '/',
      },
      { sound: prefs.soundEnabled },
    );

    showToast(
      isAr
        ? 'تم إرسال الإشعار بنجاح عبر عامل الخدمة!'
        : 'Notification dispatched via Service Worker successfully!',
    );
  };

  const handleSendLiveMarketPulse = async () => {
    if (permission === 'default') {
      const res = await requestDesktopNotificationPermission();
      setPermission(res);
    }
    const profile = INTERNATIONAL_MARKETS[marketRegion];
    const idxTick = liveTicks?.indices?.[marketRegion];
    const idxPrice =
      idxTick?.price ??
      (marketRegion === 'EGX'
        ? overview?.egx30Latest?.close ?? profile.mainIndexClose
        : regionSnapshot?.mainIndexClose ?? profile.mainIndexClose);
    const idxPct =
      idxTick?.changePct ??
      (marketRegion === 'EGX'
        ? overview?.egx0Feed?.indices?.[0]?.dayPct ?? 0
        : regionSnapshot?.mainIndexChangePct ?? profile.mainIndexChangePct);
    const leader = [...stocks].sort((a, b) => b.changePercent - a.changePercent)[0];
    const topNews = news[0]?.title;

    const sign = idxPct >= 0 ? '+' : '';
    const titleEn = `${profile.flag} ${profile.mainIndexName}: ${idxPrice.toLocaleString('en-US', { maximumFractionDigits: 2 })} (${sign}${idxPct.toFixed(2)}%)`;
    const bodyEn = [
      leader ? `Top Mover: ${leader.code} (${leader.changePercent >= 0 ? '+' : ''}${leader.changePercent.toFixed(2)}%)` : null,
      topNews ? `Wire: ${topNews}` : null,
    ]
      .filter(Boolean)
      .join(' · ') || `${profile.countryName} live session update ready in FMIP.`;

    await pushAppNotificationAndDispatch(
      {
        title: titleEn,
        titleAr: titleEn,
        body: bodyEn,
        bodyAr: bodyEn,
        category: 'PRICE_SURGE',
        link: '/reports',
      },
      { sound: prefs.soundEnabled },
    );
    showToast(
      isAr
        ? `تم إرسال نبض سوق ${marketRegion} إلى إشعارات الجهاز!`
        : `Sent live ${marketRegion} market update notification!`,
    );
  };

  const handleSendCustomUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = customTitle.trim();
    const body = customBody.trim();
    if (!title && !body) return;

    if (permission === 'default') {
      const res = await requestDesktopNotificationPermission();
      setPermission(res);
    }

    await pushAppNotificationAndDispatch(
      {
        title: title || (isAr ? 'تحديث سوق FMIP' : 'FMIP Market Update'),
        titleAr: title || 'تحديث سوق FMIP',
        body: body || title,
        bodyAr: body || title,
        category: 'PLATFORM_UPDATE',
        link: customTarget,
      },
      { sound: prefs.soundEnabled },
    );

    setCustomTitle('');
    setCustomBody('');
    setComposerOpen(false);
    showToast(
      isAr
        ? 'تم إرسال إشعار التحديث المخصص إلى أندرويد!'
        : 'Custom Android/PWA update notification dispatched!',
    );
  };

  const markAllAsRead = () => {
    const updated = notifications.map((n) => ({ ...n, read: true }));
    updateNotifications(updated);
  };

  const clearAll = () => {
    updateNotifications([]);
  };

  const handleNotificationClick = (notif: AppNotification) => {
    const updated = notifications.map((n) => (n.id === notif.id ? { ...n, read: true } : n));
    updateNotifications(updated);
    if (notif.link) {
      navigate(notif.link);
      onClose();
    }
  };

  if (!isOpen) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
      <div className="relative w-full max-w-lg bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] text-slate-800 dark:text-slate-100">
        {/* Header */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-sky-500/15 text-sky-400">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold flex items-center gap-2 flex-wrap">
                <span>{isAr ? 'مركز إشعارات أندرويد والتنبيهات اللحظية' : 'Android & Live Notification Center'}</span>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-rose-500 text-white rounded-full">
                    {unreadCount} {isAr ? 'جديد' : 'new'}
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Smartphone className="w-3 h-3 text-emerald-500 shrink-0" />
                <span>
                  {swReady
                    ? isAr
                      ? 'عامل الخدمة نشط لإشعارات أندرويد وسطح المكتب'
                      : 'Service Worker active · Android & Desktop push ready'
                    : isAr
                      ? 'جارٍ تهيئة قناة إشعارات أندرويد...'
                      : 'Preparing Android Service Worker channel...'}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Permission & Control Strip */}
        <div className="p-3 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-slate-500 dark:text-slate-400">
                {isAr ? 'إذن الإشعارات:' : 'OS Permission:'}
              </span>
              {permission === 'granted' ? (
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-500 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {isAr ? 'مفعلة' : 'Granted'}
                </span>
              ) : permission === 'denied' ? (
                <span className="font-mono text-[11px] text-rose-500">
                  {isAr ? 'محظورة من إعدادات المتصفح' : 'Blocked (enable in browser site settings)'}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleRequestPermission()}
                  className="px-2.5 py-1 font-medium text-[11px] bg-sky-600 hover:bg-sky-500 text-white rounded shadow-sm"
                >
                  {isAr ? 'تفعيل إشعارات أندرويد' : 'Enable Android Notifications'}
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => updatePrefs({ soundEnabled: !prefs.soundEnabled })}
                className={`p-1.5 rounded border text-[11px] flex items-center gap-1 ${
                  prefs.soundEnabled
                    ? 'border-sky-500/40 text-sky-400 bg-sky-500/10'
                    : 'border-slate-300 dark:border-slate-700 text-slate-400'
                }`}
                title={prefs.soundEnabled ? 'Audio chime enabled' : 'Audio chime muted'}
              >
                {prefs.soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span className="text-[10px]">{isAr ? 'نغمة' : 'Chime'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleSendTestNotification()}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded shadow-sm transition"
              >
                <Send className="w-3 h-3" />
                <span>{isAr ? 'اختبار إشعار' : 'Test Alert'}</span>
              </button>
            </div>
          </div>

          {/* Quick Update Actions + Auto-Push Toggles */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70 dark:border-slate-800/80">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={prefs.autoBreakingNews}
                  onChange={(e) => updatePrefs({ autoBreakingNews: e.target.checked })}
                  className="accent-sky-500 rounded"
                />
                <Newspaper className="w-3 h-3 text-rose-400" />
                <span>{isAr ? 'تحديثات الأخبار تلقائياً' : 'Auto News Push'}</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={prefs.autoMarketAlerts}
                  onChange={(e) => updatePrefs({ autoMarketAlerts: e.target.checked })}
                  className="accent-sky-500 rounded"
                />
                <TrendingUp className="w-3 h-3 text-emerald-400" />
                <span>{isAr ? 'تنبيهات السوق تلقائياً' : 'Auto Market Alerts'}</span>
              </label>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleSendLiveMarketPulse()}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-sky-500/40 bg-sky-500/10 text-sky-400 hover:bg-sky-500/20"
              >
                <Sparkles className="w-3 h-3" />
                <span>{isAr ? 'إرسال تحديث السوق الآن' : 'Send Market Update'}</span>
              </button>
              <button
                type="button"
                onClick={() => setComposerOpen((v) => !v)}
                className="px-2 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {composerOpen ? (isAr ? 'إخفاء' : 'Hide') : isAr ? 'إشعار مخصص' : 'Custom Update'}
              </button>
            </div>
          </div>

          {/* Custom Android Notification Update Composer */}
          {composerOpen && (
            <form
              onSubmit={(e) => void handleSendCustomUpdate(e)}
              className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] space-y-2"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder={isAr ? 'عنوان الإشعار...' : 'Update title (e.g. COMI Target Hit)...'}
                  className="sm:col-span-2 px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
                <select
                  aria-label="Notification destination route"
                  value={customTarget}
                  onChange={(e) => setCustomTarget(e.target.value)}
                  className="px-2 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                >
                  <option value="/">{isAr ? 'لوحة السوق' : 'Overview'}</option>
                  <option value="/news">{isAr ? 'الأخبار العاجلة' : 'Breaking News'}</option>
                  <option value="/stocks">{isAr ? 'الأسهم' : 'Stocks'}</option>
                  <option value="/watchlists">{isAr ? 'قائمة المتابعة' : 'Watchlists'}</option>
                  <option value="/reports">{isAr ? 'التقارير اليومية' : 'Daily Reports'}</option>
                  <option value="/shariah">{isAr ? 'الأسهم الشرعية' : 'AAOIFI Shariah'}</option>
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customBody}
                  onChange={(e) => setCustomBody(e.target.value)}
                  placeholder={isAr ? 'نص تحديث الإشعار...' : 'Notification update message...'}
                  className="flex-1 px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white rounded"
                >
                  <Send className="w-3 h-3" />
                  <span>{isAr ? 'إرسال' : 'Send'}</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Toast confirmation */}
        {testSentToast && (
          <div className="p-2.5 bg-emerald-500/15 border-b border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2 animate-in fade-in">
            <CheckCheck className="w-4 h-4 shrink-0" />
            <span>{testSentToast}</span>
          </div>
        )}

        {/* Notifications List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 p-2">
          {notifications.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400 space-y-2">
              <Bell className="w-8 h-8 mx-auto opacity-30" />
              <p>{isAr ? 'لا توجد إشعارات حالياً' : 'No notifications yet'}</p>
              <button
                type="button"
                onClick={() => void handleSendTestNotification()}
                className="text-sky-400 underline hover:text-sky-300"
              >
                {isAr ? 'اضغط لإرسال إشعار تجريبي' : 'Click here to send a test notification'}
              </button>
            </div>
          ) : (
            notifications.map((notif) => (
              <button
                key={notif.id}
                type="button"
                onClick={() => handleNotificationClick(notif)}
                className={`w-full text-start p-3 rounded-lg transition-all space-y-1 ${
                  notif.read
                    ? 'hover:bg-slate-50 dark:hover:bg-slate-800/30 opacity-80'
                    : 'bg-sky-500/5 hover:bg-sky-500/10 border-s-2 border-sky-500'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-1.5 py-0.5 rounded uppercase font-semibold ${
                        notif.category === 'MARKET_ALERT'
                          ? 'bg-amber-500/20 text-amber-400'
                          : notif.category === 'BREAKING_NEWS'
                            ? 'bg-rose-500/20 text-rose-400'
                            : notif.category === 'PLATFORM_UPDATE'
                              ? 'bg-purple-500/20 text-purple-400'
                              : 'bg-emerald-500/20 text-emerald-400'
                      }`}
                    >
                      {notif.category}
                    </span>
                    <span>{new Date(notif.timestamp).toLocaleTimeString()}</span>
                  </div>
                  {!notif.read && (
                    <span className="w-2 h-2 rounded-full bg-sky-500 animate-pulse" />
                  )}
                </div>

                <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {isAr ? notif.titleAr || notif.title : notif.title}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {isAr ? notif.bodyAr || notif.body : notif.body}
                </p>
              </button>
            ))
          )}
        </div>

        {/* Footer controls */}
        {notifications.length > 0 && (
          <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={markAllAsRead}
              className="text-slate-500 dark:text-slate-400 hover:text-sky-400 flex items-center gap-1 text-[11px]"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>{isAr ? 'تحديد الكل كمقروء' : 'Mark all as read'}</span>
            </button>
            <button
              type="button"
              onClick={clearAll}
              className="text-rose-500 hover:text-rose-400 flex items-center gap-1 text-[11px]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isAr ? 'مسح السجل' : 'Clear all'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
