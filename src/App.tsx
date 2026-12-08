import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { FirebaseProvider } from './contexts/FirebaseContext.tsx';
import { ErrorBoundary } from './components/common/ErrorBoundary.tsx';
import { TerminalLayout } from './components/layout/TerminalLayout.tsx';
import { useAppStore } from './store/useAppStore.ts';
import { resolveBrowserRouterBasename } from './utils/spaRouting.ts';

import { OverviewPage } from './pages/OverviewPage.tsx';
import { MarketsPage } from './pages/MarketsPage.tsx';
import { StocksPage } from './pages/StocksPage.tsx';
import { WatchlistsPage } from './pages/WatchlistsPage.tsx';
import { SectorsPage } from './pages/SectorsPage.tsx';
import { TechnicalAnalysisPage } from './pages/TechnicalAnalysisPage.tsx';
import { FundamentalAnalysisPage } from './pages/FundamentalAnalysisPage.tsx';
import { ShariahCompliancePage } from './pages/ShariahCompliancePage.tsx';
import { EconomicIntelligencePage } from './pages/EconomicIntelligencePage.tsx';
import { NewsIntelligencePage } from './pages/NewsIntelligencePage.tsx';
import { MarketScannerPage } from './pages/MarketScannerPage.tsx';
import { RecommendationsPage } from './pages/RecommendationsPage.tsx';
import { StatisticalResearchPage } from './pages/StatisticalResearchPage.tsx';
import { ForecastingPage } from './pages/ForecastingPage.tsx';
import { PortfolioPage } from './pages/PortfolioPage.tsx';
import { RiskAnalysisPage } from './pages/RiskAnalysisPage.tsx';
import { VisualizationCenterPage } from './pages/VisualizationCenterPage.tsx';
import { AiAnalystPage } from './pages/AiAnalystPage.tsx';
import { ReportsPage } from './pages/ReportsPage.tsx';
import { DisclosuresHubPage } from './pages/DisclosuresHubPage.tsx';
import { GoldHubPage } from './pages/GoldHubPage.tsx';
import { CalculatorEnginePage } from './pages/CalculatorEnginePage.tsx';
import { VersionTimelinePage } from './pages/VersionTimelinePage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { AdminWorkspacePage } from './pages/AdminWorkspacePage.tsx';

const Bootstrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const bootstrapMarketData = useAppStore((s) => s.bootstrapMarketData);
  const error = useAppStore((s) => s.error);

  useEffect(() => {
    void bootstrapMarketData();
  }, [bootstrapMarketData]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B1120] p-6">
        <div className="max-w-md w-full border border-rose-500/40 bg-white dark:bg-[#111827] p-6 rounded-lg text-xs space-y-3">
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
            className="px-3 py-1.5 bg-sky-600 text-white rounded"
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
                  <Route path="/updates" element={<VersionTimelinePage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/admin" element={<AdminWorkspacePage />} />
                  <Route path="/index.html" element={<OverviewPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </TerminalLayout>
            </Bootstrapper>
        </BrowserRouter>
      </FirebaseProvider>
    </ErrorBoundary>
  );
}
