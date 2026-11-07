import {
  Activity,
  CheckCircle2,
  Database,
  Download,
  Eye,
  EyeOff,
  Key,
  Lock,
  MessageCircle,
  Phone,
  RefreshCw,
  Save,
  Server,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { OpenGraphGeneratorModal } from '../../components/common/OpenGraphGeneratorModal';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import {
  isSupabaseConnected,
  refreshSupabaseBackendStatus,
  verifyNoExposedSupabaseKeys,
} from '../../services/supabase';
import { SiteSettings } from '../../types';

interface AdminSettingsPageProps {
  navigate?: (route: string) => void;
}

export const AdminSettingsPage: React.FC<AdminSettingsPageProps> = ({ navigate }) => {
  const { lang } = useLanguage();
  const { isSuperAdmin, unlockSuperAdmin, lockSuperAdmin, changeAdminPassword } = useAuth();

  const [settings, setSettings] = useState<SiteSettings>(() => Store.getSiteSettings());

  // Site fields
  const [bizName, setBizName] = useState(settings.business_name);
  const [bizNameBn, setBizNameBn] = useState(settings.business_name_bn);
  const [phone, setPhone] = useState(settings.contact_number || '01813097020');
  const [whatsapp, setWhatsapp] = useState(settings.whatsapp_number || '01813097020');
  const [hotline, setHotline] = useState(settings.hotline_number || '01813097020');
  const [area, setArea] = useState(settings.service_area);
  const [areaBn, setAreaBn] = useState(settings.service_area_bn);
  const [announcement, setAnnouncement] = useState(settings.announcement);
  const [announcementBn, setAnnouncementBn] = useState(settings.announcement_bn);
  const [isAnnouncementActive, setIsAnnouncementActive] = useState(
    settings.is_announcement_active
  );

  // Auto WhatsApp Settings & API
  const [autoWaOrder, setAutoWaOrder] = useState<boolean>(settings.auto_whatsapp_order ?? true);
  const [autoWaAdminStatus, setAutoWaAdminStatus] = useState<boolean>(
    settings.auto_whatsapp_admin_status ?? true
  );
  const [waWebhookUrl, setWaWebhookUrl] = useState<string>(settings.whatsapp_webhook_url || '');
  const [waApiToken, setWaApiToken] = useState<string>(settings.whatsapp_api_token || '');
  const [showWaToken, setShowWaToken] = useState(false);

  // Super Admin Unlock Gate State
  const [superGatePassword, setSuperGatePassword] = useState('');
  const [showSuperGatePass, setShowSuperGatePass] = useState(false);
  const [superGateError, setSuperGateError] = useState('');
  const [superGateLoading, setSuperGateLoading] = useState(false);

  // Super Admin Server-Side Encrypted Password Change (Requires Old Password + New Password)
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassInput, setShowNewPassInput] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [updatingPass, setUpdatingPass] = useState(false);

  // API Status Inspector
  const [dbConnected, setDbConnected] = useState<boolean>(() => isSupabaseConnected());
  const [checkingApi, setCheckingApi] = useState(false);
  const [lastApiCheck, setLastApiCheck] = useState<string>(() =>
    new Date().toLocaleTimeString()
  );

  const [showOgModal, setShowOgModal] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    verifyNoExposedSupabaseKeys();
    const s = Store.getSiteSettings();
    setSettings(s);
    setBizName(s.business_name);
    setBizNameBn(s.business_name_bn);
    setPhone(s.contact_number);
    setWhatsapp(s.whatsapp_number || '01813097020');
    setHotline(s.hotline_number || '01813097020');
    setArea(s.service_area);
    setAreaBn(s.service_area_bn);
    setAnnouncement(s.announcement);
    setAnnouncementBn(s.announcement_bn);
    setIsAnnouncementActive(s.is_announcement_active);
    setAutoWaOrder(s.auto_whatsapp_order ?? true);
    setAutoWaAdminStatus(s.auto_whatsapp_admin_status ?? true);
    setWaWebhookUrl(s.whatsapp_webhook_url || '');
    setWaApiToken(s.whatsapp_api_token || '');

    refreshSupabaseBackendStatus().then((connected) => {
      setDbConnected(connected);
    });

    const unsub = subscribeToStore(() => {
      const updated = Store.getSiteSettings();
      setSettings(updated);
    });
    return () => unsub();
  }, []);

  const handleUnlockSuperAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuperGateError('');
    setSuperGateLoading(true);
    const res = await unlockSuperAdmin(superGatePassword);
    setSuperGateLoading(false);
    if (res.success) {
      setSuperGatePassword('');
    } else {
      setSuperGateError(
        res.message ||
          (lang === 'bn'
            ? 'ভুল সুপার অ্যাডমিন পাসওয়ার্ড!'
            : 'Incorrect Super Admin password!')
      );
    }
  };

  // Super Admin Password Gate (Opened when clicking Logo 4 times)
  if (!isSuperAdmin) {
    return (
      <div className="p-6 sm:p-12 max-w-md mx-auto">
        <div className="bg-white rounded-3xl border-2 border-amber-200/90 shadow-lg p-6 sm:p-8 space-y-5">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto shadow-2xs">
              <Lock className="w-8 h-8" />
            </div>
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold uppercase tracking-wider">
              SUPER ADMIN SECURITY GATE
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              {lang === 'bn'
                ? 'সুপার অ্যাডমিন প্যানেলে প্রবেশ করুন'
                : 'Unlock Super Admin Panel'}
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              {lang === 'bn'
                ? 'পাসওয়ার্ড পরিবর্তন, API ও সম্পূর্ণ সেটিংস দেখতে আপনার সুপার অ্যাডমিন পাসওয়ার্ড দিন।'
                : 'Enter your Super Admin password to access password controls, APIs, and system settings.'}
            </p>
          </div>

          {superGateError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700 text-center">
              {superGateError}
            </div>
          )}

          <form onSubmit={handleUnlockSuperAdmin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {lang === 'bn' ? 'সুপার অ্যাডমিন পাসওয়ার্ড *' : 'Super Admin Password *'}
              </label>
              <div className="relative flex items-center">
                <Key className="absolute left-3.5 w-4 h-4 text-amber-600 pointer-events-none" />
                <input
                  type={showSuperGatePass ? 'text' : 'password'}
                  required
                  autoFocus
                  value={superGatePassword}
                  onChange={(e) => setSuperGatePassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
                <button
                  type="button"
                  onClick={() => setShowSuperGatePass(!showSuperGatePass)}
                  className="absolute right-3 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showSuperGatePass ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={superGateLoading}
              className="w-full py-3 rounded-xl bg-[#202124] hover:bg-neutral-800 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
            >
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              <span>
                {superGateLoading
                  ? lang === 'bn'
                    ? 'যাচাই করা হচ্ছে...'
                    : 'Verifying...'
                  : lang === 'bn'
                  ? 'সুপার অ্যাডমিন আনলক করুন'
                  : 'Unlock Super Admin'}
              </span>
            </button>
          </form>

          {navigate && (
            <div className="text-center pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="text-xs font-bold text-slate-500 hover:text-[#FF6B1A] transition-colors cursor-pointer"
              >
                {lang === 'bn' ? '← ড্যাশবোর্ডে ফিরে যান' : '← Back to Dashboard'}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const handleTestApiStatus = async () => {
    setCheckingApi(true);
    const connected = await refreshSupabaseBackendStatus();
    setDbConnected(connected);
    setLastApiCheck(new Date().toLocaleTimeString());
    setTimeout(() => setCheckingApi(false), 300);
  };

  const handleSaveGeneral = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = Store.updateSiteSettings({
      business_name: bizName.trim(),
      business_name_bn: bizNameBn.trim(),
      contact_number: hotline.trim() || phone.trim() || '01813097020',
      whatsapp_number: whatsapp.trim() || '01813097020',
      hotline_number: hotline.trim() || '01813097020',
      service_area: area.trim(),
      service_area_bn: areaBn.trim(),
      announcement: announcement.trim(),
      announcement_bn: announcementBn.trim(),
      is_announcement_active: isAnnouncementActive,
      auto_whatsapp_order: autoWaOrder,
      auto_whatsapp_admin_status: autoWaAdminStatus,
      whatsapp_webhook_url: waWebhookUrl.trim(),
      whatsapp_api_token: waApiToken.trim(),
    });
    setSettings(updated);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const handleSuperAdminChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);

    if (newPassword !== confirmPassword) {
      setPasswordMsg({
        text:
          lang === 'bn'
            ? 'নতুন পাসওয়ার্ড দুটি মেলেনি!'
            : 'New passwords do not match!',
        error: true,
      });
      return;
    }

    setUpdatingPass(true);
    const res = await changeAdminPassword(oldPassword, newPassword);
    setUpdatingPass(false);

    if (res.success) {
      setPasswordMsg({
        text:
          res.message ||
          (lang === 'bn'
            ? 'পাসওয়ার্ড সার্ভারে এনক্রিপ্টেড (Scrypt Hash) অবস্থায় সেভ হয়েছে!'
            : 'Password encrypted and updated on server!'),
        error: false,
      });
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } else {
      setPasswordMsg({
        text: res.message || 'Failed to update password',
        error: true,
      });
    }
  };

  const handleClearOrders = () => {
    if (
      confirm(
        'সতর্কতা: আপনি কি নিশ্চিত যে সমস্ত অর্ডার মুছে ফেলতে চান? এটি সকল টেস্ট অর্ডার শূন্য করে দেবে।'
      )
    ) {
      Store.clearAllOrders();
    }
  };

  const handleClearDummyData = () => {
    if (confirm('সব ডামি রেস্তোরাঁ ও ডামি খাবার কি মুছে ফেলতে চান?')) {
      Store.clearAllDummyData();
    }
  };

  const handleWipeAllCatalog = () => {
    if (
      confirm(
        'সতর্কতা: এটি সকল রেস্তোরাঁ ও খাবার সম্পূর্ণ মুছে শূন্য করবে যাতে আপনি নিজে আসল রেস্তোরাঁ ও খাবার যুক্ত করতে পারেন। নিশ্চিত তো?'
      )
    ) {
      Store.clearAllFoodsAndRestaurants();
    }
  };

  return (
    <div className="p-4 sm:p-8 space-y-7 max-w-5xl">
      {/* Super Admin Top Banner */}
      <div className="bg-gradient-to-r from-[#202124] via-neutral-900 to-slate-900 text-white p-5 sm:p-6 rounded-2xl border border-amber-500/40 shadow-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[11px] font-extrabold uppercase tracking-wider">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'সুপার অ্যাডমিন মোড সক্রিয়' : 'Super Admin Mode Active'}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
            {lang === 'bn'
              ? 'সুপার অ্যাডমিন কন্ট্রোল প্যানেল ও সেটিংস'
              : 'Super Admin Control Center & Settings'}
          </h1>
          <p className="text-xs text-neutral-300">
            {lang === 'bn'
              ? 'অ্যাডমিন প্যানেল পাসওয়ার্ড পরিবর্তন, API ও ওয়েবহুক নিরীক্ষণ এবং সম্পূর্ণ সিস্টেম সেটিংস'
              : 'Manage Admin Panel password, inspect APIs & webhooks, and control full system settings'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto shrink-0">
          {saveSuccess && (
            <div className="px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>{lang === 'bn' ? 'সেভ হয়েছে!' : 'Saved!'}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              lockSuperAdmin();
              if (navigate) navigate('/admin');
            }}
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'সুপার অ্যাডমিন লক করুন' : 'Lock Super Admin'}</span>
          </button>
        </div>
      </div>

      {/* 1. SUPER ADMIN EXCLUSIVE: Server-Encrypted Admin Password Change (Zero Readability) */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border-2 border-amber-200/90 shadow-2xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center shrink-0">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                {lang === 'bn'
                  ? 'অ্যাডমিন পাসওয়ার্ড পরিবর্তন (Node.js Server + Supabase SQL এনক্রিপ্টেড)'
                  : 'Admin Password Update (Node.js Server + Supabase SQL Encrypted)'}
              </h2>
              <p className="text-xs text-slate-500">
                {lang === 'bn'
                  ? 'পাসওয়ার্ড ওয়ান-ওয়ে Scrypt Hash হিসেবে Node.js সার্ভার এবং Supabase SQL (`public.admin_security_vault` ও `site_settings`) ডাটাবেজে সংরক্ষিত থাকে — ফ্রন্টএন্ড থেকে সম্পূর্ণ বিচ্ছিন্ন'
                  : 'Stored as an irreversible one-way Scrypt hash in both Node.js Server and Supabase SQL (public.admin_security_vault) — completely isolated from frontend'}
              </p>
            </div>
          </div>

          {/* Unreadable Vault Security Status Pill */}
          <div className="bg-slate-900 text-white px-3.5 py-2 rounded-xl flex items-center gap-2 self-start sm:self-auto shrink-0 border border-emerald-500/40">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="text-[11px] leading-tight">
              <span className="font-extrabold text-emerald-400 block">
                {lang === 'bn' ? 'Server + Supabase SQL ভল্ট' : 'Server + Supabase SQL Vault'}
              </span>
              <span className="text-neutral-400 font-mono text-[10px]">
                admin_security_vault (Scrypt)
              </span>
            </div>
          </div>
        </div>

        {passwordMsg && (
          <div
            className={`p-3.5 rounded-xl text-xs font-bold ${
              passwordMsg.error
                ? 'bg-red-50 text-red-700 border border-red-200'
                : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
            }`}
          >
            {passwordMsg.text}
          </div>
        )}

        <form onSubmit={handleSuperAdminChangePassword} className="space-y-4 max-w-xl">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {lang === 'bn' ? 'বর্তমান পাসওয়ার্ড (Old Password) *' : 'Current Password *'}
            </label>
            <input
              type={showNewPassInput ? 'text' : 'password'}
              required
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              placeholder={lang === 'bn' ? 'বর্তমান পাসওয়ার্ড লিখুন' : 'Enter current password'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {lang === 'bn' ? 'নতুন অ্যাডমিন পাসওয়ার্ড *' : 'New Admin Password *'}
              </label>
              <div className="relative flex items-center">
                <input
                  type={showNewPassInput ? 'text' : 'password'}
                  required
                  minLength={4}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={lang === 'bn' ? 'নতুন পাসওয়ার্ড লিখুন' : 'Enter new password'}
                  className="w-full pl-3.5 pr-9 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassInput(!showNewPassInput)}
                  className="absolute right-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showNewPassInput ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {lang === 'bn' ? 'পুনরায় নতুন পাসওয়ার্ড দিন *' : 'Confirm New Password *'}
              </label>
              <input
                type={showNewPassInput ? 'text' : 'password'}
                required
                minLength={4}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={lang === 'bn' ? 'আবার নতুন পাসওয়ার্ড লিখুন' : 'Confirm new password'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={updatingPass}
            className="px-5 py-2.5 rounded-xl bg-[#202124] hover:bg-neutral-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer"
          >
            <Key className="w-4 h-4 text-amber-400" />
            <span>
              {updatingPass
                ? lang === 'bn'
                  ? 'যাচাই ও সেভ হচ্ছে...'
                  : 'Verifying & Saving...'
                : lang === 'bn'
                ? 'পাসওয়ার্ড পরিবর্তন করুন'
                : 'Change Password'}
            </span>
          </button>
        </form>
      </div>

      {/* 2. SUPER ADMIN EXCLUSIVE: API & System Endpoints Status */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center shrink-0">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                {lang === 'bn'
                  ? 'API ও ব্যাকএন্ড সার্ভিস স্ট্যাটাস (Super Admin API Monitor)'
                  : 'API & Backend Service Inspector (Super Admin)'}
              </h2>
              <p className="text-xs text-slate-500">
                {lang === 'bn'
                  ? 'সার্ভার API এন্ডপয়েন্ট, ডাটাবেজ প্রক্সি ও হোয়াটসঅ্যাপ গেটওয়ে কানেকশন স্ট্যাটাস'
                  : 'Monitor live server API endpoints, database proxy, and WhatsApp gateway status'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleTestApiStatus}
            disabled={checkingApi}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingApi ? 'animate-spin text-[#FF6B1A]' : ''}`} />
            <span>{lang === 'bn' ? 'API টেস্ট করুন' : 'Test API Connection'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
            <div className="flex items-center justify-between text-xs font-bold text-slate-600">
              <span>Database API</span>
              <Database className="w-4 h-4 text-blue-600" />
            </div>
            <p className="font-mono text-xs font-extrabold text-slate-900">/api/supabase/query</p>
            <span
              className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                dbConnected
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {dbConnected ? 'Cloud Connected' : 'Local Store Mode'}
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
            <div className="flex items-center justify-between text-xs font-bold text-slate-600">
              <span>Storage Upload API</span>
              <Server className="w-4 h-4 text-purple-600" />
            </div>
            <p className="font-mono text-xs font-extrabold text-slate-900">/api/supabase/storage</p>
            <span className="inline-block px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
              Active (Direct Upload)
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
            <div className="flex items-center justify-between text-xs font-bold text-slate-600">
              <span>Security Audit API</span>
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="font-mono text-xs font-extrabold text-slate-900">
              /api/security/supabase-audit
            </p>
            <span className="inline-block px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
              Protected (Server Env)
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
            <div className="flex items-center justify-between text-xs font-bold text-slate-600">
              <span>WhatsApp Webhook</span>
              <Activity className="w-4 h-4 text-[#FF6B1A]" />
            </div>
            <p className="font-mono text-xs font-extrabold text-slate-900 truncate">
              {waWebhookUrl ? waWebhookUrl : 'Direct WhatsApp Mode'}
            </p>
            <span className="inline-block px-2 py-0.5 rounded bg-orange-100 text-orange-800 text-[10px] font-bold">
              Checked: {lastApiCheck}
            </span>
          </div>
        </div>
      </div>

      {/* 3. Auto WhatsApp API & Full Storefront Settings */}
      <form
        onSubmit={handleSaveGeneral}
        className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-5"
      >
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <MessageCircle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              {lang === 'bn'
                ? 'অটো হোয়াটসঅ্যাপ API ও স্টোরফ্রন্ট সেটিংস'
                : 'Auto WhatsApp API & Storefront Settings'}
            </h2>
            <p className="text-xs text-slate-500">
              {lang === 'bn'
                ? 'হোয়াটসঅ্যাপ API ওয়েবহুক, টোকেন, হটলাইন নম্বর এবং প্রতিষ্ঠানের তথ্য পরিবর্তন করুন'
                : 'Configure WhatsApp API webhook, token, hotline numbers, and business info'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={autoWaOrder}
              onChange={(e) => setAutoWaOrder(e.target.checked)}
              className="w-4 h-4 text-emerald-600 rounded mt-0.5"
            />
            <div>
              <span className="text-xs font-extrabold text-slate-900 block">
                {lang === 'bn'
                  ? '১. কাস্টমার অর্ডার দিলে অটো হোয়াটসঅ্যাপ চালু'
                  : '1. Auto WhatsApp on Customer Order'}
              </span>
              <span className="text-[11px] text-slate-600 mt-0.5 block leading-relaxed">
                {lang === 'bn'
                  ? 'কাস্টমার অর্ডার প্লেস করার সাথে সাথে অর্ডার রিসিটসহ হোয়াটসঅ্যাপ মেসেজ অটো ট্রিগার হবে।'
                  : 'Automatically trigger WhatsApp receipt message when a customer places an order.'}
              </span>
            </div>
          </label>

          <label className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={autoWaAdminStatus}
              onChange={(e) => setAutoWaAdminStatus(e.target.checked)}
              className="w-4 h-4 text-emerald-600 rounded mt-0.5"
            />
            <div>
              <span className="text-xs font-extrabold text-slate-900 block">
                {lang === 'bn'
                  ? '২. অর্ডার স্ট্যাটাস আপডেট করলে অটো হোয়াটসঅ্যাপ মেসেজ'
                  : '2. Auto WhatsApp on Order Status Update'}
              </span>
              <span className="text-[11px] text-slate-600 mt-0.5 block leading-relaxed">
                {lang === 'bn'
                  ? 'অর্ডার ম্যানেজমেন্ট থেকে স্ট্যাটাস পরিবর্তন করলে কাস্টমারের নম্বরে সরাসরি আপডেট মেসেজ যাবে।'
                  : 'Automatically send status update message to customer on WhatsApp.'}
              </span>
            </div>
          </label>
        </div>

        {/* WhatsApp Gateway API / Token (Visible & Editable by Super Admin) */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
          <div>
            <h4 className="text-xs font-bold text-slate-800">
              {lang === 'bn'
                ? 'হোয়াটসঅ্যাপ Gateway API URL ও Secret Token (Super Admin)'
                : 'WhatsApp Gateway API URL & Secret Token (Super Admin)'}
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {lang === 'bn'
                ? 'থার্ড-পার্টি WhatsApp Gateway API (যেমন UltraMsg, GreenAPI, WaSender) সংযুক্ত করতে নিচের API URL ও Token ব্যবহার করুন।'
                : 'Configure third-party WhatsApp Gateway API URL and token for background messaging.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                WhatsApp Gateway Webhook / API URL
              </label>
              <input
                type="url"
                value={waWebhookUrl}
                onChange={(e) => setWaWebhookUrl(e.target.value)}
                placeholder="https://api.ultramsg.com/instance.../messages/chat"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono focus:outline-hidden focus:border-[#FF6B1A]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                API Token / Secret Key
              </label>
              <div className="relative flex items-center">
                <input
                  type={showWaToken ? 'text' : 'password'}
                  value={waApiToken}
                  onChange={(e) => setWaApiToken(e.target.value)}
                  placeholder="Gateway API token"
                  className="w-full pl-3 pr-9 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono focus:outline-hidden focus:border-[#FF6B1A]"
                />
                <button
                  type="button"
                  onClick={() => setShowWaToken(!showWaToken)}
                  className="absolute right-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showWaToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Storefront & Contact Information */}
        <h3 className="text-sm font-extrabold text-slate-900 border-b border-slate-100 pt-2 pb-2">
          {lang === 'bn'
            ? 'স্টোরফ্রন্ট ও হটলাইন নম্বর সেটিংস'
            : 'Storefront & Hotline Settings'}
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Business Name (English)
            </label>
            <input
              type="text"
              required
              value={bizName}
              onChange={(e) => setBizName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              প্রতিষ্ঠানের নাম (বাংলা)
            </label>
            <input
              type="text"
              required
              value={bizNameBn}
              onChange={(e) => setBizNameBn(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Customer Support Hotline
            </label>
            <div className="relative">
              <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                required
                value={hotline}
                onChange={(e) => {
                  setHotline(e.target.value);
                  setPhone(e.target.value);
                }}
                placeholder="01813097020"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Official WhatsApp Number
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-emerald-600">
                WA
              </span>
              <input
                type="text"
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="01813097020"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Main Service Region
            </label>
            <input
              type="text"
              required
              value={area}
              onChange={(e) => setArea(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            />
          </div>
        </div>

        {/* Announcements */}
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">Top Announcement Banner</span>
            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={isAnnouncementActive}
                onChange={(e) => setIsAnnouncementActive(e.target.checked)}
                className="w-4 h-4 text-[#FF6B1A] rounded"
              />
              <span>Banner Active</span>
            </label>
          </div>

          <div>
            <label className="block text-xs text-slate-500 mb-1">
              Announcement Message (English)
            </label>
            <input
              type="text"
              value={announcement}
              onChange={(e) => setAnnouncement(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-500 mb-1">ঘোষণা বার্তা (বাংলা)</label>
            <input
              type="text"
              value={announcementBn}
              onChange={(e) => setAnnouncementBn(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            />
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex items-center justify-end">
          <button
            type="submit"
            className="px-6 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{lang === 'bn' ? 'সব সেটিংস সেভ করুন' : 'Save All Settings'}</span>
          </button>
        </div>
      </form>

      {/* 4. SEO & Dynamic Open Graph Social Sharing Card (Super Admin) */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#FF6B1A] flex items-center justify-center shadow-2xs">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  {lang === 'bn'
                    ? 'এসইও ও সোশ্যাল কার্ড জেনারেটর'
                    : 'SEO & Dynamic Social Share Card'}
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-mono text-[10px] font-bold border border-emerald-200">
                  1200×630 HD
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {lang === 'bn'
                  ? 'ফেসবুক ও হোয়াটসঅ্যাপে শেয়ার করার জন্য ব্র্যান্ডেড সোশ্যাল কার্ড তৈরি ও ডাউনলোড করুন'
                  : 'Generate and download branded social share cards for Facebook & WhatsApp'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowOgModal(true)}
            className="px-4 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold transition-all shadow-xs flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>{lang === 'bn' ? 'সোশ্যাল কার্ড তৈরি করুন' : 'Open Social Card Generator'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center bg-slate-50/70 p-4 rounded-xl border border-slate-200">
          <div className="md:col-span-2 overflow-hidden rounded-xl border border-slate-200 shadow-xs bg-white p-6 flex items-center justify-center gap-4">
            <img
              src="/assets/aistudio/file_00000000f0dc82089e50a4110908cc57_dfba1997.png"
              alt="PenguFood OpenGraph Logo"
              className="w-24 h-24 rounded-2xl object-contain shadow-sm border border-slate-100"
            />
            <div>
              <h4 className="text-base font-extrabold text-slate-900">
                PenguFood – Family time, Food time
              </h4>
              <p className="text-xs text-slate-500 mt-1">
                {lang === 'bn'
                  ? 'হোম লিংক শেয়ার করলে এই লোগো দেখাবে, আর খাবার বা রেস্তোরাঁর লিংক শেয়ার করলে স্বয়ংক্রিয়ভাবে সেই খাবার বা রেস্তোরাঁর ছবি ও নাম দেখাবে।'
                  : 'Sharing the main link shows the PenguFood logo; sharing any food or restaurant link automatically previews its photo and title.'}
              </p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Dynamic Link Preview
              </span>
              <p className="font-bold text-slate-800">Logo + Dynamic Food & Restaurant Photos</p>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowOgModal(true)}
                className="w-full px-3 py-2 rounded-lg bg-[#202124] hover:bg-neutral-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#FF6B1A]" />
                <span>
                  {lang === 'bn' ? 'কাস্টমাইজ ও ডাউনলোড' : 'Customize & Export Social Card'}
                </span>
              </button>

              <a
                href="/assets/aistudio/file_00000000f0dc82089e50a4110908cc57_dfba1997.png"
                download="pengufood-logo.png"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-center"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Brand Logo</span>
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* 4.5 Multi-Location Supabase Schema Migration (`location_id` Partitioning) */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-indigo-200/90 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200 flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-extrabold text-slate-900">
                  {lang === 'bn'
                    ? 'মাল্টি-লোকেশন ডাটা পার্টিশনিং SQL মাইগ্রেশন (location_id)'
                    : 'Multi-Location Data Partitioning SQL Migration (location_id)'}
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-mono text-[10px] font-bold border border-indigo-200">
                  20261107_multi_location_partitioning.sql
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === 'bn'
                  ? 'একাধিক শহরে স্কেল করার জন্য orders, restaurants, riders ও delivery_areas টেবিলে location_id এবং কম্পোজিট ইনডেক্স যুক্ত করার নন-ডেস্ট্রাক্টিভ SQL স্ক্রিপ্ট'
                  : 'Non-destructive Supabase SQL migration adding location_id partitioning and composite indexes to orders, restaurants, riders, and delivery_areas'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const sql = Store.generateMultiLocationMigrationSql();
                navigator.clipboard.writeText(sql);
                setSaveSuccess(true);
                setTimeout(() => setSaveSuccess(false), 2500);
              }}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'SQL কপি করুন' : 'Copy Migration SQL'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const sql = Store.generateMultiLocationMigrationSql();
                const blob = new Blob([sql], { type: 'text/sql;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = '20261107_multi_location_partitioning.sql';
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>.sql ডাউনলোড</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
            <span className="font-mono font-bold text-indigo-700 block">public.locations</span>
            <span className="text-[11px] text-slate-500">মাস্টার শহর ও রিজিয়ন টেবিল</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
            <span className="font-mono font-bold text-indigo-700 block">orders.location_id</span>
            <span className="text-[11px] text-slate-500">শহরভিত্তিক অর্ডার পার্টিশনিং</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
            <span className="font-mono font-bold text-indigo-700 block">restaurants.location_id</span>
            <span className="text-[11px] text-slate-500">শহরভিত্তিক রেস্তোরাঁ ইনডেক্স</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
            <span className="font-mono font-bold text-indigo-700 block">riders.location_id</span>
            <span className="text-[11px] text-slate-500">শহরভিত্তিক রাইডার ডিসপ্যাচ</span>
          </div>
        </div>

        <pre className="p-3.5 rounded-xl bg-slate-950 text-emerald-400 font-mono text-[11px] overflow-x-auto max-h-52 leading-relaxed border border-slate-800">
          {Store.generateMultiLocationMigrationSql()}
        </pre>
      </div>

      {/* 5. Production Database Maintenance Card */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
          <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {lang === 'bn'
                ? 'প্রোডাকশন ডেটা কন্ট্রোল (Super Admin)'
                : 'Production Data Operations (Super Admin)'}
            </h2>
            <p className="text-xs text-slate-500">
              {lang === 'bn'
                ? 'টেস্ট অর্ডার মুছুন অথবা ক্যাটালগ রিসেট করুন'
                : 'Clean testing records or reset restaurant catalog'}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-2">
          <div>
            <h4 className="text-xs font-bold text-red-700">
              {lang === 'bn' ? 'ডামি ডেটা ডিলিট করুন' : 'Clear All Dummy Data'}
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {lang === 'bn'
                ? 'সকল পরীক্ষামূলক ডামি রেস্তোরাঁ ও ডামি খাবার এক ক্লিকে মুছে ফেলুন। আপনার যুক্ত করা আসল ডেটা সংরক্ষিত থাকবে।'
                : 'Remove any demo restaurants and sample items while preserving real data.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleClearDummyData}
            className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs transition-colors shrink-0 cursor-pointer"
          >
            {lang === 'bn' ? 'ডামি ডেটা মুছুন' : 'Clear All Dummy Data'}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-3 border-t border-slate-100">
          <div>
            <h4 className="text-xs font-bold text-slate-800">
              {lang === 'bn'
                ? 'ক্যাটালগ সম্পূর্ণ খালি করুন (Blank Slate)'
                : 'Wipe Catalog to 100% Blank Slate'}
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {lang === 'bn'
                ? 'রেস্তোরাঁ এবং খাবার তালিকা সম্পূর্ণ শূন্য (০) করুন যাতে শুরু থেকে আপনার আসল খাবার ও রেস্তোরাঁ যুক্ত করতে পারেন।'
                : 'Reset all restaurants and foods to zero.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleWipeAllCatalog}
            className="px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold transition-colors shrink-0 cursor-pointer"
          >
            {lang === 'bn' ? 'সব খালি করুন' : 'Wipe to Blank Slate'}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-3 border-t border-slate-100">
          <div>
            <h4 className="text-xs font-bold text-slate-800">
              {lang === 'bn' ? 'সকল অর্ডার মুছে ফেলুন' : 'Clear All Orders'}
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {lang === 'bn'
                ? 'সকল টেস্ট অর্ডার মুছে ফেলুন যাতে লাইভ প্রোডাকশনে প্রকৃত কাস্টমার অর্ডার আলাদা থাকে।'
                : 'Delete all test orders before production launch.'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleClearOrders}
            className="px-4 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold transition-colors shrink-0 cursor-pointer"
          >
            {lang === 'bn' ? 'অর্ডার ক্লিয়ার করুন' : 'Clear All Orders'}
          </button>
        </div>
      </div>

      {/* Dynamic Open Graph Generator Modal */}
      <OpenGraphGeneratorModal isOpen={showOgModal} onClose={() => setShowOgModal(false)} />
    </div>
  );
};
