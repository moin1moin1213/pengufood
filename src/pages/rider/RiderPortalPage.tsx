import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Banknote,
  Bell,
  Bike,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Crosshair,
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
  Star,
  Trash2,
  User,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import riderScooterMascot from '../../assets/images/rider_penguin_scooter_1794727520194.jpg';
import { safeResponseJson } from '../../utils/safeFetch';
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
  const [mapRecenterTrigger, setMapRecenterTrigger] = useState(0);
  const [isMapSheetCollapsed, setIsMapSheetCollapsed] = useState(false);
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
    Store.fetchOrders().then(refresh).catch(() => {});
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

  const isAutoTrackingEnabled = Boolean(
    currentRider &&
      (currentRider.status === 'online' || currentRider.status === 'busy' || isDelivering)
  );

  const {
    coords: bgGpsCoords,
  } = useRiderGeolocation({
    riderId: currentRider?.id,
    isDelivering: isAutoTrackingEnabled,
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
                status: isDelivering ? 'busy' : prev.status === 'offline' ? 'online' : prev.status,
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
      const { data } = await safeResponseJson(res);

      if (res.status === 401 && !localFound) {
        setLoginError(data?.message || 'ভুল পাসওয়ার্ড!');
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
      const { data } = await safeResponseJson(res);
      if (!res.ok || !data?.success) {
        setResetError(data?.message || 'ওটিপি পাঠানো সম্ভব হয়নি।');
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
      const { data } = await safeResponseJson(res);
      if (!res.ok || !data?.success) {
        setResetError(data?.message || 'ভুল ওটিপি কোড!');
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
      const { data } = await safeResponseJson(res);
      if (!res.ok || !data?.success) {
        setResetError(data?.message || 'পাসওয়ার্ড রিসেট করা যায়নি।');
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
      <div className="min-h-screen bg-[#FFF7F2] flex flex-col items-center justify-center sm:p-6">
        <div className="w-full max-w-md bg-white sm:rounded-[36px] sm:shadow-[0_20px_50px_-15px_rgba(255,107,26,0.18)] sm:border border-orange-100 overflow-hidden min-h-screen sm:min-h-0 flex flex-col relative">
          {/* Top Cityscape & Scooter Hero Banner matching Screen 2 */}
          <div className="relative bg-gradient-to-b from-[#FFE3CF] via-[#FFF0E4] to-white pt-5 pb-9 px-5 flex flex-col items-center">
            <div className="w-full flex items-center justify-between mb-1">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="w-9 h-9 rounded-full bg-white/80 hover:bg-white flex items-center justify-center text-[#1E2026] shadow-2xs cursor-pointer"
                aria-label="Back to Home"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
                className="w-9 h-9 rounded-full bg-white/80 hover:bg-white flex items-center justify-center text-[#FF6B1A] shadow-2xs cursor-pointer"
                title={lang === 'bn' ? 'Switch to English' : 'বাংলায় দেখুন'}
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>

            <div className="w-44 h-44 sm:w-48 sm:h-48 flex items-center justify-center">
              <img
                src={riderScooterMascot}
                alt="PenguFood Rider Scooter"
                className="w-full h-full object-contain rounded-3xl drop-shadow-md"
              />
            </div>

            {/* Curved White Sheet Transition */}
            <svg
              viewBox="0 0 400 40"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="absolute bottom-0 inset-x-0 w-full h-8 pointer-events-none"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <path d="M0 36C110 2 290 2 400 36V40H0V36Z" fill="#FFFFFF" />
            </svg>
          </div>

          {/* White Auth Card Body */}
          <div className="flex-1 bg-white px-6 pb-12 pt-1 flex flex-col justify-between space-y-5 relative z-10">
            {authView === 'forgot' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-[#1E2026]">
                    <KeyRound className="w-4 h-4 text-[#FF6B1A]" />
                    <span>Reset Password (OTP)</span>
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
                    ← Back to Login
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
                        Registered Phone Number *
                      </label>
                      <input
                        type="tel"
                        required
                        value={resetPhone}
                        onChange={(e) => setResetPhone(e.target.value)}
                        placeholder="01711000000"
                        className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:border-[#FF6B1A]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={resetLoading}
                      className="w-full min-h-[48px] py-3 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-sm font-extrabold cursor-pointer shadow-sm"
                    >
                      {resetLoading ? 'Sending OTP...' : 'Send OTP Code'}
                    </button>
                  </form>
                )}

                {resetStep === 'otp' && (
                  <form onSubmit={handleVerifyResetOtp} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Enter 6-Digit OTP *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        value={resetOtp}
                        onChange={(e) => setResetOtp(e.target.value)}
                        placeholder="123456"
                        className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl border border-slate-200 text-center tracking-widest text-base font-mono font-bold focus:outline-hidden focus:border-[#FF6B1A]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={resetLoading}
                      className="w-full min-h-[48px] py-3 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-sm font-extrabold cursor-pointer shadow-sm"
                    >
                      {resetLoading ? 'Verifying...' : 'Verify OTP'}
                    </button>
                  </form>
                )}

                {resetStep === 'new_password' && (
                  <form onSubmit={handleCompleteResetPassword} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        New Password *
                      </label>
                      <input
                        type="password"
                        required
                        minLength={4}
                        value={resetNewPassword}
                        onChange={(e) => setResetNewPassword(e.target.value)}
                        placeholder="At least 4 characters"
                        className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:border-[#FF6B1A]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={resetLoading}
                      className="w-full min-h-[48px] py-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold cursor-pointer shadow-sm"
                    >
                      {resetLoading ? 'Saving...' : 'Save New Password'}
                    </button>
                  </form>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="text-center">
                  <h2 className="text-2xl font-extrabold text-[#1E2026]">
                    {authView === 'login' ? 'Welcome Back!' : 'Register as Rider'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 font-medium">
                    {authView === 'login'
                      ? 'Login to continue as Rider'
                      : 'Create your PenguFood Rider account'}
                  </p>
                </div>

                {/* Segmented Login / Register Pills matching Screen 2 */}
                <div className="grid grid-cols-2 p-1 rounded-full bg-[#F3F4F8] border border-slate-200/70">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthView('login');
                      setRegError('');
                    }}
                    className={`min-h-[42px] rounded-full text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                      authView === 'login'
                        ? 'bg-[#FF6B1A] text-white shadow-sm'
                        : 'text-[#1E2026] hover:text-[#FF6B1A]'
                    }`}
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthView('register');
                      setLoginError('');
                    }}
                    className={`min-h-[42px] rounded-full text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                      authView === 'register'
                        ? 'bg-[#FF6B1A] text-white shadow-sm'
                        : 'text-[#1E2026] hover:text-[#FF6B1A]'
                    }`}
                  >
                    Register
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
                          placeholder="Phone Number"
                          className="w-full min-h-[48px] pl-11 pr-4 py-2.5 rounded-2xl border border-slate-200 bg-slate-50/60 text-sm font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                        />
                      </div>

                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                        <input
                          type={showLoginPassword ? 'text' : 'password'}
                          required
                          value={passwordInput}
                          onChange={(e) => setPasswordInput(e.target.value)}
                          placeholder="Password"
                          className="w-full min-h-[48px] pl-11 pr-11 py-2.5 rounded-2xl border border-slate-200 bg-slate-50/60 text-sm font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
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
                          className="text-xs font-extrabold text-[#FF6B1A] hover:underline cursor-pointer"
                        >
                          Forgot Password?
                        </button>
                      </div>

                      <button
                        type="submit"
                        disabled={isLoggingIn}
                        className="w-full min-h-[48px] py-3 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-60 text-white text-sm font-extrabold transition-all shadow-md cursor-pointer"
                      >
                        {isLoggingIn ? 'Signing in...' : 'Login'}
                      </button>
                    </form>

                    <div className="flex items-center gap-3 py-0.5">
                      <div className="flex-1 h-px bg-slate-200" />
                      <span className="text-xs font-semibold text-slate-400">or</span>
                      <div className="flex-1 h-px bg-slate-200" />
                    </div>

                    <button
                      type="button"
                      onClick={() => setAuthView('register')}
                      className="w-full min-h-[48px] py-2.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-[#1E2026] text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-colors shadow-2xs cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4 text-[#1E2026]" />
                      <span>Register as Rider</span>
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
                          placeholder="Full Name (বাংলায়/English) *"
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
                          placeholder="Phone Number (017...) *"
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-xs sm:text-sm font-mono focus:outline-hidden focus:border-[#FF6B1A]"
                        />
                        <input
                          type="password"
                          required
                          minLength={4}
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Password (4+ chars) *"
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
                          placeholder="Delivery Zone / Area"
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
                          <span>Motorcycle</span>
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
                          <span>Bicycle</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={regVehicleNumber}
                          onChange={(e) => setRegVehicleNumber(e.target.value)}
                          placeholder="Vehicle No. (Optional)"
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-xs focus:outline-hidden focus:border-[#FF6B1A]"
                        />
                        <input
                          type="text"
                          value={regNid}
                          onChange={(e) => setRegNid(e.target.value)}
                          placeholder="NID Number (Optional)"
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-200 text-xs font-mono focus:outline-hidden focus:border-[#FF6B1A]"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={isRegistering}
                        className="w-full min-h-[48px] py-3 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-60 text-white text-sm font-extrabold transition-all shadow-md cursor-pointer"
                      >
                        {isRegistering ? 'Creating Account...' : 'Register as Rider'}
                      </button>
                    </form>
                  </>
                )}
              </div>
            )}

            <p className="text-center text-xs font-black italic text-[#1E2026] pt-1">
              Ride · Earn · Grow
            </p>
          </div>

          {/* Bottom Curved Orange Wave matching Screen 2 */}
          <svg
            viewBox="0 0 400 44"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="pointer-events-none absolute bottom-0 inset-x-0 w-full h-9 z-20"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d="M0 14C120 44 260 44 400 8V44H0V14Z" fill="#FF6B1A" />
          </svg>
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
  const riderShortCode = `Rider #${currentRider.id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase() || 'PF12345'}`;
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
      ? 'Available Orders'
      : activeTab === 'map'
      ? 'Live Delivery'
      : activeTab === 'earnings-report'
      ? 'Earnings Report'
      : 'My Profile';

  return (
    <div className="min-h-screen bg-[#F6F7FB] pb-24">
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

      {/* Centered Mobile-First App Frame (Matches Screens 3, 4, 5, 6, 7 on all viewports) */}
      <div className="max-w-lg mx-auto min-h-screen bg-[#F6F7FB] sm:shadow-[0_12px_40px_rgba(15,23,42,0.08)] sm:border-x border-slate-200/70 flex flex-col">
        {/* Top Header Bar: Screen 3 Curved Home Header OR Sub-Tab Orange App Bar */}
        {activeTab === 'home' ? (
          <header className="sticky top-0 z-30 bg-[#FF6B1A] text-white px-4 py-3 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              {/* Left: Drawer Menu + Compact Rider Identity & Online Status */}
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setIsDrawerOpen(true)}
                  className="min-w-[40px] min-h-[40px] -ml-1 rounded-xl hover:bg-white/15 flex items-center justify-center text-white cursor-pointer shrink-0"
                  aria-label="Open menu"
                >
                  <Menu className="w-6 h-6" />
                </button>

                <div className="w-10 h-10 rounded-xl bg-white/95 p-0.5 shadow-xs overflow-hidden shrink-0">
                  <img
                    src={currentRider.image_url || riderScooterMascot}
                    alt={currentRider.name || currentRider.name_bn}
                    className="w-full h-full object-cover rounded-[10px]"
                  />
                </div>

                <div className="min-w-0">
                  <h1 className="text-sm sm:text-base font-extrabold text-white truncate">
                    {currentRider.name || currentRider.name_bn}
                  </h1>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-orange-50">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        isRiderOnline ? 'bg-emerald-300' : 'bg-white/50'
                      }`}
                    />
                    <span>{isRiderOnline ? 'Online' : 'Offline'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{currentRider.zone || 'Mathbaria'}</span>
                  </div>
                </div>
              </div>

              {/* Right: Quick Duty Switch + Notification Bell */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleStatusChange(isRiderOnline ? 'offline' : 'online')}
                  aria-label="Toggle Online Status"
                  className={`px-3 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs ${
                    isRiderOnline
                      ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                      : 'bg-white/20 text-white hover:bg-white/30'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>{isRiderOnline ? 'Online' : 'Go Online'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsAlertsSheetOpen(true)}
                  className="min-w-[40px] min-h-[40px] rounded-xl hover:bg-white/15 flex items-center justify-center text-white relative cursor-pointer"
                  aria-label="Notifications"
                >
                  <Bell className="w-5 h-5 fill-white" />
                  {availablePoolOrders.length + assignedOrders.length > 0 && (
                    <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#1E2026] text-white text-[9px] font-bold flex items-center justify-center border border-white">
                      {availablePoolOrders.length + assignedOrders.length}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </header>
        ) : activeTab === 'map' ? null : (
          <header className="sticky top-0 z-30 bg-[#FF6B1A] text-white px-3 h-14 flex items-center justify-between shadow-sm">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (activeTab === 'profile' && profileSection !== 'menu') {
                    setProfileSection('menu');
                  } else {
                    setActiveTab('home');
                  }
                }}
                className="min-w-[40px] min-h-[44px] flex items-center justify-center text-white cursor-pointer"
                aria-label="Back"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              {activeTab === 'orders' && <Package className="w-5 h-5 text-white shrink-0" />}
            </div>

            <h1 className="text-base font-extrabold truncate">{subTabTitle}</h1>

            <div className="min-w-[44px] flex items-center justify-end">
              {activeTab === 'orders' ? (
                <button
                  type="button"
                  onClick={() => {
                    Store.syncNow();
                    showToast('Orders refreshed!');
                  }}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-white cursor-pointer"
                  aria-label="Refresh"
                >
                  <RefreshCw className="w-4 h-4" />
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
                <span className="w-10" />
              )}
            </div>
          </header>
        )}

        {/* Toast Feedback Banner */}
        {actionToast && (
          <div className="bg-emerald-600 text-white text-xs font-bold px-4 py-2.5 text-center shadow-sm flex items-center justify-center gap-2 relative z-30">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionToast}</span>
          </div>
        )}

        {/* Main Tab Content */}
        <main className="flex-1 px-4 pt-3 pb-6">
          {/* ===================================================================== */}
          {/* TAB 0: RIDER HOME DASHBOARD                                           */}
          {/* ===================================================================== */}
          {activeTab === 'home' && (
            <div className="space-y-4">
              {/* Top Horizontal Rider Summary & Duty Banner (Like Partner Home) */}
              <div className="bg-white rounded-3xl p-4 border border-slate-100 shadow-[0_6px_20px_-6px_rgba(15,23,42,0.07)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <img
                    src={riderScooterMascot}
                    alt="PenguFood Rider"
                    className="w-16 h-16 rounded-2xl object-cover border border-orange-100 bg-orange-50 shrink-0"
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-extrabold text-[#1E2026] truncate">
                        {currentRider.name || currentRider.name_bn}
                      </h2>
                    </div>
                    <p className="text-xs text-slate-600 flex items-center gap-1.5 font-mono font-bold">
                      <Star className="w-3.5 h-3.5 text-[#FF6B1A] fill-[#FF6B1A] shrink-0" />
                      <span>
                        {(currentRider.rating || 4.8).toFixed(1)} (
                        {Math.max(completedOrders.length, currentRider.total_deliveries || 245)}{' '}
                        trips)
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{riderShortCode}</span>
                    </p>
                    <p className="text-[11px] font-bold text-emerald-700">
                      {isRiderOnline
                        ? 'Ready for nearby delivery requests'
                        : 'You are currently offline'}
                    </p>
                  </div>
                </div>

                {/* Duty Switch */}
                <button
                  type="button"
                  onClick={() => handleStatusChange(isRiderOnline ? 'offline' : 'online')}
                  aria-label="Toggle Duty Status"
                  className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
                    isRiderOnline ? 'bg-emerald-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      isRiderOnline ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* New Order Available! / Active Order Alert Card */}
              {!dismissedPoolBanner && (
                <div className="bg-[#FFF3E8] border border-orange-200/70 rounded-3xl p-4 shadow-2xs flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-[#FFE0C8] text-[#FF6B1A] flex items-center justify-center shrink-0">
                      <Bell className="w-5 h-5 fill-[#FF6B1A]" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-[#1E2026] truncate">
                        {latestAlertOrder
                          ? assignedOrders.length > 0
                            ? 'Active Delivery in Progress!'
                            : 'New Order Available!'
                          : 'New Order Available!'}
                      </h3>
                      <p className="text-xs text-slate-600 font-mono truncate mt-0.5">
                        {latestAlertOrder
                          ? `#${latestAlertOrder.order_code} · ${latestAlertGeo?.restaurantToCustomerKm ?? 2.5} km · ${formatPrice(computeOrderEarning(latestAlertOrder))}`
                          : `${availablePoolOrders.length} orders waiting in your zone`}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setActiveTab(assignedOrders.length > 0 ? 'map' : 'orders')
                    }
                    className="px-3.5 py-2 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold flex items-center gap-1 shrink-0 cursor-pointer shadow-xs"
                  >
                    <span>{assignedOrders.length > 0 ? 'Track' : 'View'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Overview Section (2x2 Dashboard KPI Grid like Partner Home) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-base font-extrabold text-[#1E2026]">Overview</h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('earnings-report')}
                    className="text-xs font-extrabold text-[#FF6B1A] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <span>Full Report</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {/* Card 1: Today's Earnings */}
                  <button
                    type="button"
                    onClick={() => setActiveTab('earnings-report')}
                    className="bg-white p-4 rounded-3xl border border-slate-100 shadow-[0_6px_20px_-6px_rgba(15,23,42,0.07)] text-left hover:border-orange-200 transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="w-9 h-9 rounded-2xl bg-[#FFF3EC] text-[#FF6B1A] flex items-center justify-center">
                      <Banknote className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-500 block">
                      Today&apos;s Earning
                    </span>
                    <span className="text-2xl font-black text-[#1E2026] font-mono tabular-nums block">
                      {formatPrice(todayEarnings)}
                    </span>
                    <span className="text-[11px] font-bold text-emerald-600 block">
                      ↑ +15% today
                    </span>
                  </button>

                  {/* Card 2: Wallet Balance */}
                  <button
                    type="button"
                    onClick={() => setActiveTab('earnings-report')}
                    className="bg-white p-4 rounded-3xl border border-slate-100 shadow-[0_6px_20px_-6px_rgba(15,23,42,0.07)] text-left hover:border-orange-200 transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="w-9 h-9 rounded-2xl bg-[#FFF3EC] text-[#FF6B1A] flex items-center justify-center">
                      <Wallet className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-500 block">
                      Wallet Balance
                    </span>
                    <span className="text-2xl font-black text-[#1E2026] font-mono tabular-nums block">
                      {formatPrice(walletBalance)}
                    </span>
                    <span className="text-[11px] font-bold text-[#FF6B1A] block">
                      Tap to Withdraw →
                    </span>
                  </button>

                  {/* Card 3: Today's Orders / Active Pool */}
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="bg-white p-4 rounded-3xl border border-slate-100 shadow-[0_6px_20px_-6px_rgba(15,23,42,0.07)] text-left hover:border-orange-200 transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="w-9 h-9 rounded-2xl bg-[#FFF3EC] text-[#FF6B1A] flex items-center justify-center">
                      <Bike className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-500 block">
                      Completed Trips
                    </span>
                    <span className="text-2xl font-black text-[#1E2026] font-mono tabular-nums block">
                      {completedOrders.length}
                    </span>
                    <span className="text-[11px] font-bold text-emerald-600 block">
                      {assignedOrders.length} active · {availablePoolOrders.length} pool
                    </span>
                  </button>

                  {/* Card 4: Distance & Live Map */}
                  <button
                    type="button"
                    onClick={() => setActiveTab('map')}
                    className="bg-white p-4 rounded-3xl border border-slate-100 shadow-[0_6px_20px_-6px_rgba(15,23,42,0.07)] text-left hover:border-orange-200 transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="w-9 h-9 rounded-2xl bg-[#FFF3EC] text-[#FF6B1A] flex items-center justify-center">
                      <Navigation className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-semibold text-slate-500 block">
                      Today&apos;s Distance
                    </span>
                    <span className="text-2xl font-black text-[#1E2026] font-mono tabular-nums block">
                      {(currentRider.today_distance_km || 0).toFixed(1)} km
                    </span>
                    <span className="text-[11px] font-bold text-[#FF6B1A] block">
                      Open Live Map →
                    </span>
                  </button>
                </div>
              </div>

              {/* Live Nearby Orders Feed directly on Home Dashboard */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-base font-extrabold text-[#1E2026]">
                    {assignedOrders.length > 0
                      ? `Active Delivery (${assignedOrders.length})`
                      : `Nearby Orders (${availablePoolOrders.length})`}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="text-xs font-extrabold text-[#FF6B1A] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <span>See all</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {(assignedOrders.length > 0
                  ? assignedOrders.slice(0, 2)
                  : availablePoolOrders.slice(0, 2)
                ).map((order) => {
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
                    rest?.name ||
                    rest?.name_bn ||
                    'Restaurant';
                  const restAddress = rest?.address || rest?.address_bn || 'Mathbaria Bazar';
                  const foodThumb = order.items?.[0]?.image_url || rest?.image_url || '';
                  const geo = resolveOrderGeoSummary(order, rest, {
                    latitude: riderLat,
                    longitude: riderLng,
                  });
                  const riderEarning = computeOrderEarning(order);
                  const isAssignedToMe = order.assigned_rider_id === currentRider.id;

                  return (
                    <div
                      key={order.id}
                      className="bg-white rounded-3xl border border-slate-100 p-4 shadow-[0_6px_20px_-6px_rgba(15,23,42,0.07)] space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF6B1A] text-white text-xs font-extrabold font-mono tabular-nums">
                          <span>#{order.order_code}</span>
                          <span>·</span>
                          <span>{geo.restaurantToCustomerKm} km</span>
                        </span>
                        <span className="text-lg font-black text-[#1E2026] font-mono tabular-nums">
                          {formatPrice(riderEarning)}
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="w-16 h-16 rounded-2xl bg-orange-50 border border-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                          {foodThumb ? (
                            <img
                              src={foodThumb}
                              alt={restName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Package className="w-6 h-6 text-[#FF6B1A]" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <h4 className="text-sm font-extrabold text-[#1E2026] truncate">
                            {restName}
                          </h4>
                          <p className="text-xs text-slate-600 flex items-center gap-1.5 truncate">
                            <MapPin className="w-3.5 h-3.5 text-[#FF6B1A] shrink-0" />
                            <span className="truncate">{restAddress}</span>
                          </p>
                          <p className="text-xs font-bold text-[#1E2026] flex items-center gap-1.5 truncate">
                            <ArrowRight className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span className="truncate">
                              {order.delivery_area || order.delivery_address}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-1">
                        {isAssignedToMe ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setActiveTab('map')}
                              className="min-h-[40px] px-4 py-2 rounded-full bg-orange-50 text-[#FF6B1A] text-xs font-extrabold cursor-pointer"
                            >
                              Live Map
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateOrderStatus(
                                  order.id,
                                  order.status === 'out_for_delivery'
                                    ? 'delivered'
                                    : 'out_for_delivery'
                                )
                              }
                              className="min-h-[40px] px-5 py-2 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold cursor-pointer"
                            >
                              {order.status === 'out_for_delivery'
                                ? 'Mark Delivered'
                                : 'Picked Up'}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={acceptingOrderId === order.id}
                            onClick={() => handleAcceptOpenOrder(order.id)}
                            className="w-full min-h-[42px] py-2.5 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-60 text-white text-xs font-extrabold shadow-xs transition-colors cursor-pointer"
                          >
                            {acceptingOrderId === order.id ? 'Accepting...' : 'Accept Order'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                {assignedOrders.length === 0 && availablePoolOrders.length === 0 && (
                  <div className="bg-white rounded-3xl border border-slate-100 p-6 text-center space-y-1.5">
                    <Package className="w-8 h-8 text-[#FF6B1A] mx-auto" />
                    <p className="text-sm font-extrabold text-[#1E2026]">
                      No Pending Orders Nearby
                    </p>
                    <p className="text-xs text-slate-500">
                      Stay online—new delivery requests in {currentRider.zone || 'your zone'} will
                      pop up here automatically.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ===================================================================== */}
          {/* TAB 1: AVAILABLE ORDERS & ASSIGNED DELIVERIES (Screen 4 Mockup)       */}
          {/* ===================================================================== */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              {/* Available Orders List matching Screen 4 */}
              {availablePoolOrders.length > 0 ? (
                <div className="space-y-3.5">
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
                      rest?.name ||
                      rest?.name_bn ||
                      'Restaurant';
                    const restAddress = rest?.address || rest?.address_bn || 'Mathbaria Bazar';
                    const foodThumb = order.items?.[0]?.image_url || rest?.image_url || '';
                    const geo = resolveOrderGeoSummary(order, rest, {
                      latitude: riderLat,
                      longitude: riderLng,
                    });
                    const ageMin = Math.max(
                      5,
                      Math.min(
                        45,
                        Math.floor((Date.now() - new Date(order.created_at).getTime()) / 60000) || 5
                      )
                    );
                    const riderEarning = computeOrderEarning(order);

                    return (
                      <div
                        key={order.id}
                        className="bg-white rounded-3xl border border-slate-100 p-4 shadow-[0_6px_20px_-6px_rgba(15,23,42,0.07)] space-y-3"
                      >
                        {/* Top Row: Solid Orange KM Pill + Right Clock ETA */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF6B1A] text-white text-xs font-extrabold font-mono tabular-nums">
                            <span className="w-1.5 h-1.5 rounded-full bg-white" />
                            <span>{geo.restaurantToCustomerKm} km</span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#1E2026] font-mono tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-slate-500" />
                            <span>{ageMin} min</span>
                          </span>
                        </div>

                        {/* Middle Row: Square Food Photo + Restaurant & Locations */}
                        <div className="flex items-center gap-3.5">
                          <div className="w-20 h-20 rounded-2xl bg-orange-50 border border-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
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
                            <h3 className="text-base font-extrabold text-[#1E2026] truncate">
                              {restName}
                            </h3>
                            <p className="text-xs text-slate-600 flex items-center gap-1.5 truncate">
                              <MapPin className="w-3.5 h-3.5 text-[#FF6B1A] shrink-0" />
                              <span className="truncate">{restAddress}</span>
                            </p>
                            <p className="text-xs font-bold text-[#1E2026] flex items-center gap-1.5 truncate">
                              <ArrowRight className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span className="truncate">
                                {order.delivery_area || order.delivery_address}
                              </span>
                            </p>
                          </div>
                        </div>

                        {/* Bottom Row: Bold Price on Left + Solid Orange Accept Order Pill on Right */}
                        <div className="flex items-center justify-between gap-3 pt-1">
                          <span className="text-2xl font-black text-[#1E2026] font-mono tabular-nums">
                            {formatPrice(riderEarning)}
                          </span>

                          <button
                            type="button"
                            disabled={acceptingOrderId === order.id}
                            onClick={() => handleAcceptOpenOrder(order.id)}
                            className="min-h-[44px] px-6 py-2.5 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold shadow-sm transition-colors cursor-pointer"
                          >
                            {acceptingOrderId === order.id ? 'Accepting...' : 'Accept Order'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : assignedOrders.length === 0 ? (
                <div className="bg-white rounded-3xl border border-slate-100 p-8 text-center space-y-2 shadow-2xs">
                  <Package className="w-10 h-10 text-[#FF6B1A] mx-auto" />
                  <h3 className="text-sm font-extrabold text-[#1E2026]">
                    No Available Orders Right Now
                  </h3>
                  <p className="text-xs text-slate-500">
                    New customer orders in your delivery zone will appear here automatically.
                  </p>
                </div>
              ) : null}

              {/* Active Assigned Deliveries (Clean Cards matching Screen 4 aesthetic) */}
              {assignedOrders.length > 0 && (
                <div className="space-y-3 pt-2">
                  <h2 className="text-sm font-extrabold text-[#1E2026] px-1">
                    Active Assigned Deliveries ({assignedOrders.length})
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
                      rest?.name ||
                      rest?.name_bn ||
                      'Restaurant';
                    const restAddress = rest?.address || rest?.address_bn || 'Mathbaria Bazar';
                    const foodThumb = order.items?.[0]?.image_url || rest?.image_url || '';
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
                    const riderEarning = computeOrderEarning(order);

                    return (
                      <div
                        key={order.id}
                        className="bg-white rounded-3xl border-2 border-orange-200 p-4 shadow-sm space-y-3.5"
                      >
                        {/* Top Row: Order Code + Distance + Odometer KM */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FF6B1A] text-white text-xs font-extrabold font-mono">
                              #{order.order_code} · {geo.restaurantToCustomerKm} km
                            </span>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-extrabold font-mono">
                              <Gauge className="w-3 h-3" />
                              {(order.rider_traveled_km || 0).toFixed(2)} km
                            </span>
                          </div>
                          <span className="text-xs font-extrabold text-[#FF6B1A] uppercase">
                            {order.status === 'out_for_delivery' ? 'On the Way' : 'Pickup'}
                          </span>
                        </div>

                        {/* Middle Row: Food Photo + Pickup & Customer Dropoff */}
                        <div className="flex items-center gap-3.5">
                          <div className="w-20 h-20 rounded-2xl bg-orange-50 border border-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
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
                            <h3 className="text-base font-extrabold text-[#1E2026] truncate">
                              {restName}
                            </h3>
                            <p className="text-xs text-slate-600 flex items-center gap-1.5 truncate">
                              <MapPin className="w-3.5 h-3.5 text-[#FF6B1A] shrink-0" />
                              <span className="truncate">{restAddress}</span>
                            </p>
                            <p className="text-xs font-bold text-[#1E2026] flex items-center gap-1.5 truncate">
                              <ArrowRight className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span className="truncate">
                                {order.customer_name} · {order.delivery_address}
                              </span>
                            </p>
                          </div>
                        </div>

                        {/* Quick Call / WhatsApp / Live Map Route Strip */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-xs">
                          <div className="flex items-center gap-1.5">
                            <a
                              href={`tel:${order.customer_phone}`}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-600 text-white font-bold"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              <span>Call</span>
                            </a>
                            <a
                              href={`https://wa.me/88${order.customer_phone.replace(/\D/g, '').slice(-11)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 font-bold"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </a>
                            <a
                              href={osmRouteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-orange-50 text-[#FF6B1A] font-bold"
                            >
                              <Navigation className="w-3.5 h-3.5" />
                              <span>Route</span>
                            </a>
                          </div>

                          {custCoordStr && (
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(custCoordStr);
                                setCopiedOrderCoordId(order.id);
                                setTimeout(() => setCopiedOrderCoordId(null), 2000);
                              }}
                              className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-mono font-bold flex items-center gap-1 cursor-pointer"
                            >
                              {copiedOrderCoordId === order.id ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>GPS</span>
                            </button>
                          )}
                        </div>

                        {/* Bottom Row: Fee + COD + Status Action Buttons */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div>
                            <span className="text-xl font-black text-[#1E2026] font-mono tabular-nums">
                              {formatPrice(riderEarning)}
                            </span>
                            <span className="text-[11px] text-slate-500 font-mono block">
                              COD: {formatPrice(order.total_amount)}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {order.status !== 'out_for_delivery' && (
                              <button
                                type="button"
                                onClick={() => handleUpdateOrderStatus(order.id, 'out_for_delivery')}
                                className="min-h-[42px] px-4 py-2 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold shadow-xs cursor-pointer"
                              >
                                Picked Up
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleUpdateOrderStatus(order.id, 'delivered')}
                              className="min-h-[42px] px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-xs cursor-pointer"
                            >
                              Delivered
                            </button>
                            {confirmNotReceivedOrderId === order.id ? (
                              <button
                                type="button"
                                onClick={() => handleMarkNotReceived(order.id)}
                                className="min-h-[42px] px-3.5 py-2 rounded-full bg-rose-600 text-white text-xs font-extrabold cursor-pointer"
                              >
                                Confirm Not Received
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmNotReceivedOrderId(order.id)}
                                className="min-h-[42px] px-3 py-2 rounded-full bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                              >
                                Not Received
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ===================================================================== */}
          {/* TAB 2: UBER / PATHAO FULL-SCREEN LIVE DELIVERY MAP (Screen 5)         */}
          {/* ===================================================================== */}
          {activeTab === 'map' && (
            <div className="fixed inset-x-0 top-0 bottom-16 z-20 flex flex-col bg-slate-100">
              {(() => {
                const allMapMarkers: MapMarkerItem[] = [
                  {
                    id: 'rider-self',
                    lat: riderLat,
                    lng: riderLng,
                    type: 'rider',
                    label: `${currentRider.name || currentRider.name_bn} (Rider)`,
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
                    label: o.restaurant_name || rest?.name || rest?.name_bn || 'Restaurant',
                    subLabel: `Order #${o.order_code} Pickup`,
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
                    color: '#2563EB',
                    dashed: false,
                    label: `${geo.restaurantToCustomerKm} KM`,
                  });
                });

                const etaMinutes = focusGeo
                  ? Math.max(
                      4,
                      Math.round(
                        (focusGeo.riderToCustomerKm ?? focusGeo.restaurantToCustomerKm) * 3.5
                      )
                    )
                  : 6;

                const isPickedUpOrBeyond = Boolean(
                  !focusOrder ||
                    ['preparing', 'ready', 'out_for_delivery', 'delivered'].includes(
                      focusOrder.status
                    )
                );
                const isOnTheWay = Boolean(
                  !focusOrder || ['out_for_delivery', 'delivered'].includes(focusOrder.status)
                );
                const isDelivered = Boolean(focusOrder && focusOrder.status === 'delivered');

                const osmDirectionsUrl = focusGeo
                  ? getOsmDirectionsUrl(
                      riderLat,
                      riderLng,
                      focusGeo.customerLat,
                      focusGeo.customerLng
                    )
                  : undefined;

                return (
                  <div className="relative w-full h-full flex-1 overflow-hidden">
                    {/* 100% Full-Screen Edge-to-Edge Map Canvas (Uber / Pathao Style) */}
                    <MapContainer
                      center={{ lat: riderLat, lng: riderLng }}
                      zoom={15}
                      markers={allMapMarkers}
                      polylines={allMapPolylines}
                      fullScreen={true}
                      heightClassName="w-full h-full"
                      autoFitBounds={mapOrders.length > 0}
                      showLocateButton={false}
                      showTrafficToggle={false}
                      hideRouteSummaryBadge={true}
                      recenterTrigger={mapRecenterTrigger}
                    />

                    {/* Floating Top Overlay Bar (Back Button + ETA Pill + Live Auto-Sync Badge) */}
                    <div className="pointer-events-none absolute top-0 inset-x-0 z-[410] p-3">
                      <div className="max-w-lg mx-auto flex items-start justify-between gap-2">
                        {/* Back Button */}
                        <button
                          type="button"
                          onClick={() => setActiveTab('home')}
                          className="pointer-events-auto w-11 h-11 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white shadow-lg flex items-center justify-center cursor-pointer shrink-0"
                          aria-label="Back to Home"
                        >
                          <ArrowLeft className="w-5 h-5" />
                        </button>

                        {/* Center Floating ETA Bubble matching Screen 5 & Uber/Pathao */}
                        <div className="pointer-events-auto bg-white/95 backdrop-blur-md px-5 py-2 rounded-2xl shadow-lg border border-slate-100 text-center">
                          <p className="text-xs sm:text-sm font-extrabold text-[#1E2026] whitespace-nowrap">
                            {focusOrder
                              ? focusOrder.status === 'out_for_delivery'
                                ? 'On the way...'
                                : 'Heading to Pickup...'
                              : 'On the way...'}
                          </p>
                          <p className="text-xs font-extrabold text-[#FF6B1A] font-mono tabular-nums">
                            Arriving in ~ {etaMinutes} min
                            {focusGeo ? ` • ${focusGeo.restaurantToCustomerKm} km` : ''}
                          </p>
                        </div>

                        {/* Background Auto-Sync Status Pill */}
                        <div className="pointer-events-auto px-3 py-2 rounded-full bg-white/95 backdrop-blur-md shadow-lg border border-slate-100 flex items-center gap-1.5 shrink-0">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                          <span className="text-[11px] font-extrabold text-[#1E2026]">
                            Live GPS
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Floating Right Map Controls (Re-Center Camera & Turn-by-Turn Route) */}
                    <div
                      className={`absolute right-4 z-[410] flex flex-col gap-2.5 transition-all duration-300 ${
                        isMapSheetCollapsed ? 'bottom-20' : 'bottom-64'
                      }`}
                    >
                      {osmDirectionsUrl && (
                        <a
                          href={osmDirectionsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Open Turn-by-Turn Navigation"
                          className="w-11 h-11 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white shadow-lg flex items-center justify-center"
                        >
                          <Navigation className="w-5 h-5" />
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => setMapRecenterTrigger((c) => c + 1)}
                        aria-label="Center map on my location"
                        className="w-11 h-11 rounded-full bg-white hover:bg-orange-50 text-[#1E2026] shadow-lg border border-slate-200 flex items-center justify-center cursor-pointer"
                      >
                        <Crosshair className="w-5 h-5 text-[#1E2026]" />
                      </button>
                    </div>

                    {/* Uber / Pathao Floating Collapsible Bottom Sheet (Screen 5 Mockup) */}
                    <div className="absolute bottom-0 inset-x-0 z-[410] pointer-events-none">
                      <div className="max-w-lg mx-auto bg-white rounded-t-[28px] px-5 pt-2.5 pb-5 shadow-[0_-10px_30px_rgba(15,23,42,0.14)] border-t border-slate-100 pointer-events-auto transition-all duration-300">
                        {/* Tap Handle to Collapse / Expand Sheet for Unobstructed Map View */}
                        <button
                          type="button"
                          onClick={() => setIsMapSheetCollapsed((prev) => !prev)}
                          className="w-full py-1.5 flex flex-col items-center justify-center cursor-pointer"
                          aria-label="Toggle Delivery Sheet"
                        >
                          <span className="w-10 h-1.5 rounded-full bg-slate-300" />
                        </button>

                        {/* Rider Info Header + Call Button */}
                        <div className="flex items-center justify-between gap-3 mt-1">
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={currentRider.image_url || riderScooterMascot}
                              alt={currentRider.name || currentRider.name_bn}
                              className="w-12 h-12 rounded-full object-cover border-2 border-orange-100 bg-orange-50 shrink-0"
                            />
                            <div className="min-w-0">
                              <h3 className="text-base font-extrabold text-[#1E2026] truncate">
                                {currentRider.name || currentRider.name_bn}
                              </h3>
                              <p className="text-xs text-slate-600 flex items-center gap-1 font-mono font-bold">
                                <Star className="w-3.5 h-3.5 text-[#FF6B1A] fill-[#FF6B1A]" />
                                <span>
                                  {(currentRider.rating || 4.8).toFixed(1)} (
                                  {Math.max(
                                    completedOrders.length,
                                    currentRider.total_deliveries || 245
                                  )}{' '}
                                  Deliveries)
                                </span>
                              </p>
                            </div>
                          </div>

                          <a
                            href={`tel:${focusOrder ? focusOrder.customer_phone : siteSettings.hotline_number || '01813097020'}`}
                            className="w-11 h-11 rounded-full bg-[#F6F7FB] hover:bg-orange-50 text-[#1E2026] flex items-center justify-center border border-slate-200 shadow-2xs shrink-0"
                            aria-label="Call Customer"
                          >
                            <Phone className="w-4 h-4 fill-[#1E2026]" />
                          </a>
                        </div>

                        {!isMapSheetCollapsed && (
                          <div className="mt-4 space-y-4">
                            {/* 3-Step Horizontal Stepper matching Screen 5: Picked Up -> On the Way -> Delivered */}
                            <div className="pt-1 px-2">
                              <div className="relative flex items-center justify-between">
                                <div className="absolute left-6 right-6 top-4 h-0.5 bg-orange-200 z-0" />
                                <div
                                  className="absolute left-6 top-4 h-0.5 bg-[#FF6B1A] z-0 transition-all duration-300"
                                  style={{
                                    width: isDelivered
                                      ? '82%'
                                      : isOnTheWay
                                      ? '50%'
                                      : isPickedUpOrBeyond
                                      ? '18%'
                                      : '0%',
                                  }}
                                />

                                {[
                                  {
                                    label: 'Picked Up',
                                    done: isPickedUpOrBeyond,
                                    icon: Check,
                                    onStepClick:
                                      focusOrder && focusOrder.assigned_rider_id === currentRider.id
                                        ? () =>
                                            handleUpdateOrderStatus(
                                              focusOrder.id,
                                              'out_for_delivery'
                                            )
                                        : undefined,
                                  },
                                  {
                                    label: 'On the Way',
                                    done: isOnTheWay,
                                    icon: Check,
                                    onStepClick:
                                      focusOrder && focusOrder.assigned_rider_id === currentRider.id
                                        ? () =>
                                            handleUpdateOrderStatus(
                                              focusOrder.id,
                                              'out_for_delivery'
                                            )
                                        : undefined,
                                  },
                                  {
                                    label: 'Delivered',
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
                                            : 'bg-white border-[#FF6B1A] text-[#FF6B1A]'
                                        }`}
                                      >
                                        <StepIcon className="w-4 h-4" />
                                      </span>
                                      <span className="text-xs font-extrabold text-[#1E2026]">
                                        {step.label}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Primary Full-Width Contact Customer CTA matching Screen 5 */}
                            <a
                              href={`tel:${focusOrder ? focusOrder.customer_phone : siteSettings.hotline_number || '01813097020'}`}
                              className="w-full min-h-[50px] py-3.5 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-md transition-colors"
                            >
                              <span>Contact Customer</span>
                            </a>
                          </div>
                        )}
                      </div>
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
          {/* TAB 4: MY PROFILE (Screen 7 Mockup + Clean Sub-Screens)               */}
          {/* ===================================================================== */}
          {activeTab === 'profile' && (
            <div>
              {profileSection === 'menu' && (
                <div className="bg-white rounded-3xl border border-slate-100 shadow-[0_6px_24px_-8px_rgba(15,23,42,0.07)] overflow-hidden">
                  {/* Centered Avatar + Camera Upload Button matching Screen 7 */}
                  <div className="p-6 flex flex-col items-center text-center border-b border-slate-100">
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => riderPhotoInputRef.current?.click()}
                        disabled={profilePhotoUploading}
                        aria-label="Change Profile Photo"
                        className="w-24 h-24 rounded-full overflow-hidden border-4 border-orange-100 bg-orange-50 shadow-md cursor-pointer"
                      >
                        <img
                          src={profileImageUrl || currentRider.image_url || riderScooterMascot}
                          alt={currentRider.name || currentRider.name_bn}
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

                    <h2 className="mt-3 text-xl font-extrabold text-[#1E2026]">
                      {currentRider.name || currentRider.name_bn}
                    </h2>
                    <span className="mt-1 px-3 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-bold font-mono">
                      {riderShortCode}
                    </span>
                  </div>

                  {/* Clean Menu Rows matching Screen 7 */}
                  <div className="divide-y divide-slate-100">
                    {/* Go Online / Offline Switch Row */}
                    <div className="px-5 py-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3.5 text-sm font-bold text-[#1E2026]">
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center ${
                            isRiderOnline
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </span>
                        <span>Go Online / Offline</span>
                      </div>

                      <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200/70">
                        <span
                          className={`text-xs font-extrabold ${
                            isRiderOnline ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {isRiderOnline ? 'Online' : 'Offline'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleStatusChange(isRiderOnline ? 'offline' : 'online')}
                          aria-label="Toggle Duty Status"
                          className={`relative w-10 h-5 rounded-full transition-colors cursor-pointer ${
                            isRiderOnline ? 'bg-emerald-600' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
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
                      className="w-full min-h-[54px] px-5 py-4 flex items-center justify-between text-sm font-bold text-[#1E2026] hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-3.5">
                        <User className="w-5 h-5 text-slate-700" />
                        <span>Personal Information</span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>

                    {/* Change Password */}
                    <button
                      type="button"
                      onClick={() => setProfileSection('password')}
                      className="w-full min-h-[54px] px-5 py-4 flex items-center justify-between text-sm font-bold text-[#1E2026] hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-3.5">
                        <Lock className="w-5 h-5 text-slate-700" />
                        <span>Change Password</span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>

                    {/* My Earnings */}
                    <button
                      type="button"
                      onClick={() => setActiveTab('earnings-report')}
                      className="w-full min-h-[54px] px-5 py-4 flex items-center justify-between text-sm font-bold text-[#1E2026] hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-3.5">
                        <Wallet className="w-5 h-5 text-slate-700" />
                        <span>My Earnings</span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>

                    {/* Support & Help */}
                    <button
                      type="button"
                      onClick={() => setIsSupportModalOpen(true)}
                      className="w-full min-h-[54px] px-5 py-4 flex items-center justify-between text-sm font-bold text-[#1E2026] hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-3.5">
                        <HelpCircle className="w-5 h-5 text-slate-700" />
                        <span>Support &amp; Help</span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>

                    {/* About PenguFood */}
                    <button
                      type="button"
                      onClick={() => setIsAboutModalOpen(true)}
                      className="w-full min-h-[54px] px-5 py-4 flex items-center justify-between text-sm font-bold text-[#1E2026] hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-3.5">
                        <Info className="w-5 h-5 text-slate-700" />
                        <span>About PenguFood</span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>

                    {/* Logout */}
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full min-h-[54px] px-5 py-4 flex items-center justify-between text-sm font-bold text-[#FF4D2D] hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-3.5">
                        <LogOut className="w-5 h-5 text-[#FF4D2D]" />
                        <span>Logout</span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                    </button>
                  </div>
                </div>
              )}

              {/* Sub-View: Personal Information Editor */}
              {profileSection === 'personal' && (
                <section className="bg-white p-5 rounded-3xl border border-slate-100 shadow-xs space-y-5">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#FF6B1A] flex items-center justify-center shrink-0">
                        <User className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-sm sm:text-base font-extrabold text-[#1E2026]">
                          Personal Information
                        </h3>
                        <p className="text-xs text-slate-500">
                          Update your name, photo, delivery zone &amp; vehicle details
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
                              alt="Preview"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-5 h-5 text-slate-400" />
                          )}
                        </div>
                        <p className="text-xs font-extrabold text-[#1E2026]">Profile Photo</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => riderPhotoInputRef.current?.click()}
                          disabled={profilePhotoUploading}
                          className="min-h-[42px] px-3.5 rounded-xl bg-white border border-slate-200 hover:border-[#FF6B1A] text-[#1E2026] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Camera className="w-4 h-4 text-[#FF6B1A]" />
                          <span>{profilePhotoUploading ? 'Uploading...' : 'Upload Photo'}</span>
                        </button>

                        {profileImageUrl && (
                          <button
                            type="button"
                            onClick={handleRemoveRiderPhoto}
                            className="min-h-[42px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowImageUrlInput((v) => !v)}
                      className="text-[11px] font-bold text-slate-500 hover:text-[#FF6B1A] cursor-pointer"
                    >
                      {showImageUrlInput ? 'Hide direct URL input' : 'Or enter direct image URL'}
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
                          Name (বাংলায়) *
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
                          Name (English) *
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
                          Phone Number (Login ID)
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
                          Delivery Zone / Area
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
                          Vehicle Type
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
                            <span>Motorcycle</span>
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
                            <span>Bicycle</span>
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Vehicle Registration No.
                        </label>
                        <input
                          type="text"
                          value={profileVehicleNumber}
                          onChange={(e) => setProfileVehicleNumber(e.target.value)}
                          placeholder="e.g. Dhaka-Metro-Ha-11-xxxx"
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-hidden focus:border-[#FF6B1A]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        NID Number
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
                      className="w-full min-h-[48px] py-3 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-sm font-extrabold transition-colors shadow-sm cursor-pointer"
                    >
                      Save Changes
                    </button>
                  </form>
                </section>
              )}

              {/* Sub-View: Change Password */}
              {profileSection === 'password' && (
                <section className="bg-white p-5 rounded-3xl border border-slate-100 shadow-xs space-y-4">
                  <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                    <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#FF6B1A] flex items-center justify-center shrink-0">
                      <Shield className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-extrabold text-[#1E2026]">
                        Change Password
                      </h3>
                      <p className="text-xs text-slate-500">
                        Update your rider account login password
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
                        placeholder="Current Password"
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
                        placeholder="New Password (min 4 chars)"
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
                        placeholder="Confirm New Password"
                        className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:border-[#FF6B1A]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={passwordSaving}
                      className="w-full min-h-[48px] py-2.5 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-60 text-white text-sm font-extrabold cursor-pointer shadow-sm"
                    >
                      {passwordSaving ? 'Updating...' : 'Update Password'}
                    </button>
                  </form>
                </section>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Alerts Quick Modal from Bell Icon */}
      {isAlertsSheetOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-[#1E2026] flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#FF6B1A]" />
                <span>Order Alerts</span>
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
                  No new order alerts right now.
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
                Rider Support &amp; Help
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
                Contact PenguFood Fleet Support directly for delivery issues, cancellations, or payout inquiries.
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
                className="min-h-[44px] rounded-full bg-[#1E2026] text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                <Phone className="w-4 h-4" />
                <span>Call Support</span>
              </a>
              <a
                href={`https://wa.me/88${(siteSettings.whatsapp_number || '01813097020').replace(/\D/g, '').slice(-11)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] rounded-full bg-[#FF6B1A] text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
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
                Pengu<span className="text-[#FF6B1A]">Food</span> Rider Partner
              </h3>
              <p className="text-xs font-bold italic text-[#FF6B1A] mt-0.5">
                Ride · Earn · Grow
              </p>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              PenguFood Rider Partner App — Real-time order dispatch, live GPS routing, and transparent earnings tracking.
            </p>
            <button
              type="button"
              onClick={() => setIsAboutModalOpen(false)}
              className="w-full min-h-[44px] rounded-full bg-[#FF6B1A] text-white text-xs font-extrabold cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* Fixed 4-Tab Bottom Navigation Bar matching Screens 3, 4, 6, 7 */}
      <nav
        aria-label="Rider Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_16px_rgba(0,0,0,0.05)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 h-16 max-w-lg mx-auto">
          {[
            {
              id: 'home' as const,
              label: 'Home',
              icon: Home,
              badge: null,
            },
            {
              id: 'orders' as const,
              label: 'Orders',
              icon: Package,
              badge:
                assignedOrders.length + availablePoolOrders.length > 0
                  ? assignedOrders.length + availablePoolOrders.length
                  : null,
            },
            {
              id: 'map' as const,
              label: 'Live Map',
              icon: MapPin,
              badge: null,
            },
            {
              id: 'profile' as const,
              label: 'Profile',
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
                  isActive ? 'text-[#FF6B1A] font-extrabold' : 'text-slate-600 hover:text-[#1E2026]'
                }`}
              >
                <div className="relative">
                  <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.5]' : 'stroke-2'}`} />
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
