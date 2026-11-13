import { ArrowLeft, Flame, Search } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { FoodCard } from '../../components/customer/FoodCard';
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
    <div className="min-h-screen bg-slate-50/70 pb-24 md:pb-16 pt-4 sm:pt-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        {/* Top Page Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="w-10 h-10 rounded-xl bg-white border border-slate-200/90 flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] hover:border-[#FF6B1A] shadow-2xs transition-colors cursor-pointer shrink-0"
              aria-label="Back to Home"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg sm:text-2xl font-extrabold text-[#202124] flex items-center gap-2">
                <Flame className="w-5 h-5 text-[#FF6B1A]" />
                <span>{lang === 'bn' ? 'সকল জনপ্রিয় আইটেম' : 'All Popular Items'}</span>
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === 'bn'
                  ? `সবচেয়ে বেশি অর্ডার হওয়া মোট ${popularFoods.length} টি জনপ্রিয় খাবার`
                  : `Browse all ${popularFoods.length} most-ordered customer favorites`}
              </p>
            </div>
          </div>
        </div>

        {/* Search Bar (Name or Price e.g. 200) */}
        <div className="relative max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#FF6B1A]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              lang === 'bn'
                ? 'জনপ্রিয় খাবার বা দাম (যেমন: ২০০) লিখে খুঁজুন...'
                : 'Search popular food or price (e.g. 200)...'
            }
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-200/90 text-xs sm:text-sm text-slate-800 shadow-2xs focus:outline-hidden focus:border-[#FF6B1A]"
          />
        </div>

        {searchedPrice !== null && (
          <div className="px-3.5 py-2.5 rounded-xl bg-orange-50 border border-orange-200/80 text-xs font-bold text-slate-800">
            {lang === 'bn'
              ? `বাজেট সার্চ: ${formatPrice(searchedPrice)} (${formatPrice(
                  Math.max(0, searchedPrice - 50)
                )} – ${formatPrice(searchedPrice + 50)} রেঞ্জের জনপ্রিয় খাবার)`
              : `Budget Search: ${formatPrice(searchedPrice)} (${formatPrice(
                  Math.max(0, searchedPrice - 50)
                )} – ${formatPrice(searchedPrice + 50)} range)`}
          </div>
        )}

        {/* Popular Items Grid (2 per row on mobile, 3-4 on larger screens) */}
        {filteredPopularFoods.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-5">
            {filteredPopularFoods.map((food) => (
              <FoodCard
                key={food.id}
                food={food}
                onSelect={onSelectFood}
                onSelectRestaurant={(restId) => navigate(`/restaurant/${restId}`)}
              />
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200/90 p-10 text-center space-y-2">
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
