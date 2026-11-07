import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Edit2,
  ExternalLink,
  MapPin,
  Palette,
  Plus,
  Smartphone,
  Star,
  Store as StoreIcon,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { DirectImageUpload } from '../../components/admin/DirectImageUpload';
import {
  CARD_THEME_PRESETS,
  getDefaultCardDesign,
  RestaurantSliderCard,
} from '../../components/customer/RestaurantSliderCard';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import {
  Restaurant,
  RestaurantCardBorder,
  RestaurantCardDesign,
  RestaurantCardLayout,
} from '../../types';

interface AdminRestaurantsPageProps {
  navigate?: (route: string) => void;
}

export const AdminRestaurantsPage: React.FC<AdminRestaurantsPageProps> = ({ navigate }) => {
  const { lang, t, formatPrice } = useLanguage();
  const [restaurants, setRestaurants] = useState<Restaurant[]>(() => Store.getRestaurants());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRestaurant, setEditingRestaurant] = useState<Restaurant | null>(null);
  const [expandedRestId, setExpandedRestId] = useState<string | null>(null);
  const mobilePreviewSliderRef = useRef<HTMLDivElement | null>(null);

  // Basic Info Form
  const [cityId, setCityId] = useState('city-mathbaria');
  const [name, setName] = useState('');
  const [nameBn, setNameBn] = useState('');
  const [address, setAddress] = useState('');
  const [addressBn, setAddressBn] = useState('');
  const [deliveryTime, setDeliveryTime] = useState('২৫-৩৫ মিনিট');
  const [minOrder, setMinOrder] = useState(100);
  const [rating, setRating] = useState(4.8);
  const [commissionRate, setCommissionRate] = useState(12);
  const [accountPhone, setAccountPhone] = useState('');
  const [accountPassword, setAccountPassword] = useState('123456');
  const [imageUrl, setImageUrl] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [isActive, setIsActive] = useState(true);

  const cities = Store.getCities();

  // Custom Card Design State
  const [cardDesign, setCardDesign] = useState<RestaurantCardDesign>(() =>
    getDefaultCardDesign(0)
  );

  const foods = Store.getFoods();
  const orders = Store.getOrders();

  useEffect(() => {
    setRestaurants(Store.getRestaurants());
    const unsub = subscribeToStore(() => {
      setRestaurants(Store.getRestaurants());
    });
    return () => unsub();
  }, []);

  const handleOpenAdd = () => {
    const nextIndex = restaurants.length;
    setEditingRestaurant(null);
    setCityId(cities[0]?.id || 'city-mathbaria');
    setName('');
    setNameBn('');
    setAddress('');
    setAddressBn('');
    setDeliveryTime('২৫-৩৫ মিনিট');
    setMinOrder(100);
    setRating(4.8);
    setCommissionRate(12);
    setAccountPhone('');
    setAccountPassword('123456');
    setImageUrl('');
    setBannerUrl('');
    setIsActive(true);
    setCardDesign(getDefaultCardDesign(nextIndex));
    setIsModalOpen(true);
  };

  const handleOpenEdit = (rest: Restaurant, index = 0) => {
    setEditingRestaurant(rest);
    setCityId(rest.city_id || 'city-mathbaria');
    setName(rest.name);
    setNameBn(rest.name_bn);
    setAddress(rest.address);
    setAddressBn(rest.address_bn);
    setDeliveryTime(rest.delivery_time);
    setMinOrder(rest.min_order);
    setRating(rest.rating || 4.8);
    setCommissionRate(rest.commission_rate ?? 12);
    setAccountPhone(rest.account_phone || '');
    setAccountPassword(rest.account_password || '123456');
    setImageUrl(rest.image_url);
    setBannerUrl(rest.banner_url || '');
    setIsActive(rest.is_active);
    setCardDesign(rest.card_design || getDefaultCardDesign(index));
    setIsModalOpen(true);
  };

  const handleSelectThemePreset = (presetId: RestaurantCardDesign['themePreset']) => {
    const preset = CARD_THEME_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setCardDesign((prev) => ({
      ...prev,
      themePreset: preset.id,
      bgColor: preset.bgColor,
      bgGradientEnd: preset.bgGradientEnd,
      textColor: preset.textColor,
      badgeColor: preset.badgeColor,
      badgeText: prev.badgeText || preset.defaultBadge,
    }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const data: Restaurant = {
      id: editingRestaurant ? editingRestaurant.id : `real-rest-${Date.now()}`,
      city_id: cityId,
      name: name.trim() || nameBn.trim() || 'Restaurant Name',
      name_bn: nameBn.trim() || name.trim() || 'রেস্তোরাঁর নাম',
      image_url:
        imageUrl.trim() ||
        'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=500&auto=format&fit=crop&q=80',
      banner_url: bannerUrl.trim() || undefined,
      rating: Number(rating) || 4.8,
      review_count: editingRestaurant ? editingRestaurant.review_count : 12,
      delivery_time: deliveryTime.trim() || '২৫-৩৫ মিনিট',
      min_order: Number(minOrder) || 0,
      address: address.trim() || 'Mathbaria',
      address_bn: addressBn.trim() || address.trim() || 'মঠবাড়িয়া',
      is_active: isActive,
      tags: editingRestaurant ? editingRestaurant.tags : ['Local', 'Mathbaria'],
      commission_rate: Number(commissionRate) || 12,
      account_phone: accountPhone.trim() || undefined,
      account_password: accountPassword.trim() || undefined,
      card_design: cardDesign,
      created_at: editingRestaurant ? editingRestaurant.created_at : new Date().toISOString(),
    };
    Store.saveRestaurant(data);
    setIsModalOpen(false);
  };

  const handleToggleActive = (rest: Restaurant) => {
    Store.saveRestaurant({ ...rest, is_active: !rest.is_active });
  };

  const handleDelete = (id: string, rName: string) => {
    if (confirm(`Delete restaurant "${rName}"? Associated foods will remain in database.`)) {
      Store.deleteRestaurant(id);
    }
  };

  const slidePreview = (dir: 'left' | 'right') => {
    const el = mobilePreviewSliderRef.current;
    if (!el) return;
    el.scrollBy({
      left: dir === 'left' ? -el.clientWidth * 0.8 : el.clientWidth * 0.8,
      behavior: 'smooth',
    });
  };

  // Live preview restaurant object for the modal
  const livePreviewRestaurant: Restaurant = {
    id: editingRestaurant?.id || 'live-preview',
    name: name.trim() || 'Pengu Kitchen',
    name_bn: nameBn.trim() || name.trim() || 'পেঙ্গু কিচেন',
    image_url:
      imageUrl.trim() ||
      'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=500&auto=format&fit=crop&q=80',
    banner_url: bannerUrl.trim() || undefined,
    rating: Number(rating) || 4.9,
    review_count: 25,
    delivery_time: deliveryTime.trim() || '২৫-৩৫ মিনিট',
    min_order: Number(minOrder) || 100,
    address: address.trim() || 'Mathbaria Sadar',
    address_bn: addressBn.trim() || 'মঠবাড়িয়া সদর',
    is_active: true,
    tags: [],
    card_design: cardDesign,
    created_at: '',
  };

  // Sample companion cards for the 3-card mobile screen preview inside the designer
  const companionPreviewCards: Restaurant[] = [
    livePreviewRestaurant,
    restaurants[0] && restaurants[0].id !== editingRestaurant?.id
      ? restaurants[0]
      : {
          id: 'sample-2',
          name: 'Burger Lab',
          name_bn: 'বার্গার ল্যাব',
          image_url:
            'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=500&auto=format&fit=crop&q=80',
          rating: 4.8,
          review_count: 19,
          delivery_time: '২০-৩০ মিনিট',
          min_order: 100,
          address: 'Bandar Bazar',
          address_bn: 'বন্দর বাজার',
          is_active: true,
          tags: [],
          card_design: {
            ...getDefaultCardDesign(1),
            layoutStyle: 'overlay',
            badgeText: '⚡ ফাস্টফুড',
          },
          created_at: '',
        },
    restaurants[1] && restaurants[1].id !== editingRestaurant?.id
      ? restaurants[1]
      : {
          id: 'sample-3',
          name: 'Mishti Ghar',
          name_bn: 'মিষ্টি ঘর',
          image_url:
            'https://images.unsplash.com/photo-1551024709-8f23befc6f87?w=500&auto=format&fit=crop&q=80',
          rating: 4.9,
          review_count: 34,
          delivery_time: '১৫-২৫ মিনিট',
          min_order: 100,
          address: 'Hospital Road',
          address_bn: 'হাসপাতাল রোড',
          is_active: true,
          tags: [],
          card_design: {
            ...getDefaultCardDesign(2),
            layoutStyle: 'circle',
            badgeText: '🍧 স্পেশাল',
          },
          created_at: '',
        },
  ];

  return (
    <div className="p-4 sm:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#202124]">
            {t('admin.restaurants')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            মঠবাড়িয়ার রেস্তোরাঁ যুক্ত করুন এবং মোবাইল স্লাইডারের জন্য নিজের মতো কার্ড ডিজাইন করুন (১ স্ক্রিনে ৩টি কার্ড)
          </p>
        </div>

        <button
          onClick={handleOpenAdd}
          className="px-4 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-bold transition-all shadow-xs flex items-center gap-2 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>+ নতুন রেস্তোরাঁ ও কার্ড ডিজাইন</span>
        </button>
      </div>

      {/* Live 3-Card Mobile Slider Preview Strip */}
      {restaurants.length > 0 && (
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-orange-200/80 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-orange-50 text-[#FF6B1A] flex items-center justify-center">
                <Smartphone className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-extrabold text-slate-900">
                  মোবাইল ভিউ লাইভ প্রিভিউ (১ স্ক্রিনে ৩টি কার্ড • ডানে-বামে স্লাইড)
                </h3>
                <p className="text-[11px] text-slate-500">
                  যেকোনো কার্ডে ক্লিক করে সরাসরি তার রঙ, লেআউট ও ব্যাজ ডিজাইন পরিবর্তন করুন
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => slidePreview('left')}
                className="w-7 h-7 rounded-full border border-slate-200 flex items-center justify-center text-slate-600 hover:border-[#FF6B1A] hover:text-[#FF6B1A] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => slidePreview('right')}
                className="w-7 h-7 rounded-full border border-slate-200 flex items-center justify-center text-slate-600 hover:border-[#FF6B1A] hover:text-[#FF6B1A] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="max-w-md mx-auto bg-slate-50 p-2.5 rounded-2xl border border-slate-200/80">
            <div
              ref={mobilePreviewSliderRef}
              className="flex items-stretch gap-2 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {restaurants.map((rest, idx) => (
                <div
                  key={rest.id}
                  className="w-[calc((100%-16px)/3)] min-w-[calc((100%-16px)/3)] max-w-[calc((100%-16px)/3)] shrink-0 snap-start"
                >
                  <RestaurantSliderCard
                    restaurant={rest}
                    index={idx}
                    lang={lang}
                    onClick={() => handleOpenEdit(rest, idx)}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {restaurants.length === 0 ? (
        <div className="bg-white p-10 sm:p-14 rounded-2xl border border-dashed border-slate-300 text-center space-y-4 shadow-2xs">
          <div className="w-16 h-16 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center mx-auto text-[#FF6B1A]">
            <StoreIcon className="w-8 h-8" />
          </div>
          <div className="max-w-md mx-auto">
            <h3 className="text-base sm:text-lg font-bold text-slate-800">
              কোনো রেস্তোরাঁ এখনো যুক্ত করা হয়নি / No Restaurants Yet
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
              মঠবাড়িয়ার আসল রেস্তোরাঁ যোগ করুন এবং আপনার পছন্দমতো কার্ডের রঙ, স্টাইল ও ছবি ডিজাইন করে নিন।
            </p>
          </div>
          <button
            onClick={handleOpenAdd}
            className="px-5 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-bold transition-all shadow-xs flex items-center gap-2 mx-auto cursor-pointer"
          >
            <Palette className="w-4 h-4" />
            <span>+ প্রথম রেস্তোরাঁ ও কাস্টম কার্ড তৈরি করুন</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          {restaurants.map((rest, idx) => {
            const restFoods = foods.filter((f) => f.restaurant_id === rest.id);
            const isExpanded = expandedRestId === rest.id;

            return (
              <div
                key={rest.id}
                className={`bg-white rounded-2xl border transition-all shadow-2xs overflow-hidden flex flex-col justify-between ${
                  rest.is_active ? 'border-slate-200/90' : 'border-slate-200/50 opacity-60'
                }`}
              >
                <div className="p-5 flex items-start gap-4">
                  {/* Mini preview of the custom designed card */}
                  <div className="w-24 shrink-0">
                    <RestaurantSliderCard
                      restaurant={rest}
                      index={idx}
                      lang={lang}
                      onClick={() => handleOpenEdit(rest, idx)}
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-slate-900 truncate">{rest.name}</h3>
                      <button
                        onClick={() => handleToggleActive(rest)}
                        className={`px-2 py-0.5 rounded text-[11px] font-bold border transition-colors cursor-pointer ${
                          rest.is_active
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-red-50 text-red-700 border-red-200'
                        }`}
                      >
                        {rest.is_active ? 'Active' : 'Disabled'}
                      </button>
                    </div>

                    <p className="text-xs font-semibold text-[#FF6B1A] mt-0.5">{rest.name_bn}</p>

                    <p className="text-xs text-slate-500 mt-1 flex items-center gap-1 truncate">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{rest.address_bn || rest.address}</span>
                    </p>

                    <div className="flex items-center gap-3 mt-2 text-xs text-slate-600 font-medium">
                      <span className="flex items-center gap-1 font-bold text-slate-800">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        <span>{rest.rating}</span>
                      </span>
                      <span>·</span>
                      <span>কমিশন: {rest.commission_rate ?? 12}%</span>
                      <span>·</span>
                      <span className="text-[#FF6B1A] font-bold font-mono">
                        {restFoods.length} items
                      </span>
                    </div>

                    {/* Restaurant Orders & Sales Summary */}
                    {(() => {
                      const validOrders = orders.filter((o) => o.status !== 'cancelled');
                      let restOrdersCount = 0;
                      let restSales = 0;
                      validOrders.forEach((o) => {
                        const matched = o.items.filter(
                          (it) =>
                            it.restaurant_id === rest.id ||
                            it.restaurant_name === rest.name ||
                            it.restaurant_name === rest.name_bn
                        );
                        if (matched.length > 0) {
                          restOrdersCount += 1;
                          restSales += matched.reduce((s, it) => s + it.total_price, 0);
                        }
                      });
                      const restComm = Math.round(
                        (restSales * (rest.commission_rate ?? 12)) / 100
                      );
                      return (
                        <div className="mt-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-100 grid grid-cols-3 gap-2 text-[11px]">
                          <div>
                            <span className="text-slate-400 block">অর্ডার</span>
                            <span className="font-mono font-bold text-slate-900">
                              {restOrdersCount} টি
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block">মোট বিক্রি</span>
                            <span className="font-mono font-bold text-emerald-700">
                              {formatPrice(restSales)}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-400 block">কমিশন</span>
                            <span className="font-mono font-bold text-[#FF6B1A]">
                              {formatPrice(restComm)}
                            </span>
                          </div>
                        </div>
                      );
                    })()}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(rest, idx)}
                        className="px-3 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 text-[#FF6B1A] border border-orange-200/80 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Palette className="w-3.5 h-3.5" />
                        <span>কার্ড ডিজাইন ও এডিট</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Collapsible Food List for this Restaurant */}
                <div className="px-5 py-2.5 bg-slate-50/70 border-t border-slate-100 flex items-center justify-between text-xs">
                  <button
                    onClick={() => setExpandedRestId(isExpanded ? null : rest.id)}
                    className="flex items-center gap-1.5 font-bold text-slate-700 hover:text-[#FF6B1A] transition-colors cursor-pointer"
                  >
                    <Utensils className="w-3.5 h-3.5 text-[#FF6B1A]" />
                    <span>
                      {isExpanded ? 'Hide Food Menu' : `View Menu Items (${restFoods.length})`}
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <div className="flex items-center gap-2">
                    {navigate && (
                      <button
                        onClick={() => navigate(`/admin/foods?restaurant=${rest.id}&action=add`)}
                        className="px-2.5 py-1 rounded-lg bg-orange-100 hover:bg-orange-200 text-[#FF6B1A] font-bold text-[11px] flex items-center gap-1 transition-colors cursor-pointer"
                        title="Add a food item to this restaurant"
                      >
                        <Plus className="w-3 h-3" />
                        <span>+ খাবার যোগ করুন</span>
                      </button>
                    )}

                    {navigate && (
                      <button
                        onClick={() => navigate(`/admin/foods?restaurant=${rest.id}`)}
                        className="text-[#FF6B1A] font-bold text-[11px] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span>Manage ({restFoods.length})</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div className="p-4 bg-slate-50 border-t border-slate-100 space-y-2">
                    <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                      Dishes affiliated with {rest.name}:
                    </div>
                    {restFoods.length > 0 ? (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                        {restFoods.map((f) => (
                          <div
                            key={f.id}
                            className="bg-white p-2.5 rounded-xl border border-slate-200/80 flex items-center justify-between text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <img
                                src={f.image_url}
                                alt={f.name}
                                className="w-8 h-8 rounded-lg object-cover"
                              />
                              <div>
                                <span className="font-bold text-slate-800 line-clamp-1">
                                  {f.name}
                                </span>
                                <span className="text-[10px] text-slate-400 block">
                                  {f.name_bn}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-slate-900">
                                {formatPrice(f.price)}
                              </span>
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                  f.is_available
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-red-50 text-red-600'
                                }`}
                              >
                                {f.is_available ? 'Available' : 'Sold Out'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-4 text-center text-xs text-slate-400 bg-white rounded-xl border border-slate-200/60">
                        No foods assigned to this restaurant yet.
                      </div>
                    )}
                  </div>
                )}

                <div className="px-5 py-3 bg-white border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs text-slate-400 font-mono">{rest.id}</span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleOpenEdit(rest, idx)}
                      className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                      title="Edit Restaurant & Design Card"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDelete(rest.id, rest.name)}
                      className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 transition-colors cursor-pointer"
                      title="Delete Restaurant"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Restaurant Info + Custom Card Design Studio */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-orange-50 text-[#FF6B1A] flex items-center justify-center">
                  <Palette className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                    {editingRestaurant
                      ? 'রেস্তোরাঁ ও কার্ড ডিজাইন এডিট করুন'
                      : 'নতুন রেস্তোরাঁ ও কার্ড ডিজাইন তৈরি করুন'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    নিজের পছন্দমতো কার্ডের স্টাইল, রঙ, ব্যাজ ও ছবি সাজিয়ে নিন
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-5">
              {/* LIVE 3-CARD MOBILE VIEW PREVIEW */}
              <div className="bg-slate-900 text-white p-3.5 sm:p-4 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-orange-400 flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>মোবাইল স্ক্রিন প্রিভিউ (১ স্ক্রিনে ৩টি কার্ড):</span>
                  </span>
                  <span className="text-[10px] text-slate-400">
                    বাম পাশের ১ম কার্ডটি আপনার বর্তমান ডিজাইন
                  </span>
                </div>

                <div className="bg-slate-50 p-2.5 rounded-xl">
                  <div className="grid grid-cols-3 gap-2">
                    {companionPreviewCards.map((item, i) => (
                      <div
                        key={item.id}
                        className={
                          i === 0 ? 'ring-2 ring-[#FF6B1A] rounded-2xl relative' : 'opacity-75'
                        }
                      >
                        <RestaurantSliderCard restaurant={item} index={i} lang={lang} />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* CUSTOM CARD DESIGN STUDIO */}
              <div className="bg-orange-50/50 border border-orange-200/80 rounded-2xl p-4 space-y-4">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#202124] uppercase tracking-wider">
                  <Palette className="w-4 h-4 text-[#FF6B1A]" />
                  <span>কার্ড কাস্টমাইজেশন স্টুডিও (Card Design)</span>
                </div>

                {/* 1. Card Layout Style */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">
                    ১. কার্ডের লেআউট স্টাইল বেছে নিন (Layout Style)
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {(
                      [
                        { id: 'split', label: 'Split Card', sub: 'উপরে ছবি, নিচে রঙ' },
                        { id: 'overlay', label: 'Full Poster', sub: 'ছবির উপর নাম' },
                        { id: 'offer', label: '🔥 Offer Card', sub: '১০০% ফুল ব্যানার (নাম ছাড়া)' },
                        { id: 'circle', label: 'Circle Frame', sub: 'গোল ফ্রেমে ছবি' },
                        { id: 'compact', label: 'Glass Box', sub: 'ইনসেট ফ্রেম কার্ড' },
                      ] as { id: RestaurantCardLayout; label: string; sub: string }[]
                    ).map((layout) => {
                      const active = cardDesign.layoutStyle === layout.id;
                      return (
                        <button
                          key={layout.id}
                          type="button"
                          onClick={() =>
                            setCardDesign((prev) => ({
                              ...prev,
                              layoutStyle: layout.id,
                              show_full_offer_card: layout.id === 'offer',
                            }))
                          }
                          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                            active
                              ? 'border-[#FF6B1A] bg-white shadow-xs ring-2 ring-[#FF6B1A]/20'
                              : 'border-slate-200 bg-white/70 hover:bg-white'
                          }`}
                        >
                          <div className="text-xs font-extrabold text-slate-900">
                            {layout.label}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">{layout.sub}</div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Offer Mode Info Note */}
                  {cardDesign.layoutStyle === 'offer' && (
                    <div className="mt-2.5 p-2.5 rounded-xl bg-orange-100/70 border border-orange-200 text-xs text-orange-900 flex items-start gap-2">
                      <span className="text-sm">💡</span>
                      <div>
                        <strong>অফার কার্ড মোড সক্রিয়:</strong> এই কার্ডটিতে রেস্তোরাঁর পুরো অফার ব্যানার/পোস্টারটি সম্পূর্ণ কার্ড জুড়ে সুন্দরভাবে শো করবে, উপরে কোনো নাম বা রেটিং লেখার ঢাকা থাকবে না। গ্রাহক ক্লিক করলেই রেস্তোরাঁয় ঢুকতে পারবে।
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. Theme Presets */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">
                    ২. রেডিমেড কালার থিম (অথবা নিচে নিজের রঙ দিন)
                  </label>
                  <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                    {CARD_THEME_PRESETS.map((preset) => {
                      const isSelected = cardDesign.themePreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handleSelectThemePreset(preset.id)}
                          className={`p-1.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                            isSelected
                              ? 'border-[#202124] bg-white shadow-xs ring-2 ring-[#FF6B1A]'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <span
                            className="w-6 h-6 rounded-full border border-black/10 shadow-2xs"
                            style={{
                              background: `linear-gradient(135deg, ${preset.bgColor}, ${preset.bgGradientEnd})`,
                            }}
                          />
                          <span className="text-[10px] font-bold text-slate-700 line-clamp-1">
                            {preset.labelBn}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Custom Colors & Badge Text */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      কার্ডের রঙ ১ (BG Start)
                    </label>
                    <div className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200">
                      <input
                        type="color"
                        value={cardDesign.bgColor}
                        onChange={(e) =>
                          setCardDesign((prev) => ({
                            ...prev,
                            themePreset: 'custom',
                            bgColor: e.target.value,
                          }))
                        }
                        className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                      />
                      <span className="text-xs font-mono text-slate-600">{cardDesign.bgColor}</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      গ্রেডিয়েন্ট রঙ ২ (BG End)
                    </label>
                    <div className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200">
                      <input
                        type="color"
                        value={cardDesign.bgGradientEnd}
                        onChange={(e) =>
                          setCardDesign((prev) => ({
                            ...prev,
                            themePreset: 'custom',
                            bgGradientEnd: e.target.value,
                          }))
                        }
                        className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                      />
                      <span className="text-xs font-mono text-slate-600">
                        {cardDesign.bgGradientEnd}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      লেখার রঙ (Text Color)
                    </label>
                    <div className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200">
                      <input
                        type="color"
                        value={cardDesign.textColor}
                        onChange={(e) =>
                          setCardDesign((prev) => ({
                            ...prev,
                            themePreset: 'custom',
                            textColor: e.target.value,
                          }))
                        }
                        className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                      />
                      <span className="text-xs font-mono text-slate-600">
                        {cardDesign.textColor}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      ব্যাজের রঙ (Badge BG)
                    </label>
                    <div className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-xl border border-slate-200">
                      <input
                        type="color"
                        value={cardDesign.badgeColor}
                        onChange={(e) =>
                          setCardDesign((prev) => ({
                            ...prev,
                            badgeColor: e.target.value,
                          }))
                        }
                        className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                      />
                      <span className="text-xs font-mono text-slate-600">
                        {cardDesign.badgeColor}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 4. Badge Text & Border Style */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      কার্ডের উপরের ছোট ব্যাজ / অফার ট্যাগ (ঐচ্ছিক)
                    </label>
                    <input
                      type="text"
                      value={cardDesign.badgeText}
                      onChange={(e) =>
                        setCardDesign((prev) => ({ ...prev, badgeText: e.target.value }))
                      }
                      placeholder="যেমন: 🔥 সেরা কাচ্চি, ⚡ ফাস্ট, ১০% ছাড়"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs focus:outline-hidden focus:border-[#FF6B1A]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      বর্ডার ফ্রেম স্টাইল (Border Style)
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'solid', label: 'সাধারণ বর্ডার' },
                          { id: 'glow', label: 'গ্লো বর্ডার' },
                          { id: 'none', label: 'বর্ডার ছাড়া' },
                        ] as { id: RestaurantCardBorder; label: string }[]
                      ).map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() =>
                            setCardDesign((prev) => ({ ...prev, borderStyle: b.id }))
                          }
                          className={`py-2 px-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                            cardDesign.borderStyle === b.id
                              ? 'border-[#FF6B1A] bg-white text-[#FF6B1A]'
                              : 'border-slate-200 bg-white/60 text-slate-600'
                          }`}
                        >
                          {b.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* RESTAURANT DETAILS & DIRECT IMAGE UPLOAD */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    লোকেশন / শহর (City/Zone) *
                  </label>
                  <select
                    value={cityId}
                    onChange={(e) => setCityId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-orange-200 bg-orange-50/40 text-xs font-bold text-slate-800 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  >
                    <option value="all">🌍 সকল লোকেশনে দৃশ্যমান (All Cities)</option>
                    {cities.map((c) => (
                      <option key={c.id} value={c.id}>
                        📍 {c.name_bn} ({c.name})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    রেস্তোরাঁর নাম (বাংলা) *
                  </label>
                  <input
                    type="text"
                    required
                    value={nameBn}
                    onChange={(e) => {
                      setNameBn(e.target.value);
                      if (!name) setName(e.target.value);
                    }}
                    placeholder="যেমন: কাচ্চি ডাইন"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Name (English)
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Kacchi Dine"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
              </div>

              <div className="space-y-4">
                <DirectImageUpload
                  value={imageUrl}
                  onChange={setImageUrl}
                  label="রেস্তোরাঁর লোগো/মূল ছবি (Logo/Profile Image) *"
                  required
                />

                <DirectImageUpload
                  value={bannerUrl}
                  onChange={setBannerUrl}
                  label="রেস্তোরাঁর কভার ফটো / ব্যানার (Cover Photo for Store Page Header — ঐচ্ছিক)"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    ঠিকানা (বাংলা)
                  </label>
                  <input
                    type="text"
                    value={addressBn}
                    onChange={(e) => setAddressBn(e.target.value)}
                    placeholder="সদর রোড / বাজার এলাকা"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Address (English)
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Sadar Road / Market Area"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    কমিশন হার (%) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    value={commissionRate}
                    onChange={(e) => setCommissionRate(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono font-bold text-[#FF6B1A] focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    ডেলিভারি সময়
                  </label>
                  <input
                    type="text"
                    value={deliveryTime}
                    onChange={(e) => setDeliveryTime(e.target.value)}
                    placeholder="২৫-৩৫ মিনিট"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    রেটিং (Rating)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    max="5"
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Min Order (৳)
                  </label>
                  <input
                    type="number"
                    value={minOrder}
                    onChange={(e) => setMinOrder(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
              </div>

              {/* Restaurant Account Credentials */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
                <span className="text-xs font-bold text-slate-800 block">
                  রেস্তোরাঁ অ্যাকাউন্ট তথ্য (Restaurant Account Login)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      রেস্তোরাঁ মোবাইল / লগইন আইডি
                    </label>
                    <input
                      type="tel"
                      value={accountPhone}
                      onChange={(e) => setAccountPhone(e.target.value)}
                      placeholder="01712345678"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      পাসওয়ার্ড (Password)
                    </label>
                    <input
                      type="text"
                      value={accountPassword}
                      onChange={(e) => setAccountPassword(e.target.value)}
                      placeholder="123456"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700 pt-1">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 text-[#FF6B1A] rounded"
                />
                <span>Active & Visible on Home Slider</span>
              </label>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  বাতিল (Cancel)
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                >
                  সেভ করুন (Save Card & Restaurant)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
