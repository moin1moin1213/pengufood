import {
  ArrowLeft,
  ArrowRight,
  Bike,
  CheckCircle2,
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
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../context/LanguageContext';
import { Store } from '../../services/store';

interface CartPageProps {
  navigate: (route: string) => void;
}

export const CartPage: React.FC<CartPageProps> = ({ navigate }) => {
  const { lang, t, formatPrice } = useLanguage();
  const { currentUser } = useAuth();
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
      <div className="min-h-[75vh] bg-[#FAFAFC] flex flex-col items-center justify-center p-4 text-center">
        <div className="w-20 h-20 rounded-full bg-[#FFF0E6] text-[#FF6B1A] flex items-center justify-center mb-4">
          <ShoppingBag className="w-10 h-10" />
        </div>
        <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
          {t('cart.empty_title')}
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 mt-2 max-w-sm">
          {t('cart.empty_subtitle')}
        </p>
        <button
          onClick={() => navigate('/menu')}
          className="mt-6 px-7 py-3 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-extrabold transition-all shadow-[0_8px_20px_-6px_rgba(255,107,26,0.45)] flex items-center gap-2 cursor-pointer"
        >
          <Utensils className="w-4 h-4" />
          <span>{t('cart.browse_food')}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFAFC] pb-24 md:pb-16 pt-4 sm:pt-6">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-5 sm:space-y-6">
        {/* Title Row with Circular Back Button */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="w-10 h-10 rounded-full bg-white shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)] flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] transition-colors cursor-pointer shrink-0"
              aria-label={lang === 'bn' ? 'হোমে ফিরুন' : 'Back to Home'}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              {t('cart.title')}
            </h1>
          </div>

          <button
            type="button"
            onClick={clearCart}
            className="px-3 py-1.5 rounded-full bg-red-50 hover:bg-red-100 text-xs text-red-600 font-bold flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t('cart.clear')}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 items-start">
          {/* Cart Items List matching Screen #9 */}
          <div className="md:col-span-7 space-y-3">
            {items.map(({ food, quantity, portion_size, special_note }) => {
              const displayName = lang === 'bn' ? food.name_bn : food.name;
              const rest = Store.getRestaurantById(food.restaurant_id);
              const restName = rest ? (lang === 'bn' ? rest.name_bn : rest.name) : '';

              const effectiveDiscount =
                food.discount_percent && food.discount_percent > 0
                  ? food.discount_percent
                  : rest?.discount_percent && rest.discount_percent > 0
                  ? rest.discount_percent
                  : 0;

              const basePrice =
                food.original_price && food.original_price > food.price
                  ? food.original_price
                  : effectiveDiscount > 0 && !food.original_price
                  ? Math.round(food.price / (1 - effectiveDiscount / 100))
                  : food.price;

              const displayPrice =
                effectiveDiscount > 0 && basePrice > food.price
                  ? food.price
                  : effectiveDiscount > 0
                  ? Math.max(1, Math.round((basePrice * (100 - effectiveDiscount)) / 100))
                  : food.price;

              const originalPrice =
                effectiveDiscount > 0 && basePrice > displayPrice ? basePrice : food.original_price || 0;

              return (
                <div
                  key={food.id}
                  className="bg-white p-3.5 sm:p-4 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={food.image_url}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-2xl object-cover bg-slate-100 shrink-0"
                    />
                    <div className="min-w-0">
                      <h4 className="text-sm font-extrabold text-slate-900 line-clamp-1">
                        {displayName}
                      </h4>
                      {restName && (
                        <p className="text-[11px] font-semibold text-slate-400 truncate max-w-44 flex items-center gap-1 mt-0.5">
                          <StoreIcon className="w-3 h-3 shrink-0 text-[#FF6B1A]" />
                          <span className="truncate">{restName}</span>
                        </p>
                      )}
                      {portion_size && (
                        <span className="inline-block mt-1 mr-1.5 px-2 py-0.5 rounded-full bg-[#FFF0E6] text-[#FF6B1A] text-[10px] font-bold">
                          {portion_size}
                        </span>
                      )}
                      <div className="flex items-baseline flex-wrap gap-2 mt-1">
                        <span className="text-xs sm:text-sm font-extrabold text-[#FF6B1A] font-mono tabular-nums">
                          {formatPrice(displayPrice * quantity)}
                        </span>
                        {originalPrice > displayPrice && (
                          <span className="text-[11px] font-bold text-slate-400 line-through font-mono tabular-nums">
                            {formatPrice(originalPrice * quantity)}
                          </span>
                        )}
                        {effectiveDiscount > 0 && (
                          <span className="px-2 py-0.2 rounded-full bg-rose-50 text-rose-600 text-[10px] font-black font-mono">
                            {effectiveDiscount}% OFF
                          </span>
                        )}
                      </div>
                      {special_note && (
                        <p className="text-[11px] text-slate-500 italic truncate max-w-52 mt-0.5">
                          &ldquo;{special_note}&rdquo;
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Quantity Stepper & Remove */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="flex items-center gap-1 bg-[#FAFAFC] p-1 rounded-full">
                      <button
                        type="button"
                        onClick={() => updateQuantity(food.id, quantity - 1)}
                        className="w-7 h-7 rounded-full bg-white text-slate-700 hover:text-red-600 shadow-2xs flex items-center justify-center transition-colors cursor-pointer"
                        aria-label="Decrease"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-extrabold font-mono min-w-5 text-center tabular-nums">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(food.id, quantity + 1)}
                        className="w-7 h-7 rounded-full bg-[#FF6B1A] text-white hover:bg-[#E85B0D] shadow-2xs flex items-center justify-center transition-colors cursor-pointer"
                        aria-label="Increase"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeFromCart(food.id)}
                      className="p-1.5 text-slate-300 hover:text-red-500 transition-colors cursor-pointer"
                      title="Remove"
                      aria-label="Remove item"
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
            <div className="bg-white p-5 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 uppercase tracking-wider">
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
                  className="w-full bg-[#FFF0E6]/60 rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/30"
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
                  className="w-full bg-[#FAFAFC] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/30"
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
                <span className="block text-[11px] font-bold text-slate-500 mb-1.5">
                  {lang === 'bn' ? 'ডেলিভারি বাহন নির্বাচন:' : 'Delivery Vehicle Mode:'}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setVehiclePreference('bike')}
                    className={`py-2.5 px-3 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      vehiclePreference === 'bike'
                        ? 'bg-[#FF6B1A] text-white shadow-[0_4px_12px_-2px_rgba(255,107,26,0.35)]'
                        : 'bg-[#FAFAFC] text-slate-600 hover:bg-[#FFF0E6] hover:text-[#FF6B1A]'
                    }`}
                  >
                    <Bike className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'বাইক (দ্রুত)' : 'Motorbike'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVehiclePreference('cycle')}
                    className={`py-2.5 px-3 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      vehiclePreference === 'cycle'
                        ? 'bg-emerald-600 text-white shadow-[0_4px_12px_-2px_rgba(16,185,129,0.35)]'
                        : 'bg-[#FAFAFC] text-slate-600 hover:bg-emerald-50 hover:text-emerald-700'
                    }`}
                  >
                    <span>🚲</span>
                    <span>{lang === 'bn' ? 'সাইকেল (সাশ্রয়ী)' : 'Cycle (Eco)'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Promo Code / Coupon Box */}
            <div className="bg-white p-5 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
                  <Ticket className="w-4 h-4 text-[#FF6B1A]" />
                  <span>{lang === 'bn' ? 'কুপন কোড দিন' : 'Apply Promo Code'}</span>
                </div>
                {appliedPromo && (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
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
                    className="flex-1 px-4 py-2.5 rounded-full bg-[#FAFAFC] text-xs font-mono font-bold uppercase text-slate-800 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/30"
                  />
                  <button
                    type="button"
                    onClick={() => handleApplyPromo()}
                    className="px-5 py-2.5 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
                  >
                    {lang === 'bn' ? 'প্রয়োগ' : 'Apply'}
                  </button>
                </div>
              ) : (
                <div className="p-3 rounded-2xl bg-emerald-50 flex items-center justify-between">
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
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FFF0E6] hover:bg-orange-100 text-[#FF6B1A] text-[11px] font-bold transition-colors cursor-pointer"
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

              {/* User's Claimed PenguPoints Vouchers */}
              {currentUser && ((currentUser as any)?.claimed_vouchers || []).length > 0 && !appliedPromo && (
                <div className="pt-2 border-t border-orange-100 space-y-1.5">
                  <span className="text-[11px] font-extrabold text-[#FF6B1A] flex items-center gap-1">
                    <Ticket className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'আপনার রিডিম করা পেঙ্গুপয়েন্টস কুপনসমূহ:' : 'Your Claimed Token Vouchers:'}</span>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {((currentUser as any)?.claimed_vouchers || []).map((v: any) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => handleApplyPromo(v.code)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-extrabold transition-colors cursor-pointer shadow-xs"
                      >
                        <Tag className="w-3 h-3 text-[#FF6B1A]" />
                        <span className="font-mono">{v.code}</span>
                        <span className="text-slate-700 font-normal">
                          ({lang === 'bn' ? v.titleBn : v.titleEn})
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Calculations Card matching Screen #9 */}
            <div className="bg-white p-5 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900 border-b border-slate-100 pb-2.5">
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

                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-sm sm:text-base font-extrabold text-slate-900">
                  <span>{t('cart.total')}</span>
                  <span className="text-xl text-[#FF6B1A] font-mono tabular-nums">
                    {formatPrice(grandTotal)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  navigate('/checkout');
                }}
                className="w-full py-3.5 px-5 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] active:scale-[0.98] text-white text-xs sm:text-sm font-extrabold transition-all shadow-[0_8px_20px_-6px_rgba(255,107,26,0.45)] flex items-center justify-center gap-2 mt-4 cursor-pointer"
              >
                <span>{t('cart.proceed_to_checkout')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
