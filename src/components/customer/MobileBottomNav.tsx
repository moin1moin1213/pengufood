import { Home, Package, ShoppingBag, User } from 'lucide-react';
import React from 'react';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../context/LanguageContext';

interface MobileBottomNavProps {
  currentRoute: string;
  navigate: (route: string) => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ currentRoute, navigate }) => {
  const { t } = useLanguage();
  const { itemCount } = useCart();

  const tabs = [
    {
      id: 'home',
      label: t('nav.home'),
      route: '/',
      icon: Home,
      isActive: currentRoute === '/',
    },
    {
      id: 'cart',
      label: t('nav.cart'),
      route: '/cart',
      icon: ShoppingBag,
      isActive: currentRoute === '/cart' || currentRoute === '/checkout',
      badge: itemCount > 0 ? itemCount : null,
    },
    {
      id: 'orders',
      label: t('nav.orders'),
      route: '/orders',
      icon: Package,
      isActive: currentRoute.startsWith('/orders'),
    },
    {
      id: 'profile',
      label: t('nav.profile'),
      route: '/profile',
      icon: User,
      isActive: currentRoute === '/profile' || currentRoute === '/login' || currentRoute === '/signup',
    },
  ];

  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-2px_10px_rgba(0,0,0,0.05)] safe-area-pb">
      <div className="grid grid-cols-4 h-15 max-w-md mx-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => navigate(tab.route)}
              className={`flex flex-col items-center justify-center gap-1 py-1 transition-all ${
                tab.isActive
                  ? 'text-[#FF6B1A] font-semibold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 ${tab.isActive ? 'stroke-[2.5]' : 'stroke-2'}`} />
                {typeof tab.badge === 'number' && (
                  <span className="absolute -top-1.5 -right-2 bg-[#FF6B1A] text-white text-[10px] font-bold font-mono px-1 min-w-4 h-4 rounded-full flex items-center justify-center border border-white">
                    {tab.badge > 99 ? '99+' : tab.badge}
                  </span>
                )}
              </div>
              <span className="text-[11px] leading-none whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
