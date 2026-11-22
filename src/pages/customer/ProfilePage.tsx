import {
  ArrowLeft,
  Award,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Gift,
  Globe,
  Headphones,
  Heart,
  Info,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  MessageCircle,
  Package,
  Pencil,
  Phone,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trophy,
  Trash2,
  User,
  UserPlus,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { Logo } from '../../components/common/Logo';
import { openLiveSupportChat } from '../../components/customer/LiveSupportWidget';
import { useAuth } from '../../context/AuthContext';
import { useFavorites } from '../../context/FavoritesContext';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';

interface ProfilePageProps {
  navigate: (route: string) => void;
}

type ProfileSubView =
  | 'main'
  | 'auth'
  | 'forgot_password'
  | 'edit_profile'
  | 'privacy_policy'
  | 'about_us'
  | 'terms'
  | 'support'
  | 'rewards';

const MASCOT_AVATAR_URL = '/assets/aistudio/file_00000000f0dc82089e50a4110908cc57_dfba1997.png';

export const ProfilePage: React.FC<ProfilePageProps> = ({ navigate }) => {
  const { lang, setLang, t } = useLanguage();
  const {
    currentUser,
    isLoggedIn,
    loginCustomer,
    registerCustomer,
    syncResetCustomerPasswordLocal,
    logout,
    updateCurrentUser,
  } = useAuth();
  const { favoriteIds } = useFavorites();
  const [, setTick] = useState(0);

  const [activeView, setActiveView] = useState<ProfileSubView>(() => {
    if (typeof window !== 'undefined') {
      const p = window.location.pathname;
      if (p === '/login' || p === '/signup') return 'auth';
    }
    return 'main';
  });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsub = subscribeToStore(() => {
      setTick((prev) => prev + 1);
    });
    return () => unsub();
  }, []);

  // Scroll to top when switching sub-views
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeView]);

  // Auth form states when not logged in
  const [authMode, setAuthMode] = useState<'login' | 'signup'>(() => {
    if (typeof window !== 'undefined' && window.location.pathname === '/signup') {
      return 'signup';
    }
    return 'login';
  });
  const allDeliveryAreas = Store.getDeliveryAreas('all');
  const defaultAreaName = allDeliveryAreas[0]?.name_bn || 'সদর এলাকা';

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [address, setAddress] = useState('');
  const [area, setArea] = useState(defaultAreaName);
  const [errorMsg, setErrorMsg] = useState('');
  const [authSuccessMsg, setAuthSuccessMsg] = useState('');
  const [isAuthSubmitting, setIsAuthSubmitting] = useState(false);

  // Forgot Password OTP states (Customer)
  const [resetPhone, setResetPhone] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetOtpToken, setResetOtpToken] = useState('');
  const [resetVerifiedToken, setResetVerifiedToken] = useState('');
  const [resetCustomerName, setResetCustomerName] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [showResetNewPassword, setShowResetNewPassword] = useState(false);
  const [resetStep, setResetStep] = useState<'phone' | 'otp' | 'new_password'>('phone');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetNotice, setResetNotice] = useState('');
  const [resetResendCooldown, setResetResendCooldown] = useState(0);

  // Profile edit state when logged in
  const [editName, setEditName] = useState(currentUser?.full_name || '');
  const [editPhone, setEditPhone] = useState(currentUser?.phone || '');
  const [editAddress, setEditAddress] = useState(currentUser?.address || '');
  const [editArea, setEditArea] = useState(
    currentUser?.delivery_area || defaultAreaName
  );
  const [editAvatar, setEditAvatar] = useState(currentUser?.avatar_url || '');
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [claimedSuccessVoucher, setClaimedSuccessVoucher] = useState<any | null>(null);

  useEffect(() => {
    if (currentUser) {
      setEditName(currentUser.full_name || '');
      setEditPhone(currentUser.phone || '');
      setEditAddress(currentUser.address || '');
      setEditArea(currentUser.delivery_area || defaultAreaName);
      setEditAvatar(currentUser.avatar_url || '');
    }
  }, [currentUser, defaultAreaName]);

  useEffect(() => {
    if (resetResendCooldown <= 0) return;
    const tmr = setTimeout(() => setResetResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(tmr);
  }, [resetResendCooldown]);

  const settings = Store.getSiteSettings();
  const hotlineNumber = settings.hotline_number || '01813097020';
  const whatsappNumber = settings.whatsapp_number || '01813097020';

  const myOrdersCount = Store.getCustomerVisibleOrders(currentUser).length;
  const userPoints = (currentUser as any)?.points ?? 650;
  const claimedVouchers = (currentUser as any)?.claimed_vouchers || [];

  const handleClaimReward = (rew: {
    id: string;
    titleBn: string;
    titleEn: string;
    points: number;
    code: string;
    discountType: 'fixed' | 'free_delivery';
    discountValue: number;
    minOrder: number;
  }) => {
    if (!isLoggedIn || !currentUser) {
      setActiveView('auth');
      return;
    }
    if (userPoints < rew.points) {
      alert(
        lang === 'bn'
          ? `পর্যাপ্ত পেঙ্গুপয়েন্টস নেই! এই রিওয়ার্ড পেতে আরও ${rew.points - userPoints} পয়েন্ট প্রয়োজন।`
          : `Not enough PenguPoints! You need ${rew.points - userPoints} more points.`
      );
      return;
    }
    const newPoints = userPoints - rew.points;
    const uniqueCode = `${rew.code}-${Math.floor(1000 + Math.random() * 9000)}`;
    const newVoucher = {
      id: `v-${Date.now()}`,
      code: uniqueCode,
      titleBn: rew.titleBn,
      titleEn: rew.titleEn,
      discountType: rew.discountType,
      discountValue: rew.discountValue,
      minOrder: rew.minOrder,
      claimedAt: new Date().toISOString(),
      used: false,
    };

    Store.savePromotion({
      id: `promo-${Date.now()}`,
      code: uniqueCode,
      title: rew.titleEn,
      title_bn: rew.titleBn,
      discount_type: rew.discountType,
      discount_value: rew.discountValue,
      min_order: rew.minOrder,
      is_active: true,
      created_at: new Date().toISOString(),
    });

    updateCurrentUser({
      points: newPoints,
      claimed_vouchers: [...claimedVouchers, newVoucher],
    });

    setClaimedSuccessVoucher(newVoucher);
  };

  const formatAuthError = (msg?: string, fallbackBn = 'ব্যর্থ হয়েছে', fallbackEn = 'Action failed') => {
    if (!msg) return lang === 'bn' ? fallbackBn : fallbackEn;
    if (msg.includes(' / ')) {
      const [bnPart, enPart] = msg.split(' / ');
      return lang === 'bn' ? bnPart : enPart || bnPart;
    }
    return msg;
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setAuthSuccessMsg('');
    setIsAuthSubmitting(true);

    try {
      if (authMode === 'login') {
        const res = await loginCustomer(phone, password);
        if (!res.success) {
          setErrorMsg(formatAuthError(res.message, 'লগইন ব্যর্থ হয়েছে', 'Login failed'));
        } else {
          setPassword('');
          setActiveView('main');
          if (typeof window !== 'undefined' && window.location.pathname !== '/profile') {
            navigate('/profile');
          }
        }
      } else {
        const res = await registerCustomer(name, phone, password, address, area);
        if (!res.success) {
          setErrorMsg(formatAuthError(res.message, 'সাইন আপ ব্যর্থ হয়েছে', 'Sign up failed'));
        } else {
          setPassword('');
          setActiveView('main');
          if (typeof window !== 'undefined' && window.location.pathname !== '/profile') {
            navigate('/profile');
          }
        }
      }
    } finally {
      setIsAuthSubmitting(false);
    }
  };

  const openForgotPasswordFlow = (prefillPhone = '') => {
    setResetPhone(prefillPhone || phone || currentUser?.phone || '');
    setResetOtp('');
    setResetOtpToken('');
    setResetVerifiedToken('');
    setResetNewPassword('');
    setResetConfirmPassword('');
    setResetError('');
    setResetNotice('');
    setResetStep('phone');
    setActiveView('forgot_password');
  };

  const handleSendCustomerOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setResetError('');
    setResetNotice('');
    const digits = resetPhone.trim().replace(/[-\s+]/g, '');
    const cleanPhone = digits.startsWith('8801') && digits.length === 13 ? digits.slice(2) : digits.slice(-11);

    if (!/^01[3-9]\d{8}$/.test(cleanPhone)) {
      setResetError(
        lang === 'bn'
          ? 'সঠিক ১১ ডিজিটের বাংলাদেশী মোবাইল নম্বর দিন (যেমন: 01712345678)।'
          : 'Enter a valid 11-digit Bangladeshi mobile number.'
      );
      return;
    }

    const localMatch = Store.getProfiles().find(
      (p) =>
        p.role === 'customer' &&
        String(p.phone || '').replace(/\D/g, '').slice(-10) === cleanPhone.slice(-10)
    );

    setResetLoading(true);
    try {
      const res = await fetch('/api/customer/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          customerName: localMatch?.full_name || currentUser?.full_name || '',
          clientHasAccount: Boolean(localMatch || currentUser),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !data?.otpToken) {
        setResetError(
          data?.message ||
            (lang === 'bn'
              ? 'এই নম্বরে ওটিপি পাঠানো সম্ভব হয়নি।'
              : 'Could not send OTP to this number.')
        );
        return;
      }

      setResetPhone(cleanPhone);
      setResetOtpToken(data.otpToken);
      setResetCustomerName(data.customerName || localMatch?.full_name || '');
      setResetStep('otp');
      setResetResendCooldown(60);
      setResetNotice(
        data.message ||
          (lang === 'bn'
            ? `${cleanPhone} নম্বরে ৬ ডিজিটের ওটিপি (OTP) পাঠানো হয়েছে।`
            : `6-digit OTP sent to ${cleanPhone}.`)
      );
    } catch {
      setResetError(
        lang === 'bn'
          ? 'সার্ভারের সাথে সংযোগ করা যায়নি। ইন্টারনেট চেক করে আবার চেষ্টা করুন।'
          : 'Network error. Please check your connection and try again.'
      );
    } finally {
      setResetLoading(false);
    }
  };

  const handleVerifyCustomerOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    setResetNotice('');
    if (!resetOtp.trim() || resetOtp.trim().length < 6) {
      setResetError(
        lang === 'bn' ? '৬ ডিজিটের ওটিপি কোডটি লিখুন।' : 'Please enter the 6-digit OTP code.'
      );
      return;
    }

    setResetLoading(true);
    try {
      const res = await fetch('/api/customer/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: resetPhone,
          otp: resetOtp.trim(),
          otpToken: resetOtpToken,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success || !data?.verifiedToken) {
        setResetError(data?.message || (lang === 'bn' ? 'ভুল ওটিপি কোড!' : 'Invalid OTP code!'));
        return;
      }

      setResetVerifiedToken(data.verifiedToken);
      setResetStep('new_password');
      setResetNotice(
        lang === 'bn'
          ? 'ওটিপি যাচাই সফল হয়েছে! এখন আপনার নতুন পাসওয়ার্ড সেট করুন।'
          : 'OTP verified! Now set your new password.'
      );
    } catch {
      setResetError(lang === 'bn' ? 'ওটিপি যাচাই করা যায়নি।' : 'Failed to verify OTP.');
    } finally {
      setResetLoading(false);
    }
  };

  const handleCompleteCustomerResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    setResetNotice('');
    const nextPass = resetNewPassword.trim();
    if (nextPass.length < 4) {
      setResetError(
        lang === 'bn'
          ? 'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।'
          : 'New password must be at least 4 characters.'
      );
      return;
    }
    if (resetConfirmPassword.trim() && nextPass !== resetConfirmPassword.trim()) {
      setResetError(
        lang === 'bn'
          ? 'নতুন পাসওয়ার্ড ও কনফার্ম পাসওয়ার্ড মিলছে না!'
          : 'Passwords do not match!'
      );
      return;
    }

    setResetLoading(true);
    try {
      const res = await fetch('/api/customer/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: resetPhone,
          newPassword: nextPass,
          verifiedToken: resetVerifiedToken,
          customerName: resetCustomerName,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setResetError(
          data?.message ||
            (lang === 'bn' ? 'পাসওয়ার্ড রিসেট করা যায়নি।' : 'Could not reset password.')
        );
        return;
      }

      await syncResetCustomerPasswordLocal(resetPhone, nextPass);

      if (isLoggedIn) {
        logout();
      }
      setPhone(resetPhone);
      setPassword('');
      setAuthMode('login');
      setErrorMsg('');
      setAuthSuccessMsg(
        lang === 'bn'
          ? 'পাসওয়ার্ড সফলভাবে রিসেট হয়েছে! এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।'
          : 'Password reset successful! Please sign in with your new password.'
      );
      setResetStep('phone');
      setResetOtp('');
      setResetNewPassword('');
      setResetConfirmPassword('');
      setActiveView('auth');
    } catch {
      setResetError(
        lang === 'bn' ? 'পাসওয়ার্ড রিসেট করতে সমস্যা হয়েছে।' : 'Failed to reset password.'
      );
    } finally {
      setResetLoading(false);
    }
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxSize = 300;
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > maxSize) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          }
        } else {
          if (height > maxSize) {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.82);
          setEditAvatar(compressedDataUrl);
          if (currentUser && activeView === 'main') {
            updateCurrentUser({ avatar_url: compressedDataUrl });
          }
        }
      };
      if (typeof event.target?.result === 'string') {
        img.src = event.target.result;
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim() || !editPhone.trim()) return;

    updateCurrentUser({
      full_name: editName.trim(),
      phone: editPhone.trim(),
      address: editAddress.trim(),
      delivery_area: editArea,
      avatar_url: editAvatar,
    });
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      setActiveView('main');
    }, 1200);
  };

  // ============================================================================
  // SUB-VIEW 1: EDIT PROFILE SCREEN
  // ============================================================================
  if (activeView === 'edit_profile' && isLoggedIn && currentUser) {
    return (
      <div className="min-h-screen bg-[#F7F7F9] pb-24 md:pb-16 pt-4 sm:pt-6">
        <div className="max-w-xl mx-auto px-4 sm:px-6 space-y-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveView('main')}
              className="w-10 h-10 rounded-full bg-white shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)] flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] transition-colors cursor-pointer shrink-0"
              aria-label="Back to Profile"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
                {lang === 'bn' ? 'প্রোফাইল এডিট করুন' : 'Edit Profile'}
              </h1>
              <p className="text-xs text-slate-500">
                {lang === 'bn'
                  ? 'আপনার ছবি, নাম, মোবাইল নম্বর ও ঠিকানা পরিবর্তন করুন'
                  : 'Update your photo, name, phone & delivery address'}
              </p>
            </div>
          </div>

          <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] space-y-6">
            <div className="flex flex-col items-center justify-center pt-1 pb-2 border-b border-slate-100">
              <div className="relative group">
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="w-24 h-24 rounded-full bg-orange-100 text-[#FF6B1A] border-4 border-white shadow-md flex items-center justify-center text-3xl font-extrabold overflow-hidden cursor-pointer"
                >
                  {editAvatar ? (
                    <img
                      src={editAvatar}
                      alt={editName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{(editName || 'U').charAt(0).toUpperCase()}</span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white border-2 border-white shadow-md flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
                  title={lang === 'bn' ? 'ছবি পরিবর্তন করুন' : 'Change Photo'}
                >
                  <Camera className="w-4 h-4" />
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
              </div>

              <div className="mt-2.5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-bold text-[#FF6B1A] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Pencil className="w-3 h-3" />
                  <span>{lang === 'bn' ? 'প্রোফাইল ছবি যুক্ত/পরিবর্তন করুন' : 'Change Profile Photo'}</span>
                </button>
              </div>
            </div>

            {savedSuccess && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {lang === 'bn'
                    ? 'আপনার প্রোফাইল সফলভাবে আপডেট হয়েছে!'
                    : 'Your profile has been updated successfully!'}
                </span>
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {lang === 'bn' ? 'আপনার নাম *' : 'Full Name *'}
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder={lang === 'bn' ? 'আপনার নাম' : 'Your Name'}
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {lang === 'bn' ? 'আপনার মোবাইল নাম্বার *' : 'Mobile Number *'}
                </label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="tel"
                    required
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder={lang === 'bn' ? 'আপনার মোবাইল নাম্বার' : 'Your Mobile Number'}
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {lang === 'bn' ? 'ডিফল্ট ডেলিভারি এলাকা' : 'Default Delivery Area'}
                </label>
                <div className="relative">
                  <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                  <select
                    value={editArea}
                    onChange={(e) => setEditArea(e.target.value)}
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  >
                    {allDeliveryAreas.map((a) => (
                      <option key={a.id} value={lang === 'bn' ? a.name_bn : a.name}>
                        {lang === 'bn' ? a.name_bn : a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {lang === 'bn' ? 'পূর্ণ ডেলিভারি ঠিকানা (বাসা/রোড/ল্যান্ডমার্ক)' : 'Full Delivery Address'}
                </label>
                <textarea
                  rows={3}
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  placeholder={lang === 'bn' ? 'আপনার বাসার ঠিকানা বা পরিচিত ল্যান্ডমার্ক লিখুন...' : 'Enter your detailed delivery address...'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>

              <div className="pt-2 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveView('main')}
                  className="flex-1 py-3 rounded-full bg-[#FAFAFC] hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                >
                  {lang === 'bn' ? 'বাতিল করুন' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="flex-2 py-3 px-6 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold transition-all shadow-[0_8px_20px_-6px_rgba(255,107,26,0.45)] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'পরিবর্তন সেভ করুন' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SUB-VIEW 1C: REWARDS SCREEN (PenguPoints Redemption)
  // ============================================================================
  if (activeView === 'rewards') {
    return (
      <div className="min-h-screen bg-[#F7F7F9] pb-24 md:pb-16 pt-4 sm:pt-6 relative">
        <div className="max-w-xl mx-auto px-4 sm:px-6 space-y-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveView('main')}
              className="w-10 h-10 rounded-full bg-white shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)] flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
                {lang === 'bn' ? 'পেঙ্গুপয়েন্টস ও রিওয়ার্ডস' : 'PenguPoints & Rewards'}
              </h1>
              <p className="text-xs text-slate-500">
                {lang === 'bn'
                  ? 'পয়েন্ট জমিয়ে ফ্রি খাবার ও ক্যাশব্যাক ভাউচার রিডিম করুন'
                  : 'Redeem your earned points for delicious meals and discount vouchers'}
              </p>
            </div>
          </div>

          <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 p-6 rounded-3xl text-white shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="w-6 h-6 text-amber-200" />
                <span className="text-xs font-extrabold tracking-wider uppercase bg-white/20 px-3 py-1 rounded-full">
                  {lang === 'bn' ? 'টোটাল ব্যালেন্স' : 'Total Balance'}
                </span>
              </div>
              <span className="px-3 py-1 rounded-full bg-emerald-500/90 text-white text-xs font-bold">
                ● {lang === 'bn' ? 'অ্যাক্টিভ' : 'Active'}
              </span>
            </div>
            <div>
              <h2 className="text-4xl font-black tracking-tight font-mono">{userPoints}</h2>
              <p className="text-sm font-bold text-amber-100 mt-0.5">
                {lang === 'bn' ? 'পেঙ্গুপয়েন্টস উপলব্ধ' : 'PenguPoints Available'}
              </p>
            </div>
            <div className="pt-2 border-t border-white/20 flex items-center justify-between text-xs text-amber-50">
              <span>{lang === 'bn' ? 'পরবর্তী টার্গেট: ১০০০ পয়েন্ট' : 'Next Milestone: 1000 pts'}</span>
              <span className="font-bold font-mono">
                {lang === 'bn' ? `${Math.max(0, 1000 - userPoints)} পয়েন্ট বাকি` : `${Math.max(0, 1000 - userPoints)} pts left`}
              </span>
            </div>
          </div>

          {/* Claimed Vouchers Section */}
          {claimedVouchers.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900 px-1 flex items-center justify-between">
                <span>{lang === 'bn' ? 'আপনার রিডিম করা কুপনসমূহ' : 'Your Claimed Vouchers'}</span>
                <span className="text-xs font-mono font-bold text-[#FF6B1A] bg-orange-100 px-2 py-0.5 rounded-full">
                  {claimedVouchers.length}
                </span>
              </h3>
              <div className="space-y-2.5">
                {claimedVouchers.map((v: any) => (
                  <div key={v.id} className="bg-gradient-to-r from-orange-50 to-amber-50 p-4 rounded-2xl border border-orange-200 flex items-center justify-between gap-3 shadow-xs">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#FF6B1A] text-white flex items-center justify-center shrink-0">
                        <Gift className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-xs font-extrabold text-slate-900">
                          {lang === 'bn' ? v.titleBn : v.titleEn}
                        </h4>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs font-mono font-extrabold text-[#FF6B1A] bg-white px-2 py-0.5 rounded border border-orange-200">
                            {v.code}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            {lang === 'bn' ? 'কার্টে ব্যবহার করুন' : 'Use in Cart'}
                          </span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(v.code);
                        alert(lang === 'bn' ? `কুপন কোড ${v.code} কপি করা হয়েছে!` : `Voucher code ${v.code} copied!`);
                      }}
                      className="px-3 py-2 rounded-xl bg-white text-[#FF6B1A] hover:bg-[#FF6B1A] hover:text-white text-xs font-bold transition-all shadow-xs cursor-pointer border border-orange-200"
                    >
                      {lang === 'bn' ? 'কপি করুন' : 'Copy'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 px-1">
              {lang === 'bn' ? 'উপলব্ধ রিওয়ার্ডস ও ভাউচার' : 'Available Rewards & Vouchers'}
            </h3>

            {[
              { id: 'r1', titleBn: '৳১০০ ক্যাশব্যাক ভাউচার', titleEn: '৳100 Cashback Voucher', points: 1000, descBn: 'যেকোনো রেস্তোরাঁ অর্ডারে প্রযোজ্য (সর্বনিম্ন অর্ডার ৳৫০০)', descEn: 'Valid on orders over ৳500', code: 'PENGU100', discountType: 'fixed' as const, discountValue: 100, minOrder: 500 },
              { id: 'r2', titleBn: 'ফ্রি ডেলিভারি কুপন', titleEn: 'Free Delivery Coupon', points: 500, descBn: 'সম্পূর্ণ ডেলিভারি চার্জ ফ্রি (সর্বনিম্ন অর্ডার ৳২০০)', descEn: 'Zero delivery charge on your next order', code: 'FREEDEL', discountType: 'free_delivery' as const, discountValue: 0, minOrder: 200 },
              { id: 'r3', titleBn: '৳২৫০ ডিসকাউন্ট কুপন', titleEn: '৳250 Discount Voucher', points: 2000, descBn: 'বড় অর্ডারে ইনস্ট্যান্ট ছাড় (সর্বনিম্ন অর্ডার ৳১০০০)', descEn: 'Instant discount on family meals', code: 'PENGU250', discountType: 'fixed' as const, discountValue: 250, minOrder: 1000 },
            ].map((rew) => {
              const canClaim = userPoints >= rew.points;
              return (
                <div key={rew.id} className="bg-white p-4 sm:p-5 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-[#FFF0E6] text-[#FF6B1A] flex items-center justify-center shrink-0">
                      <Gift className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-900">
                        {lang === 'bn' ? rew.titleBn : rew.titleEn}
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {lang === 'bn' ? rew.descBn : rew.descEn}
                      </p>
                      <span className="inline-block mt-1.5 text-xs font-extrabold font-mono text-[#FF6B1A] bg-orange-50 px-2.5 py-0.5 rounded-full">
                        {rew.points} {lang === 'bn' ? 'পয়েন্ট' : 'Points'}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!canClaim}
                    onClick={() => handleClaimReward(rew)}
                    className={`px-4 py-2.5 rounded-full text-xs font-extrabold transition-all shrink-0 cursor-pointer ${
                      canClaim
                        ? 'bg-[#FF6B1A] hover:bg-[#E85B0D] text-white shadow-[0_6px_16px_-4px_rgba(255,107,26,0.4)]'
                        : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {lang === 'bn' ? 'রিডিম করুন' : 'Claim'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Success Modal Popup when a voucher is successfully claimed */}
        {claimedSuccessVoucher && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl max-w-sm w-full p-6 text-center space-y-4 shadow-2xl relative overflow-hidden">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
                <Check className="w-8 h-8 stroke-[3]" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-black text-slate-900">
                  {lang === 'bn' ? 'অভিনন্দন! রিওয়ার্ড সফলভাবে রিডিম হয়েছে' : 'Reward Claimed Successfully!'}
                </h3>
                <p className="text-xs text-slate-500">
                  {lang === 'bn' ? 'আপনার কুপন কোড নিচে দেওয়া হলো। কার্টে এটি ব্যবহার করুন:' : 'Use this coupon code in your cart during checkout:'}
                </p>
              </div>

              <div className="bg-orange-50 border border-orange-200 p-3.5 rounded-2xl">
                <span className="text-xl font-black font-mono text-[#FF6B1A] tracking-wider">
                  {claimedSuccessVoucher.code}
                </span>
                <p className="text-[11px] text-slate-600 mt-1">
                  {lang === 'bn' ? claimedSuccessVoucher.titleBn : claimedSuccessVoucher.titleEn}
                </p>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(claimedSuccessVoucher.code);
                    alert(lang === 'bn' ? 'কোড কপি করা হয়েছে!' : 'Code copied to clipboard!');
                  }}
                  className="flex-1 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-extrabold transition-colors cursor-pointer"
                >
                  {lang === 'bn' ? 'কোড কপি করুন' : 'Copy Code'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setClaimedSuccessVoucher(null);
                    navigate('/cart');
                  }}
                  className="flex-1 py-3 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold transition-colors shadow-md cursor-pointer"
                >
                  {lang === 'bn' ? 'কার্টে যান' : 'Go to Cart'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // OTHER SUB-VIEWS: PRIVACY POLICY, ABOUT, TERMS, SUPPORT, AUTH
  // ============================================================================
  if (activeView === 'privacy_policy') {
    return (
      <div className="min-h-screen bg-[#F7F7F9] pb-24 md:pb-16 pt-4 sm:pt-6">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 space-y-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveView('main')}
              className="w-10 h-10 rounded-full bg-white shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)] flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
                {lang === 'bn' ? 'প্রাইভেসি পলিসি' : 'Privacy Policy'}
              </h1>
              <p className="text-xs text-slate-500">
                {lang === 'bn' ? 'আপনার ব্যক্তিগত তথ্যের নিরাপত্তা ও গোপনীয়তা' : 'Privacy & Security'}
              </p>
            </div>
          </div>
          <div className="bg-white p-5 sm:p-6 rounded-3xl shadow-sm space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
            <p>{lang === 'bn' ? 'পেঙ্গুফুড আপনার ব্যক্তিগত তথ্যের সর্বোচ্চ গোপনীয়তা রক্ষা করে।' : 'PenguFood protects your personal data with utmost security.'}</p>
          </div>
        </div>
      </div>
    );
  }

  if (activeView === 'about_us') {
    return (
      <div className="min-h-screen bg-[#F7F7F9] pb-24 md:pb-16 pt-4 sm:pt-6">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 space-y-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveView('main')}
              className="w-10 h-10 rounded-full bg-white shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)] flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
                {lang === 'bn' ? 'পেঙ্গুফুড সম্পর্কে' : 'About PenguFood'}
              </h1>
              <p className="text-xs text-slate-500">{lang === 'bn' ? 'আমাদের সম্পর্কে জানুন' : 'Learn about us'}</p>
            </div>
          </div>
          <div className="bg-white p-6 rounded-3xl shadow-sm text-center space-y-4">
            <Logo size="md" showTagline />
            <p className="text-xs text-slate-600">
              {lang === 'bn'
                ? 'পেঙ্গুফুড মঠবাড়িয়া ও আশেপাশের এলাকায় দ্রুততম ও নির্ভরযোগ্য ফুড ডেলিভারি সেবা প্রদান করছে।'
                : 'PenguFood is the premier food delivery service in Mathbaria and surrounding areas.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (activeView === 'terms') {
    return (
      <div className="min-h-screen bg-[#F7F7F9] pb-24 md:pb-16 pt-4 sm:pt-6">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 space-y-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveView('main')}
              className="w-10 h-10 rounded-full bg-white shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)] flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
                {lang === 'bn' ? 'শর্তাবলী ও রিফান্ড' : 'Terms & Refund'}
              </h1>
              <p className="text-xs text-slate-500">{lang === 'bn' ? 'নিয়মাবলী ও নীতিমালা' : 'Policies & guidelines'}</p>
            </div>
          </div>
          <div className="bg-white p-6 rounded-3xl shadow-sm space-y-3 text-xs sm:text-sm text-slate-600">
            <p>{lang === 'bn' ? 'অর্ডার কনফার্মেশনের পর রেস্তোরাঁ খাবার প্রস্তুত শুরু করলে তা বাতিল করা যায় না।' : 'Orders cannot be cancelled once food preparation starts.'}</p>
          </div>
        </div>
      </div>
    );
  }

  if (activeView === 'support') {
    return (
      <div className="min-h-screen bg-[#F7F7F9] pb-24 md:pb-16 pt-4 sm:pt-6">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 space-y-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveView('main')}
              className="w-10 h-10 rounded-full bg-white shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)] flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
                {lang === 'bn' ? 'সাপোর্ট ও হেল্পলাইন' : 'Support'}
              </h1>
              <p className="text-xs text-slate-500">{lang === 'bn' ? 'সরাসরি যোগাযোগ করুন' : 'Contact us'}</p>
            </div>
          </div>
          <div className="bg-white p-6 rounded-3xl shadow-sm space-y-4">
            <button
              type="button"
              onClick={() => openLiveSupportChat()}
              className="w-full p-4 rounded-2xl bg-[#FF6B1A] text-white font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Headphones className="w-5 h-5" />
              <span>{lang === 'bn' ? 'লাইভ চ্যাট সাপোর্ট' : 'Live Support Chat'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (activeView === 'auth' && !isLoggedIn) {
    return (
      <div className="min-h-screen bg-[#F7F7F9] pb-24 md:pb-16 pt-4 sm:pt-6">
        <div className="max-w-md mx-auto px-4 sm:px-6 space-y-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveView('main')}
              className="w-10 h-10 rounded-full bg-white shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)] flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
                {authMode === 'login' ? (lang === 'bn' ? 'লগইন করুন' : 'Login') : (lang === 'bn' ? 'সাইন আপ' : 'Sign Up')}
              </h1>
            </div>
          </div>

          <div className="bg-white p-6 rounded-3xl shadow-sm space-y-4">
            <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl text-xs font-bold">
              <button
                type="button"
                onClick={() => setAuthMode('login')}
                className={`py-2 rounded-lg cursor-pointer ${authMode === 'login' ? 'bg-white text-[#FF6B1A] shadow-2xs' : 'text-slate-600'}`}
              >
                {lang === 'bn' ? 'লগইন' : 'Login'}
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('signup')}
                className={`py-2 rounded-lg cursor-pointer ${authMode === 'signup' ? 'bg-white text-[#FF6B1A] shadow-2xs' : 'text-slate-600'}`}
              >
                {lang === 'bn' ? 'সাইন আপ' : 'Sign Up'}
              </button>
            </div>

            {errorMsg && <div className="p-3 bg-red-50 text-red-700 text-xs rounded-xl font-semibold">{errorMsg}</div>}

            <form onSubmit={handleAuthSubmit} className="space-y-3">
              {authMode === 'signup' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">{lang === 'bn' ? 'নাম *' : 'Name *'}</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{lang === 'bn' ? 'মোবাইল নাম্বার *' : 'Phone *'}</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{lang === 'bn' ? 'পাসওয়ার্ড *' : 'Password *'}</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={isAuthSubmitting}
                className="w-full py-3.5 rounded-full bg-[#FF6B1A] text-white text-xs font-extrabold cursor-pointer shadow-md"
              >
                {authMode === 'login' ? (lang === 'bn' ? 'লগইন করুন' : 'Login') : (lang === 'bn' ? 'সাইন আপ' : 'Sign Up')}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // MAIN PROFILE VIEW (Matching Reference UI exactly)
  // ============================================================================
  return (
    <div className="min-h-screen bg-[#F7F7F9] pb-24 md:pb-16 pt-4 sm:pt-6">
      <div className="max-w-xl mx-auto px-4 sm:px-6 space-y-4">
        {/* Top Header */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="w-10 h-10 rounded-full bg-white shadow-[0_4px_16px_-4px_rgba(15,23,42,0.08)] flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] transition-colors cursor-pointer shrink-0"
            aria-label="Back to Home"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            {lang === 'bn' ? 'আমার প্রোফাইল' : 'My Profile'}
          </h1>
        </div>

        {/* 1. Customer Profile Card */}
        {isLoggedIn && currentUser ? (
          <div className="bg-white p-5 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] relative overflow-hidden flex items-center justify-between">
            <div className="flex items-center gap-4 min-w-0">
              {/* Profile Image with Pencil Edit Button attached */}
              <div className="relative shrink-0">
                <div
                  onClick={() => setActiveView('edit_profile')}
                  className="w-18 h-18 sm:w-20 sm:h-20 rounded-full bg-[#FFF0E6] text-[#FF6B1A] border-2 border-[#FF6B1A]/20 flex items-center justify-center overflow-hidden cursor-pointer shadow-xs"
                >
                  {currentUser.avatar_url ? (
                    <img
                      src={currentUser.avatar_url}
                      alt={currentUser.full_name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={MASCOT_AVATAR_URL}
                      alt={currentUser.full_name}
                      className="w-full h-full object-contain p-1"
                    />
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setActiveView('edit_profile')}
                  className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white border-2 border-white shadow-sm flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
                  title="Edit Profile"
                  aria-label="Edit Profile"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* User Info */}
              <div className="min-w-0 flex-1">
                <h2 className="text-base sm:text-xl font-extrabold text-slate-900 truncate">
                  {currentUser.full_name}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 font-mono font-semibold flex items-center gap-1.5 mt-0.5">
                  <Phone className="w-3.5 h-3.5 text-[#FF6B1A] shrink-0" />
                  <span>{currentUser.phone}</span>
                </p>

                {currentUser.delivery_area && (
                  <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-1 truncate">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate">
                      {currentUser.delivery_area}
                      {currentUser.address ? ` • ${currentUser.address}` : ''}
                    </span>
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveView('edit_profile')}
              className="w-9 h-9 rounded-full bg-slate-50 hover:bg-orange-50 text-slate-400 hover:text-[#FF6B1A] flex items-center justify-center transition-colors cursor-pointer shrink-0 ml-2"
              aria-label="Edit Profile"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        ) : (
          <div className="bg-white p-5 rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-16 h-16 rounded-full bg-[#FFF0E6] border-2 border-[#FF6B1A]/15 flex items-center justify-center shrink-0 overflow-hidden p-1">
                <img src={MASCOT_AVATAR_URL} alt="PenguFood" className="w-full h-full object-contain" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {lang === 'bn' ? 'স্বাগতম পেঙ্গুফুডে!' : 'Welcome to PenguFood!'}
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {lang === 'bn' ? 'পয়েন্ট ও অর্ডার সেভ রাখতে লগইন করুন' : 'Sign in to save points & orders'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveView('auth')}
              className="px-5 py-2.5 rounded-full bg-[#FF6B1A] text-white text-xs font-extrabold shadow-md cursor-pointer shrink-0"
            >
              {lang === 'bn' ? 'লগইন' : 'Login'}
            </button>
          </div>
        )}

        {/* 2. PenguPoints Card (Directly below profile card) */}
        {isLoggedIn && currentUser ? (
          <div className="bg-gradient-to-r from-amber-50 via-orange-50 to-amber-100 p-5 rounded-3xl border border-orange-200/60 shadow-[0_6px_24px_-6px_rgba(255,107,26,0.12)] relative overflow-hidden flex items-center justify-between gap-4">
            <div className="space-y-2 z-10 flex-1">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-amber-500 text-white flex items-center justify-center shadow-xs">
                  <Trophy className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs font-extrabold text-slate-800 tracking-wide">
                  {lang === 'bn' ? 'পেঙ্গুপয়েন্টস' : 'PenguPoints'}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                  {lang === 'bn' ? 'অ্যাক্টিভ' : 'Active'}
                </span>
              </div>

              <div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl font-black text-slate-900 font-mono tracking-tight">{userPoints}</span>
                  <span className="text-sm font-extrabold text-slate-700">{lang === 'bn' ? 'পয়েন্টস' : 'Points'}</span>
                </div>
              </div>

              {/* Progress bar */}
              <div className="space-y-1">
                <div className="w-full h-2 rounded-full bg-orange-200/70 overflow-hidden">
                  <div
                    className="h-full bg-[#FF6B1A] rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, (userPoints / 1000) * 100)}%` }}
                  />
                </div>
                <p className="text-[11px] font-bold text-slate-600">
                  {lang === 'bn'
                    ? `৳১০০ রিওয়ার্ড পেতে আর ${Math.max(0, 1000 - userPoints)} পয়েন্ট প্রয়োজন`
                    : `${Math.max(0, 1000 - userPoints)} more points to unlock ৳100 reward`}
                </p>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setActiveView('rewards')}
                  className="px-4 py-2 rounded-full bg-white hover:bg-orange-50 text-[#FF6B1A] text-xs font-extrabold shadow-xs inline-flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <span>{lang === 'bn' ? 'রিওয়ার্ডস দেখুন' : 'View Rewards'}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="shrink-0 z-10 hidden sm:block">
              <div className="w-24 h-24 rounded-full bg-white/80 p-2 shadow-inner flex items-center justify-center">
                <img
                  src={MASCOT_AVATAR_URL}
                  alt="PenguPoints"
                  className="w-full h-full object-contain scale-110"
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-gradient-to-r from-amber-50 via-orange-50 to-amber-100 p-5 rounded-3xl border border-orange-200/60 shadow-[0_6px_24px_-6px_rgba(255,107,26,0.12)] relative overflow-hidden flex items-center justify-between gap-4">
            <div className="space-y-2.5 z-10 flex-1">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-amber-500 text-white flex items-center justify-center shadow-xs">
                  <Trophy className="w-3.5 h-3.5" />
                </div>
                <span className="text-xs font-extrabold text-slate-800 tracking-wide">
                  {lang === 'bn' ? 'পেঙ্গুপয়েন্টস ও রিওয়ার্ডস' : 'PenguPoints & Rewards'}
                </span>
              </div>
              <p className="text-xs text-slate-600 font-medium">
                {lang === 'bn'
                  ? 'লগইন করুন এবং প্রতিটি অর্ডারে পেঙ্গুপয়েন্টস অর্জন করে ফ্রি ভাউচার ও ডিসকাউন্ট উপভোগ করুন।'
                  : 'Sign in to earn PenguPoints on every order and unlock free vouchers & discounts.'}
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setActiveView('auth');
                  }}
                  className="px-4 py-2 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold shadow-sm inline-flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <span>{lang === 'bn' ? 'লগইন বা সাইন আপ করুন' : 'Login / Register'}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="shrink-0 z-10 hidden sm:block">
              <div className="w-24 h-24 rounded-full bg-white/80 p-2 shadow-inner flex items-center justify-center">
                <img
                  src={MASCOT_AVATAR_URL}
                  alt="PenguPoints"
                  className="w-full h-full object-contain scale-110"
                />
              </div>
            </div>
          </div>
        )}

        {/* 3. Quick Access Icon Grid (4 columns, icon-only) */}
        <div className="grid grid-cols-4 gap-3">
          {/* 1. My Orders */}
          <button
            type="button"
            onClick={() => navigate('/orders')}
            className="relative bg-white p-4 rounded-2xl shadow-[0_4px_16px_-4px_rgba(15,23,42,0.06)] hover:shadow-[0_8px_20px_-4px_rgba(255,107,26,0.18)] transition-all flex flex-col items-center justify-center cursor-pointer group active:scale-95"
            title={lang === 'bn' ? 'আমার অর্ডারসমূহ' : 'My Orders'}
            aria-label="My Orders"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#FFF0E6] text-[#FF6B1A] flex items-center justify-center group-hover:scale-110 transition-transform">
              <Package className="w-6 h-6" />
            </div>
            {myOrdersCount > 0 && (
              <span className="absolute top-2 right-2 min-w-5 h-5 px-1 rounded-full bg-[#FF6B1A] text-white text-[10px] font-bold font-mono flex items-center justify-center shadow-xs animate-pulse">
                {myOrdersCount}
              </span>
            )}
          </button>

          {/* 2. Favorites */}
          <button
            type="button"
            onClick={() => navigate('/menu?favorites=true')}
            className="relative bg-white p-4 rounded-2xl shadow-[0_4px_16px_-4px_rgba(15,23,42,0.06)] hover:shadow-[0_8px_20px_-4px_rgba(244,63,94,0.18)] transition-all flex flex-col items-center justify-center cursor-pointer group active:scale-95"
            title={lang === 'bn' ? 'পছন্দের খাবার' : 'Favorites'}
            aria-label="Favorites"
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Heart className="w-6 h-6" />
            </div>
            {favoriteIds.length > 0 && (
              <span className="absolute top-2 right-2 min-w-5 h-5 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold font-mono flex items-center justify-center shadow-xs">
                {favoriteIds.length}
              </span>
            )}
          </button>

          {/* 3. Support */}
          <button
            type="button"
            onClick={() => setActiveView('support')}
            className="relative bg-white p-4 rounded-2xl shadow-[0_4px_16px_-4px_rgba(15,23,42,0.06)] hover:shadow-[0_8px_20px_-4px_rgba(6,182,212,0.18)] transition-all flex flex-col items-center justify-center cursor-pointer group active:scale-95"
            title={lang === 'bn' ? 'সাপোর্ট' : 'Support'}
            aria-label="Support"
          >
            <div className="w-12 h-12 rounded-2xl bg-cyan-50 text-cyan-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Headphones className="w-6 h-6" />
            </div>
          </button>

          {/* 4. Language */}
          <button
            type="button"
            onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
            className="relative bg-white p-4 rounded-2xl shadow-[0_4px_16px_-4px_rgba(15,23,42,0.06)] hover:shadow-[0_8px_20px_-4px_rgba(139,92,246,0.18)] transition-all flex flex-col items-center justify-center cursor-pointer group active:scale-95"
            title={lang === 'bn' ? 'ভাষা পরিবর্তন (Language)' : 'Switch Language'}
            aria-label="Language"
          >
            <div className="w-12 h-12 rounded-2xl bg-violet-50 text-violet-600 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Globe className="w-6 h-6" />
            </div>
            <span className="absolute bottom-1 px-1.5 rounded bg-violet-100 text-violet-700 text-[9px] font-bold font-mono">
              {lang.toUpperCase()}
            </span>
          </button>
        </div>

        {/* 4. Settings Menu (Simple vertical menu containing only Privacy Policy, Terms & Refund, About PenguFood) */}
        <div className="bg-white rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] overflow-hidden divide-y divide-slate-100">
          {/* Privacy Policy */}
          <button
            type="button"
            onClick={() => setActiveView('privacy_policy')}
            className="w-full px-5 py-4 flex items-center justify-between hover:bg-[#FAFAFC] transition-colors cursor-pointer text-left group"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <span className="text-sm font-extrabold text-slate-900">
                {lang === 'bn' ? 'প্রাইভেসি পলিসি' : 'Privacy Policy'}
              </span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 group-hover:translate-x-0.5 transition-transform" />
          </button>

          {/* Terms & Refund */}
          <button
            type="button"
            onClick={() => setActiveView('terms')}
            className="w-full px-5 py-4 flex items-center justify-between hover:bg-[#FAFAFC] transition-colors cursor-pointer text-left group"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-9 h-9 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <FileText className="w-4 h-4" />
              </div>
              <span className="text-sm font-extrabold text-slate-900">
                {lang === 'bn' ? 'শর্তাবলী ও রিফান্ড' : 'Terms & Refund'}
              </span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 group-hover:translate-x-0.5 transition-transform" />
          </button>

          {/* About PenguFood */}
          <button
            type="button"
            onClick={() => setActiveView('about_us')}
            className="w-full px-5 py-4 flex items-center justify-between hover:bg-[#FAFAFC] transition-colors cursor-pointer text-left group"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-9 h-9 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <Info className="w-4 h-4" />
              </div>
              <span className="text-sm font-extrabold text-slate-900">
                {lang === 'bn' ? 'পেঙ্গুফুড সম্পর্কে' : 'About PenguFood'}
              </span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>

        {/* Standalone Logout Button (When Logged In) */}
        {isLoggedIn && (
          <button
            type="button"
            onClick={logout}
            className="w-full py-3.5 px-5 rounded-2xl bg-red-50 hover:bg-red-100 text-red-600 text-xs sm:text-sm font-extrabold flex items-center justify-between transition-colors cursor-pointer shadow-xs group"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <LogOut className="w-4 h-4" />
              </div>
              <span>{lang === 'bn' ? 'লগআউট করুন' : 'Logout'}</span>
            </div>
            <ChevronRight className="w-4 h-4 text-red-400 group-hover:translate-x-0.5 transition-transform" />
          </button>
        )}
      </div>
    </div>
  );
};
