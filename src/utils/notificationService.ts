export type NotificationCategory = 'MARKET_ALERT' | 'BREAKING_NEWS' | 'PLATFORM_UPDATE' | 'PRICE_SURGE';

export interface AppNotification {
  id: string;
  title: string;
  titleAr: string;
  body: string;
  bodyAr: string;
  category: NotificationCategory;
  timestamp: string;
  read: boolean;
  link?: string;
  data?: Record<string, unknown>;
}

export interface NotificationPrefs {
  soundEnabled: boolean;
  autoBreakingNews: boolean;
  autoMarketAlerts: boolean;
}

export const NOTIFICATION_CHANGED_EVENT = 'fmip:notifications-changed';
const STORAGE_KEY = 'fmip_notifications_v1';
const PREFS_STORAGE_KEY = 'fmip_notification_prefs_v1';

const DEFAULT_PREFS: NotificationPrefs = {
  soundEnabled: true,
  autoBreakingNews: true,
  autoMarketAlerts: true,
};

function resolveAssetBase(explicitBase?: string): string {
  if (explicitBase) {
    return explicitBase.endsWith('/') ? explicitBase : `${explicitBase}/`;
  }
  const metaBase = (import.meta as unknown as { env?: { BASE_URL?: string } })?.env?.BASE_URL;
  if (metaBase) {
    return metaBase.endsWith('/') ? metaBase : `${metaBase}/`;
  }
  if (typeof window !== 'undefined' && /^\/fmip(\/|$)/i.test(window.location.pathname)) {
    return `${window.location.pathname.slice(0, 5)}/`;
  }
  return '/';
}

export function buildNotificationPayload(
  input: {
    title: string;
    body?: string;
    tag?: string;
    url?: string;
    requireInteraction?: boolean;
  },
  baseUrl?: string,
): {
  title: string;
  options: NotificationOptions & { vibrate?: number[]; renotify?: boolean };
} {
  const base = resolveAssetBase(baseUrl);
  const rawUrl = input.url || '/';
  const normalizedTarget = rawUrl.startsWith('http')
    ? rawUrl
    : `${base}${rawUrl.replace(/^\/+/, '')}`;

  return {
    title: input.title,
    options: {
      body: input.body ?? '',
      icon: `${base}pwa-192x192.png`,
      badge: `${base}favicon-32x32.png`,
      tag: input.tag || `fmip-alert-${Date.now()}`,
      renotify: true,
      requireInteraction: input.requireInteraction ?? false,
      vibrate: [140, 60, 140],
      data: { url: normalizedTarget },
      silent: false,
    },
  };
}

// Sound chime synthesizer using Web Audio API
export function playNotificationSound(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gainNode = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, now);
    osc1.frequency.exponentialRampToValueAtTime(880, now + 0.12);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(880, now);
    osc2.frequency.exponentialRampToValueAtTime(1174.66, now + 0.18);

    gainNode.gain.setValueAtTime(0.001, now);
    gainNode.gain.linearRampToValueAtTime(0.2, now + 0.04);
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    osc1.connect(gainNode);
    osc2.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now + 0.05);
    osc1.stop(now + 0.36);
    osc2.stop(now + 0.36);
  } catch {
    // Ignore audio autoplay restrictions gracefully
  }
}

export function loadNotificationPrefs(): NotificationPrefs {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_PREFS };
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<NotificationPrefs>) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveNotificationPrefs(prefs: NotificationPrefs): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export async function getActiveNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  const base = resolveAssetBase();
  try {
    const existing = await navigator.serviceWorker.getRegistration(base);
    if (existing?.active) return existing;

    const ready = await Promise.race<ServiceWorkerRegistration | null>([
      navigator.serviceWorker.ready,
      new Promise((resolve) => setTimeout(() => resolve(null), 900)),
    ]);
    if (ready?.active) return ready;

    // Fallback registration for environments where VitePWA SW isn't yet controlling the page
    const reg = await navigator.serviceWorker.register(`${base}sw-notifications.js`, {
      scope: base,
    });
    if (reg.active) return reg;

    const sw = reg.installing || reg.waiting;
    if (sw) {
      await Promise.race([
        new Promise<void>((resolve) => {
          sw.addEventListener('statechange', () => {
            if (sw.state === 'activated') resolve();
          });
        }),
        new Promise<void>((resolve) => setTimeout(resolve, 1500)),
      ]);
    }
    return reg;
  } catch {
    return null;
  }
}

// Request permission for native Android & desktop notifications + ensure SW is ready
export async function requestDesktopNotificationPermission(): Promise<NotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'denied';
  }
  void getActiveNotificationServiceWorker();
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    const perm = await Notification.requestPermission();
    return perm;
  } catch {
    return Notification.permission;
  }
}

export interface DispatchNotificationOptions extends NotificationOptions {
  sound?: boolean;
  url?: string;
}

// Dispatch native OS notification: uses ServiceWorkerRegistration.showNotification() (required on Android Chrome!)
// with fallback to window.Notification on desktop browsers without SW support.
export async function dispatchDesktopNotification(
  title: string,
  options?: DispatchNotificationOptions,
): Promise<boolean> {
  if (options?.sound !== false) {
    playNotificationSound();
  }

  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
    return false;
  }

  const built = buildNotificationPayload({
    title,
    body: options?.body,
    tag: options?.tag,
    url: options?.url,
    requireInteraction: options?.requireInteraction,
  });

  const mergedOptions: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
    ...built.options,
    ...options,
    data: {
      ...(built.options.data as Record<string, unknown>),
      ...(options?.data as Record<string, unknown> | undefined),
    },
  };

  try {
    const reg = await getActiveNotificationServiceWorker();
    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(title, mergedOptions);
      return true;
    }
  } catch {
    // Fallback to Notification constructor below on desktop
  }

  try {
    const notif = new Notification(title, {
      ...mergedOptions,
      silent: true,
    });
    notif.onclick = () => {
      window.focus();
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}

export async function pushAppNotificationAndDispatch(
  input: Omit<AppNotification, 'id' | 'timestamp' | 'read'> & { id?: string; timestamp?: string },
  opts?: { sound?: boolean; dispatchNative?: boolean },
): Promise<AppNotification> {
  const item: AppNotification = {
    id: input.id || `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: input.timestamp || new Date().toISOString(),
    read: false,
    title: input.title,
    titleAr: input.titleAr || input.title,
    body: input.body,
    bodyAr: input.bodyAr || input.body,
    category: input.category,
    link: input.link,
    data: input.data,
  };

  const current = loadStoredNotifications();
  const updated = [item, ...current.filter((n) => n.id !== item.id)].slice(0, 50);
  saveStoredNotifications(updated);

  if (opts?.dispatchNative !== false) {
    await dispatchDesktopNotification(item.title, {
      body: item.body,
      tag: `fmip-${item.category.toLowerCase()}`,
      url: item.link || '/',
      sound: opts?.sound,
    });
  } else if (opts?.sound) {
    playNotificationSound();
  }

  return item;
}

export function loadStoredNotifications(): AppNotification[] {
  if (typeof localStorage === 'undefined') return getInitialDemoNotifications();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getInitialDemoNotifications();
    return JSON.parse(raw);
  } catch {
    return getInitialDemoNotifications();
  }
}

export function saveStoredNotifications(list: AppNotification[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 50)));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(NOTIFICATION_CHANGED_EVENT));
    }
  } catch {
    // Ignore storage quota
  }
}

function getInitialDemoNotifications(): AppNotification[] {
  const now = new Date();
  return [
    {
      id: 'notif-1',
      title: 'Wall Street & 9 Global Markets Live',
      titleAr: 'تفعيل وول ستريت والأسواق الـ 9 العالمية مباشرة',
      body: 'Second-by-second live feeds, 9-market merged watchlists, and Android PWA push updates are active.',
      bodyAr: 'التحديث اللحظي المباشر، قوائم المتابعة المدمجة للأسواق الـ 9، وإشعارات أندرويد نشطة الآن.',
      category: 'PLATFORM_UPDATE',
      timestamp: new Date(now.getTime() - 2 * 60 * 1000).toISOString(),
      read: false,
      link: '/watchlists',
    },
    {
      id: 'notif-2',
      title: '30+ Verified News Sources per Market',
      titleAr: 'أكثر من 30 مصدراً إخبارياً موثوقاً لكل سوق',
      body: 'Global financial media, domestic market wires, and official central banks/regulators connected.',
      bodyAr: 'ربط وكالات الأنباء العالمية والصحف المالية المحلية والهيئات الرقابية والبنوك المركزية.',
      category: 'BREAKING_NEWS',
      timestamp: new Date(now.getTime() - 15 * 60 * 1000).toISOString(),
      read: false,
      link: '/news',
    },
    {
      id: 'notif-3',
      title: 'Platform Version 2.6.0 Released',
      titleAr: 'إطلاق إصدار المنصة 2.6.0',
      body: 'Universal 10-currency engine, fullscreen online APK, downloadable post-close reports, and live notifications active.',
      bodyAr: 'محرك العملات العشر، تطبيق أندرويد بكامل الشاشة، تقارير الإغلاق القابلة للتنزيل، والإشعارات اللحظية نشطة.',
      category: 'PLATFORM_UPDATE',
      timestamp: new Date(now.getTime() - 60 * 60 * 1000).toISOString(),
      read: true,
      link: '/updates',
    },
  ];
}

export interface SurgeItemInput {
  symbol: string;
  code?: string;
  name?: string;
  changePercent: number;
  close: number;
  currency?: string;
}

export function evaluateMarketTickSurges(
  stocks: SurgeItemInput[],
  lastNotifiedMap: Map<string, number>,
  thresholdPct = 3.0,
  cooldownMs = 60_000,
): { symbol: string; changePercent: number; isRally: boolean; titleEn: string; titleAr: string; bodyEn: string; bodyAr: string } | null {
  const now = Date.now();
  const sorted = [...stocks].sort((a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent));

  for (const item of sorted) {
    if (Math.abs(item.changePercent) < thresholdPct) continue;
    const lastTime = lastNotifiedMap.get(item.symbol) ?? 0;
    if (now - lastTime < cooldownMs) continue;

    const isRally = item.changePercent > 0;
    const code = item.code || item.symbol;
    const sign = isRally ? '+' : '';
    const pctStr = `${sign}${item.changePercent.toFixed(2)}%`;

    const titleEn = isRally ? `🚀 ${code} Price Surge (${pctStr})` : `🔻 ${code} Sharp Pullback (${pctStr})`;
    const titleAr = isRally ? `🚀 صعود قوي لسهم ${code} (${pctStr})` : `🔻 هبوط حاد لسهم ${code} (${pctStr})`;
    const bodyEn = `${item.name || code} is trading at ${item.close} ${item.currency || ''} with high intraday momentum.`;
    const bodyAr = `يتداول ${item.name || code} حالياً عند ${item.close} ${item.currency || ''} وسط زخم تداول ملحوظ.`;

    lastNotifiedMap.set(item.symbol, now);
    return { symbol: item.symbol, changePercent: item.changePercent, isRally, titleEn, titleAr, bodyEn, bodyAr };
  }
  return null;
}

export async function dispatchClosingReportNotification(
  region: string,
  date: string,
  isAr = false,
): Promise<void> {
  const title = isAr
    ? `📑 تقرير الإغلاق اليومي لسوق ${region} جاهز للتنزيل`
    : `📑 ${region} Daily Closing Report Ready for Download`;
  const body = isAr
    ? `تم إعداد تقرير جلسة ${date} الشامل لكافة الأسهم والمعادن والسيولة وأخبار السوق.`
    : `Full all-stocks table, spot metals, liquidity flows & news wrap for ${date} are ready.`;

  await pushAppNotificationAndDispatch(
    {
      title,
      titleAr: title,
      body,
      bodyAr: body,
      category: 'MARKET_ALERT',
      link: '/reports',
    },
    { sound: true },
  );
}

export async function sendImmediateTestAlert(isAr = false): Promise<boolean> {
  const title = isAr ? '🔔 تنبيه FMIP: إشعارات النظام نشطة' : '🔔 FMIP Alert: System Notifications Active';
  const body = isAr
    ? 'تم التحقق من تشغيل خدمة الإشعارات على جهازك بكفاءة مع التنبيه الصوتي والاهتزاز.'
    : 'System notifications verified with audio chime and vibration on your device.';

  await pushAppNotificationAndDispatch(
    {
      title,
      titleAr: title,
      body,
      bodyAr: body,
      category: 'PLATFORM_UPDATE',
      link: '/',
    },
    { sound: true },
  );
  return true;
}

