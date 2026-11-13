import React, { useState, useMemo } from 'react';
import { CheckCircle2, FileText, Wallet, Receipt, Gauge, Truck } from 'lucide-react';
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

  const completedOrders = useMemo(() => {
    return orders.filter(
      (o) => o.assigned_rider_id === rider.id && o.status === 'delivered'
    );
  }, [orders, rider.id]);

  const codSettlements = useMemo(() => {
    return Store.getRiderPayouts(rider.id).filter(
      (p) => p.payout_type === 'cod_settlement'
    );
  }, [rider.id, orders]);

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
    const totalDistanceKm = filteredOrders.reduce(
      (sum, o) => sum + (o.rider_traveled_km || o.distance_km || 0),
      0
    );

    return { totalDeliveries, totalCodAmount, totalDeliveryCharge, totalDistanceKm };
  }, [filteredOrders]);

  return (
    <div className="space-y-4">
      {/* Header & Date Range Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">
            {lang === 'bn' ? 'ডেলিভারি হিস্ট্রি ও COD হিসাব' : 'Delivery History & COD Summary'}
          </h2>
          <p className="text-xs text-slate-500">
            {lang === 'bn'
              ? 'নির্দিষ্ট সময়সীমার মধ্যে আপনার সম্পন্ন ডেলিভারি, COD মূল্য এবং ডেলিভারি চার্জ বিবরণ'
              : 'Summary of completed deliveries, COD amounts, and delivery charges'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
          <button
            onClick={() => setDateRange('today')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              dateRange === 'today' ? 'bg-white text-[#FF6B1A] shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {lang === 'bn' ? 'আজ' : 'Today'}
          </button>
          <button
            onClick={() => setDateRange('7days')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              dateRange === '7days' ? 'bg-white text-[#FF6B1A] shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {lang === 'bn' ? 'গত ৭ দিন' : 'Last 7 Days'}
          </button>
          <button
            onClick={() => setDateRange('30days')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              dateRange === '30days' ? 'bg-white text-[#FF6B1A] shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {lang === 'bn' ? 'গত ৩০ দিন' : 'Last 30 Days'}
          </button>
          <button
            onClick={() => setDateRange('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              dateRange === 'all' ? 'bg-white text-[#FF6B1A] shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {lang === 'bn' ? 'সবসময়' : 'All Time'}
          </button>
        </div>
      </div>

      {/* Summary Metrics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold">সম্পন্ন ডেলিভারি</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-slate-900 font-mono">{stats.totalDeliveries} টি</p>
          <span className="text-[11px] text-slate-400">
            দূরত্ব: {stats.totalDistanceKm.toFixed(1)} কিমি
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold">মোট COD মূল্য</span>
            <Wallet className="w-4 h-4 text-[#FF6B1A]" />
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-[#FF6B1A] font-mono">{formatPrice(stats.totalCodAmount)}</p>
          <span className="text-[11px] text-slate-400">কাস্টমার থেকে আদায়</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold">মোট ডেলিভারি চার্জ</span>
            <Truck className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-emerald-600 font-mono">{formatPrice(stats.totalDeliveryCharge)}</p>
          <span className="text-[11px] text-slate-400">অর্ডারগুলোর ডেলিভারি চার্জ</span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold">জমা দেওয়া COD</span>
            <Receipt className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-xl sm:text-2xl font-extrabold text-blue-600 font-mono">{formatPrice(rider.cod_settled || 0)}</p>
          <span className="text-[11px] text-slate-400">হাতে আছে: {formatPrice(rider.cod_collected || 0)}</span>
        </div>
      </div>

      {/* COD Settlement Ledger */}
      {codSettlements.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-800">
              {lang === 'bn' ? 'COD ক্যাশ জমা হিস্ট্রি' : 'COD Cash Settlement History'} ({codSettlements.length})
            </span>
            <Receipt className="w-4 h-4 text-slate-400" />
          </div>
          <div className="divide-y divide-slate-100">
            {codSettlements.map((p) => (
              <div key={p.id} className="p-4 flex items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900">COD ক্যাশ জমা</span>
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold uppercase">
                      {p.payout_method}
                    </span>
                  </div>
                  {p.admin_note && <p className="text-xs text-slate-500">{p.admin_note}</p>}
                  <span className="text-[10px] text-slate-400 block font-mono">
                    Ref: {p.reference_number || p.id} • {p.payment_date}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-sm font-extrabold font-mono text-blue-600 block">
                    {formatPrice(p.amount)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Detailed Delivery Ledger Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
          <span className="text-xs font-extrabold text-slate-800">
            {lang === 'bn' ? 'ডেলিভারি বিবরণী (COD ও ডেলিভারি চার্জ)' : 'Delivery Breakdown (COD & Delivery Charge)'} ({filteredOrders.length})
          </span>
          <FileText className="w-4 h-4 text-slate-400" />
        </div>

        <div className="divide-y divide-slate-100 overflow-x-auto">
          {filteredOrders.map((order) => {
            const deliveryCharge = order.delivery_charge || 0;

            return (
              <div key={order.id} className="p-4 flex items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-slate-900">অর্ডার #{order.order_code}</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">সফল</span>
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[10px] font-bold font-mono flex items-center gap-1 border border-blue-100">
                      <Gauge className="w-2.5 h-2.5" />
                      {(order.rider_traveled_km || order.distance_km || 0).toFixed(1)} KM
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    {order.restaurant_name || 'Restaurant'} → {order.customer_name}
                  </p>
                  <span className="text-[10px] text-slate-400 block">{new Date(order.created_at).toLocaleString()}</span>
                </div>

                <div className="text-right space-y-0.5 shrink-0">
                  <span className="text-sm font-extrabold font-mono text-slate-900 block">
                    COD: {formatPrice(order.total_amount)}
                  </span>
                  <span className="text-[11px] font-bold font-mono text-emerald-600 block">
                    ডেলিভারি চার্জ: {formatPrice(deliveryCharge)}
                  </span>
                </div>
              </div>
            );
          })}

          {filteredOrders.length === 0 && (
            <div className="text-center py-16 text-slate-400 text-xs">
              এই সময়সীমায় কোনো ডেলিভারি রেকর্ড পাওয়া যায়নি
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
