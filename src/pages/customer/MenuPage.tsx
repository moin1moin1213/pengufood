import {
  ArrowLeft,
  Flame,
  Grid,
  Heart,
  Layers,
  MessageCircle,
  Phone,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Store as StoreIcon,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FoodCard } from '../../components/customer/FoodCard';
import { useFavorites } from '../../context/FavoritesContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  filterFoodsBySmartSearch,
  parsePriceSearchQuery,
  Store,
  subscribeToStore,
} from '../../services/store';
import { Category, Food, Restaurant } from '../../types';

interface MenuPageProps {
  onSelectFood: (food: Food) => void;
  navigate?: (route: string) => void;
  initialRestaurantId?: string;
  initialCategoryId?: string;
  initialSearch?: string;
  onFilterRestaurant?: (restId: string) => void;
}

const QUICK_BUDGETS = [100, 150, 200, 250, 300];

export const MenuPage: React.FC<MenuPageProps> = ({
  onSelectFood,
  navigate,
  initialRestaurantId,
  initialCategoryId,
  initialSearch,
  onFilterRestaurant,
}) => {
  const { lang, t, formatPrice } = useLanguage();
  const { isFavorite, favoriteCount } = useFavorites();
  const [search, setSearch] = useState(initialSearch || '');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    initialCategoryId || 'all'
  );
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>(
    initialRestaurantId || 'all'
  );
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [showPopularOnly, setShowPopularOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'popular' | 'price-asc' | 'price-desc'>('popular');
  const [displayMode, setDisplayMode] = useState<'grid' | 'grouped'>('grid');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    const unsub = subscribeToStore(() => {
      setTick((prev) => prev + 1);
    });
    return () => unsub();
  }, []);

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

  const siteSettings = Store.getSiteSettings();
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

  const searchedPrice = useMemo(() => parsePriceSearchQuery(search), [search]);

  // Comprehensive multi-factor filtering: by price budget (±50-100৳), name, category, restaurant, favorites, popular
  const filteredFoods = useMemo(() => {
    const query = search.trim().toLowerCase();
    const baseFiltered = allFoods.filter((food) => {
      const matchesCategory =
        selectedCategoryId === 'all' || food.category_id === selectedCategoryId;
      const matchesRestaurant =
        selectedRestaurantId === 'all' || food.restaurant_id === selectedRestaurantId;
      const matchesFavorites = !showFavoritesOnly || isFavorite(food.id);
      const matchesPopular = !showPopularOnly || Boolean(food.is_popular);
      return matchesCategory && matchesRestaurant && matchesFavorites && matchesPopular;
    });

    if (!query) {
      return [...baseFiltered].sort((a, b) => {
        if (sortBy === 'price-asc') return a.price - b.price;
        if (sortBy === 'price-desc') return b.price - a.price;
        return (b.is_popular ? 1 : 0) - (a.is_popular ? 1 : 0);
      });
    }

    if (searchedPrice !== null) {
      const priceMatches = filterFoodsBySmartSearch(baseFiltered, query, lang);
      if (sortBy === 'price-asc') return [...priceMatches].sort((a, b) => a.price - b.price);
      if (sortBy === 'price-desc') return [...priceMatches].sort((a, b) => b.price - a.price);
      return priceMatches;
    }

    return baseFiltered
      .filter((food) => {
        const nameEn = (food.name || '').toLowerCase();
        const nameBn = (food.name_bn || '').toLowerCase();
        if (nameEn.includes(query) || nameBn.includes(query)) return true;

        const descEn = (food.description || '').toLowerCase();
        const descBn = (food.description_bn || '').toLowerCase();
        if (descEn.includes(query) || descBn.includes(query)) return true;

        const cat = categoryMap.get(food.category_id);
        if (cat) {
          const catNameEn = (cat.name || '').toLowerCase();
          const catNameBn = (cat.name_bn || '').toLowerCase();
          if (catNameEn.includes(query) || catNameBn.includes(query)) return true;
        }

        if (food.tags && food.tags.some((tag) => tag.toLowerCase().includes(query))) {
          return true;
        }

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
    showPopularOnly,
    isFavorite,
    search,
    searchedPrice,
    sortBy,
    categoryMap,
    restaurantMap,
    lang,
  ]);

  // Grouped foods by category when displayMode === 'grouped'
  const groupedSections = useMemo(() => {
    const groups: { category: Category; items: Food[] }[] = [];
    categories.forEach((cat) => {
      const items = filteredFoods.filter((f) => f.category_id === cat.id);
      if (items.length > 0) {
        groups.push({ category: cat, items });
      }
    });
    return groups;
  }, [categories, filteredFoods]);

  const hasActiveFilters =
    search.trim() !== '' ||
    selectedCategoryId !== 'all' ||
    selectedRestaurantId !== 'all' ||
    showFavoritesOnly ||
    showPopularOnly;

  const handleClearAllFilters = () => {
    setSearch('');
    setSelectedCategoryId('all');
    setSelectedRestaurantId('all');
    setShowFavoritesOnly(false);
    setShowPopularOnly(false);
  };

  const hotlineNumber =
    siteSettings.hotline_number || siteSettings.contact_number || '01813097020';
  const whatsappNumber = (siteSettings.whatsapp_number || '01813097020').replace(
    /[^0-9]/g,
    ''
  );

  return (
    <div className="min-h-screen bg-slate-50/70 pb-24 md:pb-14 pt-4 sm:pt-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4 sm:space-y-5">
        {/* Top Header Card */}
        <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
          {/* Title & Back Row */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {navigate && (
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="w-10 h-10 rounded-xl bg-slate-50 hover:bg-orange-50 border border-slate-200/90 hover:border-[#FF6B1A] flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] transition-colors cursor-pointer shrink-0"
                  aria-label={lang === 'bn' ? 'হোমে ফিরুন' : 'Back to Home'}
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-extrabold text-[#FF6B1A] uppercase tracking-wider">
                    {lang === 'bn' ? 'মঠবাড়িয়া ফুড মেন্যু' : 'Mathbaria Food Menu'}
                  </span>
                  <span className="text-slate-300">•</span>
                  <span className="text-[11px] font-bold text-slate-500">
                    {lang === 'bn'
                      ? `${filteredFoods.length} টি খাবার পাওয়া গেছে`
                      : `${filteredFoods.length} items available`}
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-[#202124] tracking-tight truncate">
                  {selectedCategory
                    ? lang === 'bn'
                      ? selectedCategory.name_bn
                      : selectedCategory.name
                    : selectedRestaurant
                    ? lang === 'bn'
                      ? selectedRestaurant.name_bn
                      : selectedRestaurant.name
                    : t('menu.title')}
                </h1>
              </div>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearAllFilters}
                className="shrink-0 px-3 py-2 rounded-xl border border-orange-200 bg-orange-50/70 hover:bg-orange-100 text-[#FF6B1A] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('menu.reset_all')}</span>
              </button>
            )}
          </div>

          {/* Search Input Box (Name, Restaurant, or Price Budget e.g. 200) */}
          <div className="relative flex items-center bg-slate-50 rounded-xl border border-slate-200/90 focus-within:bg-white focus-within:border-[#FF6B1A] focus-within:ring-2 focus-within:ring-[#FF6B1A]/15 transition-all">
            <Search className="absolute left-3.5 w-4 h-4 sm:w-5 sm:h-5 text-[#FF6B1A] pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setSearch('');
              }}
              placeholder={
                lang === 'bn'
                  ? 'খাবারের নাম, রেস্তোরাঁ বা দাম (যেমন: ২০০) লিখে খুঁজুন...'
                  : 'Search by dish name, restaurant, or price (e.g. 200)...'
              }
              className="w-full pl-10 pr-20 py-3 bg-transparent rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-hidden font-medium"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  searchInputRef.current?.focus();
                }}
                className="absolute right-12 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors cursor-pointer"
                aria-label={lang === 'bn' ? 'সার্চ মুছুন' : 'Clear search'}
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <div className="absolute right-2.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200/80 text-[11px] font-extrabold text-slate-700 pointer-events-none shadow-2xs">
              {filteredFoods.length}
            </div>
          </div>

          {/* Quick Budget Search Chips + Quick Filter Toggles */}
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 shrink-0 pr-1">
              <Wallet className="w-3.5 h-3.5 text-[#FF6B1A]" />
              <span>{lang === 'bn' ? 'বাজেট:' : 'Budget:'}</span>
            </span>
            {QUICK_BUDGETS.map((budget) => {
              const isBudgetActive = searchedPrice === budget;
              return (
                <button
                  key={budget}
                  type="button"
                  onClick={() => setSearch(isBudgetActive ? '' : String(budget))}
                  className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                    isBudgetActive
                      ? 'bg-[#FF6B1A] text-white border-[#FF6B1A] shadow-2xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200/80 hover:border-[#FF6B1A] hover:text-[#FF6B1A]'
                  }`}
                >
                  {formatPrice(budget)}
                </button>
              );
            })}

            <div className="h-4 w-px bg-slate-200 shrink-0 mx-1" />

            {/* Popular Toggle Chip */}
            <button
              type="button"
              onClick={() => setShowPopularOnly(!showPopularOnly)}
              className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                showPopularOnly
                  ? 'bg-amber-500 text-white border-amber-500 shadow-2xs'
                  : 'bg-amber-50/70 text-amber-800 border-amber-200/80 hover:bg-amber-100'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'জনপ্রিয়' : 'Popular'}</span>
            </button>

            {/* Favorites Toggle Chip */}
            <button
              type="button"
              onClick={() => setShowFavoritesOnly(!showFavoritesOnly)}
              className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                showFavoritesOnly
                  ? 'bg-rose-500 text-white border-rose-500 shadow-2xs'
                  : 'bg-rose-50/70 text-rose-700 border-rose-200/80 hover:bg-rose-100'
              }`}
            >
              <Heart
                className={`w-3.5 h-3.5 ${
                  showFavoritesOnly ? 'fill-white' : 'fill-rose-500 text-rose-500'
                }`}
              />
              <span>{t('favorites.filter_chip')}</span>
              <span className="text-[10px] opacity-90">({favoriteCount})</span>
            </button>
          </div>

          {/* Smart Price Search Banner when user searches by price */}
          {searchedPrice !== null && (
            <div className="px-3.5 py-2.5 rounded-xl bg-orange-50/90 border border-orange-200/80 flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-800">
                {lang === 'bn'
                  ? `💰 ${formatPrice(searchedPrice)} বাজেটে (${formatPrice(
                      Math.max(0, searchedPrice - 50)
                    )} – ${formatPrice(searchedPrice + 50)} এর মধ্যে) মোট ${
                      filteredFoods.length
                    } টি খাবার পাওয়া গেছে`
                  : `💰 Showing ${filteredFoods.length} dishes around ${formatPrice(
                      searchedPrice
                    )} (${formatPrice(Math.max(0, searchedPrice - 50))} – ${formatPrice(
                      searchedPrice + 50
                    )})`}
              </p>
              <button
                type="button"
                onClick={() => setSearch('')}
                className="text-xs font-bold text-[#FF6B1A] hover:underline shrink-0 cursor-pointer"
              >
                {lang === 'bn' ? 'মুছুন' : 'Clear'}
              </button>
            </div>
          )}
        </div>

        {/* Category Strip with Icons & Item Counts */}
        {categories.length > 0 && (
          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
                <Utensils className="w-3.5 h-3.5 text-[#FF6B1A]" />
                <span>{lang === 'bn' ? 'ক্যাটাগরি অনুযায়ী দেখুন' : 'Filter by Category'}</span>
              </span>
              {navigate && (
                <button
                  type="button"
                  onClick={() => navigate('/categories')}
                  className="text-[11px] font-bold text-[#FF6B1A] hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'সকল ক্যাটাগরি পেজ >' : 'All Categories Page >'}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                onClick={() => setSelectedCategoryId('all')}
                className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border transition-all cursor-pointer ${
                  selectedCategoryId === 'all'
                    ? 'bg-[#202124] text-white border-[#202124] shadow-2xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200/80 hover:border-[#FF6B1A]'
                }`}
              >
                <span>🍽️</span>
                <span>{lang === 'bn' ? 'সব খাবার' : 'All Items'}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                    selectedCategoryId === 'all'
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/80 text-slate-600'
                  }`}
                >
                  {allFoods.length}
                </span>
              </button>

              {categories.map((c) => {
                const isSelected = selectedCategoryId === c.id;
                const catName = lang === 'bn' ? c.name_bn : c.name;
                const count = allFoods.filter((f) => f.category_id === c.id).length;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCategoryId(isSelected ? 'all' : c.id)}
                    className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#FF6B1A] text-white border-[#FF6B1A] shadow-2xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200/80 hover:border-[#FF6B1A]'
                    }`}
                  >
                    <span>{c.icon || '🍽️'}</span>
                    <span>{catName}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-200/80 text-slate-600'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Restaurant Filter Bar (Only shown if there are active restaurants) */}
        {restaurants.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button
              type="button"
              onClick={() => setSelectedRestaurantId('all')}
              className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                selectedRestaurantId === 'all'
                  ? 'bg-slate-800 text-white border-slate-800 shadow-2xs'
                  : 'bg-white text-slate-700 border-slate-200/90 hover:border-[#FF6B1A]'
              }`}
            >
              <StoreIcon className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'সকল রেস্তোরাঁ' : 'All Restaurants'}</span>
            </button>

            {restaurants.map((rest) => {
              const isSelected = selectedRestaurantId === rest.id;
              const restName = lang === 'bn' ? rest.name_bn : rest.name;
              return (
                <button
                  key={rest.id}
                  type="button"
                  onClick={() => setSelectedRestaurantId(isSelected ? 'all' : rest.id)}
                  className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#FF6B1A] text-white border-[#FF6B1A] shadow-2xs'
                      : 'bg-white text-slate-700 border-slate-200/90 hover:border-[#FF6B1A]'
                  }`}
                >
                  {rest.image_url ? (
                    <img
                      src={rest.image_url}
                      alt={restName}
                      referrerPolicy="no-referrer"
                      className="w-4 h-4 rounded-full object-cover"
                    />
                  ) : (
                    <StoreIcon className="w-3.5 h-3.5" />
                  )}
                  <span>{restName}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Toolbar: Count, View Mode Toggle & Sort */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-2.5 rounded-xl border border-slate-200/90 shadow-2xs text-xs">
          <div className="font-bold text-slate-600 flex items-center gap-1.5 flex-wrap">
            <span>
              {lang === 'bn'
                ? `মোট ${filteredFoods.length} টি পদ দেখানো হচ্ছে`
                : `Showing ${filteredFoods.length} dishes`}
            </span>
            {showFavoritesOnly && (
              <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-600 font-bold border border-rose-200/70">
                {lang === 'bn' ? 'পছন্দের তালিকা' : 'Favorites'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3 ml-auto">
            {/* View Mode Toggle when showing all categories */}
            {selectedCategoryId === 'all' && groupedSections.length > 1 && (
              <div className="hidden sm:flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200/80">
                <button
                  type="button"
                  onClick={() => setDisplayMode('grid')}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                    displayMode === 'grid'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Grid className="w-3 h-3" />
                  <span>{lang === 'bn' ? 'গ্রিড' : 'Grid'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDisplayMode('grouped')}
                  className={`px-2 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                    displayMode === 'grouped'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  <span>{lang === 'bn' ? 'ক্যাটাগরি ভাগ' : 'Grouped'}</span>
                </button>
              </div>
            )}

            {/* Sort Dropdown */}
            <div className="flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#FF6B1A]" />
              <span className="font-bold text-slate-600">
                {lang === 'bn' ? 'সাজান:' : 'Sort:'}
              </span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs text-slate-800 font-bold focus:outline-hidden focus:border-[#FF6B1A] cursor-pointer"
              >
                <option value="popular">
                  {lang === 'bn' ? 'জনপ্রিয়তা' : 'Most Popular'}
                </option>
                <option value="price-asc">
                  {lang === 'bn' ? 'কম দাম আগে' : 'Price: Low to High'}
                </option>
                <option value="price-desc">
                  {lang === 'bn' ? 'বেশি দাম আগে' : 'Price: High to Low'}
                </option>
              </select>
            </div>
          </div>
        </div>

        {/* Food Items Listing */}
        {filteredFoods.length > 0 ? (
          displayMode === 'grouped' && selectedCategoryId === 'all' && groupedSections.length > 0 ? (
            <div className="space-y-6">
              {groupedSections.map(({ category, items }) => (
                <section key={category.id} className="space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                    <h2 className="text-base sm:text-lg font-extrabold text-[#202124] flex items-center gap-2">
                      <span>{category.icon || '🍽️'}</span>
                      <span>{lang === 'bn' ? category.name_bn : category.name}</span>
                      <span className="text-xs font-bold text-slate-400">
                        ({items.length})
                      </span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategoryId(category.id);
                        setDisplayMode('grid');
                      }}
                      className="text-xs font-bold text-[#FF6B1A] hover:underline cursor-pointer"
                    >
                      {lang === 'bn' ? 'শুধু এই ক্যাটাগরি >' : 'Only this category >'}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-5">
                    {items.map((food) => (
                      <FoodCard
                        key={food.id}
                        food={food}
                        onSelect={onSelectFood}
                        onSelectRestaurant={(restId) =>
                          onFilterRestaurant
                            ? onFilterRestaurant(restId)
                            : setSelectedRestaurantId(restId)
                        }
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-5">
              {filteredFoods.map((food) => (
                <FoodCard
                  key={food.id}
                  food={food}
                  onSelect={onSelectFood}
                  onSelectRestaurant={(restId) =>
                    onFilterRestaurant
                      ? onFilterRestaurant(restId)
                      : setSelectedRestaurantId(restId)
                  }
                />
              ))}
            </div>
          )
        ) : (
          <div className="bg-white p-10 sm:p-12 rounded-2xl border border-slate-200 text-center">
            {showFavoritesOnly ? (
              <div className="max-w-md mx-auto space-y-3">
                <Heart className="w-12 h-12 text-rose-400 mx-auto" />
                <h3 className="text-base font-bold text-slate-800">
                  {t('favorites.empty_title')}
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  {t('favorites.empty_desc')}
                </p>
                <button
                  type="button"
                  onClick={() => setShowFavoritesOnly(false)}
                  className="mt-2 px-4 py-2 bg-[#FF6B1A] text-white text-xs font-bold rounded-xl hover:bg-[#E85B0D] transition-colors cursor-pointer"
                >
                  {lang === 'bn' ? 'সকল খাবার দেখুন' : 'Show All Foods'}
                </button>
              </div>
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

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <a
                    href={`https://wa.me/88${whatsappNumber}?text=Hi%20PenguFood%20Mathbaria,%20I%20want%20to%20order%20food`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>
                      {lang === 'bn'
                        ? `হোয়াটসঅ্যাপ: ${hotlineNumber}`
                        : `WhatsApp: ${hotlineNumber}`}
                    </span>
                  </a>

                  <a
                    href={`tel:${hotlineNumber}`}
                    className="px-4 py-2.5 bg-[#202124] hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Phone className="w-4 h-4" />
                    <span>
                      {lang === 'bn' ? `কল: ${hotlineNumber}` : `Call: ${hotlineNumber}`}
                    </span>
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
                  {lang === 'bn'
                    ? 'অন্য কোনো নাম বা বাজেট লিখে খুঁজুন অথবা সব ফিল্টার মুছে পুনরায় চেষ্টা করুন।'
                    : 'Try searching with a different keyword or budget, or reset your active filters.'}
                </p>

                <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                  {search.trim() && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{t('menu.clear_search')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleClearAllFilters}
                    className="px-4 py-2 bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-xs flex items-center gap-1.5"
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
