import {
  ArrowRight,
  ArrowUp,
  BarChart3,
  Calendar,
  ChevronRight,
  Megaphone,
  Package,
  ShoppingBag,
  ShoppingCart,
  Store as StoreIcon,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AdminVisualTrendsPanel } from '../../components/admin/AdminVisualTrendsPanel';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import { verifyNoExposedSupabaseKeys } from '../../services/supabase';
import { OrderStatus } from '../../types';

interface AdminOverviewPageProps {
  navigate: (route: string) => void;
}

export const AdminOverviewPage: React.FC<AdminOverviewPageProps> = ({ navigate }) => {
  const { lang, t, formatPrice } = useLanguage();
  const [period, setPeriod] = useState<'today' | '7d' | '30d' | 'all'>('30d');
  const [showFullTrends, setShowFullTrends] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    verifyNoExposedSupabaseKeys();
    const unsub = subscribeToStore(() => {
      setTick((prev) => prev + 1);
    });
    return () => unsub();
  }, []);

  const orders = Store.getOrders();
  const restaurants = Store.getRestaurants();
  const riders = Store.getRiders();
  const profiles = Store.getProfiles();
  const customersCount = profiles.filter((p) => p.role === 'customer').length;

  const periodOrders = useMemo(() => {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    return orders.filter((o) => {
      const tMs = new Date(o.created_at).getTime();
      if (period === 'today') return tMs >= startOfToday.getTime();
      if (period === '7d') return now - tMs <= 7 * dayMs;
      if (period === '30d') return now - tMs <= 30 * dayMs;
      return true;
    });
  }, [orders, period]);

  const validOrders = periodOrders.filter((o) => o.status !== 'cancelled');
  const totalSales = validOrders.reduce((sum, o) => sum + o.total_amount, 0);
  const activeRestaurants = restaurants.filter((r) => r.is_active);
  const pendingOrdersCount = orders.filter((o) => o.status === 'pending').length;

  // Weekly / 1W-4W Sales Overview chart series from real orders
  const salesChartData = useMemo(() => {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const buckets = [
      { label: '1W', sales: 0, orders: 0 },
      { label: '2W', sales: 0, orders: 0 },
      { label: '3W', sales: 0, orders: 0 },
      { label: '4W', sales: 0, orders: 0 },
    ];
    orders.forEach((o) => {
      if (o.status === 'cancelled') return;
      const ageDays = Math.max(0, (now - new Date(o.created_at).getTime()) / dayMs);
      if (ageDays <= 7) {
        buckets[3].sales += o.total_amount;
        buckets[3].orders += 1;
      } else if (ageDays <= 14) {
        buckets[2].sales += o.total_amount;
        buckets[2].orders += 1;
      } else if (ageDays <= 21) {
        buckets[1].sales += o.total_amount;
        buckets[1].orders += 1;
      } else if (ageDays <= 30) {
        buckets[0].sales += o.total_amount;
        buckets[0].orders += 1;
      }
    });
    return buckets;
  }, [orders]);

  const recentOrders = orders.slice(0, 8);

  const handleUpdateStatus = (orderId: string, newStatus: OrderStatus) => {
    Store.updateOrderStatus(orderId, newStatus);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 bg-[#F6F7FB] min-h-full">
      {/* Top Title & Period Dropdown */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#202124] tracking-tight">
            {lang === 'bn' ? 'ড্যাশবোর্ড' : 'Dashboard'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'স্বাগতম! পেঙ্গুফুডের আজকের সম্পূর্ণ কার্যক্রম দেখুন।'
              : "Welcome back! Here's what's happening with PenguFood."}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="flex items-center gap-1.5 bg-white px-3 py-2 rounded-xl border border-slate-200 shadow-2xs">
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as any)}
              className="bg-transparent text-xs font-bold text-[#202124] focus:outline-hidden cursor-pointer"
            >
              <option value="today">{lang === 'bn' ? 'আজকে' : 'Today'}</option>
              <option value="7d">{lang === 'bn' ? 'গত ৭ দিন' : 'Last 7 Days'}</option>
              <option value="30d">{lang === 'bn' ? 'গত ৩০ দিন' : 'Last 30 Days'}</option>
              <option value="all">{lang === 'bn' ? 'সব সময়' : 'All Time'}</option>
            </select>
          </div>
        </div>
      </div>

      {/* 4 KPI Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Total Sales */}
        <button
          type="button"
          onClick={() => navigate('/admin/finance')}
          className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs hover:border-orange-200 transition-all flex items-center gap-4 text-left cursor-pointer"
        >
          <div className="w-12 h-12 rounded-2xl bg-orange-50 text-[#FF6B1A] flex items-center justify-center shrink-0">
            <ShoppingCart className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xl sm:text-2xl font-black font-mono tabular-nums text-[#202124] truncate">
              {formatPrice(totalSales)}
            </p>
            <p className="text-xs font-semibold text-slate-500">
              {lang === 'bn' ? 'মোট বিক্রি' : 'Total Sales'}
            </p>
            <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-600 mt-0.5">
              <ArrowUp className="w-3 h-3" />
              +12.5%
            </span>
          </div>
        </button>

        {/* Card 2: Total Orders */}
        <button
          type="button"
          onClick={() => navigate('/admin/orders')}
          className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs hover:border-blue-200 transition-all flex items-center gap-4 text-left cursor-pointer"
        >
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xl sm:text-2xl font-black font-mono tabular-nums text-[#202124]">
              {validOrders.length.toLocaleString()}
            </p>
            <p className="text-xs font-semibold text-slate-500">
              {lang === 'bn' ? 'মোট অর্ডার' : 'Total Orders'}
            </p>
            <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-600 mt-0.5">
              <ArrowUp className="w-3 h-3" />
              {pendingOrdersCount > 0 ? `${pendingOrdersCount} pending` : '+8.1%'}
            </span>
          </div>
        </button>

        {/* Card 3: Restaurants */}
        <button
          type="button"
          onClick={() => navigate('/admin/restaurants')}
          className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs hover:border-emerald-200 transition-all flex items-center gap-4 text-left cursor-pointer"
        >
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <StoreIcon className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xl sm:text-2xl font-black font-mono tabular-nums text-[#202124]">
              {activeRestaurants.length}
            </p>
            <p className="text-xs font-semibold text-slate-500">
              {lang === 'bn' ? 'রেস্তোরাঁ' : 'Restaurants'}
            </p>
            <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-600 mt-0.5">
              <ArrowUp className="w-3 h-3" />
              {restaurants.length} total
            </span>
          </div>
        </button>

        {/* Card 4: Customers */}
        <button
          type="button"
          onClick={() => navigate('/admin/customers')}
          className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs hover:border-purple-200 transition-all flex items-center gap-4 text-left cursor-pointer"
        >
          <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xl sm:text-2xl font-black font-mono tabular-nums text-[#202124]">
              {customersCount.toLocaleString()}
            </p>
            <p className="text-xs font-semibold text-slate-500">
              {lang === 'bn' ? 'কাস্টমার' : 'Customers'}
            </p>
            <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-600 mt-0.5">
              <ArrowUp className="w-3 h-3" />
              +11.2%
            </span>
          </div>
        </button>
      </div>

      {/* Middle 3-Column Bento Row: Sales Overview Chart + Quick Actions + Brand Mascot Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Sales Overview Chart Card (6 cols) */}
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs lg:col-span-6 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-extrabold text-[#202124]">
              {lang === 'bn' ? 'বিক্রয় চিত্র' : 'Sales Overview'}
            </h2>
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1.5 text-xs font-bold text-[#202124]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FF6B1A]" />
                <span>Sales</span>
              </span>
              <button
                type="button"
                onClick={() => setShowFullTrends((v) => !v)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-slate-700 flex items-center gap-1 cursor-pointer"
              >
                <BarChart3 className="w-3 h-3 text-[#FF6B1A]" />
                <span>{showFullTrends ? 'Compact' : 'Hourly'}</span>
              </button>
            </div>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={salesChartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="adminOverviewGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FF6B1A" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#FF6B1A" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#F1F5F9" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748B', fontWeight: 700 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B', fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`)}
                />
                <Tooltip
                  formatter={(value: unknown) => [formatPrice(Number(value) || 0), 'Sales']}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                    fontWeight: 700,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  stroke="#FF6B1A"
                  strokeWidth={2.5}
                  fill="url(#adminOverviewGrad)"
                  dot={{ r: 4, fill: '#FF6B1A', stroke: '#FFFFFF', strokeWidth: 2 }}
                  activeDot={{ r: 6 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Quick Actions Card (3 cols) */}
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-2xs lg:col-span-3 flex flex-col justify-between space-y-3">
          <h2 className="text-base font-extrabold text-[#202124]">
            {lang === 'bn' ? 'দ্রুত অ্যাকশন' : 'Quick Actions'}
          </h2>

          <div className="space-y-2.5 flex-1 flex flex-col justify-center">
            {[
              {
                label: lang === 'bn' ? 'নতুন খাবার' : 'Add Food',
                route: '/admin/foods?action=add',
                icon: UtensilsCrossed,
              },
              {
                label: lang === 'bn' ? 'নতুন রেস্তোরাঁ' : 'Add Restaurant',
                route: '/admin/restaurants',
                icon: StoreIcon,
              },
              {
                label: lang === 'bn' ? 'প্রমোশন তৈরি' : 'Create Promotion',
                route: '/admin/promotions',
                icon: Megaphone,
              },
              {
                label: lang === 'bn' ? 'সব অর্ডার দেখুন' : 'View All Orders',
                route: '/admin/orders',
                icon: Package,
              },
            ].map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.route}
                  type="button"
                  onClick={() => navigate(act.route)}
                  className="w-full p-2.5 rounded-xl bg-[#FAFAFC] hover:bg-orange-50/70 border border-slate-100 hover:border-orange-200 flex items-center justify-between gap-2.5 transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#FFF1E6] text-[#FF6B1A] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-bold text-[#202124] truncate">{act.label}</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#FF6B1A] shrink-0" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Orange Brand Growth Card (3 cols) */}
        <div
          onClick={() => navigate('/admin/promotions')}
          className="rounded-2xl p-5 bg-gradient-to-br from-[#FF8C3B] to-[#FF5D13] text-white shadow-sm lg:col-span-3 flex flex-col justify-between relative overflow-hidden cursor-pointer group min-h-[240px]"
        >
          <div className="relative z-10 text-right space-y-1">
            <h3 className="text-xl font-black leading-tight">
              PenguFood
              <span className="block font-bold text-white/95 text-base">Grow Together</span>
            </h3>
          </div>

          <div className="flex items-end justify-between gap-2 relative z-10 mt-2">
            <img
              src="/assets/aistudio/file_00000000f0dc82089e50a4110908cc57_dfba1997.png"
              alt="PenguFood Mascot"
              referrerPolicy="no-referrer"
              className="w-28 h-28 object-contain drop-shadow-lg -ml-2 -mb-2 transition-transform group-hover:scale-105"
            />
            <p className="text-xs font-bold text-white/95 text-right leading-snug pb-1">
              Better Food.
              <span className="block">Happier Customers.</span>
            </p>
          </div>
        </div>
      </div>

      {/* Expanded Visual Trends & Peak Hours (Toggleable) */}
      {showFullTrends && <AdminVisualTrendsPanel orders={orders} />}

      {/* Recent Orders Quick Control Table */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-2xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-base font-extrabold text-[#202124]">
            {t('admin.recent_orders')}
          </h2>

          <button
            type="button"
            onClick={() => navigate('/admin/orders')}
            className="text-xs font-bold text-[#FF6B1A] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>{lang === 'bn' ? 'সব অর্ডার দেখুন' : 'View All Orders'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Restaurant</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Assigned Rider</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {recentOrders.length > 0 ? (
                recentOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-[#FF6B1A]">
                      #{order.order_code}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-bold text-[#202124]">{order.customer_name}</p>
                      <p className="text-[11px] text-slate-400 font-mono">{order.customer_phone}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-600 font-medium">
                      {order.restaurant_name || order.items[0]?.restaurant_name || 'PenguFood'}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-[#202124] tabular-nums">
                      {formatPrice(order.total_amount)}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={order.assigned_rider_id || ''}
                        onChange={(e) => Store.assignRiderToOrder(order.id, e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-hidden cursor-pointer"
                      >
                        <option value="">-- রাইডার দিন --</option>
                        {riders.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name_bn || r.name} ({r.status === 'online' ? 'অনলাইন' : 'অফলাইন'})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={order.status}
                        onChange={(e) => handleUpdateStatus(order.id, e.target.value as OrderStatus)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-hidden cursor-pointer"
                      >
                        <option value="pending">{t('status.pending')}</option>
                        <option value="confirmed">{t('status.confirmed')}</option>
                        <option value="preparing">{t('status.preparing')}</option>
                        <option value="ready">{t('status.ready')}</option>
                        <option value="out_for_delivery">{t('status.out_for_delivery')}</option>
                        <option value="delivered">{t('status.delivered')}</option>
                        <option value="cancelled">{t('status.cancelled')}</option>
                      </select>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400 text-xs">
                    এখনো কোনো অর্ডার আসেনি।
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
