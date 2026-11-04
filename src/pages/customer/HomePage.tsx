import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Lock,
  MessageCircle,
  Phone,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Store as StoreIcon,
  Truck,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { OpenGraphGeneratorModal } from '../../components/common/OpenGraphGeneratorModal';
import { FoodCard } from '../../components/customer/FoodCard';
import {
  getDefaultCardDesign,
  RestaurantSliderCard,
} from '../../components/customer/RestaurantSliderCard';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import { Food, Restaurant } from '../../types';

interface HomePageProps {
  navigate: (route: string) => void;
  onSelectFood: (food: Food) => void;
}

export const HomePage: React.FC<HomePageProps> = ({ navigate, onSelectFood }) => {
  const { lang, t, formatPrice } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [showOgModal, setShowOgModal] = useState(false);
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
  const restaurants = Store.getRestaurants().filter((r) => r.is_active);
  const foods = Store.getFoods().filter((f) => f.is_available);
  const campaigns = Store.getCampaigns().filter((c) => c.is_active);
  const activePromos = Store.getPromotions().filter((p) => p.is_active);

  // Fallback showcase cards when 0 restaurants exist so the 3-card mobile slider is always visible & testable
  const displayRestaurants: Restaurant[] = useMemo(() => {
    if (restaurants.length > 0) return restaurants;
    return [
      {
        id: 'preview-card-1',
        name: 'Kacchi Dine Mathbaria',
        name_bn: 'কাচ্চি ডাইন মঠবাড়িয়া',
        image_url: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=500&auto=format&fit=crop&q=80',
        rating: 4.9,
        review_count: 42,
        delivery_time: '২০-৩০ মিনিট',
        min_order: 100,
        address: 'Sadar Road, Mathbaria',
        address_bn: 'সদর রোড, মঠবাড়িয়া',
        is_active: true,
        tags: ['Biryani'],
        card_design: {
          ...getDefaultCardDesign(0),
          layoutStyle: 'split',
          badgeText: '🔥 সেরা কাচ্চি',
        },
        created_at: '',
      },
      {
        id: 'preview-card-2',
        name: 'Burger Lab & Cafe',
        name_bn: 'বার্গার ল্যাব ও ক্যাফে',
        image_url: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500&auto=format&fit=crop&q=80',
        rating: 4.8,
        review_count: 35,
        delivery_time: '২৫-৩৫ মিনিট',
        min_order: 100,
        address: 'Bandar Bazar, Mathbaria',
        address_bn: 'বন্দর বাজার, মঠবাড়িয়া',
        is_active: true,
        tags: ['Fast Food'],
        card_design: {
          ...getDefaultCardDesign(1),
          layoutStyle: 'overlay',
          badgeText: '⚡ ফাস্টফুড',
        },
        created_at: '',
      },
      {
        id: 'preview-card-3',
        name: 'Mathbaria Mishti Ghar',
        name_bn: 'মঠবাড়িয়া মিষ্টি ঘর',
        image_url: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?w=500&auto=format&fit=crop&q=80',
        rating: 4.9,
        review_count: 58,
        delivery_time: '১৫-২৫ মিনিট',
        min_order: 100,
        address: 'Hospital Road, Mathbaria',
        address_bn: 'হাসপাতাল রোড, মঠবাড়িয়া',
        is_active: true,
        tags: ['Sweets'],
        card_design: {
          ...getDefaultCardDesign(2),
          layoutStyle: 'circle',
          badgeText: '🍧 স্পেশাল দই',
        },
        created_at: '',
      },
      {
        id: 'preview-card-4',
        name: 'Spice & Grill House',
        name_bn: 'স্পাইস অ্যান্ড গ্রিল হাউস',
        image_url: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=500&auto=format&fit=crop&q=80',
        rating: 4.7,
        review_count: 27,
        delivery_time: '২৫-৩৫ মিনিট',
        min_order: 120,
        address: 'Municipality Road, Mathbaria',
        address_bn: 'পৌরসভা রোড, মঠবাড়িয়া',
        is_active: true,
        tags: ['Grill'],
        card_design: {
          ...getDefaultCardDesign(3),
          layoutStyle: 'compact',
          badgeText: '🌶️ গ্রিল কাবাব',
        },
        created_at: '',
      },
    ];
  }, [restaurants]);

  const slideRestaurants = (direction: 'left' | 'right') => {
    const el = restaurantSliderRef.current;
    if (!el) return;
    const scrollAmount = el.clientWidth * 0.85;
    el.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth',
    });
  };

  const featuredFood = useMemo(() => foods.find((f) => f.is_popular) || foods[0] || null, [foods]);

  const filteredFoods = useMemo(() => {
    return foods.filter((food) => {
      const name = (lang === 'bn' ? food.name_bn : food.name).toLowerCase();
      const desc = (lang === 'bn' ? food.description_bn : food.description).toLowerCase();
      const q = searchQuery.toLowerCase();
      const matchesSearch = !q || name.includes(q) || desc.includes(q);
      const matchesCategory = !selectedCategory || food.category_id === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [foods, searchQuery, selectedCategory, lang]);

  const popularFoods = useMemo(() => foods.filter((f) => f.is_popular).slice(0, 4), [foods]);
  const recommendedFoods = useMemo(() => foods.slice(0, 6), [foods]);

  return (
    <div className="min-h-screen bg-slate-50/60 pb-20 md:pb-12">
      {/* Hero Intro Section (Headline banner with phone number removed as requested) */}
      <section className="relative bg-gradient-to-b from-orange-50/80 via-white to-white pt-6 pb-5 sm:pt-8 sm:pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-orange-100/90 to-amber-100/90 border border-orange-200 text-[#FF6B1A] text-xs font-bold shadow-2xs">
                <Sparkles className="w-3.5 h-3.5 text-[#FF6B1A]" />
                <span className="tracking-wide">Family time, Food time</span>
                <span className="text-orange-300">•</span>
                <span className="text-slate-700 font-medium">
                  {lang === 'bn' ? 'মঠবাড়িয়া, পিরোজপুর' : 'Mathbaria, Pirojpur'}
                </span>
              </div>

              <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black text-[#202124] tracking-tight leading-[1.15]">
                <span className="block text-[#FF6B1A]">Family time, Food time</span>
                <span className="block text-xl sm:text-3xl lg:text-4xl text-slate-800 font-extrabold mt-1">
                  {lang === 'bn' ? (
                    <>
                      পছন্দের খাবার এখন মঠবাড়িয়ায়{' '}
                      <span className="text-orange-600">গরম গরম ডেলিভারি</span>
                    </>
                  ) : (
                    <>
                      Your Favorite Food in Mathbaria,{' '}
                      <span className="text-orange-600">Fresh & Fast</span>
                    </>
                  )}
                </span>
              </h1>

              <p className="text-slate-600 text-xs sm:text-base leading-relaxed max-w-xl">
                {lang === 'bn'
                  ? 'কাচ্চি বিরিয়ানি, তেহারি, চিকেন চাপ, নরম রসগোল্লা ও ক্রিস্পি বার্গার—শহরের সেরা রেস্তোরাঁ থেকে সরাসরি আপনার দরজায়।'
                  : 'Mutton Kacchi, Tehari, Chicken Chaap, traditional sweets, and crispy burgers delivered safely to your doorstep with Cash on Delivery.'}
              </p>

              {/* Value Props Row (Without phone number clutter) */}
              <div className="flex flex-wrap items-center gap-4 sm:gap-6 pt-1 text-xs text-slate-600 font-medium">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <Truck className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </div>
                  <span>{lang === 'bn' ? '২০–৩৫ মিনিটে ডেলিভারি' : '20-35 mins delivery'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-orange-50 text-[#FF6B1A] flex items-center justify-center">
                    <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  </div>
                  <span>{lang === 'bn' ? 'ক্যাশ অন ডেলিভারি (COD)' : 'Cash on Delivery (COD)'}</span>
                </div>
              </div>
            </div>

            {/* Right Hero Featured Card (Desktop) */}
            {featuredFood && (
              <div className="hidden lg:flex lg:col-span-5 justify-center">
                <div className="relative w-full max-w-md">
                  <div className="relative rounded-2xl bg-white p-5 shadow-xl border border-slate-100/80 overflow-hidden">
                    <div className="absolute -top-12 -right-12 w-40 h-40 bg-orange-100 rounded-full blur-2xl opacity-70" />
                    <div className="flex items-center gap-4 mb-3">
                      <img
                        src="/assets/aistudio/file_00000000f0dc82089e50a4110908cc57_dfba1997.png"
                        alt="Pengu Mascot"
                        className="w-12 h-12 object-contain drop-shadow-md"
                      />
                      <div>
                        <span className="text-xs uppercase tracking-wider font-bold text-[#FF6B1A]">
                          {lang === 'bn' ? 'পেঙ্গুফুড স্পেশাল' : 'PenguFood Special'}
                        </span>
                        <h3 className="text-base font-bold text-slate-900 leading-tight">
                          {lang === 'bn' ? featuredFood.name_bn : featuredFood.name}
                        </h3>
                      </div>
                    </div>

                    <div className="rounded-xl overflow-hidden h-36 bg-slate-100 relative mb-3">
                      <img
                        src={featuredFood.image_url}
                        alt={featuredFood.name}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute bottom-2 left-2 bg-slate-900/80 text-white text-xs px-2.5 py-1 rounded backdrop-blur-xs font-semibold font-mono">
                        {formatPrice(featuredFood.price)}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectFood(featuredFood)}
                      className="w-full py-2 rounded-xl bg-[#202124] hover:bg-slate-800 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                    >
                      <span>{t('food.details')}</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Sticky Search Section: Scrolls up and locks right below the sticky Navbar (top-16 = 64px) */}
      <div className="sticky top-16 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 py-2.5 sm:py-3 shadow-xs transition-all">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="relative max-w-2xl mx-auto lg:mx-0">
            <div className="relative flex items-center">
              <Search className="absolute left-3.5 w-4 h-4 sm:w-5 sm:h-5 text-[#FF6B1A] pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('home.search_placeholder')}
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
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 mt-6">
        {/* If searching or filtering, show search results right below the sticky search bar */}
        {(searchQuery || selectedCategory) && (
          <section className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-2xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {lang === 'bn' ? 'অনুসন্ধানের ফলাফল' : 'Filtered Results'} ({filteredFoods.length})
              </h3>
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory(null);
                }}
                className="text-xs text-red-600 font-semibold hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'ফিল্টার মুছুন' : 'Reset Filters'}
              </button>
            </div>

            {filteredFoods.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredFoods.map((food) => (
                  <FoodCard
                    key={food.id}
                    food={food}
                    onSelect={onSelectFood}
                    onSelectRestaurant={(restId) => navigate(`/menu?restaurant=${restId}`)}
                  />
                ))}
              </div>
            ) : (
              <div className="py-10 text-center text-slate-500">
                <p className="text-sm font-medium">{t('menu.no_items')}</p>
              </div>
            )}
          </section>
        )}

        {/* Active Campaign Banners & Promo Codes from Admin */}
        {campaigns.length > 0 && (
          <section className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {campaigns.slice(0, 2).map((camp) => (
                <div
                  key={camp.id}
                  onClick={() => navigate('/menu')}
                  className="relative rounded-2xl overflow-hidden bg-[#202124] text-white h-40 sm:h-44 cursor-pointer group shadow-md border border-slate-800"
                >
                  <img
                    src={camp.image_url}
                    alt={camp.title}
                    className="absolute inset-0 w-full h-full object-cover opacity-55 group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-transparent" />
                  <div className="relative z-10 h-full p-5 flex flex-col justify-between max-w-xs">
                    <div>
                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FF6B1A] text-white text-[10px] font-extrabold uppercase tracking-wider mb-1.5">
                        {camp.promo_code
                          ? `CODE: ${camp.promo_code}`
                          : lang === 'bn'
                          ? 'স্পেশাল অফার'
                          : 'Special Offer'}
                      </span>
                      <h3 className="text-base sm:text-xl font-black leading-tight line-clamp-2">
                        {lang === 'bn' ? camp.title_bn : camp.title}
                      </h3>
                      <p className="text-xs text-slate-200 mt-1 line-clamp-1">
                        {lang === 'bn' ? camp.subtitle_bn : camp.subtitle}
                      </p>
                    </div>
                    <div>
                      <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#FF6B1A] group-hover:bg-[#E85B0D] text-white text-xs font-bold shadow-sm transition-colors">
                        <span>{lang === 'bn' ? 'অর্ডার করুন' : 'Order Now'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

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
        )}

        {/* Featured Restaurants Horizontal Right-Left Slider (3 Cards per Screen on Mobile) */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-lg sm:text-2xl font-bold text-[#202124]">
                {t('home.featured_restaurants')}
              </h2>
              <p className="text-[11px] sm:text-sm text-slate-500">
                {lang === 'bn'
                  ? 'ডানে-বামে স্লাইড করে আপনার পছন্দের রেস্তোরাঁ বেছে নিন'
                  : 'Slide right or left to explore restaurants'}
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

          {/* Horizontal Slider Track: 3 Cards fit strictly in 1 mobile screen width (calc((100% - 16px) / 3) with gap-2 = 8px * 2 = 16px) */}
          <div
            ref={restaurantSliderRef}
            className="flex items-stretch gap-2 sm:gap-3.5 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-2 pt-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {displayRestaurants.map((rest, idx) => (
              <div
                key={rest.id}
                className="w-[calc((100%-16px)/3)] min-w-[calc((100%-16px)/3)] max-w-[calc((100%-16px)/3)] sm:w-[calc((100%-28px)/3)] sm:min-w-[calc((100%-28px)/3)] sm:max-w-[calc((100%-28px)/3)] lg:w-[calc((100%-42px)/4)] lg:min-w-[calc((100%-42px)/4)] lg:max-w-[calc((100%-42px)/4)] shrink-0 snap-start"
              >
                <RestaurantSliderCard
                  restaurant={rest}
                  index={idx}
                  lang={lang}
                  onClick={() =>
                    rest.id.startsWith('preview-card-')
                      ? navigate('/menu')
                      : navigate(`/menu?restaurant=${rest.id}`)
                  }
                />
              </div>
            ))}
          </div>
        </section>

        {/* Categories Section */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg sm:text-2xl font-bold text-[#202124]">
                {t('home.categories_title')}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                {t('home.categories_subtitle')}
              </p>
            </div>
            <button
              onClick={() => {
                setSelectedCategory(null);
                navigate('/menu');
              }}
              className="text-xs sm:text-sm font-semibold text-[#FF6B1A] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>{t('home.view_all')}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 sm:gap-4">
            {categories.map((cat) => {
              const isSelected = selectedCategory === cat.id;
              const catName = lang === 'bn' ? cat.name_bn : cat.name;
              return (
                <button
                  key={cat.id}
                  onClick={() => {
                    setSelectedCategory(isSelected ? null : cat.id);
                  }}
                  className={`p-3 sm:p-4 rounded-xl border text-center transition-all flex flex-col items-center justify-center gap-1.5 cursor-pointer ${
                    isSelected
                      ? 'border-[#FF6B1A] bg-orange-50/70 shadow-xs'
                      : 'border-slate-200/90 bg-white hover:border-slate-300 hover:shadow-xs'
                  }`}
                >
                  <span className="text-2xl sm:text-3xl select-none">{cat.icon}</span>
                  <span
                    className={`text-xs font-bold line-clamp-1 ${
                      isSelected ? 'text-[#FF6B1A]' : 'text-slate-800'
                    }`}
                  >
                    {catName}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Popular Foods (Only shown when popular foods exist) */}
        {popularFoods.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#202124]">
                  {t('home.popular_foods')}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  {lang === 'bn'
                    ? 'মঠবাড়িয়ার গ্রাহকদের সর্বাধিক পছন্দের অর্ডার'
                    : 'Customer favorites across Mathbaria'}
                </p>
              </div>
              <button
                onClick={() => navigate('/menu')}
                className="text-xs sm:text-sm font-semibold text-[#FF6B1A] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>{t('home.view_all')}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {popularFoods.map((food) => (
                <FoodCard
                  key={food.id}
                  food={food}
                  onSelect={onSelectFood}
                  onSelectRestaurant={(restId) => navigate(`/menu?restaurant=${restId}`)}
                />
              ))}
            </div>
          </section>
        )}

        {/* Recommended Foods (Only shown when items exist) */}
        {recommendedFoods.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#202124]">
                  {t('home.recommended_foods')}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  {lang === 'bn'
                    ? 'তাজা উপকরণে তৈরি মজাদার সব খাবার'
                    : 'Carefully selected dishes made fresh daily'}
                </p>
              </div>
              <button
                onClick={() => navigate('/menu')}
                className="text-xs sm:text-sm font-semibold text-[#FF6B1A] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>{t('home.view_all')}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {recommendedFoods.map((food) => (
                <FoodCard
                  key={food.id}
                  food={food}
                  onSelect={onSelectFood}
                  onSelectRestaurant={(restId) => navigate(`/menu?restaurant=${restId}`)}
                />
              ))}
            </div>
          </section>
        )}

        {/* Mathbaria Delivery Trust Banner */}
        <section className="bg-gradient-to-r from-[#202124] to-slate-800 text-white rounded-2xl p-6 sm:p-10 shadow-lg relative overflow-hidden">
          <div className="relative z-10 max-w-2xl space-y-4">
            <span className="text-xs uppercase font-bold text-[#FF6B1A] tracking-wider">
              {lang === 'bn'
                ? 'মঠবাড়িয়া শহরজুড়ে নির্ভরযোগ্য ডেলিভারি'
                : 'Mathbaria Citywide Delivery'}
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {lang === 'bn'
                ? 'আপনার এলাকায় খাবার পৌঁছাবে দ্রুত ও নিরাপদে'
                : 'Fast, hot & affordable delivery to your doorstep'}
            </h2>
            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
              {lang === 'bn'
                ? 'মঠবাড়িয়া সদর, বন্দর বাজার, হাসপাতাল রোড, মিরুখালী, টিকিকাটা এবং তুষখালী সর্বত্র পেঙ্গুফুডের ডেলিভারি টিম সচল।'
                : 'Covering Mathbaria Sadar, Bandar Bazar, Hospital Road, Mirukhali, Tikikata, and Tuskhali with verified distance delivery rates.'}
            </p>
            <div className="pt-2">
              <button
                onClick={() => navigate('/menu')}
                className="px-5 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-bold transition-all shadow-md inline-flex items-center gap-2 cursor-pointer"
              >
                <span>{lang === 'bn' ? 'মেন্যু থেকে অর্ডার করুন' : 'Order From Menu'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Footer */}
      <footer className="mt-16 bg-white border-t border-slate-200 pt-12 pb-16 md:pb-12 text-slate-600">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 mb-8">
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
                  ? 'মঠবাড়িয়া, পিরোজপুরের সর্বপ্রথম পূর্ণাঙ্গ অনলাইন ফুড ডেলিভারি প্লাটফর্ম।'
                  : 'Mathbaria, Pirojpur premier online food delivery service.'}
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
                {lang === 'bn' ? 'ডেলিভারি এলাকা' : 'Service Areas'}
              </h4>
              <ul className="text-xs space-y-1.5 text-slate-500">
                <li>মঠবাড়িয়া সদর বাজার (Sadar Bazar)</li>
                <li>বন্দর রোড ও ফেরিঘাট (Bandar Road)</li>
                <li>হাসপাতাল রোড (Hospital Road)</li>
                <li>মিরুখালী সংযোগ সড়ক (Mirukhali)</li>
                <li>তুষখালী ও সাপলেজা (Tuskhali & Sapleza)</li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold text-[#202124] uppercase tracking-wider mb-3">
                {lang === 'bn' ? 'দ্রুত লিঙ্ক' : 'Quick Links'}
              </h4>
              <ul className="text-xs space-y-1.5 text-slate-500">
                <li>
                  <button onClick={() => navigate('/menu')} className="hover:text-[#FF6B1A]">
                    {t('nav.menu')}
                  </button>
                </li>
                <li>
                  <button onClick={() => navigate('/orders')} className="hover:text-[#FF6B1A]">
                    {t('nav.orders')}
                  </button>
                </li>
                <li>
                  <button
                    onClick={() => setShowOgModal(true)}
                    className="hover:text-[#FF6B1A] flex items-center gap-1.5 cursor-pointer text-slate-600"
                  >
                    <Share2 className="w-3.5 h-3.5 text-[#FF6B1A]" />
                    <span>{lang === 'bn' ? 'সোশ্যাল কার্ড তৈরি করুন' : 'Social Share Card'}</span>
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
                  ? 'ক্যাশ অন ডেলিভারি (Cash on Delivery) - খাবার বুঝে নিয়ে মূল্য পরিশোধ করুন।'
                  : 'Cash on Delivery (COD) - Inspect your food and pay safely.'}
              </p>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 text-xs font-semibold">
                <ShieldCheck className="w-4 h-4" />
                <span>100% Cash on Delivery</span>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-4">
            <p>© {new Date().getFullYear()} PenguFood Mathbaria. All rights reserved.</p>
            <div className="flex items-center gap-2">
              <span>Designed for Mathbaria, Bangladesh</span>
              {/* Discreet Secret Admin Portal Lock Button */}
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="text-slate-300 hover:text-slate-600 transition-colors opacity-20 hover:opacity-100 p-1 cursor-pointer"
                title="Management"
                aria-label="Staff Access"
              >
                <Lock className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* Dynamic Open Graph Generator Modal */}
      <OpenGraphGeneratorModal isOpen={showOgModal} onClose={() => setShowOgModal(false)} />
    </div>
  );
};
