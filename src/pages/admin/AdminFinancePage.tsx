import {
  Banknote,
  Bike,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  DollarSign,
  Download,
  Edit2,
  FileText,
  Percent,
  Settings2,
  Store as StoreIcon,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { AdminZiniPayTransactionsPanel } from '../../components/admin/AdminZiniPayTransactionsPanel';
import { Store, subscribeToStore } from '../../services/store';
import { Order, Restaurant, RestaurantPayoutRecord, Rider, RiderPayoutRecord } from '../../types';
import { exportPayoutReportToPdf } from '../../utils/pdfExport';

type FinanceSectionTab = 'zinipay_payments' | 'overview' | 'rider_payouts' | 'ledger';
type ReportPeriod = 'today' | 'week' | 'month' | 'all';
type LedgerFilter = 'all' | 'restaurant_payout' | 'rider_payment' | 'cod_settlement';

export const AdminFinancePage: React.FC = () => {
  const { lang, formatPrice } = useLanguage();
  const [activeTab, setActiveTab] = useState<FinanceSectionTab>('zinipay_payments');
  const [period, setPeriod] = useState<ReportPeriod>('all');
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('all');
  const [selectedRiderFilter, setSelectedRiderFilter] = useState<string>('all');
  const [expandedRiderId, setExpandedRiderId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [, setTick] = useState(0);

  // Settle Pending Restaurant Payout Request Inline State
  const [trxInputs, setTrxInputs] = useState<Record<string, string>>({});

  // Direct Restaurant Payout Modal State
  const [payingRestaurant, setPayingRestaurant] = useState<{
    restaurant: Restaurant;
    dueAmount: number;
  } | null>(null);
  const [restPayoutAmount, setRestPayoutAmount] = useState('');
  const [restPayoutMethod, setRestPayoutMethod] = useState<'bkash' | 'nagad' | 'rocket' | 'bank'>(
    'bkash'
  );
  const [restPayoutAccount, setRestPayoutAccount] = useState('');
  const [restPayoutTrx, setRestPayoutTrx] = useState('');
  const [restPayoutNote, setRestPayoutNote] = useState('');

  // Rider Payout Modal State (with Payment Date)
  const [payingRider, setPayingRider] = useState<{
    rider: Rider;
    dueAmount: number;
    calculatedTotalEarnings: number;
  } | null>(null);
  const [riderPayoutAmount, setRiderPayoutAmount] = useState('');
  const [riderPayoutDate, setRiderPayoutDate] = useState(
    () => new Date().toISOString().split('T')[0]
  );
  const [riderPayoutMethod, setRiderPayoutMethod] = useState<
    'cash' | 'bkash' | 'nagad' | 'rocket' | 'bank'
  >('cash');
  const [riderPayoutTrx, setRiderPayoutTrx] = useState('');
  const [riderPayoutNote, setRiderPayoutNote] = useState('');

  // Rider Commission Settings Modal State
  const [editingCommissionRider, setEditingCommissionRider] = useState<Rider | null>(null);
  const [riderBaseFeeInput, setRiderBaseFeeInput] = useState('30');
  const [riderCommPctInput, setRiderCommPctInput] = useState('85');

  // Restaurant Commission Settings Modal State
  const [editingCommissionRest, setEditingCommissionRest] = useState<Restaurant | null>(null);
  const [restCommissionInput, setRestCommissionInput] = useState('12');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4500);
  };

  useEffect(() => {
    const unsub = subscribeToStore(() => setTick((p) => p + 1));
    return () => unsub();
  }, []);

  const orders = Store.getOrders();
  const restaurants = Store.getRestaurants();
  const riders = Store.getRiders();
  const restaurantPayouts = Store.getRestaurantPayouts();
  const riderPayouts = Store.getRiderPayouts();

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
    .filter(
      (o) => !o.payment_status || o.payment_status === 'unpaid' || o.payment_status === 'pending'
    )
    .reduce((s, o) => s + o.total_amount, 0);
  const codCollectedByRiders = filteredOrders
    .filter((o) => o.payment_status === 'collected')
    .reduce((s, o) => s + o.total_amount, 0);
  const codSettledToAdmin = filteredOrders
    .filter((o) => o.payment_status === 'settled')
    .reduce((s, o) => s + o.total_amount, 0);

  // Pending Restaurant Payout Requests
  const pendingRestaurantRequests = useMemo(
    () =>
      restaurantPayouts.filter(
        (p) => p.status === 'pending' || p.status === 'processing'
      ),
    [restaurantPayouts]
  );

  // Per-Restaurant Financial & Payout Breakdown
  const restaurantReports = useMemo(() => {
    const allDeliveredOrders = orders.filter((o) => o.status === 'delivered');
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

      let allTimeDeliveredGross = 0;
      allDeliveredOrders.forEach((o) => {
        const restItems = o.items.filter(
          (it) =>
            it.restaurant_id === rest.id ||
            it.restaurant_name === rest.name ||
            it.restaurant_name === rest.name_bn
        );
        allTimeDeliveredGross += restItems.reduce((sum, it) => sum + it.total_price, 0);
      });
      const allTimeCommission = Math.round((allTimeDeliveredGross * rate) / 100);
      const allTimeNetEarned = Math.max(0, allTimeDeliveredGross - allTimeCommission);

      const commission = Math.round((grossFoodSales * rate) / 100);
      const netPayable = Math.max(0, grossFoodSales - commission);

      const restPayoutRecords = restaurantPayouts.filter((p) => p.restaurant_id === rest.id);
      const settledPaid = restPayoutRecords
        .filter((p) => p.status === 'settled')
        .reduce((sum, p) => sum + p.amount, 0);
      const pendingRequested = restPayoutRecords
        .filter((p) => p.status === 'pending' || p.status === 'processing')
        .reduce((sum, p) => sum + p.amount, 0);

      const basePayableForDue = Math.max(allTimeNetEarned, netPayable);
      const dueBalance = Math.max(0, basePayableForDue - settledPaid);

      return {
        restaurant: rest,
        rate,
        orderCount,
        grossFoodSales,
        commission,
        netPayable,
        settledPaid,
        pendingRequested,
        dueBalance,
      };
    });
  }, [restaurants, filteredOrders, orders, restaurantPayouts]);

  // Detailed Per-Rider Delivery Commission, Total Earnings & Payment Dates Analytics
  const riderCommissionReports = useMemo(() => {
    return riders.map((rider) => {
      const baseFee = rider.per_delivery_fee || 30;
      const commPct = rider.commission_percent ?? 85;

      // All delivered orders assigned to this rider
      const allRiderDeliveredOrders = orders.filter(
        (o) =>
          o.status === 'delivered' &&
          (o.assigned_rider_id === rider.id ||
            (o.assigned_rider_phone && o.assigned_rider_phone === rider.phone))
      );

      // Period-filtered delivered orders assigned to this rider
      const periodRiderOrders = filteredOrders.filter(
        (o) =>
          o.status === 'delivered' &&
          (o.assigned_rider_id === rider.id ||
            (o.assigned_rider_phone && o.assigned_rider_phone === rider.phone))
      );

      const computeOrderCommission = (o: Order) => {
        if (typeof o.rider_payment === 'number' && o.rider_payment > 0) {
          return o.rider_payment;
        }
        const pctShare = Math.round(((o.delivery_charge || 0) * commPct) / 100);
        return Math.max(baseFee, pctShare);
      };

      const orderBreakdown = allRiderDeliveredOrders.map((o) => {
        const riderCommission = computeOrderCommission(o);
        const platformShare = Math.max(0, (o.delivery_charge || 0) - riderCommission);
        return {
          order: o,
          deliveryCharge: o.delivery_charge || 0,
          riderCommission,
          platformShare,
        };
      });

      const periodCommissionEarned = periodRiderOrders.reduce(
        (sum, o) => sum + computeOrderCommission(o),
        0
      );
      const allTimeOrderCommissionSum = orderBreakdown.reduce(
        (sum, item) => sum + item.riderCommission,
        0
      );
      const totalDeliveryChargeCollected = orderBreakdown.reduce(
        (sum, item) => sum + item.deliveryCharge,
        0
      );

      // Total earnings per rider (highest of stored total_earnings or calculated order commissions)
      const totalCalculatedEarnings = Math.max(
        rider.total_earnings || 0,
        allTimeOrderCommissionSum
      );

      // Payout records for this rider (only 'rider_payment' entries count toward commission payouts)
      const paymentRecords = riderPayouts
        .filter((p) => p.rider_id === rider.id && p.payout_type === 'rider_payment')
        .sort(
          (a, b) =>
            new Date(b.payment_date || b.created_at).getTime() -
            new Date(a.payment_date || a.created_at).getTime()
        );

      const codSettlementRecords = riderPayouts.filter(
        (p) => p.rider_id === rider.id && p.payout_type === 'cod_settlement'
      );

      const ledgerPaidSum = paymentRecords.reduce((sum, p) => sum + p.amount, 0);
      const totalPaid = Math.max(rider.paid_earnings || 0, ledgerPaidSum);
      const dueBalance = Math.max(0, totalCalculatedEarnings - totalPaid);

      const lastPaymentRecord = paymentRecords[0] || null;
      const lastPaymentDate = lastPaymentRecord
        ? lastPaymentRecord.payment_date || lastPaymentRecord.created_at
        : null;

      const totalDeliveriesCount = Math.max(
        rider.total_deliveries || 0,
        allRiderDeliveredOrders.length
      );

      return {
        rider,
        baseFee,
        commPct,
        totalDeliveriesCount,
        periodDeliveriesCount: periodRiderOrders.length,
        totalDeliveryChargeCollected,
        periodCommissionEarned,
        totalCalculatedEarnings,
        totalPaid,
        dueBalance,
        lastPaymentDate,
        lastPaymentAmount: lastPaymentRecord?.amount || 0,
        orderBreakdown,
        paymentRecords,
        codSettlementRecords,
      };
    });
  }, [riders, orders, filteredOrders, riderPayouts]);

  // Total Payout KPI Totals
  const totalSettledRestaurantPayouts = useMemo(
    () =>
      restaurantPayouts
        .filter((p) => p.status === 'settled')
        .reduce((sum, p) => sum + p.amount, 0),
    [restaurantPayouts]
  );

  const totalDueRestaurantPayouts = useMemo(
    () => restaurantReports.reduce((sum, r) => sum + r.dueBalance, 0),
    [restaurantReports]
  );

  const totalCalculatedRiderEarningsAll = useMemo(
    () => riderCommissionReports.reduce((sum, r) => sum + r.totalCalculatedEarnings, 0),
    [riderCommissionReports]
  );

  const totalPaidToRiders = useMemo(
    () => riderCommissionReports.reduce((sum, r) => sum + r.totalPaid, 0),
    [riderCommissionReports]
  );

  const totalDueToRiders = useMemo(
    () => riderCommissionReports.reduce((sum, r) => sum + r.dueBalance, 0),
    [riderCommissionReports]
  );

  // Filtered Rider Payment Records for the Rider Payouts Tab
  const filteredRiderPaymentHistory = useMemo(() => {
    const onlyRiderPayments = riderPayouts.filter((p) => p.payout_type === 'rider_payment');
    if (selectedRiderFilter === 'all') return onlyRiderPayments;
    return onlyRiderPayments.filter((p) => p.rider_id === selectedRiderFilter);
  }, [riderPayouts, selectedRiderFilter]);

  // Unified Payout & Settlement History Ledger (Restaurant Payouts + Rider Payouts + COD Settlements)
  const unifiedLedger = useMemo(() => {
    const items: Array<{
      id: string;
      date: string;
      paymentDateLabel?: string;
      category: 'restaurant_payout' | 'rider_payment' | 'cod_settlement';
      recipientName: string;
      recipientSub: string;
      method: string;
      reference: string;
      amount: number;
      status: string;
      note?: string;
    }> = [];

    restaurantPayouts.forEach((rp: RestaurantPayoutRecord) => {
      const rest = restaurants.find((r) => r.id === rp.restaurant_id);
      items.push({
        id: rp.id,
        date: rp.settled_at || rp.created_at,
        paymentDateLabel: (rp.settled_at || rp.created_at).split('T')[0],
        category: 'restaurant_payout',
        recipientName: rest ? rest.name_bn || rest.name : rp.restaurant_id,
        recipientSub: `রেস্তোরাঁ পে-আউট • ${rp.account_details}`,
        method: rp.payout_method.toUpperCase(),
        reference: rp.reference_number || `#${rp.id.slice(-6).toUpperCase()}`,
        amount: rp.amount,
        status: rp.status,
        note: rp.admin_note,
      });
    });

    riderPayouts.forEach((rdp: RiderPayoutRecord) => {
      items.push({
        id: rdp.id,
        date: rdp.created_at,
        paymentDateLabel: rdp.payment_date || rdp.created_at.split('T')[0],
        category: rdp.payout_type,
        recipientName: rdp.rider_name,
        recipientSub:
          rdp.payout_type === 'rider_payment'
            ? `রাইডার ডেলিভারি কমিশন পে-আউট (${rdp.rider_phone})`
            : `রাইডার COD ক্যাশ জমা (${rdp.rider_phone})`,
        method: rdp.payout_method.toUpperCase(),
        reference: rdp.reference_number || `#${rdp.id.slice(-6).toUpperCase()}`,
        amount: rdp.amount,
        status: 'settled',
        note: rdp.admin_note,
      });
    });

    items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    if (ledgerFilter === 'all') return items;
    return items.filter((it) => it.category === ledgerFilter);
  }, [restaurantPayouts, riderPayouts, restaurants, ledgerFilter]);

  // Open Direct Restaurant Payout Modal
  const handleOpenPayRestaurant = (rest: Restaurant, dueAmount: number) => {
    setPayingRestaurant({ restaurant: rest, dueAmount });
    setRestPayoutAmount(dueAmount > 0 ? String(dueAmount) : '');
    setRestPayoutMethod(rest.payout_config?.type || 'bkash');
    setRestPayoutAccount(
      rest.payout_config?.account_number || rest.account_phone || ''
    );
    setRestPayoutTrx('');
    setRestPayoutNote('');
  };

  const handleConfirmDirectRestaurantPayout = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingRestaurant) return;
    const amt = Math.round(Number(restPayoutAmount) || 0);
    if (amt <= 0) return;

    const rest = payingRestaurant.restaurant;
    Store.recordDirectRestaurantPayout({
      restaurant_id: rest.id,
      amount: amt,
      payout_method: restPayoutMethod,
      account_details: `${restPayoutMethod.toUpperCase()}: ${restPayoutAccount || rest.account_phone || 'N/A'}`,
      reference_number: restPayoutTrx.trim() || undefined,
      admin_note: restPayoutNote.trim() || 'অ্যাডমিন প্যানেল থেকে পরিশোধিত',
    });

    setPayingRestaurant(null);
    showToast(
      `"${rest.name_bn || rest.name}" রেস্তোরাঁকে ${formatPrice(amt)} পে-আউট সফলভাবে সম্পন্ন ও হিসাবভুক্ত হয়েছে!`
    );
  };

  // Open Rider Payout Modal
  const handleOpenPayRider = (
    rider: Rider,
    dueAmount: number,
    calculatedTotalEarnings?: number
  ) => {
    setPayingRider({
      rider,
      dueAmount,
      calculatedTotalEarnings: calculatedTotalEarnings ?? (rider.total_earnings || 0),
    });
    setRiderPayoutAmount(dueAmount > 0 ? String(dueAmount) : '');
    setRiderPayoutDate(new Date().toISOString().split('T')[0]);
    setRiderPayoutMethod('cash');
    setRiderPayoutTrx('');
    setRiderPayoutNote('');
  };

  const handleConfirmRiderPayout = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingRider) return;
    const amt = Math.round(Number(riderPayoutAmount) || 0);
    if (amt <= 0) return;

    const rider = payingRider.rider;
    Store.recordRiderPayout({
      rider_id: rider.id,
      amount: amt,
      payout_method: riderPayoutMethod,
      payment_date: riderPayoutDate,
      reference_number: riderPayoutTrx.trim() || undefined,
      admin_note: riderPayoutNote.trim() || 'রাইডার ডেলিভারি কমিশন পরিশোধ',
    });

    setPayingRider(null);
    showToast(
      `রাইডার "${rider.name_bn || rider.name}"-কে ${formatPrice(amt)} পে-আউট (তারিখ: ${riderPayoutDate}) সফলভাবে রেকর্ড করা হয়েছে!`
    );
  };

  // Open Rider Commission Settings Modal
  const handleOpenEditRiderCommission = (rider: Rider) => {
    setEditingCommissionRider(rider);
    setRiderBaseFeeInput(String(rider.per_delivery_fee || 30));
    setRiderCommPctInput(String(rider.commission_percent ?? 85));
  };

  const handleSaveRiderCommission = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCommissionRider) return;
    const fee = Math.max(10, Math.round(Number(riderBaseFeeInput) || 30));
    const pct = Math.min(100, Math.max(10, Math.round(Number(riderCommPctInput) || 85)));
    Store.updateRiderCommissionSettings(editingCommissionRider.id, fee, pct);
    showToast(
      `"${editingCommissionRider.name_bn || editingCommissionRider.name}" এর ডেলিভারি কমিশন (ন্যূনতম ৳${fee} / ${pct}%) আপডেট হয়েছে!`
    );
    setEditingCommissionRider(null);
  };

  // Open Restaurant Commission Settings Modal
  const handleOpenEditRestaurantCommission = (rest: Restaurant) => {
    setEditingCommissionRest(rest);
    setRestCommissionInput(String(rest.commission_rate ?? 12));
  };

  const handleSaveRestaurantCommission = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCommissionRest) return;
    const rate = Math.max(0, Math.min(100, Math.round(Number(restCommissionInput) || 0)));
    Store.setRestaurantCommission(editingCommissionRest.id, rate);
    showToast(
      `"${editingCommissionRest.name_bn || editingCommissionRest.name}" এর কমিশন রেট ${rate}% নির্ধারণ করা হয়েছে!`
    );
    setEditingCommissionRest(null);
  };

  // Settle Pending Request from Restaurant
  const handleSettleRequest = (req: RestaurantPayoutRecord) => {
    const trx = trxInputs[req.id]?.trim();
    Store.settleRestaurantPayout(req.id, trx);
    const rest = restaurants.find((r) => r.id === req.restaurant_id);
    showToast(
      `"${rest?.name_bn || rest?.name}" এর ${formatPrice(req.amount)} পে-আউট রিকোয়েস্ট পরিশোধিত হিসেবে রেকর্ড হয়েছে!`
    );
  };

  // Reject Pending Request from Restaurant
  const handleRejectRequest = (req: RestaurantPayoutRecord) => {
    Store.rejectRestaurantPayout(req.id, 'অ্যাডমিন কর্তৃক বাতিলকৃত');
    showToast('পে-আউট অনুরোধটি বাতিল করা হয়েছে।');
  };

  // CSV Export Handler (Orders + Payout Ledger)
  const handleDownloadCsv = () => {
    const headers = [
      'Payment Date',
      'Recorded Timestamp',
      'Transaction Type',
      'Recipient (Restaurant / Rider)',
      'Details',
      'Method',
      'Reference / TRX ID',
      'Amount (BDT)',
      'Status',
      'Note',
    ];
    const rows = unifiedLedger.map((item) => [
      item.paymentDateLabel || new Date(item.date).toISOString().split('T')[0],
      new Date(item.date).toLocaleString('bn-BD'),
      item.category === 'restaurant_payout'
        ? 'Restaurant Payout'
        : item.category === 'rider_payment'
        ? 'Rider Payout'
        : 'Rider COD Settlement',
      `"${item.recipientName}"`,
      `"${item.recipientSub}"`,
      item.method,
      item.reference,
      item.amount,
      item.status,
      `"${item.note || ''}"`,
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `PenguFood_Payout_And_Finance_Ledger_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Rider Payouts Dedicated CSV Export
  const handleDownloadRiderPayoutsCsv = () => {
    const headers = [
      'Rider Name',
      'Phone',
      'Vehicle',
      'Commission Rate',
      'Completed Deliveries',
      'Total Delivery Earnings (BDT)',
      'Total Paid (BDT)',
      'Due Balance (BDT)',
      'Last Payment Date',
    ];
    const rows = riderCommissionReports.map((r) => [
      `"${r.rider.name_bn || r.rider.name}"`,
      r.rider.phone,
      r.rider.vehicle_type,
      `"Min ${r.baseFee} BDT / ${r.commPct}%"`,
      r.totalDeliveriesCount,
      r.totalCalculatedEarnings,
      r.totalPaid,
      r.dueBalance,
      r.lastPaymentDate ? new Date(r.lastPaymentDate).toLocaleDateString('bn-BD') : 'Not Paid Yet',
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `PenguFood_Rider_Payouts_Report_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // PDF Export: Rider Payouts & Delivery Commission Report
  const handleDownloadRiderPayoutsPdf = () => {
    exportPayoutReportToPdf({
      filename: `PenguFood_Rider_Payouts_Report_${new Date().toISOString().split('T')[0]}.pdf`,
      reportTitle: 'রাইডার পে-আউট ও ডেলিভারি কমিশন রিপোর্ট (Rider Payouts Report)',
      reportSubtitle: 'প্রতিটি রাইডারের ডেলিভারি কমিশন, মোট অর্জিত আয়, পরিশোধিত টাকা ও পেমেন্ট তারিখের হিসাব',
      periodLabel: `রিপোর্ট সময়কাল: ${
        period === 'today'
          ? 'আজকের (Daily)'
          : period === 'week'
          ? 'সাপ্তাহিক (Weekly)'
          : period === 'month'
          ? 'মাসিক (Monthly)'
          : 'সব সময় (All Time)'
      }`,
      summaryCards: [
        {
          label: 'মোট রাইডার ও ডেলিভারি',
          value: `${riders.length} জন (${riderCommissionReports.reduce((s, r) => s + r.totalDeliveriesCount, 0)} টি)`,
          subtext: 'সক্রিয় ডেলিভারি ফ্লিট',
          accentColor: '#FF6B1A',
        },
        {
          label: 'রাইডারদের মোট অর্জিত আয়',
          value: formatPrice(totalCalculatedRiderEarningsAll),
          subtext: 'ডেলিভারি কমিশন বাবদ প্রাপ্য',
          accentColor: '#2563EB',
        },
        {
          label: 'মোট পরিশোধিত পে-আউট',
          value: formatPrice(totalPaidToRiders),
          subtext: `${riderPayouts.filter((p) => p.payout_type === 'rider_payment').length} বার পেমেন্ট সম্পন্ন`,
          accentColor: '#059669',
        },
        {
          label: 'রাইডারদের বকেয়া প্রাপ্য',
          value: formatPrice(totalDueToRiders),
          subtext: `হাতে COD ক্যাশ: ${formatPrice(riders.reduce((s, r) => s + (r.cod_collected || 0), 0))}`,
          accentColor: '#D97706',
        },
      ],
      sections: [
        {
          title: '১. রাইডার ভিত্তিক ডেলিভারি কমিশন ও পে-আউট সারসংক্ষেপ (Rider Earnings & Payout Summary)',
          headers: [
            'রাইডার ও ফোন',
            'কমিশন রেট',
            'ডেলিভারি',
            'মোট অর্জিত আয়',
            'পরিশোধিত (Paid)',
            'বকেয়া (Due)',
            'সর্বশেষ পেমেন্ট তারিখ',
          ],
          colAlignments: ['left', 'center', 'right', 'right', 'right', 'right', 'center'],
          rows: riderCommissionReports.map((r) => [
            `${r.rider.name_bn || r.rider.name} (${r.rider.phone})`,
            `ন্যূনতম ৳${r.baseFee} / ${r.commPct}%`,
            `${r.totalDeliveriesCount} টি`,
            formatPrice(r.totalCalculatedEarnings),
            formatPrice(r.totalPaid),
            formatPrice(r.dueBalance),
            r.lastPaymentDate
              ? new Date(r.lastPaymentDate).toLocaleDateString('bn-BD')
              : 'এখনো পেমেন্ট হয়নি',
          ]),
        },
        {
          title: '২. রাইডার পে-আউট ও পেমেন্ট তারিখের লগ (Rider Payment Dates & History)',
          headers: [
            'পেমেন্ট তারিখ',
            'রাইডারের নাম',
            'ফোন নম্বর',
            'পেমেন্ট মাধ্যম',
            'রেফারেন্স / TRX ID',
            'নোট',
            'পরিশোধিত টাকা',
          ],
          colAlignments: ['left', 'left', 'left', 'center', 'left', 'left', 'right'],
          rows: filteredRiderPaymentHistory.map((p) => [
            new Date(p.payment_date || p.created_at).toLocaleDateString('bn-BD'),
            p.rider_name,
            p.rider_phone,
            p.payout_method.toUpperCase(),
            p.reference_number || `#${p.id.slice(-6).toUpperCase()}`,
            p.admin_note || 'ডেলিভারি কমিশন পে-আউট',
            formatPrice(p.amount),
          ]),
        },
      ],
      footerNote: 'পেঙ্গুফুড অ্যাডমিন রাইডার পে-আউট ও কমিশন স্টেটমেন্ট।',
    });
    showToast('রাইডার পে-আউট ও কমিশন রিপোর্ট পিডিএফ (PDF) ডাউনলোড হয়েছে!');
  };

  // PDF Export: Full Finance, Restaurant Payouts, Rider Payouts & Ledger Report
  const handleDownloadFullPayoutsPdf = () => {
    exportPayoutReportToPdf({
      filename: `PenguFood_All_Payouts_And_Finance_${new Date().toISOString().split('T')[0]}.pdf`,
      reportTitle: 'সার্বিক ফাইন্যান্স, রেস্তোরাঁ ও রাইডার পে-আউট স্টেটমেন্ট',
      reportSubtitle: 'রেস্তোরাঁ কমিশন, রাইডার পে-আউট এবং সকল লেনদেনের পূর্ণাঙ্গ অডিট লেজার রিপোর্ট',
      periodLabel: `রিপোর্ট সময়কাল: ${
        period === 'today'
          ? 'আজকের (Daily)'
          : period === 'week'
          ? 'সাপ্তাহিক (Weekly)'
          : period === 'month'
          ? 'মাসিক (Monthly)'
          : 'সব সময় (All Time)'
      }`,
      summaryCards: [
        {
          label: 'মোট অর্ডার ভ্যালু (COD)',
          value: formatPrice(totalCustomerCodPayable),
          subtext: `${filteredOrders.length} টি অর্ডারের হিসাব`,
          accentColor: '#0F172A',
        },
        {
          label: 'রেস্তোরাঁ পে-আউট (পরিশোধিত)',
          value: formatPrice(totalSettledRestaurantPayouts),
          subtext: `বকেয়া পাওনা: ${formatPrice(totalDueRestaurantPayouts)}`,
          accentColor: '#FF6B1A',
        },
        {
          label: 'রাইডার পে-আউট (পরিশোধিত)',
          value: formatPrice(totalPaidToRiders),
          subtext: `বকেয়া পাওনা: ${formatPrice(totalDueToRiders)}`,
          accentColor: '#059669',
        },
        {
          label: 'পেঙ্গুফুড নিট আয়',
          value: formatPrice(netPlatformIncome),
          subtext: `কমিশন: ${formatPrice(totalCommission)}`,
          accentColor: '#7C3AED',
        },
      ],
      sections: [
        {
          title: '১. রেস্তোরাঁ কমিশন ও পে-আউট হিসাব (Restaurant Commission & Payouts)',
          headers: [
            'রেস্তোরাঁর নাম',
            'মোট অর্ডার',
            'মোট বিক্রি',
            'কমিশন (%)',
            'রেস্তোরাঁর নিট প্রাপ্য',
            'পরিশোধিত পে-আউট',
            'বকেয়া পাওনা (Due)',
          ],
          colAlignments: ['left', 'right', 'right', 'right', 'right', 'right', 'right'],
          rows: restaurantReports.map((r) => [
            r.restaurant.name_bn || r.restaurant.name,
            `${r.orderCount} টি`,
            formatPrice(r.grossFoodSales),
            `${formatPrice(r.commission)} (${r.rate}%)`,
            formatPrice(r.netPayable),
            formatPrice(r.settledPaid),
            formatPrice(r.dueBalance),
          ]),
        },
        {
          title: '২. রাইডার ডেলিভারি কমিশন ও পে-আউট হিসাব (Rider Delivery Commissions & Payouts)',
          headers: [
            'রাইডার ও ফোন',
            'কমিশন রেট',
            'ডেলিভারি',
            'মোট অর্জিত আয়',
            'পরিশোধিত (Paid)',
            'বকেয়া (Due)',
            'সর্বশেষ পেমেন্ট তারিখ',
          ],
          colAlignments: ['left', 'center', 'right', 'right', 'right', 'right', 'center'],
          rows: riderCommissionReports.map((r) => [
            `${r.rider.name_bn || r.rider.name} (${r.rider.phone})`,
            `ন্যূনতম ৳${r.baseFee} / ${r.commPct}%`,
            `${r.totalDeliveriesCount} টি`,
            formatPrice(r.totalCalculatedEarnings),
            formatPrice(r.totalPaid),
            formatPrice(r.dueBalance),
            r.lastPaymentDate
              ? new Date(r.lastPaymentDate).toLocaleDateString('bn-BD')
              : 'এখনো পেমেন্ট হয়নি',
          ]),
        },
        {
          title: '৩. রেস্তোরাঁ ও রাইডার পে-আউট হিস্ট্রি লেজার (Unified Payout Ledger)',
          headers: [
            'পেমেন্ট তারিখ',
            'প্রাপক (রেস্তোরাঁ / রাইডার)',
            'লেনদেনের ধরন',
            'মাধ্যম ও TRX ID',
            'স্ট্যাটাস',
            'টাকার পরিমাণ',
          ],
          colAlignments: ['left', 'left', 'left', 'left', 'center', 'right'],
          rows: unifiedLedger.map((item) => [
            item.paymentDateLabel
              ? new Date(item.paymentDateLabel).toLocaleDateString('bn-BD')
              : new Date(item.date).toLocaleDateString('bn-BD'),
            item.recipientName,
            item.category === 'restaurant_payout'
              ? 'রেস্তোরাঁ পে-আউট'
              : item.category === 'rider_payment'
              ? 'রাইডার পে-আউট'
              : 'রাইডার COD জমা',
            `${item.method} (${item.reference})`,
            item.status === 'settled' ? 'পরিশোধিত' : 'অপেক্ষমান',
            formatPrice(item.amount),
          ]),
        },
      ],
      footerNote: 'পেঙ্গুফুড অ্যাডমিন পূর্ণাঙ্গ ফাইন্যান্স ও পে-আউট স্টেটমেন্ট।',
    });
    showToast('পূর্ণাঙ্গ ফাইন্যান্স ও পে-আউট লেজার পিডিএফ (PDF) ডাউনলোড হয়েছে!');
  };

  // PDF Export: Single Rider Statement
  const handleDownloadSingleRiderPdf = (row: (typeof riderCommissionReports)[number]) => {
    exportPayoutReportToPdf({
      filename: `PenguFood_Rider_Statement_${row.rider.phone}_${new Date().toISOString().split('T')[0]}.pdf`,
      reportTitle: `রাইডার পে-আউট স্টেটমেন্ট — ${row.rider.name_bn || row.rider.name}`,
      reportSubtitle: `ফোন: ${row.rider.phone} • যানবাহন: ${row.rider.vehicle_type === 'bike' ? 'বাইক' : 'সাইকেল'} • কমিশন রেট: ন্যূনতম ৳${row.baseFee} / ${row.commPct}%`,
      periodLabel: `প্রস্তুতির তারিখ: ${new Date().toLocaleDateString('bn-BD')}`,
      summaryCards: [
        {
          label: 'সম্পন্ন ডেলিভারি',
          value: `${row.totalDeliveriesCount} টি`,
          subtext: `সংগৃহীত ডেলিভারি চার্জ: ${formatPrice(row.totalDeliveryChargeCollected)}`,
          accentColor: '#FF6B1A',
        },
        {
          label: 'মোট অর্জিত কমিশন',
          value: formatPrice(row.totalCalculatedEarnings),
          subtext: 'রাইডারের সর্বমোট আয়',
          accentColor: '#2563EB',
        },
        {
          label: 'মোট পরিশোধিত (Paid)',
          value: formatPrice(row.totalPaid),
          subtext: row.lastPaymentDate
            ? `সর্বশেষ: ${new Date(row.lastPaymentDate).toLocaleDateString('bn-BD')}`
            : 'এখনো পেমেন্ট হয়নি',
          accentColor: '#059669',
        },
        {
          label: 'বকেয়া প্রাপ্য (Due)',
          value: formatPrice(row.dueBalance),
          subtext: `হাতে COD: ${formatPrice(row.rider.cod_collected || 0)}`,
          accentColor: '#D97706',
        },
      ],
      sections: [
        {
          title: '১. পে-আউট ও পেমেন্ট তারিখের হিস্ট্রি (Recorded Payment Dates)',
          headers: ['পেমেন্ট তারিখ', 'পেমেন্ট মাধ্যম', 'রেফারেন্স / TRX ID', 'নোট', 'পরিশোধিত টাকা'],
          colAlignments: ['left', 'center', 'left', 'left', 'right'],
          rows: row.paymentRecords.map((p) => [
            new Date(p.payment_date || p.created_at).toLocaleDateString('bn-BD'),
            p.payout_method.toUpperCase(),
            p.reference_number || `#${p.id.slice(-6).toUpperCase()}`,
            p.admin_note || 'ডেলিভারি কমিশন পরিশোধ',
            formatPrice(p.amount),
          ]),
        },
        {
          title: '২. ডেলিভারি অর্ডার ভিত্তিক কমিশন হিসাব (Per-Order Delivery Commissions)',
          headers: ['অর্ডার নম্বর', 'তারিখ', 'কাস্টমার', 'ডেলিভারি চার্জ', 'রাইডার কমিশন'],
          colAlignments: ['left', 'left', 'left', 'right', 'right'],
          rows: row.orderBreakdown.map((item) => [
            `#${item.order.id.slice(-6).toUpperCase()}`,
            new Date(item.order.created_at).toLocaleDateString('bn-BD'),
            item.order.customer_name,
            formatPrice(item.deliveryCharge),
            formatPrice(item.riderCommission),
          ]),
        },
      ],
    });
    showToast(`রাইডার "${row.rider.name_bn || row.rider.name}"-এর পে-আউট PDF ডাউনলোড হয়েছে!`);
  };

  // PDF Export: Single Restaurant Statement
  const handleDownloadSingleRestaurantPdf = (row: (typeof restaurantReports)[number]) => {
    const restPayoutList = restaurantPayouts.filter((p) => p.restaurant_id === row.restaurant.id);
    exportPayoutReportToPdf({
      filename: `PenguFood_Restaurant_Payout_${row.restaurant.id}_${new Date().toISOString().split('T')[0]}.pdf`,
      reportTitle: `রেস্তোরাঁ পে-আউট স্টেটমেন্ট — ${row.restaurant.name_bn || row.restaurant.name}`,
      reportSubtitle: `ঠিকানা: ${row.restaurant.address_bn || row.restaurant.address} • কমিশন হার: ${row.rate}%`,
      periodLabel: `প্রস্তুতির তারিখ: ${new Date().toLocaleDateString('bn-BD')}`,
      summaryCards: [
        {
          label: 'মোট খাবার বিক্রি',
          value: formatPrice(row.grossFoodSales),
          subtext: `মোট অর্ডার: ${row.orderCount} টি`,
          accentColor: '#0F172A',
        },
        {
          label: `প্ল্যাটফর্ম কমিশন (${row.rate}%)`,
          value: formatPrice(row.commission),
          subtext: 'পেঙ্গুফুড সার্ভিস চার্জ',
          accentColor: '#FF6B1A',
        },
        {
          label: 'পরিশোধিত পে-আউট',
          value: formatPrice(row.settledPaid),
          subtext: 'রেস্তোরাঁকে পরিশোধিত',
          accentColor: '#059669',
        },
        {
          label: 'বকেয়া পাওনা (Due)',
          value: formatPrice(row.dueBalance),
          subtext: 'বর্তমান উত্তোলনযোগ্য ব্যালেন্স',
          accentColor: '#D97706',
        },
      ],
      sections: [
        {
          title: 'রেস্তোরাঁ পে-আউট লেনদেন হিস্ট্রি (Payout Transaction History)',
          headers: ['তারিখ', 'মাধ্যম ও অ্যাকাউন্ট', 'TRX ID / রেফারেন্স', 'স্ট্যাটাস', 'টাকার পরিমাণ'],
          colAlignments: ['left', 'left', 'left', 'center', 'right'],
          rows: restPayoutList.map((p) => [
            new Date(p.settled_at || p.created_at).toLocaleDateString('bn-BD'),
            `${p.payout_method.toUpperCase()} (${p.account_details})`,
            p.reference_number || `#${p.id.slice(-6).toUpperCase()}`,
            p.status === 'settled' ? 'পরিশোধিত' : p.status === 'rejected' ? 'বাতিল' : 'অপেক্ষমান',
            formatPrice(p.amount),
          ]),
        },
      ],
    });
    showToast(`"${row.restaurant.name_bn || row.restaurant.name}"-এর পে-আউট PDF ডাউনলোড হয়েছে!`);
  };

  return (
    <div className="bg-[#F6F7FB] min-h-full p-4 sm:p-6 lg:p-8 space-y-5">
      {toastMsg && (
        <div className="fixed top-5 right-5 z-50 max-w-md bg-[#1E2026] text-white px-4 py-3 rounded-xl shadow-xl border border-slate-700 flex items-center gap-3 animate-in fade-in slide-in-from-top-2 duration-200">
          <Check className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold leading-relaxed">{toastMsg}</span>
          <button
            onClick={() => setToastMsg(null)}
            className="text-slate-400 hover:text-white ml-auto"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header & Period Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-[#1E2026]">
            {lang === 'bn' ? 'ফাইন্যান্স ও পে-আউট হিসাব' : 'Finance & Payouts'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'রেস্তোরাঁ ও রাইডারদের কমিশন, লেনদেন এবং পে-আউট রেজিস্টার'
              : 'Manage restaurant and rider payouts, commissions, and transaction logs'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {/* Period selector */}
          <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200/80 rounded-xl shadow-2xs">
            {(
              [
                { id: 'today', label: lang === 'bn' ? 'আজ' : 'Today' },
                { id: 'week', label: lang === 'bn' ? 'এই সপ্তাহ' : 'Week' },
                { id: 'month', label: lang === 'bn' ? 'এই মাস' : 'Month' },
                { id: 'all', label: lang === 'bn' ? 'সব' : 'All' },
              ] as { id: ReportPeriod; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPeriod(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  period === tab.id
                    ? 'bg-[#1E2026] text-white shadow-2xs'
                    : 'text-slate-600 hover:text-[#1E2026]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={
              activeTab === 'rider_payouts'
                ? handleDownloadRiderPayoutsPdf
                : handleDownloadFullPayoutsPdf
            }
            className="px-3.5 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer transition-all"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>PDF রিপোর্ট</span>
          </button>

          <button
            type="button"
            onClick={activeTab === 'rider_payouts' ? handleDownloadRiderPayoutsCsv : handleDownloadCsv}
            className="px-3.5 py-2 rounded-xl bg-[#1E2026] hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer transition-all"
          >
            <Download className="w-3.5 h-3.5 text-slate-300" />
            <span>CSV লেজার</span>
          </button>
        </div>
      </div>

      {/* Screen 12 Pastel KPI Cards + Recent Transactions Preview */}
      <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-2xs space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-[#ECFDF5] border border-emerald-100 p-4 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <DollarSign className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xl font-extrabold text-[#1E2026] font-mono tabular-nums truncate">
                {formatPrice(totalSettledRestaurantPayouts + totalPaidToRiders)}
              </div>
              <div className="text-xs font-semibold text-slate-600">Total Payouts</div>
            </div>
          </div>

          <div className="rounded-2xl bg-[#FFF7ED] border border-orange-100 p-4 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-full bg-[#FF6B1A] text-white flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xl font-extrabold text-[#1E2026] font-mono tabular-nums truncate">
                {formatPrice(totalDueRestaurantPayouts + totalDueToRiders)}
              </div>
              <div className="text-xs font-semibold text-amber-700 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
                <span>Pending</span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-[#ECFDF5] border border-emerald-100 p-4 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xl font-extrabold text-[#1E2026] font-mono tabular-nums truncate">
                {formatPrice(netPlatformIncome)}
              </div>
              <div className="text-xs font-semibold text-slate-600 truncate">
                Platform Net (COD {formatPrice(totalCustomerCodPayable)})
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-extrabold text-[#1E2026]">
              Recent Transactions
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('ledger')}
              className="text-xs font-bold text-[#FF6B1A] hover:underline cursor-pointer"
            >
              View All →
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {unifiedLedger.slice(0, 4).map((item) => (
              <div
                key={item.id}
                className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center font-bold shrink-0 ${
                      item.category === 'restaurant_payout'
                        ? 'bg-orange-50 text-[#FF6B1A]'
                        : item.category === 'rider_payment'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-blue-50 text-blue-700'
                    }`}
                  >
                    {item.recipientName.charAt(0)}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-[#1E2026] truncate">
                      {item.category === 'restaurant_payout'
                        ? `Restaurant Payout · ${item.recipientName}`
                        : item.category === 'rider_payment'
                        ? `Rider Payout · ${item.recipientName}`
                        : `COD Settlement · ${item.recipientName}`}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">{item.method}</div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold text-[#1E2026] font-mono tabular-nums">
                    {formatPrice(item.amount)}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                    {new Date(item.date).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </div>
                </div>
              </div>
            ))}
            {unifiedLedger.length === 0 && (
              <div className="py-4 text-center text-xs text-slate-400">
                এখনো কোনো পে-আউট লেনদেন রেকর্ড হয়নি।
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modern Segmented Navigation Tabs */}
      <div className="bg-white border border-slate-100 p-1.5 rounded-2xl flex items-center gap-1 overflow-x-auto no-scrollbar shadow-2xs">
        <button
          type="button"
          onClick={() => setActiveTab('zinipay_payments')}
          className={`flex-1 min-w-[165px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'zinipay_payments'
              ? 'bg-emerald-600 text-white shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Wallet className="w-3.5 h-3.5" />
          <span>ZiniPay পেমেন্ট ও রিফান্ড</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`flex-1 min-w-[140px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'overview'
              ? 'bg-white text-slate-900 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <StoreIcon className="w-3.5 h-3.5 text-[#FF6B1A]" />
          <span>রেস্তোরাঁ পে-আউট</span>
          {pendingRestaurantRequests.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-mono leading-none">
              {pendingRestaurantRequests.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('rider_payouts')}
          className={`flex-1 min-w-[140px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'rider_payouts'
              ? 'bg-white text-slate-900 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Bike className="w-3.5 h-3.5 text-blue-600" />
          <span>রাইডার কমিশন</span>
          {totalDueToRiders > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-mono leading-none">
              বকেয়া
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('ledger')}
          className={`flex-1 min-w-[140px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'ledger'
              ? 'bg-white text-slate-900 shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileText className="w-3.5 h-3.5 text-emerald-600" />
          <span>লেনদেন লেজার ({unifiedLedger.length})</span>
        </button>
      </div>

      {/* ===================================================================== */}
      {/* TAB 0: ZINIPAY ONLINE PAYMENTS, PRE-ORDERS, REFUNDS & COD SEPARATION  */}
      {/* ===================================================================== */}
      {activeTab === 'zinipay_payments' && (
        <AdminZiniPayTransactionsPanel onShowToast={showToast} />
      )}

      {/* ===================================================================== */}
      {/* TAB 2: RIDER PAYOUTS (রাইডার পে-আউট ও ডেলিভারি কমিশন ট্যাব)            */}
      {/* ===================================================================== */}
      {activeTab === 'rider_payouts' && (
        <div className="space-y-6">
          {/* Rider Payouts KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span className="truncate">মোট রাইডার</span>
                <Bike className="w-4 h-4 text-[#FF6B1A] shrink-0" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-slate-900 font-mono">
                {riders.length} জন
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                মোট ডেলিভারি:{' '}
                <strong className="text-slate-800">
                  {riderCommissionReports.reduce((s, r) => s + r.totalDeliveriesCount, 0)} টি
                </strong>
              </p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span className="truncate">মোট অর্জিত কমিশন</span>
                <Percent className="w-4 h-4 text-blue-600 shrink-0" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-blue-700 font-mono">
                {formatPrice(totalCalculatedRiderEarningsAll)}
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                নির্বাচিত সময়ে:{' '}
                <strong className="font-mono text-slate-700">
                  {formatPrice(
                    riderCommissionReports.reduce((s, r) => s + r.periodCommissionEarned, 0)
                  )}
                </strong>
              </p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span className="truncate">পরিশোধিত পে-আউট</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-emerald-700 font-mono">
                {formatPrice(totalPaidToRiders)}
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                মোট পেমেন্ট:{' '}
                <strong className="text-slate-700">
                  {riderPayouts.filter((p) => p.payout_type === 'rider_payment').length} বার
                </strong>
              </p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span className="truncate">বকেয়া প্রাপ্য</span>
                <Wallet className="w-4 h-4 text-amber-600 shrink-0" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-amber-700 font-mono">
                {formatPrice(totalDueToRiders)}
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                হাতে থাকা COD:{' '}
                <strong className="font-mono text-blue-700">
                  {formatPrice(riders.reduce((s, r) => s + (r.cod_collected || 0), 0))}
                </strong>
              </p>
            </div>
          </div>

          {/* Individual Rider Delivery Commissions, Total Earnings & Payment Dates Table */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Bike className="w-4 h-4 text-[#FF6B1A]" />
                  <span>
                    রাইডার ভিত্তিক ডেলিভারি কমিশন, মোট আয় ও পে-আউট তালিকা (Individual Rider Payouts)
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  প্রতিটি রাইডারের ডেলিভারি কমিশন রেট, অর্জিত মোট আয়, বকেয়া এবং সর্বশেষ পেমেন্টের তারিখ ট্র্যাক করুন
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase">
                    <th className="py-3 px-4">রাইডার (Rider)</th>
                    <th className="py-3 px-4 text-center">ডেলিভারি কমিশন রেট</th>
                    <th className="py-3 px-4 text-right">সম্পন্ন ডেলিভারি</th>
                    <th className="py-3 px-4 text-right">মোট অর্জিত আয় (Total Earnings)</th>
                    <th className="py-3 px-4 text-right">পরিশোধিত (Paid)</th>
                    <th className="py-3 px-4 text-right">বকেয়া প্রাপ্য (Due)</th>
                    <th className="py-3 px-4 text-center">সর্বশেষ পেমেন্টের তারিখ</th>
                    <th className="py-3 px-4 text-right">হাতে জমা COD</th>
                    <th className="py-3 px-4 text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {riderCommissionReports.length > 0 ? (
                    riderCommissionReports.map((row) => {
                      const isExpanded = expandedRiderId === row.rider.id;
                      return (
                        <React.Fragment key={row.rider.id}>
                          <tr className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3.5 px-4 font-bold text-slate-900">
                              <div className="flex items-center gap-2">
                                <span>{row.rider.name_bn || row.rider.name}</span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    row.rider.status === 'online'
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {row.rider.status === 'online' ? 'অনলাইন' : 'অফলাইন'}
                                </span>
                              </div>
                              <span className="block text-[11px] font-mono font-normal text-slate-400 mt-0.5">
                                {row.rider.phone} •{' '}
                                {row.rider.vehicle_type === 'bike' ? 'বাইক' : 'সাইকেল'}
                              </span>
                            </td>

                            <td className="py-3.5 px-4 text-center">
                              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200/80 text-[#FF6B1A] font-mono font-bold text-[11px]">
                                <span>
                                  ন্যূনতম {formatPrice(row.baseFee)} / {row.commPct}%
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditRiderCommission(row.rider)}
                                  title="কমিশন রেট পরিবর্তন করুন"
                                  className="text-slate-500 hover:text-slate-900 cursor-pointer ml-1"
                                >
                                  <Settings2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>

                            <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-800">
                              {row.totalDeliveriesCount} টি
                              {period !== 'all' && (
                                <span className="block text-[10px] text-slate-400 font-normal">
                                  এই সময়ে: {row.periodDeliveriesCount} টি
                                </span>
                              )}
                            </td>

                            <td className="py-3.5 px-4 text-right font-mono">
                              <span className="font-extrabold text-blue-700 text-sm">
                                {formatPrice(row.totalCalculatedEarnings)}
                              </span>
                              {period !== 'all' && (
                                <span className="block text-[10px] text-slate-400">
                                  এই সময়ে: {formatPrice(row.periodCommissionEarned)}
                                </span>
                              )}
                            </td>

                            <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-700">
                              {formatPrice(row.totalPaid)}
                            </td>

                            <td className="py-3.5 px-4 text-right font-mono font-extrabold text-amber-700">
                              {formatPrice(row.dueBalance)}
                            </td>

                            <td className="py-3.5 px-4 text-center">
                              {row.lastPaymentDate ? (
                                <div className="inline-flex flex-col items-center">
                                  <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono font-bold text-[11px] flex items-center gap-1">
                                    <Calendar className="w-3 h-3 text-emerald-600" />
                                    {new Date(row.lastPaymentDate).toLocaleDateString('bn-BD', {
                                      day: 'numeric',
                                      month: 'short',
                                      year: 'numeric',
                                    })}
                                  </span>
                                  <span className="text-[10px] text-slate-400 font-mono mt-0.5">
                                    সর্বশেষ: {formatPrice(row.lastPaymentAmount)}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-[11px] text-slate-400 italic">
                                  এখনো পেমেন্ট হয়নি
                                </span>
                              )}
                            </td>

                            <td className="py-3.5 px-4 text-right font-mono font-bold text-blue-700">
                              {formatPrice(row.rider.cod_collected || 0)}
                            </td>

                            <td className="py-3.5 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenPayRider(
                                      row.rider,
                                      row.dueBalance,
                                      row.totalCalculatedEarnings
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-[11px] font-extrabold cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                                >
                                  <Banknote className="w-3.5 h-3.5" />
                                  <span>পে-আউট দিন</span>
                                </button>

                                {row.rider.cod_collected > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      Store.settleRiderCod(row.rider.id);
                                      showToast(
                                        `রাইডার "${row.rider.name_bn || row.rider.name}" থেকে ${formatPrice(row.rider.cod_collected)} COD ক্যাশ বুঝে নেওয়া হয়েছে!`
                                      );
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    COD জমা নিন
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => handleDownloadSingleRiderPdf(row)}
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                                  title="এই রাইডারের পে-আউট পিডিএফ স্টেটমেন্ট ডাউনলোড করুন"
                                >
                                  <FileText className="w-3.5 h-3.5 text-[#FF6B1A]" />
                                  <span>PDF</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedRiderId(isExpanded ? null : row.rider.id)
                                  }
                                  className="px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                                  title="কমিশন ও পেমেন্ট বিস্তারিত দেখুন"
                                >
                                  <span>বিস্তারিত</span>
                                  {isExpanded ? (
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </td>
                          </tr>

                          {/* Expanded Per-Rider Delivery Commission Breakdown & Payment Dates History */}
                          {isExpanded && (
                            <tr className="bg-slate-50/90 border-b border-slate-200">
                              <td colSpan={9} className="p-4 sm:p-6">
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                                  {/* Left: Per-Order Delivery Commissions Breakdown */}
                                  <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-2xs">
                                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                                      <div>
                                        <h4 className="text-xs font-extrabold text-slate-900">
                                          অর্ডার ভিত্তিক ডেলিভারি কমিশন হিসাব ({row.orderBreakdown.length} টি ডেলিভারি)
                                        </h4>
                                        <p className="text-[11px] text-slate-500">
                                          কমিশন ফর্মুলা: কাস্টমার ডেলিভারি ফি-এর {row.commPct}% অথবা ন্যূনতম {formatPrice(row.baseFee)}
                                        </p>
                                      </div>
                                      <span className="text-xs font-mono font-extrabold text-blue-700">
                                        মোট: {formatPrice(row.totalCalculatedEarnings)}
                                      </span>
                                    </div>

                                    {row.orderBreakdown.length > 0 ? (
                                      <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 text-[11px]">
                                        {row.orderBreakdown.map((ob) => (
                                          <div
                                            key={ob.order.id}
                                            className="py-2 flex items-center justify-between gap-2"
                                          >
                                            <div>
                                              <span className="font-mono font-bold text-slate-900">
                                                #{ob.order.order_code}
                                              </span>
                                              <span className="text-slate-400 ml-2">
                                                {new Date(ob.order.created_at).toLocaleDateString(
                                                  'bn-BD'
                                                )}
                                              </span>
                                              <div className="text-slate-500">
                                                গ্রাহক: {ob.order.customer_name} • এরিয়া:{' '}
                                                {ob.order.delivery_area}
                                              </div>
                                            </div>
                                            <div className="text-right font-mono">
                                              <div className="font-extrabold text-emerald-700">
                                                কমিশন: +{formatPrice(ob.riderCommission)}
                                              </div>
                                              <div className="text-[10px] text-slate-400">
                                                ডেলিভারি চার্জ: {formatPrice(ob.deliveryCharge)}
                                              </div>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    ) : (
                                      <p className="text-xs text-slate-400 py-4 text-center">
                                        এই রাইডারের কোনো সম্পন্ন ডেলিভারি অর্ডার পাওয়া যায়নি। (ম্যানুয়াল মোট আয়:{' '}
                                        {formatPrice(row.totalCalculatedEarnings)})
                                      </p>
                                    )}
                                  </div>

                                  {/* Right: Rider Payment Dates & Payout History */}
                                  <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-2xs">
                                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                                      <div>
                                        <h4 className="text-xs font-extrabold text-slate-900">
                                          পরিশোধিত পে-আউট ও পেমেন্ট তারিখের তালিকা ({row.paymentRecords.length} বার)
                                        </h4>
                                        <p className="text-[11px] text-slate-500">
                                          রাইডারকে কবে, কত টাকা এবং কোন মাধ্যমে পরিশোধ করা হয়েছে তার রেকর্ড
                                        </p>
                                      </div>
                                      <span className="text-xs font-mono font-extrabold text-emerald-700">
                                        পরিশোধিত: {formatPrice(row.totalPaid)}
                                      </span>
                                    </div>

                                    {row.paymentRecords.length > 0 ? (
                                      <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 text-[11px]">
                                        {row.paymentRecords.map((rec) => (
                                          <div
                                            key={rec.id}
                                            className="py-2.5 flex items-center justify-between gap-2"
                                          >
                                            <div>
                                              <div className="flex items-center gap-2">
                                                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono font-bold">
                                                  পেমেন্ট তারিখ:{' '}
                                                  {new Date(
                                                    rec.payment_date || rec.created_at
                                                  ).toLocaleDateString('bn-BD', {
                                                    day: 'numeric',
                                                    month: 'short',
                                                    year: 'numeric',
                                                  })}
                                                </span>
                                                <span className="font-mono font-bold text-slate-700 uppercase">
                                                  {rec.payout_method}
                                                </span>
                                              </div>
                                              <div className="text-slate-500 mt-0.5">
                                                রেফারেন্স: <span className="font-mono">{rec.reference_number}</span>
                                                {rec.admin_note ? ` • ${rec.admin_note}` : ''}
                                              </div>
                                            </div>
                                            <div className="text-right font-mono">
                                              <span className="text-sm font-extrabold text-emerald-700">
                                                {formatPrice(rec.amount)}
                                              </span>
                                              <span className="block text-[10px] text-slate-400">
                                                রেকর্ড:{' '}
                                                {new Date(rec.created_at).toLocaleTimeString(
                                                  'bn-BD',
                                                  { hour: '2-digit', minute: '2-digit' }
                                                )}
                                              </span>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    ) : (
                                      <p className="text-xs text-slate-400 py-4 text-center">
                                        এই রাইডারকে এখনো কোনো পে-আউট প্রদান করা হয়নি।
                                      </p>
                                    )}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-400">
                        কোনো রাইডার নিবন্ধিত নেই।
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Dedicated Rider Payment Dates & Payout History Log */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#FF6B1A]" />
                  <span>রাইডার পেমেন্ট তারিখ ও পে-আউট রেজিস্টার (Rider Payment Dates Log)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  সকল রাইডারকে পরিশোধিত ডেলিভারি কমিশন ও পেমেন্ট তারিখের ক্রমানুযায়ী তালিকা
                </p>
              </div>

              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-slate-600">রাইডার ফিল্টার:</label>
                <select
                  value={selectedRiderFilter}
                  onChange={(e) => setSelectedRiderFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:outline-hidden focus:border-[#FF6B1A]"
                >
                  <option value="all">সকল রাইডার ({riders.length} জন)</option>
                  {riders.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name_bn || r.name} ({r.phone})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase">
                    <th className="py-3 px-4">পেমেন্টের তারিখ (Payment Date)</th>
                    <th className="py-3 px-4">রাইডারের নাম ও ফোন</th>
                    <th className="py-3 px-4">পেমেন্ট মাধ্যম</th>
                    <th className="py-3 px-4">রেফারেন্স / ভাউচার</th>
                    <th className="py-3 px-4">অ্যাডমিন নোট</th>
                    <th className="py-3 px-4 text-right">পরিশোধিত টাকা</th>
                    <th className="py-3 px-4 text-right">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredRiderPaymentHistory.length > 0 ? (
                    filteredRiderPaymentHistory.map((rec) => (
                      <tr key={rec.id} className="hover:bg-slate-50/80">
                        <td className="py-3.5 px-4 font-mono">
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[11px] inline-flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                            {new Date(rec.payment_date || rec.created_at).toLocaleDateString(
                              'bn-BD',
                              {
                                day: 'numeric',
                                month: 'long',
                                year: 'numeric',
                              }
                            )}
                          </span>
                          <span className="block text-[10px] text-slate-400 mt-0.5">
                            এন্ট্রি সময়: {new Date(rec.created_at).toLocaleString('bn-BD')}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-900">{rec.rider_name}</div>
                          <div className="text-[11px] font-mono text-slate-400">
                            {rec.rider_phone}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono font-bold uppercase text-slate-800">
                          {rec.payout_method}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-600">
                          {rec.reference_number || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">
                          {rec.admin_note || 'রাইডার ডেলিভারি কমিশন পরিশোধ'}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-extrabold text-emerald-700 text-sm">
                          {formatPrice(rec.amount)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              Store.deleteRiderPayout(rec.id);
                              setTick((p) => p + 1);
                              showToast('রাইডার পে-আউট রেকর্ড মুছে ফেলা হয়েছে।');
                            }}
                            className="p-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 transition-colors cursor-pointer"
                            title="পে-আউট রেকর্ড মুছুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        এখনো কোনো রাইডার পে-আউট রেকর্ড করা হয়নি। উপরের তালিকা থেকে &ldquo;পে-আউট দিন&rdquo; বাটনে ক্লিক করে পেমেন্ট রেকর্ড করুন।
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: OVERVIEW & RESTAURANT PAYOUTS                                  */}
      {/* ===================================================================== */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Top Financial KPI Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span className="truncate">কাস্টমার অর্ডার (COD)</span>
                <DollarSign className="w-4 h-4 text-blue-600 shrink-0" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-slate-900 font-mono">
                {formatPrice(totalCustomerCodPayable)}
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                খাবার: {formatPrice(totalFoodSubtotal)} • ডেলিভারি: {formatPrice(totalDeliveryCharge)}
              </p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span className="truncate">রেস্তোরাঁ পে-আউট</span>
                <StoreIcon className="w-4 h-4 text-[#FF6B1A] shrink-0" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-emerald-700 font-mono">
                {formatPrice(totalSettledRestaurantPayouts)}
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                বকেয়া: <strong className="text-amber-700 font-mono">{formatPrice(totalDueRestaurantPayouts)}</strong>
              </p>
            </div>

            <div
              onClick={() => setActiveTab('rider_payouts')}
              className="bg-white p-4 rounded-2xl border border-slate-200/90 hover:border-[#FF6B1A] transition-colors shadow-2xs space-y-1 cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span className="truncate">রাইডার পে-আউট</span>
                <Bike className="w-4 h-4 text-emerald-600 shrink-0" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-emerald-700 font-mono">
                {formatPrice(totalPaidToRiders)}
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                বকেয়া: <strong className="text-amber-700 font-mono">{formatPrice(totalDueToRiders)}</strong>
              </p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span className="truncate">প্ল্যাটফর্ম নিট আয়</span>
                <TrendingUp className="w-4 h-4 text-purple-600 shrink-0" />
              </div>
              <div className="text-xl sm:text-2xl font-bold text-purple-700 font-mono">
                {formatPrice(netPlatformIncome)}
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                কমিশন ও মার্জিন
              </p>
            </div>
          </div>

          {/* Pending Restaurant Payout Requests Alert Section */}
          {pendingRestaurantRequests.length > 0 && (
            <div className="bg-amber-50/90 border-2 border-amber-300 rounded-2xl p-5 space-y-4 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center">
                    <Clock className="w-5 h-5 animate-pulse" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-amber-950">
                      রেস্তোরাঁর অপেক্ষমান পে-আউট অনুরোধ ({pendingRestaurantRequests.length} টি)
                    </h3>
                    <p className="text-xs text-amber-800">
                      রেস্তোরাঁ পার্টনার পোর্টাল থেকে টাকা উত্তোলনের অনুরোধ পাঠিয়েছে। পেমেন্ট পাঠিয়ে TRX ID দিয়ে কনফার্ম করুন।
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pendingRestaurantRequests.map((req) => {
                  const rest = restaurants.find((r) => r.id === req.restaurant_id);
                  return (
                    <div
                      key={req.id}
                      className="bg-white p-4 rounded-xl border border-amber-200 space-y-3 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-sm font-extrabold text-slate-900">
                            {rest ? rest.name_bn || rest.name : req.restaurant_id}
                          </span>
                          <p className="text-xs font-mono font-bold text-[#FF6B1A] mt-0.5">
                            চ্যানেল: {req.payout_method.toUpperCase()} • {req.account_details}
                          </p>
                          {req.admin_note && (
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              নোট: {req.admin_note}
                            </p>
                          )}
                        </div>
                        <div className="text-right">
                          <span className="text-lg font-black text-emerald-700 font-mono">
                            {formatPrice(req.amount)}
                          </span>
                          <span className="block text-[10px] text-slate-400">
                            {new Date(req.created_at).toLocaleString('bn-BD')}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                        <input
                          type="text"
                          placeholder="TRX ID / রেফারেন্স নম্বর..."
                          value={trxInputs[req.id] || ''}
                          onChange={(e) =>
                            setTrxInputs((prev) => ({ ...prev, [req.id]: e.target.value }))
                          }
                          className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-mono focus:outline-hidden focus:border-[#FF6B1A]"
                        />
                        <button
                          type="button"
                          onClick={() => handleSettleRequest(req)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
                        >
                          পে-আউট কনফার্ম
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRejectRequest(req)}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-bold cursor-pointer"
                        >
                          বাতিল
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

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

          {/* Restaurant Commission & Payout Breakdown Table */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <StoreIcon className="w-4 h-4 text-[#FF6B1A]" />
                  <span>রেস্তোরাঁ কমিশন ও পে-আউট হিসাব (Restaurant Commission & Payouts)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  প্রতিটি রেস্তোরাঁর মোট বিক্রি, কমিশন, পরিশোধিত পে-আউট এবং বকেয়া টাকা পরিশোধ করার বাটন
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase">
                    <th className="py-3 px-4">রেস্তোরাঁ (Restaurant)</th>
                    <th className="py-3 px-4 text-right">মোট অর্ডার</th>
                    <th className="py-3 px-4 text-right">মোট বিক্রি</th>
                    <th className="py-3 px-4 text-right">কমিশন ({`%`})</th>
                    <th className="py-3 px-4 text-right">রেস্তোরাঁর প্রাপ্য</th>
                    <th className="py-3 px-4 text-right">পরিশোধিত পে-আউট</th>
                    <th className="py-3 px-4 text-right">বকেয়া পাওনা (Due)</th>
                    <th className="py-3 px-4 text-right">পে-আউট অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {restaurantReports.length > 0 ? (
                    restaurantReports.map((row) => (
                      <tr key={row.restaurant.id} className="hover:bg-slate-50/80">
                        <td className="py-3.5 px-4 font-bold text-slate-900">
                          {row.restaurant.name_bn || row.restaurant.name}
                          <span className="block text-[11px] font-normal text-slate-400">
                            {row.restaurant.account_phone || row.restaurant.address_bn}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-700">
                          {row.orderCount}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900">
                          {formatPrice(row.grossFoodSales)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono">
                          <div className="text-[#FF6B1A] font-bold text-xs">{formatPrice(row.commission)}</div>
                          <button
                            type="button"
                            onClick={() => handleOpenEditRestaurantCommission(row.restaurant)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-[#FF6B1A] hover:underline cursor-pointer"
                            title="কমিশন রেট পরিবর্তন করুন"
                          >
                            <span>রেট: {row.rate}%</span>
                            <Edit2 className="w-2.5 h-2.5 text-slate-400" />
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900">
                          {formatPrice(row.netPayable)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-700">
                          {formatPrice(row.settledPaid)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-extrabold text-amber-700">
                          {formatPrice(row.dueBalance)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenPayRestaurant(row.restaurant, row.dueBalance)
                              }
                              className="px-3 py-1.5 rounded-lg bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-[11px] font-extrabold cursor-pointer inline-flex items-center gap-1 shadow-2xs"
                            >
                              <Banknote className="w-3.5 h-3.5" />
                              <span>পে-আউট দিন</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadSingleRestaurantPdf(row)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                              title="এই রেস্তোরাঁর পে-আউট পিডিএফ স্টেটমেন্ট ডাউনলোড করুন"
                            >
                              <FileText className="w-3.5 h-3.5 text-[#FF6B1A]" />
                              <span>PDF</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        কোনো রেস্তোরাঁ যুক্ত করা হয়নি।
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* UNIFIED PAYOUT & SETTLEMENT LEDGER (Shown in Overview & Ledger Tabs)   */}
      {/* ===================================================================== */}
      {(activeTab === 'overview' || activeTab === 'ledger') && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#FF6B1A]" />
                <span>রেস্তোরাঁ ও রাইডার পে-আউট হিস্ট্রি লেজার (Payout & Settlement History)</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                রেস্তোরাঁ বা রাইডারদের যতবার পে-আউট বা COD সেটেল করা হয়েছে তার প্রতিটি লেনদেনের স্থায়ী হিসাব
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'সব লেনদেন' },
                  { id: 'restaurant_payout', label: 'রেস্তোরাঁ পে-আউট' },
                  { id: 'rider_payment', label: 'রাইডার পে-আউট' },
                  { id: 'cod_settlement', label: 'রাইডার COD জমা' },
                ] as { id: LedgerFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLedgerFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    ledgerFilter === tab.id
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase">
                  <th className="py-3 px-4">পেমেন্ট তারিখ ও সময়</th>
                  <th className="py-3 px-4">প্রাপক (রেস্তোরাঁ / রাইডার)</th>
                  <th className="py-3 px-4">লেনদেনের ধরন</th>
                  <th className="py-3 px-4">মাধ্যম ও TRX ID</th>
                  <th className="py-3 px-4 text-right">টাকার পরিমাণ</th>
                  <th className="py-3 px-4 text-right">স্ট্যাটাস</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {unifiedLedger.length > 0 ? (
                  unifiedLedger.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80">
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600">
                        {item.paymentDateLabel && (
                          <span className="font-bold text-slate-900 block">
                            {new Date(item.paymentDateLabel).toLocaleDateString('bn-BD')}
                          </span>
                        )}
                        <span className="text-[10px] text-slate-400">
                          {new Date(item.date).toLocaleString('bn-BD')}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{item.recipientName}</div>
                        <div className="text-[11px] text-slate-500">{item.recipientSub}</div>
                        {item.note && (
                          <div className="text-[10px] text-slate-400 italic mt-0.5">
                            নোট: {item.note}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        {item.category === 'restaurant_payout' ? (
                          <span className="px-2 py-0.5 rounded-md bg-orange-50 text-[#FF6B1A] border border-orange-200 font-bold text-[11px]">
                            রেস্তোরাঁ পে-আউট
                          </span>
                        ) : item.category === 'rider_payment' ? (
                          <span className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200 font-bold text-[11px]">
                            রাইডার পে-আউট
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 font-bold text-[11px]">
                            রাইডার COD জমা
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono">
                        <span className="font-bold text-slate-800">{item.method}</span>
                        <span className="block text-[11px] text-slate-400">{item.reference}</span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-extrabold text-slate-900">
                        {formatPrice(item.amount)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                              item.status === 'settled'
                                ? 'bg-emerald-100 text-emerald-800'
                                : item.status === 'rejected'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {item.status === 'settled'
                              ? 'পরিশোধিত'
                              : item.status === 'rejected'
                              ? 'বাতিল'
                              : 'অপেক্ষমান'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (item.category === 'restaurant_payout') {
                                Store.deleteRestaurantPayout(item.id);
                              } else {
                                Store.deleteRiderPayout(item.id);
                              }
                              setTick((p) => p + 1);
                              showToast('লেনদেনের রেকর্ডটি মুছে ফেলা হয়েছে।');
                            }}
                            className="p-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 transition-colors cursor-pointer"
                            title="লেনদেন মুছুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      এখনো কোনো পে-আউট বা সেটেলমেন্ট লেনদেন রেকর্ড করা হয়নি।
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Record Direct Restaurant Payout */}
      {payingRestaurant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  রেস্তোরাঁ পে-আউট পরিশোধ করুন
                </h3>
                <p className="text-xs text-slate-500">
                  {payingRestaurant.restaurant.name_bn || payingRestaurant.restaurant.name} • বকেয়া:{' '}
                  <strong className="text-[#FF6B1A] font-mono">
                    {formatPrice(payingRestaurant.dueAmount)}
                  </strong>
                </p>
              </div>
              <button
                onClick={() => setPayingRestaurant(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmDirectRestaurantPayout} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  পে-আউট টাকার পরিমাণ (৳) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={restPayoutAmount}
                  onChange={(e) => setRestPayoutAmount(e.target.value)}
                  placeholder="যেমন: 1500"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-bold focus:outline-hidden focus:border-[#FF6B1A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">মাধ্যম *</label>
                  <select
                    value={restPayoutMethod}
                    onChange={(e) => setRestPayoutMethod(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold focus:outline-hidden focus:border-[#FF6B1A]"
                  >
                    <option value="bkash">bKash (বিকাশ)</option>
                    <option value="nagad">Nagad (নগদ)</option>
                    <option value="rocket">Rocket (রকেট)</option>
                    <option value="bank">Bank / Cash</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    প্রাপক অ্যাকাউন্ট নম্বর
                  </label>
                  <input
                    type="text"
                    value={restPayoutAccount}
                    onChange={(e) => setRestPayoutAccount(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  TRX ID / রেফারেন্স নম্বর (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  value={restPayoutTrx}
                  onChange={(e) => setRestPayoutTrx(e.target.value)}
                  placeholder="যেমন: BKA839201"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">নোট (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={restPayoutNote}
                  onChange={(e) => setRestPayoutNote(e.target.value)}
                  placeholder="যেমন: সাপ্তাহিক বিল পরিশোধ"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPayingRestaurant(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold cursor-pointer"
                >
                  পে-আউট সেভ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Record Rider Payout (With Payment Date Picker) */}
      {payingRider && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  রাইডার পে-আউট ও পেমেন্ট তারিখ রেকর্ড করুন
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {payingRider.rider.name_bn || payingRider.rider.name} ({payingRider.rider.phone}) • মোট আয়:{' '}
                  <strong className="font-mono text-blue-700">
                    {formatPrice(payingRider.calculatedTotalEarnings)}
                  </strong>{' '}
                  • বকেয়া:{' '}
                  <strong className="text-emerald-700 font-mono">
                    {formatPrice(payingRider.dueAmount)}
                  </strong>
                </p>
              </div>
              <button
                onClick={() => setPayingRider(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmRiderPayout} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    পে-আউট টাকার পরিমাণ (৳) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={riderPayoutAmount}
                    onChange={(e) => setRiderPayoutAmount(e.target.value)}
                    placeholder="যেমন: 500"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-bold focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    পেমেন্টের তারিখ (Payment Date) *
                  </label>
                  <input
                    type="date"
                    required
                    value={riderPayoutDate}
                    onChange={(e) => setRiderPayoutDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono font-bold focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">মাধ্যম *</label>
                  <select
                    value={riderPayoutMethod}
                    onChange={(e) => setRiderPayoutMethod(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold focus:outline-hidden focus:border-[#FF6B1A]"
                  >
                    <option value="cash">Cash (নগদ ক্যাশ)</option>
                    <option value="bkash">bKash (বিকাশ)</option>
                    <option value="nagad">Nagad (নগদ)</option>
                    <option value="rocket">Rocket (রকেট)</option>
                    <option value="bank">Bank Transfer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    TRX ID / ভাউচার নম্বর
                  </label>
                  <input
                    type="text"
                    value={riderPayoutTrx}
                    onChange={(e) => setRiderPayoutTrx(e.target.value)}
                    placeholder="ঐচ্ছিক"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">নোট (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={riderPayoutNote}
                  onChange={(e) => setRiderPayoutNote(e.target.value)}
                  placeholder="যেমন: সাপ্তাহিক ডেলিভারি কমিশন পরিশোধ"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPayingRider(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold cursor-pointer"
                >
                  পে-আউট সেভ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Individual Rider Delivery Commission Settings */}
      {editingCommissionRider && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  রাইডার ডেলিভারি কমিশন সেটিংস
                </h3>
                <p className="text-xs text-slate-500">
                  {editingCommissionRider.name_bn || editingCommissionRider.name} (
                  {editingCommissionRider.phone})
                </p>
              </div>
              <button
                onClick={() => setEditingCommissionRider(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRiderCommission} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  প্রতি ডেলিভারি ন্যূনতম ফিক্সড কমিশন (৳) *
                </label>
                <input
                  type="number"
                  required
                  min={10}
                  max={500}
                  value={riderBaseFeeInput}
                  onChange={(e) => setRiderBaseFeeInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-bold focus:outline-hidden focus:border-[#FF6B1A]"
                />
                <span className="text-[11px] text-slate-400">
                  প্রতিটি সফল ডেলিভারির জন্য রাইডার কমপক্ষে এই টাকা পাবেন।
                </span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  ডেলিভারি চার্জের কমিশন হার (%) *
                </label>
                <input
                  type="number"
                  required
                  min={10}
                  max={100}
                  value={riderCommPctInput}
                  onChange={(e) => setRiderCommPctInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-bold focus:outline-hidden focus:border-[#FF6B1A]"
                />
                <span className="text-[11px] text-slate-400">
                  কাস্টমার ডেলিভারি ফি বেশি হলে রাইডার এই শতাংশ হারে কমিশন পাবেন (যেমন: ৮৫%)।
                </span>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCommissionRider(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold cursor-pointer"
                >
                  কমিশন আপডেট করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Individual Restaurant Commission Settings */}
      {editingCommissionRest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  রেস্তোরাঁ কমিশন রেট পরিবর্তন
                </h3>
                <p className="text-xs text-slate-500">
                  {editingCommissionRest.name_bn || editingCommissionRest.name} ({editingCommissionRest.account_phone || editingCommissionRest.address_bn})
                </p>
              </div>
              <button
                onClick={() => setEditingCommissionRest(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRestaurantCommission} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  প্ল্যাটফর্ম কমিশন হার (%) *
                </label>
                <div className="flex items-center gap-1.5 mb-2.5 flex-wrap">
                  {[5, 8, 10, 12, 15, 20, 25].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setRestCommissionInput(String(pct))}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer font-mono ${
                        Number(restCommissionInput) === pct
                          ? 'bg-[#FF6B1A] text-white shadow-2xs'
                          : 'bg-slate-100 text-slate-700 hover:bg-orange-50'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <input
                    type="number"
                    required
                    min={0}
                    max={100}
                    value={restCommissionInput}
                    onChange={(e) => setRestCommissionInput(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-base font-mono font-bold focus:outline-hidden focus:border-[#FF6B1A]"
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                    %
                  </span>
                </div>
                <span className="text-[11px] text-slate-400 mt-1.5 block">
                  প্রতিটি খাবারের অর্ডারের মোট বিক্রি থেকে পেঙ্গুফুড প্ল্যাটফর্ম এই হারে কমিশন পাবে।
                </span>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCommissionRest(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold cursor-pointer"
                >
                  কমিশন সেভ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
