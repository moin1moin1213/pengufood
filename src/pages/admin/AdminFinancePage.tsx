import {
  Bike,
  Calendar,
  CheckCircle2,
  DollarSign,
  Download,
  FileText,
  Percent,
  Store as StoreIcon,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { Store, subscribeToStore } from '../../services/store';
import { Order, Restaurant, Rider } from '../../types';

type ReportPeriod = 'today' | 'week' | 'month' | 'all';

export const AdminFinancePage: React.FC = () => {
  const { lang, formatPrice } = useLanguage();
  const [period, setPeriod] = useState<ReportPeriod>('all');
  const [, setTick] = useState(0);

  useEffect(() => {
    const unsub = subscribeToStore(() => setTick((p) => p + 1));
    return () => unsub();
  }, []);

  const orders = Store.getOrders();
  const restaurants = Store.getRestaurants();
  const riders = Store.getRiders();

  const filteredOrders = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfWeek = startOfToday - 7 * 24 * 60 * 60 * 1000;
    const startOfMonth = startOfToday - 30 * 24 * 60 * 60 * 1000;

    return orders.filter((o) => {
      if (o.status === 'cancelled') return false;
      const t = new Date(o.created_at).getTime();
      if (period === 'today') return t >= startOfToday;
      if (period === 'week') return t >= startOfWeek;
      if (period === 'month') return t >= startOfMonth;
      return true;
    });
  }, [orders, period]);

  // Financial Aggregations
  const totalFoodSubtotal = filteredOrders.reduce((s, o) => s + o.subtotal, 0);
  const totalDeliveryCharge = filteredOrders.reduce((s, o) => s + o.delivery_charge, 0);
  const totalDiscounts = filteredOrders.reduce((s, o) => s + (o.discount_amount || 0), 0);
  const totalCustomerCodPayable = filteredOrders.reduce((s, o) => s + o.total_amount, 0);

  // Commission & Rider Payments
  const totalCommission = filteredOrders.reduce((s, o) => {
    if (typeof o.commission_amount === 'number') return s + o.commission_amount;
    return s + Math.round(o.subtotal * 0.12);
  }, 0);

  const totalRiderPayout = filteredOrders.reduce((s, o) => {
    if (typeof o.rider_payment === 'number') return s + o.rider_payment;
    return s + Math.max(25, Math.round(o.delivery_charge * 0.85));
  }, 0);

  const deliveryMargin = totalDeliveryCharge - totalRiderPayout;
  const netPlatformIncome = totalCommission + deliveryMargin - totalDiscounts;

  // COD Status Breakdown
  const codPendingAmount = filteredOrders
    .filter((o) => !o.payment_status || o.payment_status === 'pending')
    .reduce((s, o) => s + o.total_amount, 0);
  const codCollectedByRiders = filteredOrders
    .filter((o) => o.payment_status === 'collected')
    .reduce((s, o) => s + o.total_amount, 0);
  const codSettledToAdmin = filteredOrders
    .filter((o) => o.payment_status === 'settled')
    .reduce((s, o) => s + o.total_amount, 0);

  // Per-Restaurant Financial Breakdown
  const restaurantReports = useMemo(() => {
    return restaurants.map((rest) => {
      const rate = rest.commission_rate ?? 12;
      let orderCount = 0;
      let grossFoodSales = 0;

      filteredOrders.forEach((o) => {
        const restItems = o.items.filter(
          (it) =>
            it.restaurant_id === rest.id ||
            it.restaurant_name === rest.name ||
            it.restaurant_name === rest.name_bn
        );
        if (restItems.length > 0) {
          orderCount += 1;
          grossFoodSales += restItems.reduce((sum, it) => sum + it.total_price, 0);
        }
      });

      const commission = Math.round((grossFoodSales * rate) / 100);
      const netPayable = grossFoodSales - commission;

      return {
        restaurant: rest,
        rate,
        orderCount,
        grossFoodSales,
        commission,
        netPayable,
      };
    });
  }, [restaurants, filteredOrders]);

  // CSV Export Handler
  const handleDownloadCsv = () => {
    const headers = [
      'Order Code',
      'Date',
      'Customer',
      'Phone',
      'Subtotal (BDT)',
      'Delivery Charge (BDT)',
      'Discount (BDT)',
      'Total COD (BDT)',
      'Restaurant Commission (BDT)',
      'Rider Payment (BDT)',
      'Payment Status',
      'Order Status',
    ];
    const rows = filteredOrders.map((o) => [
      o.order_code,
      new Date(o.created_at).toLocaleDateString(),
      `"${o.customer_name}"`,
      o.customer_phone,
      o.subtotal,
      o.delivery_charge,
      o.discount_amount || 0,
      o.total_amount,
      o.commission_amount ?? Math.round(o.subtotal * 0.12),
      o.rider_payment ?? 35,
      o.payment_status || 'pending',
      o.status,
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `PenguFood_Finance_Report_${period}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="p-4 sm:p-8 space-y-6">
      {/* Header & Period Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#202124]">
            {lang === 'bn'
              ? 'ফাইন্যান্স ও রিপোর্ট (Finance & Reports)'
              : 'Finance, Commission & COD Reports'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            রেস্তোরাঁ কমিশন, রাইডার পেমেন্ট, কাস্টমার COD হিসাব ও দৈনিক/সাপ্তাহিক/মাসিক আর্থিক বিবরণী
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl shadow-2xs">
            {(
              [
                { id: 'today', label: 'আজকের (Daily)' },
                { id: 'week', label: 'সাপ্তাহিক (Weekly)' },
                { id: 'month', label: 'মাসিক (Monthly)' },
                { id: 'all', label: 'সব (All)' },
              ] as { id: ReportPeriod; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPeriod(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  period === tab.id
                    ? 'bg-[#FF6B1A] text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleDownloadCsv}
            className="px-3.5 py-2 rounded-xl bg-[#202124] hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#FF6B1A]" />
            <span>Download CSV</span>
          </button>
        </div>
      </div>

      {/* Top Financial KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>মোট কাস্টমার অর্ডার (COD)</span>
            <DollarSign className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 font-mono">
            {formatPrice(totalCustomerCodPayable)}
          </div>
          <p className="text-[11px] text-slate-500">
            খাবার: {formatPrice(totalFoodSubtotal)} • ডেলিভারি: {formatPrice(totalDeliveryCharge)}
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>রেস্তোরাঁ কমিশন আয়</span>
            <Percent className="w-4 h-4 text-[#FF6B1A]" />
          </div>
          <div className="text-2xl font-extrabold text-[#FF6B1A] font-mono">
            {formatPrice(totalCommission)}
          </div>
          <p className="text-[11px] text-slate-500">
            রেস্তোরাঁ পাবে: {formatPrice(Math.max(0, totalFoodSubtotal - totalCommission))}
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>রাইডার পেমেন্ট (Rider Payout)</span>
            <Bike className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-700 font-mono">
            {formatPrice(totalRiderPayout)}
          </div>
          <p className="text-[11px] text-slate-500">
            ডেলিভারি চার্জ থেকে রাইডারদের প্রাপ্য অংশ
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>পেঙ্গুফুড নিট আয় (Net Revenue)</span>
            <TrendingUp className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-extrabold text-purple-700 font-mono">
            {formatPrice(netPlatformIncome)}
          </div>
          <p className="text-[11px] text-slate-500">
            কমিশন + ডেলিভারি মার্জিন ({formatPrice(deliveryMargin)})
          </p>
        </div>
      </div>

      {/* COD Accounting Breakdown Bar */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-2xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Wallet className="w-4 h-4 text-[#FF6B1A]" />
            <span>ক্যাশ অন ডেলিভারি (COD) ও কাস্টমার পেমেন্ট হিসাব</span>
          </h3>
          <span className="text-xs font-mono text-slate-500">
            {filteredOrders.length}টি অর্ডারের হিসাব
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200/80">
            <span className="text-xs font-bold text-amber-900 block">
              ১. চলমান অর্ডারের বকেয়া COD (Pending Delivery)
            </span>
            <span className="text-xl font-extrabold text-amber-800 font-mono mt-1 block">
              {formatPrice(codPendingAmount)}
            </span>
            <span className="text-[11px] text-amber-700">
              ডেলিভারি সম্পন্ন হলে রাইডার সংগ্রহ করবেন
            </span>
          </div>

          <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200/80">
            <span className="text-xs font-bold text-blue-900 block">
              ২. রাইডারদের কাছে সংগৃহীত COD (In Rider Hand)
            </span>
            <span className="text-xl font-extrabold text-blue-800 font-mono mt-1 block">
              {formatPrice(codCollectedByRiders)}
            </span>
            <span className="text-[11px] text-blue-700">
              কাস্টমার পরিশোধ করেছেন, অ্যাডমিন বুঝে নেওয়ার অপেক্ষায়
            </span>
          </div>

          <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200/80">
            <span className="text-xs font-bold text-emerald-900 block">
              ৩. অ্যাডমিন ক্যাশে জমা (Settled COD)
            </span>
            <span className="text-xl font-extrabold text-emerald-800 font-mono mt-1 block">
              {formatPrice(codSettledToAdmin)}
            </span>
            <span className="text-[11px] text-emerald-700">
              রাইডার থেকে সম্পূর্ণ বুঝে নেওয়া হয়েছে
            </span>
          </div>
        </div>
      </div>

      {/* Restaurant Commission Breakdown Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <StoreIcon className="w-4 h-4 text-[#FF6B1A]" />
              <span>রেস্তোরাঁ কমিশন ও পেমেন্ট হিসাব (Restaurant Commission Report)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              প্রতিটি রেস্তোরাঁর মোট বিক্রি, নির্ধারিত কমিশন হার এবং রেস্তোরাঁর প্রাপ্য টাকা
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase">
                <th className="py-3 px-4">রেস্তোরাঁ (Restaurant)</th>
                <th className="py-3 px-4 text-right">মোট অর্ডার</th>
                <th className="py-3 px-4 text-right">মোট বিক্রি (Sales)</th>
                <th className="py-3 px-4 text-right">কমিশন হার (%)</th>
                <th className="py-3 px-4 text-right">পেঙ্গুফুড কমিশন</th>
                <th className="py-3 px-4 text-right">রেস্তোরাঁ পাবে (Net Payable)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {restaurantReports.length > 0 ? (
                restaurantReports.map((row) => (
                  <tr key={row.restaurant.id} className="hover:bg-slate-50/80">
                    <td className="py-3.5 px-4 font-bold text-slate-900">
                      {row.restaurant.name_bn || row.restaurant.name}
                      <span className="block text-[11px] font-normal text-slate-400">
                        {row.restaurant.address_bn || row.restaurant.address}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-700">
                      {row.orderCount}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900">
                      {formatPrice(row.grossFoodSales)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-[#FF6B1A] font-bold">
                      {row.rate}%
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-700">
                      {formatPrice(row.commission)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-extrabold text-slate-900">
                      {formatPrice(row.netPayable)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    কোনো রেস্তোরাঁ যুক্ত করা হয়নি।
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Rider Payment & COD Settlement Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Bike className="w-4 h-4 text-[#FF6B1A]" />
              <span>রাইডার পেমেন্ট ও COD সেটেলমেন্ট (Rider Earnings & COD)</span>
            </h3>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase">
                <th className="py-3 px-4">রাইডার (Rider)</th>
                <th className="py-3 px-4">যানবাহন</th>
                <th className="py-3 px-4 text-right">সম্পন্ন ডেলিভারি</th>
                <th className="py-3 px-4 text-right">রাইডার পেমেন্ট (আয়)</th>
                <th className="py-3 px-4 text-right">হাতে জমা COD</th>
                <th className="py-3 px-4 text-right">সেটেলকৃত COD</th>
                <th className="py-3 px-4 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {riders.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/80">
                  <td className="py-3.5 px-4 font-bold text-slate-900">
                    {r.name_bn || r.name}
                    <span className="block text-[11px] font-mono font-normal text-slate-400">
                      {r.phone}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    {r.vehicle_type === 'bike' ? '🏍️ বাইক' : '🚲 সাইকেল'}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-800">
                    {r.total_deliveries} টি
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-700">
                    {formatPrice(r.total_earnings)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-bold text-amber-700">
                    {formatPrice(r.cod_collected)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono text-slate-600">
                    {formatPrice(r.cod_settled)}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    {r.cod_collected > 0 ? (
                      <button
                        type="button"
                        onClick={() => Store.settleRiderCod(r.id)}
                        className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        COD বুঝে নিন
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-emerald-600 font-bold text-[11px]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>ক্লিয়ার</span>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
