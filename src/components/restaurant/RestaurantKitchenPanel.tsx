import {
  AlertTriangle,
  Bell,
  BellOff,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  Maximize2,
  Minimize2,
  PackageCheck,
  QrCode,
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
  items: Array<{
    id: string;
    name: string;
    nameBn: string;
    quantity: number;
    note?: string;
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
    osc1.frequency.setValueAtTime(587.33, now); // D5
    osc1.frequency.setValueAtTime(880, now + 0.16); // A5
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
  const [stageTab, setStageTab] = useState<KitchenPreparationStatus | 'active_board'>(
    'active_board'
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const alertedOrderIdsRef = useRef<Set<string>>(new Set());
  const initialLoadedRef = useRef(false);

  // Live 1-second preparation timer tick
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Merge all 3 order sources (PenguFood Delivery + QR Dine-in + QR Takeaway)
  const unifiedOrders = useMemo<UnifiedKitchenCard[]>(() => {
    const cards: UnifiedKitchenCard[] = [];

    // 1. QR Dine-in & Takeaway orders
    for (const q of qrOrders) {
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
        items: q.items.map((it) => ({
          id: it.id,
          name: it.food_name,
          nameBn: it.food_name_bn || it.food_name,
          quantity: it.quantity,
          note: it.special_note,
        })),
        isDeliveryOrder: false,
      });
    }

    // 2. PenguFood Home Delivery orders for this restaurant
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

      const restItems = d.items.filter(
        (it) => !it.restaurant_id || it.restaurant_id === restaurant.id
      );

      cards.push({
        id: d.id,
        orderCode: d.order_code,
        source: 'DELIVERY',
        customerName: d.customer_name,
        customerPhone: d.customer_phone,
        specialInstructions: d.special_instructions,
        stage: mappedStage,
        createdAt: d.created_at,
        prepStartedAt: d.created_at,
        items: (restItems.length > 0 ? restItems : d.items).map((it) => ({
          id: it.id,
          name: it.food_name,
          nameBn: it.food_name_bn || it.food_name,
          quantity: it.quantity,
          note: it.special_note || it.portion_size,
        })),
        isDeliveryOrder: true,
      });
    }

    return cards.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [qrOrders, deliveryOrders, restaurant.id]);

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
      accepted: filteredBySource.filter((o) => o.stage === 'accepted').length,
      preparing: filteredBySource.filter((o) => o.stage === 'preparing').length,
      ready: filteredBySource.filter((o) => o.stage === 'ready').length,
      completed: filteredBySource.filter((o) => o.stage === 'completed').length,
      cancelled: filteredBySource.filter((o) => o.stage === 'cancelled').length,
    }),
    [filteredBySource]
  );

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

  const formatElapsed = (iso: string) => {
    const elapsedSec = Math.max(
      0,
      Math.floor((nowMs - new Date(iso).getTime()) / 1000)
    );
    const mins = Math.floor(elapsedSec / 60);
    const secs = elapsedSec % 60;
    return {
      mins,
      label: `${mins}m ${secs < 10 ? `0${secs}` : secs}s`,
      isDelayed: mins >= 20,
    };
  };

  const renderOrderCard = (card: UnifiedKitchenCard) => {
    const timer = formatElapsed(card.prepStartedAt || card.createdAt);
    const isActivePrep =
      card.stage === 'new' || card.stage === 'accepted' || card.stage === 'preparing';
    const isDelayed = isActivePrep && timer.isDelayed;

    return (
      <div
        key={card.id}
        className={`rounded-3xl border-2 p-4 flex flex-col justify-between space-y-3.5 transition-all ${
          isDelayed
            ? 'bg-rose-50/90 border-rose-500 shadow-md'
            : card.stage === 'new'
            ? 'bg-amber-50/70 border-[#FF6B1A] shadow-sm'
            : 'bg-white border-slate-200/90 shadow-xs'
        }`}
      >
        <div className="space-y-2.5">
          {/* Top Source & Timer Row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-mono text-sm font-black text-[#202124]">
                #{card.orderCode}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-lg text-[11px] font-black uppercase tracking-wide flex items-center gap-1 ${
                  card.source === 'DINE-IN'
                    ? 'bg-indigo-600 text-white'
                    : card.source === 'TAKEAWAY'
                    ? 'bg-purple-600 text-white'
                    : 'bg-[#FF6B1A] text-white'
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
                  {card.source === 'DINE-IN' && card.tableNumber
                    ? `DINE-IN • ${card.tableNumber}`
                    : card.source}
                </span>
              </span>
            </div>

            {/* Elapsed Preparation Timer */}
            <span
              className={`px-2.5 py-1 rounded-xl font-mono text-xs font-black flex items-center gap-1 shrink-0 ${
                isDelayed
                  ? 'bg-rose-600 text-white animate-pulse'
                  : 'bg-slate-900 text-white'
              }`}
            >
              {isDelayed ? (
                <AlertTriangle className="w-3.5 h-3.5" />
              ) : (
                <Clock className="w-3.5 h-3.5 text-[#FF6B1A]" />
              )}
              <span>{timer.label}</span>
            </span>
          </div>

          {/* Customer & Order Time */}
          <div className="flex items-center justify-between text-xs text-slate-500 font-semibold">
            <span className="truncate">{card.customerName}</span>
            <span>
              {new Date(card.createdAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </div>

          {/* Dish List */}
          <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
            {card.items.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-sm font-black text-[#202124] block leading-snug">
                    {lang === 'bn' ? item.nameBn : item.name}
                  </span>
                  {item.note && (
                    <span className="text-[11px] font-bold text-[#FF6B1A] block">
                      Note: {item.note}
                    </span>
                  )}
                </div>
                <span className="px-2.5 py-0.5 rounded-lg bg-[#202124] text-white font-mono text-xs font-black shrink-0">
                  ×{item.quantity}
                </span>
              </div>
            ))}
          </div>

          {/* Special Instructions */}
          {card.specialInstructions && (
            <div className="p-2.5 rounded-xl bg-amber-100/80 border border-amber-300 text-xs font-extrabold text-amber-950">
              ⚠️ {lang === 'bn' ? 'নির্দেশনা:' : 'Instruction:'} {card.specialInstructions}
            </div>
          )}
        </div>

        {/* Large Touch-Friendly Kitchen Action Buttons */}
        <div className="pt-2 border-t border-slate-100 grid grid-cols-1 gap-2">
          {card.stage === 'new' && (
            <button
              type="button"
              onClick={() => handleStageTransition(card, 'accepted')}
              className="w-full py-3 rounded-2xl bg-[#FF6B1A] hover:bg-[#e55a0e] text-white text-xs sm:text-sm font-black uppercase tracking-wide cursor-pointer shadow-sm"
            >
              {lang === 'bn' ? 'অর্ডার গ্রহণ করুন (Accept Order)' : 'Accept Order'}
            </button>
          )}

          {card.stage === 'accepted' && (
            <button
              type="button"
              onClick={() => handleStageTransition(card, 'preparing')}
              className="w-full py-3 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-black uppercase tracking-wide flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Flame className="w-4 h-4" />
              <span>
                {lang === 'bn' ? 'রান্না শুরু করুন (Start Preparing)' : 'Start Preparing'}
              </span>
            </button>
          )}

          {card.stage === 'preparing' && (
            <button
              type="button"
              onClick={() => handleStageTransition(card, 'ready')}
              className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-black uppercase tracking-wide flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{lang === 'bn' ? 'খাবার প্রস্তুত (Mark Ready)' : 'Mark Food Ready'}</span>
            </button>
          )}

          {card.stage === 'ready' && (
            <button
              type="button"
              onClick={() => handleStageTransition(card, 'completed')}
              className="w-full py-3 rounded-2xl bg-[#202124] hover:bg-slate-800 text-white text-xs sm:text-sm font-black uppercase tracking-wide flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <PackageCheck className="w-4 h-4" />
              <span>
                {lang === 'bn' ? 'সার্ভ / কমপ্লিট (Complete)' : 'Complete Order'}
              </span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 bg-[#F3F4F6] overflow-y-auto p-4 sm:p-6 space-y-5'
          : 'space-y-5'
      }
    >
      {/* Top KDS Control Bar */}
      <div className="bg-[#202124] text-white p-4 sm:p-5 rounded-3xl shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#FF6B1A] text-white flex items-center justify-center shrink-0">
            <ChefHat className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-black">
                {lang === 'bn'
                  ? 'কিচেন ডিসপ্লে সিস্টেম (Kitchen Display System - KDS)'
                  : 'Kitchen Display System (KDS)'}
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-black uppercase">
                Live Sync
              </span>
            </div>
            <p className="text-xs text-slate-300">
              {lang === 'bn'
                ? 'ডেলিভারি, ডাইন-ইন (QR) এবং টেকঅ্যাওয়ে (QR)—তিনটি সোর্সের অর্ডার এক প্যানেলে'
                : 'Receives PenguFood Delivery, QR Dine-in & QR Takeaway orders in real time'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Source Filter Pills */}
          {(['ALL', 'DELIVERY', 'DINE-IN', 'TAKEAWAY'] as const).map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => setSourceFilter(src)}
              className={`px-3 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                sourceFilter === src
                  ? 'bg-[#FF6B1A] text-white'
                  : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              {src}
            </button>
          ))}

          {/* Sound Alert Mute/Unmute */}
          <button
            type="button"
            onClick={toggleSoundMute}
            className={`px-3 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer ${
              soundMuted
                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
            }`}
          >
            {soundMuted ? (
              <>
                <BellOff className="w-4 h-4" />
                <span>{lang === 'bn' ? 'সাউন্ড মিউট' : 'Muted'}</span>
              </>
            ) : (
              <>
                <Bell className="w-4 h-4" />
                <span>{lang === 'bn' ? 'সাউন্ড চালু' : 'Sound On'}</span>
              </>
            )}
          </button>

          {/* Fullscreen Kitchen Mode Toggle */}
          <button
            type="button"
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="px-3.5 py-2 rounded-xl bg-white text-[#202124] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-4 h-4" />
                <span>{lang === 'bn' ? 'সাধারণ মোড' : 'Exit Fullscreen'}</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-4 h-4" />
                <span>{lang === 'bn' ? 'ফুল-স্ক্রিন কিচেন মোড' : 'Full-Screen Mode'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Stage Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {[
          {
            id: 'active_board',
            labelBn: `অ্যাক্টিভ বোর্ড (${counts.new + counts.accepted + counts.preparing + counts.ready})`,
            labelEn: `Active Board (${counts.new + counts.accepted + counts.preparing + counts.ready})`,
          },
          { id: 'new', labelBn: `নতুন (${counts.new})`, labelEn: `New (${counts.new})` },
          {
            id: 'accepted',
            labelBn: `গৃহীত (${counts.accepted})`,
            labelEn: `Accepted (${counts.accepted})`,
          },
          {
            id: 'preparing',
            labelBn: `রান্না হচ্ছে (${counts.preparing})`,
            labelEn: `Preparing (${counts.preparing})`,
          },
          {
            id: 'ready',
            labelBn: `প্রস্তুত (${counts.ready})`,
            labelEn: `Ready (${counts.ready})`,
          },
          {
            id: 'completed',
            labelBn: `সম্পন্ন (${counts.completed})`,
            labelEn: `Completed (${counts.completed})`,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() =>
              setStageTab(tab.id as KitchenPreparationStatus | 'active_board')
            }
            className={`px-4 py-2.5 rounded-2xl text-xs font-black whitespace-nowrap cursor-pointer ${
              stageTab === tab.id
                ? 'bg-[#FF6B1A] text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200'
            }`}
          >
            {lang === 'bn' ? tab.labelBn : tab.labelEn}
          </button>
        ))}
      </div>

      {/* 4-Column KDS Active Board or Filtered Stage Grid */}
      {stageTab === 'active_board' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {(
            [
              { stage: 'new', titleBn: '১. নতুন অর্ডার (New)', titleEn: '1. New Orders' },
              {
                stage: 'accepted',
                titleBn: '২. গৃহীত (Accepted)',
                titleEn: '2. Accepted Orders',
              },
              {
                stage: 'preparing',
                titleBn: '৩. রান্না চলছে (Preparing)',
                titleEn: '3. Preparing Orders',
              },
              { stage: 'ready', titleBn: '৪. প্রস্তুত (Ready)', titleEn: '4. Ready to Serve' },
            ] as const
          ).map((col) => {
            const colOrders = filteredBySource.filter((o) => o.stage === col.stage);
            return (
              <div
                key={col.stage}
                className="bg-slate-100/90 p-3.5 rounded-3xl border border-slate-200/80 space-y-3 min-h-[340px]"
              >
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-xs sm:text-sm font-black text-[#202124]">
                    {lang === 'bn' ? col.titleBn : col.titleEn}
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#202124] text-white font-mono text-xs font-black">
                    {colOrders.length}
                  </span>
                </div>
                {colOrders.length === 0 ? (
                  <div className="py-12 text-center text-xs font-semibold text-slate-400">
                    {lang === 'bn' ? 'কোনো অর্ডার নেই' : 'No orders in this stage'}
                  </div>
                ) : (
                  <div className="space-y-3">{colOrders.map(renderOrderCard)}</div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredBySource
            .filter((o) => o.stage === stageTab)
            .map(renderOrderCard)}
        </div>
      )}
    </div>
  );
};
