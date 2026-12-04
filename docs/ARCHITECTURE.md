# FMIP — Financial Market Intelligence Platform (v1.0)
## System Architecture & Provider Documentation

### 1. Layered Modular Architecture
- **Presentation Layer (`src/pages/*`, `src/components/*`)**: React 19, TypeScript, Tailwind CSS v4 (Dual Dark/Light + LTR English / RTL Arabic), React Router, TradingView Lightweight Charts & Apache ECharts.
- **Application & State Layer (`src/store/useAppStore.ts`, `src/contexts/FirebaseContext.tsx`)**: Zustand centralized state managing interface modes (Executive vs. Research), locale, active ticker, watchlists, portfolios, saved scanner rules, and reports.
- **Pure Quantitative Analytics Layer (`src/engines/*`)**: Zero-DOM, unit-tested TypeScript modules:
  - `technicalAnalysis.ts`: Trend, momentum, volatility, volume, support/resistance, Fibonacci, pivots, and derived bar series (Heikin-Ashi, Renko, Kagi, Three-Line Break, Point & Figure, Range Bars).
  - `statisticalAnalysis.ts`: Descriptive statistics, Pearson/Spearman correlation, OLS regression, seasonal decomposition, ACF/PACF, stationarity diagnostics, Z-score/IQR outlier detection, PCA, K-means clustering.
  - `forecastingEngine.ts`: Moving average, Holt exponential smoothing, linear trend, AR(p), GARCH(1,1) volatility, walk-forward backtesting, and GBM Monte Carlo cones.
  - `portfolioRisk.ts`: Transaction ledger accounting, realized/unrealized P&L, Sharpe, Sortino, Beta, Max Drawdown, Historical/Parametric VaR & CVaR, Risk Contribution, Efficient Frontier.
  - `marketScanner.ts` & `eventDetection.ts`: Multi-factor screener and statistical anomaly detector.
- **API Integration & Data Acquisition Layer (`server/providerManager.ts`, `server/dataLoader.ts`)**: Server-side Provider Registry, Quota/Rate-limit enforcement, Intelligent TTL caching, In-flight request deduplication, Fallback chain, and Health monitoring.
- **Persistence Layer (`firestore.rules`, `firebase-blueprint.json`)**: Firebase Authentication (Google Sign-In) + Cloud Firestore with strict Eight Pillars security rules and owner isolation. Raw market ticks remain in server memory / local archive and are never written to Firestore.
- **AI Research Layer (`server.ts` `/api/ai/analyze`)**: Server-side `@google/genai` (`gemini-4-hydrogen`) grounded strictly on verified platform datasets, explicitly separating Verified Facts, Calculated Results, Statistical Interpretations, Hypotheses, and Forecasts.

### 2. Free-First Data Provider Matrix & Licensing Documentation

| Provider | Free Quota | Supported Markets | Historical Coverage | Real-Time / Delayed | WebSocket | Licensing & Restrictions | Auth |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Verified Local EGX Archive** | Unlimited (Local) | EGX Stocks, EGX30, EGX33 Shariah, CBE FX & Gold | Daily (2000–2026 EGX30, 2010–2026 COMI), Monthly FX (2000–2026) | Snapshot EOD (2026-12-02) | Internal WS stream | Bundled research dataset; non-redistributable exchange tick feed | None |
| **World Bank Open Data API** | Unlimited (Public) | Global & Egypt Macro (GDP, CPI Inflation, Unemployment, Rates) | Annual multi-decade series (1960–present) | Annual release lag | No | CC-BY 4.0 Open Data; attribution required | None |
| **GDELT DOC 2.0 API** | Fair-use rate limited (~1 req/sec) | Global financial, macro, Egypt & MENA news | Rolling 3-month full text index | Near real-time (~15 min) | No | Open research dataset; non-exclusive source links | None |
| **DataCedar v3 (`DATACEDAR_KEY`)** | Explorer Free: 1 req/sec, 3 symbols/req | Global equities & indices | 1 yr daily, 7 days 1m bars (Explorer) | Delayed / EOD | MCP / REST | Not a consolidated exchange feed; no best-execution or redistribution | Bearer API Key (Server env) |
| **Alpha Vantage (`ALPHA_VANTAGE_KEY`)** | 25 requests/day | US & Global Equities, FX, Macro | 20+ years daily | EOD / Delayed | No | Non-commercial research free tier | Query param key (Server env) |
| **Finnhub (`FINNHUB_KEY`)** | 60 calls/min | US Equities, Forex, Crypto, News | 1 yr+ free candles | Real-time US trades (WS) | Yes (US Trades) | Free tier restricts non-US fundamentals & commercial redistribution | Header `X-Finnhub-Token` |
| **Twelve Data (`TWELVE_DATA_KEY`)** | 8 calls/min, 800 calls/day | Global Equities, FX, ETFs | Multi-year daily/intraday | Delayed / WS limited | Limited | Non-commercial single-user research | Header/Query key (Server env) |
| **FRED (`FRED_API_KEY`)** | 120 calls/min | US & Global Macro Economic Series | Decades of macro releases | Official release cadence | No | Public domain / Federal Reserve attribution | Query key (Server env) |

### 3. Unavailable Data Policy
Granular Level-2 Order Book / Market-by-Order Footprint data requires licensed exchange feeds and is **not** available in free EOD/public feeds. FMIP explicitly surfaces an informational notice whenever a user selects Order Flow / Footprint visualizations instead of fabricating tick-level order imbalance.
