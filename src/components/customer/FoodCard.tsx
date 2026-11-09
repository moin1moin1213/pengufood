import {
  Camera,
  Check,
  Clock,
  Heart,
  Minus,
  Plus,
  Share2,
  Store as StoreIcon,
  Utensils,
} from 'lucide-react';
import React, { useState } from 'react';
import { useCart } from '../../context/CartContext';
import { useFavorites } from '../../context/FavoritesContext';
import { useLanguage } from '../../context/LanguageContext';
import { shareFoodItem } from '../../services/share';
import { Store } from '../../services/store';
import { Food } from '../../types';

interface FoodCardProps {
  food: Food;
  onSelect?: (food: Food) => void;
  onSelectRestaurant?: (restaurantId: string) => void;
}

export const FoodCard: React.FC<FoodCardProps> = ({ food, onSelect, onSelectRestaurant }) => {
  const { lang, t, formatPrice } = useLanguage();
  const { addToCart, updateQuantity, getItemQuantity } = useCart();
  const { isFavorite, toggleFavorite } = useFavorites();
  const [imageFailed, setImageFailed] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  const quantity = getItemQuantity(food.id);
  const restaurant = Store.getRestaurantById(food.restaurant_id);
  const isFav = isFavorite(food.id);

  const displayName = lang === 'bn' ? food.name_bn : food.name;
  const displayDesc = lang === 'bn' ? food.description_bn : food.description;
  const restaurantName = restaurant
    ? lang === 'bn'
      ? restaurant.name_bn
      : restaurant.name
    : '';

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const res = await shareFoodItem(food, lang);
    if (res === 'copied' || res === 'shared') {
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    }
  };

  return (
    <div className="group bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(0,0,0,0.03)] hover:shadow-md hover:border-slate-300 transition-all duration-200 flex flex-col overflow-hidden">
      {/* Food Image Area */}
      <div
        onClick={() => onSelect?.(food)}
        className="relative h-32 sm:h-44 w-full bg-slate-100 cursor-pointer overflow-hidden select-none"
      >
        {!imageFailed && food.image_url ? (
          <img
            src={food.image_url}
            alt={displayName}
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ease-out"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-amber-50 to-orange-100 text-[#FF6B1A] p-3 text-center">
            <Utensils className="w-6 h-6 sm:w-8 sm:h-8 mb-1.5 opacity-80" />
            <span className="text-[11px] sm:text-xs font-semibold text-slate-700 line-clamp-1">{displayName}</span>
          </div>
        )}

        {/* Top-Right Action Buttons: Share & Favorite */}
        <div className="absolute top-2 right-2 z-10 flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleShare}
            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer shadow-xs ${
              copiedShare
                ? 'bg-emerald-600 text-white shadow-md scale-105'
                : 'bg-white/85 hover:bg-white text-slate-600 hover:text-[#FF6B1A] hover:scale-105'
            }`}
            title={lang === 'bn' ? 'খাবারটি শেয়ার করুন' : 'Share this food'}
            aria-label="Share food"
          >
            {copiedShare ? (
              <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.5]" />
            ) : (
              <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2]" />
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleFavorite(food.id);
            }}
            className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer shadow-xs ${
              isFav
                ? 'bg-white text-rose-500 shadow-md scale-105'
                : 'bg-white/85 hover:bg-white text-slate-500 hover:text-rose-500 hover:scale-105'
            }`}
            title={isFav ? 'পছন্দের তালিকা থেকে সরান' : 'পছন্দের তালিকায় রাখুন'}
            aria-label="Toggle favorite"
          >
            <Heart
              className={`w-3.5 h-3.5 sm:w-4 sm:h-4 transition-transform duration-200 ${
                isFav ? 'fill-rose-500 text-rose-500 scale-110' : 'stroke-[2]'
              }`}
            />
          </button>
        </div>

        {copiedShare && (
          <div className="absolute bottom-2 right-2 z-10 px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-bold shadow-md animate-in fade-in duration-150">
            {lang === 'bn' ? 'লিংক কপি হয়েছে!' : 'Link Copied!'}
          </div>
        )}

        {/* Quiet status metadata */}
        {!food.is_available && (
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center">
            <span className="text-[10px] sm:text-xs font-bold text-white uppercase tracking-wider px-2.5 py-1 bg-red-600/90 rounded">
              {t('food.out_of_stock')}
            </span>
          </div>
        )}

        {food.is_popular && food.is_available && (
          <span className="absolute top-2 left-2 text-[10px] sm:text-[11px] font-semibold text-white bg-[#FF6B1A] px-1.5 sm:px-2 py-0.5 rounded shadow-sm">
            {t('food.popular')}
          </span>
        )}

        {Boolean(food.discount_percent && food.discount_percent > 0 && food.is_available) && (
          <span className="absolute bottom-2 left-2 text-[10px] sm:text-[11px] font-extrabold text-white bg-emerald-600 px-2 py-0.5 rounded-md shadow-sm">
            {lang === 'bn' ? `${food.discount_percent}% ছাড়` : `${food.discount_percent}% OFF`}
          </span>
        )}

        {Array.isArray(food.images) && food.images.filter(Boolean).length > 1 && !copiedShare && (
          <span className="absolute bottom-2 right-2 text-[10px] font-semibold text-white bg-black/65 backdrop-blur-xs px-2 py-0.5 rounded-md flex items-center gap-1">
            <Camera className="w-3 h-3" />
            <span>{food.images.filter(Boolean).slice(0, 4).length}</span>
          </span>
        )}
      </div>

      {/* Card Body */}
      <div className="p-2.5 sm:p-4 flex-1 flex flex-col justify-between">
        <div>
          {/* Unboxed Metadata: Restaurant · Prep Time */}
          <div className="flex items-center gap-1 text-[10px] sm:text-xs text-slate-500 mb-1 font-medium truncate">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectRestaurant?.(food.restaurant_id);
              }}
              className="truncate text-[#FF6B1A] hover:underline flex items-center gap-1 font-semibold cursor-pointer"
              title="Filter by this restaurant"
            >
              <StoreIcon className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
              <span className="truncate">{restaurantName}</span>
            </button>
            {food.preparation_time && (
              <>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span className="hidden sm:flex items-center gap-1 shrink-0">
                  <Clock className="w-3 h-3 text-slate-400" />
                  {food.preparation_time}
                </span>
              </>
            )}
          </div>

          {/* Title */}
          <h3
            onClick={() => onSelect?.(food)}
            className="text-xs sm:text-base font-bold text-[#202124] group-hover:text-[#FF6B1A] transition-colors cursor-pointer line-clamp-1"
          >
            {displayName}
          </h3>

          {/* Description */}
          <p className="mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-slate-500 line-clamp-1 sm:line-clamp-2 leading-snug sm:leading-relaxed">
            {displayDesc}
          </p>
        </div>

        {/* Price & Action Row */}
        <div className="mt-2.5 sm:mt-4 pt-2 sm:pt-3 border-t border-slate-100 flex items-center justify-between gap-1.5">
          <div className="flex flex-col shrink-0">
            <span className="hidden sm:inline text-[11px] text-slate-400 leading-none">মূল্য / Price</span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-sm sm:text-lg font-extrabold text-[#202124] tabular-nums leading-snug whitespace-nowrap">
                {formatPrice(food.price)}
              </span>
              {Boolean(food.original_price && food.original_price > food.price) && (
                <span className="text-[10px] sm:text-xs font-bold text-slate-400 line-through tabular-nums">
                  {formatPrice(food.original_price!)}
                </span>
              )}
            </div>
          </div>

          {food.is_available ? (
            quantity > 0 ? (
              <div className="flex items-center gap-1 sm:gap-2 bg-slate-100 px-1.5 sm:px-2 py-1 rounded-lg shrink-0">
                <button
                  onClick={() => updateQuantity(food.id, quantity - 1)}
                  className="w-5 h-5 sm:w-6 sm:h-6 rounded bg-white text-slate-700 hover:text-red-600 shadow-xs flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                </button>
                <span className="text-xs sm:text-sm font-bold font-mono min-w-3.5 text-center">
                  {quantity}
                </span>
                <button
                  onClick={() => addToCart(food, 1)}
                  className="w-5 h-5 sm:w-6 sm:h-6 rounded bg-[#FF6B1A] text-white hover:bg-[#E85B0D] shadow-xs flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => addToCart(food, 1)}
                className="px-2.5 sm:px-3.5 py-1.5 rounded-lg bg-[#FF6B1A] hover:bg-[#E85B0D] active:scale-95 text-white text-[11px] sm:text-xs font-bold transition-all flex items-center gap-1 shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                <span className="sm:hidden">{lang === 'bn' ? 'যোগ করুন' : 'Add'}</span>
                <span className="hidden sm:inline">{t('food.add_to_cart')}</span>
              </button>
            )
          ) : (
            <button
              disabled
              className="px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg bg-slate-100 text-slate-400 text-[10px] sm:text-xs font-medium cursor-not-allowed shrink-0"
            >
              {t('food.out_of_stock')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
