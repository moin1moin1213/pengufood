import { Tag } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { Store } from '../../services/store';
import { CampaignBanner, Food, PromoCode, Restaurant } from '../../types';

interface HeroBannerSliderProps {
  banners: CampaignBanner[];
  promotions?: PromoCode[];
  restaurants?: Restaurant[];
  foods?: Food[];
  slideMode?: 'auto' | 'manual';
  slideIntervalSeconds?: number;
  navigate: (route: string) => void;
  onSelectFood?: (food: Food) => void;
}

const CURATED_FOOD_PHOTOS = [
  'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=900&auto=format&fit=crop&q=80', // Gourmet Burger
  'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=900&auto=format&fit=crop&q=80', // Kacchi Biryani
  'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=900&auto=format&fit=crop&q=80', // Cheesy Pizza
  'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?w=900&auto=format&fit=crop&q=80', // Bangladeshi Platter
];

const DEFAULT_CURATED_BANNERS: CampaignBanner[] = [
  {
    id: 'pengu-banner-1',
    title: 'PenguFood now in Mathbaria!\nOrder your favorite food',
    title_bn: 'পেঙ্গুফুড এখন Mathbaria তে!\nএখানেই order করুন আপনার পছন্দের খাবার',
    subtitle: 'Fast, easy and reliable food delivery',
    subtitle_bn: 'দ্রুত, সহজ ও নির্ভরযোগ্য হোম ডেলিভারি',
    promo_code: '',
    image_url: '/assets/aistudio/file_0000000056f481fa98a55b97eec17c4b_3783b80b.png',
    is_active: true,
    link_type: 'menu',
    show_button: true,
    button_text: 'Order Now ->',
    button_text_bn: 'Order Now ->',
    button_color: '#FF6B1A',
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'pengu-banner-2',
    title: 'Authentic Biryani &\nKacchi Specials',
    title_bn: 'সেরা কাচ্চি ও বিরিয়ানি\nগরম গরম ডেলিভারি',
    subtitle: 'Handpicked top kitchens near you',
    subtitle_bn: 'আপনার শহরের জনপ্রিয় কিচেন থেকে সরাসরি',
    promo_code: 'FAST',
    image_url: CURATED_FOOD_PHOTOS[1],
    is_active: true,
    link_type: 'custom',
    target_url: '/popular',
    show_button: true,
    button_text: 'Order now',
    button_text_bn: 'অর্ডার করুন',
    button_color: '#FF6B1A',
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'pengu-banner-3',
    title: 'Cheesy Pizza &\nFamily Combos',
    title_bn: 'ফ্যামিলি কম্বো ও পিৎজায়\nবিশেষ অফার',
    subtitle: 'Freshly baked from local restaurants',
    subtitle_bn: 'পরিবারের সবার জন্য মজাদার সব আইটেম',
    promo_code: 'PENGU',
    image_url: CURATED_FOOD_PHOTOS[2],
    is_active: true,
    link_type: 'menu',
    show_button: true,
    button_text: 'Order now',
    button_text_bn: 'অর্ডার করুন',
    button_color: '#FF6B1A',
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'pengu-banner-4',
    title: 'Deshi Flavors &\nDaily Specials',
    title_bn: 'ঘরোয়া ও দেশি খাবারের\nপ্রতিদিনের আয়োজন',
    subtitle: 'Track your rider live to your doorstep',
    subtitle_bn: 'অর্ডার করে লাইভ ট্র্যাকিংয়ে দেখুন ডেলিভারি',
    promo_code: '',
    image_url: CURATED_FOOD_PHOTOS[3],
    is_active: true,
    link_type: 'menu',
    show_button: true,
    button_text: 'Explore menu',
    button_text_bn: 'মেনু দেখুন',
    button_color: '#FF6B1A',
    created_at: '2026-01-01T00:00:00.000Z',
  },
];

export const HeroBannerSlider: React.FC<HeroBannerSliderProps> = ({
  banners,
  promotions = [],
  slideMode = 'auto',
  slideIntervalSeconds = 5.5,
  navigate,
  onSelectFood,
}) => {
  const { lang, formatPrice } = useLanguage();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const swipeAxisLockedRef = useRef<'x' | 'y' | null>(null);
  const didSwipeMoveRef = useRef(false);
  const pointerActiveRef = useRef(false);

  const slides: CampaignBanner[] = useMemo(() => {
    const promoSlides: CampaignBanner[] = promotions.map((p, i) => ({
      id: `promo-slide-${p.id}`,
      title: `${p.title}\n${
        p.discount_type === 'percentage'
          ? `Save up to ${p.discount_value}%`
          : `Save ${p.discount_value} Tk`
      }`,
      title_bn: `${p.title_bn || p.title}\n${
        p.discount_type === 'percentage'
          ? `${p.discount_value}% পর্যন্ত ছাড়`
          : `৳${p.discount_value} ছাড়`
      }`,
      subtitle: `Min order ৳${p.min_order} · Code ${p.code}`,
      subtitle_bn: `ন্যূনতম অর্ডার ৳${p.min_order} · কোড ${p.code}`,
      promo_code: p.code,
      image_url: CURATED_FOOD_PHOTOS[(i + 1) % CURATED_FOOD_PHOTOS.length],
      is_active: true,
      link_type: 'menu',
      show_button: true,
      button_text: 'Order now',
      button_text_bn: 'অর্ডার করুন',
      button_color: '#FF6B1A',
      created_at: p.created_at,
    }));

    if (banners.length > 0) {
      if (slideMode === 'manual' && banners.length === 1 && promoSlides.length === 0) {
        return banners;
      }
      const combined = [...banners, ...promoSlides];
      if (combined.length === 1 && slideMode === 'auto') {
        return [...combined, ...DEFAULT_CURATED_BANNERS.slice(0, 2)];
      }
      return combined;
    }

    if (promoSlides.length > 0) {
      return [DEFAULT_CURATED_BANNERS[0], ...promoSlides, ...DEFAULT_CURATED_BANNERS.slice(1, 3)];
    }

    return DEFAULT_CURATED_BANNERS;
  }, [banners, promotions, slideMode]);

  const total = Math.max(slides.length, 1);
  const safeIndex = currentIndex >= total ? 0 : currentIndex;

  // Smooth auto-slide every 5–6 seconds (default 5.5s)
  const effectiveIntervalMs = useMemo(() => {
    const rawSec = Number(slideIntervalSeconds);
    if (!rawSec || isNaN(rawSec) || rawSec < 5) return 5500;
    return Math.min(rawSec, 6) * 1000;
  }, [slideIntervalSeconds]);

  const goToSlide = useCallback(
    (index: number) => {
      if (total <= 1) return;
      const next = ((index % total) + total) % total;
      setCurrentIndex(next);
    },
    [total]
  );

  useEffect(() => {
    if (slideMode !== 'auto' || total <= 1 || isPaused || isDragging) return;
    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % total);
    }, effectiveIntervalMs);
    return () => window.clearInterval(timer);
  }, [slideMode, effectiveIntervalMs, total, isPaused, isDragging]);

  const handleBannerAction = (banner: CampaignBanner) => {
    if (didSwipeMoveRef.current) {
      didSwipeMoveRef.current = false;
      return;
    }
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
        try {
          const parsed = new URL(banner.target_url);
          if (typeof window !== 'undefined' && parsed.origin === window.location.origin) {
            navigate(`${parsed.pathname}${parsed.search}${parsed.hash}`);
            return;
          }
        } catch {
          // fallback below
        }
        const link = document.createElement('a');
        link.href = banner.target_url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        link.remove();
      } else {
        navigate(banner.target_url);
      }
      return;
    }
    navigate('/menu');
  };

  // Touch Swipe Handlers
  const handleTouchStart = (e: React.TouchEvent) => {
    if (total <= 1) return;
    const touch = e.touches[0];
    touchStartXRef.current = touch.clientX;
    touchStartYRef.current = touch.clientY;
    swipeAxisLockedRef.current = null;
    didSwipeMoveRef.current = false;
    setIsPaused(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null || total <= 1) {
      return;
    }
    const touch = e.touches[0];
    const dx = touch.clientX - touchStartXRef.current;
    const dy = touch.clientY - touchStartYRef.current;

    if (!swipeAxisLockedRef.current) {
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
        swipeAxisLockedRef.current = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      }
    }

    if (swipeAxisLockedRef.current === 'x') {
      didSwipeMoveRef.current = true;
      setIsDragging(true);
      setDragOffsetX(dx);
    }
  };

  const finishSwipe = () => {
    if (swipeAxisLockedRef.current === 'x') {
      if (dragOffsetX < -40) {
        goToSlide(safeIndex + 1);
      } else if (dragOffsetX > 40) {
        goToSlide(safeIndex - 1);
      }
    }
    touchStartXRef.current = null;
    touchStartYRef.current = null;
    swipeAxisLockedRef.current = null;
    setIsDragging(false);
    setDragOffsetX(0);
    setIsPaused(false);
    window.setTimeout(() => {
      didSwipeMoveRef.current = false;
    }, 80);
  };

  // Mouse Drag Swipe Handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    if (total <= 1 || e.button !== 0) return;
    pointerActiveRef.current = true;
    touchStartXRef.current = e.clientX;
    touchStartYRef.current = e.clientY;
    swipeAxisLockedRef.current = 'x';
    didSwipeMoveRef.current = false;
    setIsPaused(true);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!pointerActiveRef.current || touchStartXRef.current === null) return;
    const dx = e.clientX - touchStartXRef.current;
    if (Math.abs(dx) > 6) {
      didSwipeMoveRef.current = true;
      setIsDragging(true);
      setDragOffsetX(dx);
    }
  };

  const handleMouseUpOrLeave = () => {
    if (!pointerActiveRef.current) return;
    pointerActiveRef.current = false;
    finishSwipe();
  };

  return (
    <section
      aria-label="Featured Offers"
      className="select-none"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => {
        setIsPaused(false);
        handleMouseUpOrLeave();
      }}
    >
      {/* Clean Rounded Horizontal Promo Banner Carousel */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={finishSwipe}
        onTouchCancel={finishSwipe}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUpOrLeave}
        className="relative overflow-hidden rounded-[20px] sm:rounded-3xl bg-[#2A0E07] shadow-[0_12px_30px_-10px_rgba(15,23,42,0.24)] cursor-grab active:cursor-grabbing"
      >
        <div
          className={`flex will-change-transform ${
            isDragging
              ? 'transition-none'
              : 'transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]'
          }`}
          style={{
            transform: `translate3d(calc(-${safeIndex * 100}% + ${dragOffsetX}px), 0, 0)`,
          }}
        >
          {slides.map((banner, idx) => {
            const linkedFood =
              banner.link_type === 'food' && banner.target_food_id
                ? Store.getFoodById(banner.target_food_id)
                : undefined;
            const linkedRest =
              banner.link_type === 'restaurant' && banner.target_restaurant_id
                ? Store.getRestaurantById(banner.target_restaurant_id)
                : undefined;

            const headline =
              lang === 'bn'
                ? banner.title_bn || banner.title
                : banner.title || banner.title_bn;
            const subheadline =
              lang === 'bn'
                ? banner.subtitle_bn || banner.subtitle
                : banner.subtitle || banner.subtitle_bn;
            const btnLabel =
              lang === 'bn'
                ? banner.button_text_bn || banner.button_text || 'অর্ডার করুন'
                : banner.button_text || banner.button_text_bn || 'Order now';
            const showBtn = banner.show_button !== false;

            const bannerImage =
              banner.image_url || CURATED_FOOD_PHOTOS[idx % CURATED_FOOD_PHOTOS.length];
            const headlineLines = headline.split('\n');

            return (
              <div
                key={banner.id}
                onClick={() => handleBannerAction(banner)}
                className="w-full shrink-0 relative h-40 sm:h-52 md:h-58 bg-[#2A0E07] overflow-hidden cursor-pointer flex items-center"
              >
                {/* Right-Aligned Appetizing Food Image */}
                <img
                  src={bannerImage}
                  alt={headlineLines.join(' ')}
                  referrerPolicy="no-referrer"
                  className="absolute right-0 top-0 h-full w-[62%] sm:w-[56%] object-cover object-center select-none pointer-events-none"
                />

                {/* Warm Editorial Crimson-Dark Left-to-Right Scrim */}
                <div className="absolute inset-0 bg-gradient-to-r from-[#2D0D05] via-[#2D0D05]/88 via-[46%] to-transparent pointer-events-none" />

                {/* Left Copy & CTA */}
                <div className="relative z-10 max-w-[66%] sm:max-w-[58%] px-4.5 sm:px-7 md:px-9 py-3.5 flex flex-col justify-center gap-2 sm:gap-2.5">
                  {banner.promo_code && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 backdrop-blur-xs text-[#FFD54F] text-[10px] sm:text-xs font-bold tracking-wide w-fit">
                      <Tag className="w-2.5 h-2.5" />
                      <span className="font-mono">{banner.promo_code}</span>
                    </span>
                  )}

                  <h2 className="text-[19px] sm:text-2xl md:text-3xl font-extrabold leading-tight tracking-tight text-white line-clamp-2">
                    {headlineLines.map((line, i) => (
                      <span key={i} className="block">
                        {line.split(/(%\d+|\d+%|৳\d+|\d+৳|[০-৯]+%)/g).map((part, pIdx) =>
                          /^(%\d+|\d+%|৳\d+|\d+৳|[০-৯]+%)$/.test(part) ? (
                            <span key={pIdx} className="text-[#FFD54F]">
                              {part}
                            </span>
                          ) : (
                            <React.Fragment key={pIdx}>{part}</React.Fragment>
                          )
                        )}
                      </span>
                    ))}
                  </h2>

                  {linkedFood ? (
                    <p className="text-[11px] sm:text-xs font-semibold text-orange-300 truncate">
                      {lang === 'bn' ? linkedFood.name_bn : linkedFood.name} ·{' '}
                      {formatPrice(linkedFood.price)}
                    </p>
                  ) : linkedRest ? (
                    <p className="text-[11px] sm:text-xs font-semibold text-orange-300 truncate">
                      {lang === 'bn' ? linkedRest.name_bn : linkedRest.name}
                    </p>
                  ) : subheadline ? (
                    <p className="hidden sm:block text-xs md:text-sm text-white/75 line-clamp-1">
                      {subheadline}
                    </p>
                  ) : null}

                  {showBtn && (
                    <div className="pt-0.5">
                      <span className="inline-flex items-center justify-center px-4.5 py-2 sm:px-6 sm:py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#e55a0d] text-white text-xs sm:text-sm font-extrabold shadow-md transition-colors">
                        {btnLabel}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Clean Circular Pagination Dots Directly Below Banner Card */}
      {total > 1 && (
        <div className="mt-2.5 flex items-center justify-center gap-2">
          {slides.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => goToSlide(idx)}
              aria-label={`Slide ${idx + 1}`}
              className={`h-2.5 rounded-full transition-all duration-300 cursor-pointer ${
                idx === safeIndex
                  ? 'w-2.5 bg-[#FF6B1A] scale-110'
                  : 'w-2.5 bg-slate-300/80 hover:bg-slate-400'
              }`}
            />
          ))}
        </div>
      )}
    </section>
  );
};
