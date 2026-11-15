import React from 'react';
import {
  LayoutDashboard,
  Package,
  MapPin,
  Wallet,
  User,
  Settings,
  HelpCircle,
  LogOut,
  X,
} from 'lucide-react';
import { Rider } from '../../types';
import riderScooterMascot from '../../assets/images/rider_penguin_scooter_1794727520194.jpg';

export type RiderPortalTab = 'home' | 'orders' | 'map' | 'earnings-report' | 'profile';

interface RiderDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  rider: Rider;
  activeTab: RiderPortalTab;
  onSelectTab: (tab: RiderPortalTab) => void;
  onOpenSettings: () => void;
  onOpenSupport: () => void;
  onLogout: () => void;
  activeOrdersCount: number;
  lang: 'bn' | 'en';
}

export const RiderDrawer: React.FC<RiderDrawerProps> = ({
  isOpen,
  onClose,
  rider,
  activeTab,
  onSelectTab,
  onOpenSettings,
  onOpenSupport,
  onLogout,
  activeOrdersCount,
  lang,
}) => {
  if (!isOpen) return null;

  const riderCode = `Rider #${rider.id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase() || 'PF101'}`;

  const navItems: Array<{
    id: string;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
    active: boolean;
    onClick: () => void;
  }> = [
    {
      id: 'home',
      label: lang === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard',
      icon: LayoutDashboard,
      active: activeTab === 'home',
      onClick: () => {
        onSelectTab('home');
        onClose();
      },
    },
    {
      id: 'orders',
      label: lang === 'bn' ? 'অর্ডার সমূহ' : 'Orders',
      icon: Package,
      badge: activeOrdersCount > 0 ? activeOrdersCount : undefined,
      active: activeTab === 'orders',
      onClick: () => {
        onSelectTab('orders');
        onClose();
      },
    },
    {
      id: 'map',
      label: lang === 'bn' ? 'লাইভ ম্যাপ' : 'Live Map',
      icon: MapPin,
      active: activeTab === 'map',
      onClick: () => {
        onSelectTab('map');
        onClose();
      },
    },
    {
      id: 'earnings',
      label: lang === 'bn' ? 'আয় ও ওয়ালেট' : 'Earnings',
      icon: Wallet,
      active: activeTab === 'earnings-report',
      onClick: () => {
        onSelectTab('earnings-report');
        onClose();
      },
    },
    {
      id: 'profile',
      label: lang === 'bn' ? 'প্রোফাইল' : 'Profile',
      icon: User,
      active: activeTab === 'profile',
      onClick: () => {
        onSelectTab('profile');
        onClose();
      },
    },
    {
      id: 'settings',
      label: lang === 'bn' ? 'সেটিংস' : 'Settings',
      icon: Settings,
      active: false,
      onClick: () => {
        onOpenSettings();
        onClose();
      },
    },
    {
      id: 'support',
      label: lang === 'bn' ? 'সাপোর্ট' : 'Support',
      icon: HelpCircle,
      active: false,
      onClick: () => {
        onOpenSupport();
        onClose();
      },
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-out Drawer Surface */}
      <aside className="relative z-10 w-[290px] max-w-[82vw] bg-white h-full flex flex-col shadow-2xl overflow-hidden animate-in slide-in-from-left duration-200">
        {/* Top Curved Orange Header */}
        <div className="relative bg-[#FF6B1A] text-white px-5 pt-7 pb-9">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex flex-col items-start gap-2.5">
            <div className="w-16 h-16 rounded-full bg-white p-0.5 shadow-md overflow-hidden border-2 border-white">
              <img
                src={rider.image_url || riderScooterMascot}
                alt={rider.name_bn || rider.name}
                className="w-full h-full object-cover rounded-full"
              />
            </div>
            <div>
              <h2 className="text-lg font-extrabold leading-tight">
                {rider.name_bn || rider.name}
              </h2>
              <p className="text-xs text-white/85 font-mono mt-0.5">
                {riderCode}
              </p>
            </div>
          </div>

          <svg
            viewBox="0 0 300 28"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="absolute bottom-0 inset-x-0 w-full h-6"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d="M0 28C80 4 210 0 300 24V28H0Z" fill="#FFFFFF" />
          </svg>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center justify-between text-sm font-bold transition-colors cursor-pointer ${
                  item.active
                    ? 'bg-[#FFF3EC] text-[#FF6B1A]'
                    : 'text-[#1E2026] hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`w-4 h-4 ${
                      item.active ? 'text-[#FF6B1A]' : 'text-slate-600'
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {typeof item.badge === 'number' && (
                  <span className="px-2 py-0.5 rounded-full bg-[#FF6B1A] text-white text-[10px] font-mono tabular-nums font-bold">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-2 mt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                onLogout();
                onClose();
              }}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-sm font-bold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>{lang === 'bn' ? 'লগআউট' : 'Logout'}</span>
            </button>
          </div>
        </nav>

        {/* Bottom Brand Tagline */}
        <div className="p-4 border-t border-slate-100 text-center bg-gradient-to-t from-orange-50/60 to-white">
          <div className="text-base font-black tracking-tight">
            <span className="text-[#1E2026]">Pengu</span>
            <span className="text-[#FF6B1A]">Food</span>
          </div>
          <p className="text-[11px] font-bold text-slate-600 mt-0.5">
            Ride · Earn · Grow
          </p>
        </div>
      </aside>
    </div>
  );
};
