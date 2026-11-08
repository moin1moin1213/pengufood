import { ArrowLeft, ChevronRight, Grid, Search, Utensils } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { FoodCard } from '../../components/customer/FoodCard';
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
  const foods = Store.getFoods().filter((f) => f.is_available);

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
    <div className="min-h-screen bg-slate-50/70 pb-24 md:pb-16 pt-4 sm:pt-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
        {/* Top Page Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (selectedCategoryId) {
                  handleSelectCategory(null);
                } else {
                  navigate('/');
                }
              }}
              className="w-10 h-10 rounded-xl bg-white border border-slate-200/90 flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] hover:border-[#FF6B1A] shadow-2xs transition-colors cursor-pointer shrink-0"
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
                  ? `মোট ${categories.length} টি ক্যাটাগরি • যেকোনো ক্যাটাগরিতে ক্লিক করে খাবার দেখুন`
                  : `Browse all ${categories.length} categories`}
              </p>
            </div>
          </div>

          {selectedCategoryId && (
            <button
              type="button"
              onClick={() => handleSelectCategory(null)}
              className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-[#FF6B1A] text-xs font-bold text-slate-700 hover:text-[#FF6B1A] transition-colors cursor-pointer shrink-0"
            >
              {lang === 'bn' ? 'সব ক্যাটাগরি' : 'All Categories'}
            </button>
          )}
        </div>

        {/* Category Search Bar (When viewing all categories) */}
        {!selectedCategoryId && (
          <div className="relative max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                lang === 'bn'
                  ? 'ক্যাটাগরির নাম লিখে খুঁজুন...'
                  : 'Search category by name...'
              }
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-200/90 text-xs sm:text-sm text-slate-800 shadow-2xs focus:outline-hidden focus:border-[#FF6B1A]"
            />
          </div>
        )}

        {/* All Categories Grid */}
        {!selectedCategoryId ? (
          filteredCategories.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
              {filteredCategories.map((cat) => {
                const catName = lang === 'bn' ? cat.name_bn : cat.name;
                const itemCount = foods.filter((f) => f.category_id === cat.id).length;

                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleSelectCategory(cat.id)}
                    className="group bg-white rounded-2xl border border-slate-200/90 hover:border-[#FF6B1A] shadow-2xs hover:shadow-md transition-all p-4 flex flex-col items-center text-center justify-between gap-2.5 cursor-pointer active:scale-98"
                  >
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-orange-50/80 border border-orange-100 flex items-center justify-center overflow-hidden group-hover:scale-105 transition-transform">
                      {cat.image_url ? (
                        <img
                          src={cat.image_url}
                          alt={catName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-3xl sm:text-4xl select-none">
                          {cat.icon || '🍽️'}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1 w-full">
                      <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 group-hover:text-[#FF6B1A] transition-colors leading-snug">
                        {catName}
                      </h3>
                      <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 group-hover:bg-orange-50 text-[10px] sm:text-[11px] font-bold text-slate-600 group-hover:text-[#FF6B1A] transition-colors">
                        <Utensils className="w-3 h-3" />
                        <span>
                          {itemCount} {lang === 'bn' ? 'টি খাবার' : 'items'}
                        </span>
                        <ChevronRight className="w-3 h-3" />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-10 text-center space-y-2">
              <p className="text-sm font-bold text-slate-700">
                {lang === 'bn' ? 'কোনো ক্যাটাগরি পাওয়া যায়নি' : 'No categories found'}
              </p>
            </div>
          )
        ) : (
          /* Selected Category Foods View */
          <div className="space-y-4">
            {/* Horizontal Category Quick Switcher Pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {categories.map((cat) => {
                const isSelected = cat.id === selectedCategoryId;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleSelectCategory(cat.id)}
                    className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#FF6B1A] text-white border-[#FF6B1A] shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-[#FF6B1A]'
                    }`}
                  >
                    <span>{cat.icon || '🍽️'}</span>
                    <span>{lang === 'bn' ? cat.name_bn : cat.name}</span>
                  </button>
                );
              })}
            </div>

            {categoryFoods.length > 0 ? (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-5">
                {categoryFoods.map((food) => (
                  <FoodCard
                    key={food.id}
                    food={food}
                    onSelect={onSelectFood}
                    onSelectRestaurant={(restId) => navigate(`/restaurant/${restId}`)}
                  />
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200/90 p-10 text-center space-y-3">
                <p className="text-xs sm:text-sm font-bold text-slate-600">
                  {lang === 'bn'
                    ? 'এই ক্যাটাগরিতে বর্তমানে কোনো খাবার যুক্ত করা হয়নি।'
                    : 'No food items in this category yet.'}
                </p>
                <button
                  type="button"
                  onClick={() => handleSelectCategory(null)}
                  className="px-4 py-2 rounded-xl bg-[#FF6B1A] text-white text-xs font-bold cursor-pointer"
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
