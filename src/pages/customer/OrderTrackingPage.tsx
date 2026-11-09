import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Bike,
  Check,
  CheckCircle2,
  Clock,
  CookingPot,
  Copy,
  Home,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  Phone,
  Star,
  Store as StoreIcon,
  Truck,
  User,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import {
  extractOrderCoordinates,
  formatGoogleMapsCoords,
  getGoogleMapsSearchUrl,
} from '../../services/geo';
import { Store, subscribeToStore } from '../../services/store';
import { Order, OrderStatus } from '../../types';
import {
  requestBrowserNotificationPermission,
  showBrowserNotification,
} from '../../utils/notifications';

interface OrderTrackingPageProps {
  orderIdOrCode: string;
  navigate: (route: string) => void;
}

const ORDER_STAGES: {
  status: OrderStatus;
  labelBn: string;
  labelEn: string;
  subBn: string;
  subEn: string;
  icon: any;
}[] = [
  {
    status: 'pending',
    labelBn: 'অর্ডার গ্রহণ অপেক্ষমান',
    labelEn: 'Order Received',
    subBn: 'অ্যাডমিন অর্ডার যাচাই করছেন',
    subEn: 'Admin is verifying your order',
    icon: Clock,
  },
  {
    status: 'confirmed',
    labelBn: 'অর্ডার কনফার্ম হয়েছে',
    labelEn: 'Order Confirmed',
    subBn: 'রেস্তোরাঁ অর্ডার গ্রহণ করেছে',
    subEn: 'Restaurant accepted your order',
    icon: CheckCircle2,
  },
  {
    status: 'preparing',
    labelBn: 'রেস্তোরাঁয় প্রস্তুত হচ্ছে',
    labelEn: 'Preparing at Restaurant',
    subBn: 'গরম গরম খাবার রান্না হচ্ছে',
    subEn: 'Chef is cooking your meal fresh',
    icon: CookingPot,
  },
  {
    status: 'ready',
    labelBn: 'খাবার পিকআপের জন্য প্রস্তুত',
    labelEn: 'Ready for Pickup',
    subBn: 'রাইডার খাবার সংগ্রহ করছেন',
    subEn: 'Rider is picking up the package',
    icon: Package,
  },
  {
    status: 'out_for_delivery',
    labelBn: 'রাইডার পথে আছে',
    labelEn: 'Rider is on the way',
    subBn: 'আপনার লোকেশনের দিকে আসছে (ETA: 10 min)',
    subEn: 'Heading to your address (ETA: 10 min)',
    icon: Truck,
  },
  {
    status: 'delivered',
    labelBn: 'ডেলিভারড',
    labelEn: 'Delivered',
    subBn: 'খাবার সফলভাবে পৌঁছে দেওয়া হয়েছে',
    subEn: 'Order delivered successfully',
    icon: CheckCircle2,
  },
];

export const OrderTrackingPage: React.FC<OrderTrackingPageProps> = ({
  orderIdOrCode,
  navigate,
}) => {
  const { lang, t, formatPrice } = useLanguage();
  const [order, setOrder] = useState<Order | undefined>(() => Store.getOrderById(orderIdOrCode));

  useEffect(() => {
    setOrder(Store.getOrderById(orderIdOrCode));

    const unsubscribe = subscribeToStore((event) => {
      if (
        event.type === 'ORDER_STATUS_CHANGED' ||
        event.type === 'ORDER_CREATED' ||
        event.type === 'ORDERS_UPDATED_REALTIME' ||
        event.type === 'RIDERS_UPDATED' ||
        event.type === 'SUPABASE_FETCHED' ||
        event.type === 'STORE_RESET'
      ) {
        const fresh = Store.getOrderById(orderIdOrCode);
        if (fresh) {
          setOrder({ ...fresh });
        }
      }
    });

    return () => unsubscribe();
  }, [orderIdOrCode]);

  if (!order) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-4 text-center">
        <AlertTriangle className="w-12 h-12 text-amber-500 mb-3" />
        <h2 className="text-xl font-bold text-slate-800">
          {lang === 'bn' ? 'অর্ডারটি খুঁজে পাওয়া যায়নি' : 'Order Not Found'}
        </h2>
        <p className="text-xs text-slate-500 mt-1 max-w-sm">
          {lang === 'bn'
            ? 'সঠিক অর্ডার আইডি প্রদান করুন অথবা আপনার অর্ডার হিস্ট্রি চেক করুন।'
            : 'Please check the order ID or visit your past orders history.'}
        </p>
        <button
          onClick={() => navigate('/orders')}
          className="mt-4 px-4 py-2 bg-[#FF6B1A] text-white text-xs font-semibold rounded-lg cursor-pointer"
        >
          {t('order.history_title')}
        </button>
      </div>
    );
  }

  const isCancelled = order.status === 'cancelled';
  const stageIndex = ORDER_STAGES.findIndex((s) => s.status === order.status);
  const statusKey = `status_desc.${order.status}`;
  const statusDescription = t(statusKey);

  // Rider details (either assigned rider or default active Mathbaria rider for visual preview)
  const assignedRider = order.assigned_rider_id
    ? Store.getRiderById(order.assigned_rider_id)
    : undefined;
  const riderName =
    order.assigned_rider_name ||
    (assignedRider ? (lang === 'bn' ? assignedRider.name_bn : assignedRider.name) : '') ||
    (lang === 'bn' ? 'রাইডার ইমরান' : 'Rider Imran');
  const riderPhone =
    order.assigned_rider_phone || assignedRider?.phone || '01813097020';
  const riderRating = assignedRider?.rating || 4.9;

  // Rider progress along route map (0% -> 100%)
  const routeProgressPercent =
    stageIndex <= 0
      ? 12
      : stageIndex === 1
      ? 25
      : stageIndex === 2
      ? 40
      : stageIndex === 3
      ? 58
      : stageIndex === 4
      ? 78
      : 100;

  return (
    <div className="min-h-screen bg-slate-50/70 pb-24 md:pb-16 pt-6">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Top Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/orders')}
              className="p-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-slate-900 shadow-2xs cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <span className="text-[11px] font-bold text-[#FF6B1A] uppercase tracking-wider">
                {lang === 'bn' ? 'অর্ডারের অবস্থা' : t('order.tracking_title')}
              </span>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#202124] flex items-center gap-2">
                <span>{order.order_code}</span>
              </h1>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[11px] text-slate-400 block">{t('order.placed_on')}</span>
            <span className="text-xs font-semibold text-slate-700 font-mono">
              {new Date(order.created_at).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </div>
        </div>

        {/* Live Order Status & Timeline + Mathbaria Rider Map Card (Matching Customer App Mockup) */}
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <span className="text-xs text-slate-400 block mb-0.5">{t('order.status')}</span>
              <h3 className="text-lg font-extrabold text-slate-900">
                {t(`status.${order.status}`)}
              </h3>
            </div>
            <div className="text-right">
              <div className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide bg-orange-50 text-[#FF6B1A] border border-orange-100">
                COD: {formatPrice(order.total_amount)}
              </div>
              <span className="text-[10px] text-slate-400 font-semibold mt-1 block">
                {order.payment_status === 'collected' || order.payment_status === 'settled'
                  ? lang === 'bn'
                    ? '✓ পেমেন্ট পরিশোধিত'
                    : '✓ Paid'
                  : lang === 'bn'
                  ? 'ডেলিভারির সময় পরিশোধযোগ্য'
                  : 'Pay on Delivery'}
              </span>
            </div>
          </div>

          {!isCancelled ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Vertical Step-by-Step Timeline matching Customer App Screen 5 */}
              <div className="lg:col-span-5 space-y-0">
                {ORDER_STAGES.map((stage, idx) => {
                  const Icon = stage.icon;
                  const isDone = stageIndex >= idx;
                  const isCurrent = stageIndex === idx;
                  const isLast = idx === ORDER_STAGES.length - 1;

                  return (
                    <div key={stage.status} className="flex items-start gap-3.5 relative">
                      {/* Vertical connector line */}
                      {!isLast && (
                        <div
                          className={`absolute left-4 top-8 w-0.5 h-8 ${
                            stageIndex > idx ? 'bg-[#FF6B1A]' : 'bg-slate-200 border-l border-dashed'
                          }`}
                        />
                      )}

                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 z-10 transition-all ${
                          isCurrent
                            ? 'bg-[#FF6B1A] text-white ring-4 ring-orange-100 shadow-sm'
                            : isDone
                            ? 'bg-[#FF6B1A] text-white'
                            : 'bg-slate-100 text-slate-400 border border-slate-200'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>

                      <div className="pb-5">
                        <h4
                          className={`text-xs sm:text-sm font-bold leading-snug ${
                            isCurrent
                              ? 'text-[#FF6B1A]'
                              : isDone
                              ? 'text-slate-900'
                              : 'text-slate-400'
                          }`}
                        >
                          {lang === 'bn' ? stage.labelBn : stage.labelEn}
                        </h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {lang === 'bn' ? stage.subBn : stage.subEn}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Right: Live Rider Location & Route Map in Mathbaria + Rider Contact Card */}
              <div className="lg:col-span-7 space-y-4">
                <div className="rounded-2xl overflow-hidden border border-slate-200 bg-[#EEF2EC] relative h-52 sm:h-56 shadow-inner">
                  {/* Stylized OpenStreetMap Mathbaria Road & River Grid */}
                  <svg
                    viewBox="0 0 400 220"
                    className="w-full h-full object-cover"
                    preserveAspectRatio="none"
                  >
                    {/* Soft parks & blocks */}
                    <rect width="400" height="220" fill="#EFF3EC" />
                    <path d="M0,40 Q120,60 220,20 T400,45 L400,0 L0,0 Z" fill="#E2ECD9" />
                    <path d="M260,130 L380,140 L390,210 L250,205 Z" fill="#E2ECD9" />
                    {/* Mathbaria Canal / River */}
                    <path
                      d="M-10,185 Q110,150 210,190 T410,160"
                      fill="none"
                      stroke="#B9DCF4"
                      strokeWidth="18"
                    />
                    {/* Local Road Network */}
                    <path
                      d="M20,0 L90,220 M190,0 L165,220 M310,0 L285,220 M0,85 L400,105 M0,145 L400,125"
                      stroke="#FFFFFF"
                      strokeWidth="6"
                      fill="none"
                    />
                    {/* Active Orange Delivery Route Path */}
                    <path
                      d="M 65 145 Q 140 85, 215 112 T 335 72"
                      fill="none"
                      stroke="#FF6B1A"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeDasharray="6 4"
                    />
                  </svg>

                  {/* Distance & ETA Floating Pill */}
                  <div className="absolute top-3 left-3 bg-white/95 backdrop-blur-xs px-3 py-1 rounded-full shadow-md border border-slate-200/80 flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                    <Navigation className="w-3.5 h-3.5 text-[#FF6B1A]" />
                    <span className="font-mono">1.2 km</span>
                    <span className="text-slate-300">•</span>
                    <span className="text-[#FF6B1A]">
                      {order.status === 'delivered'
                        ? lang === 'bn'
                          ? 'পৌঁছে গেছে'
                          : 'Arrived'
                        : 'ETA 10–15m'}
                    </span>
                  </div>

                  {/* Restaurant Origin Pin */}
                  <div
                    className="absolute left-[13%] top-[58%] -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                    title="Restaurant Pickup"
                  >
                    <div className="w-7 h-7 rounded-full bg-slate-900 text-white flex items-center justify-center shadow-md border-2 border-white">
                      <StoreIcon className="w-3.5 h-3.5" />
                    </div>
                    <span className="mt-0.5 px-1.5 py-0.5 rounded bg-white/90 text-[9px] font-bold text-slate-700 shadow-2xs">
                      {lang === 'bn' ? 'রেস্তোরাঁ' : 'Pickup'}
                    </span>
                  </div>

                  {/* Moving Rider Marker */}
                  <div
                    style={{
                      left: `${18 + routeProgressPercent * 0.62}%`,
                      top: `${56 - routeProgressPercent * 0.24}%`,
                    }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-700 z-10 flex flex-col items-center"
                  >
                    <div className="w-9 h-9 rounded-full bg-[#FF6B1A] text-white flex items-center justify-center shadow-lg ring-4 ring-orange-300/60 animate-bounce">
                      <Bike className="w-4 h-4" />
                    </div>
                    <span className="mt-0.5 px-2 py-0.5 rounded-full bg-[#202124] text-white text-[9px] font-bold shadow-xs whitespace-nowrap">
                      {riderName}
                    </span>
                  </div>

                  {/* Customer Home Destination Pin */}
                  <div
                    className="absolute left-[83%] top-[30%] -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                    title="Delivery Destination"
                  >
                    <div className="w-8 h-8 rounded-full bg-red-600 text-white flex items-center justify-center shadow-md border-2 border-white">
                      <Home className="w-4 h-4" />
                    </div>
                    <span className="mt-0.5 px-1.5 py-0.5 rounded bg-white/95 text-[9px] font-bold text-slate-800 shadow-2xs max-w-24 truncate">
                      {order.delivery_area}
                    </span>
                  </div>
                </div>

                {/* Assigned Rider Card (Matching Customer App Mockup Bottom Card) */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/90 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-full bg-orange-100 border-2 border-[#FF6B1A] flex items-center justify-center text-[#FF6B1A] font-black text-sm shrink-0">
                      🚴
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h4 className="text-sm font-extrabold text-slate-900">{riderName}</h4>
                        <span className="inline-flex items-center gap-0.5 text-xs font-bold text-amber-600">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                          {riderRating}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {order.assigned_rider_name
                          ? lang === 'bn'
                            ? 'আপনার নির্ধারিত ডেলিভারি রাইডার'
                            : 'Your Assigned Delivery Rider'
                          : lang === 'bn'
                          ? 'পেঙ্গুফুড এক্সপ্রেস রাইডার টিম'
                          : 'PenguFood Express Rider Team'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <a
                      href={`tel:${riderPhone}`}
                      className="w-9 h-9 rounded-full bg-white border border-slate-200 hover:border-[#FF6B1A] text-slate-800 hover:text-[#FF6B1A] flex items-center justify-center shadow-2xs transition-colors"
                      title="Call Rider"
                    >
                      <Phone className="w-4 h-4" />
                    </a>
                    <a
                      href={`https://wa.me/88${riderPhone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                        `হ্যালো, আমার অর্ডার #${order.order_code} সম্পর্কে জানতে চাচ্ছি`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-9 h-9 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white flex items-center justify-center shadow-2xs transition-colors"
                      title="WhatsApp Rider"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-center text-red-700">
              <AlertTriangle className="w-6 h-6 mx-auto mb-1 text-red-600" />
              <div className="text-sm font-bold">{t('status.cancelled')}</div>
              <p className="text-xs mt-0.5">
                এই অর্ডারটি বাতিল করা হয়েছে। প্রয়োজনে হেল্পলাইনে যোগাযোগ করুন।
              </p>
            </div>
          )}

          <p className="text-xs sm:text-sm text-slate-600 bg-slate-50 p-3.5 rounded-xl border border-slate-100 leading-relaxed">
            {statusDescription}
          </p>

          {/* Recipient and Delivery Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 text-xs">
            <div className="space-y-1">
              <span className="text-slate-400 font-medium flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-slate-400" />
                {t('order.recipient')}
              </span>
              <p className="font-bold text-slate-800">{order.customer_name}</p>
              <p className="font-mono text-slate-600">{order.customer_phone}</p>
            </div>

            <div className="space-y-1">
              <span className="text-slate-400 font-medium flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                {t('order.delivery_to')}
              </span>
              <p className="font-bold text-slate-800">{order.delivery_area}</p>
              <p className="text-slate-600">{order.delivery_address}</p>
              {order.distance_km && (
                <p className="text-[11px] font-extrabold text-emerald-700 flex items-center gap-1 pt-0.5">
                  <Navigation className="w-3 h-3" />
                  <span>রেস্তোরাঁ থেকে দূরত্ব: {order.distance_km} কিমি (KM)</span>
                </p>
              )}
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
                  <div className="pt-1 space-y-1.5">
                    {coordStr && (
                      <div className="inline-flex items-center gap-1.5 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-lg">
                        <span className="font-mono text-[11px] font-bold text-slate-900 select-all">
                          {coordStr}
                        </span>
                        <button
                          type="button"
                          onClick={() => navigator.clipboard?.writeText(coordStr)}
                          className="text-[#FF6B1A] hover:text-[#E85B0D] text-[10px] font-extrabold flex items-center gap-0.5 cursor-pointer"
                          title="কপি করে Google Maps-এ পেস্ট করুন"
                        >
                          <Copy className="w-3 h-3" />
                          <span>কপি</span>
                        </button>
                      </div>
                    )}
                    {mapUrl && (
                      <div>
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:underline"
                        >
                          <MapPin className="w-3 h-3" />
                          <span>গুগল ম্যাপে লাইভ লোকেশন ট্র্যাক করুন</span>
                        </a>
                      </div>
                    )}
                  </div>
                );
              })()}
              {order.special_instructions && (
                <p className="text-[11px] text-orange-800 italic pt-1">
                  &ldquo;{order.special_instructions}&rdquo;
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Itemized Receipt Breakdown */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
          <h3 className="text-sm font-bold text-[#202124] border-b border-slate-100 pb-2">
            {t('order.items')}
          </h3>

          <div className="space-y-3">
            {order.items.map((item) => (
              <div key={item.id} className="flex items-center justify-between text-xs sm:text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-800 font-mono">{item.quantity}×</span>
                  <div>
                    <span className="text-slate-700 font-medium block">
                      {lang === 'bn' ? item.food_name_bn : item.food_name}
                      {item.portion_size ? ` (${item.portion_size})` : ''}
                    </span>
                    {item.restaurant_name && (
                      <span className="text-[11px] text-[#FF6B1A] font-semibold flex items-center gap-1">
                        <StoreIcon className="w-3 h-3 shrink-0" />
                        <span>{item.restaurant_name}</span>
                      </span>
                    )}
                    {item.special_note && (
                      <span className="text-[11px] text-slate-400 italic block">
                        &ldquo;{item.special_note}&rdquo;
                      </span>
                    )}
                  </div>
                </div>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {formatPrice(item.total_price)}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-slate-500">
              <span>{t('cart.subtotal')}</span>
              <span className="font-mono tabular-nums font-semibold text-slate-800">
                {formatPrice(order.subtotal)}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-500">
              <span>{t('cart.delivery_fee')}</span>
              <span className="font-mono tabular-nums font-semibold text-slate-800">
                {formatPrice(order.delivery_charge)}
              </span>
            </div>
            {order.discount_amount && order.discount_amount > 0 ? (
              <div className="flex items-center justify-between text-emerald-700 font-semibold">
                <span>
                  {lang === 'bn' ? 'প্রোমো ডিসকাউন্ট' : 'Promo Discount'}{' '}
                  {order.promo_code ? `(${order.promo_code})` : ''}
                </span>
                <span className="font-mono tabular-nums">
                  -{formatPrice(order.discount_amount)}
                </span>
              </div>
            ) : null}
            <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-sm sm:text-base font-bold text-[#202124]">
              <span>{t('cart.total')} (Cash on Delivery)</span>
              <span className="text-lg text-[#FF6B1A] font-mono tabular-nums">
                {formatPrice(order.total_amount)}
              </span>
            </div>
          </div>
        </div>

        {/* Support Help Button */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-700 font-medium">
            <Phone className="w-4 h-4 text-[#FF6B1A] shrink-0" />
            <span>
              {lang === 'bn' ? 'অর্ডার ও ডেলিভারি হেল্পলাইন:' : 'Order & Delivery Helpline:'}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <a
              href="tel:01813097020"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-800 hover:border-[#FF6B1A] hover:text-[#FF6B1A] transition-colors"
            >
              <Phone className="w-3.5 h-3.5 text-[#FF6B1A]" />
              <span className="font-mono">01813097020</span>
            </a>
            <a
              href={`https://wa.me/8801813097020?text=${encodeURIComponent(
                `হ্যালো PenguFood, অর্ডার #${order.order_code} সম্পর্কে জানতে চাই`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 text-white text-xs font-bold hover:bg-emerald-600 transition-colors shadow-xs"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
