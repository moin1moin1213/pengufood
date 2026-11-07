import { Check, Clock, MapPin, Share2, Star } from 'lucide-react';
import React, { useState } from 'react';
import { shareRestaurantItem } from '../../services/share';
import { Language, Restaurant, RestaurantCardDesign } from '../../types';

export interface ThemePresetConfig {
  id: RestaurantCardDesign['themePreset'];
  label: string;
  labelBn: string;
  bgColor: string;
  bgGradientEnd: string;
  textColor: string;
  badgeColor: string;
  defaultBadge: string;
}

export const CARD_THEME_PRESETS: ThemePresetConfig[] = [
  {
    id: 'orange_sunset',
    label: 'Pengu Sunset',
    labelBn: 'পেঙ্গু অরেঞ্জ',
    bgColor: '#FF6B1A',
    bgGradientEnd: '#C2410C',
    textColor: '#FFFFFF',
    badgeColor: '#1E293B',
    defaultBadge: '🔥 সেরা',
  },
  {
    id: 'dark_luxe',
    label: 'Midnight Royal',
    labelBn: 'ডার্ক রয়েল',
    bgColor: '#1E293B',
    bgGradientEnd: '#0F172A',
    textColor: '#FFFFFF',
    badgeColor: '#FF6B1A',
    defaultBadge: '⭐ জনপ্রিয়',
  },
  {
    id: 'emerald_fresh',
    label: 'Fresh Emerald',
    labelBn: 'ফ্রেশ গ্রিন',
    bgColor: '#059669',
    bgGradientEnd: '#065F46',
    textColor: '#FFFFFF',
    badgeColor: '#F59E0B',
    defaultBadge: '🌿 তাজা',
  },
  {
    id: 'crimson_spice',
    label: 'Spicy Crimson',
    labelBn: 'স্পাইসি রেড',
    bgColor: '#E11D48',
    bgGradientEnd: '#9F1239',
    textColor: '#FFFFFF',
    badgeColor: '#FBBF24',
    defaultBadge: '🌶️ স্পেশাল',
  },
  {
    id: 'royal_purple',
    label: 'Royal Velvet',
    labelBn: 'রয়েল পার্পল',
    bgColor: '#7C3AED',
    bgGradientEnd: '#4C1D95',
    textColor: '#FFFFFF',
    badgeColor: '#EC4899',
    defaultBadge: '👑 প্রিমিয়াম',
  },
  {
    id: 'gold_feast',
    label: 'Golden Feast',
    labelBn: 'গোল্ডেন ফিস্ট',
    bgColor: '#D97706',
    bgGradientEnd: '#92400E',
    textColor: '#FFFFFF',
    badgeColor: '#111827',
    defaultBadge: '🍛 কাচ্চি',
  },
  {
    id: 'ocean_blue',
    label: 'Ocean Breeze',
    labelBn: 'ওশান ব্লু',
    bgColor: '#0284C7',
    bgGradientEnd: '#075985',
    textColor: '#FFFFFF',
    badgeColor: '#10B981',
    defaultBadge: '⚡ দ্রুত',
  },
  {
    id: 'clean_white',
    label: 'Minimal White',
    labelBn: 'ক্লিন হোয়াইট',
    bgColor: '#FFFFFF',
    bgGradientEnd: '#FFF7ED',
    textColor: '#1E293B',
    badgeColor: '#FF6B1A',
    defaultBadge: '✨ নতুন',
  },
];

export function getDefaultCardDesign(index = 0): RestaurantCardDesign {
  const preset = CARD_THEME_PRESETS[index % CARD_THEME_PRESETS.length];
  return {
    themePreset: preset.id,
    bgColor: preset.bgColor,
    bgGradientEnd: preset.bgGradientEnd,
    textColor: preset.textColor,
    badgeText: preset.defaultBadge,
    badgeColor: preset.badgeColor,
    layoutStyle: 'split',
    borderStyle: 'solid',
  };
}

interface RestaurantSliderCardProps {
  restaurant: Restaurant;
  index?: number;
  lang: Language;
  onClick?: () => void;
  className?: string;
}

export const RestaurantSliderCard: React.FC<RestaurantSliderCardProps> = ({
  restaurant,
  index = 0,
  lang,
  onClick,
  className = '',
}) => {
  const [copiedShare, setCopiedShare] = useState(false);
  const design: RestaurantCardDesign = restaurant.card_design || getDefaultCardDesign(index);
  const rName = lang === 'bn' ? restaurant.name_bn || restaurant.name : restaurant.name;
  const rAddress = lang === 'bn' ? restaurant.address_bn || restaurant.address : restaurant.address;

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const res = await shareRestaurantItem(restaurant, lang);
    if (res === 'copied' || res === 'shared') {
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    }
  };

  const shareBtn = (
    <button
      type="button"
      onClick={handleShare}
      title={lang === 'bn' ? 'রেস্তোরাঁ শেয়ার করুন' : 'Share restaurant'}
      aria-label="Share restaurant"
      className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-xs shrink-0 ${
        copiedShare
          ? 'bg-emerald-600 text-white'
          : 'bg-white/90 hover:bg-white text-slate-700 hover:text-[#FF6B1A]'
      }`}
    >
      {copiedShare ? (
        <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[2.5]" />
      ) : (
        <Share2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[2]" />
      )}
    </button>
  );

  const borderClass =
    design.borderStyle === 'glow'
      ? 'ring-2 ring-[#FF6B1A]/60 shadow-md shadow-orange-500/15'
      : design.borderStyle === 'solid'
      ? 'border border-slate-200/90 shadow-xs'
      : 'shadow-xs';

  const gradientBg = `linear-gradient(145deg, ${design.bgColor || '#FF6B1A'}, ${
    design.bgGradientEnd || '#C2410C'
  })`;

  const isLightBg =
    design.themePreset === 'clean_white' ||
    design.bgColor?.toUpperCase() === '#FFFFFF' ||
    design.bgColor?.toUpperCase() === '#FFF7ED';

  // 0. FULL OFFER CARD (100% Full Creative Image - No name/text on top, pure offer poster)
  if (design.layoutStyle === 'offer' || design.show_full_offer_card) {
    const offerImg = design.offer_banner_url || restaurant.image_url;
    return (
      <div
        onClick={onClick}
        className={`relative rounded-2xl overflow-hidden cursor-pointer group select-none transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] h-40 sm:h-48 flex flex-col justify-between ${borderClass} ${className}`}
        style={{ background: gradientBg }}
      >
        <img
          src={offerImg}
          alt={rName}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />

        {/* Minimal float action in top corner: only Share and optional tiny offer tag if present, no name on top */}
        <div className="relative z-10 p-1.5 sm:p-2 flex items-center justify-between w-full pointer-events-none">
          {design.badgeText ? (
            <span
              className="px-1.5 py-0.5 rounded-md text-[9px] sm:text-[10px] font-extrabold text-white truncate max-w-[65%] shadow-md pointer-events-auto"
              style={{ backgroundColor: design.badgeColor || '#FF6B1A' }}
            >
              {design.badgeText}
            </span>
          ) : (
            <span />
          )}
          <div className="pointer-events-auto">
            {shareBtn}
          </div>
        </div>
      </div>
    );
  }

  // 1. OVERLAY POSTER STYLE
  if (design.layoutStyle === 'overlay') {
    return (
      <div
        onClick={onClick}
        className={`relative rounded-2xl overflow-hidden cursor-pointer group select-none transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] h-40 sm:h-48 flex flex-col justify-between ${borderClass} ${className}`}
        style={{ background: gradientBg }}
      >
        <img
          src={restaurant.image_url}
          alt={rName}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
        />
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(to top, ${design.bgGradientEnd || '#0F172A'}F2 12%, ${
              design.bgColor || '#1E293B'
            }88 55%, transparent 100%)`,
          }}
        />

        {/* Top Row: Badge, Share & Rating */}
        <div className="relative z-10 p-2 sm:p-2.5 flex items-center justify-between gap-1">
          {design.badgeText ? (
            <span
              className="px-1.5 py-0.5 rounded-md text-[9px] sm:text-[10px] font-extrabold text-white truncate max-w-[55%] shadow-2xs"
              style={{ backgroundColor: design.badgeColor || '#FF6B1A' }}
            >
              {design.badgeText}
            </span>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-1 shrink-0">
            {shareBtn}
            <span className="px-1.5 py-0.5 rounded-md bg-black/60 backdrop-blur-xs text-white text-[9px] sm:text-[10px] font-bold flex items-center gap-0.5 shrink-0">
              <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
              {restaurant.rating}
            </span>
          </div>
        </div>

        {/* Bottom Info */}
        <div className="relative z-10 p-2 sm:p-3" style={{ color: design.textColor || '#FFFFFF' }}>
          <h3 className="text-[11px] sm:text-sm font-extrabold leading-tight line-clamp-2 drop-shadow-xs">
            {rName}
          </h3>
          <div className="mt-1 flex items-center justify-between text-[9px] sm:text-[11px] opacity-90 font-medium">
            <span className="truncate flex items-center gap-0.5">
              <Clock className="w-2.5 h-2.5 shrink-0" />
              <span className="truncate">{restaurant.delivery_time}</span>
            </span>
          </div>
        </div>
      </div>
    );
  }

  // 2. CIRCLE AVATAR / LOGO FRAME STYLE
  if (design.layoutStyle === 'circle') {
    return (
      <div
        onClick={onClick}
        className={`relative rounded-2xl overflow-hidden cursor-pointer group select-none transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] h-40 sm:h-48 p-2 sm:p-3 flex flex-col items-center justify-between text-center ${borderClass} ${className}`}
        style={{ background: gradientBg, color: design.textColor || '#FFFFFF' }}
      >
        {/* Top Badge */}
        <div className="w-full flex items-center justify-between gap-1">
          {design.badgeText ? (
            <span
              className="px-1.5 py-0.5 rounded-md text-[8px] sm:text-[10px] font-extrabold text-white truncate max-w-[55%]"
              style={{ backgroundColor: design.badgeColor || '#1E293B' }}
            >
              {design.badgeText}
            </span>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-1">
            {shareBtn}
            <span
              className={`px-1 py-0.5 rounded text-[9px] sm:text-[10px] font-bold flex items-center gap-0.5 ${
                isLightBg ? 'bg-slate-100 text-slate-800' : 'bg-black/25 text-white'
              }`}
            >
              <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
              {restaurant.rating}
            </span>
          </div>
        </div>

        {/* Center Circular Photo */}
        <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-full p-0.5 bg-white/90 shadow-md overflow-hidden shrink-0 my-0.5">
          <img
            src={restaurant.image_url}
            alt={rName}
            referrerPolicy="no-referrer"
            className="w-full h-full rounded-full object-cover group-hover:scale-110 transition-transform duration-300"
          />
        </div>

        {/* Bottom Title & Delivery */}
        <div className="w-full">
          <h3 className="text-[11px] sm:text-sm font-extrabold leading-tight line-clamp-1">
            {rName}
          </h3>
          <p className="text-[9px] sm:text-[10px] opacity-80 truncate mt-0.5">
            {restaurant.delivery_time}
          </p>
        </div>
      </div>
    );
  }

  // 3. COMPACT GLASS FRAME STYLE
  if (design.layoutStyle === 'compact') {
    return (
      <div
        onClick={onClick}
        className={`relative rounded-2xl overflow-hidden cursor-pointer group select-none transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] h-40 sm:h-48 p-1.5 sm:p-2 flex flex-col justify-between ${borderClass} ${className}`}
        style={{ background: gradientBg, color: design.textColor || '#FFFFFF' }}
      >
        <div className="relative h-22 sm:h-26 w-full rounded-xl overflow-hidden bg-slate-900/20">
          <img
            src={restaurant.image_url}
            alt={rName}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
          {design.badgeText && (
            <span
              className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-[8px] sm:text-[10px] font-extrabold text-white shadow-2xs truncate max-w-[65%]"
              style={{ backgroundColor: design.badgeColor || '#FF6B1A' }}
            >
              {design.badgeText}
            </span>
          )}
          <div className="absolute top-1.5 right-1.5 z-10">{shareBtn}</div>
        </div>

        <div className="px-1 pt-1 pb-0.5 flex-1 flex flex-col justify-between">
          <h3 className="text-[11px] sm:text-sm font-extrabold leading-tight line-clamp-1">
            {rName}
          </h3>
          <div className="flex items-center justify-between text-[9px] sm:text-[10px] opacity-90 font-semibold">
            <span className="flex items-center gap-0.5">
              <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
              {restaurant.rating}
            </span>
            <span className="truncate ml-1">{restaurant.delivery_time}</span>
          </div>
        </div>
      </div>
    );
  }

  // 4. DEFAULT: MODERN SPLIT CARD STYLE ('split')
  return (
    <div
      onClick={onClick}
      className={`relative rounded-2xl overflow-hidden cursor-pointer group select-none transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] h-40 sm:h-48 flex flex-col ${borderClass} ${className}`}
      style={{ background: gradientBg, color: design.textColor || '#FFFFFF' }}
    >
      {/* Top Image Half */}
      <div className="relative h-22 sm:h-26 w-full bg-slate-100 overflow-hidden shrink-0">
        <img
          src={restaurant.image_url}
          alt={rName}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
        {design.badgeText && (
          <span
            className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md text-[8px] sm:text-[10px] font-extrabold text-white shadow-xs truncate max-w-[65%]"
            style={{ backgroundColor: design.badgeColor || '#1E293B' }}
          >
            {design.badgeText}
          </span>
        )}
        <div className="absolute top-1.5 right-1.5 z-10">{shareBtn}</div>
        <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-black/70 backdrop-blur-xs text-white text-[9px] sm:text-[10px] font-bold flex items-center gap-0.5">
          <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
          {restaurant.rating}
        </span>
      </div>

      {/* Bottom Custom-Colored Info Panel */}
      <div className="p-2 sm:p-2.5 flex-1 flex flex-col justify-between">
        <div>
          <h3 className="text-[11px] sm:text-sm font-extrabold leading-tight line-clamp-1">
            {rName}
          </h3>
          {rAddress && (
            <p className="text-[9px] sm:text-[10px] opacity-80 truncate flex items-center gap-0.5 mt-0.5">
              <MapPin className="w-2.5 h-2.5 shrink-0" />
              <span className="truncate">{rAddress}</span>
            </p>
          )}
        </div>

        <div className="flex items-center justify-between text-[9px] sm:text-[10px] font-semibold opacity-95 pt-1 border-t border-current/10">
          <span className="flex items-center gap-0.5 truncate">
            <Clock className="w-2.5 h-2.5 shrink-0" />
            <span className="truncate">{restaurant.delivery_time}</span>
          </span>
        </div>
      </div>
    </div>
  );
};
