import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  CalendarClock,
  Check,
  CreditCard,
  Lock,
  MapPin,
  Navigation,
  Phone,
  Store as StoreIcon,
  Ticket,
  User,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  calculateDeliveryFeeFromDistance,
  calculateHaversineDistanceKm,
  Coordinates,
  getOsmViewUrl,
  REGIONAL_CITY_COORDINATES,
  requestDeviceLocation,
  reverseGeocodeOsm,
  saveCustomerCoordinates,
} from '../../services/geo';
import { PaymentClient } from '../../services/paymentClient';
import { Store, subscribeToStore } from '../../services/store';
import { OrderType, PaymentMethod } from '../../types';
import { triggerAutoWhatsAppOrder } from '../../utils/whatsapp';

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
    appliedTokens,
    tokenDiscount,
    applyTokens,
    selectedCity,
    setSelectedCity,
    activeCities,
    availableAreas,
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
    isRealCustomer && !currentUser.address?.includes('Central Dispatch Control')
      ? currentUser.address || ''
      : ''
  );
  const [customerCoords, setCustomerCoords] = useState<Coordinates | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locationHint, setLocationHint] = useState('');
  const [instructions, setInstructions] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [redirectingPaymentUrl, setRedirectingPaymentUrl] = useState<string | null>(null);
  const [pendingVerifySession, setPendingVerifySession] = useState<{
    invoiceId: string;
    orderCode: string;
  } | null>(null);
  const [checkingIframePayment, setCheckingIframePayment] = useState(false);
  const [prefetchedZiniSession, setPrefetchedZiniSession] = useState<{
    pendingOrderId: string;
    pendingOrderCode: string;
    invoiceId: string;
    paymentUrl: string;
    amount: number;
    customerPhone?: string;
  } | null>(null);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [storeTick, setStoreTick] = useState(0);
  const [isMountReady, setIsMountReady] = useState(false);
  const mountedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    mountedAtRef.current = Date.now();
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('payment_cancelled') === '1') {
        setErrorMsg(
          lang === 'bn'
            ? 'পেমেন্ট বাতিল করা হয়েছে। আপনার কার্ট সুরক্ষিত আছে — অনুগ্রহ করে আবার অর্ডার নিশ্চিত করুন।'
            : 'Online payment was cancelled. Your cart is still intact — you can try again.'
        );
      }
    }
    const timer = window.setTimeout(() => {
      setIsMountReady(true);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [lang]);

  useEffect(() => {
    const unsub = subscribeToStore(() => {
      setStoreTick((t) => t + 1);
    });
    return () => unsub();
  }, []);

  // Automatically determine if the shop is closed -> Pre-order only when shop is closed
  const isShopClosed = useMemo(() => {
    return items.some((item) => {
      const r = Store.getRestaurantById(item.food.restaurant_id);
      return r ? !r.is_active : false;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, storeTick]);

  const orderType: OrderType = isShopClosed ? 'preorder' : 'regular';

  const addressRef = useRef(address);
  addressRef.current = address;
  const isRedirectingAfterSubmitRef = useRef(false);

  // Identify ordered restaurant for GPS distance calculation
  const orderedRestaurant = useMemo(() => {
    if (items.length === 0) return null;
    const restId = items[0].food.restaurant_id;
    return Store.getRestaurantById(restId) || null;
  }, [items]);

  const restaurantCoords = useMemo(() => {
    const cityFallback =
      REGIONAL_CITY_COORDINATES[selectedCity?.id || 'city-mathbaria'] ||
      REGIONAL_CITY_COORDINATES['city-mathbaria'];
    return {
      lat: orderedRestaurant?.latitude ?? cityFallback.lat,
      lng: orderedRestaurant?.longitude ?? cityFallback.lng,
    };
  }, [orderedRestaurant, selectedCity?.id]);

  // Calculate distance in KM between customer and restaurant
  const distanceKm = useMemo(() => {
    if (!customerCoords) return null;
    return calculateHaversineDistanceKm(
      customerCoords.latitude,
      customerCoords.longitude,
      restaurantCoords.lat,
      restaurantCoords.lng
    );
  }, [customerCoords, restaurantCoords]);

  // Calculate dynamic delivery fee based on KM
  const dynamicDistanceCalc = useMemo(() => {
    if (distanceKm === null) return null;
    return calculateDeliveryFeeFromDistance(distanceKm, 30, vehiclePreference);
  }, [distanceKm, vehiclePreference]);

  // Effective delivery charge and grand total (with token discount applied)
  const finalDeliveryCharge =
    dynamicDistanceCalc !== null ? dynamicDistanceCalc.fee : deliveryFee;
  const tokenRules = Store.getPointsEarningRules();
  const bdtPer10Tokens =
    tokenRules.bdt_per_10_tokens && tokenRules.bdt_per_10_tokens > 0
      ? tokenRules.bdt_per_10_tokens
      : 2;
  const tokensPerBdt = Math.max(1, Math.round(10 / bdtPer10Tokens));
  const payableBeforeTokens = Math.max(0, subtotal + finalDeliveryCharge - discountAmount);
  const effectiveTokenDiscount = Math.min(payableBeforeTokens, tokenDiscount);
  const effectiveGrandTotal = Math.max(
    0,
    Number((payableBeforeTokens - effectiveTokenDiscount).toFixed(2))
  );

  const customerProfile =
    currentUser && currentUser.id !== 'admin-master'
      ? Store.getProfiles().find((p) => p.id === currentUser.id)
      : null;
  const availableTokens = Math.max(
    0,
    customerProfile?.points ?? (currentUser as any)?.points ?? 0
  );
  const maxUsableTokens =
    Math.floor(
      Math.min(availableTokens, Math.floor(payableBeforeTokens * (10 / bdtPer10Tokens))) /
        tokensPerBdt
    ) * tokensPerBdt;
  const [tokenInput, setTokenInput] = useState(
    appliedTokens > 0 ? appliedTokens.toString() : ''
  );
  const [showTokenEditor, setShowTokenEditor] = useState(false);

  // Clamp appliedTokens if cart total or available balance shrinks
  useEffect(() => {
    if (appliedTokens > maxUsableTokens) {
      applyTokens(maxUsableTokens);
      setTokenInput(maxUsableTokens > 0 ? maxUsableTokens.toString() : '');
    }
  }, [appliedTokens, maxUsableTokens, applyTokens]);

  const applyDetectedCoordinates = async (
    lat: number,
    lng: number,
    overwriteAddress = false
  ) => {
    const newCoords: Coordinates = {
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
      timestamp: Date.now(),
    };
    setCustomerCoords(newCoords);
    saveCustomerCoordinates(newCoords);
    setLocationHint('');
    setErrorMsg('');

    // Reverse Geocode via OpenStreetMap Nominatim (Free, No API Key)
    const osmAddress = await reverseGeocodeOsm(newCoords.latitude, newCoords.longitude);
    const areaLabel = lang === 'bn' ? selectedArea?.name_bn : selectedArea?.name;
    const cityLabel = lang === 'bn' ? selectedCity?.name_bn : selectedCity?.name;

    let finalAddress = osmAddress;
    if (!finalAddress || finalAddress.length < 3) {
      finalAddress = [areaLabel, cityLabel, lang === 'bn' ? 'মঠবাড়িয়া, পিরোজপুর' : 'Mathbaria, Pirojpur'].filter(Boolean).join(', ');
    }

    if (overwriteAddress || !addressRef.current.trim()) {
      setAddress(finalAddress);
    }
  };

  const handleUseCurrentLocation = async (overwriteAddress = true) => {
    setIsLocating(true);
    setLocationHint('');
    try {
      const res = await requestDeviceLocation();
      if (res.success && res.coords) {
        if (res.closestCityId) {
          const matched = activeCities.find((c) => c.id === res.closestCityId);
          if (matched) setSelectedCity(matched);
        }
        await applyDetectedCoordinates(
          res.coords.latitude,
          res.coords.longitude,
          overwriteAddress
        );
      } else if (overwriteAddress) {
        setLocationHint(
          res.error ||
            (lang === 'bn'
              ? 'লোকেশন পাওয়া যায়নি। অনুগ্রহ করে ঠিকানাটি লিখে দিন।'
              : 'Could not detect location. Please enter your address manually.')
        );
      }
    } finally {
      setIsLocating(false);
    }
  };

  // Silently sync cached/live GPS on checkout open without showing blocking errors
  useEffect(() => {
    let active = true;
    try {
      const cachedRaw = localStorage.getItem('pengufood_live_customer_gps');
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (cached?.latitude && cached?.longitude) {
          applyDetectedCoordinates(Number(cached.latitude), Number(cached.longitude), false);
        }
      }
    } catch {
      // ignore
    }

    handleUseCurrentLocation(false);

    let watchId: number | null = null;
    if (typeof window !== 'undefined' && 'geolocation' in navigator) {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          if (active) {
            applyDetectedCoordinates(pos.coords.latitude, pos.coords.longitude, false);
          }
        },
        () => {},
        { enableHighAccuracy: true, maximumAge: 8000, timeout: 15000 }
      );
    }

    return () => {
      active = false;
      if (watchId !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (items.length === 0 && !isRedirectingAfterSubmitRef.current) {
      navigate('/cart');
    }
  }, [items.length, navigate]);

  const finalizeVerifiedIframePayment = (invoiceId: string, verifiedOrderCode?: string, trxId?: string) => {
    let finalOrderCode = verifiedOrderCode || '';
    try {
      const rawDraft =
        sessionStorage.getItem('pengufood_pending_online_order_v1') ||
        localStorage.getItem('pengufood_pending_online_order_v1');
      if (rawDraft) {
        const parsedDraft = JSON.parse(rawDraft);
        if (parsedDraft?.draft) {
          const existing = finalOrderCode ? Store.getOrderById(finalOrderCode) : null;
          if (!existing) {
            const created = Store.createOrder({
              ...parsedDraft.draft,
              id: parsedDraft.pendingOrderId,
              order_code: parsedDraft.pendingOrderCode || finalOrderCode,
              payment_invoice_id: invoiceId,
              payment_transaction_id: trxId,
              payment_gateway_method: 'zinipay',
              payment_status: 'paid',
              status: 'confirmed',
              preorder_awaiting_payment: false,
            });
            finalOrderCode = created.order_code;
          }
        }
      }
      sessionStorage.removeItem('pengufood_pending_online_order_v1');
      localStorage.removeItem('pengufood_pending_online_order_v1');
    } catch {
      // ignore
    }
    clearCart();
    navigate(
      `/orders/${encodeURIComponent(finalOrderCode)}?payment_callback=success&invoice_id=${encodeURIComponent(invoiceId)}`
    );
  };

  useEffect(() => {
    if (!pendingVerifySession) return;
    let active = true;
    const poll = async () => {
      if (!active) return;
      const res = await PaymentClient.verifyPaymentServerSide({
        invoiceId: pendingVerifySession.invoiceId,
        orderCode: pendingVerifySession.orderCode,
        actor: 'customer',
      });
      if (!active) return;
      if (res.status === 'paid') {
        finalizeVerifiedIframePayment(
          pendingVerifySession.invoiceId,
          res.transaction?.order_code || pendingVerifySession.orderCode,
          res.transaction?.transaction_id
        );
      }
    };
    const interval = window.setInterval(poll, 5000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingVerifySession?.invoiceId]);

  // Pre-fetch ZiniPay payment session when Online Payment is selected so Confirm Order opens ZiniPay synchronously with an intact browser user gesture
  useEffect(() => {
    if (paymentMethod !== 'zinipay' || effectiveGrandTotal <= 0 || items.length === 0) {
      return;
    }
    const cleanPhone = phone.trim().replace(/[-\s]/g, '') || '01700000000';
    const hasExactSession =
      prefetchedZiniSession &&
      prefetchedZiniSession.amount === effectiveGrandTotal &&
      (cleanPhone.length < 11 || prefetchedZiniSession.customerPhone === cleanPhone);

    if (hasExactSession) {
      return;
    }

    let cancelled = false;
    const delayMs = prefetchedZiniSession ? 550 : 0;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const pendingOrderId = `ord-${Date.now()}`;
      const pendingOrderCode = `PF-${Math.floor(1000 + Math.random() * 9000)}`;
      const autoPreorderDate = new Date().toISOString().slice(0, 10);

      PaymentClient.initiateZiniPaySession({
        orderId: pendingOrderId,
        orderCode: pendingOrderCode,
        orderType,
        paymentMethod: 'zinipay',
        preferredChannel: 'zinipay',
        amount: effectiveGrandTotal,
        customerName: customerName.trim() || 'Customer',
        customerPhone: cleanPhone,
        preorderDate: orderType === 'preorder' ? autoPreorderDate : undefined,
        preorderSlotId: orderType === 'preorder' ? 'slot-shop-open' : undefined,
        preorderSlotLabel: orderType === 'preorder' ? 'দোকান খুললেই ডেলিভারি' : undefined,
      })
        .then((res) => {
          if (!cancelled && res.success && res.invoiceId && res.paymentUrl) {
            setPrefetchedZiniSession({
              pendingOrderId,
              pendingOrderCode,
              invoiceId: res.invoiceId,
              paymentUrl: res.paymentUrl,
              amount: effectiveGrandTotal,
              customerPhone: cleanPhone,
            });
          }
        })
        .catch(() => {});
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentMethod, effectiveGrandTotal, orderType, items.length, phone, customerName]);

  if (items.length === 0) {
    return null;
  }

  const buildOrderDraftPayload = (cleanPhone: string, effectivePaymentMethod: PaymentMethod) => {
    let activeCoords = customerCoords;
    if (
      !activeCoords ||
      typeof activeCoords.latitude !== 'number' ||
      typeof activeCoords.longitude !== 'number'
    ) {
      const cityCenter =
        REGIONAL_CITY_COORDINATES[selectedCity?.id || 'city-mathbaria'] ||
        REGIONAL_CITY_COORDINATES['city-mathbaria'];
      activeCoords = {
        latitude: cityCenter.lat,
        longitude: cityCenter.lng,
      };
    }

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

    const cityNameLabel = lang === 'bn' ? selectedCity.name_bn : selectedCity.name;
    const areaNameLabel = lang === 'bn' ? selectedArea.name_bn : selectedArea.name;
    const exactLat = Number(activeCoords.latitude.toFixed(6));
    const exactLng = Number(activeCoords.longitude.toFixed(6));
    const osmUrl = getOsmViewUrl(exactLat, exactLng);
    const computedKm =
      distanceKm ??
      calculateHaversineDistanceKm(
        exactLat,
        exactLng,
        restaurantCoords.lat,
        restaurantCoords.lng
      );

    const autoPreorderDate = new Date().toISOString().slice(0, 10);
    const autoSlotId = 'slot-shop-open';
    const autoSlotLabel = 'দোকান খুললেই ডেলিভারি';

    return {
      order_type: orderType,
      city_id: selectedCity.id,
      city_name: cityNameLabel,
      customer_id: currentUser?.id,
      customer_name: customerName.trim(),
      customer_phone: cleanPhone,
      delivery_address: address.trim(),
      delivery_area: `${cityNameLabel} - ${areaNameLabel}`,
      live_location_url: osmUrl,
      customer_lat: exactLat,
      customer_lng: exactLng,
      restaurant_lat: restaurantCoords.lat,
      restaurant_lng: restaurantCoords.lng,
      distance_km: computedKm,
      special_instructions: instructions.trim() || undefined,
      subtotal,
      delivery_charge: finalDeliveryCharge,
      discount_amount: discountAmount > 0 ? discountAmount : undefined,
      promo_code: appliedPromo?.code,
      tokens_used: appliedTokens > 0 ? appliedTokens : undefined,
      token_discount: effectiveTokenDiscount > 0 ? effectiveTokenDiscount : undefined,
      total_amount: effectiveGrandTotal,
      status: 'pending' as const,
      payment_method: effectivePaymentMethod,
      payment_status: 'unpaid' as const,
      payment_provider: (effectivePaymentMethod === 'zinipay' ? 'zinipay' : 'cod') as
        | 'zinipay'
        | 'cod',
      payment_gateway_method: (effectivePaymentMethod === 'zinipay'
        ? 'zinipay'
        : 'cod') as 'zinipay' | 'cod',
      preorder_date: orderType === 'preorder' ? autoPreorderDate : undefined,
      preorder_slot: orderType === 'preorder' ? autoSlotLabel : undefined,
      preorder_slot_id: orderType === 'preorder' ? autoSlotId : undefined,
      preorder_awaiting_payment: orderType === 'preorder',
      vehicle_preference: vehiclePreference,
      items: orderItems,
    };
  };

  const handleDirectOnlineAnchorClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!isMountReady || Date.now() - mountedAtRef.current < 300) {
      e.preventDefault();
      return;
    }

    setErrorMsg('');

    if (!customerName.trim()) {
      e.preventDefault();
      setErrorMsg(lang === 'bn' ? 'অনুগ্রহ করে আপনার নাম লিখুন।' : 'Please enter your full name.');
      return;
    }

    const cleanPhone = phone.trim().replace(/[-\s]/g, '');
    if (!cleanPhone || cleanPhone.length < 11) {
      e.preventDefault();
      setErrorMsg(
        lang === 'bn'
          ? 'অনুগ্রহ করে সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 01712345678)।'
          : 'Please enter a valid 11-digit phone number (e.g. 01712345678).'
      );
      return;
    }

    if (!address.trim()) {
      e.preventDefault();
      setErrorMsg(
        lang === 'bn'
          ? 'অনুগ্রহ করে পূর্ণ ডেলিভারি ঠিকানা লিখুন।'
          : 'Please enter your specific delivery address.'
      );
      return;
    }

    if (!prefetchedZiniSession) {
      e.preventDefault();
      return;
    }

    const orderDraftPayload = buildOrderDraftPayload(cleanPhone, 'zinipay');
    const pendingDraftStr = JSON.stringify({
      pendingOrderId: prefetchedZiniSession.pendingOrderId,
      pendingOrderCode: prefetchedZiniSession.pendingOrderCode,
      invoiceId: prefetchedZiniSession.invoiceId,
      draft: orderDraftPayload,
    });

    try {
      sessionStorage.setItem('pengufood_pending_online_order_v1', pendingDraftStr);
      localStorage.setItem('pengufood_pending_online_order_v1', pendingDraftStr);
    } catch {
      // ignore
    }

    isRedirectingAfterSubmitRef.current = true;
    setRedirectingPaymentUrl(prefetchedZiniSession.paymentUrl);
    setPendingVerifySession({
      invoiceId: prefetchedZiniSession.invoiceId,
      orderCode: prefetchedZiniSession.pendingOrderCode,
    });
  };

  const handleConfirmOrder = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();

    // Prevent ghost-click / touch-through from CartPage or duplicate submissions
    if (!isMountReady || Date.now() - mountedAtRef.current < 300) {
      return;
    }
    if (isSubmitting || isRedirectingAfterSubmitRef.current) {
      return;
    }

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

    if (paymentMethod !== 'cod' && paymentMethod !== 'zinipay') {
      setErrorMsg(
        lang === 'bn'
          ? 'অনুগ্রহ করে একটি পেমেন্ট মেথড নির্বাচন করুন।'
          : 'Please select a payment method.'
      );
      return;
    }

    // Respect customer's explicitly selected payment method ('cod' vs 'zinipay')
    const effectivePaymentMethod: PaymentMethod = paymentMethod;

    setIsSubmitting(true);

    try {
      const orderDraftPayload = buildOrderDraftPayload(cleanPhone, effectivePaymentMethod);
      const autoPreorderDate = new Date().toISOString().slice(0, 10);
      const autoSlotId = 'slot-shop-open';
      const autoSlotLabel = 'দোকান খুললেই ডেলিভারি';

      // CASE A: ONLINE PAYMENT -> Redirect to live payment gateway URL! Do NOT auto-place order before payment!
      if (effectivePaymentMethod === 'zinipay') {
        const pendingOrderId =
          prefetchedZiniSession?.pendingOrderId || `ord-${Date.now()}`;
        const pendingOrderCode =
          prefetchedZiniSession?.pendingOrderCode ||
          `PF-${Math.floor(1000 + Math.random() * 9000)}`;

        const paymentInit = prefetchedZiniSession
          ? {
              success: true,
              invoiceId: prefetchedZiniSession.invoiceId,
              paymentUrl: prefetchedZiniSession.paymentUrl,
              message: undefined,
            }
          : await PaymentClient.initiateZiniPaySession({
              orderId: pendingOrderId,
              orderCode: pendingOrderCode,
              orderType,
              paymentMethod: 'zinipay',
              preferredChannel: 'zinipay',
              amount: effectiveGrandTotal,
              customerName: customerName.trim(),
              customerPhone: cleanPhone,
              preorderDate: orderType === 'preorder' ? autoPreorderDate : undefined,
              preorderSlotId: orderType === 'preorder' ? autoSlotId : undefined,
              preorderSlotLabel: orderType === 'preorder' ? autoSlotLabel : undefined,
            });

        if (!paymentInit.success || !paymentInit.invoiceId) {
          setErrorMsg(
            paymentInit.message ||
              (lang === 'bn'
                ? 'পেমেন্ট সেশন তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
                : 'Could not initiate payment session. Please try again.')
          );
          setIsSubmitting(false);
          return;
        }

        const pendingDraftStr = JSON.stringify({
          pendingOrderId,
          pendingOrderCode,
          invoiceId: paymentInit.invoiceId,
          draft: orderDraftPayload,
        });

        // Store the draft in both sessionStorage and localStorage so it persists across redirects/tabs and only creates the order once payment is verified
        try {
          sessionStorage.setItem('pengufood_pending_online_order_v1', pendingDraftStr);
          localStorage.setItem('pengufood_pending_online_order_v1', pendingDraftStr);
        } catch {
          // ignore storage quota errors
        }

        isRedirectingAfterSubmitRef.current = true;
        const targetPaymentUrl = paymentInit.paymentUrl;

        if (targetPaymentUrl && targetPaymentUrl.startsWith('http')) {
          setPendingVerifySession({
            invoiceId: paymentInit.invoiceId,
            orderCode: pendingOrderCode,
          });
          setRedirectingPaymentUrl(targetPaymentUrl);
          setIsSubmitting(false);

          if (typeof window !== 'undefined' && window.self === window.top) {
            window.location.assign(targetPaymentUrl);
          }
          return;
        }

        setErrorMsg(
          lang === 'bn'
            ? 'ZiniPay চেকআউট লিংক পাওয়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
            : 'Could not retrieve ZiniPay checkout URL. Please try again.'
        );
        isRedirectingAfterSubmitRef.current = false;
        setIsSubmitting(false);
        return;
      }

      // CASE B: CASH ON DELIVERY (COD) -> Distinct from ZiniPay online flow; create order immediately with payment_status: 'unpaid'
      const newOrder = Store.createOrder({
        ...orderDraftPayload,
        payment_method: 'cod',
        payment_provider: 'cod',
        payment_gateway_method: 'cod',
        payment_status: 'unpaid',
      });

      await PaymentClient.recordCodOrderTransaction({
        orderId: newOrder.id,
        orderCode: newOrder.order_code,
        amount: effectiveGrandTotal,
        customerName: customerName.trim(),
        customerPhone: cleanPhone,
      });

      isRedirectingAfterSubmitRef.current = true;
      clearCart();

      // Regular COD Order -> Trigger WhatsApp & Confetti and navigate to order tracking
      const siteSettings = Store.getSiteSettings();
      triggerAutoWhatsAppOrder(
        newOrder,
        siteSettings,
        'new_order',
        Boolean(siteSettings.auto_whatsapp_order ?? true)
      );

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
    <div className="min-h-screen bg-[#FAFAFC] pb-24 md:pb-16 pt-4 sm:pt-6">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-5 sm:space-y-6">
        {/* Back Button & Title */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/cart')}
            className="w-10 h-10 rounded-full bg-white shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)] flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] transition-colors cursor-pointer shrink-0"
            aria-label={lang === 'bn' ? 'কার্টে ফিরুন' : 'Back to Cart'}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              {t('checkout.title')}
            </h1>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 items-start">
          {/* Left Column: Pre-order (only when shop is closed), Customer Details, Payment Selection */}
          <div className="md:col-span-7 space-y-5">
            {orderType === 'preorder' && (
              <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)]">
                <div className="w-full px-4 py-3.5 rounded-2xl border-2 border-emerald-600 bg-emerald-50/40 flex items-center justify-between">
                  <span className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <CalendarClock className="w-4 h-4 text-emerald-600" />
                    <span>{lang === 'bn' ? 'Pre-order (প্রি-অর্ডার)' : 'Pre-order'}</span>
                  </span>
                  <span className="w-5 h-5 rounded-md border-2 bg-emerald-600 border-emerald-600 text-white flex items-center justify-center">
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                </div>
              </div>
            )}

            {/* 2. Customer & Address Details */}
            <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] space-y-4">
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2 border-b border-slate-100 pb-3">
                <User className="w-4 h-4 text-[#FF6B1A]" />
                <span>{t('checkout.customer_info')}</span>
              </h3>

              {/* Name */}
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">
                  {t('checkout.name')} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.preventDefault();
                  }}
                  placeholder={t('checkout.name_placeholder')}
                  className="w-full px-4 py-3 rounded-2xl bg-[#FAFAFC] text-xs sm:text-sm text-slate-900 font-medium focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/30 transition-all"
                />
              </div>

              {/* Phone */}
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">
                  {t('checkout.phone')} <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#FF6B1A]" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.preventDefault();
                    }}
                    placeholder={t('checkout.phone_placeholder')}
                    className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[#FAFAFC] text-xs sm:text-sm text-slate-900 font-mono font-semibold focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/30 transition-all"
                  />
                </div>
              </div>

              {/* Multi-City & Area Dropdowns */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">
                    {lang === 'bn' ? 'শহর / উপজেলা নির্বাচন করুন' : 'Select City / Upazila'}{' '}
                    <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#FF6B1A]" />
                    <select
                      value={selectedCity.id}
                      onChange={(e) => {
                        const city = activeCities.find((c) => c.id === e.target.value);
                        if (city) setSelectedCity(city);
                      }}
                      className="w-full pl-10 pr-3 py-3 rounded-2xl bg-[#FFF0E6]/60 text-xs sm:text-sm font-bold text-slate-800 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/30 transition-all"
                    >
                      {activeCities.map((c) => (
                        <option key={c.id} value={c.id}>
                          {lang === 'bn' ? c.name_bn : c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">
                    {t('checkout.delivery_area')} <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <select
                      value={selectedArea.id}
                      onChange={(e) => {
                        const area = availableAreas.find((a) => a.id === e.target.value);
                        if (area) setSelectedArea(area);
                      }}
                      className="w-full pl-10 pr-3 py-3 rounded-2xl bg-[#FAFAFC] text-xs sm:text-sm font-semibold text-slate-800 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/30 transition-all"
                    >
                      {availableAreas.map((a) => (
                        <option key={a.id} value={a.id}>
                          {lang === 'bn' ? a.name_bn : a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Full Street Address */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-600">
                    {t('checkout.address')} <span className="text-red-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => handleUseCurrentLocation(true)}
                    disabled={isLocating}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF0E6] text-[11px] font-bold text-[#FF6B1A] hover:bg-orange-100 cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <Navigation className={`w-3 h-3 ${isLocating ? 'animate-spin' : ''}`} />
                    <span>
                      {isLocating
                        ? lang === 'bn'
                          ? 'লোকেশন খুঁজছে...'
                          : 'Detecting...'
                        : lang === 'bn'
                        ? 'বর্তমান লোকেশন ব্যবহার করুন'
                        : 'Use Current Location'}
                    </span>
                  </button>
                </div>
                <textarea
                  required
                  rows={2}
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    if (locationHint) setLocationHint('');
                  }}
                  placeholder={t('checkout.address_placeholder')}
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#FAFAFC] text-xs sm:text-sm text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/30 transition-all"
                />
                {locationHint && (
                  <p className="mt-1 text-[11px] font-medium text-amber-700">{locationHint}</p>
                )}

                {/* Quick Locality Selector (Sapleja, Kachubaria, etc.) */}
                {selectedCity.id === 'city-mathbaria' && (
                  <div className="space-y-1.5 pt-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-500">
                        {lang === 'bn' ? 'সঠিক এলাকা এক ক্লিকে সিলেক্ট করুন:' : 'Quick Select Locality:'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { name: 'সাপলেজা (Sapleza)', nameEn: 'Sapleza', areaId: 'area-sapleza' },
                        { name: 'কচুবড়িয়া (Kachubaria)', nameEn: 'Kachubaria', areaId: 'area-kachubaria' },
                        { name: 'সদর বাজার (Sadar)', nameEn: 'Sadar Bazar', areaId: 'area-sadar' },
                        { name: 'তুষখালী (Tuskhali)', nameEn: 'Tuskhali', areaId: 'area-tuskhali' },
                        { name: 'বন্দর রোড (Bandar)', nameEn: 'Bandar Road', areaId: 'area-bandar' },
                        { name: 'হাসপাতাল রোড (Hospital)', nameEn: 'Hospital Rd', areaId: 'area-hospital' },
                        { name: 'মিরুখালী (Mirukhali)', nameEn: 'Mirukhali', areaId: 'area-mirukhali' },
                        { name: 'বেতমোড় (Betmore)', nameEn: 'Betmore', areaId: 'area-betmore' },
                      ].map((loc) => {
                        const isSelected = selectedArea.id === loc.areaId;
                        return (
                          <button
                            key={loc.areaId}
                            type="button"
                            onClick={() => {
                              const foundArea = availableAreas.find((a) => a.id === loc.areaId);
                              if (foundArea) {
                                setSelectedArea(foundArea);
                                setAddress(
                                  lang === 'bn'
                                    ? `${loc.name}, মঠবাড়িয়া, পিরোজপুর`
                                    : `${loc.nameEn}, Mathbaria, Pirojpur`
                                );
                              }
                            }}
                            className={`px-3 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-[#FF6B1A] text-white border-[#FF6B1A] shadow-2xs'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-orange-300'
                            }`}
                          >
                            {lang === 'bn' ? loc.name : loc.nameEn}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Special Instructions & Food Preferences Textarea */}
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">
                  {lang === 'bn'
                    ? 'বিশেষ নির্দেশনা (ঐচ্ছিক)'
                    : 'Special Instructions (Optional)'}
                </label>
                <textarea
                  rows={2}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder={
                    lang === 'bn'
                      ? 'যেমন: মরিচ একটু কম দেবেন, দরজায় বেল দেবেন না ইত্যাদি...'
                      : 'e.g. Less spicy, do not ring doorbell, delivery to 3rd floor...'
                  }
                  className="w-full px-4 py-3 rounded-2xl bg-[#FAFAFC] text-xs sm:text-sm text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/30 transition-all"
                />
              </div>
            </div>

            {/* 3. Payment Method Selection (Clean Online Payment vs COD with right-side tick box) */}
            <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-[#FF6B1A]" />
                  <span>
                    {lang === 'bn' ? 'পেমেন্ট মেথড' : 'Payment Method'}
                  </span>
                </h3>
              </div>

              <div className="space-y-2.5">
                {/* Cash on Delivery (COD) */}
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMethod('cod');
                    setRedirectingPaymentUrl(null);
                  }}
                  className={`w-full px-4 py-3.5 rounded-2xl border-2 flex items-center justify-between transition-all cursor-pointer ${
                    paymentMethod === 'cod'
                      ? 'border-[#FF6B1A] bg-[#FFF0E6]/40'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="text-left">
                    <span className="text-sm font-extrabold text-slate-900 block">
                      {lang === 'bn'
                        ? 'ক্যাশ অন ডেলিভারি (Cash on Delivery)'
                        : 'Cash on Delivery (COD)'}
                    </span>
                    <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                      {lang === 'bn'
                        ? 'খাবার ডেলিভারি পাওয়ার সময় নগদ টাকা পরিশোধ করুন'
                        : 'Pay in cash upon delivery'}
                    </p>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 ml-3 transition-all ${
                      paymentMethod === 'cod'
                        ? 'bg-[#FF6B1A] border-[#FF6B1A] text-white'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    {paymentMethod === 'cod' && (
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    )}
                  </span>
                </button>

                {/* Online Payment */}
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMethod('zinipay');
                    setRedirectingPaymentUrl(null);
                  }}
                  className={`w-full px-4 py-3.5 rounded-2xl border-2 flex items-center justify-between transition-all cursor-pointer ${
                    paymentMethod === 'zinipay'
                      ? 'border-emerald-600 bg-emerald-50/40'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="text-left">
                    <span className="text-sm font-extrabold text-slate-900 block">
                      {lang === 'bn' ? 'অনলাইন পেমেন্ট (Online Payment)' : 'Online Payment'}
                    </span>
                    <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                      {lang === 'bn'
                        ? 'বিকাশ, নগদ, রকেট বা উপায়ের মাধ্যমে তাৎক্ষণিক পেমেন্ট করুন'
                        : 'Instant payment via bKash, Nagad, Rocket, or Upay'}
                    </p>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 ml-3 transition-all ${
                      paymentMethod === 'zinipay'
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    {paymentMethod === 'zinipay' && (
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    )}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Summary & Submit */}
          <div className="md:col-span-5 bg-white p-5 sm:p-6 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-extrabold text-slate-900">
                {t('order.summary')}
              </h3>
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                  orderType === 'preorder'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-orange-100 text-[#FF6B1A]'
                }`}
              >
                {orderType === 'preorder'
                  ? lang === 'bn'
                    ? 'প্রি-অর্ডার'
                    : 'Pre-order'
                  : lang === 'bn'
                  ? 'রেগুলার অর্ডার'
                  : 'Regular Order'}
              </span>
            </div>

            {/* Items summary */}
            <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
              {items.map(({ food, quantity, portion_size, special_note }) => {
                const rest = Store.getRestaurantById(food.restaurant_id);
                const restName = rest ? (lang === 'bn' ? rest.name_bn : rest.name) : '';
                return (
                  <div
                    key={food.id}
                    className="flex items-start justify-between text-xs text-slate-700"
                  >
                    <div className="min-w-0 pr-2">
                      <span className="line-clamp-1 font-bold text-slate-900">
                        {lang === 'bn' ? food.name_bn : food.name} × {quantity}
                      </span>
                      {portion_size && (
                        <span className="text-[10px] text-slate-500 font-semibold block">
                          সাইজ: {portion_size}
                        </span>
                      )}
                      {restName && (
                        <span className="text-[10px] text-[#FF6B1A] font-semibold flex items-center gap-1 truncate">
                          <StoreIcon className="w-3 h-3 shrink-0" />
                          <span className="truncate">{restName}</span>
                        </span>
                      )}
                      {special_note && (
                        <span className="text-[10px] text-slate-400 italic block truncate">
                          &ldquo;{special_note}&rdquo;
                        </span>
                      )}
                    </div>
                    <span className="font-mono tabular-nums font-bold text-slate-900 shrink-0">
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
                <div>
                  <span>
                    {t('cart.delivery_fee')} ({vehiclePreference === 'cycle' ? 'Cycle' : 'Bike'})
                  </span>
                  {distanceKm !== null && (
                    <span className="block text-[10px] text-emerald-700 font-bold">
                      রেস্তোরাঁ থেকে দূরত্ব: {distanceKm} কিমি
                    </span>
                  )}
                </div>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {formatPrice(finalDeliveryCharge)}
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

              {/* Minimal Use Token Strip - Only shown when customer has usable tokens (>= 5 tokens = ৳1) */}
              {maxUsableTokens >= tokensPerBdt && (
                <div className="py-2 px-3 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-2 text-xs font-bold text-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Ticket className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span className="truncate">
                        {lang === 'bn'
                          ? `${availableTokens} টোকেন (${formatPrice(Store.calculateTokenDiscount(maxUsableTokens, tokenRules))})`
                          : `${availableTokens} Tokens (${formatPrice(Store.calculateTokenDiscount(maxUsableTokens, tokenRules))})`}
                      </span>
                    </div>

                    {appliedTokens > 0 ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-emerald-700 font-mono font-extrabold">
                          -{formatPrice(effectiveTokenDiscount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setTokenInput('');
                            applyTokens(0);
                            setShowTokenEditor(false);
                          }}
                          className="text-[11px] text-red-600 hover:underline cursor-pointer font-bold"
                        >
                          {lang === 'bn' ? 'বাদ দিন' : 'Remove'}
                        </button>
                      </div>
                    ) : !showTokenEditor ? (
                      <button
                        type="button"
                        onClick={() => {
                          setShowTokenEditor(true);
                          setTokenInput(maxUsableTokens.toString());
                        }}
                        className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-extrabold transition-colors cursor-pointer shrink-0"
                      >
                        {lang === 'bn' ? 'টোকেন ব্যবহার' : 'Use Token'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowTokenEditor(false)}
                        className="text-[11px] text-slate-500 hover:text-slate-700 cursor-pointer font-bold shrink-0"
                      >
                        {lang === 'bn' ? 'বন্ধ' : 'Close'}
                      </button>
                    )}
                  </div>

                  {showTokenEditor && appliedTokens === 0 && (
                    <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-amber-200/60">
                      <span className="text-[10px] text-amber-800 font-semibold">
                        {lang === 'bn'
                          ? `১০ টোকেন = ৳${bdtPer10Tokens}`
                          : `10 tokens = ৳${bdtPer10Tokens}`}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (maxUsableTokens >= tokensPerBdt) {
                              setTokenInput(maxUsableTokens.toString());
                              applyTokens(maxUsableTokens);
                              setShowTokenEditor(false);
                              setErrorMsg('');
                            }
                          }}
                          className="px-2 py-1 rounded-lg bg-amber-200 hover:bg-amber-300 text-amber-900 text-[10px] font-extrabold transition-colors cursor-pointer"
                        >
                          {lang === 'bn' ? 'সব (All)' : 'All'}
                        </button>
                        <input
                          type="number"
                          min={tokensPerBdt}
                          max={maxUsableTokens}
                          step={tokensPerBdt}
                          value={tokenInput}
                          onChange={(e) => setTokenInput(e.target.value)}
                          placeholder={maxUsableTokens.toString()}
                          className="w-14 px-1.5 py-1 rounded-lg bg-white text-xs font-mono font-bold border border-amber-300 text-center focus:outline-hidden"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const rawVal = parseInt(tokenInput || '0', 10);
                            const clamped = Math.min(rawVal > 0 ? rawVal : maxUsableTokens, maxUsableTokens);
                            const snapped = Math.floor(clamped / tokensPerBdt) * tokensPerBdt;
                            if (snapped >= tokensPerBdt) {
                              setTokenInput(snapped.toString());
                              applyTokens(snapped);
                              setShowTokenEditor(false);
                              setErrorMsg('');
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-extrabold transition-colors cursor-pointer"
                        >
                          {lang === 'bn' ? 'প্রয়োগ' : 'Apply'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-base font-extrabold text-slate-900">
                <span>{t('cart.total')}</span>
                <span className="text-xl text-[#FF6B1A] font-mono tabular-nums">
                  {formatPrice(effectiveGrandTotal)}
                </span>
              </div>
            </div>

            <div className="pt-2 space-y-2.5">
              <div className="px-3.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-[11px] font-bold text-slate-700">
                <span>{lang === 'bn' ? 'নির্বাচিত পেমেন্ট:' : 'Selected Payment:'}</span>
                <span
                  className={
                    paymentMethod === 'zinipay' ? 'text-emerald-700' : 'text-[#FF6B1A]'
                  }
                >
                  {paymentMethod === 'zinipay'
                    ? lang === 'bn'
                      ? 'অনলাইন পেমেন্ট'
                      : 'Online Payment'
                    : lang === 'bn'
                    ? 'ক্যাশ অন ডেলিভারি (COD)'
                    : 'Cash on Delivery (COD)'}
                </span>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 font-bold text-center">
                  {errorMsg}
                </div>
              )}

              {redirectingPaymentUrl ? (
                <div className="space-y-2">
                  <a
                    href={redirectingPaymentUrl}
                    target={typeof window !== 'undefined' && window.self !== window.top ? '_blank' : '_self'}
                    rel="noopener noreferrer"
                    className="w-full py-3.5 px-5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold transition-all shadow-[0_8px_20px_-6px_rgba(5,150,105,0.45)] flex items-center justify-center gap-2 cursor-pointer text-center"
                  >
                    <Lock className="w-4 h-4" />
                    <span>
                      {lang === 'bn'
                        ? `ZiniPay পেমেন্ট পেজ ওপেন করুন (${formatPrice(effectiveGrandTotal)})`
                        : `Open ZiniPay Checkout (${formatPrice(effectiveGrandTotal)})`}
                    </span>
                  </a>
                  {pendingVerifySession && (
                    <button
                      type="button"
                      disabled={checkingIframePayment}
                      onClick={async () => {
                        setCheckingIframePayment(true);
                        const res = await PaymentClient.verifyPaymentServerSide({
                          invoiceId: pendingVerifySession.invoiceId,
                          orderCode: pendingVerifySession.orderCode,
                          actor: 'customer',
                        });
                        setCheckingIframePayment(false);
                        if (res.status === 'paid') {
                          finalizeVerifiedIframePayment(
                            pendingVerifySession.invoiceId,
                            res.transaction?.order_code || pendingVerifySession.orderCode,
                            res.transaction?.transaction_id
                          );
                        } else {
                          setErrorMsg(
                            lang === 'bn'
                              ? 'ZiniPay পেজে পেমেন্ট সম্পন্ন করার পর এখানে অটো কনফার্ম হবে।'
                              : 'Complete payment on the ZiniPay page — your order will confirm automatically.'
                          );
                        }
                      }}
                      className="w-full py-2.5 px-4 rounded-full bg-white border border-emerald-200 text-emerald-700 text-xs font-bold hover:bg-emerald-50 transition-colors cursor-pointer"
                    >
                      {checkingIframePayment
                        ? lang === 'bn'
                          ? 'যাচাই করা হচ্ছে...'
                          : 'Checking ZiniPay status...'
                        : lang === 'bn'
                        ? 'পেমেন্ট শেষ হলে স্ট্যাটাস যাচাই করুন'
                        : 'Already Paid on ZiniPay? Verify Now'}
                    </button>
                  )}
                </div>
              ) : paymentMethod === 'zinipay' &&
                prefetchedZiniSession?.paymentUrl &&
                prefetchedZiniSession.paymentUrl.startsWith('http') &&
                typeof window !== 'undefined' &&
                !prefetchedZiniSession.paymentUrl.startsWith(window.location.origin) ? (
                <a
                  href={prefetchedZiniSession.paymentUrl}
                  target={window.self !== window.top ? '_blank' : '_self'}
                  rel="noopener noreferrer"
                  onClick={handleDirectOnlineAnchorClick}
                  className="w-full py-3.5 px-5 rounded-full active:scale-[0.98] bg-emerald-600 hover:bg-emerald-700 shadow-[0_8px_20px_-6px_rgba(5,150,105,0.45)] text-white text-sm font-extrabold transition-all flex items-center justify-center gap-2 cursor-pointer text-center"
                >
                  <Lock className="w-4 h-4" />
                  <span>
                    {lang === 'bn'
                      ? `অর্ডার নিশ্চিত করুন (${formatPrice(effectiveGrandTotal)})`
                      : `Confirm Order (${formatPrice(effectiveGrandTotal)})`}
                  </span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={handleConfirmOrder}
                  disabled={isSubmitting || !isMountReady}
                  className={`w-full py-3.5 px-5 rounded-full active:scale-[0.98] disabled:opacity-70 text-white text-sm font-extrabold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    paymentMethod === 'zinipay'
                      ? 'bg-emerald-600 hover:bg-emerald-700 shadow-[0_8px_20px_-6px_rgba(5,150,105,0.45)]'
                      : 'bg-[#FF6B1A] hover:bg-[#E85B0D] shadow-[0_8px_20px_-6px_rgba(255,107,26,0.45)]'
                  }`}
                >
                  <Lock className="w-4 h-4" />
                  <span>
                    {isSubmitting
                      ? t('checkout.submitting')
                      : lang === 'bn'
                      ? `অর্ডার নিশ্চিত করুন (${formatPrice(effectiveGrandTotal)})`
                      : `Confirm Order (${formatPrice(effectiveGrandTotal)})`}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

