import {
  ArrowRight,
  Bike,
  CheckCircle2,
  Info,
  MapPin,
  Minus,
  Plus,
  ShoppingBag,
  Store as StoreIcon,
  Tag,
  Ticket,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../context/LanguageContext';
import { MATHBARIA_DELIVERY_AREAS, Store } from '../../services/store';

interface CartPageProps {
  navigate: (route: string) => void;
}

export const CartPage: React.FC<CartPageProps> = ({ navigate }) => {
  const { lang, t, formatPrice } = useLanguage();
  const {
    items,
    subtotal,
    deliveryFee,
    discountAmount,
    grandTotal,
    selectedCity,
    setSelectedCity,
    activeCities,
    availableAreas,
    selectedArea,
    setSelectedArea,
    vehiclePreference,
    setVehiclePreference,
    appliedPromo,
    applyPromoCode,
    removePromoCode,
    updateQuantity,
    removeFromCart,
    clearCart,
  } = useCart();

  const [promoInput, setPromoInput] = useState('');
  const [promoMsg, setPromoMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const availablePromos = Store.getPromotions().filter((p) => p.is_active);

  const handleApplyPromo = (codeToUse?: string) => {
    const raw = (codeToUse ?? promoInput).trim();
    if (!raw) return;
    const ok = applyPromoCode(raw);
    setPromoMsg({
      type: ok ? 'ok' : 'err',
      text: ok
        ? lang === 'bn'
          ? 'কুপন কোড সফলভাবে যুক্ত হয়েছে!'
          : 'Promo code applied successfully!'
        : lang === 'bn'
        ? 'অকার্যকর কুপন কোড বা ন্যূনতম অর্ডার পূর্ণ হয়নি।'
        : 'Invalid promo code or minimum order not met.',
    });
    if (ok) {
      setPromoInput('');
    }
  };

  if (items.length === 0) {
    return (
      <div className="min-h-[75vh] flex flex-col items-center justify-center p-4 text-center">
        <div className="w-20 h-20 rounded-full bg-orange-50 text-[#FF6B1A] flex items-center justify-center mb-4">
          <ShoppingBag className="w-10 h-10" />
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-[#202124]">
          {t('cart.empty_title')}
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 mt-2 max-w-sm">
          {t('cart.empty_subtitle')}
        </p>
        <button
          onClick={() => navigate('/menu')}
          className="mt-6 px-6 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-semibold transition-all shadow-sm flex items-center gap-2 cursor-pointer"
        >
          <Utensils className="w-4 h-4" />
          <span>{t('cart.browse_food')}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/70 pb-24 md:pb-16 pt-6">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Title */}
        <div className="flex items-center justify-between">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#202124]">
            {t('cart.title')}
          </h1>
          <button
            onClick={clearCart}
            className="text-xs text-red-600 hover:text-red-700 font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t('cart.clear')}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Cart Items List */}
          <div className="md:col-span-7 space-y-3">
            {items.map(({ food, quantity, portion_size, special_note }) => {
              const displayName = lang === 'bn' ? food.name_bn : food.name;
              const rest = Store.getRestaurantById(food.restaurant_id);
              const restName = rest ? (lang === 'bn' ? rest.name_bn : rest.name) : '';
              return (
                <div
                  key={food.id}
                  className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-2xs flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={food.image_url}
                      alt={displayName}
                      className="w-16 h-16 rounded-lg object-cover bg-slate-100 shrink-0"
                    />
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-[#202124] line-clamp-1">
                        {displayName}
                      </h4>
                      {restName && (
                        <p className="text-[11px] font-semibold text-[#FF6B1A] truncate max-w-44 flex items-center gap-1">
                          <StoreIcon className="w-3 h-3 shrink-0" />
                          <span className="truncate">{restName}</span>
                        </p>
                      )}
                      {portion_size && (
                        <span className="inline-block mt-0.5 mr-1.5 px-1.5 py-0.5 rounded bg-orange-50 text-[#FF6B1A] border border-orange-200 text-[10px] font-bold">
                          {portion_size}
                        </span>
                      )}
                      <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        {formatPrice(food.price)} × {quantity}{' '}
                        <span className="font-bold text-[#FF6B1A]">
                          = {formatPrice(food.price * quantity)}
                        </span>
                      </p>
                      {special_note && (
                        <p className="text-[11px] text-slate-500 italic truncate max-w-52 mt-0.5">
                          &ldquo;{special_note}&rdquo;
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Quantity Stepper & Remove */}
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
                      <button
                        onClick={() => updateQuantity(food.id, quantity - 1)}
                        className="w-6 h-6 rounded bg-white text-slate-700 hover:text-red-600 shadow-2xs flex items-center justify-center transition-colors cursor-pointer"
                        aria-label="Decrease"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-bold font-mono min-w-5 text-center">
                        {quantity}
                      </span>
                      <button
                        onClick={() => updateQuantity(food.id, quantity + 1)}
                        className="w-6 h-6 rounded bg-[#FF6B1A] text-white hover:bg-[#E85B0D] shadow-2xs flex items-center justify-center transition-colors cursor-pointer"
                        aria-label="Increase"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <button
                      onClick={() => removeFromCart(food.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                      title="Remove"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Delivery, Promo Code & Order Summary Sidebar */}
          <div className="md:col-span-5 space-y-4">
            {/* Multi-City, Delivery Area & Vehicle Picker */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-[#202124] uppercase tracking-wider">
                  <MapPin className="w-4 h-4 text-[#FF6B1A]" />
                  <span>{lang === 'bn' ? 'শহর ও ডেলিভারি এলাকা' : 'City & Delivery Area'}</span>
                </div>
                <span className="text-[11px] font-mono font-semibold text-slate-500">
                  {lang === 'bn' ? selectedArea.estimatedTimeBn : selectedArea.estimatedTime}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                <select
                  value={selectedCity.id}
                  onChange={(e) => {
                    const city = activeCities.find((c) => c.id === e.target.value);
                    if (city) setSelectedCity(city);
                  }}
                  className="w-full bg-orange-50/60 border border-orange-200 rounded-xl px-3 py-2 text-xs sm:text-sm font-bold text-slate-800 focus:outline-hidden focus:border-[#FF6B1A]"
                >
                  {activeCities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === 'bn' ? c.name_bn : c.name}
                    </option>
                  ))}
                </select>

                <select
                  value={selectedArea.id}
                  onChange={(e) => {
                    const area = availableAreas.find((a) => a.id === e.target.value);
                    if (area) setSelectedArea(area);
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 focus:outline-hidden focus:border-[#FF6B1A]"
                >
                  {availableAreas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {lang === 'bn' ? a.name_bn : a.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Rider Vehicle Type Selection (Bike vs Cycle) */}
              <div className="pt-1">
                <span className="block text-[11px] font-bold text-slate-600 mb-1.5">
                  {lang === 'bn' ? 'ডেলিভারি বাহন নির্বাচন:' : 'Delivery Vehicle Mode:'}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setVehiclePreference('bike')}
                    className={`py-2 px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      vehiclePreference === 'bike'
                        ? 'border-[#FF6B1A] bg-orange-50/80 text-[#FF6B1A]'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <Bike className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'বাইক (দ্রুত)' : 'Motorbike'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVehiclePreference('cycle')}
                    className={`py-2 px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      vehiclePreference === 'cycle'
                        ? 'border-emerald-600 bg-emerald-50/80 text-emerald-700'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <span>🚲</span>
                    <span>{lang === 'bn' ? 'সাইকেল (সাশ্রয়ী)' : 'Cycle (Eco)'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Promo Code / Coupon Box (কুপন কোড দিন) matching the mockup */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-[#202124]">
                  <Ticket className="w-4 h-4 text-[#FF6B1A]" />
                  <span>{lang === 'bn' ? 'কুপন কোড দিন' : 'Apply Promo Code'}</span>
                </div>
                {appliedPromo && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200">
                    {appliedPromo.code} Applied
                  </span>
                )}
              </div>

              {!appliedPromo ? (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                    placeholder={lang === 'bn' ? 'যেমন: MATHBARIA20' : 'e.g. MATHBARIA20'}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono font-bold uppercase text-slate-800 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                  <button
                    type="button"
                    onClick={() => handleApplyPromo()}
                    className="px-4 py-2 rounded-xl bg-[#202124] hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
                  >
                    {lang === 'bn' ? 'প্রয়োগ' : 'Apply'}
                  </button>
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <div>
                      <span className="text-xs font-bold font-mono text-emerald-900 block">
                        {appliedPromo.code}
                      </span>
                      <span className="text-[11px] text-emerald-700">
                        {lang === 'bn' ? 'ডিসকাউন্ট:' : 'Saved:'} -{formatPrice(discountAmount)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      removePromoCode();
                      setPromoMsg(null);
                    }}
                    className="p-1 text-emerald-700 hover:text-red-600 cursor-pointer"
                    title="Remove Promo"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {promoMsg && (
                <p
                  className={`text-[11px] font-semibold ${
                    promoMsg.type === 'ok' ? 'text-emerald-600' : 'text-red-600'
                  }`}
                >
                  {promoMsg.text}
                </p>
              )}

              {/* Quick-tap active promo chips */}
              {availablePromos.length > 0 && !appliedPromo && (
                <div className="pt-1 flex flex-wrap gap-1.5">
                  {availablePromos.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleApplyPromo(p.code)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-50/90 hover:bg-orange-100 text-[#FF6B1A] border border-orange-200/80 text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      <Tag className="w-3 h-3" />
                      <span className="font-mono">{p.code}</span>
                      <span className="text-slate-600 font-normal">
                        ({lang === 'bn' ? p.title_bn : p.title})
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Calculations Card */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-3">
              <h3 className="text-sm font-bold text-[#202124] border-b border-slate-100 pb-2">
                {t('cart.items_summary')}
              </h3>

              <div className="space-y-2 text-xs sm:text-sm">
                <div className="flex items-center justify-between text-slate-600">
                  <span>{t('cart.subtotal')}</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {formatPrice(subtotal)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-slate-600">
                  <div className="flex items-center gap-1">
                    <span>{t('cart.delivery_fee')}</span>
                    <span className="text-[10px] text-slate-400">
                      ({vehiclePreference === 'cycle' ? 'Cycle' : 'Bike'})
                    </span>
                  </div>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {formatPrice(deliveryFee)}
                  </span>
                </div>

                {discountAmount > 0 && (
                  <div className="flex items-center justify-between text-emerald-700 font-semibold">
                    <span>
                      {lang === 'bn' ? 'প্রোমো ডিসকাউন্ট' : 'Promo Discount'} (
                      {appliedPromo?.code})
                    </span>
                    <span className="font-mono tabular-nums">-{formatPrice(discountAmount)}</span>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-sm sm:text-base font-bold text-[#202124]">
                  <span>{t('cart.total')}</span>
                  <span className="text-lg text-[#FF6B1A] font-mono tabular-nums">
                    {formatPrice(grandTotal)}
                  </span>
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-orange-50/70 border border-orange-100 text-[11px] text-orange-900 flex items-start gap-1.5 leading-snug">
                <Info className="w-3.5 h-3.5 text-[#FF6B1A] shrink-0 mt-0.5" />
                <span>
                  {t('checkout.distance_tier_note')} (
                  {lang === 'bn' ? selectedArea.name_bn : selectedArea.name})
                </span>
              </div>

              <button
                onClick={() => navigate('/checkout')}
                className="w-full py-3.5 px-4 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] active:scale-98 text-white text-xs sm:text-sm font-bold transition-all shadow-sm flex items-center justify-center gap-2 mt-4 cursor-pointer"
              >
                <span>{lang === 'bn' ? 'অর্ডার কনফার্ম করুন' : t('cart.proceed_to_checkout')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
