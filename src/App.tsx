import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { FirebaseProvider } from './contexts/FirebaseContext.tsx';
import { ErrorBoundary } from './components/common/ErrorBoundary.tsx';
import { TerminalLayout } from './components/layout/TerminalLayout.tsx';
import { useAppStore } from './store/useAppStore.ts';
import { resolveBrowserRouterBasename } from './utils/spaRouting.ts';
import { OverviewPage } from './pages/OverviewPage.tsx';
import { IntelligenceSkeleton } from './components/common/IntelligenceLoader.tsx';

function isDynamicImportFetchError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('ChunkLoadError')
  );
}

function lazyNamed<TModule extends Record<string, unknown>>(
  loader: () => Promise<TModule>,
  exportName: keyof TModule,
) {
  return lazy(async () => {
    try {
      const mod = await loader();
      try {
        sessionStorage.removeItem('fmip_chunk_reload_at');
      } catch {
        // ignore storage errors
      }
      return { default: mod[exportName] as React.ComponentType };
    } catch (firstErr) {
      if (isDynamicImportFetchError(firstErr)) {
        // Brief backoff retry for transient Vite dev or mobile network hiccup
        await new Promise((r) => setTimeout(r, 250));
        try {
          const retryMod = await loader();
          return { default: retryMod[exportName] as React.ComponentType };
        } catch (secondErr) {
          // If still stale after dev server restart or new deploy, reload once (guarded)
          try {
            const lastReload = Number(sessionStorage.getItem('fmip_chunk_reload_at') || '0');
            if (Date.now() - lastReload > 15_000) {
              sessionStorage.setItem('fmip_chunk_reload_at', String(Date.now()));
              if ('serviceWorker' in navigator) {
                const regs = await navigator.serviceWorker.getRegistrations();
                await Promise.all(regs.map((reg) => reg.unregister().catch(() => {})));
              }
              window.location.reload();
              return new Promise<never>(() => {});
            }
          } catch {
            // ignore reload guard errors
          }
          throw secondErr;
        }
      }
      throw firstErr;
    }
  });
}

const MarketsPage = lazyNamed(() => import('./pages/MarketsPage.tsx'), 'MarketsPage');
const StocksPage = lazyNamed(() => import('./pages/StocksPage.tsx'), 'StocksPage');
const WatchlistsPage = lazyNamed(() => import('./pages/WatchlistsPage.tsx'), 'WatchlistsPage');
const SectorsPage = lazyNamed(() => import('./pages/SectorsPage.tsx'), 'SectorsPage');
const TechnicalAnalysisPage = lazyNamed(() => import('./pages/TechnicalAnalysisPage.tsx'), 'TechnicalAnalysisPage');
const FundamentalAnalysisPage = lazyNamed(() => import('./pages/FundamentalAnalysisPage.tsx'), 'FundamentalAnalysisPage');
const ShariahCompliancePage = lazyNamed(() => import('./pages/ShariahCompliancePage.tsx'), 'ShariahCompliancePage');
const EconomicIntelligencePage = lazyNamed(() => import('./pages/EconomicIntelligencePage.tsx'), 'EconomicIntelligencePage');
const NewsIntelligencePage = lazyNamed(() => import('./pages/NewsIntelligencePage.tsx'), 'NewsIntelligencePage');
const MarketScannerPage = lazyNamed(() => import('./pages/MarketScannerPage.tsx'), 'MarketScannerPage');
const RecommendationsPage = lazyNamed(() => import('./pages/RecommendationsPage.tsx'), 'RecommendationsPage');
const StatisticalResearchPage = lazyNamed(() => import('./pages/StatisticalResearchPage.tsx'), 'StatisticalResearchPage');
const ForecastingPage = lazyNamed(() => import('./pages/ForecastingPage.tsx'), 'ForecastingPage');
const PortfolioPage = lazyNamed(() => import('./pages/PortfolioPage.tsx'), 'PortfolioPage');
const RiskAnalysisPage = lazyNamed(() => import('./pages/RiskAnalysisPage.tsx'), 'RiskAnalysisPage');
const VisualizationCenterPage = lazyNamed(() => import('./pages/VisualizationCenterPage.tsx'), 'VisualizationCenterPage');
const AiAnalystPage = lazyNamed(() => import('./pages/AiAnalystPage.tsx'), 'AiAnalystPage');
const ReportsPage = lazyNamed(() => import('./pages/ReportsPage.tsx'), 'ReportsPage');
const DisclosuresHubPage = lazyNamed(() => import('./pages/DisclosuresHubPage.tsx'), 'DisclosuresHubPage');
const GoldHubPage = lazyNamed(() => import('./pages/GoldHubPage.tsx'), 'GoldHubPage');
const CalculatorEnginePage = lazyNamed(() => import('./pages/CalculatorEnginePage.tsx'), 'CalculatorEnginePage');
const LearningHubPage = lazyNamed(() => import('./pages/LearningHubPage.tsx'), 'LearningHubPage');
const VersionTimelinePage = lazyNamed(() => import('./pages/VersionTimelinePage.tsx'), 'VersionTimelinePage');
const SettingsPage = lazyNamed(() => import('./pages/SettingsPage.tsx'), 'SettingsPage');
const AdminWorkspacePage = lazyNamed(() => import('./pages/AdminWorkspacePage.tsx'), 'AdminWorkspacePage');
const AlertsIntelligencePage = lazyNamed(() => import('./pages/AlertsIntelligencePage.tsx'), 'AlertsIntelligencePage');

const RouteFallback: React.FC = () => (
  <div className="space-y-4">
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <IntelligenceSkeleton rows={4} />
      <IntelligenceSkeleton rows={4} />
      <IntelligenceSkeleton rows={4} />
    </div>
    <IntelligenceSkeleton rows={6} />
  </div>
);

const Bootstrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const bootstrapMarketData = useAppStore((s) => s.bootstrapMarketData);
  const error = useAppStore((s) => s.error);

  useEffect(() => {
    // Clean up any stale VitePWA dev-sw.js left behind from earlier dev sessions
    if (import.meta.env.DEV && 'serviceWorker' in navigator) {
      void navigator.serviceWorker.getRegistrations().then((regs) => {
        for (const reg of regs) {
          const scriptUrl = reg.active?.scriptURL || reg.installing?.scriptURL || '';
          if (scriptUrl.includes('dev-sw.js')) {
            void reg.unregister();
          }
        }
      });
    }
    void bootstrapMarketData();
  }, [bootstrapMarketData]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--surface-canvas)] p-6">
        <div className="max-w-md w-full border border-rose-500/40 bg-[var(--surface-panel)] p-6 rounded-md text-xs space-y-3">
          <div className="font-semibold text-rose-500">Market Data Initialization Error</div>
          <p className="text-slate-600 dark:text-slate-300">{error}</p>
          <button
            type="button"
            onClick={() => {
              void (async () => {
                try {
                  if ('serviceWorker' in navigator) {
                    const regs = await navigator.serviceWorker.getRegistrations();
                    await Promise.all(regs.map((r) => r.update().catch(() => {})));
                  }
                } catch {
                  // ignore SW errors
                }
                await bootstrapMarketData();
              })();
            }}
            className="px-3 py-1.5 bg-sky-600 text-white rounded-lg"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

export default function App() {
  const baseName = resolveBrowserRouterBasename(
    window.location.pathname,
    import.meta.env.BASE_URL,
  );
  return (
    <ErrorBoundary>
      <FirebaseProvider>
        <BrowserRouter basename={baseName}>
          <Bootstrapper>
            <TerminalLayout>
              <Suspense fallback={<RouteFallback />}>
                <Routes>
                  <Route path="/" element={<OverviewPage />} />
                  <Route path="/markets" element={<MarketsPage />} />
                  <Route path="/stocks" element={<StocksPage />} />
                  <Route path="/watchlists" element={<WatchlistsPage />} />
                  <Route path="/sectors" element={<SectorsPage />} />
                  <Route path="/technical" element={<TechnicalAnalysisPage />} />
                  <Route path="/fundamental" element={<FundamentalAnalysisPage />} />
                  <Route path="/shariah" element={<ShariahCompliancePage />} />
                  <Route path="/economic" element={<EconomicIntelligencePage />} />
                  <Route path="/news" element={<NewsIntelligencePage />} />
                  <Route path="/scanner" element={<MarketScannerPage />} />
                  <Route path="/recommendations" element={<RecommendationsPage />} />
                  <Route path="/statistical" element={<StatisticalResearchPage />} />
                  <Route path="/forecasting" element={<ForecastingPage />} />
                  <Route path="/portfolio" element={<PortfolioPage />} />
                  <Route path="/risk" element={<RiskAnalysisPage />} />
                  <Route path="/visualizations" element={<VisualizationCenterPage />} />
                  <Route path="/ai-analyst" element={<AiAnalystPage />} />
                  <Route path="/reports" element={<ReportsPage />} />
                  <Route path="/disclosures" element={<DisclosuresHubPage />} />
                  <Route path="/gold" element={<GoldHubPage />} />
                  <Route path="/calculators" element={<CalculatorEnginePage />} />
                  <Route path="/learning" element={<LearningHubPage />} />
                  <Route path="/updates" element={<VersionTimelinePage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/admin" element={<AdminWorkspacePage />} />
                  <Route path="/alerts" element={<AlertsIntelligencePage />} />
                  <Route path="/index.html" element={<OverviewPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </TerminalLayout>
          </Bootstrapper>
        </BrowserRouter>
      </FirebaseProvider>
    </ErrorBoundary>
  );
}
