import { CheckCircle2, Eye, EyeOff, KeyRound, Lock, User } from 'lucide-react';
import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { safeResponseJson } from '../../utils/safeFetch';

interface AdminLoginPageProps {
  navigate: (route: string) => void;
}

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({ navigate }) => {
  const { lang } = useLanguage();
  const { loginAsAdmin } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Forgot password OTP flow state
  const [isForgotMode, setIsForgotMode] = useState(false);
  const [forgotStep, setForgotStep] = useState<'send' | 'verify' | 'new_pass'>('send');
  const [otpCode, setOtpCode] = useState('');
  const [otpToken, setOtpToken] = useState('');
  const [verifiedToken, setVerifiedToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setIsLoading(true);

    const res = await loginAsAdmin(password);
    if (res.success) {
      navigate('/admin');
    } else {
      setErrorMsg(res.message || 'ভুল অ্যাডমিন পাসওয়ার্ড / Invalid administrator credentials');
      setIsLoading(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/admin/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const { data } = await safeResponseJson(response);
      if (response.ok && data?.success) {
        setOtpToken(data.otpToken);
        setForgotStep('verify');
        setSuccessMsg(data.message || 'অ্যাডমিন ওটিপি সফলভাবে পাঠানো হয়েছে।');
      } else {
        setErrorMsg(data?.message || 'ওটিপি পাঠানো যায়নি। আবার চেষ্টা করুন।');
      }
    } catch {
      setErrorMsg('সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!otpCode.trim() || otpCode.trim().length < 6) {
      setErrorMsg('সঠিক ৬ ডিজিটের ওটিপি কোডটি লিখুন।');
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch('/api/admin/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ otp: otpCode.trim(), otpToken }),
      });
      const { data } = await safeResponseJson(response);
      if (response.ok && data?.success) {
        setVerifiedToken(data.verifiedToken);
        setForgotStep('new_pass');
        setSuccessMsg('ওটিপি সফলভাবে যাচাই হয়েছে। নতুন পাসওয়ার্ড সেট করুন।');
      } else {
        setErrorMsg(data?.message || 'ভুল ওটিপি কোড!');
      }
    } catch {
      setErrorMsg('ওটিপি যাচাই করা সম্ভব হয়নি।');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!newPassword.trim() || newPassword.trim().length < 4) {
      setErrorMsg('নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
      return;
    }
    if (newPassword.trim() !== confirmPassword.trim()) {
      setErrorMsg('নতুন পাসওয়ার্ড এবং কনফার্ম পাসওয়ার্ড মিলছে না!');
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch('/api/admin/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword: newPassword.trim(), verifiedToken }),
      });
      const { data } = await safeResponseJson(response);
      if (response.ok && data?.success) {
        setIsForgotMode(false);
        setForgotStep('send');
        setPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setOtpCode('');
        setSuccessMsg(
          data.message || 'পাসওয়ার্ড সফলভাবে পরিবর্তিত হয়েছে! এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।'
        );
      } else {
        setErrorMsg(data?.message || 'পাসওয়ার্ড পরিবর্তন করা যায়নি।');
      }
    } catch {
      setErrorMsg('পাসওয়ার্ড রিসেট করা সম্ভব হয়নি।');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF6EE] flex items-center justify-center p-0 sm:p-6">
      <div className="relative w-full min-h-screen sm:min-h-[680px] sm:max-w-[420px] bg-white sm:rounded-[32px] shadow-2xl overflow-hidden flex flex-col justify-between border border-orange-100/70">
        {/* Top-Left Curved Orange Wave Backdrop */}
        <div className="pointer-events-none select-none relative">
          <svg
            viewBox="0 0 420 150"
            className="w-full h-36 block"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M0,0 L215,0 C190,65 110,95 0,138 Z"
              fill="#FF6B1A"
            />
            <path
              d="M270,0 C245,45 190,78 90,108"
              fill="none"
              stroke="#FFF1E6"
              strokeWidth="2"
              opacity="0.4"
            />
          </svg>
        </div>

        {/* Center Brand & Form Content */}
        <div className="relative z-10 px-7 sm:px-9 -mt-12 flex-1 flex flex-col justify-center">
          {/* Mascot & Brand Title */}
          <div className="text-center space-y-2 mb-6">
            <img
              src="/assets/aistudio/file_00000000f0dc82089e50a4110908cc57_dfba1997.png"
              alt="PenguFood Mascot"
              referrerPolicy="no-referrer"
              className="w-28 h-28 mx-auto object-contain drop-shadow-md"
            />
            <div>
              <h1 className="text-2xl font-black tracking-tight">
                <span className="text-[#202124]">Pengu</span>
                <span className="text-[#FF6B1A]">Food</span>
              </h1>
              <p className="text-xs font-extrabold text-[#202124] mt-0.5">
                {lang === 'bn' ? 'অ্যাডমিন পোর্টাল' : 'Admin Portal'}
              </p>
            </div>
          </div>

          <div className="text-center mb-5">
            <h2 className="text-xl font-extrabold text-[#202124]">
              {isForgotMode
                ? lang === 'bn'
                  ? 'পাসওয়ার্ড পুনরুদ্ধার'
                  : 'Recover Password'
                : lang === 'bn'
                ? 'অ্যাডমিন লগইন'
                : 'Admin Login'}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {isForgotMode
                ? lang === 'bn'
                  ? 'OTP যাচাই করে নতুন পাসওয়ার্ড সেট করুন'
                  : 'Verify OTP to reset admin password'
                : lang === 'bn'
                ? 'পেঙ্গুফুড পরিচালনা করতে সাইন-ইন করুন'
                : 'Sign in to manage PenguFood'}
            </p>
          </div>

          {errorMsg && (
            <div className="mb-3.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="mb-3.5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {!isForgotMode ? (
            <form onSubmit={handleLogin} className="space-y-3.5">
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email Address"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-[#202124] placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/30 focus:border-[#FF6B1A]"
                />
              </div>

              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full pl-10 pr-10 py-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm text-[#202124] placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]/30 focus:border-[#FF6B1A]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-70 text-white text-sm font-extrabold transition-colors shadow-sm cursor-pointer"
              >
                {isLoading ? (lang === 'bn' ? 'যাচাই হচ্ছে...' : 'Signing in...') : lang === 'bn' ? 'লগইন' : 'Login'}
              </button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsForgotMode(true);
                    setErrorMsg('');
                    setSuccessMsg('');
                    setForgotStep('send');
                  }}
                  className="text-xs font-bold text-[#FF6B1A] hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot Password?'}
                </button>
              </div>
            </form>
          ) : forgotStep === 'send' ? (
            <form onSubmit={handleSendOtp} className="space-y-3.5">
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-70 text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>{isLoading ? 'ওটিপি পাঠানো হচ্ছে...' : 'Send Admin OTP'}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsForgotMode(false)}
                className="w-full text-center text-xs font-bold text-slate-500 hover:text-[#202124] cursor-pointer"
              >
                ← Back to Login
              </button>
            </form>
          ) : forgotStep === 'verify' ? (
            <form onSubmit={handleVerifyOtp} className="space-y-3.5">
              <input
                type="text"
                required
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="6-digit OTP"
                className="w-full px-4 py-3 rounded-xl border border-slate-200 text-center text-lg font-mono tracking-widest font-bold focus:outline-hidden focus:border-[#FF6B1A]"
              />
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-70 text-white text-sm font-extrabold cursor-pointer"
              >
                {isLoading ? 'যাচাই হচ্ছে...' : 'Verify OTP'}
              </button>
              <button
                type="button"
                onClick={() => setIsForgotMode(false)}
                className="w-full text-center text-xs font-bold text-slate-500 hover:text-[#202124] cursor-pointer"
              >
                ← Back to Login
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} className="space-y-3.5">
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New Master Password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:border-[#FF6B1A]"
              />
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm Password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:border-[#FF6B1A]"
              />
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-70 text-white text-sm font-extrabold cursor-pointer"
              >
                {isLoading ? 'সংরক্ষণ হচ্ছে...' : 'Save New Password'}
              </button>
            </form>
          )}
        </div>

        {/* Bottom Copyright & Curved Orange Wave Accent */}
        <div className="relative pt-6 pb-4 text-center">
          <p className="relative z-10 text-[11px] font-medium text-slate-500">
            © 2026 PenguFood
          </p>
          <svg
            viewBox="0 0 420 75"
            className="w-full h-14 absolute bottom-0 left-0 right-0 pointer-events-none"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M0,75 C135,55 280,45 420,10 L420,75 Z"
              fill="#FF6B1A"
            />
          </svg>
        </div>
      </div>
    </div>
  );
};
