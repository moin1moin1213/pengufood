import {
  ArrowLeft,
  Bike,
  Camera,
  CheckCircle2,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  FileText,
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
  Store as StoreIcon,
  Trash2,
  User,
  UserPlus,
  UtensilsCrossed,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Logo } from '../../components/common/Logo';
import { openLiveSupportChat } from '../../components/customer/LiveSupportWidget';
import { useAuth } from '../../context/AuthContext';
import { useFavorites } from '../../context/FavoritesContext';
import { useLanguage } from '../../context/LanguageContext';
import { MATHBARIA_DELIVERY_AREAS, Store, subscribeToStore } from '../../services/store';
import { RESTAURANT_SESSION_KEY } from '../restaurant/RestaurantAuthPage';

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
  | 'support';

export const ProfilePage: React.FC<ProfilePageProps> = ({ navigate }) => {
  const { lang, setLang, t } = useLanguage();
  const {
    currentUser,
    isLoggedIn,
    loginCustomer,
    registerCustomer,
    changeCustomerPassword,
    syncResetCustomerPasswordLocal,
    logout,
    updateCurrentUser,
  } = useAuth();
  const { favoriteIds } = useFavorites();
  const [tick, setTick] = useState(0);

  const loggedInRestaurant = useMemo(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(RESTAURANT_SESSION_KEY);
        if (raw) return JSON.parse(raw);
      } catch {
        // ignore
      }
    }
    return null;
  }, [tick]);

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

  // Profile edit state when logged in (NEVER stores or pre-fills any password)
  const [editName, setEditName] = useState(currentUser?.full_name || '');
  const [editPhone, setEditPhone] = useState(currentUser?.phone || '');
  const [editAddress, setEditAddress] = useState(currentUser?.address || '');
  const [editArea, setEditArea] = useState(
    currentUser?.delivery_area || defaultAreaName
  );
  const [editAvatar, setEditAvatar] = useState(currentUser?.avatar_url || '');
  const [savedSuccess, setSavedSuccess] = useState(false);

  // One-way password change panel inside Edit Profile
  const [showChangePasswordForm, setShowChangePasswordForm] = useState(false);
  const [curPasswordInput, setCurPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmNewPasswordInput, setConfirmNewPasswordInput] = useState('');
  const [showCurPassToggle, setShowCurPassToggle] = useState(false);
  const [showNewPassToggle, setShowNewPassToggle] = useState(false);
  const [passwordChangeLoading, setPasswordChangeLoading] = useState(false);
  const [passwordChangeFeedback, setPasswordChangeFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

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

      // Always require fresh login after Forgot Password reset
      if (isLoggedIn) {
        logout();
      }
      setPhone(resetPhone);
      setPassword('');
      setAuthMode('login');
      setErrorMsg('');
      setAuthSuccessMsg(
        lang === 'bn'
          ? 'পাসওয়ার্ড সফলভাবে রিসেট হয়েছে (One-Way Encrypted)! এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।'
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

  const handleChangeCustomerPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordChangeFeedback(null);
    if (newPasswordInput.trim().length < 4) {
      setPasswordChangeFeedback({
        type: 'error',
        text:
          lang === 'bn'
            ? 'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।'
            : 'New password must be at least 4 characters.',
      });
      return;
    }
    if (newPasswordInput.trim() !== confirmNewPasswordInput.trim()) {
      setPasswordChangeFeedback({
        type: 'error',
        text:
          lang === 'bn'
            ? 'নতুন পাসওয়ার্ড এবং কনফার্ম পাসওয়ার্ড মিলছে না।'
            : 'New password and confirm password do not match.',
      });
      return;
    }

    setPasswordChangeLoading(true);
    try {
      const res = await changeCustomerPassword(curPasswordInput, newPasswordInput);
      if (!res.success) {
        setPasswordChangeFeedback({
          type: 'error',
          text: formatAuthError(
            res.message,
            'পাসওয়ার্ড পরিবর্তন করা যায়নি।',
            'Failed to change password.'
          ),
        });
        return;
      }

      setCurPasswordInput('');
      setNewPasswordInput('');
      setConfirmNewPasswordInput('');
      setPasswordChangeFeedback({
        type: 'success',
        text:
          lang === 'bn'
            ? 'পাসওয়ার্ড নিরাপদে (One-Way Encrypted) আপডেট হয়েছে! এই পাসওয়ার্ড আর কেউ দেখতে পারবে না।'
            : 'Password updated securely (One-Way Encrypted).',
      });
    } finally {
      setPasswordChangeLoading(false);
    }
  };

  // ============================================================================
  // SUB-VIEW 1: EDIT PROFILE SCREEN
  // ============================================================================
  if (activeView === 'edit_profile' && isLoggedIn && currentUser) {
    return (
      <div className="min-h-screen bg-slate-50/80 pb-24 md:pb-16 pt-4 sm:pt-6">
        <div className="max-w-xl mx-auto px-4 sm:px-6 space-y-5">
          {/* Top Navigation Bar */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveView('main')}
              className="w-10 h-10 rounded-xl bg-white border border-slate-200/90 flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] hover:border-[#FF6B1A] shadow-2xs transition-colors cursor-pointer"
              aria-label="Back to Profile"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-[#202124]">
                {lang === 'bn' ? 'প্রোফাইল এডিট করুন' : 'Edit Profile'}
              </h1>
              <p className="text-xs text-slate-500">
                {lang === 'bn'
                  ? 'আপনার ছবি, নাম, মোবাইল নম্বর ও ঠিকানা পরিবর্তন করুন'
                  : 'Update your photo, name, phone & delivery address'}
              </p>
            </div>
          </div>

          {/* Edit Form Card */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-6">
            {/* Avatar Photo Editor */}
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

                {/* Camera / Pencil Badge on Profile Image */}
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
                {editAvatar && (
                  <button
                    type="button"
                    onClick={() => setEditAvatar('')}
                    className="text-xs font-semibold text-red-500 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>{lang === 'bn' ? 'মুছুন' : 'Remove'}</span>
                  </button>
                )}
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
                  {lang === 'bn'
                    ? 'ডিফল্ট ডেলিভারি এলাকা'
                    : 'Default Delivery Area'}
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
                  {lang === 'bn'
                    ? 'পূর্ণ ডেলিভারি ঠিকানা (বাসা/রোড/ল্যান্ডমার্ক)'
                    : 'Full Delivery Address (House/Road/Landmark)'}
                </label>
                <textarea
                  rows={3}
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  placeholder={
                    lang === 'bn'
                      ? 'আপনার বাসার ঠিকানা বা পরিচিত ল্যান্ডমার্ক লিখুন...'
                      : 'Enter your detailed delivery address...'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>

              <div className="pt-2 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveView('main')}
                  className="flex-1 py-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                >
                  {lang === 'bn' ? 'বাতিল করুন' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="flex-2 py-3 px-6 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'পরিবর্তন সেভ করুন' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* One-Way Password Security Card (Never reveals stored password) */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    {lang === 'bn' ? 'পাসওয়ার্ড নিরাপত্তা (One-Way)' : 'Password Security (One-Way)'}
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {lang === 'bn'
                      ? 'ডাটাবেজে সেভ হওয়ার পর পাসওয়ার্ড একমুখী (One-Way) এনক্রিপ্টেড থাকে — কেউ দেখতে পারবে না।'
                      : 'Stored as a one-way cryptographic hash. Nobody can view your password.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <div>
                <span className="block text-[10px] font-semibold text-slate-500">
                  {lang === 'bn' ? 'সংরক্ষিত পাসওয়ার্ড' : 'Stored Password'}
                </span>
                <span className="font-mono text-sm tracking-widest font-bold text-slate-700 select-none">
                  ••••••••••••
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setPasswordChangeFeedback(null);
                    setShowChangePasswordForm((v) => !v);
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold transition-colors cursor-pointer"
                >
                  {showChangePasswordForm
                    ? lang === 'bn'
                      ? 'বন্ধ করুন'
                      : 'Close'
                    : lang === 'bn'
                    ? 'পাসওয়ার্ড পরিবর্তন'
                    : 'Change Password'}
                </button>
                <button
                  type="button"
                  onClick={() => openForgotPasswordFlow(currentUser.phone)}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#FF6B1A] text-xs font-bold transition-colors cursor-pointer"
                >
                  {lang === 'bn' ? 'OTP দিয়ে রিসেট' : 'Reset via OTP'}
                </button>
              </div>
            </div>

            {showChangePasswordForm && (
              <form onSubmit={handleChangeCustomerPasswordSubmit} className="space-y-3 pt-1">
                {passwordChangeFeedback && (
                  <div
                    className={`p-3 rounded-xl text-xs font-bold ${
                      passwordChangeFeedback.type === 'success'
                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border border-rose-200 text-rose-700'
                    }`}
                  >
                    {passwordChangeFeedback.text}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'bn' ? 'বর্তমান পাসওয়ার্ড *' : 'Current Password *'}
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type={showCurPassToggle ? 'text' : 'password'}
                      required
                      value={curPasswordInput}
                      onChange={(e) => setCurPasswordInput(e.target.value)}
                      placeholder={lang === 'bn' ? 'আপনার বর্তমান পাসওয়ার্ড' : 'Current password'}
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurPassToggle((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showCurPassToggle ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {lang === 'bn' ? 'নতুন পাসওয়ার্ড *' : 'New Password *'}
                    </label>
                    <div className="relative">
                      <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        type={showNewPassToggle ? 'text' : 'password'}
                        required
                        minLength={4}
                        value={newPasswordInput}
                        onChange={(e) => setNewPasswordInput(e.target.value)}
                        placeholder={lang === 'bn' ? 'কমপক্ষে ৪ অক্ষর' : 'Min 4 characters'}
                        className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassToggle((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showNewPassToggle ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {lang === 'bn' ? 'নতুন পাসওয়ার্ড নিশ্চিত *' : 'Confirm Password *'}
                    </label>
                    <input
                      type={showNewPassToggle ? 'text' : 'password'}
                      required
                      minLength={4}
                      value={confirmNewPasswordInput}
                      onChange={(e) => setConfirmNewPasswordInput(e.target.value)}
                      placeholder={lang === 'bn' ? 'পুনরায় লিখুন' : 'Repeat password'}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={passwordChangeLoading}
                  className="w-full min-h-[44px] py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-extrabold transition-colors cursor-pointer"
                >
                  {passwordChangeLoading
                    ? lang === 'bn'
                      ? 'আপডেট হচ্ছে...'
                      : 'Updating...'
                    : lang === 'bn'
                    ? 'নতুন পাসওয়ার্ড সেভ করুন'
                    : 'Update Password'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SUB-VIEW 1B: FORGOT PASSWORD VIA SMS OTP
  // ============================================================================
  if (activeView === 'forgot_password') {
    return (
      <div className="min-h-screen bg-slate-50/80 pb-24 md:pb-16 pt-4 sm:pt-6">
        <div className="max-w-md mx-auto px-4 sm:px-6 space-y-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveView(isLoggedIn ? 'edit_profile' : 'auth')}
              className="w-10 h-10 rounded-xl bg-white border border-slate-200/90 flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] hover:border-[#FF6B1A] shadow-2xs transition-colors cursor-pointer"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-[#202124]">
                {lang === 'bn' ? 'পাসওয়ার্ড রিসেট (SMS OTP)' : 'Reset Password (SMS OTP)'}
              </h1>
              <p className="text-xs text-slate-500">
                {lang === 'bn'
                  ? 'মোবাইলে OTP কোড দিয়ে নতুন পাসওয়ার্ড সেট করুন'
                  : 'Verify your mobile via SMS OTP to set a new password'}
              </p>
            </div>
          </div>

          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
              <div className="w-11 h-11 rounded-2xl bg-orange-100/80 text-[#FF6B1A] flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                  {resetStep === 'phone'
                    ? lang === 'bn'
                      ? 'ধাপ ১: মোবাইল নম্বর দিন'
                      : 'Step 1: Enter Mobile Number'
                    : resetStep === 'otp'
                    ? lang === 'bn'
                      ? 'ধাপ ২: OTP কোড যাচাই'
                      : 'Step 2: Verify OTP Code'
                    : lang === 'bn'
                    ? 'ধাপ ৩: নতুন পাসওয়ার্ড সেট'
                    : 'Step 3: Set New Password'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {resetStep === 'phone'
                    ? lang === 'bn'
                      ? 'আপনার নিবন্ধিত নম্বরে ৬ ডিজিটের ওটিপি এসএমএস পাঠানো হবে'
                      : 'We will send a 6-digit SMS OTP to your registered phone'
                    : resetStep === 'otp'
                    ? `${resetPhone} ${lang === 'bn' ? 'নম্বরে পাঠানো ৬ ডিজিটের কোডটি লিখুন' : 'OTP sent'}`
                    : lang === 'bn'
                    ? 'নতুন পাসওয়ার্ড সেভ করে পুনরায় লগইন করুন'
                    : 'Save your new password and log in again'}
                </p>
              </div>
            </div>

            {resetNotice && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{resetNotice}</span>
              </div>
            )}

            {resetError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                {resetError}
              </div>
            )}

            {resetStep === 'phone' && (
              <form onSubmit={handleSendCustomerOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {lang === 'bn' ? 'নিবন্ধিত মোবাইল নাম্বার *' : 'Registered Mobile Number *'}
                  </label>
                  <div className="relative">
                    <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="tel"
                      required
                      value={resetPhone}
                      onChange={(e) => setResetPhone(e.target.value)}
                      placeholder="01712345678"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={resetLoading}
                  className="w-full min-h-[44px] py-3 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold transition-all cursor-pointer"
                >
                  {resetLoading
                    ? lang === 'bn'
                      ? 'ওটিপি পাঠানো হচ্ছে...'
                      : 'Sending OTP...'
                    : lang === 'bn'
                    ? 'ওটিপি (OTP) পাঠান'
                    : 'Send OTP'}
                </button>
              </form>
            )}

            {resetStep === 'otp' && (
              <form onSubmit={handleVerifyCustomerOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {lang === 'bn' ? '৬ ডিজিটের ওটিপি কোড লিখুন *' : 'Enter 6-Digit OTP Code *'}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    maxLength={6}
                    value={resetOtp}
                    onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    className="w-full px-3.5 py-3 rounded-xl border border-slate-200 bg-slate-50 text-center tracking-[0.35em] text-lg font-mono font-extrabold focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={resetLoading}
                  className="w-full min-h-[44px] py-3 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold transition-all cursor-pointer"
                >
                  {resetLoading
                    ? lang === 'bn'
                      ? 'যাচাই হচ্ছে...'
                      : 'Verifying...'
                    : lang === 'bn'
                    ? 'ওটিপি যাচাই করুন'
                    : 'Verify OTP'}
                </button>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setResetStep('phone');
                      setResetError('');
                    }}
                    className="text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
                  >
                    ← {lang === 'bn' ? 'নম্বর পরিবর্তন' : 'Change number'}
                  </button>
                  <button
                    type="button"
                    disabled={resetLoading || resetResendCooldown > 0}
                    onClick={() => void handleSendCustomerOtp()}
                    className="text-[#FF6B1A] font-bold disabled:text-slate-400 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>
                      {resetResendCooldown > 0
                        ? `${resetResendCooldown}s`
                        : lang === 'bn'
                        ? 'আবার ওটিপি পাঠান'
                        : 'Resend OTP'}
                    </span>
                  </button>
                </div>
              </form>
            )}

            {resetStep === 'new_password' && (
              <form onSubmit={handleCompleteCustomerResetPassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {lang === 'bn' ? 'নতুন পাসওয়ার্ড *' : 'New Password *'}
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type={showResetNewPassword ? 'text' : 'password'}
                      required
                      minLength={4}
                      value={resetNewPassword}
                      onChange={(e) => setResetNewPassword(e.target.value)}
                      placeholder={lang === 'bn' ? 'কমপক্ষে ৪ অক্ষরের পাসওয়ার্ড' : 'At least 4 characters'}
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetNewPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showResetNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {lang === 'bn' ? 'পাসওয়ার্ড নিশ্চিত করুন *' : 'Confirm New Password *'}
                  </label>
                  <input
                    type={showResetNewPassword ? 'text' : 'password'}
                    required
                    minLength={4}
                    value={resetConfirmPassword}
                    onChange={(e) => setResetConfirmPassword(e.target.value)}
                    placeholder={lang === 'bn' ? 'পুনরায় পাসওয়ার্ড লিখুন' : 'Repeat password'}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={resetLoading}
                  className="w-full min-h-[44px] py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold transition-all cursor-pointer"
                >
                  {resetLoading
                    ? lang === 'bn'
                      ? 'সংরক্ষণ হচ্ছে...'
                      : 'Saving...'
                    : lang === 'bn'
                    ? 'নতুন পাসওয়ার্ড সেভ করুন ও লগইন করুন'
                    : 'Save New Password & Login'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SUB-VIEW 2: PRIVACY POLICY SCREEN
  // ============================================================================
  if (activeView === 'privacy_policy') {
    return (
      <div className="min-h-screen bg-slate-50/80 pb-24 md:pb-16 pt-4 sm:pt-6">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 space-y-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveView('main')}
              className="w-10 h-10 rounded-xl bg-white border border-slate-200/90 flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] shadow-2xs cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-[#202124]">
                {lang === 'bn' ? 'প্রাইভেসি পলিসি' : 'Privacy Policy'}
              </h1>
              <p className="text-xs text-slate-500">
                {lang === 'bn'
                  ? 'আপনার ব্যক্তিগত তথ্যের নিরাপত্তা ও গোপনীয়তা নীতিমালা'
                  : 'How PenguFood protects and uses your information'}
              </p>
            </div>
          </div>

          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-5 text-xs sm:text-sm text-slate-600 leading-relaxed">
            <div className="flex items-center gap-3 p-3.5 rounded-xl bg-orange-50/80 border border-orange-200/80 text-slate-800">
              <ShieldCheck className="w-6 h-6 text-[#FF6B1A] shrink-0" />
              <p className="text-xs font-semibold">
                {lang === 'bn'
                  ? 'পেঙ্গুফুড গ্রাহকদের ব্যক্তিগত তথ্যের সর্বোচ্চ গোপনীয়তা ও সুরক্ষা নিশ্চিত করতে অঙ্গীকারবদ্ধ।'
                  : 'PenguFood is committed to protecting the privacy and security of all our customers.'}
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                {lang === 'bn' ? '১. আমরা কী কী তথ্য সংগ্রহ করি?' : '1. Information We Collect'}
              </h3>
              <p>
                {lang === 'bn'
                  ? 'আপনার খাবারের অর্ডার সঠিকভাবে ডেলিভারি করার জন্য আমরা কেবলমাত্র প্রয়োজনীয় তথ্য যেমন: আপনার নাম, সচল মোবাইল নম্বর, ডেলিভারি এলাকা ও বাসার ঠিকানা এবং অর্ডারের বিবরণ সংরক্ষণ করি।'
                  : 'To fulfill your food orders accurately, we collect only essential information: your full name, mobile phone number, delivery address, and order history.'}
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                {lang === 'bn' ? '২. তথ্যের ব্যবহার' : '2. How We Use Your Data'}
              </h3>
              <ul className="list-disc pl-5 space-y-1">
                <li>
                  {lang === 'bn'
                    ? 'রেস্তোরাঁ থেকে খাবার প্রস্তুত এবং ডেলিভারি রাইডারের মাধ্যমে আপনার ঠিকানায় পৌঁছে দেওয়া।'
                    : 'Preparing your order at partner restaurants and delivering it to your doorstep.'}
                </li>
                <li>
                  {lang === 'bn'
                    ? 'অর্ডার কনফার্মেশন ও ডেলিভারি আপডেট জানাতে ফোনে বা হোয়াটসঅ্যাপে যোগাযোগ করা।'
                    : 'Sending order confirmations and live delivery updates via phone or WhatsApp.'}
                </li>
                <li>
                  {lang === 'bn'
                    ? 'পরবর্তী অর্ডারে দ্রুত চেকআউটের জন্য আপনার নাম ও ঠিকানা সেভ রাখা।'
                    : 'Saving your delivery details for faster one-tap checkout on future orders.'}
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                {lang === 'bn' ? '৩. তথ্যের সুরক্ষা ও গোপনীয়তা' : '3. Data Protection & Sharing'}
              </h3>
              <p>
                {lang === 'bn'
                  ? 'আপনার মোবাইল নম্বর বা ব্যক্তিগত তথ্য কখনোই কোনো তৃতীয় পক্ষের কাছে বিক্রি বা বিজ্ঞাপনের কাজে শেয়ার করা হয় না। কেবলমাত্র আপনার অর্ডারটি পৌঁছে দেওয়ার জন্য নির্ধারিত ডেলিভারি রাইডার আপনার নাম, ঠিকানা ও ফোন নম্বর দেখতে পান।'
                  : 'We never sell or rent your personal data to third parties. Only the assigned delivery rider and partner restaurant receive the minimum details required to fulfill your order.'}
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                {lang === 'bn' ? '৪. একাউন্ট ও তথ্য নিয়ন্ত্রণ' : '4. Account & Data Control'}
              </h3>
              <p>
                {lang === 'bn'
                  ? 'আপনি যেকোনো সময় "প্রোফাইল এডিট" অপশন থেকে আপনার নাম, ছবি, ঠিকানা বা পাসওয়ার্ড পরিবর্তন করতে পারেন অথবা আমাদের হেল্পলাইনে যোগাযোগ করে আপনার একাউন্ট তথ্য মুছে ফেলার অনুরোধ করতে পারেন।'
                  : 'You can update your profile photo, name, phone number, or address anytime via Edit Profile, or request account deletion by contacting our support team.'}
              </p>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-100">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                {lang === 'bn' ? '৫. অর্ডার ও রিফান্ড শর্তাবলী' : '5. Order & Refund Guidelines'}
              </h3>
              <p>
                {lang === 'bn'
                  ? 'রেস্তোরাঁয় খাবার প্রস্তুত শুরু হয়ে গেলে অর্ডার বাতিল করা সম্ভব নয়। ডেলিভারির সময় ভুল আইটেম বা খাবারের মানে কোনো ত্রুটি থাকলে খাবার গ্রহণের ১৫ মিনিটের মধ্যে আমাদের হটলাইনে জানালে দ্রুত সমাধান বা রিফান্ডের ব্যবস্থা করা হবে।'
                  : 'Once food preparation begins, orders cannot be cancelled. If you receive an incorrect or damaged item, please contact our hotline within 15 minutes of delivery for immediate replacement or resolution.'}
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-400">
              {lang === 'bn'
                ? 'সর্বশেষ আপডেট: ২০২৬ • পেঙ্গুফুড'
                : 'Last Updated: 2026 • PenguFood'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SUB-VIEW 3: ABOUT PENGUFOOD SCREEN
  // ============================================================================
  if (activeView === 'about_us') {
    return (
      <div className="min-h-screen bg-slate-50/80 pb-24 md:pb-16 pt-4 sm:pt-6">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 space-y-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveView('main')}
              className="w-10 h-10 rounded-xl bg-white border border-slate-200/90 flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] shadow-2xs cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-[#202124]">
                {lang === 'bn' ? 'পেঙ্গুফুড সম্পর্কে' : 'About PenguFood'}
              </h1>
              <p className="text-xs text-slate-500">
                {lang === 'bn'
                  ? 'আপনার শহরের নির্ভরযোগ্য ও দ্রুততম অনলাইন ফুড ডেলিভারি প্ল্যাটফর্ম'
                  : 'Fast & reliable multi-zone online food delivery service'}
              </p>
            </div>
          </div>

          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-5 text-xs sm:text-sm text-slate-600 leading-relaxed">
            <div className="flex flex-col items-center text-center p-4 rounded-2xl bg-gradient-to-br from-orange-50 to-amber-50/60 border border-orange-100">
              <Logo size="md" showTagline />
              <p className="mt-3 text-xs sm:text-sm font-bold text-slate-800 max-w-md">
                {lang === 'bn'
                  ? '“ঘরে বসেই সেরা রেস্তোরাঁর গরম ও সুস্বাদু খাবার আপনার দরজায় পৌঁছে দেওয়াই আমাদের লক্ষ্য।”'
                  : '“Delivering hot, fresh meals from the best restaurants straight to your doorstep.”'}
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                {lang === 'bn' ? 'আমাদের গল্প ও উদ্দেশ্য' : 'Our Mission'}
              </h3>
              <p>
                {lang === 'bn'
                  ? 'পেঙ্গুফুড একটি আধুনিক অনলাইন ফুড ডেলিভারি সার্ভিস। আপনার প্রিয় রেস্তোরাঁর বিরিয়ানি, বার্গার, পিৎজা, ফাস্টফুড কিংবা ঐতিহ্যবাহী খাবার এখন ঘরে বা অফিসে বসেই কয়েক ক্লিকে অর্ডার করতে পারবেন।'
                  : 'PenguFood is a modern digital food delivery platform connecting food lovers with top-rated restaurants, cloud kitchens, and cafes.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70">
                <Clock className="w-5 h-5 text-[#FF6B1A] mb-1.5" />
                <h4 className="font-bold text-slate-900 text-xs">
                  {lang === 'bn' ? 'দ্রুত ডেলিভারি' : 'Fast Delivery'}
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {lang === 'bn'
                    ? 'সকাল ৯টা থেকে রাত ১০টা পর্যন্ত নিরবচ্ছিন্ন সার্ভিস'
                    : '9:00 AM to 10:00 PM daily express delivery'}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70">
                <Sparkles className="w-5 h-5 text-[#FF6B1A] mb-1.5" />
                <h4 className="font-bold text-slate-900 text-xs">
                  {lang === 'bn' ? 'সেরা মানের রেস্তোরাঁ' : 'Top Restaurants'}
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {lang === 'bn'
                    ? 'যাচাইকৃত ও মানসম্মত রেস্তোরাঁর তাজা খাবার'
                    : 'Verified kitchens & hygienic preparation'}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70">
                <ShieldCheck className="w-5 h-5 text-[#FF6B1A] mb-1.5" />
                <h4 className="font-bold text-slate-900 text-xs">
                  {lang === 'bn' ? 'ক্যাশ অন ডেলিভারি' : 'Cash on Delivery'}
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {lang === 'bn'
                    ? 'খাবার হাতে পেয়ে মূল্য পরিশোধের সুবিধা'
                    : 'Pay conveniently in cash when your food arrives'}
                </p>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
              <h4 className="text-xs font-extrabold text-slate-800">
                {lang === 'bn' ? 'যোগাযোগ ও হটলাইন' : 'Contact & Hotline'}
              </h4>
              <p className="text-xs text-slate-600">
                📞 {lang === 'bn' ? 'হটলাইন:' : 'Hotline:'}{' '}
                <a href={`tel:${hotlineNumber}`} className="font-mono font-bold text-[#FF6B1A]">
                  {hotlineNumber}
                </a>
              </p>
              <p className="text-xs text-slate-600">
                💬 {lang === 'bn' ? 'হোয়াটসঅ্যাপ:' : 'WhatsApp:'}{' '}
                <span className="font-mono font-bold text-emerald-600">{whatsappNumber}</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SUB-VIEW 4: TERMS & CONDITIONS SCREEN
  // ============================================================================
  if (activeView === 'terms') {
    return (
      <div className="min-h-screen bg-slate-50/80 pb-24 md:pb-16 pt-4 sm:pt-6">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 space-y-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveView('main')}
              className="w-10 h-10 rounded-xl bg-white border border-slate-200/90 flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] shadow-2xs cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-[#202124]">
                {lang === 'bn' ? 'শর্তাবলী ও রিফান্ড নীতিমালা' : 'Terms & Refund Policy'}
              </h1>
              <p className="text-xs text-slate-500">
                {lang === 'bn'
                  ? 'অর্ডার, ডেলিভারি ও বাতিল সংক্রান্ত নিয়মাবলী'
                  : 'Order, delivery, and cancellation guidelines'}
              </p>
            </div>
          </div>

          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
            <div className="space-y-1.5">
              <h3 className="text-sm font-extrabold text-slate-900">
                {lang === 'bn' ? '১. অর্ডার কনফার্মেশন' : '1. Order Confirmation'}
              </h3>
              <p>
                {lang === 'bn'
                  ? 'অর্ডার প্লেস করার পর আমাদের টিম বা স্বয়ংক্রিয় সিস্টেমের মাধ্যমে অর্ডারটি যাচাই করা হয়। রেস্তোরাঁয় খাবার প্রস্তুত শুরু হয়ে গেলে অর্ডার বাতিল করা সম্ভব নয়।'
                  : 'Once an order is placed and preparation begins at the restaurant, it cannot be cancelled.'}
              </p>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-sm font-extrabold text-slate-900">
                {lang === 'bn' ? '২. ডেলিভারি সময় ও চার্জ' : '2. Delivery Time & Fee'}
              </h3>
              <p>
                {lang === 'bn'
                  ? 'সাধারণত ৩০–৪৫ মিনিটের মধ্যে খাবার পৌঁছে দেওয়া হয়। আবহাওয়া বা দূরত্বের কারণে সময় কিছুটা পরিবর্তন হতে পারে। এলাকাভেদে নির্ধারিত ডেলিভারি চার্জ চেকআউট পেজে প্রদর্শিত হয়।'
                  : 'Standard delivery takes 30–45 minutes depending on distance and weather conditions. Area-based delivery charges are shown transparently at checkout.'}
              </p>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-sm font-extrabold text-slate-900">
                {lang === 'bn' ? '৩. খাবার পরিবর্তন বা অভিযোগ' : '3. Replacement & Quality Issues'}
              </h3>
              <p>
                {lang === 'bn'
                  ? 'ডেলিভারির সময় ভুল আইটেম বা খাবারের মানে কোনো ত্রুটি থাকলে ডেলিভারি রাইডার উপস্থিত থাকা অবস্থায় বা খাবার গ্রহণের ১৫ মিনিটের মধ্যে আমাদের হটলাইনে জানালে দ্রুত সমাধান করা হবে।'
                  : 'If you receive an incorrect or damaged item, please report it to our hotline within 15 minutes of delivery for immediate resolution.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SUB-VIEW 5: HELP & SUPPORT SCREEN
  // ============================================================================
  if (activeView === 'support') {
    return (
      <div className="min-h-screen bg-slate-50/80 pb-24 md:pb-16 pt-4 sm:pt-6">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 space-y-5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveView('main')}
              className="w-10 h-10 rounded-xl bg-white border border-slate-200/90 flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] shadow-2xs cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-[#202124]">
                {lang === 'bn' ? 'হেল্প ও কাস্টমার সাপোর্ট' : 'Help & Customer Support'}
              </h1>
              <p className="text-xs text-slate-500">
                {lang === 'bn'
                  ? 'যেকোনো প্রয়োজনে সরাসরি আমাদের সাথে কথা বলুন'
                  : 'Get instant assistance with your orders'}
              </p>
            </div>
          </div>

          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
            <p className="text-xs sm:text-sm text-slate-600">
              {lang === 'bn'
                ? 'অর্ডার ট্র্যাকিং, রেস্তোরাঁ পার্টনারশিপ বা যেকোনো জিজ্ঞাসায় সকাল ৯টা থেকে রাত ১০টা পর্যন্ত আমাদের কাস্টমার কেয়ারে যোগাযোগ করুন:'
                : 'Need help with an order or want to partner with us? Reach out between 9:00 AM and 10:00 PM:'}
            </p>

            <button
              type="button"
              onClick={() => openLiveSupportChat()}
              className="w-full p-4 rounded-xl bg-gradient-to-r from-[#FF6B1A] to-orange-500 hover:from-[#e55a0d] hover:to-orange-600 text-white flex items-center justify-between gap-3.5 transition-all shadow-sm cursor-pointer"
            >
              <div className="flex items-center gap-3.5 text-left">
                <div className="w-11 h-11 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0">
                  <Headphones className="w-5 h-5" />
                </div>
                <div>
                  <span className="block text-sm font-extrabold">
                    {lang === 'bn' ? 'লাইভ চ্যাট সাপোর্ট শুরু করুন' : 'Start Live Support Chat'}
                  </span>
                  <span className="block text-[11px] text-orange-50">
                    {lang === 'bn'
                      ? 'অ্যাপের ভেতর থেকেই সরাসরি সাপোর্ট টিমের সাথে কথা বলুন'
                      : 'Chat directly with our support team in real time'}
                  </span>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 shrink-0" />
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <a
                href={`tel:${hotlineNumber}`}
                className="p-4 rounded-xl bg-orange-50 hover:bg-orange-100/80 border border-orange-200 flex items-center gap-3.5 transition-colors"
              >
                <div className="w-11 h-11 rounded-xl bg-[#FF6B1A] text-white flex items-center justify-center shrink-0">
                  <Phone className="w-5 h-5" />
                </div>
                <div>
                  <span className="block text-[11px] font-bold text-slate-500">
                    {lang === 'bn' ? 'সরাসরি কল করুন' : 'Direct Call'}
                  </span>
                  <span className="text-sm font-extrabold font-mono text-slate-900">
                    {hotlineNumber}
                  </span>
                </div>
              </a>

              <a
                href={`https://wa.me/88${whatsappNumber.replace(/\D/g, '')}`}
                target="_blank"
                rel="noreferrer"
                className="p-4 rounded-xl bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200 flex items-center gap-3.5 transition-colors"
              >
                <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <div>
                  <span className="block text-[11px] font-bold text-slate-500">
                    {lang === 'bn' ? 'হোয়াটসঅ্যাপ মেসেজ' : 'WhatsApp Chat'}
                  </span>
                  <span className="text-sm font-extrabold font-mono text-slate-900">
                    {whatsappNumber}
                  </span>
                </div>
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // SUB-VIEW 6: DEDICATED LOGIN & SIGN-UP SCREEN
  // ============================================================================
  if (activeView === 'auth' && !isLoggedIn) {
    return (
      <div className="min-h-screen bg-slate-50/80 pb-24 md:pb-16 pt-4 sm:pt-6">
        <div className="max-w-md mx-auto px-4 sm:px-6 space-y-4">
          {/* Top Navigation Bar */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setActiveView('main');
                if (typeof window !== 'undefined' && window.location.pathname !== '/profile') {
                  navigate('/profile');
                }
              }}
              className="w-10 h-10 rounded-xl bg-white border border-slate-200/90 flex items-center justify-center text-slate-700 hover:text-[#FF6B1A] hover:border-[#FF6B1A] shadow-2xs transition-colors cursor-pointer"
              aria-label="Back to Profile"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-[#202124]">
                {authMode === 'login'
                  ? lang === 'bn'
                    ? 'লগইন করুন'
                    : 'Customer Login'
                  : lang === 'bn'
                  ? 'নতুন একাউন্ট খুলুন'
                  : 'Create Account'}
              </h1>
              <p className="text-xs text-slate-500">
                {lang === 'bn'
                  ? 'অর্ডার হিস্ট্রি ও ফেভারিট খাবার স্থায়ীভাবে সেভ রাখুন'
                  : 'Save your order history & favorites permanently'}
              </p>
            </div>
          </div>

          {/* Dedicated Login & Sign-Up Form Card */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-orange-100/80 text-[#FF6B1A] flex items-center justify-center shrink-0">
                {authMode === 'login' ? (
                  <LogIn className="w-5 h-5" />
                ) : (
                  <UserPlus className="w-5 h-5" />
                )}
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[#202124]">
                  {authMode === 'login'
                    ? lang === 'bn'
                      ? 'আপনার একাউন্টে প্রবেশ করুন'
                      : 'Sign in to your account'
                    : lang === 'bn'
                    ? 'ফ্রি একাউন্ট রেজিস্ট্রেশন'
                    : 'Register a new account'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {authMode === 'login'
                    ? lang === 'bn'
                      ? 'মোবাইল নম্বর ও পাসওয়ার্ড দিয়ে লগইন করুন'
                      : 'Enter your mobile number and password'
                    : lang === 'bn'
                    ? 'নাম, মোবাইল নম্বর ও পাসওয়ার্ড দিয়ে সাইন আপ করুন'
                    : 'Sign up with your name, mobile number & password'}
                </p>
              </div>
            </div>

            {/* Login / Sign Up Switcher Tabs */}
            <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setErrorMsg('');
                }}
                className={`py-2.5 rounded-lg transition-all cursor-pointer ${
                  authMode === 'login' ? 'bg-white text-[#FF6B1A] shadow-2xs' : 'text-slate-600'
                }`}
              >
                {lang === 'bn' ? 'লগইন' : 'Login'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setErrorMsg('');
                }}
                className={`py-2.5 rounded-lg transition-all cursor-pointer ${
                  authMode === 'signup' ? 'bg-white text-[#FF6B1A] shadow-2xs' : 'text-slate-600'
                }`}
              >
                {lang === 'bn' ? 'সাইন আপ' : 'Sign Up'}
              </button>
            </div>

            {authSuccessMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{authSuccessMsg}</span>
              </div>
            )}

            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold leading-relaxed">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-3">
              {authMode === 'signup' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'bn' ? 'আপনার নাম *' : 'Full Name *'}
                  </label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={lang === 'bn' ? 'আপনার নাম' : 'Your Name'}
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {lang === 'bn' ? 'আপনার মোবাইল নাম্বার *' : 'Mobile Number *'}
                </label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={lang === 'bn' ? 'আপনার মোবাইল নাম্বার' : 'Your Mobile Number'}
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700">
                    {lang === 'bn' ? 'পাসওয়ার্ড *' : 'Password *'}
                  </label>
                  {authMode === 'login' && (
                    <button
                      type="button"
                      onClick={() => openForgotPasswordFlow(phone)}
                      className="text-[11px] font-bold text-[#FF6B1A] hover:underline cursor-pointer"
                    >
                      {lang === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot Password?'}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={4}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      lang === 'bn' ? 'কমপক্ষে ৪ অক্ষরের পাসওয়ার্ড' : 'At least 4 characters'
                    }
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {authMode === 'signup' && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {t('checkout.delivery_area')}
                    </label>
                    <select
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                    >
                      {allDeliveryAreas.map((a) => (
                        <option key={a.id} value={lang === 'bn' ? a.name_bn : a.name}>
                          {lang === 'bn' ? a.name_bn : a.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {lang === 'bn' ? 'পূর্ণ ঠিকানা (ঐচ্ছিক)' : 'Full Address (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder={
                        lang === 'bn'
                          ? 'রোড নং, বাড়ি নং, ল্যান্ডমার্ক...'
                          : 'Road, House, Landmark...'
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={isAuthSubmitting}
                className="w-full py-3 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-60 text-white text-xs font-extrabold transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {authMode === 'login' ? (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>
                      {isAuthSubmitting
                        ? lang === 'bn'
                          ? 'লগইন হচ্ছে...'
                          : 'Signing in...'
                        : lang === 'bn'
                        ? 'লগইন করুন'
                        : 'Login Now'}
                    </span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    <span>
                      {isAuthSubmitting
                        ? lang === 'bn'
                          ? 'অ্যাকাউন্ট তৈরি হচ্ছে...'
                          : 'Creating account...'
                        : lang === 'bn'
                        ? 'সাইন আপ সম্পন্ন করুন'
                        : 'Complete Sign Up'}
                    </span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // MAIN PROFILE VIEW (APP-STYLE PROFILE HUB)
  // ============================================================================
  return (
    <div className="min-h-screen bg-slate-50/70 pb-24 md:pb-16 pt-4 sm:pt-6">
      <div className="max-w-xl mx-auto px-3.5 sm:px-6 space-y-4">
        {/* 1. Logged-In User Profile Card OR Clean Guest CTA Card */}
        {isLoggedIn && currentUser ? (
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs relative overflow-hidden">
            <div className="flex items-center gap-3.5 sm:gap-4">
              {/* Profile Image / Avatar with Clickable Pencil Icon Badge */}
              <div className="relative shrink-0">
                <div
                  onClick={() => setActiveView('edit_profile')}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-br from-orange-100 to-amber-100 text-[#FF6B1A] border-2 border-orange-200/90 flex items-center justify-center text-2xl sm:text-3xl font-extrabold font-mono overflow-hidden cursor-pointer shadow-xs"
                  title={lang === 'bn' ? 'প্রোফাইল এডিট করুন' : 'Edit Profile'}
                >
                  {currentUser.avatar_url ? (
                    <img
                      src={currentUser.avatar_url}
                      alt={currentUser.full_name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{(currentUser.full_name || 'U').charAt(0).toUpperCase()}</span>
                  )}
                </div>

                {/* Single Pencil Icon on Profile Image */}
                <button
                  type="button"
                  onClick={() => setActiveView('edit_profile')}
                  className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white border-2 border-white shadow-sm flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
                  title={lang === 'bn' ? 'প্রোফাইল এডিট করুন' : 'Edit Profile'}
                  aria-label="Edit Profile"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* User Info */}
              <div className="min-w-0 flex-1">
                <h1 className="text-base sm:text-xl font-extrabold text-slate-900 truncate">
                  {currentUser.full_name}
                </h1>
                <p className="text-xs text-slate-600 font-mono font-semibold flex items-center gap-1.5 mt-0.5">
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
          </div>
        ) : (
          <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-full bg-gradient-to-br from-orange-100 to-amber-100 text-[#FF6B1A] border border-orange-200/80 flex items-center justify-center shrink-0">
                <User className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-base sm:text-lg font-extrabold text-slate-900">
                  {lang === 'bn' ? 'স্বাগতম পেঙ্গুফুডে!' : 'Welcome to PenguFood!'}
                </h1>
                <p className="text-[11px] sm:text-xs text-slate-500 leading-relaxed mt-0.5">
                  {lang === 'bn'
                    ? 'অর্ডার হিস্ট্রি ও পছন্দের খাবার স্থায়ীভাবে সেভ রাখতে একাউন্টে প্রবেশ করুন'
                    : 'Log in or create an account to save your order history & favorites'}
                </p>
              </div>
            </div>

            {/* Single Clean Button to Open Dedicated Login & Sign-Up Page */}
            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setActiveView('auth');
              }}
              className="w-full sm:w-auto px-5 py-3 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] active:scale-95 text-white text-xs sm:text-sm font-extrabold shadow-xs flex items-center justify-center gap-2 transition-all cursor-pointer shrink-0"
            >
              <LogIn className="w-4 h-4" />
              <span>{lang === 'bn' ? 'লগইন / একাউন্ট খুলুন' : 'Login or Create Account'}</span>
            </button>
          </div>
        )}

        {/* 2. 4 Small Square Cards in 1 Row (Orders, Favorites, Language, Support) */}
        <div className="grid grid-cols-4 gap-2 sm:gap-3">
          {/* Square Card 1: My Orders */}
          <button
            type="button"
            onClick={() => navigate('/orders')}
            className="aspect-square rounded-2xl bg-white border border-slate-200/90 shadow-2xs hover:border-[#FF6B1A]/60 hover:shadow-sm active:scale-95 transition-all p-2 flex flex-col items-center justify-center text-center relative cursor-pointer group"
          >
            {myOrdersCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF6B1A] text-white text-[9px] font-mono font-extrabold flex items-center justify-center shadow-2xs">
                {myOrdersCount}
              </span>
            )}
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-blue-50 text-blue-600 group-hover:bg-blue-100 flex items-center justify-center mb-1.5 transition-colors">
              <Package className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <span className="text-[11px] sm:text-xs font-extrabold text-slate-800 leading-tight line-clamp-1">
              {lang === 'bn' ? 'অর্ডারসমূহ' : 'Orders'}
            </span>
            <span className="text-[9px] sm:text-[10px] text-slate-400 font-medium leading-tight mt-0.5 line-clamp-1">
              {lang === 'bn' ? 'ট্র্যাকিং' : 'Track'}
            </span>
          </button>

          {/* Square Card 2: Saved Favorites */}
          <button
            type="button"
            onClick={() => navigate('/menu?favorites=true')}
            className="aspect-square rounded-2xl bg-white border border-slate-200/90 shadow-2xs hover:border-rose-300 hover:shadow-sm active:scale-95 transition-all p-2 flex flex-col items-center justify-center text-center relative cursor-pointer group"
          >
            {favoriteIds.length > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-mono font-extrabold flex items-center justify-center shadow-2xs">
                {favoriteIds.length}
              </span>
            )}
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-rose-50 text-rose-500 group-hover:bg-rose-100 flex items-center justify-center mb-1.5 transition-colors">
              <Heart className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <span className="text-[11px] sm:text-xs font-extrabold text-slate-800 leading-tight line-clamp-1">
              {lang === 'bn' ? 'ফেভারিট' : 'Favorites'}
            </span>
            <span className="text-[9px] sm:text-[10px] text-slate-400 font-medium leading-tight mt-0.5 line-clamp-1">
              {lang === 'bn' ? 'পছন্দের' : 'Saved'}
            </span>
          </button>

          {/* Square Card 3: App Language Toggle */}
          <button
            type="button"
            onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
            className="aspect-square rounded-2xl bg-white border border-slate-200/90 shadow-2xs hover:border-violet-300 hover:shadow-sm active:scale-95 transition-all p-2 flex flex-col items-center justify-center text-center relative cursor-pointer group"
          >
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-violet-50 text-violet-600 group-hover:bg-violet-100 flex items-center justify-center mb-1.5 transition-colors">
              <Globe className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <span className="text-[11px] sm:text-xs font-extrabold text-slate-800 leading-tight line-clamp-1">
              {lang === 'bn' ? 'ভাষা' : 'Language'}
            </span>
            <span className="text-[9px] sm:text-[10px] text-[#FF6B1A] font-bold leading-tight mt-0.5 line-clamp-1">
              {lang === 'bn' ? 'বাংলা' : 'English'}
            </span>
          </button>

          {/* Square Card 4: Help & Support */}
          <button
            type="button"
            onClick={() => setActiveView('support')}
            className="aspect-square rounded-2xl bg-white border border-slate-200/90 shadow-2xs hover:border-cyan-300 hover:shadow-sm active:scale-95 transition-all p-2 flex flex-col items-center justify-center text-center relative cursor-pointer group"
          >
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-cyan-50 text-cyan-600 group-hover:bg-cyan-100 flex items-center justify-center mb-1.5 transition-colors">
              <Headphones className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <span className="text-[11px] sm:text-xs font-extrabold text-slate-800 leading-tight line-clamp-1">
              {lang === 'bn' ? 'সাপোর্ট' : 'Support'}
            </span>
            <span className="text-[9px] sm:text-[10px] text-slate-400 font-medium leading-tight mt-0.5 line-clamp-1">
              {lang === 'bn' ? 'হেল্পলাইন' : 'Help'}
            </span>
          </button>
        </div>

        {/* 3. Privacy Policy & About Section */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden divide-y divide-slate-100">
          {/* Privacy Policy */}
          <button
            type="button"
            onClick={() => setActiveView('privacy_policy')}
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <span className="block text-xs sm:text-sm font-bold text-slate-800">
                  {lang === 'bn' ? 'প্রাইভেসি পলিসি' : 'Privacy Policy'}
                </span>
                <span className="block text-[11px] text-slate-500">
                  {lang === 'bn'
                    ? 'ব্যক্তিগত তথ্যের সুরক্ষা, গোপনীয়তা ও শর্তাবলী'
                    : 'Data security, customer privacy & order policy'}
                </span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>

          {/* About PenguFood */}
          <button
            type="button"
            onClick={() => setActiveView('about_us')}
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-slate-50 transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <Info className="w-4 h-4" />
              </div>
              <div>
                <span className="block text-xs sm:text-sm font-bold text-slate-800">
                  {lang === 'bn' ? 'পেঙ্গুফুড সম্পর্কে' : 'About PenguFood'}
                </span>
                <span className="block text-[11px] text-slate-500">
                  {lang === 'bn'
                    ? 'আমাদের সার্ভিস, লক্ষ্য ও বিস্তারিত পরিচিতি'
                    : 'Learn more about our mission and service'}
                </span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>
        </div>

        {/* 4. Logout Button (When Logged In) */}
        {isLoggedIn && (
          <button
            type="button"
            onClick={logout}
            className="w-full py-3.5 px-4 rounded-2xl border border-red-200 bg-white hover:bg-red-50 text-red-600 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-2xs"
          >
            <LogOut className="w-4 h-4" />
            <span>{lang === 'bn' ? 'লগআউট করুন' : 'Log Out'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
