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

// Sound chime synthesizer using Web Audio API
export function playNotificationSound(): void {
  try {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const now = ctx.currentTime;

    // Harmonic two-tone fintech chime
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gainNode = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, now); // D5
    osc1.frequency.exponentialRampToValueAtTime(880, now + 0.12); // A5

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(880, now);
    osc2.frequency.exponentialRampToValueAtTime(1174.66, now + 0.18); // D6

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

// Request permission for native browser notifications
export async function requestDesktopNotificationPermission(): Promise<NotificationPermission> {
  if (!('Notification' in window)) {
    return 'denied';
  }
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

// Dispatch native OS/desktop notification
export function dispatchDesktopNotification(
  title: string,
  options?: NotificationOptions & { sound?: boolean },
): Notification | null {
  if (options?.sound !== false) {
    playNotificationSound();
  }

  if (!('Notification' in window) || Notification.permission !== 'granted') {
    return null;
  }

  try {
    const notif = new Notification(title, {
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: options?.tag || `fmip-alert-${Date.now()}`,
      silent: true, // We handle our own pleasant audio synth
      ...options,
    });

    notif.onclick = () => {
      window.focus();
      notif.close();
    };

    return notif;
  } catch {
    return null;
  }
}

const STORAGE_KEY = 'fmip_notifications_v1';

export function loadStoredNotifications(): AppNotification[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getInitialDemoNotifications();
    return JSON.parse(raw);
  } catch {
    return getInitialDemoNotifications();
  }
}

export function saveStoredNotifications(list: AppNotification[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 50)));
  } catch {
    // Ignore storage quota
  }
}

function getInitialDemoNotifications(): AppNotification[] {
  const now = new Date();
  return [
    {
      id: 'notif-1',
      title: 'Wall Street (NYSE & NASDAQ) Active',
      titleAr: 'تفعيل بورصة وول ستريت (نيويورك وناسداك)',
      body: 'Second-by-second live updates, indices (S&P 500, Dow Jones, Nasdaq 100), and SEC wires are active.',
      bodyAr: 'التحديث اللحظي المباشر، ومؤشرات ستاندرد آند بورز وداو جونز وناسداك 100 وإفصاحات هيئة الأوراق المالية نشطة الآن.',
      category: 'PLATFORM_UPDATE',
      timestamp: new Date(now.getTime() - 2 * 60 * 1000).toISOString(),
      read: false,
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
    },
    {
      id: 'notif-3',
      title: 'Platform Version 2.4.0 Released',
      titleAr: 'إطلاق إصدار المنصة 2.4.0',
      body: 'Interactive bilingual live timeline, native notifications, and PWA installation are ready.',
      bodyAr: 'الخط الزمني المباشر ثنائي اللغة، نظام الإشعارات الفوري، وتثبيت التطبيق PWA جاهز للاستخدام.',
      category: 'PLATFORM_UPDATE',
      timestamp: new Date(now.getTime() - 60 * 60 * 1000).toISOString(),
      read: true,
    },
  ];
}
