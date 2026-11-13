import {
  ArrowRight,
  Bike,
  ChevronLeft,
  ChevronRight,
  Lock,
  MessageCircle,
  Phone,
  Search,
  ShieldCheck,
  Sparkles,
  Store as StoreIcon,
  Utensils,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FoodCard } from '../../components/customer/FoodCard';
import { HeroBannerSlider } from '../../components/customer/HeroBannerSlider';
import { RestaurantSliderCard } from '../../components/customer/RestaurantSliderCard';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  filterFoodsBySmartSearch,
  parsePriceSearchQuery,
  Store,
  subscribeToStore,
} from '../../services/store';
import { Food, Restaurant } from '../../types';

interface HomePageProps {
  navigate: (route: string) => void;
  onSelectFood: (food: Food) => void;
}

export const HomePage: React.FC<HomePageProps> = ({ navigate, onSelectFood }) => {
  const { lang, t, formatPrice } = useLanguage();
  const { selectedCity } = useCart();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [, setTick] = useState(0);
  const restaurantSliderRef = useRef<HTMLDivElement | null>(null);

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

  const searchedPrice = useMemo(() => parsePriceSearchQuery(searchQuery), [searchQuery]);

  const filteredFoods = useMemo(() => {
    const categoryFiltered = selectedCategory
      ? foods.filter((food) => food.category_id === selectedCategory)
      : foods;
    return filterFoodsBySmartSearch(categoryFiltered, searchQuery, lang);
  }, [foods, searchQuery, selectedCategory, lang]);

  const popularFoods = useMemo(() => {
    const popularMarked = foods.filter((f) => f.is_popular);
    return (popularMarked.length > 0 ? popularMarked : foods).slice(0, 8);
  }, [foods]);

  return (
    <div className="min-h-screen bg-slate-50/60 pb-20 md:pb-12">
      {/* Sticky Search Section: Supports both Food/Restaurant Name AND Smart Price Search (e.g. 200 -> 150-250৳) */}
      <div className="sticky top-16 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 py-2.5 sm:py-3 shadow-xs transition-all">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="relative max-w-2xl mx-auto lg:mx-0">
            <div className="relative flex items-center">
              <Search className="absolute left-3.5 w-4 h-4 sm:w-5 sm:h-5 text-[#FF6B1A] pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? 'খাবার, রেস্তোরাঁ বা দাম (যেমন: ২০০) লিখে খুঁজুন...'
                    : 'Search food, restaurant, or price (e.g. 200)...'
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    navigate(
                      searchQuery.trim()
                        ? `/menu?search=${encodeURIComponent(searchQuery.trim())}`
                        : '/menu'
                    );
                  }
                }}
                className="w-full pl-10 sm:pl-12 pr-24 sm:pr-28 py-2.5 sm:py-3 rounded-xl border border-slate-200 bg-slate-50/80 focus:bg-white text-xs sm:text-sm text-slate-800 shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/40 focus:border-[#FF6B1A] transition-all"
              />
              {searchQuery ? (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-20 sm:right-24 text-[11px] text-slate-400 hover:text-slate-600 px-1.5 cursor-pointer"
                >
                  Clear
                </button>
              ) : null}
              <button
                onClick={() =>
                  navigate(
                    searchQuery.trim()
                      ? `/menu?search=${encodeURIComponent(searchQuery.trim())}`
                      : '/menu'
                  )
                }
                className="absolute right-1.5 px-3 sm:px-4 py-1.5 sm:py-2 bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1 shadow-xs cursor-pointer"
              >
                <span>{t('nav.menu')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 mt-4 sm:mt-6">
        {/* If searching by text or price, show search results right below the sticky search bar */}
        {searchQuery.trim() && (
          <section className="bg-white p-4 sm:p-6 rounded-2xl border border-orange-200/90 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                  {searchedPrice !== null
                    ? lang === 'bn'
                      ? `বাজেট সার্চ: ${formatPrice(searchedPrice)} (${formatPrice(
                          Math.max(0, searchedPrice - 50)
                        )} – ${formatPrice(searchedPrice + 50)} রেঞ্জের খাবার)`
                      : `Budget Search: ${formatPrice(searchedPrice)} (${formatPrice(
                          Math.max(0, searchedPrice - 50)
                        )} – ${formatPrice(searchedPrice + 50)} range)`
                    : `${lang === 'bn' ? 'অনুসন্ধানের ফলাফল' : 'Search Results'} (${
                        filteredFoods.length
                      })`}
                </h3>
                {searchedPrice !== null && (
                  <p className="text-xs text-slate-500 mt-0.5">
                    {lang === 'bn'
                      ? `${formatPrice(searchedPrice)}-এর আশেপাশে (±৫০৳ থেকে ±১০০৳ কম-বেশি) মোট ${
                          filteredFoods.length
                        }টি খাবার পাওয়া গেছে`
                      : `Showing ${filteredFoods.length} items within ±50৳ to ±100৳ of ${formatPrice(
                          searchedPrice
                        )}`}
                  </p>
                )}
              </div>
              <button
                onClick={() => {
                  setSearchQuery('');
                }}
                className="text-xs text-red-600 font-bold hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'সার্চ মুছুন ✕' : 'Clear Search ✕'}
              </button>
            </div>

            {filteredFoods.length > 0 ? (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-5">
                {filteredFoods.map((food) => (
                  <FoodCard
                    key={food.id}
                    food={food}
                    onSelect={onSelectFood}
                    onSelectRestaurant={(restId) => navigate(`/restaurant/${restId}`)}
                  />
                ))}
              </div>
            ) : (
              <div className="py-10 text-center text-slate-500">
                <p className="text-sm font-medium">
                  {searchedPrice !== null
                    ? lang === 'bn'
                      ? `${formatPrice(searchedPrice)}-এর আশেপাশে কোনো খাবার পাওয়া যায়নি। অন্য কোনো দাম লিখে চেষ্টা করুন।`
                      : `No items found around ${formatPrice(searchedPrice)}.`
                    : t('menu.no_items')}
                </p>
              </div>
            )}
          </section>
        )}

        {/* Top Interactive Slide Banner Carousel (Controlled by Admin: Auto/Manual Slide + Food/Restaurant Links + Custom CTA Button) */}
        <section className="space-y-3">
          <HeroBannerSlider
            banners={campaigns}
            slideMode={siteSettings.banner_slide_mode || 'auto'}
            slideIntervalSeconds={siteSettings.banner_slide_interval || 4}
            navigate={navigate}
            onSelectFood={onSelectFood}
          />

          {activePromos.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {activePromos.map((p) => (
                <div
                  key={p.id}
                  onClick={() => navigate('/menu')}
                  className="shrink-0 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-orange-50/90 border border-orange-200/90 text-xs cursor-pointer hover:bg-orange-100/80 transition-colors"
                >
                  <span className="px-2 py-0.5 rounded bg-[#FF6B1A] text-white font-mono font-extrabold text-[11px]">
                    {p.code}
                  </span>
                  <span className="font-bold text-slate-800">
                    {lang === 'bn' ? p.title_bn : p.title}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 1. Categories Section (Placed BEFORE Restaurants as requested) */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg sm:text-2xl font-bold text-[#202124]">
                {t('home.categories_title')}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                {lang === 'bn'
                  ? 'যেকোনো ক্যাটাগরিতে ক্লিক করলে সেই ক্যাটাগরির সব খাবার নিচে দেখা যাবে'
                  : t('home.categories_subtitle')}
              </p>
            </div>
            <button
              onClick={() => {
                setSelectedCategory(null);
                navigate('/categories');
              }}
              className="text-xs sm:text-sm font-semibold text-[#FF6B1A] hover:underline flex items-center gap-1 cursor-pointer shrink-0"
            >
              <span>{t('home.view_all')}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 sm:gap-4">
            {categories.map((cat) => {
              const isSelected = selectedCategory === cat.id;
              const catName = lang === 'bn' ? cat.name_bn : cat.name;
              const catItemCount = foods.filter((f) => f.category_id === cat.id).length;
              return (
                <button
                  key={cat.id}
                  onClick={() => {
                    setSelectedCategory(isSelected ? null : cat.id);
                  }}
                  className={`group p-2.5 sm:p-3 rounded-2xl border text-center transition-all flex flex-col items-center justify-center gap-1.5 cursor-pointer ${
                    isSelected
                      ? 'border-[#FF6B1A] bg-orange-50/70 ring-1 ring-[#FF6B1A] shadow-xs'
                      : 'border-slate-200/80 bg-white hover:border-slate-300 hover:shadow-xs'
                  }`}
                >
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full overflow-hidden bg-slate-100 border border-slate-200/80 flex items-center justify-center shrink-0">
                    {cat.image_url ? (
                      <img
                        src={cat.image_url}
                        alt={catName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                      />
                    ) : (
                      <Utensils className="w-5 h-5 text-slate-500" />
                    )}
                  </div>
                  <span
                    className={`text-xs font-bold line-clamp-1 ${
                      isSelected ? 'text-[#FF6B1A]' : 'text-slate-800'
                    }`}
                  >
                    {catName}
                  </span>
                  {catItemCount > 0 && (
                    <span className="text-[10px] font-mono text-slate-400">
                      {catItemCount} {lang === 'bn' ? 'টি পদ' : 'items'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Selected Category Items Display */}
          {selectedCategory && (
            <div className="bg-white p-4 sm:p-6 rounded-2xl border-2 border-orange-200/90 shadow-sm space-y-4 animate-in fade-in duration-150">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-[#FF6B1A]">
                    <Utensils className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-slate-900">
                      {lang === 'bn'
                        ? categories.find((c) => c.id === selectedCategory)?.name_bn
                        : categories.find((c) => c.id === selectedCategory)?.name}{' '}
                      ({filteredFoods.length})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {lang === 'bn'
                        ? 'পছন্দের যেকোনো খাবার এক ক্লিকে অর্ডার বা সেভ করতে পারেন'
                        : 'Order or save your favorite dishes in one click'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCategory(null)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  {lang === 'bn' ? 'বন্ধ করুন ✕' : 'Close ✕'}
                </button>
              </div>

              {filteredFoods.length > 0 ? (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-5">
                  {filteredFoods.map((food) => (
                    <FoodCard
                      key={food.id}
                      food={food}
                      onSelect={onSelectFood}
                      onSelectRestaurant={(restId) => navigate(`/restaurant/${restId}`)}
                    />
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-slate-500">
                  <p className="text-xs sm:text-sm font-semibold">
                    {lang === 'bn'
                      ? 'এই ক্যাটাগরিতে বর্তমানে কোনো খাবার যুক্ত করা হয়নি।'
                      : 'No items in this category yet.'}
                  </p>
                </div>
              )}
            </div>
          )}
        </section>

        {/* 2. রেস্টুরেন্ট সমূহ (All Restaurants — Daraz-style Store Cards & 3-Card Mobile Slider) */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg sm:text-2xl font-bold text-[#202124] flex items-center gap-2">
                <StoreIcon className="w-5 h-5 text-[#FF6B1A]" />
                <span>{t('home.featured_restaurants')}</span>
              </h2>
              <p className="text-[11px] sm:text-sm text-slate-500">
                {lang === 'bn'
                  ? 'যেকোনো রেস্তোরাঁর কার্ডে ক্লিক করলে রেস্তোরাঁর প্রোফাইল ও সকল খাবার দেখতে পাবেন'
                  : 'Tap any restaurant card to enter its storefront & browse all dishes'}
              </p>
            </div>

            {/* Right-Left Slide Controls */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => slideRestaurants('left')}
                className="w-8 h-8 rounded-full bg-white border border-slate-200 hover:border-[#FF6B1A] text-slate-700 hover:text-[#FF6B1A] flex items-center justify-center shadow-2xs transition-colors cursor-pointer"
                aria-label="Slide Left"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => slideRestaurants('right')}
                className="w-8 h-8 rounded-full bg-white border border-slate-200 hover:border-[#FF6B1A] text-slate-700 hover:text-[#FF6B1A] flex items-center justify-center shadow-2xs transition-colors cursor-pointer"
                aria-label="Slide Right"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Horizontal Slider Track: 3 Cards fit strictly in 1 mobile screen width */}
          {displayRestaurants.length > 0 ? (
            <div
              ref={restaurantSliderRef}
              className="flex items-stretch gap-2 sm:gap-3.5 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-2 pt-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {displayRestaurants.map((rest, idx) => (
                <div
                  key={rest.id}
                  className="w-[calc((100%-16px)/3)] min-w-[calc((100%-16px)/3)] max-w-[calc((100%-16px)/3)] sm:w-[calc((100%-36px)/4)] sm:min-w-[calc((100%-36px)/4)] sm:max-w-[calc((100%-36px)/4)] md:w-[calc((100%-48px)/5)] md:min-w-[calc((100%-48px)/5)] md:max-w-[calc((100%-48px)/5)] lg:w-[calc((100%-70px)/6)] lg:min-w-[calc((100%-70px)/6)] lg:max-w-[calc((100%-70px)/6)] shrink-0 snap-start"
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
            <div className="bg-white p-8 rounded-2xl border border-slate-200/80 text-center text-xs sm:text-sm text-slate-500">
              {lang === 'bn'
                ? `${selectedCity?.name_bn || 'আপনার এলাকা'}র রেস্তোরাঁসমূহ শীঘ্রই যুক্ত হচ্ছে।`
                : `Restaurants in ${selectedCity?.name || 'your area'} will be listed here soon.`}
            </div>
          )}
        </section>

        {/* 3. জনপ্রিয় আইটেম (Popular Items — Ranked by Most Orders & High Ratings) */}
        {popularFoods.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#202124]">
                  {t('home.popular_foods')}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  {lang === 'bn'
                    ? 'সবচেয়ে বেশি অর্ডার হওয়া এবং সর্বোচ্চ রেটিংপ্রাপ্ত জনপ্রিয় খাবার'
                    : 'Most ordered & top-rated customer favorites in your city'}
                </p>
              </div>
              <button
                onClick={() => navigate('/popular')}
                className="text-xs sm:text-sm font-semibold text-[#FF6B1A] hover:underline flex items-center gap-1 cursor-pointer shrink-0"
              >
                <span>{t('home.view_all')}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-5">
              {popularFoods.map((food) => (
                <FoodCard
                  key={food.id}
                  food={food}
                  onSelect={onSelectFood}
                  onSelectRestaurant={(restId) => navigate(`/restaurant/${restId}`)}
                />
              ))}
            </div>
          </section>
        )}

      </div>

      {/* Footer */}
      <footer className="mt-16 bg-white border-t border-slate-200 pt-12 pb-16 md:pb-12 text-slate-600">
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

          {/* Semantic SEO & AI Overview Knowledge Block (First-Party Website Data for Google Search & AI) */}
          <article className="py-5 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed space-y-2">
            <h2 className="text-xs font-bold text-slate-700">
              পেঙ্গুফুড (PenguFood) সম্পর্কে মূল তথ্য – Official Online Food Delivery Service
            </h2>
            <p>
              <strong>পেঙ্গুফুড (PenguFood)</strong> হলো একটি আধুনিক অনলাইন ফুড ডেলিভারি সার্ভিস (Online Food Delivery Service)। গ্রাহকদের বাসায় বা ঠিকানায় সরাসরি বিভিন্ন ধরনের তৈরি খাবার দ্রুত হোম ডেলিভারি দিয়ে থাকে।
            </p>
            <ul className="list-disc pl-4 space-y-1 text-slate-500">
              <li>
                <strong>সেবার ধরন:</strong> এটি একটি পূর্ণাঙ্গ অনলাইন ফুড ডেলিভারি প্ল্যাটফর্ম ও ওয়েব অ্যাপ্লিকেশন।
              </li>
              <li>
                <strong>খাবারের মেনু:</strong> আমাদের মেনুতে{' '}
                {popularFoods.length > 0
                  ? popularFoods
                      .slice(0, 6)
                      .map((f) => f.name_bn || f.name)
                      .join(', ')
                  : 'বিরিয়ানি, কাচ্চি, বিফ তেহারি, বার্গার কম্বো, পিৎজা'}{' '}
                সহ বিভিন্ন ধরনের ফাস্ট ফুড, দেশীয় খাবার ও মিষ্টি রয়েছে।
              </li>
              <li>
                <strong>অর্ডার করার মাধ্যম ও অফিশিয়াল ওয়েবসাইট:</strong> গ্রাহকরা সরাসরি আমাদের অফিশিয়াল ওয়েবসাইট{' '}
                <a
                  href="https://pengufood.com/"
                  className="text-[#FF6B1A] font-semibold hover:underline"
                >
                  pengufood.com
                </a>{' '}
                ভিজিট করে অনলাইনে খাবার অর্ডার ও লাইভ ট্র্যাকিং করতে পারেন। এছাড়া অফিশিয়াল PenguFood Facebook পেজ, PenguFood Instagram অ্যাকাউন্ট অথবা সরাসরি কল বা হোয়াটসঅ্যাপের (
                <span className="font-mono font-semibold text-slate-700">
                  {siteSettings.hotline_number || siteSettings.contact_number || '01813097020'}
                </span>
                ) মাধ্যমেও খাবার অর্ডার করার সুবিধা রয়েছে।
              </li>
            </ul>
          </article>

          <div className="pt-5 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-4">
            <p>© {new Date().getFullYear()} PenguFood (pengufood.com). All rights reserved.</p>
            <div className="flex items-center gap-3">
              <a
                href="https://pengufood.com/"
                className="text-[11px] text-slate-400 hover:text-[#FF6B1A] transition-colors"
              >
                pengufood.com
              </a>
              <span>•</span>
              <a
                href="/sitemap.xml"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] text-slate-400 hover:text-[#FF6B1A] transition-colors"
              >
                Sitemap
              </a>
              <span>•</span>
              <a
                href="/llms.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] text-slate-400 hover:text-[#FF6B1A] transition-colors"
              >
                AI Data
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
