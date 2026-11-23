import {
  Clock,
  Heart,
  Minus,
  Plus,
  Star,
  Store as StoreIcon,
  Utensils,
} from 'lucide-react';
import React, { useState } from 'react';
import { useCart } from '../../context/CartContext';
import { useFavorites } from '../../context/FavoritesContext';
import { useLanguage } from '../../context/LanguageContext';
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

  const quantity = getItemQuantity(food.id);
  const restaurant = Store.getRestaurantById(food.restaurant_id);
  const isFav = isFavorite(food.id);

  const effectiveDiscount =
    food.discount_percent && food.discount_percent > 0
      ? food.discount_percent
      : restaurant?.discount_percent && restaurant.discount_percent > 0
      ? restaurant.discount_percent
      : 0;

  const basePrice =
    food.original_price && food.original_price > food.price
      ? food.original_price
      : effectiveDiscount > 0 && !food.original_price
      ? Math.round(food.price / (1 - effectiveDiscount / 100))
      : food.price;

  const displayPrice =
    effectiveDiscount > 0 && basePrice > food.price
      ? food.price
      : effectiveDiscount > 0
      ? Math.max(1, Math.round((basePrice * (100 - effectiveDiscount)) / 100))
      : food.price;

  const originalPrice =
    effectiveDiscount > 0 && basePrice > displayPrice ? basePrice : food.original_price || 0;

  const displayName = lang === 'bn' ? food.name_bn : food.name;
  const restaurantName = restaurant
    ? lang === 'bn'
      ? restaurant.name_bn
      : restaurant.name
    : '';
  const ratingVal = restaurant?.rating || 4.7;

  return (
    <div className="group flex flex-col">
      {/* Standalone Rounded Image Card (No dish name inside image card) */}
      <div
        onClick={() => onSelect?.(food)}
        className="relative h-34 sm:h-44 w-full rounded-[20px] sm:rounded-3xl bg-white shadow-[0_6px_22px_-6px_rgba(15,23,42,0.1)] group-hover:shadow-[0_14px_30px_-8px_rgba(255,107,26,0.18)] group-hover:-translate-y-0.5 transition-all duration-300 cursor-pointer overflow-hidden select-none"
      >
        {!imageFailed && food.image_url ? (
          <img
            src={food.image_url}
            alt={displayName}
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-amber-50 to-orange-100 text-[#FF6B1A]">
            <Utensils className="w-7 h-7 sm:w-8 sm:h-8 opacity-80" />
          </div>
        )}

        {/* Top-Left Priority Badge */}
        {food.is_available && effectiveDiscount > 0 ? (
          <span className="absolute top-2.5 left-2.5 text-[10px] sm:text-[11px] font-extrabold text-white bg-rose-600 px-2.5 py-0.5 rounded-full shadow-xs">
            {lang === 'bn' ? `${effectiveDiscount}% ছাড়` : `${effectiveDiscount}% OFF`}
          </span>
        ) : food.is_popular && food.is_available ? (
          <span className="absolute top-2.5 left-2.5 text-[10px] sm:text-[11px] font-bold text-white bg-[#FF6B1A] px-2.5 py-0.5 rounded-full shadow-xs">
            {t('food.popular')}
          </span>
        ) : null}

        {/* Top-Right Clean Favorite Toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleFavorite(food.id);
          }}
          className={`absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer shadow-xs ${
            isFav
              ? 'bg-white text-rose-500 scale-105'
              : 'bg-white/90 hover:bg-white text-slate-500 hover:text-rose-500 backdrop-blur-xs'
          }`}
          title={isFav ? 'পছন্দের তালিকা থেকে সরান' : 'পছন্দের তালিকায় রাখুন'}
          aria-label="Toggle favorite"
        >
          <Heart
            className={`w-3.5 h-3.5 sm:w-4 sm:h-4 transition-transform duration-200 ${
              isFav ? 'fill-rose-500 text-rose-500 scale-110' : 'stroke-[2.2]'
            }`}
          />
        </button>

        {/* Bottom Gradient Scrim + Price & Add to Cart Overlaid on Image */}
        {food.is_available && (
          <>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/85 via-slate-900/40 to-transparent" />
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-x-2.5 bottom-2.5 z-10 flex items-center justify-between gap-2"
            >
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="text-sm sm:text-base font-black text-white font-mono tabular-nums whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
                  {formatPrice(displayPrice)}
                </span>
                {originalPrice > displayPrice && (
                  <span className="text-[10px] sm:text-xs font-bold text-white/75 line-through font-mono tabular-nums truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
                    {formatPrice(originalPrice)}
                  </span>
                )}
              </div>

              {quantity > 0 ? (
                <div className="flex items-center gap-1 bg-white/95 backdrop-blur-xs p-0.5 rounded-full shadow-md shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      updateQuantity(food.id, quantity - 1);
                    }}
                    className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 hover:text-red-600 flex items-center justify-center transition-colors cursor-pointer"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="text-xs font-extrabold font-mono min-w-4 text-center text-[#202124]">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      addToCart(food, 1);
                    }}
                    className="w-6 h-6 rounded-full bg-[#FF6B1A] text-white hover:bg-[#E85B0D] flex items-center justify-center transition-colors cursor-pointer"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    addToCart(food, 1);
                  }}
                  className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] active:scale-90 text-white shadow-[0_6px_16px_-2px_rgba(0,0,0,0.45)] ring-2 ring-white/80 flex items-center justify-center transition-all cursor-pointer shrink-0"
                  aria-label={t('food.add_to_cart')}
                  title={t('food.add_to_cart')}
                >
                  <Plus className="w-4 h-4 sm:w-4.5 sm:h-4.5 stroke-[2.75]" />
                </button>
              )}
            </div>
          </>
        )}

        {/* Out of Stock Scrim */}
        {!food.is_available && (
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center">
            <span className="text-[10px] sm:text-xs font-bold text-white uppercase tracking-wider px-3 py-1 bg-red-600/90 rounded-full">
              {t('food.out_of_stock')}
            </span>
          </div>
        )}
      </div>

      {/* Dish Name & Restaurant Metadata Underneath Image Card */}
      <div className="pt-2 px-1 flex-1 flex flex-col gap-0.5">
        <h3
          onClick={() => onSelect?.(food)}
          className="text-[13px] sm:text-[15px] font-extrabold text-[#202124] group-hover:text-[#FF6B1A] transition-colors cursor-pointer line-clamp-1 leading-snug"
        >
          {displayName}
        </h3>

        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500">
          {restaurantName ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectRestaurant?.(food.restaurant_id);
              }}
              className="truncate text-slate-500 hover:text-[#FF6B1A] flex items-center gap-1 cursor-pointer min-w-0"
            >
              <StoreIcon className="w-3 h-3 text-[#FF6B1A] shrink-0" />
              <span className="truncate">{restaurantName}</span>
            </button>
          ) : food.preparation_time ? (
            <span className="flex items-center gap-1 text-slate-400 truncate">
              <Clock className="w-3 h-3 shrink-0" />
              <span>{food.preparation_time}</span>
            </span>
          ) : (
            <span />
          )}

          <span className="inline-flex items-center gap-0.5 text-slate-700 font-bold shrink-0">
            <Star className="w-3 h-3 fill-[#FF6B1A] text-[#FF6B1A]" />
            <span>{ratingVal}</span>
          </span>
        </div>
      </div>
    </div>
  );
};
