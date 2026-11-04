import {
  ChevronDown,
  Clock,
  Filter,
  Heart,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Store as StoreIcon,
  Tag,
  Utensils,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FoodCard } from '../../components/customer/FoodCard';
import { useFavorites } from '../../context/FavoritesContext';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import { Category, Food, Restaurant } from '../../types';

interface MenuPageProps {
  onSelectFood: (food: Food) => void;
  initialRestaurantId?: string;
  initialCategoryId?: string;
  initialSearch?: string;
  onFilterRestaurant?: (restId: string) => void;
}

export const MenuPage: React.FC<MenuPageProps> = ({
  onSelectFood,
  initialRestaurantId,
  initialCategoryId,
  initialSearch,
}) => {
  const { lang, t } = useLanguage();
  const { isFavorite, favoriteCount } = useFavorites();
  const [search, setSearch] = useState(initialSearch || '');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    initialCategoryId || 'all'
  );
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>(
    initialRestaurantId || 'all'
  );
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'popular' | 'price-asc' | 'price-desc'>('popular');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [, setTick] = useState(0);

  // Live real-time store listener: any dish/restaurant added in Admin immediately appears here!
  useEffect(() => {
    const unsub = subscribeToStore(() => {
      setTick((prev) => prev + 1);
    });
    return () => unsub();
  }, []);

  // Sync props when URL parameters change
  useEffect(() => {
    if (initialRestaurantId) {
      setSelectedRestaurantId(initialRestaurantId);
    }
  }, [initialRestaurantId]);

  useEffect(() => {
    if (initialCategoryId) {
      setSelectedCategoryId(initialCategoryId);
    }
  }, [initialCategoryId]);

  useEffect(() => {
    if (initialSearch !== undefined) {
      setSearch(initialSearch);
    }
  }, [initialSearch]);

  const categories = Store.getCategories().filter((c) => c.is_active);
  const restaurants = Store.getRestaurants().filter((r) => r.is_active);
  const allFoods = Store.getFoods().filter((f) => f.is_available);

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  const restaurantMap = useMemo(() => {
    const map = new Map<string, Restaurant>();
    restaurants.forEach((r) => map.set(r.id, r));
    return map;
  }, [restaurants]);

  const selectedRestaurant = useMemo(() => {
    if (selectedRestaurantId === 'all') return null;
    return restaurants.find((r) => r.id === selectedRestaurantId) || null;
  }, [restaurants, selectedRestaurantId]);

  const selectedCategory = useMemo(() => {
    if (selectedCategoryId === 'all') return null;
    return categories.find((c) => c.id === selectedCategoryId) || null;
  }, [categories, selectedCategoryId]);

  // Comprehensive multi-factor filtering: by name, category, description, tags, restaurant
  const filteredFoods = useMemo(() => {
    const query = search.trim().toLowerCase();

    return allFoods
      .filter((food) => {
        // 1. Category filter
        const matchesCategory =
          selectedCategoryId === 'all' || food.category_id === selectedCategoryId;

        // 2. Restaurant filter
        const matchesRestaurant =
          selectedRestaurantId === 'all' || food.restaurant_id === selectedRestaurantId;

        // 3. Favorites filter
        const matchesFavorites = !showFavoritesOnly || isFavorite(food.id);

        if (!matchesCategory || !matchesRestaurant || !matchesFavorites) {
          return false;
        }

        // 4. Search query (matches food name, category name, description, tags, or restaurant)
        if (!query) return true;

        const nameEn = (food.name || '').toLowerCase();
        const nameBn = (food.name_bn || '').toLowerCase();
        if (nameEn.includes(query) || nameBn.includes(query)) return true;

        const descEn = (food.description || '').toLowerCase();
        const descBn = (food.description_bn || '').toLowerCase();
        if (descEn.includes(query) || descBn.includes(query)) return true;

        // Check category name in both languages
        const cat = categoryMap.get(food.category_id);
        if (cat) {
          const catNameEn = (cat.name || '').toLowerCase();
          const catNameBn = (cat.name_bn || '').toLowerCase();
          if (catNameEn.includes(query) || catNameBn.includes(query)) return true;
        }

        // Check tags
        if (food.tags && food.tags.some((tag) => tag.toLowerCase().includes(query))) {
          return true;
        }

        // Check restaurant name
        const rest = restaurantMap.get(food.restaurant_id);
        if (rest) {
          const restNameEn = (rest.name || '').toLowerCase();
          const restNameBn = (rest.name_bn || '').toLowerCase();
          if (restNameEn.includes(query) || restNameBn.includes(query)) return true;
        }

        return false;
      })
      .sort((a, b) => {
        if (sortBy === 'price-asc') return a.price - b.price;
        if (sortBy === 'price-desc') return b.price - a.price;
        return (b.is_popular ? 1 : 0) - (a.is_popular ? 1 : 0);
      });
  }, [
    allFoods,
    selectedCategoryId,
    selectedRestaurantId,
    showFavoritesOnly,
    isFavorite,
    search,
    sortBy,
    categoryMap,
    restaurantMap,
  ]);

  const hasActiveFilters =
    search.trim() !== '' ||
    selectedCategoryId !== 'all' ||
    selectedRestaurantId !== 'all' ||
    showFavoritesOnly;

  const handleClearAllFilters = () => {
    setSearch('');
    setSelectedCategoryId('all');
    setSelectedRestaurantId('all');
    setShowFavoritesOnly(false);
  };

  return (
    <div className="min-h-screen bg-slate-50/70 pb-20 md:pb-12 pt-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Header with Search & Category Bar */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
          {/* Header Title Row */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#FF6B1A] uppercase tracking-wider">
                  {lang === 'bn' ? 'মঠবাড়িয়া ডেলিভারি মেন্যু' : 'Mathbaria Food Catalog'}
                </span>
                <span className="text-slate-300">·</span>
                <span className="text-xs font-semibold text-slate-500">
                  {filteredFoods.length} {lang === 'bn' ? 'টি খাবার পাওয়া গেছে' : 'dishes available'}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#202124] tracking-tight mt-0.5">
                {t('menu.title')}
              </h1>
            </div>

            {/* Quick Reset Button if filters active */}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearAllFilters}
                className="self-start sm:self-auto px-3 py-1.5 rounded-lg border border-slate-200 hover:border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                <span>{t('menu.reset_all')}</span>
              </button>
            )}
          </div>

          {/* Search Bar with Integrated Category Dropdown */}
          <div className="flex flex-col sm:flex-row items-stretch gap-2 bg-slate-50 p-1.5 rounded-xl border border-slate-200 focus-within:bg-white focus-within:border-[#FF6B1A] focus-within:ring-2 focus-within:ring-[#FF6B1A]/20 transition-all">
            {/* Category Dropdown */}
            <div className="relative shrink-0 sm:w-60">
              <div className="relative flex items-center">
                <Utensils className="absolute left-3 w-4 h-4 text-[#FF6B1A] pointer-events-none" />
                <select
                  aria-label="Filter food by category"
                  value={selectedCategoryId}
                  onChange={(e) => {
                    setSelectedCategoryId(e.target.value);
                    if (e.target.value !== 'all') {
                      setShowFavoritesOnly(false);
                    }
                  }}
                  className="w-full appearance-none pl-9 pr-8 py-2.5 bg-white sm:bg-transparent rounded-lg text-xs sm:text-sm font-semibold text-slate-800 border border-slate-200 sm:border-0 focus:outline-hidden cursor-pointer"
                >
                  <option value="all">
                    {lang === 'bn' ? '🍽️ সকল ক্যাটাগরি' : '🍽️ All Categories'}
                  </option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.icon} {lang === 'bn' ? c.name_bn : c.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="absolute right-3 w-4 h-4 text-slate-400 pointer-events-none" />
              </div>
            </div>

            {/* Desktop Vertical Separator */}
            <div className="hidden sm:block w-px self-stretch bg-slate-200 my-1" />

            {/* Main Text Search Input */}
            <div className="relative flex-1 flex items-center">
              <Search className="absolute left-3 w-4 h-4 text-slate-400 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setSearch('');
                  }
                }}
                placeholder={t('menu.search_placeholder')}
                className="w-full pl-9 pr-20 py-2.5 bg-white sm:bg-transparent rounded-lg text-xs sm:text-sm text-slate-800 placeholder-slate-400 border border-slate-200 sm:border-0 focus:outline-hidden"
              />

              {/* Clear (X) Button */}
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    searchInputRef.current?.focus();
                  }}
                  className="absolute right-12 p-1 text-slate-400 hover:text-slate-600 rounded-md transition-colors cursor-pointer"
                  title="Clear search text"
                  aria-label="Clear search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}

              {/* Items Count Pill */}
              <div className="absolute right-2 px-2 py-0.5 rounded-md bg-slate-200/80 text-[11px] font-mono font-semibold text-slate-700 pointer-events-none">
                {filteredFoods.length}
              </div>
            </div>
          </div>

          {/* Quick Category Suggestion Badges */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar pt-1 text-xs">
            <span className="text-slate-400 shrink-0 font-medium">
              {t('menu.quick_suggestions')}
            </span>

            <button
              type="button"
              onClick={() => {
                setSelectedCategoryId('all');
                setShowFavoritesOnly(false);
              }}
              className={`px-2.5 py-1 rounded-lg font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                selectedCategoryId === 'all' && !showFavoritesOnly
                  ? 'bg-[#202124] text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {lang === 'bn' ? 'সব খাবার' : 'All Items'}
            </button>

            {categories.map((c) => {
              const isSelected = selectedCategoryId === c.id && !showFavoritesOnly;
              const catName = lang === 'bn' ? c.name_bn : c.name;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelectedCategoryId(isSelected ? 'all' : c.id);
                    setShowFavoritesOnly(false);
                  }}
                  className={`px-2.5 py-1 rounded-lg font-semibold whitespace-nowrap transition-colors flex items-center gap-1 cursor-pointer ${
                    isSelected
                      ? 'bg-[#FF6B1A] text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <span>{c.icon}</span>
                  <span>{catName}</span>
                </button>
              );
            })}
          </div>

          {/* Active Filter Chips Row (if any filter is applied) */}
          {hasActiveFilters && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
              <span className="text-slate-500 font-medium">{t('menu.active_filters')}</span>

              {search.trim() && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-orange-50 text-[#FF6B1A] border border-orange-200/80 font-medium">
                  <Search className="w-3 h-3" />
                  <span>&ldquo;{search.trim()}&rdquo;</span>
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="hover:text-red-600 ml-0.5 cursor-pointer"
                    aria-label="Remove search filter"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {selectedCategory && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 border border-slate-200 font-medium">
                  <span>{selectedCategory.icon}</span>
                  <span>{lang === 'bn' ? selectedCategory.name_bn : selectedCategory.name}</span>
                  <button
                    type="button"
                    onClick={() => setSelectedCategoryId('all')}
                    className="hover:text-red-600 ml-0.5 cursor-pointer"
                    aria-label="Remove category filter"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {selectedRestaurant && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 border border-blue-200 font-medium">
                  <StoreIcon className="w-3 h-3 text-blue-600" />
                  <span>
                    {lang === 'bn' ? selectedRestaurant.name_bn : selectedRestaurant.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedRestaurantId('all')}
                    className="hover:text-red-600 ml-0.5 cursor-pointer"
                    aria-label="Remove restaurant filter"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {showFavoritesOnly && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-medium">
                  <Heart className="w-3 h-3 fill-rose-500" />
                  <span>{t('favorites.filter_chip')}</span>
                  <button
                    type="button"
                    onClick={() => setShowFavoritesOnly(false)}
                    className="hover:text-red-600 ml-0.5 cursor-pointer"
                    aria-label="Remove favorites filter"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
            </div>
          )}
        </div>

        {/* Selected Restaurant Spotlight Banner (If filtered to a single restaurant) */}
        {selectedRestaurant && (
          <div className="bg-white p-5 rounded-2xl border border-orange-200 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <img
                src={selectedRestaurant.image_url}
                alt={selectedRestaurant.name}
                className="w-16 h-16 rounded-xl object-cover bg-slate-100 shrink-0"
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#FF6B1A] uppercase">
                    {lang === 'bn' ? 'নির্বাচিত রেস্তোরাঁ' : 'Selected Restaurant'}
                  </span>
                  <span className="text-slate-300">·</span>
                  <div className="flex items-center gap-1 text-xs font-bold text-slate-800">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span>{selectedRestaurant.rating}</span>
                  </div>
                </div>
                <h2 className="text-lg font-bold text-slate-900">
                  {lang === 'bn' ? selectedRestaurant.name_bn : selectedRestaurant.name}
                </h2>
                <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    {lang === 'bn' ? selectedRestaurant.address_bn : selectedRestaurant.address}
                  </span>
                </p>
              </div>
            </div>

            <button
              onClick={() => setSelectedRestaurantId('all')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs font-semibold flex items-center gap-1.5 transition-colors self-end sm:self-auto"
            >
              <X className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'সকল রেস্তোরাঁ দেখুন' : 'Show All Restaurants'}</span>
            </button>
          </div>
        )}

        {/* Filter Controls Row */}
        <div className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs space-y-4">
          {/* Restaurant Selector Tabs */}
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-2">
              <StoreIcon className="w-3.5 h-3.5 text-[#FF6B1A]" />
              <span>রেস্তোরাঁ ফিল্টার / Filter by Restaurant:</span>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              <button
                onClick={() => setSelectedRestaurantId('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                  selectedRestaurantId === 'all'
                    ? 'bg-[#202124] text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {lang === 'bn' ? 'সকল রেস্তোরাঁ' : 'All Restaurants'} ({allFoods.length})
              </button>

              {restaurants.map((r) => {
                const count = allFoods.filter((f) => f.restaurant_id === r.id).length;
                const isSelected = selectedRestaurantId === r.id;
                const rName = lang === 'bn' ? r.name_bn : r.name;
                return (
                  <button
                    key={r.id}
                    onClick={() => setSelectedRestaurantId(r.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-[#FF6B1A] text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <span>{rName}</span>
                    <span className="font-mono text-[10px] opacity-80">({count})</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Category Tabs */}
          <div className="pt-2 border-t border-slate-100">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-2">
              <Utensils className="w-3.5 h-3.5 text-slate-400" />
              <span>ক্যাটাগরি / Food Category:</span>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              <button
                onClick={() => {
                  setSelectedCategoryId('all');
                  setShowFavoritesOnly(false);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  selectedCategoryId === 'all' && !showFavoritesOnly
                    ? 'bg-[#FF6B1A] text-white shadow-2xs font-bold'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {t('menu.all_categories')}
              </button>

              {/* Quick Favorites Filter Chip */}
              <button
                onClick={() => setShowFavoritesOnly(!showFavoritesOnly)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                  showFavoritesOnly
                    ? 'bg-rose-500 text-white shadow-2xs font-bold'
                    : 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200/70'
                }`}
                title="Filter by favorite dishes"
              >
                <Heart className={`w-3.5 h-3.5 ${showFavoritesOnly ? 'fill-white' : 'fill-rose-500 text-rose-500'}`} />
                <span>{t('favorites.filter_chip')}</span>
                <span className="font-mono text-[10px] opacity-90">({favoriteCount})</span>
              </button>

              {categories.map((c) => {
                const isSelected = selectedCategoryId === c.id && !showFavoritesOnly;
                const name = lang === 'bn' ? c.name_bn : c.name;
                return (
                  <button
                    key={c.id}
                    onClick={() => {
                      setSelectedCategoryId(c.id);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
                      isSelected
                        ? 'bg-[#FF6B1A] text-white shadow-2xs font-bold'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <span>{c.icon}</span>
                    <span>{name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sort Selection */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
            <div className="text-slate-500 font-medium">
              দেখাচ্ছে {filteredFoods.length} টি পদ
              {showFavoritesOnly && (
                <span className="ml-1 text-rose-600 font-bold">
                  (পছন্দের তালিকা ফিল্টার সক্রিয়)
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
              <span className="font-medium text-slate-600">সাজান / Sort:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1 text-xs text-slate-800 font-medium focus:outline-hidden"
              >
                <option value="popular">{lang === 'bn' ? 'জনপ্রিয়তা' : 'Most Popular'}</option>
                <option value="price-asc">{lang === 'bn' ? 'কম মূল্য আগে' : 'Price: Low to High'}</option>
                <option value="price-desc">{lang === 'bn' ? 'বেশি মূল্য আগে' : 'Price: High to Low'}</option>
              </select>
            </div>
          </div>
        </div>

        {/* Food Grid */}
        {filteredFoods.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredFoods.map((food) => (
              <FoodCard
                key={food.id}
                food={food}
                onSelect={onSelectFood}
                onSelectRestaurant={(restId) => setSelectedRestaurantId(restId)}
              />
            ))}
          </div>
        ) : (
          <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center">
            {showFavoritesOnly ? (
              <>
                <Heart className="w-12 h-12 text-rose-400 mx-auto mb-3" />
                <h3 className="text-base font-bold text-slate-700">{t('favorites.empty_title')}</h3>
                <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                  {t('favorites.empty_desc')}
                </p>
                <button
                  onClick={() => setShowFavoritesOnly(false)}
                  className="mt-4 px-4 py-2 bg-[#FF6B1A] text-white text-xs font-semibold rounded-lg hover:bg-[#E85B0D] transition-colors cursor-pointer"
                >
                  সকল খাবার দেখুন / Show All Foods
                </button>
              </>
            ) : allFoods.length === 0 ? (
              <div className="max-w-md mx-auto space-y-4">
                <div className="w-16 h-16 rounded-3xl bg-orange-50 border border-orange-100 flex items-center justify-center mx-auto text-[#FF6B1A] shadow-xs">
                  <Utensils className="w-8 h-8" />
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#FF6B1A] bg-orange-50 px-2.5 py-1 rounded-full border border-orange-200">
                    {lang === 'bn' ? 'মঠবাড়িয়া পেঙ্গুফুড' : 'Mathbaria PenguFood'}
                  </span>
                  <h3 className="text-lg sm:text-xl font-extrabold text-slate-800 mt-2">
                    {lang === 'bn' ? 'নতুন মেন্যু আপডেট হচ্ছে' : 'Menu Updating Soon'}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
                    {lang === 'bn'
                      ? 'মঠবাড়িয়ার সেরা রেস্তোরাঁগুলোর সুস্বাদু খাবার খুব শীঘ্রই যুক্ত হচ্ছে। সরাসরি অর্ডার করতে আমাদের হোয়াটসঅ্যাপ বা হটলাইনে কল করুন।'
                      : 'Delicious dishes from Mathbaria restaurants will be listed shortly. Call our hotline or message on WhatsApp to order directly.'}
                  </p>
                </div>

                {/* Contact CTA */}
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <a
                    href="https://wa.me/8801813097020?text=Hi%20PenguFood%20Mathbaria,%20I%20want%20to%20order%20food"
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>হোয়াটসঅ্যাপ: 01813097020</span>
                  </a>

                  <a
                    href="tel:01813097020"
                    className="px-4 py-2.5 bg-[#202124] hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Phone className="w-4 h-4" />
                    <span>কল: 01813097020</span>
                  </a>
                </div>
              </div>
            ) : (
              <div className="max-w-md mx-auto space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center mx-auto text-[#FF6B1A]">
                  <Search className="w-6 h-6" />
                </div>
                <h3 className="text-base sm:text-lg font-bold text-slate-800">
                  {search.trim()
                    ? lang === 'bn'
                      ? `"${search.trim()}" দিয়ে কোনো খাবার পাওয়া যায়নি`
                      : `No dishes found for "${search.trim()}"`
                    : t('menu.no_items')}
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                  {search.trim() || selectedCategoryId !== 'all'
                    ? lang === 'bn'
                      ? 'বানান সঠিক আছে কিনা দেখুন অথবা ক্যাটাগরি ও রেস্তোরাঁ ফিল্টার পরিবর্তন করে চেষ্টা করুন।'
                      : 'Please check your spelling, try another category or restaurant, or clear your filters.'
                    : lang === 'bn'
                    ? 'অন্য কোনো খাবার সার্চ করুন অথবা রেস্তোরাঁ ও ক্যাটাগরি ফিল্টার পরিবর্তন করুন।'
                    : 'Try searching for other dishes or change the selected filters.'}
                </p>

                <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                  {search.trim() && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{t('menu.clear_search')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleClearAllFilters}
                    className="px-4 py-2 bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer shadow-xs flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t('menu.reset_all')}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
