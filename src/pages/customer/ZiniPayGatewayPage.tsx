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
  const [transaction, setTransaction] = useState<PaymentTransaction | null>(null);
  const [selectedChannel, setSelectedChannel] = useState<ZiniPayChannel>('bkash');
  const [trxIdInput, setTrxIdInput] = useState('');
  const [copiedNumber, setCopiedNumber] = useState(false);
  const [processingAction, setProcessingAction] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error' | 'warning' | 'info';
    text: string;
  } | null>(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    PaymentClient.getInvoiceDetails(invoiceId).then((res) => {
      if (!mounted) return;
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
      }
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [invoiceId]);

  const activeChannelObj =
    ZINIPAY_CHANNELS.find((c) => c.id === selectedChannel) || ZINIPAY_CHANNELS[0];

  const handleCopyNumber = (num: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(num.replace(/\D/g, '')).catch(() => {});
      setCopiedNumber(true);
      setTimeout(() => setCopiedNumber(false), 2000);
    }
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

    // If payment is about to be verified as 'paid' and the order is still in sessionStorage draft, create it in Store first so verifyPaymentServerSide can confirm it
    let finalOrderCode = transaction.order_code;
    if (outcome === 'paid' && !Store.getOrderById(transaction.order_code)) {
      try {
        const rawDraft = sessionStorage.getItem('pengufood_pending_online_order_v1');
        if (rawDraft) {
          const parsedDraft = JSON.parse(rawDraft);
          if (parsedDraft?.draft) {
            const createdOrder = Store.createOrder({
              ...parsedDraft.draft,
              id: parsedDraft.pendingOrderId || transaction.order_id,
              order_code: parsedDraft.pendingOrderCode || transaction.order_code,
              payment_invoice_id: transaction.invoice_id,
              payment_transaction_id: autoTrxId,
              payment_gateway_method: selectedChannel,
              payment_status: 'paid',
              status: 'confirmed',
              preorder_awaiting_payment: false,
            });
            finalOrderCode = createdOrder.order_code;
          }
        }
      } catch {
        // ignore
      }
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
      try {
        sessionStorage.removeItem('pengufood_pending_online_order_v1');
      } catch {
        // ignore
      }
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
            ? 'ZiniPay সিকিউর পেমেন্ট গেটওয়ে লোড হচ্ছে...'
            : 'Loading ZiniPay Secure Payment Gateway...'}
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
            className="bg-slate-900 text-white px-6 py-3 rounded-xl font-bold text-sm hover:bg-slate-800 transition-colors"
          >
            {isBn ? 'চেকআউটে ফিরে যান' : 'Back to Checkout'}
          </button>
        </div>
      </div>
    );
  }

  const orderExistsInStore = Boolean(Store.getOrderById(transaction.order_code));

  return (
    <div className="min-h-screen bg-slate-950/5 py-6 px-3 sm:px-6 pb-24">
      <div className="max-w-xl mx-auto">
        {/* Top Bar */}
        <div className="flex items-center justify-between mb-4">
          <button
            onClick={() =>
              navigate(orderExistsInStore ? `/orders/${transaction.order_code}` : '/checkout')
            }
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 bg-white px-3 py-2 rounded-xl border border-slate-200 shadow-xs"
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
            className="text-xs font-black bg-white border border-slate-200 px-3 py-1.5 rounded-xl text-slate-700 hover:bg-slate-50"
          >
            {isBn ? 'English' : 'বাংলা'}
          </button>
        </div>

        {/* Main ZiniPay Checkout Card */}
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xl overflow-hidden">
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-emerald-700 via-teal-700 to-slate-900 text-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/25 font-black text-lg tracking-tight">
                  ZP
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-lg sm:text-xl font-black tracking-tight">
                      ZiniPay Secure Checkout
                    </h1>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider bg-emerald-400/20 text-emerald-200 border border-emerald-300/30 px-2 py-0.5 rounded-md">
                      Verified API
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

            {/* 1. Select ZiniPay Payment Method */}
            <div>
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2.5">
                {isBn
                  ? '১. পেমেন্ট মাধ্যম নির্বাচন করুন (Select ZiniPay Payment Method)'
                  : '1. Select ZiniPay Payment Method'}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {ZINIPAY_CHANNELS.map((ch) => {
                  const active = selectedChannel === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setSelectedChannel(ch.id)}
                      className={`p-3 rounded-2xl border-2 text-left transition-all flex flex-col justify-between ${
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
                    className="inline-flex items-center gap-1.5 text-xs font-bold bg-white border border-slate-200 px-3 py-1.5 rounded-xl text-slate-700 hover:bg-slate-100"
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
                    ? 'ট্রানজেকশন আইডি (Transaction ID / TrxID) [ঐচ্ছিক বা অটো-জেনারেটেড]'
                    : 'Transaction ID (TrxID) [Optional or Auto-Generated]'}
                </label>
                <input
                  type="text"
                  value={trxIdInput}
                  onChange={(e) => setTrxIdInput(e.target.value.toUpperCase())}
                  placeholder={
                    isBn
                      ? 'যেমন: ZPBK984120 (খালি রাখলে স্বয়ংক্রিয়ভাবে ভেরিফাই হবে)'
                      : 'e.g. ZPBK984120 (Leave blank for instant auto-reference)'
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
                  ? `৳${transaction.amount} পেমেন্ট সম্পন্ন ও সার্ভার ভেরিফাই করুন`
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
                  ? 'পেমেন্ট বাতিল করুন (Cancel & Return to Order)'
                  : 'Cancel Payment & Return'}
              </button>
            </div>

            {/* 4. End-to-End Server Verification Scenario Tester (Success, Failed, Pending, Duplicate, Cancelled) */}
            <div className="pt-4 border-t border-slate-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-emerald-600" />
                  {isBn
                    ? 'সার্ভার-সাইড পেমেন্ট টেস্ট সিমুলেটর (QA & Verification)'
                    : 'Server-Side Payment Verification Scenarios'}
                </span>
                <span className="text-[10px] font-bold text-slate-400">
                  Status: {transaction.status.toUpperCase()}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mb-3">
                {isBn
                  ? 'সফল, ব্যর্থ, পেন্ডিং, ডুপ্লিকেট এবং বাতিল পেমেন্টের সার্ভার-সাইড ভেরিফিকেশন সরাসরি পরীক্ষা করুন:'
                  : 'Test server-side verification for Successful, Failed, Pending, Duplicate, and Cancelled payment states:'}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  disabled={processingAction !== null}
                  onClick={() => handleExecuteVerification('paid')}
                  className="px-2.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {isBn ? 'সফল (Paid)' : 'Paid'}
                </button>

                <button
                  type="button"
                  disabled={processingAction !== null}
                  onClick={() => handleExecuteVerification('failed')}
                  className="px-2.5 py-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  {isBn ? 'ব্যর্থ (Failed)' : 'Failed'}
                </button>

                <button
                  type="button"
                  disabled={processingAction !== null}
                  onClick={() => handleExecuteVerification('pending')}
                  className="px-2.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5" />
                  {isBn ? 'পেন্ডিং (Pending)' : 'Pending'}
                </button>

                <button
                  type="button"
                  disabled={processingAction !== null}
                  onClick={() => handleExecuteVerification('duplicate')}
                  className="px-2.5 py-2 rounded-xl border border-purple-300 bg-purple-50 hover:bg-purple-100 text-purple-800 text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {isBn ? 'ডুপ্লিকেট টেস্ট' : 'Duplicate'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
