import { Eye, EyeOff, Lock, Mail, Shield } from 'lucide-react';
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
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setIsLoading(true);

    setTimeout(() => {
      const res = loginAsAdmin(password);
      if (res.success) {
        navigate('/admin');
      } else {
        setErrorMsg(res.message || 'ভুল অ্যাডমিন পাসওয়ার্ড / Invalid administrator credentials');
        setIsLoading(false);
      }
    }, 200);
  };

  return (
    <div className="min-h-screen bg-[#202124] flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <Logo size="lg" variant="light" onClick={() => navigate('/')} />
        <h2 className="mt-4 text-2xl font-extrabold text-white">
          {lang === 'bn' ? 'অ্যাডমিন ডেসপ্যাচ পোর্টাল' : 'Admin Dispatch Portal'}
        </h2>
        <p className="mt-1 text-xs text-neutral-400">
          Mathbaria Central Operations & Real-time Order Control
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="bg-white py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-neutral-700/50 space-y-5">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 text-xs font-bold text-slate-700">
            <Shield className="w-4 h-4 text-[#FF6B1A]" />
            <span>নিরাপদ অ্যাডমিন এক্সেস / Secure Administrator Sign-in</span>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {errorMsg}
            </div>
          )}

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

          <div className="text-center pt-3 border-t border-slate-100">
            <button
              onClick={() => navigate('/')}
              className="text-xs text-slate-500 hover:text-[#FF6B1A] font-semibold"
            >
              ← কাস্টমার ওয়েবসাইটে ফিরে যান / Back to Website
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
