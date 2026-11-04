import { CheckCircle2, Database, Globe, Menu, Shield } from 'lucide-react';
import React from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { isSupabaseConnected } from '../../services/supabase';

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
  const supabaseActive = isSupabaseConnected();

  const getBreadcrumb = (route: string): string => {
    if (route === '/admin') return 'Overview & Control Center';
    if (route.startsWith('/admin/orders')) return 'Order Management';
    if (route.startsWith('/admin/foods')) return 'Food Catalog & Pricing';
    if (route.startsWith('/admin/categories')) return 'Menu Categories';
    if (route.startsWith('/admin/restaurants')) return 'Restaurant Management';
    if (route.startsWith('/admin/riders')) return 'Rider Management';
    if (route.startsWith('/admin/customers')) return 'Registered Customers';
    if (route.startsWith('/admin/delivery')) return 'Delivery Zone & Vehicle Fees';
    if (route.startsWith('/admin/promotions')) return 'Promotions & Campaign Banners';
    if (route.startsWith('/admin/finance')) return 'Finance, Commission & COD Reports';
    if (route.startsWith('/admin/settings')) return 'System Settings & Supabase';
    return 'Admin';
  };

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30 shadow-2xs">
      {/* Left: Mobile hamburger + Breadcrumb */}
      <div className="flex items-center gap-3">
        <button
          onClick={onOpenMobileMenu}
          className="p-2 rounded-lg text-slate-600 hover:text-slate-900 lg:hidden"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700">
          <span className="text-slate-400">Admin</span>
          <span className="text-slate-300">/</span>
          <span className="text-slate-900 font-bold">{getBreadcrumb(currentRoute)}</span>
        </div>
      </div>

      {/* Right Actions */}
      <div className="flex items-center gap-3">
        {/* Supabase Status Pill */}
        <button
          onClick={() => navigate('/admin/settings')}
          className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-all ${
            supabaseActive
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-slate-100 text-slate-600 border-slate-200 hover:border-slate-300'
          }`}
          title="Click to configure Supabase"
        >
          <Database className="w-3.5 h-3.5 text-[#FF6B1A]" />
          <span>{supabaseActive ? 'Supabase Live' : 'Local Shared DB'}</span>
          {supabaseActive && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
        </button>

        {/* Language switcher */}
        <button
          onClick={toggleLang}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors flex items-center gap-1.5 select-none"
        >
          <Globe className="w-3.5 h-3.5 text-[#FF6B1A]" />
          <span>{lang === 'bn' ? 'বাংলা' : 'EN'}</span>
        </button>

        {/* Admin Badge */}
        <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
          <div className="w-8 h-8 rounded-full bg-[#202124] text-white flex items-center justify-center text-xs font-bold font-mono">
            AD
          </div>
          <span className="hidden md:inline text-xs font-bold text-slate-800">Dispatcher</span>
        </div>
      </div>
    </header>
  );
};
