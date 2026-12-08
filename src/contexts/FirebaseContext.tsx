import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase.ts';
import { normalizeDisplayCurrency } from '../utils/currencyConverter.ts';
import type {
  DisplayCurrency,
  LanguageCode,
  MarketRegion,
  PortfolioItemInput,
  ScannerRuleSet,
  ThemeMode,
  TransactionRecord,
  ViewMode,
} from '../shared/types.ts';

export interface WatchlistDoc {
  id: string;
  name: string;
  symbols: string[];
}

export interface SavedScanDoc extends ScannerRuleSet {
  id: string;
  name: string;
}

export interface SavedReportDoc {
  id: string;
  title: string;
  reportType: string;
  symbol: string;
  summary: string;
  createdAtLabel: string;
}

export interface UserProfileDoc {
  uid: string;
  displayName: string;
  handle: string;
  country: string;
  roleTitle: string;
  bio: string;
  preferredCurrency: DisplayCurrency;
  role: 'USER';
  updatedAtLabel?: string;
}

export interface UserSessionDoc {
  sessionId: string;
  userId: string;
  userLabel: string;
  marketRegion: MarketRegion;
  currency: DisplayCurrency;
  language: LanguageCode;
  platform: 'WEB' | 'ELECTRON' | 'ANDROID_APK';
  activeRoute: string;
  actionCount: number;
  startedAtLabel: string;
  lastSeenAtLabel: string;
}

export interface SiteSettingsDoc {
  siteMode: 'LIVE' | 'MAINTENANCE';
  cacheTtlSeconds: number;
  guiderEnabled: boolean;
  guiderVersion: string;
  bannerMessageEn: string;
  bannerMessageAr: string;
  githubRepo: string;
  updatedAtLabel?: string;
}

export const DEFAULT_SITE_SETTINGS: SiteSettingsDoc = {
  siteMode: 'LIVE',
  cacheTtlSeconds: 30,
  guiderEnabled: true,
  guiderVersion: 'v2.6',
  bannerMessageEn: '',
  bannerMessageAr: '',
  githubRepo: '',
};

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  isFirebaseAdmin: boolean;
  signIn: () => Promise<void>;
  registerWithEmail: (email: string, password: string, displayName: string) => Promise<{ verificationSent: boolean }>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshAuthUser: () => Promise<void>;
  logout: () => Promise<void>;
  userProfile: UserProfileDoc | null;
  saveUserProfile: (profile: Omit<UserProfileDoc, 'uid' | 'role' | 'updatedAtLabel'>) => Promise<void>;
  siteSettings: SiteSettingsDoc;
  saveSiteSettings: (settings: Omit<SiteSettingsDoc, 'updatedAtLabel'>) => Promise<void>;
  refreshSiteSettings: () => Promise<void>;
  trackSessionActivity: (state: {
    marketRegion: MarketRegion;
    currency: DisplayCurrency;
    language: LanguageCode;
    activeRoute: string;
  }) => void;
  adminProfiles: UserProfileDoc[];
  adminSessions: UserSessionDoc[];
  loadAdminCollections: () => Promise<void>;
  watchlists: WatchlistDoc[];
  portfolios: PortfolioItemInput[];
  transactions: TransactionRecord[];
  savedScans: SavedScanDoc[];
  savedReports: SavedReportDoc[];
  saveWatchlist: (wl: WatchlistDoc) => Promise<void>;
  deleteWatchlist: (id: string) => Promise<void>;
  savePortfolio: (pf: PortfolioItemInput) => Promise<void>;
  addTransaction: (tx: Omit<TransactionRecord, 'id'>) => Promise<void>;
  deleteTransaction: (portfolioId: string, txId: string) => Promise<void>;
  saveScannerPreset: (scan: SavedScanDoc) => Promise<void>;
  saveReportSnapshot: (rep: Omit<SavedReportDoc, 'id' | 'createdAtLabel'>) => Promise<void>;
  syncUserPreferences: (prefs: {
    language: LanguageCode;
    theme: ThemeMode;
    viewMode: ViewMode;
    currency: DisplayCurrency;
    defaultSymbol: string;
  }) => Promise<void>;
}

export const GLOBAL_MERGED_WATCHLIST_PRESET: WatchlistDoc = {
  id: 'global-merged-leaders',
  name: 'Global 9-Market Merged',
  symbols: [
    'COMI.EGX',
    'TMGH.EGX',
    'ADIB.EGX',
    'AAPL.US',
    'NVDA.US',
    '2222.SR',
    '1120.SR',
    'EMAAR.DFM',
    '300750.SZ',
    '0700.HK',
    '7203.T',
    'RELIANCE.NS',
    'AZN.L',
  ],
};

const DEFAULT_WATCHLISTS: WatchlistDoc[] = [
  GLOBAL_MERGED_WATCHLIST_PRESET,
  {
    id: 'egx30-core',
    name: 'EGX30 Core Leaders',
    symbols: ['COMI.EGX', 'TMGH.EGX', 'ETEL.EGX', 'ABUK.EGX', 'FWRY.EGX', 'EFID.EGX'],
  },
  {
    id: 'shariah-focus',
    name: 'EGX33 Shariah Focus',
    symbols: ['ADIB.EGX', 'MFPC.EGX', 'ORAS.EGX', 'AMOC.EGX', 'SKPC.EGX'],
  },
];

const DEFAULT_PORTFOLIOS: PortfolioItemInput[] = [
  {
    id: 'egx-research-model',
    name: 'EGX Core Research Portfolio',
    baseCurrency: 'EGP',
    cashBalance: 150000,
    benchmarkSymbol: 'EGX30.INDX',
  },
];

const DEFAULT_TRANSACTIONS: TransactionRecord[] = [
  {
    id: 'tx-comi-1',
    portfolioId: 'egx-research-model',
    symbol: 'COMI.EGX',
    side: 'BUY',
    quantity: 1200,
    price: 82.5,
    fees: 180,
    currency: 'EGP',
    executedAt: '2026-03-15',
    notes: 'Core banking exposure',
  },
  {
    id: 'tx-tmgh-1',
    portfolioId: 'egx-research-model',
    symbol: 'TMGH.EGX',
    side: 'BUY',
    quantity: 1500,
    price: 58.0,
    fees: 160,
    currency: 'EGP',
    executedAt: '2026-04-10',
    notes: 'Real estate leader allocation',
  },
  {
    id: 'tx-abuk-1',
    portfolioId: 'egx-research-model',
    symbol: 'ABUK.EGX',
    side: 'BUY',
    quantity: 1400,
    price: 63.2,
    fees: 140,
    currency: 'EGP',
    executedAt: '2026-05-20',
    notes: 'Fertilizers & FX hedge',
  },
  {
    id: 'tx-comi-div',
    portfolioId: 'egx-research-model',
    symbol: 'COMI.EGX',
    side: 'DIVIDEND',
    quantity: 1200,
    price: 6.0,
    fees: 0,
    currency: 'EGP',
    executedAt: '2026-04-07',
    notes: '2026 cash dividend',
  },
];

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 64) || `id_${Date.now()}`;
}

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function detectClientPlatform(): 'WEB' | 'ELECTRON' | 'ANDROID_APK' {
  if (typeof window === 'undefined') return 'WEB';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('electron') || (window as unknown as { fmipDesktop?: unknown }).fmipDesktop) {
    return 'ELECTRON';
  }
  if (ua.includes('wv') || window.matchMedia('(display-mode: standalone)').matches && ua.includes('android')) {
    return 'ANDROID_APK';
  }
  return 'WEB';
}

const ADMIN_EMAIL = 'abdokamel200514@gmail.com';

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [userProfile, setUserProfile] = useState<UserProfileDoc | null>(() =>
    readLocal<UserProfileDoc | null>('fmip_local_profile', null),
  );
  const [siteSettings, setSiteSettings] = useState<SiteSettingsDoc>(() =>
    readLocal<SiteSettingsDoc>('fmip_site_settings', DEFAULT_SITE_SETTINGS),
  );
  const [adminProfiles, setAdminProfiles] = useState<UserProfileDoc[]>([]);
  const [adminSessions, setAdminSessions] = useState<UserSessionDoc[]>([]);

  const sessionIdRef = useRef<string>('');
  if (!sessionIdRef.current) {
    try {
      const existing = sessionStorage.getItem('fmip_session_id');
      if (existing && /^[a-zA-Z0-9_\-]+$/.test(existing)) {
        sessionIdRef.current = existing;
      } else {
        const created = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        sessionStorage.setItem('fmip_session_id', created);
        sessionIdRef.current = created;
      }
    } catch {
      sessionIdRef.current = `sess_${Date.now()}`;
    }
  }
  const sessionCreatedRef = useRef<boolean>(false);
  const lastSessionWriteMsRef = useRef<number>(0);
  const sessionActionsRef = useRef<number>(1);
  const lastTrackedRouteRef = useRef<string>('');

  const [watchlists, setWatchlists] = useState<WatchlistDoc[]>(() => {
    const saved = readLocal<WatchlistDoc[]>('fmip_watchlists', DEFAULT_WATCHLISTS);
    const dismissed = localStorage.getItem('fmip_merged_wl_dismissed') === '1';
    if (!dismissed && !saved.some((w) => w.id === GLOBAL_MERGED_WATCHLIST_PRESET.id)) {
      return [GLOBAL_MERGED_WATCHLIST_PRESET, ...saved];
    }
    return saved;
  });
  const [portfolios, setPortfolios] = useState<PortfolioItemInput[]>(() =>
    readLocal('fmip_portfolios', DEFAULT_PORTFOLIOS),
  );
  const [transactions, setTransactions] = useState<TransactionRecord[]>(() =>
    readLocal('fmip_transactions', DEFAULT_TRANSACTIONS),
  );
  const [savedScans, setSavedScans] = useState<SavedScanDoc[]>(() =>
    readLocal('fmip_scans', []),
  );
  const [savedReports, setSavedReports] = useState<SavedReportDoc[]>(() =>
    readLocal('fmip_reports', []),
  );

  const isFirebaseAdmin = Boolean(
    user && user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL,
  );

  const refreshSiteSettings = useCallback(async () => {
    try {
      const snap = await getDoc(doc(db, 'siteSettings', 'global'));
      if (snap.exists()) {
        const d = snap.data();
        const next: SiteSettingsDoc = {
          siteMode: d.siteMode === 'MAINTENANCE' ? 'MAINTENANCE' : 'LIVE',
          cacheTtlSeconds: Number(d.cacheTtlSeconds ?? 30),
          guiderEnabled: typeof d.guiderEnabled === 'boolean' ? d.guiderEnabled : true,
          guiderVersion: String(d.guiderVersion ?? 'v2.6'),
          bannerMessageEn: String(d.bannerMessageEn ?? ''),
          bannerMessageAr: String(d.bannerMessageAr ?? ''),
          githubRepo: String(d.githubRepo ?? ''),
          updatedAtLabel: d.updatedAt?.toDate
            ? d.updatedAt.toDate().toISOString().slice(0, 16).replace('T', ' ')
            : undefined,
        };
        setSiteSettings(next);
        localStorage.setItem('fmip_site_settings', JSON.stringify(next));
      }
    } catch {
      // keep local cached site settings on transient offline state
    }
  }, []);

  useEffect(() => {
    void refreshSiteSettings();
  }, [refreshSiteSettings]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Load user profile once when verified user authenticates
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;
    let active = true;
    void (async () => {
      try {
        const ref = doc(db, 'userProfiles', user.uid);
        const snap = await getDoc(ref);
        if (!active) return;
        if (snap.exists()) {
          const d = snap.data();
          const prof: UserProfileDoc = {
            uid: user.uid,
            displayName: String(d.displayName ?? user.displayName ?? 'Investor'),
            handle: String(d.handle ?? ''),
            country: String(d.country ?? 'Egypt'),
            roleTitle: String(d.roleTitle ?? 'Market Analyst'),
            bio: String(d.bio ?? ''),
            preferredCurrency: normalizeDisplayCurrency(d.preferredCurrency, 'EGP'),
            role: 'USER',
            updatedAtLabel: d.updatedAt?.toDate
              ? d.updatedAt.toDate().toISOString().slice(0, 16).replace('T', ' ')
              : undefined,
          };
          setUserProfile(prof);
          localStorage.setItem('fmip_local_profile', JSON.stringify(prof));
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `userProfiles/${user.uid}`);
      }
    })();
    return () => {
      active = false;
    };
  }, [authReady, user]);

  // Firestore real-time listeners when authenticated & verified
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;

    const wlQ = query(collection(db, 'watchlists'), where('userId', '==', user.uid));
    const unsubWl = onSnapshot(
      wlQ,
      (snap) => {
        if (!snap.empty) {
          setWatchlists(
            snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                name: String(data.name ?? 'Watchlist'),
                symbols: Array.isArray(data.symbols) ? data.symbols.map(String) : [],
              };
            }),
          );
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'watchlists'),
    );

    const pfQ = query(collection(db, 'portfolios'), where('userId', '==', user.uid));
    const unsubPf = onSnapshot(
      pfQ,
      (snap) => {
        if (!snap.empty) {
          setPortfolios(
            snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                name: String(data.name ?? 'Portfolio'),
                baseCurrency: normalizeDisplayCurrency(data.baseCurrency, 'EGP'),
                cashBalance: Number(data.cashBalance ?? 0),
                benchmarkSymbol: String(data.benchmarkSymbol ?? 'EGX30.INDX'),
              };
            }),
          );
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'portfolios'),
    );

    const scanQ = query(collection(db, 'savedScans'), where('userId', '==', user.uid));
    const unsubScan = onSnapshot(
      scanQ,
      (snap) => {
        setSavedScans(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              name: String(data.name ?? 'Scan'),
              universe: (data.universe as SavedScanDoc['universe']) ?? 'ALL',
              sector: String(data.sector ?? 'ALL'),
              minChangePct: Number(data.minChangePct ?? -100),
              maxPe: Number(data.maxPe ?? 0),
              minRelVol: Number(data.minRelVol ?? 0),
              aboveEma50: Boolean(data.aboveEma50),
              aboveEma200: Boolean(data.aboveEma200),
              minYieldPct: Number(data.minYieldPct ?? 0),
            };
          }),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'savedScans'),
    );

    const repQ = query(collection(db, 'reports'), where('userId', '==', user.uid));
    const unsubRep = onSnapshot(
      repQ,
      (snap) => {
        setSavedReports(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              title: String(data.title ?? ''),
              reportType: String(data.reportType ?? 'DAILY_MARKET'),
              symbol: String(data.symbol ?? ''),
              summary: String(data.summary ?? ''),
              createdAtLabel: data.createdAt?.toDate
                ? data.createdAt.toDate().toISOString().slice(0, 16).replace('T', ' ')
                : new Date().toISOString().slice(0, 16),
            };
          }),
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reports'),
    );

    return () => {
      unsubWl();
      unsubPf();
      unsubScan();
      unsubRep();
    };
  }, [authReady, user]);

  // Listen to transactions of active portfolios when signed in
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || portfolios.length === 0) return;
    const activePf = portfolios[0];
    const txPath = `portfolios/${activePf.id}/transactions`;
    const txQ = query(
      collection(db, txPath),
      where('userId', '==', user.uid),
      where('portfolioId', '==', activePf.id),
    );
    const unsub = onSnapshot(
      txQ,
      (snap) => {
        if (!snap.empty) {
          setTransactions(
            snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                portfolioId: String(data.portfolioId ?? activePf.id),
                symbol: String(data.symbol ?? ''),
                side: (data.side as TransactionRecord['side']) ?? 'BUY',
                quantity: Number(data.quantity ?? 0),
                price: Number(data.price ?? 0),
                fees: Number(data.fees ?? 0),
                currency: normalizeDisplayCurrency(data.currency, 'EGP'),
                executedAt: String(data.executedAt ?? '2026-12-02'),
                notes: String(data.notes ?? ''),
              };
            }),
          );
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, txPath),
    );
    return () => unsub();
  }, [authReady, user, portfolios]);

  const signIn = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const registerWithEmail = async (email: string, password: string, displayName: string) => {
    const cleanEmail = email.trim();
    const cleanName = displayName.trim().slice(0, 80) || 'Investor';
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    await updateProfile(cred.user, { displayName: cleanName });
    let verificationSent = false;
    try {
      await sendEmailVerification(cred.user);
      verificationSent = true;
    } catch {
      verificationSent = false;
    }
    const localProf: UserProfileDoc = {
      uid: cred.user.uid,
      displayName: cleanName,
      handle: cleanEmail.split('@')[0].replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 40),
      country: 'Egypt',
      roleTitle: 'Investor',
      bio: '',
      preferredCurrency: 'EGP',
      role: 'USER',
    };
    setUserProfile(localProf);
    localStorage.setItem('fmip_local_profile', JSON.stringify(localProf));
    setUser({ ...cred.user });
    return { verificationSent };
  };

  const signInWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const resendVerificationEmail = async () => {
    if (auth.currentUser && !auth.currentUser.emailVerified) {
      await sendEmailVerification(auth.currentUser);
    }
  };

  const refreshAuthUser = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    setUser(auth.currentUser ? ({ ...auth.currentUser } as User) : null);
  };

  const logout = async () => {
    await signOut(auth);
  };

  const saveUserProfile = async (
    profile: Omit<UserProfileDoc, 'uid' | 'role' | 'updatedAtLabel'>,
  ) => {
    const uid = user?.uid ?? 'local_guest';
    const clean: UserProfileDoc = {
      uid,
      displayName: profile.displayName.trim().slice(0, 80) || 'Investor',
      handle: profile.handle.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 40),
      country: profile.country.trim().slice(0, 60),
      roleTitle: profile.roleTitle.trim().slice(0, 80),
      bio: profile.bio.trim().slice(0, 500),
      preferredCurrency: normalizeDisplayCurrency(profile.preferredCurrency, 'EGP'),
      role: 'USER',
      updatedAtLabel: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };
    setUserProfile(clean);
    localStorage.setItem('fmip_local_profile', JSON.stringify(clean));

    if (user && user.emailVerified) {
      try {
        await updateProfile(user, { displayName: clean.displayName });
      } catch {
        // non-critical Auth profile display update
      }
      const ref = doc(db, 'userProfiles', user.uid);
      try {
        const existingSnap = await getDoc(ref);
        if (existingSnap.exists()) {
          await updateDoc(ref, {
            displayName: clean.displayName,
            handle: clean.handle,
            country: clean.country,
            roleTitle: clean.roleTitle,
            bio: clean.bio,
            preferredCurrency: clean.preferredCurrency,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            uid: user.uid,
            displayName: clean.displayName,
            handle: clean.handle,
            country: clean.country,
            roleTitle: clean.roleTitle,
            bio: clean.bio,
            preferredCurrency: clean.preferredCurrency,
            role: 'USER',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `userProfiles/${user.uid}`);
      }
    }
  };

  const saveSiteSettings = async (settings: Omit<SiteSettingsDoc, 'updatedAtLabel'>) => {
    const clean: SiteSettingsDoc = {
      siteMode: settings.siteMode === 'MAINTENANCE' ? 'MAINTENANCE' : 'LIVE',
      cacheTtlSeconds: Math.min(3600, Math.max(10, Math.round(settings.cacheTtlSeconds))),
      guiderEnabled: Boolean(settings.guiderEnabled),
      guiderVersion: settings.guiderVersion.trim().slice(0, 20) || 'v2.6',
      bannerMessageEn: settings.bannerMessageEn.trim().slice(0, 200),
      bannerMessageAr: settings.bannerMessageAr.trim().slice(0, 200),
      githubRepo: (settings.githubRepo ?? '').trim().slice(0, 120),
      updatedAtLabel: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };
    setSiteSettings(clean);
    localStorage.setItem('fmip_site_settings', JSON.stringify(clean));

    if (isFirebaseAdmin && user) {
      try {
        await setDoc(doc(db, 'siteSettings', 'global'), {
          siteMode: clean.siteMode,
          cacheTtlSeconds: clean.cacheTtlSeconds,
          guiderEnabled: clean.guiderEnabled,
          guiderVersion: clean.guiderVersion,
          bannerMessageEn: clean.bannerMessageEn,
          bannerMessageAr: clean.bannerMessageAr,
          githubRepo: clean.githubRepo,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'siteSettings/global');
      }
    }
  };

  const trackSessionActivity = useCallback(
    (state: {
      marketRegion: MarketRegion;
      currency: DisplayCurrency;
      language: LanguageCode;
      activeRoute: string;
    }) => {
      if (state.activeRoute !== lastTrackedRouteRef.current) {
        lastTrackedRouteRef.current = state.activeRoute;
        sessionActionsRef.current += 1;
      }
      const nowMs = Date.now();
      const elapsedMs = nowMs - lastSessionWriteMsRef.current;
      // Save local telemetry entry cleanly
      try {
        const localSess: UserSessionDoc = {
          sessionId: sessionIdRef.current,
          userId: user?.uid ?? 'local_guest',
          userLabel:
            userProfile?.displayName ||
            user?.displayName ||
            (user?.email ? user.email.split('@')[0] : 'Local Session'),
          marketRegion: state.marketRegion,
          currency: state.currency,
          language: state.language,
          platform: detectClientPlatform(),
          activeRoute: state.activeRoute.slice(0, 120) || '/',
          actionCount: sessionActionsRef.current,
          startedAtLabel: new Date().toISOString().slice(0, 16).replace('T', ' '),
          lastSeenAtLabel: new Date().toISOString().slice(0, 16).replace('T', ' '),
        };
        localStorage.setItem('fmip_current_session', JSON.stringify(localSess));
      } catch {
        // ignore storage errors
      }

      if (!authReady || !user || !user.emailVerified) return;
      if (sessionCreatedRef.current && elapsedMs < 60_000) return;

      lastSessionWriteMsRef.current = nowMs;
      const sessId = sanitizeId(sessionIdRef.current);
      const userLabel = (
        userProfile?.displayName ||
        user.displayName ||
        user.email?.split('@')[0] ||
        'Verified User'
      ).slice(0, 80);
      const ref = doc(db, 'sessions', sessId);

      void (async () => {
        try {
          if (!sessionCreatedRef.current) {
            const existing = await getDoc(ref);
            sessionCreatedRef.current = true;
            if (!existing.exists()) {
              await setDoc(ref, {
                sessionId: sessId,
                userId: user.uid,
                userLabel,
                marketRegion: state.marketRegion,
                currency: state.currency,
                language: state.language,
                platform: detectClientPlatform(),
                activeRoute: state.activeRoute.slice(0, 120) || '/',
                actionCount: Math.max(1, sessionActionsRef.current),
                startedAt: serverTimestamp(),
                lastSeenAt: serverTimestamp(),
              });
              return;
            }
          }
          await updateDoc(ref, {
            userLabel,
            marketRegion: state.marketRegion,
            currency: state.currency,
            language: state.language,
            platform: detectClientPlatform(),
            activeRoute: state.activeRoute.slice(0, 120) || '/',
            actionCount: Math.max(1, sessionActionsRef.current),
            lastSeenAt: serverTimestamp(),
          });
        } catch {
          // non-blocking session heartbeat
        }
      })();
    },
    [authReady, user, userProfile?.displayName],
  );

  const loadAdminCollections = useCallback(async () => {
    if (!isFirebaseAdmin) return;
    try {
      const [profSnap, sessSnap] = await Promise.all([
        getDocs(query(collection(db, 'userProfiles'), limit(50))),
        getDocs(query(collection(db, 'sessions'), orderBy('lastSeenAt', 'desc'), limit(50))),
      ]);
      setAdminProfiles(
        profSnap.docs.map((d) => {
          const data = d.data();
          return {
            uid: d.id,
            displayName: String(data.displayName ?? 'User'),
            handle: String(data.handle ?? ''),
            country: String(data.country ?? ''),
            roleTitle: String(data.roleTitle ?? ''),
            bio: String(data.bio ?? ''),
            preferredCurrency: normalizeDisplayCurrency(data.preferredCurrency, 'EGP'),
            role: 'USER',
            updatedAtLabel: data.updatedAt?.toDate
              ? data.updatedAt.toDate().toISOString().slice(0, 16).replace('T', ' ')
              : '',
          };
        }),
      );
      setAdminSessions(
        sessSnap.docs.map((d) => {
          const data = d.data();
          return {
            sessionId: d.id,
            userId: String(data.userId ?? ''),
            userLabel: String(data.userLabel ?? 'User'),
            marketRegion: (data.marketRegion as MarketRegion) ?? 'EGX',
            currency: normalizeDisplayCurrency(data.currency, 'EGP'),
            language: data.language === 'ar' ? 'ar' : 'en',
            platform: (data.platform as UserSessionDoc['platform']) ?? 'WEB',
            activeRoute: String(data.activeRoute ?? '/'),
            actionCount: Number(data.actionCount ?? 1),
            startedAtLabel: data.startedAt?.toDate
              ? data.startedAt.toDate().toISOString().slice(0, 16).replace('T', ' ')
              : '',
            lastSeenAtLabel: data.lastSeenAt?.toDate
              ? data.lastSeenAt.toDate().toISOString().slice(0, 16).replace('T', ' ')
              : '',
          };
        }),
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'userProfiles|sessions');
    }
  }, [isFirebaseAdmin]);

  const saveWatchlist = async (wl: WatchlistDoc) => {
    const id = sanitizeId(wl.id);
    const clean: WatchlistDoc = {
      id,
      name: wl.name.slice(0, 80),
      symbols: wl.symbols.slice(0, 50),
    };
    const next = watchlists.some((w) => w.id === id)
      ? watchlists.map((w) => (w.id === id ? clean : w))
      : [...watchlists, clean];
    setWatchlists(next);
    localStorage.setItem('fmip_watchlists', JSON.stringify(next));

    if (user && user.emailVerified) {
      const path = `watchlists/${id}`;
      try {
        await setDoc(doc(db, 'watchlists', id), {
          userId: user.uid,
          name: clean.name,
          symbols: clean.symbols,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    }
  };

  const deleteWatchlist = async (id: string) => {
    if (id === GLOBAL_MERGED_WATCHLIST_PRESET.id) {
      localStorage.setItem('fmip_merged_wl_dismissed', '1');
    }
    const next = watchlists.filter((w) => w.id !== id);
    setWatchlists(next);
    localStorage.setItem('fmip_watchlists', JSON.stringify(next));
    if (user && user.emailVerified) {
      try {
        await deleteDoc(doc(db, 'watchlists', sanitizeId(id)));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `watchlists/${id}`);
      }
    }
  };

  const savePortfolio = async (pf: PortfolioItemInput) => {
    const id = sanitizeId(pf.id);
    const clean: PortfolioItemInput = {
      id,
      name: pf.name.slice(0, 80),
      baseCurrency: normalizeDisplayCurrency(pf.baseCurrency, 'EGP'),
      cashBalance: Math.max(0, pf.cashBalance),
      benchmarkSymbol: pf.benchmarkSymbol.slice(0, 24),
    };
    const next = portfolios.some((p) => p.id === id)
      ? portfolios.map((p) => (p.id === id ? clean : p))
      : [...portfolios, clean];
    setPortfolios(next);
    localStorage.setItem('fmip_portfolios', JSON.stringify(next));

    if (user && user.emailVerified) {
      try {
        await setDoc(doc(db, 'portfolios', id), {
          userId: user.uid,
          name: clean.name,
          baseCurrency: clean.baseCurrency,
          cashBalance: clean.cashBalance,
          benchmarkSymbol: clean.benchmarkSymbol,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `portfolios/${id}`);
      }
    }
  };

  const addTransaction = async (tx: Omit<TransactionRecord, 'id'>) => {
    const txId = sanitizeId(`tx_${Date.now()}`);
    const pfId = sanitizeId(tx.portfolioId);
    const rec: TransactionRecord = {
      ...tx,
      id: txId,
      portfolioId: pfId,
      currency: normalizeDisplayCurrency(tx.currency, 'EGP'),
    };
    const next = [...transactions, rec];
    setTransactions(next);
    localStorage.setItem('fmip_transactions', JSON.stringify(next));

    if (user && user.emailVerified) {
      const pf = portfolios.find((p) => p.id === pfId) ?? DEFAULT_PORTFOLIOS[0];
      await savePortfolio({ ...pf, id: pfId });
      try {
        await setDoc(doc(db, 'portfolios', pfId, 'transactions', txId), {
          portfolioId: pfId,
          userId: user.uid,
          symbol: tx.symbol.slice(0, 24),
          side: tx.side,
          quantity: Math.max(0.0001, tx.quantity),
          price: Math.max(0, tx.price),
          fees: Math.max(0, tx.fees),
          currency: rec.currency,
          executedAt: tx.executedAt.slice(0, 10),
          notes: tx.notes.slice(0, 300),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `portfolios/${pfId}/transactions/${txId}`);
      }
    }
  };

  const deleteTransaction = async (portfolioId: string, txId: string) => {
    const next = transactions.filter((t) => t.id !== txId);
    setTransactions(next);
    localStorage.setItem('fmip_transactions', JSON.stringify(next));
    if (user && user.emailVerified) {
      try {
        await deleteDoc(doc(db, 'portfolios', sanitizeId(portfolioId), 'transactions', sanitizeId(txId)));
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.DELETE,
          `portfolios/${portfolioId}/transactions/${txId}`,
        );
      }
    }
  };

  const saveScannerPreset = async (scan: SavedScanDoc) => {
    const id = sanitizeId(scan.id);
    const next = [...savedScans.filter((s) => s.id !== id), { ...scan, id }];
    setSavedScans(next);
    localStorage.setItem('fmip_scans', JSON.stringify(next));
    if (user && user.emailVerified) {
      try {
        await setDoc(doc(db, 'savedScans', id), {
          userId: user.uid,
          name: scan.name.slice(0, 80),
          universe: scan.universe,
          sector: scan.sector.slice(0, 80),
          minChangePct: scan.minChangePct,
          maxPe: scan.maxPe,
          minRelVol: scan.minRelVol,
          aboveEma50: scan.aboveEma50,
          aboveEma200: scan.aboveEma200,
          minYieldPct: scan.minYieldPct,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `savedScans/${id}`);
      }
    }
  };

  const saveReportSnapshot = async (rep: Omit<SavedReportDoc, 'id' | 'createdAtLabel'>) => {
    const id = sanitizeId(`rep_${Date.now()}`);
    const entry: SavedReportDoc = {
      ...rep,
      id,
      createdAtLabel: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };
    const next = [entry, ...savedReports];
    setSavedReports(next);
    localStorage.setItem('fmip_reports', JSON.stringify(next));
    if (user && user.emailVerified) {
      try {
        await setDoc(doc(db, 'reports', id), {
          userId: user.uid,
          title: rep.title.slice(0, 160),
          reportType: rep.reportType,
          symbol: rep.symbol.slice(0, 24),
          summary: rep.summary.slice(0, 4000),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `reports/${id}`);
      }
    }
  };

  const syncUserPreferences = async (prefs: {
    language: LanguageCode;
    theme: ThemeMode;
    viewMode: ViewMode;
    currency: DisplayCurrency;
    defaultSymbol: string;
  }) => {
    if (!user || !user.emailVerified) return;
    const ref = doc(db, 'users', user.uid);
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          language: prefs.language,
          theme: prefs.theme,
          viewMode: prefs.viewMode,
          currency: normalizeDisplayCurrency(prefs.currency, 'EGP'),
          defaultSymbol: prefs.defaultSymbol.slice(0, 24) || 'COMI.EGX',
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          uid: user.uid,
          language: prefs.language,
          theme: prefs.theme,
          viewMode: prefs.viewMode,
          currency: normalizeDisplayCurrency(prefs.currency, 'EGP'),
          defaultSymbol: prefs.defaultSymbol.slice(0, 24) || 'COMI.EGX',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    }
  };

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        isFirebaseAdmin,
        signIn,
        registerWithEmail,
        signInWithEmail,
        resendVerificationEmail,
        refreshAuthUser,
        logout,
        userProfile,
        saveUserProfile,
        siteSettings,
        saveSiteSettings,
        refreshSiteSettings,
        trackSessionActivity,
        adminProfiles,
        adminSessions,
        loadAdminCollections,
        watchlists,
        portfolios,
        transactions,
        savedScans,
        savedReports,
        saveWatchlist,
        deleteWatchlist,
        savePortfolio,
        addTransaction,
        deleteTransaction,
        saveScannerPreset,
        saveReportSnapshot,
        syncUserPreferences,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase() {
  const ctx = useContext(FirebaseContext);
  if (!ctx) throw new Error('useFirebase must be used inside FirebaseProvider');
  return ctx;
}
