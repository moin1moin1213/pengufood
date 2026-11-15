import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Wallet,
  Receipt,
  Gauge,
  Truck,
  TrendingUp,
  ArrowUpRight,
  X,
  Banknote,
  Star,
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
  const [dateRange, setDateRange] = useState<'today' | '7days' | '30days' | 'all'>('7days');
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
      if (dateRange === 'today') {
        const todayStart = new Date().setHours(0, 0, 0, 0);
        return orderTime >= todayStart;
      }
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
    const totalDeliveryCharge = filteredOrders.reduce(
      (sum, o) => sum + (o.delivery_charge || 0),
      0
    );
    const totalRiderEarnings = filteredOrders.reduce(
      (sum, o) => sum + computeOrderEarning(o),
      0
    );
    const totalDistanceKm = filteredOrders.reduce(
      (sum, o) => sum + (o.rider_traveled_km || o.distance_km || 0),
      0
    );

    return {
      totalDeliveries,
      totalCodAmount,
      totalDeliveryCharge,
      totalRiderEarnings,
      totalDistanceKm,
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

  const visibleOrders = showAllLedger ? filteredOrders : filteredOrders.slice(0, 6);

  return (
    <div className="space-y-4">
      {/* Screen 6: Period Filter Pills (This Week | This Month | All Time | Today) */}
      <div className="bg-white p-3 rounded-2xl border border-slate-100 shadow-2xs flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1.5">
          {(
            [
              { id: '7days', label: lang === 'bn' ? 'এই সপ্তাহ' : 'This Week' },
              { id: '30days', label: lang === 'bn' ? 'এই মাস' : 'This Month' },
              { id: 'all', label: lang === 'bn' ? 'সব সময়' : 'This Year' },
              { id: 'today', label: lang === 'bn' ? 'আজ' : 'Today' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setDateRange(tab.id)}
              className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer ${
                dateRange === tab.id
                  ? 'bg-[#FF6B1A] text-white shadow-xs'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-[#1E2026]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Screen 6: Total Earnings Hero Card with Green Bar Graphic & Breakdown */}
      <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-xs space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-slate-500">
              {lang === 'bn' ? 'মোট ডেলিভারি আয়' : 'Total Earnings'}
            </p>
            <p className="text-3xl sm:text-4xl font-black text-[#1E2026] font-mono tabular-nums mt-1">
              {formatPrice(stats.totalRiderEarnings)}
            </p>
            <p className="text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
              {stats.totalDeliveries} {lang === 'bn' ? 'টি সম্পন্ন ডেলিভারি' : 'deliveries'} ·{' '}
              {stats.totalDistanceKm.toFixed(1)} km
            </p>
          </div>

          {/* Rising Green Chart Bars */}
          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <div className="flex items-end gap-1 h-10 px-1">
              <span className="w-2 h-4 bg-emerald-400 rounded-t-sm" />
              <span className="w-2 h-6 bg-emerald-500 rounded-t-sm" />
              <span className="w-2 h-8 bg-emerald-500 rounded-t-sm" />
              <span className="w-2 h-10 bg-emerald-600 rounded-t-sm" />
            </div>
            <span className="inline-flex items-center gap-0.5 text-xs font-extrabold text-emerald-600 font-mono tabular-nums">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>+{rider.commission_percent ?? 85}%</span>
            </span>
          </div>
        </div>

        {/* Breakdown Lines */}
        <div className="pt-3 border-t border-slate-100 space-y-2.5 text-xs sm:text-sm">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-bold text-slate-700">
              <Truck className="w-4 h-4 text-[#FF6B1A]" />
              <span>{lang === 'bn' ? 'ডেলিভারি আয়' : 'Delivery Earnings'}</span>
            </span>
            <span className="font-extrabold text-[#1E2026] font-mono tabular-nums">
              {formatPrice(stats.totalRiderEarnings)}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-bold text-slate-700">
              <Banknote className="w-4 h-4 text-amber-500" />
              <span>{lang === 'bn' ? 'ক্যাশ কালেকশন (COD)' : 'Cash Collection'}</span>
            </span>
            <span className="font-extrabold text-[#1E2026] font-mono tabular-nums">
              {formatPrice(stats.totalCodAmount)}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-bold text-slate-700">
              <Star className="w-4 h-4 text-orange-400 fill-orange-400" />
              <span>{lang === 'bn' ? 'পরিশোধিত পেআউট' : 'Total Settled Payouts'}</span>
            </span>
            <span className="font-extrabold text-emerald-600 font-mono tabular-nums">
              {formatPrice(totalPaid)}
            </span>
          </div>
        </div>
      </div>

      {/* Screen 6: Wallet Balance & Withdraw Action Card */}
      <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-100 shadow-xs flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF3EC] text-[#FF6B1A] flex items-center justify-center shrink-0">
            <Wallet className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <span className="text-xs font-bold text-slate-500 block">
              {lang === 'bn' ? 'ওয়ালেট ব্যালেন্স (বকেয়া)' : 'Wallet Balance'}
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
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-extrabold shadow-xs transition-colors cursor-pointer shrink-0"
        >
          {lang === 'bn' ? 'উত্তোলন' : 'Withdraw'}
        </button>
      </div>

      {/* 4 Compact Metric Pills Grid (Desktop/Mobile Overview) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold">সম্পন্ন ডেলিভারি</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-xl font-extrabold text-[#1E2026] font-mono tabular-nums">
            {stats.totalDeliveries} টি
          </p>
          <span className="text-[11px] text-slate-400 font-mono">
            দূরত্ব: {stats.totalDistanceKm.toFixed(1)} কিমি
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold">মোট ডেলিভারি চার্জ</span>
            <Truck className="w-4 h-4 text-[#FF6B1A]" />
          </div>
          <p className="text-xl font-extrabold text-[#FF6B1A] font-mono tabular-nums">
            {formatPrice(stats.totalDeliveryCharge)}
          </p>
          <span className="text-[11px] text-slate-400">অর্ডারের ডেলিভারি ফি</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold">হাতে COD বাকি</span>
            <Wallet className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-xl font-extrabold text-amber-600 font-mono tabular-nums">
            {formatPrice(rider.cod_collected || 0)}
          </p>
          <span className="text-[11px] text-slate-400">অ্যাডমিনকে জমাযোগ্য</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold">জমা দেওয়া COD</span>
            <Receipt className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-xl font-extrabold text-blue-600 font-mono tabular-nums">
            {formatPrice(rider.cod_settled || 0)}
          </p>
          <span className="text-[11px] text-slate-400">সর্বমোট সেটেল্ড</span>
        </div>
      </div>

      {/* Screen 6: Recent Transactions (Deliveries + Admin Payouts + COD Settlements) */}
      <div className="bg-white rounded-3xl border border-slate-100 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#FF6B1A]" />
            <span className="text-sm font-extrabold text-[#1E2026]">
              {lang === 'bn' ? 'সাম্প্রতিক লেনদেন' : 'Recent Transactions'} ({filteredOrders.length})
            </span>
          </div>
          {filteredOrders.length > 6 && (
            <button
              type="button"
              onClick={() => setShowAllLedger((prev) => !prev)}
              className="text-xs font-bold text-[#FF6B1A] hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>{showAllLedger ? (lang === 'bn' ? 'কম দেখুন' : 'Show less') : 'See all'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="divide-y divide-slate-100">
          {visibleOrders.map((order) => {
            const earning = computeOrderEarning(order);

            return (
              <div
                key={order.id}
                className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <Truck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-sm font-extrabold text-[#1E2026] font-mono">
                        Delivery #{order.order_code}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400 flex items-center gap-0.5">
                        <Gauge className="w-3 h-3" />
                        {(order.rider_traveled_km || order.distance_km || 0).toFixed(1)} km
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {order.restaurant_name || 'Restaurant'} → {order.customer_name} ·{' '}
                      {new Date(order.created_at).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span className="text-sm font-extrabold font-mono tabular-nums text-emerald-600 block">
                    +{formatPrice(earning)}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400 block">
                    COD: {formatPrice(order.total_amount)}
                  </span>
                </div>
              </div>
            );
          })}

          {filteredOrders.length === 0 && (
            <div className="text-center py-12 text-slate-400 text-xs">
              {lang === 'bn'
                ? 'এই সময়সীমায় কোনো ডেলিভারি রেকর্ড পাওয়া যায়নি'
                : 'No completed deliveries found in this range'}
            </div>
          )}
        </div>
      </div>

      {/* COD & Commission Payout History */}
      {(commissionPayments.length > 0 || codSettlements.length > 0) && (
        <div className="bg-white rounded-3xl border border-slate-100 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <span className="text-sm font-extrabold text-[#1E2026]">
              {lang === 'bn' ? 'পেআউট ও COD সেটেলমেন্ট লগ' : 'Payout & COD Settlement History'}
            </span>
            <Receipt className="w-4 h-4 text-slate-400" />
          </div>
          <div className="divide-y divide-slate-100">
            {[...commissionPayments, ...codSettlements]
              .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
              .map((p) => (
                <div
                  key={p.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs sm:text-sm font-bold text-[#1E2026]">
                        {p.payout_type === 'rider_payment'
                          ? lang === 'bn'
                            ? 'কমিশন পেআউট'
                            : 'Commission Payout'
                          : lang === 'bn'
                          ? 'COD ক্যাশ জমা'
                          : 'COD Cash Settlement'}
                      </span>
                      <span className="text-[10px] font-bold uppercase text-slate-500">
                        · {p.payout_method}
                      </span>
                    </div>
                    {p.admin_note && <p className="text-xs text-slate-500 truncate">{p.admin_note}</p>}
                    <span className="text-[10px] text-slate-400 block font-mono">
                      Ref: {p.reference_number || p.id} · {p.payment_date || p.created_at.split('T')[0]}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`text-sm font-extrabold font-mono tabular-nums block ${
                        p.payout_type === 'rider_payment' ? 'text-emerald-600' : 'text-blue-600'
                      }`}
                    >
                      {formatPrice(p.amount)}
                    </span>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Withdraw Summary / Settlement Info Modal */}
      {isWithdrawModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-extrabold text-[#1E2026]">
                {lang === 'bn' ? 'ওয়ালেট ও পেআউট তথ্য' : 'Wallet & Withdraw'}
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
                <span>{lang === 'bn' ? 'মোট অর্জিত আয়' : 'Total Earned'}</span>
                <span className="font-mono font-bold text-[#1E2026]">
                  {formatPrice(allTimeEarned)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>{lang === 'bn' ? 'ইতিমধ্যে পরিশোধিত' : 'Already Paid'}</span>
                <span className="font-mono font-bold text-emerald-600">
                  {formatPrice(totalPaid)}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm font-extrabold pt-2 border-t border-orange-200/70">
                <span className="text-[#1E2026]">
                  {lang === 'bn' ? 'উত্তোলনযোগ্য ব্যালেন্স' : 'Available Wallet'}
                </span>
                <span className="font-mono text-[#FF6B1A]">{formatPrice(walletBalance)}</span>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              {lang === 'bn'
                ? 'পেঙ্গুফুড অ্যাডমিন সরাসরি bKash / Nagad / Cash-এর মাধ্যমে রাইডার পেআউট সম্পন্ন করেন। আপনার বকেয়া উত্তোলন করতে অথবা COD হিসাব মেলাতে অ্যাডমিনের সাথে যোগাযোগ করুন।'
                : 'Admin settles rider payouts via Cash, bKash, or Nagad. Contact PenguFood Admin to settle your balance or COD collection.'}
            </p>

            {withdrawFeedback && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">
                {withdrawFeedback}
              </div>
            )}

            <div className="flex items-center gap-2 pt-2">
              <a
                href={`https://wa.me/88${(Store.getSiteSettings().whatsapp_number || '01813097020').replace(/\D/g, '').slice(-11)}?text=${encodeURIComponent(
                  `হ্যালো PenguFood Admin, আমি রাইডার ${rider.name_bn || rider.name} (${rider.phone})। আমার বকেয়া পেআউট ${formatPrice(walletBalance)} উত্তোলন করতে চাই।`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  setWithdrawFeedback(
                    lang === 'bn'
                      ? 'WhatsApp-এ অ্যাডমিনের সাথে যোগাযোগ খোলা হয়েছে!'
                      : 'Opened WhatsApp payout request!'
                  )
                }
                className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Wallet className="w-4 h-4" />
                <span>{lang === 'bn' ? 'WhatsApp-এ পেআউট রিকোয়েস্ট' : 'Request via WhatsApp'}</span>
              </a>
              <button
                type="button"
                onClick={() => setIsWithdrawModalOpen(false)}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                {lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
