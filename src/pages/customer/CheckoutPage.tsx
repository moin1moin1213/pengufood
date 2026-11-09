import confetti from 'canvas-confetti';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Lock,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
  Store as StoreIcon,
  Ticket,
  User,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  calculateDeliveryFeeFromDistance,
  calculateHaversineDistanceKm,
  Coordinates,
  formatGoogleMapsCoords,
  getGoogleMapsSearchUrl,
  getOsmViewUrl,
  REGIONAL_CITY_COORDINATES,
  requestDeviceLocation,
  reverseGeocodeOsm,
  saveCustomerCoordinates,
} from '../../services/geo';
import { OsmMap, OsmMarkerItem, OsmPolylineItem } from '../../components/common/OsmMap';
import { Store } from '../../services/store';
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
    isRealCustomer && currentUser.address !== 'Central Dispatch Control, Mathbaria'
      ? currentUser.address || ''
      : ''
  );
  const [customerCoords, setCustomerCoords] = useState<Coordinates | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [gpsStatusText, setGpsStatusText] = useState('');
  const [gpsError, setGpsError] = useState(false);
  const [copiedCoords, setCopiedCoords] = useState(false);
  const [instructions, setInstructions] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  // Effective delivery charge and grand total
  const finalDeliveryCharge =
    dynamicDistanceCalc !== null ? dynamicDistanceCalc.fee : deliveryFee;
  const effectiveGrandTotal = Math.max(0, subtotal + finalDeliveryCharge - discountAmount);

  const formattedCoordsString = customerCoords
    ? formatGoogleMapsCoords(customerCoords.latitude, customerCoords.longitude)
    : '';
  const osmViewUrl = customerCoords
    ? getOsmViewUrl(customerCoords.latitude, customerCoords.longitude)
    : '';
  const googleMapsUrl = customerCoords
    ? getGoogleMapsSearchUrl(customerCoords.latitude, customerCoords.longitude)
    : '';

  const applySelectedCoordinates = async (lat: number, lng: number, fromMapClick = false) => {
    const newCoords: Coordinates = {
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
      timestamp: Date.now(),
    };
    setCustomerCoords(newCoords);
    saveCustomerCoordinates(newCoords);
    setGpsError(false);
    setErrorMsg('');

    const calcDist = calculateHaversineDistanceKm(
      newCoords.latitude,
      newCoords.longitude,
      restaurantCoords.lat,
      restaurantCoords.lng
    );

    setGpsStatusText(
      fromMapClick
        ? `✅ ম্যাপে আপনার ডেলিভারি পিন সেট হয়েছে! (রেস্তোরাঁ থেকে দূরত্ব: ${calcDist} কিমি)`
        : `✅ আপনার লাইভ GPS লোকেশন যুক্ত হয়েছে! (রেস্তোরাঁ থেকে দূরত্ব: ${calcDist} কিমি)`
    );

    // Reverse Geocode via OpenStreetMap Nominatim (Free, No API Key)
    const osmAddress = await reverseGeocodeOsm(newCoords.latitude, newCoords.longitude);
    if (osmAddress) {
      if (!address || address.trim().length < 5 || address.startsWith('📍')) {
        setAddress(`📍 ${osmAddress}`);
      }
    } else if (!address || address.trim().length < 5 || address.startsWith('📍')) {
      setAddress(
        `📍 জিপিএস লোকেশন: (${newCoords.latitude.toFixed(5)}, ${newCoords.longitude.toFixed(5)})`
      );
    }
  };

  const handleAutoDetectGPS = async () => {
    setIsLocating(true);
    setGpsStatusText('');
    setGpsError(false);
    try {
      const res = await requestDeviceLocation();
      if (res.success && res.coords) {
        if (res.closestCityId) {
          const matched = activeCities.find((c) => c.id === res.closestCityId);
          if (matched) setSelectedCity(matched);
        }
        await applySelectedCoordinates(res.coords.latitude, res.coords.longitude, false);
      } else {
        setGpsError(true);
        setGpsStatusText(
          res.error ||
            (lang === 'bn'
              ? 'ফোনের Location (GPS) অন করে Allow দিন অথবা নিচের ম্যাপে ট্যাপ করে আপনার পিন বসিয়ে দিন।'
              : 'Turn on device GPS or tap on the map below to set your delivery pin.')
        );
      }
    } finally {
      setIsLocating(false);
    }
  };

  // Auto-request and continuously watch live GPS location when checkout is open
  useEffect(() => {
    let manualOverride = false;
    try {
      const cachedRaw = localStorage.getItem('pengufood_live_customer_gps');
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (cached?.latitude && cached?.longitude) {
          applySelectedCoordinates(Number(cached.latitude), Number(cached.longitude), false);
        }
      }
    } catch {
      // ignore
    }

    handleAutoDetectGPS();

    let watchId: number | null = null;
    if (typeof window !== 'undefined' && 'geolocation' in navigator) {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          if (!manualOverride) {
            applySelectedCoordinates(pos.coords.latitude, pos.coords.longitude, false);
          }
        },
        () => {},
        { enableHighAccuracy: true, maximumAge: 8000, timeout: 15000 }
      );
    }

    return () => {
      manualOverride = true;
      if (watchId !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checkoutMapMarkers = useMemo<OsmMarkerItem[]>(() => {
    const list: OsmMarkerItem[] = [
      {
        id: 'rest-origin',
        lat: restaurantCoords.lat,
        lng: restaurantCoords.lng,
        type: 'restaurant',
        label: orderedRestaurant
          ? orderedRestaurant.name_bn || orderedRestaurant.name
          : 'রেস্তোরাঁ (Restaurant)',
        subLabel: orderedRestaurant?.address_bn || orderedRestaurant?.address || 'পিকআপ পয়েন্ট',
      },
    ];
    if (customerCoords) {
      list.push({
        id: 'cust-dest',
        lat: customerCoords.latitude,
        lng: customerCoords.longitude,
        type: 'customer',
        label: customerName.trim() || 'আপনার ডেলিভারি লোকেশন',
        subLabel: address || formattedCoordsString,
        badgeText: distanceKm !== null ? `${distanceKm} KM` : undefined,
        draggable: true,
      });
    }
    return list;
  }, [restaurantCoords, orderedRestaurant, customerCoords, customerName, address, formattedCoordsString, distanceKm]);

  const checkoutMapPolylines = useMemo<OsmPolylineItem[]>(() => {
    if (!customerCoords) return [];
    return [
      {
        id: 'rest-to-cust',
        points: [
          [restaurantCoords.lat, restaurantCoords.lng],
          [customerCoords.latitude, customerCoords.longitude],
        ],
        color: '#FF6B1A',
        dashed: true,
        label: distanceKm !== null ? `${distanceKm} কিমি` : undefined,
      },
    ];
  }, [customerCoords, restaurantCoords, distanceKm]);

  const handleCopyCoords = () => {
    if (!formattedCoordsString) return;
    navigator.clipboard?.writeText(formattedCoordsString);
    setCopiedCoords(true);
    setTimeout(() => setCopiedCoords(false), 2000);
  };

  if (items.length === 0) {
    navigate('/cart');
    return null;
  }

  const handleSubmitOrder = async (e: React.FormEvent) => {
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

    // MANDATORY GPS LOCATION CHECK
    let activeCoords = customerCoords;
    if (
      !activeCoords ||
      typeof activeCoords.latitude !== 'number' ||
      typeof activeCoords.longitude !== 'number'
    ) {
      setIsLocating(true);
      const gpsRes = await requestDeviceLocation();
      setIsLocating(false);
      if (gpsRes.success && gpsRes.coords) {
        activeCoords = gpsRes.coords;
        setCustomerCoords(gpsRes.coords);
        setGpsError(false);
      } else {
        setGpsError(true);
        setErrorMsg(
          lang === 'bn'
            ? 'অর্ডার করার জন্য আপনার ফোনের লোকেশন (GPS) অন করা আবশ্যক। অনুগ্রহ করে ফোনের লোকেশন অন করে "লোকেশন অন করুন" বাটনে ক্লিক করে Allow দিন।'
            : 'Turning on GPS Location is required to place an order. Please enable device Location and allow access.'
        );
        return;
      }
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

      const newOrder = Store.createOrder({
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
        total_amount: effectiveGrandTotal,
        status: 'pending',
        payment_method: 'cod',
        payment_status: 'pending',
        vehicle_preference: vehiclePreference,
        items: orderItems,
      });

      clearCart();

      // Trigger Auto WhatsApp order confirmation message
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
            </div>

            {/* Multi-City & Area Dropdowns */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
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
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-orange-200 bg-orange-50/40 text-xs sm:text-sm font-bold text-slate-800 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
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
                <label className="block text-xs font-bold text-slate-700 mb-1">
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
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-semibold text-slate-800 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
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

            {/* Mandatory Live GPS Location & Distance Box */}
            <div
              className={`p-4 rounded-2xl border-2 space-y-3 transition-all ${
                customerCoords
                  ? 'bg-gradient-to-r from-emerald-50/90 to-teal-50/90 border-emerald-300'
                  : gpsError
                  ? 'bg-red-50/90 border-red-300'
                  : 'bg-gradient-to-r from-orange-50/90 to-amber-50/90 border-orange-300'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      customerCoords
                        ? 'bg-emerald-600 text-white'
                        : gpsError
                        ? 'bg-red-600 text-white'
                        : 'bg-orange-100 text-[#FF6B1A]'
                    }`}
                  >
                    {customerCoords ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : gpsError ? (
                      <AlertTriangle className="w-5 h-5" />
                    ) : (
                      <Navigation className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-slate-900">
                        {lang === 'bn'
                          ? 'লাইভ জিপিএস লোকেশন'
                          : 'Live GPS Location'}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          customerCoords
                            ? 'bg-emerald-600 text-white'
                            : 'bg-red-600 text-white'
                        }`}
                      >
                        {customerCoords
                          ? lang === 'bn'
                            ? 'যাচাইকৃত'
                            : 'Verified'
                          : lang === 'bn'
                          ? 'বাধ্যতামূলক'
                          : 'Required'}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-600 block mt-0.5">
                      {orderedRestaurant
                        ? lang === 'bn'
                          ? `রেস্তোরাঁ: ${orderedRestaurant.name_bn || orderedRestaurant.name}`
                          : `Restaurant: ${orderedRestaurant.name}`
                        : 'নির্বাচিত রেস্তোরাঁ'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAutoDetectGPS}
                  disabled={isLocating}
                  className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50 self-start sm:self-auto transition-all ${
                    customerCoords
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-[#FF6B1A] hover:bg-[#E85B0D] text-white'
                  }`}
                >
                  <Navigation className={`w-3.5 h-3.5 ${isLocating ? 'animate-spin' : ''}`} />
                  <span>
                    {isLocating
                      ? lang === 'bn'
                        ? 'লোকেশন নেওয়া হচ্ছে...'
                        : 'Locating...'
                      : customerCoords
                      ? lang === 'bn'
                        ? 'লোকেশন আপডেট করুন'
                        : 'Update Location'
                      : lang === 'bn'
                      ? 'লোকেশন অন করুন'
                      : 'Turn On Location'}
                  </span>
                </button>
              </div>

              {gpsStatusText && (
                <p
                  className={`text-xs font-bold p-2.5 rounded-xl border ${
                    customerCoords
                      ? 'text-emerald-800 bg-emerald-100/70 border-emerald-200'
                      : 'text-red-800 bg-red-100/80 border-red-200'
                  }`}
                >
                  {gpsStatusText}
                </p>
              )}

              {/* Interactive Map Pin Picker */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                  <span>🗺️ লাইভ ম্যাপে আপনার অবস্থান ও দূরত্ব:</span>
                  <span className="text-[#FF6B1A]">ম্যাপে ট্যাপ করে পিন সরানো যাবে</span>
                </div>
                <OsmMap
                  center={
                    customerCoords
                      ? { lat: customerCoords.latitude, lng: customerCoords.longitude }
                      : restaurantCoords
                  }
                  zoom={15}
                  markers={checkoutMapMarkers}
                  polylines={checkoutMapPolylines}
                  heightClassName="h-56 sm:h-64"
                  interactivePin={true}
                  autoFitBounds={Boolean(customerCoords)}
                  onSelectLocation={(lat, lng) => {
                    applySelectedCoordinates(lat, lng, true);
                  }}
                />
              </div>

              {/* Coordinates (Latitude, Longitude) & Map Links */}
              {customerCoords && formattedCoordsString ? (
                <div className="p-3 bg-white rounded-xl border border-emerald-200 space-y-2 shadow-2xs">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        GPS কোঅর্ডিনেট (Lat, Lng)
                      </span>
                      <span className="font-mono text-xs sm:text-sm font-black text-slate-900 select-all">
                        {formattedCoordsString}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleCopyCoords}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                          copiedCoords
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                        }`}
                        title="কপি করুন"
                      >
                        {copiedCoords ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>কপি হয়েছে</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>কপি</span>
                          </>
                        )}
                      </button>
                      <a
                        href={osmViewUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>ম্যাপ</span>
                      </a>
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Distance in KM Badge */}
              <div className="flex items-center justify-between p-2.5 bg-white rounded-xl border border-orange-200/80">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#FF6B1A]" />
                  <span className="text-xs font-bold text-slate-700">
                    {lang === 'bn' ? 'রেস্তোরাঁ থেকে আপনার দূরত্ব (KM):' : 'Distance to Restaurant (KM):'}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-sm font-black text-[#FF6B1A]">
                    {distanceKm !== null ? `${distanceKm} কিমি (KM)` : 'ম্যাপে ট্যাপ করুন বা লোকেশন অন করুন'}
                  </span>
                  {dynamicDistanceCalc && (
                    <span className="block text-[10px] text-slate-500 font-semibold">
                      ডেলিভারি চার্জ: ৳{dynamicDistanceCalc.fee} • সময়: {dynamicDistanceCalc.estimatedMinutes}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Full Street Address */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-slate-700">
                  {t('checkout.address')} <span className="text-red-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={handleAutoDetectGPS}
                  disabled={isLocating}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#FF6B1A] hover:underline cursor-pointer disabled:opacity-50"
                >
                  <Navigation className={`w-3 h-3 ${isLocating ? 'animate-spin' : ''}`} />
                  <span>{lang === 'bn' ? 'বর্তমান লোকেশন ব্যবহার করুন' : 'Use Current Location'}</span>
                </button>
              </div>
              <textarea
                required
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={t('checkout.address_placeholder')}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm text-slate-800 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
              />
            </div>

            {/* Special Instructions & Food Preferences Textarea */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {lang === 'bn'
                  ? 'স্পেশাল ডেলিভারি নির্দেশনা বা খাবারের পছন্দ (যেমন: ঝাল কম দিন, বাসা ৩য় তলায়)'
                  : 'Special Delivery Instructions or Food Preferences'}
              </label>
              <textarea
                rows={3}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? 'যেমন: মরিচ একটু কম দেবেন, দরজায় বেল দেবেন না ইত্যাদি...'
                    : 'e.g. Less spicy, do not ring doorbell, delivery to 3rd floor...'
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm text-slate-800 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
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
              <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-base font-bold text-[#202124]">
                <span>{t('cart.total')}</span>
                <span className="text-lg text-[#FF6B1A] font-mono tabular-nums">
                  {formatPrice(effectiveGrandTotal)}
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
