import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  CookingPot,
  CreditCard,
  Loader2,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  Phone,
  RefreshCw,
  ShieldCheck,
  Star,
  Store as StoreIcon,
  Truck,
  User,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  extractOrderCoordinates,
  getGoogleMapsSearchUrl,
  resolveOrderGeoSummary,
} from '../../services/geo';
import {
  MapContainer,
  MapMarkerItem,
  MapPolylineItem,
} from '../../components/common/MapContainer';
import { PaymentClient } from '../../services/paymentClient';
import { Store, subscribeToStore } from '../../services/store';
import { Order, OrderStatus } from '../../types';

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
  const { clearCart } = useCart();
  const [order, setOrder] = useState<Order | undefined>(() => Store.getOrderById(orderIdOrCode));
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [retryingPayment, setRetryingPayment] = useState(false);
  const [paymentBanner, setPaymentBanner] = useState<{
    type: 'success' | 'error' | 'warning';
    text: string;
  } | null>(null);

  useEffect(() => {
    const refreshOrder = () => {
      const fresh = Store.getOrderById(orderIdOrCode);
      if (fresh) {
        setOrder({ ...fresh });
      }
    };

    refreshOrder();
    const unsubscribe = subscribeToStore(() => {
      refreshOrder();
    });

    // Server-side verification when returning from online payment gateway (?payment_callback=success|cancel&invoice_id=...)
    // Never trust frontend query parameters alone! Always verify with backend /api/payments/zinipay/verify
    if (typeof window !== 'undefined') {
      const normalizedSearch = window.location.search
        ? '?' + window.location.search.replace(/^\?+/, '').replace(/\?/g, '&')
        : '';
      const sp = new URLSearchParams(normalizedSearch);
      const callbackType = sp.get('payment_callback') || sp.get('status');
      let invoiceIdParam = sp.get('invoiceId') || sp.get('invoice_id') || sp.get('val_id');

      let matchingPendingDraft: any = null;
      try {
        const rawDraft =
          sessionStorage.getItem('pengufood_pending_online_order_v1') ||
          localStorage.getItem('pengufood_pending_online_order_v1');
        if (rawDraft) {
          const parsedDraft = JSON.parse(rawDraft);
          if (
            parsedDraft &&
            (parsedDraft.pendingOrderCode === orderIdOrCode ||
              parsedDraft.pendingOrderId === orderIdOrCode)
          ) {
            matchingPendingDraft = parsedDraft;
            if (!invoiceIdParam && parsedDraft.invoiceId) {
              invoiceIdParam = String(parsedDraft.invoiceId);
            }
          }
        }
      } catch {
        // ignore
      }

      if (callbackType === 'cancel') {
        if (!Store.getOrderById(orderIdOrCode)) {
          navigate('/checkout?payment_cancelled=1');
          return () => {
            unsubscribe();
          };
        }
      }

      if (callbackType || invoiceIdParam || matchingPendingDraft) {
        setVerifyingPayment(true);
        PaymentClient.verifyPaymentServerSide({
          invoiceId: invoiceIdParam || undefined,
          orderCode: orderIdOrCode,
          actor: 'customer',
        })
          .then((res) => {
            if (res.status === 'paid') {
              // If the order was held in pending draft until payment succeeded, create it now in Store
              if (!Store.getOrderById(orderIdOrCode)) {
                try {
                  const rawDraft =
                    sessionStorage.getItem('pengufood_pending_online_order_v1') ||
                    localStorage.getItem('pengufood_pending_online_order_v1');
                  if (rawDraft) {
                    const parsedDraft = JSON.parse(rawDraft);
                    if (parsedDraft?.draft) {
                      Store.createOrder({
                        ...parsedDraft.draft,
                        id: parsedDraft.pendingOrderId,
                        order_code: parsedDraft.pendingOrderCode || orderIdOrCode,
                        payment_invoice_id:
                          res.transaction?.invoice_id ||
                          invoiceIdParam ||
                          parsedDraft.invoiceId,
                        payment_transaction_id: res.transaction?.transaction_id,
                        payment_gateway_method:
                          res.transaction?.payment_method || 'zinipay',
                        payment_status: 'paid',
                        status: 'confirmed',
                        preorder_awaiting_payment: false,
                      });
                    }
                  }
                } catch {
                  // ignore
                }
              }
              clearCart();
              try {
                sessionStorage.removeItem('pengufood_pending_online_order_v1');
                localStorage.removeItem('pengufood_pending_online_order_v1');
              } catch {
                // ignore
              }
              refreshOrder();
              setPaymentBanner({
                type: 'success',
                text: lang === 'bn' ? res.messageBn : res.messageEn,
              });
            } else if (res.status === 'failed' || callbackType === 'cancel') {
              if (!Store.getOrderById(orderIdOrCode) && matchingPendingDraft) {
                navigate('/checkout?payment_cancelled=1');
                return;
              }
              refreshOrder();
              setPaymentBanner({
                type: 'error',
                text: lang === 'bn' ? res.messageBn : res.messageEn,
              });
            } else {
              refreshOrder();
              setPaymentBanner({
                type: 'warning',
                text: lang === 'bn' ? res.messageBn : res.messageEn,
              });
            }
          })
          .finally(() => {
            setVerifyingPayment(false);
          });
      }
    }

    // Live auto-sync & customer GPS auto-update while tracking order
    let watchId: number | null = null;
    const syncCustomerGpsToOrder = (lat: number, lng: number) => {
      const current = Store.getOrderById(orderIdOrCode);
      if (current && current.status !== 'delivered' && current.status !== 'cancelled') {
        const updated = Store.updateOrderCustomerLocation(current.id, lat, lng);
        if (updated) {
          setOrder({ ...updated });
        }
      }
    };

    if (typeof window !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => syncCustomerGpsToOrder(pos.coords.latitude, pos.coords.longitude),
        () => {},
        { enableHighAccuracy: true, maximumAge: 8000, timeout: 15000 }
      );

      watchId = navigator.geolocation.watchPosition(
        (pos) => syncCustomerGpsToOrder(pos.coords.latitude, pos.coords.longitude),
        () => {},
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
      );
    }

    const syncInterval = window.setInterval(() => {
      Store.syncNow();
      refreshOrder();
    }, 3000);

    return () => {
      unsubscribe();
      if (watchId !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchId);
      }
      window.clearInterval(syncInterval);
    };
  }, [orderIdOrCode, lang]);

  const handleManualServerVerify = async () => {
    if (!order) return;
    setVerifyingPayment(true);
    const res = await PaymentClient.verifyPaymentServerSide({
      invoiceId: order.invoice_id,
      orderCode: order.order_code,
      actor: 'customer',
    });
    const fresh = Store.getOrderById(order.order_code);
    if (fresh) setOrder({ ...fresh });
    setPaymentBanner({
      type: res.status === 'paid' ? 'success' : res.status === 'failed' ? 'error' : 'warning',
      text: lang === 'bn' ? res.messageBn : res.messageEn,
    });
    setVerifyingPayment(false);
  };

  const handleRetryZiniPay = async () => {
    if (!order) return;
    setRetryingPayment(true);
    setPaymentBanner(null);

    const res = await PaymentClient.initiateZiniPaySession({
      orderId: order.id,
      orderCode: order.order_code,
      orderType: order.order_type || 'regular',
      paymentMethod: 'zinipay',
      preferredChannel: order.payment_gateway_method || 'bkash',
      amount: order.total_amount,
      customerName: order.customer_name,
      customerPhone: order.customer_phone,
      preorderDate: order.preorder_date,
      preorderSlotId: order.preorder_slot_id || 'slot-12-13',
      preorderSlotLabel: order.preorder_slot,
    });

    setRetryingPayment(false);

    if (!res.success) {
      setPaymentBanner({
        type: 'error',
        text:
          res.message ||
          (lang === 'bn'
            ? 'পেমেন্ট সেশন তৈরি করা যায়নি।'
            : 'Could not start online payment session.'),
      });
      return;
    }

    if (res.paymentUrl) {
      if (
        res.paymentUrl.startsWith('http') &&
        typeof window !== 'undefined' &&
        !res.paymentUrl.startsWith(window.location.origin)
      ) {
        window.location.href = res.paymentUrl;
        return;
      }
      const localPath = res.paymentUrl.replace(
        typeof window !== 'undefined' ? window.location.origin : '',
        ''
      );
      navigate(localPath || `/payment/zinipay/${res.invoiceId}`);
    }
  };

  if (!order && verifyingPayment) {
    return (
      <div className="min-h-[70vh] bg-[#FAFAFC] flex flex-col items-center justify-center p-4 text-center">
        <Loader2 className="w-10 h-10 text-emerald-600 animate-spin mb-3" />
        <h2 className="text-lg font-extrabold text-slate-900">
          {lang === 'bn' ? 'পেমেন্ট যাচাই করা হচ্ছে...' : 'Verifying your payment...'}
        </h2>
        <p className="text-xs text-slate-500 mt-1 max-w-sm">
          {lang === 'bn'
            ? 'অনুগ্রহ করে কয়েক সেকেন্ড অপেক্ষা করুন, আমরা আপনার অর্ডার নিশ্চিত করছি।'
            : 'Please wait a moment while we verify your transaction with our server.'}
        </p>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-[70vh] bg-[#FAFAFC] flex flex-col items-center justify-center p-4 text-center">
        <div className="w-16 h-16 rounded-full bg-amber-50 flex items-center justify-center mb-3">
          <AlertTriangle className="w-8 h-8 text-amber-500" />
        </div>
        <h2 className="text-xl font-extrabold text-slate-900">
          {lang === 'bn' ? 'অর্ডারটি খুঁজে পাওয়া যায়নি' : 'Order Not Found'}
        </h2>
        <p className="text-xs text-slate-500 mt-1 max-w-sm">
          {lang === 'bn'
            ? 'সঠিক অর্ডার আইডি প্রদান করুন অথবা আপনার অর্ডার হিস্ট্রি চেক করুন।'
            : 'Please check the order ID or visit your past orders history.'}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            onClick={() => navigate('/checkout')}
            className="px-5 py-2.5 bg-slate-900 text-white text-xs font-bold rounded-full cursor-pointer"
          >
            {lang === 'bn' ? 'চেকআউটে ফিরুন' : 'Back to Checkout'}
          </button>
          <button
            onClick={() => navigate('/orders')}
            className="px-6 py-2.5 bg-[#FF6B1A] text-white text-xs font-bold rounded-full cursor-pointer"
          >
            {t('order.history_title')}
          </button>
        </div>
      </div>
    );
  }

  const isCancelled = order.status === 'cancelled';
  const stageIndex = ORDER_STAGES.findIndex((s) => s.status === order.status);
  const statusKey = `status_desc.${order.status}`;
  const statusDescription = t(statusKey);

  // Payment Status Formatting (unpaid, pending, paid, failed, refunded)
  const isOnlineOrder = order.payment_method === 'zinipay' || order.order_type === 'preorder';
  const isPaid =
    order.payment_status === 'paid' ||
    order.payment_status === 'collected' ||
    order.payment_status === 'settled';
  const canRetryOnlinePayment =
    isOnlineOrder &&
    !isCancelled &&
    order.payment_status !== 'paid' &&
    order.payment_status !== 'refunded';

  const paymentStatusBadge = (() => {
    switch (order.payment_status) {
      case 'paid':
      case 'collected':
      case 'settled':
        return {
          labelBn: 'পেইড (Paid)',
          labelEn: 'PAID',
          cls: 'bg-emerald-100 text-emerald-800 border-emerald-300',
        };
      case 'failed':
        return {
          labelBn: 'পেমেন্ট ব্যর্থ (Failed)',
          labelEn: 'FAILED',
          cls: 'bg-rose-100 text-rose-800 border-rose-300',
        };
      case 'refunded':
        return {
          labelBn: 'রিফান্ডকৃত (Refunded)',
          labelEn: 'REFUNDED',
          cls: 'bg-purple-100 text-purple-800 border-purple-300',
        };
      case 'pending':
        return {
          labelBn: 'ভেরিফিকেশন পেন্ডিং (Pending)',
          labelEn: 'PENDING',
          cls: 'bg-amber-100 text-amber-800 border-amber-300',
        };
      default:
        return {
          labelBn: 'আনপেইড (Unpaid)',
          labelEn: 'UNPAID',
          cls: 'bg-slate-100 text-slate-700 border-slate-300',
        };
    }
  })();

  // Rider details (only shown once a rider accepts or admin assigns one)
  const assignedRider = order.assigned_rider_id
    ? Store.getRiderById(order.assigned_rider_id)
    : undefined;
  const hasAssignedRider = Boolean(order.assigned_rider_id || order.assigned_rider_name);
  const riderName = hasAssignedRider
    ? order.assigned_rider_name ||
      (assignedRider ? (lang === 'bn' ? assignedRider.name_bn : assignedRider.name) : '') ||
      (lang === 'bn' ? 'নির্ধারিত রাইডার' : 'Assigned Rider')
    : lang === 'bn'
    ? 'রাইডার খোঁজা হচ্ছে...'
    : 'Finding a Rider...';
  const riderPhone =
    order.assigned_rider_phone || assignedRider?.phone || '';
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

  const rest = Store.getRestaurants().find(
    (r) =>
      r.id === (order as any).restaurant_id ||
      r.id === order.items?.[0]?.restaurant_id ||
      r.name === order.restaurant_name ||
      r.name_bn === order.restaurant_name
  );

  const geo = resolveOrderGeoSummary(
    order,
    rest,
    assignedRider && assignedRider.latitude && assignedRider.longitude
      ? { latitude: assignedRider.latitude, longitude: assignedRider.longitude }
      : null
  );
  const etaMinutes = Math.max(
    3,
    Math.round((geo.riderToCustomerKm ?? geo.restaurantToCustomerKm ?? 1.2) * 4)
  );

  const simulatedRiderLat =
    geo.riderLat ??
    geo.restaurantLat +
      (geo.customerLat - geo.restaurantLat) * (routeProgressPercent / 100);
  const simulatedRiderLng =
    geo.riderLng ??
    geo.restaurantLng +
      (geo.customerLng - geo.restaurantLng) * (routeProgressPercent / 100);

  const trackingMarkers: MapMarkerItem[] = [
    {
      id: 'track-rest',
      lat: geo.restaurantLat,
      lng: geo.restaurantLng,
      type: 'restaurant',
      label:
        order.restaurant_name ||
        order.items?.[0]?.restaurant_name ||
        rest?.name_bn ||
        rest?.name ||
        'রেস্তোরাঁ',
      subLabel: 'পিকআপ পয়েন্ট',
    },
    {
      id: 'track-cust',
      lat: geo.customerLat,
      lng: geo.customerLng,
      type: 'customer',
      label: `${order.customer_name} (আপনার ঠিকানা)`,
      subLabel: order.delivery_address,
      badgeText: `${geo.restaurantToCustomerKm} KM`,
    },
    {
      id: 'track-rider',
      lat: simulatedRiderLat,
      lng: simulatedRiderLng,
      type: 'rider',
      label: riderName,
      phone: riderPhone,
      status: 'online',
      badgeText:
        geo.riderToCustomerKm !== null
          ? `${geo.riderToCustomerKm} KM দূরে`
          : `${routeProgressPercent}% পথে`,
    },
  ];

  const trackingPolylines: MapPolylineItem[] = [
    {
      id: 'track-line-completed',
      points: [
        [geo.restaurantLat, geo.restaurantLng],
        [simulatedRiderLat, simulatedRiderLng],
      ],
      color: '#10B981',
      dashed: false,
      weight: 5,
      label: 'রাইডার অতিক্রান্ত পথ',
    },
    {
      id: 'track-line-remaining',
      points: [
        [simulatedRiderLat, simulatedRiderLng],
        [geo.customerLat, geo.customerLng],
      ],
      color: '#FF6B1A',
      dashed: true,
      weight: 4,
      label: `বাকি দূরত্ব: ${geo.riderToCustomerKm ?? geo.restaurantToCustomerKm} KM`,
    },
  ];

  return (
    <div className="min-h-screen bg-[#FAFAFC] pb-24 md:pb-16 pt-4 sm:pt-6">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-5 sm:space-y-6">
        {/* Top Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/orders')}
              className="w-10 h-10 rounded-full bg-white shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)] flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] transition-colors cursor-pointer shrink-0"
              aria-label={lang === 'bn' ? 'অর্ডার তালিকায় ফিরুন' : 'Back to Orders'}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-[#FF6B1A] uppercase tracking-wider">
                  {lang === 'bn' ? 'অর্ডারের অবস্থা' : 'Track Your Order'}
                </span>
                {order.order_type === 'preorder' ? (
                  <span className="text-[10px] font-extrabold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                    <CalendarClock className="w-3 h-3" />
                    {lang === 'bn' ? 'প্রি-অর্ডার' : 'Pre-order'}
                  </span>
                ) : (
                  <span className="text-[10px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full">
                    {lang === 'bn' ? 'রেগুলার অর্ডার' : 'Regular Order'}
                  </span>
                )}
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2 font-mono">
                <span>{order.order_code}</span>
              </h1>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[11px] text-slate-400 block">{t('order.placed_on')}</span>
            <span className="text-xs font-bold text-slate-800 font-mono">
              {new Date(order.created_at).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </div>
        </div>

        {/* Server-Side Payment Verification & Retry Card */}
        {(paymentBanner || canRetryOnlinePayment || order.order_type === 'preorder') && (
          <div
            className={`p-4 sm:p-5 rounded-3xl border shadow-xs space-y-3 ${
              isPaid
                ? 'bg-emerald-50/90 border-emerald-200 text-emerald-950'
                : order.payment_status === 'failed'
                ? 'bg-rose-50/90 border-rose-200 text-rose-950'
                : 'bg-amber-50/90 border-amber-200 text-amber-950'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className={`w-5 h-5 shrink-0 ${
                    isPaid
                      ? 'text-emerald-600'
                      : order.payment_status === 'failed'
                      ? 'text-rose-600'
                      : 'text-amber-600'
                  }`}
                />
                <h3 className="text-xs sm:text-sm font-black">
                  {isPaid
                    ? lang === 'bn'
                      ? 'অনলাইন পেমেন্ট ভেরিফাইড ও কনফার্মড'
                      : 'Online Payment Verified & Confirmed'
                    : order.order_type === 'preorder'
                    ? lang === 'bn'
                      ? 'প্রি-অর্ডার পেমেন্ট এখনো সম্পন্ন হয়নি (অর্ডার আনকনফার্মড)'
                      : 'Pre-order Awaiting 100% Verified Online Payment'
                    : lang === 'bn'
                    ? 'অনলাইন পেমেন্ট ভেরিফিকেশন ও স্ট্যাটাস'
                    : 'Online Payment Verification & Status'}
                </h3>
              </div>

              <span
                className={`text-[11px] font-black px-2.5 py-0.5 rounded-full border ${paymentStatusBadge.cls}`}
              >
                {lang === 'bn' ? paymentStatusBadge.labelBn : paymentStatusBadge.labelEn}
              </span>
            </div>

            {paymentBanner && (
              <p className="text-xs font-bold leading-relaxed">{paymentBanner.text}</p>
            )}

            {order.order_type === 'preorder' && (
              <div className="text-xs font-semibold flex flex-wrap items-center gap-3 bg-white/70 px-3 py-2 rounded-xl border border-black/5">
                <span>
                  📅 {lang === 'bn' ? 'তারিখ:' : 'Date:'}{' '}
                  <strong>{order.preorder_date || 'N/A'}</strong>
                </span>
                <span>
                  🕒 {lang === 'bn' ? 'ডেলিভারি স্লট:' : 'Delivery Slot:'}{' '}
                  <strong>{order.preorder_slot || 'N/A'}</strong>
                </span>
              </div>
            )}

            {order.transaction_id && (
              <div className="text-xs font-mono font-bold bg-white/80 px-3 py-1.5 rounded-xl inline-block border border-black/5">
                TrxID: {order.transaction_id} • Method:{' '}
                {order.payment_gateway_method && order.payment_gateway_method !== 'zinipay'
                  ? order.payment_gateway_method.toUpperCase()
                  : 'ONLINE'}
              </div>
            )}

            {canRetryOnlinePayment && (
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={retryingPayment}
                  onClick={handleRetryZiniPay}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {retryingPayment ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CreditCard className="w-4 h-4" />
                  )}
                  <span>
                    {lang === 'bn'
                      ? `অনলাইনে ৳${order.total_amount} পেমেন্ট করুন`
                      : `Pay ৳${order.total_amount} Online`}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={verifyingPayment}
                  onClick={handleManualServerVerify}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${verifyingPayment ? 'animate-spin' : ''}`} />
                  <span>
                    {lang === 'bn'
                      ? 'সার্ভার পেমেন্ট স্ট্যাটাস যাচাই করুন'
                      : 'Verify Payment Status'}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Live Order Status & Timeline + OpenStreetMap Live Rider Map */}
        <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <span className="text-xs text-slate-400 block mb-0.5">
                {lang === 'bn' ? 'অর্ডার স্ট্যাটাস (order_status)' : 'Order Status'}
              </span>
              <h3 className="text-lg font-extrabold text-slate-900">
                {t(`status.${order.status}`)}
              </h3>
            </div>
            <div className="text-right">
              <div className="flex items-center justify-end gap-2">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold border ${paymentStatusBadge.cls}`}
                >
                  {lang === 'bn' ? paymentStatusBadge.labelBn : paymentStatusBadge.labelEn}
                </span>
                <div className="px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wide bg-[#FFF0E6] text-[#FF6B1A]">
                  {order.payment_method === 'zinipay'
                    ? order.payment_gateway_method &&
                      order.payment_gateway_method !== 'zinipay'
                      ? `Online (${order.payment_gateway_method.toUpperCase()})`
                      : 'Online Payment'
                    : 'COD'}
                  : {formatPrice(order.total_amount)}
                </div>
              </div>
              <span className="text-[10px] text-slate-400 font-semibold mt-1 block">
                {isPaid
                  ? lang === 'bn'
                    ? `✓ পেমেন্ট পরিশোধিত${order.transaction_id ? ` (TrxID: ${order.transaction_id})` : ''}`
                    : `✓ Paid${order.transaction_id ? ` (TrxID: ${order.transaction_id})` : ''}`
                  : order.payment_method === 'zinipay'
                  ? lang === 'bn'
                    ? 'অনলাইন পেমেন্ট ভেরিফিকেশন অপেক্ষমান'
                    : 'Awaiting Online Payment Verification'
                  : lang === 'bn'
                  ? 'ডেলিভারির সময় পরিশোধযোগ্য (COD)'
                  : 'Pay on Delivery (COD)'}
              </span>
            </div>
          </div>

          {!isCancelled ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Vertical Step-by-Step Timeline */}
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
                            ? 'bg-[#FF6B1A] text-white ring-4 ring-[#FFF0E6] shadow-sm'
                            : isDone
                            ? 'bg-[#FF6B1A] text-white'
                            : 'bg-[#FAFAFC] text-slate-400'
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

              {/* Right: Live OpenStreetMap & Route + Rider Contact Card */}
              <div className="lg:col-span-7 space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-extrabold text-slate-800 bg-[#FAFAFC] px-3.5 py-2 rounded-2xl">
                    <span className="flex items-center gap-1.5">
                      <Navigation className="w-3.5 h-3.5 text-[#FF6B1A]" />
                      <span>দূরত্ব: {geo.restaurantToCustomerKm} কিমি (KM)</span>
                    </span>
                    <span className="text-[#FF6B1A]">
                      {order.status === 'delivered'
                        ? lang === 'bn'
                          ? 'পৌঁছে গেছে'
                          : 'Arrived'
                        : lang === 'bn'
                        ? 'লাইভ ট্র্যাকিং'
                        : 'Live Tracking'}
                    </span>
                  </div>

                  <MapContainer
                    center={{ lat: geo.customerLat, lng: geo.customerLng }}
                    zoom={15}
                    markers={trackingMarkers}
                    polylines={trackingPolylines}
                    heightClassName="h-56 sm:h-64"
                    autoFitBounds={true}
                    liveProgressPercent={routeProgressPercent}
                    liveStatusLabel={
                      lang === 'bn'
                        ? ORDER_STAGES[Math.max(0, stageIndex)]?.labelBn
                        : ORDER_STAGES[Math.max(0, stageIndex)]?.labelEn
                    }
                  />
                </div>

                {/* Assigned Rider Card matching Screen #12 */}
                <div className="p-3.5 rounded-2xl bg-[#FAFAFC] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-full bg-[#FFF0E6] border-2 border-[#FF6B1A] flex items-center justify-center text-[#FF6B1A] font-black text-base shrink-0">
                      🚴
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h4 className="text-sm font-extrabold text-slate-900">{riderName}</h4>
                        {hasAssignedRider && (
                          <span className="inline-flex items-center gap-0.5 text-xs font-bold text-amber-600">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                            {riderRating}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 font-semibold">
                        {hasAssignedRider
                          ? order.status === 'delivered'
                            ? lang === 'bn'
                              ? 'ডেলিভারি সম্পন্ন'
                              : 'Delivered'
                            : lang === 'bn'
                            ? `পথে আছে · ${etaMinutes} মিনিট`
                            : `On the way · ${etaMinutes} min`
                          : lang === 'bn'
                          ? 'নিকটস্থ রাইডার অর্ডারটি গ্রহণ করলে তথ্য দেখাবে'
                          : 'Waiting for a nearby rider to accept'}
                      </p>
                    </div>
                  </div>

                  {hasAssignedRider && riderPhone && (
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={`tel:${riderPhone}`}
                        className="w-10 h-10 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white flex items-center justify-center shadow-[0_4px_12px_-2px_rgba(255,107,26,0.4)] transition-colors"
                        title="Call Rider"
                        aria-label="Call Rider"
                      >
                        <Phone className="w-4 h-4" />
                      </a>
                      <a
                        href={`https://wa.me/88${riderPhone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                          `হ্যালো, আমার অর্ডার #${order.order_code} সম্পর্কে জানতে চাচ্ছি`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-10 h-10 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white flex items-center justify-center shadow-[0_4px_12px_-2px_rgba(16,185,129,0.4)] transition-colors"
                        title="WhatsApp Rider"
                        aria-label="WhatsApp Rider"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </a>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-red-50 text-center text-red-700">
              <AlertTriangle className="w-6 h-6 mx-auto mb-1 text-red-600" />
              <div className="text-sm font-bold">{t('status.cancelled')}</div>
              <p className="text-xs mt-0.5">
                এই অর্ডারটি বাতিল করা হয়েছে। প্রয়োজনে হেল্পলাইনে যোগাযোগ করুন।
              </p>
            </div>
          )}

          <p className="text-xs sm:text-sm text-slate-600 bg-[#FAFAFC] p-4 rounded-2xl leading-relaxed">
            {statusDescription}
          </p>

          {/* Recipient and Delivery Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 text-xs">
            <div className="space-y-1">
              <span className="text-slate-400 font-medium flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-[#FF6B1A]" />
                {t('order.recipient')}
              </span>
              <p className="font-bold text-slate-900">{order.customer_name}</p>
              <p className="font-mono text-slate-600">{order.customer_phone}</p>
            </div>

            <div className="space-y-1">
              <span className="text-slate-400 font-medium flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#FF6B1A]" />
                {t('order.delivery_to')}
              </span>
              <p className="font-bold text-slate-900">{order.delivery_area}</p>
              <p className="text-slate-600">{order.delivery_address}</p>
              {order.distance_km && (
                <p className="text-[11px] font-extrabold text-emerald-700 flex items-center gap-1 pt-0.5">
                  <Navigation className="w-3 h-3" />
                  <span>রেস্তোরাঁ থেকে দূরত্ব: {order.distance_km} কিমি (KM)</span>
                </p>
              )}
              {(() => {
                const coords = extractOrderCoordinates(order);
                const mapUrl = getGoogleMapsSearchUrl(
                  coords?.latitude,
                  coords?.longitude,
                  order.live_location_url
                );
                if (!mapUrl) return null;
                return (
                  <div className="pt-1">
                    <a
                      href={mapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline"
                    >
                      <MapPin className="w-3 h-3" />
                      <span>ম্যাপে লাইভ লোকেশন ট্র্যাক করুন</span>
                    </a>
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
        <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] space-y-4">
          <h3 className="text-sm font-extrabold text-slate-900 border-b border-slate-100 pb-2.5">
            {t('order.items')}
          </h3>

          <div className="space-y-3">
            {order.items.map((item) => (
              <div key={item.id} className="flex items-center justify-between text-xs sm:text-sm">
                <div className="flex items-center gap-2.5">
                  <span className="font-extrabold text-[#FF6B1A] font-mono bg-[#FFF0E6] px-2 py-0.5 rounded-full text-xs">
                    {item.quantity}×
                  </span>
                  <div>
                    <span className="text-slate-900 font-bold block">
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
                <span className="font-mono tabular-nums font-bold text-slate-900">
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
            {order.token_discount && order.token_discount > 0 ? (
              <div className="flex items-center justify-between text-amber-700 font-semibold">
                <span>
                  {lang === 'bn' ? 'টোকেন ডিসকাউন্ট' : 'Token Discount'}{' '}
                  {order.tokens_used ? `(${order.tokens_used})` : ''}
                </span>
                <span className="font-mono tabular-nums">
                  -{formatPrice(order.token_discount)}
                </span>
              </div>
            ) : null}
            <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-sm sm:text-base font-extrabold text-slate-900">
              <span>
                {t('cart.total')} (
                {order.payment_method === 'zinipay' ? 'Online Payment' : 'Cash on Delivery'})
              </span>
              <span className="text-xl text-[#FF6B1A] font-mono tabular-nums">
                {formatPrice(order.total_amount)}
              </span>
            </div>
          </div>
        </div>

        {/* Support Help Button */}
        <div className="p-4 sm:p-5 rounded-3xl bg-white shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-800 font-bold">
            <Phone className="w-4 h-4 text-[#FF6B1A] shrink-0" />
            <span>
              {lang === 'bn' ? 'অর্ডার ও ডেলিভারি হেল্পলাইন:' : 'Order & Delivery Helpline:'}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <a
              href="tel:01813097020"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FFF0E6] text-xs font-bold text-[#FF6B1A] hover:bg-orange-100 transition-colors"
            >
              <Phone className="w-3.5 h-3.5" />
              <span className="font-mono">01813097020</span>
            </a>
            <a
              href={`https://wa.me/8801813097020?text=${encodeURIComponent(
                `হ্যালো PenguFood, অর্ডার #${order.order_code} সম্পর্কে জানতে চাই`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-500 text-white text-xs font-bold hover:bg-emerald-600 transition-colors shadow-xs"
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

