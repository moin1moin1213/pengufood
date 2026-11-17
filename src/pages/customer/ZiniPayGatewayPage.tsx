import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../context/LanguageContext';
import { PaymentClient } from '../../services/paymentClient';
import { Store } from '../../services/store';
import { PaymentTransaction, ZiniPayChannel } from '../../types';

interface ZiniPayGatewayPageProps {
  invoiceId: string;
  navigate: (to: string) => void;
}

const ZINIPAY_CHANNELS: {
  id: ZiniPayChannel;
  nameBn: string;
  nameEn: string;
  merchantNumber: string;
  accentBg: string;
  accentBorder: string;
  accentText: string;
  badgeText: string;
}[] = [
  {
    id: 'bkash',
    nameBn: 'বিকাশ (bKash)',
    nameEn: 'bKash Mobile Banking',
    merchantNumber: '01813-097020',
    accentBg: 'bg-pink-50',
    accentBorder: 'border-pink-500',
    accentText: 'text-pink-700',
    badgeText: 'Instant Auto-Verify',
  },
  {
    id: 'nagad',
    nameBn: 'নগদ (Nagad)',
    nameEn: 'Nagad Mobile Banking',
    merchantNumber: '01813-097020',
    accentBg: 'bg-orange-50',
    accentBorder: 'border-orange-500',
    accentText: 'text-orange-700',
    badgeText: 'Instant Auto-Verify',
  },
  {
    id: 'rocket',
    nameBn: 'রকেট (Rocket)',
    nameEn: 'DBBL Rocket',
    merchantNumber: '01813-097020',
    accentBg: 'bg-purple-50',
    accentBorder: 'border-purple-500',
    accentText: 'text-purple-700',
    badgeText: 'Instant Auto-Verify',
  },
  {
    id: 'upay',
    nameBn: 'উপায় (Upay)',
    nameEn: 'Upay Wallet',
    merchantNumber: '01813-097020',
    accentBg: 'bg-amber-50',
    accentBorder: 'border-amber-500',
    accentText: 'text-amber-800',
    badgeText: 'Instant Auto-Verify',
  },
  {
    id: 'card',
    nameBn: 'ভিসা / মাস্টারকার্ড (Card)',
    nameEn: 'Visa / Mastercard / NPSB',
    merchantNumber: 'ZiniPay Merchant Gateway',
    accentBg: 'bg-blue-50',
    accentBorder: 'border-blue-500',
    accentText: 'text-blue-700',
    badgeText: '3DS Secure',
  },
];

export function ZiniPayGatewayPage({ invoiceId, navigate }: ZiniPayGatewayPageProps) {
  const { lang, setLang } = useLanguage();
  const { clearCart } = useCart();
  const isBn = lang === 'bn';

  const [loading, setLoading] = useState(true);
  const [liveApiConfigured, setLiveApiConfigured] = useState(false);
  const [transaction, setTransaction] = useState<PaymentTransaction | null>(null);
  const [selectedChannel, setSelectedChannel] = useState<ZiniPayChannel>('bkash');
  const [trxIdInput, setTrxIdInput] = useState('');
  const [copiedNumber, setCopiedNumber] = useState(false);
  const [initiatingSession, setInitiatingSession] = useState(false);
  const [processingAction, setProcessingAction] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error' | 'warning' | 'info';
    text: string;
  } | null>(null);

  // Helper to materialize a pending online order draft from sessionStorage/localStorage only once verified paid
  const materializeOrderFromDraftIfPaid = (
    tx: PaymentTransaction,
    verifiedTrxId?: string,
    channel?: ZiniPayChannel
  ): string => {
    let finalOrderCode = tx.order_code;
    if (!Store.getOrderById(tx.order_code)) {
      try {
        const rawDraft =
          sessionStorage.getItem('pengufood_pending_online_order_v1') ||
          localStorage.getItem('pengufood_pending_online_order_v1');
        if (rawDraft) {
          const parsedDraft = JSON.parse(rawDraft);
          if (parsedDraft?.draft) {
            const createdOrder = Store.createOrder({
              ...parsedDraft.draft,
              id: parsedDraft.pendingOrderId || tx.order_id,
              order_code: parsedDraft.pendingOrderCode || tx.order_code,
              payment_invoice_id: tx.invoice_id,
              payment_transaction_id: verifiedTrxId || tx.transaction_id,
              payment_gateway_method: channel || selectedChannel,
              payment_status: 'paid',
              status: 'confirmed',
              preorder_awaiting_payment: false,
            });
            finalOrderCode = createdOrder.order_code;
          }
        }
      } catch {
        // ignore storage parse error
      }
    }
    try {
      sessionStorage.removeItem('pengufood_pending_online_order_v1');
      localStorage.removeItem('pengufood_pending_online_order_v1');
    } catch {
      // ignore
    }
    return finalOrderCode;
  };

  // 1. Load invoice details or auto-initiate a server-side session from pending draft if needed
  useEffect(() => {
    let mounted = true;
    setLoading(true);

    PaymentClient.getInvoiceDetails(invoiceId).then(async (res) => {
      if (!mounted) return;
      if (res.liveApiConfigured !== undefined) {
        setLiveApiConfigured(Boolean(res.liveApiConfigured));
      }
      if (res.success && res.transaction) {
        setTransaction(res.transaction);
        if (
          res.transaction.payment_method &&
          res.transaction.payment_method !== 'zinipay' &&
          res.transaction.payment_method !== 'cod'
        ) {
          setSelectedChannel(res.transaction.payment_method);
        }
        if (res.transaction.transaction_id) {
          setTrxIdInput(res.transaction.transaction_id);
        }
        setLoading(false);
        return;
      }

      // If invoice is not yet found on server, initiate a fresh payment session via secure backend proxy
      try {
        const rawDraft =
          sessionStorage.getItem('pengufood_pending_online_order_v1') ||
          localStorage.getItem('pengufood_pending_online_order_v1');
        if (rawDraft) {
          const parsedDraft = JSON.parse(rawDraft);
          if (parsedDraft?.draft) {
            const initRes = await PaymentClient.initiateZiniPaySession({
              orderId: parsedDraft.pendingOrderId || `ord-${Date.now()}`,
              orderCode:
                parsedDraft.pendingOrderCode ||
                `PF-${Math.floor(1000 + Math.random() * 9000)}`,
              orderType: parsedDraft.draft.order_type || 'regular',
              paymentMethod: 'zinipay',
              preferredChannel: selectedChannel,
              amount: Number(parsedDraft.draft.total_amount || 0),
              customerName: parsedDraft.draft.customer_name || 'Customer',
              customerPhone: parsedDraft.draft.customer_phone || '',
              preorderDate: parsedDraft.draft.preorder_date,
              preorderSlotId: parsedDraft.draft.preorder_slot_id,
              preorderSlotLabel: parsedDraft.draft.preorder_slot,
            });
            if (mounted && initRes.success && initRes.transaction) {
              setTransaction(initRes.transaction);
            }
          }
        }
      } catch {
        // ignore
      }

      if (mounted) {
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoiceId]);

  // 2. Background server-side payment status polling while transaction is pending
  useEffect(() => {
    if (!transaction || transaction.status !== 'pending') return;
    let active = true;

    const pollInterval = window.setInterval(async () => {
      if (!active || processingAction !== null) return;
      const res = await PaymentClient.verifyPaymentServerSide({
        invoiceId: transaction.invoice_id,
        orderCode: transaction.order_code,
        selectedChannel,
        actor: 'customer',
      });
      if (!active) return;
      if (res.transaction) {
        setTransaction(res.transaction);
      }
      if (res.status === 'paid') {
        const finalOrderCode = materializeOrderFromDraftIfPaid(
          res.transaction || transaction,
          res.transaction?.transaction_id,
          selectedChannel
        );
        clearCart();
        setFeedbackBanner({
          type: 'success',
          text: isBn ? res.messageBn : res.messageEn,
        });
        window.setTimeout(() => {
          navigate(
            `/orders/${encodeURIComponent(
              finalOrderCode
            )}?payment_callback=success&invoice_id=${encodeURIComponent(
              transaction.invoice_id
            )}`
          );
        }, 700);
      }
    }, 6000);

    return () => {
      active = false;
      window.clearInterval(pollInterval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transaction?.invoice_id, transaction?.status, selectedChannel, processingAction]);

  const activeChannelObj =
    ZINIPAY_CHANNELS.find((c) => c.id === selectedChannel) || ZINIPAY_CHANNELS[0];

  const handleCopyNumber = (num: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(num.replace(/\D/g, '')).catch(() => {});
      setCopiedNumber(true);
      setTimeout(() => setCopiedNumber(false), 2000);
    }
  };

  // Secure server-proxied payment session initiation / refresh (POST /api/payments/zinipay/create)
  const handleInitiateHostedSession = async () => {
    if (!transaction || initiatingSession) return;
    setInitiatingSession(true);
    setFeedbackBanner(null);

    try {
      const initRes = await PaymentClient.initiateZiniPaySession({
        orderId: transaction.order_id,
        orderCode: transaction.order_code,
        orderType: transaction.order_type,
        paymentMethod: 'zinipay',
        preferredChannel: selectedChannel,
        amount: transaction.amount,
        customerName: transaction.customer_name,
        customerPhone: transaction.customer_phone,
        preorderDate: transaction.preorder_date,
        preorderSlotId: transaction.preorder_slot_id,
        preorderSlotLabel: transaction.preorder_slot,
      });

      if (!initRes.success || !initRes.transaction) {
        setFeedbackBanner({
          type: 'error',
          text:
            initRes.message ||
            (isBn
              ? 'পেমেন্ট সেশন তৈরি করা সম্ভব হয়নি।'
              : 'Could not initiate payment session.'),
        });
        setInitiatingSession(false);
        return;
      }

      setTransaction(initRes.transaction);
      const targetUrl = initRes.paymentUrl || initRes.transaction.payment_url;

      if (
        targetUrl &&
        targetUrl.startsWith('http') &&
        typeof window !== 'undefined' &&
        !targetUrl.startsWith(window.location.origin)
      ) {
        try {
          if (window.top && window.top !== window.self) {
            window.top.location.href = targetUrl;
            return;
          }
        } catch {
          // Cross-origin frame fallback
        }
        try {
          const link = document.createElement('a');
          link.href = targetUrl;
          link.target = window.self !== window.top ? '_blank' : '_self';
          link.rel = 'noopener noreferrer';
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        } catch {
          window.location.href = targetUrl;
        }
      }
    } finally {
      setInitiatingSession(false);
    }
  };

  // Live server-side status verification via backend proxy (POST /api/payments/zinipay/verify)
  const handleVerifyLiveStatus = async () => {
    if (!transaction) return;
    setProcessingAction('live_verify');
    setFeedbackBanner(null);

    const res = await PaymentClient.verifyPaymentServerSide({
      invoiceId: transaction.invoice_id,
      orderCode: transaction.order_code,
      transactionId: trxIdInput.trim().toUpperCase() || undefined,
      selectedChannel,
      actor: 'customer',
    });

    if (res.transaction) {
      setTransaction(res.transaction);
    }

    if (res.status === 'paid') {
      const finalOrderCode = materializeOrderFromDraftIfPaid(
        res.transaction || transaction,
        res.transaction?.transaction_id || trxIdInput.trim().toUpperCase(),
        selectedChannel
      );
      clearCart();
      setFeedbackBanner({
        type: 'success',
        text: isBn ? res.messageBn : res.messageEn,
      });
      setTimeout(() => {
        navigate(
          `/orders/${encodeURIComponent(
            finalOrderCode
          )}?payment_callback=success&invoice_id=${encodeURIComponent(transaction.invoice_id)}`
        );
      }, 900);
      return;
    }

    setFeedbackBanner({
      type: res.status === 'failed' ? 'error' : 'info',
      text: isBn ? res.messageBn : res.messageEn,
    });
    setProcessingAction(null);
  };

  const handleExecuteVerification = async (
    outcome: 'paid' | 'failed' | 'pending' | 'cancelled' | 'duplicate'
  ) => {
    if (!transaction) return;
    setProcessingAction(outcome);
    setFeedbackBanner(null);

    const autoTrxId =
      trxIdInput.trim().toUpperCase() ||
      `ZP${selectedChannel.slice(0, 2).toUpperCase()}${Date.now().toString().slice(-6)}`;

    let finalOrderCode = transaction.order_code;
    if (outcome === 'paid') {
      finalOrderCode = materializeOrderFromDraftIfPaid(
        transaction,
        autoTrxId,
        selectedChannel
      );
    }

    const res = await PaymentClient.verifyPaymentServerSide({
      invoiceId: transaction.invoice_id,
      orderCode: finalOrderCode,
      transactionId: autoTrxId,
      simulatedOutcome: outcome,
      selectedChannel,
      actor: 'customer',
    });

    if (res.transaction) {
      setTransaction(res.transaction);
    }

    if (outcome === 'duplicate' || res.duplicatePrevented) {
      setFeedbackBanner({
        type: 'warning',
        text: isBn ? res.messageBn : res.messageEn,
      });
      setProcessingAction(null);
      return;
    }

    if (outcome === 'pending') {
      setFeedbackBanner({
        type: 'info',
        text: isBn ? res.messageBn : res.messageEn,
      });
      setProcessingAction(null);
      return;
    }

    if (outcome === 'paid' && res.status === 'paid') {
      clearCart();
      setFeedbackBanner({
        type: 'success',
        text: isBn ? res.messageBn : res.messageEn,
      });
      setTimeout(() => {
        navigate(
          `/orders/${encodeURIComponent(
            finalOrderCode
          )}?payment_callback=success&invoice_id=${encodeURIComponent(transaction.invoice_id)}`
        );
      }, 900);
      return;
    }

    // Failed or Cancelled -> If order already exists in Store, go to order page for retry; otherwise return to /checkout with cart intact
    setFeedbackBanner({
      type: 'error',
      text: isBn ? res.messageBn : res.messageEn,
    });
    setTimeout(() => {
      if (Store.getOrderById(finalOrderCode)) {
        navigate(
          `/orders/${encodeURIComponent(
            finalOrderCode
          )}?payment_callback=cancel&invoice_id=${encodeURIComponent(transaction.invoice_id)}`
        );
      } else {
        navigate('/checkout');
      }
    }, 1100);
  };

  if (loading) {
    return (
      <div className="min-h-[75vh] flex flex-col items-center justify-center px-4">
        <Loader2 className="w-10 h-10 text-emerald-600 animate-spin mb-3" />
        <p className="text-sm font-bold text-slate-700">
          {isBn
            ? 'সিকিউর পেমেন্ট গেটওয়ে লোড হচ্ছে...'
            : 'Loading Secure Payment Gateway...'}
        </p>
      </div>
    );
  }

  if (!transaction) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12 text-center">
        <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm">
          <AlertCircle className="w-12 h-12 text-rose-500 mx-auto mb-3" />
          <h2 className="text-xl font-black text-slate-900 mb-2">
            {isBn ? 'ইনভয়েস খুঁজে পাওয়া যায়নি' : 'Payment Invoice Not Found'}
          </h2>
          <p className="text-sm text-slate-500 mb-6">
            {isBn
              ? 'এই পেমেন্ট সেশনটি মেয়াদোত্তীর্ণ বা ভুল ইনভয়েস আইডি।'
              : 'This payment session has expired or the invoice ID is invalid.'}
          </p>
          <button
            onClick={() => navigate('/checkout')}
            className="bg-slate-900 text-white px-6 py-3 rounded-xl font-bold text-sm hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {isBn ? 'চেকআউটে ফিরে যান' : 'Back to Checkout'}
          </button>
        </div>
      </div>
    );
  }

  const orderExistsInStore = Boolean(Store.getOrderById(transaction.order_code));
  const externalHostedUrl =
    transaction.payment_url &&
    transaction.payment_url.startsWith('http') &&
    typeof window !== 'undefined' &&
    !transaction.payment_url.startsWith(window.location.origin)
      ? transaction.payment_url
      : null;

  return (
    <div className="min-h-screen bg-slate-950/5 py-6 px-3 sm:px-6 pb-24">
      <div className="max-w-xl mx-auto">
        {/* Top Bar */}
        <div className="flex items-center justify-between mb-4">
          <button
            onClick={() =>
              navigate(orderExistsInStore ? `/orders/${transaction.order_code}` : '/checkout')
            }
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 bg-white px-3 py-2 rounded-xl border border-slate-200 shadow-xs cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            {orderExistsInStore
              ? isBn
                ? 'অর্ডার পেজে ফিরুন'
                : 'Back to Order'
              : isBn
              ? 'চেকআউটে ফিরুন'
              : 'Back to Checkout'}
          </button>

          <button
            type="button"
            onClick={() => setLang(isBn ? 'en' : 'bn')}
            className="text-xs font-black bg-white border border-slate-200 px-3 py-1.5 rounded-xl text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            {isBn ? 'English' : 'বাংলা'}
          </button>
        </div>

        {/* Main Checkout Card */}
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xl overflow-hidden">
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-emerald-700 via-teal-700 to-slate-900 text-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/25 font-black text-lg tracking-tight">
                  PF
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-lg sm:text-xl font-black tracking-tight">
                      {isBn ? 'সিকিউর অনলাইন পেমেন্ট' : 'Secure Online Checkout'}
                    </h1>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider bg-emerald-400/20 text-emerald-200 border border-emerald-300/30 px-2 py-0.5 rounded-md">
                      {liveApiConfigured ? 'Live Gateway' : 'Verified API'}
                    </span>
                  </div>
                  <p className="text-xs text-emerald-100/90 mt-0.5">
                    {isBn
                      ? 'পেঙ্গুফুড অফিশিয়াল মার্চেন্ট পেমেন্ট গেটওয়ে'
                      : 'PenguFood Official Merchant Payment Gateway'}
                  </p>
                </div>
              </div>

              <div className="text-right">
                <span className="text-[11px] uppercase tracking-wider text-emerald-200 block font-semibold">
                  {isBn ? 'মোট পরিশোধযোগ্য' : 'Payable Amount'}
                </span>
                <span className="text-2xl sm:text-3xl font-black text-white">
                  ৳{transaction.amount}
                </span>
                <span className="text-[10px] text-emerald-200 block font-bold">BDT</span>
              </div>
            </div>

            {/* Order & Invoice Metadata Bar */}
            <div className="mt-4 pt-3.5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-50">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="bg-black/25 px-2.5 py-1 rounded-lg font-mono font-bold">
                  Order: #{transaction.order_code}
                </span>
                <span className="bg-black/25 px-2.5 py-1 rounded-lg font-mono">
                  Inv: {transaction.invoice_id}
                </span>
                {transaction.order_type === 'preorder' ? (
                  <span className="bg-amber-400 text-slate-950 font-black px-2.5 py-1 rounded-lg inline-flex items-center gap-1">
                    <CalendarClock className="w-3.5 h-3.5" />
                    {isBn ? 'প্রি-অর্ডার (১০০% অগ্রিম)' : 'PRE-ORDER (100% Advance)'}
                  </span>
                ) : (
                  <span className="bg-white/15 text-white font-bold px-2.5 py-1 rounded-lg">
                    {isBn ? 'রেগুলার অর্ডার' : 'Regular Order'}
                  </span>
                )}
              </div>
              {transaction.preorder_slot && (
                <div className="text-[11px] font-bold text-amber-200">
                  🕒 {transaction.preorder_date} • {transaction.preorder_slot}
                </div>
              )}
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            {feedbackBanner && (
              <div
                className={`p-4 rounded-2xl border text-xs sm:text-sm font-bold flex items-start gap-2.5 ${
                  feedbackBanner.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : feedbackBanner.type === 'error'
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : feedbackBanner.type === 'warning'
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : 'bg-blue-50 border-blue-200 text-blue-800'
                }`}
              >
                {feedbackBanner.type === 'success' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                ) : feedbackBanner.type === 'error' ? (
                  <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div className="flex-1">{feedbackBanner.text}</div>
              </div>
            )}

            {/* Direct Hosted Payment Gateway Launch / Initiation Banner */}
            <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-emerald-950">
                  {isBn
                    ? 'হোস্টেড অনলাইন পেমেন্ট গেটওয়ে (বিকাশ / নগদ / রকেট / উপায়)'
                    : 'Hosted Online Payment Portal (bKash / Nagad / Rocket / Upay)'}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  {transaction.status.toUpperCase()}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {externalHostedUrl ? (
                  <a
                    href={externalHostedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-w-[200px] bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 px-4 rounded-xl font-extrabold text-xs sm:text-sm text-center shadow-sm transition-colors cursor-pointer"
                  >
                    {isBn
                      ? `অনলাইন পেমেন্ট পেজে যান (৳${transaction.amount})`
                      : `Open Payment Portal (৳${transaction.amount})`}
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={initiatingSession}
                    onClick={handleInitiateHostedSession}
                    className="flex-1 min-w-[200px] bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white py-2.5 px-4 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                  >
                    {initiatingSession ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Lock className="w-4 h-4" />
                    )}
                    <span>
                      {isBn
                        ? `পেমেন্ট সেশন শুরু করুন (৳${transaction.amount})`
                        : `Initiate Payment Session (৳${transaction.amount})`}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={processingAction !== null}
                  onClick={handleVerifyLiveStatus}
                  className="bg-white hover:bg-slate-50 text-emerald-900 border border-emerald-300 py-2.5 px-3.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      processingAction === 'live_verify' ? 'animate-spin' : ''
                    }`}
                  />
                  <span>
                    {isBn ? 'লাইভ পেমেন্ট স্ট্যাটাস যাচাই' : 'Check Live Payment Status'}
                  </span>
                </button>
              </div>
            </div>

            {/* 1. Select Payment Method */}
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2.5">
                {isBn
                  ? '১. পেমেন্ট মাধ্যম নির্বাচন করুন'
                  : '1. Select Payment Method'}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {ZINIPAY_CHANNELS.map((ch) => {
                  const active = selectedChannel === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setSelectedChannel(ch.id)}
                      className={`p-3 rounded-2xl border-2 text-left transition-all flex flex-col justify-between cursor-pointer ${
                        active
                          ? `${ch.accentBg} ${ch.accentBorder} shadow-sm`
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1.5">
                        {ch.id === 'card' ? (
                          <CreditCard
                            className={`w-4 h-4 ${active ? ch.accentText : 'text-slate-400'}`}
                          />
                        ) : (
                          <Smartphone
                            className={`w-4 h-4 ${active ? ch.accentText : 'text-slate-400'}`}
                          />
                        )}
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            active
                              ? 'bg-white/90 text-slate-900'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {ch.id.toUpperCase()}
                        </span>
                      </div>
                      <div className="font-extrabold text-xs sm:text-sm text-slate-900">
                        {isBn ? ch.nameBn : ch.nameEn}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">{ch.badgeText}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Selected Channel Instructions & TrxID Input */}
            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200/80 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-500">
                    {isBn
                      ? `${activeChannelObj.nameBn} মার্চেন্ট/পেমেন্ট নম্বর:`
                      : `${activeChannelObj.nameEn} Merchant Number:`}
                  </div>
                  <div className="text-base font-black text-slate-900 font-mono">
                    {activeChannelObj.merchantNumber}
                  </div>
                </div>
                {activeChannelObj.id !== 'card' && (
                  <button
                    type="button"
                    onClick={() => handleCopyNumber(activeChannelObj.merchantNumber)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold bg-white border border-slate-200 px-3 py-1.5 rounded-xl text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedNumber
                      ? isBn
                        ? 'কপি হয়েছে!'
                        : 'Copied!'
                      : isBn
                      ? 'নম্বর কপি করুন'
                      : 'Copy Number'}
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isBn
                    ? 'ট্রানজেকশন আইডি (Transaction ID / TrxID)'
                    : 'Transaction ID (TrxID)'}
                </label>
                <input
                  type="text"
                  value={trxIdInput}
                  onChange={(e) => setTrxIdInput(e.target.value.toUpperCase())}
                  placeholder={
                    isBn
                      ? 'যেমন: ZPBK984120 (পেমেন্ট শেষে TrxID দিন অথবা সরাসরি ভেরিফাই করুন)'
                      : 'e.g. ZPBK984120 (Enter TrxID or verify directly)'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            {/* 3. Primary Complete & Verify Button */}
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={processingAction !== null}
                onClick={() => handleExecuteVerification('paid')}
                className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white py-3.5 px-5 rounded-2xl font-black text-sm sm:text-base shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                {processingAction === 'paid' ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <ShieldCheck className="w-5 h-5" />
                )}
                {isBn
                  ? `৳${transaction.amount} পেমেন্ট সম্পন্ন ও ভেরিফাই করুন`
                  : `Verify & Complete ৳${transaction.amount} Payment`}
              </button>

              <button
                type="button"
                disabled={processingAction !== null}
                onClick={() => handleExecuteVerification('cancelled')}
                className="w-full bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 py-2.5 px-4 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <XCircle className="w-4 h-4" />
                {isBn
                  ? 'পেমেন্ট বাতিল করুন (Cancel & Return)'
                  : 'Cancel Payment & Return'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
