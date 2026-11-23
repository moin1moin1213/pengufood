import {
  ArrowLeft,
  Check,
  Clock,
  Heart,
  Info,
  MapPin,
  Send,
  Share2,
  Star,
  Store as StoreIcon,
  Ticket,
  Trash2,
  Utensils,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { FoodCard } from '../../components/customer/FoodCard';
import { useAuth } from '../../context/AuthContext';
import { useFavorites } from '../../context/FavoritesContext';
import { useLanguage } from '../../context/LanguageContext';
import { shareRestaurantItem } from '../../services/share';
import { Store, subscribeToStore } from '../../services/store';
import { Food } from '../../types';

interface RestaurantStorePageProps {
  restaurantId: string;
  navigate: (route: string) => void;
  onSelectFood: (food: Food) => void;
}

export const RestaurantStorePage: React.FC<RestaurantStorePageProps> = ({
  restaurantId,
  navigate,
  onSelectFood,
}) => {
  const { lang, formatPrice } = useLanguage();
  const { currentUser } = useAuth();
  const { isRestaurantFavorite, toggleRestaurantFavorite } = useFavorites();
  const [copiedShare, setCopiedShare] = useState(false);
  const [activeTab, setActiveTab] = useState<'menu' | 'info' | 'reviews'>('menu');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewerName, setReviewerName] = useState(() => currentUser?.full_name || '');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSuccess, setReviewSuccess] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    const unsub = subscribeToStore(() => {
      setTick((prev) => prev + 1);
    });
    return () => unsub();
  }, []);

  const restaurant = Store.getRestaurantById(restaurantId);
  const restaurantReviews = restaurant ? Store.getReviewsForRestaurant(restaurant.id) : [];
  const allOrders = Store.getOrders();
  const activePromos = Store.getPromotions().filter((p) => p.is_active);
  const topPromo = activePromos[0];

  const hasDeliveredOrder = useMemo(() => {
    if (!restaurant) return false;
    return allOrders.some((o) => {
      if (o.status !== 'delivered') return false;
      const isFromThisRest = o.items.some((it) => it.restaurant_id === restaurant.id);
      if (!isFromThisRest) return false;

      if (currentUser) {
        const cleanUserPhone = (currentUser.phone || '').replace(/\D/g, '');
        const cleanOrderPhone = (o.customer_phone || '').replace(/\D/g, '');
        return o.customer_id === currentUser.id || (cleanUserPhone.length >= 10 && cleanOrderPhone === cleanUserPhone);
      } else {
        try {
          const rawSession = sessionStorage.getItem('pengufood_guest_session_orders_v1');
          if (!rawSession) return false;
          const sessionKeys: string[] = JSON.parse(rawSession);
          return sessionKeys.includes(o.id) || sessionKeys.includes(o.order_code);
        } catch {
          return false;
        }
      }
    });
  }, [allOrders, restaurant, currentUser]);

  // Calculate order counts per food item so popular & most-ordered items appear first
  const orderCountByFoodId = useMemo(() => {
    const counts = new Map<string, number>();
    allOrders.forEach((order) => {
      if (order.status === 'cancelled') return;
      (order.items || []).forEach((item) => {
        if (item.food_id) {
          counts.set(item.food_id, (counts.get(item.food_id) || 0) + (item.quantity || 1));
        }
      });
    });
    return counts;
  }, [allOrders]);

  // All foods belonging to this restaurant, with Popular items sorted first
  const sortedRestaurantFoods = useMemo(() => {
    const foods = Store.getFoods().filter((f) => f.restaurant_id === restaurantId);
    return [...foods].sort((a, b) => {
      if (a.is_available !== b.is_available) {
        return a.is_available ? -1 : 1;
      }
      const aPop = a.is_popular ? 1 : 0;
      const bPop = b.is_popular ? 1 : 0;
      if (bPop !== aPop) return bPop - aPop;
      return (orderCountByFoodId.get(b.id) || 0) - (orderCountByFoodId.get(a.id) || 0);
    });
  }, [restaurantId, orderCountByFoodId]);

  if (!restaurant) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-4 text-center bg-[#FAFAFC]">
        <StoreIcon className="w-12 h-12 text-slate-300 mb-3" />
        <h2 className="text-xl font-bold text-slate-800">
          {lang === 'bn' ? 'রেস্তোরাঁটি খুঁজে পাওয়া যায়নি' : 'Restaurant Not Found'}
        </h2>
        <button
          onClick={() => navigate('/')}
          className="mt-4 px-5 py-2.5 rounded-full bg-[#FF6B1A] text-white text-xs font-bold cursor-pointer"
        >
          {lang === 'bn' ? 'হোম পেজে ফিরে যান' : 'Back to Home'}
        </button>
      </div>
    );
  }

  const restName = lang === 'bn' ? restaurant.name_bn : restaurant.name;
  const restAddress = lang === 'bn' ? restaurant.address_bn : restaurant.address;
  const coverImage = restaurant.banner_url || restaurant.image_url;

  const handleShareRestaurant = async () => {
    const res = await shareRestaurantItem(restaurant, lang);
    if (res === 'copied' || res === 'shared') {
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2200);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFC] pb-24 md:pb-16">
      {/* Full-Bleed Restaurant Cover Hero (Screen #7) */}
      <div className="relative h-52 sm:h-68 bg-slate-900 overflow-hidden">
        {coverImage ? (
          <img
            src={coverImage}
            alt={`${restName} Cover`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-r from-[#D94100] via-[#EE5108] to-[#FF6B1A]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/15" />

        {/* Floating Circular Back & Share Buttons */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 relative z-10 flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="w-10 h-10 rounded-full bg-white/90 hover:bg-white text-slate-800 backdrop-blur-xs flex items-center justify-center transition-all cursor-pointer shadow-md active:scale-95"
            aria-label={lang === 'bn' ? 'ফিরে যান' : 'Back'}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => toggleRestaurantFavorite(restaurant.id)}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-all cursor-pointer backdrop-blur-xs shadow-md active:scale-95 ${
                isRestaurantFavorite(restaurant.id)
                  ? 'bg-white text-rose-500 scale-105'
                  : 'bg-white/90 hover:bg-white text-slate-800 hover:text-rose-500'
              }`}
              title={lang === 'bn' ? 'রেস্তোরাঁ ফেভারিট করুন' : 'Favorite Restaurant'}
              aria-label="Favorite restaurant"
            >
              <Heart className={`w-5 h-5 ${isRestaurantFavorite(restaurant.id) ? 'fill-rose-500 text-rose-500' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleShareRestaurant}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-all cursor-pointer backdrop-blur-xs shadow-md active:scale-95 ${
                copiedShare
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white/90 hover:bg-white text-slate-800'
              }`}
              title={lang === 'bn' ? 'রেস্তোরাঁর লিংক শেয়ার করুন' : 'Share Restaurant Link'}
              aria-label="Share"
            >
              {copiedShare ? <Check className="w-4.5 h-4.5" /> : <Share2 className="w-4.5 h-4.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Overlapping Rounded-Top Identity Sheet (Screen #7) */}
      <div className="relative z-10 -mt-7 bg-white rounded-t-[28px] shadow-[0_-8px_28px_-10px_rgba(15,23,42,0.14)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-1">
          <div className="flex items-start gap-3.5 sm:gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-slate-100 shadow-md shrink-0 overflow-hidden">
              <img
                src={restaurant.image_url}
                alt={restName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="min-w-0 flex-1">
              <h1 className="text-lg sm:text-2xl font-extrabold text-[#202124] leading-snug truncate">
                {restName}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 font-semibold">
                <span className="inline-flex items-center gap-1 text-slate-800 font-extrabold">
                  <Star className="w-3.5 h-3.5 fill-[#FF6B1A] text-[#FF6B1A]" />
                  <span>{restaurant.rating}</span>
                  <span className="text-slate-400 font-medium">
                    ({restaurant.review_count || '1.2k+'})
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span>{restaurant.delivery_time}</span>
                </span>
                {restaurant.min_order > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {lang === 'bn' ? 'ন্যূনতম' : 'Min'} {formatPrice(restaurant.min_order)}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Menu | Info | Reviews Underline Tabs (Screen #7) */}
          <div className="mt-4 grid grid-cols-3 border-b border-slate-100 text-xs sm:text-sm font-bold">
            {[
              { id: 'menu', labelBn: 'মেনু', labelEn: 'Menu' },
              { id: 'info', labelBn: 'তথ্য', labelEn: 'Info' },
              { id: 'reviews', labelBn: 'রিভিউ', labelEn: 'Reviews' },
            ].map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as 'menu' | 'info' | 'reviews')}
                  className={`py-3 text-center transition-colors relative cursor-pointer ${
                    isSelected ? 'text-[#FF6B1A]' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span>{lang === 'bn' ? tab.labelBn : tab.labelEn}</span>
                  {isSelected && (
                    <span className="absolute bottom-0 left-1/4 right-1/4 h-0.5 rounded-full bg-[#FF6B1A]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-5 space-y-5">
        {activeTab === 'menu' && (
          <>
            {restaurant.discount_percent && restaurant.discount_percent > 0 && (
              <div className="rounded-2xl bg-gradient-to-r from-rose-600 via-rose-500 to-orange-500 text-white p-4 shadow-[0_10px_26px_-8px_rgba(225,29,72,0.4)] flex items-center justify-between gap-3 mb-4">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold bg-white/25 px-2.5 py-0.5 rounded-full">
                    <span>🔥</span>
                    <span>{lang === 'bn' ? 'স্পেশাল ডিসকাউন্ট' : 'Special Discount'}</span>
                  </span>
                  <h3 className="text-sm sm:text-base font-extrabold leading-snug mt-1">
                    {lang === 'bn'
                      ? `${restaurant.discount_percent}% ছাড় এই রেস্তোরাঁর সকল খাবারে!`
                      : `${restaurant.discount_percent}% OFF on all items in this restaurant!`}
                  </h3>
                  <p className="text-[11px] text-rose-100">
                    {lang === 'bn' ? 'অর্ডারের সময় স্বয়ংক্রিয়ভাবে প্রযোজ্য' : 'Applied automatically on your order'}
                  </p>
                </div>
                <div className="px-3.5 py-2 rounded-full bg-white text-rose-600 text-xs font-black shrink-0 font-mono shadow-md">
                  {restaurant.discount_percent}% OFF
                </div>
              </div>
            )}

            {/* Orange Promo Strip matching Screen #7 */}
            {topPromo && (
              <div className="rounded-2xl bg-gradient-to-r from-[#D94100] via-[#EE5108] to-[#FF6B1A] text-white p-4 shadow-[0_10px_26px_-8px_rgba(255,107,26,0.4)] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-amber-200">
                    <Ticket className="w-3.5 h-3.5" />
                    <span className="font-mono">{topPromo.code}</span>
                  </span>
                  <h3 className="text-sm sm:text-base font-extrabold leading-snug mt-0.5">
                    {topPromo.discount_type === 'percentage'
                      ? lang === 'bn'
                        ? `${topPromo.discount_value}% ছাড় ডেলিভারি ও অর্ডারে`
                        : `${topPromo.discount_value}% OFF on delivery`
                      : lang === 'bn'
                      ? `${formatPrice(topPromo.discount_value)} ছাড়`
                      : `${formatPrice(topPromo.discount_value)} OFF`}
                  </h3>
                  <p className="text-[11px] text-orange-100">
                    {lang === 'bn' ? topPromo.title_bn : topPromo.title}
                  </p>
                </div>
                <div className="px-3 py-1.5 rounded-full bg-white text-[#FF6B1A] text-xs font-extrabold shrink-0 font-mono">
                  {topPromo.code}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between">
              <h2 className="text-base sm:text-lg font-extrabold text-[#202124]">
                {lang === 'bn' ? 'সকল খাবার' : 'All Food Items'} ({sortedRestaurantFoods.length})
              </h2>
            </div>

            {sortedRestaurantFoods.length > 0 ? (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
                {sortedRestaurantFoods.map((food) => (
                  <FoodCard key={food.id} food={food} onSelect={onSelectFood} />
                ))}
              </div>
            ) : (
              <div className="bg-white p-10 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] text-center space-y-2">
                <Utensils className="w-10 h-10 text-slate-300 mx-auto" />
                <h3 className="text-sm sm:text-base font-bold text-slate-800">
                  {lang === 'bn'
                    ? 'এই রেস্তোরাঁয় বর্তমানে কোনো খাবার যুক্ত করা নেই'
                    : 'No food items available in this restaurant'}
                </h3>
              </div>
            )}
          </>
        )}

        {activeTab === 'info' && (
          <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] space-y-4">
            <h2 className="text-base font-extrabold text-[#202124] flex items-center gap-2">
              <Info className="w-4.5 h-4.5 text-[#FF6B1A]" />
              <span>{lang === 'bn' ? 'রেস্তোরাঁর বিস্তারিত তথ্য' : 'Restaurant Information'}</span>
            </h2>
            <div className="space-y-3 text-xs sm:text-sm text-slate-600">
              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-[#FF6B1A] mt-0.5 shrink-0" />
                <div>
                  <span className="block text-[11px] font-bold text-slate-400">
                    {lang === 'bn' ? 'ঠিকানা' : 'Address'}
                  </span>
                  <span className="font-semibold text-slate-800">{restAddress}</span>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Clock className="w-4 h-4 text-[#FF6B1A] mt-0.5 shrink-0" />
                <div>
                  <span className="block text-[11px] font-bold text-slate-400">
                    {lang === 'bn' ? 'আনুমানিক ডেলিভারি সময়' : 'Estimated Delivery Time'}
                  </span>
                  <span className="font-semibold text-slate-800">{restaurant.delivery_time}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'reviews' && (
          <div className="space-y-4">
            {/* Rating Summary Card */}
            <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-full bg-[#FFF0E6] text-[#FF6B1A] flex items-center justify-center shrink-0">
                  <Star className="w-7 h-7 fill-[#FF6B1A]" />
                </div>
                <div>
                  <div className="flex items-baseline gap-1.5">
                    <h3 className="text-2xl font-black text-[#202124] tabular-nums">
                      {restaurant.rating}
                    </h3>
                    <span className="text-xs font-bold text-slate-400">/ 5.0</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {lang === 'bn'
                      ? `${restaurantReviews.length || restaurant.review_count || 0} টি গ্রাহক রিভিউ`
                      : `${restaurantReviews.length || restaurant.review_count || 0} customer reviews`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star
                    key={star}
                    className={`w-4 h-4 ${
                      star <= Math.round(restaurant.rating || 5)
                        ? 'fill-[#FF6B1A] text-[#FF6B1A]'
                        : 'text-slate-200'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Write a Review Form */}
            {!hasDeliveredOrder ? (
              <div className="bg-amber-50 border border-amber-200 rounded-3xl p-5 text-center space-y-2 shadow-xs">
                <p className="text-xs sm:text-sm font-bold text-amber-800">
                  {lang === 'bn'
                    ? '⚠️ এই রেস্তোরাঁ থেকে আপনার কোনো সফল ডেলিভারিকৃত অর্ডার নেই। সফলভাবে অর্ডার ডেলিভারি পাওয়ার পরই কেবল আপনি রেটিং ও রিভিউ দিতে পারবেন।'
                    : '⚠️ You can only submit a review after successfully receiving a delivered order from this restaurant.'}
                </p>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!reviewComment.trim()) return;
                  Store.addRestaurantReview({
                    restaurant_id: restaurant.id,
                    customer_id: currentUser?.id,
                    customer_name:
                      reviewerName.trim() || currentUser?.full_name || 'PenguFood Customer',
                    customer_phone: currentUser?.phone,
                    rating: reviewRating,
                    comment: reviewComment.trim(),
                  });
                  setReviewComment('');
                  setReviewRating(5);
                  setReviewSuccess(true);
                  setTimeout(() => setReviewSuccess(false), 3000);
                }}
                className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] space-y-3.5"
              >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-extrabold text-[#202124]">
                  {lang === 'bn' ? 'আপনার মতামত লিখুন' : 'Write a Review'}
                </h4>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      className="p-1 cursor-pointer transition-all duration-300 transform hover:scale-125 active:scale-90"
                      aria-label={`Rate ${star} stars`}
                    >
                      <Star
                        className={`w-6 h-6 transition-all duration-300 ${
                          star <= reviewRating
                            ? 'fill-[#FF6B1A] text-[#FF6B1A] scale-110 drop-shadow-[0_2px_8px_rgba(255,107,26,0.4)]'
                            : 'text-slate-300 hover:text-slate-400'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              {!currentUser?.full_name && (
                <input
                  type="text"
                  value={reviewerName}
                  onChange={(e) => setReviewerName(e.target.value)}
                  placeholder={lang === 'bn' ? 'আপনার নাম' : 'Your Name'}
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#FAFAFC] text-xs font-medium text-slate-800 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/30"
                />
              )}

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder={
                    lang === 'bn'
                      ? 'খাবার ও ডেলিভারি কেমন ছিল লিখুন...'
                      : 'Share your experience with food & delivery...'
                  }
                  className="flex-1 px-4 py-2.5 rounded-full bg-[#FAFAFC] text-xs font-medium text-slate-800 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/30"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-[0_6px_16px_-4px_rgba(255,107,26,0.4)]"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'জমা দিন' : 'Post'}</span>
                </button>
              </div>

              {reviewSuccess && (
                <p className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'bn'
                      ? 'ধন্যবাদ! আপনার রিভিউ যুক্ত হয়েছে।'
                      : 'Thank you! Your review has been posted.'}
                  </span>
                </p>
              )}
            </form>
            )}

            {/* Reviews List */}
            {restaurantReviews.length > 0 ? (
              <div className="space-y-3">
                {restaurantReviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="bg-white rounded-3xl p-4 sm:p-5 shadow-[0_4px_18px_-6px_rgba(15,23,42,0.06)] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-[#FFF0E6] text-[#FF6B1A] text-xs font-black flex items-center justify-center shrink-0">
                          {(rev.customer_name || 'P').charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-xs font-extrabold text-[#202124]">
                            {rev.customer_name}
                          </p>
                          <p className="text-[10px] text-slate-400 font-mono">
                            {new Date(rev.created_at).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={`w-3.5 h-3.5 ${
                                star <= rev.rating
                                  ? 'fill-[#FF6B1A] text-[#FF6B1A]'
                                  : 'text-slate-200'
                              }`}
                            />
                          ))}
                        </div>
                        {(currentUser?.role === 'admin' ||
                          !rev.customer_id ||
                          rev.customer_id === currentUser?.id) && (
                          <button
                            type="button"
                            onClick={() => {
                              Store.deleteRestaurantReview(rev.id);
                              setTick((prev) => prev + 1);
                            }}
                            className="p-1.5 rounded-full text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                            title={lang === 'bn' ? 'রিভিউ মুছুন' : 'Delete review'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {rev.comment}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-3xl p-6 shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] text-center text-xs text-slate-400">
                {lang === 'bn'
                  ? `${restName} সম্পর্কে প্রথম রিভিউ দিন!`
                  : `Be the first to review ${restName}!`}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
