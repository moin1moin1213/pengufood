import {
  ArrowLeft,
  Check,
  Clock,
  MapPin,
  Share2,
  Star,
  Store as StoreIcon,
  Utensils,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { FoodCard } from '../../components/customer/FoodCard';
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
  const { lang } = useLanguage();
  const [copiedShare, setCopiedShare] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    const unsub = subscribeToStore(() => {
      setTick((prev) => prev + 1);
    });
    return () => unsub();
  }, []);

  const restaurant = Store.getRestaurantById(restaurantId);
  const allOrders = Store.getOrders();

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
      // Available items before out-of-stock items
      if (a.is_available !== b.is_available) {
        return a.is_available ? -1 : 1;
      }
      // Popular items first
      const aPop = a.is_popular ? 1 : 0;
      const bPop = b.is_popular ? 1 : 0;
      if (bPop !== aPop) return bPop - aPop;

      // Then by order count
      const countDiff = (orderCountByFoodId.get(b.id) || 0) - (orderCountByFoodId.get(a.id) || 0);
      if (countDiff !== 0) return countDiff;

      return 0;
    });
  }, [restaurantId, orderCountByFoodId]);

  if (!restaurant) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-4 text-center">
        <StoreIcon className="w-12 h-12 text-slate-300 mb-3" />
        <h2 className="text-xl font-bold text-slate-800">
          {lang === 'bn' ? 'রেস্তোরাঁটি খুঁজে পাওয়া যায়নি' : 'Restaurant Not Found'}
        </h2>
        <button
          onClick={() => navigate('/')}
          className="mt-4 px-5 py-2.5 rounded-xl bg-[#FF6B1A] text-white text-xs font-bold cursor-pointer"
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
    <div className="min-h-screen bg-slate-50/70 pb-24 md:pb-16">
      {/* Restaurant Cover Banner & Header */}
      <div className="bg-white border-b border-slate-200/90 shadow-2xs">
        {/* Cover Banner Image */}
        <div className="relative h-36 sm:h-52 bg-slate-900 overflow-hidden">
          {coverImage ? (
            <img
              src={coverImage}
              alt={`${restName} Cover`}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-r from-slate-900 via-slate-800 to-[#FF6B1A]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/10" />

          {/* Top Navigation & Share Row over Banner */}
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-3 sm:pt-4 relative z-10 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="px-3 py-1.5 rounded-xl bg-black/50 hover:bg-black/75 text-white backdrop-blur-xs text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border border-white/20 shadow-sm"
            >
              <ArrowLeft className="w-4 h-4 text-orange-400" />
              <span>{lang === 'bn' ? 'ফিরে যান' : 'Back'}</span>
            </button>

            <button
              type="button"
              onClick={handleShareRestaurant}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer backdrop-blur-xs border shadow-sm ${
                copiedShare
                  ? 'bg-emerald-600 text-white border-emerald-500'
                  : 'bg-black/50 hover:bg-black/75 text-white border-white/20'
              }`}
              title={lang === 'bn' ? 'রেস্তোরাঁর লিংক শেয়ার করুন' : 'Share Restaurant Link'}
            >
              {copiedShare ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'লিংক কপি হয়েছে!' : 'Link Copied!'}</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5 text-orange-400" />
                  <span>{lang === 'bn' ? 'শেয়ার করুন' : 'Share'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Restaurant Identity Row */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 sm:py-4">
          <div className="flex items-center gap-3.5 sm:gap-4">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-white p-1 shadow-lg border-2 border-white shrink-0 overflow-hidden">
              <img
                src={restaurant.image_url}
                alt={restName}
                className="w-full h-full rounded-xl object-cover bg-slate-100"
              />
            </div>

            <div className="min-w-0 flex-1 pb-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-2xl font-extrabold text-slate-900 truncate">
                  {restName}
                </h1>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200/80 text-amber-700 text-xs font-bold">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                  <span>{restaurant.rating}</span>
                </span>
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#FF6B1A] shrink-0" />
                  <span className="truncate">{restAddress}</span>
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{restaurant.delivery_time}</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Direct Food List (Popular Items Automatically First) */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
            {lang === 'bn' ? 'সকল খাবার' : 'All Food Items'} ({sortedRestaurantFoods.length})
          </h2>
        </div>

        {sortedRestaurantFoods.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-5">
            {sortedRestaurantFoods.map((food) => (
              <FoodCard key={food.id} food={food} onSelect={onSelectFood} />
            ))}
          </div>
        ) : (
          <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center space-y-2">
            <Utensils className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="text-sm sm:text-base font-bold text-slate-800">
              {lang === 'bn'
                ? 'এই রেস্তোরাঁয় বর্তমানে কোনো খাবার যুক্ত করা নেই'
                : 'No food items available in this restaurant'}
            </h3>
          </div>
        )}
      </div>
    </div>
  );
};
