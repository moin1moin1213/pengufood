import {
  AlertCircle,
  Banknote,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Download,
  Edit2,
  ExternalLink,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import React, { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import {
  QrPremiumClient,
  RestaurantQrBundleResponse,
} from '../../services/qrPremiumClient';
import {
  KitchenPreparationStatus,
  Restaurant,
  RestaurantStaffRole,
  RestaurantTable,
} from '../../types';

interface RestaurantQrOrderingPanelProps {
  restaurant: Restaurant;
  bundle: RestaurantQrBundleResponse | null;
  activeStaffRole: RestaurantStaffRole;
  activeStaffName: string;
  onRefresh: () => void;
  navigate: (route: string) => void;
}

export const RestaurantQrOrderingPanel: React.FC<RestaurantQrOrderingPanelProps> = ({
  restaurant,
  bundle,
  activeStaffRole,
  activeStaffName,
  onRefresh,
  navigate,
}) => {
  const { lang, formatPrice } = useLanguage();
  const [subTab, setSubTab] = useState<'tables' | 'orders' | 'subscription'>('tables');
  const [qrOrderFilter, setQrOrderFilter] = useState<'all' | 'dine_in' | 'takeaway'>('all');
  const [qrDataUrls, setQrDataUrls] = useState<Record<string, string>>({});

  // Table modal state
  const [newTableName, setNewTableName] = useState('');
  const [newTableCapacity, setNewTableCapacity] = useState('4');
  const [editingTable, setEditingTable] = useState<RestaurantTable | null>(null);
  const [actionBanner, setActionBanner] = useState('');
  const [errorBanner, setErrorBanner] = useState('');
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // Subscription bKash payment form state
  const [senderNumber, setSenderNumber] = useState(restaurant.account_phone || '');
  const [transactionId, setTransactionId] = useState('');
  const [payAmount, setPayAmount] = useState('250');
  const [paymentDatetime, setPaymentDatetime] = useState(() =>
    new Date().toISOString().slice(0, 16)
  );
  const [submittingPay, setSubmittingPay] = useState(false);

  const tables = useMemo(() => bundle?.tables || [], [bundle?.tables]);
  const tablesSignature = useMemo(
    () => tables.map((t) => `${t.id}:${t.qr_token}`).join('|'),
    [tables]
  );
  const subscription = bundle?.subscription;
  const qrOrders = bundle?.qrOrders || [];
  const subPayments = bundle?.subscriptionPayments || [];
  const pengufoodBkash = bundle?.config?.pengufoodBkashNumber || '01813097020';

  const isSubscriptionActive =
    subscription?.status === 'active' &&
    subscription?.qr_ordering_enabled &&
    (!subscription?.expires_at ||
      new Date(subscription.expires_at).getTime() > Date.now());

  // Generate crisp QR Code Data URLs for each table
  useEffect(() => {
    let active = true;
    if (tables.length === 0) {
      setQrDataUrls((prev) => (Object.keys(prev).length === 0 ? prev : {}));
      return;
    }
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const generateAll = async () => {
      const map: Record<string, string> = {};
      for (const tbl of tables) {
        const targetUrl = `${origin}/qr/${tbl.qr_token}`;
        try {
          map[tbl.id] = await QRCode.toDataURL(targetUrl, {
            width: 360,
            margin: 2,
            color: { dark: '#202124', light: '#FFFFFF' },
          });
        } catch {
          // ignore
        }
      }
      if (active) setQrDataUrls(map);
    };
    generateAll();
    return () => {
      active = false;
    };
  }, [tablesSignature, tables]);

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

    if (editingTable) {
      const res = await QrPremiumClient.manageTable({
        restaurantId: restaurant.id,
        action: 'edit',
        tableId: editingTable.id,
        tableNumber: newTableName.trim() || editingTable.table_number,
        capacity: Number(newTableCapacity) || 4,
      });
      setActionBanner(lang === 'bn' ? res.messageBn : res.messageEn);
      setEditingTable(null);
      setNewTableName('');
      onRefresh();
    } else {
      const res = await QrPremiumClient.manageTable({
        restaurantId: restaurant.id,
        action: 'add',
        tableNumber: newTableName.trim() || undefined,
        capacity: Number(newTableCapacity) || 4,
      });
      setActionBanner(lang === 'bn' ? res.messageBn : res.messageEn);
      setNewTableName('');
      onRefresh();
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
    const dataUrl = qrDataUrls[tbl.id];
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${restaurant.name.replace(/\s+/g, '_')}_${tbl.table_number.replace(
      /\s+/g,
      '_'
    )}_QR.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrintTableQr = (tbl: RestaurantTable) => {
    const dataUrl = qrDataUrls[tbl.id];
    if (!dataUrl || typeof window === 'undefined') return;
    const restTitle = lang === 'bn' ? restaurant.name_bn || restaurant.name : restaurant.name;
    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Print QR - ${restTitle} (${tbl.table_number})</title>
          <style>
            body { font-family: system-ui, sans-serif; text-align: center; padding: 36px; color: #202124; }
            .card { border: 3px solid #FF6B1A; border-radius: 28px; max-width: 340px; margin: 0 auto; padding: 28px; }
            .brand { color: #FF6B1A; font-weight: 900; font-size: 14px; letter-spacing: 1px; text-transform: uppercase; }
            .rest { font-size: 22px; font-weight: 900; margin: 8px 0 4px; }
            .table { display: inline-block; background: #202124; color: #fff; font-weight: 900; padding: 6px 18px; border-radius: 999px; font-size: 16px; margin-bottom: 14px; }
            img { width: 240px; height: 240px; display: block; margin: 0 auto; }
            .footer { font-size: 12px; color: #64748b; margin-top: 12px; font-weight: 700; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="brand">PenguFood Digital Menu</div>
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

  const handleSubmitSubscriptionPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner('');
    setActionBanner('');
    if (!canManageSubscription) {
      setErrorBanner(
        lang === 'bn'
          ? 'শুধুমাত্র রেস্তোরাঁ মালিক (Owner) সাবস্ক্রিপশন পেমেন্ট জমা দিতে পারবেন।'
          : 'Only the Restaurant Owner can submit subscription payments.'
      );
      return;
    }

    setSubmittingPay(true);
    try {
      const res = await QrPremiumClient.submitSubscriptionPayment({
        restaurantId: restaurant.id,
        restaurantName: restaurant.name_bn || restaurant.name,
        restaurantPhone: restaurant.account_phone,
        district: restaurant.district || 'Mathbaria / Nationwide',
        upazila: restaurant.upazila || 'Main',
        senderNumber: senderNumber.trim(),
        transactionId: transactionId.trim().toUpperCase(),
        amount: Number(payAmount) || 250,
        paymentDatetime: new Date(paymentDatetime).toISOString(),
      });
      if (res.success) {
        setActionBanner(lang === 'bn' ? res.messageBn : res.messageEn);
        setTransactionId('');
        onRefresh();
      } else {
        setErrorBanner(lang === 'bn' ? res.messageBn : res.messageEn);
      }
    } finally {
      setSubmittingPay(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Subscription Expiry Reminder Banner (7, 3, 1, 0 Days) */}
      {bundle?.expiryReminderBanner && (
        <div className="p-4 rounded-3xl bg-amber-50 border-2 border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-black text-amber-900">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
            <span>{bundle.expiryReminderBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSubTab('subscription')}
            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black shrink-0 cursor-pointer"
          >
            {lang === 'bn' ? 'এখনই রিনিউ করুন (৳২৫০)' : 'Renew Now (৳250)'}
          </button>
        </div>
      )}

      {/* Top QR Premium SaaS Status Header Card */}
      <div className="bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF6B1A]/10 text-[#FF6B1A] text-xs font-black">
              <Crown className="w-3.5 h-3.5" />
              <span>QR Premium SaaS</span>
            </span>
            <span
              className={`px-3 py-1 rounded-full text-xs font-black uppercase ${
                isSubscriptionActive
                  ? 'bg-emerald-100 text-emerald-800'
                  : subscription?.status === 'pending'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-rose-100 text-rose-800'
              }`}
            >
              {isSubscriptionActive
                ? lang === 'bn'
                  ? 'সক্রিয় (Active)'
                  : 'Active'
                : subscription?.status === 'pending'
                ? lang === 'bn'
                  ? 'অ্যাডমিন অনুমোদনের অপেক্ষায় (Pending)'
                  : 'Pending Admin Approval'
                : subscription?.status === 'expired'
                ? lang === 'bn'
                  ? 'মেয়াদোত্তীর্ণ (Expired)'
                  : 'Expired'
                : lang === 'bn'
                ? 'নিষ্ক্রিয় (Inactive)'
                : 'Inactive'}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold">
              {lang === 'bn' ? 'কমিশন: ০% (১০০% রেস্তোরাঁর আয়)' : '0% Commission • Nationwide'}
            </span>
          </div>

          <h2 className="text-base sm:text-lg font-black text-[#202124]">
            {lang === 'bn'
              ? 'ডিজিটাল টেবিল QR অর্ডারিং ও প্রিমিয়াম সাবস্ক্রিপশন'
              : 'QR Ordering, Table Management & QR Premium'}
          </h2>
          <p className="text-xs text-slate-500">
            {subscription?.expires_at
              ? lang === 'bn'
                ? `মেয়াদ শেষ হবে: ${new Date(subscription.expires_at).toLocaleDateString('bn-BD')} (${
                    bundle?.daysRemaining ?? 0
                  } দিন বাকি)`
                : `Expires on: ${new Date(subscription.expires_at).toLocaleDateString()} (${
                    bundle?.daysRemaining ?? 0
                  } days left)`
              : lang === 'bn'
              ? 'সারা বাংলাদেশে ডেলিভারি জোনের বাইরেও QR Ordering ব্যবহারযোগ্য (মাসিক ফি ৳২৫০ / ৩০ দিন)'
              : 'Works nationwide across Bangladesh with zero delivery zone restrictions (৳250 / 30 Days)'}
          </p>
        </div>

        {/* Sub-navigation pills */}
        <div className="flex flex-wrap items-center gap-2">
          {[
            {
              id: 'tables',
              labelBn: `টেবিল ও QR কোড (${tables.length})`,
              labelEn: `Tables & QR (${tables.length})`,
            },
            {
              id: 'orders',
              labelBn: `QR অর্ডার (${qrOrders.length})`,
              labelEn: `QR Orders (${qrOrders.length})`,
            },
            {
              id: 'subscription',
              labelBn: 'QR Premium সাবস্ক্রিপশন (৳২৫০)',
              labelEn: 'Subscription (৳250)',
            },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as 'tables' | 'orders' | 'subscription')}
              className={`px-4 py-2.5 rounded-2xl text-xs font-black transition-all cursor-pointer ${
                subTab === t.id
                  ? 'bg-[#202124] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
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

      {/* TAB 1: TABLE MANAGEMENT & QR GENERATION */}
      {subTab === 'tables' && (
        <div className="space-y-5">
          {canManageTables && (
            <form
              onSubmit={handleAddOrUpdateTable}
              className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
            >
              <div className="flex-1">
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {editingTable
                    ? lang === 'bn'
                      ? 'টেবিলের নাম সম্পাদনা করুন'
                      : 'Edit Table Number / Label'
                    : lang === 'bn'
                    ? 'নতুন টেবিল যোগ করুন (যেমন: Table 05)'
                    : 'Add New Table (e.g. Table 05)'}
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
                  {lang === 'bn' ? 'আসন সংখ্যা (Seats)' : 'Capacity (Seats)'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={newTableCapacity}
                  onChange={(e) => setNewTableCapacity(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-bold"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#e55a0e] text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {editingTable
                      ? lang === 'bn'
                        ? 'আপডেট করুন'
                        : 'Save Table'
                      : lang === 'bn'
                      ? 'টেবিল ও QR তৈরি করুন'
                      : 'Add Table & QR'}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {tables.map((tbl) => {
              const qrImg = qrDataUrls[tbl.id];
              const qrUrl =
                typeof window !== 'undefined'
                  ? `${window.location.origin}/qr/${tbl.qr_token}`
                  : `/qr/${tbl.qr_token}`;
              return (
                <div
                  key={tbl.id}
                  className={`bg-white p-4 rounded-3xl border transition-all flex flex-col justify-between space-y-3 ${
                    tbl.table_status === 'active'
                      ? 'border-slate-200/90 shadow-xs'
                      : 'border-slate-200/50 opacity-65'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-sm font-black text-[#202124] block">
                        {tbl.table_number}
                      </span>
                      <span className="text-[11px] text-slate-500 font-semibold">
                        {tbl.capacity} Seats • Scans: {tbl.scan_count || 0}
                      </span>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        tbl.table_status === 'active'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {tbl.table_status}
                    </span>
                  </div>

                  {/* QR Image Preview */}
                  <div className="bg-slate-50 rounded-2xl p-3 flex flex-col items-center justify-center border border-slate-100">
                    {qrImg ? (
                      <img
                        src={qrImg}
                        alt={tbl.table_number}
                        className="w-36 h-36 object-contain rounded-xl"
                      />
                    ) : (
                      <div className="w-36 h-36 flex items-center justify-center text-slate-300">
                        <QrCode className="w-10 h-10" />
                      </div>
                    )}
                    <span className="mt-1.5 font-mono text-[10px] text-slate-400 truncate max-w-full">
                      Token: {tbl.qr_token.slice(0, 14)}...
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

                    <button
                      type="button"
                      onClick={() => navigate(`/qr/${tbl.qr_token}`)}
                      className="w-full py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>
                        {lang === 'bn' ? 'ডিজিটাল QR মেন্যু ওপেন করুন' : 'Open Customer QR Menu'}
                      </span>
                    </button>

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
                            navigator.clipboard?.writeText(qrUrl);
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
        </div>
      )}

      {/* TAB 2: DINE-IN & TAKEAWAY QR ORDERS + CASH AT COUNTER CONFIRMATION */}
      {subTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-4 rounded-3xl border border-slate-200/80">
            <div className="flex items-center gap-2">
              {[
                { id: 'all', labelBn: 'সব QR অর্ডার', labelEn: 'All QR Orders' },
                { id: 'dine_in', labelBn: 'ডাইন-ইন (Dine-in)', labelEn: 'Dine-in Orders' },
                { id: 'takeaway', labelBn: 'টেকঅ্যাওয়ে (Takeaway)', labelEn: 'Takeaway Orders' },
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
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full">
              {lang === 'bn'
                ? '০% কমিশন • ডেলিভারি চার্জ ৳০'
                : '0% PenguFood Commission • ৳0 Delivery Fee'}
            </span>
          </div>

          {filteredQrOrders.length === 0 ? (
            <div className="bg-white p-10 rounded-3xl border border-slate-200/80 text-center space-y-2">
              <QrCode className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-extrabold text-slate-700">
                {lang === 'bn' ? 'এখনও কোনো QR অর্ডার আসেনি' : 'No QR orders yet'}
              </p>
              <p className="text-xs text-slate-500">
                {lang === 'bn'
                  ? 'কাস্টমার টেবিলের QR কোড স্ক্যান করে ডাইন-ইন বা টেকঅ্যাওয়ে অর্ডার করলেই এখানে সাথে সাথে দেখতে পাবেন।'
                  : 'When customers scan a table QR code and place a Dine-in or Takeaway order, it will appear here in real time.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredQrOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-black text-[#202124]">
                        #{ord.order_code}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          ord.order_type === 'dine_in'
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-purple-100 text-purple-800'
                        }`}
                      >
                        {ord.order_type === 'dine_in'
                          ? `DINE-IN • ${ord.table_number || 'Table'}`
                          : 'TAKEAWAY'}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          ord.payment_status === 'paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {ord.payment_method === 'cash_at_counter'
                          ? `Cash at Counter • ${ord.payment_status.toUpperCase()}`
                          : `Online bKash (${ord.bkash_trx_id || 'Verified'}) • ${ord.payment_status.toUpperCase()}`}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-black uppercase">
                        Kitchen: {ord.preparation_status}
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
                    <span className="font-mono text-base font-black text-[#FF6B1A] mr-2">
                      {formatPrice(ord.total_amount)}
                    </span>

                    {/* Staff Confirm Cash at Counter button */}
                    {ord.payment_method === 'cash_at_counter' &&
                      ord.payment_status !== 'paid' &&
                      activeStaffRole !== 'kitchen_staff' && (
                        <button
                          type="button"
                          onClick={() => handleConfirmCashPayment(ord.id)}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                        >
                          <Banknote className="w-3.5 h-3.5" />
                          <span>
                            {lang === 'bn'
                              ? 'ক্যাশ পেমেন্ট কনফার্ম করুন (PAID)'
                              : 'Confirm Cash (Mark PAID)'}
                          </span>
                        </button>
                      )}

                    {/* Quick Status Selector */}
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

      {/* TAB 3: QR PREMIUM SUBSCRIPTION (৳250 / 30 DAYS VIA BKASH) */}
      {subTab === 'subscription' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Plan Details & bKash Submission Form */}
          <div className="lg:col-span-7 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <span className="text-[11px] font-black uppercase tracking-wider text-[#FF6B1A]">
                  PenguFood Nationwide SaaS
                </span>
                <h3 className="text-lg font-black text-[#202124]">
                  QR Premium Subscription — ৳250 / 30 Days
                </h3>
              </div>
              <div className="text-right">
                <span className="font-mono text-2xl font-black text-[#FF6B1A]">৳250</span>
                <span className="block text-[10px] font-bold text-slate-500">30 Days</span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="text-slate-500 block">Plan Name</span>
                <strong className="text-[#202124] font-black">QR Premium</strong>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="text-slate-500 block">QR Order Commission</span>
                <strong className="text-emerald-700 font-black">0% (100% Yours)</strong>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                <span className="text-slate-500 block">Coverage</span>
                <strong className="text-[#202124] font-black">All Bangladesh</strong>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-pink-50/80 border border-pink-200 space-y-1.5">
              <p className="text-xs font-black text-pink-900 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-pink-600" />
                <span>
                  {lang === 'bn'
                    ? `বিকাশ পেমেন্ট নির্দেশনা (PenguFood bKash: ${pengufoodBkash})`
                    : `bKash Payment Instructions (PenguFood bKash: ${pengufoodBkash})`}
                </span>
              </p>
              <p className="text-xs text-pink-800 leading-relaxed">
                {lang === 'bn'
                  ? `১. উপরে দেওয়া পেঙ্গুফুড বিকাশ নম্বরে (${pengufoodBkash}) ৳২৫০ Send Money / Payment করুন। ২. নিচের ফর্মে আপনার বিকাশ নম্বর ও Transaction ID (TrxID) সাবমিট করুন। ৩. অ্যাডমিন যাচাই করে অনুমোদন করলেই ৩০ দিনের জন্য QR Premium সক্রিয় হবে।`
                  : `1. Send ৳250 via bKash to ${pengufoodBkash}. 2. Submit your Sender Number and Transaction ID (TrxID) below. 3. Admin will verify and activate your QR Premium for 30 days.`}
              </p>
            </div>

            <form onSubmit={handleSubmitSubscriptionPayment} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'bn' ? 'প্রেরকের বিকাশ নম্বর (Sender Number) *' : 'bKash Sender Number *'}
                  </label>
                  <input
                    type="tel"
                    required
                    value={senderNumber}
                    onChange={(e) => setSenderNumber(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'bn' ? 'Transaction ID (TrxID) *' : 'bKash Transaction ID (TrxID) *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={transactionId}
                    onChange={(e) => setTransactionId(e.target.value.toUpperCase())}
                    placeholder="e.g. BKS98234X"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-bold uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'bn' ? 'পেমেন্টের পরিমাণ (৳)' : 'Payment Amount (BDT)'}
                  </label>
                  <input
                    type="number"
                    min={250}
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {lang === 'bn' ? 'পেমেন্টের তারিখ ও সময়' : 'Payment Date & Time'}
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={paymentDatetime}
                    onChange={(e) => setPaymentDatetime(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono font-bold"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingPay || !canManageSubscription}
                className="w-full py-3.5 rounded-2xl bg-pink-600 hover:bg-pink-700 disabled:opacity-50 text-white text-xs sm:text-sm font-black shadow-md cursor-pointer"
              >
                {submittingPay
                  ? lang === 'bn'
                    ? 'জমা হচ্ছে...'
                    : 'Submitting...'
                  : lang === 'bn'
                  ? '৳২৫০ বিকাশ পেমেন্ট ভেরিফিকেশনের জন্য জমা দিন'
                  : 'Submit ৳250 bKash Payment for Admin Verification'}
              </button>
            </form>
          </div>

          {/* Right: Subscription Payment History */}
          <div className="lg:col-span-5 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
            <h3 className="text-sm font-black text-[#202124] border-b border-slate-100 pb-3">
              {lang === 'bn' ? 'সাবস্ক্রিপশন পেমেন্ট হিস্ট্রি' : 'Subscription Payment History'}
            </h3>

            {subPayments.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                {lang === 'bn'
                  ? 'এখনও কোনো পেমেন্ট রেকর্ড নেই।'
                  : 'No subscription payment records yet.'}
              </p>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {subPayments.map((pay) => (
                  <div
                    key={pay.id}
                    className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-black text-[#202124]">
                        TrxID: {pay.transaction_id}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          pay.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : pay.status === 'rejected'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {pay.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>Sender: {pay.sender_number}</span>
                      <span className="font-mono font-bold text-[#202124]">
                        {formatPrice(pay.amount)}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {new Date(pay.payment_datetime).toLocaleString()}
                      {pay.reviewed_by ? ` • Verified by ${pay.reviewed_by}` : ''}
                    </div>
                    {pay.rejection_reason && (
                      <p className="text-[11px] font-bold text-rose-600">
                        Reason: {pay.rejection_reason}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
