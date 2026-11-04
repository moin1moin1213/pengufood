import {
  BarChart3,
  Bike,
  ExternalLink,
  Layers,
  LayoutDashboard,
  LogOut,
  MapPin,
  Megaphone,
  Package,
  Settings,
  Store as StoreIcon,
  Truck,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { Store } from '../../services/store';
import { Logo } from '../common/Logo';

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
  const { lang, t } = useLanguage();
  const { logout, currentUser } = useAuth();

  const orders = Store.getOrders();
  const pendingOrdersCount = orders.filter((o) => o.status === 'pending').length;

  const navItems = [
    {
      id: 'overview',
      label: lang === 'bn' ? 'ড্যাশবোর্ড (Dashboard)' : t('admin.overview'),
      route: '/admin',
      icon: LayoutDashboard,
      badge: null,
      badgeColor: '',
    },
    {
      id: 'orders',
      label: lang === 'bn' ? 'অর্ডার ম্যানেজমেন্ট' : t('admin.orders'),
      route: '/admin/orders',
      icon: Package,
      badge: pendingOrdersCount > 0 ? pendingOrdersCount : null,
      badgeColor: 'bg-[#FF6B1A]',
    },
    {
      id: 'restaurants',
      label: lang === 'bn' ? 'রেস্তোরাঁ ও কমিশন' : t('admin.restaurants'),
      route: '/admin/restaurants',
      icon: StoreIcon,
      badge: null,
      badgeColor: '',
    },
    {
      id: 'foods',
      label: lang === 'bn' ? 'খাবারের মেন্যু (Foods)' : t('admin.foods'),
      route: '/admin/foods',
      icon: UtensilsCrossed,
      badge: null,
      badgeColor: '',
    },
    {
      id: 'categories',
      label: lang === 'bn' ? 'ক্যাটাগরি (Categories)' : t('admin.categories'),
      route: '/admin/categories',
      icon: Layers,
      badge: null,
      badgeColor: '',
    },
    {
      id: 'riders',
      label: lang === 'bn' ? 'রাইডার ম্যানেজমেন্ট' : 'Riders',
      route: '/admin/riders',
      icon: Bike,
      badge: null,
      badgeColor: '',
    },
    {
      id: 'delivery',
      label: lang === 'bn' ? 'ডেলিভারি জোন ও চার্জ' : t('admin.delivery'),
      route: '/admin/delivery',
      icon: Truck,
      badge: null,
      badgeColor: '',
    },
    {
      id: 'promotions',
      label: lang === 'bn' ? 'প্রমোশন ও কুপন' : 'Offers & Promotions',
      route: '/admin/promotions',
      icon: Megaphone,
      badge: null,
      badgeColor: '',
    },
    {
      id: 'finance',
      label: lang === 'bn' ? 'ফাইন্যান্স ও রিপোর্ট' : 'Finance & Reports',
      route: '/admin/finance',
      icon: BarChart3,
      badge: null,
      badgeColor: '',
    },
    {
      id: 'customers',
      label: lang === 'bn' ? 'কাস্টমার তালিকা' : t('admin.customers'),
      route: '/admin/customers',
      icon: Users,
      badge: null,
      badgeColor: '',
    },
    {
      id: 'settings',
      label: lang === 'bn' ? 'সেটিংস (Settings)' : t('admin.settings'),
      route: '/admin/settings',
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

      {/* Sidebar Container */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-64 bg-[#202124] text-white flex flex-col transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } border-r border-neutral-800 shadow-xl`}
      >
        {/* Brand Header */}
        <div className="h-16 px-6 flex items-center justify-between border-b border-neutral-800">
          <Logo size="md" variant="light" showTagline onClick={() => handleNav('/admin')} />
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-neutral-400 hover:text-white lg:hidden"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Location Tag */}
        <div className="px-6 py-2.5 bg-neutral-900/60 border-b border-neutral-800/80 flex items-center justify-between text-[11px] text-neutral-400">
          <span className="flex items-center gap-1.5 font-medium">
            <MapPin className="w-3.5 h-3.5 text-[#FF6B1A]" />
            <span>মঠবাড়িয়া সেন্ট্রাল</span>
          </span>
          <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono text-[10px]">
            MASTER ADMIN
          </span>
        </div>

        {/* Navigation List */}
        <div className="flex-1 py-3 px-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.route === '/admin'
                ? currentRoute === '/admin'
                : currentRoute.startsWith(item.route);

            return (
              <button
                key={item.id}
                onClick={() => handleNav(item.route)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#FF6B1A] text-white font-semibold shadow-xs'
                    : 'text-neutral-300 hover:bg-neutral-800/70 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">{item.label}</span>
                </div>
                {item.badge !== null && (
                  <span
                    className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full text-white ${
                      isActive ? 'bg-white/20' : item.badgeColor
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Footer Quick Links & User */}
        <div className="p-4 border-t border-neutral-800 space-y-3 bg-neutral-900/40">
          <button
            onClick={() => handleNav('/')}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs text-neutral-200 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <ExternalLink className="w-3.5 h-3.5 text-[#FF6B1A]" />
              <span>কাস্টমার ওয়েবসাইট</span>
            </div>
            <span className="text-[10px] text-neutral-400">View Site</span>
          </button>

          <div className="flex items-center justify-between pt-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#FF6B1A] flex items-center justify-center text-xs font-bold font-mono">
                P
              </div>
              <div>
                <p className="text-xs font-bold leading-tight">
                  {currentUser?.full_name || 'Admin'}
                </p>
                <p className="text-[10px] text-neutral-400 font-mono">Master Dispatcher</p>
              </div>
            </div>

            <button
              onClick={() => {
                logout();
                navigate('/admin/login');
              }}
              className="p-1.5 rounded-md text-neutral-400 hover:text-red-400 transition-colors cursor-pointer"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
