import './services/apiBase';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

function handleEarlyOAuthCallback(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const pathname = window.location.pathname;
    const hashStr = window.location.hash ? window.location.hash.slice(1) : '';
    const searchStr = window.location.search || '';
    const hashParams = new URLSearchParams(hashStr);
    const searchParams = new URLSearchParams(searchStr);

    const isCallbackRoute = pathname === '/auth/callback' || pathname === '/auth/callback/';
    const accessToken = hashParams.get('access_token') || searchParams.get('access_token') || '';
    const error =
      hashParams.get('error_description') ||
      searchParams.get('error_description') ||
      hashParams.get('error') ||
      searchParams.get('error') ||
      '';
    const hasSupabaseOAuthHash = Boolean(
      accessToken && (hashParams.get('token_type') === 'bearer' || hashParams.has('provider_token'))
    );

    if (!isCallbackRoute && !hasSupabaseOAuthHash) {
      return false;
    }

    const payload = {
      type: 'PENGUFOOD_GOOGLE_OAUTH_RESULT',
      accessToken,
      error,
    };

    if (window.opener && !window.opener.closed) {
      window.opener.postMessage(payload, window.location.origin);
      window.close();
      return true;
    }

    try {
      sessionStorage.setItem('pengufood_google_oauth_result', JSON.stringify(payload));
    } catch {
      // ignore storage errors
    }

    // Redirect cleanly to /profile without exposing the access token in the URL hash
    window.history.replaceState({}, '', '/profile?oauth=google');
    return false;
  } catch {
    return false;
  }
}

if (!handleEarlyOAuthCallback()) {
  createRoot(document.getElementById('root')!).render(<App />);
}
