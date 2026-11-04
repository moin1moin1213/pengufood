import confetti from 'canvas-confetti';
import { ArrowLeft, CheckCircle2, Lock, MapPin, Phone, ShieldCheck, Ticket, User } from 'lucide-react';
import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../context/LanguageContext';
import { MATHBARIA_DELIVERY_AREAS, Store } from '../../services/store';

interface CheckoutPageProps {
  navigate: (route: string) => void;
}

export const CheckoutPage: React.FC<CheckoutPageProps> = ({ navigate }) => {
  const { lang, t, formatPrice } = useLanguage();
  const { currentUser } = useAuth();
  const {
    items,
    subtotal,
    deliveryFee,
    discountAmount,
    grandTotal,
    selectedArea,
    setSelectedArea,
    vehiclePreference,
    appliedPromo,
    clearCart,
  } = useCart();

  const isRealCustomer =
    currentUser &&
    currentUser.role === 'customer' &&
    currentUser.id !== 'admin-master' &&
    currentUser.full_name !== 'PenguFood Administrator' &&
    currentUser.full_name !== 'Valued Customer';

  const [customerName, setCustomerName] = useState(
    isRealCustomer ? currentUser.full_name || '' : ''
  );
  const [phone, setPhone] = useState(
    currentUser && currentUser.role === 'customer' && currentUser.id !== 'admin-master'
      ? currentUser.phone || ''
      : ''
  );
  const [address, setAddress] = useState(
    isRealCustomer && currentUser.address !== 'Central Dispatch Control, Mathbaria'
      ? currentUser.address || ''
      : ''
  );
  const [instructions, setInstructions] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (items.length === 0) {
    navigate('/cart');
    return null;
  }

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    // Form validations
    if (!customerName.trim()) {
      setErrorMsg(lang === 'bn' ? 'অনুগ্রহ করে আপনার নাম লিখুন।' : 'Please enter your full name.');
      return;
    }

    const cleanPhone = phone.trim().replace(/[-\s]/g, '');
    if (!cleanPhone || cleanPhone.length < 11) {
      setErrorMsg(
        lang === 'bn'
          ? 'অনুগ্রহ করে সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 01712345678)।'
          : 'Please enter a valid 11-digit phone number (e.g. 01712345678).'
      );
      return;
    }

    if (!address.trim()) {
      setErrorMsg(
        lang === 'bn'
          ? 'অনুগ্রহ করে পূর্ণ ডেলিভারি ঠিকানা লিখুন।'
          : 'Please enter your specific delivery address.'
      );
      return;
    }

    setIsSubmitting(true);

    try {
      // Create snapshot order items including restaurant_id, portion_size, and special_note
      const orderItems = items.map((item, idx) => {
        const rest = Store.getRestaurantById(item.food.restaurant_id);
        const restName = rest ? (lang === 'bn' ? rest.name_bn : rest.name) : undefined;
        return {
          id: `item-${Date.now()}-${idx}`,
          order_id: '',
          food_id: item.food.id,
          food_name: item.food.name,
          food_name_bn: item.food.name_bn,
          restaurant_id: item.food.restaurant_id,
          restaurant_name: restName,
          unit_price: item.food.price,
          quantity: item.quantity,
          total_price: item.food.price * item.quantity,
          image_url: item.food.image_url,
          portion_size: item.portion_size,
          special_note: item.special_note,
        };
      });

      const newOrder = Store.createOrder({
        customer_id: currentUser?.id,
        customer_name: customerName.trim(),
        customer_phone: cleanPhone,
        delivery_address: address.trim(),
        delivery_area: lang === 'bn' ? selectedArea.name_bn : selectedArea.name,
        special_instructions: instructions.trim() || undefined,
        subtotal,
        delivery_charge: deliveryFee,
        discount_amount: discountAmount > 0 ? discountAmount : undefined,
        promo_code: appliedPromo?.code,
        total_amount: grandTotal,
        status: 'pending',
        payment_method: 'cod',
        payment_status: 'pending',
        vehicle_preference: vehiclePreference,
        items: orderItems,
      });

      clearCart();

      try {
        confetti({
          particleCount: 80,
          spread: 60,
          origin: { y: 0.6 },
          colors: ['#FF6B1A', '#202124', '#16A34A'],
        });
      } catch {
        // Confetti fallback
      }

      navigate(`/orders/${newOrder.order_code}`);
    } catch (err) {
      console.error(err);
      setErrorMsg('Failed to process order. Please try again.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/70 pb-24 md:pb-16 pt-6">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Back Button & Title */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/cart')}
            className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-slate-900 shadow-2xs cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#202124]">
              {t('checkout.title')}
            </h1>
            <p className="text-xs text-slate-500">
              {lang === 'bn'
                ? 'ক্যাশ অন ডেলিভারিতে অর্ডার নিশ্চিত করুন'
                : 'Confirm your Cash on Delivery order'}
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
            {errorMsg}
          </div>
        )}

        <form
          onSubmit={handleSubmitOrder}
          className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start"
        >
          {/* Customer & Address Details */}
          <div className="md:col-span-7 bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
            <h3 className="text-base font-bold text-[#202124] flex items-center gap-2 border-b border-slate-100 pb-3">
              <User className="w-4 h-4 text-[#FF6B1A]" />
              <span>{t('checkout.customer_info')}</span>
            </h3>

            {/* Name */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {t('checkout.name')} <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder={t('checkout.name_placeholder')}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm text-slate-800 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
              />
            </div>

            {/* Phone */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {t('checkout.phone')} <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={t('checkout.phone_placeholder')}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm text-slate-800 font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                {lang === 'bn'
                  ? 'রাইডার পৌঁছানোর সময় এই নম্বরে কল করবেন।'
                  : 'Rider will call this number upon arrival.'}
              </p>
            </div>

            {/* Area Dropdown */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {t('checkout.delivery_area')} <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <select
                  value={selectedArea.id}
                  onChange={(e) => {
                    const area = MATHBARIA_DELIVERY_AREAS.find((a) => a.id === e.target.value);
                    if (area) setSelectedArea(area);
                  }}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-semibold text-slate-800 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                >
                  {MATHBARIA_DELIVERY_AREAS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {lang === 'bn' ? a.name_bn : a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Full Street Address */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {t('checkout.address')} <span className="text-red-500">*</span>
              </label>
              <textarea
                required
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={t('checkout.address_placeholder')}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm text-slate-800 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
              />
            </div>

            {/* Special Instructions */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {t('checkout.instructions')}
              </label>
              <input
                type="text"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder={t('checkout.instructions_placeholder')}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
              />
            </div>

            {/* COD Payment Method Badge */}
            <div className="pt-2">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {t('checkout.payment_method')}
              </label>
              <div className="p-3.5 rounded-xl bg-orange-50/80 border border-orange-200 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#FF6B1A] shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold text-slate-900">{t('checkout.cod')}</div>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                    {t('checkout.cod_desc')}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Summary & Submit */}
          <div className="md:col-span-5 bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
            <h3 className="text-sm font-bold text-[#202124] border-b border-slate-100 pb-2">
              {t('order.summary')}
            </h3>

            {/* Items summary */}
            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {items.map(({ food, quantity, portion_size, special_note }) => {
                const rest = Store.getRestaurantById(food.restaurant_id);
                const restName = rest ? (lang === 'bn' ? rest.name_bn : rest.name) : '';
                return (
                  <div
                    key={food.id}
                    className="flex items-start justify-between text-xs text-slate-700"
                  >
                    <div className="min-w-0 pr-2">
                      <span className="line-clamp-1 font-medium">
                        {lang === 'bn' ? food.name_bn : food.name} × {quantity}
                      </span>
                      {portion_size && (
                        <span className="text-[10px] text-slate-500 font-semibold block">
                          সাইজ: {portion_size}
                        </span>
                      )}
                      {restName && (
                        <span className="text-[10px] text-[#FF6B1A] font-semibold block truncate">
                          🏪 {restName}
                        </span>
                      )}
                      {special_note && (
                        <span className="text-[10px] text-slate-400 italic block truncate">
                          &ldquo;{special_note}&rdquo;
                        </span>
                      )}
                    </div>
                    <span className="font-mono tabular-nums font-semibold shrink-0">
                      {formatPrice(food.price * quantity)}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2 text-xs sm:text-sm">
              <div className="flex items-center justify-between text-slate-600">
                <span>{t('cart.subtotal')}</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {formatPrice(subtotal)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>
                  {t('cart.delivery_fee')} ({vehiclePreference === 'cycle' ? 'Cycle' : 'Bike'})
                </span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {formatPrice(deliveryFee)}
                </span>
              </div>
              {discountAmount > 0 && (
                <div className="flex items-center justify-between text-emerald-700 font-semibold">
                  <span className="flex items-center gap-1">
                    <Ticket className="w-3.5 h-3.5" />
                    <span>Promo ({appliedPromo?.code})</span>
                  </span>
                  <span className="font-mono tabular-nums">-{formatPrice(discountAmount)}</span>
                </div>
              )}
              <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-base font-bold text-[#202124]">
                <span>{t('cart.total')}</span>
                <span className="text-lg text-[#FF6B1A] font-mono tabular-nums">
                  {formatPrice(grandTotal)}
                </span>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 px-4 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] active:scale-98 disabled:opacity-70 text-white text-sm font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>
                  {isSubmitting ? t('checkout.submitting') : t('checkout.place_order')}
                </span>
              </button>
            </div>

            <div className="flex items-center justify-center gap-2 text-[11px] text-slate-400 text-center">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {lang === 'bn' ? '১০০% বিশ্বস্ত ও নিরাপদ সেবা' : '100% Verified Local Service'}
              </span>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
