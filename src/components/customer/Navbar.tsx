import { Globe, MapPin, MessageCircle, Phone, ShoppingBag, User } from 'lucide-react';
import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../context/LanguageContext';
import { Logo } from '../common/Logo';

interface NavbarProps {
  currentRoute: string;
  navigate: (route: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentRoute, navigate }) => {
  const { lang, toggleLang, t, formatPrice } = useLanguage();
  const { itemCount, subtotal } = useCart();
  const { currentUser, isAdmin } = useAuth();

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 md:gap-8">
        {/* Zone 1: Brand & Mathbaria Location */}
        <div className="flex items-center gap-3 sm:gap-6 shrink-0">
          <Logo size="md" showTagline onClick={() => navigate('/')} />

          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100/80 text-xs text-slate-700 font-medium">
            <MapPin className="w-3.5 h-3.5 text-[#FF6B1A] shrink-0" />
            <span className="whitespace-nowrap">{t('location.label')}</span>
          </div>
        </div>

        {/* Zone 2: 4-5 Clean Nav Links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-700">
          <button
            onClick={() => navigate('/')}
            className={`transition-colors whitespace-nowrap hover:text-[#FF6B1A] ${
              currentRoute === '/' ? 'text-[#FF6B1A] font-semibold' : ''
            }`}
          >
            {t('nav.home')}
          </button>
          <button
            onClick={() => navigate('/menu')}
            className={`transition-colors whitespace-nowrap hover:text-[#FF6B1A] ${
              currentRoute === '/menu' ? 'text-[#FF6B1A] font-semibold' : ''
            }`}
          >
            {t('nav.menu')}
          </button>
          <button
            onClick={() => navigate('/orders')}
            className={`transition-colors whitespace-nowrap hover:text-[#FF6B1A] ${
              currentRoute.startsWith('/orders') ? 'text-[#FF6B1A] font-semibold' : ''
            }`}
          >
            {t('nav.orders')}
          </button>

          {/* Only visible when already authenticated as admin */}
          {isAdmin && (
            <button
              onClick={() => navigate('/admin')}
              className="text-xs px-2.5 py-1 rounded-md bg-[#202124] text-white hover:bg-slate-800 transition-colors whitespace-nowrap flex items-center gap-1.5"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span>{t('nav.admin')}</span>
            </button>
          )}
        </nav>

        {/* Zone 3: Primary Actions (WhatsApp, Language, Cart, Profile) */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* WhatsApp Link */}
          <a
            href="https://wa.me/8801813097020"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold border border-emerald-200/80 transition-colors"
            title="WhatsApp: 01813097020"
          >
            <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
            <span className="font-mono text-[11px]">01813097020</span>
          </a>

          {/* Language Switcher */}
          <button
            onClick={toggleLang}
            title="Toggle Bangla / English"
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors flex items-center gap-1.5 select-none"
          >
            <Globe className="w-3.5 h-3.5 text-[#FF6B1A]" />
            <span className="uppercase">{lang === 'bn' ? 'বাংলা' : 'EN'}</span>
          </button>

          {/* Cart Button */}
          <button
            onClick={() => navigate('/cart')}
            className="relative px-3 py-1.5 rounded-lg bg-[#FF6B1A] text-white hover:bg-[#E85B0D] active:scale-95 transition-all flex items-center gap-2 text-sm font-semibold shadow-sm"
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="hidden sm:inline font-mono tabular-nums">
              {itemCount > 0 ? formatPrice(subtotal) : t('nav.cart')}
            </span>
            {itemCount > 0 && (
              <span className="bg-white text-[#FF6B1A] text-xs font-bold px-1.5 py-0.2 rounded-full min-w-5 h-5 flex items-center justify-center font-mono">
                {itemCount}
              </span>
            )}
          </button>

          {/* User Profile / Login */}
          <button
            onClick={() => navigate('/profile')}
            className={`p-2 rounded-lg border transition-colors ${
              currentRoute === '/profile'
                ? 'border-[#FF6B1A] bg-[#FF6B1A]/10 text-[#FF6B1A]'
                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
            title={currentUser ? currentUser.full_name : t('nav.login')}
          >
            <User className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
