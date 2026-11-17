import {
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  Maximize2,
  Minimize2,
  PackageCheck,
  ShoppingBag,
  Truck,
  Utensils,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { QrPremiumClient } from '../../services/qrPremiumClient';
import { Store } from '../../services/store';
import {
  KitchenPreparationStatus,
  Order,
  QrOrder,
  Restaurant,
  RestaurantStaffRole,
} from '../../types';

interface RestaurantKitchenPanelProps {
  restaurant: Restaurant;
  deliveryOrders: Order[];
  qrOrders: QrOrder[];
  activeStaffRole: RestaurantStaffRole;
  activeStaffName: string;
  onRefresh: () => void;
  onSelectOrder?: (target: { id: string; isDeliveryOrder: boolean }) => void;
}

interface UnifiedKitchenCard {
  id: string;
  orderCode: string;
  source: 'DELIVERY' | 'DINE-IN' | 'TAKEAWAY';
  tableNumber?: string;
  customerName: string;
  customerPhone?: string;
  specialInstructions?: string;
  stage: KitchenPreparationStatus;
  createdAt: string;
  prepStartedAt?: string;
  primaryImage?: string;
  items: Array<{
    id: string;
    foodId?: string;
    name: string;
    nameBn: string;
    quantity: number;
    note?: string;
    image?: string;
  }>;
  isDeliveryOrder: boolean;
}

function playKitchenChime(): void {
  try {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(587.33, now);
    osc1.frequency.setValueAtTime(880, now + 0.16);
    osc2.frequency.setValueAtTime(293.66, now);
    osc2.frequency.setValueAtTime(440, now + 0.16);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.55);
    osc2.stop(now + 0.55);
  } catch {
    // Audio context blocked or unsupported
  }
}

export const RestaurantKitchenPanel: React.FC<RestaurantKitchenPanelProps> = ({
  restaurant,
  deliveryOrders,
  qrOrders,
  activeStaffRole,
  activeStaffName,
  onRefresh,
  onSelectOrder,
}) => {
  const { lang } = useLanguage();
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundMuted, setSoundMuted] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('pengufood_kds_muted') === '1';
    }
    return false;
  });
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'DELIVERY' | 'DINE-IN' | 'TAKEAWAY'>(
    'ALL'
  );
  const [stageTab, setStageTab] = useState<'active_board' | 'new' | 'preparing' | 'ready' | 'completed'>(
    'active_board'
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const alertedOrderIdsRef = useRef<Set<string>>(new Set());
  const initialLoadedRef = useRef(false);

  // Live 1-second timer tick
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Build dish thumbnail lookup map from Store
  const foodImageMap = useMemo(() => {
    const map = new Map<string, string>();
    try {
      for (const f of Store.getFoods()) {
        if (f.id && f.image_url) map.set(f.id, f.image_url);
        if (f.name && f.image_url) map.set(f.name.toLowerCase(), f.image_url);
      }
    } catch {
      // ignore
    }
    return map;
  }, [qrOrders.length, deliveryOrders.length]);

  // Merge all 3 order sources (PenguFood Delivery + QR Dine-in + QR Takeaway)
  const unifiedOrders = useMemo<UnifiedKitchenCard[]>(() => {
    const cards: UnifiedKitchenCard[] = [];

    for (const q of qrOrders) {
      const safeItems = Array.isArray(q.items) ? q.items : [];
      const mappedItems = safeItems.map((it) => {
        const img =
          foodImageMap.get(it.food_id) ||
          foodImageMap.get((it.food_name || '').toLowerCase()) ||
          '';
        return {
          id: it.id,
          foodId: it.food_id,
          name: it.food_name,
          nameBn: it.food_name_bn || it.food_name,
          quantity: it.quantity || 1,
          note: it.special_note,
          image: img,
        };
      });

      cards.push({
        id: q.id,
        orderCode: q.order_code,
        source: q.order_type === 'dine_in' ? 'DINE-IN' : 'TAKEAWAY',
        tableNumber: q.table_number,
        customerName: q.customer_name || (q.order_type === 'dine_in' ? 'Table Guest' : 'Takeaway'),
        customerPhone: q.customer_phone,
        specialInstructions: q.special_instructions,
        stage: q.preparation_status,
        createdAt: q.created_at,
        prepStartedAt: q.preparing_started_at || q.accepted_at || q.created_at,
        primaryImage: mappedItems.find((m) => m.image)?.image,
        items: mappedItems,
        isDeliveryOrder: false,
      });
    }

    for (const d of deliveryOrders) {
      let mappedStage: KitchenPreparationStatus = 'new';
      if (d.status === 'pending') mappedStage = 'new';
      else if (d.status === 'confirmed') mappedStage = 'accepted';
      else if (d.status === 'preparing') mappedStage = 'preparing';
      else if (d.status === 'ready') mappedStage = 'ready';
      else if (d.status === 'out_for_delivery' || d.status === 'delivered') {
        mappedStage = 'completed';
      } else if (d.status === 'cancelled') {
        mappedStage = 'cancelled';
      }

      const safeItems = Array.isArray(d.items) ? d.items : [];
      const restItems = safeItems.filter(
        (it) => !it.restaurant_id || it.restaurant_id === restaurant.id
      );
      const sourceItems = restItems.length > 0 ? restItems : safeItems;

      const mappedItems = sourceItems.map((it) => {
        const img =
          it.image_url ||
          foodImageMap.get(it.food_id) ||
          foodImageMap.get((it.food_name || '').toLowerCase()) ||
          '';
        return {
          id: it.id,
          foodId: it.food_id,
          name: it.food_name,
          nameBn: it.food_name_bn || it.food_name,
          quantity: it.quantity || 1,
          note: it.special_note || it.portion_size,
          image: img,
        };
      });

      cards.push({
        id: d.id,
        orderCode: d.order_code || d.id.slice(-6).toUpperCase(),
        source: 'DELIVERY',
        customerName: d.customer_name,
        customerPhone: d.customer_phone,
        specialInstructions: d.special_instructions,
        stage: mappedStage,
        createdAt: d.created_at,
        prepStartedAt: d.created_at,
        primaryImage: mappedItems.find((m) => m.image)?.image,
        items: mappedItems,
        isDeliveryOrder: true,
      });
    }

    return cards.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [qrOrders, deliveryOrders, restaurant.id, foodImageMap]);

  // Deduplicated sound alert for new orders
  useEffect(() => {
    const newStageOrders = unifiedOrders.filter((o) => o.stage === 'new');
    if (!initialLoadedRef.current) {
      newStageOrders.forEach((o) => alertedOrderIdsRef.current.add(o.id));
      initialLoadedRef.current = true;
      return;
    }

    let hasFreshNewOrder = false;
    for (const o of newStageOrders) {
      if (!alertedOrderIdsRef.current.has(o.id)) {
        alertedOrderIdsRef.current.add(o.id);
        hasFreshNewOrder = true;
      }
    }

    if (hasFreshNewOrder && !soundMuted) {
      playKitchenChime();
    }
  }, [unifiedOrders, soundMuted]);

  const toggleSoundMute = () => {
    const next = !soundMuted;
    setSoundMuted(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem('pengufood_kds_muted', next ? '1' : '0');
    }
  };

  const filteredBySource = useMemo(() => {
    if (sourceFilter === 'ALL') return unifiedOrders;
    return unifiedOrders.filter((o) => o.source === sourceFilter);
  }, [unifiedOrders, sourceFilter]);

  const counts = useMemo(
    () => ({
      new: filteredBySource.filter((o) => o.stage === 'new').length,
      preparing: filteredBySource.filter(
        (o) => o.stage === 'accepted' || o.stage === 'preparing'
      ).length,
      ready: filteredBySource.filter((o) => o.stage === 'ready').length,
      completed: filteredBySource.filter((o) => o.stage === 'completed').length,
    }),
    [filteredBySource]
  );

  const displayedOrders = useMemo(() => {
    if (stageTab === 'active_board') {
      return filteredBySource.filter(
        (o) =>
          o.stage === 'new' ||
          o.stage === 'accepted' ||
          o.stage === 'preparing' ||
          o.stage === 'ready'
      );
    }
    if (stageTab === 'preparing') {
      return filteredBySource.filter(
        (o) => o.stage === 'accepted' || o.stage === 'preparing'
      );
    }
    return filteredBySource.filter((o) => o.stage === stageTab);
  }, [filteredBySource, stageTab]);

  const handleStageTransition = async (
    card: UnifiedKitchenCard,
    nextStage: KitchenPreparationStatus
  ) => {
    if (card.isDeliveryOrder) {
      const statusMap: Record<KitchenPreparationStatus, Order['status']> = {
        new: 'pending',
        accepted: 'confirmed',
        preparing: 'preparing',
        ready: 'ready',
        completed: 'out_for_delivery',
        cancelled: 'cancelled',
      };
      Store.updateOrderStatus(card.id, statusMap[nextStage]);
      onRefresh();
    } else {
      await QrPremiumClient.updatePreparationStatus({
        orderId: card.id,
        restaurantId: restaurant.id,
        newStatus: nextStage,
        actorRole: activeStaffRole,
        actorName: activeStaffName,
      });
      onRefresh();
    }
  };

  const formatElapsedHms = (iso: string) => {
    const elapsedSec = Math.max(
      0,
      Math.floor((nowMs - new Date(iso).getTime()) / 1000)
    );
    const hrs = Math.floor(elapsedSec / 3600);
    const mins = Math.floor((elapsedSec % 3600) / 60);
    const secs = elapsedSec % 60;
    const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
    return {
      mins: Math.floor(elapsedSec / 60),
      label: `${pad(hrs)}:${pad(mins)}:${pad(secs)}`,
      isDelayed: elapsedSec >= 1200,
    };
  };

  const renderOrderCard = (card: UnifiedKitchenCard) => {
    const timer = formatElapsedHms(card.prepStartedAt || card.createdAt);
    const totalQty = card.items.reduce((acc, it) => acc + it.quantity, 0);
    const itemSummary = card.items
      .map((it) => `${lang === 'bn' ? it.nameBn : it.name} x${it.quantity}`)
      .join(', ');

    const isNew = card.stage === 'new';
    const isAcceptedOrPrep = card.stage === 'accepted' || card.stage === 'preparing';
    const isReady = card.stage === 'ready';
    const isCompleted = card.stage === 'completed';

    return (
      <div
        key={card.id}
        className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-[0_2px_10px_rgba(0,0,0,0.03)] space-y-3"
      >
        <div
          onClick={() =>
            onSelectOrder &&
            onSelectOrder({ id: card.id, isDeliveryOrder: card.isDeliveryOrder })
          }
          className={`flex items-start gap-3 ${onSelectOrder ? 'cursor-pointer' : ''}`}
        >
          {/* Dish Thumbnail */}
          {card.primaryImage ? (
            <img
              src={card.primaryImage}
              alt={card.items[0]?.name || 'Order Dish'}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-xl object-cover border border-slate-100 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-xl bg-orange-50 border border-orange-100 text-[#FF6B1A] flex items-center justify-center shrink-0">
              {card.source === 'DINE-IN' ? (
                <Utensils className="w-6 h-6" />
              ) : card.source === 'TAKEAWAY' ? (
                <ShoppingBag className="w-6 h-6" />
              ) : (
                <Truck className="w-6 h-6" />
              )}
            </div>
          )}

          {/* Middle Info */}
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                <span className="font-mono text-sm font-black text-[#202124]">
                  #{card.orderCode}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                    card.source === 'DINE-IN'
                      ? 'bg-[#FFF0E6] text-[#D95B12]'
                      : card.source === 'TAKEAWAY'
                      ? 'bg-[#F3E8FF] text-[#7E22CE]'
                      : 'bg-[#DCFCE7] text-[#15803D]'
                  }`}
                >
                  {card.source === 'DINE-IN' ? (
                    <Utensils className="w-3 h-3" />
                  ) : card.source === 'TAKEAWAY' ? (
                    <ShoppingBag className="w-3 h-3" />
                  ) : (
                    <Truck className="w-3 h-3" />
                  )}
                  <span>
                    {card.source === 'DINE-IN'
                      ? 'Dine-in'
                      : card.source === 'TAKEAWAY'
                      ? 'Takeaway'
                      : 'Delivery'}
                  </span>
                </span>
              </div>

              {/* Elapsed Timer */}
              <span
                className={`px-2 py-0.5 rounded-md font-mono tabular-nums text-[11px] font-black shrink-0 ${
                  timer.isDelayed && !isCompleted
                    ? 'bg-rose-600 text-white'
                    : 'bg-[#FEE2E2] text-[#DC2626]'
                }`}
              >
                {timer.label}
              </span>
            </div>

            {card.source === 'DINE-IN' && card.tableNumber ? (
              <p className="text-xs font-bold text-[#202124]">
                {card.tableNumber} • {totalQty} {totalQty === 1 ? 'item' : 'items'}
              </p>
            ) : (
              <p className="text-xs font-bold text-[#202124] truncate">
                {card.customerName} • {totalQty} {totalQty === 1 ? 'item' : 'items'}
              </p>
            )}

            <p className="text-xs font-medium text-slate-600 leading-snug line-clamp-2">
              {itemSummary}
            </p>

            {card.specialInstructions && (
              <p className="text-[11px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-lg inline-block">
                {lang === 'bn' ? 'নোট:' : 'Note:'} {card.specialInstructions}
              </p>
            )}
          </div>
        </div>

        {/* Bottom 3-Button Action Row (Accept / Preparing / Ready) or Complete */}
        {!isCompleted && (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleStageTransition(card, 'accepted')}
                disabled={!isNew}
                className={`min-h-[40px] py-2 px-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  isNew
                    ? 'bg-[#FF6B1A] hover:bg-[#E85B0D] text-white shadow-2xs'
                    : 'bg-orange-50 text-[#D95B12] border border-orange-200/80 cursor-default'
                }`}
              >
                {!isNew && <Check className="w-3.5 h-3.5" />}
                <span>{lang === 'bn' ? 'গ্রহণ' : 'Accept'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleStageTransition(card, 'preparing')}
                disabled={card.stage === 'preparing' || isReady}
                className={`min-h-[40px] py-2 px-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  card.stage === 'accepted' || isNew
                    ? 'bg-[#3B82F6] hover:bg-[#2563EB] text-white shadow-2xs'
                    : isAcceptedOrPrep || isReady
                    ? 'bg-blue-50 text-blue-700 border border-blue-200 cursor-default'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {card.stage === 'preparing' && <Flame className="w-3.5 h-3.5" />}
                <span>{lang === 'bn' ? 'রান্না' : 'Preparing'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleStageTransition(card, 'ready')}
                disabled={isReady}
                className={`min-h-[40px] py-2 px-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  !isReady
                    ? 'bg-[#22C55E] hover:bg-[#16A34A] text-white shadow-2xs'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                }`}
              >
                {isReady && <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>{lang === 'bn' ? 'প্রস্তুত' : 'Ready'}</span>
              </button>
            </div>

            {isReady && (
              <button
                type="button"
                onClick={() => handleStageTransition(card, 'completed')}
                className="w-full min-h-[40px] py-2 rounded-xl bg-[#202124] hover:bg-slate-800 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <PackageCheck className="w-4 h-4" />
                <span>
                  {lang === 'bn' ? 'সার্ভ / কমপ্লিট করুন' : 'Complete / Hand Over Order'}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 bg-[#FAFAFA] overflow-y-auto pb-8'
          : 'bg-[#FAFAFA] min-h-[82vh]'
      }
    >
      {/* Dark Charcoal Top KDS Bar matching Mockup Screen 5 */}
      <div className="sticky top-0 z-30 bg-[#202124] text-white px-4 h-14 flex items-center justify-between gap-2 shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#FF6B1A] text-white flex items-center justify-center shrink-0">
            <ChefHat className="w-5 h-5" />
          </div>
          <h2 className="text-base sm:text-lg font-extrabold tracking-tight truncate">
            {lang === 'bn' ? 'কিচেন প্যানেল' : 'Kitchen Panel'}
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-white" />
            <span>Live</span>
          </span>

          <button
            type="button"
            onClick={toggleSoundMute}
            aria-label={soundMuted ? 'Unmute kitchen chime' : 'Mute kitchen chime'}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
          >
            {soundMuted ? (
              <BellOff className="w-4 h-4 text-rose-300" />
            ) : (
              <Bell className="w-4 h-4 text-white" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen(!isFullscreen)}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      <div className="p-4 max-w-5xl mx-auto space-y-3.5">
        {/* 4 Colored Stage Tiles matching Mockup */}
        <div className="grid grid-cols-4 gap-2">
          {(
            [
              {
                id: 'new' as const,
                label: lang === 'bn' ? 'নতুন' : 'New',
                count: counts.new,
                bg: 'bg-[#FF6B1A]',
              },
              {
                id: 'preparing' as const,
                label: lang === 'bn' ? 'রান্না' : 'Preparing',
                count: counts.preparing,
                bg: 'bg-[#2563EB]',
              },
              {
                id: 'ready' as const,
                label: lang === 'bn' ? 'প্রস্তুত' : 'Ready',
                count: counts.ready,
                bg: 'bg-[#16A34A]',
              },
              {
                id: 'completed' as const,
                label: lang === 'bn' ? 'সম্পন্ন' : 'Completed',
                count: counts.completed,
                bg: 'bg-[#64748B]',
              },
            ]
          ).map((tile) => {
            const isSelected = stageTab === tile.id;
            return (
              <button
                key={tile.id}
                type="button"
                onClick={() =>
                  setStageTab((prev) => (prev === tile.id ? 'active_board' : tile.id))
                }
                className={`${tile.bg} text-white rounded-xl py-2 px-1.5 flex flex-col items-center justify-center transition-all cursor-pointer ${
                  isSelected
                    ? 'ring-2 ring-offset-2 ring-[#202124] scale-[1.02]'
                    : stageTab !== 'active_board'
                    ? 'opacity-70 hover:opacity-100'
                    : 'shadow-xs'
                }`}
              >
                <span className="text-xs font-extrabold whitespace-nowrap">{tile.label}</span>
                <span className="text-xs font-mono tabular-nums font-bold opacity-95">
                  ({tile.count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Channel Filter Bar + Active Queue Toggle */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1.5">
            {(['ALL', 'DINE-IN', 'TAKEAWAY', 'DELIVERY'] as const).map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => setSourceFilter(src)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  sourceFilter === src
                    ? 'bg-[#202124] text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {src}
              </button>
            ))}
          </div>

          {stageTab !== 'active_board' && (
            <button
              type="button"
              onClick={() => setStageTab('active_board')}
              className="px-2.5 py-1.5 rounded-lg bg-orange-50 text-[#FF6B1A] text-[11px] font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lang === 'bn' ? 'সব চলমান দেখুন' : 'All Active'}
            </button>
          )}
        </div>

        {/* Order Cards Feed */}
        {displayedOrders.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center space-y-2">
            <Clock className="w-9 h-9 text-slate-300 mx-auto" />
            <p className="text-sm font-extrabold text-slate-700">
              {lang === 'bn' ? 'এই ধাপে কোনো অর্ডার নেই' : 'No kitchen orders in this view'}
            </p>
            <p className="text-xs text-slate-400">
              {lang === 'bn'
                ? 'ডেলিভারি বা টেবিল QR থেকে অর্ডার আসলেই এখানে দেখাবে।'
                : 'Incoming Delivery, Dine-in & Takeaway orders sync here automatically.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {displayedOrders.map(renderOrderCard)}
          </div>
        )}
      </div>
    </div>
  );
};
