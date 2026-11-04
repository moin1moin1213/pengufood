import {
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileCode,
  Flame,
  Globe,
  Key,
  Layers,
  Phone,
  RefreshCw,
  Save,
  Server,
  Share2,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { OpenGraphGeneratorModal } from '../../components/common/OpenGraphGeneratorModal';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import {
  getSupabaseConfig,
  isSupabaseConnected,
  saveSupabaseConfig,
  testSupabaseConnection,
} from '../../services/supabase';
import { SiteSettings } from '../../types';

export const AdminSettingsPage: React.FC = () => {
  const { lang, t } = useLanguage();
  const { changeAdminPassword } = useAuth();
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
  const [isAnnouncementActive, setIsAnnouncementActive] = useState(settings.is_announcement_active);

  // Admin security
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState<{ text: string; error?: boolean } | null>(null);

  // Supabase fields
  const [supabaseUrl, setSupabaseUrl] = useState(() => getSupabaseConfig().url);
  const [supabaseAnonKey, setSupabaseAnonKey] = useState(() => getSupabaseConfig().anonKey);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [syncResult, setSyncResult] = useState<{ success: boolean; message: string } | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [showSqlModal, setShowSqlModal] = useState(false);
  const [showOgModal, setShowOgModal] = useState(false);
  const [copiedMeta, setCopiedMeta] = useState(false);

  // Copy Schema status
  const [copiedSchema, setCopiedSchema] = useState(false);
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

    const unsub = subscribeToStore(() => {
      const updated = Store.getSiteSettings();
      setSettings(updated);
    });
    return () => unsub();
  }, []);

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
    });
    setSettings(updated);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);

    if (newPassword !== confirmPassword) {
      setPasswordMsg({
        text: 'নতুন পাসওয়ার্ড দুটি মেলেনি / New passwords do not match',
        error: true,
      });
      return;
    }

    const res = changeAdminPassword(oldPassword, newPassword);
    if (res.success) {
      setPasswordMsg({ text: res.message || 'Password updated successfully!', error: false });
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } else {
      setPasswordMsg({ text: res.message || 'Failed to update password', error: true });
    }
  };

  const handleClearOrders = () => {
    if (
      confirm(
        'সতর্কতা: আপনি কি নিশ্চিত যে সমস্ত অর্ডার মুছে ফেলতে চান? এটি প্রোডাকশন শুরুর পূর্বে সকল টেস্ট অর্ডার শূন্য করে দেবে। / Warning: Are you sure you want to delete ALL orders? This resets orders to zero for clean production.'
      )
    ) {
      Store.clearAllOrders();
      alert('সকল অর্ডার সফলভাবে মুছে ফেলা হয়েছে! / All orders cleared successfully!');
    }
  };

  const handleSaveSupabase = () => {
    saveSupabaseConfig(supabaseUrl, supabaseAnonKey);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);
    const res = await testSupabaseConnection(supabaseUrl, supabaseAnonKey);
    setTestResult(res);
    setIsTesting(false);
  };

  const handleSyncToSupabase = async () => {
    setIsSyncing(true);
    setSyncResult(null);
    const res = await Store.syncAllToSupabase();
    setSyncResult(res);
    setIsSyncing(false);
  };

  const handleFetchFromSupabase = async () => {
    setIsFetching(true);
    setSyncResult(null);
    const res = await Store.fetchFromSupabase();
    setSyncResult(res);
    setIsFetching(false);
  };

  const handleCopySql = () => {
    const sql = Store.generateSupabaseSql();
    try {
      navigator.clipboard.writeText(sql);
      setCopiedSchema(true);
      setTimeout(() => setCopiedSchema(false), 2500);
    } catch {
      setShowSqlModal(true);
    }
  };

  const handleResetData = () => {
    if (
      confirm(
        'Reset all restaurants, categories, foods, and delivery rules to clean default Mathbaria settings?'
      )
    ) {
      Store.resetToDefault();
      alert('Mathbaria catalog reset successfully to clean production slate!');
    }
  };

  const handleClearDummyData = () => {
    if (
      confirm(
        'সব ডামি রেস্তোরাঁ ও ডামি খাবার কি মুছে ফেলতে চান? / Are you sure you want to remove all dummy restaurants and foods?'
      )
    ) {
      const res = Store.clearAllDummyData();
      alert(`ডামি ডেটা সফলভাবে মুছে ফেলা হয়েছে! (${res.removedFoods} টি খাবার এবং ${res.removedRestaurants} টি রেস্তোরাঁ সরানো হয়েছে)`);
    }
  };

  const handleWipeAllCatalog = () => {
    if (
      confirm(
        'সতর্কতা: এটি সকল রেস্তোরাঁ ও খাবার সম্পূর্ণ মুছে শূন্য করবে যাতে আপনি নিজে আসল রেস্তোরাঁ ও খাবার যুক্ত করতে পারেন। নিশ্চিত তো?'
      )
    ) {
      Store.clearAllFoodsAndRestaurants();
      alert('সকল খাবার ও রেস্তোরাঁ তালিকা শূন্য করা হয়েছে। এখন আপনার আসল ডেটা সেট করুন!');
    }
  };

  const handleLoadSampleData = () => {
    if (confirm('পরীক্ষামূলক ডামি নমুনা ডেটা লোড করতে চান? / Load sample testing data?')) {
      Store.loadSampleDemoData();
      alert('নমুনা ডেটা লোড হয়েছে!');
    }
  };

  const isConfigured = isSupabaseConnected();

  return (
    <div className="p-4 sm:p-8 space-y-8 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#202124]">
            {t('admin.settings')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            General store branding, hotline, announcements and Supabase PostgreSQL integration
          </p>
        </div>

        {saveSuccess && (
          <div className="px-3.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-semibold flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Saved successfully!</span>
          </div>
        )}
      </div>

      {/* Supabase Integration Card */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Supabase PostgreSQL Backend & Realtime
              </h2>
              <p className="text-xs text-slate-500">
                Direct client-side connection with full RLS policy support
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold border flex items-center gap-1.5 ${
                isConfigured
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${isConfigured ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              <span>{isConfigured ? 'Supabase Credentials Configured' : 'Using Local Store Fallback'}</span>
            </span>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Project URL (<code className="text-xs text-slate-600">VITE_SUPABASE_URL</code>)
            </label>
            <input
              type="url"
              value={supabaseUrl}
              onChange={(e) => setSupabaseUrl(e.target.value)}
              placeholder="https://xyzprojectid.supabase.co"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Anon Public Key (<code className="text-xs text-slate-600">VITE_SUPABASE_ANON_KEY</code>)
            </label>
            <input
              type="password"
              value={supabaseAnonKey}
              onChange={(e) => setSupabaseAnonKey(e.target.value)}
              placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            />
          </div>

          {testResult && (
            <div
              className={`p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                testResult.success
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-red-50 text-red-800 border border-red-200'
              }`}
            >
              {testResult.success ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}

          {syncResult && (
            <div
              className={`p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                syncResult.success
                  ? 'bg-blue-50 text-blue-800 border border-blue-200'
                  : 'bg-red-50 text-red-800 border border-red-200'
              }`}
            >
              {syncResult.success ? (
                <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
              )}
              <span>{syncResult.message}</span>
            </div>
          )}

          {/* Setup Guide Accordion/Box */}
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs text-slate-700">
            <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
              <span>📌 Supabase যুক্ত করার সহজ ৪টি ধাপ / 4 Simple Setup Steps:</span>
            </h4>
            <ol className="list-decimal list-inside space-y-1 text-slate-600 leading-relaxed">
              <li>
                <strong>Supabase.com</strong> এ গিয়ে নতুন প্রজেক্ট তৈরি করুন এবং <strong>Project Settings → Data API</strong> থেকে <strong>Project URL</strong> ও <strong>anon public key</strong> কপি করে উপরের ঘরে পেস্ট করুন।
              </li>
              <li>
                নিচের <strong>&lsquo;Copy Supabase SQL Schema&rsquo;</strong> বাটনে ক্লিক করে ডেটাবেস স্কিমা কপি করুন।
              </li>
              <li>
                Supabase ড্যাশবোর্ডে বাম পাশের <strong>SQL Editor</strong> মেন্যুতে গিয়ে নতুন স্ক্রিপ্ট পেস্ট করে <strong>Run</strong> করুন (এটি ৮টি টেবিল, RLS সিকিউরিটি ও রিয়েলটাইম তৈরি করবে)।
              </li>
              <li>
                এখানে <strong>&lsquo;Save Credentials&rsquo;</strong> ও <strong>&lsquo;Test Connection&rsquo;</strong> করুন এবং <strong>&lsquo;Sync Catalog to Supabase&rsquo;</strong> চাপ দিয়ে ডেটা আপলোড করুন।
              </li>
            </ol>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveSupabase}
                className="px-4 py-2 rounded-xl bg-[#202124] hover:bg-slate-800 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-[#FF6B1A]" />
                <span>Save Credentials</span>
              </button>

              <button
                type="button"
                onClick={handleTestConnection}
                disabled={isTesting || !supabaseUrl || !supabaseAnonKey}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
                <span>{isTesting ? 'Testing...' : 'Test Connection'}</span>
              </button>

              <button
                type="button"
                onClick={handleSyncToSupabase}
                disabled={isSyncing || !isConfigured}
                className="px-4 py-2 rounded-xl bg-blue-50 border border-blue-200 hover:bg-blue-100 text-blue-700 text-xs font-bold transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                title="Sync local Mathbaria restaurants and foods to remote Supabase"
              >
                <Layers className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Syncing...' : 'Sync Catalog to Supabase'}</span>
              </button>

              <button
                type="button"
                onClick={handleFetchFromSupabase}
                disabled={isFetching || !isConfigured}
                className="px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 text-xs font-bold transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                title="Pull existing data from Supabase into local app"
              >
                <Download className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
                <span>{isFetching ? 'Fetching...' : 'Fetch from Supabase'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* One-Click Copy SQL Migration */}
              <button
                type="button"
                onClick={handleCopySql}
                className="px-4 py-2 rounded-xl bg-orange-50 border border-orange-200 hover:bg-orange-100 text-[#FF6B1A] text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                {copiedSchema ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSchema ? 'SQL Copied!' : 'Copy Supabase SQL'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowSqlModal(true)}
                className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                title="View full SQL script"
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>View Schema</span>
              </button>

              <a
                href="https://supabase.com/dashboard"
                target="_blank"
                rel="noreferrer"
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer"
              >
                <span>Supabase Dashboard</span>
                <ExternalLink className="w-3 h-3 text-slate-400" />
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* General Settings Form */}
      <form onSubmit={handleSaveGeneral} className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-5">
        <h2 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3">
          PenguFood Storefront & Contact Information
        </h2>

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

        {/* Contact Numbers Row: Hotline & WhatsApp */}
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
            <span className="text-[10px] text-slate-400 mt-1 block font-mono">
              Link: https://wa.me/880{whatsapp.replace(/^0/, '')}
            </span>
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
            <span className="text-xs font-bold text-slate-800">Top Announcement Marquee Banner</span>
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
            <label className="block text-xs text-slate-500 mb-1">Announcement Message (English)</label>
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
            <span>Save General Settings</span>
          </button>
        </div>
      </form>

      {/* SEO & Dynamic Open Graph Social Sharing Card */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#FF6B1A] flex items-center justify-center shadow-2xs">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  SEO & Dynamic Open Graph Social Sharing (এসইও ও সোশ্যাল কার্ড)
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-mono text-[10px] font-bold border border-emerald-200">
                  1200×630 HD
                </span>
              </div>
              <p className="text-xs text-slate-500">
                ফেসবুক, হোয়াটসঅ্যাপ ও সোশ্যাল মিডিয়ায় প্রচারের জন্য ব্র্যান্ডেড ডাইনামিক সোশ্যাল কার্ড তৈরি ও ডাউনলোড করুন
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowOgModal(true)}
            className="px-4 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold transition-all shadow-xs flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>Open Dynamic OG Generator</span>
          </button>
        </div>

        {/* Live OG Preview Preview Tile */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center bg-slate-50/70 p-4 rounded-xl border border-slate-200">
          <div className="md:col-span-2 overflow-hidden rounded-xl border border-slate-200 shadow-xs bg-slate-900">
            <img
              src="/og-image.svg"
              alt="PenguFood Mathbaria OpenGraph Banner"
              className="w-full aspect-[1200/630] object-cover"
            />
          </div>

          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Target Region & SEO</span>
              <p className="font-bold text-slate-800">Mathbaria Upazila, Pirojpur, Bangladesh</p>
              <p className="text-slate-500 text-[11px]">Schema.org RestaurantDeliveryService & Geo Meta Tags active</p>
            </div>

            <div className="space-y-1 pt-2 border-t border-slate-200">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Marketing Hotline</span>
              <p className="font-mono font-bold text-[#FF6B1A] text-sm">01813097020</p>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowOgModal(true)}
                className="w-full px-3 py-2 rounded-lg bg-[#202124] hover:bg-neutral-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#FF6B1A]" />
                <span>Customize & Export Social Card</span>
              </button>

              <a
                href="/og-image.svg"
                download="pengufood-og-1200x630.svg"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-center"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Base SVG Card</span>
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Admin Security Card */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
          <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#FF6B1A] flex items-center justify-center">
            <Key className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Admin Security & Master Password
            </h2>
            <p className="text-xs text-slate-500">
              Change the administrator dispatch portal access password
            </p>
          </div>
        </div>

        {passwordMsg && (
          <div
            className={`p-3.5 rounded-xl text-xs font-semibold ${
              passwordMsg.error
                ? 'bg-red-50 text-red-700 border border-red-200'
                : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
            }`}
          >
            {passwordMsg.text}
          </div>
        )}

        <form onSubmit={handleChangePassword} className="space-y-4 max-w-lg">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              বর্তমান পাসওয়ার্ড (Current Password) *
            </label>
            <input
              type="password"
              required
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                নতুন পাসওয়ার্ড (New Password) *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                কনফার্ম পাসওয়ার্ড (Confirm Password) *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs sm:text-sm focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
              />
            </div>
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#202124] hover:bg-neutral-800 text-white text-xs sm:text-sm font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer"
          >
            <Key className="w-3.5 h-3.5 text-[#FF6B1A]" />
            <span>Update Admin Password</span>
          </button>
        </form>
      </div>

      {/* Production Database Maintenance Card */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
          <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Production Database Operations (প্রোডাকশন ডেটা কন্ট্রোল)
            </h2>
            <p className="text-xs text-slate-500">
              Clean testing records or reset restaurant catalog to official Mathbaria data
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-2">
          <div>
            <h4 className="text-xs font-bold text-red-700">ডামি ডেটা ডিলিট করুন / Clear All Dummy Data</h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              সকল পরীক্ষামূলক ডামি রেস্তোরাঁ ও ডামি খাবার এক ক্লিকে মুছে ফেলুন। আপনার যুক্ত করা আসল ডেটা সংরক্ষিত থাকবে।
            </p>
          </div>

          <button
            type="button"
            onClick={handleClearDummyData}
            className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs transition-colors shrink-0 cursor-pointer"
          >
            Clear All Dummy Data
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-3 border-t border-slate-100">
          <div>
            <h4 className="text-xs font-bold text-slate-800">১০০% ব্ল্যাঙ্ক স্লেট / Wipe Catalog to 100% Blank Slate</h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              রেস্তোরাঁ এবং খাবার তালিকা সম্পূর্ণ শূন্য (০) করুন যাতে শুরু থেকে আপনার আসল খাবার ও রেস্তোরাঁ যুক্ত করতে পারেন।
            </p>
          </div>

          <button
            type="button"
            onClick={handleWipeAllCatalog}
            className="px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold transition-colors shrink-0 cursor-pointer"
          >
            Wipe to Blank Slate (খালি করুন)
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-3 border-t border-slate-100">
          <div>
            <h4 className="text-xs font-bold text-slate-800">ক্লিয়ার অল অর্ডার / Clear All Orders</h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              মুছে ফেলুন সকল টেস্ট অর্ডার যাতে লাইভ প্রোডাকশনে প্রকৃত কাস্টমার অর্ডার আলাদা থাকে।
            </p>
          </div>

          <button
            type="button"
            onClick={handleClearOrders}
            className="px-4 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold transition-colors shrink-0 cursor-pointer"
          >
            Clear All Orders
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 pt-3 border-t border-slate-100">
          <div>
            <h4 className="text-xs font-bold text-slate-800">
              টেস্টিং স্যাম্পল ডেটা / Load Sample Demo Data
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              প্রয়োজনে পরীক্ষার জন্য ৫টি স্যাম্পল রেস্তোরাঁ ও মেন্যু ডেটা লোড করুন।
            </p>
          </div>

          <button
            type="button"
            onClick={handleLoadSampleData}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors shrink-0 cursor-pointer"
          >
            Load Sample Demo Data
          </button>
        </div>
      </div>

      {/* Supabase SQL Schema Modal */}
      {showSqlModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Database className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Supabase PostgreSQL SQL Schema
                  </h3>
                  <p className="text-xs text-slate-500">
                    ৮টি টেবিল, ফরেন কি, আরএলএস পলিসি ও রিয়েলটাইম রিপ্লিকেশন
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowSqlModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
              <strong>ব্যবহার নির্দেশিকা:</strong> Supabase ড্যাশবোর্ডে গিয়ে বাম পাশের <strong>SQL Editor</strong> খুলুন, <strong>New query</strong> তে সম্পূর্ণ স্ক্রিপ্টটি পেস্ট করে <strong>Run</strong> বাটনে ক্লিক করুন।
            </div>

            <div className="flex-1 overflow-hidden rounded-xl border border-slate-200 bg-slate-950 text-slate-100 font-mono text-[11px] p-4 relative">
              <div className="absolute top-3 right-3">
                <button
                  type="button"
                  onClick={handleCopySql}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold backdrop-blur-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedSchema ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSchema ? 'Copied!' : 'Copy SQL'}</span>
                </button>
              </div>

              <div className="overflow-y-auto max-h-[50vh] pr-2">
                <pre className="whitespace-pre-wrap">{Store.generateSupabaseSql()}</pre>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <a
                href="https://supabase.com/dashboard"
                target="_blank"
                rel="noreferrer"
                className="text-xs font-bold text-emerald-600 hover:underline flex items-center gap-1"
              >
                <span>Go to Supabase SQL Editor</span>
                <ExternalLink className="w-3 h-3" />
              </a>

              <button
                type="button"
                onClick={() => setShowSqlModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Open Graph Generator Modal */}
      <OpenGraphGeneratorModal
        isOpen={showOgModal}
        onClose={() => setShowOgModal(false)}
      />
    </div>
  );
};

