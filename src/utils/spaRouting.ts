export function buildGhPages404Redirect(
  locationLike: {
    protocol: string;
    hostname: string;
    port?: string;
    pathname: string;
    search: string;
    hash: string;
  },
  configuredBase = '',
): string {
  const { protocol, hostname, port = '', pathname, search, hash } = locationLike;
  const fmipMatch = /^\/fmip(\/|$)/i.exec(pathname);
  const canonicalConfigured = configuredBase.replace(/\/$/, '');
  const base = canonicalConfigured || (fmipMatch ? '/FMIP' : '');
  const matchedPrefixLen = fmipMatch
    ? 5
    : base && (pathname === base || pathname.startsWith(`${base}/`))
      ? base.length
      : 0;
  const routePath = matchedPrefixLen > 0 ? pathname.slice(matchedPrefixLen) || '/' : pathname || '/';

  // Guard against recursive ?p= wrapping if root 404 itself ever triggers
  const params = new URLSearchParams(search);
  if (routePath === '/' && params.has('p')) {
    return `${protocol}//${hostname}${port ? `:${port}` : ''}${base}/${search}${hash}`;
  }

  const encodedRoute = encodeURIComponent(routePath + search);
  return `${protocol}//${hostname}${port ? `:${port}` : ''}${base}/?p=${encodedRoute}${hash}`;
}

export function resolveRestoredSpaPath(
  locationLike: {
    pathname: string;
    search: string;
    hash: string;
  },
  configuredBase = '',
): string | null {
  const params = new URLSearchParams(locationLike.search);
  const p = params.get('p');
  if (!p) return null;

  const fmipMatch = /^\/fmip(\/|$)/i.exec(locationLike.pathname);
  const base = configuredBase.replace(/\/$/, '') || (fmipMatch ? '/FMIP' : '');

  const qIdx = p.indexOf('?');
  const rawPath = qIdx >= 0 ? p.slice(0, qIdx) : p;
  const rawQuery = qIdx >= 0 ? p.slice(qIdx) : '';
  const targetPath = (rawPath.startsWith('/') ? rawPath : `/${rawPath}`).replace(/\/{2,}/g, '/');

  params.delete('p');
  const extraQuery = params.toString();
  const sep = extraQuery ? (rawQuery ? '&' : '?') : '';
  return `${base}${targetPath}${rawQuery}${sep}${extraQuery}${locationLike.hash}`;
}

export function resolveBrowserRouterBasename(pathname: string, envBaseUrl: string): string {
  if (/^\/fmip(\/|$)/i.test(pathname)) {
    return pathname.slice(0, 5);
  }
  const normalized = envBaseUrl.replace(/\/$/, '');
  return normalized || '/';
}
