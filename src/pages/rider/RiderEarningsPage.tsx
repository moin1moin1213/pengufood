import React, { useMemo, useState } from 'react';
import {
  Wallet,
  Receipt,
  Truck,
  TrendingUp,
  ArrowRight,
  X,
  Banknote,
  Star,
  Send,
} from 'lucide-react';
import { Order, Rider } from '../../types';
import { Store } from '../../services/store';
import { useLanguage } from '../../context/LanguageContext';

interface RiderEarningsPageProps {
  rider: Rider;
  orders: Order[];
}

export const RiderEarningsPage: React.FC<RiderEarningsPageProps> = ({ rider, orders }) => {
  const { formatPrice, lang } = useLanguage();
  const [dateRange, setDateRange] = useState<'7days' | '30days' | 'all'>('7days');
  const [showAllLedger, setShowAllLedger] = useState(false);
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false);
  const [withdrawFeedback, setWithdrawFeedback] = useState('');

  const completedOrders = useMemo(() => {
    return orders.filter(
      (o) => o.assigned_rider_id === rider.id && o.status === 'delivered'
    );
  }, [orders, rider.id]);

  const riderPayoutRecords = useMemo(() => {
    return Store.getRiderPayouts(rider.id);
  }, [rider.id, orders]);

  const codSettlements = useMemo(() => {
    return riderPayoutRecords.filter((p) => p.payout_type === 'cod_settlement');
  }, [riderPayoutRecords]);

  const commissionPayments = useMemo(() => {
    return riderPayoutRecords.filter((p) => p.payout_type === 'rider_payment');
  }, [riderPayoutRecords]);

  const filteredOrders = useMemo(() => {
    const now = Date.now();
    return completedOrders.filter((o) => {
      const orderTime = new Date(o.created_at).getTime();
      if (dateRange === '7days') {
        return now - orderTime <= 7 * 24 * 60 * 60 * 1000;
      }
      if (dateRange === '30days') {
        return now - orderTime <= 30 * 24 * 60 * 60 * 1000;
      }
      return true;
    });
  }, [completedOrders, dateRange]);

  const computeOrderEarning = (o: Order) => {
    if (typeof o.rider_payment === 'number' && o.rider_payment > 0) {
      return o.rider_payment;
    }
    const baseFee = rider.per_delivery_fee || 40;
    const commPct = rider.commission_percent ?? 85;
    const pctShare = Math.round(((o.delivery_charge || 0) * commPct) / 100);
    return Math.max(baseFee, pctShare);
  };

  const stats = useMemo(() => {
    const totalDeliveries = filteredOrders.length;
    const totalCodAmount = filteredOrders.reduce(
      (sum, o) => sum + (o.total_amount || 0),
      0
    );
    const totalRiderEarnings = filteredOrders.reduce(
      (sum, o) => sum + computeOrderEarning(o),
      0
    );

    return {
      totalDeliveries,
      totalCodAmount,
      totalRiderEarnings,
    };
  }, [filteredOrders, rider.per_delivery_fee, rider.commission_percent]);

  const allTimeEarned = Math.max(
    rider.total_earnings || 0,
    completedOrders.reduce((s, o) => s + computeOrderEarning(o), 0)
  );
  const totalPaid = Math.max(
    rider.paid_earnings || 0,
    commissionPayments.reduce((s, p) => s + p.amount, 0)
  );
  const walletBalance = Math.max(0, allTimeEarned - totalPaid);

  const visibleOrders = showAllLedger ? filteredOrders : filteredOrders.slice(0, 5);

  return (
    <div className="space-y-4">
      {/* Screen 6: 3-Segment Period Filter Bar (This Week | This Month | This Year) */}
      <div className="grid grid-cols-3 p-1.5 rounded-full bg-white border border-slate-200/80 shadow-2xs">
        {(
          [
            { id: '7days', label: 'This Week' },
            { id: '30days', label: 'This Month' },
            { id: 'all', label: 'This Year' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setDateRange(tab.id)}
            className={`min-h-[40px] py-2 px-3 rounded-full text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
              dateRange === tab.id
                ? 'bg-[#FF6B1A] text-white shadow-sm'
                : 'text-slate-700 hover:text-[#1E2026]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Screen 6: Total Earnings Hero Card with Green Bar Graphic & 3-Row Breakdown */}
      <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-[0_6px_24px_-8px_rgba(15,23,42,0.08)] space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-extrabold text-[#1E2026]">Total Earnings</p>
            <p className="text-3xl sm:text-4xl font-black text-[#1E2026] font-mono tabular-nums mt-1">
              {formatPrice(stats.totalRiderEarnings + (rider.cod_collected || 0))}
            </p>
          </div>

          {/* Rising Green Chart Bars + +12% */}
          <div className="flex flex-col items-end gap-1 shrink-0">
            <div className="flex items-end gap-1 h-9 px-1 border-b-2 border-emerald-600 pb-0.5">
              <span className="w-1.5 h-3 bg-emerald-500 rounded-t-xs" />
              <span className="w-1.5 h-5 bg-emerald-500 rounded-t-xs" />
              <span className="w-1.5 h-6 bg-emerald-600 rounded-t-xs" />
              <span className="w-1.5 h-8 bg-emerald-600 rounded-t-xs" />
            </div>
            <span className="inline-flex items-center gap-0.5 text-xs font-extrabold text-emerald-600 font-mono tabular-nums">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>+12%</span>
            </span>
          </div>
        </div>

        {/* 3 Breakdown Lines matching Screen 6 */}
        <div className="pt-3.5 border-t border-slate-100 space-y-3 text-xs sm:text-sm">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2.5 font-semibold text-slate-700">
              <Send className="w-4 h-4 text-[#FF6B1A] -rotate-12" />
              <span>Delivery Earnings</span>
            </span>
            <span className="font-extrabold text-[#1E2026] font-mono tabular-nums">
              {formatPrice(stats.totalRiderEarnings)}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2.5 font-semibold text-slate-700">
              <span className="w-4 h-4 rounded-full bg-[#FF6B1A] text-white flex items-center justify-center text-[10px] font-black">
                ৳
              </span>
              <span>Cash Collection</span>
            </span>
            <span className="font-extrabold text-[#1E2026] font-mono tabular-nums">
              {formatPrice(rider.cod_collected || stats.totalCodAmount)}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2.5 font-semibold text-slate-700">
              <span className="w-4 h-4 rounded-full bg-[#FF6B1A] text-white flex items-center justify-center">
                <Star className="w-2.5 h-2.5 fill-white" />
              </span>
              <span>Bonus</span>
            </span>
            <span className="font-extrabold text-[#1E2026] font-mono tabular-nums">
              {formatPrice(0)}
            </span>
          </div>
        </div>
      </div>

      {/* Screen 6: Soft Peach Wallet Balance & Withdraw Pill Button Card */}
      <div className="bg-[#FFF3E8] p-4 rounded-3xl border border-orange-200/70 shadow-2xs flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-[#FF6B1A] text-white flex items-center justify-center shrink-0 shadow-xs">
            <Wallet className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-bold text-slate-700 block">
              Wallet Balance
            </span>
            <span className="text-2xl font-black text-[#1E2026] font-mono tabular-nums">
              {formatPrice(walletBalance)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setWithdrawFeedback('');
            setIsWithdrawModalOpen(true);
          }}
          className="min-h-[44px] px-6 py-2.5 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-extrabold shadow-sm transition-colors cursor-pointer shrink-0"
        >
          Withdraw
        </button>
      </div>

      {/* Screen 6: Recent Transactions Section */}
      <div className="space-y-3 pt-1">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-base font-extrabold text-[#1E2026]">
            Recent Transactions
          </h3>
          <button
            type="button"
            onClick={() => setShowAllLedger((prev) => !prev)}
            className="text-xs font-extrabold text-[#FF6B1A] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>{showAllLedger ? 'Show less' : 'See all'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white rounded-3xl border border-slate-100 shadow-[0_6px_24px_-8px_rgba(15,23,42,0.06)] divide-y divide-slate-100 overflow-hidden">
          {visibleOrders.map((order) => {
            const earning = computeOrderEarning(order);
            const formattedDate = new Date(order.created_at).toLocaleString('en-US', {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <React.Fragment key={order.id}>
                {/* Delivery Earning Row */}
                <div className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-100">
                      <Truck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#1E2026] truncate">
                        Delivery #{order.order_code}
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">{formattedDate}</p>
                    </div>
                  </div>

                  <span className="text-sm font-extrabold font-mono tabular-nums text-emerald-600 shrink-0">
                    +{formatPrice(earning)}
                  </span>
                </div>

                {/* Cash Collection Row when COD */}
                {(order.payment_method === 'cod' || !order.payment_method) && (
                  <div className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-orange-50 text-[#FF6B1A] flex items-center justify-center shrink-0 border border-orange-100">
                        <Banknote className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-[#1E2026] truncate">
                          Cash Collection
                        </p>
                        <p className="text-xs text-slate-400 mt-0.5">{formattedDate}</p>
                      </div>
                    </div>

                    <span className="text-sm font-extrabold font-mono tabular-nums text-emerald-600 shrink-0">
                      +{formatPrice(order.total_amount)}
                    </span>
                  </div>
                )}
              </React.Fragment>
            );
          })}

          {[...commissionPayments, ...codSettlements]
            .slice(0, showAllLedger ? 20 : 2)
            .map((p) => (
              <div
                key={p.id}
                className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100">
                    <Receipt className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-[#1E2026] truncate">
                      {p.payout_type === 'rider_payment'
                        ? 'Commission Payout'
                        : 'COD Cash Settled'}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {p.payment_date || p.created_at.split('T')[0]} · {p.payout_method}
                    </p>
                  </div>
                </div>

                <span className="text-sm font-extrabold font-mono tabular-nums text-emerald-600 shrink-0">
                  +{formatPrice(p.amount)}
                </span>
              </div>
            ))}

          {filteredOrders.length === 0 &&
            commissionPayments.length === 0 &&
            codSettlements.length === 0 && (
              <div className="text-center py-10 text-slate-400 text-xs">
                {lang === 'bn'
                  ? 'এই সময়সীমায় কোনো লেনদেন পাওয়া যায়নি'
                  : 'No recent transactions found in this period'}
              </div>
            )}
        </div>
      </div>

      {/* Withdraw Summary / Settlement Info Modal */}
      {isWithdrawModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-extrabold text-[#1E2026]">
                Wallet & Withdraw
              </h3>
              <button
                type="button"
                onClick={() => setIsWithdrawModalOpen(false)}
                className="p-2 rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-[#FFF4EC] rounded-2xl p-4 space-y-2 border border-orange-100">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Total Earned</span>
                <span className="font-mono font-bold text-[#1E2026]">
                  {formatPrice(allTimeEarned)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Already Settled</span>
                <span className="font-mono font-bold text-emerald-600">
                  {formatPrice(totalPaid)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>COD Cash in Hand</span>
                <span className="font-mono font-bold text-amber-600">
                  {formatPrice(rider.cod_collected || 0)}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm font-extrabold pt-2 border-t border-orange-200/70">
                <span className="text-[#1E2026]">Available Wallet</span>
                <span className="font-mono text-[#FF6B1A]">{formatPrice(walletBalance)}</span>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              {lang === 'bn'
                ? 'পেঙ্গুফুড অ্যাডমিন সরাসরি bKash / Nagad / Cash-এর মাধ্যমে রাইডার পেআউট সম্পন্ন করেন। আপনার বকেয়া উত্তোলন করতে অথবা COD হিসাব মেলাতে নিচের বাটনে ট্যাপ করুন।'
                : 'Request an instant payout to your bKash, Nagad, or Cash account from PenguFood Admin.'}
            </p>

            {withdrawFeedback && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">
                {withdrawFeedback}
              </div>
            )}

            <div className="flex items-center gap-2 pt-2">
              <a
                href={`https://wa.me/88${(Store.getSiteSettings().whatsapp_number || '01813097020').replace(/\D/g, '').slice(-11)}?text=${encodeURIComponent(
                  `হ্যালো PenguFood Admin, আমি রাইডার ${rider.name_bn || rider.name} (${rider.phone})। আমার ওয়ালেট ব্যালেন্স ${formatPrice(walletBalance)} উত্তোলন করতে চাই।`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  setWithdrawFeedback('Opened WhatsApp payout request!')
                }
                className="flex-1 min-h-[44px] py-2.5 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <Wallet className="w-4 h-4" />
                <span>Request Withdraw</span>
              </a>
              <button
                type="button"
                onClick={() => setIsWithdrawModalOpen(false)}
                className="min-h-[44px] px-4 py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
