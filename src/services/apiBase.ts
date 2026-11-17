/**
 * Central Backend API URL Interceptor & Resilient Fallback Router
 *
 * Ensures all `/api/*` requests reliably connect in every environment:
 * 1. Standalone portals (`partner`, `rider`, `admin`) using `VITE_BACKEND_URL`.
 * 2. Apex domain (`pengufood.com`) -> bypasses HTTP 308 apex-to-www CORS issues by targeting `https://www.pengufood.com`.
 * 3. AI Studio Preview iframes (`*.run.app`) -> tries local container `/api/*` first; if third-party
 *    iframe cookie partitioning causes Nginx auth-bridge redirects / network failure / HTML fallback,
 *    transparently fails over to `https://www.pengufood.com/api/*`.
 */

export const PRODUCTION_API_ORIGIN = 'https://www.pengufood.com';

const rawBackendUrl = (
  (import.meta as any).env?.VITE_BACKEND_URL ||
  (import.meta as any).env?.VITE_API_BASE_URL ||
  ''
)
  .trim()
  .replace(/\/+$/, '');

function resolveEffectiveBackendUrl(): string {
  if (rawBackendUrl) return rawBackendUrl;
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    if (host === 'pengufood.com') {
      return PRODUCTION_API_ORIGIN;
    }
  }
  return '';
}

function isPreviewContainerHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host.endsWith('.run.app') || host.endsWith('.vercel.app');
}

function isSubPortalHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return (
    host === 'partner.pengufood.com' ||
    host === 'rider.pengufood.com' ||
    host === 'admin.pengufood.com'
  );
}

export function shouldAllowProdFailover(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  if (host === 'www.pengufood.com') return false;
  return host === 'pengufood.com' || isPreviewContainerHost() || isSubPortalHost();
}

const nativeFetch: typeof fetch | undefined =
  typeof window !== 'undefined' && typeof window.fetch === 'function'
    ? window.fetch.bind(window)
    : undefined;

const effectiveBase = resolveEffectiveBackendUrl();

export async function resilientFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const baseFetch = nativeFetch || fetch;
  const urlStr =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.pathname + input.search
        : '';

  if (urlStr.startsWith('/api/')) {
    if (effectiveBase) {
      return baseFetch(`${effectiveBase}${urlStr}`, {
        ...init,
        credentials: 'omit',
      });
    }

    const canFallbackToProd = shouldAllowProdFailover();
    try {
      const localRes = await baseFetch(input, {
        ...init,
        credentials: init?.credentials || 'include',
      });
      const contentType = (localRes.headers.get('content-type') || '').toLowerCase();
      const isProxyFailure =
        localRes.type === 'opaqueredirect' ||
        localRes.status === 502 ||
        localRes.status === 503 ||
        localRes.status === 504 ||
        (contentType.includes('text/html') && !urlStr.startsWith('/api/og-media/'));

      if (canFallbackToProd && isProxyFailure) {
        return baseFetch(`${PRODUCTION_API_ORIGIN}${urlStr}`, {
          ...init,
          credentials: 'omit',
        });
      }

      return localRes;
    } catch (err) {
      if (canFallbackToProd) {
        return baseFetch(`${PRODUCTION_API_ORIGIN}${urlStr}`, {
          ...init,
          credentials: 'omit',
        });
      }
      throw err;
    }
  }

  return baseFetch(input, init);
}

if (typeof window !== 'undefined' && nativeFetch) {
  try {
    const desc = Object.getOwnPropertyDescriptor(window, 'fetch');
    if (!desc || desc.configurable) {
      Object.defineProperty(window, 'fetch', {
        value: resilientFetch,
        configurable: true,
        writable: true,
        enumerable: desc ? desc.enumerable : true,
      });
    } else if (desc.writable) {
      window.fetch = resilientFetch;
    }
  } catch {
    // Ignore if the runtime environment strictly locks window.fetch
  }
}

export const CENTRAL_BACKEND_URL = effectiveBase;
