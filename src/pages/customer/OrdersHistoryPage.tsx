import {
  ArrowLeft,
  ArrowRight,
  Bike,
  CheckCircle2,
  Clock,
  CookingPot,
  History,
  MapPin,
  Package,
  Phone,
  ReceiptText,
  RotateCcw,
  Search,
  ShoppingBag,
  Store as StoreIcon,
  Trash2,
  Truck,
  Utensils,
  X,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import { Food, Order, OrderStatus } from '../../types';

interface OrdersHistoryPageProps {
  navigate: (route: string) => void;
}

const ACTIVE_STAGE_STEPS: {
  status: OrderStatus;
  labelBn: string;
  labelEn: string;
}[] = [
  { status: 'pending', labelBn: 'অপেক্ষমান', labelEn: 'Pending' },
  { status: 'confirmed', labelBn: 'কনফার্মড', labelEn: 'Confirmed' },
  { status: 'preparing', labelBn: 'রান্না হচ্ছে', labelEn: 'Preparing' },
  { status: 'ready', labelBn: 'প্রস্তুত', labelEn: 'Ready' },
  { status: 'out_for_delivery', labelBn: 'পথে আছে', labelEn: 'On the Way' },
];

export const OrdersHistoryPage: React.FC<OrdersHistoryPageProps> = ({ navigate }) => {
  const { lang, t, formatPrice, getStatusText } = useLanguage();
  const { currentUser } = useAuth();
  const { addToCart, clearCart } = useCart();
  const [orders, setOrders] = useState<Order[]>(() => Store.getOrders());
  const [viewMode, setViewMode] = useState<'active' | 'history'>('active');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    setOrders(Store.getOrders());
    const unsub = subscribeToStore(() => {
      setOrders(Store.getOrders());
    });
    return () => unsub();
  }, []);

  // Logged-in users get permanent order history; Guest users only see orders from current open app session (sessionStorage)
  void orders;
  const customerOrders = Store.getCustomerVisibleOrders(currentUser);

  // Active ongoing orders vs Completed/Cancelled History orders
  const activeOrders = customerOrders.filter(
    (o) => o.status !== 'delivered' && o.status !== 'cancelled'
  );
  const historyOrders = customerOrders.filter(
    (o) => o.status === 'delivered' || o.status === 'cancelled'
  );

  // Auto-switch to history on initial load only if there are 0 active orders and >=1 history orders
  useEffect(() => {
    if (activeOrders.length === 0 && historyOrders.length > 0 && viewMode === 'active') {
      // Keep active tab accessible, only switch if user hasn't interacted yet
    }
  }, [activeOrders.length, historyOrders.length, viewMode]);

  const handleReorder = (e: React.MouseEvent, order: Order) => {
    e.stopPropagation();
    clearCart();
    order.items.forEach((item) => {
      const existingFood = Store.getFoodById(item.food_id);
      const foodToOrder: Food = existingFood || {
        id: item.food_id,
        restaurant_id: item.restaurant_id || '',
        category_id: '',
        name: item.food_name,
        name_bn: item.food_name_bn || item.food_name,
        description: '',
        description_bn: '',
        price: item.unit_price,
        image_url: item.image_url || '',
        is_available: true,
        is_popular: false,
        preparation_time: '25-35 min',
        created_at: new Date().toISOString(),
      };
      addToCart(foodToOrder, item.quantity, item.portion_size, item.special_note);
    });

    navigate('/checkout');
  };

  const baseList = viewMode === 'active' ? activeOrders : historyOrders;
  const displayedOrders = baseList.filter((order) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const matchCode = order.order_code.toLowerCase().includes(q);
    const matchArea = order.delivery_area.toLowerCase().includes(q);
    const matchItems = order.items.some(
      (i) =>
        i.food_name.toLowerCase().includes(q) ||
        (i.food_name_bn && i.food_name_bn.toLowerCase().includes(q)) ||
        (i.restaurant_name && i.restaurant_name.toLowerCase().includes(q))
    );
    return matchCode || matchArea || matchItems;
  });

  const getRestaurantNameForOrder = (order: Order): string => {
    const firstItem = order.items[0];
    if (!firstItem) return lang === 'bn' ? 'পেঙ্গুফুড রেস্তোরাঁ' : 'PenguFood Restaurant';
    if (firstItem.restaurant_id) {
      const rest = Store.getRestaurantById(firstItem.restaurant_id);
      if (rest) return lang === 'bn' ? rest.name_bn : rest.name;
    }
    if (firstItem.restaurant_name) return firstItem.restaurant_name;
    const food = Store.getFoodById(firstItem.food_id);
    if (food) {
      const rest = Store.getRestaurantById(food.restaurant_id);
      if (rest) return lang === 'bn' ? rest.name_bn : rest.name;
    }
    return lang === 'bn' ? 'পেঙ্গুফুড পার্টনার রেস্তোরাঁ' : 'Partner Restaurant';
  };

  const renderOrderCard = (order: Order, isHistoryCard: boolean) => {
    const statusStyles: Record<
      OrderStatus,
      { badge: string; icon: React.ReactNode }
    > = {
      pending: {
        badge: 'bg-amber-50 text-amber-700 border-amber-200',
        icon: <Clock className="w-3.5 h-3.5 text-amber-600" />,
      },
      confirmed: {
        badge: 'bg-blue-50 text-blue-700 border-blue-200',
        icon: <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />,
      },
      preparing: {
        badge: 'bg-orange-50 text-[#FF6B1A] border-orange-200',
        icon: <CookingPot className="w-3.5 h-3.5 text-[#FF6B1A]" />,
      },
      ready: {
        badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        icon: <Package className="w-3.5 h-3.5 text-indigo-600" />,
      },
      out_for_delivery: {
        badge: 'bg-purple-50 text-purple-700 border-purple-200',
        icon: <Truck className="w-3.5 h-3.5 text-purple-600" />,
      },
      delivered: {
        badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />,
      },
      cancelled: {
        badge: 'bg-red-50 text-red-700 border-red-200',
        icon: <XCircle className="w-3.5 h-3.5 text-red-600" />,
      },
    };

    const currentStyle = statusStyles[order.status] || statusStyles.pending;
    const activeStageIdx = ACTIVE_STAGE_STEPS.findIndex((s) => s.status === order.status);
    const restaurantTitle = getRestaurantNameForOrder(order);

    return (
      <div
        key={order.id}
        onClick={() => navigate(`/orders/${order.order_code}`)}
        className="bg-white rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] hover:shadow-[0_12px_32px_-8px_rgba(255,107,26,0.14)] transition-all duration-200 overflow-hidden cursor-pointer group"
      >
        {/* Card Top Header: Restaurant Name, Order Code, Date & Status Badge */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-start justify-between gap-3 bg-[#FAFAFC]/70">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FF6B1A] truncate">
              <StoreIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{restaurantTitle}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <span className="text-sm sm:text-base font-extrabold text-slate-900 font-mono group-hover:text-[#FF6B1A] transition-colors">
                {order.order_code}
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] sm:text-xs text-slate-500 flex items-center gap-1 font-medium">
                <Clock className="w-3 h-3 text-slate-400" />
                {new Date(order.created_at).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
                  month: 'short',
                  day: 'numeric',
                })}
                {', '}
                {new Date(order.created_at).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          </div>

          <div
            className={`px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold flex items-center gap-1.5 shrink-0 ${currentStyle.badge.replace(/\bborder-[^\s]+/g, '')}`}
          >
            {currentStyle.icon}
            <span>{getStatusText(order.status)}</span>
          </div>
        </div>

        {/* Live Stepper Progress Bar (Only for Active Ongoing Orders) */}
        {!isHistoryCard && activeStageIdx >= 0 && (
          <div className="px-4 sm:px-5 pt-3.5 pb-2.5 bg-[#FFF0E6]/45 border-b border-orange-100/50">
            <div className="grid grid-cols-5 gap-1.5">
              {ACTIVE_STAGE_STEPS.map((step, idx) => {
                const isDone = activeStageIdx >= idx;
                const isCurrent = activeStageIdx === idx;
                return (
                  <div key={step.status} className="space-y-1">
                    <div
                      className={`h-1.5 rounded-full transition-all ${
                        isDone
                          ? isCurrent
                            ? 'bg-[#FF6B1A] animate-pulse'
                            : 'bg-[#FF6B1A]'
                          : 'bg-slate-200'
                      }`}
                    />
                    <span
                      className={`block text-[9px] sm:text-[10px] font-bold text-center truncate ${
                        isCurrent
                          ? 'text-[#FF6B1A]'
                          : isDone
                          ? 'text-slate-700'
                          : 'text-slate-400'
                      }`}
                    >
                      {lang === 'bn' ? step.labelBn : step.labelEn}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Assigned Rider Strip if Rider is assigned */}
            {order.assigned_rider_name && (
              <div className="mt-2.5 pt-2 border-t border-orange-100/80 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-slate-700 font-semibold truncate">
                  <div className="w-6 h-6 rounded-full bg-[#FF6B1A] text-white flex items-center justify-center shrink-0">
                    <Bike className="w-3.5 h-3.5" />
                  </div>
                  <span className="truncate">
                    {lang === 'bn' ? 'রাইডার:' : 'Rider:'} {order.assigned_rider_name}
                  </span>
                </div>
                {order.assigned_rider_phone && (
                  <a
                    href={`tel:${order.assigned_rider_phone}`}
                    onClick={(e) => e.stopPropagation()}
                    className="px-3 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 shrink-0"
                  >
                    <Phone className="w-3 h-3" />
                    <span>{lang === 'bn' ? 'কল করুন' : 'Call'}</span>
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {/* Ordered Items List with Thumbnails */}
        <div className="p-4 sm:p-5 space-y-2.5">
          <div className="space-y-2.5">
            {order.items.slice(0, 3).map((item, idx) => {
              const foodObj = Store.getFoodById(item.food_id);
              const imgUrl = item.image_url || foodObj?.image_url;
              const itemName = lang === 'bn' ? item.food_name_bn || item.food_name : item.food_name;

              return (
                <div
                  key={`${order.id}-item-${idx}`}
                  className="flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-[#FAFAFC] overflow-hidden shrink-0 flex items-center justify-center">
                      {imgUrl ? (
                        <img
                          src={imgUrl}
                          alt={itemName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Utensils className="w-4 h-4 text-[#FF6B1A]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{itemName}</p>
                      <p className="text-[11px] text-slate-500">
                        {formatPrice(item.unit_price)} × {item.quantity}
                        {item.portion_size ? ` • ${item.portion_size}` : ''}
                      </p>
                    </div>
                  </div>

                  <span className="font-bold text-slate-900 font-mono tabular-nums whitespace-nowrap shrink-0">
                    {formatPrice(item.total_price)}
                  </span>
                </div>
              );
            })}

            {order.items.length > 3 && (
              <p className="text-[11px] font-semibold text-slate-400 pl-13">
                + {order.items.length - 3}{' '}
                {lang === 'bn' ? 'টি আরও আইটেম রয়েছে' : 'more item(s)'}
              </p>
            )}
          </div>

          {/* Card Footer: Delivery Area, Total Amount & Action Buttons */}
          <div className="pt-3.5 mt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1 text-[11px] text-slate-500">
                <MapPin className="w-3 h-3 text-emerald-600 shrink-0" />
                <span className="truncate max-w-[180px] sm:max-w-xs">{order.delivery_area}</span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-[11px] text-slate-400 font-medium">
                  {lang === 'bn' ? 'সর্বমোট বিল:' : 'Total:'}
                </span>
                <span className="text-base sm:text-lg font-extrabold text-[#FF6B1A] font-mono tabular-nums whitespace-nowrap">
                  {formatPrice(order.total_amount)}
                </span>
              </div>
            </div>

            {/* Action Buttons matching Screen #11 */}
            <div className="flex items-center gap-2 ml-auto">
              {isHistoryCard ? (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      Store.deleteOrder(order.id || order.order_code);
                      setOrders(Store.getOrders());
                    }}
                    className="p-2 rounded-full bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition-colors cursor-pointer"
                    title={lang === 'bn' ? 'অর্ডার হিস্ট্রি থেকে মুছুন' : 'Delete from history'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate(`/orders/${order.order_code}`);
                    }}
                    className="px-3.5 py-2 rounded-full bg-[#FAFAFC] hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ReceiptText className="w-3.5 h-3.5 text-slate-500" />
                    <span>{lang === 'bn' ? 'রশিদ' : 'Receipt'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => handleReorder(e, order)}
                    className="px-4 py-2 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] active:scale-95 text-white text-xs font-bold shadow-[0_6px_16px_-4px_rgba(255,107,26,0.4)] flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'রি-অর্ডার' : 'Re-Order'}</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate(`/orders/${order.order_code}`);
                  }}
                  className="px-4.5 py-2 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] active:scale-95 text-white text-xs font-bold shadow-[0_6px_16px_-4px_rgba(255,107,26,0.4)] flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <span>{lang === 'bn' ? 'লাইভ ট্র্যাক করুন' : 'Track Order'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#FAFAFC] pb-24 md:pb-16 pt-4 sm:pt-6">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-5">
        {/* Clean App Page Header matching Screen #11 */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="w-10 h-10 rounded-full bg-white shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)] flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] transition-colors cursor-pointer shrink-0"
              aria-label={lang === 'bn' ? 'হোমে ফিরুন' : 'Back to Home'}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 truncate">
                {lang === 'bn' ? 'আমার অর্ডারসমূহ' : 'My Orders'}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                {lang === 'bn'
                  ? 'চলমান অর্ডারের লাইভ ট্র্যাকিং এবং পূর্বের অর্ডারের রি-অর্ডার'
                  : 'Track active deliveries and re-order your favorite meals'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/menu')}
            className="px-4 py-2 rounded-full bg-[#FFF0E6] hover:bg-orange-100 text-[#FF6B1A] text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'নতুন অর্ডার' : 'New Order'}</span>
          </button>
        </div>

        {/* Single Clean Segmented Switcher (Ongoing vs Completed) */}
        <div className="grid grid-cols-2 p-1.5 bg-white rounded-full shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] text-xs font-bold">
          <button
            type="button"
            onClick={() => setViewMode('active')}
            className={`py-2.5 px-3 rounded-full flex items-center justify-center gap-2 transition-all cursor-pointer ${
              viewMode === 'active'
                ? 'bg-[#FF6B1A] text-white shadow-[0_4px_12px_-2px_rgba(255,107,26,0.4)]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'bn' ? 'চলমান অর্ডার' : 'Ongoing'}</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold ${
                viewMode === 'active' ? 'bg-white/25 text-white' : 'bg-[#FAFAFC] text-slate-700'
              }`}
            >
              {activeOrders.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode('history')}
            className={`py-2.5 px-3 rounded-full flex items-center justify-center gap-2 transition-all cursor-pointer ${
              viewMode === 'history'
                ? 'bg-[#FF6B1A] text-white shadow-[0_4px_12px_-2px_rgba(255,107,26,0.4)]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'bn' ? 'সম্পন্ন অর্ডার' : 'Completed'}</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold ${
                viewMode === 'history' ? 'bg-white/25 text-white' : 'bg-[#FAFAFC] text-slate-700'
              }`}
            >
              {historyOrders.length}
            </span>
          </button>
        </div>

        {/* Search Order Bar (Shown when user has orders) */}
        {customerOrders.length > 0 && (
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#FF6B1A]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                lang === 'bn'
                  ? 'অর্ডার কোড (#PF-...) বা খাবারের নাম দিয়ে খুঁজুন...'
                  : 'Search by Order ID (#PF-...) or dish name...'
              }
              className="w-full pl-11 pr-10 py-3 rounded-full bg-white text-xs sm:text-sm text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/25 shadow-[0_4px_16px_-4px_rgba(15,23,42,0.06)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Orders List */}
        {displayedOrders.length > 0 ? (
          <div className="space-y-4">
            {displayedOrders.map((order) => renderOrderCard(order, viewMode === 'history'))}
          </div>
        ) : (
          <div className="bg-white p-10 sm:p-12 rounded-3xl text-center space-y-3 shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)]">
            {viewMode === 'active' ? (
              <>
                <div className="w-16 h-16 rounded-full bg-[#FFF0E6] text-[#FF6B1A] flex items-center justify-center mx-auto">
                  <Package className="w-8 h-8" />
                </div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {lang === 'bn' ? 'বর্তমানে কোনো চলমান অর্ডার নেই' : 'No active ongoing orders'}
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  {lang === 'bn'
                    ? 'আপনার ডেলিভারি সম্পন্ন হওয়া অর্ডারগুলো "সম্পন্ন অর্ডার" ট্যাবে সংরক্ষিত আছে। সেখান থেকে এক ক্লিকেই রি-অর্ডার করতে পারবেন।'
                    : 'Completed orders are saved in your Completed tab for quick one-tap re-ordering.'}
                </p>
                <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                  {historyOrders.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setViewMode('history')}
                      className="px-5 py-2.5 bg-[#FFF0E6] text-[#FF6B1A] text-xs font-bold rounded-full hover:bg-orange-100 transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <History className="w-4 h-4" />
                      <span>
                        {lang === 'bn'
                          ? `সম্পন্ন অর্ডার দেখুন (${historyOrders.length})`
                          : `View Completed (${historyOrders.length})`}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate('/menu')}
                    className="px-6 py-2.5 bg-[#FF6B1A] text-white text-xs font-bold rounded-full hover:bg-[#E85B0D] transition-colors cursor-pointer"
                  >
                    {t('cart.browse_food')}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="w-16 h-16 rounded-full bg-[#FAFAFC] text-slate-400 flex items-center justify-center mx-auto">
                  <History className="w-8 h-8" />
                </div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {lang === 'bn' ? 'অর্ডার হিস্টোরি এখনো খালি' : 'No past orders found'}
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  {lang === 'bn'
                    ? 'আপনার অর্ডার ডেলিভারি সম্পন্ন হওয়ার সাথে সাথেই এখানে যুক্ত হবে এবং যেকোনো সময় রি-অর্ডার করতে পারবেন।'
                    : 'Once your order is delivered, it will appear here with a one-tap Re-Order button.'}
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => navigate('/menu')}
                    className="px-6 py-2.5 bg-[#FF6B1A] text-white text-xs font-bold rounded-full hover:bg-[#E85B0D] transition-colors cursor-pointer"
                  >
                    {t('cart.browse_food')}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
