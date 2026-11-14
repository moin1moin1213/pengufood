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
    <div className="md:hidden fixed bottom-3 left-3.5 right-3.5 z-40 safe-area-pb pointer-events-none">
      <div className="max-w-md mx-auto pointer-events-auto rounded-full bg-white/95 backdrop-blur-xl shadow-[0_12px_34px_-6px_rgba(15,23,42,0.16)] border border-slate-100/80 px-1.5 py-1.5 grid grid-cols-4 gap-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => navigate(tab.route)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-full transition-all cursor-pointer active:scale-95 ${
                tab.isActive
                  ? 'bg-[#FFF0E6] text-[#FF6B1A] font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <div className="relative">
                <Icon className={`w-4.5 h-4.5 ${tab.isActive ? 'stroke-[2.3]' : 'stroke-[1.9]'}`} />
                {typeof tab.badge === 'number' && (
                  <span className="absolute -top-1.5 -right-2.5 bg-[#FF6B1A] text-white text-[9px] font-bold font-mono px-1 min-w-4 h-4 rounded-full flex items-center justify-center border border-white">
                    {tab.badge > 99 ? '99+' : tab.badge}
                  </span>
                )}
              </div>
              <span className="text-[10px] leading-none whitespace-nowrap">{tab.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
