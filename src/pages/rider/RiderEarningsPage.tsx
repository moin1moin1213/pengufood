import React, { useState, useMemo } from 'react';
import { DollarSign, Calendar, TrendingUp, Award, CheckCircle2, FileText, Download } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Order, Rider } from '../../types';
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
    let totalDeliveries = filteredOrders.length;
    let baseEarnings = filteredOrders.reduce((sum, o) => sum + (o.rider_payment || rider.per_delivery_fee || 35), 0);
    let totalTips = filteredOrders.reduce((sum, o) => sum + ((o as any).tip_amount || 15), 0);
    let grossEarnings = baseEarnings + totalTips;

    return { totalDeliveries, baseEarnings, totalTips, grossEarnings };
  }, [filteredOrders, rider.per_delivery_fee]);

  // Weekly daily earnings chart data (last 7 days)
  const weeklyChartData = useMemo(() => {
    const result: { day: string; earnings: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dayName = d.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', { weekday: 'short' });
      const dateStr = d.toDateString();

      const dayOrders = completedOrders.filter((o) => new Date(o.created_at).toDateString() === dateStr);
      const earnings = dayOrders.reduce((sum, o) => sum + (o.rider_payment || rider.per_delivery_fee || 35), 0);
      const tips = dayOrders.reduce((sum, o) => sum + ((o as any).tip_amount || 15), 0);

      result.push({
        day: dayName,
        earnings: earnings + tips,
      });
    }
    return result;
  }, [completedOrders, rider.per_delivery_fee, lang]);

  return (
    <div className="space-y-4">
      {/* Header & Date Range Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">
            {lang === 'bn' ? 'আয় ও টিপস রিপোর্ট (Earnings Report)' : 'Earnings & Tips Report'}
          </h2>
          <p className="text-xs text-slate-500">
            {lang === 'bn' ? 'নির্দিষ্ট সময়সীমার মধ্যে আপনার সম্পন্ন ডেলিভারি ও আয়ের বিবরণ' : 'Summary of completed deliveries and earnings within date range'}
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
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold">সম্পন্ন ডেলিভারি</span>
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 font-mono">{stats.totalDeliveries} টি</p>
          <span className="text-[11px] text-slate-400">নির্বাচিত রেঞ্জের মধ্যে</span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold">টিপস আয় (Tips Earned)</span>
            <Award className="w-5 h-5 text-amber-500" />
          </div>
          <p className="text-2xl font-extrabold text-amber-600 font-mono">{formatPrice(stats.totalTips)}</p>
          <span className="text-[11px] text-slate-400">কাস্টমারদের দেওয়া টিপস</span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold">মোট আয় (Gross Total)</span>
            <TrendingUp className="w-5 h-5 text-[#FF6B1A]" />
          </div>
          <p className="text-2xl font-extrabold text-[#FF6B1A] font-mono">{formatPrice(stats.grossEarnings)}</p>
          <span className="text-[11px] text-slate-400">বেস ফি + টিপস মিলিয়ে</span>
        </div>
      </div>

      {/* Recharts Bar Chart: Daily Earnings Trend */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              {lang === 'bn' ? 'সাপ্তাহিক দৈনিক আয় ট্রেন্ড (Daily Earnings Trend)' : 'Weekly Daily Earnings Trend'}
            </h3>
            <p className="text-[11px] text-slate-500">গত ৭ দিনের ডেলিভারি আয়ের গ্রাফ</p>
          </div>
          <TrendingUp className="w-4 h-4 text-[#FF6B1A]" />
        </div>

        <div className="h-64 w-full pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <Tooltip
                formatter={(val: any) => [`৳${val}`, 'আয়']}
                contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '12px', color: '#fff', fontSize: '12px' }}
              />
              <Bar dataKey="earnings" fill="#FF6B1A" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Detailed Delivery Ledger Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
          <span className="text-xs font-extrabold text-slate-800">
            {lang === 'bn' ? 'ডেলিভারি বিবরণী ও লেজার' : 'Delivery Ledger & Breakdown'} ({filteredOrders.length})
          </span>
          <FileText className="w-4 h-4 text-slate-400" />
        </div>

        <div className="divide-y divide-slate-100 overflow-x-auto">
          {filteredOrders.map((order) => {
            const deliveryFee = order.rider_payment || rider.per_delivery_fee || 35;
            const tip = (order as any).tip_amount || 15;
            const total = deliveryFee + tip;

            return (
              <div key={order.id} className="p-4 flex items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-slate-900">অর্ডার #{order.order_code}</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">সফল</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    {order.restaurant_name || 'Restaurant'} → {order.customer_name}
                  </p>
                  <span className="text-[10px] text-slate-400 block">{new Date(order.created_at).toLocaleString()}</span>
                </div>

                <div className="text-right space-y-0.5">
                  <span className="text-sm font-extrabold font-mono text-emerald-600 block">+{formatPrice(total)}</span>
                  <span className="text-[10px] text-slate-500 block">
                    ফি: {formatPrice(deliveryFee)} + টিপস: {formatPrice(tip)}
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
