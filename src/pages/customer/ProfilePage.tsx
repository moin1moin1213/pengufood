import {
  CheckCircle2,
  Clock,
  Heart,
  LogIn,
  LogOut,
  MapPin,
  Minus,
  Package,
  Phone,
  Plus,
  Shield,
  Store as StoreIcon,
  Trash2,
  User,
  Utensils,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useFavorites } from '../../context/FavoritesContext';
import { useLanguage } from '../../context/LanguageContext';
import { MATHBARIA_DELIVERY_AREAS, Store, subscribeToStore } from '../../services/store';

interface ProfilePageProps {
  navigate: (route: string) => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({ navigate }) => {
  const { lang, t, formatPrice } = useLanguage();
  const { currentUser, isLoggedIn, isAdmin, loginCustomer, registerCustomer, logout, updateCurrentUser } =
    useAuth();
  const { favoriteFoods, favoriteCount, removeFavorite } = useFavorites();
  const { addToCart, updateQuantity, getItemQuantity } = useCart();
  const [, setTick] = useState(0);

  useEffect(() => {
    const unsub = subscribeToStore(() => {
      setTick((prev) => prev + 1);
    });
    return () => unsub();
  }, []);

  // Active section tab when logged in
  const [activeTab, setActiveTab] = useState<'favorites' | 'info'>('favorites');

  // Auth form states if not logged in
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [area, setArea] = useState(MATHBARIA_DELIVERY_AREAS[0].name_bn);
  const [errorMsg, setErrorMsg] = useState('');
  const [showGuestFavorites, setShowGuestFavorites] = useState(false);

  // Profile edit state
  const [editName, setEditName] = useState(currentUser?.full_name || '');
  const [editAddress, setEditAddress] = useState(currentUser?.address || '');
  const [editArea, setEditArea] = useState(currentUser?.delivery_area || MATHBARIA_DELIVERY_AREAS[0].name_bn);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const orders = Store.getOrders();
  const customerOrdersCount = orders.filter(
    (o) => o.customer_id === currentUser?.id || o.customer_phone === currentUser?.phone
  ).length;

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (authMode === 'login') {
      const res = loginCustomer(phone);
      if (!res.success) {
        setErrorMsg(res.message || 'Login failed');
      }
    } else {
      const res = registerCustomer(name, phone, address, area);
      if (!res.success) {
        setErrorMsg(res.message || 'Registration failed');
      }
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateCurrentUser({
      full_name: editName.trim(),
      address: editAddress.trim(),
      delivery_area: editArea,
    });
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  // Render favorite food item card
  const renderFavoriteItem = (food: typeof favoriteFoods[0]) => {
    const displayName = lang === 'bn' ? food.name_bn : food.name;
    const displayDesc = lang === 'bn' ? food.description_bn : food.description;
    const restaurant = Store.getRestaurantById(food.restaurant_id);
    const restaurantName = restaurant
      ? lang === 'bn'
        ? restaurant.name_bn
        : restaurant.name
      : '';
    const quantity = getItemQuantity(food.id);

    return (
      <div
        key={food.id}
        className="p-4 rounded-xl border border-slate-200/90 bg-white hover:border-slate-300 hover:shadow-sm transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
      >
        <div className="flex items-center gap-3.5 min-w-0 w-full sm:w-auto">
          {/* Thumbnail */}
          <div className="relative w-18 h-18 sm:w-20 sm:h-20 rounded-xl bg-slate-100 overflow-hidden shrink-0 border border-slate-100">
            {food.image_url ? (
              <img
                src={food.image_url}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-orange-50 text-[#FF6B1A]">
                <Utensils className="w-6 h-6" />
              </div>
            )}
            {!food.is_available && (
              <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center">
                <span className="text-[9px] font-bold text-white uppercase px-1 py-0.5 bg-red-600 rounded">
                  {t('food.out_of_stock')}
                </span>
              </div>
            )}
          </div>

          {/* Details */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-0.5">
              {restaurant && (
                <button
                  type="button"
                  onClick={() => navigate(`/menu?restaurant=${food.restaurant_id}`)}
                  className="truncate text-[#FF6B1A] hover:underline font-semibold flex items-center gap-1"
                  title="Filter restaurant"
                >
                  <StoreIcon className="w-3 h-3 shrink-0" />
                  <span className="truncate">{restaurantName}</span>
                </button>
              )}
              {food.preparation_time && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="flex items-center gap-1 shrink-0 font-mono text-[11px]">
                    <Clock className="w-3 h-3 text-slate-400" />
                    {food.preparation_time}
                  </span>
                </>
              )}
            </div>

            <h4 className="text-sm sm:text-base font-bold text-slate-900 truncate">
              {displayName}
            </h4>
            <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
              {displayDesc}
            </p>

            <div className="mt-1.5 flex items-center gap-3">
              <span className="text-sm font-bold text-[#FF6B1A] font-mono tabular-nums">
                {formatPrice(food.price)}
              </span>
              {food.is_popular && (
                <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded">
                  {t('food.popular')}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Action Buttons: Add to Cart / Reorder + Remove */}
        <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 shrink-0">
          {food.is_available ? (
            quantity > 0 ? (
              <div className="flex items-center gap-2 bg-slate-100 px-2 py-1 rounded-lg">
                <button
                  onClick={() => updateQuantity(food.id, quantity - 1)}
                  className="w-7 h-7 rounded bg-white text-slate-700 hover:text-red-600 shadow-xs flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-bold font-mono min-w-4 text-center">
                  {quantity}
                </span>
                <button
                  onClick={() => addToCart(food, 1)}
                  className="w-7 h-7 rounded bg-[#FF6B1A] text-white hover:bg-[#E85B0D] shadow-xs flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => addToCart(food, 1)}
                className="px-3.5 py-2 rounded-lg bg-[#FF6B1A] hover:bg-[#E85B0D] active:scale-95 text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-xs whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'অর্ডার করুন' : 'Reorder / Add'}</span>
              </button>
            )
          ) : (
            <span className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-400 text-xs font-medium">
              {t('food.out_of_stock')}
            </span>
          )}

          {/* Remove from favorites */}
          <button
            onClick={() => removeFavorite(food.id)}
            className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer"
            title={lang === 'bn' ? 'পছন্দের তালিকা থেকে সরান' : 'Remove from favorites'}
            aria-label="Remove favorite"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  };

  if (!isLoggedIn || !currentUser) {
    return (
      <div className="min-h-screen bg-slate-50/70 pb-24 md:pb-16 pt-8">
        <div className="max-w-md mx-auto px-4 space-y-6">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 rounded-full bg-orange-100/80 text-[#FF6B1A] flex items-center justify-center mx-auto shadow-2xs">
              <User className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-extrabold text-[#202124]">
              {authMode === 'login' ? 'গ্রাহক লগইন' : 'নতুন একাউন্ট তৈরি'}
            </h1>
            <p className="text-xs text-slate-500">
              {lang === 'bn'
                ? 'আপনার মোবাইল নম্বর দিয়ে সহজেই যুক্ত হোন'
                : 'Connect with your mobile number'}
            </p>
          </div>

          {/* Guest favorites prompt banner if any */}
          {favoriteCount > 0 && (
            <div className="bg-rose-50 border border-rose-200/80 rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-rose-700 font-bold text-xs">
                  <Heart className="w-4 h-4 fill-rose-500 text-rose-500" />
                  <span>
                    {favoriteCount} {t('favorites.count_label')}
                  </span>
                </div>
                <button
                  onClick={() => setShowGuestFavorites(!showGuestFavorites)}
                  className="text-xs font-semibold text-rose-600 hover:underline"
                >
                  {showGuestFavorites ? (lang === 'bn' ? 'লুকান' : 'Hide') : (lang === 'bn' ? 'তালিকায় দেখুন' : 'View List')}
                </button>
              </div>
              <p className="text-[11px] text-rose-800 leading-relaxed">
                {lang === 'bn'
                  ? 'আপনার পছন্দের খাবারগুলো নিরাপদে সংরক্ষণ ও সকল ডিভাইসে পেতে এখনই লগইন বা একাউন্ট খুলুন।'
                  : 'Log in or sign up to permanently sync your saved favorites across all your devices.'}
              </p>

              {showGuestFavorites && (
                <div className="pt-2 space-y-2">
                  {favoriteFoods.map((f) => renderFavoriteItem(f))}
                </div>
              )}
            </div>
          )}

          <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
            {/* Tabs */}
            <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl text-xs font-semibold">
              <button
                onClick={() => {
                  setAuthMode('login');
                  setErrorMsg('');
                }}
                className={`py-2 rounded-lg transition-all ${
                  authMode === 'login' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                }`}
              >
                লগইন (Login)
              </button>
              <button
                onClick={() => {
                  setAuthMode('signup');
                  setErrorMsg('');
                }}
                className={`py-2 rounded-lg transition-all ${
                  authMode === 'signup' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                }`}
              >
                রেজিস্ট্রেশন (Sign Up)
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs font-medium">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-3">
              {authMode === 'signup' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {t('checkout.name')}
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="মঈন ফরাজী / Moin Farazi"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {t('checkout.phone')}
                </label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01813097020"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
              </div>

              {authMode === 'signup' && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {t('checkout.delivery_area')}
                    </label>
                    <select
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                    >
                      {MATHBARIA_DELIVERY_AREAS.map((a) => (
                        <option key={a.id} value={lang === 'bn' ? a.name_bn : a.name}>
                          {lang === 'bn' ? a.name_bn : a.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {t('checkout.address')}
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="রোড নং, বাড়ি নং, ল্যান্ডমার্ক..."
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-2 mt-4 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>{authMode === 'login' ? 'লগইন করুন' : 'একাউন্ট খুলুন'}</span>
              </button>
            </form>
          </div>

          <div className="p-4 bg-slate-100 rounded-xl text-center text-xs text-slate-500">
            <span>আপনি কি রেস্তোরাঁ অ্যাডমিন? </span>
            <button
              onClick={() => navigate('/admin/login')}
              className="font-bold text-[#FF6B1A] hover:underline cursor-pointer"
            >
              অ্যাডমিন পোর্টাল
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/70 pb-24 md:pb-16 pt-6">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Page Top Title & Logout */}
        <div className="flex items-center justify-between">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#202124]">
            {t('nav.profile')}
          </h1>
          <button
            onClick={logout}
            className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t('nav.logout')}</span>
          </button>
        </div>

        {/* User Stats Card */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-orange-100 text-[#FF6B1A] flex items-center justify-center text-xl font-bold font-mono">
              {currentUser.full_name.charAt(0)}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">{currentUser.full_name}</h2>
                {isAdmin && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#202124] text-white">
                    ADMIN
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 font-mono mt-0.5">{currentUser.phone}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
            {/* Orders Count Badge */}
            <button
              onClick={() => navigate('/orders')}
              className="bg-slate-50 hover:bg-slate-100 p-2.5 rounded-xl border border-slate-200/80 text-center flex-1 sm:flex-initial min-w-24 transition-colors cursor-pointer"
              title="View all past orders"
            >
              <span className="text-[11px] text-slate-500 block">মোট অর্ডার</span>
              <span className="text-base font-bold text-[#FF6B1A] font-mono">
                {customerOrdersCount}
              </span>
            </button>

            {/* Favorite Items Count Badge */}
            <button
              onClick={() => setActiveTab('favorites')}
              className={`p-2.5 rounded-xl border text-center flex-1 sm:flex-initial min-w-24 transition-colors cursor-pointer ${
                activeTab === 'favorites'
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : 'bg-slate-50 hover:bg-slate-100 border-slate-200/80 text-slate-700'
              }`}
              title="View favorite dishes"
            >
              <span className="text-[11px] block">পছন্দের পদ</span>
              <span className="text-base font-bold text-rose-500 font-mono flex items-center justify-center gap-1">
                <Heart className="w-3.5 h-3.5 fill-rose-500" />
                {favoriteCount}
              </span>
            </button>

            {isAdmin && (
              <button
                onClick={() => navigate('/admin')}
                className="px-3.5 py-3 rounded-xl bg-[#202124] text-white text-xs font-bold hover:bg-slate-800 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>ড্যাশবোর্ড</span>
              </button>
            )}
          </div>
        </div>

        {/* Segmented Section Switcher */}
        <div className="grid grid-cols-2 p-1 bg-white border border-slate-200/90 rounded-xl shadow-2xs text-xs font-bold">
          <button
            onClick={() => setActiveTab('favorites')}
            className={`py-2.5 rounded-lg flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === 'favorites'
                ? 'bg-[#FF6B1A] text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${activeTab === 'favorites' ? 'fill-white' : 'text-rose-500'}`} />
            <span>{t('favorites.tab_favorites')}</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                activeTab === 'favorites' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {favoriteCount}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('info')}
            className={`py-2.5 rounded-lg flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === 'info'
                ? 'bg-[#FF6B1A] text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>{t('favorites.tab_profile')}</span>
          </button>
        </div>

        {/* Tab 1: Favorite Dishes List for Instant Reordering */}
        {activeTab === 'favorites' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Heart className="w-4 h-4 fill-rose-500 text-rose-500" />
                  <span>{t('favorites.title')}</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t('favorites.subtitle')}
                </p>
              </div>

              {favoriteCount > 0 && (
                <button
                  onClick={() => navigate('/menu')}
                  className="text-xs font-semibold text-[#FF6B1A] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>আরও খাবার খুঁজুন</span>
                  <span>→</span>
                </button>
              )}
            </div>

            {favoriteFoods.length > 0 ? (
              <div className="space-y-3">
                {favoriteFoods.map((food) => renderFavoriteItem(food))}
              </div>
            ) : (
              <div className="bg-white p-10 rounded-2xl border border-slate-200/90 text-center space-y-3 shadow-2xs">
                <div className="w-14 h-14 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center mx-auto">
                  <Heart className="w-7 h-7" />
                </div>
                <h4 className="text-base font-bold text-slate-800">
                  {t('favorites.empty_title')}
                </h4>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  {t('favorites.empty_desc')}
                </p>
                <div className="pt-2">
                  <button
                    onClick={() => navigate('/menu')}
                    className="px-5 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold transition-all shadow-xs cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Utensils className="w-4 h-4" />
                    <span>{t('favorites.browse_menu')}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Profile & Saved Delivery Address */}
        {activeTab === 'info' && (
          <div className="space-y-4">
            <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
              <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
                সংরক্ষিত ঠিকানা ও তথ্য হালনাগাদ
              </h3>

              {savedSuccess && (
                <div className="p-3 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>তথ্য সফলভাবে সংরক্ষিত হয়েছে!</span>
                </div>
              )}

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {t('checkout.name')}
                  </label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    ডিফল্ট ডেলিভারি এলাকা (Mathbaria Area)
                  </label>
                  <select
                    value={editArea}
                    onChange={(e) => setEditArea(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  >
                    {MATHBARIA_DELIVERY_AREAS.map((a) => (
                      <option key={a.id} value={lang === 'bn' ? a.name_bn : a.name}>
                        {lang === 'bn' ? a.name_bn : a.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {t('checkout.address')}
                  </label>
                  <textarea
                    rows={2}
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>

                <button
                  type="submit"
                  className="py-2.5 px-5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                >
                  তথ্য সংরক্ষণ করুন
                </button>
              </form>
            </div>

            {/* Quick History Button */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Package className="w-5 h-5 text-[#FF6B1A]" />
                <div>
                  <h4 className="text-xs sm:text-sm font-bold text-slate-800">অর্ডার হিস্ট্রি ও ট্র্যাকিং</h4>
                  <p className="text-[11px] text-slate-400">পূর্বের সকল খাবারের বিবরণ দেখুন</p>
                </div>
              </div>
              <button
                onClick={() => navigate('/orders')}
                className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
              >
                অর্ডার দেখুন
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
