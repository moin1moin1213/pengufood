import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Bike,
  Database,
  DollarSign,
  Package,
  Percent,
  Plus,
  ShoppingBag,
  Sparkles,
  Store as StoreIcon,
  TrendingUp,
  Truck,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import { isSupabaseConnected } from '../../services/supabase';
import { OrderStatus } from '../../types';

interface AdminOverviewPageProps {
  navigate: (route: string) => void;
}

export const AdminOverviewPage: React.FC<AdminOverviewPageProps> = ({ navigate }) => {
  const { lang, t, formatPrice } = useLanguage();
  const [, setTick] = useState(0);

  useEffect(() => {
    const unsub = subscribeToStore(() => {
      setTick((prev) => prev + 1);
    });
    return () => unsub();
  }, []);

  // Real database metrics calculation
  const orders = Store.getOrders();
  const foods = Store.getFoods();
  const restaurants = Store.getRestaurants();
  const riders = Store.getRiders();

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  const todayOrders = orders.filter((o) => new Date(o.created_at).getTime() >= startOfToday);
  const pendingOrders = orders.filter((o) => o.status === 'pending');
  const cancelledOrders = orders.filter((o) => o.status === 'cancelled');
  const activeRestaurants = restaurants.filter((r) => r.is_active);
  const activeRiders = riders.filter((r) => r.status === 'online' && r.is_verified);

  // Revenue, Commission & Delivery Charge Income (excluding cancelled orders)
  const validOrders = orders.filter((o) => o.status !== 'cancelled');
  const todayValidOrders = todayOrders.filter((o) => o.status !== 'cancelled');

  const todaySales = todayValidOrders.reduce((sum, o) => sum + o.total_amount, 0);
  const totalSales = validOrders.reduce((sum, o) => sum + o.total_amount, 0);

  const totalCommission = validOrders.reduce(
    (sum, o) => sum + (o.commission_amount ?? Math.round(o.subtotal * 0.12)),
    0
  );
  const todayCommission = todayValidOrders.reduce(
    (sum, o) => sum + (o.commission_amount ?? Math.round(o.subtotal * 0.12)),
    0
  );

  const totalDeliveryIncome = validOrders.reduce((sum, o) => sum + o.delivery_charge, 0);
  const todayDeliveryIncome = todayValidOrders.reduce((sum, o) => sum + o.delivery_charge, 0);

  const recentOrders = orders.slice(0, 8);

  const handleUpdateStatus = (orderId: string, newStatus: OrderStatus) => {
    Store.updateOrderStatus(orderId, newStatus);
  };

  // All 8 Core Admin Dashboard Metrics Specified by User
  const statCards = [
    {
      id: 'today-orders',
      title: lang === 'bn' ? 'আজকের মোট অর্ডার' : "Today's Total Orders",
      value: todayOrders.length,
      subtitle: `সর্বমোট অর্ডার: ${orders.length} টি`,
      icon: Package,
      color: 'text-orange-600 bg-orange-50',
      route: '/admin/orders',
    },
    {
      id: 'today-sales',
      title: lang === 'bn' ? 'আজকের বিক্রি (Sales)' : "Today's Sales",
      value: formatPrice(todaySales),
      subtitle: `সর্বমোট বিক্রি: ${formatPrice(totalSales)}`,
      icon: DollarSign,
      color: 'text-emerald-600 bg-emerald-50',
      route: '/admin/finance',
    },
    {
      id: 'total-commission',
      title: lang === 'bn' ? 'মোট কমিশন (Commission)' : 'Total Commission',
      value: formatPrice(totalCommission),
      subtitle: `আজকের কমিশন: ${formatPrice(todayCommission)}`,
      icon: Percent,
      color: 'text-purple-600 bg-purple-50',
      route: '/admin/finance',
    },
    {
      id: 'delivery-income',
      title: lang === 'bn' ? 'ডেলিভারি চার্জ থেকে আয়' : 'Delivery Charge Revenue',
      value: formatPrice(totalDeliveryIncome),
      subtitle: `আজকে: ${formatPrice(todayDeliveryIncome)}`,
      icon: Truck,
      color: 'text-blue-600 bg-blue-50',
      route: '/admin/delivery',
    },
    {
      id: 'active-riders',
      title: lang === 'bn' ? 'সচল রাইডার (Active Riders)' : 'Active Riders',
      value: activeRiders.length,
      subtitle: `মোট নিবন্ধিত রাইডার: ${riders.length} জন`,
      icon: Bike,
      color: 'text-teal-600 bg-teal-50',
      route: '/admin/riders',
    },
    {
      id: 'active-restaurants',
      title: lang === 'bn' ? 'সচল রেস্তোরাঁ (Active Restaurants)' : 'Active Restaurants',
      value: activeRestaurants.length,
      subtitle: `মোট খাবার আইটেম: ${foods.length} টি`,
      icon: StoreIcon,
      color: 'text-indigo-600 bg-indigo-50',
      route: '/admin/restaurants',
    },
    {
      id: 'pending-orders',
      title: lang === 'bn' ? 'অপেক্ষমান অর্ডার (Pending)' : 'Pending Orders',
      value: pendingOrders.length,
      subtitle:
        pendingOrders.length > 0 ? 'দ্রুত কনফার্ম ও রাইডার দিন' : 'সব অর্ডার ডিসপ্যাচ হয়েছে',
      icon: AlertCircle,
      color: 'text-amber-600 bg-amber-50',
      route: '/admin/orders',
    },
    {
      id: 'cancelled-orders',
      title: lang === 'bn' ? 'বাতিল অর্ডার (Cancelled)' : 'Cancelled Orders',
      value: cancelledOrders.length,
      subtitle: 'বাতিলকৃত অর্ডার সংখ্যা',
      icon: XCircle,
      color: 'text-rose-600 bg-rose-50',
      route: '/admin/orders',
    },
  ];

  return (
    <div className="p-4 sm:p-8 space-y-8">
      {/* Title & Top Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#202124]">
            {lang === 'bn' ? 'পেঙ্গুফুড নিয়ন্ত্রণকেন্দ্র (Admin Dashboard)' : t('admin.overview')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            মঠবাড়িয়া ফুড ডেলিভারি ম্যানেজমেন্ট সিস্টেম — অর্ডার, কমিশন, রাইডার ও রেস্তোরাঁ নিয়ন্ত্রণ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => navigate('/admin/finance')}
            className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-[#FF6B1A] text-slate-800 text-xs font-bold transition-all shadow-2xs flex items-center gap-2 cursor-pointer"
          >
            <BarChart3 className="w-4 h-4 text-[#FF6B1A]" />
            <span>ফাইন্যান্স ও রিপোর্ট</span>
          </button>
          <button
            onClick={() => navigate('/admin/orders')}
            className="px-4 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>অর্ডার ম্যানেজমেন্ট</span>
          </button>
        </div>
      </div>

      {/* Supabase Integration Live Status Banner */}
      <div
        className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
          isSupabaseConnected()
            ? 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
            : 'bg-amber-50/80 border-amber-200 text-amber-950'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              isSupabaseConnected() ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'
            }`}
          >
            <Database className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-bold">
              {isSupabaseConnected()
                ? 'Supabase PostgreSQL রিয়েলটাইম ডেটাবেস সক্রিয়'
                : 'Supabase ডেটাবেস যুক্ত করুন (Connect Supabase Database)'}
            </h3>
            <p className="text-[11px] opacity-80 mt-0.5">
              {isSupabaseConnected()
                ? 'ক্লাউড ডেটাবেস ও লাইভ অর্ডার ট্র্যাকিং সফলভাবে কাজ করছে।'
                : 'ক্লাউড ডেটাবেস ও লাইভ রিয়েলটাইম অর্ডার সিঙ্ক করতে Supabase সেটিংস কনফিগার করুন।'}
            </p>
          </div>
        </div>

        <button
          onClick={() => navigate('/admin/settings')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
            isSupabaseConnected()
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
              : 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs'
          }`}
        >
          <span>{isSupabaseConnected() ? 'সেটিংস দেখুন' : 'Supabase কনফিগার করুন'}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Real Data Onboarding Banner when catalog is empty */}
      {foods.length === 0 && (
        <div className="p-5 rounded-2xl bg-gradient-to-r from-orange-500/10 via-amber-500/5 to-white border border-orange-300 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#FF6B1A] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <span className="text-xs font-black uppercase text-[#FF6B1A] tracking-wider">
                রিয়েল ডেটা সেটআপ মোড সক্রিয় / Ready For Real Data
              </span>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 mt-0.5">
                মঠবাড়িয়ার আসল রেস্তোরাঁ ও খাবারের মেন্যু সাজানো শুরু করুন
              </h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed max-w-xl">
                প্রথমে আপনার আসল রেস্তোরাঁ যুক্ত করুন (কমিশন হার ও কার্ড ডিজাইনসহ), এরপর সেই রেস্তোরাঁর খাবার মেন্যু যুক্ত করুন।
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0 w-full md:w-auto">
            <button
              onClick={() => navigate('/admin/restaurants')}
              className="flex-1 md:flex-none px-4 py-2.5 rounded-xl bg-[#202124] hover:bg-slate-800 text-white text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <StoreIcon className="w-4 h-4 text-[#FF6B1A]" />
              <span>+ ১. রেস্তোরাঁ যোগ করুন</span>
            </button>
            <button
              onClick={() => navigate('/admin/foods?action=add')}
              className="flex-1 md:flex-none px-4 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>+ ২. খাবার যোগ করুন</span>
            </button>
          </div>
        </div>
      )}

      {/* 8 KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.id}
              onClick={() => navigate(card.route)}
              className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-md hover:border-orange-200 transition-all space-y-2 cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 group-hover:text-[#FF6B1A] transition-colors">
                  {card.title}
                </span>
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center ${card.color}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
              </div>

              <div className="text-2xl sm:text-3xl font-extrabold text-[#202124] font-mono tabular-nums">
                {card.value}
              </div>

              <p className="text-xs text-slate-400 font-medium">{card.subtitle}</p>
            </div>
          );
        })}
      </div>

      {/* Recent Orders Control Table (With Direct Rider Assign & Status Control) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#202124]">
              {t('admin.recent_orders')}
            </h2>
            <p className="text-xs text-slate-500">
              সরাসরি এখান থেকে অর্ডার যাচাই, রাইডার অ্যাসাইন এবং স্ট্যাটাস পরিবর্তন করুন
            </p>
          </div>

          <button
            onClick={() => navigate('/admin/orders')}
            className="text-xs font-bold text-[#FF6B1A] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>সব অর্ডার দেখুন</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-4">Order ID</th>
                <th className="py-3.5 px-4">Customer & Area</th>
                <th className="py-3.5 px-4">Items & Restaurant</th>
                <th className="py-3.5 px-4">Total & Commission</th>
                <th className="py-3.5 px-4">Assigned Rider</th>
                <th className="py-3.5 px-4">Order Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
              {recentOrders.length > 0 ? (
                recentOrders.map((order) => {
                  const comm = order.commission_amount ?? Math.round(order.subtotal * 0.12);
                  return (
                    <tr key={order.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-[#FF6B1A]">
                        {order.order_code}
                        <span className="block text-[10px] text-slate-400 font-normal">
                          {new Date(order.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-800">{order.customer_name}</div>
                        <div className="text-xs text-slate-500 font-mono">
                          {order.customer_phone}
                        </div>
                        <div className="text-[11px] text-slate-500">{order.delivery_area}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-xs font-semibold text-slate-800 line-clamp-1">
                          {order.items
                            .map((i) => `${i.quantity}× ${lang === 'bn' ? i.food_name_bn : i.food_name}`)
                            .join(', ')}
                        </div>
                        {order.items[0]?.restaurant_name && (
                          <div className="text-[11px] text-[#FF6B1A] font-medium">
                            🏪 {order.items[0].restaurant_name}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums">
                        <div className="font-bold text-slate-900">
                          {formatPrice(order.total_amount)}
                        </div>
                        <div className="text-[10px] text-emerald-700">
                          কমিশন: {formatPrice(comm)} • ডেলিভারি: {formatPrice(order.delivery_charge)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          value={order.assigned_rider_id || ''}
                          onChange={(e) => Store.assignRiderToOrder(order.id, e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-hidden focus:border-[#FF6B1A] cursor-pointer"
                        >
                          <option value="">-- রাইডার দিন --</option>
                          {riders.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name_bn} ({r.vehicle_type === 'bike' ? '🏍️' : '🚲'})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          value={order.status}
                          onChange={(e) =>
                            handleUpdateStatus(order.id, e.target.value as OrderStatus)
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-hidden focus:border-[#FF6B1A] cursor-pointer"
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
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400 text-xs">
                    এখনো কোনো অর্ডার আসেনি। কাস্টমার অর্ডার করলে সাথে সাথে এখানে দেখা যাবে।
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
