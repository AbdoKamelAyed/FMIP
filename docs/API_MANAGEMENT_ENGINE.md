# FMIP API Management Engine — Architecture & Firebase Cloud Functions Design

## 1. Architectural Purpose & Isolation Boundary
The **API Management Engine** (`server/apiEngine/`) decouples external financial data vendors (Finnhub, Alpha Vantage, Twelve Data, DataCedar, World Bank, GDELT, FRED) from FMIP's quantitative analytics and UI layers. All upstream HTTP quirks, vendor field names, rate limits, and authentication headers are encapsulated behind a unified TypeScript adapter contract (`IDataProviderAdapter`).

```
  Client / Analytics Engines / Scheduled Jobs
                      │
                      ▼
       ┌──────────────────────────────┐
       │     ApiManagementEngine      │
       │  1. Capability & Config Gate │
       │  2. L1 Warm LRU / L2 Lookup  │
       │  3. Stale-While-Revalidate   │
       │  4. In-Flight Coalescing     │
       │  5. Circuit Breaker Gate     │
       │  6. Atomic Quota Limiter     │
       │  7. Fallback Chain Routing   │
       └──────────────┬───────────────┘
                      │
        ┌─────────────┼─────────────┐
        ▼             ▼             ▼
  FinnhubAdapter  DataCedar    WorldBank / GDELT
   (Live Key)     (Live Key)     (Free Open)
```

---

## 2. Core TypeScript Interfaces (`server/apiEngine/types.ts`)
- **`IDataProviderAdapter`**: Standard contract exposing `metadata: ProviderMetadata`, `isConfigured()`, `supports(capability)`, typed domain methods (`fetchQuote`, `fetchHistoricalBars`, `fetchNews`, `fetchMacroIndicator`), and `healthCheck()`.
- **`ProviderMetadata`**: Declares capabilities (`QUOTE`, `HISTORICAL_BARS`, `NEWS`, `MACRO`, `DIVIDENDS`), exact quota boundaries (`requestsPerSecond`, `requestsPerMinute`, `requestsPerDay`, `maxSymbolsPerRequest`), TTL policies (`defaultTtlMs`, `staleWhileRevalidateMs`), and licensing metadata (`commercialRedistributionAllowed`, `licensingNote`).
- **`IDistributedCacheStore` & `IDistributedQuotaStore`**: Pluggable persistence ports allowing identical engine logic to run locally in Node.js (`server.ts`) or across horizontally scaled Firebase Cloud Functions v2 containers backed by Cloud Firestore or Redis/Memorystore.

---

## 3. Caching Strategy for Firebase Cloud Functions Constraints

| Constraint in Cloud Functions | Design Mitigation in `cacheStrategy.ts` |
| :--- | :--- |
| **Cold starts wipe in-memory globals** | **Two-Tier Cache (L1 + L2)**: `BoundedL1Cache` holds hot data inside warm container RAM; `IDistributedCacheStore` (L2) persists entries across cold starts in shared Firestore/Redis. L2 hits automatically promote back into L1. |
| **Container RAM limits (256–512 MiB)** | `BoundedL1Cache` enforces strict `maxEntries` LRU eviction so a long-lived warm container cannot leak memory. |
| **Firestore 1 MiB document size ceiling** | `TwoTierCacheManager.write()` measures UTF-8 byte size and skips L2 writes exceeding `900 KiB` (throwing safely in `InMemoryDistributedCacheStore` while preserving bounded L1 serving). |
| **High upstream tail latency** | **Stale-While-Revalidate (SWR)**: Entries between `freshUntil` and `staleUntil` return instantaneously (`stale: true`) while dispatching a bounded background refresh. |
| **Thundering herd bursts** | **In-Flight Coalescing (`coalesce`)**: Concurrent requests for the same `cacheKey` inside an instance share a single upstream Promise (`coalesced: true`), consuming only 1 API quota unit. |

---

## 4. Rate-Limiting & Resilience Strategy for Stateless Horizontal Scaling

Because Firebase Cloud Functions (`onRequest` / `onCall`) scale out across `N` independent containers under load, purely local in-memory counters fail to protect strict vendor caps (e.g., Alpha Vantage's **25 requests/day** or Finnhub's **60 requests/min**).

1. **Atomic Multi-Window Distributed Quota (`IDistributedQuotaStore`)**:
   - Enforces three simultaneous fixed/rolling buckets per `providerId`: **per-second burst**, **per-minute**, and **per-day UTC**.
   - In Cloud Functions production, `IDistributedQuotaStore.consume()` maps directly to a Firestore `runTransaction()` on `api_quotas/{providerId}` or a Redis `INCR` + `PEXPIRE` Lua script, ensuring atomic enforcement across all active containers.
2. **Short-Deadline Fail-Fast Guard (`maxCloudFunctionBudgetMs`)**:
   - Cloud Functions HTTP triggers default to a **60-second timeout** (and incur per-100ms billing while sleeping).
   - If a quota window `retryAfterMs > 1200ms`, the engine **never sleeps**—it throws `RateLimitError` immediately so the caller can switch to an alternate provider via `executeWithFallback()` or serve stale L2 data.
3. **Per-Provider Circuit Breaker (`CLOSED -> OPEN -> HALF_OPEN`)**:
   - After consecutive upstream errors or HTTP `429`/`503` bursts, the breaker opens for `max(defaultOpenDurationMs, retryAfterMs)`, shedding load in `<1ms` before probing recovery in `HALF_OPEN` state.
4. **Full-Jitter Exponential Backoff**:
   - Only short transient retries within the execution deadline use `computeJitteredBackoffMs()`, preventing synchronized retry storms across containers.
5. **Strict Server-Side Secret Isolation**:
   - Vendor keys (`FINNHUB_KEY`, `ALPHA_VANTAGE_KEY`, `DATACEDAR_KEY`, `TWELVE_DATA_KEY`, `FRED_API_KEY`) are read exclusively on the server via `process.env` / Firebase Secret Manager (`defineSecret`), never exposed to Vite client bundles (`VITE_*`).

---

## 5. Production Firestore L2 Adapter Pattern (Cloud Functions v2 Reference)
When deploying the engine inside Firebase Cloud Functions v2 (`firebase-functions/v2/https`), supply Firestore-backed implementations of `IDistributedCacheStore` and `IDistributedQuotaStore` using Admin SDK transactions (`api_cache/{key}` and `api_quotas/{providerId}`), paired with Cloud Scheduler triggers to pre-warm high-demand daily series during off-peak windows.
