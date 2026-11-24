import {
  ArrowLeft,
  Award,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Download,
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
  Share2,
  ShieldCheck,
  Sparkles,
  Trophy,
  Trash2,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import React, { useEffect, useRef, useState } from 'react';
import { Logo } from '../../components/common/Logo';
import { openLiveSupportChat } from '../../components/customer/LiveSupportWidget';
import { useAuth } from '../../context/AuthContext';
import { useFavorites } from '../../context/FavoritesContext';
import { useLanguage } from '../../context/LanguageContext';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { Store, subscribeToStore } from '../../services/store';

interface ProfilePageProps {
  navigate: (route: string) => void;
}

type ProfileSubView =
  | 'main'
  | 'auth'
  | 'forgot_password'
  | 'edit_profile'
  | 'referral'
  | 'privacy_policy'
  | 'about_us'
  | 'terms'
  | 'support';

const MASCOT_AVATAR_URL = '/assets/aistudio/file_00000000f0dc82089e50a4110908cc57_dfba1997.png';

export const ProfilePage: React.FC<ProfilePageProps> = ({ navigate }) => {
  const { lang, setLang, t } = useLanguage();
  const {
    currentUser,
    isLoggedIn,
    loginCustomer,
    registerCustomer,
    completeGoogleLogin,
    syncResetCustomerPasswordLocal,
    logout,
    updateCurrentUser,
  } = useAuth();
  const { favoriteIds } = useFavorites();
  const { isInstallable, isInstalled, install } = usePWAInstall();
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
  const [referralCodeInput, setReferralCodeInput] = useState(() => {
    if (typeof window !== 'undefined') {
      const urlRef = new URLSearchParams(window.location.search).get('ref');
      if (urlRef && urlRef.trim()) {
        try {
          localStorage.setItem('pengufood_pending_ref_v1', urlRef.trim().toUpperCase());
        } catch {
          // ignore
        }
        return urlRef.trim().toUpperCase();
      }
      try {
        return localStorage.getItem('pengufood_pending_ref_v1') || '';
      } catch {
        return '';
      }
    }
    return '';
  });
  const [referralCopied, setReferralCopied] = useState(false);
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
  const [codeCopied, setCodeCopied] = useState(false);

  const copyTextSafely = (text: string) => {
    const fallbackCopy = () => {
      if (typeof document === 'undefined') return;
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        // ignore
      }
    };
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
  };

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
  const liveProfile =
    currentUser && currentUser.id !== 'admin-master'
      ? Store.getProfiles().find((p) => p.id === currentUser.id)
      : null;
  const userPoints = Math.max(0, liveProfile?.points ?? (currentUser as any)?.points ?? 0);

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
        const res = await registerCustomer(
          name,
          phone,
          password,
          address,
          area,
          referralCodeInput
        );
        if (!res.success) {
          setErrorMsg(formatAuthError(res.message, 'সাইন আপ ব্যর্থ হয়েছে', 'Sign up failed'));
        } else {
          try {
            localStorage.removeItem('pengufood_pending_ref_v1');
          } catch {
            // ignore
          }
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

  const SUPABASE_AUTH_BASE = 'https://poucylcolmmxlkhvosjl.supabase.co';
  const oauthVerifyingRef = useRef(false);
  const googleAuthUrlRef = useRef<string>('');
  const finalizeGoogleRef = useRef<(token: string) => Promise<void>>(async () => {});

  const buildDirectGoogleAuthUrl = (): string => {
    const redirectTo = `${window.location.origin}/auth/callback`;
    const params = new URLSearchParams({
      provider: 'google',
      redirect_to: redirectTo,
      prompt: 'select_account',
    });
    return `${SUPABASE_AUTH_BASE}/auth/v1/authorize?${params.toString()}`;
  };

  const base64UrlToUint8Array = (b64Url: string): Uint8Array => {
    const padded = b64Url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64Url.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  };

  const verifySupabaseTokenViaJwks = async (accessToken: string) => {
    try {
      const parts = accessToken.trim().split('.');
      if (parts.length !== 3 || !window.crypto?.subtle) return null;
      const [headerB64, payloadB64, sigB64] = parts;
      const decoder = new TextDecoder();
      const header = JSON.parse(decoder.decode(base64UrlToUint8Array(headerB64)));
      const payload = JSON.parse(decoder.decode(base64UrlToUint8Array(payloadB64)));

      if (payload.iss !== `${SUPABASE_AUTH_BASE}/auth/v1`) return null;
      if (typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) return null;
      if (!payload.sub) return null;

      const jwksResp = await fetch(`${SUPABASE_AUTH_BASE}/auth/v1/.well-known/jwks.json`);
      if (!jwksResp.ok) return null;
      const jwks = (await jwksResp.json()) as { keys?: JsonWebKey[] };
      const keys = Array.isArray(jwks?.keys) ? jwks.keys : [];
      const matchingKey = keys.find(
        (k: any) => k && (!header.kid || k.kid === header.kid)
      );
      if (!matchingKey) return null;

      const signingData = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
      const sigBytes = base64UrlToUint8Array(sigB64);

      let isValid = false;
      if (header.alg === 'ES256') {
        const key = await window.crypto.subtle.importKey(
          'jwk',
          matchingKey,
          { name: 'ECDSA', namedCurve: 'P-256' },
          false,
          ['verify']
        );
        isValid = await window.crypto.subtle.verify(
          { name: 'ECDSA', hash: 'SHA-256' },
          key,
          sigBytes.buffer as ArrayBuffer,
          signingData
        );
      } else if (header.alg === 'RS256') {
        const key = await window.crypto.subtle.importKey(
          'jwk',
          matchingKey,
          { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
          false,
          ['verify']
        );
        isValid = await window.crypto.subtle.verify(
          { name: 'RSASSA-PKCS1-v1_5' },
          key,
          sigBytes.buffer as ArrayBuffer,
          signingData
        );
      }
      if (!isValid) return null;

      const meta = payload.user_metadata || {};
      const rawAvatar =
        typeof meta.avatar_url === 'string'
          ? meta.avatar_url
          : typeof meta.picture === 'string'
          ? meta.picture
          : '';
      const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
      const fullName =
        (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
        (typeof meta.name === 'string' && meta.name.trim()) ||
        (email ? email.split('@')[0] : 'Google User');

      return {
        id: `google-${String(payload.sub)}`,
        full_name: fullName,
        email,
        phone: '',
        avatar_url: /^https:\/\//i.test(rawAvatar) ? rawAvatar : undefined,
        auth_provider: 'google' as const,
        role: 'customer' as const,
      };
    } catch {
      return null;
    }
  };

  const finalizeGoogleOAuthToken = async (accessToken: string) => {
    oauthVerifyingRef.current = true;
    setErrorMsg('');
    setIsAuthSubmitting(true);
    try {
      let verifiedProfile: {
        id: string;
        full_name: string;
        email?: string;
        phone?: string;
        avatar_url?: string;
      } | null = null;
      let serverErrorMessage: string | undefined;

      try {
        const resp = await fetch('/api/customer/google/complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ accessToken }),
        });
        const data = await resp.json().catch(() => null);
        if (resp.ok && data?.success && data?.profile) {
          verifiedProfile = data.profile;
        } else if (resp.status === 401 || resp.status === 400) {
          serverErrorMessage = data?.message;
        } else {
          // Backend route unavailable (e.g. 404 before production redeploy): verify cryptographically via Supabase JWKS
          verifiedProfile = await verifySupabaseTokenViaJwks(accessToken);
        }
      } catch {
        // Network error reaching backend: verify cryptographically via Supabase JWKS
        verifiedProfile = await verifySupabaseTokenViaJwks(accessToken);
      }

      if (!verifiedProfile) {
        setErrorMsg(
          formatAuthError(
            serverErrorMessage,
            'গুগল লগইন যাচাই করা যায়নি। আবার চেষ্টা করুন।',
            'Could not verify Google login. Please try again.'
          )
        );
        return;
      }

      const pendingRef =
        referralCodeInput ||
        (typeof window !== 'undefined'
          ? localStorage.getItem('pengufood_pending_ref_v1') || ''
          : '');
      completeGoogleLogin(verifiedProfile, pendingRef);
      try {
        localStorage.removeItem('pengufood_pending_ref_v1');
      } catch {
        // ignore
      }
      setActiveView('main');
      navigate('/profile');
    } catch {
      setErrorMsg(
        lang === 'bn'
          ? 'গুগল লগইন সম্পন্ন করা যায়নি। ইন্টারনেট সংযোগ চেক করুন।'
          : 'Failed to complete Google sign-in. Please check your connection.'
      );
    } finally {
      oauthVerifyingRef.current = false;
      setIsAuthSubmitting(false);
    }
  };
  finalizeGoogleRef.current = finalizeGoogleOAuthToken;

  // Pre-fetch server OAuth URL (optional) + listen for popup postMessage & same-tab redirect fallback
  useEffect(() => {
    const originParam = encodeURIComponent(window.location.origin);
    fetch(`/api/customer/google/url?origin=${originParam}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.success && typeof d.url === 'string' && d.url.startsWith('https://')) {
          googleAuthUrlRef.current = d.url;
        }
      })
      .catch(() => {
        // Direct Supabase OAuth URL fallback is always ready synchronously
      });

    const handleOAuthMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;

      if (event.data?.type === 'PENGUFOOD_GOOGLE_OAUTH_RESULT') {
        if (event.data.error) {
          oauthVerifyingRef.current = false;
          setIsAuthSubmitting(false);
          setErrorMsg(String(event.data.error));
          return;
        }
        if (event.data.accessToken) {
          void finalizeGoogleRef.current(String(event.data.accessToken));
        } else {
          oauthVerifyingRef.current = false;
          setIsAuthSubmitting(false);
        }
      }
    };

    window.addEventListener('message', handleOAuthMessage);

    // Check same-tab redirect fallback stored by /auth/callback
    try {
      const raw = sessionStorage.getItem('pengufood_google_oauth_result');
      if (raw) {
        sessionStorage.removeItem('pengufood_google_oauth_result');
        const parsed = JSON.parse(raw);
        if (parsed?.error) {
          setErrorMsg(String(parsed.error));
        } else if (parsed?.accessToken) {
          void finalizeGoogleRef.current(String(parsed.accessToken));
        }
      }
    } catch {
      // ignore
    }

    return () => window.removeEventListener('message', handleOAuthMessage);
  }, []);

  const handleGoogleLogin = () => {
    setErrorMsg('');
    setIsAuthSubmitting(true);
    try {
      // Launch synchronously on user tap so mobile Chrome / Safari never blocks the OAuth popup
      const authUrl = googleAuthUrlRef.current || buildDirectGoogleAuthUrl();
      const width = 520;
      const height = 650;
      const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
      const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
      const popup = window.open(
        authUrl,
        'pengufood_google_oauth',
        `width=${width},height=${height},left=${left},top=${top},noopener=no`
      );

      if (!popup) {
        const isInIframe = (() => {
          try {
            return window.self !== window.top;
          } catch {
            return true;
          }
        })();

        // Outside iframe (standalone mobile browser / PWA), gracefully fall back to full-page redirect
        if (!isInIframe) {
          window.location.assign(authUrl);
          return;
        }

        setIsAuthSubmitting(false);
        setErrorMsg(
          lang === 'bn'
            ? 'পপআপ ব্লক করা হয়েছে। গুগল লগইনের জন্য ব্রাউজারে পপআপ অনুমতি দিন।'
            : 'Popup was blocked. Please allow popups in your browser to sign in with Google.'
        );
        return;
      }

      // Reset loading state if user closes the popup manually without finishing
      const closePoll = window.setInterval(() => {
        if (popup.closed) {
          window.clearInterval(closePoll);
          if (!oauthVerifyingRef.current) {
            setIsAuthSubmitting(false);
          }
        }
      }, 600);
    } catch {
      setIsAuthSubmitting(false);
      setErrorMsg(
        lang === 'bn'
          ? 'গুগল লগইন শুরু করা যায়নি। আবার চেষ্টা করুন।'
          : 'Could not start Google Sign-In. Please try again.'
      );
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
    if (!editName.trim()) return;
    if (!editPhone.trim() && currentUser?.auth_provider !== 'google') return;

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
                  {lang === 'bn'
                    ? `আপনার মোবাইল নাম্বার${currentUser?.auth_provider === 'google' ? '' : ' *'}`
                    : `Mobile Number${currentUser?.auth_provider === 'google' ? '' : ' *'}`}
                </label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="tel"
                    required={currentUser?.auth_provider !== 'google'}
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
  // OTHER SUB-VIEWS: REFERRAL, PRIVACY POLICY, ABOUT, TERMS, SUPPORT, AUTH
  // ============================================================================
  if (activeView === 'referral') {
    const earningRules = Store.getPointsEarningRules();
    const refBonus = earningRules.referral_bonus ?? 20;
    const refMinOrder = earningRules.referral_min_order_amount ?? 300;
    const activeProfile = isLoggedIn && currentUser ? liveProfile || currentUser : null;
    const myRefCode = activeProfile ? Store.getReferralCode(activeProfile) : '';

    const shareUrl =
      typeof window !== 'undefined' && myRefCode
        ? `${window.location.origin}/signup?ref=${encodeURIComponent(myRefCode)}`
        : myRefCode
        ? `/signup?ref=${encodeURIComponent(myRefCode)}`
        : '';

    const myPhoneDigits = activeProfile
      ? String(activeProfile.phone || '').replace(/\D/g, '').slice(-10)
      : '';
    const myReferralTxs = activeProfile
      ? Store.getPointsTransactions().filter((tx) => {
          if (tx.type !== 'referral') return false;
          if (tx.customer_id === activeProfile.id) return true;
          const txDigits = String(tx.customer_phone || '').replace(/\D/g, '').slice(-10);
          return Boolean(myPhoneDigits.length >= 10 && txDigits === myPhoneDigits);
        })
      : [];

    const successfulReferrals = myReferralTxs.length;
    const earnedReferralTokens = myReferralTxs.reduce(
      (sum, tx) => sum + Math.max(0, tx.points || 0),
      0
    );

    const totalInvitedProfiles = activeProfile
      ? Store.getProfiles().filter((p) => {
          if (p.id === activeProfile.id || !p.referred_by) return false;
          const refVal = String(p.referred_by).trim().toUpperCase();
          return p.referred_by === activeProfile.id || refVal === myRefCode.toUpperCase();
        }).length
      : 0;
    const pendingReferrals = Math.max(0, totalInvitedProfiles - successfulReferrals);

    const milestones = [5, 10, 25, 50];
    const nextMilestone =
      milestones.find((m) => successfulReferrals < m) ||
      Math.ceil((successfulReferrals + 1) / 10) * 10;
    const progressPct = Math.min(100, Math.round((successfulReferrals / nextMilestone) * 100));

    const handleCopyLink = () => {
      if (!shareUrl) return;
      copyTextSafely(shareUrl);
      setReferralCopied(true);
      setTimeout(() => setReferralCopied(false), 2400);
    };

    const handleCopyCode = () => {
      if (!myRefCode) return;
      copyTextSafely(myRefCode);
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 2000);
    };

    const handleShareLink = () => {
      if (!shareUrl || !myRefCode) return;
      const shareText =
        lang === 'bn'
          ? `PenguFood-এ আমার রেফারেল কোড ${myRefCode} দিয়ে অ্যাকাউন্ট খুলে ন্যূনতম ৳${refMinOrder} টাকার ১ম অর্ডার করুন: ${shareUrl}`
          : `Join PenguFood using my referral code ${myRefCode} and place a 1st order of at least ৳${refMinOrder}: ${shareUrl}`;
      if (typeof navigator !== 'undefined' && navigator.share) {
        navigator
          .share({ title: 'PenguFood Referral', text: shareText, url: shareUrl })
          .catch(() => handleCopyLink());
      } else {
        handleCopyLink();
      }
    };

    return (
      <div className="min-h-screen bg-[#F7F7F9] pb-24 md:pb-16 pt-4 sm:pt-6">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 space-y-5">
          {/* Header */}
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
                {lang === 'bn' ? 'রেফারেল প্রোগ্রাম' : 'Referral Program'}
              </h1>
              <p className="text-xs text-slate-500">
                {lang === 'bn'
                  ? `বন্ধুদের ইনভাইট করুন এবং প্রতি সফল রেফারে +${refBonus} টোকেন জিতুন`
                  : `Invite friends and earn +${refBonus} tokens for every successful referral`}
              </p>
            </div>
          </div>

          {!activeProfile ? (
            <div className="bg-white rounded-3xl p-6 shadow-sm text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FFF0E6] text-[#FF6B1A] flex items-center justify-center">
                <Gift className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-extrabold text-slate-900">
                  {lang === 'bn'
                    ? `প্রতি রেফারে জিতুন +${refBonus} টোকেন`
                    : `Earn +${refBonus} Tokens per Referral`}
                </h2>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  {lang === 'bn'
                    ? `আপনার নিজস্ব রেফারেল কোড ও লিংক পেতে লগইন করুন। রেফারকৃত বন্ধু ন্যূনতম ৳${refMinOrder} টাকার ১ম অর্ডার করলেই টোকেন পেয়ে যাবেন।`
                    : `Sign in to get your unique referral code & link. Earn bonus tokens when your friend completes a 1st order of ৳${refMinOrder}+.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveView('auth')}
                className="px-6 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold transition-colors cursor-pointer"
              >
                {lang === 'bn' ? 'লগইন / সাইন আপ করুন' : 'Sign In / Sign Up'}
              </button>
            </div>
          ) : (
            <>
              {/* Referral Code & Copy Link Card */}
              <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#FF6B1A] to-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <Gift className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                        {lang === 'bn'
                          ? `প্রতি সফল রেফারে +${refBonus} টোকেন`
                          : `Earn +${refBonus} Tokens per Friend`}
                      </h2>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {lang === 'bn'
                          ? `নতুন অ্যাকাউন্টের ১ম অর্ডার ন্যূনতম ৳${refMinOrder} হতে হবে`
                          : `Friend's 1st delivered order must be at least ৳${refMinOrder}`}
                      </p>
                    </div>
                  </div>
                  {earnedReferralTokens > 0 && (
                    <span className="px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-700 text-xs font-extrabold font-mono shrink-0">
                      +{earnedReferralTokens}
                    </span>
                  )}
                </div>

                {/* Unique Code Display */}
                <div className="bg-[#FAFAFC] rounded-2xl p-4 border border-slate-200/80 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        {lang === 'bn' ? 'আপনার ইউনিক রেফারেল কোড' : 'Your Unique Referral Code'}
                      </span>
                      <span className="text-xl font-black font-mono tracking-widest text-slate-900">
                        {myRefCode}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className={`px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer border ${
                        codeCopied
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-[#FF6B1A] hover:text-[#FF6B1A]'
                      }`}
                    >
                      {codeCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>
                        {codeCopied
                          ? lang === 'bn'
                            ? 'কপি হয়েছে'
                            : 'Copied'
                          : lang === 'bn'
                          ? 'কোড কপি'
                          : 'Copy Code'}
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className={`flex-1 py-3 px-4 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs ${
                        referralCopied
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#FF6B1A] hover:bg-[#E85B0D] text-white'
                      }`}
                    >
                      {referralCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      <span>
                        {referralCopied
                          ? lang === 'bn'
                            ? 'রেফারেল লিংক কপি হয়েছে!'
                            : 'Referral Link Copied!'
                          : lang === 'bn'
                          ? 'লিংক কপি করুন (Copy Link)'
                          : 'Copy Link'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleShareLink}
                      aria-label={lang === 'bn' ? 'শেয়ার করুন' : 'Share Link'}
                      title={lang === 'bn' ? 'শেয়ার করুন' : 'Share Link'}
                      className="p-3 rounded-xl bg-white border border-slate-200 hover:border-[#FF6B1A] text-slate-700 hover:text-[#FF6B1A] transition-colors cursor-pointer shrink-0"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Successful Referrals Progress Card */}
              <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#FF6B1A]" />
                    <span>{lang === 'bn' ? 'সফল রেফারেল অগ্রগতি' : 'Successful Referrals'}</span>
                  </h3>
                  <motion.span
                    key={`${successfulReferrals}-${nextMilestone}`}
                    initial={{ scale: 0.85, opacity: 0.6 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 20 }}
                    className="text-sm font-mono font-black text-slate-900"
                  >
                    {successfulReferrals} / {nextMilestone}
                  </motion.span>
                </div>

                {/* Animated Progress Bar (Framer Motion) */}
                <div className="w-full h-3.5 rounded-full bg-slate-100 overflow-hidden p-0.5">
                  <motion.div
                    initial={{ width: '0%' }}
                    animate={{
                      width: `${successfulReferrals > 0 ? Math.max(8, progressPct) : 0}%`,
                    }}
                    transition={{ type: 'spring', stiffness: 75, damping: 18, mass: 0.9 }}
                    className="relative h-full rounded-full bg-gradient-to-r from-[#FF6B1A] to-amber-400 overflow-hidden"
                  >
                    {successfulReferrals > 0 && (
                      <motion.div
                        initial={{ x: '-100%' }}
                        animate={{ x: '200%' }}
                        transition={{
                          repeat: Infinity,
                          repeatDelay: 2.2,
                          duration: 1.2,
                          ease: 'easeInOut',
                        }}
                        className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent"
                      />
                    )}
                  </motion.div>
                </div>

                <div className="grid grid-cols-3 gap-2.5 pt-1">
                  <div className="bg-[#FAFAFC] rounded-2xl p-3 text-center border border-slate-100">
                    <span className="text-lg font-black font-mono text-slate-900 block">
                      {successfulReferrals}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500">
                      {lang === 'bn' ? 'সফল রেফার' : 'Successful'}
                    </span>
                  </div>
                  <div className="bg-[#FAFAFC] rounded-2xl p-3 text-center border border-slate-100">
                    <span className="text-lg font-black font-mono text-amber-600 block">
                      {pendingReferrals}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500">
                      {lang === 'bn' ? 'অপেক্ষমাণ' : 'Pending'}
                    </span>
                  </div>
                  <div className="bg-[#FAFAFC] rounded-2xl p-3 text-center border border-slate-100">
                    <span className="text-lg font-black font-mono text-emerald-600 block">
                      +{earnedReferralTokens}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500">
                      {lang === 'bn' ? 'অর্জিত টোকেন' : 'Earned'}
                    </span>
                  </div>
                </div>
              </div>

              {/* How It Works */}
              <div className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] space-y-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                  {lang === 'bn' ? 'কিভাবে কাজ করে' : 'How It Works'}
                </h3>
                <div className="space-y-2.5 text-xs font-semibold text-slate-700">
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-orange-50 text-[#FF6B1A] font-mono font-extrabold text-[11px] flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span>
                      {lang === 'bn'
                        ? 'আপনার রেফারেল লিংক বা কোড বন্ধুকে শেয়ার করুন।'
                        : 'Share your unique referral link or code with friends.'}
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-orange-50 text-[#FF6B1A] font-mono font-extrabold text-[11px] flex items-center justify-center shrink-0">
                      2
                    </span>
                    <span>
                      {lang === 'bn'
                        ? `বন্ধু আপনার কোড দিয়ে নতুন অ্যাকাউন্ট খুলে ন্যূনতম ৳${refMinOrder} টাকার ১ম অর্ডার কমপ্লিট করবে।`
                        : `Your friend signs up with your code and completes a 1st order of at least ৳${refMinOrder}.`}
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-orange-50 text-[#FF6B1A] font-mono font-extrabold text-[11px] flex items-center justify-center shrink-0">
                      3
                    </span>
                    <span>
                      {lang === 'bn'
                        ? `অর্ডার ডেলিভারি হলেই আপনার অ্যাকাউন্টে +${refBonus} টোকেন যোগ হবে।`
                        : `Once delivered, +${refBonus} tokens will be added to your account.`}
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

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
              className="w-full p-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold flex items-center justify-center gap-2.5 cursor-pointer shadow-md transition-colors"
            >
              <MessageCircle className="w-5 h-5" />
              <span>{lang === 'bn' ? 'হোয়াটসঅ্যাপ সাপোর্ট (WhatsApp Support)' : 'WhatsApp Support'}</span>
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
              {authMode === 'signup' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'bn' ? 'রেফারেল কোড (ঐচ্ছিক)' : 'Referral Code (Optional)'}
                  </label>
                  <input
                    type="text"
                    value={referralCodeInput}
                    onChange={(e) => setReferralCodeInput(e.target.value.toUpperCase())}
                    placeholder={lang === 'bn' ? 'যেমন: PF321466' : 'e.g. PF321466'}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-mono uppercase"
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={isAuthSubmitting}
                className="w-full py-3.5 rounded-full bg-[#FF6B1A] text-white text-xs font-extrabold cursor-pointer shadow-md"
              >
                {authMode === 'login' ? (lang === 'bn' ? 'লগইন করুন' : 'Login') : (lang === 'bn' ? 'সাইন আপ' : 'Sign Up')}
              </button>
            </form>

            {/* Divider */}
            <div className="relative flex py-2 items-center">
              <div className="flex-grow border-t border-slate-200"></div>
              <span className="flex-shrink mx-4 text-slate-400 text-[11px] font-bold">
                {lang === 'bn' ? 'অথবা' : 'OR'}
              </span>
              <div className="flex-grow border-t border-slate-200"></div>
            </div>

            {/* Google Sign In Button */}
            <button
              type="button"
              onClick={handleGoogleLogin}
              className="w-full py-3 px-4 rounded-full bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-3 transition-colors cursor-pointer shadow-2xs"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <span>{lang === 'bn' ? 'গুগল দিয়ে চালিয়ে যান (Continue with Google)' : 'Continue with Google'}</span>
            </button>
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
        <div className="flex items-center justify-between gap-3">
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

          {/* Top Right Token Balance Badge */}
          {isLoggedIn && currentUser && (
            <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-200 px-3.5 py-1.5 rounded-full shadow-2xs shrink-0">
              <span className="text-sm">🪙</span>
              <span className="text-xs sm:text-sm font-black text-amber-800 font-mono">
                {userPoints} {lang === 'bn' ? 'টোকেন' : 'Tokens'}
              </span>
            </div>
          )}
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
                      referrerPolicy="no-referrer"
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
                <p className="text-xs sm:text-sm text-slate-500 font-mono font-semibold flex items-center gap-1.5 mt-0.5 truncate">
                  <Phone className="w-3.5 h-3.5 text-[#FF6B1A] shrink-0" />
                  <span className="truncate">
                    {currentUser.phone || currentUser.email || (lang === 'bn' ? 'নম্বর যুক্ত করুন' : 'Add phone number')}
                  </span>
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

        {/* 4. Settings Menu */}
        <div className="bg-white rounded-3xl shadow-[0_6px_24px_-6px_rgba(15,23,42,0.06)] overflow-hidden divide-y divide-slate-100">
          {/* Referral Program (Opens dedicated screen) */}
          {Store.getPointsEarningRules().is_enabled &&
            (Store.getPointsEarningRules().referral_bonus ?? 20) > 0 && (
              <button
                type="button"
                onClick={() => setActiveView('referral')}
                className="w-full px-5 py-4 flex items-center justify-between hover:bg-[#FAFAFC] transition-colors cursor-pointer text-left group"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-9 h-9 rounded-full bg-orange-50 text-[#FF6B1A] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Gift className="w-4 h-4" />
                  </div>
                  <span className="text-sm font-extrabold text-slate-900">
                    {lang === 'bn' ? 'রেফারেল প্রোগ্রাম' : 'Referral Program'}
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 group-hover:translate-x-0.5 transition-transform" />
              </button>
            )}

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

          {/* Install App */}
          {isInstallable && !isInstalled && (
            <button
              type="button"
              onClick={install}
              className="w-full px-5 py-4 flex items-center justify-between hover:bg-[#FAFAFC] transition-colors cursor-pointer text-left group"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-full bg-orange-50 text-[#FF6B1A] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                  <Download className="w-4 h-4" />
                </div>
                <span className="text-sm font-extrabold text-slate-900">
                  {lang === 'bn' ? 'অ্যাপ ইনস্টল করুন (Install App)' : 'Install App'}
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 group-hover:translate-x-0.5 transition-transform" />
            </button>
          )}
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
