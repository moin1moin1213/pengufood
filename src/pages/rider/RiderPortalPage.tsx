import React, { useEffect, useRef, useState } from 'react';
import {
  Bike,
  Phone,
  Lock,
  LogOut,
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  Wallet,
  ShieldCheck,
  RefreshCw,
  User,
  KeyRound,
  Eye,
  EyeOff,
  Package,
  Store as StoreIcon,
  MessageCircle,
  AlertCircle,
  Sparkles,
  ExternalLink,
  Copy,
  Check,
  Gauge,
  Camera,
  Star,
  Trash2,
  Shield,
  ChevronRight,
} from 'lucide-react';
import { Store, subscribeToStore } from '../../services/store';
import { Rider, Order, Restaurant } from '../../types';
import { useLanguage } from '../../context/LanguageContext';
import { Logo } from '../../components/common/Logo';
import { RiderEarningsPage } from './RiderEarningsPage';
import { useRiderGeolocation } from '../../hooks/useRiderGeolocation';
import {
  MapContainer,
  MapMarkerItem,
  MapPolylineItem,
} from '../../components/common/MapContainer';
import {
  calculatePreciseDistanceKm,
  formatGoogleMapsCoords,
  getOsmDirectionsUrl,
  getOsmViewUrl,
  resolveOrderGeoSummary,
} from '../../services/geo';
import { showBrowserNotification } from '../../utils/notifications';

interface RiderPortalPageProps {
  navigate: (route: string) => void;
}

export const RiderPortalPage: React.FC<RiderPortalPageProps> = ({ navigate }) => {
  const { lang, formatPrice } = useLanguage();
  const [riders, setRiders] = useState<Rider[]>(() => Store.getRiders());
  const [orders, setOrders] = useState<Order[]>(() => Store.getOrders());
  const [restaurants, setRestaurants] = useState<Restaurant[]>(() => Store.getRestaurants());

  const [currentRider, setCurrentRider] = useState<Rider | null>(() => {
    const savedId = localStorage.getItem('pengufood_rider_session');
    if (savedId) {
      return Store.getRiders().find((r) => r.id === savedId) || null;
    }
    return null;
  });

  // Login State
  const [phoneInput, setPhoneInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginSuccessMsg, setLoginSuccessMsg] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Forgot Password OTP State
  const [authView, setAuthView] = useState<'login' | 'forgot'>('login');
  const [resetPhone, setResetPhone] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetOtpToken, setResetOtpToken] = useState('');
  const [resetVerifiedToken, setResetVerifiedToken] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetStep, setResetStep] = useState<'phone' | 'otp' | 'new_password'>('phone');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState('');

  // Portal Navigation Tabs
  const [activeTab, setActiveTab] = useState<'orders' | 'map' | 'earnings-report' | 'profile'>('orders');
  const [isUpdatingLocation, setIsUpdatingLocation] = useState(false);
  const [locationNotice, setLocationNotice] = useState('');
  const [actionToast, setActionToast] = useState('');
  const [copiedOrderCoordId, setCopiedOrderCoordId] = useState<string | null>(null);

  // Change Password Form State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Profile Update Form State
  const [profileNameBn, setProfileNameBn] = useState('');
  const [profileNameEn, setProfileNameEn] = useState('');
  const [profileZone, setProfileZone] = useState('');
  const [profileVehicleType, setProfileVehicleType] = useState<'bike' | 'cycle'>('bike');
  const [profileVehicleNumber, setProfileVehicleNumber] = useState('');
  const [profileNid, setProfileNid] = useState('');
  const [profileImageUrl, setProfileImageUrl] = useState('');
  const [profilePhotoUploading, setProfilePhotoUploading] = useState(false);
  const [showImageUrlInput, setShowImageUrlInput] = useState(false);
  const riderPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (currentRider) {
      setProfileNameBn(currentRider.name_bn || currentRider.name || '');
      setProfileNameEn(currentRider.name || '');
      setProfileZone(currentRider.zone || 'সদর জোন');
      setProfileVehicleType(currentRider.vehicle_type || 'bike');
      setProfileVehicleNumber(currentRider.vehicle_number || '');
      setProfileNid(currentRider.nid_number || '');
      setProfileImageUrl(currentRider.image_url || '');
    }
  }, [currentRider?.id]);

  const showToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => {
      setActionToast((prev) => (prev === msg ? '' : prev));
    }, 3500);
  };

  // Play subtle Web Audio chime when a new customer order or assigned delivery arrives
  const playRiderChime = () => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(740, now);
      osc.frequency.setValueAtTime(987.77, now + 0.12);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.5);
    } catch {
      // ignore audio restrictions
    }
  };

  // Helper to play notification sound & safe ServiceWorker browser push notification
  const playNewOrderAlert = (orderCode: string, isPoolOrder = false) => {
    playRiderChime();
    try {
      void showBrowserNotification(
        isPoolOrder ? 'নতুন কাস্টমার অর্ডার এসেছে!' : 'নতুন ডেলিভারি অর্ডার!',
        {
          body: isPoolOrder
            ? `অর্ডার #${orderCode} ডেলিভারির জন্য অপেক্ষমান — দ্রুত Accept করুন!`
            : `অর্ডার #${orderCode} আপনার জন্য অ্যাসাইন করা হয়েছে।`,
          icon: '/icon-rider-192.png',
          tag: isPoolOrder
            ? `rider-portal-pool-${orderCode}`
            : `rider-portal-assigned-${orderCode}`,
          url: '/',
        }
      );
    } catch {
      // Never crash Rider UI if browser restricts notifications
    }
  };

  const seenAssignedIdsRef = React.useRef<Set<string> | null>(null);
  const seenPoolIdsRef = React.useRef<Set<string> | null>(null);
  const [acceptingOrderId, setAcceptingOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (!currentRider) {
      seenAssignedIdsRef.current = null;
      seenPoolIdsRef.current = null;
      return;
    }
    const assigned = orders.filter(
      (o) =>
        o.assigned_rider_id === currentRider.id &&
        o.status !== 'delivered' &&
        o.status !== 'cancelled'
    );
    const currentIds = new Set(assigned.map((o) => o.id));
    if (seenAssignedIdsRef.current === null) {
      seenAssignedIdsRef.current = currentIds;
    } else {
      const newlyAssigned = assigned.filter((o) => !seenAssignedIdsRef.current!.has(o.id));
      if (newlyAssigned.length > 0) {
        playNewOrderAlert(newlyAssigned[0].order_code, false);
        showToast(`অ্যাডমিন নতুন অর্ডার #${newlyAssigned[0].order_code} অ্যাসাইন করেছেন!`);
      }
      seenAssignedIdsRef.current = currentIds;
    }

    const riderLoc = (currentRider.location_id || currentRider.city_id || '').trim().toLowerCase();
    const pool = orders.filter((o) => {
      if (o.assigned_rider_id) return false;
      if (!['pending', 'confirmed', 'preparing', 'ready'].includes(o.status)) return false;
      if (Store.isOrderBlockedForRiderAccept(o)) return false;
      const orderLoc = (o.location_id || o.city_id || '').trim().toLowerCase();
      return !riderLoc || !orderLoc || riderLoc === orderLoc;
    });
    const currentPoolIds = new Set(pool.map((o) => o.id));
    if (seenPoolIdsRef.current === null) {
      seenPoolIdsRef.current = currentPoolIds;
    } else {
      const newPoolOrders = pool.filter((o) => !seenPoolIdsRef.current!.has(o.id));
      if (newPoolOrders.length > 0) {
        playNewOrderAlert(newPoolOrders[0].order_code, true);
        showToast(`নতুন কাস্টমার অর্ডার #${newPoolOrders[0].order_code} এসেছে! দ্রুত Accept করুন।`);
      }
      seenPoolIdsRef.current = currentPoolIds;
    }
  }, [orders, currentRider?.id]);

  useEffect(() => {
    const refresh = () => {
      setRiders(Store.getRiders());
      setOrders(Store.getOrders());
      setRestaurants(Store.getRestaurants());
      if (currentRider) {
        const fresh = Store.getRiders().find((r) => r.id === currentRider.id);
        if (fresh) setCurrentRider(fresh);
      }
    };
    const handleNotifClick = () => {
      setActiveTab('orders');
      Store.syncNow();
      refresh();
    };
    refresh();
    const unsub = subscribeToStore(refresh);
    window.addEventListener('pengufood:rider-notification-click', handleNotifClick);
    return () => {
      unsub();
      window.removeEventListener('pengufood:rider-notification-click', handleNotifClick);
    };
  }, [currentRider?.id]);

  // Determine if this rider has an active delivery in progress
  const isDelivering = Boolean(
    currentRider &&
      orders.some(
        (o) =>
          o.assigned_rider_id === currentRider.id &&
          o.status !== 'delivered' &&
          o.status !== 'cancelled'
      )
  );

  const prevRiderCoordsRef = React.useRef<{ lat: number; lng: number } | null>(null);

  // Background geolocation hook: automatically syncs the rider's latitude & longitude with Supabase
  // every 5 seconds while an active order is being delivered
  const {
    coords: bgGpsCoords,
    isSyncing: isBgGpsSyncing,
    manualSync: triggerManualBgSync,
  } = useRiderGeolocation({
    riderId: currentRider?.id,
    isDelivering,
    intervalMs: 5000,
    onSyncSuccess: (newCoords) => {
      if (currentRider) {
        // 1. Calculate live incremental distance ridden by bike
        if (prevRiderCoordsRef.current) {
          const incKm = calculatePreciseDistanceKm(
            prevRiderCoordsRef.current.lat,
            prevRiderCoordsRef.current.lng,
            newCoords.latitude,
            newCoords.longitude
          );

          // Only count valid movements (>= 15 meters to ignore standing GPS jitter, and <= 1.0 km per 5s to avoid teleport glitches)
          if (incKm >= 0.015 && incKm <= 1.0) {
            const activeOrdersToCount = orders.filter(
              (o) =>
                o.assigned_rider_id === currentRider.id &&
                ['confirmed', 'preparing', 'ready', 'out_for_delivery'].includes(o.status)
            );

            if (activeOrdersToCount.length > 0) {
              activeOrdersToCount.forEach((ord) => {
                const currentKm = ord.rider_traveled_km || 0;
                const nextOrderKm = Number((currentKm + incKm).toFixed(2));
                Store.updateOrderRiderTraveledKm(ord.id, nextOrderKm);
              });
              Store.updateRiderTotalDistance(currentRider.id, incKm);
            }
          }
        }
        prevRiderCoordsRef.current = { lat: newCoords.latitude, lng: newCoords.longitude };

        setCurrentRider((prev) =>
          prev
            ? {
                ...prev,
                latitude: newCoords.latitude,
                longitude: newCoords.longitude,
                status: 'busy',
                today_distance_km: Store.getRiderById(prev.id)?.today_distance_km ?? prev.today_distance_km,
                total_distance_km: Store.getRiderById(prev.id)?.total_distance_km ?? prev.total_distance_km,
              }
            : null
        );
      }
    },
    onError: (err) => {
      console.warn('[RiderPortal] Background GPS sync note:', err);
    },
  });

  // Secondary standby sync when online but idle
  useEffect(() => {
    if (!currentRider?.id || isDelivering) return;

    const riderId = currentRider.id;
    const standbyTimer = window.setInterval(() => {
      Store.syncNow();
    }, 10000);

    return () => {
      window.clearInterval(standbyTimer);
    };
  }, [currentRider?.id, isDelivering]);

  const handleManualLocationSync = async () => {
    if (!currentRider) return;
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      setLocationNotice('আপনার ব্রাউজারে জিপিএস (Geolocation) সাপোর্ট করছে না।');
      return;
    }

    setIsUpdatingLocation(true);
    setLocationNotice('');

    try {
      await triggerManualBgSync();
      showToast('আপনার বর্তমান লোকেশন আপডেট হয়েছে!');
    } catch {
      setLocationNotice('জিপিএস লোকেশন পাওয়া যায়নি। ব্রাউজারের Location Permission চেক করুন।');
    } finally {
      setIsUpdatingLocation(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginSuccessMsg('');
    const cleanPhone = phoneInput.trim().replace(/[-\s]/g, '').slice(-11);
    const pass = passwordInput.trim();

    if (!cleanPhone) {
      setLoginError(lang === 'bn' ? 'আপনার মোবাইল নম্বর লিখুন।' : 'Enter your mobile number.');
      return;
    }

    setIsLoggingIn(true);
    try {
      // 1. Check local store first so locally updated passwords or admin-created riders match
      const localFound = Store.getRiders().find(
        (r) => r.phone.replace(/[-\s]/g, '').slice(-11) === cleanPhone
      );

      // 2. Also query backend Supabase riders endpoint
      const res = await fetch('/api/rider/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone, password: pass }),
      });
      const data = await res.json();

      if (res.status === 401 && !localFound) {
        setLoginError(data.message || 'ভুল পাসওয়ার্ড!');
        setIsLoggingIn(false);
        return;
      }

      if (data?.success && data?.rider) {
        // If localFound has a newer password set locally, respect either matching
        if (localFound && localFound.password && pass) {
          if (localFound.password !== pass && data.rider.password && data.rider.password !== pass) {
            setLoginError(lang === 'bn' ? 'ভুল পাসওয়ার্ড! সঠিক পাসওয়ার্ড দিন।' : 'Incorrect password!');
            setIsLoggingIn(false);
            return;
          }
        }
        const mergedRider: Rider = {
          ...(localFound || {}),
          ...data.rider,
          password: pass || localFound?.password || data.rider.password || '123456',
        };
        Store.saveRider(mergedRider);
        setCurrentRider(mergedRider);
        localStorage.setItem('pengufood_rider_session', mergedRider.id);
        setIsLoggingIn(false);
        return;
      }

      // Fallback to local rider check
      if (!localFound) {
        setLoginError(
          lang === 'bn'
            ? 'এই নম্বরে কোনো রাইডার অ্যাকাউন্ট পাওয়া যায়নি। অ্যাডমিনের সাথে যোগাযোগ করুন।'
            : 'No rider account found with this number.'
        );
        setIsLoggingIn(false);
        return;
      }

      const expectedPass = localFound.password || '123456';
      if (pass !== expectedPass) {
        setLoginError(lang === 'bn' ? 'ভুল পাসওয়ার্ড! সঠিক পাসওয়ার্ড দিন।' : 'Incorrect password!');
        setIsLoggingIn(false);
        return;
      }

      setCurrentRider(localFound);
      localStorage.setItem('pengufood_rider_session', localFound.id);
    } catch {
      const localFound = Store.getRiders().find(
        (r) => r.phone.replace(/[-\s]/g, '').slice(-11) === cleanPhone
      );
      if (!localFound) {
        setLoginError('এই নম্বরে কোনো রাইডার অ্যাকাউন্ট পাওয়া যায়নি।');
      } else if ((localFound.password || '123456') !== pass) {
        setLoginError('ভুল পাসওয়ার্ড!');
      } else {
        setCurrentRider(localFound);
        localStorage.setItem('pengufood_rider_session', localFound.id);
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSendResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    const cleanPhone = resetPhone.trim().replace(/[-\s]/g, '').slice(-11);
    if (!cleanPhone || cleanPhone.length !== 11) {
      setResetError('সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন।');
      return;
    }

    setResetLoading(true);
    try {
      const res = await fetch('/api/rider/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setResetError(data.message || 'ওটিপি পাঠানো সম্ভব হয়নি।');
      } else {
        setResetOtpToken(data.otpToken);
        setResetStep('otp');
      }
    } catch {
      setResetError('নেটওয়ার্ক ত্রুটি! আবার চেষ্টা করুন।');
    } finally {
      setResetLoading(false);
    }
  };

  const handleVerifyResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    setResetLoading(true);
    try {
      const res = await fetch('/api/rider/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: resetPhone,
          otp: resetOtp,
          otpToken: resetOtpToken,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setResetError(data.message || 'ভুল ওটিপি কোড!');
      } else {
        setResetVerifiedToken(data.verifiedToken);
        setResetStep('new_password');
      }
    } catch {
      setResetError('ওটিপি যাচাই করা যায়নি।');
    } finally {
      setResetLoading(false);
    }
  };

  const handleCompleteResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    if (resetNewPassword.trim().length < 4) {
      setResetError('নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
      return;
    }
    setResetLoading(true);
    try {
      const res = await fetch('/api/rider/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: resetPhone,
          newPassword: resetNewPassword.trim(),
          verifiedToken: resetVerifiedToken,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setResetError(data.message || 'পাসওয়ার্ড রিসেট করা যায়নি।');
      } else {
        Store.resetRiderPasswordByPhone(resetPhone, resetNewPassword.trim());
        setPhoneInput(resetPhone.trim());
        setPasswordInput(resetNewPassword.trim());
        setAuthView('login');
        setResetStep('phone');
        setLoginSuccessMsg('পাসওয়ার্ড সফলভাবে রিসেট হয়েছে! এখন লগইন করুন।');
      }
    } catch {
      setResetError('পাসওয়ার্ড রিসেট করতে সমস্যা হয়েছে।');
    } finally {
      setResetLoading(false);
    }
  };

  const handleLogout = () => {
    setCurrentRider(null);
    localStorage.removeItem('pengufood_rider_session');
  };

  const handleStatusChange = (nextStatus: Rider['status']) => {
    if (!currentRider) return;
    const updated: Rider = { ...currentRider, status: nextStatus };
    Store.saveRider(updated);
    setCurrentRider(updated);
    showToast(
      nextStatus === 'online'
        ? 'আপনি এখন অনলাইন (Online) আছেন'
        : nextStatus === 'busy'
        ? 'স্ট্যাটাস ব্যস্ত (Busy) করা হয়েছে'
        : 'আপনি এখন অফলাইন (Offline) আছেন'
    );
  };

  const handleUpdateOrderStatus = (orderId: string, nextStatus: Order['status']) => {
    const targetOrder = orders.find((o) => o.id === orderId);

    if (nextStatus === 'delivered' && targetOrder) {
      // Ensure the order has a recorded traveled distance (fallback to estimated distance_km if live GPS was 0)
      if (!targetOrder.rider_traveled_km || targetOrder.rider_traveled_km < 0.1) {
        const fallbackKm = targetOrder.distance_km || 1.5;
        Store.updateOrderRiderTraveledKm(orderId, fallbackKm);
        if (currentRider) {
          Store.updateRiderTotalDistance(currentRider.id, fallbackKm);
        }
      }
    }

    Store.updateOrderStatus(orderId, nextStatus);
    setOrders(Store.getOrders());
    if (nextStatus === 'out_for_delivery') {
      showToast('অর্ডার পিকআপ সম্পন্ন! বাইকের লাইভ ওডোমিটার সক্রিয়, কাস্টমারের ঠিকানায় রওনা দিন।');
    } else if (nextStatus === 'delivered') {
      const finalKm = Store.getOrderById(orderId)?.rider_traveled_km || targetOrder?.rider_traveled_km || targetOrder?.distance_km || 1.5;
      showToast(`অভিনন্দন! ডেলিভারি সম্পন্ন হয়েছে (মোট বাইক দূরত্ব: ${finalKm} কিমি)।`);
    }
  };

  const [confirmNotReceivedOrderId, setConfirmNotReceivedOrderId] = useState<string | null>(null);

  const handleMarkNotReceived = (orderId: string) => {
    const updated = Store.markOrderCustomerNotReceived(orderId, 'customer_not_received');
    setConfirmNotReceivedOrderId(null);
    if (updated) {
      setOrders(Store.getOrders());
      if (currentRider && currentRider.status === 'busy') {
        const refreshedRider = Store.getRiderById(currentRider.id);
        if (refreshedRider) setCurrentRider(refreshedRider);
      }
      showToast(`অর্ডার #${updated.order_code} "কাস্টমার রিসিভ করেনি" হিসেবে রেকর্ড করা হয়েছে।`);
    }
  };

  const handleAcceptOpenOrder = async (orderId: string) => {
    if (!currentRider || acceptingOrderId) return;
    setAcceptingOrderId(orderId);
    try {
      let activeRider = currentRider;
      if (currentRider.status === 'offline') {
        activeRider = { ...currentRider, status: 'online' };
        Store.saveRider(activeRider);
        setCurrentRider(activeRider);
      }

      const result = await Store.acceptOrderByRider(orderId, activeRider);
      setOrders(Store.getOrders());
      if (result.success) {
        showToast('অর্ডারটি সফলভাবে Accept হয়েছে! রেস্তোরাঁ থেকে খাবার পিকআপ করুন।');
      } else {
        showToast(result.message || 'দুঃখিত! অর্ডারটি অন্য কেউ গ্রহণ করে নিয়েছেন।');
      }
    } finally {
      setAcceptingOrderId(null);
    }
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentRider) return;
    setPasswordFeedback(null);

    if (newPassword.trim().length < 4) {
      setPasswordFeedback({
        type: 'error',
        text: 'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।',
      });
      return;
    }

    if (newPassword.trim() !== confirmPassword.trim()) {
      setPasswordFeedback({
        type: 'error',
        text: 'নতুন পাসওয়ার্ড এবং কনফার্ম পাসওয়ার্ড মিলছে না!',
      });
      return;
    }

    setPasswordSaving(true);
    const result = await Store.changeRiderPassword(
      currentRider.id,
      currentPassword,
      newPassword
    );
    setPasswordSaving(false);

    if (!result.success) {
      setPasswordFeedback({
        type: 'error',
        text: result.message,
      });
      return;
    }

    const updatedRider: Rider = {
      ...currentRider,
      password: newPassword.trim(),
    };
    Store.saveRider(updatedRider);
    setCurrentRider(updatedRider);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPasswordFeedback({
      type: 'success',
      text: 'আপনার পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে! পরবর্তীতে নতুন পাসওয়ার্ড দিয়ে লগইন করবেন।',
    });
    showToast('পাসওয়ার্ড সফলভাবে আপডেট হয়েছে!');
  };

  const handleRiderPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentRider) return;
    if (!file.type.startsWith('image/')) {
      setProfileFeedback({
        type: 'error',
        text: 'অনুগ্রহ করে একটি বৈধ ছবি (JPG/PNG/WebP) নির্বাচন করুন।',
      });
      return;
    }

    setProfilePhotoUploading(true);
    setProfileFeedback(null);

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const maxSize = 320;
          const scale = Math.min(maxSize / img.width, maxSize / img.height, 1);
          const targetW = Math.max(1, Math.round(img.width * scale));
          const targetH = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Canvas unavailable');
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.82);

          setProfileImageUrl(compressedDataUrl);
          const updated: Rider = {
            ...currentRider,
            image_url: compressedDataUrl,
          };
          Store.saveRider(updated);
          setCurrentRider(updated);
          setProfileFeedback({
            type: 'success',
            text: 'প্রোফাইল ছবি সফলভাবে আপডেট হয়েছে!',
          });
          showToast('প্রোফাইল ছবি সেভ হয়েছে!');
        } catch {
          setProfileFeedback({
            type: 'error',
            text: 'ছবি প্রসেস করতে সমস্যা হয়েছে। অনুগ্রহ করে অন্য ছবি চেষ্টা করুন।',
          });
        } finally {
          setProfilePhotoUploading(false);
          if (riderPhotoInputRef.current) {
            riderPhotoInputRef.current.value = '';
          }
        }
      };
      img.onerror = () => {
        setProfilePhotoUploading(false);
        setProfileFeedback({
          type: 'error',
          text: 'ছবি পড়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
        });
      };
      img.src = String(reader.result || '');
    };
    reader.onerror = () => {
      setProfilePhotoUploading(false);
      setProfileFeedback({
        type: 'error',
        text: 'ফাইল পড়তে সমস্যা হয়েছে।',
      });
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveRiderPhoto = () => {
    if (!currentRider) return;
    setProfileImageUrl('');
    const updated: Rider = {
      ...currentRider,
      image_url: undefined,
    };
    Store.saveRider(updated);
    setCurrentRider(updated);
    setProfileFeedback({
      type: 'success',
      text: 'প্রোফাইল ছবি সরানো হয়েছে।',
    });
    showToast('প্রোফাইল ছবি মুছে ফেলা হয়েছে।');
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentRider) return;
    setProfileFeedback(null);

    if (!profileNameBn.trim() && !profileNameEn.trim()) {
      setProfileFeedback({
        type: 'error',
        text: 'অনুগ্রহ করে আপনার নাম লিখুন।',
      });
      return;
    }

    const updated: Rider = {
      ...currentRider,
      name: profileNameEn.trim() || profileNameBn.trim(),
      name_bn: profileNameBn.trim() || profileNameEn.trim(),
      zone: profileZone.trim(),
      vehicle_type: profileVehicleType,
      vehicle_number: profileVehicleNumber.trim() || undefined,
      nid_number: profileNid.trim() || undefined,
      image_url: profileImageUrl.trim() || undefined,
    };

    Store.saveRider(updated);
    setCurrentRider(updated);
    setProfileFeedback({
      type: 'success',
      text: 'প্রোফাইল তথ্য সফলভাবে সংরক্ষিত হয়েছে!',
    });
    showToast('প্রোফাইল আপডেট সম্পন্ন হয়েছে!');
  };

  // ============================================================================
  // UNAUTHENTICATED VIEW: LOGIN & FORGOT PASSWORD
  // ============================================================================
  if (!currentRider) {
    return (
      <div className="min-h-screen bg-[#202124] flex flex-col justify-center py-12 sm:px-6 lg:px-8">
        <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
          <Logo size="lg" variant="light" onClick={() => navigate('/')} />
          <h2 className="mt-4 text-2xl font-extrabold text-white">
            {lang === 'bn' ? 'রাইডার ডেলিভারি পোর্টাল' : 'Rider Delivery Portal'}
          </h2>
          <p className="mt-1 text-xs text-neutral-400">
            {lang === 'bn' ? 'PenguFood ডেলিভারি পার্টনার অ্যাকাউন্ট' : 'PenguFood Delivery Partner Account'}
          </p>
        </div>

        <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
          <div className="bg-white py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-neutral-700/50 space-y-5">
            {authView === 'login' ? (
              <>
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                    <Bike className="w-4 h-4 text-[#FF6B1A]" />
                    <span>{lang === 'bn' ? 'রাইডার সাইন ইন' : 'Rider Sign In'}</span>
                  </div>
                </div>

                {loginSuccessMsg && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 font-bold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{loginSuccessMsg}</span>
                  </div>
                )}

                {loginError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-bold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{loginError}</span>
                  </div>
                )}

                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {lang === 'bn' ? 'মোবাইল নম্বর' : 'Mobile Number'} *
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        required
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        placeholder="01711000000"
                        className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-bold text-slate-700">
                        {lang === 'bn' ? 'পাসওয়ার্ড' : 'Password'} *
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setAuthView('forgot');
                          setResetPhone(phoneInput);
                          setResetError('');
                        }}
                        className="text-[11px] font-bold text-[#FF6B1A] hover:underline cursor-pointer"
                      >
                        {lang === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot Password?'}
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showLoginPassword ? 'text' : 'password'}
                        required
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pl-9 pr-10 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoggingIn}
                    className="w-full py-3 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold transition-all shadow-md cursor-pointer"
                  >
                    {isLoggingIn
                      ? 'যাচাই করা হচ্ছে...'
                      : lang === 'bn'
                      ? 'রাইডার ড্যাশবোর্ডে প্রবেশ করুন'
                      : 'Enter Rider Dashboard'}
                  </button>
                </form>
              </>
            ) : (
              /* Forgot Password Flow via SMS OTP */
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                    <KeyRound className="w-4 h-4 text-[#FF6B1A]" />
                    <span>পাসওয়ার্ড রিসেট (SMS OTP)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthView('login');
                      setResetStep('phone');
                      setResetError('');
                    }}
                    className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    ← লগইনে ফিরুন
                  </button>
                </div>

                {resetError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-bold">
                    {resetError}
                  </div>
                )}

                {resetStep === 'phone' && (
                  <form onSubmit={handleSendResetOtp} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        আপনার নিবন্ধিত মোবাইল নম্বর দিন *
                      </label>
                      <input
                        type="tel"
                        required
                        value={resetPhone}
                        onChange={(e) => setResetPhone(e.target.value)}
                        placeholder="01711000000"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={resetLoading}
                      className="w-full py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold cursor-pointer"
                    >
                      {resetLoading ? 'ওটিপি পাঠানো হচ্ছে...' : 'ওটিপি (OTP) পাঠান'}
                    </button>
                  </form>
                )}

                {resetStep === 'otp' && (
                  <form onSubmit={handleVerifyResetOtp} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        ৬ ডিজিটের ওটিপি (OTP) কোড লিখুন *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        value={resetOtp}
                        onChange={(e) => setResetOtp(e.target.value)}
                        placeholder="123456"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-center tracking-widest text-base font-mono font-bold focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={resetLoading}
                      className="w-full py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold cursor-pointer"
                    >
                      {resetLoading ? 'যাচাই হচ্ছে...' : 'ওটিপি যাচাই করুন'}
                    </button>
                  </form>
                )}

                {resetStep === 'new_password' && (
                  <form onSubmit={handleCompleteResetPassword} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        নতুন পাসওয়ার্ড সেট করুন *
                      </label>
                      <input
                        type="password"
                        required
                        minLength={4}
                        value={resetNewPassword}
                        onChange={(e) => setResetNewPassword(e.target.value)}
                        placeholder="কমপক্ষে ৪ অক্ষর"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={resetLoading}
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                    >
                      {resetLoading ? 'সংরক্ষণ হচ্ছে...' : 'নতুন পাসওয়ার্ড সেভ করুন'}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // AUTHENTICATED RIDER DASHBOARD
  // ============================================================================
  const assignedOrders = orders.filter(
    (o) =>
      o.assigned_rider_id === currentRider.id &&
      o.status !== 'delivered' &&
      o.status !== 'cancelled'
  );

  // Open unassigned orders in the same city/location that an online rider can claim
  const riderLocKey = (currentRider.location_id || currentRider.city_id || '').trim().toLowerCase();
  const availablePoolOrders = orders
    .filter((o) => {
      if (o.assigned_rider_id) return false;
      if (!['pending', 'confirmed', 'preparing', 'ready'].includes(o.status)) return false;
      if (Store.isOrderBlockedForRiderAccept(o)) return false;
      const orderLocKey = (o.location_id || o.city_id || '').trim().toLowerCase();
      return !riderLocKey || !orderLocKey || riderLocKey === orderLocKey;
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const completedOrders = orders.filter(
    (o) => o.assigned_rider_id === currentRider.id && o.status === 'delivered'
  );

  const riderLat = bgGpsCoords?.latitude || currentRider.latitude || 22.2876;
  const riderLng = bgGpsCoords?.longitude || currentRider.longitude || 89.961;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Header */}
      <header className="bg-[#202124] text-white px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-md sticky top-0 z-30">
        <div className="flex items-center gap-3">
          {currentRider.image_url ? (
            <img
              src={currentRider.image_url}
              alt={currentRider.name}
              className="w-10 h-10 rounded-full object-cover border-2 border-[#FF6B1A]"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-[#FF6B1A] text-white flex items-center justify-center font-bold">
              <Bike className="w-5 h-5" />
            </div>
          )}
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm sm:text-base font-extrabold">
                {currentRider.name_bn || currentRider.name}
              </h1>
              {currentRider.is_verified && (
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
            </div>
            <p className="text-[11px] text-neutral-400 font-mono">
              {currentRider.phone} • {currentRider.vehicle_type === 'bike' ? 'মোটরসাইকেল' : 'সাইকেল'}
              {currentRider.zone ? ` • ${currentRider.zone}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
          {/* Manual Location Refresh Button */}
          <button
            onClick={handleManualLocationSync}
            disabled={isUpdatingLocation || isBgGpsSyncing}
            className="px-3 py-1.5 rounded-full bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="লোকেশন আপডেট করুন"
          >
            <MapPin className={`w-3.5 h-3.5 text-[#FF6B1A] ${isUpdatingLocation ? 'animate-pulse' : ''}`} />
            <span className="hidden sm:inline">লোকেশন</span>
          </button>

          {/* Status Selector */}
          <div className="flex items-center bg-neutral-800 p-0.5 rounded-full border border-neutral-700">
            <button
              onClick={() => handleStatusChange('online')}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                currentRider.status === 'online'
                  ? 'bg-emerald-500 text-white shadow-2xs'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${currentRider.status === 'online' ? 'bg-white animate-pulse' : 'bg-neutral-500'}`} />
              <span>অনলাইন</span>
            </button>
            <button
              onClick={() => handleStatusChange('busy')}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                currentRider.status === 'busy'
                  ? 'bg-amber-500 text-white shadow-2xs'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              ব্যস্ত
            </button>
            <button
              onClick={() => handleStatusChange('offline')}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                currentRider.status === 'offline'
                  ? 'bg-neutral-600 text-white shadow-2xs'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              অফলাইন
            </button>
          </div>

          {/* Quick Jump to Password & Profile */}
          <button
            onClick={() => setActiveTab('profile')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
              activeTab === 'profile'
                ? 'bg-[#FF6B1A] text-white'
                : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200'
            }`}
            title="প্রোফাইল ও পাসওয়ার্ড পরিবর্তন"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span className="hidden md:inline">পাসওয়ার্ড ও প্রোফাইল</span>
          </button>

          <button
            onClick={handleLogout}
            className="p-2 rounded-xl bg-neutral-800 hover:bg-rose-600 text-neutral-300 hover:text-white transition-colors cursor-pointer"
            title="লগআউট (Logout)"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Toast Feedback Banner */}
      {actionToast && (
        <div className="bg-emerald-600 text-white text-xs font-bold px-4 py-2.5 text-center shadow-sm flex items-center justify-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{actionToast}</span>
        </div>
      )}

      {locationNotice && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-800 text-xs font-bold px-4 py-2 text-center">
          {locationNotice}
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-4 sm:p-6 space-y-5">
        {/* Metrics Bar */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
            <span className="text-[11px] font-bold text-slate-500 block">মোট ডেলিভারি</span>
            <span className="text-xl font-extrabold text-slate-900 font-mono mt-0.5 block">
              {currentRider.total_deliveries || completedOrders.length} টি
            </span>
            <span className="text-[10px] text-slate-400">রেটিং: ★ {currentRider.rating || 5.0}</span>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
            <span className="text-[11px] font-bold text-slate-500 block">হাতে ক্যাশ (COD Due)</span>
            <span className="text-xl font-extrabold text-[#FF6B1A] font-mono mt-0.5 block">
              {formatPrice(currentRider.cod_collected || 0)}
            </span>
            <span className="text-[10px] text-slate-400">জমা: {formatPrice(currentRider.cod_settled || 0)}</span>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
            <span className="text-[11px] font-bold text-slate-500 block">মোট ডেলিভারি চার্জ</span>
            <span className="text-xl font-extrabold text-emerald-600 font-mono mt-0.5 block">
              {formatPrice(
                completedOrders.reduce((sum, o) => sum + (o.delivery_charge || 0), 0)
              )}
            </span>
            <span className="text-[10px] text-slate-400">
              সম্পন্ন {completedOrders.length} টি অর্ডার
            </span>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-500 block">আজকের দূরত্ব (Bike KM)</span>
              <Gauge className="w-3.5 h-3.5 text-blue-600" />
            </div>
            <span className="text-xl font-extrabold text-blue-600 font-mono mt-0.5 block">
              {(currentRider.today_distance_km || 0).toFixed(2)} কিমি
            </span>
            <span className="text-[10px] text-slate-400">মোট: {(currentRider.total_distance_km || 0).toFixed(1)} কিমি</span>
          </div>
        </div>

        {/* Navigation Tabs (Desktop & Tablet) */}
        <div className="hidden md:flex overflow-x-auto border-b border-slate-200 gap-2 sm:gap-6 no-scrollbar">
          <button
            onClick={() => setActiveTab('orders')}
            className={`pb-3 px-2 text-xs sm:text-sm font-extrabold border-b-2 whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'orders'
                ? 'border-[#FF6B1A] text-[#FF6B1A]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>ডেলিভারি অর্ডার ({assignedOrders.length})</span>
            {availablePoolOrders.length > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-emerald-100 text-emerald-800 font-bold">
                +{availablePoolOrders.length} নতুন
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('map')}
            className={`pb-3 px-2 text-xs sm:text-sm font-extrabold border-b-2 whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'map'
                ? 'border-[#FF6B1A] text-[#FF6B1A]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <MapPin className="w-4 h-4" />
            <span>লাইভ ম্যাপ ও জিপিএস</span>
          </button>

          <button
            onClick={() => setActiveTab('earnings-report')}
            className={`pb-3 px-2 text-xs sm:text-sm font-extrabold border-b-2 whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'earnings-report'
                ? 'border-[#FF6B1A] text-[#FF6B1A]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Wallet className="w-4 h-4" />
            <span>ডেলিভারি হিস্ট্রি ও COD ({completedOrders.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('profile')}
            className={`pb-3 px-2 text-xs sm:text-sm font-extrabold border-b-2 whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'profile'
                ? 'border-[#FF6B1A] text-[#FF6B1A]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <User className="w-4 h-4" />
            <span>প্রোফাইল ও পাসওয়ার্ড পরিবর্তন</span>
          </button>
        </div>

        {/* ===================================================================== */}
        {/* TAB 1: ASSIGNED & AVAILABLE ORDERS                                    */}
        {/* ===================================================================== */}
        {activeTab === 'orders' && (
          <div className="space-y-6">
            {/* Incoming Open Pool Priority Section when rider has unassigned orders waiting */}
            {availablePoolOrders.length > 0 && (
              <div className="bg-gradient-to-br from-orange-50 via-white to-amber-50/70 border-2 border-[#FF6B1A]/60 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#FF6B1A]" />
                      <span>নতুন কাস্টমার অর্ডার ({availablePoolOrders.length}টি ডেলিভারির জন্য অপেক্ষমান)</span>
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      প্রথমে যে রাইডার Accept করবেন অর্ডারটি তার হবে; কেউ Accept না করলে অ্যাডমিন রাইডার দেবেন।
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {availablePoolOrders.map((order) => {
                    const rest = restaurants.find(
                      (r) =>
                        r.id === (order as any).restaurant_id ||
                        r.id === order.items?.[0]?.restaurant_id ||
                        r.name === order.restaurant_name ||
                        r.name_bn === order.restaurant_name
                    );
                    const restName =
                      order.restaurant_name ||
                      order.items?.[0]?.restaurant_name ||
                      rest?.name_bn ||
                      rest?.name ||
                      'Restaurant';
                    const deliveryCharge = order.delivery_charge || 0;
                    const geo = resolveOrderGeoSummary(order, rest, {
                      latitude: riderLat,
                      longitude: riderLng,
                    });
                    const ageSec = Math.max(
                      0,
                      Math.floor((Date.now() - new Date(order.created_at).getTime()) / 1000)
                    );
                    const ageLabel =
                      ageSec < 60
                        ? 'এইমাত্র এসেছে'
                        : `${Math.floor(ageSec / 60)} মি. আগে`;

                    return (
                      <div
                        key={order.id}
                        className="bg-white p-4 rounded-2xl border border-orange-200/90 shadow-2xs flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-mono font-extrabold text-[#FF6B1A]">
                                অর্ডার #{order.order_code}
                              </span>
                              <span className="text-[10px] font-bold text-amber-700">
                                · {ageLabel}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-xs font-mono font-extrabold">
                              <span className="text-slate-700">{geo.restaurantToCustomerKm} KM</span>
                              <span className="text-emerald-700">
                                চার্জ: {formatPrice(deliveryCharge)}
                              </span>
                            </div>
                          </div>
                          <p className="text-xs font-bold text-slate-800">
                            পিকআপ: {restName}
                          </p>
                          <p className="text-xs text-slate-600">
                            কাস্টমার: {order.customer_name} • {order.delivery_address}
                          </p>
                          <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-100">
                            <span>রেস্তোরাঁ → কাস্টমার: {geo.restaurantToCustomerKm} KM</span>
                            <span>আপনার থেকে: {geo.riderToCustomerKm ?? geo.restaurantToCustomerKm} KM</span>
                          </div>
                          <p className="text-[11px] text-slate-700 font-mono font-semibold">
                            COD আদায়যোগ্য: {formatPrice(order.total_amount)} • ডেলিভারি চার্জ:{' '}
                            {formatPrice(deliveryCharge)} • {order.items?.length || 1} আইটেম
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={acceptingOrderId === order.id}
                          onClick={() => handleAcceptOpenOrder(order.id)}
                          className="w-full min-h-[44px] py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold transition-colors shadow-xs cursor-pointer"
                        >
                          {acceptingOrderId === order.id
                            ? 'অর্ডার গ্রহণ করা হচ্ছে...'
                            : 'অর্ডার Accept করুন (Accept Delivery)'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Active Assigned Deliveries */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                  <span>আপনার অ্যাসাইনড ডেলিভারি ({assignedOrders.length})</span>
                </h2>
              </div>

              {assignedOrders.map((order) => {
                const rest = restaurants.find(
                  (r) =>
                    r.id === (order as any).restaurant_id ||
                    r.id === order.items?.[0]?.restaurant_id ||
                    r.name === order.restaurant_name ||
                    r.name_bn === order.restaurant_name
                );
                const restName =
                  order.restaurant_name ||
                  order.items?.[0]?.restaurant_name ||
                  rest?.name_bn ||
                  rest?.name ||
                  'PenguFood Partner Restaurant';
                const restAddress = rest?.address_bn || rest?.address || 'সদর বাজার';
                const restPhone = rest?.account_phone || '';
                const deliveryCharge = order.delivery_charge || 0;

                const geo = resolveOrderGeoSummary(order, rest, {
                  latitude: riderLat,
                  longitude: riderLng,
                });

                const custCoordStr = formatGoogleMapsCoords(geo.customerLat, geo.customerLng);
                const osmRouteUrl = getOsmDirectionsUrl(
                  riderLat,
                  riderLng,
                  geo.customerLat,
                  geo.customerLng
                );
                const osmCustomerViewUrl = getOsmViewUrl(geo.customerLat, geo.customerLng);
                const customerNavQuery = `${geo.customerLat},${geo.customerLng}`;

                const orderMarkers: MapMarkerItem[] = [
                  {
                    id: `rest-${order.id}`,
                    lat: geo.restaurantLat,
                    lng: geo.restaurantLng,
                    type: 'restaurant',
                    label: restName,
                    subLabel: restAddress,
                    phone: restPhone,
                  },
                  {
                    id: `cust-${order.id}`,
                    lat: geo.customerLat,
                    lng: geo.customerLng,
                    type: 'customer',
                    label: `${order.customer_name} (কাস্টমার)`,
                    subLabel: order.delivery_address,
                    phone: order.customer_phone,
                    badgeText: `${geo.restaurantToCustomerKm} KM`,
                  },
                  {
                    id: `rider-${order.id}`,
                    lat: riderLat,
                    lng: riderLng,
                    type: 'rider',
                    label: `${currentRider.name_bn || currentRider.name} (আপনি)`,
                    status: currentRider.status,
                    badgeText:
                      geo.riderToCustomerKm !== null
                        ? `কাস্টমার: ${geo.riderToCustomerKm} KM`
                        : undefined,
                  },
                ];

                const orderPolylines: MapPolylineItem[] = [
                  {
                    id: `line-rest-cust-${order.id}`,
                    points: [
                      [geo.restaurantLat, geo.restaurantLng],
                      [geo.customerLat, geo.customerLng],
                    ],
                    color: '#FF6B1A',
                    dashed: true,
                    label: `রেস্তোরাঁ → কাস্টমার: ${geo.restaurantToCustomerKm} কিমি`,
                  },
                  {
                    id: `line-rider-cust-${order.id}`,
                    points: [
                      [riderLat, riderLng],
                      [geo.customerLat, geo.customerLng],
                    ],
                    color: '#10B981',
                    dashed: false,
                    label:
                      geo.riderToCustomerKm !== null
                        ? `আপনি → কাস্টমার: ${geo.riderToCustomerKm} কিমি`
                        : undefined,
                  },
                ];

                const riderOrderProgress =
                  order.status === 'out_for_delivery'
                    ? 80
                    : order.status === 'ready'
                    ? 55
                    : order.status === 'preparing'
                    ? 35
                    : 20;

                return (
                  <div
                    key={order.id}
                    className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs space-y-4"
                  >
                    {/* Order Top Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-mono font-extrabold text-[#FF6B1A]">
                            অর্ডার #{order.order_code}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                            {order.payment_method || 'COD'}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold font-mono">
                            📏 দূরত্ব: {geo.restaurantToCustomerKm} কিমি (KM)
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 block mt-0.5">
                          অর্ডার সময়: {new Date(order.created_at).toLocaleTimeString()}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="px-3 py-1 rounded-full bg-orange-100 text-orange-800 text-xs font-extrabold">
                          {order.status === 'confirmed'
                            ? 'কনফার্মড (Confirmed)'
                            : order.status === 'preparing'
                            ? 'রান্না হচ্ছে (Preparing)'
                            : order.status === 'ready'
                            ? 'পিকআপের জন্য প্রস্তুত (Ready)'
                            : order.status === 'out_for_delivery'
                            ? 'ডেলিভারিতে পথে (On the Way)'
                            : order.status}
                        </span>
                      </div>
                    </div>

                    {/* Live Bike Odometer Counter */}
                    <div className="p-3.5 rounded-2xl bg-gradient-to-r from-blue-950 via-slate-900 to-indigo-950 text-white shadow-sm border border-blue-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center shrink-0">
                          <Gauge className={`w-5 h-5 text-blue-400 ${order.status === 'out_for_delivery' ? 'animate-pulse' : ''}`} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-blue-200 uppercase tracking-wider">
                              বাইক ওডোমিটার (Bike Odometer)
                            </span>
                            {order.status === 'out_for_delivery' ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black border border-emerald-500/40 animate-pulse flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> লাইভ কাউন্ট হচ্ছে 📡
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[10px] font-medium">
                                {order.status === 'delivered' ? 'ডেলিভারি সম্পন্ন' : 'কাস্টমারের পথে রওনা হলে কাউন্ট হবে'}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-blue-300/80 mt-0.5">
                            এই অর্ডারের জন্য বাইক চালিয়েছেন (GPS লাইভ দূরত্ব):
                          </p>
                        </div>
                      </div>
                      <div className="flex items-baseline gap-1.5 self-end sm:self-auto bg-black/40 px-3.5 py-1.5 rounded-xl border border-white/10">
                        <span className="text-2xl font-black font-mono text-emerald-300 tracking-tight">
                          {(order.rider_traveled_km || 0).toFixed(2)}
                        </span>
                        <span className="text-xs font-bold text-slate-300">কিমি (KM)</span>
                      </div>
                    </div>

                    {/* KM Distance Summary Pills */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="p-2.5 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-between">
                        <span className="text-[11px] font-bold text-orange-900">
                          🏪 রেস্তোরাঁ → 📍 কাস্টমার:
                        </span>
                        <span className="text-xs font-black font-mono text-[#FF6B1A]">
                          {geo.restaurantToCustomerKm} KM
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                        <span className="text-[11px] font-bold text-emerald-900">
                          🛵 আপনার অবস্থান → 📍 কাস্টমার:
                        </span>
                        <span className="text-xs font-black font-mono text-emerald-700">
                          {geo.riderToCustomerKm ?? geo.restaurantToCustomerKm} KM
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-700">
                          🛵 আপনার অবস্থান → 🏪 রেস্তোরাঁ:
                        </span>
                        <span className="text-xs font-black font-mono text-slate-900">
                          {geo.riderToRestaurantKm ?? 0.5} KM
                        </span>
                      </div>
                    </div>

                    {/* Pickup & Customer Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      {/* Restaurant Pickup Box */}
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-extrabold text-slate-500 uppercase flex items-center gap-1">
                            <StoreIcon className="w-3.5 h-3.5 text-[#FF6B1A]" />
                            <span>১. পিকআপ (রেস্তোরাঁ)</span>
                          </span>
                          {restPhone && (
                            <a
                              href={`tel:${restPhone}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:text-[#FF6B1A] font-bold text-[11px]"
                            >
                              <Phone className="w-3 h-3" />
                              <span>কল করুন</span>
                            </a>
                          )}
                        </div>
                        <p className="font-extrabold text-slate-900 text-sm">{restName}</p>
                        <p className="text-slate-600">{restAddress}</p>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <a
                            href={getOsmViewUrl(geo.restaurantLat, geo.restaurantLng)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline"
                          >
                            <MapPin className="w-3 h-3" />
                            <span>ম্যাপে রেস্তোরাঁ</span>
                          </a>
                          <a
                            href={getOsmDirectionsUrl(
                              riderLat,
                              riderLng,
                              geo.restaurantLat,
                              geo.restaurantLng
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#FF6B1A] hover:underline"
                          >
                            <Navigation className="w-3 h-3" />
                            <span>রেস্তোরাঁ রুট</span>
                          </a>
                        </div>
                      </div>

                      {/* Customer Drop-off Box */}
                      <div className="p-3.5 rounded-xl bg-orange-50/50 border border-orange-200/70 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-extrabold text-orange-800 uppercase flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-[#FF6B1A]" />
                            <span>২. ডেলিভারি (কাস্টমার)</span>
                          </span>
                          <div className="flex items-center gap-1.5">
                            <a
                              href={`tel:${order.customer_phone}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 font-bold text-[11px]"
                            >
                              <Phone className="w-3 h-3" />
                              <span>কল</span>
                            </a>
                            <a
                              href={`https://wa.me/88${order.customer_phone.replace(/\D/g, '').slice(-11)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-700 hover:bg-emerald-50 font-bold text-[11px]"
                            >
                              <MessageCircle className="w-3 h-3" />
                              <span>WhatsApp</span>
                            </a>
                          </div>
                        </div>
                        <p className="font-extrabold text-slate-900 text-sm">
                          {order.customer_name} ({order.customer_phone})
                        </p>
                        <p className="text-slate-700 font-medium">{order.delivery_address}</p>
                        {order.delivery_area && (
                          <span className="inline-block px-2 py-0.5 rounded-md bg-white border border-orange-200 text-[10px] font-bold text-orange-800">
                            এলাকা: {order.delivery_area}
                          </span>
                        )}

                        {custCoordStr && (
                          <div className="flex items-center gap-1.5 pt-0.5">
                            <span className="font-mono text-[11px] font-bold text-slate-800 bg-white px-2 py-0.5 rounded border border-orange-200 select-all">
                              📍 {custCoordStr}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(custCoordStr);
                                setCopiedOrderCoordId(order.id);
                                setTimeout(() => setCopiedOrderCoordId(null), 2000);
                              }}
                              className="px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              {copiedOrderCoordId === order.id ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  <span>কপি হয়েছে</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>কপি</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}

                        <div className="pt-1 flex flex-wrap items-center gap-2">
                          <a
                            href={osmRouteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-bold transition-colors shadow-2xs cursor-pointer"
                          >
                            <Navigation className="w-3.5 h-3.5" />
                            <span>ম্যাপ রুট (Navigate)</span>
                          </a>
                          <a
                            href={osmCustomerViewUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-bold"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>লোকেশন পিন</span>
                          </a>
                        </div>
                      </div>
                    </div>

                    {/* Live Embedded MapContainer for this Order */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                        <span>🗺️ কাস্টমার ও রেস্তোরাঁর লাইভ লোকেশন:</span>
                        <span className="font-mono text-emerald-700">
                          রেস্তোরাঁ → কাস্টমার: {geo.restaurantToCustomerKm} KM
                        </span>
                      </div>
                      <MapContainer
                        center={{ lat: geo.customerLat, lng: geo.customerLng }}
                        zoom={15}
                        markers={orderMarkers}
                        polylines={orderPolylines}
                        heightClassName="h-56 sm:h-64"
                        autoFitBounds={true}
                        liveProgressPercent={riderOrderProgress}
                        liveStatusLabel={
                          order.status === 'out_for_delivery'
                            ? 'কাস্টমারের ঠিকানায় ডেলিভারি চলছে'
                            : 'রেস্তোরাঁ থেকে পিকআপ পর্যায়'
                        }
                        onClientGpsLocated={(lat, lng) => {
                          const updated: Rider = {
                            ...currentRider,
                            latitude: lat,
                            longitude: lng,
                          };
                          Store.saveRider(updated);
                          setCurrentRider(updated);
                        }}
                      />
                    </div>

                    {/* Order Items List */}
                    {Array.isArray(order.items) && order.items.length > 0 && (
                      <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/70 space-y-1.5">
                        <span className="text-[11px] font-extrabold text-slate-600 block">
                          খাবারের তালিকা ({order.items.length} আইটেম):
                        </span>
                        <div className="divide-y divide-slate-200/60">
                          {order.items.map((item, idx) => (
                            <div
                              key={item.id || idx}
                              className="py-1.5 flex items-center justify-between text-xs"
                            >
                              <span className="font-bold text-slate-800">
                                {item.quantity}x {item.food_name_bn || item.food_name}
                              </span>
                              <span className="font-mono font-semibold text-slate-700">
                                {formatPrice(item.total_price || item.unit_price * item.quantity)}
                              </span>
                            </div>
                          ))}
                        </div>
                        {order.special_instructions && (
                          <p className="text-[11px] text-amber-800 bg-amber-50 px-2.5 py-1.5 rounded-lg border border-amber-200 mt-1">
                            <strong>কাস্টমার নোট:</strong> {order.special_instructions}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Bottom Action Bar */}
                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-4">
                        <div>
                          <span className="text-[11px] text-slate-500 block">কাস্টমার থেকে আদায়যোগ্য (COD):</span>
                          <span className="text-base font-extrabold font-mono text-slate-900">
                            {formatPrice(order.total_amount)}
                          </span>
                        </div>
                        <div className="pl-4 border-l border-slate-200">
                          <span className="text-[11px] text-slate-500 block">ডেলিভারি চার্জ:</span>
                          <span className="text-sm font-extrabold font-mono text-emerald-600">
                            {formatPrice(deliveryCharge)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {order.status !== 'out_for_delivery' && (
                          <button
                            onClick={() => handleUpdateOrderStatus(order.id, 'out_for_delivery')}
                            className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-extrabold transition-colors shadow-xs cursor-pointer"
                          >
                            পিকআপ সম্পন্ন (Picked Up)
                          </button>
                        )}
                        <button
                          onClick={() => handleUpdateOrderStatus(order.id, 'delivered')}
                          className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors shadow-xs cursor-pointer"
                        >
                          ডেলিভারি সম্পন্ন (Delivered)
                        </button>
                        {confirmNotReceivedOrderId === order.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleMarkNotReceived(order.id)}
                              className="px-3 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold transition-colors shadow-xs cursor-pointer"
                            >
                              নিশ্চিত: রিসিভ করেনি
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmNotReceivedOrderId(null)}
                              className="px-2.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                            >
                              বাদ দিন
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmNotReceivedOrderId(order.id)}
                            className="px-3 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-colors cursor-pointer"
                          >
                            রিসিভ করেনি
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}

              {assignedOrders.length === 0 && (
                <div className="text-center py-10 bg-white rounded-2xl border border-slate-200 p-6 space-y-2">
                  <Bike className="w-10 h-10 text-slate-300 mx-auto" />
                  <h3 className="text-sm font-bold text-slate-700">
                    বর্তমানে আপনার কোনো চলমান অ্যাসাইনড অর্ডার নেই
                  </h3>
                  <p className="text-xs text-slate-400">
                    {availablePoolOrders.length > 0
                      ? 'উপরে নতুন কাস্টমার অর্ডার রয়েছে — যেকোনো একটি Accept করুন!'
                      : 'কাস্টমার নতুন অর্ডার করলে এখানে দেখতে ও Accept করতে পারবেন।'}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ===================================================================== */}
        {/* TAB 2: LIVE MAP & GPS TRACKER                                         */}
        {/* ===================================================================== */}
        {activeTab === 'map' && (
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  লাইভ ডেলিভারি ম্যাপ ও জিপিএস ট্র্যাকার
                </h2>
                <p className="text-xs text-slate-500 font-mono mt-0.5">
                  আপনার বর্তমান অবস্থান: {riderLat.toFixed(5)}, {riderLng.toFixed(5)}
                </p>
              </div>
              <button
                onClick={handleManualLocationSync}
                disabled={isUpdatingLocation}
                className="px-4 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isUpdatingLocation ? 'animate-spin' : ''}`} />
                <span>আমার জিপিএস লোকেশন আপডেট করুন</span>
              </button>
            </div>

            {(() => {
              const allMapMarkers: MapMarkerItem[] = [
                {
                  id: 'rider-self',
                  lat: riderLat,
                  lng: riderLng,
                  type: 'rider',
                  label: `${currentRider.name_bn || currentRider.name} (আপনার GPS)`,
                  subLabel: `${riderLat.toFixed(5)}, ${riderLng.toFixed(5)}`,
                  phone: currentRider.phone,
                  status: currentRider.status,
                },
              ];

              const allMapPolylines: MapPolylineItem[] = [];
              const mapOrders =
                assignedOrders.length > 0 ? assignedOrders : availablePoolOrders;

              mapOrders.forEach((o) => {
                const rest = restaurants.find(
                  (r) =>
                    r.id === (o as any).restaurant_id ||
                    r.id === o.items?.[0]?.restaurant_id ||
                    r.name === o.restaurant_name ||
                    r.name_bn === o.restaurant_name
                );
                const geo = resolveOrderGeoSummary(o, rest, {
                  latitude: riderLat,
                  longitude: riderLng,
                });

                allMapMarkers.push({
                  id: `map-rest-${o.id}`,
                  lat: geo.restaurantLat,
                  lng: geo.restaurantLng,
                  type: 'restaurant',
                  label: o.restaurant_name || rest?.name_bn || rest?.name || 'রেস্তোরাঁ',
                  subLabel: `অর্ডার #${o.order_code} পিকআপ`,
                });

                allMapMarkers.push({
                  id: `map-cust-${o.id}`,
                  lat: geo.customerLat,
                  lng: geo.customerLng,
                  type: 'customer',
                  label: `${o.customer_name} (#${o.order_code})`,
                  subLabel: o.delivery_address,
                  phone: o.customer_phone,
                  badgeText: `${geo.restaurantToCustomerKm} KM`,
                });

                allMapPolylines.push({
                  id: `poly-rest-cust-${o.id}`,
                  points: [
                    [geo.restaurantLat, geo.restaurantLng],
                    [geo.customerLat, geo.customerLng],
                  ],
                  color: '#FF6B1A',
                  dashed: true,
                  label: `${geo.restaurantToCustomerKm} KM`,
                });

                allMapPolylines.push({
                  id: `poly-rider-cust-${o.id}`,
                  points: [
                    [riderLat, riderLng],
                    [geo.customerLat, geo.customerLng],
                  ],
                  color: '#10B981',
                  dashed: false,
                  label: `${geo.riderToCustomerKm ?? geo.restaurantToCustomerKm} KM`,
                });
              });

              return (
                <>
                  <MapContainer
                    center={{ lat: riderLat, lng: riderLng }}
                    zoom={14}
                    markers={allMapMarkers}
                    polylines={allMapPolylines}
                    heightClassName="h-[420px]"
                    autoFitBounds={mapOrders.length > 0}
                    onClientGpsLocated={(lat, lng) => {
                      const updated: Rider = {
                        ...currentRider,
                        latitude: lat,
                        longitude: lng,
                        status:
                          currentRider.status === 'offline' ? 'online' : currentRider.status,
                      };
                      Store.saveRider(updated);
                      setCurrentRider(updated);
                      setLocationNotice(
                        `✅ আপনার লাইভ GPS আপডেট হয়েছে (${lat.toFixed(5)}, ${lng.toFixed(5)})`
                      );
                    }}
                  />

                  {mapOrders.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                      {mapOrders.map((o) => {
                        const rest = restaurants.find(
                          (r) =>
                            r.id === (o as any).restaurant_id ||
                            r.id === o.items?.[0]?.restaurant_id ||
                            r.name === o.restaurant_name ||
                            r.name_bn === o.restaurant_name
                        );
                        const geo = resolveOrderGeoSummary(o, rest, {
                          latitude: riderLat,
                          longitude: riderLng,
                        });
                        return (
                          <div
                            key={o.id}
                            className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-xs"
                          >
                            <div>
                              <span className="font-mono font-extrabold text-[#FF6B1A]">
                                #{o.order_code} • {o.customer_name}
                              </span>
                              <p className="text-slate-600 mt-0.5">{o.delivery_address}</p>
                              <div className="flex items-center gap-3 mt-1 font-mono font-bold text-[11px]">
                                <span className="text-orange-700">
                                  🏪→📍 {geo.restaurantToCustomerKm} KM
                                </span>
                                <span className="text-emerald-700">
                                  🛵→📍 {geo.riderToCustomerKm ?? geo.restaurantToCustomerKm} KM
                                </span>
                              </div>
                            </div>
                            <a
                              href={getOsmDirectionsUrl(
                                riderLat,
                                riderLng,
                                geo.customerLat,
                                geo.customerLng
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shrink-0 flex items-center gap-1"
                            >
                              <Navigation className="w-3.5 h-3.5" />
                              <span>ম্যাপ রুট</span>
                            </a>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        )}

        {/* ===================================================================== */}
        {/* TAB 3: EARNINGS, TIPS, WEEKLY CHART & PAYOUT LEDGER                   */}
        {/* ===================================================================== */}
        {activeTab === 'earnings-report' && (
          <RiderEarningsPage rider={currentRider} orders={orders} />
        )}

        {/* ===================================================================== */}
        {/* TAB 4: PROFILE & SECURITY HUB                                         */}
        {/* ===================================================================== */}
        {activeTab === 'profile' && (
          <div className="space-y-5">
            {/* Hidden file input for direct rider photo upload */}
            <input
              ref={riderPhotoInputRef}
              type="file"
              accept="image/*"
              onChange={handleRiderPhotoUpload}
              className="hidden"
            />

            {/* Rider Identity Hero Card */}
            <section className="bg-gradient-to-br from-[#202124] via-slate-900 to-slate-800 text-white rounded-2xl p-5 sm:p-6 border border-slate-800 shadow-sm">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-5">
                <div className="flex items-start sm:items-center gap-4 min-w-0">
                  {/* Interactive Avatar with Upload Button */}
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => riderPhotoInputRef.current?.click()}
                      disabled={profilePhotoUploading}
                      aria-label="প্রোফাইল ছবি পরিবর্তন করুন"
                      className="group relative w-20 h-20 rounded-2xl overflow-hidden border-2 border-[#FF6B1A]/80 bg-slate-800 flex items-center justify-center cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                    >
                      {profileImageUrl || currentRider.image_url ? (
                        <img
                          src={profileImageUrl || currentRider.image_url}
                          alt={currentRider.name_bn || currentRider.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-[#FF6B1A]/15 text-[#FF6B1A] flex items-center justify-center">
                          <Bike className="w-8 h-8" />
                        </div>
                      )}
                      <span className="absolute inset-x-0 bottom-0 h-7 bg-black/65 text-white text-[10px] font-bold flex items-center justify-center gap-1 opacity-90 group-hover:opacity-100 transition-opacity">
                        <Camera className="w-3 h-3" />
                        <span>{profilePhotoUploading ? '...' : 'ছবি'}</span>
                      </span>
                    </button>
                  </div>

                  {/* Identity & Unboxed Metadata */}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white truncate">
                        {currentRider.name_bn || currentRider.name}
                      </h2>
                      {currentRider.is_verified && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400">
                          <ShieldCheck className="w-4 h-4 shrink-0" />
                          <span>ভেরিফাইড রাইডার</span>
                        </span>
                      )}
                    </div>

                    {currentRider.name &&
                      currentRider.name_bn &&
                      currentRider.name !== currentRider.name_bn && (
                        <p className="text-xs text-neutral-400 truncate">
                          {currentRider.name}
                        </p>
                      )}

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-300">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Phone className="w-3.5 h-3.5 text-[#FF6B1A]" />
                        {currentRider.phone}
                      </span>
                      <span className="text-neutral-600">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Bike className="w-3.5 h-3.5 text-neutral-400" />
                        {profileVehicleType === 'bike' ? 'মোটরসাইকেল' : 'বাইসাইকেল'}
                        {currentRider.vehicle_number ? ` (${currentRider.vehicle_number})` : ''}
                      </span>
                      <span className="text-neutral-600">·</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-neutral-400" />
                        {currentRider.zone || 'সদর জোন'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Availability Switcher */}
                <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
                  <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider">
                    ডিউটি স্ট্যাটাস
                  </span>
                  <div className="inline-flex items-center bg-white/10 p-1 rounded-xl border border-white/10">
                    {(
                      [
                        { id: 'online', label: 'অনলাইন', activeClass: 'bg-emerald-500 text-white' },
                        { id: 'busy', label: 'ব্যস্ত', activeClass: 'bg-amber-500 text-white' },
                        { id: 'offline', label: 'অফলাইন', activeClass: 'bg-neutral-600 text-white' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => handleStatusChange(st.id)}
                        className={`min-h-[40px] px-3.5 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                          currentRider.status === st.id
                            ? st.activeClass
                            : 'text-neutral-300 hover:text-white'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Performance Stats Strip (Tabular Numerals) */}
              <div className="mt-5 pt-4 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <p className="text-[11px] font-bold text-neutral-400">মোট ডেলিভারি</p>
                  <p className="mt-0.5 text-lg sm:text-xl font-extrabold font-mono tabular-nums text-white">
                    {Math.max(completedOrders.length, currentRider.total_deliveries || 0)} টি
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold text-neutral-400">রাইডার রেটিং</p>
                  <p className="mt-0.5 text-lg sm:text-xl font-extrabold font-mono tabular-nums text-amber-400 flex items-center gap-1">
                    <Star className="w-4 h-4 fill-amber-400 text-amber-400 shrink-0" />
                    <span>{(currentRider.rating || 5.0).toFixed(1)}</span>
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold text-neutral-400">প্রতি ট্রিপ ফি</p>
                  <p className="mt-0.5 text-lg sm:text-xl font-extrabold font-mono tabular-nums text-emerald-400">
                    {formatPrice(currentRider.per_delivery_fee || 40)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold text-neutral-400">মোট অতিক্রান্ত দূরত্ব</p>
                  <p className="mt-0.5 text-lg sm:text-xl font-extrabold font-mono tabular-nums text-white">
                    {(currentRider.total_distance_km || 0).toFixed(1)} কিমি
                  </p>
                </div>
              </div>
            </section>

            {/* 2-Column Main Settings Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Column (7/12): Personal & Vehicle Information */}
              <section className="lg:col-span-7 bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-xs space-y-5">
                <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                      <User className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                        ব্যক্তিগত ও যানবাহনের তথ্য
                      </h3>
                      <p className="text-xs text-slate-500">
                        নাম, ছবি, ডেলিভারি জোন ও গাড়ির তথ্য হালনাগাদ করুন
                      </p>
                    </div>
                  </div>
                </div>

                {profileFeedback && (
                  <div
                    className={`p-3.5 rounded-xl text-xs font-bold flex items-center gap-2 ${
                      profileFeedback.type === 'success'
                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border border-rose-200 text-rose-700'
                    }`}
                  >
                    {profileFeedback.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                    )}
                    <span>{profileFeedback.text}</span>
                  </div>
                )}

                {/* Photo Upload Action Bar */}
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl overflow-hidden bg-white border border-slate-200 flex items-center justify-center shrink-0">
                        {profileImageUrl ? (
                          <img
                            src={profileImageUrl}
                            alt="প্রিভিউ"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-5 h-5 text-slate-400" />
                        )}
                      </div>
                      <div>
                        <p className="text-xs font-extrabold text-slate-800">প্রোফাইল ছবি</p>
                        <p className="text-[11px] text-slate-500">
                          গ্যালারি থেকে ছবি আপলোড বা লিংক ব্যবহার করুন
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => riderPhotoInputRef.current?.click()}
                        disabled={profilePhotoUploading}
                        className="min-h-[44px] px-3.5 rounded-xl bg-white border border-slate-200 hover:border-[#FF6B1A] text-slate-800 text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Camera className="w-4 h-4 text-[#FF6B1A]" />
                        <span>{profilePhotoUploading ? 'আপলোড হচ্ছে...' : 'ছবি আপলোড'}</span>
                      </button>

                      {profileImageUrl && (
                        <button
                          type="button"
                          onClick={handleRemoveRiderPhoto}
                          aria-label="ছবি মুছুন"
                          className="min-h-[44px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span className="hidden sm:inline">মুছুন</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => setShowImageUrlInput((v) => !v)}
                      className="text-[11px] font-bold text-slate-500 hover:text-[#FF6B1A] cursor-pointer"
                    >
                      {showImageUrlInput ? 'ছবির লিংক বক্স লুকান' : 'অথবা ছবির সরাসরি URL দিন'}
                    </button>
                  </div>

                  {showImageUrlInput && (
                    <input
                      type="url"
                      value={profileImageUrl.startsWith('data:') ? '' : profileImageUrl}
                      onChange={(e) => setProfileImageUrl(e.target.value)}
                      placeholder="https://example.com/rider-photo.jpg"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                    />
                  )}
                </div>

                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        নাম (বাংলায়) *
                      </label>
                      <input
                        type="text"
                        required
                        value={profileNameBn}
                        onChange={(e) => setProfileNameBn(e.target.value)}
                        placeholder="আপনার বাংলা নাম"
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        নাম (English) *
                      </label>
                      <input
                        type="text"
                        required
                        value={profileNameEn}
                        onChange={(e) => setProfileNameEn(e.target.value)}
                        placeholder="Your English Name"
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        মোবাইল নম্বর (লগইন আইডি)
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          disabled
                          value={currentRider.phone}
                          className="w-full min-h-[44px] pl-10 pr-9 py-2.5 rounded-xl border border-slate-200 bg-slate-100 text-slate-500 text-sm font-mono tabular-nums cursor-not-allowed"
                        />
                        <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        ডেলিভারি জোন / এলাকা
                      </label>
                      <input
                        type="text"
                        value={profileZone}
                        onChange={(e) => setProfileZone(e.target.value)}
                        placeholder="যেমন: সদর জোন / পৌরসভা"
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                      />
                    </div>
                  </div>

                  {/* Vehicle Type Segmented Control */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        যানবাহনের ধরন
                      </label>
                      <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 border border-slate-200/80">
                        <button
                          type="button"
                          onClick={() => setProfileVehicleType('bike')}
                          className={`min-h-[40px] rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            profileVehicleType === 'bike'
                              ? 'bg-[#202124] text-white shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Bike className="w-4 h-4" />
                          <span>মোটরসাইকেল</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setProfileVehicleType('cycle')}
                          className={`min-h-[40px] rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                            profileVehicleType === 'cycle'
                              ? 'bg-[#202124] text-white shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Gauge className="w-4 h-4" />
                          <span>বাইসাইকেল</span>
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        গাড়ির রেজিস্ট্রেশন নম্বর
                      </label>
                      <input
                        type="text"
                        value={profileVehicleNumber}
                        onChange={(e) => setProfileVehicleNumber(e.target.value)}
                        placeholder="পিরোজপুর-হ-১১-xxxx"
                        className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      জাতীয় পরিচয়পত্র (NID) নম্বর
                    </label>
                    <input
                      type="text"
                      value={profileNid}
                      onChange={(e) => setProfileNid(e.target.value)}
                      placeholder="আপনার NID নম্বর লিখুন"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono tabular-nums focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full min-h-[48px] py-3 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-sm font-extrabold transition-colors shadow-xs cursor-pointer"
                  >
                    প্রোফাইল তথ্য সেভ করুন
                  </button>
                </form>
              </section>

              {/* Right Column (5/12): Security & Quick Account Controls */}
              <div className="lg:col-span-5 space-y-5">
                {/* Security / Change Password Card */}
                <section className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
                  <div className="flex items-center gap-3 pb-3.5 border-b border-slate-100">
                    <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#FF6B1A] flex items-center justify-center shrink-0">
                      <Shield className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                        পাসওয়ার্ড ও নিরাপত্তা
                      </h3>
                      <p className="text-xs text-slate-500">
                        আপনার রাইডার লগইন পাসওয়ার্ড পরিবর্তন করুন
                      </p>
                    </div>
                  </div>

                  {passwordFeedback && (
                    <div
                      className={`p-3.5 rounded-xl text-xs font-bold flex items-center gap-2 ${
                        passwordFeedback.type === 'success'
                          ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                          : 'bg-rose-50 border border-rose-200 text-rose-700'
                      }`}
                    >
                      {passwordFeedback.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                      ) : (
                        <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                      )}
                      <span>{passwordFeedback.text}</span>
                    </div>
                  )}

                  <form onSubmit={handleChangePasswordSubmit} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        বর্তমান পাসওয়ার্ড *
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showCurrentPass ? 'text' : 'password'}
                          required
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          placeholder="বর্তমান পাসওয়ার্ড লিখুন"
                          className="w-full min-h-[44px] pl-10 pr-11 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowCurrentPass((v) => !v)}
                          aria-label={showCurrentPass ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showCurrentPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        নতুন পাসওয়ার্ড *
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showNewPass ? 'text' : 'password'}
                          required
                          minLength={4}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="কমপক্ষে ৪ অক্ষর"
                          className="w-full min-h-[44px] pl-10 pr-11 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPass((v) => !v)}
                          aria-label={showNewPass ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        নতুন পাসওয়ার্ড নিশ্চিত করুন *
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showNewPass ? 'text' : 'password'}
                          required
                          minLength={4}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="পুনরায় নতুন পাসওয়ার্ড লিখুন"
                          className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={passwordSaving}
                      className="w-full min-h-[46px] py-2.5 rounded-xl bg-[#202124] hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold transition-colors cursor-pointer"
                    >
                      {passwordSaving ? 'আপডেট হচ্ছে...' : 'পাসওয়ার্ড পরিবর্তন করুন'}
                    </button>
                  </form>
                </section>

                {/* Quick Controls & Account Card */}
                <section className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-xs space-y-3">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    দ্রুত নিয়ন্ত্রণ ও অ্যাকাউন্ট
                  </h3>

                  <button
                    type="button"
                    onClick={handleManualLocationSync}
                    disabled={isUpdatingLocation || isBgGpsSyncing}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-slate-800 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 text-xs sm:text-sm font-bold">
                      <Navigation className="w-4 h-4 text-[#FF6B1A] shrink-0" />
                      <span>
                        {isUpdatingLocation ? 'লোকেশন আপডেট হচ্ছে...' : 'জিপিএস লোকেশন সিঙ্ক করুন'}
                      </span>
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500">
                      {riderLat.toFixed(3)}, {riderLng.toFixed(3)}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('earnings-report')}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-slate-800 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 text-xs sm:text-sm font-bold">
                      <Wallet className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>আমার আয় ও পেআউট লেজার দেখুন</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </button>

                  <div className="pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>রাইডার অ্যাকাউন্ট থেকে লগআউট করুন</span>
                    </button>
                  </div>
                </section>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation */}
      <nav
        aria-label={lang === 'bn' ? 'রাইডার নেভিগেশন' : 'Rider Navigation'}
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-2px_10px_rgba(0,0,0,0.06)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 h-15 max-w-md mx-auto">
          {[
            {
              id: 'orders' as const,
              label: lang === 'bn' ? 'অর্ডার' : 'Orders',
              icon: Package,
              badge:
                assignedOrders.length > 0
                  ? assignedOrders.length
                  : availablePoolOrders.length > 0
                  ? availablePoolOrders.length
                  : null,
            },
            {
              id: 'map' as const,
              label: lang === 'bn' ? 'লাইভ ম্যাপ' : 'Map',
              icon: MapPin,
              badge: null,
            },
            {
              id: 'earnings-report' as const,
              label: lang === 'bn' ? 'হিস্ট্রি ও COD' : 'History',
              icon: Wallet,
              badge: completedOrders.length > 0 ? completedOrders.length : null,
            },
            {
              id: 'profile' as const,
              label: lang === 'bn' ? 'প্রোফাইল' : 'Profile',
              icon: User,
              badge: null,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  if (typeof window !== 'undefined') {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
                className={`min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-1 py-1 transition-colors cursor-pointer relative focus-visible:outline-2 focus-visible:outline-[#FF6B1A] ${
                  isActive
                    ? 'text-[#FF6B1A] font-bold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {isActive && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-[#FF6B1A] rounded-b-full" />
                )}
                <div className="relative">
                  <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.4]' : 'stroke-2'}`} />
                  {typeof tab.badge === 'number' && (
                    <span className="absolute -top-1.5 -right-2.5 bg-[#FF6B1A] text-white text-[10px] font-bold font-mono tabular-nums px-1 min-w-4 h-4 rounded-full flex items-center justify-center border border-white">
                      {tab.badge > 99 ? '99+' : tab.badge}
                    </span>
                  )}
                </div>
                <span className="text-[11px] leading-none whitespace-nowrap shrink-0">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

