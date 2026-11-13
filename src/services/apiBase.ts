/**
 * Central Backend API URL Interceptor for 4 Standalone Websites
 *
 * Allows `partner-app`, `rider-app`, and `admin-app` to either:
 * 1. Connect to the main Customer+Backend deployment via a single `VITE_BACKEND_URL` env var
 *    (so you don't have to repeat all Supabase/SMS secrets in all 3 sub-projects), OR
 * 2. Use their own local `/api/*` Vercel serverless functions if `SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY`
 *    are configured directly on each project.
 */

const rawBackendUrl = (
  (import.meta as any).env?.VITE_BACKEND_URL ||
  (import.meta as any).env?.VITE_API_BASE_URL ||
  ''
)
  .trim()
  .replace(/\/+$/, '');

if (typeof window !== 'undefined' && rawBackendUrl && typeof window.fetch === 'function') {
  const originalFetch = window.fetch.bind(window);
  const wrappedFetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (typeof input === 'string' && input.startsWith('/api/')) {
      return originalFetch(`${rawBackendUrl}${input}`, init);
    }
    return originalFetch(input, init);
  };

  try {
    const desc = Object.getOwnPropertyDescriptor(window, 'fetch');
    if (!desc || desc.configurable) {
      Object.defineProperty(window, 'fetch', {
        value: wrappedFetch,
        configurable: true,
        writable: true,
        enumerable: desc ? desc.enumerable : true,
      });
    } else if (desc.writable) {
      window.fetch = wrappedFetch;
    }
  } catch {
    // Ignore if the runtime environment strictly locks window.fetch
  }
}

export const CENTRAL_BACKEND_URL = rawBackendUrl;
