import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  MapPin,
  Minus,
  Phone,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store as StoreIcon,
  User,
  Utensils,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { QrPremiumClient, ResolveQrScanResponse } from '../../services/qrPremiumClient';
import { Store, subscribeToStore } from '../../services/store';
import { Food, QrOrder } from '../../types';

interface CustomerQrMenuPageProps {
  qrToken: string;
  navigate: (route: string) => void;
}

interface QrCartEntry {
  food: Food;
  quantity: number;
  special_note?: string;
}

const SESSION_QR_ORDERS_KEY = 'pengufood_customer_qr_orders_v1';

export const CustomerQrMenuPage: React.FC<CustomerQrMenuPageProps> = ({
  qrToken,
  navigate,
}) => {
  const { lang, setLang, formatPrice } = useLanguage();
  const [scanData, setScanData] = useState<ResolveQrScanResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<QrCartEntry[]>([]);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);

  // Checkout state
  const [orderType, setOrderType] = useState<'dine_in' | 'takeaway'>('dine_in');
  const [paymentMethod, setPaymentMethod] = useState<'cash_at_counter' | 'bkash_online'>(
    'cash_at_counter'
  );
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [bkashSender, setBkashSender] = useState('');
  const [bkashTrxId, setBkashTrxId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successOrder, setSuccessOrder] = useState<QrOrder | null>(null);
  const [myOrderIds, setMyOrderIds] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(SESSION_QR_ORDERS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            return parsed.map(String).filter(Boolean);
          }
        }
      } catch {
        // ignore
      }
    }
    return [];
  });
  const [storeTick, setStoreTick] = useState(0);

  const refreshScanState = useCallback(async () => {
    const tableParam =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('table') || undefined
        : undefined;
    const res = await QrPremiumClient.resolveToken(qrToken, tableParam);
    setScanData(res);
    setLoading(false);
  }, [qrToken]);

  useEffect(() => {
    Store.init()
      .then(() => setStoreTick((t) => t + 1))
      .catch(() => {});
    refreshScanState();
    const timer = setInterval(refreshScanState, 5000);
    const unsub = subscribeToStore(() => setStoreTick((t) => t + 1));
    window.addEventListener('pengufood:qr-updated', refreshScanState);
    return () => {
      clearInterval(timer);
      unsub();
      window.removeEventListener('pengufood:qr-updated', refreshScanState);
    };
  }, [refreshScanState]);

  const restaurant = useMemo(() => {
    if (!scanData?.restaurantId) return scanData?.restaurant || undefined;
    const fromStore = Store.getRestaurantById(scanData.restaurantId);
    if (fromStore && scanData.restaurant) {
      return { ...scanData.restaurant, ...fromStore };
    }
    return fromStore || scanData.restaurant || undefined;
  }, [scanData?.restaurantId, scanData?.restaurant, storeTick]);

  const categories = useMemo(() => {
    const map = new Map<string, ReturnType<typeof Store.getCategories>[number]>();
    (scanData?.categories || []).forEach((c) => {
      if (c.is_active) map.set(c.id, c);
    });
    Store.getCategories().forEach((c) => {
      if (c.is_active) map.set(c.id, c);
    });
    return Array.from(map.values()).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  }, [scanData?.categories, storeTick]);

  // All menu items for this restaurant (merge server-resolved foods + local store foods)
  const restaurantFoods = useMemo(() => {
    if (!scanData?.restaurantId) return [];
    const foodMap = new Map<string, Food>();
    (scanData?.foods || []).forEach((f) => {
      if (f.restaurant_id === scanData.restaurantId) {
        foodMap.set(f.id, f);
      }
    });
    Store.getFoods().forEach((f) => {
      if (f.restaurant_id === scanData.restaurantId) {
        foodMap.set(f.id, f);
      }
    });
    const list = Array.from(foodMap.values());
    return list.filter((f) => {
      if (!f) return false;
      if (selectedCategoryId !== 'all' && f.category_id !== selectedCategoryId) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          (f.name || '').toLowerCase().includes(q) ||
          (f.name_bn || '').toLowerCase().includes(q) ||
          (f.description || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [scanData?.restaurantId, scanData?.foods, selectedCategoryId, searchQuery, storeTick]);

  // Orders placed from this table or session
  const tableOrSessionOrders = useMemo(() => {
    const list = Array.isArray(scanData?.recentOrders) ? scanData.recentOrders : [];
    const tableNum = scanData?.table?.table_number;
    const safeMyIds = Array.isArray(myOrderIds) ? myOrderIds : [];
    return list.filter(
      (o) =>
        o &&
        (safeMyIds.includes(o.id) ||
          safeMyIds.includes(o.order_code) ||
          (tableNum && o.table_number === tableNum))
    );
  }, [scanData?.recentOrders, scanData?.table?.table_number, myOrderIds]);

  const getQty = (foodId: string) =>
    cart.find((c) => c.food.id === foodId)?.quantity || 0;

  const updateCartQty = (food: Food, delta: number) => {
    if (!food.is_available) return;
    setCart((prev) => {
      const existing = prev.find((item) => item.food.id === food.id);
      if (!existing) {
        if (delta <= 0) return prev;
        return [...prev, { food, quantity: delta }];
      }
      const nextQty = existing.quantity + delta;
      if (nextQty <= 0) {
        return prev.filter((item) => item.food.id !== food.id);
      }
      return prev.map((item) =>
        item.food.id === food.id ? { ...item, quantity: nextQty } : item
      );
    });
  };

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.food.price * item.quantity, 0),
    [cart]
  );

  const totalItemsCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const handleConfirmQrOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!scanData?.valid || !scanData.restaurantId) {
      setErrorMsg(
        lang === 'bn'
          ? 'রেস্তোরাঁর QR Ordering বর্তমানে বন্ধ আছে।'
          : 'QR Ordering is currently unavailable for this restaurant.'
      );
      return;
    }

    if (cart.length === 0) {
      setErrorMsg(lang === 'bn' ? 'কার্টে খাবার যোগ করুন।' : 'Please add food items to your cart.');
      return;
    }

    if (orderType === 'takeaway') {
      const cleanPh = customerPhone.replace(/\D/g, '');
      if (!customerName.trim() || cleanPh.length < 11) {
        setErrorMsg(
          lang === 'bn'
            ? 'টেকঅ্যাওয়ে অর্ডারের জন্য আপনার নাম এবং ১১ ডিজিটের মোবাইল নম্বর দিন।'
            : 'Please enter your Name and a valid 11-digit Mobile Number for Takeaway.'
        );
        return;
      }
    }

    if (paymentMethod === 'bkash_online') {
      const cleanSender = bkashSender.replace(/\D/g, '');
      if (cleanSender.length < 11 || bkashTrxId.trim().length < 5) {
        setErrorMsg(
          lang === 'bn'
            ? 'অনলাইন বিকাশ পেমেন্টের জন্য সঠিক ১১ ডিজিটের বিকাশ নম্বর এবং Transaction ID (TrxID) লিখুন।'
            : 'Please enter a valid 11-digit bKash number and Transaction ID (TrxID).'
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await QrPremiumClient.createCustomerOrder({
        restaurantId: scanData.restaurantId,
        restaurantName:
          restaurant?.name_bn || restaurant?.name || scanData.subscription?.restaurant_name || 'Restaurant',
        qrToken,
        tableId: scanData.table?.id,
        tableNumber: scanData.table?.table_number || 'Table 01',
        orderType,
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        specialInstructions: specialInstructions.trim() || undefined,
        paymentMethod,
        bkashSenderNumber: paymentMethod === 'bkash_online' ? bkashSender.trim() : undefined,
        bkashTrxId: paymentMethod === 'bkash_online' ? bkashTrxId.trim().toUpperCase() : undefined,
        items: cart.map((c) => ({
          food_id: c.food.id,
          food_name: c.food.name,
          food_name_bn: c.food.name_bn || c.food.name,
          unit_price: c.food.price,
          quantity: c.quantity,
          image_url: c.food.image_url,
          special_note: c.special_note,
        })),
      });

      if (!res.success || !res.order) {
        setErrorMsg(lang === 'bn' ? res.messageBn : res.messageEn);
        setSubmitting(false);
        return;
      }

      const nextIds = Array.from(new Set([res.order.id, res.order.order_code, ...myOrderIds]));
      setMyOrderIds(nextIds);
      if (typeof window !== 'undefined') {
        localStorage.setItem(SESSION_QR_ORDERS_KEY, JSON.stringify(nextIds));
      }

      setSuccessOrder(res.order);
      setCart([]);
      setBkashTrxId('');
      setSpecialInstructions('');
      setIsCheckoutOpen(false);
      await refreshScanState();
    } finally {
      setSubmitting(false);
    }
  };

  const restName =
    (lang === 'bn'
      ? restaurant?.name_bn || restaurant?.name
      : restaurant?.name || restaurant?.name_bn) ||
    scanData?.subscription?.restaurant_name ||
    'Restaurant Digital Menu';
  const restAddress =
    (lang === 'bn'
      ? restaurant?.address_bn || restaurant?.address
      : restaurant?.address || restaurant?.address_bn) ||
    [restaurant?.upazila, restaurant?.district].filter(Boolean).join(', ') ||
    'Digital Table Menu';
  const restPhone = restaurant?.account_phone || '';
  const merchantBkash =
    restaurant?.bkash_merchant_number ||
    restaurant?.payout_config?.account_number ||
    restaurant?.account_phone ||
    '01813097020';

  useEffect(() => {
    if (typeof document !== 'undefined' && restName) {
      document.title = `${restName} — Digital Menu`;
    }
  }, [restName]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F3F4F6] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-14 h-14 rounded-2xl bg-[#FF6B1A]/10 text-[#FF6B1A] flex items-center justify-center animate-pulse mb-3">
          <QrCode className="w-7 h-7" />
        </div>
        <p className="text-sm font-extrabold text-[#202124]">
          {lang === 'bn' ? 'ডিজিটাল QR মেন্যু লোড হচ্ছে...' : 'Loading Digital QR Menu...'}
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F3F4F6] pb-28">
      {/* Top Restaurant-Branded Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/90">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {restaurant?.image_url ? (
              <img
                src={restaurant.image_url}
                alt={restName}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-orange-50 text-[#FF6B1A] border border-orange-200 flex items-center justify-center shrink-0 font-black text-base">
                {restName.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black text-[#202124] truncate">
                {restName}
              </h1>
              <p className="text-[11px] text-slate-500 flex items-center gap-1 truncate">
                <MapPin className="w-3 h-3 text-[#FF6B1A] shrink-0" />
                <span className="truncate">{restAddress}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {scanData?.table && (
              <span className="px-3 py-1.5 rounded-lg bg-[#202124] text-white text-xs font-black flex items-center gap-1.5">
                <QrCode className="w-3.5 h-3.5 text-[#FF6B1A]" />
                <span>{scanData.table.table_number}</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-extrabold text-slate-700 cursor-pointer"
            >
              {lang === 'bn' ? 'EN' : 'বাংলা'}
            </button>
          </div>
        </div>
      </header>

      {/* Restaurant Identity Hero Card */}
      <div className="max-w-3xl mx-auto px-4 pt-4 space-y-5">
        <section className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
          {restaurant?.banner_url && (
            <div className="h-32 sm:h-40 w-full bg-slate-100 relative overflow-hidden">
              <img
                src={restaurant.banner_url}
                alt={restName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          )}
          <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              {restaurant?.image_url ? (
                <img
                  src={restaurant.image_url}
                  alt={restName}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-xl bg-[#202124] text-white flex items-center justify-center shrink-0">
                  <StoreIcon className="w-6 h-6 text-[#FF6B1A]" />
                </div>
              )}
              <div className="min-w-0 space-y-0.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#FF6B1A]">
                  {lang === 'bn' ? 'অফিসিয়াল ডিজিটাল মেন্যু' : 'Official Digital Menu'}
                </p>
                <h2 className="text-lg sm:text-xl font-black text-[#202124] truncate">
                  {restName}
                </h2>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 font-medium">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#FF6B1A]" />
                    <span>{restAddress}</span>
                  </span>
                  {restPhone && (
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Phone className="w-3 h-3 text-slate-400" />
                      <span>{restPhone}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {scanData?.table && (
              <div className="px-3.5 py-2 rounded-xl bg-orange-50 border border-orange-200 text-left sm:text-right shrink-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-orange-700 block">
                  {lang === 'bn' ? 'আপনার টেবিল' : 'Serving Table'}
                </span>
                <span className="text-sm font-black text-[#202124]">
                  {scanData.table.table_number}
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Invalid / Expired / Inactive QR Subscription Notice */}
        {!scanData?.valid && (
          <div className="p-4 sm:p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-black">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
              <span>
                {scanData?.reason === 'subscription_expired'
                  ? lang === 'bn'
                    ? `${restName}-এর QR অর্ডারিং বর্তমানে বন্ধ আছে`
                    : `QR Ordering for ${restName} is currently paused`
                  : lang === 'bn'
                  ? 'QR কোডটি বর্তমানে সক্রিয় নয়'
                  : 'QR Code Currently Inactive'}
              </span>
            </div>
            <p className="text-xs font-medium text-rose-800 leading-relaxed">
              {lang === 'bn' ? scanData?.messageBn : scanData?.messageEn}
            </p>
          </div>
        )}

        {/* Order Confirmed Toast Banner */}
        {successOrder && (
          <div className="p-4 sm:p-5 rounded-3xl bg-emerald-600 text-white shadow-lg space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm sm:text-base font-black">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>
                  {lang === 'bn'
                    ? `অর্ডার কনফার্ম হয়েছে! (#${successOrder.order_code})`
                    : `Order Confirmed! (#${successOrder.order_code})`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSuccessOrder(null)}
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-emerald-50 font-semibold">
              {successOrder.order_type === 'dine_in'
                ? lang === 'bn'
                  ? `ডাইন-ইন • ${successOrder.table_number} • কিচেনে অর্ডার পাঠানো হয়েছে। আপনি একই টেবিল থেকে আরও অর্ডার করতে পারবেন।`
                  : `Dine-in • ${successOrder.table_number} • Sent to Kitchen! You can order again anytime from this table.`
                : lang === 'bn'
                ? `টেকঅ্যাওয়ে (Takeaway) • কিচেনে অর্ডার পাঠানো হয়েছে।`
                : `Takeaway Order • Sent directly to Kitchen!`}
            </p>
          </div>
        )}

        {/* Active / Past Orders from this Table or Session (Remains accessible even if subscription expires) */}
        {tableOrSessionOrders.length > 0 && (
          <div className="bg-white p-4 sm:p-5 rounded-3xl shadow-xs border border-slate-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs sm:text-sm font-black text-[#202124] flex items-center gap-2">
                <ChefHat className="w-4 h-4 text-[#FF6B1A]" />
                <span>
                  {lang === 'bn'
                    ? 'আপনার টেবিল / সেশনের অর্ডার স্ট্যাটাস (লাইভ কিচেন আপডেট)'
                    : 'Your Table / Session Order Status (Live Kitchen)'}
                </span>
              </h2>
              <button
                type="button"
                onClick={refreshScanState}
                className="text-[11px] font-bold text-[#FF6B1A] inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>{lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
              </button>
            </div>

            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
              {tableOrSessionOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-black text-[#202124]">
                        #{ord.order_code}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                          ord.order_type === 'dine_in'
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-purple-100 text-purple-800'
                        }`}
                      >
                        {ord.order_type === 'dine_in'
                          ? `DINE-IN (${ord.table_number || 'Table'})`
                          : 'TAKEAWAY'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                          ord.payment_status === 'paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {ord.payment_status === 'paid' ? 'PAID' : 'UNPAID (Pay at Counter)'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1">
                      {(Array.isArray(ord.items) ? ord.items : [])
                        .map((i) => `${lang === 'bn' ? i.food_name_bn || i.food_name : i.food_name} ×${i.quantity}`)
                        .join(', ')}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                    <span className="font-mono text-xs font-black text-[#202124]">
                      {formatPrice(ord.total_amount)}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-black uppercase ${
                        ord.preparation_status === 'ready' ||
                        ord.preparation_status === 'completed'
                          ? 'bg-emerald-600 text-white'
                          : ord.preparation_status === 'preparing'
                          ? 'bg-[#FF6B1A] text-white'
                          : ord.preparation_status === 'cancelled'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-slate-900 text-white'
                      }`}
                    >
                      {ord.preparation_status === 'new'
                        ? lang === 'bn'
                          ? 'নতুন অর্ডার'
                          : 'New Order'
                        : ord.preparation_status === 'accepted'
                        ? lang === 'bn'
                          ? 'গৃহীত (Accepted)'
                          : 'Accepted'
                        : ord.preparation_status === 'preparing'
                        ? lang === 'bn'
                          ? 'রান্না হচ্ছে (Preparing)'
                          : 'Preparing'
                        : ord.preparation_status === 'ready'
                        ? lang === 'bn'
                          ? 'প্রস্তুত! (Ready)'
                          : 'Ready!'
                        : ord.preparation_status === 'completed'
                        ? lang === 'bn'
                          ? 'সম্পন্ন (Completed)'
                          : 'Completed'
                        : 'Cancelled'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Search & Category Filter */}
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                lang === 'bn' ? 'মেন্যুতে খাবার খুঁজুন...' : 'Search dishes on this menu...'
              }
              className="w-full pl-10 pr-4 py-3 rounded-2xl bg-white border border-slate-200/90 text-xs sm:text-sm font-medium focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/30"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('all')}
              className={`px-3.5 py-2 rounded-2xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer ${
                selectedCategoryId === 'all'
                  ? 'bg-[#FF6B1A] text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200'
              }`}
            >
              {lang === 'bn' ? 'সব খাবার' : 'All Items'}
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className={`px-3.5 py-2 rounded-2xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer ${
                  selectedCategoryId === cat.id
                    ? 'bg-[#FF6B1A] text-white shadow-xs'
                    : 'bg-white text-slate-700 border border-slate-200'
                }`}
              >
                {cat.icon} {lang === 'bn' ? cat.name_bn : cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Digital Menu Food Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {restaurantFoods.map((food) => {
            const qty = getQty(food.id);
            const available = food.is_available && Boolean(scanData?.valid);
            return (
              <div
                key={food.id}
                className={`bg-white p-3.5 rounded-3xl border transition-all flex gap-3.5 ${
                  food.is_available
                    ? 'border-slate-200/80 shadow-2xs'
                    : 'border-slate-200/50 opacity-65'
                }`}
              >
                <div className="w-24 h-24 rounded-2xl bg-slate-100 overflow-hidden shrink-0 relative">
                  {food.image_url ? (
                    <img
                      src={food.image_url}
                      alt={food.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[#FF6B1A]">
                      <Utensils className="w-6 h-6" />
                    </div>
                  )}
                  {!food.is_available && (
                    <div className="absolute inset-0 bg-slate-900/65 flex items-center justify-center">
                      <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-black uppercase">
                        {lang === 'bn' ? 'স্টক নেই' : 'Unavailable'}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-extrabold text-[#202124] line-clamp-1">
                        {lang === 'bn' ? food.name_bn || food.name : food.name}
                      </h3>
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                          food.is_available
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {food.is_available
                          ? lang === 'bn'
                            ? 'উপলব্ধ'
                            : 'Available'
                          : lang === 'bn'
                          ? 'অনুপলব্ধ'
                          : 'Unavailable'}
                      </span>
                    </div>
                    {(food.description_bn || food.description) && (
                      <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">
                        {lang === 'bn'
                          ? food.description_bn || food.description
                          : food.description || food.description_bn}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-black text-[#FF6B1A]">
                      {formatPrice(food.price)}
                    </span>

                    {available ? (
                      qty > 0 ? (
                        <div className="flex items-center gap-2 bg-slate-900 text-white px-2 py-1 rounded-full">
                          <button
                            type="button"
                            onClick={() => updateCartQty(food, -1)}
                            className="w-6 h-6 rounded-full bg-white/15 flex items-center justify-center cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-mono text-xs font-black min-w-4 text-center">
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQty(food, 1)}
                            className="w-6 h-6 rounded-full bg-[#FF6B1A] flex items-center justify-center cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => updateCartQty(food, 1)}
                          className="px-3.5 py-1.5 rounded-full bg-[#FF6B1A] hover:bg-[#e55a0e] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer shadow-xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{lang === 'bn' ? 'যোগ করুন' : 'Add'}</span>
                        </button>
                      )
                    ) : (
                      <span className="text-[11px] font-bold text-slate-400">
                        {!food.is_available
                          ? lang === 'bn'
                            ? 'অর্ডার যোগ্য নয়'
                            : 'Unavailable'
                          : lang === 'bn'
                          ? 'অর্ডার বন্ধ'
                          : 'Ordering Paused'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {restaurantFoods.length === 0 && (
          <div className="bg-white p-8 rounded-2xl border border-slate-200/90 text-center space-y-2.5">
            <Utensils className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-black text-[#202124]">
              {lang === 'bn'
                ? 'এই মুহূর্তে কোনো খাবার প্রদর্শিত হচ্ছে না'
                : 'No menu items available right now'}
            </p>
            <p className="text-xs text-slate-500">
              {searchQuery.trim()
                ? lang === 'bn'
                  ? 'অন্য নামে খুঁজে দেখুন অথবা সব খাবার সিলেক্ট করুন।'
                  : 'Try another search term or view all items.'
                : lang === 'bn'
                ? 'রেস্তোরাঁ এখনও মেন্যু যুক্ত করছে বা রিফ্রেশ করুন।'
                : 'Menu items may still be loading or updating.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategoryId('all');
                refreshScanState();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-extrabold text-[#202124] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'মেন্যু রিফ্রেশ করুন' : 'Refresh Menu'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Floating Bottom Cart Bar */}
      {totalItemsCount > 0 && scanData?.valid && (
        <div className="fixed bottom-4 inset-x-4 z-40 max-w-2xl mx-auto">
          <button
            type="button"
            onClick={() => setIsCheckoutOpen(true)}
            className="w-full py-3.5 px-5 rounded-3xl bg-[#202124] hover:bg-slate-800 text-white shadow-2xl flex items-center justify-between cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-2xl bg-[#FF6B1A] text-white font-mono text-xs font-black flex items-center justify-center">
                {totalItemsCount}
              </span>
              <div className="text-left">
                <p className="text-xs sm:text-sm font-black">
                  {lang === 'bn' ? 'চেকআউট ও অর্ডার কনফার্ম করুন' : 'Proceed to QR Checkout'}
                </p>
                <p className="text-[10px] text-slate-300">
                  {lang === 'bn'
                    ? 'ডেলিভারি চার্জ ৳০ • ডাইন-ইন বা টেকঅ্যাওয়ে'
                    : 'Delivery Fee ৳0 • Dine-in or Takeaway'}
                </p>
              </div>
            </div>
            <span className="font-mono text-base font-black text-[#FF6B1A]">
              {formatPrice(cartSubtotal)}
            </span>
          </button>
        </div>
      )}

      {/* QR Checkout Modal */}
      {isCheckoutOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-3xl max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base sm:text-lg font-black text-[#202124]">
                  {lang === 'bn' ? 'QR অর্ডার চেকআউট' : 'QR Order Checkout'}
                </h2>
                <p className="text-xs text-slate-500">
                  {restName} {scanData?.table ? `• ${scanData.table.table_number}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCheckoutOpen(false)}
                className="p-2 rounded-full bg-slate-100 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleConfirmQrOrder} className="space-y-4">
              {/* 1. Order Type: Dine-in vs Takeaway */}
              <div>
                <label className="block text-xs font-black text-slate-700 mb-2">
                  {lang === 'bn' ? '১. অর্ডারের ধরন নির্বাচন করুন' : '1. Select Order Type'}
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setOrderType('dine_in')}
                    className={`p-3 rounded-2xl border-2 text-left cursor-pointer transition-all ${
                      orderType === 'dine_in'
                        ? 'border-[#FF6B1A] bg-orange-50/60'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs sm:text-sm font-black text-[#202124]">
                        {lang === 'bn' ? 'ডাইন-ইন (Dine-in)' : 'Dine-in'}
                      </span>
                      {orderType === 'dine_in' && (
                        <CheckCircle2 className="w-4 h-4 text-[#FF6B1A]" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {scanData?.table?.table_number || 'Table 01'}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setOrderType('takeaway')}
                    className={`p-3 rounded-2xl border-2 text-left cursor-pointer transition-all ${
                      orderType === 'takeaway'
                        ? 'border-[#FF6B1A] bg-orange-50/60'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs sm:text-sm font-black text-[#202124]">
                        {lang === 'bn' ? 'টেকঅ্যাওয়ে (Takeaway)' : 'Takeaway'}
                      </span>
                      {orderType === 'takeaway' && (
                        <CheckCircle2 className="w-4 h-4 text-[#FF6B1A]" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {lang === 'bn' ? 'পার্সেল নিয়ে যাবেন' : 'Pickup parcel'}
                    </p>
                  </button>
                </div>
              </div>

              {/* Customer Info (Mandatory for Takeaway, Optional for Dine-in) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    {lang === 'bn' ? 'আপনার নাম' : 'Your Name'}{' '}
                    {orderType === 'takeaway' && <span className="text-rose-500">*</span>}
                  </label>
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required={orderType === 'takeaway'}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder={lang === 'bn' ? 'নাম লিখুন' : 'Enter name'}
                      className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    {lang === 'bn' ? 'মোবাইল নম্বর' : 'Mobile Number'}{' '}
                    {orderType === 'takeaway' && <span className="text-rose-500">*</span>}
                  </label>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required={orderType === 'takeaway'}
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-semibold"
                    />
                  </div>
                </div>
              </div>

              {/* Special Instructions */}
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {lang === 'bn' ? 'বিশেষ নির্দেশনা (ঐচ্ছিক)' : 'Special Instructions (Optional)'}
                </label>
                <input
                  type="text"
                  value={specialInstructions}
                  onChange={(e) => setSpecialInstructions(e.target.value)}
                  placeholder={
                    lang === 'bn'
                      ? 'যেমন: ঝাল কম, পেঁয়াজ ছাড়া...'
                      : 'e.g. Less spicy, extra sauce...'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                />
              </div>

              {/* 2. Payment Method: Cash at Counter vs Online bKash Payment */}
              <div className="space-y-2.5">
                <label className="block text-xs font-black text-slate-700">
                  {lang === 'bn' ? '২. পেমেন্ট মেথড নির্বাচন করুন' : '2. Select Payment Method'}
                </label>

                <button
                  type="button"
                  onClick={() => setPaymentMethod('cash_at_counter')}
                  className={`w-full px-4 py-3 rounded-2xl border-2 flex items-center justify-between cursor-pointer ${
                    paymentMethod === 'cash_at_counter'
                      ? 'border-[#FF6B1A] bg-orange-50/40'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <span className="text-xs sm:text-sm font-extrabold text-[#202124] flex items-center gap-2">
                    <Banknote className="w-4 h-4 text-[#FF6B1A]" />
                    <span>
                      {lang === 'bn'
                        ? 'Cash at Counter (কাউন্টারে ক্যাশ পেমেন্ট)'
                        : 'Cash at Counter'}
                    </span>
                  </span>
                  <span
                    className={`w-5 h-5 rounded-md border-2 flex items-center justify-center ${
                      paymentMethod === 'cash_at_counter'
                        ? 'bg-[#FF6B1A] border-[#FF6B1A] text-white'
                        : 'border-slate-300'
                    }`}
                  >
                    {paymentMethod === 'cash_at_counter' && <Check className="w-3.5 h-3.5" />}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod('bkash_online')}
                  className={`w-full px-4 py-3 rounded-2xl border-2 flex items-center justify-between cursor-pointer ${
                    paymentMethod === 'bkash_online'
                      ? 'border-pink-600 bg-pink-50/40'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <span className="text-xs sm:text-sm font-extrabold text-[#202124] flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-pink-600" />
                    <span>
                      {lang === 'bn'
                        ? 'Online bKash Payment (অনলাইন বিকাশ পেমেন্ট)'
                        : 'Online bKash Payment'}
                    </span>
                  </span>
                  <span
                    className={`w-5 h-5 rounded-md border-2 flex items-center justify-center ${
                      paymentMethod === 'bkash_online'
                        ? 'bg-pink-600 border-pink-600 text-white'
                        : 'border-slate-300'
                    }`}
                  >
                    {paymentMethod === 'bkash_online' && <Check className="w-3.5 h-3.5" />}
                  </span>
                </button>

                {paymentMethod === 'bkash_online' && (
                  <div className="p-3.5 rounded-2xl bg-pink-50/70 border border-pink-200 space-y-2.5">
                    <p className="text-xs font-bold text-pink-900">
                      {lang === 'bn'
                        ? `রেস্তোরাঁর বিকাশ নম্বরে (${merchantBkash}) ৳${cartSubtotal} পেমেন্ট করে নিচের তথ্য দিন:`
                        : `Send ৳${cartSubtotal} via bKash to restaurant number (${merchantBkash}) and verify below:`}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="tel"
                        required
                        value={bkashSender}
                        onChange={(e) => setBkashSender(e.target.value)}
                        placeholder={lang === 'bn' ? 'আপনার বিকাশ নম্বর' : 'Your bKash Number'}
                        className="px-3 py-2 rounded-xl bg-white border border-pink-200 text-xs font-mono font-bold"
                      />
                      <input
                        type="text"
                        required
                        value={bkashTrxId}
                        onChange={(e) => setBkashTrxId(e.target.value.toUpperCase())}
                        placeholder="Transaction ID (TrxID)"
                        className="px-3 py-2 rounded-xl bg-white border border-pink-200 text-xs font-mono font-bold uppercase"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Cart Items & Total Summary (0% Commission, ৳0 Delivery Charge) */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                {cart.map((c) => (
                  <div key={c.food.id} className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700">
                      {lang === 'bn' ? c.food.name_bn || c.food.name : c.food.name} × {c.quantity}
                    </span>
                    <span className="font-mono font-bold text-slate-900">
                      {formatPrice(c.food.price * c.quantity)}
                    </span>
                  </div>
                ))}
                <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs text-emerald-700 font-bold">
                  <span>{lang === 'bn' ? 'ডেলিভারি চার্জ' : 'Delivery Charge'}</span>
                  <span className="font-mono">৳0</span>
                </div>
                <div className="flex items-center justify-between text-sm font-black text-[#202124]">
                  <span>{lang === 'bn' ? 'সর্বমোট বিল' : 'Total Payable'}</span>
                  <span className="font-mono text-base text-[#FF6B1A]">
                    {formatPrice(cartSubtotal)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 rounded-2xl bg-[#FF6B1A] hover:bg-[#e55a0e] disabled:opacity-60 text-white text-sm font-black shadow-md cursor-pointer"
              >
                {submitting
                  ? lang === 'bn'
                    ? 'অর্ডার প্রসেস হচ্ছে...'
                    : 'Submitting Order...'
                  : lang === 'bn'
                  ? `অর্ডার কনফার্ম করুন (${formatPrice(cartSubtotal)})`
                  : `Confirm Order (${formatPrice(cartSubtotal)})`}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
