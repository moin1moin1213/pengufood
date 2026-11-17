import {
  Banknote,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChefHat,
  Clock,
  CreditCard,
  Crown,
  Plus,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  UserCheck,
  Users,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import {
  QrPremiumClient,
  RestaurantQrBundleResponse,
} from '../../services/qrPremiumClient';
import {
  Order,
  Restaurant,
  RestaurantStaffMember,
  RestaurantStaffRole,
} from '../../types';

interface RestaurantQrReportsPanelProps {
  restaurant: Restaurant;
  bundle: RestaurantQrBundleResponse | null;
  deliveryOrders: Order[];
  activeRole: RestaurantStaffRole;
  onChangeActiveRole: (role: RestaurantStaffRole) => void;
  onRefreshBundle: () => void;
}

export const RestaurantQrReportsPanel: React.FC<RestaurantQrReportsPanelProps> = ({
  restaurant,
  bundle,
  deliveryOrders,
  activeRole,
  onChangeActiveRole,
  onRefreshBundle,
}) => {
  const { lang, formatPrice } = useLanguage();
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'all'>('monthly');

  // Staff creation form state
  const [staffName, setStaffName] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffPin, setStaffPin] = useState('1234');
  const [staffRole, setStaffRole] = useState<RestaurantStaffRole>('kitchen_staff');
  const [canManageTables, setCanManageTables] = useState(true);
  const [staffFeedback, setStaffFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isSubmittingStaff, setIsSubmittingStaff] = useState(false);

  const qrOrders = bundle?.qrOrders || [];
  const staffList: RestaurantStaffMember[] = bundle?.staff || [];

  const reportMetrics = useMemo(() => {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const isWithinPeriod = (iso: string) => {
      const ts = new Date(iso).getTime();
      if (isNaN(ts)) return false;
      if (period === 'daily') {
        const todayStr = new Date().toISOString().slice(0, 10);
        return iso.startsWith(todayStr);
      }
      if (period === 'weekly') return now - ts <= 7 * dayMs;
      if (period === 'monthly') return now - ts <= 30 * dayMs;
      return true;
    };

    const todayStr = new Date().toISOString().slice(0, 10);

    // Daily / Weekly / Monthly realized QR revenue (ONLY verified PAID non-cancelled orders)
    let dailyQrPaidSales = 0;
    let weeklyQrPaidSales = 0;
    let monthlyQrPaidSales = 0;

    qrOrders.forEach((o) => {
      if (o.preparation_status === 'cancelled' || o.payment_status !== 'paid') return;
      const ts = new Date(o.created_at).getTime();
      if (o.created_at.startsWith(todayStr)) dailyQrPaidSales += o.total_amount;
      if (now - ts <= 7 * dayMs) weeklyQrPaidSales += o.total_amount;
      if (now - ts <= 30 * dayMs) monthlyQrPaidSales += o.total_amount;
    });

    const filteredQr = qrOrders.filter((o) => isWithinPeriod(o.created_at));
    const totalQrOrders = filteredQr.length;
    const dineInOrders = filteredQr.filter((o) => o.order_type === 'dine_in').length;
    const takeawayOrders = filteredQr.filter((o) => o.order_type === 'takeaway').length;
    const cashPaymentsCount = filteredQr.filter(
      (o) => o.payment_method === 'cash_at_counter'
    ).length;
    const onlineBkashCount = filteredQr.filter(
      (o) => o.payment_method === 'bkash_online'
    ).length;

    const paidOrders = filteredQr.filter(
      (o) => o.payment_status === 'paid' && o.preparation_status !== 'cancelled'
    );
    const unpaidOrders = filteredQr.filter(
      (o) => o.payment_status !== 'paid' && o.preparation_status !== 'cancelled'
    );
    const cancelledOrders = filteredQr.filter((o) => o.preparation_status === 'cancelled');

    const realizedQrRevenue = paidOrders.reduce((s, o) => s + o.total_amount, 0);
    const pendingUnpaidAmount = unpaidOrders.reduce((s, o) => s + o.total_amount, 0);
    const cashRealizedRevenue = paidOrders
      .filter((o) => o.payment_method === 'cash_at_counter')
      .reduce((s, o) => s + o.total_amount, 0);
    const onlineBkashRealizedRevenue = paidOrders
      .filter((o) => o.payment_method === 'bkash_online')
      .reduce((s, o) => s + o.total_amount, 0);

    // PenguFood Regular Delivery Orders comparison (separate from QR sales)
    const filteredDelivery = deliveryOrders.filter((o) => isWithinPeriod(o.created_at));
    let deliveryGrossSales = 0;
    filteredDelivery.forEach((o) => {
      if (o.status === 'cancelled') return;
      o.items.forEach((it) => {
        if (!it.restaurant_id || it.restaurant_id === restaurant.id) {
          deliveryGrossSales += (it.unit_price || 0) * (it.quantity || 1);
        }
      });
    });
    const commissionRate = (restaurant.commission_rate ?? 12) / 100;
    const deliveryCommission = Math.round(deliveryGrossSales * commissionRate);
    const deliveryNetEarnings = Math.max(0, deliveryGrossSales - deliveryCommission);

    return {
      dailyQrPaidSales,
      weeklyQrPaidSales,
      monthlyQrPaidSales,
      totalQrOrders,
      dineInOrders,
      takeawayOrders,
      cashPaymentsCount,
      onlineBkashCount,
      paidCount: paidOrders.length,
      unpaidCount: unpaidOrders.length,
      cancelledCount: cancelledOrders.length,
      realizedQrRevenue,
      pendingUnpaidAmount,
      cashRealizedRevenue,
      onlineBkashRealizedRevenue,
      deliveryOrdersCount: filteredDelivery.filter((o) => o.status !== 'cancelled').length,
      deliveryGrossSales,
      deliveryCommission,
      deliveryNetEarnings,
      filteredQr,
    };
  }, [qrOrders, deliveryOrders, period, restaurant]);

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName.trim() || !staffPhone.trim()) return;
    setIsSubmittingStaff(true);
    setStaffFeedback(null);
    try {
      const res = await QrPremiumClient.manageStaff({
        restaurantId: restaurant.id,
        actorRole: activeRole,
        action: 'add',
        name: staffName.trim(),
        phone: staffPhone.trim(),
        pinCode: staffPin.trim() || '1234',
        role: staffRole,
        canManageTables: staffRole === 'manager' ? canManageTables : false,
      });
      setStaffFeedback({
        type: res.success ? 'success' : 'error',
        text: lang === 'bn' ? res.messageBn : res.messageEn,
      });
      if (res.success) {
        setStaffName('');
        setStaffPhone('');
        onRefreshBundle();
      }
    } finally {
      setIsSubmittingStaff(false);
    }
  };

  const handleDeleteStaff = async (staffId: string) => {
    const res = await QrPremiumClient.manageStaff({
      restaurantId: restaurant.id,
      actorRole: activeRole,
      action: 'delete',
      staffId,
    });
    setStaffFeedback({
      type: res.success ? 'success' : 'error',
      text: lang === 'bn' ? res.messageBn : res.messageEn,
    });
    if (res.success) onRefreshBundle();
  };

  return (
    <div className="p-4 space-y-5">
      {/* Header & Period Filter */}
      <div className="bg-white rounded-2xl border border-slate-100 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#FF6B1A]" />
            <h2 className="text-base sm:text-lg font-black text-[#202124]">
              {lang === 'bn'
                ? 'সেলস ও রিপোর্টস (QR বনাম ডেলিভারি)'
                : 'Sales & Reports (QR vs Delivery)'}
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'শুধুমাত্র ভেরিফাইড PAID অর্ডারগুলো প্রকৃত রেভিনিউ হিসেবে গণনা করা হয় • QR কমিশন ০%'
              : 'Only verified PAID orders count as realized revenue • 0% Commission on QR Orders'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start sm:self-auto">
          {(
            [
              { id: 'daily', label: lang === 'bn' ? 'আজকে' : 'Daily' },
              { id: 'weekly', label: lang === 'bn' ? 'সাপ্তাহিক' : 'Weekly' },
              { id: 'monthly', label: lang === 'bn' ? 'মাসিক' : 'Monthly' },
              { id: 'all', label: lang === 'bn' ? 'সব সময়' : 'All Time' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                period === p.id
                  ? 'bg-[#FF6B1A] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#202124]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Daily / Weekly / Monthly Realized QR Revenue Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-slate-100 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>{lang === 'bn' ? 'দৈনিক QR বিক্রি (Paid)' : 'Daily QR Sales (Paid)'}</span>
            <Calendar className="w-4 h-4 text-[#FF6B1A]" />
          </div>
          <p className="text-2xl font-black font-mono text-[#202124] mt-1">
            {formatPrice(reportMetrics.dailyQrPaidSales)}
          </p>
          <span className="text-[11px] font-bold text-emerald-600">
            {lang === 'bn' ? '১০০% রেস্তোরাঁর আয় (০% কমিশন)' : '100% Restaurant Revenue (0% Comm.)'}
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-slate-100 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>{lang === 'bn' ? 'সাপ্তাহিক QR বিক্রি (Paid)' : 'Weekly QR Sales (Paid)'}</span>
            <Calendar className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black font-mono text-[#202124] mt-1">
            {formatPrice(reportMetrics.weeklyQrPaidSales)}
          </p>
          <span className="text-[11px] font-bold text-slate-500">
            {lang === 'bn' ? 'গত ৭ দিনের ভেরিফাইড পেইড অর্ডার' : 'Verified paid orders (Last 7 days)'}
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-slate-100 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>{lang === 'bn' ? 'মাসিক QR বিক্রি (Paid)' : 'Monthly QR Sales (Paid)'}</span>
            <Crown className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-black font-mono text-[#202124] mt-1">
            {formatPrice(reportMetrics.monthlyQrPaidSales)}
          </p>
          <span className="text-[11px] font-bold text-amber-600">
            {lang === 'bn' ? 'গত ৩০ দিনের ভেরিফাইড পেইড অর্ডার' : 'Verified paid orders (Last 30 days)'}
          </span>
        </div>
      </div>

      {/* Side-by-Side Comparison: QR Sales (0% Commission) vs PenguFood Delivery Sales */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Card A: QR Ordering Sales Breakdown */}
        <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <QrCode className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-[#202124]">
                  {lang === 'bn' ? 'QR অর্ডারিং রেভিনিউ (০% কমিশন)' : 'QR Ordering Revenue (0% Fee)'}
                </h3>
                <p className="text-[11px] text-emerald-700 font-bold">
                  {lang === 'bn' ? 'ডাইন-ইন ও টেকঅ্যাওয়ে' : 'Dine-in & Takeaway'}
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-black border border-emerald-200">
              0% Commission
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-slate-500 block">
                {lang === 'bn' ? 'মোট QR অর্ডার' : 'Total QR Orders'}
              </span>
              <span className="text-base font-black font-mono text-[#202124]">
                {reportMetrics.totalQrOrders}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-slate-500 block">
                {lang === 'bn' ? 'ডাইন-ইন (Dine-in)' : 'Dine-in Orders'}
              </span>
              <span className="text-base font-black font-mono text-indigo-700">
                {reportMetrics.dineInOrders}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-slate-500 block">
                {lang === 'bn' ? 'টেকঅ্যাওয়ে (Takeaway)' : 'Takeaway Orders'}
              </span>
              <span className="text-base font-black font-mono text-amber-700">
                {reportMetrics.takeawayOrders}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
              <span className="text-emerald-800 font-semibold block">
                {lang === 'bn' ? 'পেইড অর্ডার (PAID)' : 'Paid Orders'}
              </span>
              <span className="text-base font-black font-mono text-emerald-700">
                {reportMetrics.paidCount}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200">
              <span className="text-amber-800 font-semibold block">
                {lang === 'bn' ? 'আনপেইড (UNPAID)' : 'Unpaid Orders'}
              </span>
              <span className="text-base font-black font-mono text-amber-700">
                {reportMetrics.unpaidCount}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-rose-50/70 border border-rose-200">
              <span className="text-rose-800 font-semibold block">
                {lang === 'bn' ? 'বাতিল (Cancelled)' : 'Cancelled Orders'}
              </span>
              <span className="text-base font-black font-mono text-rose-700">
                {reportMetrics.cancelledCount}
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600 flex items-center gap-1.5">
                <Banknote className="w-3.5 h-3.5 text-emerald-600" />
                {lang === 'bn'
                  ? `ক্যাশ অ্যাট কাউন্টার (${reportMetrics.cashPaymentsCount}টি)`
                  : `Cash at Counter (${reportMetrics.cashPaymentsCount})`}
              </span>
              <span className="font-mono font-bold text-[#202124]">
                {formatPrice(reportMetrics.cashRealizedRevenue)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600 flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-pink-600" />
                {lang === 'bn'
                  ? `অনলাইন বিকাশ পেমেন্ট (${reportMetrics.onlineBkashCount}টি)`
                  : `Online bKash Payment (${reportMetrics.onlineBkashCount})`}
              </span>
              <span className="font-mono font-bold text-[#202124]">
                {formatPrice(reportMetrics.onlineBkashRealizedRevenue)}
              </span>
            </div>
            <div className="flex items-center justify-between text-amber-700">
              <span>
                {lang === 'bn'
                  ? 'অপেক্ষমান ক্যাশ কালেকশন (Unpaid):'
                  : 'Pending Unpaid Counter Cash:'}
              </span>
              <span className="font-mono font-bold">
                {formatPrice(reportMetrics.pendingUnpaidAmount)}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-sm font-black text-emerald-700">
              <span>
                {lang === 'bn'
                  ? 'নিট ভেরিফাইড QR রেভিনিউ (১০০%):'
                  : 'Net Realized QR Revenue (100%):'}
              </span>
              <span className="font-mono">{formatPrice(reportMetrics.realizedQrRevenue)}</span>
            </div>
          </div>
        </div>

        {/* Card B: Regular PenguFood Home Delivery Sales Breakdown */}
        <div className="bg-white rounded-2xl border border-orange-200 p-4 shadow-xs space-y-3 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-orange-100 text-[#FF6B1A] flex items-center justify-center">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-[#202124]">
                    {lang === 'bn'
                      ? 'হোম ডেলিভারি রেভিনিউ (PenguFood)'
                      : 'Home Delivery Revenue (PenguFood)'}
                  </h3>
                  <p className="text-[11px] text-slate-500 font-semibold">
                    {lang === 'bn'
                      ? 'রাইডার ও ডেলিভারি জোন ভিত্তিক অর্ডার'
                      : 'Rider & Delivery Zone orders'}
                  </p>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-orange-50 text-[#FF6B1A] text-xs font-black border border-orange-200">
                {restaurant.commission_rate ?? 12}% Comm.
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-500 block">
                  {lang === 'bn' ? 'ডেলিভারি অর্ডার সংখ্যা' : 'Delivery Orders'}
                </span>
                <span className="text-lg font-black font-mono text-[#202124]">
                  {reportMetrics.deliveryOrdersCount}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-slate-500 block">
                  {lang === 'bn' ? 'গ্রস ডেলিভারি বিক্রি' : 'Gross Delivery Sales'}
                </span>
                <span className="text-lg font-black font-mono text-[#202124]">
                  {formatPrice(reportMetrics.deliveryGrossSales)}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-slate-600">
              <span>
                {lang === 'bn'
                  ? `প্ল্যাটফর্ম কমিশন (${restaurant.commission_rate ?? 12}%):`
                  : `Platform Commission (${restaurant.commission_rate ?? 12}%):`}
              </span>
              <span className="font-mono font-bold text-rose-600">
                -{formatPrice(reportMetrics.deliveryCommission)}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-sm font-black text-[#FF6B1A]">
              <span>
                {lang === 'bn' ? 'নিট ডেলিভারি আয়:' : 'Net Delivery Earnings:'}
              </span>
              <span className="font-mono">{formatPrice(reportMetrics.deliveryNetEarnings)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Role-Based Access Control (RBAC) & Staff Management Section */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-[#202124]">
                {lang === 'bn'
                  ? 'স্টাফ ও রোল-বেইজড অ্যাক্সেস কন্ট্রোল (RBAC)'
                  : 'Staff & Role-Based Access Control (RBAC)'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {lang === 'bn'
                  ? 'Owner (পূর্ণ নিয়ন্ত্রণ) • Manager (অর্ডার, কিচেন, রিপোর্ট, টেবিল) • Kitchen Staff (শুধুমাত্র কিচেন প্যানেল)'
                  : 'Owner (Full Access) • Manager (Orders, Kitchen, Reports, Tables) • Kitchen Staff (Kitchen Panel Only)'}
              </p>
            </div>
          </div>

          {/* Active Session Role Switcher */}
          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
            {(
              [
                { id: 'owner', label: lang === 'bn' ? 'মালিক (Owner)' : 'Owner' },
                { id: 'manager', label: lang === 'bn' ? 'ম্যানেজার' : 'Manager' },
                { id: 'kitchen_staff', label: lang === 'bn' ? 'কিচেন স্টাফ' : 'Kitchen Staff' },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onChangeActiveRole(r.id)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer ${
                  activeRole === r.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* Permission Matrix Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
            <div className="flex items-center gap-1.5 font-extrabold text-slate-900">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Restaurant Owner</span>
            </div>
            <p className="text-[11px] text-slate-600">
              {lang === 'bn'
                ? 'মেন্যু মূল্য, QR সাবস্ক্রিপশন, পেমেন্ট অনুমোদন, টেবিল, কিচেন ও সেটিংস—সকল মডিউলে পূর্ণ নিয়ন্ত্রণ।'
                : 'Full access to menu prices, QR subscription, payment approval, tables, kitchen & settings.'}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
            <div className="flex items-center gap-1.5 font-extrabold text-slate-900">
              <UserCheck className="w-4 h-4 text-indigo-600" />
              <span>Restaurant Manager</span>
            </div>
            <p className="text-[11px] text-slate-600">
              {lang === 'bn'
                ? 'অর্ডার, কিচেন ডিসপ্লে, কাউন্টার ক্যাশ কনফার্মেশন, সেলস রিপোর্ট এবং টেবিল পরিচালনা।'
                : 'Manage orders, KDS, Cash at Counter confirmation, sales reports & tables.'}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
            <div className="flex items-center gap-1.5 font-extrabold text-slate-900">
              <ChefHat className="w-4 h-4 text-[#FF6B1A]" />
              <span>Kitchen Staff</span>
            </div>
            <p className="text-[11px] text-slate-600">
              {lang === 'bn'
                ? 'শুধুমাত্র কিচেন প্যানেলে খাবার প্রস্তুত স্ট্যাটাস আপডেট। মূল্য, সেটিংস বা পেমেন্টে প্রবেশাধিকার নেই।'
                : 'Kitchen Panel only. No access to food prices, restaurant settings, payment approvals, or subscriptions.'}
            </p>
          </div>
        </div>

        {staffFeedback && (
          <div
            className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 ${
              staffFeedback.type === 'success'
                ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border border-rose-200 text-rose-700'
            }`}
          >
            {staffFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{staffFeedback.text}</span>
          </div>
        )}

        {/* Add Staff Form (Owner Only) */}
        {activeRole === 'owner' && (
          <form
            onSubmit={handleAddStaff}
            className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end"
          >
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                {lang === 'bn' ? 'স্টাফের নাম *' : 'Staff Name *'}
              </label>
              <input
                type="text"
                required
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder={lang === 'bn' ? 'যেমন: করিম মিয়া' : 'e.g. Karim Mia'}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                {lang === 'bn' ? 'মোবাইল নম্বর *' : 'Mobile Number *'}
              </label>
              <input
                type="tel"
                required
                value={staffPhone}
                onChange={(e) => setStaffPhone(e.target.value)}
                placeholder="017XXXXXXXX"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                {lang === 'bn' ? 'রোল (Role)' : 'Role'}
              </label>
              <select
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value as RestaurantStaffRole)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold"
              >
                <option value="kitchen_staff">Kitchen Staff</option>
                <option value="manager">Restaurant Manager</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                {lang === 'bn' ? 'পিন কোড' : 'PIN Code'}
              </label>
              <input
                type="text"
                maxLength={6}
                value={staffPin}
                onChange={(e) => setStaffPin(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={isSubmittingStaff}
              className="py-2 px-4 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'bn' ? 'স্টাফ যুক্ত করুন' : 'Add Staff'}</span>
            </button>
          </form>
        )}

        {/* Staff List */}
        <div className="divide-y divide-slate-100">
          {staffList.map((st) => (
            <div key={st.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                    st.role === 'owner'
                      ? 'bg-emerald-100 text-emerald-800'
                      : st.role === 'manager'
                      ? 'bg-indigo-100 text-indigo-800'
                      : 'bg-orange-100 text-[#FF6B1A]'
                  }`}
                >
                  {st.role.replace('_', ' ')}
                </span>
                <div>
                  <p className="font-bold text-[#202124]">{st.name}</p>
                  <p className="text-[11px] text-slate-400 font-mono">{st.phone}</p>
                </div>
              </div>
              {activeRole === 'owner' && st.role !== 'owner' && (
                <button
                  type="button"
                  onClick={() => handleDeleteStaff(st.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                  title="Delete Staff"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
