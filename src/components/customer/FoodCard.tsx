import { Clock, Heart, Minus, Plus, Store as StoreIcon, Utensils } from 'lucide-react';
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

  const displayName = lang === 'bn' ? food.name_bn : food.name;
  const displayDesc = lang === 'bn' ? food.description_bn : food.description;
  const restaurantName = restaurant
    ? lang === 'bn'
      ? restaurant.name_bn
      : restaurant.name
    : '';

  return (
    <div className="group bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgba(0,0,0,0.03)] hover:shadow-md hover:border-slate-300 transition-all duration-200 flex flex-col overflow-hidden">
      {/* Food Image Area */}
      <div
        onClick={() => onSelect?.(food)}
        className="relative h-44 sm:h-48 w-full bg-slate-100 cursor-pointer overflow-hidden select-none"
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
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-amber-50 to-orange-100 text-[#FF6B1A] p-4 text-center">
            <Utensils className="w-8 h-8 mb-2 opacity-80" />
            <span className="text-xs font-semibold text-slate-700 line-clamp-1">{displayName}</span>
          </div>
        )}

        {/* Favorite Heart Toggle Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleFavorite(food.id);
          }}
          className={`absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer shadow-xs ${
            isFav
              ? 'bg-white text-rose-500 shadow-md scale-105'
              : 'bg-white/85 hover:bg-white text-slate-500 hover:text-rose-500 hover:scale-105'
          }`}
          title={isFav ? 'পছন্দের তালিকা থেকে সরান' : 'পছন্দের তালিকায় রাখুন'}
          aria-label="Toggle favorite"
        >
          <Heart
            className={`w-4 h-4 transition-transform duration-200 ${
              isFav ? 'fill-rose-500 text-rose-500 scale-110' : 'stroke-[2]'
            }`}
          />
        </button>

        {/* Quiet status metadata (Zero-Pill discipline) */}
        {!food.is_available && (
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center">
            <span className="text-xs font-bold text-white uppercase tracking-wider px-3 py-1 bg-red-600/90 rounded">
              {t('food.out_of_stock')}
            </span>
          </div>
        )}

        {food.is_popular && food.is_available && (
          <span className="absolute top-2.5 left-2.5 text-[11px] font-semibold text-white bg-[#FF6B1A] px-2 py-0.5 rounded shadow-sm">
            {t('food.popular')}
          </span>
        )}
      </div>

      {/* Card Body */}
      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          {/* Unboxed Metadata: Restaurant · Prep Time */}
          <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1.5 font-medium truncate">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectRestaurant?.(food.restaurant_id);
              }}
              className="truncate text-[#FF6B1A] hover:underline flex items-center gap-1 font-semibold"
              title="Filter by this restaurant"
            >
              <StoreIcon className="w-3 h-3 shrink-0" />
              <span className="truncate">{restaurantName}</span>
            </button>
            {food.preparation_time && (
              <>
                <span aria-hidden="true">·</span>
                <span className="flex items-center gap-1 shrink-0">
                  <Clock className="w-3 h-3 text-slate-400" />
                  {food.preparation_time}
                </span>
              </>
            )}
          </div>

          {/* Title */}
          <h3
            onClick={() => onSelect?.(food)}
            className="text-base font-bold text-[#202124] group-hover:text-[#FF6B1A] transition-colors cursor-pointer line-clamp-1"
          >
            {displayName}
          </h3>

          {/* Description */}
          <p className="mt-1 text-xs text-slate-500 line-clamp-2 leading-relaxed">
            {displayDesc}
          </p>
        </div>

        {/* Price & Action Row */}
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <div className="flex flex-col">
            <span className="text-xs text-slate-400 leading-none">মূল্য / Price</span>
            <span className="text-lg font-bold text-[#202124] font-mono tabular-nums leading-snug">
              {formatPrice(food.price)}
            </span>
          </div>

          {food.is_available ? (
            quantity > 0 ? (
              <div className="flex items-center gap-2 bg-slate-100 px-2 py-1 rounded-lg">
                <button
                  onClick={() => updateQuantity(food.id, quantity - 1)}
                  className="w-6 h-6 rounded bg-white text-slate-700 hover:text-red-600 shadow-xs flex items-center justify-center transition-colors"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="text-sm font-bold font-mono min-w-4 text-center">
                  {quantity}
                </span>
                <button
                  onClick={() => addToCart(food, 1)}
                  className="w-6 h-6 rounded bg-[#FF6B1A] text-white hover:bg-[#E85B0D] shadow-xs flex items-center justify-center transition-colors"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => addToCart(food, 1)}
                className="px-3.5 py-1.5 rounded-lg bg-[#FF6B1A] hover:bg-[#E85B0D] active:scale-95 text-white text-xs font-semibold transition-all flex items-center gap-1.5 shadow-xs whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('food.add_to_cart')}</span>
              </button>
            )
          ) : (
            <button
              disabled
              className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-400 text-xs font-medium cursor-not-allowed"
            >
              {t('food.out_of_stock')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
