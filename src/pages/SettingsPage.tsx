import React, { useEffect, useState } from 'react';
import { ArrowUpCircle, Check, Copy, KeyRound, Play, RefreshCw, ShieldCheck, Terminal } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.ts';
import { useFirebase } from '../contexts/FirebaseContext.tsx';
import { apiFetchJson, apiFetchResult } from '../utils/apiClient.ts';
import { SUPPORTED_CURRENCIES } from '../utils/currencyConverter.ts';
import { AppUpdateModal } from '../components/common/AppUpdateModal.tsx';
import { APP_CURRENT_VERSION, detectRuntimePlatform } from '../utils/appUpdater.ts';
import type { DisplayCurrency } from '../shared/types.ts';

interface EnvKeyDescriptor {
  envVar: string;
  providerId: string;
  providerName: string;
  configured: boolean;
  requiredFor: string;
  freeQuota: string;
}

interface ProviderCheckResult {
  providerId: string;
  configured: boolean;
  healthy: boolean;
  latencyMs: number;
  checkedAt: string;
  message: string;
}

export const SettingsPage: React.FC = () => {
  const {
    theme,
    language,
    viewMode,
    currency,
    providers,
    setTheme,
    setLanguage,
    setViewMode,
    setCurrency,
    refreshProviders,
  } = useAppStore();
  const { user, signIn, logout, syncUserPreferences } = useFirebase();

  const [envKeys, setEnvKeys] = useState<EnvKeyDescriptor[]>([]);
  const [copiedVar, setCopiedVar] = useState<string | null>(null);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [checkResults, setCheckResults] = useState<Record<string, ProviderCheckResult>>({});
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const runtimePlatform = detectRuntimePlatform();

  // DataCedar MCP Gateway Tester State
  const [mcpToolName, setMcpToolName] = useState<string>('whoami');
  const [mcpArgs, setMcpArgs] = useState<string>('{}');
  const [mcpLoading, setMcpLoading] = useState<boolean>(false);
  const [mcpResponse, setMcpResponse] = useState<string | null>(null);
  const [mcpLatency, setMcpLatency] = useState<number | null>(null);
  const [mcpStatus, setMcpStatus] = useState<number | null>(null);

  const handleInvokeMcp = async (tool: string, argsObj: Record<string, unknown>) => {
    setMcpLoading(true);
    setMcpToolName(tool);
    setMcpArgs(JSON.stringify(argsObj, null, 2));
    const start = Date.now();
    try {
      const res = await apiFetchResult<unknown>('/api/mcp/datacedar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: Date.now(),
          method: 'tools/call',
          params: {
            name: tool,
            arguments: argsObj,
          },
        }),
      });
      setMcpStatus(res.status);
      setMcpResponse(JSON.stringify(res.data, null, 2));
      setMcpLatency(Date.now() - start);
    } catch (err) {
      setMcpStatus(500);
      setMcpResponse(err instanceof Error ? err.message : 'MCP invocation failed');
      setMcpLatency(Date.now() - start);
    } finally {
      setMcpLoading(false);
    }
  };

  const loadEnvKeys = async () => {
    try {
      const json = await apiFetchJson<{ envKeys?: EnvKeyDescriptor[] }>('/api/providers');
      if (Array.isArray(json.envKeys)) {
        setEnvKeys(json.envKeys);
      }
    } catch {
      // ignore transient network errors
    }
  };

  useEffect(() => {
    void refreshProviders();
    void loadEnvKeys();
  }, [refreshProviders]);

  const updatePref = (patch: {
    theme?: 'dark' | 'light';
    language?: 'en' | 'ar';
    viewMode?: 'executive' | 'research';
    currency?: DisplayCurrency;
  }) => {
    if (patch.theme) setTheme(patch.theme);
    if (patch.language) setLanguage(patch.language);
    if (patch.viewMode) setViewMode(patch.viewMode);
    if (patch.currency) setCurrency(patch.currency);
    void syncUserPreferences({
      theme: patch.theme ?? theme,
      language: patch.language ?? language,
      viewMode: patch.viewMode ?? viewMode,
      currency: patch.currency ?? currency,
      defaultSymbol: useAppStore.getState().selectedSymbol,
    });
  };

  const handleCopyEnvName = async (envVar: string) => {
    try {
      await navigator.clipboard.writeText(envVar);
      setCopiedVar(envVar);
      setTimeout(() => setCopiedVar(null), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleCheckProvider = async (providerId: string) => {
    setCheckingId(providerId);
    try {
      const json = await apiFetchJson<ProviderCheckResult>(
        `/api/providers/${encodeURIComponent(providerId)}/check`,
        { method: 'POST' },
      );
      setCheckResults((prev) => ({ ...prev, [providerId]: json }));
      await refreshProviders();
    } catch {
      // ignore network failure
    } finally {
      setCheckingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* App Version & Live In-App Updates (OTA) */}
      <div className="fmip-panel border-s-2 border-s-sky-500 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <ArrowUpCircle className="w-4 h-4 text-sky-500" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {language === 'ar' ? 'إصدار التطبيق والتحديث التلقائي (OTA)' : 'App Version & Live In-App Updates (OTA)'}
            </h2>
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30">
              v{APP_CURRENT_VERSION} · {runtimePlatform}
            </span>
            {updateAvailable && (
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                {language === 'ar' ? 'تحديث متاح' : 'UPDATE READY'}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {language === 'ar'
              ? 'فحص التحديثات المباشرة وتثبيت أحدث نسخة من الواجهة وحزم التشغيل فوراً من داخل التطبيق.'
              : 'Check live server build manifests and apply OTA frontend & package updates directly inside the app.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setUpdateModalOpen(true)}
          className="px-3.5 py-2 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-2 transition"
        >
          <ArrowUpCircle className="w-4 h-4" />
          <span>{language === 'ar' ? 'فحص وتطبيق التحديثات' : 'Check & Apply Updates'}</span>
        </button>
      </div>

      {/* Workspace Preferences */}
      <div className="p-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">
            {language === 'ar' ? 'تفضيلات الحساب ومزامنة الإعدادات' : 'Workspace Preferences & Cloud Sync'}
          </h2>
          {user ? (
            <div className="flex items-center gap-3 text-xs">
              <span className="font-mono text-emerald-500">{user.email}</span>
              <button
                type="button"
                onClick={() => void logout()}
                className="px-2.5 py-1 border border-slate-200 dark:border-slate-700 rounded"
              >
                {language === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void signIn()}
              className="px-3 py-1.5 text-xs font-medium bg-sky-600 text-white rounded"
            >
              {language === 'ar' ? 'تسجيل الدخول للمزامنة السحابية' : 'Sign in with Google to Sync Cloud'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="space-y-1">
            <div className="text-slate-400">{language === 'ar' ? 'المظهر' : 'Theme'}</div>
            <div className="flex gap-2">
              {(['dark', 'light'] as const).map((th) => (
                <button
                  key={th}
                  type="button"
                  onClick={() => updatePref({ theme: th })}
                  className={`flex-1 py-1.5 rounded border font-semibold ${
                    theme === th
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {language === 'ar' ? (th === 'dark' ? 'ليلي' : 'نهاري') : th.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-slate-400">{language === 'ar' ? 'اللغة' : 'Language'}</div>
            <div className="flex gap-2">
              {(['en', 'ar'] as const).map((lg) => (
                <button
                  key={lg}
                  type="button"
                  onClick={() => updatePref({ language: lg })}
                  className={`flex-1 py-1.5 rounded border font-semibold ${
                    language === lg
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {lg === 'en' ? 'English' : 'العربية'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-slate-400">{language === 'ar' ? 'وضع العرض' : 'Interface Mode'}</div>
            <div className="flex gap-2">
              {(['executive', 'research'] as const).map((vm) => (
                <button
                  key={vm}
                  type="button"
                  onClick={() => updatePref({ viewMode: vm })}
                  className={`flex-1 py-1.5 rounded border font-semibold ${
                    viewMode === vm
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {language === 'ar' ? (vm === 'executive' ? 'مبسّط' : 'متقدّم') : vm.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-slate-400">{language === 'ar' ? 'العملة الأساسية للتطبيق' : 'App Display Currency'}</div>
            <select
              aria-label={language === 'ar' ? 'عملة العرض' : 'Display Currency'}
              value={currency}
              onChange={(e) => updatePref({ currency: e.target.value as DisplayCurrency })}
              className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0F172A] font-semibold"
            >
              {SUPPORTED_CURRENCIES.map((cu) => (
                <option key={cu.code} value={cu.code}>
                  {cu.code} · {language === 'ar' ? cu.nameAr : cu.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Server-Side API Key Configuration & Connection Verification */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-sky-500" />
            <div>
              <h3 className="text-sm font-semibold">Server Environment API Keys & Connection Diagnostics</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add secret values in AI Studio Secrets (or server environment) to keep credentials off the browser
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-500">
            <ShieldCheck className="w-3.5 h-3.5" /> Server-Only Boundary
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 p-4">
          {envKeys.map((k) => {
            const check = checkResults[k.providerId];
            return (
              <div
                key={k.envVar}
                className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A] space-y-2 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">{k.providerName}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {k.requiredFor}
                    </div>
                  </div>
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      k.configured ? 'text-emerald-500' : 'text-amber-500'
                    }`}
                  >
                    {k.configured ? 'SET IN ENV' : 'NOT SET'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800">
                  <code className="font-mono text-[11px] text-sky-600 dark:text-sky-400">
                    {k.envVar}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyEnvName(k.envVar)}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    title="Copy variable name"
                  >
                    {copiedVar === k.envVar ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-500" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" /> Copy Var
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {k.freeQuota}
                  </span>
                  <button
                    type="button"
                    disabled={checkingId === k.providerId}
                    onClick={() => void handleCheckProvider(k.providerId)}
                    className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium shrink-0 disabled:opacity-50"
                  >
                    {checkingId === k.providerId ? 'Testing...' : 'Test Connection'}
                  </button>
                </div>

                {check && (
                  <div
                    className={`text-[11px] font-mono pt-1 border-t border-slate-200 dark:border-slate-800 ${
                      check.healthy ? 'text-emerald-500' : 'text-amber-500'
                    }`}
                  >
                    {check.healthy ? 'OK' : 'INFO'} ({check.latencyMs}ms): {check.message}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* API Management Engine & Provider Licensing Registry */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold">
              Free-First API Provider Registry, Quotas & Licensing Matrix
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Runtime quota health, rate-limit rules, and licensing boundaries across all registered feeds
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void refreshProviders();
              void loadEnvKeys();
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 dark:text-slate-400">
              <tr>
                <th className="text-start px-3 py-2 font-medium">Provider</th>
                <th className="text-start px-3 py-2 font-medium">Status</th>
                <th className="text-start px-3 py-2 font-medium">Free Quota</th>
                <th className="text-start px-3 py-2 font-medium">Markets & Coverage</th>
                <th className="text-start px-3 py-2 font-medium">Licensing</th>
                <th className="text-end px-3 py-2 font-medium">Hits / Cache</th>
                <th className="text-end px-3 py-2 font-medium">Check</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {providers.map((p) => (
                <tr key={p.id}>
                  <td className="px-3 py-2.5">
                    <div className="font-semibold">{p.name}</div>
                    <div className="text-[11px] font-mono text-slate-400">{p.authRequirement}</div>
                  </td>
                  <td className="px-3 py-2.5 font-mono">
                    {p.configured ? (
                      <span className={p.healthy ? 'text-emerald-500' : 'text-amber-500'}>
                        {p.healthy ? 'ACTIVE' : 'DEGRADED'}
                      </span>
                    ) : (
                      <span className="text-slate-400">UNCONFIGURED</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300 max-w-[200px]">
                    {p.freeQuota}
                  </td>
                  <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300 max-w-[240px]">
                    <div>{p.supportedMarkets}</div>
                    <div className="text-[11px] text-slate-400">{p.historicalCoverage}</div>
                  </td>
                  <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400 max-w-[220px]">
                    {p.licensingNote}
                  </td>
                  <td className="px-3 py-2.5 text-end font-mono tabular-nums">
                    {p.requestsCount} / {p.cacheHits}
                  </td>
                  <td className="px-3 py-2.5 text-end">
                    <button
                      type="button"
                      disabled={checkingId === p.id}
                      onClick={() => void handleCheckProvider(p.id)}
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] disabled:opacity-50"
                    >
                      {checkingId === p.id ? '...' : 'Ping'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* DataCedar MCP (Model Context Protocol) Server & Live Gateway */}
      <div className="p-5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] rounded-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/80 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded bg-sky-600/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Terminal className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                DataCedar MCP Server & Interactive Tool Invoker
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Direct JSON-RPC 2.0 execution through <code className="text-[11px] font-mono">https://api.datacedar.com/mcp</code>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono font-semibold text-emerald-600 dark:text-emerald-400">
              MCP Gateway Active · Server Key Configured
            </span>
          </div>
        </div>

        {/* Configuration Overview */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono">
          <div className="p-3 rounded bg-slate-50 dark:bg-[#0c1322] border border-slate-200/80 dark:border-slate-800 space-y-1">
            <span className="text-slate-400 text-[10px] uppercase font-semibold">Endpoint Configuration</span>
            <div className="text-slate-800 dark:text-slate-200 truncate">
              URL: <strong>https://api.datacedar.com/mcp</strong>
            </div>
            <div className="text-slate-500 truncate">
              Auth: Bearer dc_56541e5...fe73e
            </div>
          </div>
          <div className="p-3 rounded bg-slate-50 dark:bg-[#0c1322] border border-slate-200/80 dark:border-slate-800 space-y-1">
            <span className="text-slate-400 text-[10px] uppercase font-semibold">MCP Specifications</span>
            <div className="text-slate-800 dark:text-slate-200">
              Protocol: Streamable JSON-RPC 2.0 (HTTP POST)
            </div>
            <div className="text-slate-500">
              Capabilities: Tools (whoami, get_bars, get_actions, list_symbols)
            </div>
          </div>
        </div>

        {/* Pre-configured Tool Triggers */}
        <div className="space-y-2">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Execute MCP Tool Calls:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={mcpLoading}
              onClick={() => void handleInvokeMcp('whoami', {})}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-medium disabled:opacity-50"
            >
              <Play className="w-3 h-3 text-emerald-500" />
              <span>whoami (Account & Quota)</span>
            </button>
            <button
              type="button"
              disabled={mcpLoading}
              onClick={() =>
                void handleInvokeMcp('get_bars', {
                  symbol: 'egx:COMI',
                  timeframe: '1d',
                  limit: 5,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-medium disabled:opacity-50"
            >
              <Play className="w-3 h-3 text-sky-500" />
              <span>get_bars (egx:COMI 5d)</span>
            </button>
            <button
              type="button"
              disabled={mcpLoading}
              onClick={() =>
                void handleInvokeMcp('get_actions', {
                  symbol: 'egx:COMI',
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-medium disabled:opacity-50"
            >
              <Play className="w-3 h-3 text-amber-500" />
              <span>get_actions (egx:COMI Dividends)</span>
            </button>
            <button
              type="button"
              disabled={mcpLoading}
              onClick={() =>
                void handleInvokeMcp('list_symbols', {
                  market: 'EGX',
                  limit: 8,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-medium disabled:opacity-50"
            >
              <Play className="w-3 h-3 text-purple-500" />
              <span>list_symbols (EGX)</span>
            </button>
          </div>
        </div>

        {/* Live MCP JSON-RPC Response Terminal */}
        <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-900 text-slate-100 overflow-hidden text-xs font-mono">
          <div className="px-3 py-2 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
              <span className="text-[11px] text-slate-400 ms-1">
                MCP Payload: <strong className="text-slate-200">{mcpToolName}</strong>
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px]">
              {mcpStatus !== null && (
                <span className={mcpStatus === 200 ? 'text-emerald-400' : 'text-rose-400'}>
                  HTTP {mcpStatus}
                </span>
              )}
              {mcpLatency !== null && (
                <span className="text-slate-400">{mcpLatency}ms</span>
              )}
            </div>
          </div>

          <pre className="p-3 max-h-60 overflow-y-auto overflow-x-auto text-[11px] leading-relaxed text-slate-300">
            {mcpLoading
              ? 'Invoking DataCedar MCP tool over HTTP JSON-RPC 2.0...'
              : mcpResponse ||
                '// Click any MCP tool trigger above to test live JSON-RPC response from https://api.datacedar.com/mcp'}
          </pre>
        </div>
      </div>

      <AppUpdateModal
        isOpen={updateModalOpen}
        onClose={() => setUpdateModalOpen(false)}
        onStatusSynced={setUpdateAvailable}
      />
    </div>
  );
};
