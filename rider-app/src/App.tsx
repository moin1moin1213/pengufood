import React, { useEffect, useState } from 'react';
import { PhonePushNotificationBar } from '../../src/components/common/PhonePushNotificationBar';
import { PortalFooter } from '../../src/components/common/PortalFooter';
import { RiderSplashScreen } from '../../src/components/rider/RiderSplashScreen';
import { AuthProvider } from '../../src/context/AuthContext';
import { CartProvider } from '../../src/context/CartContext';
import { FavoritesProvider } from '../../src/context/FavoritesContext';
import { LanguageProvider } from '../../src/context/LanguageContext';
import { RiderPortalPage } from '../../src/pages/rider/RiderPortalPage';
import { Store, subscribeToStore } from '../../src/services/store';

class RiderErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(err: unknown) {
    console.warn('[RiderApp] Recovered from UI error:', err);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-orange-100 text-[#FF6B1A] flex items-center justify-center text-2xl font-black">
            !
          </div>
          <h2 className="text-lg font-extrabold text-slate-900">
            পেজ লোড হতে সাময়িক সমস্যা হয়েছে
          </h2>
          <p className="text-xs text-slate-500 max-w-xs">
            অর্ডার এবং লাইভ ড্যাশবোর্ড দেখতে নিচের বাটনে ট্যাপ করুন।
          </p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false });
              if (window.location.pathname !== '/') {
                window.history.replaceState({}, '', '/');
              }
              Store.syncNow();
            }}
            className="px-5 py-2.5 rounded-xl bg-[#FF6B1A] text-white text-xs font-extrabold shadow-sm cursor-pointer"
          >
            ড্যাশবোর্ড রিলোড করুন
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function RiderWebsiteContent() {
  const [currentRoute, setCurrentRoute] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return (window.location.pathname + window.location.search) || '/';
    }
    return '/';
  });
  const [, setTick] = useState(0);

  useEffect(() => {
    Store.init().then(() => setTick((t) => t + 1));
    const unsub = subscribeToStore(() => setTick((t) => t + 1));
    return () => unsub();
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'NOTIFICATION_CLICK_NAVIGATE') {
        Store.syncNow();
        if (window.location.pathname !== '/') {
          window.history.replaceState({}, '', '/');
        }
        setCurrentRoute('/');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        window.dispatchEvent(new CustomEvent('pengufood:rider-notification-click'));
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', handleSwMessage);
  }, []);

  const navigate = (to: string) => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const safeTarget = to === '/rider' ? '/' : to;
    if (safeTarget !== currentRoute) {
      window.history.pushState({}, '', safeTarget);
      setCurrentRoute(safeTarget);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7FB] flex flex-col text-[#202124]">
      <RiderSplashScreen />
      <PhonePushNotificationBar role="rider" />
      <div className="flex-1 flex flex-col">
        <RiderPortalPage navigate={navigate} />
      </div>
      <div className="hidden md:block">
        <PortalFooter portal="rider" />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <RiderErrorBoundary>
      <LanguageProvider>
        <AuthProvider>
          <CartProvider>
            <FavoritesProvider>
              <RiderWebsiteContent />
            </FavoritesProvider>
          </CartProvider>
        </AuthProvider>
      </LanguageProvider>
    </RiderErrorBoundary>
  );
}
