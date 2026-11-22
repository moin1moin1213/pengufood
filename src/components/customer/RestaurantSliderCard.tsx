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
    defaultBadge: 'সেরা',
  },
  {
    id: 'dark_luxe',
    label: 'Midnight Royal',
    labelBn: 'ডার্ক রয়েল',
    bgColor: '#1E293B',
    bgGradientEnd: '#0F172A',
    textColor: '#FFFFFF',
    badgeColor: '#FF6B1A',
    defaultBadge: 'জনপ্রিয়',
  },
  {
    id: 'emerald_fresh',
    label: 'Fresh Emerald',
    labelBn: 'ফ্রেশ গ্রিন',
    bgColor: '#059669',
    bgGradientEnd: '#065F46',
    textColor: '#FFFFFF',
    badgeColor: '#F59E0B',
    defaultBadge: 'তাজা',
  },
  {
    id: 'crimson_spice',
    label: 'Spicy Crimson',
    labelBn: 'স্পাইসি রেড',
    bgColor: '#E11D48',
    bgGradientEnd: '#9F1239',
    textColor: '#FFFFFF',
    badgeColor: '#FBBF24',
    defaultBadge: 'স্পেশাল',
  },
  {
    id: 'royal_purple',
    label: 'Royal Velvet',
    labelBn: 'রয়েল পার্পল',
    bgColor: '#7C3AED',
    bgGradientEnd: '#4C1D95',
    textColor: '#FFFFFF',
    badgeColor: '#EC4899',
    defaultBadge: 'প্রিমিয়াম',
  },
  {
    id: 'gold_feast',
    label: 'Golden Feast',
    labelBn: 'গোল্ডেন ফিস্ট',
    bgColor: '#D97706',
    bgGradientEnd: '#92400E',
    textColor: '#FFFFFF',
    badgeColor: '#111827',
    defaultBadge: 'কাচ্চি',
  },
  {
    id: 'ocean_blue',
    label: 'Ocean Breeze',
    labelBn: 'ওশান ব্লু',
    bgColor: '#0284C7',
    bgGradientEnd: '#075985',
    textColor: '#FFFFFF',
    badgeColor: '#10B981',
    defaultBadge: 'দ্রুত ডেলিভারি',
  },
  {
    id: 'clean_white',
    label: 'Minimal White',
    labelBn: 'ক্লিন হোয়াইট',
    bgColor: '#FFFFFF',
    bgGradientEnd: '#FFF7ED',
    textColor: '#1E293B',
    badgeColor: '#FF6B1A',
    defaultBadge: 'নতুন',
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
      ? 'ring-2 ring-[#FF6B1A]/60 shadow-[0_10px_28px_-8px_rgba(255,107,26,0.28)]'
      : design.borderStyle === 'solid'
      ? 'shadow-[0_6px_20px_-6px_rgba(15,23,42,0.14)]'
      : 'shadow-[0_6px_20px_-6px_rgba(15,23,42,0.12)]';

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
        className={`relative rounded-[20px] sm:rounded-3xl overflow-hidden cursor-pointer group select-none transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] h-46 sm:h-52 flex flex-col justify-between ${borderClass} ${className}`}
        style={{ background: gradientBg }}
      >
        <img
          src={offerImg}
          alt={rName}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />

        <div className="relative z-10 p-2.5 flex items-center justify-between w-full pointer-events-none">
          {design.badgeText ? (
            <span
              className="px-2 py-0.5 rounded-full text-[10px] font-extrabold text-white truncate max-w-[65%] shadow-md pointer-events-auto"
              style={{ backgroundColor: design.badgeColor || '#FF6B1A' }}
            >
              {design.badgeText}
            </span>
          ) : (
            <span />
          )}
          <div className="pointer-events-auto">{shareBtn}</div>
        </div>
      </div>
    );
  }

  // 1. OVERLAY POSTER STYLE
  if (design.layoutStyle === 'overlay') {
    return (
      <div
        onClick={onClick}
        className={`relative rounded-[20px] sm:rounded-3xl overflow-hidden cursor-pointer group select-none transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] h-46 sm:h-52 flex flex-col justify-between ${borderClass} ${className}`}
        style={{ background: gradientBg }}
      >
        <img
          src={restaurant.banner_url || restaurant.image_url}
          alt={rName}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(to top, ${design.bgGradientEnd || '#0F172A'}F2 18%, ${
              design.bgColor || '#1E293B'
            }77 58%, transparent 100%)`,
          }}
        />

        <div className="relative z-10 p-2.5 flex items-center justify-between gap-1">
          {design.badgeText ? (
            <span
              className="px-2 py-0.5 rounded-full text-[10px] font-extrabold text-white truncate max-w-[55%] shadow-xs"
              style={{ backgroundColor: design.badgeColor || '#FF6B1A' }}
            >
              {design.badgeText}
            </span>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-1.5 shrink-0">
            {shareBtn}
            <span className="px-2 py-0.5 rounded-full bg-white/90 text-slate-900 text-[10px] font-extrabold flex items-center gap-0.5 shadow-xs">
              <Star className="w-2.5 h-2.5 fill-[#FF6B1A] text-[#FF6B1A]" />
              {restaurant.rating}
            </span>
          </div>
        </div>

        <div className="relative z-10 p-3" style={{ color: design.textColor || '#FFFFFF' }}>
          <h3 className="text-sm font-extrabold leading-tight line-clamp-1 drop-shadow-xs">
            {rName}
          </h3>
          {rAddress && (
            <p className="text-[11px] opacity-85 truncate mt-0.5">{rAddress}</p>
          )}
          <div className="mt-1.5 flex items-center gap-2 text-[11px] opacity-90 font-semibold">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3 shrink-0" />
              <span>{restaurant.delivery_time}</span>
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
        className={`relative rounded-[20px] sm:rounded-3xl overflow-hidden cursor-pointer group select-none transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] h-46 sm:h-52 p-3 flex flex-col items-center justify-between text-center ${borderClass} ${className}`}
        style={{ background: gradientBg, color: design.textColor || '#FFFFFF' }}
      >
        <div className="w-full flex items-center justify-between gap-1">
          {design.badgeText ? (
            <span
              className="px-2 py-0.5 rounded-full text-[10px] font-extrabold text-white truncate max-w-[55%]"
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
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-0.5 ${
                isLightBg ? 'bg-slate-100 text-slate-800' : 'bg-black/25 text-white'
              }`}
            >
              <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
              {restaurant.rating}
            </span>
          </div>
        </div>

        <div className="w-18 h-18 sm:w-20 sm:h-20 rounded-full p-0.5 bg-white/95 shadow-md overflow-hidden shrink-0">
          <img
            src={restaurant.image_url}
            alt={rName}
            referrerPolicy="no-referrer"
            className="w-full h-full rounded-full object-cover group-hover:scale-110 transition-transform duration-300"
          />
        </div>

        <div className="w-full">
          <h3 className="text-xs sm:text-sm font-extrabold leading-tight line-clamp-1">
            {rName}
          </h3>
          <p className="text-[11px] opacity-85 truncate mt-0.5">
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
        className={`relative rounded-[20px] sm:rounded-3xl overflow-hidden cursor-pointer group select-none transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] h-46 sm:h-52 p-2.5 flex flex-col justify-between ${borderClass} ${className}`}
        style={{ background: gradientBg, color: design.textColor || '#FFFFFF' }}
      >
        <div className="relative h-28 sm:h-31 w-full rounded-2xl overflow-hidden bg-slate-900/20">
          <img
            src={restaurant.banner_url || restaurant.image_url}
            alt={rName}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
          {design.badgeText && (
            <span
              className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-extrabold text-white shadow-2xs truncate max-w-[65%]"
              style={{ backgroundColor: design.badgeColor || '#FF6B1A' }}
            >
              {design.badgeText}
            </span>
          )}
          <div className="absolute top-2 right-2 z-10">{shareBtn}</div>
        </div>

        <div className="px-1 pt-1.5 pb-0.5 flex-1 flex flex-col justify-between">
          <h3 className="text-xs sm:text-sm font-extrabold leading-tight line-clamp-1">
            {rName}
          </h3>
          <div className="flex items-center justify-between text-[11px] opacity-90 font-semibold">
            <span className="flex items-center gap-1">
              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
              {restaurant.rating}
            </span>
            <span className="truncate ml-1">{restaurant.delivery_time}</span>
          </div>
        </div>
      </div>
    );
  }

  // 4. DEFAULT: MODERN CLEAN WHITE STORE CARD ('split') matching Screen #2 & Clean Editorial UI
  const useColoredSurface =
    Boolean(restaurant.card_design) &&
    design.themePreset !== 'clean_white' &&
    design.themePreset !== 'orange_sunset';

  return (
    <div
      onClick={onClick}
      className={`relative rounded-[20px] sm:rounded-3xl overflow-hidden cursor-pointer group select-none transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] h-46 sm:h-52 flex flex-col ${
        useColoredSurface
          ? borderClass
          : 'bg-white shadow-[0_6px_22px_-6px_rgba(15,23,42,0.08)] hover:shadow-[0_14px_30px_-8px_rgba(255,107,26,0.16)]'
      } ${className}`}
      style={
        useColoredSurface
          ? { background: gradientBg, color: design.textColor || '#FFFFFF' }
          : undefined
      }
    >
      {/* Top Full-Bleed Restaurant Cover */}
      <div className="relative h-27 sm:h-31 w-full bg-slate-100 overflow-hidden shrink-0">
        <img
          src={restaurant.banner_url || restaurant.image_url}
          alt={rName}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />

        {restaurant.discount_percent && restaurant.discount_percent > 0 ? (
          <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold text-white bg-rose-600 shadow-xs z-10 flex items-center gap-1">
            <span>🔥</span>
            <span>{lang === 'bn' ? `${restaurant.discount_percent}% ছাড়` : `${restaurant.discount_percent}% OFF`}</span>
          </span>
        ) : design.badgeText ? (
          <span
            className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold text-white shadow-xs truncate max-w-[60%]"
            style={{ backgroundColor: useColoredSurface ? design.badgeColor || '#1E293B' : '#FF6B1A' }}
          >
            {design.badgeText}
          </span>
        ) : null}

        <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1.5">
          {shareBtn}
        </div>

        <span className="absolute bottom-2 right-2.5 px-2 py-0.5 rounded-full bg-white/95 backdrop-blur-xs text-[#202124] text-[10px] sm:text-[11px] font-extrabold flex items-center gap-1 shadow-xs">
          <Star className="w-3 h-3 fill-[#FF6B1A] text-[#FF6B1A]" />
          <span>{restaurant.rating}</span>
        </span>
      </div>

      {/* Bottom Info Panel */}
      <div
        className={`p-3 sm:p-3.5 flex-1 flex flex-col justify-between ${
          useColoredSurface ? '' : 'bg-white text-[#202124]'
        }`}
      >
        <div className="min-w-0">
          <h3 className="text-xs sm:text-sm font-extrabold leading-snug line-clamp-1 group-hover:text-[#FF6B1A] transition-colors">
            {rName}
          </h3>
          {rAddress && (
            <p
              className={`text-[11px] truncate flex items-center gap-1 mt-0.5 ${
                useColoredSurface ? 'opacity-85' : 'text-slate-500'
              }`}
            >
              <MapPin
                className={`w-3 h-3 shrink-0 ${
                  useColoredSurface ? '' : 'text-[#FF6B1A]'
                }`}
              />
              <span className="truncate">{rAddress}</span>
            </p>
          )}
        </div>

        <div
          className={`flex items-center justify-between text-[11px] font-bold pt-1.5 border-t ${
            useColoredSurface
              ? 'border-white/15 opacity-95'
              : 'border-slate-100 text-slate-600'
          }`}
        >
          <span className="flex items-center gap-1 truncate">
            <Clock
              className={`w-3 h-3 shrink-0 ${
                useColoredSurface ? '' : 'text-[#FF6B1A]'
              }`}
            />
            <span className="truncate">{restaurant.delivery_time}</span>
          </span>
          {restaurant.min_order > 0 && (
            <span
              className={`text-[10px] font-mono shrink-0 ${
                useColoredSurface ? 'opacity-90' : 'text-slate-400'
              }`}
            >
              ৳{restaurant.min_order} min
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
