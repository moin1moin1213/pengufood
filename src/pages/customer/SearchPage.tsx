import {
  ArrowLeft,
  Clock,
  Search,
  Star,
  Store as StoreIcon,
  Utensils,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollReveal } from '../../components/common/ScrollReveal';
import { FoodCard } from '../../components/customer/FoodCard';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  filterFoodsBySmartSearch,
  parsePriceSearchQuery,
  Store,
  subscribeToStore,
} from '../../services/store';
import { Food, Restaurant } from '../../types';

const RECENT_SEARCHES_KEY = 'pengufood_recent_searches_v1';

interface SearchPageProps {
  navigate: (route: string) => void;
  onSelectFood: (food: Food) => void;
  initialQuery?: string;
}

export const SearchPage: React.FC<SearchPageProps> = ({
  navigate,
  onSelectFood,
  initialQuery,
}) => {
  const { lang, formatPrice } = useLanguage();
  const { selectedCity } = useCart();
  const [query, setQuery] = useState(initialQuery || '');
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = localStorage.getItem(RECENT_SEARCHES_KEY);
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
    } catch {
      return [];
    }
  });
  const [, setTick] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (initialQuery !== undefined) {
      setQuery(initialQuery);
    }
  }, [initialQuery]);

  useEffect(() => {
    const unsub = subscribeToStore(() => {
      setTick((prev) => prev + 1);
    });
    return () => unsub();
  }, []);

  const persistRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean || clean.length < 2) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(
        0,
        6
      );
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const removeRecentSearch = (term: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((item) => item !== term);
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const categories = Store.getCategories().filter((c) => c.is_active);
  const allRestaurants = Store.getApprovedRestaurants();

  const restaurants: Restaurant[] = useMemo(() => {
    const cityMatches = allRestaurants.filter(
      (r) => !r.city_id || r.city_id === 'all' || r.city_id === selectedCity.id
    );
    return cityMatches.length > 0 ? cityMatches : allRestaurants;
  }, [allRestaurants, selectedCity.id]);

  const activeRestaurantIds = useMemo(
    () => new Set(restaurants.map((r) => r.id)),
    [restaurants]
  );

  const foods = useMemo(() => {
    const allAvailable = Store.getFoods().filter((f) => f.is_available);
    const cityFoods = allAvailable.filter(
      (f) => !f.restaurant_id || activeRestaurantIds.has(f.restaurant_id)
    );
    return cityFoods.length > 0 ? cityFoods : allAvailable;
  }, [activeRestaurantIds]);

  const popularTerms = useMemo(() => {
    const categoryTerms = categories
      .slice(0, 4)
      .map((c) => (lang === 'bn' ? c.name_bn : c.name))
      .filter(Boolean);
    if (categoryTerms.length >= 3) return categoryTerms;
    return lang === 'bn'
      ? ['বিরিয়ানি', 'বার্গার', 'পিৎজা', 'চিকেন']
      : ['Burger', 'Pizza', 'Biryani', 'Cake'];
  }, [categories, lang]);

  const trimmedQuery = query.trim();
  const searchedPrice = useMemo(() => parsePriceSearchQuery(query), [query]);

  const matchingRestaurants = useMemo(() => {
    if (!trimmedQuery || searchedPrice !== null) return [];
    const q = trimmedQuery.toLowerCase();
    return restaurants.filter((rest) => {
      const nameEn = (rest.name || '').toLowerCase();
      const nameBn = (rest.name_bn || '').toLowerCase();
      const address = (rest.address || '').toLowerCase();
      const tags = (rest.tags || []).join(' ').toLowerCase();
      return (
        nameEn.includes(q) ||
        nameBn.includes(q) ||
        address.includes(q) ||
        tags.includes(q)
      );
    });
  }, [restaurants, trimmedQuery, searchedPrice]);

  const matchingFoods = useMemo(() => {
    if (!trimmedQuery) return [];
    return filterFoodsBySmartSearch(foods, query, lang);
  }, [foods, query, trimmedQuery, lang]);

  const handleBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      window.history.back();
    } else {
      navigate('/');
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFC] pb-24 md:pb-16 pt-4 sm:pt-6">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Clean Pill Search Bar Header (Screen #3) */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (trimmedQuery) persistRecentSearch(trimmedQuery);
          }}
          className="flex items-center gap-2.5 sm:gap-3 animate-fade-up"
        >
          <button
            type="button"
            onClick={handleBack}
            className="w-11 h-11 rounded-full bg-white shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)] flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] active:scale-95 transition-all cursor-pointer shrink-0"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-[#FF6B1A] pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                lang === 'bn'
                  ? 'খাবার, রেস্তোরাঁ বা বাজেট (যেমন: ২০০) লিখুন...'
                  : 'Search food, restaurant...'
              }
              className="w-full pl-11 sm:pl-12 pr-11 py-3.5 rounded-full bg-white text-sm text-slate-800 shadow-[0_6px_24px_-6px_rgba(15,23,42,0.08)] focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/30 transition-all placeholder:text-slate-400"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-slate-100 text-slate-500 hover:text-slate-800 hover:bg-slate-200 flex items-center justify-center cursor-pointer transition-colors"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </form>

        {/* Live Search Results OR Recent + Popular Searches (Screen #3) */}
        {trimmedQuery ? (
          <div className="space-y-7">
            {/* Matching Restaurants */}
            {matchingRestaurants.length > 0 && (
              <section className="space-y-3 animate-fade-up">
                <h2 className="text-sm sm:text-base font-bold text-[#202124] flex items-center gap-2 px-1">
                  <StoreIcon className="w-4 h-4 text-[#FF6B1A]" />
                  <span>
                    {lang === 'bn' ? 'রেস্তোরাঁসমূহ' : 'Restaurants'} ({matchingRestaurants.length})
                  </span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {matchingRestaurants.map((rest, idx) => {
                    const restName = lang === 'bn' ? rest.name_bn : rest.name;
                    return (
                      <ScrollReveal key={rest.id} delayMs={Math.min(idx * 45, 220)}>
                        <button
                          type="button"
                          onClick={() => {
                            persistRecentSearch(trimmedQuery);
                            navigate(`/restaurant/${rest.id}`);
                          }}
                          className="w-full flex items-center gap-3.5 p-3 rounded-3xl bg-white shadow-[0_6px_24px_-6px_rgba(15,23,42,0.07)] hover:shadow-[0_12px_28px_-6px_rgba(255,107,26,0.16)] hover:-translate-y-0.5 text-left transition-all cursor-pointer"
                        >
                          <div className="w-14 h-14 rounded-2xl overflow-hidden bg-slate-100 shrink-0">
                            {rest.image_url ? (
                              <img
                                src={rest.image_url}
                                alt={restName}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-slate-400">
                                <StoreIcon className="w-6 h-6" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h3 className="text-sm font-bold text-slate-900 truncate">
                              {restName}
                            </h3>
                            <p className="text-xs text-slate-500 truncate mt-0.5">
                              {rest.delivery_time} ·{' '}
                              <span className="inline-flex items-center gap-0.5 text-amber-600 font-semibold">
                                <Star className="w-3 h-3 fill-amber-500 text-amber-500 inline" />
                                {rest.rating}
                              </span>
                            </p>
                          </div>
                        </button>
                      </ScrollReveal>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Matching Foods */}
            <section className="space-y-3.5">
              <div className="flex items-center justify-between gap-2 px-1 animate-fade-up">
                <h2 className="text-sm sm:text-base font-bold text-[#202124]">
                  {searchedPrice !== null
                    ? lang === 'bn'
                      ? `${formatPrice(searchedPrice)} বাজেটের খাবার (${matchingFoods.length})`
                      : `Budget Search: ${formatPrice(searchedPrice)} (${matchingFoods.length})`
                    : `${lang === 'bn' ? 'খাবারের ফলাফল' : 'Food Results'} (${matchingFoods.length})`}
                </h2>
              </div>

              {matchingFoods.length > 0 ? (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
                  {matchingFoods.map((food, idx) => (
                    <ScrollReveal key={food.id} delayMs={Math.min(idx * 40, 220)}>
                      <FoodCard
                        food={food}
                        onSelect={(f) => {
                          persistRecentSearch(trimmedQuery);
                          onSelectFood(f);
                        }}
                        onSelectRestaurant={(restId) => {
                          persistRecentSearch(trimmedQuery);
                          navigate(`/restaurant/${restId}`);
                        }}
                      />
                    </ScrollReveal>
                  ))}
                </div>
              ) : matchingRestaurants.length === 0 ? (
                <div className="bg-white rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] p-12 text-center space-y-3 animate-fade-up">
                  <div className="w-14 h-14 rounded-full bg-[#FFF0E6] text-[#FF6B1A] flex items-center justify-center mx-auto">
                    <Utensils className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-slate-700">
                    {searchedPrice !== null
                      ? lang === 'bn'
                        ? `${formatPrice(searchedPrice)}-এর আশেপাশে কোনো খাবার পাওয়া যায়নি।`
                        : `No items found around ${formatPrice(searchedPrice)}.`
                      : lang === 'bn'
                      ? `"${trimmedQuery}" নামে কোনো খাবার বা রেস্তোরাঁ পাওয়া যায়নি।`
                      : `No foods or restaurants matched "${trimmedQuery}".`}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      inputRef.current?.focus();
                    }}
                    className="px-5 py-2.5 rounded-full bg-[#FF6B1A] text-white text-xs font-bold cursor-pointer hover:bg-[#E85B0D] transition-colors"
                  >
                    {lang === 'bn' ? 'নতুন করে খুঁজুন' : 'Search Again'}
                  </button>
                </div>
              ) : null}
            </section>
          </div>
        ) : (
          <div className="space-y-6 animate-fade-up">
            {/* Recent Searches (Screen #3) */}
            {recentSearches.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-sm font-extrabold text-[#202124] px-1">
                  {lang === 'bn' ? 'সাম্প্রতিক সার্চ' : 'Recent Searches'}
                </h2>
                <div className="bg-white rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] divide-y divide-slate-100 overflow-hidden">
                  {recentSearches.map((term) => {
                    const lowerTerm = term.toLowerCase();
                    const matchedFood = foods.find(
                      (f) =>
                        (f.name || '').toLowerCase().includes(lowerTerm) ||
                        (f.name_bn || '').toLowerCase().includes(lowerTerm)
                    );
                    const matchedCat = !matchedFood
                      ? categories.find(
                          (c) =>
                            (c.name || '').toLowerCase().includes(lowerTerm) ||
                            (c.name_bn || '').toLowerCase().includes(lowerTerm)
                        )
                      : undefined;
                    const thumbUrl = matchedFood?.image_url || matchedCat?.image_url;

                    return (
                      <div
                        key={term}
                        className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setQuery(term);
                            persistRecentSearch(term);
                          }}
                          className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                        >
                          {thumbUrl ? (
                            <img
                              src={thumbUrl}
                              alt={term}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded-full object-cover bg-orange-50 shrink-0 shadow-2xs"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-[#FFF0E6] text-[#FF6B1A] flex items-center justify-center shrink-0">
                              <Clock className="w-4 h-4" />
                            </div>
                          )}
                          <span className="text-xs sm:text-sm font-semibold text-slate-800 truncate">
                            {term}
                          </span>
                        </button>
                      <button
                        type="button"
                        onClick={() => removeRecentSearch(term)}
                        className="w-7 h-7 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center cursor-pointer shrink-0"
                        aria-label="Remove search item"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Popular Searches (Screen #3) */}
            <section className="space-y-2.5">
              <h2 className="text-sm font-extrabold text-[#202124] px-1">
                {lang === 'bn' ? 'জনপ্রিয় সার্চ' : 'Popular Searches'}
              </h2>
              <div className="flex flex-wrap gap-2">
                {popularTerms.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => {
                      setQuery(term);
                      persistRecentSearch(term);
                    }}
                    className="px-4 py-2 rounded-full bg-white shadow-[0_4px_14px_-4px_rgba(15,23,42,0.07)] hover:bg-[#FFF0E6] hover:text-[#FF6B1A] text-xs font-bold text-slate-700 transition-colors cursor-pointer"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
