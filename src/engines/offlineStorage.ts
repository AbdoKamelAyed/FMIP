// Offline Storage & PWA Caching Engine for FMIP

const CACHE_PREFIX = 'fmip_offline_v1_';

export const offlineStorage = {
  saveItem: <T>(key: string, data: T): void => {
    try {
      if (typeof window === 'undefined') return;
      localStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify({
        timestamp: Date.now(),
        data,
      }));
    } catch {
      // ignore storage limits
    }
  },

  getItem: <T>(key: string): T | null => {
    try {
      if (typeof window === 'undefined') return null;
      const raw = localStorage.getItem(`${CACHE_PREFIX}${key}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed.data as T;
    } catch {
      return null;
    }
  },

  isOffline: (): boolean => {
    if (typeof navigator === 'undefined') return false;
    return !navigator.onLine;
  },
};
