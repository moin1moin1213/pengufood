import { Heart, MessageCircle } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { AdminHeader } from './components/admin/AdminHeader';
import { AdminSidebar } from './components/admin/AdminSidebar';
import { FoodModal } from './components/customer/FoodModal';
import { MobileBottomNav } from './components/customer/MobileBottomNav';
import { Navbar } from './components/customer/Navbar';
import { SplashScreen } from './components/customer/SplashScreen';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { FavoritesProvider, useFavorites } from './context/FavoritesContext';
import { LanguageProvider } from './context/LanguageContext';
import { AdminCategoriesPage } from './pages/admin/AdminCategoriesPage';
import { AdminCustomersPage } from './pages/admin/AdminCustomersPage';
import { AdminDeliveryPage } from './pages/admin/AdminDeliveryPage';
import { AdminFinancePage } from './pages/admin/AdminFinancePage';
import { AdminFoodsPage } from './pages/admin/AdminFoodsPage';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminOrdersPage } from './pages/admin/AdminOrdersPage';
import { AdminOverviewPage } from './pages/admin/AdminOverviewPage';
import { AdminPromotionsPage } from './pages/admin/AdminPromotionsPage';
import { AdminRestaurantsPage } from './pages/admin/AdminRestaurantsPage';
import { AdminRidersPage } from './pages/admin/AdminRidersPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { CartPage } from './pages/customer/CartPage';
import { CategoriesPage } from './pages/customer/CategoriesPage';
import { CheckoutPage } from './pages/customer/CheckoutPage';
import { HomePage } from './pages/customer/HomePage';
import { MenuPage } from './pages/customer/MenuPage';
import { OrdersHistoryPage } from './pages/customer/OrdersHistoryPage';
import { OrderTrackingPage } from './pages/customer/OrderTrackingPage';
import { PopularItemsPage } from './pages/customer/PopularItemsPage';
import { ProfilePage } from './pages/customer/ProfilePage';
import { RestaurantStorePage } from './pages/customer/RestaurantStorePage';
import { syncCatalogForSocialPreview } from './services/share';
import { Store, subscribeToStore } from './services/store';
import { Food } from './types';

function AppContent() {
  const [currentRoute, setCurrentRoute] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return (window.location.pathname + window.location.search) || '/';
    }
    return '/';
  });

  const [selectedFood, setSelectedFood] = useState<Food | null>(null);
  const [isAdminSidebarOpen, setIsAdminSidebarOpen] = useState(false);
  const { isAdmin } = useAuth();
  const { toast } = useFavorites();

  // Initialize Store from Supabase on mount and keep social OG preview cache synced
  useEffect(() => {
    Store.init().then(() => {
      syncCatalogForSocialPreview();
    });
    syncCatalogForSocialPreview();
    const unsub = subscribeToStore(() => {
      syncCatalogForSocialPreview();
    });
    return () => unsub();
  }, []);

  // Handle browser back/forward buttons
  useEffect(() => {
    const handlePopState = () => {
      setCurrentRoute((window.location.pathname + window.location.search) || '');
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Secret admin shortcut: Ctrl + Shift + A (or Cmd + Shift + A on Mac)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'A' || e.key === 'a')) {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        window.history.pushState({}, '', '/admin');
        setCurrentRoute('/admin');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const navigate = (to: string) => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (to !== currentRoute) {
      window.history.pushState({}, '', to);
      setCurrentRoute(to);
    }
  };

  const [pathname, searchStr] = currentRoute.split('?');
  const queryParams = new URLSearchParams(searchStr || '');

  // Keep client-side document.title clean (no "পেঙ্গুফুড মঠবাড়িয়া") and matched to route
  useEffect(() => {
    if (pathname.startsWith('/food/')) {
      const foodId = pathname.replace('/food/', '');
      const food = Store.getFoodById(foodId);
      if (food) {
        document.title = `${food.name_bn || food.name} – ৳${food.price} | PenguFood`;
        return;
      }
    } else if (pathname.startsWith('/restaurant/')) {
      const restId = pathname.replace('/restaurant/', '');
      const rest = Store.getRestaurantById(restId);
      if (rest) {
        document.title = `${rest.name_bn || rest.name} | PenguFood`;
        return;
      }
    }
    document.title = 'PenguFood – Family time, Food time';
  }, [pathname]);

  const isAdminRoute = pathname.startsWith('/admin');
  const isAdminLogin = pathname === '/admin/login';

  // Admin route security guard
  useEffect(() => {
    if (isAdminRoute && !isAdminLogin && !isAdmin) {
      navigate('/admin/login');
    }
  }, [isAdminRoute, isAdminLogin, isAdmin]);

  // Determine Customer Route Content
  const renderCustomerRoute = () => {
    if (pathname === '/') {
      return <HomePage navigate={navigate} onSelectFood={(food) => setSelectedFood(food)} />;
    }

    if (pathname === '/categories') {
      return <CategoriesPage navigate={navigate} onSelectFood={(food) => setSelectedFood(food)} />;
    }

    if (pathname === '/popular') {
      return <PopularItemsPage navigate={navigate} onSelectFood={(food) => setSelectedFood(food)} />;
    }

    if (pathname.startsWith('/restaurant/')) {
      const restId = pathname.replace('/restaurant/', '');
      return (
        <RestaurantStorePage
          restaurantId={restId}
          navigate={navigate}
          onSelectFood={(food) => setSelectedFood(food)}
        />
      );
    }

    if (pathname === '/menu') {
      const restaurantParam = queryParams.get('restaurant') || undefined;
      if (restaurantParam) {
        return (
          <RestaurantStorePage
            restaurantId={restaurantParam}
            navigate={navigate}
            onSelectFood={(food) => setSelectedFood(food)}
          />
        );
      }
      const categoryParam = queryParams.get('category') || undefined;
      const searchParam = queryParams.get('search') || undefined;
      return (
        <MenuPage
          navigate={navigate}
          initialCategoryId={categoryParam}
          initialSearch={searchParam}
          onSelectFood={(food) => setSelectedFood(food)}
          onFilterRestaurant={(restId) => navigate(`/restaurant/${restId}`)}
        />
      );
    }

    if (pathname.startsWith('/food/')) {
      const foodId = pathname.replace('/food/', '');
      const food = Store.getFoodById(foodId);
      return (
        <>
          <HomePage navigate={navigate} onSelectFood={(f) => setSelectedFood(f)} />
          {food && <FoodModal food={food} onClose={() => navigate('/')} />}
        </>
      );
    }

    if (pathname === '/cart') {
      return <CartPage navigate={navigate} />;
    }

    if (pathname === '/checkout') {
      return <CheckoutPage navigate={navigate} />;
    }

    if (pathname === '/orders') {
      return <OrdersHistoryPage navigate={navigate} />;
    }

    if (pathname.startsWith('/orders/')) {
      const orderCodeOrId = pathname.replace('/orders/', '');
      return <OrderTrackingPage orderIdOrCode={orderCodeOrId} navigate={navigate} />;
    }

    if (
      pathname === '/profile' ||
      pathname === '/login' ||
      pathname === '/signup'
    ) {
      return <ProfilePage navigate={navigate} />;
    }

    // Default 404 fallback to Home
    return <HomePage navigate={navigate} onSelectFood={(food) => setSelectedFood(food)} />;
  };

  // Determine Admin Route Content
  const renderAdminRoute = () => {
    if (isAdminLogin) {
      return <AdminLoginPage navigate={navigate} />;
    }

    // Admin layout with sidebar
    return (
      <div className="min-h-screen bg-[#F3F4F6] flex">
        <AdminSidebar
          currentRoute={pathname}
          navigate={navigate}
          isOpen={isAdminSidebarOpen}
          onClose={() => setIsAdminSidebarOpen(false)}
        />

        <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
          <AdminHeader
            currentRoute={pathname}
            onOpenMobileMenu={() => setIsAdminSidebarOpen(true)}
            navigate={navigate}
          />

          <main className="flex-1">
            {pathname === '/admin' && <AdminOverviewPage navigate={navigate} />}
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
            {pathname.startsWith('/admin/riders') && <AdminRidersPage />}
            {pathname.startsWith('/admin/customers') && <AdminCustomersPage />}
            {pathname.startsWith('/admin/delivery') && <AdminDeliveryPage />}
            {pathname.startsWith('/admin/promotions') && <AdminPromotionsPage />}
            {pathname.startsWith('/admin/finance') && <AdminFinancePage />}
            {pathname.startsWith('/admin/settings') && (
              <AdminSettingsPage navigate={navigate} />
            )}
          </main>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex flex-col text-[#202124]">
      <SplashScreen />
      {isAdminRoute ? (
        renderAdminRoute()
      ) : (
        <>
          <Navbar currentRoute={currentRoute} navigate={navigate} />
          <main className="flex-1">{renderCustomerRoute()}</main>
          <MobileBottomNav currentRoute={currentRoute} navigate={navigate} />

          {/* Quick Details Modal for food clicks */}
          <FoodModal food={selectedFood} onClose={() => setSelectedFood(null)} />

          {/* Floating WhatsApp Help Button */}
          <aside
            aria-label="WhatsApp Support"
            className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-40"
          >
            <a
              href="https://wa.me/8801813097020?text=Hello%20PenguFood%20Mathbaria"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Chat on WhatsApp 01813097020"
              className="flex items-center gap-2 px-3.5 py-2.5 bg-[#25D366] hover:bg-[#20ba59] text-white rounded-full shadow-lg hover:shadow-xl transition-all duration-200 transform hover:-translate-y-0.5 group focus:outline-hidden focus:ring-2 focus:ring-[#25D366] focus:ring-offset-2"
            >
              <MessageCircle className="w-5 h-5 fill-white text-[#25D366] shrink-0" />
              <span className="hidden sm:inline text-xs font-bold tracking-tight">
                WhatsApp: <span className="font-mono">01813097020</span>
              </span>
            </a>
          </aside>
        </>
      )}

      {/* Floating Favorites Action Feedback Toast */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-8 left-1/2 -translate-x-1/2 z-50 bg-[#202124] text-white px-4 py-2.5 rounded-full shadow-2xl flex items-center gap-2.5 text-xs font-semibold animate-in fade-in slide-in-from-bottom-2 duration-200 border border-slate-700/80 pointer-events-none">
          <Heart
            className={`w-4 h-4 shrink-0 ${
              toast.type === 'add' ? 'fill-rose-500 text-rose-500 animate-pulse' : 'text-slate-400'
            }`}
          />
          <span className="truncate max-w-xs">
            {toast.foodName ? <strong className="font-bold text-white">{toast.foodName}</strong> : null}{' '}
            {toast.message}
          </span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <CartProvider>
          <FavoritesProvider>
            <AppContent />
          </FavoritesProvider>
        </CartProvider>
      </AuthProvider>
    </LanguageProvider>
  );
}
