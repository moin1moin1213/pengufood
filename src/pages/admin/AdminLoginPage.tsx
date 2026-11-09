import { Eye, EyeOff, KeyRound, Lock, Mail, Shield, CheckCircle2 } from 'lucide-react';
import React, { useState } from 'react';
import { Logo } from '../../components/common/Logo';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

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
      const data = await response.json();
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
      const data = await response.json();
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
      const data = await response.json();
      if (response.ok && data?.success) {
        setIsForgotMode(false);
        setForgotStep('send');
        setPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setOtpCode('');
        setSuccessMsg(data.message || 'পাসওয়ার্ড সফলভাবে পরিবর্তিত হয়েছে! এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।');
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
    <div className="min-h-screen bg-[#202124] flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <Logo size="lg" variant="light" onClick={() => navigate('/')} />
        <h2 className="mt-4 text-2xl font-extrabold text-white">
          {lang === 'bn' ? 'অ্যাডমিন ডেসপ্যাচ পোর্টাল' : 'Admin Dispatch Portal'}
        </h2>
        <p className="mt-1 text-xs text-neutral-400">
          Multi-City Central Operations & Real-time Order Control
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="bg-white py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-neutral-700/50 space-y-5">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 text-xs font-bold text-slate-700">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#FF6B1A]" />
              <span>{isForgotMode ? 'অ্যাডমিন পাসওয়ার্ড পুনরুদ্ধার' : 'নিরাপদ অ্যাডমিন এক্সেস'}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsForgotMode(!isForgotMode);
                setErrorMsg('');
                setSuccessMsg('');
                setForgotStep('send');
              }}
              className="text-[#FF6B1A] hover:underline text-xs cursor-pointer"
            >
              {isForgotMode ? '← লগইন পেজে ফিরে যান' : 'পাসওয়ার্ড ভুলে গেছেন?'}
            </button>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {!isForgotMode ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Admin Email / Username
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@pengufood.com"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm text-slate-800 focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Admin Master Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm text-slate-800 font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 px-4 rounded-xl bg-[#202124] hover:bg-neutral-800 disabled:opacity-70 text-white text-xs sm:text-sm font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
              >
                <Shield className="w-4 h-4 text-[#FF6B1A]" />
                <span>{isLoading ? 'যাচাই করা হচ্ছে...' : 'ড্যাশবোর্ডে প্রবেশ করুন / Log In'}</span>
              </button>
            </form>
          ) : forgotStep === 'send' ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 px-4 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-70 text-white text-xs sm:text-sm font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>{isLoading ? 'ওটিপি পাঠানো হচ্ছে...' : 'ওটিপি পাঠান (Send OTP)'}</span>
              </button>
            </form>
          ) : forgotStep === 'verify' ? (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ৬ ডিজিটের ওটিপি কোড (6-digit OTP) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-center text-lg font-mono tracking-widest font-bold focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 px-4 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-70 text-white text-xs sm:text-sm font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{isLoading ? 'যাচাই করা হচ্ছে...' : 'ওটিপি যাচাই করুন (Verify OTP)'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  নতুন মাস্টার পাসওয়ার্ড *
                </label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  কনফার্ম নতুন পাসওয়ার্ড *
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 px-4 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-70 text-white text-xs sm:text-sm font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>{isLoading ? 'সংরক্ষণ করা হচ্ছে...' : 'নতুন পাসওয়ার্ড সেভ করুন'}</span>
              </button>
            </form>
          )}

          <div className="text-center pt-3 border-t border-slate-100">
            <button
              onClick={() => navigate('/')}
              className="text-xs text-slate-500 hover:text-[#FF6B1A] font-semibold cursor-pointer"
            >
              ← কাস্টমার ওয়েবসাইটে ফিরে যান / Back to Website
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
