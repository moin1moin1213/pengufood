import { Bell, Globe, Menu, ShieldCheck } from 'lucide-react';
import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { Logo } from '../common/Logo';

interface AdminHeaderProps {
  currentRoute: string;
  onOpenMobileMenu: () => void;
  navigate: (route: string) => void;
}

export const AdminHeader: React.FC<AdminHeaderProps> = ({
  currentRoute,
  onOpenMobileMenu,
  navigate,
}) => {
  const { lang, toggleLang } = useLanguage();
  const { isSuperAdmin, unlockSuperAdmin } = useAuth();

  const getBreadcrumb = (route: string): string => {
    if (route === '/admin') return lang === 'bn' ? 'ড্যাশবোর্ড' : 'Overview & Control Center';
    if (route.startsWith('/admin/orders'))
      return lang === 'bn' ? 'অর্ডার ম্যানেজমেন্ট' : 'Order Management';
    if (route.startsWith('/admin/foods'))
      return lang === 'bn' ? 'খাবারের মেন্যু' : 'Food Catalog & Pricing';
    if (route.startsWith('/admin/categories'))
      return lang === 'bn' ? 'ক্যাটাগরি' : 'Menu Categories';
    if (route.startsWith('/admin/restaurants'))
      return lang === 'bn' ? 'রেস্তোরাঁ ও কমিশন' : 'Restaurant Management';
    if (route.startsWith('/admin/riders'))
      return lang === 'bn' ? 'রাইডার ম্যানেজমেন্ট' : 'Rider Management';
    if (route.startsWith('/admin/customers'))
      return lang === 'bn' ? 'কাস্টমার তালিকা' : 'Registered Customers';
    if (route.startsWith('/admin/delivery'))
      return lang === 'bn' ? 'ডেলিভারি জোন ও চার্জ' : 'Delivery Zone & Vehicle Fees';
    if (route.startsWith('/admin/promotions'))
      return lang === 'bn' ? 'প্রমোশন ও ব্যানার' : 'Notifications, Promotions & Banners';
    if (route.startsWith('/admin/finance'))
      return lang === 'bn' ? 'ফাইন্যান্স ও রিপোর্ট' : 'Finance, Commission & COD Reports';
    if (route.startsWith('/admin/settings'))
      return lang === 'bn'
        ? 'সুপার অ্যাডমিন সেটিংস ও API কন্ট্রোল'
        : 'Super Admin Settings & API Control';
    return 'Admin';
  };

  const handleFourClicksSuperAdmin = () => {
    navigate('/admin/settings');
  };

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-3 sticky top-0 z-30 shadow-2xs">
      {/* Left: Mobile hamburger + Logo (4-click Super Admin trigger) + Breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          onClick={onOpenMobileMenu}
          className="p-2 rounded-lg text-slate-600 hover:text-slate-900 lg:hidden cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Logo in Header so 4-click works on mobile & desktop anytime */}
        <div className="lg:hidden shrink-0">
          <Logo size="sm" onFourClicks={handleFourClicksSuperAdmin} />
        </div>

        <div className="hidden sm:flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 truncate">
          <span className="text-slate-400">
            {isSuperAdmin
              ? lang === 'bn'
                ? 'সুপার অ্যাডমিন'
                : 'Super Admin'
              : lang === 'bn'
              ? 'অ্যাডমিন'
              : 'Admin'}
          </span>
          <span className="text-slate-300">/</span>
          <span className="text-slate-900 font-bold truncate">{getBreadcrumb(currentRoute)}</span>
        </div>
      </div>

      {/* Right Actions */}
      <div className="flex items-center gap-2.5 shrink-0">
        {/* Quick Send Notification Button */}
        <button
          onClick={() => navigate('/admin/promotions')}
          className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-orange-50 text-[#FF6B1A] border border-orange-200 hover:bg-orange-100 transition-all cursor-pointer"
        >
          <Bell className="w-3.5 h-3.5 text-[#FF6B1A]" />
          <span>{lang === 'bn' ? 'নোটিফিকেশন পাঠান' : 'Send Notification'}</span>
        </button>

        {/* Language switcher */}
        <button
          onClick={toggleLang}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors flex items-center gap-1.5 select-none cursor-pointer"
        >
          <Globe className="w-3.5 h-3.5 text-[#FF6B1A]" />
          <span>{lang === 'bn' ? 'বাংলা' : 'English'}</span>
        </button>

        {/* Admin / Super Admin Badge */}
        <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
          {isSuperAdmin ? (
            <button
              type="button"
              onClick={() => navigate('/admin/settings')}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/50 text-amber-800 text-xs font-extrabold cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-amber-600" />
              <span>{lang === 'bn' ? 'সুপার অ্যাডমিন' : 'Super Admin'}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-[#202124] text-white flex items-center justify-center text-xs font-bold font-mono">
                AD
              </div>
              <span className="hidden md:inline text-xs font-bold text-slate-800">
                {lang === 'bn' ? 'অ্যাডমিন' : 'Admin'}
              </span>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
