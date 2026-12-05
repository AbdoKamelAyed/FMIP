import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  ExternalLink,
  Info,
  Radio,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  AppNotification,
  dispatchDesktopNotification,
  loadStoredNotifications,
  playNotificationSound,
  requestDesktopNotificationPermission,
  saveStoredNotifications,
} from '../../utils/notificationService.ts';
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
  const { language } = useAppStore();
  const isAr = language === 'ar';

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [testSentToast, setTestSentToast] = useState<string | null>(null);

  useEffect(() => {
    const list = loadStoredNotifications();
    setNotifications(list);
    const unread = list.filter((n) => !n.read).length;
    onUnreadCountChange?.(unread);

    if ('Notification' in window) {
      setPermission(Notification.permission);
    }
  }, [onUnreadCountChange]);

  const updateNotifications = (newList: AppNotification[]) => {
    setNotifications(newList);
    saveStoredNotifications(newList);
    const unread = newList.filter((n) => !n.read).length;
    onUnreadCountChange?.(unread);
  };

  const handleRequestPermission = async () => {
    const res = await requestDesktopNotificationPermission();
    setPermission(res);
    if (res === 'granted') {
      dispatchDesktopNotification(
        isAr ? 'تم تفعيل إشعارات FMIP بنجاح!' : 'FMIP Notifications Enabled!',
        {
          body: isAr
            ? 'ستصلك الآن تنبيهات التداول اللحظية والأخبار العاجلة مباشرة.'
            : 'You will now receive second-by-second market alerts and breaking news directly.',
          sound: soundEnabled,
        },
      );
    }
  };

  const handleSendTestNotification = () => {
    if (soundEnabled) {
      playNotificationSound();
    }

    const testNotif: AppNotification = {
      id: `test-${Date.now()}`,
      title: isAr ? '🔔 تنبيه تجريبي: إشعار فوري نشط' : '🔔 Test Alert: Instant Notification Active',
      titleAr: '🔔 تنبيه تجريبي: إشعار فوري نشط',
      body: isAr
        ? 'تم التحقق من عمل نظام الإشعارات والصوت التفاعلي لأسواق وول ستريت وباقي الأسواق.'
        : 'Verified: Audio chime, in-app dispatch, and desktop notification are working seamlessly.',
      bodyAr: 'تم التحقق من عمل نظام الإشعارات والصوت التفاعلي لأسواق وول ستريت وباقي الأسواق.',
      category: 'MARKET_ALERT',
      timestamp: new Date().toISOString(),
      read: false,
    };

    const updated = [testNotif, ...notifications];
    updateNotifications(updated);

    // Also trigger native desktop notification if allowed
    dispatchDesktopNotification(testNotif.title, {
      body: testNotif.body,
      sound: false, // already played above
    });

    setTestSentToast(
      isAr
        ? 'تم إرسال إشعار تجريبي وتشغيل نغمة التنبيه بنجاح!'
        : 'Test notification sent & audio chime played successfully!',
    );
    setTimeout(() => setTestSentToast(null), 4000);
  };

  const markAllAsRead = () => {
    const updated = notifications.map((n) => ({ ...n, read: true }));
    updateNotifications(updated);
  };

  const clearAll = () => {
    updateNotifications([]);
  };

  if (!isOpen) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
      <div className="relative w-full max-w-lg bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] text-slate-800 dark:text-slate-100">
        {/* Header */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-sky-500/15 text-sky-400">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold flex items-center gap-2">
                <span>{isAr ? 'مركز التنبيهات والإشعارات اللحظية' : 'Live Notification Center'}</span>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-rose-500 text-white rounded-full">
                    {unreadCount} {isAr ? 'جديد' : 'new'}
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'إشعارات ثانية بثانية للأخبار العاجلة، أحداث الأسواق والتحديثات'
                  : 'Second-by-second alerts for breaking market news & system updates'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Permission & Control Strip */}
        <div className="p-3 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-slate-500 dark:text-slate-400">
              {isAr ? 'إشعارات المتصفح:' : 'Browser Notifications:'}
            </span>
            {permission === 'granted' ? (
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-500">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {isAr ? 'مفعلة' : 'Enabled'}
              </span>
            ) : (
              <button
                type="button"
                onClick={handleRequestPermission}
                className="px-2 py-0.5 font-medium text-[11px] bg-sky-600 hover:bg-sky-500 text-white rounded shadow-sm"
              >
                {isAr ? 'تفعيل الإشعارات' : 'Enable Permission'}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={`p-1.5 rounded border text-[11px] flex items-center gap-1 ${
                soundEnabled
                  ? 'border-sky-500/40 text-sky-400 bg-sky-500/10'
                  : 'border-slate-300 dark:border-slate-700 text-slate-400'
              }`}
              title={soundEnabled ? 'Audio chime enabled' : 'Audio chime muted'}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="text-[10px]">{isAr ? 'نغمة التنبيه' : 'Chime'}</span>
            </button>

            <button
              type="button"
              onClick={handleSendTestNotification}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded shadow-sm transition"
            >
              <Send className="w-3 h-3" />
              <span>{isAr ? 'تجربة إشعار فوري' : 'Test Notification'}</span>
            </button>
          </div>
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
                onClick={handleSendTestNotification}
                className="text-sky-400 underline hover:text-sky-300"
              >
                {isAr ? 'اضغط لإرسال إشعار تجريبي' : 'Click here to send a test notification'}
              </button>
            </div>
          ) : (
            notifications.map((notif) => (
              <div
                key={notif.id}
                className={`p-3 rounded-lg transition-all space-y-1 ${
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
              </div>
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
