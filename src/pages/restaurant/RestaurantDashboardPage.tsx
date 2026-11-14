import {
  AlertCircle,
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  DollarSign,
  Download,
  Edit2,
  ExternalLink,
  Eye,
  FileText,
  Layers,
  LogOut,
  MapPin,
  Navigation,
  Palette,
  Percent,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store as StoreIcon,
  ToggleLeft,
  ToggleRight,
  Trash2,
  TrendingUp,
  User,
  UtensilsCrossed,
  Wallet,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { useLanguage } from '../../context/LanguageContext';
import {
  extractOrderCoordinates,
  formatGoogleMapsCoords,
  getGoogleMapsSearchUrl,
  requestDeviceLocation,
} from '../../services/geo';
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

  const [activeTab, setActiveTab] = useState<'orders' | 'menu' | 'analytics' | 'payouts' | 'profile'>('orders');
  const [orderFilter, setOrderFilter] = useState<'pending' | 'active' | 'completed' | 'all'>('pending');
  const [selectedPeriod, setSelectedPeriod] = useState<'today' | 'week' | 'month' | 'all'>('today');
  const [tick, setTick] = useState(0);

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
        setRestaurant(fresh);
        if (typeof window !== 'undefined') {
          localStorage.setItem(RESTAURANT_SESSION_KEY, JSON.stringify(fresh));
        }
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
  }, [restaurant]);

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

  // Filtered orders for order feed
  const filteredOrders = useMemo(() => {
    return restaurantOrders.filter((order) => {
      if (orderFilter === 'pending') return order.status === 'pending';
      if (orderFilter === 'active')
        return ['confirmed', 'preparing', 'ready', 'out_for_delivery'].includes(order.status);
      if (orderFilter === 'completed') return order.status === 'delivered';
      return true;
    });
  }, [restaurantOrders, orderFilter]);

  // Sales Metrics Calculations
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

    // Filter orders by selected period
    const periodOrders = restaurantOrders.filter((order) => {
      if (selectedPeriod === 'today') return isToday(order.created_at);
      if (selectedPeriod === 'week') return isWithinDays(order.created_at, 7);
      if (selectedPeriod === 'month') return isWithinDays(order.created_at, 30);
      return true;
    });

    const validPeriodOrders = periodOrders.filter((o) => o.status !== 'cancelled');

    // Calculate revenue from this restaurant's items specifically
    let grossSales = 0;
    periodOrders.forEach((order) => {
      if (order.status === 'cancelled') return;
      order.items.forEach((item) => {
        if (item.restaurant_id === restaurant?.id || foods.some((f) => f.id === item.food_id)) {
          grossSales += (item.unit_price || 0) * (item.quantity || 1);
        }
      });
    });

    const commissionRate = (restaurant?.commission_rate ?? 12) / 100;
    const commissionFee = Math.round(grossSales * commissionRate);
    const netEarnings = Math.max(0, grossSales - commissionFee);

    // Live counts
    const pendingCount = restaurantOrders.filter((o) => o.status === 'pending').length;
    const activeCount = restaurantOrders.filter((o) =>
      ['confirmed', 'preparing', 'ready', 'out_for_delivery'].includes(o.status)
    ).length;
    const completedCount = periodOrders.filter((o) => o.status === 'delivered').length;
    const todayOrdersCount = restaurantOrders.filter((o) => isToday(o.created_at)).length;

    // In-stock vs Out-of-stock items
    const inStockCount = foods.filter((f) => f.is_available).length;
    const outOfStockCount = foods.filter((f) => !f.is_available).length;

    return {
      grossSales,
      netEarnings,
      commissionFee,
      commissionRate: restaurant?.commission_rate ?? 12,
      totalOrders: validPeriodOrders.length,
      todayOrdersCount,
      pendingCount,
      activeCount,
      completedCount,
      inStockCount,
      outOfStockCount,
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

  return (
    <div className="min-h-screen bg-slate-50 pb-6 md:pb-12">
      {/* Top Navigation & Brand Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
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
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 text-xs font-bold transition-colors cursor-pointer"
              title={lang === 'bn' ? 'গ্রাহক ফুড ডেলিভারি সাইটে ফিরে যান' : 'Back to Customer Store'}
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">{lang === 'bn' ? 'গ্রাহক সাইট' : 'Store'}</span>
            </button>
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#FF6B1A] text-white flex items-center justify-center shadow-xs">
                <StoreIcon className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-sm sm:text-base font-black text-slate-900 truncate max-w-[160px] sm:max-w-xs">
                    {restaurant.name_bn || restaurant.name}
                  </h1>
                  {isPendingApproval && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black shrink-0 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-amber-600 animate-pulse" />
                      <span>অপেক্ষমান</span>
                    </span>
                  )}
                  {isApproved && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black shrink-0">
                      অনুমোদিত
                    </span>
                  )}
                  {isRejected && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-black shrink-0">
                      স্থগিত
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 font-semibold truncate">
                  মালিক: {restaurant.owner_name || 'ম্যানেজার'} • {restaurant.city_id}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Quick Balance Indicator Button */}
            <button
              type="button"
              onClick={() => setActiveTab('payouts')}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-[#FF6B1A] border border-orange-200 text-xs font-black transition-colors cursor-pointer"
              title="বর্তমান ব্যালেন্স ও পে-আউট"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>ব্যালেন্স: {formatPrice(payoutFinancials.currentBalanceAwaitingPayout)}</span>
            </button>

            {/* Store Open/Close Toggle */}
            <button
              type="button"
              onClick={handleToggleStoreOpen}
              className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                restaurant.is_active
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                  : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
              }`}
              title={restaurant.is_active ? 'অর্ডার গ্রহণ চালু আছে' : 'অর্ডার গ্রহণ বন্ধ আছে'}
            >
              {restaurant.is_active ? (
                <>
                  <ToggleRight className="w-4 h-4 text-emerald-600" />
                  <span>দোকান খোলা</span>
                </>
              ) : (
                <>
                  <ToggleLeft className="w-4 h-4 text-rose-500" />
                  <span>দোকান বন্ধ</span>
                </>
              )}
            </button>

            {/* View Live Store */}
            <button
              type="button"
              onClick={() => navigate(`/restaurant/${restaurant.id}`)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>লাইভ মেন্যু</span>
            </button>

            {/* Logout */}
            <button
              type="button"
              onClick={handleLogout}
              className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors cursor-pointer"
              title="লগআউট"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Action success alert banner */}
        {actionSuccessMsg && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 shadow-xs">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{actionSuccessMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionSuccessMsg('')}
              className="text-emerald-700 hover:text-emerald-900"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Pending Approval Notice Banner */}
        {isPendingApproval && (
          <div className="p-4 rounded-3xl bg-amber-50/90 border border-amber-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                <Clock className="w-5 h-5 animate-pulse" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-black text-amber-900">
                  অ্যাডমিন অনুমোদনের অপেক্ষায় রয়েছে (Pending Approval)
                </h3>
                <p className="text-[11px] text-amber-800 mt-0.5 leading-relaxed">
                  আপনার রেজিস্ট্রেশনটি পর্যালোচনায় রয়েছে। অ্যাডমিন অনুমোদন দেওয়া মাত্রই আপনার রেস্তোরাঁ ও খাদ্যতালিকা গ্রাহকদের হোমপেজে লাইভ হবে। আপনি ইতিমধ্যে মেন্যু ও খাবার যোগ করে রাখতে পারেন।
                </p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-amber-200 text-amber-900 text-xs font-extrabold shrink-0 self-start sm:self-auto">
              পর্যালোচনায়
            </span>
          </div>
        )}

        {/* KPI Summary Cards: Today's Sales & Orders */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {/* Gross Sales */}
          <div className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-2xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">
                {selectedPeriod === 'today' ? 'আজকের মোট বিক্রি' : 'মোট বিক্রি'}
              </span>
              <div className="w-8 h-8 rounded-xl bg-orange-100 text-[#FF6B1A] flex items-center justify-center">
                <DollarSign className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-black text-slate-900 font-mono">
              {formatPrice(salesMetrics.grossSales)}
            </div>
            <div className="text-[11px] text-slate-500 flex items-center justify-between">
              <span>নিট আয়:</span>
              <span className="font-bold text-emerald-700 font-mono">
                {formatPrice(salesMetrics.netEarnings)}
              </span>
            </div>
          </div>

          {/* Pending Orders Count */}
          <div
            onClick={() => {
              setActiveTab('orders');
              setOrderFilter('pending');
            }}
            className={`p-4 sm:p-5 rounded-3xl border transition-all cursor-pointer shadow-2xs space-y-2 ${
              salesMetrics.pendingCount > 0
                ? 'bg-amber-50/80 border-amber-300 ring-2 ring-amber-400/40'
                : 'bg-white border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-600">অপেক্ষমান অর্ডার</span>
              <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-black text-slate-900 font-mono flex items-center gap-2">
              <span>{salesMetrics.pendingCount}</span>
              {salesMetrics.pendingCount > 0 && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500 text-white font-extrabold animate-pulse">
                  নতুন!
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500">দ্রুত গ্রহণ করুন</p>
          </div>

          {/* Active / In Kitchen Orders */}
          <div
            onClick={() => {
              setActiveTab('orders');
              setOrderFilter('active');
            }}
            className="bg-white p-4 sm:p-5 rounded-3xl border border-slate-200 shadow-2xs space-y-2 cursor-pointer hover:border-blue-200 transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500">রান্না ও ডেলিভারিতে</span>
              <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                <UtensilsCrossed className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-black text-slate-900 font-mono">
              {salesMetrics.activeCount}
            </div>
            <p className="text-[11px] text-slate-500">কিচেনে প্রস্তুত হচ্ছে</p>
          </div>

          {/* Current Balance Awaiting Payout */}
          <div
            onClick={() => setActiveTab('payouts')}
            className="p-4 sm:p-5 rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50/60 to-white shadow-2xs space-y-2 cursor-pointer hover:border-emerald-300 transition-all"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-800">উত্তোলনযোগ্য ব্যালেন্স</span>
              <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <Wallet className="w-4 h-4" />
              </div>
            </div>
            <div className="text-xl sm:text-2xl font-black text-emerald-700 font-mono">
              {formatPrice(payoutFinancials.currentBalanceAwaitingPayout)}
            </div>
            <div className="text-[11px] text-slate-500 flex items-center justify-between">
              <span>পরিশোধিত:</span>
              <span className="font-bold text-slate-800 font-mono">
                {formatPrice(payoutFinancials.settledPayoutsAmount)}
              </span>
            </div>
          </div>
        </div>

        {/* Dashboard Tab Navigation Bar (Desktop & Tablet) */}
        <div className="hidden md:flex items-center justify-between border-b border-slate-200 pb-2 overflow-x-auto gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold flex items-center gap-2 transition-all cursor-pointer shrink-0 ${
                activeTab === 'orders'
                  ? 'bg-[#FF6B1A] text-white shadow-md shadow-orange-500/20'
                  : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
              }`}
            >
              <ShoppingBag className="w-4 h-4" />
              <span>অর্ডার ড্যাশবোর্ড</span>
              {salesMetrics.pendingCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-white text-[#FF6B1A] text-[10px] font-black">
                  {salesMetrics.pendingCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('menu')}
              className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold flex items-center gap-2 transition-all cursor-pointer shrink-0 ${
                activeTab === 'menu'
                  ? 'bg-[#FF6B1A] text-white shadow-md shadow-orange-500/20'
                  : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
              }`}
            >
              <UtensilsCrossed className="w-4 h-4" />
              <span>মেন্যু ও স্টক প্রাপ্যতা</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('analytics')}
              className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold flex items-center gap-2 transition-all cursor-pointer shrink-0 ${
                activeTab === 'analytics'
                  ? 'bg-[#FF6B1A] text-white shadow-md shadow-orange-500/20'
                  : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
              }`}
            >
              <TrendingUp className="w-4 h-4" />
              <span>বিক্রি ও রিপোর্ট</span>
            </button>

            {/* Payouts Section Tab */}
            <button
              type="button"
              onClick={() => setActiveTab('payouts')}
              className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold flex items-center gap-2 transition-all cursor-pointer shrink-0 ${
                activeTab === 'payouts'
                  ? 'bg-[#FF6B1A] text-white shadow-md shadow-orange-500/20'
                  : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
              }`}
            >
              <Wallet className="w-4 h-4" />
              <span>পে-আউট ও ব্যালেন্স</span>
              {payoutFinancials.currentBalanceAwaitingPayout > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                  ৳{payoutFinancials.currentBalanceAwaitingPayout}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold flex items-center gap-2 transition-all cursor-pointer shrink-0 ${
                activeTab === 'profile'
                  ? 'bg-[#FF6B1A] text-white shadow-md shadow-orange-500/20'
                  : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
              }`}
            >
              <Palette className="w-4 h-4" />
              <span>লোগো, কভার ও কার্ড ডিজাইন</span>
            </button>
          </div>
        </div>

        {/* ================= TAB 1: ORDERS DASHBOARD ================= */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            {/* Filter Pills */}
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-1.5 p-1 bg-white rounded-2xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setOrderFilter('pending')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    orderFilter === 'pending'
                      ? 'bg-amber-100 text-amber-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  অপেক্ষমান ({salesMetrics.pendingCount})
                </button>
                <button
                  type="button"
                  onClick={() => setOrderFilter('active')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    orderFilter === 'active'
                      ? 'bg-blue-100 text-blue-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  রান্না হচ্ছে ({salesMetrics.activeCount})
                </button>
                <button
                  type="button"
                  onClick={() => setOrderFilter('completed')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    orderFilter === 'completed'
                      ? 'bg-emerald-100 text-emerald-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ডেলিভারি সম্পন্ন ({salesMetrics.completedCount})
                </button>
                <button
                  type="button"
                  onClick={() => setOrderFilter('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    orderFilter === 'all'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  সব অর্ডার ({restaurantOrders.length})
                </button>
              </div>

              {/* Auto POS Print Toggle & Order Count */}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleToggleAutoPrint}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${
                    autoPosPrint
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300 shadow-xs ring-1 ring-emerald-400'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                  title="অর্ডার আসলেই স্বয়ংক্রিয়ভাবে POS প্রিন্টারে প্রিন্ট হবে"
                >
                  <Printer className={`w-3.5 h-3.5 ${autoPosPrint ? 'text-emerald-600 animate-pulse' : 'text-slate-400'}`} />
                  <span>অটো POS প্রিন্ট: {autoPosPrint ? 'চালু (ON)' : 'বন্ধ (OFF)'}</span>
                </button>

                <span className="text-xs text-slate-500 font-semibold">
                  মোট {filteredOrders.length} টি অর্ডার
                </span>
              </div>
            </div>

            {/* Orders Feed */}
            {filteredOrders.length === 0 ? (
              <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-orange-50 text-[#FF6B1A] flex items-center justify-center mx-auto">
                  <ShoppingBag className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-slate-800">কোনো অর্ডার পাওয়া যায়নি</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  {orderFilter === 'pending'
                    ? 'বর্তমানে কোনো নতুন অপেক্ষমান অর্ডার নেই। নতুন অর্ডার আসলেই সাথে সাথে এখানে নোটিফিকেশন পাবেন।'
                    : 'এই ক্যাটাগরিতে কোনো অর্ডার পাওয়া যায়নি।'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredOrders.map((order) => {
                  const isPending = order.status === 'pending';
                  const isPreparing = order.status === 'preparing';
                  const isReady = order.status === 'ready';

                  const myItems = order.items.filter(
                    (it) => it.restaurant_id === restaurant.id || foods.some((f) => f.id === it.food_id)
                  );

                  return (
                    <div
                      key={order.id}
                      className={`p-5 rounded-3xl bg-white border transition-all space-y-4 shadow-2xs ${
                        isPending
                          ? 'border-amber-300 ring-2 ring-amber-400/30'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {/* Header */}
                      <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-black text-sm text-slate-900">
                              #{order.order_code || order.id.slice(-6).toUpperCase()}
                            </span>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                order.status === 'pending'
                                  ? 'bg-amber-100 text-amber-800'
                                  : order.status === 'preparing'
                                  ? 'bg-blue-100 text-blue-800'
                                  : order.status === 'ready'
                                  ? 'bg-purple-100 text-purple-800'
                                  : order.status === 'delivered'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-100 text-slate-800'
                              }`}
                            >
                              {order.status}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-400 font-medium mt-0.5 block">
                            {new Date(order.created_at).toLocaleTimeString('bn-BD', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}{' '}
                            • {new Date(order.created_at).toLocaleDateString('bn-BD')}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap justify-end">
                          {/* 1-Click Fast Print Button */}
                          <button
                            type="button"
                            onClick={() => handlePrintOrder(order)}
                            disabled={printingOrderId === order.id}
                            className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-[#FF6B1A] text-white transition-all shadow-xs flex items-center gap-1.5 text-xs font-black cursor-pointer active:scale-95 disabled:opacity-50"
                            title="১-ক্লিকে থার্মাল পিওএস রসিদ প্রিন্ট করুন"
                          >
                            <Printer className="w-3.5 h-3.5 text-[#FF6B1A] group-hover:text-white" />
                            <span>{printingOrderId === order.id ? 'প্রিন্ট...' : 'POS প্রিন্ট'}</span>
                          </button>

                          {/* POS Preview Button */}
                          <button
                            type="button"
                            onClick={() => setSelectedPosOrder(order)}
                            className="p-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-[#FF6B1A] border border-orange-200 transition-all text-xs font-bold cursor-pointer"
                            title="রসিদ প্রিভিউ দেখুন"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {order.distance_km !== undefined && (
                            <div className="px-2.5 py-1 rounded-xl bg-orange-50 border border-orange-200 text-right">
                              <span className="text-[10px] text-slate-500 font-bold block">দূরত্ব</span>
                              <span className="text-xs font-black text-[#FF6B1A]">
                                {order.distance_km} কিমি
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Customer Information */}
                      <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-900">{order.customer_name}</span>
                          <a
                            href={`tel:${order.customer_phone}`}
                            className="inline-flex items-center gap-1 font-mono font-bold text-[#FF6B1A] hover:underline"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>{order.customer_phone}</span>
                          </a>
                        </div>
                        <p className="text-[11px] text-slate-600 flex items-center gap-1 truncate">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>
                            {order.delivery_area} — {order.delivery_address}
                          </span>
                        </p>
                        {(() => {
                          const coords = extractOrderCoordinates(order);
                          const coordStr = coords
                            ? formatGoogleMapsCoords(coords.latitude, coords.longitude)
                            : '';
                          const mapUrl = getGoogleMapsSearchUrl(
                            coords?.latitude,
                            coords?.longitude,
                            order.live_location_url
                          );
                          if (!coordStr && !mapUrl) return null;
                          return (
                            <div className="pt-1 flex items-center justify-between gap-2 flex-wrap">
                              {coordStr && (
                                <button
                                  type="button"
                                  onClick={() => navigator.clipboard?.writeText(coordStr)}
                                  className="px-2 py-1 rounded-lg bg-white hover:bg-orange-50 border border-slate-200 hover:border-orange-300 text-[11px] font-mono font-bold text-slate-800 flex items-center gap-1.5 cursor-pointer"
                                  title="কপি করে সরাসরি Google Maps-এ পেস্ট করুন"
                                >
                                  <Copy className="w-3 h-3 text-[#FF6B1A]" />
                                  <span>{coordStr}</span>
                                </button>
                              )}
                              {mapUrl && (
                                <a
                                  href={mapUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:underline"
                                >
                                  <Navigation className="w-3 h-3" />
                                  <span>ম্যাপে ট্র্যাক করুন</span>
                                </a>
                              )}
                            </div>
                          );
                        })()}
                      </div>

                      {/* Itemized Food List */}
                      <div className="space-y-2">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                          খাবারের তালিকা:
                        </span>
                        <div className="divide-y divide-slate-100">
                          {myItems.map((item, idx) => (
                            <div key={idx} className="py-2 flex items-start justify-between text-xs">
                              <div>
                                <span className="font-bold text-slate-900">
                                  {item.food_name_bn || item.food_name} × {item.quantity}
                                </span>
                                {item.portion_size && (
                                  <span className="text-[10px] text-slate-500 block">
                                    সাইজ: {item.portion_size}
                                  </span>
                                )}
                                {item.special_note && (
                                  <span className="text-[10px] text-amber-700 italic block mt-0.5">
                                    নোট: &ldquo;{item.special_note}&rdquo;
                                  </span>
                                )}
                              </div>
                              <span className="font-mono font-bold text-slate-900 shrink-0">
                                {formatPrice(item.unit_price * item.quantity)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Fast Action Buttons */}
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                        {isPending && (
                          <div className="w-full flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleUpdateOrderStatus(order.id, 'preparing')}
                              className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Check className="w-4 h-4" />
                              <span>অর্ডার গ্রহণ ও রান্না শুরু</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateOrderStatus(order.id, 'cancelled', 'restaurant_cancelled')
                              }
                              className="py-2.5 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-bold cursor-pointer"
                            >
                              বাতিল
                            </button>
                          </div>
                        )}

                        {isPreparing && (
                          <button
                            type="button"
                            onClick={() => handleUpdateOrderStatus(order.id, 'ready')}
                            className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <UtensilsCrossed className="w-4 h-4" />
                            <span>খাবার প্রস্তুত (Mark Ready for Rider)</span>
                          </button>
                        )}

                        {isReady && (
                          <button
                            type="button"
                            onClick={() => handleUpdateOrderStatus(order.id, 'out_for_delivery')}
                            className="w-full py-2.5 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-extrabold transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Navigation className="w-4 h-4" />
                            <span>রাইডারের হাতে তুলে দিন (Handover)</span>
                          </button>
                        )}

                        {order.status === 'out_for_delivery' && (
                          <span className="w-full text-center py-2 text-xs font-bold text-slate-500 bg-slate-100 rounded-xl">
                            রাইডার ডেলিভারির পথে রয়েছে
                          </span>
                        )}

                        {order.status === 'delivered' && (
                          <span className="w-full text-center py-2 text-xs font-bold text-emerald-700 bg-emerald-50 rounded-xl">
                            ডেলিভারি সম্পন্ন হয়েছে
                          </span>
                        )}
                      </div>

                      {/* POS Thermal 1-Click Print Bar */}
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handlePrintOrder(order)}
                          disabled={printingOrderId === order.id}
                          className="flex-1 py-2 px-3 rounded-xl bg-slate-900 hover:bg-[#FF6B1A] text-white text-xs font-black transition-all flex items-center justify-center gap-2 shadow-xs cursor-pointer active:scale-95 disabled:opacity-50"
                        >
                          <Printer className="w-4 h-4 text-[#FF6B1A]" />
                          <span>{printingOrderId === order.id ? 'প্রিন্ট হচ্ছে...' : '১-ক্লিক POS প্রিন্ট (Thermal)'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedPosOrder(order)}
                          className="py-2 px-3 rounded-xl bg-white hover:bg-orange-50 text-slate-700 hover:text-[#FF6B1A] border border-slate-200 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#FF6B1A]" />
                          <span>রসিদ দেখুন</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 2: MENU & AVAILABILITY ================= */}
        {activeTab === 'menu' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex-1 flex items-center gap-2 max-w-md">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder="মেন্যু বা খাবারের নাম খুঁজুন..."
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-2xl bg-white border border-slate-200 text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleOpenNewFoodModal}
                className="py-2.5 px-4 rounded-2xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-all shadow-md shadow-orange-500/20 cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-4 h-4" />
                <span>নতুন খাবার যোগ করুন</span>
              </button>
            </div>

            {/* Restaurant-Wide Bulk Discount Control Bar */}
            <div className="bg-white p-4 rounded-3xl border border-orange-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-orange-50 text-[#FF6B1A] flex items-center justify-center shrink-0">
                  <Percent className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">
                    রেস্তোরাঁর সব খাবারে একসাথে ডিসকাউন্ট দিন বা বন্ধ করুন
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    যেকোনো সময় পুরো মেন্যুতে ছাড় চালু করতে বা ডিসকাউন্ট বন্ধ (Off) করতে পারবেন
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[5, 10, 15, 20].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => handleRestaurantBulkDiscount(pct)}
                    className="px-2.5 py-1.5 rounded-xl bg-orange-50 hover:bg-[#FF6B1A] text-[#FF6B1A] hover:text-white border border-orange-200 text-xs font-extrabold transition-all cursor-pointer"
                  >
                    {pct}% ছাড়
                  </button>
                ))}
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={bulkRestDiscountInput}
                    onChange={(e) => setBulkRestDiscountInput(e.target.value)}
                    className="w-14 px-2 py-1.5 rounded-xl border border-slate-200 text-xs font-mono font-bold text-center"
                    placeholder="%"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      handleRestaurantBulkDiscount(Number(bulkRestDiscountInput) || 0)
                    }
                    className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                  >
                    দিন
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => handleRestaurantBulkDiscount(0)}
                  className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-extrabold cursor-pointer"
                >
                  ✂️ সব ডিসকাউন্ট বন্ধ করুন (Off)
                </button>
              </div>
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
                  selectedCategory === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                সব ক্যাটাগরি ({foods.length})
              </button>
              {categories.map((c) => {
                const count = foods.filter((f) => f.category_id === c.id).length;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCategory(c.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
                      selectedCategory === c.id
                        ? 'bg-[#FF6B1A] text-white'
                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {c.name_bn || c.name} ({count})
                  </button>
                );
              })}
            </div>

            {/* Food Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {foods
                .filter((food) => {
                  if (selectedCategory !== 'all' && food.category_id !== selectedCategory)
                    return false;
                  if (!menuSearch.trim()) return true;
                  const q = menuSearch.toLowerCase();
                  return (
                    (food.name || '').toLowerCase().includes(q) ||
                    (food.name_bn || '').toLowerCase().includes(q)
                  );
                })
                .map((food) => {
                  const hasDiscount = Boolean(
                    food.discount_percent && food.discount_percent > 0
                  );

                  return (
                    <div
                      key={food.id}
                      className="p-4 rounded-3xl bg-white border border-slate-200 shadow-2xs space-y-3 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start gap-3">
                          <img
                            src={food.image_url}
                            alt={food.name}
                            className="w-16 h-16 rounded-2xl object-cover bg-slate-100 shrink-0 border border-slate-100"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <h4 className="text-sm font-bold text-slate-900 truncate">
                                {food.name_bn || food.name}
                              </h4>
                              {hasDiscount && (
                                <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-extrabold shrink-0">
                                  {food.discount_percent}% ছাড়
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-400 block truncate">
                              {food.name}
                            </span>
                            <div className="flex items-baseline gap-1.5 mt-1">
                              <span className="text-sm font-black text-[#FF6B1A] font-mono">
                                {formatPrice(food.price)}
                              </span>
                              {Boolean(
                                food.original_price && food.original_price > food.price
                              ) && (
                                <span className="text-[11px] text-slate-400 line-through font-mono">
                                  {formatPrice(food.original_price!)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {food.description_bn && (
                          <p className="text-[11px] text-slate-500 mt-2 line-clamp-2 leading-relaxed">
                            {food.description_bn}
                          </p>
                        )}

                        {/* Per-Item Quick Discount Control */}
                        <div className="mt-3 p-2.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-extrabold text-slate-600 flex items-center gap-1">
                              <Percent className="w-3 h-3 text-[#FF6B1A]" />
                              <span>ডিসকাউন্ট নিয়ন্ত্রণ:</span>
                            </span>
                            {hasDiscount && (
                              <button
                                type="button"
                                onClick={() => handleQuickFoodDiscount(food, 0)}
                                className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold cursor-pointer"
                              >
                                ডিসকাউন্ট বন্ধ (Off)
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            {[5, 10, 15, 20].map((pct) => (
                              <button
                                key={pct}
                                type="button"
                                onClick={() => handleQuickFoodDiscount(food, pct)}
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold cursor-pointer ${
                                  food.discount_percent === pct
                                    ? 'bg-[#FF6B1A] text-white'
                                    : 'bg-white border border-slate-200 text-slate-700 hover:border-[#FF6B1A]'
                                }`}
                              >
                                {pct}%
                              </button>
                            ))}
                            <div className="flex items-center gap-1 ml-auto">
                              <input
                                type="number"
                                min={1}
                                max={90}
                                placeholder="%"
                                value={customFoodDiscounts[food.id] || ''}
                                onChange={(e) =>
                                  setCustomFoodDiscounts((prev) => ({
                                    ...prev,
                                    [food.id]: e.target.value,
                                  }))
                                }
                                className="w-11 px-1 py-0.5 rounded-lg border border-slate-200 bg-white text-[10px] font-mono text-center"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const val = Number(customFoodDiscounts[food.id]);
                                  if (val > 0) handleQuickFoodDiscount(food, val);
                                }}
                                className="px-1.5 py-0.5 rounded-lg bg-slate-900 text-white text-[10px] font-bold cursor-pointer"
                              >
                                দিন
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleFoodAvailability(food)}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-all ${
                            food.is_available
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                          }`}
                          title="স্টক প্রাপ্যতা পরিবর্তন করুন"
                        >
                          {food.is_available ? (
                            <>
                              <span className="w-2 h-2 rounded-full bg-emerald-500" />
                              <span>ইন স্টক</span>
                            </>
                          ) : (
                            <>
                              <span className="w-2 h-2 rounded-full bg-rose-500" />
                              <span>স্টক শেষ</span>
                            </>
                          )}
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEditFoodModal(food)}
                            className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                            title="সম্পাদনা করুন"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteFood(food.id, food.name_bn || food.name)}
                            className="p-2 rounded-xl text-rose-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            title="মুছে ফেলুন"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {/* ================= TAB 3: DAILY SALES & REVENUE REPORT ================= */}
        {activeTab === 'analytics' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between flex-wrap gap-3 bg-white p-4 rounded-3xl border border-slate-200">
              <div>
                <h3 className="text-sm font-bold text-slate-900">বিক্রির সময়কাল নির্বাচন করুন</h3>
                <p className="text-xs text-slate-500">আপনার রেস্তোরাঁর নির্দিষ্ট সময়ের হিসাব দেখুন</p>
              </div>

              <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-2xl">
                {(['today', 'week', 'month', 'all'] as const).map((period) => (
                  <button
                    key={period}
                    type="button"
                    onClick={() => setSelectedPeriod(period)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      selectedPeriod === period
                        ? 'bg-white text-[#FF6B1A] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {period === 'today'
                      ? 'আজকের দিন'
                      : period === 'week'
                      ? 'গত ৭ দিন'
                      : period === 'month'
                      ? 'এই মাস'
                      : 'সর্বমোট'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-5 rounded-3xl bg-gradient-to-br from-orange-50 to-amber-50 border border-orange-200 space-y-2">
                <span className="text-xs font-bold text-slate-600">মোট বিক্রয় (Gross Sales)</span>
                <div className="text-2xl font-black text-[#FF6B1A] font-mono">
                  {formatPrice(salesMetrics.grossSales)}
                </div>
                <span className="text-[11px] text-slate-500 block">
                  মোট {salesMetrics.totalOrders} টি অর্ডার থেকে
                </span>
              </div>

              <div className="p-5 rounded-3xl bg-white border border-slate-200 space-y-2">
                <span className="text-xs font-bold text-slate-600">
                  প্ল্যাটফর্ম কমিশন ({salesMetrics.commissionRate}%)
                </span>
                <div className="text-2xl font-black text-slate-700 font-mono">
                  {formatPrice(salesMetrics.commissionFee)}
                </div>
                <span className="text-[11px] text-slate-400 block">পেঙ্গুফুড সার্ভিস চার্জ</span>
              </div>

              <div className="p-5 rounded-3xl bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200 space-y-2">
                <span className="text-xs font-bold text-emerald-800">
                  রেস্তোরাঁর নিট আয় (Net Payout)
                </span>
                <div className="text-2xl font-black text-emerald-700 font-mono">
                  {formatPrice(salesMetrics.netEarnings)}
                </div>
                <span className="text-[11px] text-emerald-600 font-semibold block">
                  সরাসরি ক্যাশ বা অ্যাকাউন্টে প্রদেয়
                </span>
              </div>
            </div>

            {/* Quick Link to Payouts */}
            <div className="p-5 rounded-3xl bg-gradient-to-r from-orange-500 to-amber-500 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-md">
              <div className="space-y-1">
                <h4 className="text-sm font-black flex items-center gap-2">
                  <Wallet className="w-4 h-4" />
                  <span>উত্তোলনযোগ্য ব্যালেন্স: {formatPrice(payoutFinancials.currentBalanceAwaitingPayout)}</span>
                </h4>
                <p className="text-xs text-orange-100">
                  ডেলিভারিকৃত অর্ডারের অর্থ বিকাশ, নগদ বা ব্যাংক একাউন্টে সরাসরি উত্তোলন করতে পারবেন।
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('payouts')}
                className="py-2.5 px-5 rounded-2xl bg-white text-[#FF6B1A] hover:bg-orange-50 text-xs font-black transition-all shadow-sm cursor-pointer shrink-0"
              >
                পে-আউট সেকশনে যান
              </button>
            </div>
          </div>
        )}

        {/* ================= TAB: PAYOUTS (NEW SECTION) ================= */}
        {activeTab === 'payouts' && (
          <div className="space-y-6 animate-in fade-in duration-200">
            {/* Top Balance Banner Card */}
            <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white relative overflow-hidden shadow-xl border border-slate-700">
              <div className="absolute top-0 right-0 w-80 h-80 bg-orange-500/10 rounded-full blur-3xl pointer-events-none" />

              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-black flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                      <span>সরাসরি উত্তোলনযোগ্য ব্যালেন্স</span>
                    </span>
                    <span className="text-xs text-slate-400">
                      (কমিশন {payoutFinancials.commissionPercent}% বাদ দিয়ে)
                    </span>
                  </div>

                  <div className="text-3xl sm:text-4xl lg:text-5xl font-black text-white font-mono tracking-tight">
                    {formatPrice(payoutFinancials.currentBalanceAwaitingPayout)}
                  </div>

                  <p className="text-xs sm:text-sm text-slate-300 max-w-lg leading-relaxed">
                    গ্রাহকদের কাছে সফলভাবে ডেলিভারি হওয়া খাবারের নিট পাওনা। আপনি যেকোনো সময় বিকাশ, নগদ, রকেট বা ব্যাংক অ্যাকাউন্টে উত্তোলনের অনুরোধ করতে পারেন।
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <button
                    type="button"
                    onClick={handleOpenPayoutModal}
                    disabled={payoutFinancials.currentBalanceAwaitingPayout < 100}
                    className="py-3.5 px-6 rounded-2xl bg-[#FF6B1A] hover:bg-[#E85B0D] disabled:opacity-50 text-white text-sm font-extrabold flex items-center justify-center gap-2 transition-all shadow-lg shadow-orange-500/30 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Banknote className="w-5 h-5" />
                    <span>পে-আউট উত্তোলন অনুরোধ করুন</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportTransactionsPdf}
                    className="py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer"
                    title="পে-আউট PDF ডাউনলোড করুন"
                  >
                    <FileText className="w-4 h-4" />
                    <span>📄 পে-আউট PDF</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportTransactionsCsv}
                    className="py-3.5 px-4 rounded-2xl bg-white/10 hover:bg-white/20 text-white border border-white/10 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
                    title="CSV রিপোর্ট ডাউনলোড করুন"
                  >
                    <Download className="w-4 h-4" />
                    <span>CSV ডাউনলোড</span>
                  </button>
                </div>
              </div>

              {/* Quick Stat Pill Bar */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-6 mt-6 border-t border-slate-700/80 text-xs">
                <div>
                  <span className="text-slate-400 block text-[11px]">পরিশোধিত পে-আউট</span>
                  <span className="text-base font-black text-emerald-400 font-mono">
                    {formatPrice(payoutFinancials.settledPayoutsAmount)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">প্রক্রিয়াধীন অনুরোধ</span>
                  <span className="text-base font-black text-amber-300 font-mono">
                    {formatPrice(payoutFinancials.pendingPayoutsAmount)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">মোট খাদ্য বিক্রয়</span>
                  <span className="text-base font-black text-white font-mono">
                    {formatPrice(payoutFinancials.totalGrossDelivered)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">প্ল্যাটফর্ম কমিশন</span>
                  <span className="text-base font-black text-slate-300 font-mono">
                    {formatPrice(payoutFinancials.totalCommissionDelivered)}
                  </span>
                </div>
              </div>
            </div>

            {/* Payout Receiving Method Configuration Card */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-[#FF6B1A]" />
                    <span>পে-আউট গ্রহণের ডিফল্ট অ্যাকাউন্ট সেটিংস</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    আপনার বিকাশ, নগদ বা ব্যাংক অ্যাকাউন্ট সংরক্ষণ করুন যেন প্রতিবার উত্তোলনের সময় পুনরায় লিখতে না হয়।
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-xl">
                    বর্তমান চ্যানেল: {payoutConfigForm.type.toUpperCase()}
                  </span>
                </div>
              </div>

              <form onSubmit={handleSavePayoutConfig} className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    পেমেন্ট মেথড
                  </label>
                  <select
                    value={payoutConfigForm.type}
                    onChange={(e) =>
                      setPayoutConfigForm({
                        ...payoutConfigForm,
                        type: e.target.value as any,
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  >
                    <option value="bkash">bKash (বিকাশ পার্সোনাল / মার্চেন্ট)</option>
                    <option value="nagad">Nagad (নগদ পার্সোনাল / মার্চেন্ট)</option>
                    <option value="rocket">Rocket (রকেট)</option>
                    <option value="bank">Bank Transfer (সরাসরি ব্যাংক একাউন্ট)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    মোবাইল / অ্যাকাউন্ট নম্বর *
                  </label>
                  <input
                    type="text"
                    required
                    value={payoutConfigForm.account_number}
                    onChange={(e) =>
                      setPayoutConfigForm({
                        ...payoutConfigForm,
                        account_number: e.target.value,
                      })
                    }
                    placeholder="যেমন: 01813097020 বা AC নম্বর"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm font-mono focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    হিসেবধারীর নাম *
                  </label>
                  <input
                    type="text"
                    required
                    value={payoutConfigForm.account_name}
                    onChange={(e) =>
                      setPayoutConfigForm({
                        ...payoutConfigForm,
                        account_name: e.target.value,
                      })
                    }
                    placeholder="হিসেবধারীর পূর্ণ নাম"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>

                {payoutConfigForm.type === 'bank' && (
                  <>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        ব্যাংকের নাম ও শাখা
                      </label>
                      <input
                        type="text"
                        value={payoutConfigForm.bank_name || ''}
                        onChange={(e) =>
                          setPayoutConfigForm({
                            ...payoutConfigForm,
                            bank_name: e.target.value,
                          })
                        }
                        placeholder="যেমন: ডাচ-বাংলা ব্যাংক, লোকাল শাখা"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                      />
                    </div>
                  </>
                )}

                <div className="sm:col-span-3 flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={isSavingPayoutConfig}
                    className="py-2.5 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold transition-all cursor-pointer shadow-xs disabled:opacity-50"
                  >
                    {isSavingPayoutConfig ? 'সংরক্ষণ হচ্ছে...' : 'অ্যাকাউন্ট তথ্য সেভ করুন'}
                  </button>
                </div>
              </form>
            </div>

            {/* Transaction History & Settlements Feed Table */}
            <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-2xs space-y-4 p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    লেনদেন ও পে-আউট ইতিহাস (Transaction History)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    প্রতিটি সফল অর্ডারের ক্রেডিট জমা ও পে-আউট উত্তোলনের পূর্ণাঙ্গ বিবরণী
                  </p>
                </div>

                {/* Sub Filter Buttons: Type */}
                <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-2xl overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setPayoutTxFilter('all')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      payoutTxFilter === 'all'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    সব ({combinedTransactions.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayoutTxFilter('sales')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      payoutTxFilter === 'sales'
                        ? 'bg-emerald-50 text-emerald-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    খাবার বিক্রি
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayoutTxFilter('payouts')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      payoutTxFilter === 'payouts'
                        ? 'bg-orange-50 text-[#FF6B1A] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    পে-আউট প্রদান
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayoutTxFilter('pending')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      payoutTxFilter === 'pending'
                        ? 'bg-amber-50 text-amber-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    অপেক্ষমান
                  </button>
                </div>
              </div>

              {/* Date Range Picker Toolbar */}
              <div className="bg-slate-50/80 p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#FF6B1A]" />
                    <span className="text-xs font-bold text-slate-800">
                      তারিখ নির্বাচন (Date Filter):
                    </span>
                  </div>

                  {/* Date Range Preset Pills */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: 'all', label: 'সব সময় (All)' },
                      { id: 'today', label: 'আজকে (Today)' },
                      { id: 'yesterday', label: 'গতকাল (Yesterday)' },
                      { id: '7days', label: 'গত ৭ দিন' },
                      { id: '30days', label: 'গত ৩০ দিন' },
                      { id: 'this_month', label: 'চলতি মাস' },
                      { id: 'custom', label: 'কাস্টম রেঞ্জ' },
                    ].map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setPayoutDatePreset(preset.id as any);
                          if (preset.id !== 'custom') {
                            setPayoutCustomStartDate('');
                            setPayoutCustomEndDate('');
                          }
                        }}
                        className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          payoutDatePreset === preset.id
                            ? 'bg-[#FF6B1A] text-white shadow-xs'
                            : 'bg-white text-slate-600 hover:bg-slate-200/70 border border-slate-200'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom Date Range Inputs */}
                {payoutDatePreset === 'custom' && (
                  <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-3 animate-in fade-in duration-150">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-600">শুরুর তারিখ:</span>
                      <input
                        type="date"
                        value={payoutCustomStartDate}
                        onChange={(e) => setPayoutCustomStartDate(e.target.value)}
                        className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-mono font-medium focus:ring-2 focus:ring-[#FF6B1A] focus:outline-hidden"
                      />
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-600">শেষের তারিখ:</span>
                      <input
                        type="date"
                        value={payoutCustomEndDate}
                        onChange={(e) => setPayoutCustomEndDate(e.target.value)}
                        className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-mono font-medium focus:ring-2 focus:ring-[#FF6B1A] focus:outline-hidden"
                      />
                    </div>

                    {(payoutCustomStartDate || payoutCustomEndDate) && (
                      <button
                        type="button"
                        onClick={() => {
                          setPayoutCustomStartDate('');
                          setPayoutCustomEndDate('');
                        }}
                        className="px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                      >
                        তারিখ মুছুন
                      </button>
                    )}
                  </div>
                )}

                {/* Filtered Period Financial Mini-Summary */}
                {payoutDatePreset !== 'all' && (
                  <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs bg-orange-50/50 p-2.5 rounded-xl border border-orange-100">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700">
                      <span className="font-bold text-[#FF6B1A] flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        নির্বাচিত সময়কালের হিসাব:
                      </span>
                      <span>
                        খাবার বিক্রি: <strong className="font-mono text-slate-900">{formatPrice(periodFilteredSummary.grossSales)}</strong> ({periodFilteredSummary.salesCount}টি)
                      </span>
                      <span>
                        কমিশন: <strong className="font-mono text-slate-900">-{formatPrice(periodFilteredSummary.commission)}</strong>
                      </span>
                      <span>
                        নিট পাওনা: <strong className="font-mono text-emerald-700">+{formatPrice(periodFilteredSummary.netEarnings)}</strong>
                      </span>
                      {periodFilteredSummary.totalPayoutsDisbursed > 0 && (
                        <span>
                          উত্তোলন: <strong className="font-mono text-orange-700">-{formatPrice(periodFilteredSummary.totalPayoutsDisbursed)}</strong>
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setPayoutDatePreset('all');
                        setPayoutCustomStartDate('');
                        setPayoutCustomEndDate('');
                      }}
                      className="text-xs text-[#FF6B1A] hover:underline font-bold cursor-pointer"
                    >
                      ফিল্টার রিসেট
                    </button>
                  </div>
                )}
              </div>

              {/* Search Bar & Table Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative max-w-sm w-full">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={payoutSearch}
                    onChange={(e) => setPayoutSearch(e.target.value)}
                    placeholder="রেফারেন্স কোড বা বর্ণনা দিয়ে খুঁজুন..."
                    className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>

                <div className="text-xs text-slate-500 font-medium">
                  মোট দেখানো হচ্ছে: <strong className="font-mono text-slate-900">{combinedTransactions.length}</strong>টি লেনদেন
                </div>
              </div>

              {/* Transactions Table */}
              {combinedTransactions.length === 0 ? (
                <div className="p-12 text-center text-slate-400 space-y-2">
                  <FileText className="w-10 h-10 mx-auto text-slate-300" />
                  <p className="text-xs font-semibold">কোনো লেনদেন রেকর্ড পাওয়া যায়নি</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-100 uppercase text-[10px]">
                      <tr>
                        <th className="py-3 px-4">তারিখ</th>
                        <th className="py-3 px-4">রেফারেন্স ID</th>
                        <th className="py-3 px-4">বিবরণ ও বিবরণী</th>
                        <th className="py-3 px-4">গ্রস বিক্রয়</th>
                        <th className="py-3 px-4">কমিশন ({payoutFinancials.commissionPercent}%)</th>
                        <th className="py-3 px-4 text-right">নিট হিসাব</th>
                        <th className="py-3 px-4 text-center">স্ট্যাটাস</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {combinedTransactions.map((tx) => (
                        <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                            <span className="font-medium text-slate-800 block">
                              {new Date(tx.date).toLocaleDateString('bn-BD')}
                            </span>
                            <span className="text-[10px] text-slate-400 block font-mono">
                              {new Date(tx.date).toLocaleTimeString('bn-BD', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </td>

                          <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                            {tx.ref}
                          </td>

                          <td className="py-3 px-4 max-w-xs">
                            <div className="flex items-center gap-2">
                              {tx.type === 'sale' ? (
                                <div className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                                  <ArrowDownRight className="w-3.5 h-3.5" />
                                </div>
                              ) : (
                                <div className="w-6 h-6 rounded-lg bg-orange-100 text-[#FF6B1A] flex items-center justify-center shrink-0">
                                  <ArrowUpRight className="w-3.5 h-3.5" />
                                </div>
                              )}
                              <div className="truncate">
                                <span className="font-bold text-slate-900 block truncate">
                                  {tx.title}
                                </span>
                                <span className="text-[10px] text-slate-500 block truncate">
                                  {tx.subtitle}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-4 font-mono font-semibold text-slate-700">
                            {formatPrice(tx.grossAmount)}
                          </td>

                          <td className="py-3 px-4 font-mono text-slate-400">
                            {tx.commissionAmount > 0 ? `-${formatPrice(tx.commissionAmount)}` : '—'}
                          </td>

                          <td
                            className={`py-3 px-4 text-right font-mono font-black text-sm whitespace-nowrap ${
                              tx.netAmount >= 0 ? 'text-emerald-700' : 'text-slate-900'
                            }`}
                          >
                            {tx.netAmount >= 0 ? `+${formatPrice(tx.netAmount)}` : `-${formatPrice(Math.abs(tx.netAmount))}`}
                          </td>

                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase inline-flex items-center gap-1 ${
                                tx.status === 'settled'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : tx.status === 'pending'
                                  ? 'bg-amber-100 text-amber-800'
                                  : tx.status === 'processing'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {tx.status === 'settled'
                                ? 'পরিশোধিত'
                                : tx.status === 'pending'
                                ? 'অপেক্ষমান'
                                : tx.status === 'processing'
                                ? 'প্রক্রিয়াধীন'
                                : tx.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= TAB 4: PROFILE, LOGO/COVER & CARD DESIGN ================= */}
        {activeTab === 'profile' && (
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-2xs max-w-3xl mx-auto space-y-6">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                রেস্তোরাঁ প্রোফাইল, লোগো-কভার ও কার্ড ডিজাইন স্টুডিও
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                আপনার রেস্তোরাঁর নিজস্ব লোগো ও কভার ফটো যোগ করুন এবং হোমপেজের জন্য নিজের পছন্দমতো রেস্তোরাঁ কার্ড ডিজাইন করুন।
              </p>
            </div>

            {profileSuccessMsg && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold animate-in fade-in flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{profileSuccessMsg}</span>
              </div>
            )}

            {profileErrorMsg && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold animate-in fade-in flex items-center gap-2">
                <span>{profileErrorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSaveProfile} className="space-y-6">
              {/* 1. RESTAURANT LOGO & COVER PHOTO UPLOAD */}
              <div className="p-5 rounded-2xl bg-orange-50/50 border border-orange-200/80 space-y-4">
                <div>
                  <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-2">
                    <StoreIcon className="w-4 h-4 text-[#FF6B1A]" />
                    <span>১. রেস্তোরাঁর লোগো এবং কভার ফটো (Logo & Cover Photo)</span>
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    আপনার রেস্তোরাঁর প্রোফাইল লোগো এবং স্টোর পেজের উপরের বড় কভার ব্যানার আপলোড করুন
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white p-3.5 rounded-xl border border-slate-200/80">
                    <DirectImageUpload
                      value={profileForm.image_url}
                      onChange={(val) => setProfileForm((prev) => ({ ...prev, image_url: val }))}
                      label="রেস্তোরাঁর লোগো / প্রোফাইল ছবি (Logo) *"
                      required
                    />
                  </div>

                  <div className="bg-white p-3.5 rounded-xl border border-slate-200/80">
                    <DirectImageUpload
                      value={profileForm.banner_url}
                      onChange={(val) => setProfileForm((prev) => ({ ...prev, banner_url: val }))}
                      label="রেস্তোরাঁর কভার ফটো / ব্যানার (Cover Photo)"
                    />
                  </div>
                </div>
              </div>

              {/* 2. RESTAURANT CARD DESIGN STUDIO (Live Preview + Theme & Layout Controls) */}
              <div className="p-5 rounded-2xl bg-slate-900 text-white space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs sm:text-sm font-extrabold text-orange-400 flex items-center gap-2">
                      <Palette className="w-4 h-4" />
                      <span>২. আপনার রেস্তোরাঁর হোমপেজ কার্ড ডিজাইন স্টুডিও (Card Design)</span>
                    </h4>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      হোমপেজ স্লাইডারে আপনার রেস্তোরাঁর কার্ডটি কেমন দেখাবে তা নিচে লাইভ দেখে ডিজাইন করুন
                    </p>
                  </div>

                  {/* Live Single Card Preview Box */}
                  <div className="w-36 mx-auto sm:mx-0 bg-slate-50 p-2 rounded-2xl ring-2 ring-[#FF6B1A]">
                    <RestaurantSliderCard
                      restaurant={{
                        ...restaurant,
                        name: profileForm.name || restaurant.name,
                        name_bn: profileForm.name_bn || restaurant.name_bn,
                        image_url: profileForm.image_url || restaurant.image_url,
                        banner_url: profileForm.banner_url || restaurant.banner_url,
                        delivery_time: profileForm.delivery_time || restaurant.delivery_time,
                        card_design: cardDesign,
                      }}
                      index={0}
                      lang={lang}
                    />
                  </div>
                </div>

                {/* Layout Style Selector */}
                <div className="bg-white text-slate-900 p-4 rounded-2xl space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-2">
                      কার্ডের লেআউট স্টাইল বেছে নিন (Layout Style)
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {(
                        [
                          { id: 'split', label: 'Split Card', sub: 'উপরে ছবি, নিচে রঙ' },
                          { id: 'overlay', label: 'Full Poster', sub: 'ছবির উপর নাম' },
                          { id: 'offer', label: 'Offer Card', sub: '১০০% ফুল ব্যানার' },
                          { id: 'circle', label: 'Circle Frame', sub: 'গোল ফ্রেমে ছবি' },
                          { id: 'compact', label: 'Glass Box', sub: 'ইনসেট ফ্রেম কার্ড' },
                        ] as { id: RestaurantCardLayout; label: string; sub: string }[]
                      ).map((layout) => {
                        const active = cardDesign.layoutStyle === layout.id;
                        return (
                          <button
                            key={layout.id}
                            type="button"
                            onClick={() =>
                              setCardDesign((prev) => ({
                                ...prev,
                                layoutStyle: layout.id,
                                show_full_offer_card: layout.id === 'offer',
                              }))
                            }
                            className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                              active
                                ? 'border-[#FF6B1A] bg-orange-50/60 shadow-xs ring-2 ring-[#FF6B1A]/20'
                                : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <div className="text-xs font-extrabold text-slate-900">
                              {layout.label}
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5">{layout.sub}</div>
                          </button>
                        );
                      })}
                    </div>

                    {cardDesign.layoutStyle === 'offer' && (
                      <div className="mt-3 p-3 rounded-xl bg-orange-50 border border-orange-200 space-y-2.5">
                        <p className="text-xs text-orange-900">
                          💡 <strong>অফার কার্ড মোড:</strong> নিচে আপনার অফার ব্যানার বা পোস্টার আপলোড করতে পারেন:
                        </p>
                        <DirectImageUpload
                          value={cardDesign.offer_banner_url || ''}
                          onChange={(val) =>
                            setCardDesign((prev) => ({
                              ...prev,
                              offer_banner_url: val || undefined,
                            }))
                          }
                          label="অফার কার্ড ব্যানার ছবি (ঐচ্ছিক)"
                        />
                      </div>
                    )}
                  </div>

                  {/* Theme Presets */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-2">
                      রেডিমেড কালার থিম (Theme Presets)
                    </label>
                    <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                      {CARD_THEME_PRESETS.map((preset) => {
                        const isSelected = cardDesign.themePreset === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => handleSelectCardThemePreset(preset.id)}
                            className={`p-1.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                              isSelected
                                ? 'border-[#202124] bg-orange-50/40 shadow-xs ring-2 ring-[#FF6B1A]'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                          >
                            <span
                              className="w-6 h-6 rounded-full border border-black/10 shadow-2xs"
                              style={{
                                background: `linear-gradient(135deg, ${preset.bgColor}, ${preset.bgGradientEnd})`,
                              }}
                            />
                            <span className="text-[10px] font-bold text-slate-700 line-clamp-1">
                              {preset.labelBn}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Custom Colors */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        কার্ডের রঙ ১ (BG Start)
                      </label>
                      <div className="flex items-center gap-2 bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-200">
                        <input
                          type="color"
                          value={cardDesign.bgColor}
                          onChange={(e) =>
                            setCardDesign((prev) => ({
                              ...prev,
                              themePreset: 'custom',
                              bgColor: e.target.value,
                            }))
                          }
                          className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                        />
                        <span className="text-xs font-mono text-slate-600">
                          {cardDesign.bgColor}
                        </span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        গ্রেডিয়েন্ট রঙ ২ (BG End)
                      </label>
                      <div className="flex items-center gap-2 bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-200">
                        <input
                          type="color"
                          value={cardDesign.bgGradientEnd}
                          onChange={(e) =>
                            setCardDesign((prev) => ({
                              ...prev,
                              themePreset: 'custom',
                              bgGradientEnd: e.target.value,
                            }))
                          }
                          className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                        />
                        <span className="text-xs font-mono text-slate-600">
                          {cardDesign.bgGradientEnd}
                        </span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        লেখার রঙ (Text)
                      </label>
                      <div className="flex items-center gap-2 bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-200">
                        <input
                          type="color"
                          value={cardDesign.textColor}
                          onChange={(e) =>
                            setCardDesign((prev) => ({
                              ...prev,
                              themePreset: 'custom',
                              textColor: e.target.value,
                            }))
                          }
                          className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                        />
                        <span className="text-xs font-mono text-slate-600">
                          {cardDesign.textColor}
                        </span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        ব্যাজের রঙ (Badge)
                      </label>
                      <div className="flex items-center gap-2 bg-slate-50 px-2.5 py-1.5 rounded-xl border border-slate-200">
                        <input
                          type="color"
                          value={cardDesign.badgeColor}
                          onChange={(e) =>
                            setCardDesign((prev) => ({
                              ...prev,
                              badgeColor: e.target.value,
                            }))
                          }
                          className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                        />
                        <span className="text-xs font-mono text-slate-600">
                          {cardDesign.badgeColor}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Badge Text & Border Style */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        কার্ডের উপরের ব্যাজ / অফার ট্যাগ
                      </label>
                      <input
                        type="text"
                        value={cardDesign.badgeText}
                        onChange={(e) =>
                          setCardDesign((prev) => ({ ...prev, badgeText: e.target.value }))
                        }
                        placeholder="যেমন: সেরা কাচ্চি, ১০% ছাড়"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-hidden focus:border-[#FF6B1A]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        বর্ডার স্টাইল (Border Style)
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { id: 'solid', label: 'সাধারণ বর্ডার' },
                            { id: 'glow', label: 'গ্লো বর্ডার' },
                            { id: 'none', label: 'বর্ডার ছাড়া' },
                          ] as { id: RestaurantCardBorder; label: string }[]
                        ).map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() =>
                              setCardDesign((prev) => ({ ...prev, borderStyle: b.id }))
                            }
                            className={`py-2 px-2 rounded-xl border text-[11px] font-bold cursor-pointer ${
                              cardDesign.borderStyle === b.id
                                ? 'border-[#FF6B1A] bg-orange-50 text-[#FF6B1A]'
                                : 'border-slate-200 bg-slate-50 text-slate-600'
                            }`}
                          >
                            {b.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. RESTAURANT BASIC PROFILE & GPS */}
              <div className="space-y-4 pt-2 border-t border-slate-100">
                <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">
                  ৩. রেস্তোরাঁর সাধারণ তথ্য ও জিপিএস (Basic Info & GPS)
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      রেস্তোরাঁর নাম (বাংলা)
                    </label>
                    <input
                      type="text"
                      required
                      value={profileForm.name_bn}
                      onChange={(e) => setProfileForm({ ...profileForm, name_bn: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      রেস্তোরাঁর নাম (ইংরেজি)
                    </label>
                    <input
                      type="text"
                      required
                      value={profileForm.name}
                      onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      মালিক / পরিচালকের নাম
                    </label>
                    <input
                      type="text"
                      required
                      value={profileForm.owner_name}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, owner_name: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      লগইন মোবাইল নম্বর
                    </label>
                    <input
                      type="tel"
                      required
                      value={profileForm.account_phone}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, account_phone: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      বিকল্প / হোয়াটসঅ্যাপ নম্বর
                    </label>
                    <input
                      type="tel"
                      value={profileForm.alternative_phone}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, alternative_phone: e.target.value })
                      }
                      placeholder="01712345678"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      যোগাযোগের ইমেইল
                    </label>
                    <input
                      type="email"
                      value={profileForm.contact_email}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, contact_email: e.target.value })
                      }
                      placeholder="partner@example.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    রেস্তোরাঁর বিস্তারিত ঠিকানা
                  </label>
                  <input
                    type="text"
                    required
                    value={profileForm.address}
                    onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                  />
                </div>

                {/* GPS Coordinates Box */}
                <div className="p-4 rounded-2xl bg-orange-50/80 border border-orange-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#FF6B1A]" />
                      <span className="text-xs font-bold text-slate-900">
                        লাইভ জিপিএস কোঅর্ডিনেট (KM দূরত্বের জন্য)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleDetectProfileGPS}
                      className="px-3 py-1.5 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                    >
                      <Navigation className="w-3 h-3" />
                      <span>লোকেশন নিন</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Latitude
                      </label>
                      <input
                        type="text"
                        value={profileForm.latitude}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, latitude: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Longitude
                      </label>
                      <input
                        type="text"
                        value={profileForm.longitude}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, longitude: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono bg-white"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      আনুমানিক ডেলিভারি সময়
                    </label>
                    <input
                      type="text"
                      value={profileForm.delivery_time}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, delivery_time: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      ন্যূনতম অর্ডার (৳)
                    </label>
                    <input
                      type="number"
                      value={profileForm.min_order}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, min_order: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-hidden focus:ring-2 focus:ring-[#FF6B1A]"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSavingProfile}
                className="w-full py-3.5 rounded-2xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-sm font-extrabold shadow-md shadow-orange-500/20 cursor-pointer disabled:opacity-50 transition-all"
              >
                {isSavingProfile
                  ? 'সংরক্ষণ করা হচ্ছে...'
                  : '💾 প্রোফাইল, লোগো, কভার ও কার্ড ডিজাইন সংরক্ষণ করুন'}
              </button>
            </form>
          </div>
        )}
      </main>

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

      {/* Mobile Fixed Bottom Navigation */}
      <nav
        aria-label={lang === 'bn' ? 'রেস্তোরাঁ নেভিগেশন' : 'Restaurant Navigation'}
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-2px_10px_rgba(0,0,0,0.06)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-15 max-w-lg mx-auto">
          {[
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
              label: lang === 'bn' ? 'বিক্রি' : 'Sales',
              icon: TrendingUp,
              badge: null,
            },
            {
              id: 'payouts' as const,
              label: lang === 'bn' ? 'পে-আউট' : 'Payouts',
              icon: Wallet,
              badge: null,
            },
            {
              id: 'profile' as const,
              label: lang === 'bn' ? 'প্রোফাইল' : 'Profile',
              icon: StoreIcon,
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
                className={`min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-1 py-1 transition-colors cursor-pointer relative focus-visible:outline-2 focus-visible:outline-[#FF6B1A] ${
                  isActive
                    ? 'text-[#FF6B1A] font-bold'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {isActive && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 w-7 h-0.5 bg-[#FF6B1A] rounded-b-full" />
                )}
                <div className="relative">
                  <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.4]' : 'stroke-2'}`} />
                  {typeof tab.badge === 'number' && (
                    <span className="absolute -top-1.5 -right-2 bg-[#FF6B1A] text-white text-[10px] font-bold font-mono tabular-nums px-1 min-w-4 h-4 rounded-full flex items-center justify-center border border-white">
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
