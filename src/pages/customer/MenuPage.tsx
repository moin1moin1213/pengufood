import {
  ArrowLeft,
  Check,
  Flame,
  Grid,
  Heart,
  Layers,
  List,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  Store as StoreIcon,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FoodCard } from '../../components/customer/FoodCard';
import { useCart } from '../../context/CartContext';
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
  const { selectedCity, addToCart, updateQuantity, getItemQuantity } = useCart();
  const { isFavorite, favoriteCount } = useFavorites();
  const [search, setSearch] = useState(initialSearch || '');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    initialCategoryId || 'all'
  );
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>(
    initialRestaurantId || 'all'
  );
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('favorites') === 'true';
    }
    return false;
  });
  const [showPopularOnly, setShowPopularOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'popular' | 'price-asc' | 'price-desc'>('popular');
  const [displayMode, setDisplayMode] = useState<'list' | 'grid' | 'grouped'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'list' : 'grid'
  );
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    const unsub = subscribeToStore(() => {
      setTick((prev) => prev + 1);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('favorites') === 'true') {
        setShowFavoritesOnly(true);
      }
    }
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
  const restaurants = Store.getApprovedRestaurants();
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
      const orderCounts = Store.getFoodOrderCounts();
      return [...baseFiltered].sort((a, b) => {
        if (sortBy === 'price-asc') return a.price - b.price;
        if (sortBy === 'price-desc') return b.price - a.price;
        const popDiff = (b.is_popular ? 1 : 0) - (a.is_popular ? 1 : 0);
        if (popDiff !== 0) return popDiff;
        return (orderCounts[b.id] || 0) - (orderCounts[a.id] || 0);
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

  const activeSecondaryFilterCount = useMemo(() => {
    let count = 0;
    if (selectedRestaurantId !== 'all') count += 1;
    if (searchedPrice !== null) count += 1;
    if (showPopularOnly) count += 1;
    if (showFavoritesOnly) count += 1;
    if (sortBy !== 'popular') count += 1;
    return count;
  }, [selectedRestaurantId, searchedPrice, showPopularOnly, showFavoritesOnly, sortBy]);

  const hasActiveFilters =
    search.trim() !== '' ||
    selectedCategoryId !== 'all' ||
    selectedRestaurantId !== 'all' ||
    showFavoritesOnly ||
    showPopularOnly ||
    sortBy !== 'popular';

  const handleResetSecondaryFilters = () => {
    setSelectedRestaurantId('all');
    if (searchedPrice !== null) {
      setSearch('');
    }
    setShowFavoritesOnly(false);
    setShowPopularOnly(false);
    setSortBy('popular');
  };

  const handleClearAllFilters = () => {
    setSearch('');
    setSelectedCategoryId('all');
    setSelectedRestaurantId('all');
    setShowFavoritesOnly(false);
    setShowPopularOnly(false);
    setSortBy('popular');
  };

  const hotlineNumber =
    siteSettings.hotline_number || siteSettings.contact_number || '01813097020';
  const whatsappNumber = (siteSettings.whatsapp_number || '01813097020').replace(
    /[^0-9]/g,
    ''
  );

  return (
    <div className="min-h-screen bg-[#FAFAFC] pb-24 md:pb-14 pt-3 sm:pt-5">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3.5 sm:space-y-4">
        {/* Unified Clean Header & Search */}
        <div className="bg-white p-3.5 sm:p-4 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] space-y-3">
          {/* Top Row: Back button, Search input, and Filter button */}
          <div className="flex items-center gap-2 sm:gap-3">
            {navigate && (
              <button
                type="button"
                onClick={() => navigate('/')}
                className="w-10 h-10 rounded-full bg-[#FAFAFC] hover:bg-[#FFF0E6] flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] transition-colors cursor-pointer shrink-0"
                aria-label={lang === 'bn' ? 'হোমে ফিরুন' : 'Back to Home'}
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}

            {/* Search Input Box */}
            <div className="relative flex-1 flex items-center bg-[#FAFAFC] rounded-full focus-within:bg-white focus-within:ring-2 focus-within:ring-[#FF6B1A]/25 transition-all">
              <Search className="absolute left-3.5 w-4 h-4 text-[#FF6B1A] pointer-events-none" />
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
                    ? 'খাবারের নাম বা রেস্তোরাঁ খুঁজুন...'
                    : 'Search dishes or restaurants...'
                }
                className="w-full pl-10 pr-10 py-2.5 bg-transparent rounded-full text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-hidden font-medium"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    searchInputRef.current?.focus();
                  }}
                  className="absolute right-3 p-1 text-slate-400 hover:text-slate-700 rounded-full transition-colors cursor-pointer"
                  aria-label={lang === 'bn' ? 'সার্চ মুছুন' : 'Clear search'}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Filter Icon Button (Right side of Search Bar) */}
            <button
              type="button"
              onClick={() => setIsFilterModalOpen(true)}
              className={`relative h-10 px-3 sm:px-4 rounded-full font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
                activeSecondaryFilterCount > 0
                  ? 'bg-[#FFF0E6] text-[#FF6B1A]'
                  : 'bg-[#FAFAFC] hover:bg-slate-100 text-slate-700'
              }`}
              title={lang === 'bn' ? 'ফিল্টার ও সাজান' : 'Filter & Sort'}
              aria-label={lang === 'bn' ? 'ফিল্টার ও সাজান' : 'Filter & Sort'}
            >
              <SlidersHorizontal
                className={`w-4 h-4 ${
                  activeSecondaryFilterCount > 0 ? 'text-[#FF6B1A]' : 'text-slate-600'
                }`}
              />
              <span className="hidden sm:inline">
                {lang === 'bn' ? 'ফিল্টার' : 'Filter'}
              </span>
              {activeSecondaryFilterCount > 0 && (
                <span className="w-5 h-5 rounded-full bg-[#FF6B1A] text-white text-[11px] font-bold flex items-center justify-center font-mono">
                  {activeSecondaryFilterCount}
                </span>
              )}
            </button>
          </div>

          {/* Row 2: Clean Category Pills Strip matching Screen #6 */}
          {categories.length > 0 && (
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-0.5 pt-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                onClick={() => setSelectedCategoryId('all')}
                className={`shrink-0 px-4 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  selectedCategoryId === 'all'
                    ? 'bg-[#FF6B1A] text-white shadow-[0_6px_16px_-4px_rgba(255,107,26,0.4)]'
                    : 'bg-[#FAFAFC] text-slate-700 hover:bg-[#FFF0E6] hover:text-[#FF6B1A]'
                }`}
              >
                <span>{lang === 'bn' ? 'সব' : 'All'}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                    selectedCategoryId === 'all'
                      ? 'bg-white/25 text-white'
                      : 'bg-white text-slate-500'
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
                    className={`shrink-0 px-4 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#FF6B1A] text-white shadow-[0_6px_16px_-4px_rgba(255,107,26,0.4)]'
                        : 'bg-[#FAFAFC] text-slate-700 hover:bg-[#FFF0E6] hover:text-[#FF6B1A]'
                    }`}
                  >
                    <span>{catName}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                        isSelected
                          ? 'bg-white/25 text-white'
                          : 'bg-white text-slate-500'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Active Secondary Filter Chips Bar */}
          {activeSecondaryFilterCount > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-slate-100 text-xs">
              <span className="text-[11px] font-medium text-slate-400">
                {lang === 'bn' ? 'ফিল্টার:' : 'Active:'}
              </span>

              {selectedRestaurantId !== 'all' && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 text-[11px] font-semibold">
                  <StoreIcon className="w-3 h-3 text-[#FF6B1A]" />
                  <span>
                    {restaurantMap.get(selectedRestaurantId)?.name_bn ||
                      restaurantMap.get(selectedRestaurantId)?.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedRestaurantId('all')}
                    className="hover:text-red-600 cursor-pointer ml-0.5"
                    aria-label="Remove restaurant filter"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {searchedPrice !== null && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 text-[11px] font-semibold">
                  <Wallet className="w-3 h-3 text-[#FF6B1A]" />
                  <span>{formatPrice(searchedPrice)}</span>
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="hover:text-red-600 cursor-pointer ml-0.5"
                    aria-label="Remove budget filter"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {showPopularOnly && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                  <Flame className="w-3 h-3 text-amber-600 fill-amber-600" />
                  <span>{lang === 'bn' ? 'জনপ্রিয়' : 'Popular'}</span>
                  <button
                    type="button"
                    onClick={() => setShowPopularOnly(false)}
                    className="hover:text-red-600 cursor-pointer ml-0.5"
                    aria-label="Remove popular filter"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {showFavoritesOnly && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-semibold">
                  <Heart className="w-3 h-3 text-rose-600 fill-rose-600" />
                  <span>{lang === 'bn' ? 'পছন্দের খাবার' : 'Favorites'}</span>
                  <button
                    type="button"
                    onClick={() => setShowFavoritesOnly(false)}
                    className="hover:text-red-600 cursor-pointer ml-0.5"
                    aria-label="Remove favorites filter"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              {sortBy !== 'popular' && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-semibold">
                  <span>
                    {sortBy === 'price-asc'
                      ? lang === 'bn'
                        ? 'কম দাম আগে'
                        : 'Price: Low'
                      : lang === 'bn'
                      ? 'বেশি দাম আগে'
                      : 'Price: High'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSortBy('popular')}
                    className="hover:text-red-600 cursor-pointer ml-0.5"
                    aria-label="Reset sort"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              <button
                type="button"
                onClick={handleResetSecondaryFilters}
                className="text-[11px] text-slate-500 hover:text-red-600 underline ml-1 font-medium cursor-pointer"
              >
                {lang === 'bn' ? 'সব মুছুন' : 'Clear all'}
              </button>
            </div>
          )}
        </div>

        {/* Sub-bar: Minimal Item Count & Grouped/Grid Toggle */}
        <div className="flex items-center justify-between px-1 text-xs text-slate-500 font-semibold">
          <div className="flex items-center gap-2">
            <span>
              {lang === 'bn'
                ? `মোট ${filteredFoods.length} টি খাবার পাওয়া গেছে`
                : `${filteredFoods.length} items available`}
            </span>
            {hasActiveFilters && (
              <span className="text-[10px] text-[#FF6B1A] font-bold bg-orange-50 px-2 py-0.5 rounded-full border border-orange-200">
                ফিল্টার সক্রিয়
              </span>
            )}
          </div>

          {filteredFoods.length > 0 && (
            <div className="flex items-center bg-white p-1 rounded-full shadow-[0_4px_16px_-4px_rgba(15,23,42,0.06)]">
              <button
                type="button"
                onClick={() => setDisplayMode('list')}
                className={`px-2.5 sm:px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                  displayMode === 'list'
                    ? 'bg-[#FF6B1A] text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List className="w-3 h-3" />
                <span>{lang === 'bn' ? 'তালিকা' : 'List'}</span>
              </button>
              <button
                type="button"
                onClick={() => setDisplayMode('grid')}
                className={`px-2.5 sm:px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                  displayMode === 'grid'
                    ? 'bg-[#FF6B1A] text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Grid className="w-3 h-3" />
                <span>{lang === 'bn' ? 'গ্রিড' : 'Grid'}</span>
              </button>
              {selectedCategoryId === 'all' && groupedSections.length > 1 && (
                <button
                  type="button"
                  onClick={() => setDisplayMode('grouped')}
                  className={`px-2.5 sm:px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                    displayMode === 'grouped'
                      ? 'bg-[#FF6B1A] text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  <span className="hidden sm:inline">{lang === 'bn' ? 'ক্যাটাগরি' : 'Grouped'}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Food Items Listing */}
        {filteredFoods.length > 0 ? (
          displayMode === 'grouped' && selectedCategoryId === 'all' && groupedSections.length > 0 ? (
            <div className="space-y-6">
              {groupedSections.map(({ category, items }) => (
                <section key={category.id} className="space-y-3">
                  <div className="flex items-center justify-between pb-1">
                    <h2 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
                      <Utensils className="w-4 h-4 text-[#FF6B1A]" />
                      <span>{lang === 'bn' ? category.name_bn : category.name}</span>
                      <span className="text-xs font-semibold text-slate-400">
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
          ) : displayMode === 'list' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
              {filteredFoods.map((food) => {
                const qty = getItemQuantity(food.id);
                const rest = restaurantMap.get(food.restaurant_id);
                const ratingVal = rest?.rating || 4.7;
                const displayName = lang === 'bn' ? food.name_bn : food.name;

                return (
                  <div
                    key={food.id}
                    onClick={() => onSelectFood(food)}
                    className="bg-white rounded-2xl p-3 shadow-[0_6px_20px_-6px_rgba(15,23,42,0.06)] hover:shadow-[0_10px_26px_-8px_rgba(15,23,42,0.12)] transition-all flex items-center gap-3.5 cursor-pointer group"
                  >
                    <div className="w-18 h-18 sm:w-20 sm:h-20 rounded-2xl overflow-hidden bg-slate-100 shrink-0">
                      {food.image_url ? (
                        <img
                          src={food.image_url}
                          alt={displayName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-[#FFF0E6] text-[#FF6B1A]">
                          <Utensils className="w-6 h-6" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm sm:text-base font-extrabold text-[#202124] truncate">
                        {displayName}
                      </h3>
                      {rest && (
                        <p className="text-[11px] text-slate-400 font-medium truncate mt-0.5">
                          {lang === 'bn' ? rest.name_bn : rest.name}
                        </p>
                      )}
                      <div className="mt-1.5 flex items-center gap-2.5">
                        <span className="text-sm font-black text-[#FF6B1A] font-mono tabular-nums">
                          {formatPrice(food.price)}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-xs font-bold text-slate-600">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                          <span>{ratingVal}</span>
                        </span>
                      </div>
                    </div>

                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="shrink-0"
                    >
                      {qty === 0 ? (
                        <button
                          type="button"
                          disabled={!food.is_available}
                          onClick={() => addToCart(food, 1)}
                          className="w-9 h-9 rounded-full bg-[#FFF0E6] hover:bg-[#FF6B1A] text-[#FF6B1A] hover:text-white flex items-center justify-center transition-colors shadow-2xs cursor-pointer disabled:opacity-40"
                          aria-label={lang === 'bn' ? 'কার্টে যোগ করুন' : 'Add to cart'}
                        >
                          <Plus className="w-4.5 h-4.5" />
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5 bg-[#FAFAFC] px-1.5 py-1 rounded-full shadow-2xs">
                          <button
                            type="button"
                            onClick={() => updateQuantity(food.id, qty - 1)}
                            className="w-6.5 h-6.5 rounded-full bg-white text-slate-700 hover:text-[#FF6B1A] flex items-center justify-center shadow-2xs cursor-pointer"
                            aria-label="Decrease"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-xs font-extrabold font-mono min-w-4 text-center text-[#202124]">
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(food.id, qty + 1)}
                            className="w-6.5 h-6.5 rounded-full bg-[#FF6B1A] text-white flex items-center justify-center shadow-2xs cursor-pointer"
                            aria-label="Increase"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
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
          <div className="bg-white p-10 sm:p-12 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] text-center">
            {showFavoritesOnly ? (
              <div className="max-w-md mx-auto space-y-3">
                <div className="w-16 h-16 rounded-full bg-rose-50 flex items-center justify-center mx-auto">
                  <Heart className="w-8 h-8 text-rose-500" />
                </div>
                <h3 className="text-base font-bold text-slate-800">
                  {t('favorites.empty_title')}
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  {t('favorites.empty_desc')}
                </p>
                <button
                  type="button"
                  onClick={() => setShowFavoritesOnly(false)}
                  className="mt-2 px-6 py-2.5 bg-[#FF6B1A] text-white text-xs font-bold rounded-full hover:bg-[#E85B0D] transition-colors cursor-pointer"
                >
                  {lang === 'bn' ? 'সকল খাবার দেখুন' : 'Show All Foods'}
                </button>
              </div>
            ) : allFoods.length === 0 ? (
              <div className="max-w-md mx-auto space-y-4">
                <div className="w-16 h-16 rounded-full bg-[#FFF0E6] flex items-center justify-center mx-auto text-[#FF6B1A]">
                  <Utensils className="w-8 h-8" />
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#FF6B1A] bg-orange-50 px-2.5 py-1 rounded-full border border-orange-200">
                    {lang === 'bn'
                      ? selectedCity
                        ? `${selectedCity.name_bn} পেঙ্গুফুড`
                        : 'পেঙ্গুফুড'
                      : selectedCity
                      ? `${selectedCity.name} PenguFood`
                      : 'PenguFood'}
                  </span>
                  <h3 className="text-lg sm:text-xl font-extrabold text-slate-800 mt-2">
                    {lang === 'bn' ? 'নতুন মেন্যু আপডেট হচ্ছে' : 'Menu Updating Soon'}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
                    {lang === 'bn'
                      ? `${selectedCity?.name_bn || 'আপনার এলাকা'}র সেরা রেস্তোরাঁগুলোর সুস্বাদু খাবার খুব শীঘ্রই যুক্ত হচ্ছে। সরাসরি অর্ডার করতে আমাদের হোয়াটসঅ্যাপ বা হটলাইনে কল করুন।`
                      : `Delicious dishes from ${selectedCity?.name || 'your area'} restaurants will be listed shortly. Call our hotline or message on WhatsApp to order directly.`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <a
                    href={`https://wa.me/88${whatsappNumber}?text=Hi%20PenguFood,%20I%20want%20to%20order%20food`}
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
                    className="px-5 py-2.5 bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold rounded-full transition-colors cursor-pointer shadow-xs flex items-center gap-1.5"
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

      {/* Secondary Filter Modal / Bottom Sheet */}
      {isFilterModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsFilterModalOpen(false);
          }}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-[28px] sm:rounded-3xl shadow-2xl flex flex-col max-h-[85vh] sm:max-h-[80vh] overflow-hidden animate-in slide-in-from-bottom duration-250"
            role="dialog"
            aria-modal="true"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#FFF0E6] flex items-center justify-center text-[#FF6B1A]">
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800">
                    {lang === 'bn' ? 'ফিল্টার ও সাজান' : 'Filter & Sort'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {lang === 'bn'
                      ? 'পছন্দসই খাবার সহজে খুঁজে নিন'
                      : 'Customize your food search'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsFilterModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Scrollable Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* 1. Sort Option */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {lang === 'bn' ? 'সাজানোর ধরণ (Sort By)' : 'Sort By'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setSortBy('popular')}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all text-center cursor-pointer ${
                      sortBy === 'popular'
                        ? 'bg-[#FF6B1A] text-white border-[#FF6B1A] shadow-2xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {lang === 'bn' ? 'জনপ্রিয়তা' : 'Most Popular'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortBy('price-asc')}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all text-center cursor-pointer ${
                      sortBy === 'price-asc'
                        ? 'bg-[#FF6B1A] text-white border-[#FF6B1A] shadow-2xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {lang === 'bn' ? 'কম দাম আগে' : 'Price: Low'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortBy('price-desc')}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all text-center cursor-pointer ${
                      sortBy === 'price-desc'
                        ? 'bg-[#FF6B1A] text-white border-[#FF6B1A] shadow-2xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {lang === 'bn' ? 'বেশি দাম আগে' : 'Price: High'}
                  </button>
                </div>
              </div>

              {/* 2. Restaurant Filter */}
              {restaurants.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      {lang === 'bn' ? 'রেস্তোরাঁ নির্বাচন' : 'Filter by Restaurant'}
                    </label>
                    {selectedRestaurantId !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setSelectedRestaurantId('all')}
                        className="text-[11px] text-[#FF6B1A] font-semibold hover:underline cursor-pointer"
                      >
                        {lang === 'bn' ? 'সকল রেস্তোরাঁ' : 'All Restaurants'}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedRestaurantId('all')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                        selectedRestaurantId === 'all'
                          ? 'bg-[#FF6B1A] text-white border-[#FF6B1A] shadow-2xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <StoreIcon className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'সকল রেস্তোরাঁ' : 'All Restaurants'}</span>
                    </button>
                    {restaurants.map((r) => {
                      const isSelected = selectedRestaurantId === r.id;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setSelectedRestaurantId(r.id)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                            isSelected
                              ? 'bg-[#FF6B1A] text-white border-[#FF6B1A] shadow-2xs'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          {r.image_url ? (
                            <img
                              src={r.image_url}
                              alt=""
                              className="w-4 h-4 rounded-full object-cover"
                            />
                          ) : (
                            <StoreIcon className="w-3.5 h-3.5" />
                          )}
                          <span>{lang === 'bn' ? r.name_bn : r.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 3. Budget Range */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {lang === 'bn' ? 'বাজেট (সর্বোচ্চ মূল্য)' : 'Budget Filter'}
                  </label>
                  {searchedPrice !== null && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="text-[11px] text-[#FF6B1A] font-semibold hover:underline cursor-pointer"
                    >
                      {lang === 'bn' ? 'মুছুন' : 'Clear'}
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {QUICK_BUDGETS.map((b) => {
                    const isSelected = searchedPrice === b;
                    return (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setSearch(isSelected ? '' : String(b))}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                          isSelected
                            ? 'bg-orange-500 text-white border-orange-500 shadow-2xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <Wallet className="w-3 h-3" />
                        <span>{formatPrice(b)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Quick Toggles (Popular & Favorites) */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {lang === 'bn' ? 'বিশেষ পছন্দ' : 'Quick Highlights'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPopularOnly(!showPopularOnly)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-2 cursor-pointer ${
                      showPopularOnly
                        ? 'bg-amber-500 text-white border-amber-500 shadow-2xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <Flame className="w-4 h-4 text-amber-500 fill-amber-500" />
                    <span>{lang === 'bn' ? 'জনপ্রিয় খাবার' : 'Popular Only'}</span>
                    {showPopularOnly && <Check className="w-3.5 h-3.5 ml-auto text-white" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowFavoritesOnly(!showFavoritesOnly)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-2 cursor-pointer ${
                      showFavoritesOnly
                        ? 'bg-rose-500 text-white border-rose-500 shadow-2xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <Heart
                      className={`w-4 h-4 ${
                        showFavoritesOnly ? 'fill-white text-white' : 'fill-rose-500 text-rose-500'
                      }`}
                    />
                    <span>{t('favorites.filter_chip')}</span>
                    {favoriteCount > 0 && (
                      <span className="text-[10px] font-mono">({favoriteCount})</span>
                    )}
                    {showFavoritesOnly && <Check className="w-3.5 h-3.5 ml-auto text-white" />}
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Bottom Action Bar */}
            <div className="p-4 bg-[#FAFAFC] border-t border-slate-100 flex items-center gap-3">
              <button
                type="button"
                onClick={handleResetSecondaryFilters}
                className="px-5 py-3 rounded-full bg-white text-slate-600 hover:text-slate-900 shadow-2xs text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'রিসেট' : 'Reset'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsFilterModalOpen(false)}
                className="flex-1 py-3 px-4 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold shadow-[0_8px_20px_-6px_rgba(255,107,26,0.45)] transition-all text-center cursor-pointer"
              >
                {lang === 'bn'
                  ? `দেখুন (${filteredFoods.length}টি খাবার)`
                  : `Apply & View (${filteredFoods.length} items)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
