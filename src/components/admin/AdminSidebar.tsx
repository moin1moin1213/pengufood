import {
  BarChart3,
  Bell,
  Bike,
  Headphones,
  Layers,
  LayoutDashboard,
  LogOut,
  MapPin,
  Megaphone,
  Package,
  QrCode,
  Settings,
  Sparkles,
  Store as StoreIcon,
  Truck,
  Trophy,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import { fetchAllSupportConversations } from '../../services/supportChatClient';

interface AdminSidebarProps {
  currentRoute: string;
  navigate: (route: string) => void;
  isOpen: boolean;
  onClose: () => void;
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  currentRoute,
  navigate,
  isOpen,
  onClose,
}) => {
  const { lang } = useLanguage();
  const { logout } = useAuth();
  const [unreadSupportCount, setUnreadSupportCount] = useState(0);

  useEffect(() => {
    let active = true;
    const refreshUnread = () => {
      fetchAllSupportConversations().then((list) => {
        if (!active) return;
        const count = list.reduce((sum, c) => sum + (c.unreadAdmin || 0), 0);
        setUnreadSupportCount(count);
      });
    };
    refreshUnread();
    const timer = setInterval(refreshUnread, 6000);
    window.addEventListener('pengufood:support-updated', refreshUnread);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('pengufood:support-updated', refreshUnread);
    };
  }, [currentRoute]);

  const [, setStoreTick] = useState(0);
  useEffect(() => {
    return subscribeToStore(() => setStoreTick((t) => t + 1));
  }, []);

  const orders = Store.getOrders();
  const pendingOrdersCount = orders.filter((o) => o.status === 'pending').length;
  const isSpecialCardOn = Store.getSiteSettings().special_discount_active !== false;

  const navItems = [
    {
      id: 'overview',
      label: lang === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard',
      route: '/admin',
      icon: LayoutDashboard,
      badge: null,
      badgeColor: '',
    },
    {
      id: 'orders',
      label: lang === 'bn' ? 'অর্ডার' : 'Orders',
      route: '/admin/orders',
      icon: Package,
      badge: pendingOrdersCount > 0 ? pendingOrdersCount : null,
      badgeColor: 'bg-[#FF6B1A]',
    },
    {
      id: 'foods',
      label: lang === 'bn' ? 'খাবার' : 'Foods',
      route: '/admin/foods',
      icon: UtensilsCrossed,
      badge: null,
      badgeColor: '',
    },
    {
      id: 'categories',
      label: lang === 'bn' ? 'ক্যাটাগরি' : 'Categories',
      route: '/admin/categories',
      icon: Layers,
      badge: null,
      badgeColor: '',
    },
    {
      id: 'restaurants',
      label: lang === 'bn' ? 'রেস্তোরাঁ' : 'Restaurants',
      route: '/admin/restaurants',
      icon: StoreIcon,
      badge: null,
      badgeColor: '',
    },
    {
      id: 'qr-premium',
      label: lang === 'bn' ? 'QR প্রিমিয়াম (SaaS)' : 'QR Premium (SaaS)',
      route: '/admin/qr-premium',
      icon: QrCode,
      badge: 'NEW',
      badgeColor: 'bg-emerald-600',
    },
    {
      id: 'riders',
      label: lang === 'bn' ? 'রাইডার' : 'Riders',
      route: '/admin/riders',
      icon: Bike,
      badge: null,
      badgeColor: '',
    },
    {
      id: 'rider-map',
      label: lang === 'bn' ? 'লাইভ ম্যাপ' : 'Live Rider Map',
      route: '/admin/rider-map',
      icon: MapPin,
      badge: null,
      badgeColor: '',
    },
    {
      id: 'pengupoints',
      label: lang === 'bn' ? 'পেঙ্গুপয়েন্টস ও লয়্যালটি' : 'PenguPoints & Loyalty',
      route: '/admin/pengupoints',
      icon: Trophy,
      badge: 'PRO',
      badgeColor: 'bg-amber-500',
    },
    {
      id: 'customers',
      label: lang === 'bn' ? 'কাস্টমার' : 'Customers',
      route: '/admin/customers',
      icon: Users,
      badge: null,
      badgeColor: '',
    },
    {
      id: 'delivery',
      label: lang === 'bn' ? 'ডেলিভারি' : 'Delivery',
      route: '/admin/delivery',
      icon: Truck,
      badge: null,
      badgeColor: '',
    },
    {
      id: 'promotions',
      label: lang === 'bn' ? 'প্রমোশন ও ব্যানার' : 'Promotions',
      route: '/admin/promotions',
      icon: Megaphone,
      badge: null,
      badgeColor: '',
    },
    {
      id: 'special-card',
      label: lang === 'bn' ? 'স্পেশাল ডিসকাউন্ট কার্ড' : 'Special Discount Card',
      route: '/admin/promotions/special-card',
      icon: Sparkles,
      badge: isSpecialCardOn ? 'ON' : 'OFF',
      badgeColor: isSpecialCardOn ? 'bg-emerald-500' : 'bg-slate-600',
    },
    {
      id: 'notifications',
      label: lang === 'bn' ? 'নোটিফিকেশন পাঠান' : 'Notifications',
      route: '/admin/notifications',
      icon: Bell,
      badge: null,
      badgeColor: '',
    },
    {
      id: 'finance',
      label: lang === 'bn' ? 'ফাইন্যান্স' : 'Finance',
      route: '/admin/finance',
      icon: BarChart3,
      badge: null,
      badgeColor: '',
    },
    {
      id: 'support',
      label: lang === 'bn' ? 'সাপোর্ট' : 'Support',
      route: '/admin/support',
      icon: Headphones,
      badge: unreadSupportCount > 0 ? unreadSupportCount : null,
      badgeColor: 'bg-emerald-500',
    },
    {
      id: 'settings',
      label: lang === 'bn' ? 'সেটিংস' : 'Settings',
      route: '/admin/delivery',
      icon: Settings,
      badge: null,
      badgeColor: '',
    },
  ];

  const handleNav = (route: string) => {
    navigate(route);
    onClose();
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Dark Charcoal Admin Sidebar (#1E2026 matching mockup) */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-64 bg-[#1E2026] text-white flex flex-col transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } border-r border-white/5 shadow-xl`}
      >
        {/* Brand Mascot Header */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
          <button
            type="button"
            onClick={() => handleNav('/admin')}
            className="flex items-center gap-2.5 cursor-pointer text-left"
          >
            <img
              src="/assets/aistudio/file_00000000f0dc82089e50a4110908cc57_dfba1997.png"
              alt="PenguFood"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-xl object-contain bg-white/10 p-0.5 shrink-0"
            />
            <span className="text-lg font-black tracking-tight whitespace-nowrap">
              <span className="text-white">Pengu</span>
              <span className="text-[#FF6B1A]">Food</span>
            </span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white lg:hidden cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Clean Sidebar Links */}
        <div className="flex-1 py-3 px-3 space-y-1 overflow-y-auto no-scrollbar">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.id === 'settings'
                ? false
                : item.id === 'promotions'
                ? currentRoute.startsWith('/admin/promotions') &&
                  !currentRoute.startsWith('/admin/promotions/special-card')
                : item.route === '/admin'
                ? currentRoute === '/admin'
                : currentRoute.startsWith(item.route);

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.route)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13px] font-semibold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#FF6B1A] text-white font-bold shadow-sm'
                    : 'text-neutral-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap truncate">{item.label}</span>
                </div>
                {item.badge !== null && (
                  <span
                    className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                      isActive ? 'bg-white/25 text-white' : `${item.badgeColor} text-white`
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Bottom Logout Row */}
        <div className="p-3 border-t border-white/10">
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/admin/login');
            }}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] font-semibold text-neutral-300 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>{lang === 'bn' ? 'লগআউট' : 'Logout'}</span>
          </button>
        </div>
      </aside>
    </>
  );
};
