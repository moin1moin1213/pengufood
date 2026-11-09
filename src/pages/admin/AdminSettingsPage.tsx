import {
  CheckCircle2,
  Eye,
  EyeOff,
  Key,
  Lock,
  MessageCircle,
  Percent,
  Phone,
  Save,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Store as StoreIcon,
  Trash2,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { OpenGraphGeneratorModal } from '../../components/common/OpenGraphGeneratorModal';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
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

  // Auto WhatsApp Settings
  const [autoWaOrder, setAutoWaOrder] = useState<boolean>(settings.auto_whatsapp_order ?? true);
  const [autoWaAdminStatus, setAutoWaAdminStatus] = useState<boolean>(
    settings.auto_whatsapp_admin_status ?? true
  );
  const [waWebhookUrl, setWaWebhookUrl] = useState<string>(settings.whatsapp_webhook_url || '');
  const [waApiToken, setWaApiToken] = useState<string>(settings.whatsapp_api_token || '');
  const [defaultCommissionRate, setDefaultCommissionRate] = useState<number>(
    settings.default_restaurant_commission_rate ?? 12
  );
  const [showWaToken, setShowWaToken] = useState(false);

  // Super Admin Unlock Gate State
  const [superGatePassword, setSuperGatePassword] = useState('');
  const [showSuperGatePass, setShowSuperGatePass] = useState(false);
  const [superGateError, setSuperGateError] = useState('');
  const [superGateLoading, setSuperGateLoading] = useState(false);

  // Super Admin Password Change State
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassInput, setShowNewPassInput] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [updatingPass, setUpdatingPass] = useState(false);

  const [showOgModal, setShowOgModal] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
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
    setDefaultCommissionRate(s.default_restaurant_commission_rate ?? 12);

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

  // Super Admin Password Gate
  if (!isSuperAdmin) {
    return (
      <div className="p-4 sm:p-12 max-w-md mx-auto">
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-lg p-6 sm:p-8 space-y-5">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-200">
              <Lock className="w-7 h-7" />
            </div>
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold uppercase tracking-wider">
              SUPER ADMIN GATE
            </span>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              {lang === 'bn' ? 'সুপার অ্যাডমিন প্রবেশ' : 'Super Admin Access'}
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              {lang === 'bn'
                ? 'পাসওয়ার্ড ও সিস্টেম সেটিংস পরিবর্তনের জন্য সুপার অ্যাডমিন পাসওয়ার্ড দিন।'
                : 'Enter your password to access admin security and core settings.'}
            </p>
          </div>

          {superGateError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 text-center">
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
              className="w-full py-2.5 rounded-xl bg-[#202124] hover:bg-neutral-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              <span>
                {superGateLoading
                  ? lang === 'bn'
                    ? 'যাচাই করা হচ্ছে...'
                    : 'Verifying...'
                  : lang === 'bn'
                  ? 'আনলক করুন'
                  : 'Unlock'}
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
      default_restaurant_commission_rate: Number(defaultCommissionRate) || 12,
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
            ? 'অ্যাডমিন পাসওয়ার্ড সফলভাবে আপডেট হয়েছে!'
            : 'Admin password updated successfully!'),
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
        'সতর্কতা: আপনি কি নিশ্চিত যে সমস্ত টেস্ট অর্ডার মুছে ফেলতে চান? এটি অর্ডার তালিকা শূন্য করে দেবে।'
      )
    ) {
      Store.clearAllOrders();
    }
  };

  const handleClearDummyData = () => {
    if (confirm('সব পরীক্ষামূলক ডামি রেস্তোরাঁ ও খাবার কি মুছে ফেলতে চান?')) {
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
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-5xl mx-auto">
      {/* Top Banner */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
              {lang === 'bn'
                ? 'সুপার অ্যাডমিন সেটিংস'
                : 'Super Admin Settings'}
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-xs font-bold">
              সক্রিয়
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'অ্যাডমিন পাসওয়ার্ড, হটলাইন নম্বর ও ব্যবসায়িক সেটিংস পরিচালনা'
              : 'Manage admin password, hotlines, and core business settings'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto shrink-0">
          {saveSuccess && (
            <div className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center gap-1.5 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>{lang === 'bn' ? 'সেভ হয়েছে!' : 'Saved!'}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              lockSuperAdmin();
              if (navigate) navigate('/admin');
            }}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 text-amber-400" />
            <span>{lang === 'bn' ? 'লক করুন' : 'Lock Admin'}</span>
          </button>
        </div>
      </div>

      {/* 1. Admin Password Change */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center shrink-0">
            <Key className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              {lang === 'bn' ? 'অ্যাডমিন পাসওয়ার্ড পরিবর্তন' : 'Change Admin Password'}
            </h2>
            <p className="text-xs text-slate-500">
              {lang === 'bn'
                ? 'প্যানেলে প্রবেশের বর্তমান ও নতুন পাসওয়ার্ড সেট করুন'
                : 'Update your login credentials securely'}
            </p>
          </div>
        </div>

        {passwordMsg && (
          <div
            className={`p-3 rounded-xl text-xs font-bold ${
              passwordMsg.error
                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
            }`}
          >
            {passwordMsg.text}
          </div>
        )}

        <form onSubmit={handleSuperAdminChangePassword} className="space-y-3.5 max-w-xl">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {lang === 'bn' ? 'বর্তমান পাসওয়ার্ড *' : 'Current Password *'}
            </label>
            <input
              type={showNewPassInput ? 'text' : 'password'}
              required
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              placeholder="বর্তমান পাসওয়ার্ড লিখুন"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {lang === 'bn' ? 'নতুন পাসওয়ার্ড *' : 'New Password *'}
              </label>
              <div className="relative flex items-center">
                <input
                  type={showNewPassInput ? 'text' : 'password'}
                  required
                  minLength={4}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="নতুন পাসওয়ার্ড"
                  className="w-full pl-3.5 pr-8 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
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
                {lang === 'bn' ? 'নতুন পাসওয়ার্ড নিশ্চিত করুন *' : 'Confirm Password *'}
              </label>
              <input
                type={showNewPassInput ? 'text' : 'password'}
                required
                minLength={4}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="আবার নতুন পাসওয়ার্ড লিখুন"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={updatingPass}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer"
          >
            <Key className="w-3.5 h-3.5 text-amber-400" />
            <span>
              {updatingPass
                ? lang === 'bn'
                  ? 'সেভ হচ্ছে...'
                  : 'Saving...'
                : lang === 'bn'
                ? 'পাসওয়ার্ড আপডেট করুন'
                : 'Update Password'}
            </span>
          </button>
        </form>
      </div>

      {/* 2. Storefront, Hotline & WhatsApp Settings */}
      <form
        onSubmit={handleSaveGeneral}
        className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-5"
      >
        <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <StoreIcon className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              {lang === 'bn' ? 'প্রতিষ্ঠানের তথ্য ও হটলাইন' : 'Storefront & Contact Settings'}
            </h2>
            <p className="text-xs text-slate-500">
              {lang === 'bn'
                ? 'কাস্টমারদের জন্য সাপোর্ট হটলাইন, হোয়াটসঅ্যাপ নম্বর ও সার্ভিস এলাকা'
                : 'Configure business name, hotline, and official WhatsApp number'}
            </p>
          </div>
        </div>

        {/* Business Names */}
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
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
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
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            />
          </div>
        </div>

        {/* Contact numbers */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              হটলাইন নম্বর (Customer Support)
            </label>
            <div className="relative">
              <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                required
                value={hotline}
                onChange={(e) => {
                  setHotline(e.target.value);
                  setPhone(e.target.value);
                }}
                placeholder="01813097020"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              অফিশিয়াল হোয়াটসঅ্যাপ নম্বর
            </label>
            <div className="relative">
              <MessageCircle className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-600" />
              <input
                type="text"
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="01813097020"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              ডিফল্ট রেস্তোরাঁ কমিশন হার (%)
            </label>
            <div className="relative">
              <Percent className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="number"
                min={0}
                max={90}
                required
                value={defaultCommissionRate}
                onChange={(e) => setDefaultCommissionRate(Number(e.target.value))}
                placeholder="12"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
              />
            </div>
            <p className="text-[10px] text-slate-400 mt-1">
              নতুন নিবন্ধিত রেস্তোরাঁগুলো স্বয়ংক্রিয়ভাবে এই কমিশন রেট পাবে।
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              প্রধান সার্ভিস এলাকা
            </label>
            <input
              type="text"
              required
              value={area}
              onChange={(e) => setArea(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            />
          </div>
        </div>

        {/* WhatsApp Notification Toggles */}
        <div className="pt-2 border-t border-slate-100 space-y-3">
          <h4 className="text-xs font-bold text-slate-900">
            অটোমেটেড হোয়াটসঅ্যাপ নোটিফিকেশন
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-slate-50 flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={autoWaOrder}
                onChange={(e) => setAutoWaOrder(e.target.checked)}
                className="w-4 h-4 text-emerald-600 rounded mt-0.5"
              />
              <div>
                <span className="text-xs font-bold text-slate-800 block">
                  অর্ডারের সাথে সাথে হোয়াটসঅ্যাপ বার্তা
                </span>
                <span className="text-[11px] text-slate-500">
                  কাস্টমার অর্ডার দেওয়ার পর ইনভয়েস/রিসিট লিংক সরাসরি হোয়াটসঅ্যাপে যাবে
                </span>
              </div>
            </label>

            <label className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-slate-50 flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={autoWaAdminStatus}
                onChange={(e) => setAutoWaAdminStatus(e.target.checked)}
                className="w-4 h-4 text-emerald-600 rounded mt-0.5"
              />
              <div>
                <span className="text-xs font-bold text-slate-800 block">
                  স্ট্যাটাস পরিবর্তনের আপডেট বার্তা
                </span>
                <span className="text-[11px] text-slate-500">
                  অর্ডার গ্রহণ বা ডেলিভারির সময় স্বয়ংক্রিয় স্ট্যাটাস মেসেজ পাঠাবে
                </span>
              </div>
            </label>
          </div>
        </div>

        {/* Announcement Banner */}
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">হোমপেজ ঘোষণা ব্যানার (Announcement)</span>
            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={isAnnouncementActive}
                onChange={(e) => setIsAnnouncementActive(e.target.checked)}
                className="w-4 h-4 text-[#FF6B1A] rounded"
              />
              <span>ব্যানার চালু</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                ঘোষণা বার্তা (বাংলা)
              </label>
              <input
                type="text"
                value={announcementBn}
                onChange={(e) => setAnnouncementBn(e.target.value)}
                placeholder="যেমন: মঠবাড়িয়ায় দ্রুততম ফুড ডেলিভারি সেবা"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                Announcement (English)
              </label>
              <input
                type="text"
                value={announcement}
                onChange={(e) => setAnnouncement(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
              />
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-end">
          <button
            type="submit"
            className="px-5 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'সেটিংস সংরক্ষণ করুন' : 'Save Settings'}</span>
          </button>
        </div>
      </form>

      {/* 3. Social Preview Tool */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Share2 className="w-4 h-4 text-[#FF6B1A]" />
            <span>সোশ্যাল শেয়ার কার্ড কাস্টমাইজার</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            ফেসবুক ও মেসেঞ্জারে লিংক শেয়ারের সময় প্রদর্শিত প্রিভিউ কার্ড তৈরি করুন
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowOgModal(true)}
          className="px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#FF6B1A]" />
          <span>সোশ্যাল কার্ড খুলুন</span>
        </button>
      </div>

      {/* 4. Production Maintenance / Data Operations */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
          <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              ডেটা নিয়ন্ত্রণ ও রিসেট (Production Operations)
            </h2>
            <p className="text-xs text-slate-500">
              টেস্ট অর্ডার মুছুন অথবা নতুন করে শুরু করার জন্য ক্যাটালগ রিসেট করুন
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex flex-col justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold text-slate-800">
                ডামি ডেটা ডিলিট
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                সকল পরীক্ষামূলক ডামি রেস্তোরাঁ ও ডামি খাবার মুছে ফেলুন
              </p>
            </div>
            <button
              type="button"
              onClick={handleClearDummyData}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold transition-colors cursor-pointer self-start"
            >
              ডামি মুছুন
            </button>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex flex-col justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold text-slate-800">
                টেস্ট অর্ডার মুছুন
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                সকল পরীক্ষামূলক টেস্ট অর্ডার তালিকা শূন্য করে দিন
              </p>
            </div>
            <button
              type="button"
              onClick={handleClearOrders}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold transition-colors cursor-pointer self-start"
            >
              অর্ডার ক্লিয়ার
            </button>
          </div>

          <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex flex-col justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold text-slate-800">
                ক্যাটালগ সম্পূর্ণ খালি করুন
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                রেস্তোরাঁ ও খাবারের তালিকা শূন্য করে নতুন করে শুরু করুন
              </p>
            </div>
            <button
              type="button"
              onClick={handleWipeAllCatalog}
              className="px-3 py-1.5 rounded-lg bg-white hover:bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold transition-colors cursor-pointer self-start"
            >
              সম্পূর্ণ খালি করুন
            </button>
          </div>
        </div>
      </div>

      <OpenGraphGeneratorModal isOpen={showOgModal} onClose={() => setShowOgModal(false)} />
    </div>
  );
};
