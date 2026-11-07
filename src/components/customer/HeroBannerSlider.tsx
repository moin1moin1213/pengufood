import { ArrowRight, ChevronLeft, ChevronRight, Store as StoreIcon, Utensils } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { Store } from '../../services/store';
import { CampaignBanner, Food } from '../../types';

interface HeroBannerSliderProps {
  banners: CampaignBanner[];
  slideMode?: 'auto' | 'manual';
  slideIntervalSeconds?: number;
  navigate: (route: string) => void;
  onSelectFood?: (food: Food) => void;
}

const DEFAULT_FALLBACK_BANNERS: CampaignBanner[] = [
  {
    id: 'default-hero-1',
    title: 'Hot & Fresh Food Delivered Fast',
    title_bn: 'পছন্দের সেরা খাবার এখন গরম গরম ডেলিভারি!',
    subtitle: 'Order Biriyani, Burgers, Pizza & Traditional meals with Cash on Delivery',
    subtitle_bn: 'কাচ্চি বিরিয়ানি, বার্গার, পিৎজা ও ফাস্টফুড ঘরে বসেই অর্ডার করুন ক্যাশ অন ডেলিভারিতে',
    promo_code: 'SPECIAL OFFER',
    image_url:
      'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=1200&auto=format&fit=crop&q=80',
    is_active: true,
    link_type: 'menu',
    show_button: true,
    button_text: 'Explore Menu',
    button_text_bn: 'খাবার অর্ডার করুন',
    button_color: '#FF6B1A',
    created_at: new Date().toISOString(),
  },
];

export const HeroBannerSlider: React.FC<HeroBannerSliderProps> = ({
  banners,
  slideMode = 'auto',
  slideIntervalSeconds = 4,
  navigate,
  onSelectFood,
}) => {
  const { lang, formatPrice } = useLanguage();
  const slides = banners.length > 0 ? banners : DEFAULT_FALLBACK_BANNERS;
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const safeIndex = currentIndex >= slides.length ? 0 : currentIndex;

  useEffect(() => {
    if (slideMode !== 'auto' || slides.length <= 1 || isPaused) return;
    const ms = Math.max(2, slideIntervalSeconds || 4) * 1000;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % slides.length);
    }, ms);
    return () => clearInterval(timer);
  }, [slideMode, slideIntervalSeconds, slides.length, isPaused]);

  const goPrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const goNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentIndex((prev) => (prev + 1) % slides.length);
  };

  const handleBannerAction = (banner: CampaignBanner) => {
    const linkType = banner.link_type || 'menu';
    if (linkType === 'food' && banner.target_food_id) {
      const food = Store.getFoodById(banner.target_food_id);
      if (food && onSelectFood) {
        onSelectFood(food);
        return;
      }
      navigate(`/food/${banner.target_food_id}`);
      return;
    }
    if (linkType === 'restaurant' && banner.target_restaurant_id) {
      navigate(`/restaurant/${banner.target_restaurant_id}`);
      return;
    }
    if (linkType === 'custom' && banner.target_url) {
      if (banner.target_url.startsWith('http')) {
        window.open(banner.target_url, '_blank', 'noopener,noreferrer');
      } else {
        navigate(banner.target_url);
      }
      return;
    }
    navigate('/menu');
  };

  const currentBanner = slides[safeIndex];
  const linkedFood =
    currentBanner.link_type === 'food' && currentBanner.target_food_id
      ? Store.getFoodById(currentBanner.target_food_id)
      : undefined;
  const linkedRest =
    currentBanner.link_type === 'restaurant' && currentBanner.target_restaurant_id
      ? Store.getRestaurantById(currentBanner.target_restaurant_id)
      : undefined;

  const headline =
    lang === 'bn'
      ? currentBanner.title_bn || currentBanner.title
      : currentBanner.title || currentBanner.title_bn;
  const subheadline =
    lang === 'bn'
      ? currentBanner.subtitle_bn || currentBanner.subtitle
      : currentBanner.subtitle || currentBanner.subtitle_bn;
  const btnLabel =
    lang === 'bn'
      ? currentBanner.button_text_bn || currentBanner.button_text || 'অর্ডার করুন'
      : currentBanner.button_text || currentBanner.button_text_bn || 'Order Now';
  const btnBg = currentBanner.button_color || '#FF6B1A';
  const showBtn = currentBanner.show_button !== false;

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={() => setIsPaused(true)}
      onTouchEnd={() => setIsPaused(false)}
      className="relative rounded-2xl sm:rounded-3xl overflow-hidden bg-[#18191C] text-white h-48 sm:h-64 md:h-72 shadow-md border border-slate-800/80 select-none group"
    >
      {/* Slide Background Image */}
      <img
        key={currentBanner.id + '-' + currentBanner.image_url}
        src={currentBanner.image_url}
        alt={headline}
        referrerPolicy="no-referrer"
        onClick={() => handleBannerAction(currentBanner)}
        className="absolute inset-0 w-full h-full object-cover opacity-65 group-hover:scale-105 transition-transform duration-700 ease-out cursor-pointer"
      />

      {/* Rich Gradient Overlay for Text Readability */}
      <div
        onClick={() => handleBannerAction(currentBanner)}
        className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/60 to-black/20 cursor-pointer"
      />

      {/* Content Container */}
      <div
        onClick={() => handleBannerAction(currentBanner)}
        className="relative z-10 h-full px-5 py-4 sm:px-8 sm:py-7 flex flex-col justify-between max-w-xl cursor-pointer"
      >
        <div className="space-y-1.5 sm:space-y-2.5">
          {/* Top Badges Row: Promo Code & Linked Item/Restaurant Chip */}
          <div className="flex flex-wrap items-center gap-2">
            {currentBanner.promo_code && (
              <span
                style={{ backgroundColor: btnBg }}
                className="inline-block px-2.5 py-0.5 rounded-full text-white text-[10px] sm:text-xs font-extrabold uppercase tracking-wider shadow-xs"
              >
                {currentBanner.promo_code}
              </span>
            )}

            {linkedFood && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-white text-[10px] sm:text-xs font-bold">
                <Utensils className="w-3 h-3 text-amber-400" />
                <span className="truncate max-w-[150px]">
                  {lang === 'bn' ? linkedFood.name_bn : linkedFood.name}
                </span>
                <span className="text-amber-300 font-extrabold">
                  • {formatPrice(linkedFood.price)}
                </span>
              </span>
            )}

            {linkedRest && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-white text-[10px] sm:text-xs font-bold">
                <StoreIcon className="w-3 h-3 text-amber-400" />
                <span className="truncate max-w-[170px]">
                  {lang === 'bn' ? linkedRest.name_bn : linkedRest.name}
                </span>
              </span>
            )}
          </div>

          {/* Banner Title */}
          <h2 className="text-lg sm:text-2xl md:text-3xl font-black leading-tight line-clamp-2 drop-shadow-xs">
            {headline}
          </h2>

          {/* Banner Subtitle */}
          {subheadline && (
            <p className="text-xs sm:text-sm text-slate-200 line-clamp-2 leading-relaxed max-w-md">
              {subheadline}
            </p>
          )}
        </div>

        {/* Clickable CTA Button */}
        {showBtn && (
          <div className="pt-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleBannerAction(currentBanner);
              }}
              style={{ backgroundColor: btnBg }}
              className="inline-flex items-center gap-2 px-4 py-2 sm:px-5 sm:py-2.5 rounded-xl text-white text-xs sm:text-sm font-extrabold shadow-md hover:brightness-110 active:scale-95 transition-all cursor-pointer"
            >
              <span>{btnLabel}</span>
              <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Left / Right Manual Navigation Arrows (Shown when > 1 slide) */}
      {slides.length > 1 && (
        <>
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous Banner"
            className="absolute left-2.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/45 hover:bg-black/70 text-white border border-white/20 backdrop-blur-xs flex items-center justify-center transition-all cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next Banner"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/45 hover:bg-black/70 text-white border border-white/20 backdrop-blur-xs flex items-center justify-center transition-all cursor-pointer"
          >
            <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          {/* Bottom Slide Indicator Dots */}
          <div className="absolute bottom-3 right-4 z-20 flex items-center gap-1.5">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCurrentIndex(idx);
                }}
                aria-label={`Slide ${idx + 1}`}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === safeIndex ? 'w-6 bg-[#FF6B1A]' : 'w-2 bg-white/50 hover:bg-white/80'
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};
