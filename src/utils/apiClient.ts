import { getStaticArchive, resolveStaticApiEndpointLive } from './staticMarketFallback.ts';

let staticModeDetected: boolean | null = null;
let backendProbePromise: Promise<boolean> | null = null;

export function isStaticDeployment(): boolean {
  return staticModeDetected === true;
}

export function setStaticDeploymentForTest(value: boolean | null): void {
  staticModeDetected = value;
  backendProbePromise = null;
}

function isJsonResponse(res: Response): boolean {
  const ct = res.headers.get('content-type')?.toLowerCase() ?? '';
  return ct.includes('application/json');
}

export async function detectStaticBackend(): Promise<boolean> {
  if (staticModeDetected !== null) return staticModeDetected;
  if (
    typeof window !== 'undefined' &&
    window.location.hostname.toLowerCase().endsWith('.github.io')
  ) {
    staticModeDetected = true;
    return true;
  }
  if (!backendProbePromise) {
    backendProbePromise = (async () => {
      try {
        const signal =
          typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
            ? AbortSignal.timeout(3000)
            : undefined;
        const res = await fetch('/api/health', signal ? { signal } : undefined);
        const isLive = res.ok && isJsonResponse(res);
        staticModeDetected = !isLive;
      } catch {
        staticModeDetected = true;
      }
      return staticModeDetected;
    })();
  }
  return backendProbePromise;
}

export interface ApiFetchResponse<T> {
  ok: boolean;
  status: number;
  data: T;
  fromStaticFallback: boolean;
}

function shouldFallbackOnHttpError(url: string, method: string, status: number): boolean {
  if (status === 404 || status === 502 || status === 503 || status === 504) return true;
  if (method !== 'GET') return false;
  return (
    url.startsWith('/api/market/') ||
    url.startsWith('/api/providers') ||
    url.startsWith('/api/macro') ||
    url.startsWith('/api/events') ||
    url.startsWith('/api/news')
  );
}

export async function apiFetchResult<T>(
  url: string,
  init?: RequestInit,
): Promise<ApiFetchResponse<T>> {
  const method = (init?.method ?? 'GET').toUpperCase();

  if (staticModeDetected === null) {
    await detectStaticBackend();
  }

  if (staticModeDetected === true) {
    const archive = await getStaticArchive();
    const out = await resolveStaticApiEndpointLive(archive, url, method);
    return {
      ok: out.status >= 200 && out.status < 300,
      status: out.status,
      data: out.data as T,
      fromStaticFallback: true,
    };
  }

  try {
    const res = await fetch(url, init);
    if (!res.ok && shouldFallbackOnHttpError(url, method, res.status)) {
      if (res.status === 404) staticModeDetected = true;
      const archive = await getStaticArchive();
      const out = await resolveStaticApiEndpointLive(archive, url, method);
      return {
        ok: out.status >= 200 && out.status < 300,
        status: out.status,
        data: out.data as T,
        fromStaticFallback: true,
      };
    }

    if (!isJsonResponse(res)) {
      staticModeDetected = true;
      const archive = await getStaticArchive();
      const out = await resolveStaticApiEndpointLive(archive, url, method);
      return {
        ok: out.status >= 200 && out.status < 300,
        status: out.status,
        data: out.data as T,
        fromStaticFallback: true,
      };
    }

    const data = (await res.json()) as T;
    if (res.ok && staticModeDetected === null) {
      staticModeDetected = false;
    }
    return {
      ok: res.ok,
      status: res.status,
      data,
      fromStaticFallback: false,
    };
  } catch {
    staticModeDetected = true;
    const archive = await getStaticArchive();
    const out = await resolveStaticApiEndpointLive(archive, url, method);
    return {
      ok: out.status >= 200 && out.status < 300,
      status: out.status,
      data: out.data as T,
      fromStaticFallback: true,
    };
  }
}

export async function apiFetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const result = await apiFetchResult<T>(url, init);
  if (!result.ok) {
    const errObj = result.data as { error?: string } | null;
    throw new Error(errObj?.error || `HTTP ${result.status}`);
  }
  return result.data;
}
