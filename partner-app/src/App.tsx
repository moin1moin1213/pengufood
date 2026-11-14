import React, { useEffect, useState } from 'react';
import { PhonePushNotificationBar } from '../../src/components/common/PhonePushNotificationBar';
import { PortalFooter } from '../../src/components/common/PortalFooter';
import { AuthProvider } from '../../src/context/AuthContext';
import { CartProvider } from '../../src/context/CartContext';
import { FavoritesProvider } from '../../src/context/FavoritesContext';
import { LanguageProvider } from '../../src/context/LanguageContext';
import { RestaurantAuthPage } from '../../src/pages/restaurant/RestaurantAuthPage';
import { RestaurantDashboardPage } from '../../src/pages/restaurant/RestaurantDashboardPage';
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
  const hasSession =
    typeof window !== 'undefined'
      ? Boolean(localStorage.getItem('pengufood_restaurant_session_v1'))
      : false;

  const showDashboard =
    hasSession &&
    pathname !== '/login' &&
    pathname !== '/register' &&
    pathname !== '/restaurant/login' &&
    pathname !== '/restaurant/register';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col text-[#202124]">
      <PhonePushNotificationBar role="partner" />
      <div className="flex-1 flex flex-col pb-20 md:pb-0">
        {showDashboard || pathname === '/dashboard' || pathname === '/restaurant/dashboard' ? (
          <RestaurantDashboardPage navigate={navigate} />
        ) : (
          <RestaurantAuthPage navigate={navigate} />
        )}
      </div>
      <PortalFooter portal="partner" />
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <CartProvider>
          <FavoritesProvider>
            <PartnerWebsiteContent />
          </FavoritesProvider>
        </CartProvider>
      </AuthProvider>
    </LanguageProvider>
  );
}
