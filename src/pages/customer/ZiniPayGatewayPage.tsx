import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useCart } from '../../context/CartContext';
import { useLanguage } from '../../context/LanguageContext';
import { PaymentClient } from '../../services/paymentClient';
import { Store } from '../../services/store';
import { PaymentTransaction } from '../../types';

interface ZiniPayGatewayPageProps {
  invoiceId: string;
  navigate: (to: string) => void;
}

/**
 * Minimal ZiniPay Hosted Checkout Redirect & Verification Bridge
 *
 * Customers complete payment directly on ZiniPay's official hosted checkout page (`secure.zinipay.com`).
 * This route only forwards users to `transaction.payment_url` if reached directly and verifies status.
 */
export function ZiniPayGatewayPage({ invoiceId, navigate }: ZiniPayGatewayPageProps) {
  const { lang } = useLanguage();
  const { clearCart } = useCart();
  const isBn = lang === 'bn';

  const [loading, setLoading] = useState(true);
  const [transaction, setTransaction] = useState<PaymentTransaction | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const materializeOrderFromDraftIfPaid = (
    tx: PaymentTransaction,
    verifiedTrxId?: string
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
              payment_gateway_method: tx.payment_method || 'zinipay',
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

  useEffect(() => {
    let mounted = true;
    setLoading(true);

    PaymentClient.getInvoiceDetails(invoiceId).then((res) => {
      if (!mounted) return;
      if (res.success && res.transaction) {
        const tx = res.transaction;
        setTransaction(tx);

        // Immediately forward top-level browsers straight to ZiniPay's own hosted page
        if (
          tx.status !== 'paid' &&
          tx.payment_url &&
          tx.payment_url.startsWith('http') &&
          typeof window !== 'undefined' &&
          !tx.payment_url.startsWith(window.location.origin) &&
          window.self === window.top
        ) {
          window.location.assign(tx.payment_url);
          return;
        }
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
    };
  }, [invoiceId]);

  useEffect(() => {
    if (!transaction || transaction.status !== 'pending') return;
    let active = true;

    const pollInterval = window.setInterval(async () => {
      if (!active || verifying) return;
      const res = await PaymentClient.verifyPaymentServerSide({
        invoiceId: transaction.invoice_id,
        orderCode: transaction.order_code,
        actor: 'customer',
      });
      if (!active) return;
      if (res.transaction) {
        setTransaction(res.transaction);
      }
      if (res.status === 'paid') {
        const finalOrderCode = materializeOrderFromDraftIfPaid(
          res.transaction || transaction,
          res.transaction?.transaction_id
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
        }, 600);
      }
    }, 5000);

    return () => {
      active = false;
      window.clearInterval(pollInterval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transaction?.invoice_id, transaction?.status, verifying]);

  const handleVerifyStatus = async () => {
    if (!transaction || verifying) return;
    setVerifying(true);
    setFeedbackBanner(null);

    const res = await PaymentClient.verifyPaymentServerSide({
      invoiceId: transaction.invoice_id,
      orderCode: transaction.order_code,
      actor: 'customer',
    });

    if (res.transaction) {
      setTransaction(res.transaction);
    }

    if (res.status === 'paid') {
      const finalOrderCode = materializeOrderFromDraftIfPaid(
        res.transaction || transaction,
        res.transaction?.transaction_id
      );
      clearCart();
      navigate(
        `/orders/${encodeURIComponent(
          finalOrderCode
        )}?payment_callback=success&invoice_id=${encodeURIComponent(
          transaction.invoice_id
        )}`
      );
      return;
    }

    setFeedbackBanner({
      type: res.status === 'failed' ? 'error' : 'info',
      text: isBn ? res.messageBn : res.messageEn,
    });
    setVerifying(false);
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center px-4">
        <Loader2 className="w-9 h-9 text-emerald-600 animate-spin mb-3" />
        <p className="text-sm font-bold text-slate-700">
          {isBn ? 'ZiniPay পেজে নিয়ে যাওয়া হচ্ছে...' : 'Redirecting to ZiniPay...'}
        </p>
      </div>
    );
  }

  if (!transaction) {
    return (
      <div className="max-w-md mx-auto px-4 py-12 text-center">
        <div className="bg-white rounded-3xl border border-slate-200 p-7 shadow-sm">
          <AlertCircle className="w-11 h-11 text-rose-500 mx-auto mb-3" />
          <h2 className="text-lg font-black text-slate-900 mb-1.5">
            {isBn ? 'ইনভয়েস খুঁজে পাওয়া যায়নি' : 'Payment Invoice Not Found'}
          </h2>
          <p className="text-xs text-slate-500 mb-5">
            {isBn
              ? 'এই পেমেন্ট সেশনটি পাওয়া যায়নি। চেকআউট থেকে আবার চেষ্টা করুন।'
              : 'This payment session was not found. Please try again from checkout.'}
          </p>
          <button
            onClick={() => navigate('/checkout')}
            className="bg-slate-900 text-white px-5 py-2.5 rounded-xl font-bold text-sm hover:bg-slate-800 cursor-pointer"
          >
            {isBn ? 'চেকআউটে ফিরুন' : 'Back to Checkout'}
          </button>
        </div>
      </div>
    );
  }

  const externalHostedUrl =
    transaction.payment_url &&
    transaction.payment_url.startsWith('http') &&
    typeof window !== 'undefined' &&
    !transaction.payment_url.startsWith(window.location.origin)
      ? transaction.payment_url
      : null;

  return (
    <div className="min-h-[75vh] bg-slate-50 py-8 px-4 flex items-center justify-center">
      <div className="max-w-md w-full bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden">
        <div className="bg-gradient-to-r from-emerald-700 to-teal-700 text-white p-5 flex items-center justify-between">
          <div>
            <h1 className="text-base font-black">
              {isBn ? 'ZiniPay পেমেন্ট অপেক্ষমাণ' : 'Complete Payment on ZiniPay'}
            </h1>
            <p className="text-xs text-emerald-100 mt-0.5">Order #{transaction.order_code}</p>
          </div>
          <div className="text-right">
            <span className="text-2xl font-black">৳{transaction.amount}</span>
            <span className="block text-[10px] font-bold text-emerald-200">BDT</span>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {feedbackBanner && (
            <div
              className={`p-3 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
                feedbackBanner.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : feedbackBanner.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-blue-50 border-blue-200 text-blue-800'
              }`}
            >
              {feedbackBanner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : feedbackBanner.type === 'error' ? (
                <XCircle className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedbackBanner.text}</span>
            </div>
          )}

          {externalHostedUrl && (
            <a
              href={externalHostedUrl}
              target={typeof window !== 'undefined' && window.self !== window.top ? '_blank' : '_self'}
              rel="noopener noreferrer"
              className="w-full py-3.5 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer"
            >
              <ExternalLink className="w-4 h-4" />
              <span>
                {isBn
                  ? `ZiniPay পেমেন্ট পেজে যান (৳${transaction.amount})`
                  : `Proceed to ZiniPay (৳${transaction.amount})`}
              </span>
            </a>
          )}

          <button
            type="button"
            disabled={verifying}
            onClick={handleVerifyStatus}
            className="w-full py-3 px-4 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${verifying ? 'animate-spin' : ''}`} />
            <span>
              {isBn ? 'পেমেন্ট স্ট্যাটাস যাচাই করুন' : 'Check ZiniPay Payment Status'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/checkout')}
            className="w-full py-2.5 px-4 rounded-2xl text-slate-500 hover:text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{isBn ? 'চেকআউটে ফিরুন' : 'Back to Checkout'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
