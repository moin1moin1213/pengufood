import {
  Bike,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Heart,
  MessageCircle,
  Phone,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Star,
  Store as StoreIcon,
  Truck,
  Utensils,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollReveal } from '../../components/common/ScrollReveal';
import { FoodCard } from '../../components/customer/FoodCard';
import { HeroBannerSlider } from '../../components/customer/HeroBannerSlider';
import { RestaurantSliderCard } from '../../components/customer/RestaurantSliderCard';
import { useCart } from '../../context/CartContext';
import { useFavorites } from '../../context/FavoritesContext';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import { Food, Restaurant } from '../../types';
import { useIsInstalledApp } from '../../utils/appEnvironment';

interface HomePageProps {
  navigate: (route: string) => void;
  onSelectFood: (food: Food) => void;
}

const QUICK_BUDGETS = [100, 150, 200, 250, 300];

export const HomePage: React.FC<HomePageProps> = ({ navigate, onSelectFood }) => {
  const { lang, t, formatPrice } = useLanguage();
  const { selectedCity } = useCart();
  const { isFavorite, favoriteCount, isRestaurantFavorite, toggleRestaurantFavorite } = useFavorites();
  const isInstalledApp = useIsInstalledApp();
  const [, setTick] = useState(0);
  const restaurantSliderRef = useRef<HTMLDivElement | null>(null);

  // Interactive Home Filter Modal state
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [filterCategoryId, setFilterCategoryId] = useState<string>('all');
  const [filterRestaurantId, setFilterRestaurantId] = useState<string>('all');
  const [filterMaxBudget, setFilterMaxBudget] = useState<number | null>(null);
  const [filterPopularOnly, setFilterPopularOnly] = useState(false);
  const [filterFavoritesOnly, setFilterFavoritesOnly] = useState(false);
  const [filterSortBy, setFilterSortBy] = useState<'popular' | 'price-asc' | 'price-desc'>('popular');

  // Subscribe to live store updates (admin additions, real-time broadcasts)
  useEffect(() => {
    const unsub = subscribeToStore(() => {
      setTick((prev) => prev + 1);
    });
    return () => unsub();
  }, []);

  const siteSettings = Store.getSiteSettings();
  const categories = Store.getCategories().filter((c) => c.is_active);
  // Only display approved & active restaurants to customers!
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

  const campaigns = Store.getCampaigns().filter((c) => c.is_active);
  const activePromos = Store.getPromotions().filter((p) => p.is_active);

  const displayRestaurants: Restaurant[] = restaurants;

  const slideRestaurants = (direction: 'left' | 'right') => {
    const el = restaurantSliderRef.current;
    if (!el) return;
    const scrollAmount = el.clientWidth * 0.85;
    el.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth',
    });
  };

  const popularFoods = useMemo(() => {
    const orderCounts = Store.getFoodOrderCounts();
    const popularMarked = foods.filter((f) => f.is_popular);
    const pool = popularMarked.length > 0 ? popularMarked : foods;
    return [...pool]
      .sort((a, b) => {
        const countDiff = (orderCounts[b.id] || 0) - (orderCounts[a.id] || 0);
        if (countDiff !== 0) return countDiff;
        const aPin = a.popular_mode === 'admin_on' ? 1 : 0;
        const bPin = b.popular_mode === 'admin_on' ? 1 : 0;
        return bPin - aPin;
      })
      .slice(0, 8);
  }, [foods]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filterCategoryId !== 'all') count += 1;
    if (filterRestaurantId !== 'all') count += 1;
    if (filterMaxBudget !== null) count += 1;
    if (filterPopularOnly) count += 1;
    if (filterFavoritesOnly) count += 1;
    if (filterSortBy !== 'popular') count += 1;
    return count;
  }, [
    filterCategoryId,
    filterRestaurantId,
    filterMaxBudget,
    filterPopularOnly,
    filterFavoritesOnly,
    filterSortBy,
  ]);

  const filteredHomeFoods = useMemo(() => {
    const orderCounts = Store.getFoodOrderCounts();
    return foods
      .filter((f) => {
        if (filterCategoryId !== 'all' && f.category_id !== filterCategoryId) return false;
        if (filterRestaurantId !== 'all' && f.restaurant_id !== filterRestaurantId) return false;
        if (filterMaxBudget !== null && f.price > filterMaxBudget) return false;
        if (filterPopularOnly && !f.is_popular) return false;
        if (filterFavoritesOnly && !isFavorite(f.id)) return false;
        return true;
      })
      .sort((a, b) => {
        if (filterSortBy === 'price-asc') return a.price - b.price;
        if (filterSortBy === 'price-desc') return b.price - a.price;
        const popDiff = (b.is_popular ? 1 : 0) - (a.is_popular ? 1 : 0);
        if (popDiff !== 0) return popDiff;
        return (orderCounts[b.id] || 0) - (orderCounts[a.id] || 0);
      });
  }, [
    foods,
    filterCategoryId,
    filterRestaurantId,
    filterMaxBudget,
    filterPopularOnly,
    filterFavoritesOnly,
    filterSortBy,
    isFavorite,
  ]);

  const resetHomeFilters = () => {
    setFilterCategoryId('all');
    setFilterRestaurantId('all');
    setFilterMaxBudget(null);
    setFilterPopularOnly(false);
    setFilterFavoritesOnly(false);
    setFilterSortBy('popular');
  };

  return (
    <div className="min-h-screen bg-[#FAFAFC] pb-24 md:pb-12">
      {/* Seamless Orange Top Backdrop Strip + Overlapping Floating Search Bar */}
      <div className="relative overflow-hidden bg-gradient-to-r from-[#FF5500] via-[#FF620D] to-[#FF6B1A] h-8 sm:h-9 w-full">
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none opacity-[0.12]"
        >
          <svg className="w-full h-full" viewBox="0 0 600 36" preserveAspectRatio="xMidYMid slice" fill="none">
            <circle cx="150" cy="18" r="12" stroke="white" strokeWidth="1.2" strokeDasharray="2 2" />
            <circle cx="380" cy="15" r="10" stroke="white" strokeWidth="1.2" />
          </svg>
        </div>
      </div>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6.5 relative z-20">
        <div className="w-full bg-white rounded-2xl shadow-[0_10px_28px_-8px_rgba(15,23,42,0.14)] border border-slate-100/80 flex items-center overflow-hidden">
          <button
            type="button"
            onClick={() => navigate('/search')}
            className="flex-1 px-4 py-3 sm:py-3.5 flex items-center gap-3 min-w-0 text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
          >
            <Search className="w-4.5 h-4.5 text-slate-400 shrink-0" />
            <span className="text-xs sm:text-sm font-medium text-slate-400 truncate">
              {lang === 'bn'
                ? 'খাবার, পানীয় বা রেস্তোরাঁ খুঁজুন...'
                : 'Search food, drink & etc.'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsFilterOpen(true)}
            className={`px-4 py-3 sm:py-3.5 border-l border-slate-200/80 flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
              activeFilterCount > 0
                ? 'bg-[#FFF0E6] text-[#FF6B1A]'
                : 'hover:bg-orange-50/70 text-[#FF6B1A]'
            }`}
            title={lang === 'bn' ? 'ফিল্টার ও সাজান' : 'Filter & Sort'}
            aria-label={lang === 'bn' ? 'ফিল্টার ও সাজান' : 'Filter & Sort'}
          >
            <SlidersHorizontal className="w-4 h-4" />
            {activeFilterCount > 0 && (
              <span className="min-w-4.5 h-4.5 px-1 rounded-full bg-[#FF6B1A] text-white text-[10px] font-bold font-mono flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Main Content Sections */}
      <div className="relative z-10 bg-[#FAFAFC] pt-4 sm:pt-5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-8">
          {/* 1. Clean Rounded Hero Banner Card Carousel (5-6s Auto-Slide + Manual Swipe) */}
          <ScrollReveal yOffset={10}>
            <HeroBannerSlider
              banners={campaigns}
              promotions={activePromos}
              restaurants={displayRestaurants}
              foods={foods}
              slideMode={siteSettings.banner_slide_mode || 'auto'}
              slideIntervalSeconds={
                siteSettings.banner_slide_interval && siteSettings.banner_slide_interval >= 5
                  ? siteSettings.banner_slide_interval
                  : 5.5
              }
              navigate={navigate}
              onSelectFood={onSelectFood}
            />
          </ScrollReveal>

          {/* 2. Categories Horizontal Strip */}
          <ScrollReveal yOffset={12}>
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-xl font-extrabold text-[#202124] flex items-center gap-2">
                  <Utensils className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-[#FF6B1A]" />
                  <span>{t('home.categories_title')}</span>
                </h2>
              </div>

              <div className="flex flex-nowrap items-start gap-4 sm:gap-6 overflow-x-auto snap-x scroll-smooth pb-1.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {categories.map((cat) => {
                  const catName = lang === 'bn' ? cat.name_bn : cat.name;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => navigate(`/categories/${encodeURIComponent(cat.id)}`)}
                      className="shrink-0 snap-start w-17 sm:w-21 group flex flex-col items-center text-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
                    >
                      <div className="w-16 h-16 sm:w-19 sm:h-19 rounded-full overflow-hidden bg-orange-50 shadow-[0_6px_18px_-5px_rgba(15,23,42,0.14)] group-hover:shadow-[0_10px_24px_-5px_rgba(255,107,26,0.28)] group-hover:-translate-y-1 transition-all duration-300 flex items-center justify-center">
                        {cat.image_url ? (
                          <img
                            src={cat.image_url}
                            alt={catName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-108 transition-transform duration-300"
                          />
                        ) : (
                          <Utensils className="w-6 h-6 text-[#FF6B1A]/80" />
                        )}
                      </div>
                      <span className="text-xs font-bold line-clamp-1 text-slate-800 group-hover:text-[#FF6B1A] transition-colors w-full">
                        {catName}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </ScrollReveal>

          {/* Active Home Filter Results (Shown immediately when Filter modal filters are active) */}
          {activeFilterCount > 0 && (
            <section className="space-y-3.5 bg-white p-4 sm:p-5 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-[#202124] flex items-center gap-2">
                  <SlidersHorizontal className="w-4.5 h-4.5 text-[#FF6B1A]" />
                  <span>
                    {lang === 'bn'
                      ? `ফিল্টারকৃত খাবার (${filteredHomeFoods.length})`
                      : `Filtered Results (${filteredHomeFoods.length})`}
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={resetHomeFilters}
                  className="text-xs font-bold text-[#FF6B1A] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'ফিল্টার মুছুন' : 'Reset Filters'}</span>
                </button>
              </div>

              {filteredHomeFoods.length > 0 ? (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
                  {filteredHomeFoods.map((food) => (
                    <FoodCard
                      key={food.id}
                      food={food}
                      onSelect={onSelectFood}
                      onSelectRestaurant={(restId) => navigate(`/restaurant/${restId}`)}
                    />
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center space-y-2">
                  <p className="text-xs sm:text-sm text-slate-500 font-medium">
                    {lang === 'bn'
                      ? 'এই ফিল্টার অনুযায়ী কোনো খাবার পাওয়া যায়নি।'
                      : 'No dishes match your selected filters.'}
                  </p>
                  <button
                    type="button"
                    onClick={resetHomeFilters}
                    className="px-4 py-2 rounded-full bg-[#FF6B1A] text-white text-xs font-bold cursor-pointer"
                  >
                    {lang === 'bn' ? 'ফিল্টার রিসেট করুন' : 'Reset Filters'}
                  </button>
                </div>
              )}
            </section>
          )}

          {/* 3. Track Your Order Banner Card */}
          <ScrollReveal yOffset={10}>
            <div
              onClick={() => navigate('/orders')}
              className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-r from-amber-50 via-orange-50 to-amber-100 p-4 sm:p-5 border border-orange-200/60 shadow-[0_6px_20px_-6px_rgba(255,107,26,0.15)] flex items-center justify-between cursor-pointer group hover:shadow-[0_10px_28px_-6px_rgba(255,107,26,0.25)] transition-all"
            >
              <div className="space-y-1.5 z-10">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FF6B1A] text-white text-[10px] font-bold">
                  <Truck className="w-3 h-3" />
                  <span>{lang === 'bn' ? 'লাইভ ট্র্যাকিং' : 'Live Tracking'}</span>
                </div>
                <h3 className="text-sm sm:text-lg font-extrabold text-[#202124]">
                  {lang === 'bn' ? 'আপনার অর্ডার ট্র্যাক করুন' : 'Track Your Order'}
                </h3>
                <p className="text-xs text-slate-600">
                  {lang === 'bn' ? 'আপনার খাবার এখন কোথায় আছে জেনে নিন!' : 'Know where your food is!'}
                </p>
                <div className="pt-1">
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#FF6B1A] group-hover:translate-x-1 transition-transform">
                    <span>{lang === 'bn' ? 'এখনই দেখুন' : 'Track Now'}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
              <div className="shrink-0 flex items-center gap-3">
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-white/90 p-2 shadow-sm flex items-center justify-center">
                  <Bike className="w-10 h-10 sm:w-12 sm:h-12 text-[#FF6B1A] group-hover:scale-110 transition-transform" />
                </div>
              </div>
            </div>
          </ScrollReveal>

          {/* 4. Popular Restaurants (Featured Restaurants Horizontal Slider) */}
          <ScrollReveal>
            <section className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-xl font-extrabold text-[#202124] flex items-center gap-2">
                  <StoreIcon className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-[#FF6B1A]" />
                  <span>{t('home.featured_restaurants')}</span>
                </h2>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => slideRestaurants('left')}
                    className="w-8 h-8 rounded-full bg-white shadow-[0_4px_12px_-3px_rgba(15,23,42,0.1)] text-slate-700 hover:text-[#FF6B1A] flex items-center justify-center transition-all hover:scale-105 cursor-pointer"
                    aria-label="Slide Left"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => slideRestaurants('right')}
                    className="w-8 h-8 rounded-full bg-white shadow-[0_4px_12px_-3px_rgba(15,23,42,0.1)] text-slate-700 hover:text-[#FF6B1A] flex items-center justify-center transition-all hover:scale-105 cursor-pointer"
                    aria-label="Slide Right"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {displayRestaurants.length > 0 ? (
                <div
                  ref={restaurantSliderRef}
                  className="flex items-stretch gap-3.5 sm:gap-4 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-3 pt-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {displayRestaurants.map((rest, idx) => (
                    <div
                      key={rest.id}
                      className="w-[228px] sm:w-[252px] md:w-[268px] shrink-0 snap-start"
                    >
                      <RestaurantSliderCard
                        restaurant={rest}
                        index={idx}
                        lang={lang}
                        onClick={() => navigate(`/restaurant/${rest.id}`)}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-white p-8 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] text-center text-xs sm:text-sm text-slate-500">
                  {lang === 'bn'
                    ? `${selectedCity?.name_bn || 'আপনার এলাকা'}র রেস্তোরাঁসমূহ শীঘ্রই যুক্ত হচ্ছে।`
                    : `Restaurants in ${selectedCity?.name || 'your area'} will be listed here soon.`}
                </div>
              )}
            </section>
          </ScrollReveal>

          {/* 5. Special Discount Banner Card (Admin Configurable) */}
          {siteSettings.special_discount_active !== false && (() => {
            const themeMap: Record<string, string> = {
              orange: 'from-[#FF5500] via-[#FF620D] to-[#FF6B1A] shadow-[0_10px_30px_-8px_rgba(255,107,26,0.35)]',
              emerald: 'from-[#059669] via-[#10B981] to-[#14B8A6] shadow-[0_10px_30px_-8px_rgba(16,185,129,0.35)]',
              rose: 'from-[#E11D48] via-[#F43F5E] to-[#FB7185] shadow-[0_10px_30px_-8px_rgba(225,29,72,0.35)]',
              purple: 'from-[#6D28D9] via-[#7C3AED] to-[#9333EA] shadow-[0_10px_30px_-8px_rgba(124,58,237,0.35)]',
              dark: 'from-[#18181B] via-[#27272A] to-[#3F3F46] shadow-[0_10px_30px_-8px_rgba(24,24,27,0.35)]',
            };
            const cardThemeClass = themeMap[siteSettings.special_discount_theme || 'orange'] || themeMap.orange;
            return (
              <ScrollReveal yOffset={10}>
                <div
                  onClick={() => {
                    const linkType = siteSettings.special_discount_link_type || 'menu';
                    const linkId = siteSettings.special_discount_link_id;
                    if (linkType === 'food' && linkId) {
                      navigate(`/food/${linkId}`);
                    } else if (linkType === 'restaurant' && linkId) {
                      navigate(`/restaurant/${linkId}`);
                    } else if (linkType === 'menu') {
                      navigate('/menu');
                    } else if (linkType === 'custom') {
                      navigate(siteSettings.special_discount_custom_url || '/menu');
                    } else {
                      navigate('/menu');
                    }
                  }}
                  className={`relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-r ${cardThemeClass} p-4 sm:p-6 text-white flex items-center justify-between cursor-pointer group hover:scale-[1.01] transition-transform`}
                >
                  <div className="space-y-1 z-10 max-w-[65%]">
                    <span className="text-xs sm:text-sm font-extrabold tracking-wide uppercase bg-white/20 px-2.5 py-0.5 rounded-full inline-block">
                      {lang === 'bn'
                        ? (siteSettings.special_discount_badge_bn || siteSettings.special_discount_badge || 'স্পেশাল অফার')
                        : (siteSettings.special_discount_badge || 'Special Discount')}
                    </span>
                    <h3 className="text-xl sm:text-3xl font-black tracking-tight">
                      {lang === 'bn'
                        ? (siteSettings.special_discount_title_bn || siteSettings.special_discount_title || '৫০% ডিসকাউন্ট')
                        : (siteSettings.special_discount_title || '50% Discount')}
                    </h3>
                    <p className="text-xs sm:text-sm font-medium text-white/90">
                      {lang === 'bn'
                        ? (siteSettings.special_discount_subtitle_bn || siteSettings.special_discount_subtitle || 'ডেলিভারি চার্জে বিশাল ছাড়!')
                        : (siteSettings.special_discount_subtitle || 'on Delivery Charge!')}
                    </p>
                  </div>
                  <div className="shrink-0 z-10">
                    <div className="w-20 h-20 sm:w-28 sm:h-28 rounded-full bg-white/10 flex items-center justify-center overflow-hidden border-2 border-white/20 shadow-inner group-hover:scale-105 transition-transform">
                      <img
                        src={siteSettings.special_discount_image_url || '/assets/aistudio/file_0000000056f481fa98a55b97eec17c4b_3783b80b.png'}
                        alt="Special Offer"
                        className="w-full h-full object-contain scale-125"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                  </div>
                </div>
              </ScrollReveal>
            );
          })()}

          {/* 6. Best Selling Foods */}
          {popularFoods.length > 0 && (
            <ScrollReveal>
              <section className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base sm:text-xl font-extrabold text-[#202124] flex items-center gap-2">
                    <Flame className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-[#FF6B1A]" />
                    <span>
                      {lang === 'bn' ? 'সেরা বিক্রীত খাবার' : 'Best Selling Foods'}
                    </span>
                  </h2>
                  <button
                    onClick={() => navigate('/popular')}
                    className="text-xs sm:text-sm font-semibold text-[#FF6B1A] hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <span>{t('home.view_all')}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
                  {popularFoods.slice(0, 4).map((food, idx) => (
                    <ScrollReveal key={food.id} delayMs={Math.min(idx * 45, 220)} yOffset={16}>
                      <FoodCard
                        food={food}
                        onSelect={onSelectFood}
                        onSelectRestaurant={(restId) => navigate(`/restaurant/${restId}`)}
                      />
                    </ScrollReveal>
                  ))}
                </div>
              </section>
            </ScrollReveal>
          )}

          {/* 7. New on PenguFood */}
          <ScrollReveal>
            <section className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-xl font-extrabold text-[#202124] flex items-center gap-2">
                  <Sparkles className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-[#FF6B1A]" />
                  <span>
                    {lang === 'bn' ? 'নতুন রেস্তোরাঁ' : 'New on PenguFood'}
                  </span>
                </h2>
              </div>

              <div className="space-y-4 sm:space-y-6">
                {displayRestaurants.slice(0, 3).map((rest) => {
                  const restName = lang === 'bn' ? rest.name_bn : rest.name;
                  const catText = rest.restaurant_category || (lang === 'bn' ? 'রেস্তোরাঁ ও ক্যাফে' : 'Restaurant & Cafe');
                  return (
                    <div
                      key={rest.id}
                      onClick={() => navigate(`/restaurant/${rest.id}`)}
                      className="bg-white rounded-3xl overflow-hidden shadow-[0_10px_30px_-8px_rgba(15,23,42,0.08)] hover:shadow-[0_16px_40px_-10px_rgba(255,107,26,0.2)] transition-all duration-300 cursor-pointer group"
                    >
                      <div className="relative w-full h-48 sm:h-64 overflow-hidden bg-slate-100">
                        <img
                          src={rest.image_url}
                          alt={restName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        {(() => {
                          const isRestFav = isRestaurantFavorite(rest.id);
                          return (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleRestaurantFavorite(rest.id);
                              }}
                              className={`absolute top-3.5 right-3.5 w-10 h-10 rounded-full backdrop-blur-xs shadow-md flex items-center justify-center transition-all cursor-pointer ${
                                isRestFav
                                  ? 'bg-white text-rose-500 scale-105'
                                  : 'bg-white/90 hover:bg-white text-slate-700 hover:text-rose-500'
                              }`}
                              aria-label="Favorite restaurant"
                            >
                              <Heart className={`w-5 h-5 ${isRestFav ? 'fill-rose-500 text-rose-500 scale-110' : ''}`} />
                            </button>
                          );
                        })()}
                      </div>
                      <div className="p-4 sm:p-5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-base sm:text-lg font-black text-slate-900 group-hover:text-[#FF6B1A] transition-colors">
                            {restName}
                          </h3>
                          <div className="flex items-center gap-1 text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full shrink-0">
                            <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                            <span>{rest.review_count && rest.review_count > 0 ? rest.rating : (lang === 'bn' ? 'নতুন' : 'New')}</span>
                            {rest.review_count && rest.review_count > 0 && (
                              <span className="text-slate-400 font-normal">({rest.review_count})</span>
                            )}
                          </div>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-500 font-medium flex items-center gap-2">
                          <span>{rest.delivery_time || '20-30 min'}</span>
                          <span>•</span>
                          <span>৳</span>
                          <span>•</span>
                          <span>{catText}</span>
                        </p>
                        {((rest.discount_percent || 0) > 0) && (
                          <div className="pt-1">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 text-rose-600 text-xs font-bold">
                              <span>🔥</span>
                              <span>
                                {lang === 'bn'
                                  ? `${rest.discount_percent}% পর্যন্ত ছাড়`
                                  : `${rest.discount_percent}% OFF`}
                              </span>
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </ScrollReveal>

          {/* 8. Feature Badges Strip */}
          <ScrollReveal yOffset={10}>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-gradient-to-r from-amber-50/80 via-orange-50/60 to-amber-50/80 p-4 sm:p-5 rounded-3xl border border-orange-100/80 shadow-[0_4px_16px_-4px_rgba(15,23,42,0.05)]">
              <div className="flex items-center gap-3 bg-white p-3 rounded-2xl shadow-2xs">
                <div className="w-9 h-9 rounded-full bg-orange-100 text-[#FF6B1A] flex items-center justify-center shrink-0">
                  <Zap className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-extrabold text-slate-900 truncate">
                    {lang === 'bn' ? 'দ্রুত ডেলিভারি' : 'Fast Delivery'}
                  </h4>
                  <p className="text-[10px] text-slate-500 truncate">
                    {lang === 'bn' ? 'নির্ধারিত এলাকায় দ্রুততম সময়ে' : 'Within Your Area'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 bg-white p-3 rounded-2xl shadow-2xs">
                <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-extrabold text-slate-900 truncate">
                    {lang === 'bn' ? 'নিরাপদ পেমেন্ট' : 'Safe Payments'}
                  </h4>
                  <p className="text-[10px] text-slate-500 truncate">
                    {lang === 'bn' ? 'ক্যাশ অন ডেলিভারি' : '100% Secure COD'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 bg-white p-3 rounded-2xl shadow-2xs">
                <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                  <Phone className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-extrabold text-slate-900 truncate">
                    {lang === 'bn' ? '২৪/৭ সাপোর্ট' : '24/7 Support'}
                  </h4>
                  <p className="text-[10px] text-slate-500 truncate">
                    {lang === 'bn' ? 'হটলাইন ও হোয়াটসঅ্যাপ' : 'Always Here'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 bg-white p-3 rounded-2xl shadow-2xs">
                <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
                  <Smile className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-extrabold text-slate-900 truncate">
                    {lang === 'bn' ? 'সুলভ মূল্য' : 'Affordable Delivery'}
                  </h4>
                  <p className="text-[10px] text-slate-500 truncate">
                    {lang === 'bn' ? 'স্বল্পতম ডেলিভারি চার্জ' : 'Best Rates'}
                  </p>
                </div>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </div>

      {/* Footer (Automatically hidden when running inside Capacitor APK/AAB or installed PWA) */}
      {!isInstalledApp && (
        <footer className="app-hide-footer mt-12 border-t border-slate-200/60 pt-10 pb-8 md:pb-10 text-slate-600">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 mb-8">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <img
                  src="/assets/aistudio/file_00000000f0dc82089e50a4110908cc57_dfba1997.png"
                  alt="PenguFood Logo"
                  className="w-8 h-8 object-contain"
                />
                <span className="text-lg font-bold text-[#202124]">
                  Pengu<span className="text-[#FF6B1A]">Food</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                {lang === 'bn'
                  ? 'আপনার শহরের সর্বপ্রথম পূর্ণাঙ্গ মাল্টি-জোন অনলাইন ফুড ডেলিভারি প্লাটফর্ম।'
                  : 'Premier multi-zone online food delivery platform.'}
              </p>
              <div className="space-y-1.5 pt-1 text-xs">
                <a
                  href={`tel:${siteSettings.hotline_number || siteSettings.contact_number || '01813097020'}`}
                  className="flex items-center gap-1.5 text-slate-700 hover:text-[#FF6B1A] font-semibold transition-colors"
                >
                  <Phone className="w-3.5 h-3.5 text-[#FF6B1A]" />
                  <span>হটলাইন: </span>
                  <span className="font-mono">
                    {siteSettings.hotline_number || siteSettings.contact_number || '01813097020'}
                  </span>
                </a>
                <a
                  href={`https://wa.me/88${(siteSettings.whatsapp_number || '01813097020').replace(/[^0-9]/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 text-emerald-600 hover:text-emerald-700 font-semibold transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp: </span>
                  <span className="font-mono">
                    {siteSettings.whatsapp_number || '01813097020'}
                  </span>
                </a>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold text-[#202124] uppercase tracking-wider mb-3">
                {lang === 'bn' ? 'দ্রুত লিঙ্ক' : 'Quick Links'}
              </h4>
              <ul className="text-xs space-y-1.5 text-slate-500">
                <li>
                  <button
                    onClick={() => navigate('/menu')}
                    className="hover:text-[#FF6B1A] cursor-pointer transition-colors"
                  >
                    {t('nav.menu')}
                  </button>
                </li>
                <li>
                  <button
                    onClick={() => navigate('/categories')}
                    className="hover:text-[#FF6B1A] cursor-pointer transition-colors"
                  >
                    {lang === 'bn' ? 'সকল ক্যাটাগরি' : 'All Categories'}
                  </button>
                </li>
                <li>
                  <button
                    onClick={() => navigate('/popular')}
                    className="hover:text-[#FF6B1A] cursor-pointer transition-colors"
                  >
                    {lang === 'bn' ? 'জনপ্রিয় আইটেম' : 'Popular Items'}
                  </button>
                </li>
                <li>
                  <button
                    onClick={() => navigate('/orders')}
                    className="hover:text-[#FF6B1A] cursor-pointer transition-colors"
                  >
                    {t('nav.orders')}
                  </button>
                </li>
                <li>
                  <button
                    onClick={() => navigate('/profile')}
                    className="hover:text-[#FF6B1A] cursor-pointer transition-colors"
                  >
                    {lang === 'bn' ? 'আমার অ্যাকাউন্ট' : 'My Account'}
                  </button>
                </li>
                <li className="pt-1">
                  <a
                    href="https://partner.pengufood.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-[#FF6B1A] hover:underline transition-colors"
                  >
                    <StoreIcon className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'bn'
                        ? 'রেস্তোরাঁ পার্টনার পোর্টাল'
                        : 'Restaurant Partner Portal'}
                    </span>
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold text-[#202124] uppercase tracking-wider mb-3">
                {lang === 'bn' ? 'নিরাপদ পেমেন্ট' : 'Payment'}
              </h4>
              <p className="text-xs text-slate-500 mb-2">
                {lang === 'bn'
                  ? 'ক্যাশ অন ডেলিভারি — খাবার বুঝে নিয়ে মূল্য পরিশোধ করুন।'
                  : 'Cash on Delivery (COD) — Inspect your food and pay safely.'}
              </p>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 text-xs font-semibold">
                <ShieldCheck className="w-4 h-4" />
                <span>{lang === 'bn' ? '১০০% ক্যাশ অন ডেলিভারি' : '100% Cash on Delivery'}</span>
              </div>
            </div>
          </div>

          <div className="pt-5 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-3">
            <p>© {new Date().getFullYear()} PenguFood. All rights reserved.</p>
            <a
              href="https://partner.pengufood.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-semibold text-slate-500 hover:text-[#FF6B1A] transition-colors"
            >
              partner.pengufood.com
            </a>
          </div>
        </div>
      </footer>
      )}
      {/* Home Filter & Sort Modal / Bottom Sheet */}
      {isFilterOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsFilterOpen(false);
          }}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-[28px] sm:rounded-3xl shadow-2xl flex flex-col max-h-[85vh] sm:max-h-[80vh] overflow-hidden animate-in slide-in-from-bottom duration-250"
            role="dialog"
            aria-modal="true"
          >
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
                      ? 'পছন্দের খাবার দ্রুত খুঁজে নিন'
                      : 'Filter home dishes instantly'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsFilterOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* 1. Sort Option */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {lang === 'bn' ? 'সাজানোর ধরন' : 'Sort By'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'popular', labelBn: 'জনপ্রিয়', labelEn: 'Popular' },
                    { id: 'price-asc', labelBn: 'কম দাম', labelEn: 'Price: Low' },
                    { id: 'price-desc', labelBn: 'বেশি দাম', labelEn: 'Price: High' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFilterSortBy(opt.id as 'popular' | 'price-asc' | 'price-desc')}
                      className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        filterSortBy === opt.id
                          ? 'bg-[#FF6B1A] text-white border-[#FF6B1A] shadow-2xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {lang === 'bn' ? opt.labelBn : opt.labelEn}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Category Filter */}
              {categories.length > 0 && (
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {lang === 'bn' ? 'ক্যাটাগরি' : 'Category'}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setFilterCategoryId('all')}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-all ${
                        filterCategoryId === 'all'
                          ? 'bg-[#FF6B1A] text-white border-[#FF6B1A]'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {lang === 'bn' ? 'সকল' : 'All'}
                    </button>
                    {categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          setFilterCategoryId(filterCategoryId === cat.id ? 'all' : cat.id)
                        }
                        className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-all ${
                          filterCategoryId === cat.id
                            ? 'bg-[#FF6B1A] text-white border-[#FF6B1A]'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {lang === 'bn' ? cat.name_bn : cat.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 3. Restaurant Filter */}
              {restaurants.length > 0 && (
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {lang === 'bn' ? 'রেস্তোরাঁ' : 'Restaurant'}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setFilterRestaurantId('all')}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-all ${
                        filterRestaurantId === 'all'
                          ? 'bg-[#FF6B1A] text-white border-[#FF6B1A]'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {lang === 'bn' ? 'সকল রেস্তোরাঁ' : 'All'}
                    </button>
                    {restaurants.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() =>
                          setFilterRestaurantId(filterRestaurantId === r.id ? 'all' : r.id)
                        }
                        className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-all ${
                          filterRestaurantId === r.id
                            ? 'bg-[#FF6B1A] text-white border-[#FF6B1A]'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {lang === 'bn' ? r.name_bn : r.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 4. Max Budget */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {lang === 'bn' ? 'বাজেট (সর্বোচ্চ)' : 'Max Budget'}
                </label>
                <div className="flex flex-wrap gap-2">
                  {QUICK_BUDGETS.map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setFilterMaxBudget(filterMaxBudget === b ? null : b)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold border flex items-center gap-1 cursor-pointer transition-all ${
                        filterMaxBudget === b
                          ? 'bg-[#FF6B1A] text-white border-[#FF6B1A]'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      <Wallet className="w-3 h-3" />
                      <span>{formatPrice(b)}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 5. Highlights */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFilterPopularOnly(!filterPopularOnly)}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer ${
                    filterPopularOnly
                      ? 'bg-amber-500 text-white border-amber-500'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'জনপ্রিয়' : 'Popular'}</span>
                  {filterPopularOnly && <Check className="w-3.5 h-3.5 ml-auto" />}
                </button>
                <button
                  type="button"
                  onClick={() => setFilterFavoritesOnly(!filterFavoritesOnly)}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 cursor-pointer ${
                    filterFavoritesOnly
                      ? 'bg-rose-500 text-white border-rose-500'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  <Heart className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'পছন্দ' : 'Favorites'}</span>
                  {favoriteCount > 0 && (
                    <span className="text-[10px] font-mono">({favoriteCount})</span>
                  )}
                  {filterFavoritesOnly && <Check className="w-3.5 h-3.5 ml-auto" />}
                </button>
              </div>
            </div>

            <div className="p-4 bg-[#FAFAFC] border-t border-slate-100 flex items-center gap-3">
              <button
                type="button"
                onClick={resetHomeFilters}
                className="px-4 py-3 rounded-full bg-white text-slate-600 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'রিসেট' : 'Reset'}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsFilterOpen(false)}
                className="flex-1 py-3 px-4 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold cursor-pointer shadow-[0_8px_20px_-6px_rgba(255,107,26,0.45)]"
              >
                {lang === 'bn'
                  ? `দেখুন (${filteredHomeFoods.length}টি খাবার)`
                  : `Show Results (${filteredHomeFoods.length})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
