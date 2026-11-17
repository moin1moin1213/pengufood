import React, { useEffect, useState } from 'react';
import { ErrorBoundary } from '../../src/components/common/ErrorBoundary';
import { PhonePushNotificationBar } from '../../src/components/common/PhonePushNotificationBar';
import { PortalFooter } from '../../src/components/common/PortalFooter';
import { AuthProvider } from '../../src/context/AuthContext';
import { CartProvider } from '../../src/context/CartContext';
import { FavoritesProvider } from '../../src/context/FavoritesContext';
import { LanguageProvider } from '../../src/context/LanguageContext';
import { RestaurantAuthPage, RESTAURANT_SESSION_KEY } from '../../src/pages/restaurant/RestaurantAuthPage';
import { RestaurantDashboardPage } from '../../src/pages/restaurant/RestaurantDashboardPage';
import { CustomerQrMenuPage } from '../../src/pages/customer/CustomerQrMenuPage';
import { PartnerSplashScreen } from '../../src/components/restaurant/PartnerSplashScreen';
import { Store, subscribeToStore } from '../../src/services/store';

function PartnerWebsiteContent() {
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
    const handlePopState = () => {
      setCurrentRoute((window.location.pathname + window.location.search) || '/');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = (to: string) => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (to !== currentRoute) {
      window.history.pushState({}, '', to);
      setCurrentRoute(to);
    }
  };

  const [pathname] = currentRoute.split('?');

  if (pathname.startsWith('/qr/') || pathname.startsWith('/qr-menu/')) {
    const rawSegment = pathname
      .replace(/^\/qr-menu\//, '')
      .replace(/^\/qr\//, '')
      .replace(/\/+$/, '')
      .split('/')[0]
      .trim();
    if (rawSegment) {
      let decodedToken = rawSegment;
      try {
        decodedToken = decodeURIComponent(rawSegment);
      } catch {
        decodedToken = rawSegment;
      }
      return <CustomerQrMenuPage qrToken={decodedToken} navigate={navigate} />;
    }
  }

  const hasSession =
    typeof window !== 'undefined'
      ? Boolean(localStorage.getItem(RESTAURANT_SESSION_KEY))
      : false;

  const isAuthPath =
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/partner/login' ||
    pathname === '/partner/register' ||
    pathname === '/restaurant/login' ||
    pathname === '/restaurant/register';

  const showDashboard =
    !isAuthPath &&
    (hasSession ||
      pathname === '/dashboard' ||
      pathname === '/partner/dashboard' ||
      pathname === '/restaurant/dashboard');

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex flex-col text-[#202124]">
      <PartnerSplashScreen />
      <PhonePushNotificationBar role="partner" />
      <div className="flex-1 flex flex-col">
        {showDashboard ? (
          <RestaurantDashboardPage navigate={navigate} />
        ) : (
          <RestaurantAuthPage navigate={navigate} />
        )}
      </div>
      <div className="hidden md:block">
        <PortalFooter portal="partner" />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AuthProvider>
          <CartProvider>
            <FavoritesProvider>
              <PartnerWebsiteContent />
            </FavoritesProvider>
          </CartProvider>
        </AuthProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
