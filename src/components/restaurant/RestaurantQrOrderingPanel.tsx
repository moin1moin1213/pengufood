import {
  AlertCircle,
  Armchair,
  ArrowLeft,
  ArrowRight,
  Banknote,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Crown,
  Download,
  Edit2,
  ExternalLink,
  Info,
  Loader2,
  MoreVertical,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import penguQrPhone from '../../assets/images/pengu_qr_phone_1794937178052.jpg';
import penguQrScan from '../../assets/images/pengu_qr_scan_1794937178676.jpg';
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
  onBackToHome?: () => void;
  initialSubTab?: 'tables' | 'orders' | 'subscription';
  paymentReturnBanner?: { type: 'success' | 'error'; text: string } | null;
  onClearPaymentReturnBanner?: () => void;
}

const SCREEN_7_FEATURES_EN = [
  'Table-wise QR Code',
  'Dine-in & Takeaway',
  'No Commission',
];

const SCREEN_7_FEATURES_BN = [
  'টেবিল-ভিত্তিক QR কোড',
  'ডাইন-ইন ও টেকঅ্যাওয়ে অর্ডার',
  '০% কমিশন (১০০% আয় আপনার)',
];

export const RestaurantQrOrderingPanel: React.FC<RestaurantQrOrderingPanelProps> = ({
  restaurant,
  bundle,
  activeStaffRole,
  activeStaffName,
  onRefresh,
  navigate,
  onBackToHome,
  initialSubTab,
  paymentReturnBanner,
  onClearPaymentReturnBanner,
}) => {
  const { lang, formatPrice } = useLanguage();
  const [subTab, setSubTab] = useState<'tables' | 'orders' | 'subscription'>(
    initialSubTab || 'tables'
  );
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [showAllTables, setShowAllTables] = useState(false);
  const [showAllPayments, setShowAllPayments] = useState(false);
  const [openTableMenuId, setOpenTableMenuId] = useState<string | null>(null);
  const [showTableModal, setShowTableModal] = useState(false);
  const [selectedTableTier, setSelectedTableTier] = useState<'5t' | '10t' | 'unlimited'>('5t');
  const [selectedDuration, setSelectedDuration] = useState<'1m' | '6m' | '1y'>('1m');

  const computedPlanId = useMemo<QrPremiumPlanId>(() => {
    if (selectedTableTier === '5t') {
      if (selectedDuration === '6m') return 'tier1_6m';
      if (selectedDuration === '1y') return 'tier1_1y';
      return 'tier1_1m';
    }
    if (selectedTableTier === '10t') {
      if (selectedDuration === '6m') return 'tier2_6m';
      if (selectedDuration === '1y') return 'tier2_1y';
      return 'tier2_1m';
    }
    // unlimited
    if (selectedDuration === '6m') return 'tier3_6m';
    if (selectedDuration === '1y') return 'tier3_1y';
    return 'tier3_1m';
  }, [selectedTableTier, selectedDuration]);

  const selectedPlanSpec = useMemo(() => {
    return QR_PREMIUM_PLANS.find((p) => p.id === computedPlanId) || QR_PREMIUM_PLANS[0];
  }, [computedPlanId]);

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
      if (initialSubTab !== 'tables') {
        setSelectedTableId(null);
      }
    }
  }, [initialSubTab]);

  const tables = useMemo(() => bundle?.tables || [], [bundle?.tables]);
  const selectedTableForDetail = useMemo(
    () => (selectedTableId ? tables.find((t) => t.id === selectedTableId) || null : null),
    [tables, selectedTableId]
  );

  const tablesSignature = useMemo(
    () => tables.map((t) => `${t.id}:${t.qr_token || ''}`).join('|'),
    [tables]
  );
  const subscription = bundle?.subscription;
  const qrOrders = bundle?.qrOrders || [];
  const subPayments = bundle?.subscriptionPayments || [];

  const isSubscriptionActive = Boolean(
    subscription?.status === 'active' &&
      subscription?.qr_ordering_enabled &&
      (!subscription?.expires_at ||
        new Date(subscription.expires_at).getTime() > Date.now())
  );

  const activePlanSpec = useMemo(() => {
    return (
      QR_PREMIUM_PLANS.find((p) => p.id === subscription?.plan_id) || QR_PREMIUM_PLANS[0]
    );
  }, [subscription?.plan_id]);



  // Clear pending checkout once subscription payment is approved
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

  // Generate QR codes reliably (PNG + SVG fallback) with fallback to restaurant ID if token absent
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
        const tokenOrRest = tbl.qr_token || tbl.restaurant_id || restaurant.id;
        const targetUrl = buildTableQrUrl(tokenOrRest);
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
  }, [tablesSignature, tables, restaurant.id]);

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

  // Automatic background verification poll when ZiniPay checkout session is pending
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

  const handleOpenAddModal = () => {
    setEditingTable(null);
    setNewTableName(`Table 0${tables.length + 1}`.slice(-8));
    setNewTableCapacity('4');
    setShowTableModal(true);
  };

  const handleOpenEditModal = (tbl: RestaurantTable) => {
    setEditingTable(tbl);
    setNewTableName(tbl.table_number);
    setNewTableCapacity(String(tbl.capacity || 4));
    setOpenTableMenuId(null);
    setShowTableModal(true);
  };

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
        setShowTableModal(false);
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
    setOpenTableMenuId(null);
    const res = await QrPremiumClient.manageTable({
      restaurantId: restaurant.id,
      action,
      tableId,
    });
    if (res.success) {
      setActionBanner(lang === 'bn' ? res.messageBn : res.messageEn);
      if (action === 'delete' && selectedTableId === tableId) {
        setSelectedTableId(null);
      }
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
    const safeRestName = (restaurant.name || restaurant.id || 'Restaurant').replace(/\s+/g, '_');
    const safeTableName = (tbl.table_number || 'Table').replace(/\s+/g, '_');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${safeRestName}_${safeTableName}_QR.${isSvg ? 'svg' : 'png'}`;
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

  const previewTable = tables[0];
  const heroQrImg = previewTable
    ? qrDataUrls[previewTable.id] || qrSvgUrls[previewTable.id]
    : null;

  const displayedTables = showAllTables ? tables : tables.slice(0, 4);
  const displayedPayments = showAllPayments ? subPayments : subPayments.slice(0, 4);

  return (
    <div className="bg-[#FAFAFA] min-h-[82vh]">
      {/* ================= SCREEN 3: TABLE QR DETAIL VIEW ================= */}
      {subTab === 'tables' && selectedTableForDetail && (
        <div>
          {/* Top White App Bar */}
          <div className="sticky top-0 z-30 bg-white px-4 h-14 flex items-center justify-between border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setSelectedTableId(null)}
                className="w-10 h-10 -ml-2 rounded-full hover:bg-slate-100 flex items-center justify-center text-[#202124] cursor-pointer"
                aria-label="Back to QR Ordering"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h2 className="text-lg font-extrabold text-[#202124]">
                {lang === 'bn' ? 'টেবিল QR' : 'Table QR'}
              </h2>
            </div>

            {canManageTables && (
              <button
                type="button"
                onClick={() => handleOpenEditModal(selectedTableForDetail)}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#202124] cursor-pointer"
              >
                {lang === 'bn' ? 'এডিট' : 'Edit'}
              </button>
            )}
          </div>

          <div className="p-4 max-w-lg mx-auto space-y-4">
            {actionBanner && (
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center justify-between">
                <span>{actionBanner}</span>
                <button type="button" onClick={() => setActionBanner('')} className="cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Warm Peach QR Card matching Mockup Screen 3 */}
            <div className="bg-[#FDF1E8] rounded-3xl p-5 border border-orange-100 flex flex-col items-center text-center space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FF6B1A] text-white flex items-center justify-center shadow-xs">
                  <Armchair className="w-5 h-5" />
                </div>
                <div className="text-left">
                  <h3 className="text-lg font-black text-[#202124] leading-tight">
                    {selectedTableForDetail.table_number}
                  </h3>
                  <p className="text-xs font-semibold text-slate-600">
                    {lang === 'bn' ? 'অর্ডার করতে এই QR স্ক্যান করুন' : 'Scan this QR to order'}
                  </p>
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl shadow-sm inline-flex items-center justify-center">
                {qrDataUrls[selectedTableForDetail.id] || qrSvgUrls[selectedTableForDetail.id] ? (
                  <img
                    src={
                      qrDataUrls[selectedTableForDetail.id] ||
                      qrSvgUrls[selectedTableForDetail.id]
                    }
                    alt={`${selectedTableForDetail.table_number} QR Code`}
                    className="w-52 h-52 object-contain"
                  />
                ) : (
                  <div className="w-52 h-52 flex flex-col items-center justify-center gap-2 text-slate-400">
                    <Loader2 className="w-7 h-7 animate-spin text-[#FF6B1A]" />
                    <span className="text-xs font-semibold">Generating QR...</span>
                  </div>
                )}
              </div>

              <span className="px-6 py-1.5 rounded-xl bg-[#F4DFC8] text-[#202124] text-xs font-extrabold">
                {selectedTableForDetail.table_number}
              </span>
            </div>

            {/* Download & Print Primary 2-Column Row */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleDownloadQr(selectedTableForDetail)}
                className="min-h-[46px] py-3 px-4 rounded-2xl bg-[#272B35] hover:bg-[#1b1e25] text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>{lang === 'bn' ? 'ডাউনলোড' : 'Download'}</span>
              </button>
              <button
                type="button"
                onClick={() => handlePrintTableQr(selectedTableForDetail)}
                className="min-h-[46px] py-3 px-4 rounded-2xl bg-white border border-slate-300 hover:bg-slate-50 text-[#202124] text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                <span>{lang === 'bn' ? 'প্রিন্ট' : 'Print'}</span>
              </button>
            </div>

            {/* Quick Menu Preview & Management Strip */}
            {(() => {
              const linkInfo = openPublicMenuHref(selectedTableForDetail.qr_token);
              return (
                <div className="flex flex-wrap items-center gap-2">
                  {linkInfo.isSameOrigin ? (
                    <button
                      type="button"
                      onClick={() => navigate(`/qr/${selectedTableForDetail.qr_token}`)}
                      className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'মেন্যু পেজ দেখুন' : 'Preview Menu'}</span>
                    </button>
                  ) : (
                    <a
                      href={linkInfo.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'মেন্যু পেজ দেখুন' : 'Open Menu'}</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(linkInfo.href);
                      setCopiedToken(selectedTableForDetail.qr_token);
                      setTimeout(() => setCopiedToken(null), 1500);
                    }}
                    className="min-h-[40px] px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    {copiedToken === selectedTableForDetail.qr_token ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedToken === selectedTableForDetail.qr_token ? 'Copied' : 'Copy Link'}</span>
                  </button>

                  {canManageTables && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleTableAction(selectedTableForDetail.id, 'regenerate_qr')}
                        className="min-h-[40px] px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Regenerate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTableAction(selectedTableForDetail.id, 'delete')}
                        className="min-h-[40px] px-3 py-2 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </>
                  )}
                </div>
              );
            })()}

            {/* Table Status & QR Status Card */}
            <div className="bg-white rounded-2xl border border-slate-100 divide-y divide-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.02)]">
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <span className="text-sm font-bold text-[#202124]">
                  {lang === 'bn' ? 'টেবিল স্ট্যাটাস' : 'Table Status'}
                </span>
                <button
                  type="button"
                  disabled={!canManageTables}
                  onClick={() => handleTableAction(selectedTableForDetail.id, 'toggle_status')}
                  className={`px-3 py-1 rounded-full text-xs font-extrabold cursor-pointer transition-colors ${
                    selectedTableForDetail.table_status === 'active'
                      ? 'bg-[#DCFCE7] text-[#15803D]'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {selectedTableForDetail.table_status === 'active'
                    ? lang === 'bn'
                      ? 'সক্রিয় (Active)'
                      : 'Active'
                    : lang === 'bn'
                    ? 'নিষ্ক্রিয় (Inactive)'
                    : 'Inactive'}
                </button>
              </div>
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <span className="text-sm font-bold text-[#202124]">
                  {lang === 'bn' ? 'QR স্ট্যাটাস' : 'QR Status'}
                </span>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                    selectedTableForDetail.table_status === 'active'
                      ? 'bg-[#DCFCE7] text-[#15803D]'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {selectedTableForDetail.table_status === 'active'
                    ? lang === 'bn'
                      ? 'সক্রিয় (Active)'
                      : 'Active'
                    : lang === 'bn'
                    ? 'নিষ্ক্রিয়'
                    : 'Inactive'}
                </span>
              </div>
            </div>

            {/* Blue Validity Callout Banner */}
            <div className="bg-[#EFF6FF] border border-blue-100 rounded-2xl p-3.5 flex items-center gap-3">
              <div className="w-7 h-7 rounded-full bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                <Info className="w-4 h-4" />
              </div>
              <p className="text-xs font-bold text-[#1E3A8A]">
                {lang === 'bn'
                  ? 'আপনি টেবিলটি নিষ্ক্রিয় না করা পর্যন্ত এই QR কোড কার্যকর থাকবে।'
                  : 'This QR is valid until you deactivate the table.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ================= SCREEN 2: QR ORDERING MAIN HUB ================= */}
      {subTab === 'tables' && !selectedTableForDetail && (
        <div>
          {/* Top White App Bar matching Mockup Screen 2 */}
          <div className="sticky top-0 z-30 bg-white px-4 h-14 flex items-center justify-between border-b border-slate-100">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => (onBackToHome ? onBackToHome() : setSubTab('subscription'))}
                className="w-10 h-10 -ml-2 rounded-full hover:bg-slate-100 flex items-center justify-center text-[#202124] cursor-pointer"
                aria-label="Back to Dashboard"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h2 className="text-lg font-extrabold text-[#202124] truncate">
                {lang === 'bn' ? 'QR অর্ডারিং' : 'QR Ordering'}
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSubTab('orders')}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer whitespace-nowrap"
              >
                {lang === 'bn' ? `অর্ডার (${qrOrders.length})` : `Orders (${qrOrders.length})`}
              </button>
              <span
                className={`px-3 py-1 rounded-full text-xs font-extrabold whitespace-nowrap ${
                  isSubscriptionActive
                    ? 'bg-[#DCFCE7] text-[#15803D]'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {isSubscriptionActive ? 'Premium' : 'Inactive'}
              </span>
            </div>
          </div>

          <div className="p-4 max-w-2xl mx-auto space-y-4">
            {/* Expiry Reminder / Return / Action Banners */}
            {bundle?.expiryReminderBanner && (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>{bundle.expiryReminderBanner}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSubTab('subscription')}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-[11px] font-extrabold shrink-0 cursor-pointer"
                >
                  Renew
                </button>
              </div>
            )}

            {paymentReturnBanner && (
              <div
                className={`p-3 rounded-2xl border text-xs font-bold flex items-center justify-between ${
                  paymentReturnBanner.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                <span>{paymentReturnBanner.text}</span>
                {onClearPaymentReturnBanner && (
                  <button type="button" onClick={onClearPaymentReturnBanner} className="cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {actionBanner && (
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center justify-between">
                <span>{actionBanner}</span>
                <button type="button" onClick={() => setActionBanner('')} className="cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {errorBanner && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-center justify-between">
                <span>{errorBanner}</span>
                <button type="button" onClick={() => setErrorBanner('')} className="cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Dark Espresso QR Premium Hero Card */}
            <div className="bg-gradient-to-br from-[#3D2214] to-[#23120A] text-white rounded-3xl p-4 shadow-md space-y-3.5">
              <div className="flex items-center gap-3.5">
                <div className="w-24 h-24 rounded-2xl bg-white p-1.5 flex items-center justify-center shrink-0">
                  {heroQrImg ? (
                    <img
                      src={heroQrImg}
                      alt="Sample Table QR"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <QrCode className="w-14 h-14 text-[#202124]" />
                  )}
                </div>

                <div className="min-w-0 space-y-1.5">
                  <p className="text-base font-extrabold text-white">QR Premium</p>
                  <p className="text-lg font-black font-mono tabular-nums text-[#FFB169]">
                    ৳{activePlanSpec.priceBdt} / {activePlanSpec.durationDays}{' '}
                    {lang === 'bn' ? 'দিন' : 'Days'}
                  </p>
                  <div className="flex flex-col gap-1">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold w-fit ${
                        isSubscriptionActive
                          ? 'bg-[#22C55E] text-white'
                          : 'bg-amber-500 text-white'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{isSubscriptionActive ? 'Active' : 'Inactive'}</span>
                    </span>
                    <span className="text-[11px] text-white/80 font-medium">
                      {isSubscriptionActive && subscription?.expires_at
                        ? `Expires: ${new Date(subscription.expires_at).toLocaleDateString(
                            'en-GB',
                            { day: 'numeric', month: 'short', year: 'numeric' }
                          )}`
                        : lang === 'bn'
                        ? '১ মাস ৳২৫০ • ৬ মাস ৳১২০০ • ১ বছর ৳২১০০'
                        : 'Plans: 1m ৳250 • 6m ৳1200 • 1y ৳2100'}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSubTab('subscription')}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Crown className="w-4 h-4" />
                <span>
                  {lang === 'bn' ? 'সাবস্ক্রিপশন ম্যানেজ করুন' : 'Manage Subscription'}
                </span>
              </button>
            </div>

            {/* Your Tables Header + View All */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-[#202124]">
                  {lang === 'bn' ? 'আপনার টেবিলসমূহ' : 'Your Tables'}
                </h3>
                {tables.length > 4 && (
                  <button
                    type="button"
                    onClick={() => setShowAllTables((v) => !v)}
                    className="text-xs font-extrabold text-[#FF6B1A] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>{showAllTables ? 'Show Less' : 'View All'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {tables.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-100 p-8 text-center space-y-2">
                  <QrCode className="w-9 h-9 text-slate-300 mx-auto" />
                  <p className="text-sm font-extrabold text-slate-700">
                    {bundle === null
                      ? lang === 'bn'
                        ? 'টেবিল ও QR ডেটা লোড হচ্ছে...'
                        : 'Loading table QR data...'
                      : lang === 'bn'
                      ? 'এখনও কোনো টেবিল যোগ করা হয়নি'
                      : 'No tables created yet'}
                  </p>
                  <p className="text-xs text-slate-400">
                    {lang === 'bn'
                      ? 'নিচের "+ Add New Table" বাটনে ক্লিক করে টেবিল তৈরি করুন।'
                      : 'Tap "+ Add New Table" below to generate your first table QR.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {displayedTables.map((tbl) => {
                    const linkInfo = openPublicMenuHref(tbl.qr_token);
                    const isMenuOpen = openTableMenuId === tbl.id;
                    return (
                      <div
                        key={tbl.id}
                        className="relative bg-white rounded-2xl border border-slate-100 p-3 shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setOpenTableMenuId(null);
                            setSelectedTableId(tbl.id);
                          }}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="w-13 h-13 rounded-xl bg-[#FDF1E8] border border-orange-100 text-[#D95B12] flex items-center justify-center shrink-0">
                            <Armchair className="w-6 h-6" />
                          </div>
                          <div className="min-w-0 space-y-1">
                            <p className="text-sm font-extrabold text-[#202124] truncate">
                              {tbl.table_number}
                            </p>
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                  tbl.table_status === 'active'
                                    ? 'bg-[#DCFCE7] text-[#15803D]'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {tbl.table_status === 'active' ? 'Active' : 'Inactive'}
                              </span>
                              <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                                {tbl.capacity} seats • {tbl.scan_count || 0} scans
                              </span>
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDownloadQr(tbl)}
                            title="Download QR"
                            className="w-10 h-10 rounded-xl hover:bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
                          >
                            <Download className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setOpenTableMenuId((prev) => (prev === tbl.id ? null : tbl.id))
                            }
                            title="More Options"
                            className="w-10 h-10 rounded-xl hover:bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Table Overflow Popover Menu */}
                        {isMenuOpen && (
                          <div className="absolute right-3 top-14 z-30 w-48 bg-white rounded-2xl border border-slate-200 shadow-xl py-1.5 text-xs font-bold text-[#202124]">
                            {linkInfo.isSameOrigin ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenTableMenuId(null);
                                  navigate(`/qr/${tbl.qr_token}`);
                                }}
                                className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                              >
                                <ExternalLink className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Preview Menu Page</span>
                              </button>
                            ) : (
                              <a
                                href={linkInfo.href}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => setOpenTableMenuId(null)}
                                className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-center gap-2"
                              >
                                <ExternalLink className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Open Menu Page</span>
                              </a>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                handlePrintTableQr(tbl);
                                setOpenTableMenuId(null);
                              }}
                              className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5 text-slate-600" />
                              <span>Print QR Card</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(linkInfo.href);
                                setCopiedToken(tbl.qr_token);
                                setActionBanner('QR link copied to clipboard!');
                                setOpenTableMenuId(null);
                                setTimeout(() => setCopiedToken(null), 1500);
                              }}
                              className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5 text-slate-600" />
                              <span>Copy QR Link</span>
                            </button>

                            {canManageTables && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(tbl)}
                                  className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                                >
                                  <Edit2 className="w-3.5 h-3.5 text-slate-600" />
                                  <span>Edit Table</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleTableAction(tbl.id, 'regenerate_qr')}
                                  className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                                >
                                  <RefreshCw className="w-3.5 h-3.5 text-slate-600" />
                                  <span>Regenerate QR</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleTableAction(tbl.id, 'toggle_status')}
                                  className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>
                                    {tbl.table_status === 'active' ? 'Deactivate' : 'Activate'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleTableAction(tbl.id, 'delete')}
                                  className="w-full px-3.5 py-2.5 text-left hover:bg-rose-50 text-rose-600 flex items-center gap-2 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete Table</span>
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Full-width Orange + Add New Table CTA */}
              {canManageTables && (
                <button
                  type="button"
                  onClick={handleOpenAddModal}
                  className="w-full min-h-[48px] py-3.5 px-4 rounded-2xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-xs cursor-pointer transition-colors"
                >
                  <Plus className="w-5 h-5" />
                  <span>{lang === 'bn' ? 'নতুন টেবিল যোগ করুন' : 'Add New Table'}</span>
                </button>
              )}
            </div>

            {/* QR Ordering Features Card with PenguFood Illustration */}
            <div className="bg-white rounded-2xl border border-slate-100 p-4 shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex items-center justify-between gap-3">
              <div className="space-y-2.5 min-w-0">
                <h4 className="text-sm font-extrabold text-[#202124]">
                  {lang === 'bn' ? 'QR অর্ডারিং সুবিধাসমূহ' : 'QR Ordering Features'}
                </h4>
                <ul className="space-y-2">
                  {[
                    lang === 'bn' ? 'ডাইন-ইন অর্ডারিং' : 'Dine-in Ordering',
                    lang === 'bn' ? 'টেকঅ্যাওয়ে অর্ডারিং' : 'Takeaway Ordering',
                    lang === 'bn' ? '০% অর্ডার কমিশন' : 'Zero Commission',
                  ].map((feat) => (
                    <li
                      key={feat}
                      className="flex items-center gap-2 text-xs font-semibold text-slate-700"
                    >
                      <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <img
                src={penguQrScan}
                alt="PenguFood QR Ordering Illustration"
                referrerPolicy="no-referrer"
                className="w-28 h-24 object-contain shrink-0 rounded-xl"
              />
            </div>
          </div>
        </div>
      )}

      {/* ================= SUBTAB 2: QR ORDERS LIST (Dine-in / Takeaway) ================= */}
      {subTab === 'orders' && (
        <div>
          <div className="sticky top-0 z-30 bg-white px-4 h-14 flex items-center justify-between border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setSubTab('tables')}
                className="w-10 h-10 -ml-2 rounded-full hover:bg-slate-100 flex items-center justify-center text-[#202124] cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h2 className="text-lg font-extrabold text-[#202124]">
                {lang === 'bn' ? 'QR অর্ডারসমূহ' : 'QR Orders'}
              </h2>
            </div>
            <span className="text-xs font-extrabold text-[#15803D]">
              {lang === 'bn' ? '০% কমিশন' : '0% Commission'}
            </span>
          </div>

          <div className="p-4 max-w-3xl mx-auto space-y-4">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              {[
                { id: 'all', labelBn: 'সব QR অর্ডার', labelEn: 'All QR Orders' },
                { id: 'dine_in', labelBn: 'ডাইন-ইন', labelEn: 'Dine-in' },
                { id: 'takeaway', labelBn: 'টেকঅ্যাওয়ে', labelEn: 'Takeaway' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setQrOrderFilter(f.id as 'all' | 'dine_in' | 'takeaway')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0 ${
                    qrOrderFilter === f.id
                      ? 'bg-[#FF6B1A] text-white'
                      : 'bg-white border border-slate-200 text-slate-700'
                  }`}
                >
                  {lang === 'bn' ? f.labelBn : f.labelEn}
                </button>
              ))}
            </div>

            {filteredQrOrders.length === 0 ? (
              <div className="bg-white p-10 rounded-2xl border border-slate-100 text-center space-y-2">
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
                {filteredQrOrders.map((ord) => {
                  const safeItems = Array.isArray(ord.items) ? ord.items : [];
                  return (
                    <div
                      key={ord.id}
                      className="bg-white p-4 rounded-2xl border border-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-black text-[#202124]">
                            #{ord.order_code}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                              ord.order_type === 'dine_in'
                                ? 'bg-[#FFF0E6] text-[#D95B12]'
                                : 'bg-[#F3E8FF] text-[#7E22CE]'
                            }`}
                          >
                            {ord.order_type === 'dine_in'
                              ? `DINE-IN • ${ord.table_number || 'Table'}`
                              : 'TAKEAWAY'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                              ord.payment_status === 'paid'
                                ? 'bg-[#DCFCE7] text-[#15803D]'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {ord.payment_method === 'cash_at_counter'
                              ? `Cash • ${(ord.payment_status || 'unpaid').toUpperCase()}`
                              : `Online • ${(ord.payment_status || 'paid').toUpperCase()}`}
                          </span>
                        </div>

                        <div className="text-xs font-bold text-slate-700">
                          {ord.customer_name}{' '}
                          {ord.customer_phone ? `• ${ord.customer_phone}` : ''}
                        </div>

                        <div className="text-xs text-slate-600">
                          {safeItems
                            .map(
                              (it) =>
                                `${lang === 'bn' ? it.food_name_bn : it.food_name} × ${
                                  it.quantity
                                } (${formatPrice(it.total_price)})`
                            )
                            .join(' • ')}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <span className="font-mono tabular-nums text-base font-black text-[#FF6B1A] mr-1">
                          {formatPrice(ord.total_amount)}
                        </span>

                        {ord.payment_method === 'cash_at_counter' &&
                          ord.payment_status !== 'paid' &&
                          activeStaffRole !== 'kitchen_staff' && (
                            <button
                              type="button"
                              onClick={() => handleConfirmCashPayment(ord.id)}
                              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Banknote className="w-3.5 h-3.5" />
                              <span>Confirm Cash</span>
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
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= SCREEN 7: QR PREMIUM SUBSCRIPTION ================= */}
      {subTab === 'subscription' && (
        <div>
          {/* Clean White Header matching Mockup Screen 7 */}
          <div className="sticky top-0 z-30 bg-white px-4 h-14 flex items-center justify-between border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setSubTab('tables')}
                className="w-10 h-10 -ml-2 rounded-full hover:bg-slate-100 flex items-center justify-center text-[#202124] cursor-pointer"
                aria-label="Back to QR Ordering"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h2 className="text-lg font-extrabold text-[#202124]">
                {lang === 'bn' ? 'QR প্রিমিয়াম সাবস্ক্রিপশন' : 'QR Premium Subscription'}
              </h2>
            </div>
          </div>

          <div className="p-4 max-w-xl mx-auto space-y-5">
            {actionBanner && (
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center justify-between">
                <span>{actionBanner}</span>
                <button type="button" onClick={() => setActionBanner('')} className="cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {errorBanner && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-center justify-between">
                <span>{errorBanner}</span>
                <button type="button" onClick={() => setErrorBanner('')} className="cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Warm Peach Hero Subscription Card matching Mockup Screen 7 */}
            <div className="bg-gradient-to-br from-[#FDE7D0] via-[#FCE1C3] to-[#F7CA99] rounded-3xl p-5 border border-orange-200/80 shadow-sm space-y-4">
              <div className="text-center space-y-1">
                <Crown className="w-8 h-8 text-[#F59E0B] fill-[#FBBF24] mx-auto" />
                <h3 className="text-xl font-black text-[#202124]">QR Premium</h3>
                <p className="text-xs font-bold text-[#4B3626]">
                  {lang === 'bn'
                    ? 'ডাইন-ইন ও টেকঅ্যাওয়ে QR অর্ডারিং'
                    : 'Dine-in & Takeaway QR Ordering'}
                </p>
              </div>

              {/* Table Tier Selector */}
              <div className="space-y-2">
                <span className="block text-xs font-black text-[#202124]">
                  {lang === 'bn' ? 'টেবিল লিমিট নির্বাচন করুন:' : 'Select Table Limit:'}
                </span>
                <div className="bg-white/80 p-1 rounded-2xl grid grid-cols-3 gap-1 border border-orange-200/60">
                  {[
                    { id: '5t' as const, labelBn: '৫ টেবিল', labelEn: '5 Tables', price: '৳250+' },
                    { id: '10t' as const, labelBn: '১০ টেবিল', labelEn: '10 Tables', price: '৳350+' },
                    { id: 'unlimited' as const, labelBn: 'আনলিমিটেড', labelEn: 'Unlimited', price: '৳500+' },
                  ].map((tier) => {
                    const active = selectedTableTier === tier.id;
                    return (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => setSelectedTableTier(tier.id)}
                        className={`py-2 px-1.5 rounded-xl text-center transition-all cursor-pointer ${
                          active
                            ? 'bg-[#202124] text-white shadow-xs'
                            : 'text-[#4B3626] hover:bg-white/60'
                        }`}
                      >
                        <span className="block text-[11px] font-extrabold whitespace-nowrap">
                          {lang === 'bn' ? tier.labelBn : tier.labelEn}
                        </span>
                        <span className={`block font-mono tabular-nums text-[11px] font-bold ${active ? 'text-[#FFB169]' : 'text-[#D95B12]'}`}>
                          {tier.price}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Duration Selector */}
              <div className="space-y-2">
                <span className="block text-xs font-black text-[#202124]">
                  {lang === 'bn' ? 'সময়কাল নির্বাচন করুন:' : 'Select Duration:'}
                </span>
                <div className="bg-white/80 p-1 rounded-2xl grid grid-cols-3 gap-1 border border-orange-200/60">
                  {[
                    { id: '1m' as const, labelBn: '১ মাস', labelEn: '1 Month' },
                    { id: '6m' as const, labelBn: '৬ মাস', labelEn: '6 Months' },
                    { id: '1y' as const, labelBn: '১ বছর', labelEn: '1 Year' },
                  ].map((dur) => {
                    const active = selectedDuration === dur.id;
                    return (
                      <button
                        key={dur.id}
                        type="button"
                        onClick={() => setSelectedDuration(dur.id)}
                        className={`py-2 px-1.5 rounded-xl text-center transition-all cursor-pointer ${
                          active
                            ? 'bg-[#FF6B1A] text-white shadow-xs'
                            : 'text-[#4B3626] hover:bg-white/60'
                        }`}
                      >
                        <span className="block text-xs font-black whitespace-nowrap">
                          {lang === 'bn' ? dur.labelBn : dur.labelEn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Price + 4 Features + Pengu Mascot Split */}
              <div className="flex items-center justify-between gap-2">
                <div className="space-y-3 flex-1 min-w-0">
                  <div>
                    <div className="flex items-baseline gap-1.5 flex-wrap">
                      <span className="font-mono tabular-nums text-3xl font-black text-[#D95B12]">
                        ৳{selectedPlanSpec.priceBdt}
                      </span>
                      <span className="text-xs font-extrabold text-[#202124]">
                        / {selectedPlanSpec.durationDays} {lang === 'bn' ? 'দিন' : 'Days'}
                      </span>
                    </div>

                  </div>

                  <ul className="space-y-2">
                    {(lang === 'bn' ? SCREEN_7_FEATURES_BN : SCREEN_7_FEATURES_EN).map((feat) => (
                      <li
                        key={feat}
                        className="flex items-center gap-2 text-xs font-bold text-[#202124]"
                      >
                        <span className="w-4 h-4 rounded-full bg-[#22C55E] text-white flex items-center justify-center shrink-0">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </span>
                        <span className="leading-snug">{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <img
                  src={penguQrPhone}
                  alt="PenguFood QR Premium Mascot"
                  referrerPolicy="no-referrer"
                  className="w-28 sm:w-32 h-36 object-contain shrink-0 rounded-2xl mix-blend-multiply"
                />
              </div>

              {/* Buy Now / Renew Subscription Primary ZiniPay Button */}
              <button
                type="button"
                disabled={initiatingPlanId !== null || !canManageSubscription}
                onClick={() => handleBuyPlanZiniPay(selectedPlanSpec.id)}
                className="w-full min-h-[48px] py-3.5 px-5 rounded-2xl bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-60 text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
              >
                {initiatingPlanId === selectedPlanSpec.id ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{lang === 'bn' ? 'ZiniPay লোড হচ্ছে...' : 'Opening ZiniPay...'}</span>
                  </>
                ) : isSubscriptionActive ? (
                  <span>
                    {lang === 'bn'
                      ? `সাবস্ক্রিপশন রিনিউ করুন (৳${selectedPlanSpec.priceBdt})`
                      : `Renew Subscription — ৳${selectedPlanSpec.priceBdt}`}
                  </span>
                ) : (
                  <span>
                    {lang === 'bn'
                      ? `এখনই কিনুন — Buy Now (৳${selectedPlanSpec.priceBdt})`
                      : `Buy Now — ৳${selectedPlanSpec.priceBdt}`}
                  </span>
                )}
              </button>

              {!canManageSubscription && (
                <p className="text-[11px] text-center font-bold text-[#7C2D12]">
                  {lang === 'bn'
                    ? 'শুধুমাত্র রেস্তোরাঁ মালিক (Owner) সাবস্ক্রিপশন কিনতে পারবেন।'
                    : 'Only Restaurant Owner can purchase or renew subscriptions.'}
                </p>
              )}
            </div>

            {/* Pending ZiniPay Checkout Card (Auto-activates when payment succeeds) */}
            {pendingCheckout && (
              <div className="bg-white p-4 rounded-2xl border-2 border-[#FF6B1A] space-y-3 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <CreditCard className="w-4 h-4 text-[#FF6B1A]" />
                      <h4 className="text-sm font-black text-[#202124]">
                        {lang === 'bn'
                          ? `ZiniPay পেমেন্ট অপেক্ষমান — ৳${pendingCheckout.amount}`
                          : `ZiniPay Checkout Ready — ৳${pendingCheckout.amount}`}
                      </h4>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {lang === 'bn'
                        ? 'ZiniPay পেজে পেমেন্ট সম্পন্ন করলে QR Premium অটো সক্রিয় হয়ে যাবে।'
                        : 'Complete payment on ZiniPay to auto-activate QR Premium immediately.'}
                    </p>
                    <p className="font-mono text-[11px] text-slate-400 mt-0.5">
                      Invoice: {pendingCheckout.invoiceId}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={pendingCheckout.paymentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <span>
                      {lang === 'bn' ? 'ZiniPay পেজে যান' : 'Open ZiniPay Page'}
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
                    className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-[#202124] hover:bg-slate-800 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    {verifyingInvoice ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-3.5 h-3.5" />
                    )}
                    <span>{lang === 'bn' ? 'যাচাই করুন' : 'Verify & Activate'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Payment History matching Mockup Screen 7 */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-[#202124]">
                  {lang === 'bn' ? 'পেমেন্ট হিস্ট্রি' : 'Payment History'}
                </h3>
                {subPayments.length > 4 && (
                  <button
                    type="button"
                    onClick={() => setShowAllPayments((v) => !v)}
                    className="text-xs font-extrabold text-[#FF6B1A] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>{showAllPayments ? 'Show Less' : 'View All'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {subPayments.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-100 p-6 text-center text-xs font-semibold text-slate-400">
                  {lang === 'bn'
                    ? 'এখনও কোনো সাবস্ক্রিপশন পেমেন্ট রেকর্ড নেই'
                    : 'No subscription payments yet'}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {displayedPayments.map((pay) => {
                    const isApproved = pay.status === 'approved';
                    const isRejected = pay.status === 'rejected';
                    return (
                      <div
                        key={pay.id}
                        className="bg-white rounded-2xl border border-slate-100 p-3.5 shadow-[0_2px_10px_rgba(0,0,0,0.02)] flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                              isApproved
                                ? 'bg-[#22C55E] text-white'
                                : isRejected
                                ? 'bg-rose-500 text-white'
                                : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {isApproved ? (
                              <Check className="w-5 h-5 stroke-[2.8]" />
                            ) : isRejected ? (
                              <X className="w-5 h-5" />
                            ) : (
                              <Clock className="w-5 h-5" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-black font-mono tabular-nums text-[#202124]">
                              ৳{pay.amount}
                            </p>
                            <p className="text-xs font-semibold text-slate-500 truncate">
                              {new Date(pay.payment_datetime || pay.created_at).toLocaleDateString(
                                'en-GB',
                                { day: 'numeric', month: 'short', year: 'numeric' }
                              )}{' '}
                              • {pay.payment_method === 'zinipay' ? 'ZiniPay' : 'bKash'}
                            </p>
                            {pay.rejection_reason && (
                              <p className="text-[11px] font-bold text-rose-600 mt-0.5">
                                {pay.rejection_reason}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 ${
                              isApproved
                                ? 'bg-[#DCFCE7] text-[#15803D]'
                                : isRejected
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {isApproved && <CheckCircle2 className="w-3 h-3" />}
                            <span>
                              {isApproved ? 'Approved' : isRejected ? 'Rejected' : 'Pending'}
                            </span>
                          </span>

                          {pay.status === 'pending' && pay.invoice_id && (
                            <button
                              type="button"
                              onClick={() => verifyPendingZiniPay(pay.invoice_id!, pay.id, false)}
                              className="px-2.5 py-1 rounded-lg bg-[#202124] text-white text-[11px] font-bold cursor-pointer"
                            >
                              Verify
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= ADD / EDIT TABLE MODAL ================= */}
      {showTableModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-[#202124]">
                {editingTable
                  ? lang === 'bn'
                    ? 'টেবিল সম্পাদনা করুন'
                    : 'Edit Table'
                  : lang === 'bn'
                  ? 'নতুন টেবিল যোগ করুন'
                  : 'Add New Table'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowTableModal(false);
                  setEditingTable(null);
                }}
                className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddOrUpdateTable} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {lang === 'bn' ? 'টেবিলের নাম' : 'Table Label *'}
                </label>
                <input
                  type="text"
                  required
                  value={newTableName}
                  onChange={(e) => setNewTableName(e.target.value)}
                  placeholder="Table 01"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-bold text-[#202124] focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {lang === 'bn' ? 'আসন সংখ্যা' : 'Seating Capacity'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={newTableCapacity}
                  onChange={(e) => setNewTableCapacity(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-mono tabular-nums font-bold text-[#202124] focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowTableModal(false);
                    setEditingTable(null);
                  }}
                  className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-extrabold cursor-pointer"
                >
                  {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={savingTable}
                  className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {savingTable ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <QrCode className="w-4 h-4" />
                  )}
                  <span>
                    {editingTable
                      ? lang === 'bn'
                        ? 'আপডেট করুন'
                        : 'Save Changes'
                      : lang === 'bn'
                      ? 'QR তৈরি করুন'
                      : 'Create & Generate QR'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
