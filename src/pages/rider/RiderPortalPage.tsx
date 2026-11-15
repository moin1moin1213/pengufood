import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bell,
  Bike,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Crosshair,
  ExternalLink,
  Eye,
  EyeOff,
  Gauge,
  HelpCircle,
  Home,
  Info,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  Navigation,
  Package,
  Phone,
  Power,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Star,
  Store as StoreIcon,
  Trash2,
  Truck,
  User,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import riderScooterMascot from '../../assets/images/rider_penguin_scooter_1794727520194.jpg';
import {
  MapContainer,
  MapMarkerItem,
  MapPolylineItem,
} from '../../components/common/MapContainer';
import { RiderDrawer, RiderPortalTab } from '../../components/rider/RiderDrawer';
import { useLanguage } from '../../context/LanguageContext';
import { useRiderGeolocation } from '../../hooks/useRiderGeolocation';
import {
  calculatePreciseDistanceKm,
  formatGoogleMapsCoords,
  getOsmDirectionsUrl,
  getOsmViewUrl,
  resolveOrderGeoSummary,
} from '../../services/geo';
import { Store, subscribeToStore } from '../../services/store';
import { Order, Restaurant, Rider } from '../../types';
import { showBrowserNotification } from '../../utils/notifications';
import { RiderEarningsPage } from './RiderEarningsPage';

interface RiderPortalPageProps {
  navigate: (route: string) => void;
}

export const RiderPortalPage: React.FC<RiderPortalPageProps> = ({ navigate }) => {
  const { lang, setLang, formatPrice } = useLanguage();
  const [, setTick] = useState(0);
  const [orders, setOrders] = useState<Order[]>(() => Store.getOrders());
  const [restaurants, setRestaurants] = useState<Restaurant[]>(() => Store.getRestaurants());

  const [currentRider, setCurrentRider] = useState<Rider | null>(() => {
    const savedId = localStorage.getItem('pengufood_rider_session');
    if (savedId) {
      return Store.getRiders().find((r) => r.id === savedId) || null;
    }
    return null;
  });

  // Auth State (Login / Register / Forgot Password)
  const [authView, setAuthView] = useState<'login' | 'register' | 'forgot'>('login');
  const [phoneInput, setPhoneInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginSuccessMsg, setLoginSuccessMsg] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Registration State
  const [regNameBn, setRegNameBn] = useState('');
  const [regNameEn, setRegNameEn] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regCityId, setRegCityId] = useState(() => Store.getCities()[0]?.id || 'city-mathbaria');
  const [regZone, setRegZone] = useState('সদর জোন');
  const [regVehicleType, setRegVehicleType] = useState<'bike' | 'cycle'>('bike');
  const [regVehicleNumber, setRegVehicleNumber] = useState('');
  const [regNid, setRegNid] = useState('');
  const [regError, setRegError] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);

  // Forgot Password OTP State
  const [resetPhone, setResetPhone] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetOtpToken, setResetOtpToken] = useState('');
  const [resetVerifiedToken, setResetVerifiedToken] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetStep, setResetStep] = useState<'phone' | 'otp' | 'new_password'>('phone');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState('');

  // Portal Navigation Tabs & Drawers/Modals
  const [activeTab, setActiveTab] = useState<RiderPortalTab>('home');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [dismissedPoolBanner, setDismissedPoolBanner] = useState(false);
  const [isUpdatingLocation, setIsUpdatingLocation] = useState(false);
  const [locationNotice, setLocationNotice] = useState('');
  const [actionToast, setActionToast] = useState('');
  const [copiedOrderCoordId, setCopiedOrderCoordId] = useState<string | null>(null);
  const [profileSection, setProfileSection] = useState<'menu' | 'personal' | 'password'>('menu');
  const [isSupportModalOpen, setIsSupportModalOpen] = useState(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [isAlertsSheetOpen, setIsAlertsSheetOpen] = useState(false);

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
          url: '/rider',
        }
      );
    } catch {
      // ignore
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
        setDismissedPoolBanner(false);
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
        setDismissedPoolBanner(false);
      }
      seenPoolIdsRef.current = currentPoolIds;
    }
  }, [orders, currentRider?.id]);

  useEffect(() => {
    const refresh = () => {
      setTick((t) => t + 1);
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
        if (prevRiderCoordsRef.current) {
          const incKm = calculatePreciseDistanceKm(
            prevRiderCoordsRef.current.lat,
            prevRiderCoordsRef.current.lng,
            newCoords.latitude,
            newCoords.longitude
          );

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

  useEffect(() => {
    if (!currentRider?.id || isDelivering) return;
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
      showToast('আপনার বর্তমান জিপিএস লোকেশন আপডেট হয়েছে!');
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
      const localFound = Store.getRiders().find(
        (r) => r.phone.replace(/[-\s]/g, '').slice(-11) === cleanPhone
      );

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

      if (!localFound) {
        setLoginError(
          lang === 'bn'
            ? 'এই নম্বরে কোনো রাইডার অ্যাকাউন্ট পাওয়া যায়নি। নতুন রাইডার হলে Register ট্যাবে যান।'
            : 'No rider account found. Switch to Register to create one.'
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

  const handleRegisterRider = (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');

    const cleanPhone = regPhone.trim().replace(/[-\s]/g, '').slice(-11);
    if (!regNameBn.trim() && !regNameEn.trim()) {
      setRegError(lang === 'bn' ? 'অনুগ্রহ করে আপনার নাম লিখুন।' : 'Please enter your name.');
      return;
    }
    if (cleanPhone.length < 11) {
      setRegError(
        lang === 'bn'
          ? 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।'
          : 'Enter a valid 11-digit phone number.'
      );
      return;
    }
    if (regPassword.trim().length < 4) {
      setRegError(
        lang === 'bn'
          ? 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।'
          : 'Password must be at least 4 characters.'
      );
      return;
    }

    const existing = Store.getRiders().find(
      (r) => r.phone.replace(/[-\s]/g, '').slice(-11) === cleanPhone
    );
    if (existing) {
      setRegError(
        lang === 'bn'
          ? 'এই মোবাইল নম্বরে ইতিমধ্যে রাইডার অ্যাকাউন্ট রয়েছে! অনুগ্রহ করে Login করুন।'
          : 'A rider account already exists with this phone number. Please log in.'
      );
      return;
    }

    setIsRegistering(true);
    const nowIso = new Date().toISOString();
    const newRider: Rider = {
      id: `rider-${Date.now()}`,
      location_id: regCityId || 'city-mathbaria',
      city_id: regCityId || 'city-mathbaria',
      zone: regZone.trim() || 'সদর জোন',
      name: regNameEn.trim() || regNameBn.trim(),
      name_bn: regNameBn.trim() || regNameEn.trim(),
      phone: cleanPhone,
      password: regPassword.trim(),
      vehicle_type: regVehicleType,
      vehicle_number: regVehicleNumber.trim() || undefined,
      nid_number: regNid.trim() || undefined,
      is_verified: false,
      status: 'online',
      latitude: 22.2876,
      longitude: 89.961,
      rating: 5.0,
      per_delivery_fee: 40,
      commission_percent: 85,
      total_deliveries: 0,
      total_earnings: 0,
      paid_earnings: 0,
      cod_collected: 0,
      cod_settled: 0,
      total_distance_km: 0,
      today_distance_km: 0,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const saved = Store.saveRider(newRider);
    setCurrentRider(saved);
    localStorage.setItem('pengufood_rider_session', saved.id);
    setActiveTab('home');
    setIsRegistering(false);
    showToast(
      lang === 'bn'
        ? 'স্বাগতম! রাইডার অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে।'
        : 'Welcome! Rider account created successfully.'
    );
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
      showToast('অর্ডার পিকআপ সম্পন্ন! কাস্টমারের ঠিকানায় রওনা দিন।');
    } else if (nextStatus === 'delivered') {
      const finalKm =
        Store.getOrderById(orderId)?.rider_traveled_km ||
        targetOrder?.rider_traveled_km ||
        targetOrder?.distance_km ||
        1.5;
      showToast(`অভিনন্দন! ডেলিভারি সম্পন্ন হয়েছে (${finalKm} কিমি)।`);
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
      text: 'আপনার পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে!',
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

  const cities = Store.getCities();
  const siteSettings = Store.getSiteSettings();

  // ============================================================================
  // UNAUTHENTICATED VIEW: SCREEN 2 (LOGIN / REGISTER / FORGOT PASSWORD)
  // ============================================================================
  if (!currentRider) {
    return (
      <div className="min-h-screen bg-[#FFF7F2] flex flex-col lg:flex-row">
        {/* Desktop Left Brand Showcase */}
        <div className="hidden lg:flex lg:w-5/12 bg-gradient-to-br from-[#FF6B1A] to-[#EA580C] text-white flex-col justify-between p-10 relative overflow-hidden">
          <div className="relative z-10">
            <h1 className="text-3xl font-black tracking-tight">PenguFood Rider</h1>
            <p className="text-sm text-white/85 mt-1">Deliver Happiness · Ride · Earn · Grow</p>
          </div>
          <div className="relative z-10 flex flex-col items-center text-center my-auto py-8">
            <img
              src={riderScooterMascot}
              alt="PenguFood Rider Mascot"
              className="w-72 h-72 object-contain rounded-3xl shadow-2xl border-4 border-white/25 bg-white"
            />
            <h2 className="text-2xl font-extrabold mt-6">
              {lang === 'bn'
                ? 'পেঙ্গুফুড ডেলিভারি পার্টনার হিসেবে যুক্ত হোন'
                : 'Earn on Every Delivery with PenguFood'}
            </h2>
            <p className="text-sm text-white/85 mt-2 max-w-sm">
              {lang === 'bn'
                ? 'লাইভ রুট ম্যাপ, তাৎক্ষণিক অর্ডার অ্যালার্ট এবং স্বচ্ছ পে-আউট হিসাব এক জায়গায়।'
                : 'Real-time order alerts, live GPS routes, and instant transparent earnings tracking.'}
            </p>
          </div>
          <p className="relative z-10 text-xs text-white/75">© 2026 PenguFood Delivery Fleet</p>
        </div>

        {/* Mobile/Centered Auth Screen matching Screen 2 Mockup */}
        <div className="flex-1 flex flex-col items-center justify-center sm:p-6">
          <div className="w-full max-w-md bg-white sm:rounded-[32px] sm:shadow-xl sm:border border-orange-100 overflow-hidden min-h-screen sm:min-h-0 flex flex-col">
            {/* Top Cityscape & Scooter Hero Banner */}
            <div className="relative bg-gradient-to-b from-[#FFE6D5] via-[#FFF1E6] to-white pt-6 pb-8 px-6 flex flex-col items-center">
              <div className="w-full flex items-center justify-between mb-1">
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="text-xs font-extrabold text-[#1E2026] hover:text-[#FF6B1A] cursor-pointer"
                >
                  Pengu<span className="text-[#FF6B1A]">Food</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
                  className="px-3 py-1 rounded-full bg-white/90 border border-orange-200 text-[11px] font-bold text-[#FF6B1A] shadow-2xs cursor-pointer"
                >
                  {lang === 'bn' ? 'EN' : 'বাংলা'}
                </button>
              </div>

              <div className="w-36 h-36 sm:w-40 sm:h-40 rounded-3xl overflow-hidden bg-white p-1.5 shadow-md border border-orange-100">
                <img
                  src={riderScooterMascot}
                  alt="PenguFood Rider Scooter"
                  className="w-full h-full object-contain rounded-2xl"
                />
              </div>

              {/* Curved Orange-White Transition */}
              <svg
                viewBox="0 0 400 36"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="absolute bottom-0 inset-x-0 w-full h-7 pointer-events-none"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path d="M0 32C110 2 290 2 400 32V36H0V32Z" fill="#FFFFFF" />
              </svg>
            </div>

            {/* White Auth Card Body */}
            <div className="flex-1 bg-white px-6 pb-7 pt-2 flex flex-col justify-between space-y-5">
              {authView === 'forgot' ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2 text-sm font-extrabold text-[#1E2026]">
                      <KeyRound className="w-4 h-4 text-[#FF6B1A]" />
                      <span>{lang === 'bn' ? 'পাসওয়ার্ড রিসেট (OTP)' : 'Reset Password (OTP)'}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthView('login');
                        setResetStep('phone');
                        setResetError('');
                      }}
                      className="text-xs font-bold text-[#FF6B1A] hover:underline cursor-pointer"
                    >
                      ← {lang === 'bn' ? 'লগইনে ফিরুন' : 'Back to Login'}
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
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          আপনার নিবন্ধিত মোবাইল নম্বর দিন *
                        </label>
                        <input
                          type="tel"
                          required
                          value={resetPhone}
                          onChange={(e) => setResetPhone(e.target.value)}
                          placeholder="01711000000"
                          className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:border-[#FF6B1A]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={resetLoading}
                        className="w-full min-h-[46px] py-2.5 rounded-2xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-sm font-extrabold cursor-pointer"
                      >
                        {resetLoading ? 'ওটিপি পাঠানো হচ্ছে...' : 'ওটিপি (OTP) পাঠান'}
                      </button>
                    </form>
                  )}

                  {resetStep === 'otp' && (
                    <form onSubmit={handleVerifyResetOtp} className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          ৬ ডিজিটের ওটিপি (OTP) কোড লিখুন *
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={6}
                          value={resetOtp}
                          onChange={(e) => setResetOtp(e.target.value)}
                          placeholder="123456"
                          className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl border border-slate-200 text-center tracking-widest text-base font-mono font-bold focus:outline-hidden focus:border-[#FF6B1A]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={resetLoading}
                        className="w-full min-h-[46px] py-2.5 rounded-2xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-sm font-extrabold cursor-pointer"
                      >
                        {resetLoading ? 'যাচাই হচ্ছে...' : 'ওটিপি যাচাই করুন'}
                      </button>
                    </form>
                  )}

                  {resetStep === 'new_password' && (
                    <form onSubmit={handleCompleteResetPassword} className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          নতুন পাসওয়ার্ড সেট করুন *
                        </label>
                        <input
                          type="password"
                          required
                          minLength={4}
                          value={resetNewPassword}
                          onChange={(e) => setResetNewPassword(e.target.value)}
                          placeholder="কমপক্ষে ৪ অক্ষর"
                          className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:border-[#FF6B1A]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={resetLoading}
                        className="w-full min-h-[46px] py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold cursor-pointer"
                      >
                        {resetLoading ? 'সংরক্ষণ হচ্ছে...' : 'নতুন পাসওয়ার্ড সেভ করুন'}
                      </button>
                    </form>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="text-center">
                    <h2 className="text-2xl font-extrabold text-[#1E2026]">
                      {authView === 'login'
                        ? lang === 'bn'
                          ? 'স্বাগতম!'
                          : 'Welcome Back!'
                        : lang === 'bn'
                        ? 'নতুন রাইডার রেজিস্ট্রেশন'
                        : 'Become a Rider Partner'}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {authView === 'login'
                        ? lang === 'bn'
                          ? 'রাইডার হিসেবে চালিয়ে যেতে লগইন করুন'
                          : 'Login to continue as Rider'
                        : lang === 'bn'
                        ? 'তথ্য দিয়ে PenguFood রাইডার অ্যাকাউন্ট খুলুন'
                        : 'Create your PenguFood Rider account'}
                    </p>
                  </div>

                  {/* Segmented Login / Register Pills */}
                  <div className="grid grid-cols-2 p-1 rounded-full bg-[#F6F7FB] border border-slate-200/80">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthView('login');
                        setRegError('');
                      }}
                      className={`min-h-[40px] rounded-full text-xs font-extrabold transition-all cursor-pointer ${
                        authView === 'login'
                          ? 'bg-[#FF6B1A] text-white shadow-xs'
                          : 'text-slate-600 hover:text-[#1E2026]'
                      }`}
                    >
                      {lang === 'bn' ? 'লগইন' : 'Login'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthView('register');
                        setLoginError('');
                      }}
                      className={`min-h-[40px] rounded-full text-xs font-extrabold transition-all cursor-pointer ${
                        authView === 'register'
                          ? 'bg-[#FF6B1A] text-white shadow-xs'
                          : 'text-slate-600 hover:text-[#1E2026]'
                      }`}
                    >
                      {lang === 'bn' ? 'রেজিস্টার' : 'Register'}
                    </button>
                  </div>

                  {authView === 'login' ? (
                    <>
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

                      <form onSubmit={handleLogin} className="space-y-3.5">
                        <div className="relative">
                          <Phone className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                          <input
                            type="tel"
                            required
                            value={phoneInput}
                            onChange={(e) => setPhoneInput(e.target.value)}
                            placeholder={lang === 'bn' ? 'মোবাইল নম্বর (017...)' : 'Phone Number'}
                            className="w-full min-h-[46px] pl-11 pr-4 py-2.5 rounded-2xl border border-slate-200 bg-slate-50/50 text-sm font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                          />
                        </div>

                        <div className="relative">
                          <Lock className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                          <input
                            type={showLoginPassword ? 'text' : 'password'}
                            required
                            value={passwordInput}
                            onChange={(e) => setPasswordInput(e.target.value)}
                            placeholder={lang === 'bn' ? 'পাসওয়ার্ড' : 'Password'}
                            className="w-full min-h-[46px] pl-11 pr-11 py-2.5 rounded-2xl border border-slate-200 bg-slate-50/50 text-sm font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowLoginPassword((v) => !v)}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center absolute right-0.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                          >
                            {showLoginPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setAuthView('forgot');
                              setResetPhone(phoneInput);
                              setResetError('');
                            }}
                            className="text-xs font-bold text-[#FF6B1A] hover:underline cursor-pointer"
                          >
                            {lang === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot Password?'}
                          </button>
                        </div>

                        <button
                          type="submit"
                          disabled={isLoggingIn}
                          className="w-full min-h-[48px] py-3 rounded-2xl bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-60 text-white text-sm font-extrabold transition-all shadow-sm cursor-pointer"
                        >
                          {isLoggingIn
                            ? lang === 'bn'
                              ? 'যাচাই করা হচ্ছে...'
                              : 'Signing in...'
                            : lang === 'bn'
                            ? 'লগইন করুন'
                            : 'Login'}
                        </button>
                      </form>

                      <div className="flex items-center gap-3 py-1">
                        <div className="flex-1 h-px bg-slate-200" />
                        <span className="text-[11px] font-bold text-slate-400">or</span>
                        <div className="flex-1 h-px bg-slate-200" />
                      </div>

                      <button
                        type="button"
                        onClick={() => setAuthView('register')}
                        className="w-full min-h-[46px] py-2.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-[#1E2026] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <UserPlus className="w-4 h-4 text-[#FF6B1A]" />
                        <span>{lang === 'bn' ? 'রাইডার হিসেবে রেজিস্টার করুন' : 'Register as Rider'}</span>
                      </button>
                    </>
                  ) : (
                    /* Register New Rider Form */
                    <>
                      {regError && (
                        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-bold flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>{regError}</span>
                        </div>
                      )}

                      <form onSubmit={handleRegisterRider} className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            required
                            value={regNameBn}
                            onChange={(e) => {
                              setRegNameBn(e.target.value);
                              if (!regNameEn) setRegNameEn(e.target.value);
                            }}
                            placeholder={lang === 'bn' ? 'পুরো নাম (বাংলায়) *' : 'Full Name *'}
                            className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-xs sm:text-sm focus:outline-hidden focus:border-[#FF6B1A]"
                          />
                          <input
                            type="text"
                            value={regNameEn}
                            onChange={(e) => setRegNameEn(e.target.value)}
                            placeholder="English Name"
                            className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-xs sm:text-sm focus:outline-hidden focus:border-[#FF6B1A]"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="tel"
                            required
                            value={regPhone}
                            onChange={(e) => setRegPhone(e.target.value)}
                            placeholder="017XXXXXXXX *"
                            className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-xs sm:text-sm font-mono focus:outline-hidden focus:border-[#FF6B1A]"
                          />
                          <input
                            type="password"
                            required
                            minLength={4}
                            value={regPassword}
                            onChange={(e) => setRegPassword(e.target.value)}
                            placeholder={lang === 'bn' ? 'পাসওয়ার্ড (৪+ অক্ষর) *' : 'Password *'}
                            className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-xs sm:text-sm font-mono focus:outline-hidden focus:border-[#FF6B1A]"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <select
                            value={regCityId}
                            onChange={(e) => setRegCityId(e.target.value)}
                            className="w-full min-h-[44px] px-3 py-2 rounded-2xl border border-slate-200 bg-slate-50 text-xs font-bold text-[#1E2026]"
                          >
                            {cities.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name_bn}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={regZone}
                            onChange={(e) => setRegZone(e.target.value)}
                            placeholder={lang === 'bn' ? 'এলাকা / জোন' : 'Delivery Zone'}
                            className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-xs sm:text-sm focus:outline-hidden focus:border-[#FF6B1A]"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#F6F7FB] border border-slate-200/80">
                          <button
                            type="button"
                            onClick={() => setRegVehicleType('bike')}
                            className={`min-h-[38px] rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
                              regVehicleType === 'bike'
                                ? 'bg-[#1E2026] text-white'
                                : 'text-slate-600'
                            }`}
                          >
                            <Bike className="w-3.5 h-3.5" />
                            <span>{lang === 'bn' ? 'বাইক' : 'Motorcycle'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setRegVehicleType('cycle')}
                            className={`min-h-[38px] rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
                              regVehicleType === 'cycle'
                                ? 'bg-[#1E2026] text-white'
                                : 'text-slate-600'
                            }`}
                          >
                            <Gauge className="w-3.5 h-3.5" />
                            <span>{lang === 'bn' ? 'সাইকেল' : 'Bicycle'}</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            value={regVehicleNumber}
                            onChange={(e) => setRegVehicleNumber(e.target.value)}
                            placeholder={lang === 'bn' ? 'গাড়ির নম্বর (ঐচ্ছিক)' : 'Vehicle No. (Optional)'}
                            className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-xs focus:outline-hidden focus:border-[#FF6B1A]"
                          />
                          <input
                            type="text"
                            value={regNid}
                            onChange={(e) => setRegNid(e.target.value)}
                            placeholder={lang === 'bn' ? 'NID নম্বর (ঐচ্ছিক)' : 'NID Number (Optional)'}
                            className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-xs font-mono focus:outline-hidden focus:border-[#FF6B1A]"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={isRegistering}
                          className="w-full min-h-[48px] py-3 rounded-2xl bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-60 text-white text-sm font-extrabold transition-all shadow-sm cursor-pointer"
                        >
                          {isRegistering
                            ? lang === 'bn'
                              ? 'অ্যাকাউন্ট তৈরি হচ্ছে...'
                              : 'Registering...'
                            : lang === 'bn'
                            ? 'রেজিস্ট্রেশন সম্পন্ন করুন'
                            : 'Complete Registration'}
                        </button>
                      </form>
                    </>
                  )}
                </div>
              )}

              <p className="text-center text-xs font-extrabold text-[#1E2026] pt-1">
                Ride · Earn · Grow
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // AUTHENTICATED RIDER CALCULATIONS
  // ============================================================================
  const assignedOrders = orders.filter(
    (o) =>
      o.assigned_rider_id === currentRider.id &&
      o.status !== 'delivered' &&
      o.status !== 'cancelled'
  );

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

  const computeOrderEarning = (o: Order) => {
    if (typeof o.rider_payment === 'number' && o.rider_payment > 0) {
      return o.rider_payment;
    }
    const baseFee = currentRider.per_delivery_fee || 40;
    const commPct = currentRider.commission_percent ?? 85;
    const pctShare = Math.round(((o.delivery_charge || 0) * commPct) / 100);
    return Math.max(baseFee, pctShare);
  };

  const todayStartMs = new Date().setHours(0, 0, 0, 0);
  const todayEarnings = completedOrders
    .filter((o) => new Date(o.created_at).getTime() >= todayStartMs)
    .reduce((sum, o) => sum + computeOrderEarning(o), 0);

  const totalAllTimeEarnings = Math.max(
    currentRider.total_earnings || 0,
    completedOrders.reduce((sum, o) => sum + computeOrderEarning(o), 0)
  );
  const paidEarnings = Math.max(
    currentRider.paid_earnings || 0,
    Store.getRiderPayouts(currentRider.id)
      .filter((p) => p.payout_type === 'rider_payment')
      .reduce((s, p) => s + p.amount, 0)
  );
  const walletBalance = Math.max(0, totalAllTimeEarnings - paidEarnings);

  const riderLat = bgGpsCoords?.latitude || currentRider.latitude || 22.2876;
  const riderLng = bgGpsCoords?.longitude || currentRider.longitude || 89.961;
  const riderShortCode = `Rider #${currentRider.id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase() || 'PF101'}`;
  const isRiderOnline = currentRider.status === 'online' || currentRider.status === 'busy';

  const latestAlertOrder = assignedOrders[0] || availablePoolOrders[0] || null;
  const latestAlertGeo = latestAlertOrder
    ? resolveOrderGeoSummary(
        latestAlertOrder,
        restaurants.find(
          (r) =>
            r.id === (latestAlertOrder as any).restaurant_id ||
            r.id === latestAlertOrder.items?.[0]?.restaurant_id ||
            r.name === latestAlertOrder.restaurant_name ||
            r.name_bn === latestAlertOrder.restaurant_name
        ),
        { latitude: riderLat, longitude: riderLng }
      )
    : null;

  const subTabTitle =
    activeTab === 'orders'
      ? lang === 'bn'
        ? 'অর্ডার সমূহ'
        : 'Available Orders'
      : activeTab === 'map'
      ? lang === 'bn'
        ? 'লাইভ ডেলিভারি'
        : 'Live Delivery'
      : activeTab === 'earnings-report'
      ? lang === 'bn'
        ? 'আয় ও ওয়ালেট রিপোর্ট'
        : 'Earnings Report'
      : lang === 'bn'
      ? 'আমার প্রোফাইল'
      : 'My Profile';

  return (
    <div className="min-h-screen bg-[#F6F7FB] flex flex-col">
      {/* Screen 8: Slide-Out Navigation Drawer */}
      <RiderDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        rider={currentRider}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab === 'profile') setProfileSection('menu');
        }}
        onOpenSettings={() => {
          setActiveTab('profile');
          setProfileSection('personal');
        }}
        onOpenSupport={() => setIsSupportModalOpen(true)}
        onLogout={handleLogout}
        activeOrdersCount={assignedOrders.length + availablePoolOrders.length}
        lang={lang}
      />

      {/* Hidden file input for Rider Avatar Upload */}
      <input
        ref={riderPhotoInputRef}
        type="file"
        accept="image/*"
        onChange={handleRiderPhotoUpload}
        className="hidden"
      />

      {/* Desktop Top Navigation Bar */}
      <header className="hidden md:flex bg-[#FF6B1A] text-white px-6 py-3 items-center justify-between shadow-sm sticky top-0 z-30">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setIsDrawerOpen(true)}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition-colors cursor-pointer"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2.5">
            <img
              src={currentRider.image_url || riderScooterMascot}
              alt={currentRider.name_bn || currentRider.name}
              className="w-9 h-9 rounded-full object-cover border-2 border-white bg-white"
            />
            <div>
              <span className="text-sm font-extrabold block leading-tight">
                {currentRider.name_bn || currentRider.name}
              </span>
              <span className="text-[11px] text-white/80 font-mono block">
                {riderShortCode}
              </span>
            </div>
          </div>
        </div>

        {/* Desktop Single-Line Nav Tabs */}
        <nav className="flex items-center gap-1 bg-black/10 p-1 rounded-2xl">
          {(
            [
              { id: 'home', label: lang === 'bn' ? 'হোম' : 'Home', icon: Home },
              {
                id: 'orders',
                label: lang === 'bn' ? 'অর্ডার' : 'Orders',
                icon: Package,
                badge: assignedOrders.length + availablePoolOrders.length,
              },
              { id: 'map', label: lang === 'bn' ? 'লাইভ ম্যাপ' : 'Live Map', icon: MapPin },
              {
                id: 'earnings-report',
                label: lang === 'bn' ? 'আয় ও ওয়ালেট' : 'Earnings',
                icon: Wallet,
              },
              { id: 'profile', label: lang === 'bn' ? 'প্রোফাইল' : 'Profile', icon: User },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id === 'profile') setProfileSection('menu');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                  isActive ? 'bg-white text-[#FF6B1A] shadow-xs' : 'text-white/90 hover:bg-white/15'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
                {'badge' in tab && tab.badge > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono leading-none ${
                      isActive ? 'bg-[#FF6B1A] text-white' : 'bg-white text-[#FF6B1A]'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleStatusChange(isRiderOnline ? 'offline' : 'online')}
            className={`px-3 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors ${
              isRiderOnline
                ? 'bg-emerald-500 text-white'
                : 'bg-neutral-800 text-neutral-200'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>{isRiderOnline ? 'Online' : 'Offline'}</span>
          </button>

          <button
            type="button"
            onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
            className="px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
          >
            {lang === 'bn' ? 'EN' : 'বাংলা'}
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="p-2 rounded-xl bg-white/15 hover:bg-rose-600 text-white transition-colors cursor-pointer"
            title="Logout"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Mobile Top Header Bar: Screen 3 Curved Home Header OR Sub-Tab Orange App Bar */}
      <div className="md:hidden">
        {activeTab === 'home' ? (
          <header className="relative bg-[#FF6B1A] text-white pt-4 pb-12 px-4">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setIsDrawerOpen(true)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-start text-white cursor-pointer"
                aria-label="Open menu"
              >
                <Menu className="w-6 h-6" />
              </button>

              <span className="text-sm font-extrabold tracking-tight text-white/95">
                PenguFood Rider
              </span>

              <button
                type="button"
                onClick={() => setIsAlertsSheetOpen(true)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-end text-white relative cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5" />
                {availablePoolOrders.length + assignedOrders.length > 0 && (
                  <span className="absolute top-2 right-0 w-4 h-4 rounded-full bg-[#1E2026] text-white text-[9px] font-bold flex items-center justify-center border border-white">
                    {availablePoolOrders.length + assignedOrders.length}
                  </span>
                )}
              </button>
            </div>

            <svg
              viewBox="0 0 400 32"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="absolute bottom-0 inset-x-0 w-full h-7 pointer-events-none"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path d="M0 32C110 2 290 2 400 32V32H0Z" fill="#F6F7FB" />
            </svg>
          </header>
        ) : (
          <header className="sticky top-0 z-30 bg-[#FF6B1A] text-white px-3 h-14 flex items-center justify-between shadow-sm">
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'profile' && profileSection !== 'menu') {
                  setProfileSection('menu');
                } else {
                  setActiveTab('home');
                }
              }}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center text-white cursor-pointer"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <h1 className="text-base font-extrabold truncate">{subTabTitle}</h1>

            <div className="min-w-[44px] flex items-center justify-end">
              {activeTab === 'orders' || activeTab === 'map' ? (
                <button
                  type="button"
                  onClick={() => {
                    Store.syncNow();
                    if (activeTab === 'map') {
                      void handleManualLocationSync();
                    } else {
                      showToast(lang === 'bn' ? 'অর্ডার তালিকা রিফ্রেশ হয়েছে!' : 'Orders refreshed!');
                    }
                  }}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-white cursor-pointer"
                  aria-label="Refresh"
                >
                  <RefreshCw className={`w-4 h-4 ${isUpdatingLocation ? 'animate-spin' : ''}`} />
                </button>
              ) : activeTab === 'profile' ? (
                <button
                  type="button"
                  onClick={() =>
                    setProfileSection((prev) => (prev === 'personal' ? 'menu' : 'personal'))
                  }
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-white cursor-pointer"
                  aria-label="Settings"
                >
                  <Settings className="w-5 h-5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
                  className="px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-bold text-white cursor-pointer"
                >
                  {lang === 'bn' ? 'EN' : 'বাংলা'}
                </button>
              )}
            </div>
          </header>
        )}
      </div>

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

      {/* Main Content Container */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 pb-24 md:pb-8 pt-4">
        {/* ===================================================================== */}
        {/* TAB 0: RIDER HOME DASHBOARD (Screen 3 Mockup)                         */}
        {/* ===================================================================== */}
        {activeTab === 'home' && (
          <div className="space-y-5">
            {/* Overlapping Avatar + Identity Card matching Screen 3 */}
            <div className="flex flex-col items-center text-center -mt-12 md:mt-2 relative z-10">
              <div className="w-22 h-22 sm:w-24 sm:h-24 rounded-full bg-white p-1 shadow-lg border-2 border-white overflow-hidden">
                <img
                  src={currentRider.image_url || riderScooterMascot}
                  alt={currentRider.name_bn || currentRider.name}
                  className="w-full h-full object-cover rounded-full"
                />
              </div>

              <div className="mt-2.5 flex items-center gap-1.5">
                <h2 className="text-lg sm:text-xl font-extrabold text-[#1E2026]">
                  {currentRider.name_bn || currentRider.name}
                </h2>
                {currentRider.is_verified && (
                  <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                )}
              </div>
              <p className="text-xs font-mono text-slate-500">{riderShortCode}</p>

              {/* Online / Offline Toggle Pill Switch matching Screen 3 */}
              <div className="mt-3 inline-flex items-center gap-3 px-4 py-1.5 rounded-full bg-white border border-slate-200 shadow-2xs">
                <span
                  className={`text-xs font-extrabold flex items-center gap-1.5 ${
                    isRiderOnline ? 'text-emerald-600' : 'text-slate-500'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {currentRider.status === 'busy'
                      ? lang === 'bn'
                        ? 'ব্যস্ত (Busy)'
                        : 'Busy'
                      : isRiderOnline
                      ? lang === 'bn'
                        ? 'অনলাইন (Online)'
                        : 'Online'
                      : lang === 'bn'
                      ? 'অফলাইন (Offline)'
                      : 'Offline'}
                  </span>
                </span>

                <button
                  type="button"
                  onClick={() => handleStatusChange(isRiderOnline ? 'offline' : 'online')}
                  aria-label="Toggle Online Status"
                  className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer ${
                    isRiderOnline ? 'bg-emerald-500' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      isRiderOnline ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Wallet Balance & Today's Earnings Grid matching Screen 3 (+ desktop extras) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <button
                type="button"
                onClick={() => setActiveTab('earnings-report')}
                className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-100 shadow-xs text-center hover:border-orange-200 transition-colors cursor-pointer space-y-1.5"
              >
                <div className="w-9 h-9 rounded-xl bg-[#FFF3EC] text-[#FF6B1A] mx-auto flex items-center justify-center">
                  <Wallet className="w-5 h-5" />
                </div>
                <span className="text-xs font-semibold text-slate-500 block">
                  {lang === 'bn' ? 'ওয়ালেট ব্যালেন্স' : 'Wallet Balance'}
                </span>
                <span className="text-xl sm:text-2xl font-black text-[#1E2026] font-mono tabular-nums block">
                  {formatPrice(walletBalance)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('earnings-report')}
                className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-100 shadow-xs text-center hover:border-orange-200 transition-colors cursor-pointer space-y-1.5"
              >
                <div className="w-9 h-9 rounded-xl bg-[#FFF3EC] text-[#FF6B1A] mx-auto flex items-center justify-center">
                  <Truck className="w-5 h-5" />
                </div>
                <span className="text-xs font-semibold text-slate-500 block">
                  {lang === 'bn' ? 'আজকের আয়' : "Today's Earnings"}
                </span>
                <span className="text-xl sm:text-2xl font-black text-[#1E2026] font-mono tabular-nums block">
                  {formatPrice(todayEarnings)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('orders')}
                className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-100 shadow-xs text-center hover:border-orange-200 transition-colors cursor-pointer space-y-1.5"
              >
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center">
                  <Package className="w-5 h-5" />
                </div>
                <span className="text-xs font-semibold text-slate-500 block">
                  {lang === 'bn' ? 'মোট ডেলিভারি' : 'Total Deliveries'}
                </span>
                <span className="text-xl sm:text-2xl font-black text-[#1E2026] font-mono tabular-nums block">
                  {Math.max(completedOrders.length, currentRider.total_deliveries || 0)} টি
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('map')}
                className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-100 shadow-xs text-center hover:border-orange-200 transition-colors cursor-pointer space-y-1.5"
              >
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 mx-auto flex items-center justify-center">
                  <Gauge className="w-5 h-5" />
                </div>
                <span className="text-xs font-semibold text-slate-500 block">
                  {lang === 'bn' ? 'আজকের দূরত্ব (KM)' : "Today's Distance"}
                </span>
                <span className="text-xl sm:text-2xl font-black text-[#1E2026] font-mono tabular-nums block">
                  {(currentRider.today_distance_km || 0).toFixed(1)} km
                </span>
              </button>
            </div>

            {/* New Order Available! Soft Peach Alert Card matching Screen 3 */}
            {latestAlertOrder && !dismissedPoolBanner && (
              <div className="bg-[#FFF4EC] border border-orange-200/80 rounded-2xl p-4 shadow-xs space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-full bg-[#FFE2CE] text-[#FF6B1A] flex items-center justify-center shrink-0">
                      <Bell className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold text-[#1E2026]">
                        {assignedOrders.length > 0
                          ? lang === 'bn'
                            ? 'চলমান ডেলিভারি রয়েছে!'
                            : 'Active Delivery Assigned!'
                          : lang === 'bn'
                          ? 'নতুন অর্ডার এসেছে!'
                          : 'New Order Available!'}
                      </h3>
                      <p className="text-xs text-slate-600 font-mono mt-0.5">
                        #{latestAlertOrder.order_code} · {latestAlertGeo?.restaurantToCustomerKm ?? 2.5} km ·{' '}
                        {formatPrice(computeOrderEarning(latestAlertOrder))}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDismissedPoolBanner(true)}
                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Dismiss alert"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#FF6B1A] hover:underline cursor-pointer"
                  >
                    <span>{lang === 'bn' ? 'বিস্তারিত দেখুন' : 'View Details'}</span>
                    <span className="w-5 h-5 rounded-full bg-[#FF6B1A] text-white flex items-center justify-center">
                      <ArrowRight className="w-3 h-3" />
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Quick Summary Banner when Idle */}
            {!latestAlertOrder && (
              <div className="bg-white border border-slate-100 rounded-2xl p-4 shadow-2xs flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                    <Bike className="w-5 h-5 text-[#FF6B1A]" />
                  </div>
                  <div>
                    <p className="text-xs sm:text-sm font-extrabold text-[#1E2026]">
                      {lang === 'bn' ? 'অপেক্ষমান কোনো নতুন অর্ডার নেই' : 'No pending orders right now'}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {lang === 'bn'
                        ? 'অনলাইন থাকলে নতুন কাস্টমার অর্ডার সাথে সাথে এখানে চলে আসবে।'
                        : 'Stay Online to receive incoming delivery orders instantly.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('orders')}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#1E2026] shrink-0 cursor-pointer"
                >
                  {lang === 'bn' ? 'অর্ডার দেখুন' : 'Orders'}
                </button>
              </div>
            )}

            {/* Primary Go Offline / Go Online Full-Width CTA matching Screen 3 */}
            <button
              type="button"
              onClick={() => handleStatusChange(isRiderOnline ? 'offline' : 'online')}
              className={`w-full min-h-[50px] py-3.5 rounded-2xl text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer ${
                isRiderOnline
                  ? 'bg-[#FF6B1A] hover:bg-[#E85B0D]'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              <Power className="w-4 h-4" />
              <span>
                {isRiderOnline
                  ? lang === 'bn'
                    ? 'অফলাইন হন (Go Offline)'
                    : 'Go Offline'
                  : lang === 'bn'
                  ? 'অনলাইন হন (Go Online)'
                  : 'Go Online'}
              </span>
            </button>
          </div>
        )}

        {/* ===================================================================== */}
        {/* TAB 1: ORDERS & DELIVERY POOL (Screen 4 Mockup + Assigned Cards)      */}
        {/* ===================================================================== */}
        {activeTab === 'orders' && (
          <div className="space-y-6">
            {/* Available Pool Orders matching Screen 4 Card Design */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm sm:text-base font-extrabold text-[#1E2026] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#FF6B1A]" />
                  <span>
                    {lang === 'bn' ? 'উন্মুক্ত ডেলিভারি অর্ডার' : 'Available Orders'} (
                    {availablePoolOrders.length})
                  </span>
                </h2>
              </div>

              {availablePoolOrders.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                    const restAddress = rest?.address_bn || rest?.address || 'Mathbaria Bazar';
                    const foodThumb = order.items?.[0]?.image_url || rest?.image_url || '';
                    const geo = resolveOrderGeoSummary(order, rest, {
                      latitude: riderLat,
                      longitude: riderLng,
                    });
                    const ageMin = Math.max(
                      1,
                      Math.floor((Date.now() - new Date(order.created_at).getTime()) / 60000)
                    );
                    const riderEarning = computeOrderEarning(order);

                    return (
                      <div
                        key={order.id}
                        className="bg-white rounded-2xl border border-slate-100 p-4 shadow-xs flex flex-col justify-between gap-3.5"
                      >
                        {/* Top Row: Orange KM pill + Right ETA clock */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FF6B1A] text-white text-[11px] font-extrabold font-mono tabular-nums">
                            <span>{geo.restaurantToCustomerKm} km</span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 font-mono tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <span>{ageMin} min</span>
                          </span>
                        </div>

                        {/* Middle Row: Square Food Image + Pickup & Dropoff Addresses */}
                        <div className="flex items-center gap-3.5">
                          <div className="w-20 h-20 rounded-xl bg-orange-50 border border-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                            {foodThumb ? (
                              <img
                                src={foodThumb}
                                alt={restName}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Package className="w-7 h-7 text-[#FF6B1A]" />
                            )}
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <h3 className="text-sm sm:text-base font-extrabold text-[#1E2026] truncate">
                              {restName}
                            </h3>
                            <p className="text-xs text-slate-600 flex items-center gap-1 truncate">
                              <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                              <span className="truncate">{restAddress}</span>
                            </p>
                            <p className="text-xs font-semibold text-slate-700 flex items-center gap-1 truncate">
                              <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">
                                {order.delivery_area || order.delivery_address}
                              </span>
                            </p>
                          </div>
                        </div>

                        {/* Bottom Row: Bold Delivery Earning + Orange Accept Order CTA */}
                        <div className="flex items-center justify-between gap-3 pt-1">
                          <div>
                            <span className="text-xl font-black text-[#1E2026] font-mono tabular-nums block leading-none">
                              {formatPrice(riderEarning)}
                            </span>
                            <span className="text-[11px] text-slate-400 font-mono mt-1 block">
                              COD: {formatPrice(order.total_amount)}
                            </span>
                          </div>

                          <button
                            type="button"
                            disabled={acceptingOrderId === order.id}
                            onClick={() => handleAcceptOpenOrder(order.id)}
                            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold shadow-xs transition-colors cursor-pointer"
                          >
                            {acceptingOrderId === order.id
                              ? lang === 'bn'
                                ? 'গ্রহণ হচ্ছে...'
                                : 'Accepting...'
                              : lang === 'bn'
                              ? 'অর্ডার গ্রহণ করুন'
                              : 'Accept Order'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-slate-100 p-6 text-center text-xs text-slate-400">
                  {lang === 'bn'
                    ? 'বর্তমানে কোনো নতুন পুল অর্ডার অপেক্ষমান নেই।'
                    : 'No new unassigned orders waiting right now.'}
                </div>
              )}
            </div>

            {/* Active Assigned Deliveries */}
            <div className="space-y-3">
              <h2 className="text-sm sm:text-base font-extrabold text-[#1E2026]">
                {lang === 'bn' ? 'আপনার অ্যাসাইনড ডেলিভারি' : 'Active Assigned Deliveries'} (
                {assignedOrders.length})
              </h2>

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
                    color: '#2563EB',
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
                    className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-4"
                  >
                    {/* Order Top Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-mono font-extrabold text-[#FF6B1A]">
                            অর্ডার #{order.order_code}
                          </span>
                          <span className="text-[11px] font-bold uppercase text-slate-500">
                            · {order.payment_method || 'COD'}
                          </span>
                          <span className="text-xs font-extrabold font-mono text-emerald-700">
                            · দূরত্ব: {geo.restaurantToCustomerKm} কিমি
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400 block mt-0.5">
                          অর্ডার সময়: {new Date(order.created_at).toLocaleTimeString()}
                        </span>
                      </div>

                      <span className="px-3 py-1 rounded-full bg-orange-50 text-[#FF6B1A] text-xs font-extrabold">
                        {order.status === 'confirmed'
                          ? 'কনফার্মড'
                          : order.status === 'preparing'
                          ? 'রান্না হচ্ছে'
                          : order.status === 'ready'
                          ? 'পিকআপের জন্য প্রস্তুত'
                          : order.status === 'out_for_delivery'
                          ? 'ডেলিভারিতে পথে'
                          : order.status}
                      </span>
                    </div>

                    {/* Live Bike Odometer Counter */}
                    <div className="p-3.5 rounded-2xl bg-[#1E2026] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#FF6B1A]/20 text-[#FF6B1A] flex items-center justify-center shrink-0">
                          <Gauge className="w-5 h-5" />
                        </div>
                        <div>
                          <span className="text-xs font-bold text-slate-200 uppercase tracking-wider block">
                            বাইক ওডোমিটার ·{' '}
                            {order.status === 'out_for_delivery' ? 'লাইভ GPS সক্রিয়' : 'প্রস্তুত'}
                          </span>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            এই অর্ডারের জন্য অতিক্রান্ত দূরত্ব:
                          </p>
                        </div>
                      </div>
                      <div className="flex items-baseline gap-1.5 self-end sm:self-auto bg-black/35 px-3.5 py-1.5 rounded-xl">
                        <span className="text-2xl font-black font-mono tabular-nums text-emerald-400">
                          {(order.rider_traveled_km || 0).toFixed(2)}
                        </span>
                        <span className="text-xs font-bold text-slate-300">কিমি</span>
                      </div>
                    </div>

                    {/* KM Summary Row */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                      <div className="p-2.5 rounded-xl bg-orange-50/70 border border-orange-100 flex items-center justify-between">
                        <span className="font-bold text-slate-700">রেস্তোরাঁ → কাস্টমার</span>
                        <span className="font-black font-mono tabular-nums text-[#FF6B1A]">
                          {geo.restaurantToCustomerKm} KM
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-100 flex items-center justify-between">
                        <span className="font-bold text-slate-700">আপনি → কাস্টমার</span>
                        <span className="font-black font-mono tabular-nums text-emerald-700">
                          {geo.riderToCustomerKm ?? geo.restaurantToCustomerKm} KM
                        </span>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                        <span className="font-bold text-slate-700">আপনি → রেস্তোরাঁ</span>
                        <span className="font-black font-mono tabular-nums text-[#1E2026]">
                          {geo.riderToRestaurantKm ?? 0.5} KM
                        </span>
                      </div>
                    </div>

                    {/* Pickup & Customer Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-2">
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
                        <div className="flex flex-wrap items-center gap-3 pt-1">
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

                      <div className="p-3.5 rounded-2xl bg-orange-50/40 border border-orange-200/70 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-extrabold text-[#FF6B1A] uppercase flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" />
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

                        {custCoordStr && (
                          <div className="flex items-center gap-1.5 pt-0.5">
                            <span className="font-mono text-[11px] font-bold text-slate-800 bg-white px-2 py-0.5 rounded border border-orange-200 select-all">
                              {custCoordStr}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(custCoordStr);
                                setCopiedOrderCoordId(order.id);
                                setTimeout(() => setCopiedOrderCoordId(null), 2000);
                              }}
                              className="px-2 py-0.5 rounded bg-[#1E2026] text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              {copiedOrderCoordId === order.id ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  <span>কপি</span>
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
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-bold transition-colors shadow-2xs"
                          >
                            <Navigation className="w-3.5 h-3.5" />
                            <span>ম্যাপ রুট</span>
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

                    {/* Live Embedded Map */}
                    <MapContainer
                      center={{ lat: geo.customerLat, lng: geo.customerLng }}
                      zoom={15}
                      markers={orderMarkers}
                      polylines={orderPolylines}
                      heightClassName="h-52 sm:h-60"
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

                    {/* Items List */}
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
                          <span className="text-base font-extrabold font-mono tabular-nums text-[#1E2026]">
                            {formatPrice(order.total_amount)}
                          </span>
                        </div>
                        <div className="pl-4 border-l border-slate-200">
                          <span className="text-[11px] text-slate-500 block">ডেলিভারি চার্জ:</span>
                          <span className="text-sm font-extrabold font-mono tabular-nums text-emerald-600">
                            {formatPrice(deliveryCharge)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {order.status !== 'out_for_delivery' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateOrderStatus(order.id, 'out_for_delivery')}
                            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold transition-colors shadow-xs cursor-pointer"
                          >
                            পিকআপ সম্পন্ন
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleUpdateOrderStatus(order.id, 'delivered')}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors shadow-xs cursor-pointer"
                        >
                          ডেলিভারি সম্পন্ন
                        </button>
                        {confirmNotReceivedOrderId === order.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleMarkNotReceived(order.id)}
                              className="min-h-[44px] px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
                            >
                              নিশ্চিত: রিসিভ করেনি
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmNotReceivedOrderId(null)}
                              className="min-h-[44px] px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                            >
                              বাদ দিন
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmNotReceivedOrderId(order.id)}
                            className="min-h-[44px] px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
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
                <div className="text-center py-10 bg-white rounded-3xl border border-slate-100 p-6 space-y-2 shadow-2xs">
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
        {/* TAB 2: LIVE DELIVERY MAP TAB (Screen 5 Mockup)                        */}
        {/* ===================================================================== */}
        {activeTab === 'map' && (
          <div className="space-y-4">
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
              const focusOrder = mapOrders[0] || null;
              const focusRest = focusOrder
                ? restaurants.find(
                    (r) =>
                      r.id === (focusOrder as any).restaurant_id ||
                      r.id === focusOrder.items?.[0]?.restaurant_id ||
                      r.name === focusOrder.restaurant_name ||
                      r.name_bn === focusOrder.restaurant_name
                  )
                : undefined;
              const focusGeo = focusOrder
                ? resolveOrderGeoSummary(focusOrder, focusRest, {
                    latitude: riderLat,
                    longitude: riderLng,
                  })
                : null;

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
                  color: '#2563EB',
                  dashed: false,
                  label: `${geo.riderToCustomerKm ?? geo.restaurantToCustomerKm} KM`,
                });
              });

              const etaMinutes = focusGeo
                ? Math.max(4, Math.round((focusGeo.riderToCustomerKm ?? focusGeo.restaurantToCustomerKm) * 3.5))
                : 6;

              const isPickedUpOrBeyond = Boolean(
                focusOrder &&
                  ['preparing', 'ready', 'out_for_delivery', 'delivered'].includes(focusOrder.status)
              );
              const isOnTheWay = Boolean(
                focusOrder && ['out_for_delivery', 'delivered'].includes(focusOrder.status)
              );
              const isDelivered = Boolean(focusOrder && focusOrder.status === 'delivered');

              return (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* Map Container with Screen 5 Floating Top ETA Pill & Bottom-Right GPS Target */}
                  <div className="lg:col-span-7 relative rounded-3xl overflow-hidden border border-slate-200 shadow-xs bg-white">
                    <div className="relative">
                      <MapContainer
                        center={{ lat: riderLat, lng: riderLng }}
                        zoom={15}
                        markers={allMapMarkers}
                        polylines={allMapPolylines}
                        heightClassName="h-[360px] sm:h-[430px]"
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
                            `আপনার লাইভ GPS আপডেট হয়েছে (${lat.toFixed(5)}, ${lng.toFixed(5)})`
                          );
                        }}
                      />

                      {/* Floating ETA Bubble matching Screen 5 */}
                      <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-[400]">
                        <div className="bg-white/95 backdrop-blur-md px-4 py-2 rounded-2xl shadow-lg border border-slate-100 text-center">
                          <p className="text-xs font-extrabold text-[#1E2026] whitespace-nowrap">
                            {focusOrder
                              ? focusOrder.status === 'out_for_delivery'
                                ? lang === 'bn'
                                  ? 'ডেলিভারির পথে...'
                                  : 'On the way...'
                                : lang === 'bn'
                                ? 'রেস্তোরাঁ থেকে পিকআপ চলছে'
                                : 'Heading to Pickup...'
                              : lang === 'bn'
                              ? 'আপনার লাইভ GPS সক্রিয়'
                              : 'Live GPS Standby'}
                          </p>
                          <p className="text-[11px] font-bold text-[#FF6B1A] font-mono tabular-nums">
                            {focusOrder
                              ? `Arriving in ~ ${etaMinutes} min (${focusGeo?.riderToCustomerKm ?? focusGeo?.restaurantToCustomerKm} km)`
                              : `${riderLat.toFixed(4)}, ${riderLng.toFixed(4)}`}
                          </p>
                        </div>
                      </div>

                      {/* Floating Re-Center GPS Target Button matching Screen 5 */}
                      <button
                        type="button"
                        onClick={handleManualLocationSync}
                        disabled={isUpdatingLocation}
                        aria-label="Sync My GPS Location"
                        className="absolute bottom-3 right-3 z-[400] w-11 h-11 rounded-full bg-white hover:bg-orange-50 text-[#1E2026] shadow-lg border border-slate-200 flex items-center justify-center cursor-pointer"
                      >
                        <Crosshair
                          className={`w-5 h-5 text-[#FF6B1A] ${
                            isUpdatingLocation ? 'animate-spin' : ''
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Screen 5 Bottom Floating Delivery Card & Progress Stepper */}
                  <div className="lg:col-span-5 space-y-4">
                    <div className="bg-white rounded-3xl border border-slate-100 p-5 shadow-xs space-y-4">
                      {/* Rider / Focus Order Info Header */}
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={currentRider.image_url || riderScooterMascot}
                            alt={currentRider.name_bn || currentRider.name}
                            className="w-12 h-12 rounded-full object-cover border-2 border-orange-100 bg-orange-50 shrink-0"
                          />
                          <div className="min-w-0">
                            <h3 className="text-sm sm:text-base font-extrabold text-[#1E2026] truncate">
                              {focusOrder ? focusOrder.customer_name : currentRider.name_bn || currentRider.name}
                            </h3>
                            <p className="text-xs text-slate-500 flex items-center gap-1 font-mono">
                              <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                              <span>
                                {(currentRider.rating || 4.8).toFixed(1)} (
                                {Math.max(completedOrders.length, currentRider.total_deliveries || 0)} Deliveries)
                              </span>
                            </p>
                          </div>
                        </div>

                        {focusOrder ? (
                          <a
                            href={`tel:${focusOrder.customer_phone}`}
                            className="w-11 h-11 rounded-full bg-[#F6F7FB] hover:bg-emerald-50 text-[#1E2026] hover:text-emerald-700 flex items-center justify-center border border-slate-200 shrink-0"
                            aria-label="Call customer"
                          >
                            <Phone className="w-4 h-4" />
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={handleManualLocationSync}
                            className="w-11 h-11 rounded-full bg-[#F6F7FB] text-[#FF6B1A] flex items-center justify-center border border-slate-200 shrink-0 cursor-pointer"
                          >
                            <RefreshCw className={`w-4 h-4 ${isUpdatingLocation ? 'animate-spin' : ''}`} />
                          </button>
                        )}
                      </div>

                      {/* 3-Step Horizontal Stepper: Picked Up -> On the Way -> Delivered */}
                      <div className="pt-2">
                        <div className="relative flex items-center justify-between">
                          <div className="absolute left-6 right-6 top-4 h-0.5 bg-slate-200 z-0" />
                          <div
                            className="absolute left-6 top-4 h-0.5 bg-[#FF6B1A] z-0 transition-all duration-300"
                            style={{
                              width: isDelivered ? '82%' : isOnTheWay ? '50%' : isPickedUpOrBeyond ? '18%' : '0%',
                            }}
                          />

                          {[
                            {
                              label: lang === 'bn' ? 'পিকআপ' : 'Picked Up',
                              done: isPickedUpOrBeyond,
                              icon: Check,
                              onStepClick:
                                focusOrder && focusOrder.assigned_rider_id === currentRider.id
                                  ? () => handleUpdateOrderStatus(focusOrder.id, 'out_for_delivery')
                                  : undefined,
                            },
                            {
                              label: lang === 'bn' ? 'পথে আছে' : 'On the Way',
                              done: isOnTheWay,
                              icon: Check,
                              onStepClick:
                                focusOrder && focusOrder.assigned_rider_id === currentRider.id
                                  ? () => handleUpdateOrderStatus(focusOrder.id, 'out_for_delivery')
                                  : undefined,
                            },
                            {
                              label: lang === 'bn' ? 'সম্পন্ন' : 'Delivered',
                              done: isDelivered,
                              icon: Star,
                              onStepClick:
                                focusOrder && focusOrder.assigned_rider_id === currentRider.id
                                  ? () => handleUpdateOrderStatus(focusOrder.id, 'delivered')
                                  : undefined,
                            },
                          ].map((step, idx) => {
                            const StepIcon = step.icon;
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={step.onStepClick}
                                disabled={!step.onStepClick}
                                className="relative z-10 flex flex-col items-center gap-1.5 cursor-pointer disabled:cursor-default"
                              >
                                <span
                                  className={`w-8 h-8 rounded-full flex items-center justify-center border-2 transition-colors ${
                                    step.done
                                      ? 'bg-[#FF6B1A] border-[#FF6B1A] text-white'
                                      : 'bg-white border-orange-300 text-[#FF6B1A]'
                                  }`}
                                >
                                  <StepIcon className="w-4 h-4" />
                                </span>
                                <span className="text-[11px] font-bold text-[#1E2026]">
                                  {step.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Primary Contact Customer / Navigate Action Buttons */}
                      {focusOrder ? (
                        <div className="space-y-2 pt-1">
                          <div className="p-3 rounded-2xl bg-[#F6F7FB] text-xs space-y-1">
                            <div className="flex items-center justify-between font-bold text-[#1E2026]">
                              <span>#{focusOrder.order_code} · {focusOrder.customer_name}</span>
                              <span className="font-mono text-[#FF6B1A]">
                                {formatPrice(focusOrder.total_amount)}
                              </span>
                            </div>
                            <p className="text-slate-500">{focusOrder.delivery_address}</p>
                          </div>

                          <div className="grid grid-cols-2 gap-2.5">
                            <a
                              href={`tel:${focusOrder.customer_phone}`}
                              className="min-h-[46px] rounded-2xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 shadow-xs"
                            >
                              <Phone className="w-4 h-4" />
                              <span>{lang === 'bn' ? 'কাস্টমারকে কল' : 'Contact Customer'}</span>
                            </a>
                            <a
                              href={getOsmDirectionsUrl(
                                riderLat,
                                riderLng,
                                focusGeo?.customerLat || riderLat,
                                focusGeo?.customerLng || riderLng
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[46px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 shadow-xs"
                            >
                              <Navigation className="w-4 h-4" />
                              <span>{lang === 'bn' ? 'ম্যাপ রুট' : 'Navigate'}</span>
                            </a>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={handleManualLocationSync}
                          disabled={isUpdatingLocation}
                          className="w-full min-h-[46px] rounded-2xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <RefreshCw className={`w-4 h-4 ${isUpdatingLocation ? 'animate-spin' : ''}`} />
                          <span>
                            {lang === 'bn'
                              ? 'আমার জিপিএস লোকেশন আপডেট করুন'
                              : 'Sync Live GPS Position'}
                          </span>
                        </button>
                      )}
                    </div>

                    {/* Additional Route Cards */}
                    {mapOrders.length > 1 && (
                      <div className="space-y-2">
                        {mapOrders.slice(1).map((o) => {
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
                              className="bg-white p-3.5 rounded-2xl border border-slate-100 flex items-center justify-between gap-3 text-xs shadow-2xs"
                            >
                              <div className="min-w-0">
                                <span className="font-mono font-extrabold text-[#FF6B1A]">
                                  #{o.order_code} · {o.customer_name}
                                </span>
                                <p className="text-slate-500 truncate mt-0.5">{o.delivery_address}</p>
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
                                className="px-3 py-2 rounded-xl bg-emerald-600 text-white font-bold shrink-0 flex items-center gap-1"
                              >
                                <Navigation className="w-3.5 h-3.5" />
                                <span>রুট</span>
                              </a>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* ===================================================================== */}
        {/* TAB 3: EARNINGS & WALLET REPORT (Screen 6)                            */}
        {/* ===================================================================== */}
        {activeTab === 'earnings-report' && (
          <RiderEarningsPage rider={currentRider} orders={orders} />
        )}

        {/* ===================================================================== */}
        {/* TAB 4: PROFILE & SETTINGS (Screen 7 Mockup + Full Editors)            */}
        {/* ===================================================================== */}
        {activeTab === 'profile' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Screen 7 Left/Primary Profile Summary & Clean Menu List */}
            <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-100 shadow-xs overflow-hidden">
              {/* Centered Avatar + Camera Upload Button */}
              <div className="p-6 flex flex-col items-center text-center border-b border-slate-100">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => riderPhotoInputRef.current?.click()}
                    disabled={profilePhotoUploading}
                    aria-label="প্রোফাইল ছবি পরিবর্তন করুন"
                    className="w-24 h-24 rounded-full overflow-hidden border-4 border-orange-100 bg-orange-50 shadow-md cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  >
                    <img
                      src={profileImageUrl || currentRider.image_url || riderScooterMascot}
                      alt={currentRider.name_bn || currentRider.name}
                      className="w-full h-full object-cover"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => riderPhotoInputRef.current?.click()}
                    className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-white border border-slate-200 shadow-sm flex items-center justify-center text-[#1E2026] hover:text-[#FF6B1A] cursor-pointer"
                    aria-label="Upload photo"
                  >
                    <Camera className="w-4 h-4" />
                  </button>
                </div>

                <div className="mt-3 flex items-center gap-1.5">
                  <h2 className="text-lg font-extrabold text-[#1E2026]">
                    {currentRider.name_bn || currentRider.name}
                  </h2>
                  {currentRider.is_verified && (
                    <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                  )}
                </div>
                <p className="text-xs font-mono text-slate-500 mt-0.5">{riderShortCode}</p>
              </div>

              {/* Clean Menu Rows matching Screen 7 */}
              <div className="divide-y divide-slate-100">
                {/* Go Online / Offline Switch Row */}
                <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-sm font-bold text-[#1E2026]">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center ${
                        isRiderOnline ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </span>
                    <span>{lang === 'bn' ? 'অনলাইন / অফলাইন' : 'Go Online / Offline'}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[11px] font-extrabold ${
                        isRiderOnline ? 'text-emerald-600' : 'text-slate-400'
                      }`}
                    >
                      {isRiderOnline ? 'Online' : 'Offline'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleStatusChange(isRiderOnline ? 'offline' : 'online')}
                      aria-label="Toggle Duty Status"
                      className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer ${
                        isRiderOnline ? 'bg-emerald-500' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                          isRiderOnline ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Personal Information */}
                <button
                  type="button"
                  onClick={() => setProfileSection('personal')}
                  className={`w-full min-h-[52px] px-5 py-3.5 flex items-center justify-between text-sm font-bold transition-colors cursor-pointer ${
                    profileSection === 'personal'
                      ? 'bg-orange-50/70 text-[#FF6B1A]'
                      : 'text-[#1E2026] hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <User className="w-4 h-4 text-slate-500" />
                    <span>{lang === 'bn' ? 'ব্যক্তিগত ও গাড়ির তথ্য' : 'Personal Information'}</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>

                {/* Change Password */}
                <button
                  type="button"
                  onClick={() => setProfileSection('password')}
                  className={`w-full min-h-[52px] px-5 py-3.5 flex items-center justify-between text-sm font-bold transition-colors cursor-pointer ${
                    profileSection === 'password'
                      ? 'bg-orange-50/70 text-[#FF6B1A]'
                      : 'text-[#1E2026] hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Lock className="w-4 h-4 text-slate-500" />
                    <span>{lang === 'bn' ? 'পাসওয়ার্ড পরিবর্তন' : 'Change Password'}</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>

                {/* My Earnings */}
                <button
                  type="button"
                  onClick={() => setActiveTab('earnings-report')}
                  className="w-full min-h-[52px] px-5 py-3.5 flex items-center justify-between text-sm font-bold text-[#1E2026] hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <Wallet className="w-4 h-4 text-slate-500" />
                    <span>{lang === 'bn' ? 'আমার আয় ও পেআউট' : 'My Earnings'}</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>

                {/* Support & Help */}
                <button
                  type="button"
                  onClick={() => setIsSupportModalOpen(true)}
                  className="w-full min-h-[52px] px-5 py-3.5 flex items-center justify-between text-sm font-bold text-[#1E2026] hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <HelpCircle className="w-4 h-4 text-slate-500" />
                    <span>{lang === 'bn' ? 'সাপোর্ট ও হেল্প' : 'Support & Help'}</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>

                {/* About PenguFood */}
                <button
                  type="button"
                  onClick={() => setIsAboutModalOpen(true)}
                  className="w-full min-h-[52px] px-5 py-3.5 flex items-center justify-between text-sm font-bold text-[#1E2026] hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <Info className="w-4 h-4 text-slate-500" />
                    <span>{lang === 'bn' ? 'পেঙ্গুফুড সম্পর্কে' : 'About PenguFood'}</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </button>

                {/* Logout */}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full min-h-[52px] px-5 py-3.5 flex items-center justify-between text-sm font-bold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <LogOut className="w-4 h-4" />
                    <span>{lang === 'bn' ? 'লগআউট' : 'Logout'}</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-rose-300" />
                </button>
              </div>
            </div>

            {/* Right Column (7/12): Personal Information & Security Editors (Visible on Desktop or Selected on Mobile) */}
            <div
              className={`lg:col-span-7 space-y-5 ${
                profileSection === 'menu' ? 'hidden lg:block' : 'block'
              }`}
            >
              {/* Personal & Vehicle Editor */}
              {(profileSection === 'personal' || profileSection === 'menu') && (
                <section className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-100 shadow-xs space-y-5">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#FF6B1A] flex items-center justify-center shrink-0">
                        <User className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm sm:text-base font-extrabold text-[#1E2026]">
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

                  {/* Photo Bar */}
                  <div className="p-3.5 rounded-2xl bg-[#F6F7FB] border border-slate-200/70 space-y-3">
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
                        <p className="text-xs font-extrabold text-[#1E2026]">প্রোফাইল ছবি</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => riderPhotoInputRef.current?.click()}
                          disabled={profilePhotoUploading}
                          className="min-h-[42px] px-3.5 rounded-xl bg-white border border-slate-200 hover:border-[#FF6B1A] text-[#1E2026] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Camera className="w-4 h-4 text-[#FF6B1A]" />
                          <span>{profilePhotoUploading ? 'আপলোড হচ্ছে...' : 'ছবি আপলোড'}</span>
                        </button>

                        {profileImageUrl && (
                          <button
                            type="button"
                            onClick={handleRemoveRiderPhoto}
                            className="min-h-[42px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                            <span>মুছুন</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowImageUrlInput((v) => !v)}
                      className="text-[11px] font-bold text-slate-500 hover:text-[#FF6B1A] cursor-pointer"
                    >
                      {showImageUrlInput ? 'ছবির লিংক বক্স লুকান' : 'অথবা ছবির সরাসরি URL দিন'}
                    </button>

                    {showImageUrlInput && (
                      <input
                        type="url"
                        value={profileImageUrl.startsWith('data:') ? '' : profileImageUrl}
                        onChange={(e) => setProfileImageUrl(e.target.value)}
                        placeholder="https://example.com/rider-photo.jpg"
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm focus:outline-hidden focus:border-[#FF6B1A]"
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
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-hidden focus:border-[#FF6B1A]"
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
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-hidden focus:border-[#FF6B1A]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          মোবাইল নম্বর (লগইন আইডি)
                        </label>
                        <input
                          type="text"
                          disabled
                          value={currentRider.phone}
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-100 text-slate-500 text-sm font-mono tabular-nums cursor-not-allowed"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          ডেলিভারি জোন / এলাকা
                        </label>
                        <input
                          type="text"
                          value={profileZone}
                          onChange={(e) => setProfileZone(e.target.value)}
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-hidden focus:border-[#FF6B1A]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          যানবাহনের ধরন
                        </label>
                        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100">
                          <button
                            type="button"
                            onClick={() => setProfileVehicleType('bike')}
                            className={`min-h-[40px] rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
                              profileVehicleType === 'bike'
                                ? 'bg-[#1E2026] text-white'
                                : 'text-slate-600'
                            }`}
                          >
                            <Bike className="w-4 h-4" />
                            <span>মোটরসাইকেল</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setProfileVehicleType('cycle')}
                            className={`min-h-[40px] rounded-lg text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
                              profileVehicleType === 'cycle'
                                ? 'bg-[#1E2026] text-white'
                                : 'text-slate-600'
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
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-hidden focus:border-[#FF6B1A]"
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
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono tabular-nums focus:outline-hidden focus:border-[#FF6B1A]"
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full min-h-[48px] py-3 rounded-2xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-sm font-extrabold transition-colors shadow-xs cursor-pointer"
                    >
                      প্রোফাইল তথ্য সেভ করুন
                    </button>
                  </form>
                </section>
              )}

              {/* Change Password Section */}
              {(profileSection === 'password' || profileSection === 'menu') && (
                <section className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-100 shadow-xs space-y-4">
                  <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                    <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#FF6B1A] flex items-center justify-center shrink-0">
                      <Shield className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold text-[#1E2026]">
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
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showCurrentPass ? 'text' : 'password'}
                        required
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="বর্তমান পাসওয়ার্ড"
                        className="w-full min-h-[44px] pl-10 pr-11 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:border-[#FF6B1A]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPass((v) => !v)}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showCurrentPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showNewPass ? 'text' : 'password'}
                        required
                        minLength={4}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="নতুন পাসওয়ার্ড (কমপক্ষে ৪ অক্ষর)"
                        className="w-full min-h-[44px] pl-10 pr-11 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:border-[#FF6B1A]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPass((v) => !v)}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>

                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showNewPass ? 'text' : 'password'}
                        required
                        minLength={4}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="পুনরায় নতুন পাসওয়ার্ড লিখুন"
                        className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:border-[#FF6B1A]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={passwordSaving}
                      className="w-full min-h-[46px] py-2.5 rounded-2xl bg-[#1E2026] hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold cursor-pointer"
                    >
                      {passwordSaving ? 'আপডেট হচ্ছে...' : 'পাসওয়ার্ড পরিবর্তন করুন'}
                    </button>
                  </form>
                </section>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Alerts Quick Modal from Mobile Bell Icon */}
      {isAlertsSheetOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-[#1E2026] flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#FF6B1A]" />
                <span>{lang === 'bn' ? 'অর্ডার নোটিফিকেশন' : 'Order Alerts'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsAlertsSheetOpen(false)}
                className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto">
              {[...assignedOrders, ...availablePoolOrders].map((ord) => (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => {
                    setActiveTab('orders');
                    setIsAlertsSheetOpen(false);
                  }}
                  className="w-full p-3 rounded-2xl bg-[#FFF4EC] border border-orange-100 flex items-center justify-between text-left cursor-pointer"
                >
                  <div>
                    <span className="text-xs font-mono font-extrabold text-[#FF6B1A]">
                      #{ord.order_code} · {ord.customer_name}
                    </span>
                    <p className="text-[11px] text-slate-600 mt-0.5">{ord.delivery_address}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#FF6B1A] shrink-0" />
                </button>
              ))}
              {assignedOrders.length === 0 && availablePoolOrders.length === 0 && (
                <p className="py-6 text-center text-xs text-slate-400">
                  এই মুহূর্তে কোনো নতুন অর্ডার অ্যালার্ট নেই।
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Support & Help Modal */}
      {isSupportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-extrabold text-[#1E2026]">
                {lang === 'bn' ? 'রাইডার সাপোর্ট ও হেল্প' : 'Rider Support & Help'}
              </h3>
              <button
                type="button"
                onClick={() => setIsSupportModalOpen(false)}
                className="p-2 rounded-full text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs sm:text-sm text-slate-600">
              <p>
                {lang === 'bn'
                  ? 'ডেলিভারি, অর্ডার বাতিল বা পেআউট সংক্রান্ত যেকোনো সহায়তার জন্য PenguFood সাপোর্ট টিমে সরাসরি যোগাযোগ করুন।'
                  : 'Contact PenguFood Fleet Support directly for delivery issues, cancellations, or payout inquiries.'}
              </p>
              <div className="p-3.5 rounded-2xl bg-[#F6F7FB] space-y-1.5 font-mono text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Hotline:</span>
                  <span className="font-bold text-[#1E2026]">
                    {siteSettings.hotline_number || siteSettings.contact_number}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">WhatsApp:</span>
                  <span className="font-bold text-emerald-600">
                    {siteSettings.whatsapp_number}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <a
                href={`tel:${siteSettings.hotline_number || siteSettings.contact_number}`}
                className="min-h-[44px] rounded-xl bg-[#1E2026] text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                <Phone className="w-4 h-4" />
                <span>{lang === 'bn' ? 'হটলাইনে কল' : 'Call Support'}</span>
              </a>
              <a
                href={`https://wa.me/88${(siteSettings.whatsapp_number || '01813097020').replace(/\D/g, '').slice(-11)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] rounded-xl bg-[#FF6B1A] text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* About PenguFood Modal */}
      {isAboutModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl text-center space-y-4">
            <img
              src={riderScooterMascot}
              alt="PenguFood Rider"
              className="w-28 h-28 object-contain mx-auto rounded-2xl bg-orange-50 p-1"
            />
            <div>
              <h3 className="text-xl font-black text-[#1E2026]">
                Pengu<span className="text-[#FF6B1A]">Food</span> Rider Portal
              </h3>
              <p className="text-xs font-bold text-[#FF6B1A] mt-0.5">Ride · Earn · Grow</p>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {lang === 'bn'
                ? 'পেঙ্গুফুড ডেলিভারি ফ্লিট অ্যাপ — রিয়েল-টাইম অর্ডার অ্যাক্সেপ্ট, লাইভ জিপিএস রুট ম্যাপ ও স্বচ্ছ আয় ব্যবস্থাপনার আধুনিক রাইডার প্ল্যাটফর্ম।'
                : 'PenguFood Rider Partner App — Real-time order dispatch, live GPS routing, and transparent earnings tracking.'}
            </p>
            <button
              type="button"
              onClick={() => setIsAboutModalOpen(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#FF6B1A] text-white text-xs font-extrabold cursor-pointer"
            >
              {lang === 'bn' ? 'ঠিক আছে' : 'Got it'}
            </button>
          </div>
        </div>
      )}

      {/* Mobile Fixed 4-Tab Bottom Navigation Bar matching Screens 3–7 */}
      <nav
        aria-label={lang === 'bn' ? 'রাইডার নেভিগেশন' : 'Rider Navigation'}
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_16px_rgba(0,0,0,0.05)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 h-16 max-w-md mx-auto">
          {[
            {
              id: 'home' as const,
              label: lang === 'bn' ? 'হোম' : 'Home',
              icon: Home,
              badge: null,
            },
            {
              id: 'orders' as const,
              label: lang === 'bn' ? 'অর্ডার' : 'Orders',
              icon: Package,
              badge:
                assignedOrders.length + availablePoolOrders.length > 0
                  ? assignedOrders.length + availablePoolOrders.length
                  : null,
            },
            {
              id: 'map' as const,
              label: lang === 'bn' ? 'লাইভ ম্যাপ' : 'Live Map',
              icon: MapPin,
              badge: null,
            },
            {
              id: 'profile' as const,
              label: lang === 'bn' ? 'প্রোফাইল' : 'Profile',
              icon: User,
              badge: null,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive =
              activeTab === tab.id ||
              (tab.id === 'profile' && activeTab === 'earnings-report');
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id === 'profile') setProfileSection('menu');
                  if (typeof window !== 'undefined') {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
                className={`min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-1 py-1 transition-colors cursor-pointer relative ${
                  isActive ? 'text-[#FF6B1A] font-extrabold' : 'text-slate-500 hover:text-[#1E2026]'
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
