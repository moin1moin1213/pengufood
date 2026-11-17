import {
  AlertTriangle,
  BarChart3,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  FileText,
  Globe,
  PlusCircle,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Store as StoreIcon,
  Truck,
  UtensilsCrossed,
  X,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { AdminQrGeneratorUtility } from '../../components/admin/AdminQrGeneratorUtility';
import { useLanguage } from '../../context/LanguageContext';
import {
  AdminQrPremiumOverviewResponse,
  QrPremiumClient,
} from '../../services/qrPremiumClient';
import { Store, subscribeToStore } from '../../services/store';

interface AdminQrPremiumPageProps {
  navigate: (route: string) => void;
}

export const AdminQrPremiumPage: React.FC<AdminQrPremiumPageProps> = ({ navigate }) => {
  const { lang, formatPrice } = useLanguage();
  const [overview, setOverview] = useState<AdminQrPremiumOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [generatorRestId, setGeneratorRestId] = useState<string | undefined>(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('restaurant') || undefined;
    }
    return undefined;
  });
  const [activeSection, setActiveSection] = useState<
    'payments' | 'subscriptions' | 'generator' | 'orders' | 'audit'
  >(() => {
    if (typeof window !== 'undefined') {
      const sec = new URLSearchParams(window.location.search).get('section');
      if (sec === 'generator' || sec === 'subscriptions' || sec === 'orders' || sec === 'audit') {
        return sec;
      }
    }
    return 'payments';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [orderTypeFilter, setOrderTypeFilter] = useState<'all' | 'dine_in' | 'takeaway'>('all');
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [rejectModalPaymentId, setRejectModalPaymentId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [storeTick, setStoreTick] = useState(0);

  const loadOverview = async () => {
    const res = await QrPremiumClient.fetchAdminOverview();
    if (res) setOverview(res);
    setLoading(false);
  };

  useEffect(() => {
    Store.init()
      .then(() => setStoreTick((t) => t + 1))
      .catch(() => {});
    loadOverview();
    const timer = setInterval(loadOverview, 5000);
    const unsub = subscribeToStore(() => setStoreTick((t) => t + 1));
    window.addEventListener('pengufood:qr-updated', loadOverview);
    return () => {
      clearInterval(timer);
      unsub();
      window.removeEventListener('pengufood:qr-updated', loadOverview);
    };
  }, []);

  const allRestaurants = useMemo(() => Store.getRestaurants(), [storeTick]);

  const analytics = useMemo(() => {
    const subs = overview?.subscriptions || [];
    const payments = overview?.subscriptionPayments || [];
    const qrOrders = overview?.qrOrders || [];
    const now = Date.now();
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    const totalQrRestaurants = subs.length;
    const activeSubscriptions = subs.filter(
      (s) =>
        s.status === 'active' &&
        s.qr_ordering_enabled &&
        (!s.expires_at || new Date(s.expires_at).getTime() > now)
    ).length;
    const expiredSubscriptions = subs.filter(
      (s) =>
        s.status === 'expired' ||
        (s.expires_at && new Date(s.expires_at).getTime() <= now)
    ).length;

    const pendingPayments = payments.filter((p) => p.status === 'pending').length;
    const rejectedPayments = payments.filter((p) => p.status === 'rejected').length;
    const approvedPayments = payments.filter((p) => p.status === 'approved');

    const totalSubscriptionRevenue = approvedPayments.reduce((sum, p) => sum + p.amount, 0);
    const monthlySubscriptionRevenue = approvedPayments
      .filter((p) => now - new Date(p.created_at).getTime() <= thirtyDaysMs)
      .reduce((sum, p) => sum + p.amount, 0);

    // Renewal rate: restaurants with >1 approved payment or active subscription
    const restApprovalCounts = new Map<string, number>();
    approvedPayments.forEach((p) => {
      restApprovalCounts.set(p.restaurant_id, (restApprovalCounts.get(p.restaurant_id) || 0) + 1);
    });
    const renewedRestaurants = Array.from(restApprovalCounts.values()).filter((c) => c > 1).length;
    const renewalRate =
      restApprovalCounts.size > 0
        ? Math.round((renewedRestaurants / restApprovalCounts.size) * 100)
        : 100;

    // Upcoming expirations within 7 days
    const upcomingExpirations = subs.filter((s) => {
      if (!s.expires_at || s.status !== 'active') return false;
      const diff = new Date(s.expires_at).getTime() - now;
      return diff > 0 && diff <= sevenDaysMs;
    });

    const totalQrOrders = qrOrders.length;
    const dineInOrders = qrOrders.filter((o) => o.order_type === 'dine_in').length;
    const takeawayOrders = qrOrders.filter((o) => o.order_type === 'takeaway').length;
    const paidQrSales = qrOrders
      .filter((o) => o.payment_status === 'paid' && o.preparation_status !== 'cancelled')
      .reduce((s, o) => s + o.total_amount, 0);

    // Restaurant-wise QR activity summary
    const restOrderMap = new Map<
      string,
      {
        restaurantId: string;
        restaurantName: string;
        totalOrders: number;
        dineIn: number;
        takeaway: number;
        paidVolume: number;
      }
    >();

    qrOrders.forEach((o) => {
      const prev = restOrderMap.get(o.restaurant_id) || {
        restaurantId: o.restaurant_id,
        restaurantName: o.restaurant_name,
        totalOrders: 0,
        dineIn: 0,
        takeaway: 0,
        paidVolume: 0,
      };
      prev.totalOrders += 1;
      if (o.order_type === 'dine_in') prev.dineIn += 1;
      if (o.order_type === 'takeaway') prev.takeaway += 1;
      if (o.payment_status === 'paid' && o.preparation_status !== 'cancelled') {
        prev.paidVolume += o.total_amount;
      }
      restOrderMap.set(o.restaurant_id, prev);
    });

    return {
      totalQrRestaurants,
      activeSubscriptions,
      expiredSubscriptions,
      pendingPayments,
      rejectedPayments,
      monthlySubscriptionRevenue,
      totalSubscriptionRevenue,
      renewalRate,
      upcomingExpirations,
      totalQrOrders,
      dineInOrders,
      takeawayOrders,
      paidQrSales,
      restaurantActivity: Array.from(restOrderMap.values()).sort(
        (a, b) => b.totalOrders - a.totalOrders
      ),
    };
  }, [overview]);

  const handleToggleNationwide = async () => {
    if (!overview) return;
    const next = !overview.nationwideQrEnabled;
    const res = await QrPremiumClient.adminToggleNationwide(next);
    setFeedbackBanner({
      type: res.success ? 'success' : 'error',
      text: lang === 'bn' ? res.messageBn : res.messageEn,
    });
    loadOverview();
  };

  const handleApprovePayment = async (paymentId: string) => {
    const res = await QrPremiumClient.adminReviewPayment({
      paymentId,
      action: 'approve',
      adminActor: 'PenguFood Admin',
    });
    setFeedbackBanner({
      type: res.success ? 'success' : 'error',
      text: lang === 'bn' ? res.messageBn : res.messageEn,
    });
    loadOverview();
  };

  const handleVerifyZiniPayPayment = async (
    paymentId: string,
    invoiceId?: string,
    restaurantId?: string
  ) => {
    const res = await QrPremiumClient.adminVerifySubscriptionPayment({
      paymentId,
      invoiceId,
      restaurantId,
      adminActor: 'PenguFood Admin',
    });
    setFeedbackBanner({
      type: res.paid ? 'success' : 'error',
      text: lang === 'bn' ? res.messageBn : res.messageEn,
    });
    loadOverview();
  };

  const handleConfirmRejectPayment = async () => {
    if (!rejectModalPaymentId) return;
    const res = await QrPremiumClient.adminReviewPayment({
      paymentId: rejectModalPaymentId,
      action: 'reject',
      adminActor: 'PenguFood Admin',
      rejectionReason: rejectReason.trim() || 'ভুল বা অকার্যকর TrxID',
    });
    setRejectModalPaymentId(null);
    setRejectReason('');
    setFeedbackBanner({
      type: res.success ? 'success' : 'error',
      text: lang === 'bn' ? res.messageBn : res.messageEn,
    });
    loadOverview();
  };

  const handleManageSubscription = async (
    restaurantId: string,
    restaurantName: string,
    action:
      | 'activate'
      | 'activate_1m'
      | 'activate_6m'
      | 'activate_1y'
      | 'deactivate'
      | 'expire_now'
      | 'extend_30_days'
  ) => {
    const res = await QrPremiumClient.adminManageSubscription({
      restaurantId,
      restaurantName,
      action,
      adminActor: 'PenguFood Admin',
    });
    setFeedbackBanner({
      type: res.success ? 'success' : 'error',
      text: lang === 'bn' ? res.messageBn : res.messageEn,
    });
    loadOverview();
  };

  const handleSendExpiryReminder = async (restaurantId: string) => {
    const res = await QrPremiumClient.adminSendExpiryReminder(restaurantId, 'PenguFood Admin');
    setFeedbackBanner({
      type: res.success ? 'success' : 'error',
      text: lang === 'bn' ? res.messageBn : res.messageEn,
    });
    loadOverview();
  };

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Top Separate Service Control Header (Food Delivery vs QR Premium) */}
      <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-50 text-[#FF6B1A] text-xs font-extrabold border border-orange-200">
              <QrCode className="w-3.5 h-3.5" />
              <span>PenguFood QR Premium SaaS & Kitchen System • v2.0</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-[#202124]">
              {lang === 'bn'
                ? 'QR প্রিমিয়াম সাবস্ক্রিপশন ও অর্ডারিং কন্ট্রোল সেন্টার'
                : 'QR Premium Subscription & Ordering Control Center'}
            </h1>
            <p className="text-xs text-slate-500">
              {lang === 'bn'
                ? 'সারা বাংলাদেশে ডেলিভারি জোন ছাড়াই QR ডাইন-ইন ও টেকঅ্যাওয়ে সচল • ১ মাস ৳২৫০ / ৬ মাস ৳১২০০ / ১ বছর ৳২১০০ (ZiniPay ও অ্যাডমিন ভেরিফিকেশন)'
                : 'Nationwide SaaS across Bangladesh • 1m ৳250 / 6m ৳1200 / 1y ৳2100 via ZiniPay & Admin Verification'}
            </p>
          </div>

          {/* Separate Service Controls: 1. Food Delivery Management, 2. QR Premium Management */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate('/admin/delivery')}
              className="px-3.5 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-extrabold flex items-center gap-2 cursor-pointer"
            >
              <Truck className="w-4 h-4 text-[#FF6B1A]" />
              <span>
                {lang === 'bn' ? '১. ফুড ডেলিভারি ম্যানেজমেন্ট' : '1. Food Delivery Management'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleToggleNationwide}
              className={`px-4 py-2.5 rounded-2xl text-xs font-extrabold flex items-center gap-2 cursor-pointer border transition-colors ${
                overview?.nationwideQrEnabled !== false
                  ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}
            >
              <Globe className="w-4 h-4" />
              <span>
                {overview?.nationwideQrEnabled !== false
                  ? lang === 'bn'
                    ? '২. সারাদেশে QR Premium: চালু (Active)'
                    : '2. Nationwide QR Premium: ENABLED'
                  : lang === 'bn'
                  ? '২. সারাদেশে QR Premium: বন্ধ (Paused)'
                  : '2. Nationwide QR Premium: PAUSED'}
              </span>
            </button>

            <button
              type="button"
              onClick={loadOverview}
              className="p-2.5 rounded-2xl border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {feedbackBanner && (
          <div
            className={`p-3.5 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 ${
              feedbackBanner.type === 'success'
                ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border border-rose-200 text-rose-700'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedbackBanner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedbackBanner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedbackBanner(null)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* 9 Admin Analytics KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 block">
            {lang === 'bn' ? 'মোট QR রেস্তোরাঁ' : 'Total QR Restaurants'}
          </span>
          <p className="text-2xl font-black font-mono text-[#202124] mt-1">
            {analytics.totalQrRestaurants}
          </p>
          <span className="text-[10px] font-bold text-slate-400">Nationwide SaaS</span>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-xs">
          <span className="text-[11px] font-bold text-emerald-700 block">
            {lang === 'bn' ? 'সক্রিয় সাবস্ক্রিপশন' : 'Active Subscriptions'}
          </span>
          <p className="text-2xl font-black font-mono text-emerald-600 mt-1">
            {analytics.activeSubscriptions}
          </p>
          <span className="text-[10px] font-bold text-emerald-700">
            Renewal Rate: {analytics.renewalRate}%
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-rose-200 p-4 shadow-xs">
          <span className="text-[11px] font-bold text-rose-700 block">
            {lang === 'bn' ? 'মেয়াদোত্তীর্ণ / নিষ্ক্রিয়' : 'Expired Subscriptions'}
          </span>
          <p className="text-2xl font-black font-mono text-rose-600 mt-1">
            {analytics.expiredSubscriptions}
          </p>
          <span className="text-[10px] font-bold text-amber-600">
            Expiring ≤7d: {analytics.upcomingExpirations.length}
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-xs">
          <span className="text-[11px] font-bold text-amber-800 block">
            {lang === 'bn' ? 'পেন্ডিং পেমেন্ট' : 'Pending Payments'}
          </span>
          <p className="text-2xl font-black font-mono text-amber-600 mt-1">
            {analytics.pendingPayments}
          </p>
          <span className="text-[10px] font-bold text-rose-600">
            Rejected: {analytics.rejectedPayments}
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-orange-200 p-4 shadow-xs col-span-2 sm:col-span-1">
          <span className="text-[11px] font-bold text-[#FF6B1A] block">
            {lang === 'bn' ? 'মাসিক / মোট সাবস্ক্রিপশন আয়' : 'Monthly / Total SaaS Revenue'}
          </span>
          <p className="text-xl font-black font-mono text-[#202124] mt-1">
            {formatPrice(analytics.monthlySubscriptionRevenue)}{' '}
            <span className="text-xs text-slate-400 font-normal">
              / {formatPrice(analytics.totalSubscriptionRevenue)}
            </span>
          </p>
          <span className="text-[10px] font-bold text-emerald-700">1m ৳250 • 6m ৳1200 • 1y ৳2100</span>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200/80 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              {
                id: 'payments' as const,
                label:
                  lang === 'bn'
                    ? `পেমেন্ট যাচাই (${analytics.pendingPayments})`
                    : `Payment Verification (${analytics.pendingPayments})`,
                icon: CreditCard,
              },
              {
                id: 'subscriptions' as const,
                label:
                  lang === 'bn'
                    ? `সাবস্ক্রিপশন কন্ট্রোল (${analytics.totalQrRestaurants})`
                    : `Subscription Controls (${analytics.totalQrRestaurants})`,
                icon: Crown,
              },
              {
                id: 'generator' as const,
                label:
                  lang === 'bn'
                    ? 'QR জেনারেটর ও প্রিন্ট'
                    : 'QR Generator & Print',
                icon: QrCode,
              },
              {
                id: 'orders' as const,
                label:
                  lang === 'bn'
                    ? `QR অর্ডার মনিটরিং (${analytics.totalQrOrders})`
                    : `QR Order Monitoring (${analytics.totalQrOrders})`,
                icon: UtensilsCrossed,
              },
              {
                id: 'audit' as const,
                label: lang === 'bn' ? 'অডিট লগ' : 'Audit Logs',
                icon: FileText,
              },
            ]
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveSection(t.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition-colors cursor-pointer ${
                  activeSection === t.id
                    ? 'bg-[#FF6B1A] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              lang === 'bn'
                ? 'রেস্তোরাঁ, TrxID বা ফোন খুঁজুন...'
                : 'Search restaurant, TrxID or phone...'
            }
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
          />
        </div>
      </div>

      {/* SECTION 1: ZiniPay & Manual Subscription Payment Verification */}
      {activeSection === 'payments' && (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-[#202124]">
                {lang === 'bn'
                  ? 'সাবস্ক্রিপশন পেমেন্ট যাচাই ও অনুমোদন (১ মাস / ৬ মাস / ১ বছর)'
                  : 'Subscription Payment Verification (1m ৳250 / 6m ৳1200 / 1y ৳2100)'}
              </h2>
              <p className="text-xs text-slate-500">
                {lang === 'bn'
                  ? 'ZiniPay অটো-অ্যাক্টিভেশনের পাশাপাশি পেন্ডিং পেমেন্ট লাইভ ভেরিফাই বা ম্যানুয়ালি অনুমোদন করে অ্যাক্টিভ করুন।'
                  : 'ZiniPay auto-activates on checkout; admins can also live-verify ZiniPay invoices or manually approve & activate.'}
              </p>
            </div>
            <span className="text-xs font-bold text-[#FF6B1A] bg-orange-50 px-3 py-1.5 rounded-xl border border-orange-200">
              ZiniPay Production + Admin Verify
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                  <th className="py-3 px-3">{lang === 'bn' ? 'রেস্তোরাঁ' : 'Restaurant'}</th>
                  <th className="py-3 px-3">{lang === 'bn' ? 'মেয়াদ / মাধ্যম' : 'Plan / Method'}</th>
                  <th className="py-3 px-3">Invoice / TrxID</th>
                  <th className="py-3 px-3">{lang === 'bn' ? 'টাকা' : 'Amount'}</th>
                  <th className="py-3 px-3">{lang === 'bn' ? 'সময়' : 'Date & Time'}</th>
                  <th className="py-3 px-3">{lang === 'bn' ? 'স্ট্যাটাস' : 'Status'}</th>
                  <th className="py-3 px-3 text-right">{lang === 'bn' ? 'অ্যাকশন' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(overview?.subscriptionPayments || [])
                  .filter((p) => {
                    if (!searchQuery.trim()) return true;
                    const q = searchQuery.toLowerCase();
                    return (
                      p.restaurant_name.toLowerCase().includes(q) ||
                      p.transaction_id.toLowerCase().includes(q) ||
                      (p.invoice_id || '').toLowerCase().includes(q) ||
                      p.sender_number.toLowerCase().includes(q)
                    );
                  })
                  .map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-3 font-bold text-[#202124]">
                        {p.restaurant_name}
                        <span className="block text-[10px] text-slate-400 font-mono">
                          {p.restaurant_id}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-bold text-slate-800 block">
                          {p.duration_days ? `${p.duration_days} Days` : '30 Days'}
                        </span>
                        <span className="text-[10px] font-bold uppercase text-slate-500">
                          {p.payment_method === 'zinipay' ? 'ZiniPay' : 'bKash'}
                          {p.sender_number && p.sender_number !== 'ZiniPay'
                            ? ` • ${p.sender_number}`
                            : ''}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-mono font-bold border border-slate-200">
                          {p.invoice_id || p.transaction_id}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums font-extrabold text-[#202124]">
                        {formatPrice(p.amount)}
                      </td>
                      <td className="py-3 px-3 text-slate-500">
                        {new Date(p.payment_datetime || p.created_at).toLocaleString(
                          lang === 'bn' ? 'bn-BD' : 'en-US'
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase ${
                            p.status === 'approved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : p.status === 'rejected'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {p.status}
                        </span>
                        {p.rejection_reason && (
                          <span className="block text-[10px] text-rose-600 mt-0.5">
                            {p.rejection_reason}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        {p.status === 'pending' ? (
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {p.invoice_id && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleVerifyZiniPayPayment(p.id, p.invoice_id, p.restaurant_id)
                                }
                                className="px-2.5 py-1.5 rounded-xl bg-[#202124] hover:bg-slate-800 text-white font-extrabold flex items-center gap-1 cursor-pointer"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>{lang === 'bn' ? 'Verify ZiniPay' : 'Verify ZiniPay'}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleApprovePayment(p.id)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{lang === 'bn' ? 'অনুমোদন ও অ্যাক্টিভ' : 'Approve & Activate'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectModalPaymentId(p.id);
                                setRejectReason('');
                              }}
                              className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 font-extrabold flex items-center gap-1 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>{lang === 'bn' ? 'বাতিল' : 'Reject'}</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {p.reviewed_by || 'Verified'}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SECTION 2: Subscription Lifecycle Management & Nationwide Restaurant Activation */}
      {activeSection === 'subscriptions' && (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-[#202124]">
                {lang === 'bn'
                  ? 'রেস্তোরাঁ QR সাবস্ক্রিপশন কন্ট্রোল ও মেয়াদ ব্যবস্থাপনা'
                  : 'Restaurant QR Subscription Lifecycle & Expiry Controls'}
              </h2>
              <p className="text-xs text-slate-500">
                {lang === 'bn'
                  ? 'যেকোনো রেস্তোরাঁর QR Premium সক্রিয়, নিষ্ক্রিয়, +৩০ দিন বৃদ্ধি বা মেয়াদ উত্তীর্ণের রিমাইন্ডার পাঠান।'
                  : 'Activate, deactivate, extend +30 days, or send 7/3/1-day expiry reminders to any restaurant.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {allRestaurants
              .filter((r) => {
                if (!searchQuery.trim()) return true;
                const q = searchQuery.toLowerCase();
                return (
                  (r.name || '').toLowerCase().includes(q) ||
                  (r.name_bn || '').toLowerCase().includes(q) ||
                  (r.district || '').toLowerCase().includes(q) ||
                  (r.account_phone || '').toLowerCase().includes(q)
                );
              })
              .map((rest) => {
                const sub = (overview?.subscriptions || []).find(
                  (s) => s.restaurant_id === rest.id
                );
                const status = sub?.status || 'inactive';
                const endMs = sub?.expires_at ? new Date(sub.expires_at).getTime() : 0;
                const daysLeft =
                  endMs > Date.now()
                    ? Math.ceil((endMs - Date.now()) / (24 * 60 * 60 * 1000))
                    : 0;

                return (
                  <div
                    key={rest.id}
                    className="p-4 rounded-2xl border border-slate-200/90 bg-slate-50/50 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-black text-[#202124]">
                            {rest.name_bn || rest.name}
                          </h3>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              status === 'active'
                                ? 'bg-emerald-100 text-emerald-800'
                                : status === 'pending'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {rest.district || 'Mathbaria / Pirojpur'} • {rest.upazila || rest.address}{' '}
                          • <span className="font-mono">{rest.account_phone || 'N/A'}</span>
                        </p>
                      </div>
                      <span className="text-xs font-mono font-bold text-[#FF6B1A]">
                        {status === 'active' ? `${daysLeft}d left` : '0d'}
                      </span>
                    </div>

                    {sub?.expires_at && (
                      <div className="text-[11px] text-slate-600 flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-slate-200/70">
                        <span>
                          {lang === 'bn' ? 'মেয়াদ শেষ:' : 'Expiry Date:'}{' '}
                          <strong>
                            {new Date(sub.expires_at).toLocaleDateString(
                              lang === 'bn' ? 'bn-BD' : 'en-US'
                            )}
                          </strong>
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">
                          Approved by: {sub.approved_by || 'Admin'}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          handleManageSubscription(
                            rest.id,
                            rest.name_bn || rest.name,
                            'activate_1m'
                          )
                        }
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer"
                      >
                        {lang === 'bn' ? '১ মাস (30d)' : '1m (30d)'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleManageSubscription(
                            rest.id,
                            rest.name_bn || rest.name,
                            'activate_6m'
                          )
                        }
                        className="px-2.5 py-1.5 rounded-xl bg-[#FF6B1A] hover:bg-[#e55a0e] text-white text-[11px] font-extrabold cursor-pointer"
                      >
                        {lang === 'bn' ? '৬ মাস (180d)' : '6m (180d)'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleManageSubscription(
                            rest.id,
                            rest.name_bn || rest.name,
                            'activate_1y'
                          )
                        }
                        className="px-2.5 py-1.5 rounded-xl bg-[#202124] hover:bg-slate-800 text-white text-[11px] font-extrabold cursor-pointer"
                      >
                        {lang === 'bn' ? '১ বছর (365d)' : '1y (365d)'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleManageSubscription(
                            rest.id,
                            rest.name_bn || rest.name,
                            'extend_30_days'
                          )
                        }
                        className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-extrabold cursor-pointer"
                      >
                        {lang === 'bn' ? '+৩০ দিন' : '+30d'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleManageSubscription(
                            rest.id,
                            rest.name_bn || rest.name,
                            'expire_now'
                          )
                        }
                        className="px-2.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-extrabold cursor-pointer"
                      >
                        {lang === 'bn' ? 'Expire' : 'Expire'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleManageSubscription(
                            rest.id,
                            rest.name_bn || rest.name,
                            'deactivate'
                          )
                        }
                        className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-extrabold cursor-pointer"
                      >
                        {lang === 'bn' ? 'বন্ধ করুন' : 'Deactivate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setGeneratorRestId(rest.id);
                          setActiveSection('generator');
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-orange-50 text-[#FF6B1A] border border-orange-200 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                        title="Generate & Print Physical Table QRs"
                      >
                        <QrCode className="w-3 h-3" />
                        <span>{lang === 'bn' ? 'QR প্রিন্ট' : 'Table QR'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSendExpiryReminder(rest.id)}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer ml-auto"
                        title="Send 7/3/1-Day Renewal Reminder"
                      >
                        <Bell className="w-3 h-3" />
                        <span>{lang === 'bn' ? 'রিমাইন্ডার' : 'Remind'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* SECTION 2B: ADMIN RESTAURANT-ID QR CODE GENERATOR & PHYSICAL TABLE PRINT STUDIO */}
      {activeSection === 'generator' && (
        <AdminQrGeneratorUtility
          restaurants={allRestaurants}
          initialRestaurantId={generatorRestId}
          onSubscriptionChanged={loadOverview}
        />
      )}

      {/* SECTION 3: QR Order Monitoring (Dine-in & Takeaway + Restaurant-wise Breakdown) */}
      {activeSection === 'orders' && (
        <div className="space-y-4">
          {/* Restaurant-Wise QR Activity Summary */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-xs space-y-3">
            <h2 className="text-base font-black text-[#202124]">
              {lang === 'bn'
                ? 'রেস্তোরাঁ ভিত্তিক QR অর্ডার সামারি (০% কমিশন)'
                : 'Restaurant-Wise QR Activity Summary (0% Commission)'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {analytics.restaurantActivity.map((ra) => (
                <div
                  key={ra.restaurantId}
                  className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-black text-[#202124]">{ra.restaurantName}</p>
                    <p className="text-[11px] text-slate-500">
                      Dine-in: <strong>{ra.dineIn}</strong> • Takeaway:{' '}
                      <strong>{ra.takeaway}</strong>
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-black font-mono text-emerald-700 block">
                      {formatPrice(ra.paidVolume)}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">
                      {ra.totalOrders} orders
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* All QR Orders Table */}
          <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-black text-[#202124]">
                {lang === 'bn' ? 'সকল লাইভ QR অর্ডার তালিকা' : 'All Live QR Orders'}
              </h3>
              <div className="flex items-center gap-1.5">
                {(['all', 'dine_in', 'takeaway'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setOrderTypeFilter(f)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      orderTypeFilter === f
                        ? 'bg-[#202124] text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {f === 'all' ? 'All' : f === 'dine_in' ? 'Dine-in' : 'Takeaway'}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                    <th className="py-2.5 px-3">Order Code</th>
                    <th className="py-2.5 px-3">Restaurant</th>
                    <th className="py-2.5 px-3">Type / Table</th>
                    <th className="py-2.5 px-3">Amount</th>
                    <th className="py-2.5 px-3">Payment</th>
                    <th className="py-2.5 px-3">Kitchen Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(overview?.qrOrders || [])
                    .filter((o) =>
                      orderTypeFilter === 'all' ? true : o.order_type === orderTypeFilter
                    )
                    .map((o) => (
                      <tr key={o.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono font-black text-[#202124]">
                          #{o.order_code}
                        </td>
                        <td className="py-2.5 px-3 font-bold">{o.restaurant_name}</td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold uppercase text-[10px]">
                            {o.order_type === 'dine_in'
                              ? `DINE-IN (${o.table_number || 'Table'})`
                              : `TAKEAWAY (${o.customer_name || ''})`}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold">
                          {formatPrice(o.total_amount)}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              o.payment_status === 'paid'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {o.payment_status} ({o.payment_method})
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-bold uppercase text-slate-700">
                          {o.preparation_status}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: Audit Logs */}
      {activeSection === 'audit' && (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-5 shadow-xs space-y-3">
          <h2 className="text-base font-black text-[#202124]">
            {lang === 'bn'
              ? 'সাবস্ক্রিপশন ও পেমেন্ট অডিট লগ'
              : 'Subscription & Payment Security Audit Logs'}
          </h2>
          <div className="divide-y divide-slate-100 text-xs">
            {(overview?.auditLogs || []).map((log) => (
              <div key={log.id} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 font-mono font-bold text-[10px] mr-2">
                    {log.event_type}
                  </span>
                  <span className="font-semibold text-[#202124]">{log.details}</span>
                  <span className="text-slate-400 ml-2">by {log.actor}</span>
                </div>
                <span className="text-[11px] text-slate-400 font-mono shrink-0">
                  {new Date(log.created_at).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Reject Payment Modal */}
      {rejectModalPaymentId && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <h3 className="text-base font-black text-[#202124]">
              {lang === 'bn' ? 'পেমেন্ট বাতিলের কারণ লিখুন' : 'Reject bKash Payment Request'}
            </h3>
            <input
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder={
                lang === 'bn'
                  ? 'যেমন: ভুল TrxID বা টাকা পাওয়া যায়নি'
                  : 'e.g. Invalid TrxID or amount mismatch'
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModalPaymentId(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                {lang === 'bn' ? 'ফিরে যান' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmRejectPayment}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-extrabold cursor-pointer"
              >
                {lang === 'bn' ? 'বাতিল নিশ্চিত করুন' : 'Confirm Reject'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
