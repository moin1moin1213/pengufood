import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Store as StoreIcon,
  Trash2,
  Volume2,
  VolumeX,
  Webhook,
  X,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import {
  extractOrderCoordinates,
  formatGoogleMapsCoords,
  getGoogleMapsSearchUrl,
  getOsmDirectionsUrl,
  getOsmViewUrl,
  resolveOrderGeoSummary,
} from '../../services/geo';
import { OsmMap, OsmMarkerItem, OsmPolylineItem } from '../../components/common/OsmMap';
import { PaymentClient } from '../../services/paymentClient';
import { Store, subscribeToStore } from '../../services/store';
import { getSupabaseClient, isSupabaseConnected } from '../../services/supabase';
import { Order, OrderStatus, PaymentTransaction } from '../../types';
import { printPosReceipt } from '../../utils/posPrint';
import {
  buildCustomerOrderWhatsAppMessage,
  buildRiderOrderAssignmentMessage,
  getWhatsAppBusinessUrl,
  getWhatsAppUrl,
  triggerAutoWhatsAppOrder,
} from '../../utils/whatsapp';

interface NewOrderNotification {
  id: string;
  order_code: string;
  customer_name: string;
  total_amount: number;
  delivery_area: string;
}

interface StatusChangeNotification {
  order_code: string;
  status: OrderStatus;
}

export const AdminOrdersPage: React.FC = () => {
  const { lang, t, formatPrice, getStatusText } = useLanguage();
  const [orders, setOrders] = useState<Order[]>(() => Store.getOrders());
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [orderTypeFilter, setOrderTypeFilter] = useState<'all' | 'regular' | 'preorder'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  // Realtime & Audio State
  const [isRealtimeConnected, setIsRealtimeConnected] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return localStorage.getItem('pengufood_admin_sound_alert') !== 'false';
  });
  const soundEnabledRef = useRef(soundEnabled);

  // Notifications & Highlight state
  const [newOrderAlert, setNewOrderAlert] = useState<NewOrderNotification | null>(null);
  const [highlightOrderId, setHighlightOrderId] = useState<string | null>(null);
  const [statusChangeToast, setStatusChangeToast] = useState<StatusChangeNotification | null>(null);
  const [autoWaEnabled, setAutoWaEnabled] = useState<boolean>(
    () => Store.getSiteSettings().auto_whatsapp_admin_status ?? true
  );
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [selectedOrderTx, setSelectedOrderTx] = useState<PaymentTransaction | null>(null);
  const [syncingPaymentOrderId, setSyncingPaymentOrderId] = useState<string | null>(null);
  const [paymentSyncFeedback, setPaymentSyncFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 10000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setPaymentSyncFeedback(null);
    if (!selectedOrder) {
      setSelectedOrderTx(null);
      return;
    }
    let cancelled = false;
    const lookupKey = selectedOrder.invoice_id || selectedOrder.order_code;
    PaymentClient.getInvoiceDetails(lookupKey)
      .then((res) => {
        if (!cancelled && res.success && res.transaction) {
          setSelectedOrderTx(res.transaction);
        } else if (!cancelled) {
          setSelectedOrderTx(null);
        }
      })
      .catch(() => {
        if (!cancelled) setSelectedOrderTx(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedOrder?.id, selectedOrder?.invoice_id, selectedOrder?.payment_status]);

  const handleInitiateManualSync = async (order: Order, forceManualApprove = false) => {
    setSyncingPaymentOrderId(order.id);
    setPaymentSyncFeedback(null);
    try {
      let targetInvoiceId = order.invoice_id || selectedOrderTx?.invoice_id;
      if (!targetInvoiceId && order.payment_method === 'zinipay') {
        const initRes = await PaymentClient.initiateZiniPaySession({
          orderId: order.id,
          orderCode: order.order_code,
          orderType: order.order_type || 'regular',
          paymentMethod: 'zinipay',
          preferredChannel: order.payment_gateway_method || 'zinipay',
          amount: order.total_amount,
          customerName: order.customer_name,
          customerPhone: order.customer_phone,
          preorderDate: order.preorder_date,
          preorderSlotId: order.preorder_slot_id,
          preorderSlotLabel: order.preorder_slot,
        });
        if (initRes.invoiceId) {
          targetInvoiceId = initRes.invoiceId;
        }
      }

      const verifyRes = await PaymentClient.verifyPaymentServerSide({
        invoiceId: targetInvoiceId,
        orderCode: order.order_code,
        actor: 'admin',
        simulatedOutcome: forceManualApprove ? 'paid' : undefined,
      });

      if (verifyRes.transaction) {
        setSelectedOrderTx(verifyRes.transaction);
      }

      if (forceManualApprove && verifyRes.status !== 'paid') {
        Store.updateOrderPaymentStatus(order.id, 'paid', 'manual');
      }

      const refreshedOrders = Store.getOrders();
      setOrders(refreshedOrders);
      const updatedSelected = refreshedOrders.find(
        (o) => o.id === order.id || o.order_code === order.order_code
      );
      if (updatedSelected) {
        setSelectedOrder(updatedSelected);
      }

      if (verifyRes.status === 'paid' || forceManualApprove) {
        setPaymentSyncFeedback({
          type: 'success',
          text: `Manual Sync Complete: Payment verified as PAID (Manual Verification)${
            verifyRes.transaction?.transaction_id
              ? ` • TrxID: ${verifyRes.transaction.transaction_id}`
              : ''
          }`,
        });
      } else if (verifyRes.status === 'failed') {
        setPaymentSyncFeedback({
          type: 'error',
          text:
            verifyRes.transaction?.failure_reason ||
            verifyRes.messageEn ||
            'Invoice remains FAILED on ZiniPay gateway. Use Manual Verify if payment was received.',
        });
      } else {
        setPaymentSyncFeedback({
          type: 'info',
          text: `ZiniPay Gateway Sync completed — Current invoice status: ${verifyRes.status.toUpperCase()}.`,
        });
      }
    } catch (err: any) {
      setPaymentSyncFeedback({
        type: 'error',
        text: err?.message || 'Failed to sync invoice status with ZiniPay gateway.',
      });
    } finally {
      setSyncingPaymentOrderId(null);
    }
  };

  const handleCopyOrderCoords = (orderId: string, coordsText: string) => {
    if (!coordsText) return;
    navigator.clipboard?.writeText(coordsText);
    setCopiedOrderId(orderId);
    setTimeout(() => {
      setCopiedOrderId((prev) => (prev === orderId ? null : prev));
    }, 2000);
  };

  const toggleAutoWa = () => {
    const next = !autoWaEnabled;
    setAutoWaEnabled(next);
    Store.updateSiteSettings({ auto_whatsapp_admin_status: next });
  };

  // Keep soundEnabledRef in sync
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    try {
      localStorage.setItem('pengufood_admin_sound_alert', soundEnabled ? 'true' : 'false');
    } catch {
      // ignore
    }
  }, [soundEnabled]);

  // Melodic Web Audio Chime (Zero external network dependencies, 100% reliable)
  const playOrderChime = () => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      // Note 1: E5 (659.25Hz)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(659.25, now);
      gain1.gain.setValueAtTime(0.18, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.35);

      // Note 2: A5 (880.00Hz)
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(880.0, now + 0.12);
      gain2.gain.setValueAtTime(0.25, now + 0.12);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.12);
      osc2.stop(now + 0.7);
    } catch {
      // Audio playback suppressed if user hasn't interacted with page
    }
  };

  // Manual Refresh
  const handleRefresh = async () => {
    setIsFetching(true);
    try {
      const fresh = await Store.fetchOrders();
      setOrders(fresh);
    } finally {
      setIsFetching(false);
    }
  };

  // Setup Subscriptions: Local Store & Direct Supabase Realtime
  useEffect(() => {
    // 1. Load initial local cache
    setOrders(Store.getOrders());

    // 2. Fetch fresh data from Supabase if connected
    if (isSupabaseConnected()) {
      setIsFetching(true);
      Store.fetchOrders()
        .then((remoteOrders) => {
          if (remoteOrders && remoteOrders.length > 0) {
            setOrders(remoteOrders);
          }
        })
        .finally(() => setIsFetching(false));
    }

    // 3. Local & Cross-Tab Store event listener
    const unsubStore = subscribeToStore((event) => {
      const current = Store.getOrders();
      setOrders([...current]);
      if (event.type === 'ORDER_CREATED' && event.payload) {
        const created = event.payload as Order;
        setHighlightOrderId(created.id);
        setNewOrderAlert({
          id: created.id,
          order_code: created.order_code,
          customer_name: created.customer_name,
          total_amount: created.total_amount,
          delivery_area: created.delivery_area,
        });
        if (soundEnabledRef.current) {
          playOrderChime();
        }
        setTimeout(() => {
          setHighlightOrderId((curr) => (curr === created.id ? null : curr));
        }, 8000);
      }
      setSelectedOrder((prev) => {
        if (!prev) return null;
        return current.find((o) => o.id === prev.id || o.order_code === prev.order_code) || prev;
      });
    });

    // 4. Supabase Direct Realtime Channel on 'public.orders'
    let realtimeChannel: ReturnType<NonNullable<ReturnType<typeof getSupabaseClient>>['channel']> | null = null;
    const client = getSupabaseClient();

    if (client) {
      const channelName = `admin_orders_feed_${Date.now()}`;
      realtimeChannel = client
        .channel(channelName)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'orders',
          },
          async (payload: { eventType: string; new: Record<string, unknown>; old: Record<string, unknown> }) => {
            console.log('[Supabase Realtime] Order event received:', payload.eventType, payload);

            // Re-fetch all orders with their associated order_items
            const freshOrders = await Store.fetchOrders();
            setOrders(freshOrders);

            // Handle INSERT: New Order Placed
            if (payload.eventType === 'INSERT') {
              const newRow = payload.new as unknown as Order;
              const orderId = String(newRow.id || '');
              const orderCode = String(newRow.order_code || `PF-${orderId.slice(-6)}`);
              const customerName = String(newRow.customer_name || 'Customer');
              const totalAmount = Number(newRow.total_amount) || 0;
              const deliveryArea = String(newRow.delivery_area || 'Mathbaria');

              setHighlightOrderId(orderId);
              setNewOrderAlert({
                id: orderId,
                order_code: orderCode,
                customer_name: customerName,
                total_amount: totalAmount,
                delivery_area: deliveryArea,
              });

              if (soundEnabledRef.current) {
                playOrderChime();
              }

              // Highlight auto-clear after 8 seconds
              setTimeout(() => {
                setHighlightOrderId((current) => (current === orderId ? null : current));
              }, 8000);
            }

            // Handle UPDATE: Status or Details Changed
            if (payload.eventType === 'UPDATE') {
              const updatedRow = payload.new as unknown as Order;
              const orderCode = String(updatedRow.order_code || 'Order');
              const status = updatedRow.status as OrderStatus;

              // If modal open for this order, keep modal in sync live
              setSelectedOrder((prev) => {
                if (prev && (prev.id === updatedRow.id || prev.order_code === updatedRow.order_code)) {
                  return { ...prev, ...updatedRow };
                }
                return prev;
              });

              setStatusChangeToast({
                order_code: orderCode,
                status,
              });

              setTimeout(() => {
                setStatusChangeToast(null);
              }, 4000);
            }

            // Handle DELETE: Order Cancelled or Cleared
            if (payload.eventType === 'DELETE') {
              const oldId = String(payload.old?.id || '');
              setSelectedOrder((prev) => (prev && prev.id === oldId ? null : prev));
            }
          }
        )
        .subscribe((status: string) => {
          setIsRealtimeConnected(status === 'SUBSCRIBED');
        });
    }

    // 5. Polling interval for robust background auto-sync without manual refresh
    const pollInterval = setInterval(async () => {
      try {
        const fresh = await Store.fetchOrders();
        if (fresh && fresh.length > 0) {
          setOrders([...fresh]);
        }
      } catch {
        // ignore
      }
    }, 6000);

    return () => {
      unsubStore();
      clearInterval(pollInterval);
      if (realtimeChannel && client) {
        try {
          client.removeChannel(realtimeChannel);
        } catch {
          // ignore cleanup errors
        }
      }
    };
  }, []);

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        order.order_code.toLowerCase().includes(q) ||
        order.customer_phone.includes(q) ||
        order.customer_name.toLowerCase().includes(q) ||
        order.delivery_area.toLowerCase().includes(q);

      const matchesStatus =
        statusFilter === 'all'
          ? true
          : statusFilter === 'unassigned'
          ? !order.assigned_rider_id &&
            order.status !== 'delivered' &&
            order.status !== 'cancelled'
          : order.status === statusFilter;

      const resolvedType = order.order_type === 'preorder' ? 'preorder' : 'regular';
      const matchesOrderType =
        orderTypeFilter === 'all' ? true : resolvedType === orderTypeFilter;

      return matchesSearch && matchesStatus && matchesOrderType;
    });
  }, [orders, search, statusFilter, orderTypeFilter]);

  const sortedRiders = useMemo(() => {
    const orderRank = (st: string) => (st === 'online' ? 0 : st === 'busy' ? 1 : 2);
    return [...Store.getRiders()].sort((a, b) => orderRank(a.status) - orderRank(b.status));
  }, [orders]);

  const unassignedOrders = useMemo(() => {
    return orders
      .filter(
        (o) =>
          !o.assigned_rider_id &&
          o.status !== 'delivered' &&
          o.status !== 'cancelled'
      )
      .sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
  }, [orders]);

  const handleUpdateStatus = (orderId: string, status: OrderStatus) => {
    const updated = Store.updateOrderStatus(orderId, status);
    if (updated) {
      setOrders(Store.getOrders());
      if (selectedOrder?.id === orderId) {
        setSelectedOrder(updated);
      }
      // Trigger Auto WhatsApp to Customer when status changes
      const settings = Store.getSiteSettings();
      triggerAutoWhatsAppOrder(updated, settings, 'status_update', autoWaEnabled);
    }
  };

  const handleDeleteOrder = (order: Order) => {
    Store.deleteOrder(order.id || order.order_code);
    setOrders(Store.getOrders());
    if (
      selectedOrder &&
      (selectedOrder.id === order.id || selectedOrder.order_code === order.order_code)
    ) {
      setSelectedOrder(null);
    }
  };

  const statusOptions: OrderStatus[] = [
    'pending',
    'confirmed',
    'preparing',
    'ready',
    'out_for_delivery',
    'delivered',
    'cancelled',
  ];

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedOrders = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredOrders.slice(start, start + pageSize);
  }, [filteredOrders, safePage]);

  // Summary counts for quick inspection
  const pendingCount = orders.filter((o) => o.status === 'pending').length;
  const preparingCount = orders.filter((o) => o.status === 'confirmed' || o.status === 'preparing').length;
  const readyCount = orders.filter((o) => o.status === 'ready').length;
  const onTheWayCount = orders.filter((o) => o.status === 'ready' || o.status === 'out_for_delivery').length;
  const deliveredCount = orders.filter((o) => o.status === 'delivered').length;
  const cancelledCount = orders.filter((o) => o.status === 'cancelled').length;
  const regularOrdersCount = orders.filter((o) => o.order_type !== 'preorder').length;
  const preorderOrdersCount = orders.filter((o) => o.order_type === 'preorder').length;

  return (
    <div className="bg-[#F6F7FB] min-h-full p-4 sm:p-6 lg:p-8 space-y-5">
      {/* Real-time New Order Banner Notification */}
      {newOrderAlert && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-[#FF6B1A] via-orange-600 to-amber-500 text-white shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0 shadow-inner">
              <Bell className="w-6 h-6 text-white animate-bounce" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider bg-white/25 px-2.5 py-0.5 rounded-full">
                  নতুন অর্ডার এসেছে / Live Order Placed!
                </span>
                <span className="font-mono font-black text-sm text-yellow-100">
                  #{newOrderAlert.order_code}
                </span>
              </div>
              <p className="text-xs text-white/95 mt-0.5 font-medium">
                {newOrderAlert.customer_name} • {newOrderAlert.delivery_area} •{' '}
                <strong className="text-white font-bold">{formatPrice(newOrderAlert.total_amount)}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center">
            <button
              onClick={() => {
                const found = orders.find(
                  (o) => o.id === newOrderAlert.id || o.order_code === newOrderAlert.order_code
                );
                if (found) setSelectedOrder(found);
                setNewOrderAlert(null);
              }}
              className="px-4 py-2 rounded-xl bg-white text-[#FF6B1A] font-bold text-xs hover:bg-orange-50 transition-all shadow-sm cursor-pointer"
            >
              অর্ডার দেখুন / View Order
            </button>
            <button
              onClick={() => setNewOrderAlert(null)}
              className="p-1.5 rounded-lg hover:bg-white/20 text-white transition-colors cursor-pointer"
              title="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Real-time Status Change Toast */}
      {statusChangeToast && (
        <div className="fixed bottom-6 right-6 z-50 p-3.5 rounded-xl bg-slate-900 text-white shadow-2xl border border-slate-700 flex items-center gap-3 text-xs animate-in fade-in slide-in-from-bottom-3 duration-200">
          <Sparkles className="w-4 h-4 text-[#FF6B1A] shrink-0" />
          <span>
            Order <strong className="font-mono text-yellow-300">#{statusChangeToast.order_code}</strong> status updated to{' '}
            <strong className="text-emerald-400 capitalize">{getStatusText(statusChangeToast.status)}</strong>
          </span>
          <button
            onClick={() => setStatusChangeToast(null)}
            className="p-1 rounded-md text-slate-400 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Header & Realtime Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[26px] font-extrabold text-[#1E2026] tracking-tight">
            {lang === 'bn' ? 'অর্ডার ম্যানেজমেন্ট' : 'Orders Management'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'রিয়েল-টাইম অর্ডার ডিসপ্যাচার, রাইডার অ্যাসাইনমেন্ট ও POS ইনভয়েস'
              : 'Real-time order processing, rider dispatch & POS receipts'}
          </p>
        </div>

        {/* Action Controls: Auto WhatsApp, Sound Alert, Refresh, Clear */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* Auto WhatsApp Toggle */}
          <button
            type="button"
            onClick={toggleAutoWa}
            className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 cursor-pointer ${
              autoWaEnabled
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
            }`}
            title="স্ট্যাটাস পরিবর্তন করলে কাস্টমারের হোয়াটসঅ্যাপে অটো মেসেজ যাবে"
          >
            <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
            <span>Auto WhatsApp: {autoWaEnabled ? 'ON' : 'OFF'}</span>
          </button>

          {/* Sound Alert Toggle */}
          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 cursor-pointer ${
              soundEnabled
                ? 'bg-orange-50 text-[#FF6B1A] border-orange-200 hover:bg-orange-100'
                : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
            }`}
            title={soundEnabled ? 'Order sound alerts are ON' : 'Order sound alerts are MUTED'}
          >
            {soundEnabled ? (
              <>
                <Volume2 className="w-3.5 h-3.5" />
                <span>Sound: ON</span>
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5" />
                <span>Sound: MUTED</span>
              </>
            )}
          </button>

          {/* Manual Refresh Button */}
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isFetching}
            className="px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            title="অর্ডার তালিকা রিফ্রেশ করুন"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${isFetching ? 'animate-spin text-[#FF6B1A]' : ''}`} />
            <span>{isFetching ? 'লোড হচ্ছে...' : 'রিফ্রেশ'}</span>
          </button>

          {/* Clear Orders Button (For test maintenance) */}
          {orders.length > 0 && (
            <button
              type="button"
              onClick={() => {
                Store.clearAllOrders();
                setOrders([]);
                setSelectedOrder(null);
              }}
              className="px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Orders</span>
            </button>
          )}
        </div>
      </div>

      {/* Quick Overview Summary Chips */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div
          onClick={() => setStatusFilter('pending')}
          className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
            statusFilter === 'pending'
              ? 'bg-amber-500 text-white border-amber-600 shadow-sm'
              : 'bg-white border-slate-200/90 hover:border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[11px] font-bold ${statusFilter === 'pending' ? 'text-amber-100' : 'text-amber-700'}`}>
              Pending Review
            </span>
            <Clock className="w-4 h-4 opacity-75" />
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono mt-1">{pendingCount}</div>
        </div>

        <div
          onClick={() => setStatusFilter('preparing')}
          className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
            statusFilter === 'preparing'
              ? 'bg-blue-600 text-white border-blue-700 shadow-sm'
              : 'bg-white border-slate-200/90 hover:border-blue-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[11px] font-bold ${statusFilter === 'preparing' ? 'text-blue-100' : 'text-blue-700'}`}>
              In Kitchen
            </span>
            <Package className="w-4 h-4 opacity-75" />
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono mt-1">{preparingCount}</div>
        </div>

        <div
          onClick={() => setStatusFilter('out_for_delivery')}
          className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
            statusFilter === 'out_for_delivery'
              ? 'bg-purple-600 text-white border-purple-700 shadow-sm'
              : 'bg-white border-slate-200/90 hover:border-purple-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[11px] font-bold ${statusFilter === 'out_for_delivery' ? 'text-purple-100' : 'text-purple-700'}`}>
              On The Way
            </span>
            <MapPin className="w-4 h-4 opacity-75" />
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono mt-1">{onTheWayCount}</div>
        </div>

        <div
          onClick={() => setStatusFilter('delivered')}
          className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
            statusFilter === 'delivered'
              ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
              : 'bg-white border-slate-200/90 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[11px] font-bold ${statusFilter === 'delivered' ? 'text-emerald-100' : 'text-emerald-700'}`}>
              Delivered
            </span>
            <CheckCircle2 className="w-4 h-4 opacity-75" />
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono mt-1">{deliveredCount}</div>
        </div>
      </div>

      {/* Unified Pill Filter Tabs + Search Card (Screen 3 Style) */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-2xs space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Status Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0 no-scrollbar text-xs">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3.5 py-1.5 rounded-full font-bold transition-colors whitespace-nowrap cursor-pointer font-mono tabular-nums ${
                statusFilter === 'all'
                  ? 'bg-[#FF6B1A] text-white shadow-2xs'
                  : 'bg-[#F6F7FB] text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              All ({orders.length})
            </button>
            <button
              onClick={() => setStatusFilter('pending')}
              className={`px-3.5 py-1.5 rounded-full font-bold transition-colors whitespace-nowrap cursor-pointer font-mono tabular-nums ${
                statusFilter === 'pending'
                  ? 'bg-[#FF6B1A] text-white shadow-2xs'
                  : 'bg-[#F6F7FB] text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              Pending ({pendingCount})
            </button>
            <button
              onClick={() => setStatusFilter('preparing')}
              className={`px-3.5 py-1.5 rounded-full font-bold transition-colors whitespace-nowrap cursor-pointer font-mono tabular-nums ${
                statusFilter === 'preparing'
                  ? 'bg-[#FF6B1A] text-white shadow-2xs'
                  : 'bg-[#F6F7FB] text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              Preparing ({preparingCount})
            </button>
            <button
              onClick={() => setStatusFilter('ready')}
              className={`px-3.5 py-1.5 rounded-full font-bold transition-colors whitespace-nowrap cursor-pointer font-mono tabular-nums ${
                statusFilter === 'ready'
                  ? 'bg-[#FF6B1A] text-white shadow-2xs'
                  : 'bg-[#F6F7FB] text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              Ready ({readyCount})
            </button>
            <button
              onClick={() => setStatusFilter('delivered')}
              className={`px-3.5 py-1.5 rounded-full font-bold transition-colors whitespace-nowrap cursor-pointer font-mono tabular-nums ${
                statusFilter === 'delivered'
                  ? 'bg-[#FF6B1A] text-white shadow-2xs'
                  : 'bg-[#F6F7FB] text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              Delivered ({deliveredCount})
            </button>
            <button
              onClick={() => setStatusFilter('unassigned')}
              className={`px-3.5 py-1.5 rounded-full font-bold transition-colors whitespace-nowrap cursor-pointer font-mono tabular-nums ${
                statusFilter === 'unassigned'
                  ? 'bg-rose-600 text-white shadow-2xs'
                  : unassignedOrders.length > 0
                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                  : 'bg-[#F6F7FB] text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              Unassigned ({unassignedOrders.length})
            </button>
            {cancelledCount > 0 && (
              <button
                onClick={() => setStatusFilter('cancelled')}
                className={`px-3.5 py-1.5 rounded-full font-bold transition-colors whitespace-nowrap cursor-pointer font-mono tabular-nums ${
                  statusFilter === 'cancelled'
                    ? 'bg-rose-600 text-white shadow-2xs'
                    : 'bg-[#F6F7FB] text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                Cancelled ({cancelledCount})
              </button>
            )}
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order ID, name or phone..."
              className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-[#F6F7FB] text-xs focus:bg-white focus:outline-hidden focus:border-[#FF6B1A]"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Order Type Filter Row: All vs Regular Orders vs Pre-orders */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-500">Order Type:</span>
            <button
              type="button"
              onClick={() => setOrderTypeFilter('all')}
              className={`px-3 py-1 rounded-lg font-bold cursor-pointer transition-colors ${
                orderTypeFilter === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              সকল অর্ডার ({orders.length})
            </button>
            <button
              type="button"
              onClick={() => setOrderTypeFilter('regular')}
              className={`px-3 py-1 rounded-lg font-bold cursor-pointer transition-colors ${
                orderTypeFilter === 'regular'
                  ? 'bg-[#FF6B1A] text-white'
                  : 'bg-orange-50 text-[#FF6B1A] hover:bg-orange-100'
              }`}
            >
              রেগুলার অর্ডার ({regularOrdersCount})
            </button>
            <button
              type="button"
              onClick={() => setOrderTypeFilter('preorder')}
              className={`px-3 py-1 rounded-lg font-bold cursor-pointer transition-colors ${
                orderTypeFilter === 'preorder'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              }`}
            >
              প্রি-অর্ডার / Pre-orders ({preorderOrdersCount})
            </button>
          </div>
        </div>
      </div>

      {/* Unassigned Orders / Admin Fallback Rider Dispatch Panel */}
      {unassignedOrders.length > 0 && (
        <div className="bg-amber-50/90 border border-amber-300 rounded-2xl p-4 space-y-3 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#FF6B1A]" />
                <span>
                  রাইডার অপেক্ষমান অর্ডার ({unassignedOrders.length}টি) — রাইডার Accept না করলে অ্যাডমিন সিলেক্ট করুন
                </span>
              </h2>
              <p className="text-[11px] text-slate-600 mt-0.5">
                অর্ডার হওয়ার সাথে সাথে সব রাইডারের পোর্টালে গেছে; কেউ Accept না করলে নিচে থেকে রাইডার সিলেক্ট করে দিন।
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {unassignedOrders.map((ord) => {
              const waitSec = Math.max(
                0,
                Math.floor((nowMs - new Date(ord.created_at).getTime()) / 1000)
              );
              const priorUnreceivedCount = Math.max(
                ord.unreceived_history_count || 0,
                Store.getCustomerUnreceivedCount(ord.customer_phone, ord.customer_id, ord.id)
              );
              const isRepeatUnreceived = Boolean(
                ord.is_repeat_unreceived_customer || priorUnreceivedCount > 0
              );
              const isLockedForRiders = Store.isOrderBlockedForRiderAccept(ord);
              const needsAdminPick = waitSec >= 60 || isLockedForRiders;
              const waitLabel = isLockedForRiders
                ? 'রাইডার Accept বন্ধ (অ্যাডমিন সিলেক্ট করুন)'
                : waitSec < 60
                ? `${waitSec} সে. অপেক্ষমান`
                : `${Math.floor(waitSec / 60)} মি. ধরে কেউ Accept করেনি`;

              return (
                <div
                  key={`unassigned-${ord.id}`}
                  className={`p-3 rounded-xl border flex flex-col justify-between gap-2.5 ${
                    isRepeatUnreceived
                      ? 'bg-red-50/70 border-red-400 ring-1 ring-red-200'
                      : needsAdminPick
                      ? 'bg-white border-rose-300 ring-1 ring-rose-200'
                      : 'bg-white border-amber-200'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-extrabold text-xs text-[#FF6B1A]">
                        #{ord.order_code}
                      </span>
                      <span
                        className={`text-[10px] font-extrabold ${
                          isLockedForRiders || needsAdminPick ? 'text-red-600' : 'text-amber-700'
                        }`}
                      >
                        {waitLabel}
                      </span>
                    </div>
                    <p
                      className={`text-xs font-extrabold truncate ${
                        isRepeatUnreceived ? 'text-red-600' : 'text-slate-800'
                      }`}
                    >
                      {ord.customer_name} • {formatPrice(ord.total_amount)}
                    </p>
                    {isRepeatUnreceived && (
                      <p className="text-[10px] font-bold text-red-700">
                        সতর্কতা: পূর্বে {Math.max(1, priorUnreceivedCount)}টি অর্ডার রিসিভ করেনি
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500 truncate">{ord.delivery_area}</p>
                  </div>

                  <div className="space-y-1.5">
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) {
                          Store.assignRiderToOrder(ord.id, e.target.value);
                          setOrders(Store.getOrders());
                        }
                      }}
                      className="w-full text-xs font-bold rounded-lg px-2.5 py-2 border border-slate-300 bg-white text-slate-800 cursor-pointer focus:border-[#FF6B1A] focus:outline-hidden"
                    >
                      <option value="">
                        {isLockedForRiders
                          ? 'অ্যাডমিন থেকে রাইডার সিলেক্ট করুন'
                          : needsAdminPick
                          ? 'কেউ Accept করেনি — রাইডার দিন'
                          : '+ অ্যাডমিন রাইডার সিলেক্ট করুন'}
                      </option>
                      {sortedRiders.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name_bn} (
                          {r.status === 'online'
                            ? 'অনলাইন'
                            : r.status === 'busy'
                            ? 'ব্যস্ত'
                            : 'অফলাইন'}{' '}
                          · {r.vehicle_type === 'bike' ? 'বাইক' : 'সাইকেল'})
                        </option>
                      ))}
                    </select>
                    {isLockedForRiders && (
                      <button
                        type="button"
                        onClick={() => {
                          Store.unlockOrderForRiderPool(ord.id);
                          setOrders(Store.getOrders());
                        }}
                        className="w-full text-[11px] font-bold text-slate-700 hover:text-slate-900 bg-white/90 hover:bg-white border border-red-200 rounded-lg py-1 transition-colors cursor-pointer"
                      >
                        রাইডার পুলের জন্য উন্মুক্ত করুন
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Orders Table */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-2xs overflow-hidden">
        {paginatedOrders.length > 0 ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8F9FB] text-slate-500 font-semibold text-xs border-b border-slate-100">
                  <tr>
                    <th className="py-3.5 px-4 font-semibold">#</th>
                    <th className="py-3.5 px-4 font-semibold">Customer</th>
                    <th className="py-3.5 px-4 font-semibold">Restaurant</th>
                    <th className="py-3.5 px-4 font-semibold">Amount</th>
                    <th className="py-3.5 px-4 font-semibold">Rider</th>
                    <th className="py-3.5 px-4 font-semibold">Payment</th>
                    <th className="py-3.5 px-4 font-semibold">Status</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedOrders.map((order) => {
                  const isHighlighted = highlightOrderId === order.id;
                  const restName =
                    order.items && order.items[0]?.restaurant_name
                      ? order.items[0].restaurant_name
                      : 'PenguFood Kitchen';
                  const priorUnreceivedCount = Math.max(
                    order.unreceived_history_count || 0,
                    Store.getCustomerUnreceivedCount(
                      order.customer_phone,
                      order.customer_id,
                      order.id
                    )
                  );
                  const isRepeatUnreceived = Boolean(
                    order.is_repeat_unreceived_customer || priorUnreceivedCount > 0
                  );
                  const isLockedForRiders = Store.isOrderBlockedForRiderAccept(order);

                  return (
                    <tr
                      key={order.id}
                      className={`transition-all duration-700 ${
                        isHighlighted
                          ? 'bg-orange-100/90 font-semibold ring-2 ring-orange-400 ring-inset shadow-xs'
                          : isRepeatUnreceived
                          ? 'bg-red-50/55 hover:bg-red-50/90'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {isHighlighted && (
                            <span className="w-2 h-2 rounded-full bg-[#FF6B1A] animate-ping" />
                          )}
                          <span className="text-[#FF6B1A]">{order.order_code}</span>
                          {order.order_type === 'preorder' ? (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-sans font-extrabold">
                              PRE-ORDER
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px] font-sans font-bold">
                              REGULAR
                            </span>
                          )}
                        </div>
                        {order.order_type === 'preorder' && order.preorder_slot && (
                          <div className="text-[10px] font-sans font-bold text-emerald-700 mt-0.5">
                            📅 {order.preorder_date} • {order.preorder_slot}
                          </div>
                        )}
                        <div className="text-[10px] text-slate-400 font-normal mt-0.5">
                          {new Date(order.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div
                          className={`font-extrabold ${
                            isRepeatUnreceived ? 'text-red-600' : 'text-slate-800'
                          }`}
                        >
                          {order.customer_name}
                        </div>
                        {isRepeatUnreceived && (
                          <div className="text-[10px] font-bold text-red-600 mt-0.5">
                            আগে অর্ডার রিসিভ করেনি ({Math.max(1, priorUnreceivedCount)} বার)
                          </div>
                        )}
                        <div className="font-mono text-slate-500 text-[11px]">
                          {order.customer_phone}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate max-w-44 flex items-center gap-1">
                          <MapPin className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                          <span className="truncate">{order.delivery_area}</span>
                        </div>
                        {(() => {
                          const rests = Store.getRestaurants();
                          const rest = rests.find(
                            (r) =>
                              r.id === (order as any).restaurant_id ||
                              r.id === order.items?.[0]?.restaurant_id ||
                              r.name === order.restaurant_name ||
                              r.name_bn === order.restaurant_name
                          );
                          const geo = resolveOrderGeoSummary(order, rest, null);
                          const coordStr = formatGoogleMapsCoords(
                            geo.customerLat,
                            geo.customerLng
                          );
                          const osmUrl = getOsmViewUrl(geo.customerLat, geo.customerLng);
                          return (
                            <div className="mt-1 flex items-center gap-1 flex-wrap">
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-mono font-extrabold">
                                📏 {geo.restaurantToCustomerKm} KM
                              </span>
                              {coordStr && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyOrderCoords(order.id, coordStr)}
                                  className={`px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                                    copiedOrderId === order.id
                                      ? 'bg-emerald-600 text-white border-emerald-600'
                                      : 'bg-slate-100 hover:bg-orange-50 text-slate-800 border-slate-200 hover:border-orange-300'
                                  }`}
                                  title="কপি করুন"
                                >
                                  {copiedOrderId === order.id ? (
                                    <>
                                      <Check className="w-2.5 h-2.5" />
                                      <span>কপি হয়েছে</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-2.5 h-2.5 text-[#FF6B1A]" />
                                      <span>{coordStr}</span>
                                    </>
                                  )}
                                </button>
                              )}
                              <a
                                href={osmUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-1.5 py-0.5 rounded bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 text-[10px] font-bold flex items-center gap-0.5 transition-colors"
                                title="ম্যাপে খুলুন"
                              >
                                <ExternalLink className="w-2.5 h-2.5" />
                                <span>ম্যাপ</span>
                              </a>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-3.5 px-4 max-w-48">
                        <div className="font-bold text-[#FF6B1A] text-[11px] truncate flex items-center gap-1">
                          <StoreIcon className="w-3 h-3 shrink-0" />
                          <span className="truncate">{restName}</span>
                        </div>
                        <div className="text-slate-700 truncate">
                          {order.items && order.items.length > 0
                            ? order.items.map((i) => `${i.quantity}× ${i.food_name}`).join(', ')
                            : 'Items details'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums">
                        <div className="font-bold text-slate-900">
                          {formatPrice(order.total_amount)}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          ডেলিভারি: {formatPrice(order.delivery_charge)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <select
                              value={order.assigned_rider_id || ''}
                              onChange={(e) => {
                                Store.assignRiderToOrder(order.id, e.target.value);
                                setOrders(Store.getOrders());
                              }}
                              className={`text-xs font-semibold rounded-lg px-2 py-1 border bg-white text-slate-800 cursor-pointer focus:border-[#FF6B1A] focus:outline-hidden ${
                                !order.assigned_rider_id &&
                                order.status !== 'delivered' &&
                                order.status !== 'cancelled'
                                  ? 'border-amber-400 bg-amber-50/70'
                                  : 'border-slate-200'
                              }`}
                            >
                              <option value="">-- রাইডার দিন --</option>
                              {sortedRiders.map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.name_bn} (
                                  {r.status === 'online'
                                    ? 'অনলাইন'
                                    : r.status === 'busy'
                                    ? 'ব্যস্ত'
                                    : 'অফলাইন'}{' '}
                                  · {r.vehicle_type === 'bike' ? 'বাইক' : 'সাইকেল'})
                                </option>
                              ))}
                            </select>
                            {order.assigned_rider_phone && (
                              <a
                                href={getWhatsAppBusinessUrl(
                                  order.assigned_rider_phone,
                                  buildRiderOrderAssignmentMessage(order, order.assigned_rider_name)
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1 rounded-md bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 transition-colors shrink-0"
                                title="রাইডারকে WhatsApp Business-এ অর্ডারের সকল বিবরণ পাঠান"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                          {!order.assigned_rider_id &&
                            order.status !== 'delivered' &&
                            order.status !== 'cancelled' && (
                              <span
                                className={`block text-[10px] font-bold ${
                                  isLockedForRiders ? 'text-red-600' : 'text-amber-700'
                                }`}
                              >
                                {isLockedForRiders
                                  ? 'রাইডার Accept বন্ধ · অ্যাডমিন দিন'
                                  : nowMs - new Date(order.created_at).getTime() >= 60000
                                  ? 'কেউ Accept করেনি · সিলেক্ট করুন'
                                  : 'রাইডার Accept-এর অপেক্ষায়'}
                              </span>
                            )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1 flex-wrap">
                            <span
                              className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                                order.payment_method === 'zinipay'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-orange-100 text-[#FF6B1A]'
                              }`}
                            >
                              {order.payment_method === 'zinipay'
                                ? `ZiniPay (${(order.payment_gateway_method || 'online').toUpperCase()})`
                                : 'Cash on Delivery (COD)'}
                            </span>
                            <span
                              className={`text-[10px] font-black uppercase px-1.5 py-0.5 rounded border ${
                                order.payment_status === 'paid' ||
                                order.payment_status === 'collected' ||
                                order.payment_status === 'settled'
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                  : 'bg-amber-100 text-amber-800 border-amber-200'
                              }`}
                            >
                              {(order.payment_status || 'unpaid').toUpperCase()}
                            </span>
                            {order.transaction_id && (
                              <span className="text-[10px] font-mono font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                                {order.transaction_id}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <select
                              value={order.payment_status || 'unpaid'}
                              onChange={(e) => {
                                Store.updateOrderPaymentStatus(
                                  order.id,
                                  e.target.value as NonNullable<Order['payment_status']>
                                );
                                setOrders(Store.getOrders());
                              }}
                              className={`text-[11px] font-bold rounded-lg px-2 py-1 border cursor-pointer ${
                                order.payment_status === 'paid' || order.payment_status === 'settled'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : order.payment_status === 'collected'
                                  ? 'bg-blue-50 text-blue-800 border-blue-200'
                                  : order.payment_status === 'failed'
                                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                                  : order.payment_status === 'refunded'
                                  ? 'bg-purple-50 text-purple-800 border-purple-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              <option value="unpaid">UNPAID</option>
                              <option value="pending">PENDING</option>
                              <option value="paid">PAID (Verified)</option>
                              <option value="failed">FAILED</option>
                              <option value="refunded">REFUNDED</option>
                              <option value="collected">COD Collected</option>
                              <option value="settled">COD Settled</option>
                            </select>
                            {(!order.payment_status || order.payment_status === 'unpaid') && (
                              <button
                                type="button"
                                onClick={() => {
                                  Store.updateOrderPaymentStatus(order.id, 'paid');
                                  setOrders(Store.getOrders());
                                }}
                                className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-extrabold cursor-pointer transition-colors"
                              >
                                ✓ Verify Paid
                              </button>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          value={order.status}
                          onChange={(e) =>
                            handleUpdateStatus(order.id, e.target.value as OrderStatus)
                          }
                          className={`text-xs font-semibold rounded-lg px-2 py-1 border transition-colors cursor-pointer ${
                            order.status === 'delivered'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : order.status === 'pending'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : order.status === 'out_for_delivery'
                              ? 'bg-purple-50 text-purple-800 border-purple-200'
                              : order.status === 'cancelled'
                              ? 'bg-red-50 text-red-800 border-red-200'
                              : 'bg-orange-50 text-orange-800 border-orange-200'
                          }`}
                        >
                          {statusOptions.map((st) => (
                            <option key={st} value={st}>
                              {getStatusText(st)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <a
                            href={getWhatsAppUrl(
                              order.customer_phone,
                              buildCustomerOrderWhatsAppMessage(order, 'status_update')
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer"
                            title="কাস্টমারকে হোয়াটসঅ্যাপে অর্ডার আপডেট পাঠান"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WA</span>
                          </a>
                            <button
                              type="button"
                              onClick={() => printPosReceipt(order)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-[#FF6B1A] text-white text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer shadow-xs active:scale-95"
                              title="১-ক্লিক POS রসিদ প্রিন্ট"
                            >
                              <Printer className="w-3.5 h-3.5 text-[#FF6B1A]" />
                              <span>POS</span>
                            </button>
                            <button
                              onClick={() => setSelectedOrder(order)}
                              className="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-600 hover:text-white text-blue-600 text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteOrder(order)}
                              className="p-1.5 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 transition-colors cursor-pointer"
                              title="অর্ডার মুছে ফেলুন (Delete Order)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer (Screen 3 Style) */}
          <div className="px-5 py-3.5 border-t border-slate-100 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <span className="text-slate-500 font-medium font-mono tabular-nums">
              Showing {(safePage - 1) * pageSize + 1}–
              {Math.min(safePage * pageSize, filteredOrders.length)} of {filteredOrders.length} orders
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                ‹
              </button>
              {Array.from({ length: Math.min(totalPages, 5) }).map((_, i) => {
                const pageNum =
                  totalPages <= 5
                    ? i + 1
                    : safePage <= 3
                    ? i + 1
                    : safePage >= totalPages - 2
                    ? totalPages - 4 + i
                    : safePage - 2 + i;
                return (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => setCurrentPage(pageNum)}
                    className={`w-7 h-7 rounded-lg text-xs font-bold font-mono transition-colors cursor-pointer ${
                      safePage === pageNum
                        ? 'bg-[#FF6B1A] text-white'
                        : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                ›
              </button>
            </div>
          </div>
          </>
        ) : (
          <div className="p-12 text-center text-slate-400">
            No orders match the current filter.
          </div>
        )}
      </div>

      {/* Order Details Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 max-h-[92vh] overflow-y-auto space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[11px] text-slate-400 font-bold uppercase">
                  অর্ডার বিস্তারিত (Order Details)
                </span>
                <h3 className="text-xl font-bold text-slate-900 font-mono">
                  {selectedOrder.order_code}
                </h3>
              </div>
              <button
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Status & Rider Control in Modal */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 bg-orange-50/70 border border-orange-200 rounded-xl">
              <div>
                <span className="text-xs text-orange-800 font-bold block mb-1">
                  Order Status:
                </span>
                <select
                  value={selectedOrder.status}
                  onChange={(e) =>
                    handleUpdateStatus(selectedOrder.id, e.target.value as OrderStatus)
                  }
                  className="w-full bg-white border border-orange-300 text-slate-800 text-xs font-bold rounded-lg px-3 py-2 focus:outline-hidden cursor-pointer"
                >
                  {statusOptions.map((st) => (
                    <option key={st} value={st}>
                      {getStatusText(st)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="text-xs text-orange-800 font-bold block mb-1">
                  Assigned Rider (রাইডার):
                </span>
                <select
                  value={selectedOrder.assigned_rider_id || ''}
                  onChange={(e) => {
                    Store.assignRiderToOrder(selectedOrder.id, e.target.value);
                    setOrders(Store.getOrders());
                  }}
                  className="w-full bg-white border border-orange-300 text-slate-800 text-xs font-bold rounded-lg px-3 py-2 focus:outline-hidden cursor-pointer"
                >
                  <option value="">-- রাইডার সিলেক্ট করুন --</option>
                  {sortedRiders.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name_bn} (
                      {r.status === 'online'
                        ? 'অনলাইন'
                        : r.status === 'busy'
                        ? 'ব্যস্ত'
                        : 'অফলাইন'}{' '}
                      · {r.phone})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Payment Verification & ZiniPay Sync Indicator Card */}
            {(() => {
              const effectivePaymentStatus =
                selectedOrder.payment_status ||
                selectedOrderTx?.status ||
                (selectedOrder.payment_method === 'cod' ? 'unpaid' : 'pending');
              const isPaidStatus =
                effectivePaymentStatus === 'paid' ||
                effectivePaymentStatus === 'collected' ||
                effectivePaymentStatus === 'settled';
              const isFailedStatus = effectivePaymentStatus === 'failed';
              const verificationSource: 'webhook' | 'manual' | null =
                selectedOrder.payment_verified_by ||
                selectedOrderTx?.verified_by ||
                (isPaidStatus
                  ? selectedOrder.payment_method === 'cod'
                    ? 'manual'
                    : 'manual'
                  : null);
              const displayInvoiceId =
                selectedOrder.invoice_id ||
                selectedOrderTx?.invoice_id ||
                (selectedOrder.payment_method === 'cod'
                  ? `COD-${selectedOrder.order_code}`
                  : 'Not assigned');
              const displayTrxId =
                selectedOrder.transaction_id || selectedOrderTx?.transaction_id;
              const failureReason =
                selectedOrder.payment_failure_reason || selectedOrderTx?.failure_reason;
              const isSyncingThisOrder = syncingPaymentOrderId === selectedOrder.id;

              return (
                <div
                  className={`p-4 rounded-xl border space-y-3 ${
                    isFailedStatus
                      ? 'bg-red-50/70 border-red-200'
                      : isPaidStatus
                      ? 'bg-emerald-50/60 border-emerald-200'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CreditCard
                        className={`w-4 h-4 ${
                          isFailedStatus
                            ? 'text-red-600'
                            : isPaidStatus
                            ? 'text-emerald-600'
                            : 'text-slate-600'
                        }`}
                      />
                      <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                        Payment & Verification Status
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {/* Payment Status Badge */}
                      <span
                        className={`px-2.5 py-0.5 rounded-md text-[11px] font-extrabold uppercase tracking-wide border ${
                          isPaidStatus
                            ? 'bg-emerald-600 text-white border-emerald-700'
                            : isFailedStatus
                            ? 'bg-red-600 text-white border-red-700'
                            : effectivePaymentStatus === 'pending'
                            ? 'bg-amber-100 text-amber-800 border-amber-300'
                            : 'bg-slate-200 text-slate-800 border-slate-300'
                        }`}
                      >
                        {effectivePaymentStatus.toUpperCase()}
                      </span>

                      {/* Verification Source Visual Indicator: ZiniPay Webhook vs Manual Verification */}
                      {verificationSource === 'webhook' ? (
                        <span
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-teal-100 text-teal-900 border border-teal-300"
                          title="Payment was automatically verified via ZiniPay Server-to-Server Webhook"
                        >
                          <Webhook className="w-3 h-3 text-teal-700" />
                          <span>Verified via ZiniPay Webhook</span>
                        </span>
                      ) : verificationSource === 'manual' ? (
                        <span
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-indigo-100 text-indigo-900 border border-indigo-300"
                          title="Payment was verified via Manual Verification / Admin Sync"
                        >
                          <ShieldCheck className="w-3 h-3 text-indigo-700" />
                          <span>Manual Verification</span>
                        </span>
                      ) : isFailedStatus ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-red-100 text-red-800 border border-red-300">
                          <AlertTriangle className="w-3 h-3 text-red-600" />
                          <span>Verification Failed</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                          <Clock className="w-3 h-3 text-amber-600" />
                          <span>Unverified (Awaiting Confirmation)</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Invoice & Gateway Details Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs bg-white/90 p-3 rounded-lg border border-slate-200/80">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Payment Method
                      </span>
                      <span className="font-bold text-slate-800">
                        {selectedOrder.payment_method === 'zinipay'
                          ? `Online (${(
                              selectedOrder.payment_gateway_method ||
                              selectedOrderTx?.payment_method ||
                              'ZiniPay'
                            ).toUpperCase()})`
                          : 'Cash on Delivery (COD)'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Invoice ID
                      </span>
                      <span className="font-mono font-bold text-slate-800 break-all">
                        {displayInvoiceId}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold uppercase text-slate-400 block">
                        Verification Source / TrxID
                      </span>
                      <span className="font-mono font-semibold text-slate-700 break-all">
                        {verificationSource === 'webhook'
                          ? `ZiniPay Webhook${displayTrxId ? ` (${displayTrxId})` : ''}`
                          : verificationSource === 'manual'
                          ? `Manual Verification${displayTrxId ? ` (${displayTrxId})` : ''}`
                          : displayTrxId || 'Pending'}
                      </span>
                    </div>
                  </div>

                  {/* Failed Invoice Banner + Initiate Manual Sync Action */}
                  {isFailedStatus && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-lg bg-red-100/80 border border-red-200 text-xs text-red-900">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        <div>
                          <p className="font-bold">Invoice Verification Failed</p>
                          <p className="text-[11px] text-red-700">
                            {failureReason ||
                              'Gateway reported a failed or expired payment attempt. Click "Initiate Manual Sync" to re-query ZiniPay or verify manually.'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isSyncingThisOrder}
                        onClick={() => handleInitiateManualSync(selectedOrder, false)}
                        className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-extrabold transition-colors flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow-xs"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${isSyncingThisOrder ? 'animate-spin' : ''}`}
                        />
                        <span>
                          {isSyncingThisOrder ? 'Syncing Invoice...' : 'Initiate Manual Sync'}
                        </span>
                      </button>
                    </div>
                  )}

                  {/* Sync & Manual Verification Controls for Non-Failed or Admin Override */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="text-[11px] text-slate-500">
                      {selectedOrder.paid_at || selectedOrderTx?.verified_at ? (
                        <span>
                          Verified at:{' '}
                          <strong className="font-mono text-slate-700">
                            {new Date(
                              selectedOrder.paid_at || selectedOrderTx?.verified_at || ''
                            ).toLocaleString()}
                          </strong>
                        </span>
                      ) : (
                        <span>
                          Use <strong>Initiate Manual Sync</strong> to query ZiniPay{' '}
                          <code className="font-mono text-[10px]">/v1/payment/verify</code> or
                          verify manually.
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!isFailedStatus && (
                        <button
                          type="button"
                          disabled={isSyncingThisOrder}
                          onClick={() => handleInitiateManualSync(selectedOrder, false)}
                          className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 text-[#FF6B1A] ${
                              isSyncingThisOrder ? 'animate-spin' : ''
                            }`}
                          />
                          <span>
                            {isSyncingThisOrder ? 'Syncing...' : 'Initiate Manual Sync'}
                          </span>
                        </button>
                      )}

                      {!isPaidStatus && (
                        <button
                          type="button"
                          disabled={isSyncingThisOrder}
                          onClick={() => handleInitiateManualSync(selectedOrder, true)}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Verify Manually (Mark Paid)</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {paymentSyncFeedback && (
                    <div
                      className={`p-2.5 rounded-lg text-xs font-semibold flex items-center gap-2 border ${
                        paymentSyncFeedback.type === 'success'
                          ? 'bg-emerald-100/90 text-emerald-900 border-emerald-300'
                          : paymentSyncFeedback.type === 'error'
                          ? 'bg-red-100/90 text-red-900 border-red-300'
                          : 'bg-blue-50 text-blue-900 border-blue-200'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{paymentSyncFeedback.text}</span>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Customer Details */}
            {(() => {
              const priorCount = Math.max(
                selectedOrder.unreceived_history_count || 0,
                Store.getCustomerUnreceivedCount(
                  selectedOrder.customer_phone,
                  selectedOrder.customer_id,
                  selectedOrder.id
                )
              );
              const isFlagged = Boolean(
                selectedOrder.is_repeat_unreceived_customer || priorCount > 0
              );
              const isLocked = Store.isOrderBlockedForRiderAccept(selectedOrder);

              return (
                <div className="space-y-3">
                  {isFlagged && (
                    <div className="p-3.5 rounded-xl bg-red-50 border border-red-300 text-xs text-red-800 space-y-2">
                      <div className="font-extrabold text-red-700">
                        সতর্কতা: এই কাস্টমার পূর্বে {Math.max(1, priorCount)} বার অর্ডার রিসিভ করেননি!
                      </div>
                      <p className="text-[11px] text-red-700">
                        {isLocked
                          ? 'এই অর্ডারটি রাইডার সরাসরি Accept করতে পারবে না — অ্যাডমিন থেকে রাইডার সিলেক্ট করুন অথবা রাইডার পুলের জন্য উন্মুক্ত করুন।'
                          : 'অ্যাডমিন অনুমোদন/রাইডার অ্যাসাইন প্রক্রিয়া সম্পন্ন হয়েছে।'}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {isLocked && (
                          <button
                            type="button"
                            onClick={() => {
                              const updated = Store.unlockOrderForRiderPool(selectedOrder.id);
                              setOrders(Store.getOrders());
                              if (updated) setSelectedOrder({ ...updated });
                            }}
                            className="px-3 py-1.5 rounded-lg bg-white border border-red-300 text-red-700 hover:bg-red-100 font-bold text-[11px] cursor-pointer"
                          >
                            রাইডার পুলের জন্য উন্মুক্ত করুন
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            Store.clearCustomerUnreceivedFlag(
                              selectedOrder.customer_phone,
                              selectedOrder.customer_id
                            );
                            const fresh = Store.getOrders();
                            setOrders(fresh);
                            const updated = fresh.find((o) => o.id === selectedOrder.id);
                            if (updated) setSelectedOrder({ ...updated });
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] cursor-pointer"
                        >
                          ফ্ল্যাগ রিসেট করুন (Clear Warning)
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div className="space-y-1">
                      <span className="text-slate-400 font-medium">Customer:</span>
                      <p
                        className={`font-extrabold ${
                          isFlagged ? 'text-red-600' : 'text-slate-800'
                        }`}
                      >
                        {selectedOrder.customer_name}
                      </p>
                      <p className="font-mono text-slate-600">{selectedOrder.customer_phone}</p>
                    </div>
                    <div className="space-y-1">
                      <span className="text-slate-400 font-medium">Area / Location:</span>
                      <p className="font-bold text-slate-800">{selectedOrder.delivery_area}</p>
                      <p className="text-slate-600">{selectedOrder.delivery_address}</p>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Live Map + KM Distance Breakdown */}
            {(() => {
              const rests = Store.getRestaurants();
              const rest = rests.find(
                (r) =>
                  r.id === (selectedOrder as any).restaurant_id ||
                  r.id === selectedOrder.items?.[0]?.restaurant_id ||
                  r.name === selectedOrder.restaurant_name ||
                  r.name_bn === selectedOrder.restaurant_name
              );
              const assignedRider = selectedOrder.assigned_rider_id
                ? Store.getRiderById(selectedOrder.assigned_rider_id)
                : null;
              const geo = resolveOrderGeoSummary(
                selectedOrder,
                rest,
                assignedRider
                  ? {
                      latitude: assignedRider.latitude || 22.2876,
                      longitude: assignedRider.longitude || 89.961,
                    }
                  : null
              );
              const restName =
                selectedOrder.restaurant_name ||
                selectedOrder.items?.[0]?.restaurant_name ||
                rest?.name_bn ||
                rest?.name ||
                'PenguFood Kitchen';

              const coordStr = formatGoogleMapsCoords(geo.customerLat, geo.customerLng);
              const osmViewUrl = getOsmViewUrl(geo.customerLat, geo.customerLng);
              const osmRouteUrl = getOsmDirectionsUrl(
                geo.restaurantLat,
                geo.restaurantLng,
                geo.customerLat,
                geo.customerLng
              );
              const mapUrl = getGoogleMapsSearchUrl(
                geo.customerLat,
                geo.customerLng,
                selectedOrder.live_location_url
              );

              const modalMarkers: OsmMarkerItem[] = [
                {
                  id: `modal-rest-${selectedOrder.id}`,
                  lat: geo.restaurantLat,
                  lng: geo.restaurantLng,
                  type: 'restaurant',
                  label: restName,
                  subLabel: 'রেস্তোরাঁ (পিকআপ)',
                },
                {
                  id: `modal-cust-${selectedOrder.id}`,
                  lat: geo.customerLat,
                  lng: geo.customerLng,
                  type: 'customer',
                  label: `${selectedOrder.customer_name} (কাস্টমার)`,
                  subLabel: selectedOrder.delivery_address,
                  phone: selectedOrder.customer_phone,
                  badgeText: `${geo.restaurantToCustomerKm} KM`,
                },
              ];

              const modalPolylines: OsmPolylineItem[] = [
                {
                  id: `modal-line-rc-${selectedOrder.id}`,
                  points: [
                    [geo.restaurantLat, geo.restaurantLng],
                    [geo.customerLat, geo.customerLng],
                  ],
                  color: '#FF6B1A',
                  dashed: true,
                  label: `${geo.restaurantToCustomerKm} KM`,
                },
              ];

              if (assignedRider && geo.riderLat !== null && geo.riderLng !== null) {
                modalMarkers.push({
                  id: `modal-rider-${selectedOrder.id}`,
                  lat: geo.riderLat,
                  lng: geo.riderLng,
                  type: 'rider',
                  label: `${assignedRider.name_bn || assignedRider.name} (রাইডার)`,
                  phone: assignedRider.phone,
                  status: assignedRider.status,
                  badgeText:
                    geo.riderToCustomerKm !== null
                      ? `কাস্টমার: ${geo.riderToCustomerKm} KM`
                      : undefined,
                });

                modalPolylines.push({
                  id: `modal-line-rider-${selectedOrder.id}`,
                  points: [
                    [geo.riderLat, geo.riderLng],
                    [geo.customerLat, geo.customerLng],
                  ],
                  color: '#10B981',
                  dashed: false,
                  label: `${geo.riderToCustomerKm ?? geo.restaurantToCustomerKm} KM`,
                });
              }

              return (
                <div className="space-y-3">
                  {/* KM Distance Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-950 flex items-center justify-between">
                      <span className="font-bold flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                        <span>🏪 রেস্তোরাঁ → 📍 কাস্টমার দূরত্ব:</span>
                      </span>
                      <span className="font-black text-sm font-mono text-emerald-700">
                        {geo.restaurantToCustomerKm} কিমি (KM)
                      </span>
                    </div>

                    <div className="p-3 bg-orange-50 border border-orange-200 rounded-xl text-xs text-orange-950 flex items-center justify-between">
                      <span className="font-bold flex items-center gap-1.5">
                        <Navigation className="w-3.5 h-3.5 text-[#FF6B1A]" />
                        <span>🛵 রাইডার → 📍 কাস্টমার দূরত্ব:</span>
                      </span>
                      <span className="font-black text-sm font-mono text-[#FF6B1A]">
                        {geo.riderToCustomerKm !== null
                          ? `${geo.riderToCustomerKm} কিমি (KM)`
                          : 'রাইডার দিন'}
                      </span>
                    </div>

                    {selectedOrder.rider_traveled_km !== undefined && selectedOrder.rider_traveled_km > 0 && (
                      <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-950 flex items-center justify-between sm:col-span-2">
                        <span className="font-bold flex items-center gap-1.5">
                          <span>🛵 বাইক ওডোমিটার (প্রকৃত রাইড দূরত্ব):</span>
                        </span>
                        <span className="font-black text-sm font-mono text-blue-700">
                          {selectedOrder.rider_traveled_km.toFixed(2)} কিমি (KM)
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Interactive Map inside Admin Modal */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                      <span>🗺️ কাস্টমার, রেস্তোরাঁ ও রাইডারের লাইভ লোকেশন:</span>
                    </div>
                    <OsmMap
                      center={{ lat: geo.customerLat, lng: geo.customerLng }}
                      zoom={15}
                      markers={modalMarkers}
                      polylines={modalPolylines}
                      heightClassName="h-60 sm:h-64"
                      autoFitBounds={true}
                    />
                  </div>

                  {/* Coordinates & Direct Map Links */}
                  <div className="p-3.5 bg-gradient-to-r from-emerald-50/90 to-teal-50/90 border border-emerald-200 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <span className="text-[10px] text-slate-500 font-bold block">
                          কাস্টমারের GPS কোঅর্ডিনেট (Lat, Lng):
                        </span>
                        <span className="font-mono text-sm font-black text-slate-900 select-all">
                          {coordStr}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleCopyOrderCoords(selectedOrder.id, coordStr)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                            copiedOrderId === selectedOrder.id
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-900 hover:bg-[#FF6B1A] text-white'
                          }`}
                        >
                          {copiedOrderId === selectedOrder.id ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>কপি হয়েছে!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>কপি</span>
                            </>
                          )}
                        </button>
                        <a
                          href={osmRouteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg shrink-0 text-xs flex items-center gap-1"
                        >
                          <Navigation className="w-3.5 h-3.5" />
                          <span>ম্যাপ রুট</span>
                        </a>
                        <a
                          href={osmViewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-50 font-bold rounded-lg shrink-0 text-xs flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>লোকেশন পিন</span>
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {selectedOrder.special_instructions && (
              <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl text-xs text-slate-700">
                <span className="font-bold">Special Note: </span>
                <span>{selectedOrder.special_instructions}</span>
              </div>
            )}

            {/* Ordered Items List */}
            <div className="border border-slate-100 rounded-xl overflow-hidden">
              <div className="bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600 border-b border-slate-100">
                Ordered Items
              </div>
              <div className="p-3 space-y-2 text-xs divide-y divide-slate-100">
                {selectedOrder.items && selectedOrder.items.length > 0 ? (
                  selectedOrder.items.map((item) => (
                    <div key={item.id} className="pt-2 first:pt-0 flex items-center justify-between">
                      <div>
                        <span className="font-bold font-mono text-slate-800">{item.quantity}× </span>
                        <span className="font-medium text-slate-700">{item.food_name}</span>
                        {item.portion_size && (
                          <span className="ml-1.5 text-[10px] font-bold text-slate-500">
                            ({item.portion_size})
                          </span>
                        )}
                        {item.restaurant_name && (
                          <span className="text-[11px] text-[#FF6B1A] font-semibold block">
                            Kitchen: {item.restaurant_name}
                          </span>
                        )}
                        {item.special_note && (
                          <span className="text-[10px] text-amber-700 italic block">
                            Note: {item.special_note}
                          </span>
                        )}
                        <span className="text-slate-400 font-mono text-[11px] block">
                          @{formatPrice(item.unit_price)} each
                        </span>
                      </div>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {formatPrice(item.total_price)}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="text-slate-400 text-xs py-2">No item records attached</div>
                )}
              </div>
            </div>

            {/* Financial & Commission Summary */}
            <div className="bg-slate-50 p-4 rounded-xl space-y-2 text-xs">
              <div className="flex items-center justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono font-semibold">{formatPrice(selectedOrder.subtotal)}</span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <span>Delivery Charge</span>
                <span className="font-mono font-semibold">{formatPrice(selectedOrder.delivery_charge)}</span>
              </div>
              {selectedOrder.discount_amount ? (
                <div className="flex items-center justify-between text-emerald-700 font-semibold">
                  <span>Promo Discount ({selectedOrder.promo_code})</span>
                  <span className="font-mono">-{formatPrice(selectedOrder.discount_amount)}</span>
                </div>
              ) : null}
              <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-sm font-bold text-slate-900">
                <span>
                  Total (
                  {selectedOrder.payment_method === 'zinipay'
                    ? 'Online Payment'
                    : 'Cash on Delivery'}
                  )
                </span>
                <span className="text-base text-[#FF6B1A] font-mono tabular-nums">
                  {formatPrice(selectedOrder.total_amount)}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200/80 grid grid-cols-2 gap-2 text-[11px] text-slate-500">
                <div>
                  রেস্তোরাঁ কমিশন:{' '}
                  <strong className="font-mono text-slate-800">
                    {formatPrice(
                      selectedOrder.commission_amount ?? Math.round(selectedOrder.subtotal * 0.12)
                    )}
                  </strong>
                </div>
                <div className="text-right">
                  রাইডার পেমেন্ট:{' '}
                  <strong className="font-mono text-emerald-700">
                    {formatPrice(selectedOrder.rider_payment ?? 35)}
                  </strong>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {selectedOrder.status !== 'cancelled' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => handleUpdateStatus(selectedOrder.id, 'cancelled')}
                    className="px-3.5 py-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Cancel Order</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteOrder(selectedOrder)}
                    className="px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Delete Order</span>
                  </button>
                  {selectedOrder.status !== 'delivered' && (
                    <button
                      type="button"
                      onClick={() => {
                        const updated = Store.markOrderCustomerNotReceived(
                          selectedOrder.id,
                          'customer_not_received'
                        );
                        setOrders(Store.getOrders());
                        if (updated) setSelectedOrder({ ...updated });
                      }}
                      className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      রিসিভ করেনি (Mark Not Received)
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-red-600 font-semibold">
                    {selectedOrder.customer_not_received
                      ? 'কাস্টমার অর্ডার রিসিভ করেনি (বাতিল)'
                      : 'Order is cancelled'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteOrder(selectedOrder)}
                    className="px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Delete Order</span>
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => printPosReceipt(selectedOrder)}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-[#FF6B1A] text-white text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs active:scale-95"
                  title="১-ক্লিক POS রসিদ প্রিন্ট করুন"
                >
                  <Printer className="w-4 h-4 text-[#FF6B1A]" />
                  <span>১-ক্লিক POS প্রিন্ট</span>
                </button>

                {selectedOrder.assigned_rider_phone && (
                  <a
                    href={getWhatsAppBusinessUrl(
                      selectedOrder.assigned_rider_phone,
                      buildRiderOrderAssignmentMessage(
                        selectedOrder,
                        selectedOrder.assigned_rider_name
                      )
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="রাইডারকে WhatsApp Business-এ ডেলিভারি ও কাস্টমারের সম্পূর্ণ তথ্য পাঠান"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp Rider (Business)</span>
                  </a>
                )}

                <a
                  href={getWhatsAppUrl(
                    selectedOrder.customer_phone,
                    buildCustomerOrderWhatsAppMessage(selectedOrder, 'status_update')
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp Customer</span>
                </a>

                <button
                  onClick={() => setSelectedOrder(null)}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
