import { ArrowLeft, ChevronRight, Grid, Search, Utensils } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollReveal } from '../../components/common/ScrollReveal';
import { FoodCard } from '../../components/customer/FoodCard';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import { Category, Food } from '../../types';

interface CategoriesPageProps {
  navigate: (route: string) => void;
  onSelectFood: (food: Food) => void;
  initialCategoryId?: string;
}

export const CategoriesPage: React.FC<CategoriesPageProps> = ({
  navigate,
  onSelectFood,
  initialCategoryId,
}) => {
  const { lang } = useLanguage();
  const { selectedCity } = useCart();
  const [, setTick] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    initialCategoryId || null
  );

  useEffect(() => {
    setSelectedCategoryId(initialCategoryId || null);
  }, [initialCategoryId]);

  const handleSelectCategory = (catId: string | null) => {
    setSelectedCategoryId(catId);
    if (catId) {
      navigate(`/categories/${encodeURIComponent(catId)}`);
    } else {
      navigate('/categories');
    }
  };

  useEffect(() => {
    const unsub = subscribeToStore(() => {
      setTick((prev) => prev + 1);
    });
    return () => unsub();
  }, []);

  const categories = Store.getCategories().filter((c) => c.is_active);
  const allRestaurants = Store.getApprovedRestaurants();
  const restaurants = useMemo(() => {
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

  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (cat) =>
        (cat.name_bn || '').toLowerCase().includes(q) ||
        (cat.name || '').toLowerCase().includes(q)
    );
  }, [categories, searchQuery]);

  const activeCategory: Category | undefined = selectedCategoryId
    ? categories.find((c) => c.id === selectedCategoryId)
    : undefined;

  const categoryFoods = useMemo(() => {
    if (!selectedCategoryId) return [];
    return foods.filter((f) => f.category_id === selectedCategoryId);
  }, [foods, selectedCategoryId]);

  return (
    <div className="min-h-screen bg-[#FAFAFC] pb-24 md:pb-16 pt-4 sm:pt-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Top Page Header */}
        <div className="flex items-center justify-between gap-3 animate-fade-up">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && window.history.length > 1) {
                  window.history.back();
                } else if (selectedCategoryId) {
                  handleSelectCategory(null);
                } else {
                  navigate('/');
                }
              }}
              className="w-10 h-10 rounded-full bg-white shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)] flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] active:scale-95 transition-all cursor-pointer shrink-0"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg sm:text-2xl font-extrabold text-[#202124] flex items-center gap-2">
                <Grid className="w-5 h-5 text-[#FF6B1A]" />
                <span>
                  {activeCategory
                    ? lang === 'bn'
                      ? activeCategory.name_bn
                      : activeCategory.name
                    : lang === 'bn'
                    ? 'সকল খাবারের ক্যাটাগরি'
                    : 'All Food Categories'}
                </span>
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeCategory
                  ? lang === 'bn'
                    ? `এই ক্যাটাগরিতে মোট ${categoryFoods.length} টি খাবার রয়েছে`
                    : `${categoryFoods.length} items available in this category`
                  : lang === 'bn'
                  ? `মোট ${categories.length} টি ক্যাটাগরি`
                  : `${categories.length} categories`}
              </p>
            </div>
          </div>

          {selectedCategoryId && (
            <button
              type="button"
              onClick={() => handleSelectCategory(null)}
              className="px-4 py-2 rounded-full bg-white shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)] text-xs font-bold text-slate-700 hover:text-[#FF6B1A] transition-colors cursor-pointer shrink-0"
            >
              {lang === 'bn' ? 'সব ক্যাটাগরি' : 'All Categories'}
            </button>
          )}
        </div>

        {/* Category Search Bar (When viewing all categories) */}
        {!selectedCategoryId && (
          <div className="relative max-w-md animate-fade-up">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                lang === 'bn'
                  ? 'ক্যাটাগরির নাম লিখে খুঁজুন...'
                  : 'Search category by name...'
              }
              className="w-full pl-11 pr-4 py-3 rounded-full bg-white text-xs sm:text-sm text-slate-800 shadow-[0_6px_24px_-6px_rgba(15,23,42,0.08)] focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/30"
            />
          </div>
        )}

        {/* Top Circular Icons Grid + All Categories Photo Cards (Screen #4) */}
        {!selectedCategoryId ? (
          filteredCategories.length > 0 ? (
            <div className="space-y-7">
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-4 sm:gap-5">
                {filteredCategories.map((cat, idx) => {
                  const catName = lang === 'bn' ? cat.name_bn : cat.name;
                  return (
                    <ScrollReveal key={cat.id} delayMs={Math.min(idx * 35, 200)}>
                      <button
                        type="button"
                        onClick={() => handleSelectCategory(cat.id)}
                        className="w-full group flex flex-col items-center text-center gap-2 cursor-pointer active:scale-95 transition-transform"
                      >
                        <div className="relative w-20 h-20 sm:w-22 sm:h-22 rounded-full bg-white p-1.5 shadow-[0_6px_22px_-6px_rgba(15,23,42,0.1)] group-hover:shadow-[0_12px_26px_-6px_rgba(255,107,26,0.28)] group-hover:-translate-y-1 transition-all duration-300 flex items-center justify-center">
                          <div className="w-full h-full rounded-full overflow-hidden bg-orange-50/70 flex items-center justify-center">
                            {cat.image_url ? (
                              <img
                                src={cat.image_url}
                                alt={catName}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover group-hover:scale-108 transition-transform duration-300"
                              />
                            ) : (
                              <Utensils className="w-7 h-7 text-[#FF6B1A]/80" />
                            )}
                          </div>
                          <span
                            aria-hidden="true"
                            className="absolute bottom-0 right-0 w-5.5 h-5.5 rounded-full bg-[#FF6B1A] text-white text-[10px] ring-2 ring-white flex items-center justify-center shadow-xs"
                          >
                            {cat.icon ? cat.icon : <Utensils className="w-2.5 h-2.5" />}
                          </span>
                        </div>
                        <span className="text-xs sm:text-sm font-extrabold text-slate-800 group-hover:text-[#FF6B1A] transition-colors line-clamp-1">
                          {catName}
                        </span>
                      </button>
                    </ScrollReveal>
                  );
                })}
              </div>

              {/* All Categories Detailed Photo Cards */}
              <section className="space-y-3">
                <h2 className="text-sm sm:text-base font-extrabold text-[#202124]">
                  {lang === 'bn' ? 'সকল ক্যাটাগরি' : 'All Categories'}
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
                  {filteredCategories.map((cat, idx) => {
                    const catName = lang === 'bn' ? cat.name_bn : cat.name;
                    const itemCount = foods.filter((f) => f.category_id === cat.id).length;
                    return (
                      <ScrollReveal key={`card-${cat.id}`} delayMs={Math.min(idx * 35, 200)}>
                        <button
                          type="button"
                          onClick={() => handleSelectCategory(cat.id)}
                          className="w-full group bg-white rounded-3xl overflow-hidden shadow-[0_6px_24px_-6px_rgba(15,23,42,0.07)] hover:shadow-[0_14px_30px_-8px_rgba(255,107,26,0.2)] transition-all text-left cursor-pointer active:scale-98"
                        >
                          <div className="h-24 sm:h-28 w-full bg-orange-50 overflow-hidden">
                            {cat.image_url ? (
                              <img
                                src={cat.image_url}
                                alt={catName}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[#FF6B1A]">
                                <Utensils className="w-8 h-8" />
                              </div>
                            )}
                          </div>
                          <div className="p-3 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 truncate group-hover:text-[#FF6B1A] transition-colors">
                                {catName}
                              </h3>
                              <p className="text-[11px] font-semibold text-slate-400 tabular-nums">
                                {itemCount} {lang === 'bn' ? 'টি আইটেম' : 'items'}
                              </p>
                            </div>
                            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#FF6B1A] shrink-0" />
                          </div>
                        </button>
                      </ScrollReveal>
                    );
                  })}
                </div>
              </section>
            </div>
          ) : (
            <div className="bg-white rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] p-10 text-center space-y-2">
              <p className="text-sm font-bold text-slate-700">
                {lang === 'bn' ? 'কোনো ক্যাটাগরি পাওয়া যায়নি' : 'No categories found'}
              </p>
            </div>
          )
        ) : (
          /* Selected Category Foods View */
          <div className="space-y-5">
            {/* Horizontal Category Quick Switcher */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {categories.map((cat) => {
                const isSelected = cat.id === selectedCategoryId;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleSelectCategory(cat.id)}
                    className={`shrink-0 px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-[#FF6B1A] text-white shadow-[0_6px_16px_-4px_rgba(255,107,26,0.4)]'
                        : 'bg-white text-slate-700 shadow-[0_3px_10px_-3px_rgba(15,23,42,0.06)] hover:text-[#FF6B1A]'
                    }`}
                  >
                    <span>{lang === 'bn' ? cat.name_bn : cat.name}</span>
                  </button>
                );
              })}
            </div>

            {categoryFoods.length > 0 ? (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
                {categoryFoods.map((food, idx) => (
                  <ScrollReveal key={food.id} delayMs={Math.min(idx * 40, 220)}>
                    <FoodCard
                      food={food}
                      onSelect={onSelectFood}
                      onSelectRestaurant={(restId) => navigate(`/restaurant/${restId}`)}
                    />
                  </ScrollReveal>
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] p-10 text-center space-y-3">
                <p className="text-xs sm:text-sm font-bold text-slate-600">
                  {lang === 'bn'
                    ? 'এই ক্যাটাগরিতে বর্তমানে কোনো খাবার যুক্ত করা হয়নি।'
                    : 'No food items in this category yet.'}
                </p>
                <button
                  type="button"
                  onClick={() => handleSelectCategory(null)}
                  className="px-5 py-2.5 rounded-full bg-[#FF6B1A] text-white text-xs font-bold cursor-pointer"
                >
                  {lang === 'bn' ? 'অন্য ক্যাটাগরি দেখুন' : 'Browse Other Categories'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
