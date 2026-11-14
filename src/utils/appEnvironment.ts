import { useEffect, useState } from 'react';

const APP_MODE_SESSION_KEY = 'pengufood_app_mode_v1';

/**
 * Detects if the web app is running inside an installed app environment:
 * - Capacitor native Android/iOS APK/AAB
 * - Android TWA (Play Store wrapper) or Android WebView
 * - Installed PWA (standalone / fullscreen / minimal-ui / window-controls-overlay)
 * - iOS Home Screen Web App (navigator.standalone)
 * - Launched via manifest start_url (?source=pwa / ?mode=app / ?app=1)
 */
export function isInstalledAppMode(): boolean {
  if (typeof window === 'undefined') return false;

  try {
    const win = window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        getPlatform?: () => string;
      };
    };

    // 1. Capacitor native bridge or protocol
    if (win.Capacitor) {
      if (typeof win.Capacitor.isNativePlatform === 'function' && win.Capacitor.isNativePlatform()) {
        return true;
      }
      if (typeof win.Capacitor.getPlatform === 'function' && win.Capacitor.getPlatform() !== 'web') {
        return true;
      }
    }
    if (window.location.protocol === 'capacitor:' || window.location.protocol === 'file:') {
      return true;
    }

    // 2. Display modes (PWA standalone / fullscreen / minimal-ui / TWA)
    if (typeof window.matchMedia === 'function') {
      const displayQueries = [
        '(display-mode: standalone)',
        '(display-mode: fullscreen)',
        '(display-mode: minimal-ui)',
        '(display-mode: window-controls-overlay)',
      ];
      if (displayQueries.some((q) => window.matchMedia(q).matches)) {
        try {
          sessionStorage.setItem(APP_MODE_SESSION_KEY, '1');
        } catch {
          // ignore
        }
        return true;
      }
    }

    // 3. iOS Safari Add-to-Home-Screen standalone mode
    if ((window.navigator as unknown as { standalone?: boolean }).standalone === true) {
      return true;
    }

    // 4. Android TWA referrer or Android WebView APK UA
    if (typeof document !== 'undefined' && document.referrer.startsWith('android-app://')) {
      try {
        sessionStorage.setItem(APP_MODE_SESSION_KEY, '1');
      } catch {
        // ignore
      }
      return true;
    }

    const ua = window.navigator?.userAgent || '';
    if (/; wv\)/i.test(ua) || (/\bwv\b/i.test(ua) && /Android/i.test(ua))) {
      return true;
    }

    // 5. Explicit PWA / App launch URL parameter (persisted across SPA navigation)
    const params = new URLSearchParams(window.location.search);
    const source = params.get('source');
    const mode = params.get('mode');
    const appParam = params.get('app');
    if (source === 'pwa' || mode === 'app' || appParam === '1' || appParam === 'true') {
      try {
        sessionStorage.setItem(APP_MODE_SESSION_KEY, '1');
      } catch {
        // ignore
      }
      return true;
    }

    if (sessionStorage.getItem(APP_MODE_SESSION_KEY) === '1') {
      return true;
    }
  } catch {
    // ignore environment detection errors
  }

  return false;
}

export function useIsInstalledApp(): boolean {
  const [isApp, setIsApp] = useState<boolean>(() => isInstalledAppMode());

  useEffect(() => {
    setIsApp(isInstalledAppMode());
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;

    const mq = window.matchMedia('(display-mode: standalone)');
    const handleChange = () => {
      setIsApp(isInstalledAppMode());
    };

    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    return undefined;
  }, []);

  return isApp;
}
