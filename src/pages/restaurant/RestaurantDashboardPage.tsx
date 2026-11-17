import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Banknote,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  DollarSign,
  Download,
  Edit2,
  ExternalLink,
  FileText,
  Headphones,
  Info,
  LogOut,
  MapPin,
  Navigation,
  Palette,
  Percent,
  Phone,
  Plus,
  Printer,
  QrCode,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Star,
  Store as StoreIcon,
  Trash2,
  TrendingUp,
  UtensilsCrossed,
  Wallet,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DirectImageUpload,
  MultiDirectImageUpload,
} from '../../components/admin/DirectImageUpload';
import {
  CARD_THEME_PRESETS,
  getDefaultCardDesign,
  RestaurantSliderCard,
} from '../../components/customer/RestaurantSliderCard';
import { PosReceiptModal } from '../../components/restaurant/PosReceiptModal';
import { RestaurantKitchenPanel } from '../../components/restaurant/RestaurantKitchenPanel';
import {
  PENDING_QR_SUBSCRIPTION_KEY,
  RestaurantQrOrderingPanel,
} from '../../components/restaurant/RestaurantQrOrderingPanel';
import { RestaurantQrReportsPanel } from '../../components/restaurant/RestaurantQrReportsPanel';
import { useLanguage } from '../../context/LanguageContext';
import {
  extractOrderCoordinates,
  formatGoogleMapsCoords,
  getGoogleMapsSearchUrl,
  requestDeviceLocation,
} from '../../services/geo';
import {
  QrPremiumClient,
  RestaurantQrBundleResponse,
} from '../../services/qrPremiumClient';
import { Store, subscribeToStore } from '../../services/store';
import {
  Category,
  Food,
  Order,
  OrderStatus,
  PayoutMethodConfig,
  Restaurant,
  RestaurantCardBorder,
  RestaurantCardDesign,
  RestaurantCardLayout,
  RestaurantPayoutRecord,
  RestaurantStaffRole,
} from '../../types';
import { exportPayoutReportToPdf } from '../../utils/pdfExport';
import { printPosReceipt } from '../../utils/posPrint';
import { RESTAURANT_SESSION_KEY } from './RestaurantAuthPage';

interface RestaurantDashboardPageProps {
  navigate: (route: string) => void;
}

export const RestaurantDashboardPage: React.FC<RestaurantDashboardPageProps> = ({ navigate }) => {
  const { lang, formatPrice } = useLanguage();

  // 1. Authenticated Restaurant Session Guard
  const [restaurant, setRestaurant] = useState<Restaurant | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(RESTAURANT_SESSION_KEY);
        if (raw) return JSON.parse(raw);
      } catch {
        // ignore
      }
    }
    return null;
  });

  const [activeTab, setActiveTab] = useState<
    'home' | 'orders' | 'menu' | 'qr' | 'kitchen' | 'analytics' | 'wallet' | 'settings'
  >('home');
  const [activeStaffRole, setActiveStaffRole] = useState<RestaurantStaffRole>('owner');
  const [qrBundle, setQrBundle] = useState<RestaurantQrBundleResponse | null>(null);
  const [qrInitialSubTab, setQrInitialSubTab] = useState<'tables' | 'orders' | 'subscription'>('tables');
  const [qrPaymentReturnBanner, setQrPaymentReturnBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [orderFilter, setOrderFilter] = useState<'new' | 'preparing' | 'on_the_way' | 'completed'>('new');
  const [selectedPeriod, setSelectedPeriod] = useState<'today' | 'week' | 'month' | 'all'>('month');
  const [tick, setTick] = useState(0);

  const refreshQrBundle = useCallback(async () => {
    if (!restaurant?.id) return;
    const bundle = await QrPremiumClient.fetchRestaurantBundle(
      restaurant.id,
      restaurant.name_bn || restaurant.name
    );
    if (bundle) {
      setQrBundle(bundle);
    }
  }, [restaurant?.id, restaurant?.name, restaurant?.name_bn]);

  useEffect(() => {
    refreshQrBundle();
    const timer = setInterval(refreshQrBundle, 5000);
    window.addEventListener('pengufood:qr-updated', refreshQrBundle);
    return () => {
      clearInterval(timer);
      window.removeEventListener('pengufood:qr-updated', refreshQrBundle);
    };
  }, [refreshQrBundle]);

  // Handle ZiniPay QR Subscription return (?qr_payment=success|cancel)
  useEffect(() => {
    if (typeof window === 'undefined' || !restaurant?.id) return;
    const params = new URLSearchParams(window.location.search);
    const qrPaymentState = params.get('qr_payment');
    const activeTabParam = params.get('active_tab');
    const urlInvoiceId = params.get('invoiceId') || params.get('invoice_id') || undefined;

    if (!qrPaymentState && activeTabParam !== 'qr') return;

    if (activeStaffRole !== 'kitchen_staff') {
      setActiveTab('qr');
    }
    setQrInitialSubTab('subscription');

    const cleanUrl = () => {
      try {
        window.history.replaceState({}, '', window.location.pathname);
      } catch {
        // ignore
      }
    };

    if (qrPaymentState === 'cancel') {
      setQrPaymentReturnBanner({
        type: 'error',
        text:
          lang === 'bn'
            ? 'ZiniPay পেমেন্ট বাতিল করা হয়েছে। আপনি যেকোনো সময় আবার Buy Now করতে পারেন।'
            : 'ZiniPay payment was cancelled. You can retry Buy Now anytime.',
      });
      cleanUrl();
      return;
    }

    if (qrPaymentState === 'success') {
      let pendingInvoiceId = urlInvoiceId;
      let pendingPaymentId: string | undefined;
      try {
        const raw = localStorage.getItem(PENDING_QR_SUBSCRIPTION_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (!pendingInvoiceId && parsed?.invoiceId) {
            pendingInvoiceId = parsed.invoiceId;
          }
          if (parsed?.paymentId) {
            pendingPaymentId = parsed.paymentId;
          }
        }
      } catch {
        // ignore
      }

      cleanUrl();
      (async () => {
        const res = await QrPremiumClient.verifySubscriptionZiniPayPayment({
          invoiceId: pendingInvoiceId,
          paymentId: pendingPaymentId,
          restaurantId: restaurant.id,
        });
        if (res.paid) {
          try {
            localStorage.removeItem(PENDING_QR_SUBSCRIPTION_KEY);
          } catch {
            // ignore
          }
          setQrPaymentReturnBanner({
            type: 'success',
            text: lang === 'bn' ? res.messageBn : res.messageEn,
          });
          refreshQrBundle();
        } else {
          setQrPaymentReturnBanner({
            type: 'error',
            text: lang === 'bn' ? res.messageBn : res.messageEn,
          });
        }
      })();
    } else {
      cleanUrl();
    }
  }, [restaurant?.id, activeStaffRole, lang, refreshQrBundle]);

  // Enforce RBAC: Kitchen Staff can only access Kitchen Panel
  useEffect(() => {
    if (activeStaffRole === 'kitchen_staff' && activeTab !== 'kitchen') {
      setActiveTab('kitchen');
    }
  }, [activeStaffRole, activeTab]);

  // Clean Modal / Sub-View Drawers for Detail Inspection & Editing
  const [selectedOrderDetails, setSelectedOrderDetails] = useState<Order | null>(null);
  const [settingsModal, setSettingsModal] = useState<'none' | 'profile' | 'hours' | 'account'>('none');
  const [menuFilter, setMenuFilter] = useState<'all' | 'available' | 'unavailable'>('all');
  const [showMenuDiscountPanel, setShowMenuDiscountPanel] = useState(false);
  const [showTipsModal, setShowTipsModal] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [showAllTransactions, setShowAllTransactions] = useState(false);

  // POS Receipt & 1-Click Thermal Printing State
  const [selectedPosOrder, setSelectedPosOrder] = useState<Order | null>(null);
  const [autoPosPrint, setAutoPosPrint] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      try {
        return localStorage.getItem('pengufood_auto_pos_print') === '1';
      } catch {
        // ignore
      }
    }
    return false;
  });
  const [printingOrderId, setPrintingOrderId] = useState<string | null>(null);
  const prevOrderIdsRef = useRef<Set<string>>(new Set());
  const initialMountRef = useRef(false);

  // Menu Search & Category Filter & Discount State
  const [menuSearch, setMenuSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [bulkRestDiscountInput, setBulkRestDiscountInput] = useState('10');
  const [customFoodDiscounts, setCustomFoodDiscounts] = useState<Record<string, string>>({});

  // Food Create/Edit Modal State
  const [isFoodModalOpen, setIsFoodModalOpen] = useState(false);
  const [editingFood, setEditingFood] = useState<Food | null>(null);
  const [foodErrorMsg, setFoodErrorMsg] = useState('');
  const [foodForm, setFoodForm] = useState({
    name: '',
    name_bn: '',
    description: '',
    description_bn: '',
    price: '',
    discount_percent: '0',
    category_id: '',
    image_url: '',
    images: [] as string[],
    preparation_time: '১৫-২০ মিনিট',
    is_available: true,
  });

  // Profile, Logo/Cover & Card Design Edit State
  const [profileSuccessMsg, setProfileSuccessMsg] = useState('');
  const [profileErrorMsg, setProfileErrorMsg] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: '',
    name_bn: '',
    owner_name: '',
    address: '',
    address_bn: '',
    delivery_time: '২৫-৩৫ মিনিট',
    min_order: '100',
    latitude: '22.2876',
    longitude: '89.9610',
    account_phone: '',
    alternative_phone: '',
    contact_email: '',
    image_url: '',
    banner_url: '',
  });
  const [cardDesign, setCardDesign] = useState<RestaurantCardDesign>(() =>
    getDefaultCardDesign(0)
  );

  // Action status message banner
  const [actionSuccessMsg, setActionSuccessMsg] = useState('');

  // Payouts state
  const [isPayoutModalOpen, setIsPayoutModalOpen] = useState(false);
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutMethod, setPayoutMethod] = useState<'bkash' | 'nagad' | 'rocket' | 'bank'>('bkash');
  const [payoutAccountNumber, setPayoutAccountNumber] = useState('');
  const [payoutAccountName, setPayoutAccountName] = useState('');
  const [payoutBankName, setPayoutBankName] = useState('');
  const [payoutBranchName, setPayoutBranchName] = useState('');
  const [payoutAdminNote, setPayoutAdminNote] = useState('');
  const [payoutErrorMsg, setPayoutErrorMsg] = useState('');
  const [isSubmittingPayout, setIsSubmittingPayout] = useState(false);

  // Payout transaction history filters & search
  const [payoutTxFilter, setPayoutTxFilter] = useState<'all' | 'sales' | 'payouts' | 'pending'>('all');
  const [payoutSearch, setPayoutSearch] = useState('');
  const [payoutDatePreset, setPayoutDatePreset] = useState<
    'all' | 'today' | 'yesterday' | '7days' | '30days' | 'this_month' | 'custom'
  >('all');
  const [payoutCustomStartDate, setPayoutCustomStartDate] = useState('');
  const [payoutCustomEndDate, setPayoutCustomEndDate] = useState('');

  // Payout Account configuration state
  const [isSavingPayoutConfig, setIsSavingPayoutConfig] = useState(false);
  const [payoutConfigForm, setPayoutConfigForm] = useState<PayoutMethodConfig>({
    type: 'bkash',
    account_number: '',
    account_name: '',
    bank_name: '',
    branch_name: '',
  });

  // Real-time synchronization
  useEffect(() => {
    const unsub = subscribeToStore(() => {
      setTick((prev) => prev + 1);
    });
    return () => unsub();
  }, []);

  // Sync fresh restaurant data from store
  useEffect(() => {
    if (restaurant?.id) {
      const fresh = Store.getRestaurantById(restaurant.id);
      if (fresh) {
        setRestaurant((prev) => {
          if (prev && JSON.stringify(prev) === JSON.stringify(fresh)) {
            return prev;
          }
          if (typeof window !== 'undefined') {
            localStorage.setItem(RESTAURANT_SESSION_KEY, JSON.stringify(fresh));
          }
          return fresh;
        });
      }
    }
  }, [tick, restaurant?.id]);

  // Enforce session security guard: redirect if unauthenticated
  useEffect(() => {
    if (!restaurant) {
      navigate('/restaurant/login');
    }
  }, [restaurant, navigate]);

  // Initialize profile & payout account form values
  useEffect(() => {
    if (restaurant) {
      setProfileForm({
        name: restaurant.name || '',
        name_bn: restaurant.name_bn || '',
        owner_name: restaurant.owner_name || '',
        address: restaurant.address || '',
        address_bn: restaurant.address_bn || '',
        delivery_time: restaurant.delivery_time || '২৫-৩৫ মিনিট',
        min_order: String(restaurant.min_order || 100),
        latitude: String(restaurant.latitude || 22.2876),
        longitude: String(restaurant.longitude || 89.961),
        account_phone: restaurant.account_phone || '',
        alternative_phone: restaurant.alternative_phone || '',
        contact_email: restaurant.contact_email || '',
        image_url: restaurant.image_url || '',
        banner_url: restaurant.banner_url || '',
      });
      setCardDesign(restaurant.card_design || getDefaultCardDesign(0));

      if (restaurant.payout_config) {
        setPayoutConfigForm(restaurant.payout_config);
        setPayoutMethod(restaurant.payout_config.type || 'bkash');
        setPayoutAccountNumber(restaurant.payout_config.account_number || '');
        setPayoutAccountName(restaurant.payout_config.account_name || '');
        setPayoutBankName(restaurant.payout_config.bank_name || '');
        setPayoutBranchName(restaurant.payout_config.branch_name || '');
      } else {
        setPayoutAccountNumber(restaurant.account_phone || '');
        setPayoutAccountName(restaurant.owner_name || '');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurant?.id]);

  // Categories list
  const categories = useMemo(() => Store.getCategories(), [tick]);

  // Food items for this restaurant
  const foods = useMemo(() => {
    if (!restaurant) return [];
    return Store.getFoods().filter((f) => f.restaurant_id === restaurant.id);
  }, [restaurant, tick]);

  // Orders containing items from this restaurant
  const restaurantOrders = useMemo(() => {
    if (!restaurant) return [];
    const all = Store.getOrders();
    return all.filter((order) =>
      order.items.some(
        (it) => it.restaurant_id === restaurant.id || (it.food_id && foods.some((f) => f.id === it.food_id))
      )
    );
  }, [restaurant, foods, tick]);

  // Payout records for this restaurant
  const restaurantPayouts = useMemo(() => {
    if (!restaurant) return [];
    return Store.getRestaurantPayouts(restaurant.id);
  }, [restaurant, tick]);

  // 1-Click Direct Print to POS Thermal Printer
  const handlePrintOrder = async (order: Order) => {
    setPrintingOrderId(order.id);
    await printPosReceipt(order, restaurant);
    setTimeout(() => setPrintingOrderId(null), 1000);
  };

  const handleToggleAutoPrint = () => {
    const nextVal = !autoPosPrint;
    setAutoPosPrint(nextVal);
    try {
      localStorage.setItem('pengufood_auto_pos_print', nextVal ? '1' : '0');
    } catch {
      // ignore
    }
  };

  // Auto-Print POS receipt on new customer order when toggle is active
  useEffect(() => {
    if (!restaurant) return;
    const currentOrderIds = new Set(restaurantOrders.map((o) => o.id));

    if (!initialMountRef.current) {
      initialMountRef.current = true;
      prevOrderIdsRef.current = currentOrderIds;
      return;
    }

    for (const order of restaurantOrders) {
      if (!prevOrderIdsRef.current.has(order.id) && order.status === 'pending') {
        if (autoPosPrint) {
          printPosReceipt(order, restaurant);
        }
      }
    }

    prevOrderIdsRef.current = currentOrderIds;
  }, [restaurantOrders, autoPosPrint, restaurant]);

  // Financial & Payout Balance Calculations
  const payoutFinancials = useMemo(() => {
    let totalGrossDelivered = 0;
    let totalItemsDelivered = 0;

    restaurantOrders.forEach((o) => {
      if (o.status === 'delivered') {
        o.items.forEach((it) => {
          if (it.restaurant_id === restaurant?.id || foods.some((f) => f.id === it.food_id)) {
            totalGrossDelivered += (it.unit_price || 0) * (it.quantity || 1);
            totalItemsDelivered += it.quantity || 1;
          }
        });
      }
    });

    const commissionRate = (restaurant?.commission_rate ?? 12) / 100;
    const totalCommissionDelivered = Math.round(totalGrossDelivered * commissionRate);
    const totalNetDeliveredEarnings = Math.max(0, totalGrossDelivered - totalCommissionDelivered);

    // Sum settled payouts
    const settledPayoutsAmount =
      restaurantPayouts
        .filter((p) => p.status === 'settled')
        .reduce((sum, p) => sum + p.amount, 0) + (restaurant?.settled_amount || 0);

    // Sum pending/processing payout requests
    const pendingPayoutsAmount = restaurantPayouts
      .filter((p) => p.status === 'pending' || p.status === 'processing')
      .reduce((sum, p) => sum + p.amount, 0);

    // Current balance awaiting payout
    const currentBalanceAwaitingPayout = Math.max(
      0,
      totalNetDeliveredEarnings - settledPayoutsAmount - pendingPayoutsAmount
    );

    return {
      totalGrossDelivered,
      totalCommissionDelivered,
      totalNetDeliveredEarnings,
      settledPayoutsAmount,
      pendingPayoutsAmount,
      currentBalanceAwaitingPayout,
      commissionPercent: restaurant?.commission_rate ?? 12,
      totalItemsDelivered,
    };
  }, [restaurantOrders, restaurantPayouts, foods, restaurant]);

  // Combined Transaction History (Delivered Food Sales + Payout Disbursements)
  const combinedTransactions = useMemo(() => {
    const list: Array<{
      id: string;
      date: string;
      type: 'sale' | 'payout';
      ref: string;
      title: string;
      subtitle: string;
      grossAmount: number;
      commissionAmount: number;
      netAmount: number;
      status: string;
      method: string;
      details?: string;
    }> = [];

    // 1. Order Sales (Credit)
    restaurantOrders.forEach((o) => {
      if (o.status === 'delivered') {
        let orderItemSum = 0;
        const itemNames: string[] = [];
        o.items.forEach((it) => {
          if (it.restaurant_id === restaurant?.id || foods.some((f) => f.id === it.food_id)) {
            orderItemSum += (it.unit_price || 0) * (it.quantity || 1);
            itemNames.push(`${it.food_name_bn || it.food_name} (${it.quantity})`);
          }
        });

        const comm = Math.round(orderItemSum * ((restaurant?.commission_rate ?? 12) / 100));
        const net = orderItemSum - comm;

        list.push({
          id: `order-tx-${o.id}`,
          date: o.created_at,
          type: 'sale',
          ref: `#${o.order_code || o.id.slice(-6).toUpperCase()}`,
          title: `খাবার বিক্রয়: ${itemNames.slice(0, 2).join(', ')}${itemNames.length > 2 ? '...' : ''}`,
          subtitle: `গ্রাহক: ${o.customer_name} • ${o.delivery_area}`,
          grossAmount: orderItemSum,
          commissionAmount: comm,
          netAmount: net,
          status: 'settled',
          method: 'Customer COD',
        });
      }
    });

    // 2. Payout Requests & Disbursements (Debit)
    restaurantPayouts.forEach((p) => {
      list.push({
        id: `payout-tx-${p.id}`,
        date: p.created_at,
        type: 'payout',
        ref: p.reference_number || `#${p.id.slice(-6).toUpperCase()}`,
        title: `পে-আউট উত্তোলন (${p.payout_method.toUpperCase()})`,
        subtitle: `অ্যাকাউন্ট: ${p.account_details}${p.admin_note ? ` • নোট: ${p.admin_note}` : ''}`,
        grossAmount: p.amount,
        commissionAmount: 0,
        netAmount: -p.amount,
        status: p.status,
        method: p.payout_method.toUpperCase(),
        details: p.reference_number ? `TRX ID: ${p.reference_number}` : undefined,
      });
    });

    // Sort by date descending
    list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    // Date range references
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfYesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();
    const endOfYesterday = startOfToday - 1;
    const sevenDaysAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const thirtyDaysAgo = now.getTime() - 30 * 24 * 60 * 60 * 1000;
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    // Apply Filter & Search & Date Range
    return list.filter((tx) => {
      // 1. Date range filter
      if (payoutDatePreset !== 'all') {
        const txTime = new Date(tx.date).getTime();
        if (isNaN(txTime)) return false;

        if (payoutDatePreset === 'today') {
          if (txTime < startOfToday) return false;
        } else if (payoutDatePreset === 'yesterday') {
          if (txTime < startOfYesterday || txTime > endOfYesterday) return false;
        } else if (payoutDatePreset === '7days') {
          if (txTime < sevenDaysAgo) return false;
        } else if (payoutDatePreset === '30days') {
          if (txTime < thirtyDaysAgo) return false;
        } else if (payoutDatePreset === 'this_month') {
          if (txTime < startOfMonth) return false;
        } else if (payoutDatePreset === 'custom') {
          if (payoutCustomStartDate) {
            const start = new Date(`${payoutCustomStartDate}T00:00:00`).getTime();
            if (!isNaN(start) && txTime < start) return false;
          }
          if (payoutCustomEndDate) {
            const end = new Date(`${payoutCustomEndDate}T23:59:59.999`).getTime();
            if (!isNaN(end) && txTime > end) return false;
          }
        }
      }

      // 2. Type & status filter
      if (payoutTxFilter === 'sales' && tx.type !== 'sale') return false;
      if (payoutTxFilter === 'payouts' && tx.type !== 'payout') return false;
      if (payoutTxFilter === 'pending' && tx.status !== 'pending' && tx.status !== 'processing')
        return false;

      // 3. Text search
      if (!payoutSearch.trim()) return true;
      const q = payoutSearch.toLowerCase();
      return (
        tx.ref.toLowerCase().includes(q) ||
        tx.title.toLowerCase().includes(q) ||
        tx.subtitle.toLowerCase().includes(q) ||
        tx.method.toLowerCase().includes(q)
      );
    });
  }, [
    restaurantOrders,
    restaurantPayouts,
    foods,
    restaurant,
    payoutTxFilter,
    payoutSearch,
    payoutDatePreset,
    payoutCustomStartDate,
    payoutCustomEndDate,
  ]);

  // Period financial summary for the currently filtered transactions
  const periodFilteredSummary = useMemo(() => {
    let salesCount = 0;
    let grossSales = 0;
    let commission = 0;
    let netEarnings = 0;
    let payoutsCount = 0;
    let totalPayoutsDisbursed = 0;

    combinedTransactions.forEach((tx) => {
      if (tx.type === 'sale') {
        salesCount++;
        grossSales += tx.grossAmount;
        commission += tx.commissionAmount;
        netEarnings += tx.netAmount;
      } else if (tx.type === 'payout' && tx.status === 'settled') {
        payoutsCount++;
        totalPayoutsDisbursed += tx.grossAmount;
      }
    });

    return {
      salesCount,
      grossSales,
      commission,
      netEarnings,
      payoutsCount,
      totalPayoutsDisbursed,
    };
  }, [combinedTransactions]);

  // Filtered orders for Screen 4 Orders Tabs
  const filteredOrders = useMemo(() => {
    return restaurantOrders.filter((order) => {
      if (orderFilter === 'new') return order.status === 'pending';
      if (orderFilter === 'preparing') return order.status === 'confirmed' || order.status === 'preparing' || order.status === 'ready';
      if (orderFilter === 'on_the_way') return order.status === 'out_for_delivery';
      if (orderFilter === 'completed') return order.status === 'delivered';
      return true;
    });
  }, [restaurantOrders, orderFilter]);

  // Sales Metrics & Analytics Chart Series
  const salesMetrics = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);

    const isToday = (isoDate: string) => (isoDate || '').startsWith(todayStr);

    const isWithinDays = (isoDate: string, days: number) => {
      if (!isoDate) return false;
      const orderDate = new Date(isoDate).getTime();
      const diffMs = now.getTime() - orderDate;
      return diffMs <= days * 24 * 60 * 60 * 1000;
    };

    const getOrderRestSum = (order: Order) => {
      if (order.status === 'cancelled') return 0;
      let sum = 0;
      order.items.forEach((item) => {
        if (item.restaurant_id === restaurant?.id || foods.some((f) => f.id === item.food_id)) {
          sum += (item.unit_price || 0) * (item.quantity || 1);
        }
      });
      return sum;
    };

    // Filter orders by selected period
    const periodOrders = restaurantOrders.filter((order) => {
      if (selectedPeriod === 'today') return isToday(order.created_at);
      if (selectedPeriod === 'week') return isWithinDays(order.created_at, 7);
      if (selectedPeriod === 'month') return isWithinDays(order.created_at, 30);
      return true;
    });

    const validPeriodOrders = periodOrders.filter((o) => o.status !== 'cancelled');

    let grossSales = 0;
    periodOrders.forEach((order) => {
      grossSales += getOrderRestSum(order);
    });

    let todayEarnings = 0;
    let monthEarnings = 0;
    restaurantOrders.forEach((order) => {
      const s = getOrderRestSum(order);
      if (isToday(order.created_at)) todayEarnings += s;
      if (isWithinDays(order.created_at, 30)) monthEarnings += s;
    });

    const commissionRate = (restaurant?.commission_rate ?? 12) / 100;
    const commissionFee = Math.round(grossSales * commissionRate);
    const netEarnings = Math.max(0, grossSales - commissionFee);

    const pendingCount = restaurantOrders.filter((o) => o.status === 'pending').length;
    const preparingCount = restaurantOrders.filter((o) =>
      ['confirmed', 'preparing', 'ready'].includes(o.status)
    ).length;
    const onTheWayCount = restaurantOrders.filter((o) => o.status === 'out_for_delivery').length;
    const activeCount = preparingCount + onTheWayCount;
    const completedCount = restaurantOrders.filter((o) => o.status === 'delivered').length;
    const todayOrdersCount = restaurantOrders.filter((o) => isToday(o.created_at) && o.status !== 'cancelled').length;

    const inStockCount = foods.filter((f) => f.is_available).length;
    const outOfStockCount = foods.filter((f) => !f.is_available).length;

    // Top Selling Items calculated from restaurantOrders
    const itemMap = new Map<string, { id: string; name: string; nameBn: string; count: number; image: string }>();
    restaurantOrders.forEach((order) => {
      if (order.status === 'cancelled') return;
      order.items.forEach((it) => {
        if (it.restaurant_id === restaurant?.id || foods.some((f) => f.id === it.food_id)) {
          const key = it.food_id || it.food_name;
          const matchedFood = foods.find((f) => f.id === it.food_id);
          const prev = itemMap.get(key);
          itemMap.set(key, {
            id: key,
            name: it.food_name || matchedFood?.name || 'Dish',
            nameBn: it.food_name_bn || matchedFood?.name_bn || it.food_name,
            count: (prev?.count || 0) + (it.quantity || 1),
            image: matchedFood?.image_url || it.image_url || '',
          });
        }
      });
    });

    let topSellingItems = Array.from(itemMap.values()).sort((a, b) => b.count - a.count).slice(0, 4);
    if (topSellingItems.length === 0 && foods.length > 0) {
      topSellingItems = foods.slice(0, 3).map((f) => ({
        id: f.id,
        name: f.name,
        nameBn: f.name_bn,
        count: 0,
        image: f.image_url,
      }));
    }

    // Weekly trend chart data (1W, 2W, 3W, 4W buckets)
    const buckets = [0, 0, 0, 0];
    restaurantOrders.forEach((order) => {
      if (order.status === 'cancelled') return;
      const ageDays = Math.max(0, (now.getTime() - new Date(order.created_at).getTime()) / (1000 * 60 * 60 * 24));
      const val = getOrderRestSum(order);
      if (ageDays <= 7) buckets[3] += val;
      else if (ageDays <= 14) buckets[2] += val;
      else if (ageDays <= 21) buckets[1] += val;
      else if (ageDays <= 30) buckets[0] += val;
    });

    const weeklySeries = [
      { label: '1W', value: buckets[0] },
      { label: '2W', value: buckets[1] },
      { label: '3W', value: buckets[2] },
      { label: '4W', value: buckets[3] },
    ];

    return {
      grossSales,
      netEarnings,
      commissionFee,
      commissionRate: restaurant?.commission_rate ?? 12,
      todayEarnings,
      monthEarnings,
      totalOrders: validPeriodOrders.length,
      todayOrdersCount,
      pendingCount,
      preparingCount,
      onTheWayCount,
      activeCount,
      completedCount,
      inStockCount,
      outOfStockCount,
      topSellingItems,
      weeklySeries,
    };
  }, [restaurantOrders, foods, restaurant, selectedPeriod]);

  // Quick order status transition
  const handleUpdateOrderStatus = (
    orderId: string,
    nextStatus: OrderStatus,
    cancelReason?: string
  ) => {
    const updated = Store.updateOrderStatus(
      orderId,
      nextStatus,
      cancelReason ? { cancelReason } : undefined
    );
    if (updated) {
      const statusLabels: Record<string, string> = {
        confirmed: 'অর্ডার গৃহীত হয়েছে ও রান্না শুরু হয়েছে',
        preparing: 'অর্ডারটি রান্না হচ্ছে',
        ready: 'খাবার প্রস্তুত! রাইডারের জন্য অপেক্ষমান',
        out_for_delivery: 'খাবার রাইডারের হাতে বুঝিয়ে দেওয়া হয়েছে',
        delivered: 'অর্ডার সফলভাবে ডেলিভারি সম্পন্ন হয়েছে',
        cancelled: 'অর্ডারটি বাতিল করা হয়েছে',
      };
      setActionSuccessMsg(`✅ ${statusLabels[nextStatus] || 'স্ট্যাটাস আপডেট হয়েছে'}!`);
      setTimeout(() => setActionSuccessMsg(''), 4000);
    }
  };

  // Toggle restaurant open/close (is_active)
  const handleToggleStoreOpen = () => {
    if (!restaurant) return;
    const updated: Restaurant = {
      ...restaurant,
      is_active: !restaurant.is_active,
    };
    Store.saveRestaurant(updated);
    setRestaurant(updated);
    if (typeof window !== 'undefined') {
      localStorage.setItem(RESTAURANT_SESSION_KEY, JSON.stringify(updated));
    }
  };

  // Toggle Menu Item Availability (In Stock / Out of Stock)
  const handleToggleFoodAvailability = (food: Food) => {
    const updated: Food = {
      ...food,
      is_available: !food.is_available,
    };
    Store.saveFood(updated);
    setActionSuccessMsg(
      updated.is_available
        ? `🟢 "${food.name_bn || food.name}" ইন-স্টক করা হয়েছে`
        : `🔴 "${food.name_bn || food.name}" স্টক-আউট করা হয়েছে`
    );
    setTimeout(() => setActionSuccessMsg(''), 3000);
  };

  // Open food modal for new dish
  const handleOpenNewFoodModal = () => {
    setEditingFood(null);
    setFoodErrorMsg('');
    setFoodForm({
      name: '',
      name_bn: '',
      description: '',
      description_bn: '',
      price: '',
      discount_percent: '0',
      category_id: categories[0]?.id || '',
      image_url: '',
      images: [],
      preparation_time: '১৫-২০ মিনিট',
      is_available: true,
    });
    setIsFoodModalOpen(true);
  };

  // Open food modal for editing
  const handleOpenEditFoodModal = (food: Food) => {
    setEditingFood(food);
    setFoodErrorMsg('');
    const basePrice =
      food.original_price && food.original_price > 0 ? food.original_price : food.price;
    const existingImages =
      food.images && food.images.length > 0
        ? food.images.filter(Boolean).slice(0, 4)
        : food.image_url
        ? [food.image_url]
        : [];
    setFoodForm({
      name: food.name,
      name_bn: food.name_bn,
      description: food.description || '',
      description_bn: food.description_bn || '',
      price: String(basePrice),
      discount_percent: String(food.discount_percent || 0),
      category_id: food.category_id,
      image_url: existingImages[0] || food.image_url || '',
      images: existingImages,
      preparation_time: food.preparation_time || '১৫-২০ মিনিট',
      is_available: food.is_available,
    });
    setIsFoodModalOpen(true);
  };

  // Apply or Turn Off Discount on a single food item
  const handleQuickFoodDiscount = (food: Food, pct: number) => {
    const updated = Store.setFoodDiscount(food.id, pct);
    if (!updated) return;
    if (pct > 0) {
      setActionSuccessMsg(
        `"${food.name_bn || food.name}" খাবারে ${pct}% ডিসকাউন্ট চালু হয়েছে (নতুন মূল্য: ${formatPrice(updated.price)})!`
      );
    } else {
      setActionSuccessMsg(
        `"${food.name_bn || food.name}" খাবারের ডিসকাউন্ট বন্ধ করা হয়েছে (মূল্য: ${formatPrice(updated.price)})!`
      );
    }
    setTimeout(() => setActionSuccessMsg(''), 3500);
  };

  // Apply or Turn Off Discount across all foods of this restaurant
  const handleRestaurantBulkDiscount = (pct: number) => {
    if (!restaurant) return;
    const count = Store.setRestaurantDiscount(restaurant.id, pct);
    if (pct > 0) {
      setActionSuccessMsg(
        `আপনার রেস্তোরাঁর সব খাবারে (${count} টি) ${pct}% ডিসকাউন্ট চালু করা হয়েছে!`
      );
    } else {
      setActionSuccessMsg(`আপনার রেস্তোরাঁর সকল খাবারের ডিসকাউন্ট বন্ধ করা হয়েছে!`);
    }
    setTimeout(() => setActionSuccessMsg(''), 4000);
  };

  // Save Food
  const handleSaveFood = (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant) return;
    setFoodErrorMsg('');

    const cleanNameBn = foodForm.name_bn.trim() || foodForm.name.trim();
    const cleanNameEn = foodForm.name.trim() || foodForm.name_bn.trim();

    if (!cleanNameBn || !foodForm.price.trim()) {
      setFoodErrorMsg('খাবারের নাম এবং মূল্য সঠিকভাবে পূরণ করুন।');
      return;
    }

    const basePriceNum = parseFloat(foodForm.price);
    if (isNaN(basePriceNum) || basePriceNum <= 0) {
      setFoodErrorMsg('সঠিক মূল্য প্রদান করুন।');
      return;
    }

    const cleanImages = (foodForm.images || []).filter(Boolean).slice(0, 4);
    if (cleanImages.length === 0 && !foodForm.image_url.trim()) {
      setFoodErrorMsg('অনুগ্রহ করে গ্যালারি বা ডিভাইস থেকে অন্তত ১টি খাবারের ছবি যুক্ত করুন (সর্বোচ্চ ৪টি)।');
      return;
    }

    const primaryImage =
      cleanImages[0] ||
      foodForm.image_url.trim() ||
      'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&auto=format&fit=crop&q=80';
    const finalImagesList = cleanImages.length > 0 ? cleanImages : [primaryImage];

    const cleanDiscount = Math.max(
      0,
      Math.min(90, Math.round(Number(foodForm.discount_percent) || 0))
    );
    const finalPrice =
      cleanDiscount > 0
        ? Math.max(1, Math.round((basePriceNum * (100 - cleanDiscount)) / 100))
        : basePriceNum;

    const newFood: Food = {
      id: editingFood ? editingFood.id : `real-food-${Date.now()}`,
      restaurant_id: restaurant.id,
      category_id: foodForm.category_id || categories[0]?.id || 'cat-biryani',
      name: cleanNameEn,
      name_bn: cleanNameBn,
      description: foodForm.description.trim() || foodForm.description_bn.trim(),
      description_bn: foodForm.description_bn.trim() || foodForm.description.trim(),
      price: finalPrice,
      original_price: cleanDiscount > 0 ? basePriceNum : undefined,
      discount_percent: cleanDiscount > 0 ? cleanDiscount : 0,
      image_url: primaryImage,
      images: finalImagesList,
      is_available: foodForm.is_available,
      is_popular: editingFood ? Boolean(editingFood.is_popular) : false,
      popular_mode: editingFood?.popular_mode || 'auto',
      preparation_time: foodForm.preparation_time.trim() || '১৫-২০ মিনিট',
      location_id: restaurant.location_id || restaurant.city_id || 'city-mathbaria',
      created_at: editingFood ? editingFood.created_at : new Date().toISOString(),
    };

    Store.saveFood(newFood, { actor: 'partner' });
    setIsFoodModalOpen(false);
    setActionSuccessMsg(
      editingFood
        ? `"${newFood.name_bn}" আপডেট করা হয়েছে (${finalImagesList.length}টি ছবি)!`
        : `নতুন খাবার "${newFood.name_bn}" সফলভাবে যুক্ত হয়েছে (${finalImagesList.length}টি ছবি)!`
    );
    setTimeout(() => setActionSuccessMsg(''), 4000);
  };

  // Delete food item
  const handleDeleteFood = (id: string, nameBn: string) => {
    Store.deleteFood(id);
    setActionSuccessMsg(`"${nameBn}" খাবারটি মুছে ফেলা হয়েছে।`);
    setTimeout(() => setActionSuccessMsg(''), 3000);
  };

  // Open payout request modal
  const handleOpenPayoutModal = () => {
    setPayoutErrorMsg('');
    const available = payoutFinancials.currentBalanceAwaitingPayout;
    setPayoutAmount(available > 0 ? String(available) : '');
    setIsPayoutModalOpen(true);
  };

  // Submit Payout Request
  const handleSubmitPayoutRequest = (e: React.FormEvent) => {
    e.preventDefault();
    setPayoutErrorMsg('');

    if (!restaurant) return;

    const amountNum = parseFloat(payoutAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      setPayoutErrorMsg('সঠিক টাকার পরিমাণ লিখুন।');
      return;
    }

    if (amountNum < 100) {
      setPayoutErrorMsg('ন্যূনতম উত্তোলনের পরিমাণ ১০০ টাকা।');
      return;
    }

    if (amountNum > payoutFinancials.currentBalanceAwaitingPayout) {
      setPayoutErrorMsg(
        `আপনার বর্তমান উত্তোলনযোগ্য ব্যালেন্স ${formatPrice(
          payoutFinancials.currentBalanceAwaitingPayout
        )} টাকা। এর বেশি উত্তোলন করা সম্ভব নয়।`
      );
      return;
    }

    if (!payoutAccountNumber.trim()) {
      setPayoutErrorMsg('পেমেন্ট গ্রহণের মোবাইল/অ্যাকাউন্ট নম্বর দিন।');
      return;
    }

    setIsSubmittingPayout(true);
    try {
      const details =
        payoutMethod === 'bank'
          ? `${payoutBankName || 'ব্যাংক'}, ব্রাঞ্চ: ${payoutBranchName || 'প্রধান'}, হিসেব: ${payoutAccountNumber}, নাম: ${payoutAccountName}`
          : `${payoutMethod.toUpperCase()}: ${payoutAccountNumber} (${payoutAccountName || restaurant.owner_name})`;

      Store.requestRestaurantPayout({
        restaurant_id: restaurant.id,
        amount: amountNum,
        payout_method: payoutMethod,
        account_details: details,
        admin_note: payoutAdminNote.trim() || undefined,
      });

      setIsPayoutModalOpen(false);
      setActionSuccessMsg(
        `${formatPrice(
          amountNum
        )} উত্তোলনের অনুরোধ সফলভাবে জমা দেওয়া হয়েছে। অ্যাডমিন যাচাই করে আপনার অ্যাকাউন্টে টাকা পাঠিয়ে দিবেন।`
      );
      setTimeout(() => setActionSuccessMsg(''), 5000);
    } finally {
      setIsSubmittingPayout(false);
    }
  };

  // Save Default Payout Receiving Account Config
  const handleSavePayoutConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant) return;
    setIsSavingPayoutConfig(true);

    try {
      Store.updateRestaurantPayoutConfig(restaurant.id, payoutConfigForm);
      setActionSuccessMsg('✅ আপনার পছন্দের পে-আউট অ্যাকাউন্ট তথ্য সংরক্ষিত হয়েছে!');
      setTimeout(() => setActionSuccessMsg(''), 4000);
    } finally {
      setIsSavingPayoutConfig(false);
    }
  };

  // Export Transactions CSV
  const handleExportTransactionsCsv = () => {
    if (!restaurant || combinedTransactions.length === 0) return;

    const headers = [
      'Transaction Ref',
      'Date & Time',
      'Type',
      'Description',
      'Gross Amount (BDT)',
      'Commission Fee (BDT)',
      'Net Amount (BDT)',
      'Status',
      'Method / Channel',
    ];

    const rows = combinedTransactions.map((tx) => [
      tx.ref,
      new Date(tx.date).toLocaleString('bn-BD'),
      tx.type === 'sale' ? 'Food Sale (Credit)' : 'Payout Disbursement (Debit)',
      `"${tx.title} - ${tx.subtitle}"`,
      tx.grossAmount,
      tx.commissionAmount,
      tx.netAmount,
      tx.status,
      tx.method,
    ]);

    const presetLabelMap: Record<string, string> = {
      all: 'All_Time',
      today: 'Today',
      yesterday: 'Yesterday',
      '7days': 'Last_7_Days',
      '30days': 'Last_30_Days',
      this_month: 'This_Month',
      custom: `${payoutCustomStartDate || 'start'}_to_${payoutCustomEndDate || 'end'}`,
    };
    const periodLabel = presetLabelMap[payoutDatePreset] || 'All';

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `PenguFood_Payout_Report_${restaurant.id}_${periodLabel}_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Detect GPS coordinates for restaurant profile
  const handleDetectProfileGPS = async () => {
    try {
      const res = await requestDeviceLocation();
      if (res.success && res.coords) {
        setProfileForm((prev) => ({
          ...prev,
          latitude: res.coords!.latitude.toFixed(6),
          longitude: res.coords!.longitude.toFixed(6),
        }));
        setProfileSuccessMsg('লাইভ জিপিএস কোঅর্ডিনেট সনাক্ত হয়েছে!');
        setTimeout(() => setProfileSuccessMsg(''), 3000);
      } else {
        setProfileErrorMsg(res.error || 'জিপিএস সনাক্ত করা যায়নি।');
        setTimeout(() => setProfileErrorMsg(''), 4000);
      }
    } catch {
      // ignore
    }
  };

  // Select Card Theme Preset in Restaurant Portal
  const handleSelectCardThemePreset = (presetId: RestaurantCardDesign['themePreset']) => {
    const preset = CARD_THEME_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setCardDesign((prev) => ({
      ...prev,
      themePreset: preset.id,
      bgColor: preset.bgColor,
      bgGradientEnd: preset.bgGradientEnd,
      textColor: preset.textColor,
      badgeColor: preset.badgeColor,
      badgeText: prev.badgeText || preset.defaultBadge,
    }));
  };

  // Export Payouts & Transactions PDF from Restaurant Portal
  const handleExportTransactionsPdf = () => {
    if (!restaurant) return;
    exportPayoutReportToPdf({
      filename: `${(restaurant.name || 'Restaurant').replace(/\s+/g, '_')}_Payout_Statement.pdf`,
      reportTitle: `${restaurant.name_bn || restaurant.name} — পে-আউট ও বিক্রয় বিবরণী`,
      reportSubtitle: `মালিক: ${restaurant.owner_name || 'পার্টনার'} • ফোন: ${restaurant.account_phone || 'N/A'}`,
      periodLabel: payoutDatePreset === 'all' ? 'সকল সময়' : payoutDatePreset,
      summaryCards: [
        {
          label: 'উত্তোলনযোগ্য ব্যালেন্স',
          value: formatPrice(payoutFinancials.currentBalanceAwaitingPayout),
          subtext: `পরিশোধিত পে-আউট: ${formatPrice(payoutFinancials.settledPayoutsAmount)}`,
          accentColor: '#10B981',
        },
        {
          label: 'মোট ডেলিভারিকৃত বিক্রি',
          value: formatPrice(payoutFinancials.totalGrossDelivered),
          subtext: `নিট আয়: ${formatPrice(payoutFinancials.totalNetDeliveredEarnings)}`,
          accentColor: '#FF6B1A',
        },
        {
          label: `প্ল্যাটফর্ম কমিশন (${payoutFinancials.commissionPercent}%)`,
          value: formatPrice(payoutFinancials.totalCommissionDelivered),
          subtext: `অপেক্ষমান রিকোয়েস্ট: ${formatPrice(payoutFinancials.pendingPayoutsAmount)}`,
          accentColor: '#6366F1',
        },
      ],
      sections: [
        {
          title: 'লেনদেন ও পে-আউট ইতিহাস (Transaction & Payout History)',
          headers: ['তারিখ', 'রেফারেন্স ID', 'বিবরণ', 'গ্রস টাকা', 'কমিশন', 'নিট হিসাব', 'স্ট্যাটাস'],
          colWidths: [1.3, 1.2, 2.5, 1.1, 1.0, 1.2, 1.1],
          colAlignments: ['left', 'left', 'left', 'right', 'right', 'right', 'center'],
          rows: combinedTransactions.map((tx) => [
            new Date(tx.date).toLocaleDateString('bn-BD'),
            tx.ref,
            `${tx.title} (${tx.subtitle})`,
            formatPrice(tx.grossAmount),
            tx.commissionAmount > 0 ? `-${formatPrice(tx.commissionAmount)}` : '—',
            tx.netAmount >= 0
              ? `+${formatPrice(tx.netAmount)}`
              : `-${formatPrice(Math.abs(tx.netAmount))}`,
            tx.status === 'settled'
              ? 'পরিশোধিত'
              : tx.status === 'pending'
              ? 'অপেক্ষমান'
              : tx.status,
          ]),
        },
      ],
    });
  };

  // Save profile, logo, cover & custom card design updates
  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant) return;
    setIsSavingProfile(true);

    try {
      const updated: Restaurant = {
        ...restaurant,
        name: profileForm.name.trim() || restaurant.name,
        name_bn: profileForm.name_bn.trim() || restaurant.name_bn,
        owner_name: profileForm.owner_name.trim() || restaurant.owner_name,
        address: profileForm.address.trim() || restaurant.address,
        address_bn: profileForm.address_bn.trim() || restaurant.address_bn,
        delivery_time: profileForm.delivery_time.trim() || '২৫-৩৫ মিনিট',
        min_order: Number(profileForm.min_order) || 100,
        latitude: parseFloat(profileForm.latitude) || 22.2876,
        longitude: parseFloat(profileForm.longitude) || 89.961,
        account_phone: profileForm.account_phone.trim() || restaurant.account_phone,
        alternative_phone: profileForm.alternative_phone.trim() || undefined,
        contact_email: profileForm.contact_email.trim() || undefined,
        image_url: profileForm.image_url.trim() || restaurant.image_url,
        banner_url: profileForm.banner_url.trim() || undefined,
        card_design: cardDesign,
      };

      Store.saveRestaurant(updated);
      setRestaurant(updated);
      if (typeof window !== 'undefined') {
        localStorage.setItem(RESTAURANT_SESSION_KEY, JSON.stringify(updated));
      }
      setProfileSuccessMsg(
        '✅ রেস্তোরাঁর প্রোফাইল, লোগো, কভার ফটো ও কার্ড ডিজাইন সফলভাবে সংরক্ষিত হয়েছে!'
      );
      setTimeout(() => setProfileSuccessMsg(''), 4000);
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Secure Logout
  const handleLogout = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(RESTAURANT_SESSION_KEY);
    }
    navigate('/restaurant/login');
  };

  if (!restaurant) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="p-6 rounded-2xl bg-white shadow-xl text-center max-w-sm w-full space-y-4">
          <StoreIcon className="w-10 h-10 text-[#FF6B1A] mx-auto animate-pulse" />
          <h2 className="text-base font-bold text-slate-800">লগইন যাচাই করা হচ্ছে...</h2>
          <p className="text-xs text-slate-500">অননুমোদিত প্রবেশ রোধ করা হয়েছে।</p>
        </div>
      </div>
    );
  }

  const isPendingApproval = restaurant.approval_status === 'pending';
  const isApproved = restaurant.approval_status === 'approved' || !restaurant.approval_status;
  const isRejected = restaurant.approval_status === 'rejected';

  const formatRelativeTime = (isoDate: string) => {
    const diffMin = Math.max(1, Math.round((Date.now() - new Date(isoDate).getTime()) / 60000));
    if (diffMin < 60) return lang === 'bn' ? `${diffMin} মিনিট আগে` : `${diffMin} min ago`;
    const diffHr = Math.round(diffMin / 60);
    if (diffHr < 24) return lang === 'bn' ? `${diffHr} ঘণ্টা আগে` : `${diffHr} hr ago`;
    return new Date(isoDate).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
      month: 'short',
      day: 'numeric',
    });
  };

  const getMenuFoodsFiltered = () => {
    return foods.filter((f) => {
      if (menuFilter === 'available' && !f.is_available) return false;
      if (menuFilter === 'unavailable' && f.is_available) return false;
      if (selectedCategory !== 'all' && f.category_id !== selectedCategory) return false;
      if (menuSearch.trim()) {
        const q = menuSearch.toLowerCase();
        return (
          (f.name || '').toLowerCase().includes(q) ||
          (f.name_bn || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  };

  const displayedFoods = getMenuFoodsFiltered();

  // Compute SVG chart points for Sales Overview
  const chartSvgData = (() => {
    const series = salesMetrics.weeklySeries;
    const maxVal = Math.max(3000, ...series.map((s) => s.value));
    const width = 320;
    const height = 140;
    const padX = 22;
    const padY = 16;
    const usableW = width - padX * 2;
    const usableH = height - padY * 2;

    const points = series.map((s, idx) => {
      const x = padX + (idx / Math.max(1, series.length - 1)) * usableW;
      const y = height - padY - (s.value / maxVal) * usableH;
      return { x, y, ...s };
    });

    const linePath = points
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const areaPath =
      points.length > 0
        ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(height - padY).toFixed(1)} L ${points[0].x.toFixed(1)} ${(height - padY).toFixed(1)} Z`
        : '';

    return { width, height, padY, maxVal, points, linePath, areaPath };
  })();

  const displayedTransactions = showAllTransactions
    ? combinedTransactions
    : combinedTransactions.slice(0, 6);

  return (
    <div className="min-h-screen bg-[#FAFAFA] pb-24 md:pb-12 text-[#202124]">
      {/* Desktop Compact Top Navigation Bar */}
      <div className="hidden md:block sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FF6B1A] text-white flex items-center justify-center shadow-xs">
              <StoreIcon className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-sm font-black text-[#202124] truncate max-w-[200px]">
                {restaurant.name_bn || restaurant.name}
              </h1>
              <button
                type="button"
                onClick={handleToggleStoreOpen}
                className="flex items-center gap-1.5 text-[11px] font-bold cursor-pointer"
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    restaurant.is_active ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                />
                <span className={restaurant.is_active ? 'text-emerald-600' : 'text-slate-500'}>
                  {restaurant.is_active ? 'Online' : 'Offline'}
                </span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl overflow-x-auto">
            {(activeStaffRole === 'kitchen_staff'
              ? ([
                  {
                    id: 'kitchen',
                    label: lang === 'bn' ? '৫. কিচেন প্যানেল (KDS)' : '5. Kitchen Panel (KDS)',
                  },
                ] as const)
              : ([
                  { id: 'home', label: lang === 'bn' ? '১. ড্যাশবোর্ড' : '1. Dashboard' },
                  {
                    id: 'orders',
                    label: `${lang === 'bn' ? '২. ফুড অর্ডার' : '2. Food Orders'}${
                      salesMetrics.pendingCount > 0 ? ` (${salesMetrics.pendingCount})` : ''
                    }`,
                  },
                  { id: 'menu', label: lang === 'bn' ? '৩. ফুড ম্যানেজমেন্ট' : '3. Food Management' },
                  { id: 'qr', label: lang === 'bn' ? '৪. QR অর্ডারিং' : '4. QR Ordering' },
                  { id: 'kitchen', label: lang === 'bn' ? '৫. কিচেন প্যানেল' : '5. Kitchen Panel' },
                  { id: 'analytics', label: lang === 'bn' ? '৬. সেলস ও রিপোর্ট' : '6. Sales & Reports' },
                  { id: 'settings', label: lang === 'bn' ? '৭. সেটিংস' : '7. Restaurant Settings' },
                ] as const)
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-[#FF6B1A] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#202124]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {/* Staff Role Switcher (Owner / Manager / Kitchen Staff) */}
            <select
              value={activeStaffRole}
              onChange={(e) => setActiveStaffRole(e.target.value as RestaurantStaffRole)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-[11px] font-extrabold text-slate-700 cursor-pointer"
              title="Active Staff Role (RBAC)"
            >
              <option value="owner">Role: Owner</option>
              <option value="manager">Role: Manager</option>
              <option value="kitchen_staff">Role: Kitchen Staff</option>
            </select>

            <button
              type="button"
              onClick={() => {
                if (
                  typeof window !== 'undefined' &&
                  window.location.hostname.toLowerCase().startsWith('partner.')
                ) {
                  window.location.href = `https://${window.location.hostname.replace(/^partner\./i, '')}`;
                  return;
                }
                navigate('/');
              }}
              className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'স্টোর' : 'Customer Site'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Staff Role & 7-Module Quick Bar */}
      <div className="md:hidden bg-white border-b border-slate-200 px-3 py-2 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1.5">
          {activeStaffRole !== 'kitchen_staff' && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('qr')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                  activeTab === 'qr'
                    ? 'bg-[#FF6B1A] text-white'
                    : 'bg-orange-50 text-[#FF6B1A] border border-orange-200'
                }`}
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'QR অর্ডারিং' : 'QR Ordering'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('kitchen')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                  activeTab === 'kitchen'
                    ? 'bg-[#202124] text-white'
                    : 'bg-slate-100 text-slate-800 border border-slate-200'
                }`}
              >
                <ChefHat className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'কিচেন (KDS)' : 'Kitchen KDS'}</span>
              </button>
            </>
          )}
          {activeStaffRole === 'kitchen_staff' && (
            <span className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 text-[11px] font-extrabold">
              {lang === 'bn' ? 'কিচেন স্টাফ মোড (সীমিত অ্যাক্সেস)' : 'Kitchen Staff Mode (Restricted)'}
            </span>
          )}
        </div>
        <select
          value={activeStaffRole}
          onChange={(e) => setActiveStaffRole(e.target.value as RestaurantStaffRole)}
          className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-700"
        >
          <option value="owner">Owner</option>
          <option value="manager">Manager</option>
          <option value="kitchen_staff">Kitchen Staff</option>
        </select>
      </div>

      {/* Global Toast Feedback Banner */}
      {actionSuccessMsg && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-[#202124] text-white px-4 py-2.5 rounded-2xl shadow-xl flex items-center gap-2 text-xs font-bold max-w-[92vw] animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{actionSuccessMsg}</span>
        </div>
      )}

      <main className="max-w-lg md:max-w-4xl mx-auto">
        {/* ================= SCREEN 3: HOME OVERVIEW ================= */}
        {activeTab === 'home' && (
          <div className="space-y-4">
            {/* Curved Orange Brand Header */}
            <div className="bg-gradient-to-br from-[#FF7A28] to-[#FF6B1A] text-white px-4 pt-4 pb-10 rounded-b-[28px] shadow-sm relative overflow-hidden">
              <div className="flex items-center justify-between gap-3 relative z-10">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    className="w-10 h-10 rounded-xl bg-white text-[#FF6B1A] flex items-center justify-center shadow-sm shrink-0 cursor-pointer"
                    aria-label="Store Profile"
                  >
                    <StoreIcon className="w-5 h-5" />
                  </button>
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => setActiveTab('settings')}
                      className="flex items-center gap-1 text-left cursor-pointer"
                    >
                      <span className="text-sm sm:text-base font-extrabold truncate max-w-[190px] sm:max-w-xs">
                        {restaurant.name_bn || restaurant.name}
                      </span>
                      <ChevronDown className="w-4 h-4 text-white/90 shrink-0" />
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleStoreOpen}
                      className="inline-flex items-center gap-1.5 text-[11px] font-bold text-white/95 cursor-pointer mt-0.5"
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          restaurant.is_active ? 'bg-emerald-300' : 'bg-slate-300'
                        }`}
                      />
                      <span>
                        {restaurant.is_active
                          ? lang === 'bn'
                            ? 'অনলাইন'
                            : 'Online'
                          : lang === 'bn'
                          ? 'অফলাইন'
                          : 'Offline'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('orders');
                      setOrderFilter('new');
                    }}
                    className="relative w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors cursor-pointer"
                    aria-label="Notifications"
                  >
                    <Bell className="w-4 h-4 text-white" />
                    {salesMetrics.pendingCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-white text-[#FF6B1A] text-[9px] font-black flex items-center justify-center">
                        {salesMetrics.pendingCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors cursor-pointer"
                    aria-label="Restaurant Settings"
                  >
                    <Settings className="w-4 h-4 text-white" />
                  </button>
                </div>
              </div>
            </div>

            <div className="px-4 -mt-7 space-y-4">
              {/* Pending / Rejected Status Guard */}
              {isPendingApproval && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-extrabold">রেস্তোরাঁ অনুমোদন অপেক্ষমান</p>
                    <p className="text-[11px] text-amber-800 mt-0.5">
                      অ্যাডমিন অনুমোদনের সাথে সাথেই গ্রাহক সাইটে আপনার স্টোর দৃশ্যমান হবে।
                    </p>
                  </div>
                </div>
              )}

              {isRejected && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-xs text-rose-900">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-extrabold">আবেদন বাতিল করা হয়েছে</p>
                    <p className="text-[11px] text-rose-700 mt-0.5">
                      তথ্য আপডেট করে অ্যাডমিনের সাথে পুনরায় যোগাযোগ করুন।
                    </p>
                  </div>
                </div>
              )}

              {/* Floating Restaurant Identity Card */}
              <div className="bg-white rounded-2xl p-3.5 shadow-[0_6px_20px_rgba(0,0,0,0.06)] border border-slate-100 flex items-center gap-3.5">
                <img
                  src={
                    restaurant.image_url ||
                    'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=300&auto=format&fit=crop&q=80'
                  }
                  alt={restaurant.name_bn || restaurant.name}
                  className="w-20 h-20 rounded-xl object-cover border border-slate-100 shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <h2 className="text-base font-extrabold text-[#202124] truncate">
                    {restaurant.name_bn || restaurant.name}
                  </h2>
                  <div className="flex items-center gap-1 text-xs font-bold text-[#202124]">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span className="font-mono">{(restaurant.rating || 4.7).toFixed(1)}</span>
                    <span className="text-slate-400 font-medium">
                      ({restaurant.review_count || '1.2k'} {lang === 'bn' ? 'রিভিউ' : 'reviews'})
                    </span>
                  </div>
                  <div className="pt-0.5">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#FFF4DC] text-[#9A6300] text-[11px] font-bold border border-amber-200/70">
                      <Crown className="w-3 h-3 text-amber-500 fill-amber-400" />
                      <span>{lang === 'bn' ? 'টপ রেস্তোরাঁ' : 'Top Restaurant'}</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Overview Section */}
              <div className="space-y-3">
                <h3 className="text-base font-extrabold text-[#202124]">
                  {lang === 'bn' ? 'ওভারভিউ' : 'Overview'}
                </h3>

                <div className="grid grid-cols-2 gap-3">
                  {/* Card 1: Today's Orders */}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('orders');
                      setOrderFilter('new');
                    }}
                    className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex flex-col items-center justify-center text-center space-y-1 hover:border-orange-200 transition-colors cursor-pointer"
                  >
                    <ShoppingCart className="w-5 h-5 text-[#FF6B1A] mb-0.5" />
                    <span className="text-xs font-semibold text-slate-500">
                      {lang === 'bn' ? 'আজকের অর্ডার' : "Today's Orders"}
                    </span>
                    <span className="text-2xl font-black font-mono tabular-nums text-[#202124]">
                      {salesMetrics.todayOrdersCount}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-600">
                      <ArrowUp className="w-3 h-3" />
                      {salesMetrics.pendingCount > 0
                        ? `${salesMetrics.pendingCount} ${lang === 'bn' ? 'নতুন' : 'new'}`
                        : '+12%'}
                    </span>
                  </button>

                  {/* Card 2: Today's Earning */}
                  <button
                    type="button"
                    onClick={() => setActiveTab('wallet')}
                    className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex flex-col items-center justify-center text-center space-y-1 hover:border-orange-200 transition-colors cursor-pointer"
                  >
                    <Wallet className="w-5 h-5 text-[#FF6B1A] mb-0.5" />
                    <span className="text-xs font-semibold text-slate-500">
                      {lang === 'bn' ? 'আজকের আয়' : "Today's Earning"}
                    </span>
                    <span className="text-2xl font-black font-mono tabular-nums text-[#202124]">
                      {formatPrice(salesMetrics.todayEarnings)}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-600">
                      <ArrowUp className="w-3 h-3" />
                      +15%
                    </span>
                  </button>

                  {/* Card 3: This Month */}
                  <button
                    type="button"
                    onClick={() => setActiveTab('analytics')}
                    className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex flex-col items-center justify-center text-center space-y-1 hover:border-orange-200 transition-colors cursor-pointer"
                  >
                    <TrendingUp className="w-5 h-5 text-[#FF6B1A] mb-0.5" />
                    <span className="text-xs font-semibold text-slate-500">
                      {lang === 'bn' ? 'এই মাস' : 'This Month'}
                    </span>
                    <span className="text-xl sm:text-2xl font-black font-mono tabular-nums text-[#202124]">
                      {formatPrice(salesMetrics.monthEarnings)}
                    </span>
                  </button>

                  {/* Card 4: Rating */}
                  <button
                    type="button"
                    onClick={() => setSettingsModal('profile')}
                    className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex flex-col items-center justify-center text-center space-y-1 hover:border-orange-200 transition-colors cursor-pointer"
                  >
                    <Star className="w-5 h-5 text-[#FF6B1A] fill-[#FF6B1A] mb-0.5" />
                    <span className="text-xs font-semibold text-slate-500">
                      {lang === 'bn' ? 'রেটিং' : 'Rating'}
                    </span>
                    <div className="flex items-center gap-1">
                      <span className="text-2xl font-black font-mono tabular-nums text-[#202124]">
                        {(restaurant.rating || 4.7).toFixed(1)}
                      </span>
                      <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                    </div>
                  </button>
                </div>

                {/* Complete Restaurant Dashboard KPIs (Delivery vs QR Ordering & Menu Stock) */}
                {(() => {
                  const qrOrdersList = qrBundle?.qrOrders || [];
                  const dineInCount = qrOrdersList.filter((o) => o.order_type === 'dine_in').length;
                  const takeawayCount = qrOrdersList.filter((o) => o.order_type === 'takeaway').length;
                  const qrPaidRevenue = qrOrdersList
                    .filter((o) => o.payment_status === 'paid' && o.preparation_status !== 'cancelled')
                    .reduce((s, o) => s + o.total_amount, 0);
                  const cancelledDelivery = restaurantOrders.filter(
                    (o) => o.status === 'cancelled'
                  ).length;
                  const cancelledQr = qrOrdersList.filter(
                    (o) => o.preparation_status === 'cancelled'
                  ).length;

                  return (
                    <div className="bg-white rounded-2xl border border-slate-100 p-4 shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                          {lang === 'bn'
                            ? 'রেস্তোরাঁ ও QR অর্ডারিং ড্যাশবোর্ড সামারি'
                            : 'Restaurant & QR Ordering Summary'}
                        </h4>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setActiveTab('qr')}
                            className="px-2.5 py-1 rounded-lg bg-orange-50 text-[#FF6B1A] text-[11px] font-extrabold cursor-pointer"
                          >
                            {lang === 'bn' ? 'QR অর্ডারিং →' : 'QR Ordering →'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveTab('kitchen')}
                            className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-extrabold cursor-pointer"
                          >
                            {lang === 'bn' ? 'কিচেন KDS →' : 'Kitchen KDS →'}
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                          <span className="text-slate-500 block">
                            {lang === 'bn' ? 'মোট অর্ডার (সব)' : 'Total Orders'}
                          </span>
                          <span className="text-base font-black font-mono text-[#202124]">
                            {restaurantOrders.length + qrOrdersList.length}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-100">
                          <span className="text-amber-800 block">
                            {lang === 'bn' ? 'পেন্ডিং অর্ডার' : 'Pending Orders'}
                          </span>
                          <span className="text-base font-black font-mono text-amber-700">
                            {salesMetrics.pendingCount +
                              qrOrdersList.filter((o) => o.preparation_status === 'new').length}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-100">
                          <span className="text-emerald-800 block">
                            {lang === 'bn' ? 'সম্পন্ন অর্ডার' : 'Completed Orders'}
                          </span>
                          <span className="text-base font-black font-mono text-emerald-700">
                            {salesMetrics.completedCount +
                              qrOrdersList.filter((o) => o.preparation_status === 'completed').length}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-rose-50/60 border border-rose-100">
                          <span className="text-rose-800 block">
                            {lang === 'bn' ? 'বাতিল অর্ডার' : 'Cancelled Orders'}
                          </span>
                          <span className="text-base font-black font-mono text-rose-700">
                            {cancelledDelivery + cancelledQr}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-indigo-50/60 border border-indigo-100">
                          <span className="text-indigo-800 block">
                            {lang === 'bn' ? 'মোট QR অর্ডার' : 'QR Orders'}
                          </span>
                          <span className="text-base font-black font-mono text-indigo-700">
                            {qrOrdersList.length}{' '}
                            <span className="text-[10px] font-normal">
                              ({formatPrice(qrPaidRevenue)})
                            </span>
                          </span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                          <span className="text-slate-500 block">
                            {lang === 'bn' ? 'ডাইন-ইন / টেকঅ্যাওয়ে' : 'Dine-in / Takeaway'}
                          </span>
                          <span className="text-base font-black font-mono text-[#202124]">
                            {dineInCount} / {takeawayCount}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                          <span className="text-slate-500 block">
                            {lang === 'bn' ? 'ডেলিভারি অর্ডার' : 'Delivery Orders'}
                          </span>
                          <span className="text-base font-black font-mono text-[#FF6B1A]">
                            {restaurantOrders.length}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                          <span className="text-slate-500 block">
                            {lang === 'bn' ? 'সচল / আনঅ্যাভেইলেবল খাবার' : 'Active / Out of Stock'}
                          </span>
                          <span className="text-base font-black font-mono text-emerald-700">
                            {salesMetrics.inStockCount}{' '}
                            <span className="text-rose-600">/ {salesMetrics.outOfStockCount}</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Boost Your Business Promo Banner */}
              <div className="bg-gradient-to-r from-[#FFF3E8] to-[#FFE7D1] rounded-2xl p-4 border border-orange-100 flex items-center justify-between gap-3">
                <div className="space-y-2">
                  <p className="text-sm font-extrabold text-[#202124] leading-snug">
                    {lang === 'bn'
                      ? 'PenguFood-এ আপনার ব্যবসা বাড়ান'
                      : 'Boost Your Business with PenguFood'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowTipsModal(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold shadow-xs cursor-pointer transition-colors"
                  >
                    <span>{lang === 'bn' ? 'টিপস দেখুন' : 'View Tips'}</span>
                    <span>→</span>
                  </button>
                </div>

                {/* Growth Bar + Arrow Illustration */}
                <svg viewBox="0 0 88 60" className="w-20 h-14 shrink-0" aria-hidden="true">
                  <rect x="10" y="38" width="12" height="16" rx="2" fill="#FFB27D" />
                  <rect x="27" y="30" width="12" height="24" rx="2" fill="#FF9248" />
                  <rect x="44" y="21" width="12" height="33" rx="2" fill="#FF7B28" />
                  <rect x="61" y="12" width="12" height="42" rx="2" fill="#FF6B1A" />
                  <path
                    d="M8 34 L34 22 L52 16 L76 4"
                    fill="none"
                    stroke="#E85B0D"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M66 3 L78 3 L75 14"
                    fill="none"
                    stroke="#E85B0D"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>
          </div>
        )}

        {/* ================= SCREEN 4: ORDERS ================= */}
        {activeTab === 'orders' && (
          <div>
            {/* Solid Orange Orders Header */}
            <div className="bg-[#FF6B1A] text-white px-4 pt-3.5 pb-7 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('home')}
                  className="w-9 h-9 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
                  aria-label="Back to Home"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <h2 className="text-lg font-extrabold tracking-tight">
                  {lang === 'bn' ? 'অর্ডারসমূহ' : 'Orders'}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleAutoPrint}
                  className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                    autoPosPrint
                      ? 'bg-white text-[#FF6B1A]'
                      : 'bg-white/15 text-white hover:bg-white/25'
                  }`}
                  title={lang === 'bn' ? 'অটো POS প্রিন্ট' : 'Auto POS Print'}
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">POS</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSupportModal(true)}
                  className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                  aria-label="Partner Support"
                >
                  <Headphones className="w-4 h-4 text-white" />
                </button>
              </div>
            </div>

            {/* Rounded White Content Sheet */}
            <div className="bg-[#FAFAFA] rounded-t-[26px] -mt-4 px-4 pt-4 space-y-3.5 min-h-[75vh]">
              {/* Filter Tabs */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                {(
                  [
                    {
                      id: 'new' as const,
                      label: `${lang === 'bn' ? 'নতুন' : 'New'} (${salesMetrics.pendingCount})`,
                    },
                    {
                      id: 'preparing' as const,
                      label: `${lang === 'bn' ? 'প্রস্তুত হচ্ছে' : 'Preparing'} (${salesMetrics.preparingCount})`,
                    },
                    {
                      id: 'on_the_way' as const,
                      label: `${lang === 'bn' ? 'পথে আছে' : 'On the Way'} (${salesMetrics.onTheWayCount})`,
                    },
                    {
                      id: 'completed' as const,
                      label: `${lang === 'bn' ? 'সম্পন্ন' : 'Done'} (${salesMetrics.completedCount})`,
                    },
                  ]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setOrderFilter(tab.id)}
                    className={`px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                      orderFilter === tab.id
                        ? 'bg-[#FF6B1A] text-white shadow-xs'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Orders Card List */}
              {filteredOrders.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-100 p-10 text-center space-y-2 mt-4">
                  <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-sm font-extrabold text-slate-700">
                    {lang === 'bn' ? 'এই বিভাগে কোনো অর্ডার নেই' : 'No orders in this tab'}
                  </p>
                  <p className="text-xs text-slate-400">
                    {lang === 'bn'
                      ? 'গ্রাহক নতুন অর্ডার দিলে সাথে সাথে এখানে চলে আসবে।'
                      : 'New incoming customer orders will appear right here.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3 pb-4">
                  {filteredOrders.map((order) => {
                    const myItems = order.items.filter(
                      (it) =>
                        it.restaurant_id === restaurant.id ||
                        foods.some((f) => f.id === it.food_id)
                    );
                    const itemsToShow = myItems.length > 0 ? myItems : order.items;
                    const itemCount = itemsToShow.reduce((acc, it) => acc + (it.quantity || 1), 0);
                    const restSubtotal = itemsToShow.reduce(
                      (acc, it) => acc + (it.unit_price || 0) * (it.quantity || 1),
                      0
                    );
                    const coords = extractOrderCoordinates(order);

                    return (
                      <div
                        key={order.id}
                        className="bg-white rounded-2xl border border-slate-100 p-4 shadow-[0_2px_12px_rgba(0,0,0,0.03)] space-y-2.5"
                      >
                        {/* Header Row: Code + Relative Time */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-[#202124] font-mono">
                            #{order.order_code || order.id.slice(-6).toUpperCase()}
                          </span>
                          <span className="text-xs font-medium text-slate-400">
                            {formatRelativeTime(order.created_at)}
                          </span>
                        </div>

                        {/* Price & Meta Info + Payment Verification Status */}
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-3 flex-wrap">
                            <span className="text-xl font-black font-mono text-[#202124]">
                              {formatPrice(restSubtotal || order.total_amount)}
                            </span>
                            <span className="text-xs font-semibold text-slate-500">
                              {itemCount} {itemCount === 1 ? 'item' : 'items'} •{' '}
                              {coords ? '1.5 km' : order.delivery_area || 'Local'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                                order.payment_method === 'zinipay'
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-orange-50 text-[#FF6B1A] border border-orange-200'
                              }`}
                            >
                              {order.payment_method === 'zinipay' ? 'ZiniPay Online' : 'COD'}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                                order.payment_status === 'paid' ||
                                order.payment_status === 'collected' ||
                                order.payment_status === 'settled'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {(order.payment_status || 'unpaid').toUpperCase()}
                            </span>
                            {(!order.payment_status || order.payment_status === 'unpaid') && (
                              <button
                                type="button"
                                onClick={() => {
                                  Store.updateOrderPaymentStatus(order.id, 'paid');
                                }}
                                className="px-2 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-extrabold cursor-pointer"
                              >
                                ✓ Verify Paid
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Thumbnails + Optional View Details Link */}
                        <div className="flex items-center justify-between gap-3 pt-0.5">
                          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                            {itemsToShow.slice(0, 4).map((it, idx) => {
                              const matchedFood = foods.find((f) => f.id === it.food_id);
                              const imgSrc =
                                matchedFood?.image_url ||
                                it.image_url ||
                                'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=160&auto=format&fit=crop&q=80';
                              return (
                                <div key={`${it.food_id}-${idx}`} className="relative shrink-0">
                                  <img
                                    src={imgSrc}
                                    alt={it.food_name_bn || it.food_name}
                                    className="w-14 h-12 rounded-xl object-cover border border-slate-100"
                                  />
                                  {it.quantity > 1 && (
                                    <span className="absolute -top-1.5 -right-1.5 bg-[#202124] text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full">
                                      x{it.quantity}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          <button
                            type="button"
                            onClick={() => setSelectedOrderDetails(order)}
                            className="text-xs font-bold text-[#FF6B1A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {lang === 'bn' ? 'বিস্তারিত →' : 'View Details →'}
                          </button>
                        </div>

                        {/* Action Buttons */}
                        {order.status === 'pending' ? (
                          <div className="grid grid-cols-2 gap-2.5 pt-1">
                            <button
                              type="button"
                              onClick={() => handleUpdateOrderStatus(order.id, 'confirmed')}
                              className="py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition-colors"
                            >
                              <Check className="w-4 h-4" />
                              <span>{lang === 'bn' ? 'গ্রহণ করুন' : 'Accept'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateOrderStatus(
                                  order.id,
                                  'cancelled',
                                  'রেস্তোরাঁ কর্তৃক বাতিল'
                                )
                              }
                              className="py-2.5 rounded-xl bg-white border border-orange-200 hover:bg-rose-50 text-[#FF6B1A] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                            >
                              <X className="w-4 h-4" />
                              <span>{lang === 'bn' ? 'বাতিল' : 'Reject'}</span>
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
                            <div className="flex items-center gap-2">
                              {order.status === 'confirmed' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateOrderStatus(order.id, 'preparing')}
                                  className="px-3.5 py-2 rounded-xl bg-[#FF6B1A] text-white text-xs font-bold cursor-pointer"
                                >
                                  {lang === 'bn' ? 'রান্না শুরু করুন' : 'Start Preparing'}
                                </button>
                              )}
                              {order.status === 'preparing' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateOrderStatus(order.id, 'ready')}
                                  className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                                >
                                  {lang === 'bn' ? 'খাবার প্রস্তুত' : 'Mark Ready'}
                                </button>
                              )}
                              {order.status === 'ready' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateOrderStatus(order.id, 'out_for_delivery')
                                  }
                                  className="px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
                                >
                                  {lang === 'bn' ? 'রাইডারকে দিন' : 'Hand to Rider'}
                                </button>
                              )}
                              {order.status === 'out_for_delivery' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateOrderStatus(order.id, 'delivered')}
                                  className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                                >
                                  {lang === 'bn' ? 'ডেলিভারি সম্পন্ন' : 'Mark Delivered'}
                                </button>
                              )}
                              {order.status === 'delivered' && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {lang === 'bn' ? 'সম্পন্ন' : 'Delivered'}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handlePrintOrder(order)}
                                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                                title={lang === 'bn' ? 'POS প্রিন্ট' : 'Print Receipt'}
                              >
                                <Printer
                                  className={`w-4 h-4 ${
                                    printingOrderId === order.id ? 'text-[#FF6B1A]' : ''
                                  }`}
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedPosOrder(order)}
                                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                                title={lang === 'bn' ? 'রসিদ দেখুন' : 'View Receipt'}
                              >
                                <FileText className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= SCREEN 5: MENU MANAGEMENT ================= */}
        {activeTab === 'menu' && (
          <div className="bg-white min-h-[82vh]">
            {/* Clean White Menu Header */}
            <div className="sticky top-0 z-30 bg-white px-4 h-14 flex items-center justify-between border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('home')}
                  className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-[#202124] cursor-pointer"
                  aria-label="Back to Home"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <h2 className="text-lg font-extrabold text-[#202124]">
                  {lang === 'bn' ? 'মেন্যু ম্যানেজমেন্ট' : 'Menu Management'}
                </h2>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowMenuDiscountPanel((v) => !v)}
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    showMenuDiscountPanel
                      ? 'bg-orange-100 text-[#FF6B1A]'
                      : 'hover:bg-slate-100 text-slate-700'
                  }`}
                  aria-label="Search & Discounts"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleOpenNewFoodModal}
                  className="w-9 h-9 rounded-full hover:bg-orange-50 text-[#FF6B1A] flex items-center justify-center cursor-pointer"
                  aria-label="Add Dish"
                >
                  <Plus className="w-5 h-5 stroke-[2.5]" />
                </button>
              </div>
            </div>

            <div className="p-4 space-y-4">
              {/* Optional Expandable Search, Category & Store-Wide Discount Controls */}
              {showMenuDiscountPanel && (
                <div className="p-3.5 rounded-2xl bg-[#FFF8F3] border border-orange-100 space-y-3 animate-in fade-in">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={menuSearch}
                      onChange={(e) => setMenuSearch(e.target.value)}
                      placeholder={lang === 'bn' ? 'খাবার খুঁজুন...' : 'Search dishes...'}
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-xs focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                    />
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('all')}
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                        selectedCategory === 'all'
                          ? 'bg-[#202124] text-white'
                          : 'bg-white border border-slate-200 text-slate-600'
                      }`}
                    >
                      All Categories
                    </button>
                    {categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                          selectedCategory === cat.id
                            ? 'bg-[#202124] text-white'
                            : 'bg-white border border-slate-200 text-slate-600'
                        }`}
                      >
                        {cat.name_bn || cat.name}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 pt-1 border-t border-orange-100">
                    <Percent className="w-4 h-4 text-[#FF6B1A] shrink-0" />
                    <span className="text-[11px] font-bold text-slate-700">
                      {lang === 'bn' ? 'সব খাবারে ছাড়:' : 'Bulk Discount %:'}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={bulkRestDiscountInput}
                      onChange={(e) => setBulkRestDiscountInput(e.target.value)}
                      className="w-16 px-2 py-1 rounded-lg bg-white border border-slate-200 text-xs font-mono text-center"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handleRestaurantBulkDiscount(Number(bulkRestDiscountInput) || 0)
                      }
                      className="px-3 py-1 rounded-lg bg-[#FF6B1A] text-white text-[11px] font-bold cursor-pointer"
                    >
                      Apply
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRestaurantBulkDiscount(0)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-600 text-[11px] font-bold cursor-pointer"
                    >
                      Off
                    </button>
                  </div>
                </div>
              )}

              {/* Availability Pills */}
              <div className="flex items-center gap-2">
                {(
                  [
                    { id: 'all' as const, label: lang === 'bn' ? 'সব' : 'All' },
                    { id: 'available' as const, label: lang === 'bn' ? 'পাওয়া যাচ্ছে' : 'Available' },
                    {
                      id: 'unavailable' as const,
                      label: lang === 'bn' ? 'স্টক শেষ' : 'Unavailable',
                    },
                  ]
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setMenuFilter(pill.id)}
                    className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      menuFilter === pill.id
                        ? 'bg-[#FF6B1A] text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              {/* Clean Food Divider List */}
              {displayedFoods.length === 0 ? (
                <div className="py-12 text-center space-y-2 border border-dashed border-slate-200 rounded-2xl">
                  <UtensilsCrossed className="w-9 h-9 text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-slate-700">
                    {lang === 'bn' ? 'কোনো খাবার পাওয়া যায়নি' : 'No menu items found'}
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenNewFoodModal}
                    className="px-4 py-2 rounded-xl bg-[#FF6B1A] text-white text-xs font-bold cursor-pointer"
                  >
                    + {lang === 'bn' ? 'নতুন খাবার যোগ করুন' : 'Add New Dish'}
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {displayedFoods.map((food) => (
                    <div key={food.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={
                            food.image_url ||
                            'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=160&auto=format&fit=crop&q=80'
                          }
                          alt={food.name_bn || food.name}
                          className="w-13 h-13 rounded-xl object-cover border border-slate-100 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-sm font-bold text-[#202124] truncate">
                              {food.name_bn || food.name}
                            </p>
                            {(food.discount_percent || 0) > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-orange-100 text-[#FF6B1A] text-[10px] font-extrabold shrink-0">
                                -{food.discount_percent}%
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className="text-xs font-bold font-mono text-slate-600">
                              {formatPrice(food.price)}
                            </span>
                            {food.original_price && food.original_price > food.price && (
                              <span className="text-[11px] font-mono text-slate-400 line-through">
                                {formatPrice(food.original_price)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        {showMenuDiscountPanel && (
                          <div className="hidden sm:flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              max={90}
                              placeholder="%"
                              value={
                                customFoodDiscounts[food.id] ??
                                String(food.discount_percent || '')
                              }
                              onChange={(e) =>
                                setCustomFoodDiscounts((prev) => ({
                                  ...prev,
                                  [food.id]: e.target.value,
                                }))
                              }
                              className="w-11 px-1.5 py-1 rounded-lg border border-slate-200 text-[11px] font-mono text-center"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                handleQuickFoodDiscount(
                                  food,
                                  Number(customFoodDiscounts[food.id] || 0)
                                )
                              }
                              className="px-2 py-1 rounded-lg bg-orange-50 text-[#FF6B1A] text-[10px] font-bold cursor-pointer"
                            >
                              %
                            </button>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenEditFoodModal(food)}
                          className="p-2 rounded-lg text-slate-500 hover:text-[#202124] hover:bg-slate-100 cursor-pointer"
                          aria-label="Edit Dish"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {showMenuDiscountPanel && (
                          <button
                            type="button"
                            onClick={() => handleDeleteFood(food.id, food.name_bn || food.name)}
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            aria-label="Delete Dish"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          role="switch"
                          aria-checked={food.is_available}
                          onClick={() => handleToggleFoodAvailability(food)}
                          className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer flex items-center ${
                            food.is_available
                              ? 'bg-emerald-500 justify-end'
                              : 'bg-slate-300 justify-start'
                          }`}
                          aria-label="Toggle availability"
                        >
                          <span className="w-5 h-5 rounded-full bg-white shadow-xs block" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Bottom Tip Callout */}
              <div className="bg-[#FFF3E8] border border-orange-100 rounded-2xl p-3.5 flex items-center gap-3">
                <div className="w-7 h-7 rounded-full bg-[#FF6B1A] text-white flex items-center justify-center shrink-0">
                  <Info className="w-4 h-4" />
                </div>
                <p className="text-xs font-bold text-[#202124]">
                  {lang === 'bn'
                    ? 'বেশি অর্ডার পেতে আপনার মেন্যু নিয়মিত আপডেট রাখুন!'
                    : 'Keep your menu updated to get more orders!'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ================= SCREEN 6: ANALYTICS ================= */}
        {activeTab === 'analytics' && (
          <div className="bg-[#FAFAFA] min-h-[82vh]">
            {/* Clean White Analytics Header */}
            <div className="sticky top-0 z-30 bg-white px-4 h-14 flex items-center justify-between border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('home')}
                  className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-[#202124] cursor-pointer"
                  aria-label="Back to Home"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <h2 className="text-lg font-extrabold text-[#202124]">
                  {lang === 'bn' ? 'অ্যানালিটিক্স' : 'Analytics'}
                </h2>
              </div>

              <div className="flex items-center gap-1.5 bg-slate-100 px-2.5 py-1.5 rounded-xl border border-slate-200/70">
                <Calendar className="w-3.5 h-3.5 text-slate-600" />
                <select
                  value={selectedPeriod}
                  onChange={(e) => setSelectedPeriod(e.target.value as any)}
                  className="bg-transparent text-xs font-bold text-[#202124] focus:outline-hidden cursor-pointer"
                >
                  <option value="today">{lang === 'bn' ? 'আজকে' : 'Today'}</option>
                  <option value="week">{lang === 'bn' ? 'এই সপ্তাহ' : 'This Week'}</option>
                  <option value="month">{lang === 'bn' ? 'এই মাস' : 'This Month'}</option>
                  <option value="all">{lang === 'bn' ? 'সব সময়' : 'All Time'}</option>
                </select>
              </div>
            </div>

            <div className="p-4 space-y-4">
              {/* 2 Analytics KPI Cards */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-1">
                  <ShoppingCart className="w-5 h-5 text-[#FF6B1A]" />
                  <p className="text-xs font-semibold text-slate-500">
                    {lang === 'bn' ? 'মোট অর্ডার' : 'Total Orders'}
                  </p>
                  <p className="text-2xl font-black font-mono tabular-nums text-[#202124]">
                    {salesMetrics.totalOrders}
                  </p>
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-600">
                    <ArrowUp className="w-3 h-3" />
                    +18%
                  </span>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-1">
                  <Wallet className="w-5 h-5 text-[#FF6B1A]" />
                  <p className="text-xs font-semibold text-slate-500">
                    {lang === 'bn' ? 'মোট বিক্রয়' : 'Total Sales'}
                  </p>
                  <p className="text-xl sm:text-2xl font-black font-mono tabular-nums text-[#202124]">
                    {formatPrice(salesMetrics.grossSales)}
                  </p>
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-600">
                    <ArrowUp className="w-3 h-3" />
                    +20%
                  </span>
                </div>
              </div>

              {/* Sales Overview SVG Chart */}
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-[#202124]">
                    {lang === 'bn' ? 'বিক্রয় চিত্র' : 'Sales Overview'}
                  </h3>
                  <span className="text-[11px] font-bold text-slate-400">
                    {lang === 'bn' ? 'নিট:' : 'Net:'} {formatPrice(salesMetrics.netEarnings)}
                  </span>
                </div>

                <div className="flex items-stretch gap-2">
                  <div className="flex flex-col justify-between text-[10px] font-bold font-mono text-slate-400 py-2">
                    <span>{Math.round(chartSvgData.maxVal / 1000)}k</span>
                    <span>{Math.round((chartSvgData.maxVal * 0.66) / 1000)}k</span>
                    <span>{Math.round((chartSvgData.maxVal * 0.33) / 1000)}k</span>
                    <span>0k</span>
                  </div>
                  <div className="flex-1">
                    <svg
                      viewBox={`0 0 ${chartSvgData.width} ${chartSvgData.height}`}
                      className="w-full h-36 overflow-visible"
                    >
                      <defs>
                        <linearGradient id="partnerSalesArea" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#FF6B1A" stopOpacity="0.24" />
                          <stop offset="100%" stopColor="#FF6B1A" stopOpacity="0.02" />
                        </linearGradient>
                      </defs>
                      {[0.2, 0.5, 0.8].map((ratio) => (
                        <line
                          key={ratio}
                          x1={10}
                          x2={chartSvgData.width - 10}
                          y1={chartSvgData.height * ratio}
                          y2={chartSvgData.height * ratio}
                          stroke="#F1F5F9"
                          strokeWidth="1"
                        />
                      ))}
                      {chartSvgData.areaPath && (
                        <path d={chartSvgData.areaPath} fill="url(#partnerSalesArea)" />
                      )}
                      {chartSvgData.linePath && (
                        <path
                          d={chartSvgData.linePath}
                          fill="none"
                          stroke="#FF6B1A"
                          strokeWidth="2.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}
                      {chartSvgData.points.map((pt) => (
                        <circle
                          key={pt.label}
                          cx={pt.x}
                          cy={pt.y}
                          r="4.5"
                          fill="#FF6B1A"
                          stroke="#FFFFFF"
                          strokeWidth="2"
                        />
                      ))}
                    </svg>
                    <div className="flex items-center justify-between px-4 text-[11px] font-bold text-slate-500">
                      {salesMetrics.weeklySeries.map((s) => (
                        <span key={s.label}>{s.label}</span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Top Selling Items */}
              <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-[#202124]">
                    {lang === 'bn' ? 'সর্বাধিক বিক্রিত খাবার' : 'Top Selling Items'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('menu')}
                    className="text-xs font-bold text-[#FF6B1A] cursor-pointer"
                  >
                    {lang === 'bn' ? 'সব দেখুন →' : 'See all →'}
                  </button>
                </div>

                {salesMetrics.topSellingItems.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">
                    {lang === 'bn' ? 'এখনও কোনো বিক্রয় তথ্য নেই' : 'No sales history yet'}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {salesMetrics.topSellingItems.map((item) => {
                      const maxItemCount = Math.max(
                        1,
                        salesMetrics.topSellingItems[0]?.count || 1
                      );
                      const pct = Math.max(12, Math.round((item.count / maxItemCount) * 100));
                      return (
                        <div key={item.id} className="flex items-center gap-3">
                          <img
                            src={
                              item.image ||
                              'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=160&auto=format&fit=crop&q=80'
                            }
                            alt={item.nameBn || item.name}
                            className="w-12 h-12 rounded-xl object-cover border border-slate-100 shrink-0"
                          />
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-bold text-[#202124] truncate">
                                {item.nameBn || item.name}
                              </p>
                              <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                                {item.count} {lang === 'bn' ? 'অর্ডার' : 'orders'}
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#FF6B1A] rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* QR Sales Reports (0% Commission) vs Delivery Sales & Staff RBAC */}
            <RestaurantQrReportsPanel
              restaurant={restaurant}
              bundle={qrBundle}
              deliveryOrders={restaurantOrders}
              activeRole={activeStaffRole}
              onChangeActiveRole={setActiveStaffRole}
              onRefreshBundle={refreshQrBundle}
            />
          </div>
        )}

        {/* ================= MODULE 4: QR ORDERING & TABLE MANAGEMENT ================= */}
        {activeTab === 'qr' && (
          <RestaurantQrOrderingPanel
            restaurant={restaurant}
            bundle={qrBundle}
            activeStaffRole={activeStaffRole}
            activeStaffName={restaurant.owner_name || 'Restaurant Staff'}
            onRefresh={refreshQrBundle}
            navigate={navigate}
            initialSubTab={qrInitialSubTab}
            paymentReturnBanner={qrPaymentReturnBanner}
            onClearPaymentReturnBanner={() => setQrPaymentReturnBanner(null)}
          />
        )}

        {/* ================= MODULE 5: KITCHEN DISPLAY SYSTEM (KDS) ================= */}
        {activeTab === 'kitchen' && (
          <RestaurantKitchenPanel
            restaurant={restaurant}
            deliveryOrders={restaurantOrders}
            qrOrders={qrBundle?.qrOrders || []}
            activeStaffRole={activeStaffRole}
            activeStaffName={restaurant.owner_name || 'Kitchen Staff'}
            onRefresh={refreshQrBundle}
          />
        )}

        {/* ================= SCREEN 7: PAYOUTS & WALLET ================= */}
        {activeTab === 'wallet' && (
          <div className="bg-white min-h-[82vh]">
            {/* Clean White Wallet Header */}
            <div className="sticky top-0 z-30 bg-white px-4 h-14 flex items-center justify-between border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('home')}
                  className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-[#202124] cursor-pointer"
                  aria-label="Back to Home"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <h2 className="text-lg font-extrabold text-[#202124]">
                  {lang === 'bn' ? 'পে-আউট ও ওয়ালেট' : 'Payouts & Wallet'}
                </h2>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleExportTransactionsPdf}
                  className="w-9 h-9 rounded-full hover:bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                  title="PDF Export"
                >
                  <FileText className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleExportTransactionsCsv}
                  className="w-9 h-9 rounded-full hover:bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                  title="CSV Export"
                >
                  <Download className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 space-y-4">
              {/* Wallet Balance Peach Card */}
              <div className="bg-gradient-to-r from-[#FFF3E8] to-[#FFE7D1] rounded-2xl p-4 border border-orange-100 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-[#FF6B1A] text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-600">
                      {lang === 'bn' ? 'ওয়ালেট ব্যালেন্স' : 'Wallet Balance'}
                    </p>
                    <p className="text-2xl font-black font-mono tabular-nums text-[#202124]">
                      {formatPrice(payoutFinancials.currentBalanceAwaitingPayout)}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleOpenPayoutModal}
                  className="px-4 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold shadow-xs shrink-0 cursor-pointer transition-colors"
                >
                  {lang === 'bn' ? 'উত্তোলন' : 'Withdraw'}
                </button>
              </div>

              {/* Optional Expandable Full Filter/Search Ledger */}
              {showAllTransactions && (
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5 animate-in fade-in">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={payoutSearch}
                      onChange={(e) => setPayoutSearch(e.target.value)}
                      placeholder={lang === 'bn' ? 'রেফারেন্স বা বিবরণ খুঁজুন...' : 'Search ref or details...'}
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-xs focus:outline-hidden"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'sales', label: 'Order Payouts' },
                        { id: 'payouts', label: 'Withdrawals' },
                        { id: 'pending', label: 'Pending' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setPayoutTxFilter(f.id)}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                          payoutTxFilter === f.id
                            ? 'bg-[#FF6B1A] text-white'
                            : 'bg-white border border-slate-200 text-slate-600'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 pt-1">
                    <span>
                      {lang === 'bn' ? 'নিট আয়:' : 'Net:'}{' '}
                      <strong className="text-emerald-700 font-mono">
                        {formatPrice(periodFilteredSummary.netEarnings)}
                      </strong>
                    </span>
                    <span>
                      {lang === 'bn' ? 'উত্তোলনকৃত:' : 'Disbursed:'}{' '}
                      <strong className="text-[#202124] font-mono">
                        {formatPrice(periodFilteredSummary.totalPayoutsDisbursed)}
                      </strong>
                    </span>
                  </div>
                </div>
              )}

              {/* Recent Transactions List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-[#202124]">
                    {lang === 'bn' ? 'সাম্প্রতিক লেনদেন' : 'Recent Transactions'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAllTransactions((v) => !v)}
                    className="text-xs font-bold text-[#FF6B1A] cursor-pointer"
                  >
                    {showAllTransactions
                      ? lang === 'bn'
                        ? 'কম দেখুন'
                        : 'Show less'
                      : lang === 'bn'
                      ? 'সব দেখুন →'
                      : 'See all →'}
                  </button>
                </div>

                {displayedTransactions.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-8 border border-dashed border-slate-200 rounded-2xl">
                    {lang === 'bn' ? 'কোনো লেনদেন পাওয়া যায়নি' : 'No transactions yet'}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {displayedTransactions.map((tx) => {
                      const isCredit = tx.netAmount >= 0;
                      return (
                        <div key={tx.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                                isCredit
                                  ? 'bg-emerald-500 text-white'
                                  : 'bg-blue-500 text-white'
                              }`}
                            >
                              {isCredit ? (
                                <ArrowUp className="w-4 h-4" />
                              ) : (
                                <ArrowDown className="w-4 h-4" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-bold text-[#202124] truncate">
                                {tx.type === 'sale'
                                  ? lang === 'bn'
                                    ? `অর্ডার পে-আউট (${tx.ref})`
                                    : `Order Payout (${tx.ref})`
                                  : lang === 'bn'
                                  ? 'উত্তোলন অনুরোধ'
                                  : 'Withdrawal Request'}
                              </p>
                              <p className="text-[11px] text-slate-400 truncate">
                                {new Date(tx.date).toLocaleString(
                                  lang === 'bn' ? 'bn-BD' : 'en-US',
                                  {
                                    month: 'short',
                                    day: 'numeric',
                                    hour: 'numeric',
                                    minute: '2-digit',
                                  }
                                )}
                              </p>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <span
                              className={`text-sm font-extrabold font-mono tabular-nums ${
                                isCredit ? 'text-emerald-600' : 'text-[#FF4D2D]'
                              }`}
                            >
                              {isCredit ? '+' : '-'}
                              {formatPrice(Math.abs(tx.netAmount))}
                            </span>
                            {tx.type === 'payout' && tx.status !== 'settled' && (
                              <p className="text-[10px] font-bold text-amber-600 uppercase">
                                {tx.status}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Minimum Withdrawal Callout */}
              <div className="bg-[#FFF3E8] border border-orange-100 rounded-2xl py-3 px-4 text-center">
                <p className="text-xs font-bold text-[#202124]">
                  {lang === 'bn'
                    ? 'সর্বনিম্ন উত্তোলন: ৳১০০'
                    : 'Minimum Withdrawal: ৳100'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ================= SCREEN 8: RESTAURANT SETTINGS ================= */}
        {activeTab === 'settings' && (
          <div className="bg-[#FAFAFA] min-h-[82vh]">
            {/* Clean White Settings Header */}
            <div className="sticky top-0 z-30 bg-white px-4 h-14 flex items-center justify-between border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('home')}
                  className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-[#202124] cursor-pointer"
                  aria-label="Back to Home"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <h2 className="text-lg font-extrabold text-[#202124]">
                  {lang === 'bn' ? 'রেস্তোরাঁ সেটিংস' : 'Restaurant Settings'}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => navigate(`/restaurant/${restaurant.id}`)}
                className="text-xs font-bold text-[#FF6B1A] flex items-center gap-1 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'প্রিভিউ' : 'Preview'}</span>
              </button>
            </div>

            <div className="p-4 space-y-3.5">
              {/* Restaurant Summary Identity Card */}
              <div className="bg-white rounded-2xl p-3.5 border border-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex items-center gap-3.5">
                <img
                  src={
                    restaurant.image_url ||
                    'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=300&auto=format&fit=crop&q=80'
                  }
                  alt={restaurant.name_bn || restaurant.name}
                  className="w-16 h-16 rounded-xl object-cover border border-slate-100 shrink-0"
                />
                <div className="min-w-0 space-y-1">
                  <h3 className="text-base font-extrabold text-[#202124] truncate">
                    {restaurant.name_bn || restaurant.name}
                  </h3>
                  <div className="flex items-center gap-1 text-xs font-bold text-[#202124]">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span className="font-mono">{(restaurant.rating || 4.7).toFixed(1)}</span>
                    <span className="text-slate-400 font-medium">
                      ({restaurant.review_count || '1.2k'} {lang === 'bn' ? 'রিভিউ' : 'reviews'})
                    </span>
                  </div>
                  <span className="inline-block px-2.5 py-0.5 rounded-lg bg-[#FFF4DC] text-[#9A6300] text-[11px] font-bold border border-amber-200/70">
                    {lang === 'bn' ? 'পার্টনার' : 'Partner'}
                  </span>
                </div>
              </div>

              {/* Status, Location, Contact Rows */}
              <div className="bg-white rounded-2xl border border-slate-100 divide-y divide-slate-100">
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <StoreIcon className="w-5 h-5 text-[#FF6B1A]" />
                    <span className="text-sm font-bold text-[#202124]">
                      {lang === 'bn' ? 'রেস্তোরাঁ স্ট্যাটাস' : 'Restaurant Status'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`text-xs font-bold ${
                        restaurant.is_active ? 'text-emerald-600' : 'text-slate-400'
                      }`}
                    >
                      {restaurant.is_active
                        ? lang === 'bn'
                          ? 'খোলা'
                          : 'Open'
                        : lang === 'bn'
                        ? 'বন্ধ'
                        : 'Closed'}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={restaurant.is_active}
                      onClick={handleToggleStoreOpen}
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer flex items-center ${
                        restaurant.is_active
                          ? 'bg-emerald-500 justify-end'
                          : 'bg-slate-300 justify-start'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow-xs block" />
                    </button>
                  </div>
                </div>

                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 shrink-0">
                    <MapPin className="w-5 h-5 text-slate-600" />
                    <span className="text-sm font-bold text-[#202124]">
                      {lang === 'bn' ? 'ঠিকানা' : 'Location'}
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-slate-500 text-right truncate max-w-[190px]">
                    {restaurant.address_bn || restaurant.address}
                  </span>
                </div>

                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 shrink-0">
                    <Phone className="w-5 h-5 text-slate-600" />
                    <span className="text-sm font-bold text-[#202124]">
                      {lang === 'bn' ? 'যোগাযোগ' : 'Contact Info'}
                    </span>
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-600">
                    {restaurant.account_phone || 'Not set'}
                  </span>
                </div>
              </div>

              {/* Navigation Setting Rows */}
              <div className="bg-white rounded-2xl border border-slate-100 divide-y divide-slate-100">
                <button
                  type="button"
                  onClick={() => setSettingsModal('profile')}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-orange-50 text-[#FF6B1A] flex items-center justify-center shrink-0">
                      <Palette className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#202124]">
                        {lang === 'bn' ? 'রেস্তোরাঁ প্রোফাইল' : 'Restaurant Profile'}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {lang === 'bn'
                          ? 'নাম, ছবি, লোগো ও কার্ড ডিজাইন আপডেট করুন'
                          : 'Update your restaurant details & card design'}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => setSettingsModal('hours')}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-orange-50 text-[#FF6B1A] flex items-center justify-center shrink-0">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#202124]">
                        {lang === 'bn' ? 'সময় ও ডেলিভারি' : 'Business Hours'}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {lang === 'bn'
                          ? 'ডেলিভারি সময়, ন্যূনতম অর্ডার ও GPS সেট করুন'
                          : 'Set opening hours & GPS coordinates'}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => setSettingsModal('account')}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-orange-50 text-[#FF6B1A] flex items-center justify-center shrink-0">
                      <Settings className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#202124]">
                        {lang === 'bn' ? 'অ্যাকাউন্ট সেটিংস' : 'Account Settings'}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {lang === 'bn'
                          ? 'পে-আউট মাধ্যম ও অ্যাকাউন্ট পরিচালনা করুন'
                          : 'Configure payout account & security'}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-3 rounded-2xl bg-white border border-rose-200 hover:bg-rose-50 text-rose-600 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>{lang === 'bn' ? 'লগআউট করুন' : 'Log Out'}</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* ================= ORDER DETAILS MODAL ================= */}
      {selectedOrderDetails && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full max-h-[88vh] overflow-y-auto p-5 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#202124]">
                  #{selectedOrderDetails.order_code || selectedOrderDetails.id.slice(-6).toUpperCase()}
                </h3>
                <p className="text-xs text-slate-500">
                  {new Date(selectedOrderDetails.created_at).toLocaleString(
                    lang === 'bn' ? 'bn-BD' : 'en-US'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrderDetails(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#202124]">
                  {selectedOrderDetails.customer_name}
                </span>
                <a
                  href={`tel:${selectedOrderDetails.customer_phone}`}
                  className="font-mono font-bold text-[#FF6B1A] flex items-center gap-1"
                >
                  <Phone className="w-3.5 h-3.5" />
                  {selectedOrderDetails.customer_phone}
                </a>
              </div>
              <p className="text-slate-600">
                {selectedOrderDetails.delivery_area} — {selectedOrderDetails.delivery_address}
              </p>
              {(() => {
                const coords = extractOrderCoordinates(selectedOrderDetails);
                if (!coords) return null;
                return (
                  <a
                    href={getGoogleMapsSearchUrl(coords.latitude, coords.longitude)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-blue-600 font-bold hover:underline pt-1"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>{formatGoogleMapsCoords(coords.latitude, coords.longitude)}</span>
                  </a>
                );
              })()}
              {selectedOrderDetails.special_instructions && (
                <p className="text-amber-700 font-semibold pt-1">
                  নোট: {selectedOrderDetails.special_instructions}
                </p>
              )}
              <div className="pt-2 mt-1 border-t border-slate-200/70 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-600">Payment:</span>
                  <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-extrabold text-slate-800">
                    {selectedOrderDetails.payment_method === 'zinipay'
                      ? 'Online Payment (ZiniPay)'
                      : 'Cash on Delivery (COD)'}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                      selectedOrderDetails.payment_status === 'paid' ||
                      selectedOrderDetails.payment_status === 'collected' ||
                      selectedOrderDetails.payment_status === 'settled'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {(selectedOrderDetails.payment_status || 'unpaid').toUpperCase()}
                  </span>
                </div>
                {(!selectedOrderDetails.payment_status ||
                  selectedOrderDetails.payment_status === 'unpaid') && (
                  <button
                    type="button"
                    onClick={() => {
                      const updated = Store.updateOrderPaymentStatus(
                        selectedOrderDetails.id,
                        'paid'
                      );
                      if (updated) setSelectedOrderDetails({ ...updated });
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-extrabold cursor-pointer"
                  >
                    ✓ Verify & Mark PAID
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2 divide-y divide-slate-100">
              {selectedOrderDetails.items.map((it, idx) => (
                <div key={idx} className="pt-2 flex items-center justify-between text-xs">
                  <span className="font-bold text-[#202124]">
                    {it.quantity}x {it.food_name_bn || it.food_name}
                  </span>
                  <span className="font-mono font-bold text-slate-700">
                    {formatPrice((it.unit_price || 0) * (it.quantity || 1))}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => handlePrintOrder(selectedOrderDetails)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>POS Print</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const ord = selectedOrderDetails;
                  setSelectedOrderDetails(null);
                  setSelectedPosOrder(ord);
                }}
                className="flex-1 py-2.5 rounded-xl bg-[#FF6B1A] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                <span>View Receipt</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= TIPS MODAL ================= */}
      {showTipsModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-[#202124]">
                {lang === 'bn' ? 'বিক্রয় বাড়ানোর টিপস' : 'Growth Tips'}
              </h3>
              <button
                type="button"
                onClick={() => setShowTipsModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <ul className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
              <li className="p-3 rounded-xl bg-orange-50/70 border border-orange-100 font-semibold">
                ১. প্রতিটি খাবারের স্পষ্ট ছবি ও সঠিক মূল্য যুক্ত করুন — এতে অর্ডার ৪০% বাড়ে।
              </li>
              <li className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-100 font-semibold">
                ২. জনপ্রিয় খাবারে ১০%-২০% ডিসকাউন্ট দিলে গ্রাহক হোমপেজ থেকেই সহজে খুঁজে পায়।
              </li>
              <li className="p-3 rounded-xl bg-blue-50/70 border border-blue-100 font-semibold">
                ৩. পিক আওয়ারে দ্রুত অর্ডার গ্রহণ (Accept) করে স্ট্যাটাস আপডেট রাখুন।
              </li>
            </ul>
            <button
              type="button"
              onClick={() => {
                setShowTipsModal(false);
                setActiveTab('menu');
              }}
              className="w-full py-2.5 rounded-xl bg-[#FF6B1A] text-white text-xs font-extrabold cursor-pointer"
            >
              {lang === 'bn' ? 'মেন্যুতে যান' : 'Go to Menu'}
            </button>
          </div>
        </div>
      )}

      {/* ================= PARTNER SUPPORT MODAL ================= */}
      {showSupportModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4 text-center animate-in fade-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-orange-100 text-[#FF6B1A] flex items-center justify-center mx-auto">
              <Headphones className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#202124]">
                {lang === 'bn' ? 'পার্টনার সাপোর্ট হেল্পলাইন' : 'Partner Support'}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {lang === 'bn'
                  ? 'যেকোনো অর্ডার বা পে-আউট সহায়তার জন্য সরাসরি কল করুন।'
                  : 'Contact PenguFood partner support for urgent order assistance.'}
              </p>
            </div>
            <div className="flex gap-2">
              <a
                href="tel:01813097020"
                className="flex-1 py-2.5 rounded-xl bg-[#FF6B1A] text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
              >
                <Phone className="w-4 h-4" />
                <span>Call Support</span>
              </a>
              <button
                type="button"
                onClick={() => setShowSupportModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= SETTINGS: PROFILE & CARD DESIGN MODAL ================= */}
      {settingsModal === 'profile' && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-[#202124]">
                {lang === 'bn' ? 'রেস্তোরাঁ প্রোফাইল ও কার্ড ডিজাইন' : 'Restaurant Profile & Card Design'}
              </h3>
              <button
                type="button"
                onClick={() => setSettingsModal('none')}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {profileSuccessMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{profileSuccessMsg}</span>
              </div>
            )}
            {profileErrorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{profileErrorMsg}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                handleSaveProfile(e);
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">নাম (বাংলা) *</label>
                  <input
                    type="text"
                    required
                    value={profileForm.name_bn}
                    onChange={(e) => setProfileForm({ ...profileForm, name_bn: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">নাম (ইংরেজি) *</label>
                  <input
                    type="text"
                    required
                    value={profileForm.name}
                    onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">মালিকের নাম</label>
                  <input
                    type="text"
                    value={profileForm.owner_name}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, owner_name: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">প্রাইমারি ফোন</label>
                  <input
                    type="tel"
                    value={profileForm.account_phone}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, account_phone: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ঠিকানা *</label>
                <input
                  type="text"
                  required
                  value={profileForm.address_bn}
                  onChange={(e) =>
                    setProfileForm({
                      ...profileForm,
                      address_bn: e.target.value,
                      address: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <DirectImageUpload
                  value={profileForm.image_url}
                  onChange={(url) => setProfileForm({ ...profileForm, image_url: url })}
                  label="রেস্তোরাঁ লোগো / ছবি"
                />
                <DirectImageUpload
                  value={profileForm.banner_url}
                  onChange={(url) => setProfileForm({ ...profileForm, banner_url: url })}
                  label="স্টোর কভার ব্যানার"
                />
              </div>

              {/* Card Design Studio */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <p className="text-xs font-extrabold text-[#202124]">
                  গ্রাহক হোমপেজ কার্ড থিম ও প্রিভিউ
                </p>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {CARD_THEME_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectCardThemePreset(preset.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        cardDesign.themePreset === preset.id
                          ? 'border-[#FF6B1A] bg-orange-50 text-[#FF6B1A]'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {preset.labelBn}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={cardDesign.layoutStyle}
                    onChange={(e) =>
                      setCardDesign({
                        ...cardDesign,
                        layoutStyle: e.target.value as RestaurantCardLayout,
                      })
                    }
                    className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-bold"
                  >
                    <option value="split">Split</option>
                    <option value="overlay">Overlay</option>
                    <option value="circle">Circle</option>
                    <option value="compact">Compact</option>
                    <option value="offer">Offer</option>
                  </select>
                  <select
                    value={cardDesign.borderStyle}
                    onChange={(e) =>
                      setCardDesign({
                        ...cardDesign,
                        borderStyle: e.target.value as RestaurantCardBorder,
                      })
                    }
                    className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-bold"
                  >
                    <option value="none">Clean</option>
                    <option value="solid">Solid</option>
                    <option value="glow">Glow</option>
                  </select>
                  <input
                    type="text"
                    value={cardDesign.badgeText || ''}
                    onChange={(e) => setCardDesign({ ...cardDesign, badgeText: e.target.value })}
                    placeholder="ব্যাজ (টপ রেস্তোরাঁ)"
                    className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px]"
                  />
                </div>

                <div className="max-w-xs mx-auto pointer-events-none">
                  <RestaurantSliderCard
                    restaurant={{
                      ...restaurant,
                      name: profileForm.name || restaurant.name,
                      name_bn: profileForm.name_bn || restaurant.name_bn,
                      image_url: profileForm.image_url || restaurant.image_url,
                      banner_url: profileForm.banner_url || restaurant.banner_url,
                      card_design: cardDesign,
                    }}
                    index={0}
                    lang={lang}
                    onClick={() => {}}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSettingsModal('none')}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  বন্ধ করুন
                </button>
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="px-5 py-2 rounded-xl bg-[#FF6B1A] text-white text-xs font-extrabold cursor-pointer"
                >
                  {isSavingProfile ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= SETTINGS: BUSINESS HOURS & GPS MODAL ================= */}
      {settingsModal === 'hours' && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-[#202124]">
                {lang === 'bn' ? 'সময়, ডেলিভারি ও GPS' : 'Business Hours & GPS'}
              </h3>
              <button
                type="button"
                onClick={() => setSettingsModal('none')}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {profileSuccessMsg && (
              <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold">
                {profileSuccessMsg}
              </div>
            )}

            <form
              onSubmit={(e) => {
                handleSaveProfile(e);
              }}
              className="space-y-3.5"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">ডেলিভারি সময়</label>
                  <input
                    type="text"
                    value={profileForm.delivery_time}
                    onChange={(e) =>
                      setProfileForm({ ...profileForm, delivery_time: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    ন্যূনতম অর্ডার (৳)
                  </label>
                  <input
                    type="number"
                    value={profileForm.min_order}
                    onChange={(e) => setProfileForm({ ...profileForm, min_order: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#202124]">GPS কোঅর্ডিনেট</span>
                  <button
                    type="button"
                    onClick={handleDetectProfileGPS}
                    className="px-2.5 py-1 rounded-lg bg-[#FF6B1A] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Navigation className="w-3 h-3" />
                    <span>Auto-Detect</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={profileForm.latitude}
                    onChange={(e) => setProfileForm({ ...profileForm, latitude: e.target.value })}
                    placeholder="Latitude"
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={profileForm.longitude}
                    onChange={(e) => setProfileForm({ ...profileForm, longitude: e.target.value })}
                    placeholder="Longitude"
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSettingsModal('none')}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="px-5 py-2 rounded-xl bg-[#FF6B1A] text-white text-xs font-extrabold cursor-pointer"
                >
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= SETTINGS: ACCOUNT & PAYOUT CONFIG MODAL ================= */}
      {settingsModal === 'account' && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-[#202124]">
                {lang === 'bn' ? 'ডিফল্ট পে-আউট অ্যাকাউন্ট' : 'Payout Account Settings'}
              </h3>
              <button
                type="button"
                onClick={() => setSettingsModal('none')}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                handleSavePayoutConfig(e);
                setSettingsModal('none');
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">পেমেন্ট মাধ্যম</label>
                <select
                  value={payoutConfigForm.type}
                  onChange={(e) =>
                    setPayoutConfigForm({ ...payoutConfigForm, type: e.target.value as any })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold"
                >
                  <option value="bkash">bKash (বিকাশ)</option>
                  <option value="nagad">Nagad (নগদ)</option>
                  <option value="rocket">Rocket (রকেট)</option>
                  <option value="bank">Bank Transfer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">অ্যাকাউন্ট নম্বর</label>
                <input
                  type="text"
                  value={payoutConfigForm.account_number}
                  onChange={(e) =>
                    setPayoutConfigForm({ ...payoutConfigForm, account_number: e.target.value })
                  }
                  placeholder="01XXXXXXXXX"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">হিসেবধারীর নাম</label>
                <input
                  type="text"
                  value={payoutConfigForm.account_name}
                  onChange={(e) =>
                    setPayoutConfigForm({ ...payoutConfigForm, account_name: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="flex justify-between items-center gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(restaurant.id);
                    setActionSuccessMsg('স্টোর ID কপি হয়েছে!');
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy ID</span>
                </button>
                <button
                  type="submit"
                  disabled={isSavingPayoutConfig}
                  className="px-5 py-2 rounded-xl bg-[#FF6B1A] text-white text-xs font-extrabold cursor-pointer"
                >
                  {isSavingPayoutConfig ? 'সংরক্ষণ হচ্ছে...' : 'তথ্য সেভ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= PAYOUT REQUEST MODAL ================= */}
      {isPayoutModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 sm:p-7 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-orange-100 text-[#FF6B1A] flex items-center justify-center">
                  <Banknote className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">পে-আউট উত্তোলনের অনুরোধ</h3>
                  <span className="text-[11px] text-slate-500">
                    উত্তোলনযোগ্য ব্যালেন্স: {formatPrice(payoutFinancials.currentBalanceAwaitingPayout)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPayoutModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {payoutErrorMsg && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2 animate-in fade-in">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{payoutErrorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmitPayoutRequest} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  উত্তোলনের পরিমাণ (৳) *
                </label>
                <div className="relative">
                  <DollarSign className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    required
                    min={100}
                    max={payoutFinancials.currentBalanceAwaitingPayout}
                    value={payoutAmount}
                    onChange={(e) => setPayoutAmount(e.target.value)}
                    placeholder="যেমন: ১০০০"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>

                {/* Quick Presets */}
                <div className="flex items-center gap-1.5 pt-2 flex-wrap">
                  {[500, 1000, 2000, 5000].map((preset) => {
                    if (preset > payoutFinancials.currentBalanceAwaitingPayout) return null;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setPayoutAmount(String(preset))}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold font-mono cursor-pointer"
                      >
                        +{preset}৳
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() =>
                      setPayoutAmount(String(payoutFinancials.currentBalanceAwaitingPayout))
                    }
                    className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-bold cursor-pointer"
                  >
                    সব ব্যালেন্স
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    পেমেন্ট মেথড *
                  </label>
                  <select
                    value={payoutMethod}
                    onChange={(e) => setPayoutMethod(e.target.value as any)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  >
                    <option value="bkash">bKash (বিকাশ)</option>
                    <option value="nagad">Nagad (নগদ)</option>
                    <option value="rocket">Rocket (রকেট)</option>
                    <option value="bank">Bank Transfer (ব্যাংক)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    মোবাইল / অ্যাকাউন্ট নম্বর *
                  </label>
                  <input
                    type="text"
                    required
                    value={payoutAccountNumber}
                    onChange={(e) => setPayoutAccountNumber(e.target.value)}
                    placeholder="01813097020"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  হিসেবধারীর নাম *
                </label>
                <input
                  type="text"
                  required
                  value={payoutAccountName}
                  onChange={(e) => setPayoutAccountName(e.target.value)}
                  placeholder="যেমন: আরিফুল ইসলাম"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                />
              </div>

              {payoutMethod === 'bank' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      ব্যাংকের নাম
                    </label>
                    <input
                      type="text"
                      value={payoutBankName}
                      onChange={(e) => setPayoutBankName(e.target.value)}
                      placeholder="যেমন: সোনালী ব্যাংক"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      শাখার নাম
                    </label>
                    <input
                      type="text"
                      value={payoutBranchName}
                      onChange={(e) => setPayoutBranchName(e.target.value)}
                      placeholder="যেমন: লোকাল শাখা / প্রধান শাখা"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  বিশেষ নোট (ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  value={payoutAdminNote}
                  onChange={(e) => setPayoutAdminNote(e.target.value)}
                  placeholder="অ্যাডমিনের জন্য কোনো বিশেষ নির্দেশ..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                />
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <p className="text-[11px] text-amber-900 leading-relaxed">
                  অনুরোধ জমা দিলে অ্যাডমিন প্যানেল তা যাচাই করে সর্বোচ্চ ২৪ ঘণ্টার মধ্যে আপনার প্রদত্ত অ্যাকাউন্টে টাকা পাঠিয়ে ট্রানজেকশন আইডি আপডেট করে দিবে।
                </p>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsPayoutModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPayout}
                  className="px-6 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {isSubmittingPayout ? 'অনুরোধ পাঠানো হচ্ছে...' : 'অনুরোধ নিশ্চিত করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= FOOD MODAL: CREATE / EDIT ================= */}
      {isFoodModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingFood ? 'খাবার আইটেম সম্পাদনা' : 'নতুন খাবার যোগ করুন'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFoodModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveFood} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    নাম (বাংলা) *
                  </label>
                  <input
                    type="text"
                    required
                    value={foodForm.name_bn}
                    onChange={(e) => setFoodForm({ ...foodForm, name_bn: e.target.value })}
                    placeholder="যেমন: স্পেশাল বিরিয়ানি"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    নাম (ইংরেজি) *
                  </label>
                  <input
                    type="text"
                    required
                    value={foodForm.name}
                    onChange={(e) => setFoodForm({ ...foodForm, name: e.target.value })}
                    placeholder="e.g. Special Biryani"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    আসল মূল্য (৳) *
                  </label>
                  <input
                    type="number"
                    required
                    value={foodForm.price}
                    onChange={(e) => setFoodForm({ ...foodForm, price: e.target.value })}
                    placeholder="250"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#FF6B1A] mb-1">
                    ডিসকাউন্ট (%)
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={foodForm.discount_percent}
                      onChange={(e) =>
                        setFoodForm({ ...foodForm, discount_percent: e.target.value })
                      }
                      placeholder="0"
                      className="w-full px-3 py-2 rounded-xl border border-orange-200 bg-orange-50/40 text-xs font-mono font-bold focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                    />
                    {Number(foodForm.discount_percent) > 0 && (
                      <button
                        type="button"
                        onClick={() => setFoodForm({ ...foodForm, discount_percent: '0' })}
                        className="px-2 py-2 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 text-[10px] font-bold cursor-pointer"
                      >
                        Off
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">ক্যাটাগরি</label>
                  <select
                    value={foodForm.category_id}
                    onChange={(e) => setFoodForm({ ...foodForm, category_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name_bn || c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {Number(foodForm.discount_percent) > 0 && Number(foodForm.price) > 0 && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center justify-between">
                  <span>
                    {foodForm.discount_percent}% ছাড়ের পর বিক্রয় মূল্য হবে:{' '}
                    <strong className="font-mono">
                      {formatPrice(
                        Math.max(
                          1,
                          Math.round(
                            (Number(foodForm.price) * (100 - Number(foodForm.discount_percent))) /
                              100
                          )
                        )
                      )}
                    </strong>
                  </span>
                </div>
              )}

              {foodErrorMsg && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-600 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{foodErrorMsg}</span>
                </div>
              )}

              <div className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200/80">
                <MultiDirectImageUpload
                  images={foodForm.images}
                  onChange={(imgs) =>
                    setFoodForm({
                      ...foodForm,
                      images: imgs,
                      image_url: imgs[0] || '',
                    })
                  }
                  maxImages={4}
                  label="খাবারের ছবি আপলোড করুন (সরাসরি সর্বোচ্চ ৪টি ছবি) *"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  বিবরণ (বাংলা)
                </label>
                <textarea
                  rows={2}
                  value={foodForm.description_bn}
                  onChange={(e) => setFoodForm({ ...foodForm, description_bn: e.target.value })}
                  placeholder="খাবারের বিবরণ বা স্পেশাল স্বাদ..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">রান্নার সময়</label>
                  <input
                    type="text"
                    value={foodForm.preparation_time}
                    onChange={(e) =>
                      setFoodForm({ ...foodForm, preparation_time: e.target.value })
                    }
                    placeholder="১৫-২০ মিনিট"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>
                <div className="flex flex-col justify-center gap-1 pt-4">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700">
                    <input
                      type="checkbox"
                      checked={foodForm.is_available}
                      onChange={(e) =>
                        setFoodForm({ ...foodForm, is_available: e.target.checked })
                      }
                      className="rounded text-[#FF6B1A] focus:ring-[#FF6B1A]"
                    />
                    <span>ইন স্টক</span>
                  </label>
                  <span className="text-[10px] text-slate-400">
                    জনপ্রিয় ট্যাগ অর্ডার ও অ্যাডমিন অনুমোদনে অটো নির্ধারিত হয়
                  </span>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsFoodModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold cursor-pointer shadow-xs"
                >
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* POS Receipt Preview & Printing Modal */}
      <PosReceiptModal
        order={selectedPosOrder}
        restaurant={restaurant}
        onClose={() => setSelectedPosOrder(null)}
      />

      {/* Mobile Fixed Bottom Navigation (Matches Screens 3-8) */}
      <nav
        aria-label={lang === 'bn' ? 'রেস্তোরাঁ নেভিগেশন' : 'Partner Navigation'}
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/80 shadow-[0_-4px_16px_rgba(0,0,0,0.05)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
          {[
            {
              id: 'home' as const,
              label: lang === 'bn' ? 'হোম' : 'Home',
              icon: StoreIcon,
              badge: null,
            },
            {
              id: 'orders' as const,
              label: lang === 'bn' ? 'অর্ডার' : 'Orders',
              icon: ShoppingBag,
              badge: salesMetrics.pendingCount > 0 ? salesMetrics.pendingCount : null,
            },
            {
              id: 'menu' as const,
              label: lang === 'bn' ? 'মেন্যু' : 'Menu',
              icon: UtensilsCrossed,
              badge: null,
            },
            {
              id: 'analytics' as const,
              label: lang === 'bn' ? 'বিক্রি' : 'Analytics',
              icon: TrendingUp,
              badge: null,
            },
            {
              id: 'wallet' as const,
              label: lang === 'bn' ? 'ওয়ালেট' : 'Wallet',
              icon: Wallet,
              badge: null,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  if (typeof window !== 'undefined') {
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
                className={`min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-1 py-1 transition-colors cursor-pointer relative ${
                  isActive
                    ? 'text-[#FF6B1A] font-extrabold'
                    : 'text-slate-500 hover:text-[#202124]'
                }`}
              >
                <div className="relative">
                  <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                  {typeof tab.badge === 'number' && (
                    <span className="absolute -top-1.5 -right-2 bg-[#FF6B1A] text-white text-[9px] font-black font-mono tabular-nums px-1 min-w-4 h-4 rounded-full flex items-center justify-center border border-white">
                      {tab.badge > 99 ? '99+' : tab.badge}
                    </span>
                  )}
                </div>
                <span className="text-[10px] leading-none whitespace-nowrap shrink-0">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
