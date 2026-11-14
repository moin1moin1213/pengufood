import { ArrowLeft, Flame, Minus, Plus, Search, Star, Utensils } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollReveal } from '../../components/common/ScrollReveal';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  filterFoodsBySmartSearch,
  parsePriceSearchQuery,
  Store,
  subscribeToStore,
} from '../../services/store';
import { Food } from '../../types';

interface PopularItemsPageProps {
  navigate: (route: string) => void;
  onSelectFood: (food: Food) => void;
}

export const PopularItemsPage: React.FC<PopularItemsPageProps> = ({
  navigate,
  onSelectFood,
}) => {
  const { lang, formatPrice } = useLanguage();
  const { addToCart, updateQuantity, getItemQuantity } = useCart();
  const [, setTick] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const unsub = subscribeToStore(() => {
      setTick((prev) => prev + 1);
    });
    return () => unsub();
  }, []);

  const allAvailableFoods = Store.getFoods().filter((f) => f.is_available);

  const popularFoods = useMemo(() => {
    const orderCounts = Store.getFoodOrderCounts();
    const marked = allAvailableFoods.filter((f) => f.is_popular);
    const pool = marked.length > 0 ? marked : allAvailableFoods;
    return [...pool].sort((a, b) => {
      const countDiff = (orderCounts[b.id] || 0) - (orderCounts[a.id] || 0);
      if (countDiff !== 0) return countDiff;
      const aPin = a.popular_mode === 'admin_on' ? 1 : 0;
      const bPin = b.popular_mode === 'admin_on' ? 1 : 0;
      return bPin - aPin;
    });
  }, [allAvailableFoods]);

  const searchedPrice = useMemo(() => parsePriceSearchQuery(searchQuery), [searchQuery]);

  const filteredPopularFoods = useMemo(() => {
    return filterFoodsBySmartSearch(popularFoods, searchQuery, lang);
  }, [popularFoods, searchQuery, lang]);

  return (
    <div className="min-h-screen bg-[#FAFAFC] pb-24 md:pb-16 pt-4 sm:pt-6">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        {/* Top Page Header (Screen #5) */}
        <div className="flex items-center justify-between gap-3 animate-fade-up">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="w-10 h-10 rounded-full bg-white shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)] flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] active:scale-95 transition-all cursor-pointer shrink-0"
              aria-label="Back to Home"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg sm:text-2xl font-extrabold text-[#202124] flex items-center gap-2">
                <Flame className="w-5 h-5 text-[#FF6B1A]" />
                <span>{lang === 'bn' ? 'জনপ্রিয় আইটেমসমূহ' : 'Popular Items'}</span>
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === 'bn'
                  ? `সবচেয়ে বেশি অর্ডার হওয়া মোট ${popularFoods.length} টি জনপ্রিয় খাবার`
                  : `${popularFoods.length} most-ordered customer favorites`}
              </p>
            </div>
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative max-w-md animate-fade-up">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#FF6B1A]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              lang === 'bn'
                ? 'জনপ্রিয় খাবার বা দাম (যেমন: ২০০) লিখে খুঁজুন...'
                : 'Search popular food or price (e.g. 200)...'
            }
            className="w-full pl-11 pr-4 py-3 rounded-full bg-white text-xs sm:text-sm text-slate-800 shadow-[0_6px_24px_-6px_rgba(15,23,42,0.08)] focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/30"
          />
        </div>

        {searchedPrice !== null && (
          <div className="px-4 py-2 rounded-full inline-block bg-[#FFF0E6] text-xs font-bold text-[#FF6B1A]">
            {lang === 'bn'
              ? `${formatPrice(searchedPrice)} বাজেটের জনপ্রিয় খাবার`
              : `Popular items around ${formatPrice(searchedPrice)}`}
          </div>
        )}

        {/* Horizontal Compact Food Cards matching Screen #5 */}
        {filteredPopularFoods.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
            {filteredPopularFoods.map((food, idx) => {
              const displayName = lang === 'bn' ? food.name_bn : food.name;
              const restaurant = Store.getRestaurantById(food.restaurant_id);
              const qty = getItemQuantity(food.id);
              const rating = restaurant?.rating || 4.7;

              return (
                <ScrollReveal key={food.id} delayMs={Math.min(idx * 35, 200)}>
                  <div
                    onClick={() => onSelectFood(food)}
                    className="bg-white p-3 rounded-2xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.07)] hover:shadow-[0_12px_28px_-6px_rgba(255,107,26,0.16)] transition-all flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <div className="w-18 h-18 sm:w-20 sm:h-20 rounded-2xl bg-slate-100 overflow-hidden shrink-0">
                        {food.image_url ? (
                          <img
                            src={food.image_url}
                            alt={displayName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-[#FFF0E6] text-[#FF6B1A]">
                            <Utensils className="w-6 h-6" />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-extrabold text-[#202124] truncate">
                          {displayName}
                        </h3>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs sm:text-sm font-extrabold text-[#202124] font-mono tabular-nums">
                            {formatPrice(food.price)}
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-xs font-bold text-slate-600">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                            {rating}
                          </span>
                        </div>
                        {restaurant && (
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">
                            {lang === 'bn' ? restaurant.name_bn : restaurant.name}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Circular Quick Add / Stepper Button */}
                    <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                      {qty > 0 ? (
                        <div className="flex items-center gap-1.5 bg-[#FFF0E6] px-1.5 py-1 rounded-full">
                          <button
                            type="button"
                            onClick={() => updateQuantity(food.id, qty - 1)}
                            className="w-7 h-7 rounded-full bg-white text-slate-700 flex items-center justify-center shadow-2xs cursor-pointer"
                            aria-label="Decrease"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-xs font-extrabold font-mono min-w-4 text-center text-[#202124]">
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => addToCart(food, 1)}
                            className="w-7 h-7 rounded-full bg-[#FF6B1A] text-white flex items-center justify-center shadow-2xs cursor-pointer"
                            aria-label="Increase"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => addToCart(food, 1)}
                          className="w-9 h-9 rounded-full bg-slate-100 hover:bg-[#FF6B1A] text-slate-700 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                          aria-label="Add to cart"
                        >
                          <Plus className="w-4.5 h-4.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </ScrollReveal>
              );
            })}
          </div>
        ) : (
          <div className="bg-white rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] p-10 text-center space-y-2">
            <p className="text-sm font-bold text-slate-700">
              {lang === 'bn'
                ? 'কোনো জনপ্রিয় খাবার পাওয়া যায়নি'
                : 'No matching popular items found'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
