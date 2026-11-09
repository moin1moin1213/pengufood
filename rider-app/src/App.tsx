import React, { useEffect, useState } from 'react';
import { PhonePushNotificationBar } from '../../src/components/common/PhonePushNotificationBar';
import { AuthProvider } from '../../src/context/AuthContext';
import { CartProvider } from '../../src/context/CartContext';
import { FavoritesProvider } from '../../src/context/FavoritesContext';
import { LanguageProvider } from '../../src/context/LanguageContext';
import { RiderPortalPage } from '../../src/pages/rider/RiderPortalPage';
import { Store, subscribeToStore } from '../../src/services/store';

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

  const navigate = (to: string) => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (to !== currentRoute) {
      window.history.pushState({}, '', to);
      setCurrentRoute(to);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col text-[#202124]">
      <PhonePushNotificationBar role="rider" />
      <RiderPortalPage navigate={navigate} />
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <CartProvider>
          <FavoritesProvider>
            <RiderWebsiteContent />
          </FavoritesProvider>
        </CartProvider>
      </AuthProvider>
    </LanguageProvider>
  );
}
