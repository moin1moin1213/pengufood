import React, { useEffect, useState } from 'react';
import { AdminHeader } from '../../src/components/admin/AdminHeader';
import { AdminSidebar } from '../../src/components/admin/AdminSidebar';
import { PhonePushNotificationBar } from '../../src/components/common/PhonePushNotificationBar';
import { AuthProvider, useAuth } from '../../src/context/AuthContext';
import { CartProvider } from '../../src/context/CartContext';
import { FavoritesProvider } from '../../src/context/FavoritesContext';
import { LanguageProvider } from '../../src/context/LanguageContext';
import { AdminCategoriesPage } from '../../src/pages/admin/AdminCategoriesPage';
import { AdminCustomersPage } from '../../src/pages/admin/AdminCustomersPage';
import { AdminDeliveryPage } from '../../src/pages/admin/AdminDeliveryPage';
import { AdminFinancePage } from '../../src/pages/admin/AdminFinancePage';
import { AdminFoodsPage } from '../../src/pages/admin/AdminFoodsPage';
import { AdminLoginPage } from '../../src/pages/admin/AdminLoginPage';
import { AdminOrdersPage } from '../../src/pages/admin/AdminOrdersPage';
import { AdminOverviewPage } from '../../src/pages/admin/AdminOverviewPage';
import { AdminPromotionsPage } from '../../src/pages/admin/AdminPromotionsPage';
import { AdminQrPremiumPage } from '../../src/pages/admin/AdminQrPremiumPage';
import { AdminRestaurantsPage } from '../../src/pages/admin/AdminRestaurantsPage';
import { AdminRiderMapPage } from '../../src/pages/admin/AdminRiderMapPage';
import { AdminRidersPage } from '../../src/pages/admin/AdminRidersPage';
import { AdminSupportPage } from '../../src/pages/admin/AdminSupportPage';
import { Store, subscribeToStore } from '../../src/services/store';

function AdminWebsiteContent() {
  const [currentRoute, setCurrentRoute] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return (window.location.pathname + window.location.search) || '/admin';
    }
    return '/admin';
  });
  const [isAdminSidebarOpen, setIsAdminSidebarOpen] = useState(false);
  const [, setTick] = useState(0);
  const { isAdmin } = useAuth();

  useEffect(() => {
    Store.init().then(() => setTick((t) => t + 1));
    const unsub = subscribeToStore(() => setTick((t) => t + 1));
    return () => unsub();
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentRoute((window.location.pathname + window.location.search) || '/admin');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'NOTIFICATION_CLICK_NAVIGATE' && event.data.url) {
        Store.syncNow();
        const url = String(event.data.url);
        const target = url === '/' ? '/admin' : url;
        window.history.pushState({}, '', target);
        setCurrentRoute(target);
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', handleSwMessage);
  }, []);

  const navigate = (to: string) => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const target = to === '/' ? '/admin' : to;
    if (target !== currentRoute) {
      window.history.pushState({}, '', target);
      setCurrentRoute(target);
    }
  };

  const [rawPathname, searchStr] = currentRoute.split('?');
  const pathname = rawPathname === '/' ? '/admin' : rawPathname;
  const queryParams = new URLSearchParams(searchStr || '');

  if (!isAdmin || pathname === '/admin/login' || pathname === '/login') {
    return <AdminLoginPage navigate={navigate} />;
  }

  return (
    <div className="min-h-screen bg-[#F6F7FB] flex text-[#202124]">
      <AdminSidebar
        currentRoute={pathname}
        navigate={navigate}
        isOpen={isAdminSidebarOpen}
        onClose={() => setIsAdminSidebarOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        <PhonePushNotificationBar role="admin" />
        <AdminHeader
          currentRoute={pathname}
          onOpenMobileMenu={() => setIsAdminSidebarOpen(true)}
          navigate={navigate}
        />

        <main className="flex-1">
          {(pathname === '/admin' || pathname === '/admin/settings') && (
            <AdminOverviewPage navigate={navigate} />
          )}
          {pathname.startsWith('/admin/orders') && <AdminOrdersPage />}
          {pathname.startsWith('/admin/foods') && (
            <AdminFoodsPage
              initialRestaurantId={queryParams.get('restaurant') || undefined}
              autoOpenAdd={queryParams.get('action') === 'add'}
            />
          )}
          {pathname.startsWith('/admin/categories') && <AdminCategoriesPage />}
          {pathname.startsWith('/admin/restaurants') && (
            <AdminRestaurantsPage navigate={navigate} />
          )}
          {pathname.startsWith('/admin/qr-premium') && (
            <AdminQrPremiumPage navigate={navigate} />
          )}
          {pathname.startsWith('/admin/riders') && <AdminRidersPage />}
          {pathname.startsWith('/admin/rider-map') && <AdminRiderMapPage />}
          {pathname.startsWith('/admin/customers') && <AdminCustomersPage />}
          {pathname.startsWith('/admin/delivery') && <AdminDeliveryPage />}
          {pathname.startsWith('/admin/promotions') && <AdminPromotionsPage />}
          {pathname.startsWith('/admin/finance') && <AdminFinancePage />}
          {pathname.startsWith('/admin/support') && <AdminSupportPage />}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <CartProvider>
          <FavoritesProvider>
            <AdminWebsiteContent />
          </FavoritesProvider>
        </CartProvider>
      </AuthProvider>
    </LanguageProvider>
  );
}
