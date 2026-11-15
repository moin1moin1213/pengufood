import {
  AlertCircle,
  Banknote,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { PaymentClient } from '../../services/paymentClient';
import { Store, subscribeToStore } from '../../services/store';
import {
  Order,
  OrderType,
  PaymentAuditLog,
  PaymentStatus,
  PaymentTransaction,
} from '../../types';

interface AdminZiniPayTransactionsPanelProps {
  onShowToast?: (msg: string) => void;
}

export const AdminZiniPayTransactionsPanel: React.FC<AdminZiniPayTransactionsPanelProps> = ({
  onShowToast,
}) => {
  const { lang, formatPrice } = useLanguage();
  const isBn = lang === 'bn';

  const [loading, setLoading] = useState(false);
  const [liveApiConfigured, setLiveApiConfigured] = useState(false);
  const [serverTransactions, setServerTransactions] = useState<PaymentTransaction[]>([]);
  const [auditLogs, setAuditLogs] = useState<PaymentAuditLog[]>([]);
  const [orders, setOrders] = useState<Order[]>(() => Store.getOrders());

  // Filters
  const [orderTypeFilter, setOrderTypeFilter] = useState<'all' | OrderType>('all');
  const [providerFilter, setProviderFilter] = useState<'all' | 'zinipay' | 'cod'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Refund inline state
  const [refundingInvoiceId, setRefundingInvoiceId] = useState<string | null>(null);
  const [refundReasonInput, setRefundReasonInput] = useState('');
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const loadLedger = async () => {
    setLoading(true);
    const data = await PaymentClient.fetchAdminPaymentLedger();
    setLiveApiConfigured(data.liveApiConfigured);
    setServerTransactions(data.transactions);
    setAuditLogs(data.auditLogs);
    setOrders(Store.getOrders());
    setLoading(false);
  };

  useEffect(() => {
    loadLedger();
    const unsub = subscribeToStore(() => {
      setOrders(Store.getOrders());
    });
    return () => unsub();
  }, []);

  // Merge server payment transactions with any orders in Store so every Regular & Pre-order is visible
  const unifiedTransactions = useMemo(() => {
    const map = new Map<string, PaymentTransaction>();

    for (const tx of serverTransactions) {
      map.set(tx.order_code, tx);
    }

    for (const o of orders) {
      const existing = map.get(o.order_code);
      if (existing) {
        map.set(o.order_code, {
          ...existing,
          status: (o.payment_status as any) || existing.status,
          transaction_id: o.transaction_id || existing.transaction_id,
        });
      } else {
        const isOnline = o.payment_method === 'zinipay' || o.order_type === 'preorder';
        map.set(o.order_code, {
          id: `order-tx-${o.id}`,
          order_id: o.id,
          order_code: o.order_code,
          order_type: o.order_type === 'preorder' ? 'preorder' : 'regular',
          invoice_id: o.invoice_id || (isOnline ? `ZINI-${o.order_code}` : `COD-${o.order_code}`),
          transaction_id: o.transaction_id,
          provider: isOnline ? 'zinipay' : 'cod',
          payment_method: o.payment_gateway_method || (isOnline ? 'zinipay' : 'cod'),
          amount: o.total_amount,
          currency: 'BDT',
          status:
            o.payment_status === 'collected' || o.payment_status === 'settled'
              ? 'paid'
              : ((o.payment_status as any) || 'unpaid'),
          customer_name: o.customer_name,
          customer_phone: o.customer_phone,
          preorder_date: o.preorder_date,
          preorder_slot: o.preorder_slot,
          verified_at: o.paid_at,
          refunded_at: o.refunded_at,
          refund_reason: o.refund_reason,
          created_at: o.created_at,
          updated_at: o.updated_at,
        });
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }, [serverTransactions, orders]);

  // Separate ZiniPay Online vs COD Collections KPIs
  const stats = useMemo(() => {
    const ziniPaid = unifiedTransactions
      .filter((t) => t.provider === 'zinipay' && t.status === 'paid')
      .reduce((s, t) => s + t.amount, 0);

    const preorderPaid = unifiedTransactions
      .filter((t) => t.order_type === 'preorder' && t.status === 'paid')
      .reduce((s, t) => s + t.amount, 0);

    const failedOrPendingCount = unifiedTransactions.filter(
      (t) => t.provider === 'zinipay' && (t.status === 'failed' || t.status === 'pending' || t.status === 'unpaid')
    ).length;

    const refundedTotal = unifiedTransactions
      .filter((t) => t.status === 'refunded')
      .reduce((s, t) => s + t.amount, 0);

    // COD Collections tracked separately
    const codOrders = orders.filter(
      (o) => o.payment_method !== 'zinipay' && o.order_type !== 'preorder' && o.status !== 'cancelled'
    );
    const codCollectedTotal = codOrders
      .filter((o) => o.payment_status === 'collected' || o.payment_status === 'settled' || o.payment_status === 'paid')
      .reduce((s, o) => s + o.total_amount, 0);
    const codPendingTotal = codOrders
      .filter((o) => !o.payment_status || o.payment_status === 'pending' || o.payment_status === 'unpaid')
      .reduce((s, o) => s + o.total_amount, 0);

    return {
      ziniPaid,
      preorderPaid,
      failedOrPendingCount,
      refundedTotal,
      codCollectedTotal,
      codPendingTotal,
    };
  }, [unifiedTransactions, orders]);

  const filteredTx = useMemo(() => {
    return unifiedTransactions.filter((tx) => {
      if (orderTypeFilter !== 'all' && tx.order_type !== orderTypeFilter) return false;
      if (providerFilter !== 'all' && tx.provider !== providerFilter) return false;
      if (statusFilter !== 'all' && tx.status !== statusFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchOrder = tx.order_code.toLowerCase().includes(q);
        const matchInv = tx.invoice_id.toLowerCase().includes(q);
        const matchTrx = (tx.transaction_id || '').toLowerCase().includes(q);
        const matchCust =
          tx.customer_name.toLowerCase().includes(q) || tx.customer_phone.includes(q);
        if (!matchOrder && !matchInv && !matchTrx && !matchCust) return false;
      }
      return true;
    });
  }, [unifiedTransactions, orderTypeFilter, providerFilter, statusFilter, searchQuery]);

  const handleServerVerifyMarkPaid = async (tx: PaymentTransaction) => {
    setActionBusyId(tx.invoice_id);
    const res = await PaymentClient.verifyPaymentServerSide({
      invoiceId: tx.invoice_id,
      orderCode: tx.order_code,
      simulatedOutcome: 'paid',
      selectedChannel: tx.payment_method,
      actor: 'admin',
    });
    await loadLedger();
    setActionBusyId(null);
    onShowToast?.(isBn ? res.messageBn : res.messageEn);
  };

  const handleConfirmRefund = async (tx: PaymentTransaction) => {
    setActionBusyId(tx.invoice_id);
    const res = await PaymentClient.refundPayment({
      invoiceId: tx.invoice_id,
      orderCode: tx.order_code,
      reason: refundReasonInput.trim() || 'Admin initiated refund',
    });
    setRefundingInvoiceId(null);
    setRefundReasonInput('');
    await loadLedger();
    setActionBusyId(null);
    onShowToast?.(isBn ? res.messageBn : res.messageEn);
  };

  return (
    <div className="space-y-6">
      {/* 1. Separate Online ZiniPay vs COD Collections Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white p-4 rounded-2xl border border-emerald-200 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-700">
            <span>ZiniPay অনলাইন কালেকশন (Paid)</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono">
            {formatPrice(stats.ziniPaid)}
          </div>
          <p className="text-[11px] text-slate-500">
            প্রি-অর্ডার অগ্রিম পেমেন্ট: <strong className="text-emerald-700">{formatPrice(stats.preorderPaid)}</strong>
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-orange-200 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-[#FF6B1A]">
            <span>COD ক্যাশ কালেকশন (আলাদা হিসাব)</span>
            <Banknote className="w-4 h-4 text-[#FF6B1A]" />
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono">
            {formatPrice(stats.codCollectedTotal)}
          </div>
          <p className="text-[11px] text-slate-500">
            বকেয়া COD (মাঠে): <strong className="text-amber-700">{formatPrice(stats.codPendingTotal)}</strong>
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-rose-200 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-rose-700">
            <span>ব্যর্থ ও পেন্ডিং অনলাইন পেমেন্ট</span>
            <AlertCircle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-black text-rose-700 font-mono">
            {stats.failedOrPendingCount} টি
          </div>
          <p className="text-[11px] text-slate-500">
            অ্যাডমিন রি-ভেরিফাই বা কাস্টমার Retry করতে পারবেন
          </p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-purple-200 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-purple-700">
            <span>মোট রিফান্ডকৃত (Refunded)</span>
            <RotateCcw className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-black text-purple-800 font-mono">
            {formatPrice(stats.refundedTotal)}
          </div>
          <p className="text-[11px] text-slate-500">
            গেটওয়ে স্ট্যাটাস: {liveApiConfigured ? 'Live ZiniPay API' : 'ZiniPay Server Verifier'}
          </p>
        </div>
      </div>

      {/* 2. Filter Bar: Regular vs Pre-order, Payment Provider, Status & Search */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Regular Orders vs Pre-orders Filter */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-bold text-slate-500 mr-1">Order Type:</span>
            {(
              [
                { id: 'all', label: 'সব অর্ডার (All)' },
                { id: 'regular', label: 'রেগুলার অর্ডার (Regular)' },
                { id: 'preorder', label: 'প্রি-অর্ডার (Pre-orders)' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setOrderTypeFilter(btn.id)}
                className={`px-3 py-1.5 rounded-xl font-bold transition-colors cursor-pointer ${
                  orderTypeFilter === btn.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          {/* Provider Filter: ZiniPay Online vs COD */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-bold text-slate-500 mr-1">Channel:</span>
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'zinipay', label: 'ZiniPay Online' },
                { id: 'cod', label: 'COD Only' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setProviderFilter(btn.id)}
                className={`px-3 py-1.5 rounded-xl font-bold transition-colors cursor-pointer ${
                  providerFilter === btn.id
                    ? 'bg-emerald-600 text-white'
                    : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                }`}
              >
                {btn.label}
              </button>
            ))}

            <button
              type="button"
              onClick={loadLedger}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          {/* Payment Status Pills */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(
              [
                { id: 'all', label: 'All Status' },
                { id: 'paid', label: 'Paid' },
                { id: 'pending', label: 'Pending' },
                { id: 'unpaid', label: 'Unpaid' },
                { id: 'failed', label: 'Failed' },
                { id: 'refunded', label: 'Refunded' },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-2.5 py-1 rounded-lg font-bold capitalize cursor-pointer ${
                  statusFilter === st.id
                    ? 'bg-[#FF6B1A] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Order #, Invoice ID, TrxID, Phone..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-hidden"
            />
          </div>
        </div>
      </div>

      {/* 3. Transactions Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 font-bold">
              <tr>
                <th className="py-3 px-4">Order & Type</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Method & TrxID</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">payment_status</th>
                <th className="py-3 px-4 text-right">Manage (Verify / Refund)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTx.map((tx) => {
                const isRefundingThis = refundingInvoiceId === tx.invoice_id;
                const isBusy = actionBusyId === tx.invoice_id;

                return (
                  <tr key={tx.invoice_id} className="hover:bg-slate-50/80">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5 font-mono font-extrabold text-slate-900">
                        <span className="text-[#FF6B1A]">#{tx.order_code}</span>
                        {tx.order_type === 'preorder' ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-sans font-black inline-flex items-center gap-1">
                            <CalendarClock className="w-3 h-3" />
                            PRE-ORDER
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-sans font-bold">
                            REGULAR
                          </span>
                        )}
                      </div>
                      {tx.preorder_slot && (
                        <div className="text-[10px] text-emerald-700 font-bold mt-0.5">
                          📅 {tx.preorder_date} • {tx.preorder_slot}
                        </div>
                      )}
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                        Inv: {tx.invoice_id}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{tx.customer_name}</div>
                      <div className="font-mono text-slate-500 text-[11px]">
                        {tx.customer_phone}
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded font-extrabold uppercase text-[10px] ${
                            tx.provider === 'zinipay'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-orange-100 text-[#FF6B1A]'
                          }`}
                        >
                          {tx.provider === 'zinipay'
                            ? `ZiniPay • ${tx.payment_method.toUpperCase()}`
                            : 'COD'}
                        </span>
                      </div>
                      <div className="font-mono text-[11px] font-bold text-slate-700 mt-1">
                        TrxID: {tx.transaction_id || '—'}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 font-mono font-extrabold text-slate-900">
                      {formatPrice(tx.amount)}
                      <span className="block text-[10px] text-slate-400 font-normal">
                        {tx.currency}
                      </span>
                    </td>

                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold uppercase ${
                          tx.status === 'paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : tx.status === 'failed'
                            ? 'bg-rose-100 text-rose-800'
                            : tx.status === 'refunded'
                            ? 'bg-purple-100 text-purple-800'
                            : tx.status === 'pending'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {tx.status === 'paid' && <CheckCircle2 className="w-3 h-3" />}
                        {tx.status === 'failed' && <XCircle className="w-3 h-3" />}
                        {tx.status === 'pending' && <Clock className="w-3 h-3" />}
                        {tx.status}
                      </span>
                      {tx.failure_reason && (
                        <div className="text-[10px] text-rose-600 mt-0.5 max-w-48 truncate">
                          {tx.failure_reason}
                        </div>
                      )}
                      {tx.refund_reason && (
                        <div className="text-[10px] text-purple-700 mt-0.5 max-w-48 truncate">
                          Refund: {tx.refund_reason}
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      {isRefundingThis ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <input
                            type="text"
                            value={refundReasonInput}
                            onChange={(e) => setRefundReasonInput(e.target.value)}
                            placeholder="রিফান্ডের কারণ লিখুন..."
                            className="px-2.5 py-1 rounded-lg border border-purple-300 text-xs w-40"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleConfirmRefund(tx)}
                            className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setRefundingInvoiceId(null)}
                            className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-end gap-1.5">
                          {(tx.status === 'failed' ||
                            tx.status === 'pending' ||
                            tx.status === 'unpaid') && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleServerVerifyMarkPaid(tx)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 font-bold text-xs transition-colors cursor-pointer inline-flex items-center gap-1"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>Verify Paid</span>
                            </button>
                          )}

                          {tx.status === 'paid' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setRefundingInvoiceId(tx.invoice_id);
                                setRefundReasonInput('Customer refund request');
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-purple-50 hover:bg-purple-600 text-purple-700 hover:text-white border border-purple-200 font-bold text-xs transition-colors cursor-pointer inline-flex items-center gap-1"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Refund</span>
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}

              {filteredTx.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    কোনো পেমেন্ট ট্রানজেকশন পাওয়া যায়নি।
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Security & Payment Audit Logs */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>পেমেন্ট সিকিউরিটি ও অডিট লগ (Immutable Payment Audit Logs)</span>
          </h3>
          <span className="text-[11px] font-mono text-slate-500">
            {auditLogs.length} events recorded
          </span>
        </div>

        <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 text-xs">
          {auditLogs.slice(0, 25).map((log) => (
            <div key={log.id} className="py-2 flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono font-bold text-slate-900">
                    #{log.order_code}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                      log.event_type === 'PAYMENT_VERIFIED_PAID'
                        ? 'bg-emerald-100 text-emerald-800'
                        : log.event_type === 'DUPLICATE_PAYMENT_BLOCKED'
                        ? 'bg-amber-100 text-amber-900'
                        : log.event_type === 'PAYMENT_REFUNDED'
                        ? 'bg-purple-100 text-purple-800'
                        : log.event_type === 'PAYMENT_FAILED' ||
                          log.event_type === 'PAYMENT_CANCELLED'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {log.event_type}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Actor: {log.actor}
                  </span>
                </div>
                <p className="text-slate-600">{log.details}</p>
              </div>
              <div className="text-right shrink-0 font-mono text-[10px] text-slate-400">
                <div>{formatPrice(log.amount)}</div>
                <div>
                  {new Date(log.created_at).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </div>
              </div>
            </div>
          ))}
          {auditLogs.length === 0 && (
            <div className="py-4 text-center text-slate-400">
              এখনো কোনো পেমেন্ট অডিট লগ তৈরি হয়নি।
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
