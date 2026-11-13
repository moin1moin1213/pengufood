import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  DollarSign,
  Edit2,
  ExternalLink,
  Layers,
  LogOut,
  MapPin,
  Navigation,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store as StoreIcon,
  ToggleLeft,
  ToggleRight,
  Trash2,
  User,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { MultiDirectImageUpload } from '../../components/admin/DirectImageUpload';
import { useLanguage } from '../../context/LanguageContext';
import {
  extractOrderCoordinates,
  formatGoogleMapsCoords,
  getGoogleMapsSearchUrl,
  requestDeviceLocation,
} from '../../services/geo';
import { Store, subscribeToStore } from '../../services/store';
import { Category, Food, Order, OrderStatus, Restaurant } from '../../types';
import { RESTAURANT_SESSION_KEY } from './RestaurantAuthPage';

interface RestaurantPortalPageProps {
  navigate: (route: string) => void;
}

export const RestaurantPortalPage: React.FC<RestaurantPortalPageProps> = ({ navigate }) => {
  const { lang, formatPrice } = useLanguage();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(RESTAURANT_SESSION_KEY);
        if (raw) return JSON.parse(raw);
      } catch {
        // ignore
      }
    }
    return null;
  });

  const [activeTab, setActiveTab] = useState<'orders' | 'menu' | 'profile'>('orders');
  const [tick, setTick] = useState(0);

  // Subscribe to real-time store updates
  useEffect(() => {
    const unsub = subscribeToStore(() => {
      setTick((prev) => prev + 1);
    });
    return () => unsub();
  }, []);

  // Sync current restaurant data from store
  useEffect(() => {
    if (restaurant?.id) {
      const fresh = Store.getRestaurantById(restaurant.id);
      if (fresh) {
        setRestaurant(fresh);
        if (typeof window !== 'undefined') {
          localStorage.setItem(RESTAURANT_SESSION_KEY, JSON.stringify(fresh));
        }
      }
    }
  }, [tick, restaurant?.id]);

  // Redirect to login if not logged in
  useEffect(() => {
    if (!restaurant) {
      navigate('/restaurant/login');
    }
  }, [restaurant, navigate]);

  // Food items for this restaurant
  const foods = useMemo(() => {
    if (!restaurant) return [];
    return Store.getFoods().filter((f) => f.restaurant_id === restaurant.id);
  }, [restaurant, tick]);

  // Orders for this restaurant
  const restaurantOrders = useMemo(() => {
    if (!restaurant) return [];
    const all = Store.getOrders();
    return all.filter((order) =>
      order.items.some(
        (it) => it.restaurant_id === restaurant.id || it.food_id && foods.some((f) => f.id === it.food_id)
      )
    );
  }, [restaurant, foods, tick]);

  // Food modal state
  const [isFoodModalOpen, setIsFoodModalOpen] = useState(false);
  const [editingFood, setEditingFood] = useState<Food | null>(null);
  const [foodName, setFoodName] = useState('');
  const [foodNameBn, setFoodNameBn] = useState('');
  const [foodPrice, setFoodPrice] = useState(150);
  const [foodDesc, setFoodDesc] = useState('');
  const [foodDescBn, setFoodDescBn] = useState('');
  const [foodCategoryId, setFoodCategoryId] = useState('cat-biryani');
  const [foodImageUrl, setFoodImageUrl] = useState('');
  const [foodImages, setFoodImages] = useState<string[]>([]);
  const [foodPrepTime, setFoodPrepTime] = useState('20-25 mins');
  const [foodAvailable, setFoodAvailable] = useState(true);

  // Profile edit state
  const [editName, setEditName] = useState(restaurant?.name || '');
  const [editNameBn, setEditNameBn] = useState(restaurant?.name_bn || '');
  const [editOwner, setEditOwner] = useState(restaurant?.owner_name || '');
  const [editPhone, setEditPhone] = useState(restaurant?.account_phone || '');
  const [editAddress, setEditAddress] = useState(restaurant?.address || '');
  const [editLat, setEditLat] = useState(restaurant?.latitude?.toString() || '22.2876');
  const [editLng, setEditLng] = useState(restaurant?.longitude?.toString() || '89.9610');
  const [profileMsg, setProfileMsg] = useState('');
  const [isLocating, setIsLocating] = useState(false);

  const categories = Store.getCategories();

  if (!restaurant) return null;

  const isPending = restaurant.approval_status === 'pending';
  const isApproved = restaurant.approval_status === 'approved' || !restaurant.approval_status;
  const isRejected = restaurant.approval_status === 'rejected';

  // Toggle restaurant open/closed status
  const handleToggleStoreOpen = () => {
    const updated: Restaurant = {
      ...restaurant,
      is_active: !restaurant.is_active,
    };
    Store.saveRestaurant(updated);
    setRestaurant(updated);
  };

  const handleLogout = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(RESTAURANT_SESSION_KEY);
    }
    setRestaurant(null);
    navigate('/restaurant/login');
  };

  // Open add food
  const handleOpenAddFood = () => {
    setEditingFood(null);
    setFoodName('');
    setFoodNameBn('');
    setFoodPrice(150);
    setFoodDesc('');
    setFoodDescBn('');
    setFoodCategoryId(categories[0]?.id || 'cat-biryani');
    setFoodImageUrl('');
    setFoodImages([]);
    setFoodPrepTime('20-25 mins');
    setFoodAvailable(true);
    setIsFoodModalOpen(true);
  };

  // Open edit food
  const handleOpenEditFood = (food: Food) => {
    setEditingFood(food);
    setFoodName(food.name);
    setFoodNameBn(food.name_bn);
    setFoodPrice(food.price);
    setFoodDesc(food.description || '');
    setFoodDescBn(food.description_bn || '');
    setFoodCategoryId(food.category_id);
    const imgs =
      food.images && food.images.length > 0
        ? food.images.filter(Boolean).slice(0, 4)
        : food.image_url
        ? [food.image_url]
        : [];
    setFoodImageUrl(imgs[0] || food.image_url || '');
    setFoodImages(imgs);
    setFoodPrepTime(food.preparation_time || '20-25 mins');
    setFoodAvailable(food.is_available);
    setIsFoodModalOpen(true);
  };

  // Save food
  const handleSaveFood = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanImgs = foodImages.filter(Boolean).slice(0, 4);
    const primaryImg =
      cleanImgs[0] ||
      foodImageUrl.trim() ||
      'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&auto=format&fit=crop&q=80';
    const finalImgs = cleanImgs.length > 0 ? cleanImgs : [primaryImg];

    const newFood: Food = {
      id: editingFood ? editingFood.id : `real-food-${Date.now()}`,
      restaurant_id: restaurant.id,
      category_id: foodCategoryId,
      name: foodName.trim() || foodNameBn.trim(),
      name_bn: foodNameBn.trim() || foodName.trim(),
      description: foodDesc.trim(),
      description_bn: foodDescBn.trim() || foodDesc.trim(),
      price: Number(foodPrice) || 0,
      image_url: primaryImg,
      images: finalImgs,
      is_available: foodAvailable,
      is_popular: editingFood ? Boolean(editingFood.is_popular) : false,
      popular_mode: editingFood?.popular_mode || 'auto',
      preparation_time: foodPrepTime.trim(),
      created_at: editingFood ? editingFood.created_at : new Date().toISOString(),
    };

    Store.saveFood(newFood, { actor: 'partner' });
    setIsFoodModalOpen(false);
  };

  // Quick toggle food availability
  const handleToggleFoodAvailable = (food: Food) => {
    Store.saveFood({
      ...food,
      is_available: !food.is_available,
    });
  };

  // Delete food
  const handleDeleteFood = (foodId: string) => {
    Store.deleteFood(foodId);
  };

  // Update order status
  const handleUpdateOrderStatus = (orderId: string, status: OrderStatus) => {
    Store.updateOrderStatus(orderId, status);
  };

  // Detect GPS in profile
  const handleDetectProfileGPS = async () => {
    setIsLocating(true);
    setProfileMsg('');
    try {
      const res = await requestDeviceLocation();
      if (res.success && res.coords) {
        setEditLat(res.coords.latitude.toFixed(6));
        setEditLng(res.coords.longitude.toFixed(6));
        setProfileMsg(
          lang === 'bn'
            ? '✅ আপনার দোকানের বর্তমান GPS পয়েন্ট পাওয়া গেছে।'
            : '✅ GPS coordinates captured!'
        );
      } else {
        alert(res.error || 'জিপিএস অবস্থান পাওয়া যায়নি।');
      }
    } finally {
      setIsLocating(false);
    }
  };

  // Save profile updates
  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg('');
    const updated: Restaurant = {
      ...restaurant,
      name: editName.trim() || restaurant.name,
      name_bn: editNameBn.trim() || restaurant.name_bn,
      owner_name: editOwner.trim() || restaurant.owner_name,
      account_phone: editPhone.trim() || restaurant.account_phone,
      address: editAddress.trim() || restaurant.address,
      latitude: parseFloat(editLat) || restaurant.latitude || 22.2876,
      longitude: parseFloat(editLng) || restaurant.longitude || 89.961,
    };
    Store.saveRestaurant(updated);
    setRestaurant(updated);
    setProfileMsg(
      lang === 'bn' ? '✅ প্রোফাইল সফলভাবে আপডেট হয়েছে।' : '✅ Profile saved successfully!'
    );
  };

  // Order stats
  const totalSales = restaurantOrders.reduce((acc, o) => {
    const restItems = o.items.filter(
      (it) => it.restaurant_id === restaurant.id || foods.some((f) => f.id === it.food_id)
    );
    const sum = restItems.reduce((s, it) => s + it.total_price, 0);
    return acc + sum;
  }, 0);

  const completedCount = restaurantOrders.filter((o) => o.status === 'delivered').length;
  const pendingCount = restaurantOrders.filter(
    (o) => o.status === 'pending' || o.status === 'confirmed' || o.status === 'preparing'
  ).length;

  return (
    <div className="min-h-screen bg-slate-50/70 pb-24 md:pb-12">
      {/* Top Partner Navbar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="p-2 rounded-xl hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer"
              title={lang === 'bn' ? 'হোমে যান' : 'Home'}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="w-10 h-10 rounded-xl bg-orange-100 text-[#FF6B1A] flex items-center justify-center font-bold">
              <StoreIcon className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold text-slate-900 truncate max-w-xs sm:max-w-md">
                  {lang === 'bn' ? restaurant.name_bn : restaurant.name}
                </h1>
                {isApproved && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold shrink-0">
                    {lang === 'bn' ? 'অনুমোদিত' : 'Approved'}
                  </span>
                )}
                {isPending && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold shrink-0">
                    {lang === 'bn' ? 'অপেক্ষমান' : 'Pending'}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                {restaurant.owner_name ? `মালিক: ${restaurant.owner_name} • ` : ''}
                {restaurant.address}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Store open toggle */}
            <button
              type="button"
              onClick={handleToggleStoreOpen}
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                restaurant.is_active
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border border-slate-300'
              }`}
            >
              <div
                className={`w-2 h-2 rounded-full ${
                  restaurant.is_active ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                }`}
              />
              <span>
                {restaurant.is_active
                  ? lang === 'bn'
                    ? 'দোকান খোলা'
                    : 'Store Open'
                  : lang === 'bn'
                  ? 'দোকান বন্ধ'
                  : 'Store Closed'}
              </span>
            </button>

            {/* View store as customer */}
            <button
              type="button"
              onClick={() => navigate(`/restaurant/${restaurant.id}`)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-[#FF6B1A] text-xs font-bold transition-colors cursor-pointer border border-orange-200"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {lang === 'bn' ? 'লাইভ পেজ দেখুন' : 'View Store'}
              </span>
            </button>

            {/* Logout */}
            <button
              type="button"
              onClick={handleLogout}
              className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
              title={lang === 'bn' ? 'লগআউট' : 'Logout'}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Status Notice Banner */}
        {isPending && (
          <div className="p-4 sm:p-5 rounded-3xl bg-amber-50 border border-amber-200/90 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5 animate-pulse" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-amber-900">
                  {lang === 'bn'
                    ? '🟡 আপনার রেস্তোরাঁ আবেদনটি পেঙ্গুফুড অ্যাডমিনের অনুমোদনের অপেক্ষায় আছে'
                    : '🟡 Restaurant Application Under Admin Review'}
                </h3>
                <p className="text-xs text-amber-800/90 mt-1 leading-relaxed">
                  {lang === 'bn'
                    ? 'অ্যাডমিন ভেরিফাই করে অনুমোদন (Approve) দিলে গ্রাহকদের অ্যাপে আপনার রেস্তোরাঁ ও মেন্যু প্রদর্শিত হবে। এর মধ্যেই আপনি নিচে "খাবার ও মেন্যু" ট্যাবে গিয়ে খাবার যোগ করে রাখতে পারেন।'
                    : 'Once PenguFood Admin reviews and approves your account, customers will be able to see and order from your store. You can add your dishes in the meantime.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('menu')}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0 shadow-xs cursor-pointer"
            >
              {lang === 'bn' ? 'মেন্যুতে খাবার যোগ করুন' : 'Add Food Items'}
            </button>
          </div>
        )}

        {isApproved && (
          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-4 shadow-2xs">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <p className="text-xs font-bold text-emerald-900">
                {lang === 'bn'
                  ? 'আপনার রেস্তোরাঁ পেঙ্গুফুড নেটওয়ার্কে সক্রিয় ও অনুমোদিত! গ্রাহকরা আপনার খাবার অর্ডার করতে পারছেন।'
                  : 'Your restaurant is approved and live on PenguFood! Customers can order now.'}
              </p>
            </div>
            <span className="text-[11px] text-emerald-700 font-semibold hidden md:inline">
              GPS: {restaurant.latitude?.toFixed(4)}, {restaurant.longitude?.toFixed(4)}
            </span>
          </div>
        )}

        {isRejected && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            <p className="text-xs font-bold text-rose-900">
              {lang === 'bn'
                ? 'রেস্টুরেন্ট আবেদনটি স্থগিত রয়েছে। সঠিক তথ্যের জন্য পেঙ্গুফুড অ্যাডমিন সাপোর্টে যোগাযোগ করুন।'
                : 'Application rejected or on hold. Please contact support.'}
            </p>
          </div>
        )}

        {/* KPI Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-bold">
                {lang === 'bn' ? 'মোট খাবার / মেন্যু' : 'Total Dishes'}
              </span>
              <UtensilsCrossed className="w-4 h-4 text-orange-500" />
            </div>
            <p className="text-2xl font-black text-slate-900">{foods.length}</p>
            <span className="text-[10px] text-slate-500">
              {foods.filter((f) => f.is_available).length} টি আইটেম উপলব্ধ
            </span>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-bold">
                {lang === 'bn' ? 'মোট প্রাপ্ত অর্ডার' : 'Total Orders'}
              </span>
              <ShoppingBag className="w-4 h-4 text-blue-500" />
            </div>
            <p className="text-2xl font-black text-slate-900">{restaurantOrders.length}</p>
            <span className="text-[10px] text-amber-600 font-bold">
              {pendingCount} টি অ্যাক্টিভ অর্ডার
            </span>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-bold">
                {lang === 'bn' ? 'ডেলিভারি সম্পন্ন' : 'Completed Orders'}
              </span>
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            </div>
            <p className="text-2xl font-black text-slate-900">{completedCount}</p>
            <span className="text-[10px] text-slate-500">সফল ডেলিভারি</span>
          </div>

          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-bold">
                {lang === 'bn' ? 'মোট বিক্রয় (Revenue)' : 'Total Sales'}
              </span>
              <DollarSign className="w-4 h-4 text-[#FF6B1A]" />
            </div>
            <p className="text-2xl font-black text-[#FF6B1A]">{formatPrice(totalSales)}</p>
            <span className="text-[10px] text-slate-500">গ্রাহকের অর্ডার মূল্য</span>
          </div>
        </div>

        {/* Navigation Tabs (Desktop & Tablet) */}
        <div className="hidden md:flex border-b border-slate-200 gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`pb-3 font-extrabold text-sm sm:text-base border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'orders'
                ? 'border-[#FF6B1A] text-[#FF6B1A]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>{lang === 'bn' ? 'আমার অর্ডারসমূহ' : 'Orders'}</span>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
              {restaurantOrders.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('menu')}
            className={`pb-3 font-extrabold text-sm sm:text-base border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'menu'
                ? 'border-[#FF6B1A] text-[#FF6B1A]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <UtensilsCrossed className="w-4 h-4" />
            <span>{lang === 'bn' ? 'খাবার ও মেন্যু তালিকা' : 'Dishes & Menu'}</span>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
              {foods.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`pb-3 font-extrabold text-sm sm:text-base border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
              activeTab === 'profile'
                ? 'border-[#FF6B1A] text-[#FF6B1A]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <MapPin className="w-4 h-4" />
            <span>{lang === 'bn' ? 'প্রোফাইল ও জিপিএস ম্যাপ' : 'Profile & GPS'}</span>
          </button>
        </div>

        {/* ================= TAB 1: ORDERS ================= */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900">
                {lang === 'bn' ? 'রেস্তোরাঁর ইনকামিং অর্ডার' : 'Incoming Restaurant Orders'}
              </h2>
              <span className="text-xs text-slate-500">
                স্বয়ংক্রিয়ভাবে রিয়েল-টাইমে আপডেট হচ্ছে
              </span>
            </div>

            {restaurantOrders.length === 0 ? (
              <div className="bg-white rounded-3xl p-10 text-center border border-slate-200">
                <ShoppingBag className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <h3 className="text-sm font-bold text-slate-700">
                  {lang === 'bn' ? 'এখনো কোনো অর্ডার আসেনি' : 'No orders received yet'}
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  {lang === 'bn'
                    ? 'গ্রাহকরা আপনার খাবার অর্ডার করার সাথে সাথে এখানে বিস্তারিত দেখা যাবে।'
                    : 'Customer orders containing your food items will appear here.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {restaurantOrders.map((order) => {
                  const myItems = order.items.filter(
                    (it) => it.restaurant_id === restaurant.id || foods.some((f) => f.id === it.food_id)
                  );
                  const myItemsTotal = myItems.reduce((acc, it) => acc + it.total_price, 0);

                  return (
                    <div
                      key={order.id}
                      className="bg-white rounded-3xl p-5 border border-slate-200 shadow-xs space-y-4 hover:border-orange-200 transition-all"
                    >
                      <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-black text-slate-900">
                              #{order.order_code}
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold capitalize ${
                                order.status === 'delivered'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : order.status === 'preparing'
                                  ? 'bg-amber-100 text-amber-800'
                                  : order.status === 'ready'
                                  ? 'bg-blue-100 text-blue-800'
                                  : order.status === 'cancelled'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-orange-100 text-[#FF6B1A]'
                              }`}
                            >
                              {order.status}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-500 block mt-0.5">
                            {new Date(order.created_at).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>

                        <div className="text-right">
                          <span className="text-base font-black text-[#FF6B1A]">
                            {formatPrice(myItemsTotal)}
                          </span>
                          <span className="text-[10px] text-slate-400 block">আমার খাবার মূল্য</span>
                        </div>
                      </div>

                      {/* Customer & Location */}
                      <div className="space-y-1.5 text-xs text-slate-700 bg-slate-50/70 p-3 rounded-2xl">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900">{order.customer_name}</span>
                          <a
                            href={`tel:${order.customer_phone}`}
                            className="text-[#FF6B1A] font-bold hover:underline flex items-center gap-1"
                          >
                            <Phone className="w-3 h-3" />
                            {order.customer_phone}
                          </a>
                        </div>
                        <p className="text-[11px] text-slate-600">
                          {order.delivery_address} ({order.delivery_area})
                        </p>

                        {/* Customer Distance in KM */}
                        {order.distance_km ? (
                          <div className="flex items-center gap-1.5 text-emerald-700 font-extrabold text-[11px] pt-1">
                            <Navigation className="w-3.5 h-3.5" />
                            <span>রেস্তোরাঁ থেকে দূরত্ব: {order.distance_km} কিমি (KM)</span>
                          </div>
                        ) : null}

                        {(() => {
                          const coords = extractOrderCoordinates(order);
                          const coordStr = coords
                            ? formatGoogleMapsCoords(coords.latitude, coords.longitude)
                            : '';
                          const mapUrl = getGoogleMapsSearchUrl(
                            coords?.latitude,
                            coords?.longitude,
                            order.live_location_url
                          );
                          if (!coordStr && !mapUrl) return null;
                          return (
                            <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
                              {coordStr && (
                                <button
                                  type="button"
                                  onClick={() => navigator.clipboard?.writeText(coordStr)}
                                  className="px-2 py-1 rounded-lg bg-white hover:bg-orange-50 border border-slate-200 hover:border-orange-300 text-[11px] font-mono font-bold text-slate-800 flex items-center gap-1.5 cursor-pointer"
                                  title="কোঅর্ডিনেট কপি করুন"
                                >
                                  <Copy className="w-3 h-3 text-[#FF6B1A]" />
                                  <span>{coordStr}</span>
                                </button>
                              )}
                              {mapUrl && (
                                <a
                                  href={mapUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline"
                                >
                                  <MapPin className="w-3.5 h-3.5" />
                                  <span>ম্যাপে দেখুন</span>
                                </a>
                              )}
                            </div>
                          );
                        })()}
                      </div>

                      {/* Dishes in this order */}
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider block">
                          খাবারের তালিকা:
                        </span>
                        {myItems.map((it, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between text-xs py-1 border-b border-slate-50 last:border-0"
                          >
                            <span className="font-semibold text-slate-800">
                              {it.quantity}x {lang === 'bn' ? it.food_name_bn : it.food_name}
                              {it.portion_size ? ` (${it.portion_size})` : ''}
                            </span>
                            <span className="font-bold text-slate-900">
                              {formatPrice(it.total_price)}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* Quick Status Workflow */}
                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                        {order.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateOrderStatus(order.id, 'preparing')}
                            className="flex-1 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer"
                          >
                            রান্না শুরু করুন (Preparing)
                          </button>
                        )}
                        {order.status === 'preparing' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateOrderStatus(order.id, 'ready')}
                            className="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                          >
                            ডেলিভারির জন্য প্রস্তুত (Ready)
                          </button>
                        )}
                        {order.status === 'ready' && (
                          <span className="text-xs font-bold text-blue-700 py-1">
                            রাইডার পিকআপের অপেক্ষায়...
                          </span>
                        )}
                        {order.status === 'delivered' && (
                          <span className="text-xs font-bold text-emerald-700 py-1">
                            ✅ ডেলিভারি সম্পন্ন হয়েছে
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 2: MENU & DISHES ================= */}
        {activeTab === 'menu' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {lang === 'bn' ? 'মেন্যু ও খাবার তালিকা' : 'Food Dishes & Menu'}
                </h2>
                <p className="text-xs text-slate-500">
                  {lang === 'bn'
                    ? 'আপনার রেস্টুরেন্টের সব খাবারের দাম ও প্রাপ্যতা পরিচালনা করুন'
                    : 'Manage dish pricing and active availability'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenAddFood}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-extrabold transition-all shadow-md shadow-orange-500/20 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{lang === 'bn' ? 'নতুন খাবার যোগ করুন' : 'Add New Dish'}</span>
              </button>
            </div>

            {foods.length === 0 ? (
              <div className="bg-white rounded-3xl p-10 text-center border border-slate-200">
                <UtensilsCrossed className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <h3 className="text-sm font-bold text-slate-700">
                  {lang === 'bn' ? 'কোনো খাবার যোগ করা হয়নি' : 'No food dishes yet'}
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto mb-4">
                  {lang === 'bn'
                    ? 'আপনার রেস্টুরেন্টের আকর্ষণীয় খাবারগুলো সহজে যুক্ত করুন।'
                    : 'Click button above to add dishes to your restaurant menu.'}
                </p>
                <button
                  type="button"
                  onClick={handleOpenAddFood}
                  className="px-4 py-2 rounded-xl bg-[#FF6B1A] text-white text-xs font-bold cursor-pointer"
                >
                  খাবার যোগ করুন
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {foods.map((food) => (
                  <div
                    key={food.id}
                    className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:border-orange-200 transition-all flex flex-col"
                  >
                    <div className="relative h-36 bg-slate-100 overflow-hidden">
                      <img
                        src={food.image_url}
                        alt={food.name}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleFoodAvailable(food)}
                          className={`px-2 py-1 rounded-full text-[10px] font-extrabold backdrop-blur-md cursor-pointer transition-all ${
                            food.is_available
                              ? 'bg-emerald-500/90 text-white'
                              : 'bg-rose-500/90 text-white'
                          }`}
                        >
                          {food.is_available ? 'উপলব্ধ (Available)' : 'স্টক আউট (Stock Out)'}
                        </button>
                      </div>
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-extrabold text-slate-900">
                            {lang === 'bn' ? food.name_bn : food.name}
                          </h3>
                          <span className="text-sm font-black text-[#FF6B1A] shrink-0">
                            {formatPrice(food.price)}
                          </span>
                        </div>
                        {food.description_bn && (
                          <p className="text-xs text-slate-500 line-clamp-2 mt-1">
                            {food.description_bn}
                          </p>
                        )}
                        <span className="text-[10px] text-slate-400 block mt-1">
                          ⏱️ প্রস্তুত সময়: {food.preparation_time || '২০-২৫ মিনিট'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => handleToggleFoodAvailable(food)}
                          className="text-xs font-bold text-slate-600 hover:text-[#FF6B1A] cursor-pointer"
                        >
                          {food.is_available ? 'স্টক আউট করুন' : 'উপলব্ধ করুন'}
                        </button>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenEditFood(food)}
                            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                            title="Edit"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteFood(food.id)}
                            className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500 cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 3: PROFILE & GPS ================= */}
        {activeTab === 'profile' && (
          <div className="max-w-2xl bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xs space-y-6">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                {lang === 'bn' ? 'রেস্তোরাঁ প্রোফাইল ও জিপিএস অবস্থান' : 'Restaurant Profile & GPS'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === 'bn'
                  ? 'গ্রাহক যখন অর্ডার করে, এই জিপিএস পয়েন্ট থেকে ম্যাপে দূরত্বের কিমি (KM) হিসাব হয়।'
                  : 'GPS location is used to calculate customer delivery distance and fees.'}
              </p>
            </div>

            {profileMsg && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                {profileMsg}
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    রেস্তোরাঁর নাম (বাংলা)
                  </label>
                  <input
                    type="text"
                    required
                    value={editNameBn}
                    onChange={(e) => setEditNameBn(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    রেস্তোরাঁর নাম (English)
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    মালিকের নাম
                  </label>
                  <input
                    type="text"
                    value={editOwner}
                    onChange={(e) => setEditOwner(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    মোবাইল নম্বর
                  </label>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  বিস্তারিত ঠিকানা
                </label>
                <input
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              {/* GPS Settings Box */}
              <div className="p-4 rounded-2xl bg-orange-50/70 border border-orange-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#FF6B1A]" />
                    <span className="text-xs font-extrabold text-slate-900">
                      জিপিএস লোকেশন স্থানাঙ্ক (Coordinates)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleDetectProfileGPS}
                    disabled={isLocating}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FF6B1A] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    <Navigation className={`w-3.5 h-3.5 ${isLocating ? 'animate-spin' : ''}`} />
                    <span>{isLocating ? 'ট্র্যাক হচ্ছে...' : 'বর্তমান জিপিএস সনাক্ত করুন'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Latitude
                    </label>
                    <input
                      type="text"
                      value={editLat}
                      onChange={(e) => setEditLat(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Longitude
                    </label>
                    <input
                      type="text"
                      value={editLng}
                      onChange={(e) => setEditLng(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono bg-white"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white font-extrabold text-sm transition-all shadow-md shadow-orange-500/20 cursor-pointer"
              >
                সংরক্ষণ করুন (Save Profile)
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Food Add / Edit Modal */}
      {isFoodModalOpen && (
        <div
          onClick={() => setIsFoodModalOpen(false)}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-lg rounded-3xl overflow-hidden shadow-2xl border border-slate-200 animate-in fade-in"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-orange-50/50">
              <h3 className="text-base font-extrabold text-slate-900">
                {editingFood
                  ? lang === 'bn'
                    ? 'খাবার সম্পাদন করুন'
                    : 'Edit Dish'
                  : lang === 'bn'
                  ? 'নতুন খাবার যোগ করুন'
                  : 'Add New Dish'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFoodModalOpen(false)}
                className="p-1 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveFood} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    খাবারের নাম (বাংলা) *
                  </label>
                  <input
                    type="text"
                    required
                    value={foodNameBn}
                    onChange={(e) => setFoodNameBn(e.target.value)}
                    placeholder="যেমন: স্পেশাল মাটন বিরিয়ানি"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    খাবারের নাম (English) *
                  </label>
                  <input
                    type="text"
                    required
                    value={foodName}
                    onChange={(e) => setFoodName(e.target.value)}
                    placeholder="e.g. Special Mutton Biryani"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    মূল্য (৳) *
                  </label>
                  <input
                    type="number"
                    required
                    value={foodPrice}
                    onChange={(e) => setFoodPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold text-[#FF6B1A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    ক্যাটাগরি
                  </label>
                  <select
                    value={foodCategoryId}
                    onChange={(e) => setFoodCategoryId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {lang === 'bn' ? c.name_bn : c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200/80">
                <MultiDirectImageUpload
                  images={foodImages}
                  onChange={(imgs) => {
                    setFoodImages(imgs);
                    setFoodImageUrl(imgs[0] || '');
                  }}
                  maxImages={4}
                  label="খাবারের ছবি আপলোড করুন (সরাসরি সর্বোচ্চ ৪টি ছবি)"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  সংক্ষিপ্ত বর্ণনা
                </label>
                <textarea
                  rows={2}
                  value={foodDescBn}
                  onChange={(e) => setFoodDescBn(e.target.value)}
                  placeholder="উপাদান ও বৈশিষ্ট্য..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-xs font-bold text-slate-800">
                  খাবারটি এখন তৈরি করা সম্ভব (Available)?
                </span>
                <button
                  type="button"
                  onClick={() => setFoodAvailable(!foodAvailable)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
                    foodAvailable ? 'bg-emerald-500 text-white' : 'bg-slate-300 text-slate-700'
                  }`}
                >
                  {foodAvailable ? 'হ্যাঁ, স্টকে আছে' : 'না, স্টক আউট'}
                </button>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsFoodModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#FF6B1A] text-white text-xs font-bold shadow-xs cursor-pointer hover:bg-[#E85B0D]"
                >
                  {editingFood ? 'আপডেট করুন' : 'যোগ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Mobile Fixed Bottom Navigation */}
      <nav
        aria-label={lang === 'bn' ? 'রেস্তোরাঁ নেভিগেশন' : 'Restaurant Navigation'}
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-2px_10px_rgba(0,0,0,0.06)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-3 h-15 max-w-md mx-auto">
          {[
            {
              id: 'orders' as const,
              label: lang === 'bn' ? 'অর্ডার' : 'Orders',
              icon: ShoppingBag,
              badge: pendingCount > 0 ? pendingCount : null,
            },
            {
              id: 'menu' as const,
              label: lang === 'bn' ? 'মেন্যু' : 'Menu',
              icon: UtensilsCrossed,
              badge: foods.length > 0 ? foods.length : null,
            },
            {
              id: 'profile' as const,
              label: lang === 'bn' ? 'প্রোফাইল' : 'Profile',
              icon: MapPin,
              badge: null,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  if (typeof window !== 'undefined') {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
                className={`min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-1 py-1 transition-colors cursor-pointer relative focus-visible:outline-2 focus-visible:outline-[#FF6B1A] ${
                  isActive
                    ? 'text-[#FF6B1A] font-bold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {isActive && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-[#FF6B1A] rounded-b-full" />
                )}
                <div className="relative">
                  <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.4]' : 'stroke-2'}`} />
                  {typeof tab.badge === 'number' && (
                    <span className="absolute -top-1.5 -right-2 bg-[#FF6B1A] text-white text-[10px] font-bold font-mono tabular-nums px-1 min-w-4 h-4 rounded-full flex items-center justify-center border border-white">
                      {tab.badge > 99 ? '99+' : tab.badge}
                    </span>
                  )}
                </div>
                <span className="text-[11px] leading-none whitespace-nowrap shrink-0">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
