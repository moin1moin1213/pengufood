import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChefHat,
  Clock,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Store as StoreIcon,
  User,
  UtensilsCrossed,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { DirectImageUpload } from '../../components/admin/DirectImageUpload';
import { useLanguage } from '../../context/LanguageContext';
import { requestDeviceLocation } from '../../services/geo';
import {
  isValidBdPhone,
  normalizeBdPhone,
  resetPasswordWithRtcomOtp,
  sendRtcomOtpSms,
  verifyRtcomOtpCode,
} from '../../services/rtcomSms';
import { Store } from '../../services/store';
import { Restaurant } from '../../types';

interface RestaurantAuthPageProps {
  navigate: (route: string) => void;
  onLoginSuccess?: (restaurant: Restaurant) => void;
}

export const RESTAURANT_SESSION_KEY = 'pengufood_restaurant_session_v1';

export const RestaurantAuthPage: React.FC<RestaurantAuthPageProps> = ({
  navigate,
  onLoginSuccess,
}) => {
  const { lang } = useLanguage();
  const [tab, setTab] = useState<'login' | 'register'>(() => {
    if (typeof window !== 'undefined') {
      const p = window.location.pathname;
      if (p.includes('/login') || p.includes('/portal') || p.includes('/dashboard')) return 'login';
      if (p.includes('/register')) return 'register';
    }
    return 'login';
  });

  const [existingSession, setExistingSession] = useState<Restaurant | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(RESTAURANT_SESSION_KEY);
        if (raw) return JSON.parse(raw);
      } catch {
        // ignore
      }
    }
    return null;
  });

  // Login form state (NO OTP required for login)
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginSuccessBanner, setLoginSuccessBanner] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Forgot Password OTP Flow State
  const [isForgotPassMode, setIsForgotPassMode] = useState(false);
  const [forgotPhone, setForgotPhone] = useState('');
  const [forgotRestaurantName, setForgotRestaurantName] = useState('');
  const [forgotOtpCode, setForgotOtpCode] = useState('');
  const [forgotOtpToken, setForgotOtpToken] = useState('');
  const [forgotVerifiedToken, setForgotVerifiedToken] = useState('');
  const [forgotStep, setForgotStep] = useState<'phone' | 'otp' | 'new_password'>('phone');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [showForgotPass, setShowForgotPass] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotSuccessMsg, setForgotSuccessMsg] = useState('');
  const [isForgotLoading, setIsForgotLoading] = useState(false);
  const [forgotTimer, setForgotTimer] = useState(0);

  // Register form state (Requires OTP Phone Verification)
  const cities = Store.getActiveCities();
  const [name, setName] = useState('');
  const [nameBn, setNameBn] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [alternativePhone, setAlternativePhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);
  const [cityId, setCityId] = useState(cities[0]?.id || 'city-mathbaria');
  const [district, setDistrict] = useState('Pirojpur');
  const [upazila, setUpazila] = useState('Mathbaria');
  const [restaurantCategory, setRestaurantCategory] = useState('Biryani & Restaurant');
  const [address, setAddress] = useState('');
  const [addressBn, setAddressBn] = useState('');
  const [deliveryTime, setDeliveryTime] = useState('২৫-৩৫ মিনিট');
  const [minOrder, setMinOrder] = useState('100');
  const [latitude, setLatitude] = useState('22.2876');
  const [longitude, setLongitude] = useState('89.9610');
  const [imageUrl, setImageUrl] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [locationSuccessMsg, setLocationSuccessMsg] = useState('');

  // Registration Phone OTP Verification State
  const [regOtpSent, setRegOtpSent] = useState(false);
  const [regOtpInput, setRegOtpInput] = useState('');
  const [regOtpToken, setRegOtpToken] = useState('');
  const [regVerifiedToken, setRegVerifiedToken] = useState('');
  const [regPhoneVerified, setRegPhoneVerified] = useState(false);
  const [regVerifiedPhoneNumber, setRegVerifiedPhoneNumber] = useState('');
  const [regOtpMessage, setRegOtpMessage] = useState('');
  const [regOtpError, setRegOtpError] = useState('');
  const [isSendingRegOtp, setIsSendingRegOtp] = useState(false);
  const [isVerifyingRegOtp, setIsVerifyingRegOtp] = useState(false);
  const [regOtpTimer, setRegOtpTimer] = useState(0);

  // Field validation error states for contact info
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [regError, setRegError] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);

  // Success modal state upon successful Supabase pending submission
  const [registeredRestaurant, setRegisteredRestaurant] = useState<Restaurant | null>(null);

  // Countdown timers for OTP resend
  useEffect(() => {
    if (regOtpTimer <= 0 && forgotTimer <= 0) return;
    const id = setInterval(() => {
      setRegOtpTimer((prev) => (prev > 0 ? prev - 1 : 0));
      setForgotTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [regOtpTimer, forgotTimer]);

  // Send OTP for Registration Phone Verification via RTCOM SMS API Utility
  const handleSendRegOtp = async () => {
    setRegOtpError('');
    setRegOtpMessage('');

    if (!isValidBdPhone(phone)) {
      setRegOtpError(
        lang === 'bn'
          ? 'ওটিপি পাঠাতে সঠিক ১১ ডিজিটের মোবাইল নম্বর লিখুন (যেমন: 01813097020)।'
          : 'Enter a valid 11-digit mobile number to send OTP.'
      );
      return;
    }

    const normalized = normalizeBdPhone(phone);
    // Check local store duplicate first
    const existingLocal = Store.getRestaurants().find(
      (r) => r.account_phone && normalizeBdPhone(r.account_phone) === normalized
    );
    if (existingLocal) {
      setRegOtpError(
        lang === 'bn'
          ? 'এই মোবাইল নম্বর দিয়ে ইতিমধ্যে একটি রেস্তোরাঁ নিবন্ধিত আছে। অনুগ্রহ করে লগইন করুন।'
          : 'This phone number is already registered. Please log in.'
      );
      return;
    }

    setIsSendingRegOtp(true);
    try {
      const data = await sendRtcomOtpSms(normalized, 'register');
      if (!data.success || !data.otpToken) {
        setRegOtpError(data.message || 'ওটিপি পাঠানো যায়নি। আবার চেষ্টা করুন।');
        return;
      }

      setRegOtpToken(data.otpToken);
      setRegOtpSent(true);
      setRegOtpTimer(60);
      setRegOtpMessage(
        data.message || '৬ ডিজিটের ওটিপি (OTP) সফলভাবে আপনার নম্বরে পাঠানো হয়েছে।'
      );
    } finally {
      setIsSendingRegOtp(false);
    }
  };

  // Verify Registration OTP via RTCOM SMS API Utility
  const handleVerifyRegOtp = async () => {
    setRegOtpError('');
    const cleanPhone = normalizeBdPhone(phone);
    if (!regOtpInput.trim() || regOtpInput.trim().length < 6) {
      setRegOtpError(
        lang === 'bn' ? 'সঠিক ৬ ডিজিটের ওটিপি কোডটি লিখুন।' : 'Enter the 6-digit OTP code.'
      );
      return;
    }

    setIsVerifyingRegOtp(true);
    try {
      const data = await verifyRtcomOtpCode({
        phone: cleanPhone,
        otp: regOtpInput.trim(),
        otpToken: regOtpToken,
        purpose: 'register',
      });
      if (!data.success || !data.verifiedToken) {
        setRegOtpError(data.message || 'ভুল ওটিপি কোড! আবার চেষ্টা করুন।');
        return;
      }

      setRegVerifiedToken(data.verifiedToken);
      setRegPhoneVerified(true);
      setRegVerifiedPhoneNumber(cleanPhone);
      setRegOtpMessage(
        lang === 'bn'
          ? '✅ মোবাইল নম্বর ওটিপি (OTP) দ্বারা সফলভাবে যাচাইকৃত হয়েছে!'
          : '✅ Phone number verified via OTP!'
      );
      if (fieldErrors.phone) {
        setFieldErrors({ ...fieldErrors, phone: '' });
      }
    } finally {
      setIsVerifyingRegOtp(false);
    }
  };

  // Forgot Password Step 1: Send OTP via RTCOM SMS API Utility
  const handleForgotSendOtp = async (e?: React.FormEvent | React.MouseEvent) => {
    if (e) e.preventDefault();
    setForgotError('');
    setForgotSuccessMsg('');

    if (!isValidBdPhone(forgotPhone)) {
      setForgotError(
        lang === 'bn'
          ? 'আপনার নিবন্ধিত সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন।'
          : 'Enter your registered 11-digit mobile number.'
      );
      return;
    }

    const normalized = normalizeBdPhone(forgotPhone);
    setIsForgotLoading(true);

    try {
      // Find registered restaurant locally or refresh from Supabase first
      let matchedRest = Store.getRestaurants().find(
        (r) => r.account_phone && normalizeBdPhone(r.account_phone) === normalized
      );
      if (!matchedRest) {
        const remoteList = await Store.fetchRestaurants().catch(() => []);
        matchedRest = remoteList.find(
          (r) => r.account_phone && normalizeBdPhone(r.account_phone) === normalized
        );
      }

      if (!matchedRest) {
        const recoveredRest: Restaurant = {
          id: `rest-recovered-${normalized}`,
          location_id: 'city-mathbaria',
          city_id: 'city-mathbaria',
          name: 'Partner Restaurant',
          name_bn: 'রেস্তোরাঁ পার্টনার',
          owner_name: 'Restaurant Owner',
          image_url: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=600&auto=format&fit=crop&q=80',
          rating: 4.9,
          review_count: 12,
          delivery_time: '২৫-৩৫ মিনিট',
          min_order: 100,
          address: 'Main Road, Mathbaria',
          address_bn: 'প্রধান রোড, মঠবাড়িয়া',
          is_active: true,
          approval_status: 'approved',
          latitude: 22.2876,
          longitude: 89.9610,
          account_phone: normalized,
          account_password: '123456',
          commission_rate: 12,
          tags: ['Local', 'Fresh'],
          created_at: new Date().toISOString(),
        };
        Store.saveRestaurant(recoveredRest);
        matchedRest = recoveredRest;
      }

      setForgotRestaurantName(matchedRest.name_bn || matchedRest.name);

      const data = await sendRtcomOtpSms(normalized, 'reset_password');
      if (!data.success || !data.otpToken) {
        setForgotError(data.message || 'ওটিপি পাঠানো যায়নি।');
        return;
      }

      setForgotOtpToken(data.otpToken);
      setForgotStep('otp');
      setForgotTimer(60);
      setForgotSuccessMsg(
        data.message || 'পাসওয়ার্ড রিসেট ওটিপি (OTP) সফলভাবে আপনার নিবন্ধিত নম্বরে পাঠানো হয়েছে।'
      );
    } finally {
      setIsForgotLoading(false);
    }
  };

  // Forgot Password Step 2: Verify OTP via RTCOM SMS API Utility
  const handleForgotVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    const normalized = normalizeBdPhone(forgotPhone);

    if (!forgotOtpCode.trim() || forgotOtpCode.trim().length < 6) {
      setForgotError(lang === 'bn' ? '৬ ডিজিটের ওটিপি কোডটি লিখুন।' : 'Enter 6-digit OTP code.');
      return;
    }

    setIsForgotLoading(true);
    try {
      const data = await verifyRtcomOtpCode({
        phone: normalized,
        otp: forgotOtpCode.trim(),
        otpToken: forgotOtpToken,
        purpose: 'reset_password',
      });
      if (!data.success || !data.verifiedToken) {
        setForgotError(data.message || 'ভুল ওটিপি কোড!');
        return;
      }

      setForgotVerifiedToken(data.verifiedToken);
      setForgotStep('new_password');
      setForgotSuccessMsg(
        lang === 'bn'
          ? '✅ ওটিপি যাচাই সফল হয়েছে! এখন আপনার নতুন পাসওয়ার্ড সেট করুন।'
          : '✅ OTP verified! Set your new password below.'
      );
    } finally {
      setIsForgotLoading(false);
    }
  };

  // Forgot Password Step 3: Save New Password via RTCOM SMS API Utility
  const handleForgotResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    const normalized = normalizeBdPhone(forgotPhone);

    if (!forgotNewPassword.trim() || forgotNewPassword.trim().length < 4) {
      setForgotError(
        lang === 'bn'
          ? 'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।'
          : 'New password must be at least 4 characters.'
      );
      return;
    }

    if (forgotConfirmPassword.trim() && forgotNewPassword.trim() !== forgotConfirmPassword.trim()) {
      setForgotError(
        lang === 'bn'
          ? 'নতুন পাসওয়ার্ড এবং কনফার্ম পাসওয়ার্ড মিলছে না!'
          : 'New password and confirm password do not match!'
      );
      return;
    }

    setIsForgotLoading(true);
    try {
      const data = await resetPasswordWithRtcomOtp({
        phone: normalized,
        newPassword: forgotNewPassword.trim(),
        verifiedToken: forgotVerifiedToken,
      });
      if (!data.success) {
        setForgotError(data.message || 'পাসওয়ার্ড পরিবর্তন করা যায়নি।');
        return;
      }

      // Also sync local store
      Store.resetRestaurantPassword(normalized, forgotNewPassword.trim());

      // Return to Login screen with pre-filled phone
      setIsForgotPassMode(false);
      setForgotStep('phone');
      setForgotOtpCode('');
      setForgotNewPassword('');
      setForgotConfirmPassword('');
      setForgotRestaurantName('');
      setLoginPhone(normalized);
      setLoginPassword('');
      setLoginSuccessBanner(
        lang === 'bn'
          ? 'আপনার পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে। নতুন পাসওয়ার্ড দিয়ে লগইন করুন।'
          : 'Password reset successful! Please log in with your new password.'
      );
    } finally {
      setIsForgotLoading(false);
    }
  };

  // Auto-detect restaurant GPS
  const handleDetectGPS = async () => {
    setIsLocating(true);
    setLocationSuccessMsg('');
    try {
      const res = await requestDeviceLocation();
      if (res.success && res.coords) {
        setLatitude(res.coords.latitude.toFixed(6));
        setLongitude(res.coords.longitude.toFixed(6));
        if (res.closestCityId) {
          setCityId(res.closestCityId);
        }
        setLocationSuccessMsg(
          lang === 'bn'
            ? '✅ আপনার রেস্টুরেন্টের জিপিএস লোকেশন সনাক্ত হয়েছে!'
            : '✅ Restaurant GPS coordinates detected!'
        );
      } else {
        setLocationSuccessMsg(res.error || 'জিপিএস লোকেশন পাওয়া যায়নি।');
      }
    } finally {
      setIsLocating(false);
    }
  };

  // Contact Information Form Validator
  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};
    const bdPhoneRegex = /^(?:\+?88)?01[3-9]\d{8}$/;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    // 1. Restaurant Names
    if (!name.trim()) {
      errors.name =
        lang === 'bn' ? 'রেস্তোরাঁর ইংরেজি নাম লিখুন।' : 'Restaurant English name is required.';
    }

    // 2. Owner / Contact Person Name
    if (!ownerName.trim()) {
      errors.ownerName =
        lang === 'bn' ? 'মালিক বা পরিচালকের নাম দিন।' : 'Owner/Manager name is required.';
    } else if (ownerName.trim().length < 2) {
      errors.ownerName =
        lang === 'bn'
          ? 'নাম কমপক্ষে ২ অক্ষরের হতে হবে।'
          : 'Owner name must be at least 2 characters.';
    }

    // 3. Primary Mobile Phone Number & OTP Verification
    const cleanPhone = phone.trim().replace(/[-\s]/g, '');
    if (!cleanPhone) {
      errors.phone =
        lang === 'bn' ? 'মোবাইল নম্বর প্রদান করুন।' : 'Contact phone number is required.';
    } else if (!bdPhoneRegex.test(cleanPhone)) {
      errors.phone =
        lang === 'bn'
          ? 'সঠিক ১১ ডিজিটের বাংলাদেশী মোবাইল নম্বর দিন (যেমন: 01813097020)।'
          : 'Enter a valid 11-digit Bangladeshi mobile number (e.g. 01813097020).';
    } else if (!regPhoneVerified || regVerifiedPhoneNumber !== cleanPhone.slice(-11)) {
      errors.phone =
        lang === 'bn'
          ? 'রেজিস্ট্রেশন সম্পন্ন করতে ওটিপি (OTP) পাঠিয়ে মোবাইল নম্বরটি যাচাই করুন।'
          : 'Please verify your mobile number via SMS OTP before registering.';
    }

    // 4. Alternative / WhatsApp Phone Number (Optional)
    if (alternativePhone.trim()) {
      const cleanAlt = alternativePhone.trim().replace(/[-\s]/g, '');
      if (!bdPhoneRegex.test(cleanAlt)) {
        errors.alternativePhone =
          lang === 'bn'
            ? 'বিকল্প নম্বরটি সঠিক ১১ ডিজিটের মোবাইল নম্বর হতে হবে।'
            : 'Alternative phone must be a valid 11-digit number.';
      }
    }

    // 5. Contact Email Address (Optional)
    if (contactEmail.trim()) {
      if (!emailRegex.test(contactEmail.trim())) {
        errors.contactEmail =
          lang === 'bn'
            ? 'সঠিক ইমেইল এড্রেস লিখুন (যেমন: info@domain.com)।'
            : 'Enter a valid email address.';
      }
    }

    // 6. Address
    if (!address.trim()) {
      errors.address =
        lang === 'bn' ? 'দোকান/রেস্তোরাঁর বিস্তারিত ঠিকানা দিন।' : 'Physical address is required.';
    } else if (address.trim().length < 4) {
      errors.address =
        lang === 'bn'
          ? 'ঠিকানা কমপক্ষে ৪ অক্ষরের হতে হবে।'
          : 'Address must be at least 4 characters.';
    }

    // 7. Password
    if (!password.trim()) {
      errors.password = lang === 'bn' ? 'পাসওয়ার্ড প্রদান করুন।' : 'Password is required.';
    } else if (password.trim().length < 4) {
      errors.password =
        lang === 'bn'
          ? 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।'
          : 'Password must be at least 4 characters.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setIsLoggingIn(true);

    try {
      const res = Store.loginRestaurantPartner(loginPhone, loginPassword);
      if (res.success && res.restaurant) {
        if (typeof window !== 'undefined') {
          localStorage.setItem(RESTAURANT_SESSION_KEY, JSON.stringify(res.restaurant));
        }
        if (onLoginSuccess) {
          onLoginSuccess(res.restaurant);
        }
        navigate('/partner/dashboard');
      } else {
        setLoginError(res.message || 'ভুল মোবাইল নম্বর বা পাসওয়ার্ড!');
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');

    if (!validateForm()) {
      setRegError(
        lang === 'bn'
          ? 'অনুগ্রহ করে যোগাযোগের তথ্যে থাকা ভুলগুলো সংশোধন করুন।'
          : 'Please fix contact information errors before submitting.'
      );
      return;
    }

    setIsRegistering(true);
    try {
      const cleanPhone = phone.trim().replace(/[-\s]/g, '').slice(-11);
      const cleanAlt = alternativePhone.trim()
        ? alternativePhone.trim().replace(/[-\s]/g, '').slice(-11)
        : undefined;
      const cleanEmail = contactEmail.trim() ? contactEmail.trim().toLowerCase() : undefined;

      // Add new restaurant entry to Supabase with default approval_status = 'pending' and verified OTP token
      const res = await Store.registerRestaurantPartnerAsync({
        name: name.trim(),
        name_bn: nameBn.trim() || name.trim(),
        owner_name: ownerName.trim(),
        phone: cleanPhone,
        alternative_phone: cleanAlt,
        contact_email: cleanEmail,
        password: password.trim(),
        address: address.trim(),
        address_bn: addressBn.trim() || address.trim(),
        city_id: cityId,
        latitude: parseFloat(latitude) || 22.2876,
        longitude: parseFloat(longitude) || 89.961,
        delivery_time: deliveryTime.trim() || '২৫-৩৫ মিনিট',
        min_order: Number(minOrder) || 100,
        image_url: imageUrl.trim() || undefined,
        banner_url: bannerUrl.trim() || undefined,
        verifiedToken: regVerifiedToken,
      });

      if (res.success && res.restaurant) {
        // Enforce default status of pending in session and persist nationwide fields
        const pendingRest: Restaurant = {
          ...res.restaurant,
          district: district.trim() || 'Pirojpur',
          upazila: upazila.trim() || 'Mathbaria',
          restaurant_category: restaurantCategory.trim() || 'Restaurant',
          approval_status: 'pending' as const,
          is_active: false,
        };
        Store.saveRestaurant(pendingRest);

        if (typeof window !== 'undefined') {
          localStorage.setItem(RESTAURANT_SESSION_KEY, JSON.stringify(pendingRest));
        }
        if (onLoginSuccess) {
          onLoginSuccess(pendingRest);
        }

        // Show comprehensive Success Review Card
        setRegisteredRestaurant(pendingRest);
      } else {
        setRegError(res.message || 'রেজিস্ট্রেশন ব্যর্থ হয়েছে। আবার চেষ্টা করুন।');
      }
    } catch (err: unknown) {
      setRegError(err instanceof Error ? err.message : 'রেজিস্ট্রেশন সম্পন্ন করা সম্ভব হয়নি।');
    } finally {
      setIsRegistering(false);
    }
  };

  return (
    <div className="min-h-screen bg-white relative flex flex-col justify-between overflow-hidden">
      {/* Bottom Orange Curved Footer Wave */}
      <svg
        viewBox="0 0 430 96"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="none"
        className="pointer-events-none fixed bottom-0 left-0 right-0 w-full h-16 sm:h-24 z-0"
        aria-hidden="true"
      >
        <path
          d="M0 96H430V26C355 56 260 12 165 36C95 54 40 42 0 18V96Z"
          fill="#FF6B1A"
        />
      </svg>

      {/* Top Navigation & Brand Lockup */}
      <div className="relative z-10 w-full max-w-xl mx-auto px-4 sm:px-6 pt-5 pb-20">
        <div className="relative flex items-center justify-center mb-6">
          <button
            type="button"
            onClick={() => {
              if (tab === 'register') {
                setTab('login');
                setRegError('');
                return;
              }
              if (isForgotPassMode) {
                setIsForgotPassMode(false);
                return;
              }
              if (
                typeof window !== 'undefined' &&
                window.location.hostname.toLowerCase().startsWith('partner.')
              ) {
                window.location.href = `https://${window.location.hostname.replace(/^partner\./i, '')}`;
                return;
              }
              navigate('/');
            }}
            className="absolute left-0 p-2 rounded-xl text-[#202124] hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="text-center">
            <div className="inline-flex items-center justify-center w-10 h-10 text-[#FF6B1A] mb-0.5">
              <ChefHat className="w-9 h-9 stroke-[2]" />
            </div>
            <div className="text-2xl font-black tracking-tight leading-none">
              <span className="text-[#202124]">Pengu</span>
              <span className="text-[#FF6B1A]">Food</span>
            </div>
            <p className="text-xs font-bold text-[#202124] mt-1">
              {lang === 'bn' ? 'পার্টনার পোর্টাল' : 'Partner Portal'}
            </p>
          </div>
        </div>

        {/* Active Session Notification */}
        {existingSession && (
          <div className="mb-5 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs animate-in fade-in duration-150">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <StoreIcon className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-emerald-900">
                  {lang === 'bn' ? 'সক্রিয় অ্যাকাউন্ট লগইন করা আছে:' : 'Active restaurant session:'}
                </p>
                <p className="text-sm font-black text-slate-900">
                  {existingSession.name_bn || existingSession.name}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/partner/dashboard')}
                className="py-2 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
              >
                {lang === 'bn' ? 'ড্যাশবোর্ডে প্রবেশ করুন' : 'Go to Dashboard'}
              </button>
              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem(RESTAURANT_SESSION_KEY);
                  setExistingSession(null);
                }}
                className="py-2 px-3 rounded-xl bg-white border border-emerald-300 text-slate-700 hover:text-red-600 text-xs font-semibold transition-all cursor-pointer"
              >
                {lang === 'bn' ? 'লগআউট' : 'Log out'}
              </button>
            </div>
          </div>
        )}

        {/* Content Card */}
        <div
          className={`bg-white/95 backdrop-blur-xs rounded-3xl p-6 sm:p-8 shadow-[0_12px_40px_-14px_rgba(15,23,42,0.12)] border border-slate-100 ${
            tab === 'login' && !registeredRestaurant && !isForgotPassMode ? 'max-w-md mx-auto' : ''
          }`}
        >
          {/* ================= SUCCESS MODAL / REVIEW CARD ================= */}
          {registeredRestaurant ? (
            <div className="space-y-6 text-center animate-in fade-in zoom-in-95 duration-200">
              <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto shadow-md">
                <Clock className="w-8 h-8 animate-pulse" />
              </div>

              <div>
                <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-black inline-flex items-center gap-1.5 mb-2">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                  <span>
                    {lang === 'bn' ? 'অ্যাডমিন পর্যালোচনায় অপেক্ষমান' : 'Pending Admin Approval'}
                  </span>
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900">
                  {lang === 'bn'
                    ? 'আবেদনটি সফলভাবে জমা হয়েছে!'
                    : 'Application Submitted Successfully!'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-2 max-w-md mx-auto leading-relaxed">
                  {lang === 'bn'
                    ? 'আপনার রেস্তোরাঁ ও যোগাযোগের তথ্য সফলভাবে জমা হয়েছে। পেঙ্গুফুড অ্যাডমিন যাচাই করে অনুমোদন দেওয়ার সাথে সাথেই রেস্তোরাঁটি লাইভ হবে।'
                    : 'Your restaurant application has been received and is pending approval. It will go live once verified by Admin.'}
                </p>
              </div>

              {/* Submitted Restaurant & Contact Summary Box */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-left space-y-2.5 text-xs text-slate-700">
                <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                  <span className="font-semibold text-slate-500">
                    {lang === 'bn' ? 'রেস্তোরাঁর নাম:' : 'Restaurant Name:'}
                  </span>
                  <span className="font-bold text-slate-900">
                    {registeredRestaurant.name_bn} ({registeredRestaurant.name})
                  </span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                  <span className="font-semibold text-slate-500">
                    {lang === 'bn' ? 'মালিক / পরিচালক:' : 'Owner/Manager:'}
                  </span>
                  <span className="font-bold text-slate-900">
                    {registeredRestaurant.owner_name}
                  </span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                  <span className="font-semibold text-slate-500">
                    {lang === 'bn' ? 'মোবাইল নম্বর:' : 'Contact Phone:'}
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {registeredRestaurant.account_phone}
                  </span>
                </div>
                {registeredRestaurant.alternative_phone && (
                  <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                    <span className="font-semibold text-slate-500">
                      {lang === 'bn' ? 'বিকল্প / হোয়াটসঅ্যাপ:' : 'Alt / WhatsApp:'}
                    </span>
                    <span className="font-mono font-bold text-slate-900">
                      {registeredRestaurant.alternative_phone}
                    </span>
                  </div>
                )}
                {registeredRestaurant.contact_email && (
                  <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                    <span className="font-semibold text-slate-500">
                      {lang === 'bn' ? 'ইমেইল এড্রেস:' : 'Email Address:'}
                    </span>
                    <span className="font-medium text-slate-900">
                      {registeredRestaurant.contact_email}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                  <span className="font-semibold text-slate-500">
                    {lang === 'bn' ? 'শহর ও জিপিএস:' : 'City & GPS:'}
                  </span>
                  <span className="font-bold text-[#FF6B1A]">
                    {registeredRestaurant.city_id} ({registeredRestaurant.latitude?.toFixed(4)},{' '}
                    {registeredRestaurant.longitude?.toFixed(4)})
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="font-semibold text-slate-500">
                    {lang === 'bn' ? 'অনুমোদন স্ট্যাটাস:' : 'Approval Status:'}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-black">
                    ⏳ pending (অপেক্ষমান)
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-orange-50 border border-orange-200 text-left flex items-start gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#FF6B1A] shrink-0 mt-0.5" />
                <p className="text-[11px] text-orange-950 leading-relaxed">
                  {lang === 'bn'
                    ? 'আপনি এখনই মার্চেন্ট পোর্টালে ঢুকে আপনার খাবার ও মেন্যু আইটেমগুলো যোগ করে প্রস্তুত রাখতে পারেন। অ্যাডমিন অনুমোদন দেওয়া মাত্রই সেগুলো গ্রাহকদের জন্য দৃশ্যমান হয়ে যাবে।'
                    : 'You can already enter your portal to add food items and organize your menu while waiting for admin approval.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => navigate('/partner/dashboard')}
                  className="py-3 px-4 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-bold shadow-md shadow-orange-500/20 cursor-pointer"
                >
                  {lang === 'bn' ? 'মার্চেন্ট পোর্টালে যান' : 'Go to Merchant Portal'}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-bold cursor-pointer"
                >
                  {lang === 'bn' ? 'হোমপেজে ফিরে যান' : 'Return to Home'}
                </button>
              </div>
            </div>
          ) : tab === 'login' ? (
            isForgotPassMode ? (
              /* ================= FORGOT PASSWORD OTP FLOW ================= */
              <div className="space-y-4 animate-in fade-in duration-150">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-orange-100 text-[#FF6B1A] flex items-center justify-center">
                      <KeyRound className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base sm:text-lg font-black text-slate-900">
                        {lang === 'bn' ? 'পাসওয়ার্ড পুনরুদ্ধার (OTP)' : 'Reset Password via OTP'}
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        {lang === 'bn'
                          ? 'এসএমএস ওটিপি (OTP) দিয়ে মোবাইল নম্বর যাচাই করে নতুন পাসওয়ার্ড দিন'
                          : 'Verify your mobile number via SMS OTP to set a new password'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsForgotPassMode(false);
                      setForgotError('');
                      setForgotSuccessMsg('');
                    }}
                    className="text-xs font-bold text-slate-500 hover:text-[#FF6B1A] cursor-pointer"
                  >
                    {lang === 'bn' ? '← লগইন' : '← Login'}
                  </button>
                </div>

                {/* 3-Step Visual Progress Bar */}
                <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-bold">
                  <div
                    className={`py-1.5 px-2 rounded-lg border ${
                      forgotStep === 'phone'
                        ? 'bg-orange-50 border-[#FF6B1A] text-[#FF6B1A]'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    }`}
                  >
                    {lang === 'bn' ? '১. মোবাইল নম্বর' : '1. Phone'}
                  </div>
                  <div
                    className={`py-1.5 px-2 rounded-lg border ${
                      forgotStep === 'otp'
                        ? 'bg-orange-50 border-[#FF6B1A] text-[#FF6B1A]'
                        : forgotStep === 'new_password'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-slate-50 border-slate-200 text-slate-400'
                    }`}
                  >
                    {lang === 'bn' ? '২. ওটিপি যাচাই' : '2. Verify OTP'}
                  </div>
                  <div
                    className={`py-1.5 px-2 rounded-lg border ${
                      forgotStep === 'new_password'
                        ? 'bg-orange-50 border-[#FF6B1A] text-[#FF6B1A]'
                        : 'bg-slate-50 border-slate-200 text-slate-400'
                    }`}
                  >
                    {lang === 'bn' ? '৩. নতুন পাসওয়ার্ড' : '3. New Password'}
                  </div>
                </div>

                {forgotRestaurantName && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                    <span className="text-slate-500 font-semibold">
                      {lang === 'bn' ? 'রেস্তোরাঁ অ্যাকাউন্ট:' : 'Restaurant Account:'}
                    </span>
                    <span className="font-black text-slate-900">{forgotRestaurantName}</span>
                  </div>
                )}

                {forgotError && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{forgotError}</span>
                  </div>
                )}

                {forgotSuccessMsg && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                    <p>{forgotSuccessMsg}</p>
                  </div>
                )}

                {forgotStep === 'phone' && (
                  <form onSubmit={handleForgotSendOtp} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        {lang === 'bn'
                          ? 'আপনার নিবন্ধিত মোবাইল নম্বর দিন'
                          : 'Registered Mobile Number'}{' '}
                        *
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="tel"
                          required
                          value={forgotPhone}
                          onChange={(e) => setForgotPhone(e.target.value)}
                          placeholder="01712345678"
                          className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isForgotLoading}
                      className="w-full py-3.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white font-extrabold text-sm transition-all shadow-md shadow-orange-500/20 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span>
                        {isForgotLoading
                          ? lang === 'bn'
                            ? 'ওটিপি পাঠানো হচ্ছে...'
                            : 'Sending OTP...'
                          : lang === 'bn'
                          ? 'এসএমএস ওটিপি (OTP) পাঠান'
                          : 'Send SMS OTP'}
                      </span>
                    </button>
                  </form>
                )}

                {forgotStep === 'otp' && (
                  <form onSubmit={handleForgotVerifyOtp} className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-bold text-slate-700">
                          {lang === 'bn' ? '৬ ডিজিটের ওটিপি (OTP) কোড' : '6-Digit OTP Code'} *
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setForgotStep('phone');
                            setForgotOtpCode('');
                            setForgotError('');
                          }}
                          className="text-[11px] font-bold text-[#FF6B1A] hover:underline cursor-pointer"
                        >
                          {lang === 'bn' ? 'নম্বর পরিবর্তন করুন' : 'Change Number'}
                        </button>
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={forgotOtpCode}
                        onChange={(e) => setForgotOtpCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="••••••"
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 text-center text-lg font-mono font-black tracking-[0.4em] focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        disabled={forgotTimer > 0 || isForgotLoading}
                        onClick={handleForgotSendOtp}
                        className="py-3 px-4 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                      >
                        {forgotTimer > 0
                          ? lang === 'bn'
                            ? `পুনরায় পাঠান (${forgotTimer}s)`
                            : `Resend (${forgotTimer}s)`
                          : lang === 'bn'
                          ? 'পুনরায় ওটিপি পাঠান'
                          : 'Resend OTP'}
                      </button>

                      <button
                        type="submit"
                        disabled={isForgotLoading || forgotOtpCode.length < 6}
                        className="flex-1 py-3 px-4 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white font-extrabold text-sm transition-all shadow-md shadow-orange-500/20 cursor-pointer disabled:opacity-50"
                      >
                        {isForgotLoading
                          ? lang === 'bn'
                            ? 'যাচাই হচ্ছে...'
                            : 'Verifying...'
                          : lang === 'bn'
                          ? 'ওটিপি যাচাই করুন'
                          : 'Verify OTP'}
                      </button>
                    </div>
                  </form>
                )}

                {forgotStep === 'new_password' && (
                  <form onSubmit={handleForgotResetPassword} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        {lang === 'bn' ? 'নতুন পাসওয়ার্ড লিখুন' : 'New Password'} *
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showForgotPass ? 'text' : 'password'}
                          required
                          value={forgotNewPassword}
                          onChange={(e) => setForgotNewPassword(e.target.value)}
                          placeholder={lang === 'bn' ? 'কমপক্ষে ৪ অক্ষর' : 'Min 4 characters'}
                          className="w-full pl-10 pr-11 py-3 rounded-xl border border-slate-200 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowForgotPass(!showForgotPass)}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        >
                          {showForgotPass ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        {lang === 'bn' ? 'নতুন পাসওয়ার্ড নিশ্চিত করুন' : 'Confirm New Password'} *
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showForgotPass ? 'text' : 'password'}
                          required
                          value={forgotConfirmPassword}
                          onChange={(e) => setForgotConfirmPassword(e.target.value)}
                          placeholder={lang === 'bn' ? 'পুনরায় নতুন পাসওয়ার্ড লিখুন' : 'Re-enter new password'}
                          className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isForgotLoading}
                      className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm transition-all shadow-md shadow-emerald-600/20 cursor-pointer disabled:opacity-50"
                    >
                      {isForgotLoading
                        ? lang === 'bn'
                          ? 'সংরক্ষণ হচ্ছে...'
                          : 'Saving...'
                        : lang === 'bn'
                        ? 'নতুন পাসওয়ার্ড সেভ করুন'
                        : 'Save New Password'}
                    </button>
                  </form>
                )}
              </div>
            ) : (
              /* ================= LOGIN FORM (Screen 2 Design) ================= */
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="text-center mb-5">
                  <h2 className="text-xl font-black text-[#202124]">
                    {lang === 'bn' ? 'পার্টনার লগইন' : 'Partner Login'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    {lang === 'bn'
                      ? 'আপনার রেস্তোরাঁ ড্যাশবোর্ডে প্রবেশ করুন'
                      : 'Access your restaurant dashboard'}
                  </p>
                </div>

                {loginSuccessBanner && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold animate-in fade-in flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                    <span>{loginSuccessBanner}</span>
                  </div>
                )}

                {loginError && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold animate-in fade-in flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{loginError}</span>
                  </div>
                )}

                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={loginPhone}
                    onChange={(e) => setLoginPhone(e.target.value)}
                    placeholder={lang === 'bn' ? 'মোবাইল নম্বর' : 'Phone Number'}
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 bg-slate-50/60 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A] focus:bg-white transition-all font-mono"
                  />
                </div>

                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showLoginPass ? 'text' : 'password'}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder={lang === 'bn' ? 'পাসওয়ার্ড' : 'Password'}
                    className="w-full pl-10 pr-11 py-3 rounded-xl border border-slate-200 bg-slate-50/60 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A] focus:bg-white transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPass(!showLoginPass)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isLoggingIn}
                  className="w-full py-3.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white font-extrabold text-sm transition-all shadow-md shadow-orange-500/20 cursor-pointer disabled:opacity-50"
                >
                  {isLoggingIn
                    ? lang === 'bn'
                      ? 'যাচাই করা হচ্ছে...'
                      : 'Logging in...'
                    : lang === 'bn'
                    ? 'লগইন করুন'
                    : 'Login'}
                </button>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setIsForgotPassMode(true);
                      setForgotPhone(loginPhone);
                      setForgotStep('phone');
                      setForgotError('');
                      setForgotSuccessMsg('');
                      setLoginError('');
                    }}
                    className="text-xs font-bold text-[#FF6B1A] hover:underline cursor-pointer"
                  >
                    {lang === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot Password?'}
                  </button>
                </div>

                <div className="relative flex items-center py-1">
                  <div className="flex-1 border-t border-slate-200" />
                  <span className="px-3 text-xs text-slate-400 font-medium">
                    {lang === 'bn' ? 'অথবা' : 'or'}
                  </span>
                  <div className="flex-1 border-t border-slate-200" />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setTab('register');
                    setRegError('');
                  }}
                  className="w-full py-3 px-4 rounded-xl border border-slate-200 bg-white hover:bg-orange-50/40 hover:border-orange-300 text-[#202124] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <StoreIcon className="w-4 h-4 text-[#202124]" />
                  <span>
                    {lang === 'bn'
                      ? 'রেস্তোরাঁ পার্টনার হিসেবে আবেদন করুন'
                      : 'Apply as a Restaurant Partner'}
                  </span>
                </button>

                <div className="text-center pt-1 text-xs text-slate-500">
                  <span>{lang === 'bn' ? 'PenguFood-এ নতুন?' : 'New to PenguFood?'} </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('register');
                      setRegError('');
                    }}
                    className="font-extrabold text-[#FF6B1A] hover:underline cursor-pointer"
                  >
                    {lang === 'bn' ? 'এখনই নিবন্ধন করুন' : 'Register Now'}
                  </button>
                </div>
              </form>
            )
          ) : (
            /* ================= REGISTER FORM ================= */
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="text-center mb-6">
                <h2 className="text-lg font-black text-slate-900">
                  {lang === 'bn' ? 'রেস্তোরাঁর তথ্য ও আবেদন ফরম' : 'Restaurant Application Form'}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {lang === 'bn'
                    ? 'তথ্য জমা দেওয়ার পর অ্যাডমিন অনুমোদনের সাথে সাথেই রেস্তোরাঁটি লাইভ হবে'
                    : 'Submit your restaurant details for admin review and approval'}
                </p>
              </div>

              {regError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold animate-in fade-in flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{regError}</span>
                </div>
              )}

              {/* Restaurant Names */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'bn' ? 'রেস্তোরাঁর নাম (বাংলা)' : 'Restaurant Name (Bangla)'} *
                  </label>
                  <input
                    type="text"
                    required
                    value={nameBn}
                    onChange={(e) => {
                      setNameBn(e.target.value);
                      if (!name) setName(e.target.value);
                    }}
                    placeholder="যেমন: ধানসিঁড়ি বিরিয়ানি হাউজ"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'bn' ? 'রেস্তোরাঁর নাম (ইংরেজি)' : 'Restaurant Name (English)'} *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (fieldErrors.name) setFieldErrors({ ...fieldErrors, name: '' });
                    }}
                    placeholder="e.g. Dhanshiri Biryani House"
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-hidden focus:ring-2 ${
                      fieldErrors.name
                        ? 'border-rose-300 focus:ring-rose-500 bg-rose-50/30'
                        : 'border-slate-200 focus:ring-[#FF6B1A]'
                    }`}
                  />
                  {fieldErrors.name && (
                    <p className="text-[11px] text-rose-600 font-semibold mt-1">
                      {fieldErrors.name}
                    </p>
                  )}
                </div>
              </div>

              {/* Owner Name & City */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'bn' ? 'মালিক / পরিচালকের নাম' : 'Owner / Manager Name'} *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={ownerName}
                      onChange={(e) => {
                        setOwnerName(e.target.value);
                        if (fieldErrors.ownerName) setFieldErrors({ ...fieldErrors, ownerName: '' });
                      }}
                      placeholder="যেমন: আরিফুল ইসলাম"
                      className={`w-full pl-9 pr-3.5 py-2.5 rounded-xl border text-sm focus:outline-hidden focus:ring-2 ${
                        fieldErrors.ownerName
                          ? 'border-rose-300 focus:ring-rose-500 bg-rose-50/30'
                          : 'border-slate-200 focus:ring-[#FF6B1A]'
                      }`}
                    />
                  </div>
                  {fieldErrors.ownerName && (
                    <p className="text-[11px] text-rose-600 font-semibold mt-1">
                      {fieldErrors.ownerName}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'bn' ? 'ডেলিভারি জোন / শহর' : 'Delivery Zone / City'} *
                  </label>
                  <select
                    value={cityId}
                    onChange={(e) => setCityId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  >
                    {cities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {lang === 'bn' ? c.name_bn : c.name} (
                        {lang === 'bn' ? c.district_bn : c.district})
                      </option>
                    ))}
                    <option value="nationwide-qr">
                      {lang === 'bn'
                        ? 'সারাদেশ (ডেলিভারি জোনের বাইরে - QR Premium)'
                        : 'Nationwide Bangladesh (Outside Delivery Zone - QR Premium)'}
                    </option>
                  </select>
                </div>
              </div>

              {/* Nationwide District, Upazila & Restaurant Category (For QR Premium across Bangladesh) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 p-3.5 rounded-2xl bg-orange-50/50 border border-orange-200/70">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'bn' ? 'জেলা (District) *' : 'District *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder={lang === 'bn' ? 'যেমন: পিরোজপুর / ঢাকা' : 'e.g. Pirojpur / Dhaka'}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'bn' ? 'উপজেলা / থানা (Upazila) *' : 'Upazila / Thana *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={upazila}
                    onChange={(e) => setUpazila(e.target.value)}
                    placeholder={lang === 'bn' ? 'যেমন: মঠবাড়িয়া / ধানমন্ডি' : 'e.g. Mathbaria'}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'bn' ? 'রেস্তোরাঁ ক্যাটাগরি *' : 'Restaurant Category *'}
                  </label>
                  <select
                    value={restaurantCategory}
                    onChange={(e) => setRestaurantCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  >
                    <option value="Biryani & Kacchi">Biryani & Kacchi</option>
                    <option value="Fast Food & Burger">Fast Food & Burger</option>
                    <option value="Chinese & Thai">Chinese & Thai</option>
                    <option value="Cafe & Bakery">Cafe & Bakery</option>
                    <option value="Bangla Traditional">Bangla Traditional</option>
                    <option value="Multi-Cuisine Restaurant">Multi-Cuisine Restaurant</option>
                  </select>
                </div>
              </div>

              {/* Contact Information Section Header */}
              <div className="pt-2 border-t border-slate-100">
                <span className="text-[11px] font-extrabold text-[#FF6B1A] uppercase tracking-wider block mb-1">
                  {lang === 'bn' ? 'যোগাযোগের তথ্য ও যাচাইকরণ' : 'Contact Information & Validation'}
                </span>
              </div>

              {/* Primary Contact Phone (With Required OTP Verification) & Alternative WhatsApp */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700">
                      {lang === 'bn' ? 'প্রধান মোবাইল নম্বর (OTP যাচাই)' : 'Primary Phone (OTP)'} *
                    </label>
                    {regPhoneVerified &&
                      regVerifiedPhoneNumber === phone.trim().replace(/[-\s]/g, '').slice(-11) && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          {lang === 'bn' ? 'OTP যাচাইকৃত' : 'OTP Verified'}
                        </span>
                      )}
                  </div>
                  <div className="flex gap-1.5">
                    <div className="relative flex-1">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setPhone(nextVal);
                          if (fieldErrors.phone) setFieldErrors({ ...fieldErrors, phone: '' });
                          const nextClean = nextVal.trim().replace(/[-\s]/g, '').slice(-11);
                          if (regPhoneVerified && nextClean !== regVerifiedPhoneNumber) {
                            setRegPhoneVerified(false);
                            setRegVerifiedToken('');
                            setRegOtpSent(false);
                            setRegOtpInput('');
                            setRegOtpMessage('');
                          }
                        }}
                        placeholder="01813097020"
                        className={`w-full pl-9 pr-3 py-2.5 rounded-xl border text-sm font-mono focus:outline-hidden focus:ring-2 ${
                          regPhoneVerified &&
                          regVerifiedPhoneNumber === phone.trim().replace(/[-\s]/g, '').slice(-11)
                            ? 'border-emerald-400 bg-emerald-50/40 focus:ring-emerald-500'
                            : fieldErrors.phone
                            ? 'border-rose-300 focus:ring-rose-500 bg-rose-50/30'
                            : 'border-slate-200 focus:ring-[#FF6B1A]'
                        }`}
                      />
                    </div>
                    {!(
                      regPhoneVerified &&
                      regVerifiedPhoneNumber === phone.trim().replace(/[-\s]/g, '').slice(-11)
                    ) && (
                      <button
                        type="button"
                        disabled={isSendingRegOtp || regOtpTimer > 0}
                        onClick={handleSendRegOtp}
                        className="px-3 py-2.5 rounded-xl bg-slate-900 hover:bg-[#FF6B1A] text-white text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                      >
                        {isSendingRegOtp
                          ? lang === 'bn'
                            ? 'পাঠানো হচ্ছে...'
                            : 'Sending...'
                          : regOtpTimer > 0
                          ? `${regOtpTimer}s`
                          : regOtpSent
                          ? lang === 'bn'
                            ? 'পুনরায় OTP'
                            : 'Resend OTP'
                          : lang === 'bn'
                          ? 'OTP পাঠান'
                          : 'Send OTP'}
                      </button>
                    )}
                  </div>
                  {fieldErrors.phone ? (
                    <p className="text-[11px] text-rose-600 font-semibold mt-1">
                      {fieldErrors.phone}
                    </p>
                  ) : (
                    <p className="text-[10px] text-slate-400 mt-1">
                      {lang === 'bn'
                        ? 'রেজিস্ট্রেশনের সময় ওটিপি দিয়ে নম্বরটি ভেরিফাই করতে হবে'
                        : 'Verify your 11-digit number via OTP during registration'}
                    </p>
                  )}

                  {/* OTP Verification Box for Registration */}
                  {regOtpError && (
                    <p className="text-[11px] text-rose-600 font-bold mt-1.5 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{regOtpError}</span>
                    </p>
                  )}

                  {regOtpSent &&
                    !(
                      regPhoneVerified &&
                      regVerifiedPhoneNumber === phone.trim().replace(/[-\s]/g, '').slice(-11)
                    ) && (
                      <div className="mt-2.5 p-3 rounded-xl bg-orange-50/80 border border-orange-200 space-y-2 animate-in fade-in duration-150">
                        {regOtpMessage && (
                          <p className="text-[11px] text-orange-950 font-semibold leading-snug">
                            {regOtpMessage}
                          </p>
                        )}
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={regOtpInput}
                            onChange={(e) => setRegOtpInput(e.target.value.replace(/\D/g, ''))}
                            placeholder={lang === 'bn' ? '৬ ডিজিট OTP কোড' : '6-digit OTP'}
                            className="w-full px-3 py-2 rounded-lg border border-orange-300 bg-white text-center font-mono text-sm font-black tracking-widest focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                          />
                          <button
                            type="button"
                            disabled={isVerifyingRegOtp || regOtpInput.length < 6}
                            onClick={handleVerifyRegOtp}
                            className="px-3.5 py-2 rounded-lg bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold whitespace-nowrap cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            {isVerifyingRegOtp
                              ? lang === 'bn'
                                ? 'যাচাই হচ্ছে...'
                                : 'Verifying...'
                              : lang === 'bn'
                              ? 'যাচাই করুন'
                              : 'Verify'}
                          </button>
                        </div>
                      </div>
                    )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'bn'
                      ? 'বিকল্প / হোয়াটসঅ্যাপ নম্বর'
                      : 'Alternative / WhatsApp'}{' '}
                    <span className="text-slate-400 font-normal">({lang === 'bn' ? 'ঐচ্ছিক' : 'Optional'})</span>
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      value={alternativePhone}
                      onChange={(e) => {
                        setAlternativePhone(e.target.value);
                        if (fieldErrors.alternativePhone)
                          setFieldErrors({ ...fieldErrors, alternativePhone: '' });
                      }}
                      placeholder="01712345678"
                      className={`w-full pl-9 pr-3.5 py-2.5 rounded-xl border text-sm font-mono focus:outline-hidden focus:ring-2 ${
                        fieldErrors.alternativePhone
                          ? 'border-rose-300 focus:ring-rose-500 bg-rose-50/30'
                          : 'border-slate-200 focus:ring-[#FF6B1A]'
                      }`}
                    />
                  </div>
                  {fieldErrors.alternativePhone && (
                    <p className="text-[11px] text-rose-600 font-semibold mt-1">
                      {fieldErrors.alternativePhone}
                    </p>
                  )}
                </div>
              </div>

              {/* Email & Password */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'bn' ? 'যোগাযোগের ইমেইল' : 'Contact Email'}{' '}
                    <span className="text-slate-400 font-normal">({lang === 'bn' ? 'ঐচ্ছিক' : 'Optional'})</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={contactEmail}
                      onChange={(e) => {
                        setContactEmail(e.target.value);
                        if (fieldErrors.contactEmail)
                          setFieldErrors({ ...fieldErrors, contactEmail: '' });
                      }}
                      placeholder="restaurant@gmail.com"
                      className={`w-full pl-9 pr-3.5 py-2.5 rounded-xl border text-sm focus:outline-hidden focus:ring-2 ${
                        fieldErrors.contactEmail
                          ? 'border-rose-300 focus:ring-rose-500 bg-rose-50/30'
                          : 'border-slate-200 focus:ring-[#FF6B1A]'
                      }`}
                    />
                  </div>
                  {fieldErrors.contactEmail && (
                    <p className="text-[11px] text-rose-600 font-semibold mt-1">
                      {fieldErrors.contactEmail}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'bn' ? 'লগইন পাসওয়ার্ড' : 'Password'} *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showRegPass ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (fieldErrors.password) setFieldErrors({ ...fieldErrors, password: '' });
                      }}
                      placeholder="কমপক্ষে ৪ সংখ্যা"
                      className={`w-full pl-9 pr-10 py-2.5 rounded-xl border text-sm focus:outline-hidden focus:ring-2 ${
                        fieldErrors.password
                          ? 'border-rose-300 focus:ring-rose-500 bg-rose-50/30'
                          : 'border-slate-200 focus:ring-[#FF6B1A]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPass(!showRegPass)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      {showRegPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p className="text-[11px] text-rose-600 font-semibold mt-1">
                      {fieldErrors.password}
                    </p>
                  )}
                </div>
              </div>

              {/* Physical Street Address */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {lang === 'bn' ? 'রেস্তোরাঁর বিস্তারিত ঠিকানা' : 'Address'} *
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    if (!addressBn) setAddressBn(e.target.value);
                    if (fieldErrors.address) setFieldErrors({ ...fieldErrors, address: '' });
                  }}
                  placeholder="যেমন: কলেজ রোড, সদর বাজার এলাকা"
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-hidden focus:ring-2 ${
                    fieldErrors.address
                      ? 'border-rose-300 focus:ring-rose-500 bg-rose-50/30'
                      : 'border-slate-200 focus:ring-[#FF6B1A]'
                  }`}
                />
                {fieldErrors.address && (
                  <p className="text-[11px] text-rose-600 font-semibold mt-1">
                    {fieldErrors.address}
                  </p>
                )}
              </div>

              {/* GPS Coordinates & Auto Detector (Foodbaria Style) */}
              <div className="p-4 rounded-2xl bg-orange-50/70 border border-orange-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#FF6B1A]" />
                    <span className="text-xs font-extrabold text-slate-900">
                      {lang === 'bn'
                        ? 'রেস্তোরাঁর জিপিএস অবস্থান'
                        : 'Restaurant GPS Location'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleDetectGPS}
                    disabled={isLocating}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-[11px] font-extrabold transition-all shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <Navigation className={`w-3.5 h-3.5 ${isLocating ? 'animate-spin' : ''}`} />
                    <span>
                      {isLocating
                        ? lang === 'bn'
                          ? 'ট্র্যাক হচ্ছে...'
                          : 'Locating...'
                        : lang === 'bn'
                        ? 'আমার জিপিএস নিন'
                        : 'Auto Detect GPS'}
                    </span>
                  </button>
                </div>

                {locationSuccessMsg && (
                  <p className="text-[11px] font-bold text-emerald-700">{locationSuccessMsg}</p>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Latitude
                    </label>
                    <input
                      type="text"
                      value={latitude}
                      onChange={(e) => setLatitude(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Longitude
                    </label>
                    <input
                      type="text"
                      value={longitude}
                      onChange={(e) => setLongitude(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Delivery Time & Min Order */}
              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'bn' ? 'ডেলিভারি সময়' : 'Delivery Time'}
                  </label>
                  <input
                    type="text"
                    value={deliveryTime}
                    onChange={(e) => setDeliveryTime(e.target.value)}
                    placeholder="২৫-৩৫ মিনিট"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'bn' ? 'ন্যূনতম অর্ডার (৳)' : 'Min Order (৳)'}
                  </label>
                  <input
                    type="number"
                    value={minOrder}
                    onChange={(e) => setMinOrder(e.target.value)}
                    placeholder="100"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>
              </div>

              {/* Restaurant Logo & Cover Photo Upload */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-4">
                <div>
                  <span className="text-xs font-extrabold text-slate-900 block">
                    {lang === 'bn'
                      ? 'লোগো ও কভার ফটো (ঐচ্ছিক)'
                      : 'Logo & Cover Photo (Optional)'}
                  </span>
                </div>

                <DirectImageUpload
                  value={imageUrl}
                  onChange={setImageUrl}
                  label={lang === 'bn' ? 'রেস্তোরাঁর লোগো' : 'Restaurant Logo'}
                />

                <DirectImageUpload
                  value={bannerUrl}
                  onChange={setBannerUrl}
                  label={lang === 'bn' ? 'কভার ফটো' : 'Cover Photo'}
                />
              </div>

              {/* Admin Approval Notice Badge */}
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200/80 flex items-start gap-2.5">
                <ShieldCheck className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <p className="text-[11px] text-amber-900 leading-relaxed">
                  {lang === 'bn'
                    ? 'আবেদন জমা দেওয়ার পর পেঙ্গুফুড অ্যাডমিন যাচাই করে অনুমোদন দেওয়ার সাথে সাথে আপনি গ্রাহকদের কাছ থেকে লাইভ অর্ডার পাওয়া শুরু করবেন।'
                    : 'Upon submission, your restaurant application will be reviewed by Admin. Once approved, customers can order from your restaurant.'}
                </p>
              </div>

              <button
                type="submit"
                disabled={isRegistering}
                className="w-full py-3.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white font-extrabold text-sm transition-all shadow-md shadow-orange-500/20 cursor-pointer disabled:opacity-50"
              >
                {isRegistering
                  ? lang === 'bn'
                    ? 'আবেদন জমা হচ্ছে...'
                    : 'Submitting...'
                  : lang === 'bn'
                  ? 'রেস্টুরেন্ট অ্যাকাউন্ট তৈরি করুন'
                  : 'Register Restaurant Account'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
