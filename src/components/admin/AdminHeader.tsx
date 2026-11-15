import {
  Bell,
  ChevronDown,
  ExternalLink,
  Globe,
  LogOut,
  Menu,
  Package,
  Search,
  Store as StoreIcon,
  UtensilsCrossed,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { Store } from '../../services/store';

interface AdminHeaderProps {
  currentRoute: string;
  onOpenMobileMenu: () => void;
  navigate: (route: string) => void;
}

export const AdminHeader: React.FC<AdminHeaderProps> = ({
  onOpenMobileMenu,
  navigate,
}) => {
  const { lang, toggleLang } = useLanguage();
  const { logout, currentUser } = useAuth();
  const [globalSearch, setGlobalSearch] = useState('');
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  const orders = Store.getOrders();
  const foods = Store.getFoods();
  const restaurants = Store.getRestaurants();
  const pendingOrders = orders.filter((o) => o.status === 'pending');

  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ id: string; label: string; sub: string; route: string; type: 'order' | 'food' | 'rest' }> = [];
    orders
      .filter(
        (o) =>
          (o.order_code || '').toLowerCase().includes(q) ||
          (o.customer_name || '').toLowerCase().includes(q)
      )
      .slice(0, 3)
      .forEach((o) =>
        results.push({
          id: `o-${o.id}`,
          label: `#${o.order_code} • ${o.customer_name}`,
          sub: lang === 'bn' ? 'অর্ডার' : 'Order',
          route: '/admin/orders',
          type: 'order',
        })
      );
    foods
      .filter(
        (f) =>
          (f.name || '').toLowerCase().includes(q) ||
          (f.name_bn || '').toLowerCase().includes(q)
      )
      .slice(0, 3)
      .forEach((f) =>
        results.push({
          id: `f-${f.id}`,
          label: f.name_bn || f.name,
          sub: lang === 'bn' ? 'খাবার' : 'Food Item',
          route: '/admin/foods',
          type: 'food',
        })
      );
    restaurants
      .filter(
        (r) =>
          (r.name || '').toLowerCase().includes(q) ||
          (r.name_bn || '').toLowerCase().includes(q)
      )
      .slice(0, 3)
      .forEach((r) =>
        results.push({
          id: `r-${r.id}`,
          label: r.name_bn || r.name,
          sub: lang === 'bn' ? 'রেস্তোরাঁ' : 'Restaurant',
          route: '/admin/restaurants',
          type: 'rest',
        })
      );
    return results;
  }, [globalSearch, orders, foods, restaurants, lang]);

  return (
    <header className="h-16 bg-white border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
      {/* Left: Hamburger + Global Search Bar */}
      <div className="flex items-center gap-3 flex-1 min-w-0 max-w-xl">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer shrink-0"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder={lang === 'bn' ? 'যেকোনো কিছু খুঁজুন...' : 'Search anything...'}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F3F4F6] border border-transparent focus:bg-white focus:border-slate-200 text-xs sm:text-sm text-[#202124] placeholder:text-slate-400 focus:outline-hidden transition-all"
          />

          {/* Quick Jump Search Results */}
          {searchResults.length > 0 && (
            <div className="absolute left-0 right-0 top-11 bg-white rounded-2xl border border-slate-200 shadow-xl py-1.5 z-50">
              {searchResults.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setGlobalSearch('');
                    navigate(item.route);
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-slate-50 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="flex items-center gap-2 text-xs font-bold text-[#202124] truncate">
                    {item.type === 'order' && <Package className="w-3.5 h-3.5 text-[#FF6B1A]" />}
                    {item.type === 'food' && <UtensilsCrossed className="w-3.5 h-3.5 text-[#FF6B1A]" />}
                    {item.type === 'rest' && <StoreIcon className="w-3.5 h-3.5 text-[#FF6B1A]" />}
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="text-[10px] font-semibold text-slate-400 shrink-0">
                    {item.sub}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right Actions: Language, Bell Alert, Super Admin Profile */}
      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        <button
          type="button"
          onClick={toggleLang}
          className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors flex items-center gap-1.5 cursor-pointer"
        >
          <Globe className="w-3.5 h-3.5 text-[#FF6B1A]" />
          <span className="hidden sm:inline">{lang === 'bn' ? 'বাংলা' : 'EN'}</span>
        </button>

        {/* Notifications Bell Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowNotifMenu((v) => !v);
              setShowProfileMenu(false);
            }}
            className="relative w-9 h-9 rounded-xl hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
            aria-label="Notifications"
          >
            <Bell className="w-5 h-5" />
            {pendingOrders.length > 0 && (
              <span className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-black flex items-center justify-center">
                {pendingOrders.length}
              </span>
            )}
          </button>

          {showNotifMenu && (
            <div className="absolute right-0 top-11 w-72 bg-white rounded-2xl border border-slate-200 shadow-xl p-3 space-y-2 z-50">
              <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
                <span className="text-xs font-extrabold text-[#202124]">
                  {lang === 'bn' ? 'নতুন বিজ্ঞপ্তি' : 'Alerts & Pending'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setShowNotifMenu(false);
                    navigate('/admin/promotions');
                  }}
                  className="text-[11px] font-bold text-[#FF6B1A] hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'ব্রডকাস্ট' : 'Broadcast'}
                </button>
              </div>
              {pendingOrders.length === 0 ? (
                <p className="text-xs text-slate-400 py-3 text-center">
                  {lang === 'bn' ? 'কোনো অপেক্ষমান অর্ডার নেই' : 'No pending orders'}
                </p>
              ) : (
                <div className="space-y-1.5 max-h-52 overflow-y-auto">
                  {pendingOrders.slice(0, 5).map((ord) => (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => {
                        setShowNotifMenu(false);
                        navigate('/admin/orders');
                      }}
                      className="w-full p-2 rounded-xl bg-orange-50/70 hover:bg-orange-100/80 text-left flex items-center justify-between text-xs cursor-pointer"
                    >
                      <span className="font-bold text-[#202124] truncate">
                        #{ord.order_code} • {ord.customer_name}
                      </span>
                      <span className="font-mono font-extrabold text-[#FF6B1A] shrink-0">
                        ৳{ord.total_amount}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Admin Profile Trigger */}
        <div className="relative pl-2 border-l border-slate-200">
          <button
            type="button"
            onClick={() => {
              setShowProfileMenu((v) => !v);
              setShowNotifMenu(false);
            }}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <img
              src="/assets/aistudio/file_00000000f0dc82089e50a4110908cc57_dfba1997.png"
              alt="Admin"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover bg-orange-50 border border-orange-200"
            />
            <div className="hidden md:block text-left leading-tight">
              <p className="text-xs font-extrabold text-[#202124]">
                {currentUser?.full_name || 'Admin'}
              </p>
              <p className="text-[11px] font-medium text-slate-500 flex items-center gap-0.5">
                <span>Super Admin</span>
                <ChevronDown className="w-3 h-3" />
              </p>
            </div>
          </button>

          {showProfileMenu && (
            <div className="absolute right-0 top-12 w-48 bg-white rounded-2xl border border-slate-200 shadow-xl py-1.5 z-50">
              <button
                type="button"
                onClick={() => {
                  setShowProfileMenu(false);
                  navigate('/');
                }}
                className="w-full px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#FF6B1A]" />
                <span>{lang === 'bn' ? 'কাস্টমার স্টোর দেখুন' : 'Customer Storefront'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowProfileMenu(false);
                  logout();
                  navigate('/admin/login');
                }}
                className="w-full px-3.5 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'লগআউট' : 'Logout'}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
