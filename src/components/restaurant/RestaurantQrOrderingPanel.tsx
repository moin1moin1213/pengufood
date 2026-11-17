import {
  AlertCircle,
  Banknote,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Crown,
  Download,
  Edit2,
  ExternalLink,
  Loader2,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import {
  buildTableQrUrl,
  getPublicQrCustomerOrigin,
  QrPremiumClient,
  RestaurantQrBundleResponse,
} from '../../services/qrPremiumClient';
import {
  KitchenPreparationStatus,
  QR_PREMIUM_PLANS,
  QrPremiumPlanId,
  Restaurant,
  RestaurantStaffRole,
  RestaurantTable,
} from '../../types';

export const PENDING_QR_SUBSCRIPTION_KEY = 'pengufood_pending_qr_sub_v1';

interface PendingZiniPaySubscription {
  invoiceId: string;
  paymentId?: string;
  restaurantId: string;
  planId: QrPremiumPlanId;
  paymentUrl: string;
  amount: number;
  createdAt: string;
}

interface RestaurantQrOrderingPanelProps {
  restaurant: Restaurant;
  bundle: RestaurantQrBundleResponse | null;
  activeStaffRole: RestaurantStaffRole;
  activeStaffName: string;
  onRefresh: () => void;
  navigate: (route: string) => void;
  initialSubTab?: 'tables' | 'orders' | 'subscription';
  paymentReturnBanner?: { type: 'success' | 'error'; text: string } | null;
  onClearPaymentReturnBanner?: () => void;
}

const PREMIUM_FACILITIES_BN = [
  '০% অর্ডার কমিশন (১০০% আয় রেস্তোরাঁর)',
  'আনলিমিটেড টেবিল ও ডাইনামিক QR কোড জেনারেটর',
  'রেস্তোরাঁর নিজস্ব নামে ও লোগোতে ডিজিটাল মেন্যু পেজ',
  'লাইভ ডাইন-ইন ও টেকঅ্যাওয়ে কিচেন অর্ডারিং',
  'সারা বাংলাদেশে ডেলিভারি জোন ছাড়াই ব্যবহারযোগ্য',
];

const PREMIUM_FACILITIES_EN = [
  '0% order commission (100% revenue to your restaurant)',
  'Unlimited table & dynamic QR code generation',
  'Digital menu branded in your restaurant name & logo',
  'Live Dine-in & Takeaway kitchen order sync',
  'Works nationwide across Bangladesh without delivery zones',
];

export const RestaurantQrOrderingPanel: React.FC<RestaurantQrOrderingPanelProps> = ({
  restaurant,
  bundle,
  activeStaffRole,
  activeStaffName,
  onRefresh,
  navigate,
  initialSubTab,
  paymentReturnBanner,
  onClearPaymentReturnBanner,
}) => {
  const { lang, formatPrice } = useLanguage();
  const [subTab, setSubTab] = useState<'tables' | 'orders' | 'subscription'>(
    initialSubTab || 'tables'
  );
  const [qrOrderFilter, setQrOrderFilter] = useState<'all' | 'dine_in' | 'takeaway'>('all');
  const [qrDataUrls, setQrDataUrls] = useState<Record<string, string>>({});
  const [qrSvgUrls, setQrSvgUrls] = useState<Record<string, string>>({});

  // Table management state
  const [newTableName, setNewTableName] = useState('');
  const [newTableCapacity, setNewTableCapacity] = useState('4');
  const [editingTable, setEditingTable] = useState<RestaurantTable | null>(null);
  const [savingTable, setSavingTable] = useState(false);
  const [actionBanner, setActionBanner] = useState('');
  const [errorBanner, setErrorBanner] = useState('');
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // ZiniPay subscription checkout state
  const [initiatingPlanId, setInitiatingPlanId] = useState<QrPremiumPlanId | null>(null);
  const [verifyingInvoice, setVerifyingInvoice] = useState(false);
  const [pendingCheckout, setPendingCheckout] = useState<PendingZiniPaySubscription | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = localStorage.getItem(PENDING_QR_SUBSCRIPTION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PendingZiniPaySubscription;
        if (parsed?.restaurantId === restaurant.id && parsed?.invoiceId) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return null;
  });

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const tables = useMemo(() => bundle?.tables || [], [bundle?.tables]);
  const tablesSignature = useMemo(
    () => tables.map((t) => `${t.id}:${t.qr_token}`).join('|'),
    [tables]
  );
  const subscription = bundle?.subscription;
  const qrOrders = bundle?.qrOrders || [];
  const subPayments = bundle?.subscriptionPayments || [];

  const isSubscriptionActive =
    subscription?.status === 'active' &&
    subscription?.qr_ordering_enabled &&
    (!subscription?.expires_at ||
      new Date(subscription.expires_at).getTime() > Date.now());

  // Clear pending checkout once subscription becomes active from an approved matching payment
  useEffect(() => {
    if (!pendingCheckout) return;
    const matchedApproved = subPayments.find(
      (p) =>
        (p.invoice_id === pendingCheckout.invoiceId || p.id === pendingCheckout.paymentId) &&
        p.status === 'approved'
    );
    if (matchedApproved) {
      setPendingCheckout(null);
      if (typeof window !== 'undefined') {
        localStorage.removeItem(PENDING_QR_SUBSCRIPTION_KEY);
      }
    }
  }, [pendingCheckout, subPayments]);

  // Generate QR codes reliably (PNG data URL + SVG data URI fallback so QR never renders blank)
  useEffect(() => {
    let active = true;
    if (tables.length === 0) {
      setQrDataUrls((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      setQrSvgUrls((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      return;
    }

    const generateAll = async () => {
      const pngMap: Record<string, string> = {};
      const svgMap: Record<string, string> = {};
      for (const tbl of tables) {
        const targetUrl = buildTableQrUrl(tbl.qr_token);
        try {
          const svgStr = await QRCode.toString(targetUrl, {
            type: 'svg',
            width: 320,
            margin: 2,
            color: { dark: '#202124', light: '#FFFFFF' },
          });
          svgMap[tbl.id] = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}`;
        } catch {
          // ignore
        }
        try {
          pngMap[tbl.id] = await QRCode.toDataURL(targetUrl, {
            width: 360,
            margin: 2,
            color: { dark: '#202124', light: '#FFFFFF' },
          });
        } catch {
          if (svgMap[tbl.id]) {
            pngMap[tbl.id] = svgMap[tbl.id];
          }
        }
      }
      if (active) {
        setQrDataUrls(pngMap);
        setQrSvgUrls(svgMap);
      }
    };

    generateAll();
    return () => {
      active = false;
    };
  }, [tablesSignature, tables]);

  const verifyPendingZiniPay = useCallback(
    async (invoiceId: string, paymentId?: string, silent = false) => {
      if (!invoiceId || verifyingInvoice) return;
      if (!silent) {
        setVerifyingInvoice(true);
        setErrorBanner('');
      }
      try {
        const res = await QrPremiumClient.verifySubscriptionZiniPayPayment({
          invoiceId,
          paymentId,
          restaurantId: restaurant.id,
        });
        if (res.paid) {
          setPendingCheckout(null);
          if (typeof window !== 'undefined') {
            localStorage.removeItem(PENDING_QR_SUBSCRIPTION_KEY);
          }
          setActionBanner(lang === 'bn' ? res.messageBn : res.messageEn);
          onRefresh();
        } else if (!silent) {
          setErrorBanner(lang === 'bn' ? res.messageBn : res.messageEn);
        }
      } finally {
        if (!silent) {
          setVerifyingInvoice(false);
        }
      }
    },
    [verifyingInvoice, restaurant.id, lang, onRefresh]
  );

  // Automatic background verification poll when a ZiniPay checkout session is open
  useEffect(() => {
    if (!pendingCheckout?.invoiceId) return;
    const timer = setInterval(() => {
      verifyPendingZiniPay(pendingCheckout.invoiceId, pendingCheckout.paymentId, true);
    }, 4500);
    return () => clearInterval(timer);
  }, [pendingCheckout, verifyPendingZiniPay]);

  const filteredQrOrders = useMemo(() => {
    if (qrOrderFilter === 'all') return qrOrders;
    return qrOrders.filter((o) => o.order_type === qrOrderFilter);
  }, [qrOrders, qrOrderFilter]);

  const canManageTables = activeStaffRole === 'owner' || activeStaffRole === 'manager';
  const canManageSubscription = activeStaffRole === 'owner';

  const handleAddOrUpdateTable = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner('');
    setActionBanner('');
    if (!canManageTables) {
      setErrorBanner(
        lang === 'bn'
          ? 'টেবিল ম্যানেজ করার অনুমতি আপনার নেই।'
          : 'You are not authorized to manage tables.'
      );
      return;
    }

    setSavingTable(true);
    try {
      const res = editingTable
        ? await QrPremiumClient.manageTable({
            restaurantId: restaurant.id,
            action: 'edit',
            tableId: editingTable.id,
            tableNumber: newTableName.trim() || editingTable.table_number,
            capacity: Number(newTableCapacity) || 4,
          })
        : await QrPremiumClient.manageTable({
            restaurantId: restaurant.id,
            action: 'add',
            tableNumber: newTableName.trim() || undefined,
            capacity: Number(newTableCapacity) || 4,
          });

      if (res.success) {
        setActionBanner(lang === 'bn' ? res.messageBn : res.messageEn);
        setEditingTable(null);
        setNewTableName('');
        onRefresh();
      } else {
        setErrorBanner(lang === 'bn' ? res.messageBn : res.messageEn);
      }
    } finally {
      setSavingTable(false);
    }
  };

  const handleTableAction = async (
    tableId: string,
    action: 'delete' | 'regenerate_qr' | 'toggle_status'
  ) => {
    setErrorBanner('');
    setActionBanner('');
    const res = await QrPremiumClient.manageTable({
      restaurantId: restaurant.id,
      action,
      tableId,
    });
    if (res.success) {
      setActionBanner(lang === 'bn' ? res.messageBn : res.messageEn);
      onRefresh();
    } else {
      setErrorBanner(lang === 'bn' ? res.messageBn : res.messageEn);
    }
  };

  const handleDownloadQr = (tbl: RestaurantTable) => {
    const dataUrl = qrDataUrls[tbl.id] || qrSvgUrls[tbl.id];
    if (!dataUrl) {
      setErrorBanner(
        lang === 'bn'
          ? 'QR কোড এখনও প্রস্তুত হয়নি, অনুগ্রহ করে কয়েক সেকেন্ড অপেক্ষা করুন।'
          : 'QR image is still rendering, please try again in a second.'
      );
      return;
    }
    const isSvg = dataUrl.startsWith('data:image/svg+xml');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${restaurant.name.replace(/\s+/g, '_')}_${tbl.table_number.replace(
      /\s+/g,
      '_'
    )}_QR.${isSvg ? 'svg' : 'png'}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrintTableQr = (tbl: RestaurantTable) => {
    const dataUrl = qrDataUrls[tbl.id] || qrSvgUrls[tbl.id];
    if (!dataUrl || typeof window === 'undefined') return;
    const restTitle = lang === 'bn' ? restaurant.name_bn || restaurant.name : restaurant.name;
    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Print QR - ${restTitle} (${tbl.table_number})</title>
          <style>
            body { font-family: system-ui, sans-serif; text-align: center; padding: 36px; color: #202124; }
            .card { border: 2px solid #FF6B1A; border-radius: 20px; max-width: 340px; margin: 0 auto; padding: 28px; }
            .brand { color: #FF6B1A; font-weight: 800; font-size: 13px; letter-spacing: 0.5px; text-transform: uppercase; }
            .rest { font-size: 22px; font-weight: 900; margin: 8px 0 6px; }
            .table { display: inline-block; background: #202124; color: #fff; font-weight: 800; padding: 6px 16px; border-radius: 8px; font-size: 15px; margin-bottom: 16px; }
            img { width: 240px; height: 240px; display: block; margin: 0 auto; }
            .footer { font-size: 12px; color: #64748b; margin-top: 14px; font-weight: 600; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="brand">Digital Table Menu</div>
            <div class="rest">${restTitle}</div>
            <div class="table">${tbl.table_number}</div>
            <img src="${dataUrl}" alt="QR Code" />
            <div class="footer">Scan QR Code with your phone camera to order Dine-in or Takeaway</div>
          </div>
          <script>window.onload = () => { window.print(); };</script>
        </body>
      </html>
    `;
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    iframe.src = url;
    document.body.appendChild(iframe);
    setTimeout(() => {
      URL.revokeObjectURL(url);
      iframe.remove();
    }, 10000);
  };

  const handleConfirmCashPayment = async (orderId: string) => {
    setErrorBanner('');
    setActionBanner('');
    const res = await QrPremiumClient.confirmCashAtCounter({
      orderId,
      restaurantId: restaurant.id,
      actorRole: activeStaffRole,
      actorName: activeStaffName,
    });
    if (res.success) {
      setActionBanner(lang === 'bn' ? res.messageBn : res.messageEn);
      onRefresh();
    } else {
      setErrorBanner(lang === 'bn' ? res.messageBn : res.messageEn);
    }
  };

  const handleUpdatePrepStatus = async (
    orderId: string,
    newStatus: KitchenPreparationStatus
  ) => {
    const res = await QrPremiumClient.updatePreparationStatus({
      orderId,
      restaurantId: restaurant.id,
      newStatus,
      actorRole: activeStaffRole,
      actorName: activeStaffName,
    });
    if (res.success) {
      onRefresh();
    }
  };

  const handleBuyPlanZiniPay = async (planId: QrPremiumPlanId) => {
    setErrorBanner('');
    setActionBanner('');
    if (!canManageSubscription) {
      setErrorBanner(
        lang === 'bn'
          ? 'শুধুমাত্র রেস্তোরাঁ মালিক (Owner) প্রিমিয়াম প্ল্যান কিনতে পারবেন।'
          : 'Only the Restaurant Owner can purchase QR Premium.'
      );
      return;
    }

    setInitiatingPlanId(planId);
    try {
      const res = await QrPremiumClient.createSubscriptionZiniPaySession({
        restaurantId: restaurant.id,
        restaurantName: restaurant.name_bn || restaurant.name,
        restaurantPhone: restaurant.account_phone,
        district: restaurant.district || 'Nationwide',
        upazila: restaurant.upazila || 'Main',
        planId,
      });

      if (!res.success || !res.paymentUrl || !res.invoiceId) {
        setErrorBanner(lang === 'bn' ? res.messageBn : res.messageEn);
        return;
      }

      const planSpec = QR_PREMIUM_PLANS.find((p) => p.id === planId) || QR_PREMIUM_PLANS[0];
      const pendingData: PendingZiniPaySubscription = {
        invoiceId: res.invoiceId,
        paymentId: res.payment?.id,
        restaurantId: restaurant.id,
        planId,
        paymentUrl: res.paymentUrl,
        amount: planSpec.priceBdt,
        createdAt: new Date().toISOString(),
      };
      setPendingCheckout(pendingData);
      if (typeof window !== 'undefined') {
        localStorage.setItem(PENDING_QR_SUBSCRIPTION_KEY, JSON.stringify(pendingData));
      }
      onRefresh();

      // Redirect directly to ZiniPay hosted checkout if running top-level
      if (typeof window !== 'undefined' && window.self === window.top) {
        window.location.assign(res.paymentUrl);
      } else {
        setActionBanner(
          lang === 'bn'
            ? 'ZiniPay পেমেন্ট পেজ তৈরি হয়েছে। নিচের বাটনে ক্লিক করে পেমেন্ট সম্পন্ন করুন।'
            : 'ZiniPay payment page ready. Click below to complete payment.'
        );
      }
    } finally {
      setInitiatingPlanId(null);
    }
  };

  const openPublicMenuHref = (token: string) => {
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const publicOrigin = getPublicQrCustomerOrigin();
    return {
      isSameOrigin: currentOrigin === publicOrigin,
      href: buildTableQrUrl(token),
    };
  };

  return (
    <div className="space-y-5">
      {/* Subscription Expiry Reminder */}
      {bundle?.expiryReminderBanner && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-amber-900">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
            <span>{bundle.expiryReminderBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSubTab('subscription')}
            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold shrink-0 cursor-pointer"
          >
            {lang === 'bn' ? 'প্ল্যান রিনিউ করুন' : 'Renew Plan'}
          </button>
        </div>
      )}

      {/* Payment Return Banner from RestaurantDashboardPage */}
      {paymentReturnBanner && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between ${
            paymentReturnBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <span>{paymentReturnBanner.text}</span>
          {onClearPaymentReturnBanner && (
            <button
              type="button"
              onClick={onClearPaymentReturnBanner}
              className="cursor-pointer opacity-75 hover:opacity-100"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Compact QR Premium Control Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/90 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h2 className="text-base sm:text-lg font-black text-[#202124] tracking-tight">
              {lang === 'bn'
                ? 'ডিজিটাল টেবিল QR অর্ডারিং ও প্রিমিয়াম'
                : 'Digital Table QR Ordering & Premium'}
            </h2>
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold uppercase tracking-wide ${
                isSubscriptionActive
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-slate-100 text-slate-700 border border-slate-200'
              }`}
            >
              {isSubscriptionActive
                ? lang === 'bn'
                  ? 'সক্রিয়'
                  : 'Active'
                : lang === 'bn'
                ? 'নিষ্ক্রিয়'
                : 'Inactive'}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            {isSubscriptionActive && subscription?.expires_at
              ? lang === 'bn'
                ? `মেয়াদ শেষ: ${new Date(subscription.expires_at).toLocaleDateString('bn-BD')} (${
                    bundle?.daysRemaining ?? 0
                  } দিন বাকি)`
                : `Active until ${new Date(subscription.expires_at).toLocaleDateString()} (${
                    bundle?.daysRemaining ?? 0
                  } days left)`
              : lang === 'bn'
              ? '১ মাস ৳২৫০, ৬ মাস ৳১২০০ অথবা ১ বছর ৳২১০০ প্ল্যান নিয়ে সরাসরি QR অর্ডারিং চালু করুন।'
              : 'Activate QR Ordering nationwide with 1 Month (৳250), 6 Months (৳1200) or 1 Year (৳2100).'}
          </p>
        </div>

        {/* Clean 3-Segment Navigation */}
        <div className="inline-flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
          {[
            {
              id: 'tables' as const,
              labelBn: `টেবিল ও QR (${tables.length})`,
              labelEn: `Tables & QR (${tables.length})`,
            },
            {
              id: 'orders' as const,
              labelBn: `QR অর্ডার (${qrOrders.length})`,
              labelEn: `QR Orders (${qrOrders.length})`,
            },
            {
              id: 'subscription' as const,
              labelBn: 'প্রিমিয়াম প্ল্যান',
              labelEn: 'QR Premium Plans',
            },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
                subTab === t.id
                  ? 'bg-white text-[#202124] shadow-2xs'
                  : 'text-slate-600 hover:text-[#202124]'
              }`}
            >
              {lang === 'bn' ? t.labelBn : t.labelEn}
            </button>
          ))}
        </div>
      </div>

      {actionBanner && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center justify-between">
          <span>{actionBanner}</span>
          <button
            type="button"
            onClick={() => setActionBanner('')}
            className="text-emerald-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorBanner && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-center justify-between">
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner('')}
            className="text-rose-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: TABLE MANAGEMENT & QR CODE GENERATION */}
      {subTab === 'tables' && (
        <div className="space-y-5">
          {canManageTables && (
            <form
              onSubmit={handleAddOrUpdateTable}
              className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
            >
              <div className="flex-1">
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {editingTable
                    ? lang === 'bn'
                      ? 'টেবিলের নাম সম্পাদনা করুন'
                      : 'Edit Table Label'
                    : lang === 'bn'
                    ? 'নতুন টেবিল যোগ করুন (যেমন: Table 05)'
                    : 'New Table Label (e.g. Table 05)'}
                </label>
                <input
                  type="text"
                  value={newTableName}
                  onChange={(e) => setNewTableName(e.target.value)}
                  placeholder={editingTable ? editingTable.table_number : 'Table 05'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold"
                />
              </div>
              <div className="w-full sm:w-36">
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {lang === 'bn' ? 'আসন সংখ্যা' : 'Seats'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={newTableCapacity}
                  onChange={(e) => setNewTableCapacity(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono tabular-nums font-bold"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={savingTable}
                  className="px-5 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#e55a0e] disabled:opacity-60 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {savingTable ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  <span>
                    {editingTable
                      ? lang === 'bn'
                        ? 'আপডেট করুন'
                        : 'Save Table'
                      : lang === 'bn'
                      ? 'টেবিল ও QR তৈরি করুন'
                      : 'Generate Table QR'}
                  </span>
                </button>
                {editingTable && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTable(null);
                      setNewTableName('');
                    }}
                    className="px-3 py-2.5 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold cursor-pointer"
                  >
                    {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                  </button>
                )}
              </div>
            </form>
          )}

          {tables.length === 0 ? (
            <div className="bg-white p-10 rounded-2xl border border-slate-200/90 text-center space-y-2">
              <QrCode className="w-9 h-9 text-slate-300 mx-auto" />
              <p className="text-sm font-extrabold text-slate-700">
                {bundle === null
                  ? lang === 'bn'
                    ? 'টেবিল ও QR ডেটা লোড হচ্ছে...'
                    : 'Loading table QR data...'
                  : lang === 'bn'
                  ? 'এখনও কোনো টেবিল QR তৈরি করা হয়নি'
                  : 'No table QR codes generated yet'}
              </p>
              <p className="text-xs text-slate-500">
                {lang === 'bn'
                  ? 'উপরের ফর্মে টেবিলের নাম দিয়ে "টেবিল ও QR তৈরি করুন" বাটনে ক্লিক করুন।'
                  : 'Enter a table name above and click "Generate Table QR" to create a scannable menu code.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {tables.map((tbl) => {
                const qrImg = qrDataUrls[tbl.id] || qrSvgUrls[tbl.id];
                const qrLink = openPublicMenuHref(tbl.qr_token);
                return (
                  <div
                    key={tbl.id}
                    className={`bg-white p-4 rounded-2xl border transition-all flex flex-col justify-between space-y-3 ${
                      tbl.table_status === 'active'
                        ? 'border-slate-200/90'
                        : 'border-slate-200/50 opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-sm font-black text-[#202124] block">
                          {tbl.table_number}
                        </span>
                        <span className="text-[11px] text-slate-500 font-semibold tabular-nums">
                          {tbl.capacity} Seats • {tbl.scan_count || 0} Scans
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                          tbl.table_status === 'active'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {tbl.table_status}
                      </span>
                    </div>

                    {/* QR Preview Box */}
                    <div className="bg-slate-50 rounded-xl p-3 flex flex-col items-center justify-center border border-slate-200/70">
                      {qrImg ? (
                        <img
                          src={qrImg}
                          alt={`${tbl.table_number} QR Code`}
                          className="w-36 h-36 object-contain rounded-lg bg-white p-1"
                        />
                      ) : (
                        <div className="w-36 h-36 flex flex-col items-center justify-center text-slate-400 gap-1">
                          <Loader2 className="w-6 h-6 animate-spin text-[#FF6B1A]" />
                          <span className="text-[10px] font-semibold">Generating QR...</span>
                        </div>
                      )}
                      <span className="mt-1.5 font-mono text-[10px] text-slate-400 truncate max-w-full">
                        {tbl.qr_token}
                      </span>
                    </div>

                    {/* Table Actions */}
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDownloadQr(tbl)}
                          className="py-2 px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintTableQr(tbl)}
                          className="py-2 px-2.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-[#FF6B1A] text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Print QR</span>
                        </button>
                      </div>

                      {qrLink.isSameOrigin ? (
                        <button
                          type="button"
                          onClick={() => navigate(`/qr/${tbl.qr_token}`)}
                          className="w-full py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>
                            {lang === 'bn' ? 'QR মেন্যু পেজ দেখুন' : 'Preview QR Menu Page'}
                          </span>
                        </button>
                      ) : (
                        <a
                          href={qrLink.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-extrabold flex items-center justify-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>
                            {lang === 'bn' ? 'QR মেন্যু পেজ দেখুন' : 'Open QR Menu Page'}
                          </span>
                        </a>
                      )}

                      {canManageTables && (
                        <div className="pt-1 border-t border-slate-100 flex items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => handleTableAction(tbl.id, 'regenerate_qr')}
                            title="Regenerate QR Token"
                            className="px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Regenerate</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTableAction(tbl.id, 'toggle_status')}
                            className="px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer"
                          >
                            {tbl.table_status === 'active' ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTable(tbl);
                              setNewTableName(tbl.table_number);
                              setNewTableCapacity(String(tbl.capacity));
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (copiedToken === tbl.qr_token) return;
                              navigator.clipboard?.writeText(qrLink.href);
                              setCopiedToken(tbl.qr_token);
                              setTimeout(() => setCopiedToken(null), 1500);
                            }}
                            title="Copy QR Link"
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                          >
                            {copiedToken === tbl.qr_token ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTableAction(tbl.id, 'delete')}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DINE-IN & TAKEAWAY QR ORDERS */}
      {subTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-4 rounded-2xl border border-slate-200/90">
            <div className="flex items-center gap-2">
              {[
                { id: 'all', labelBn: 'সব QR অর্ডার', labelEn: 'All QR Orders' },
                { id: 'dine_in', labelBn: 'ডাইন-ইন', labelEn: 'Dine-in' },
                { id: 'takeaway', labelBn: 'টেকঅ্যাওয়ে', labelEn: 'Takeaway' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setQrOrderFilter(f.id as 'all' | 'dine_in' | 'takeaway')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black cursor-pointer ${
                    qrOrderFilter === f.id
                      ? 'bg-[#FF6B1A] text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {lang === 'bn' ? f.labelBn : f.labelEn}
                </button>
              ))}
            </div>
            <span className="text-xs font-bold text-emerald-700">
              {lang === 'bn' ? '০% কমিশন • ডেলিভারি চার্জ ৳০' : '0% Commission • ৳0 Delivery'}
            </span>
          </div>

          {filteredQrOrders.length === 0 ? (
            <div className="bg-white p-10 rounded-2xl border border-slate-200/90 text-center space-y-2">
              <QrCode className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-extrabold text-slate-700">
                {lang === 'bn' ? 'এখনও কোনো QR অর্ডার আসেনি' : 'No QR orders yet'}
              </p>
              <p className="text-xs text-slate-500">
                {lang === 'bn'
                  ? 'কাস্টমার টেবিলের QR কোড স্ক্যান করে অর্ডার করলেই এখানে দেখতে পাবেন।'
                  : 'Orders placed after scanning a table QR code appear here in real time.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredQrOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/90 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-black text-[#202124]">
                        #{ord.order_code}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                          ord.order_type === 'dine_in'
                            ? 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                            : 'bg-purple-50 text-purple-800 border border-purple-200'
                        }`}
                      >
                        {ord.order_type === 'dine_in'
                          ? `DINE-IN • ${ord.table_number || 'Table'}`
                          : 'TAKEAWAY'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                          ord.payment_status === 'paid'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {ord.payment_method === 'cash_at_counter'
                          ? `Cash at Counter • ${ord.payment_status.toUpperCase()}`
                          : `Online bKash (${ord.bkash_trx_id || 'Verified'}) • ${ord.payment_status.toUpperCase()}`}
                      </span>
                    </div>

                    <div className="text-xs font-bold text-slate-700">
                      {ord.customer_name}{' '}
                      {ord.customer_phone ? `• ${ord.customer_phone}` : ''}
                    </div>

                    <div className="text-xs text-slate-600">
                      {ord.items
                        .map(
                          (it) =>
                            `${lang === 'bn' ? it.food_name_bn : it.food_name} × ${it.quantity} (${formatPrice(
                              it.total_price
                            )})`
                        )
                        .join(' • ')}
                    </div>

                    {ord.special_instructions && (
                      <p className="text-[11px] font-semibold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-lg inline-block">
                        Note: {ord.special_instructions}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="font-mono tabular-nums text-base font-black text-[#FF6B1A] mr-2">
                      {formatPrice(ord.total_amount)}
                    </span>

                    {ord.payment_method === 'cash_at_counter' &&
                      ord.payment_status !== 'paid' &&
                      activeStaffRole !== 'kitchen_staff' && (
                        <button
                          type="button"
                          onClick={() => handleConfirmCashPayment(ord.id)}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Banknote className="w-3.5 h-3.5" />
                          <span>
                            {lang === 'bn' ? 'ক্যাশ কনফার্ম (PAID)' : 'Confirm Cash'}
                          </span>
                        </button>
                      )}

                    <select
                      value={ord.preparation_status}
                      onChange={(e) =>
                        handleUpdatePrepStatus(
                          ord.id,
                          e.target.value as KitchenPreparationStatus
                        )
                      }
                      className="px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-xs font-black text-[#202124] cursor-pointer"
                    >
                      <option value="new">New Order</option>
                      <option value="accepted">Accepted</option>
                      <option value="preparing">Preparing</option>
                      <option value="ready">Ready</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CLEAN 3-CARD QR PREMIUM PLANS + ZINIPAY AUTO-ACTIVATION */}
      {subTab === 'subscription' && (
        <div className="space-y-6">
          {/* Pending ZiniPay Checkout Card (Auto-activates when payment succeeds) */}
          {pendingCheckout && (
            <div className="bg-white p-5 rounded-2xl border-2 border-[#FF6B1A] flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-[#FF6B1A]" />
                  <h3 className="text-sm font-black text-[#202124]">
                    {lang === 'bn'
                      ? `ZiniPay পেমেন্ট অপেক্ষমান — ৳${pendingCheckout.amount}`
                      : `ZiniPay Checkout Ready — ৳${pendingCheckout.amount}`}
                  </h3>
                </div>
                <p className="text-xs text-slate-600">
                  {lang === 'bn'
                    ? 'ZiniPay পেমেন্ট পেজে পেমেন্ট সম্পন্ন করলে আপনার QR Premium স্বয়ংক্রিয়ভাবে সক্রিয় হয়ে যাবে।'
                    : 'Complete payment on the ZiniPay page and your QR Premium will activate automatically.'}
                </p>
                <p className="font-mono text-[11px] text-slate-500">
                  Invoice ID: {pendingCheckout.invoiceId}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={pendingCheckout.paymentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#e55a0e] text-white text-xs font-black inline-flex items-center gap-1.5"
                >
                  <span>
                    {lang === 'bn' ? 'ZiniPay পেমেন্ট পেজে যান' : 'Open ZiniPay Page'}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  disabled={verifyingInvoice}
                  onClick={() =>
                    verifyPendingZiniPay(
                      pendingCheckout.invoiceId,
                      pendingCheckout.paymentId,
                      false
                    )
                  }
                  className="px-4 py-2.5 rounded-xl bg-[#202124] hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {verifyingInvoice ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {lang === 'bn' ? 'পেমেন্ট যাচাই করুন' : 'Verify & Activate'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* 3 Clean QR Premium Plan Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
            {QR_PREMIUM_PLANS.map((plan) => {
              const isHighlighted = plan.id === '6_months';
              const isCurrentActivePlan =
                isSubscriptionActive && subscription?.plan_id === plan.id;
              const isInitiating = initiatingPlanId === plan.id;
              const facilities = lang === 'bn' ? PREMIUM_FACILITIES_BN : PREMIUM_FACILITIES_EN;

              return (
                <div
                  key={plan.id}
                  className={`bg-white rounded-2xl p-6 flex flex-col justify-between transition-all ${
                    isHighlighted
                      ? 'border-2 border-[#FF6B1A] shadow-sm'
                      : 'border border-slate-200/90'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 block">
                          QR Premium
                        </span>
                        <h3 className="text-xl font-black text-[#202124] mt-0.5">
                          {lang === 'bn' ? plan.nameBn : plan.nameEn}
                        </h3>
                      </div>
                      {(plan.badgeBn || plan.badgeEn) && (
                        <span
                          className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase ${
                            isHighlighted
                              ? 'bg-[#FF6B1A] text-white'
                              : 'bg-slate-900 text-white'
                          }`}
                        >
                          {lang === 'bn' ? plan.badgeBn : plan.badgeEn}
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline gap-2 border-b border-slate-100 pb-4">
                      <span className="font-mono tabular-nums text-3xl font-black text-[#202124]">
                        ৳{plan.priceBdt}
                      </span>
                      <span className="text-xs font-bold text-slate-500">
                        / {plan.durationDays} {lang === 'bn' ? 'দিন' : 'Days'}
                      </span>
                      {(plan.savingsTextBn || plan.savingsTextEn) && (
                        <span className="ml-auto text-xs font-extrabold text-emerald-700">
                          {lang === 'bn' ? plan.savingsTextBn : plan.savingsTextEn}
                        </span>
                      )}
                    </div>

                    <div>
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2.5">
                        {lang === 'bn'
                          ? 'প্রিমিয়াম সুবিধাসমূহ'
                          : 'Included QR Premium Facilities'}
                      </p>
                      <ul className="space-y-2.5">
                        {facilities.map((item) => (
                          <li
                            key={item}
                            className="flex items-start gap-2 text-xs font-semibold text-slate-700 leading-snug"
                          >
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="pt-6">
                    <button
                      type="button"
                      disabled={isInitiating || !canManageSubscription}
                      onClick={() => handleBuyPlanZiniPay(plan.id)}
                      className={`w-full py-3 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 ${
                        isHighlighted
                          ? 'bg-[#FF6B1A] hover:bg-[#e55a0e] text-white'
                          : 'bg-[#202124] hover:bg-slate-800 text-white'
                      }`}
                    >
                      {isInitiating ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Crown className="w-4 h-4" />
                      )}
                      <span>
                        {isInitiating
                          ? lang === 'bn'
                            ? 'ZiniPay লোড হচ্ছে...'
                            : 'Opening ZiniPay...'
                          : isCurrentActivePlan
                          ? lang === 'bn'
                            ? `মেয়াদ বাড়ান — Buy Now (৳${plan.priceBdt})`
                            : `Extend Plan — Buy Now (৳${plan.priceBdt})`
                          : lang === 'bn'
                          ? `Buy Now (৳${plan.priceBdt})`
                          : `Buy Now (৳${plan.priceBdt})`}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Compact Subscription Payment History */}
          {subPayments.length > 0 && (
            <div className="bg-white p-5 rounded-2xl border border-slate-200/90 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-black text-[#202124]">
                  {lang === 'bn' ? 'পেমেন্ট হিস্ট্রি' : 'Subscription Payment History'}
                </h3>
                <span className="text-xs text-slate-500 font-semibold">
                  {lang === 'bn'
                    ? 'ZiniPay অটো-অ্যাক্টিভেশন বা অ্যাডমিন ভেরিফিকেশন'
                    : 'ZiniPay Auto-Activation & Admin Verification'}
                </span>
              </div>

              <div className="divide-y divide-slate-100">
                {subPayments.map((pay) => (
                  <div
                    key={pay.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-black text-[#202124]">
                          {pay.invoice_id || pay.transaction_id}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">
                          {pay.payment_method === 'zinipay' ? 'ZiniPay' : 'bKash'}
                          {pay.duration_days ? ` • ${pay.duration_days}d` : ''}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            pay.status === 'approved'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : pay.status === 'rejected'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {pay.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {new Date(pay.payment_datetime || pay.created_at).toLocaleString(
                          lang === 'bn' ? 'bn-BD' : 'en-US'
                        )}
                        {pay.reviewed_by ? ` • Verified by ${pay.reviewed_by}` : ''}
                      </p>
                      {pay.rejection_reason && (
                        <p className="text-[11px] font-bold text-rose-600">
                          {pay.rejection_reason}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-mono tabular-nums font-black text-sm text-[#202124]">
                        {formatPrice(pay.amount)}
                      </span>
                      {pay.status === 'pending' && pay.invoice_id && (
                        <button
                          type="button"
                          onClick={() => verifyPendingZiniPay(pay.invoice_id!, pay.id, false)}
                          className="px-3 py-1.5 rounded-lg bg-[#202124] hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                        >
                          {lang === 'bn' ? 'যাচাই করুন' : 'Verify'}
                        </button>
                      )}
                      {pay.status === 'pending' && pay.payment_url && (
                        <a
                          href={pay.payment_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-lg bg-[#FF6B1A] hover:bg-[#e55a0e] text-white text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <span>Pay</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
