import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase.ts';
import type {
  DisplayCurrency,
  LanguageCode,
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

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  signIn: () => Promise<void>;
  logout: () => Promise<void>;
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

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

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

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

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
                baseCurrency: data.baseCurrency === 'USD' ? 'USD' : 'EGP',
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
                currency: data.currency === 'USD' ? 'USD' : 'EGP',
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

  const logout = async () => {
    await signOut(auth);
  };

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
      baseCurrency: pf.baseCurrency,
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
    const rec: TransactionRecord = { ...tx, id: txId, portfolioId: pfId };
    const next = [...transactions, rec];
    setTransactions(next);
    localStorage.setItem('fmip_transactions', JSON.stringify(next));

    if (user && user.emailVerified) {
      // Ensure parent portfolio doc exists in Firestore first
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
          currency: tx.currency,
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
    try {
      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        ...prefs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    }
  };

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        signIn,
        logout,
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
