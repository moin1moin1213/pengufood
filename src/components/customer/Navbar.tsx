import {
  ArrowRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  Clock,
  CookingPot,
  Gift,
  Globe,
  Heart,
  MapPin,
  MessageCircle,
  Minus,
  Navigation,
  Package,
  Plus,
  ShoppingBag,
  Sparkles,
  Store as StoreIcon,
  Trash2,
  Truck,
  Utensils,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useFavorites } from '../../context/FavoritesContext';
import { useLanguage } from '../../context/LanguageContext';
import { requestDeviceLocation } from '../../services/geo';
import { Store, subscribeToStore } from '../../services/store';
import { Logo } from '../common/Logo';

interface NavbarProps {
  currentRoute: string;
  navigate: (route: string) => void;
}

interface InAppNotificationItem {
  id: string;
  type: 'order_confirmed' | 'order_delivered' | 'order_active' | 'offer';
  titleBn: string;
  titleEn: string;
  descBn: string;
  descEn: string;
  timeLabel: string;
  timestamp: number;
  targetRoute: string;
  badgeColor: string;
}

const READ_NOTIFS_STORAGE_KEY = 'pengufood_read_notifications_v1';
const DELETED_NOTIFS_STORAGE_KEY = 'pengufood_deleted_notifications_v1';
const FIRST_VISIT_TIME_KEY = 'pengufood_first_visit_time_v1';

function getOrInitFirstVisitTime(): number {
  if (typeof window === 'undefined') return Date.now();
  try {
    const saved = localStorage.getItem(FIRST_VISIT_TIME_KEY);
    if (saved) {
      const parsed = parseInt(saved, 10);
      if (!isNaN(parsed) && parsed > 0) return parsed;
    }
    const now = Date.now();
    localStorage.setItem(FIRST_VISIT_TIME_KEY, String(now));
    return now;
  } catch {
    return Date.now();
  }
}

export const Navbar: React.FC<NavbarProps> = ({ currentRoute, navigate }) => {
  const { lang, toggleLang, t, formatPrice } = useLanguage();
  const { isAdmin, currentUser } = useAuth();
  const { favoriteFoods, favoriteCount, removeFavorite } = useFavorites();
  const {
    addToCart,
    updateQuantity,
    getItemQuantity,
    selectedCity,
    setSelectedCity,
    activeCities,
    availableAreas,
    selectedArea,
    setSelectedArea,
  } = useCart();

  const [showFavoritesModal, setShowFavoritesModal] = useState(false);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [gpsMessage, setGpsMessage] = useState('');
  const [tick, setTick] = useState(0);
  const notifRef = useRef<HTMLDivElement | null>(null);

  const handleAutoDetectGPS = async () => {
    setIsLocating(true);
    setGpsMessage('');
    try {
      const res = await requestDeviceLocation();
      if (res.success && res.coords) {
        if (res.closestCityId) {
          const matchCity = activeCities.find((c) => c.id === res.closestCityId);
          if (matchCity) {
            setSelectedCity(matchCity);
            setGpsMessage(
              lang === 'bn'
                ? `আপনার লোকেশন সনাক্ত হয়েছে: ${matchCity.name_bn}`
                : `Location detected: ${matchCity.name}`
            );
          }
        }
      } else {
        setGpsMessage(
          res.error ||
            (lang === 'bn'
              ? 'লোকেশন পারমিশন ডিনাই করা হয়েছে। অনুগ্রহ করে ফোনের লোকেশন অন করুন।'
              : 'Location permission denied. Please turn on device GPS.')
        );
      }
    } finally {
      setIsLocating(false);
    }
  };

  const [readIds, setReadIds] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(READ_NOTIFS_STORAGE_KEY);
        if (saved) return JSON.parse(saved);
      } catch {
        // ignore
      }
    }
    return [];
  });

  const [deletedIds, setDeletedIds] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(DELETED_NOTIFS_STORAGE_KEY);
        if (saved) return JSON.parse(saved);
      } catch {
        // ignore
      }
    }
    return [];
  });

  useEffect(() => {
    const unsub = subscribeToStore(() => {
      setTick((prev) => prev + 1);
    });
    return () => unsub();
  }, []);

  // Close notification dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
    };
    if (showNotifications) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showNotifications]);

  // Build real-time In-App Notifications from Admin Custom Broadcasts, Orders, Promotions & Campaigns
  const notifications: InAppNotificationItem[] = useMemo(() => {
    const list: InAppNotificationItem[] = [];
    const myOrders = Store.getCustomerVisibleOrders(currentUser);

    // 0. Custom Notifications Sent by Admin
    const customNotifs = Store.getCustomNotifications();
    const myPhones = new Set<string>();
    if (currentUser?.phone) {
      const cleanP = currentUser.phone.replace(/[^0-9]/g, '');
      if (cleanP) myPhones.add(cleanP);
    }
    myOrders.forEach((o) => {
      if (o.customer_phone) {
        const cleanP = o.customer_phone.replace(/[^0-9]/g, '');
        if (cleanP) myPhones.add(cleanP);
      }
    });

    const firstVisitTime = getOrInitFirstVisitTime();
    const rawUserCreated = currentUser?.created_at
      ? new Date(currentUser.created_at).getTime()
      : 0;
    const userCreatedTime = !isNaN(rawUserCreated) && rawUserCreated > 0 ? rawUserCreated : 0;
    const baselineTime = Math.max(firstVisitTime, userCreatedTime);

    customNotifs.forEach((cn) => {
      if (deletedIds.includes(cn.id)) return;

      const targetClean = (cn.target_phone || '').replace(/[^0-9]/g, '');
      const createdTime = new Date(cn.created_at).getTime();
      if (isNaN(createdTime)) return;

      const isTargetedToMe =
        Boolean(targetClean && myPhones.has(targetClean)) &&
        (!userCreatedTime || createdTime >= userCreatedTime - 60 * 1000);

      // Brand-new users should NEVER see general broadcasts sent before their first visit or registration
      const isRelevantBroadcast = !targetClean && createdTime >= baselineTime;

      if (isTargetedToMe || isRelevantBroadcast) {
        const timeStr = new Date(createdTime).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });
        list.push({
          id: cn.id,
          type:
            cn.type === 'order_update'
              ? 'order_confirmed'
              : cn.type === 'alert'
              ? 'order_active'
              : 'offer',
          titleBn: cn.title_bn || cn.title,
          titleEn: cn.title || cn.title_bn,
          descBn: cn.message_bn || cn.message,
          descEn: cn.message || cn.message_bn,
          timeLabel: timeStr,
          timestamp: createdTime,
          targetRoute: cn.target_route || '/',
          badgeColor:
            cn.type === 'alert'
              ? 'bg-amber-100 text-amber-700'
              : cn.type === 'order_update'
              ? 'bg-blue-100 text-blue-700'
              : 'bg-orange-100 text-[#FF6B1A]',
        });
      }
    });

    myOrders.slice(0, 12).forEach((order) => {
      const createdOrUpdatedTime = new Date(order.updated_at || order.created_at).getTime();
      if (
        userCreatedTime > 0 &&
        currentUser?.role === 'customer' &&
        !isNaN(createdOrUpdatedTime) &&
        createdOrUpdatedTime < userCreatedTime - 60 * 1000
      ) {
        return;
      }
      const updatedTime = createdOrUpdatedTime;
      const timeStr = new Date(updatedTime).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      const notifId = `notif-order-${order.id}-${order.status}`;
      if (deletedIds.includes(notifId)) return;

      if (order.status === 'delivered') {
        list.push({
          id: notifId,
          type: 'order_delivered',
          titleBn: `ডেলিভারি সম্পন্ন হয়েছে (${order.order_code})`,
          titleEn: `Delivery Completed (${order.order_code})`,
          descBn: `আপনার ${formatPrice(order.total_amount)}-এর অর্ডারটি সফলভাবে পৌঁছে দেওয়া হয়েছে। ধন্যবাদ!`,
          descEn: `Your order of ${formatPrice(order.total_amount)} has been delivered. Enjoy your meal!`,
          timeLabel: timeStr,
          timestamp: updatedTime,
          targetRoute: `/orders/${order.order_code}`,
          badgeColor: 'bg-emerald-100 text-emerald-700',
        });
      } else if (order.status === 'confirmed') {
        list.push({
          id: notifId,
          type: 'order_confirmed',
          titleBn: `অর্ডার কনফার্ম হয়েছে (${order.order_code})`,
          titleEn: `Order Confirmed (${order.order_code})`,
          descBn: `আপনার অর্ডারটি কনফার্ম করা হয়েছে এবং রেস্তোরাঁয় পাঠানো হয়েছে।`,
          descEn: `Your order is confirmed and sent to the restaurant.`,
          timeLabel: timeStr,
          timestamp: updatedTime,
          targetRoute: `/orders/${order.order_code}`,
          badgeColor: 'bg-blue-100 text-blue-700',
        });
      } else if (order.status === 'preparing' || order.status === 'ready') {
        list.push({
          id: notifId,
          type: 'order_active',
          titleBn:
            order.status === 'preparing'
              ? `খাবার প্রস্তুত হচ্ছে (${order.order_code})`
              : `খাবার পিকআপের জন্য প্রস্তুত (${order.order_code})`,
          titleEn:
            order.status === 'preparing'
              ? `Preparing Your Food (${order.order_code})`
              : `Order Ready for Pickup (${order.order_code})`,
          descBn: `রেস্তোরাঁ আপনার খাবার যত্নসহকারে প্রস্তুত করছে।`,
          descEn: `The restaurant is preparing your order fresh.`,
          timeLabel: timeStr,
          timestamp: updatedTime,
          targetRoute: `/orders/${order.order_code}`,
          badgeColor: 'bg-amber-100 text-amber-700',
        });
      } else if (order.status === 'out_for_delivery') {
        list.push({
          id: notifId,
          type: 'order_active',
          titleBn: `রাইডার খাবার নিয়ে আসছেন (${order.order_code})`,
          titleEn: `Rider is on the way (${order.order_code})`,
          descBn: `${order.assigned_rider_name || 'রাইডার'} আপনার ঠিকানায় খাবার নিয়ে আসছেন।`,
          descEn: `${order.assigned_rider_name || 'Rider'} is heading to your delivery address.`,
          timeLabel: timeStr,
          timestamp: updatedTime,
          targetRoute: `/orders/${order.order_code}`,
          badgeColor: 'bg-purple-100 text-purple-700',
        });
      } else if (order.status === 'pending') {
        list.push({
          id: notifId,
          type: 'order_active',
          titleBn: `অর্ডার গ্রহণ করা হয়েছে (${order.order_code})`,
          titleEn: `Order Placed (${order.order_code})`,
          descBn: `আপনার অর্ডারটি যাচাই করা হচ্ছে। খুব শীঘ্রই কনফার্ম হবে।`,
          descEn: `Your order has been received and is awaiting confirmation.`,
          timeLabel: timeStr,
          timestamp: updatedTime,
          targetRoute: `/orders/${order.order_code}`,
          badgeColor: 'bg-orange-100 text-[#FF6B1A]',
        });
      }
    });

    // Active Promo Codes & Offers (only notify if created after the user's baseline visit/join time)
    const promos = Store.getPromotions().filter((p) => p.is_active);
    promos.forEach((p) => {
      const promoTime = new Date(p.created_at || 0).getTime();
      if (isNaN(promoTime) || promoTime < baselineTime) return;
      const notifId = `notif-promo-${p.id}`;
      if (deletedIds.includes(notifId)) return;
      list.push({
        id: notifId,
        type: 'offer',
        titleBn: `🎁 স্পেশাল অফার: ${p.title_bn}`,
        titleEn: `🎁 Special Offer: ${p.title}`,
        descBn: `চেকআউটে "${p.code}" কুপন কোড ব্যবহার করে ছাড় উপভোগ করুন (ন্যূনতম অর্ডার ৳${p.min_order})।`,
        descEn: `Use promo code "${p.code}" on orders over ৳${p.min_order} to get instant discount!`,
        timeLabel: lang === 'bn' ? 'অফার চলছে' : 'Active Offer',
        timestamp: promoTime,
        targetRoute: '/menu',
        badgeColor: 'bg-rose-100 text-rose-700',
      });
    });

    // Active Campaigns (only notify if created after the user's baseline visit/join time)
    const campaigns = Store.getCampaigns().filter((c) => c.is_active);
    campaigns.forEach((c) => {
      const campTime = new Date(c.created_at || 0).getTime();
      if (isNaN(campTime) || campTime < baselineTime) return;
      const notifId = `notif-camp-${c.id}`;
      if (deletedIds.includes(notifId)) return;
      list.push({
        id: notifId,
        type: 'offer',
        titleBn: c.title_bn,
        titleEn: c.title,
        descBn: c.subtitle_bn,
        descEn: c.subtitle,
        timeLabel: lang === 'bn' ? 'ক্যাম্পেইন' : 'Campaign',
        timestamp: campTime - 1000,
        targetRoute: '/menu',
        badgeColor: 'bg-orange-100 text-[#FF6B1A]',
      });
    });

    return list.sort((a, b) => b.timestamp - a.timestamp);
  }, [currentUser, deletedIds, formatPrice, lang, tick]);

  const unreadCount = useMemo(
    () =>
      notifications.filter((n) => {
        if (readIds.includes(n.id)) return false;
        // System wide coupons/promotions don't trigger the red badge unless they are explicit order/broadcast updates
        if (n.id.startsWith('notif-promo-') || n.id.startsWith('notif-camp-')) {
          return false;
        }
        return true;
      }).length,
    [notifications, readIds]
  );

  const markAsRead = (id: string) => {
    setReadIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      try {
        localStorage.setItem(READ_NOTIFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const markAllAsRead = () => {
    const allIds = notifications.map((n) => n.id);
    setReadIds(allIds);
    try {
      localStorage.setItem(READ_NOTIFS_STORAGE_KEY, JSON.stringify(allIds));
    } catch {
      // ignore
    }
  };

  const handleDeleteNotification = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setDeletedIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      try {
        localStorage.setItem(DELETED_NOTIFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    setReadIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const handleClearAllNotifications = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const allCurrentIds = notifications.map((n) => n.id);
    setDeletedIds((prev) => {
      const merged = Array.from(new Set([...prev, ...allCurrentIds]));
      try {
        localStorage.setItem(DELETED_NOTIFS_STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // ignore
      }
      return merged;
    });
    setReadIds((prev) => Array.from(new Set([...prev, ...allCurrentIds])));
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4 md:gap-8">
          {/* Zone 1: Brand & Multi-City Location Picker (Foodpanda / Foodi Style) */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 sm:flex-initial">
            <div className="shrink-0">
              <Logo size="md" showTagline onClick={() => navigate('/')} />
            </div>

            <button
              type="button"
              onClick={() => {
                setShowLocationModal(true);
                setShowFavoritesModal(false);
                setShowNotifications(false);
              }}
              className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-xl bg-orange-50/90 hover:bg-orange-100 border border-orange-200/80 text-xs text-slate-800 font-bold transition-all cursor-pointer min-w-0 max-w-[135px] sm:max-w-[220px] shadow-2xs shrink"
              title={lang === 'bn' ? 'ডেলিভারি লোকেশন পরিবর্তন করুন' : 'Change delivery location'}
            >
              <MapPin className="w-3.5 h-3.5 text-[#FF6B1A] shrink-0" />
              <div className="truncate text-left leading-tight min-w-0 flex-1">
                <span className="block text-[9px] sm:text-[10px] font-semibold text-slate-500 truncate">
                  {lang === 'bn' ? selectedCity.name_bn : selectedCity.name}
                </span>
                <span className="block text-[11px] sm:text-xs font-extrabold text-[#202124] truncate">
                  {lang === 'bn' ? selectedArea.name_bn : selectedArea.name}
                </span>
              </div>
            </button>
          </div>

          {/* Zone 2: Clean Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-700">
            <button
              onClick={() => navigate('/')}
              className={`transition-colors whitespace-nowrap hover:text-[#FF6B1A] cursor-pointer ${
                currentRoute === '/' ? 'text-[#FF6B1A] font-semibold' : ''
              }`}
            >
              {t('nav.home')}
            </button>
            <button
              onClick={() => navigate('/menu')}
              className={`transition-colors whitespace-nowrap hover:text-[#FF6B1A] cursor-pointer ${
                currentRoute === '/menu' ? 'text-[#FF6B1A] font-semibold' : ''
              }`}
            >
              {t('nav.menu')}
            </button>
            <button
              onClick={() => navigate('/orders')}
              className={`transition-colors whitespace-nowrap hover:text-[#FF6B1A] cursor-pointer ${
                currentRoute.startsWith('/orders') ? 'text-[#FF6B1A] font-semibold' : ''
              }`}
            >
              {t('nav.orders')}
            </button>
            <button
              onClick={() => navigate('/cart')}
              className={`transition-colors whitespace-nowrap hover:text-[#FF6B1A] cursor-pointer ${
                currentRoute === '/cart' ? 'text-[#FF6B1A] font-semibold' : ''
              }`}
            >
              {t('nav.cart')}
            </button>
            <button
              onClick={() => navigate('/profile')}
              className={`transition-colors whitespace-nowrap hover:text-[#FF6B1A] cursor-pointer ${
                currentRoute === '/profile' ? 'text-[#FF6B1A] font-semibold' : ''
              }`}
            >
              {t('nav.profile')}
            </button>
          </nav>

          {/* Zone 3: Header Actions -> Language, Favorites (❤️), and In-App Notifications (🔔) */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* WhatsApp Link on Desktop */}
            <a
              href="https://wa.me/8801813097020"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold border border-emerald-200/80 transition-colors"
              title="WhatsApp: 01813097020"
            >
              <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
              <span className="font-mono text-[11px]">01813097020</span>
            </a>

            {/* Favorites Button (Replaces Cart in Header) */}
            <button
              type="button"
              onClick={() => {
                setShowFavoritesModal(true);
                setShowNotifications(false);
              }}
              className={`relative p-2.5 rounded-xl border transition-all flex items-center justify-center cursor-pointer ${
                favoriteCount > 0
                  ? 'border-rose-200 bg-rose-50/80 text-rose-600 hover:bg-rose-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              title={lang === 'bn' ? 'পছন্দের খাবার (Favorites)' : 'Saved Favorites'}
              aria-label="Favorites"
            >
              <Heart
                className={`w-4 h-4 ${
                  favoriteCount > 0 ? 'fill-rose-500 text-rose-500' : 'text-slate-700'
                }`}
              />
              {favoriteCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-4.5 h-4.5 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold font-mono flex items-center justify-center shadow-2xs">
                  {favoriteCount}
                </span>
              )}
            </button>

            {/* In-App Notifications Button (Replaces Profile in Header) */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setShowNotifications((prev) => !prev);
                  setShowFavoritesModal(false);
                }}
                className={`relative p-2.5 rounded-xl border transition-all flex items-center justify-center cursor-pointer ${
                  showNotifications || unreadCount > 0
                    ? 'border-orange-200 bg-orange-50/80 text-[#FF6B1A] hover:bg-orange-100'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
                title={lang === 'bn' ? 'নোটিফিকেশন (Notifications)' : 'Notifications'}
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-4.5 h-4.5 px-1 rounded-full bg-[#FF6B1A] text-white text-[10px] font-bold font-mono flex items-center justify-center shadow-2xs animate-pulse">
                    {unreadCount}
                  </span>
                )}
              </button>

              {/* In-App Notifications Dropdown Panel */}
              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl border border-slate-200 shadow-2xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Bell className="w-4 h-4 text-[#FF6B1A] shrink-0" />
                      <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                        {lang === 'bn' ? 'নোটিফিকেশন ও অফার' : 'Notifications & Offers'}
                      </h3>
                      {unreadCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-orange-100 text-[#FF6B1A] text-[10px] font-bold shrink-0">
                          {unreadCount} {lang === 'bn' ? 'নতুন' : 'New'}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllAsRead}
                          className="text-[11px] font-bold text-[#FF6B1A] hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          <span>{lang === 'bn' ? 'পড়া হয়েছে' : 'Mark read'}</span>
                        </button>
                      )}
                      {notifications.length > 0 && (
                        <button
                          type="button"
                          onClick={handleClearAllNotifications}
                          className="text-[11px] font-bold text-slate-500 hover:text-red-600 hover:bg-red-50 px-2 py-1 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                          title={lang === 'bn' ? 'সব নোটিফিকেশন মুছে ফেলুন' : 'Clear all notifications'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{lang === 'bn' ? 'সব মুছুন' : 'Clear all'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length > 0 ? (
                      notifications.map((notif) => {
                        const isUnread = !readIds.includes(notif.id);
                        return (
                          <div
                            key={notif.id}
                            onClick={() => {
                              markAsRead(notif.id);
                              setShowNotifications(false);
                              navigate(notif.targetRoute);
                            }}
                            className={`p-3.5 hover:bg-slate-50 transition-colors cursor-pointer flex items-start gap-3 group relative ${
                              isUnread ? 'bg-orange-50/40' : 'bg-white'
                            }`}
                          >
                            <div
                              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${notif.badgeColor}`}
                            >
                              {notif.type === 'order_delivered' ? (
                                <CheckCircle2 className="w-4 h-4" />
                              ) : notif.type === 'order_confirmed' ? (
                                <Package className="w-4 h-4" />
                              ) : notif.type === 'order_active' ? (
                                <Truck className="w-4 h-4" />
                              ) : (
                                <Gift className="w-4 h-4" />
                              )}
                            </div>

                            <div className="flex-1 min-w-0 pr-2">
                              <div className="flex items-start justify-between gap-2">
                                <h4 className="text-xs font-extrabold text-slate-900 leading-snug">
                                  {lang === 'bn' ? notif.titleBn : notif.titleEn}
                                </h4>
                                {isUnread && (
                                  <span className="w-2 h-2 rounded-full bg-[#FF6B1A] shrink-0 mt-1" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                                {lang === 'bn' ? notif.descBn : notif.descEn}
                              </p>
                              <span className="text-[10px] font-semibold text-slate-400 mt-1 block">
                                {notif.timeLabel}
                              </span>
                            </div>

                            {/* Delete single notification button */}
                            <button
                              type="button"
                              onClick={(e) => handleDeleteNotification(notif.id, e)}
                              className="p-1.5 rounded-lg text-slate-300 hover:text-red-500 hover:bg-red-50 transition-all shrink-0 cursor-pointer self-start"
                              title={lang === 'bn' ? 'মুছে ফেলুন' : 'Delete'}
                              aria-label="Delete notification"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })
                    ) : (
                      <div className="p-8 text-center text-slate-500">
                        <Bell className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        <p className="text-xs font-bold text-slate-700">
                          {lang === 'bn' ? 'কোনো নোটিফিকেশন নেই' : 'No notifications'}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {lang === 'bn' ? 'নতুন অফার বা অর্ডারের আপডেট এলে এখানে দেখতে পাবেন' : 'Order updates and new offers will appear here'}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Favorites Drawer / Modal */}
      {showFavoritesModal && (
        <div
          onClick={() => setShowFavoritesModal(false)}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200 animate-in slide-in-from-bottom-4 duration-200"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-rose-50/40">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center">
                  <Heart className="w-5 h-5 fill-rose-500" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {t('favorites.title')} ({favoriteCount})
                  </h3>
                  <p className="text-[11px] text-slate-500">{t('favorites.subtitle')}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowFavoritesModal(false)}
                className="p-2 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-3">
              {favoriteFoods.length > 0 ? (
                favoriteFoods.map((food) => {
                  const qty = getItemQuantity(food.id);
                  const rest = Store.getRestaurantById(food.restaurant_id);
                  const displayName = lang === 'bn' ? food.name_bn : food.name;
                  const restName = rest ? (lang === 'bn' ? rest.name_bn : rest.name) : '';

                  return (
                    <div
                      key={food.id}
                      className="p-3 rounded-xl border border-slate-200/90 bg-white flex items-center justify-between gap-3 shadow-2xs"
                    >
                      <div
                        onClick={() => {
                          setShowFavoritesModal(false);
                          navigate(`/food/${food.id}`);
                        }}
                        className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                      >
                        <img
                          src={food.image_url}
                          alt={displayName}
                          className="w-14 h-14 rounded-lg object-cover bg-slate-100 shrink-0"
                        />
                        <div className="min-w-0">
                          <h4 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                            {displayName}
                          </h4>
                          {restName && (
                            <p className="text-[11px] font-semibold text-[#FF6B1A] truncate flex items-center gap-1">
                              <StoreIcon className="w-3 h-3 shrink-0" />
                              <span className="truncate">{restName}</span>
                            </p>
                          )}
                          <p className="text-xs font-extrabold text-slate-800 font-mono mt-0.5">
                            {formatPrice(food.price)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {qty > 0 ? (
                          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
                            <button
                              type="button"
                              onClick={() => updateQuantity(food.id, qty - 1)}
                              className="w-6 h-6 rounded bg-white text-slate-700 flex items-center justify-center cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="text-xs font-bold font-mono min-w-4 text-center">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => addToCart(food, 1)}
                              className="w-6 h-6 rounded bg-[#FF6B1A] text-white flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => addToCart(food, 1)}
                            className="px-3 py-1.5 rounded-lg bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{lang === 'bn' ? 'কার্টে দিন' : 'Add'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => removeFavorite(food.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                          title="Remove from favorites"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="py-12 text-center space-y-3">
                  <div className="w-14 h-14 rounded-full bg-rose-50 text-rose-400 flex items-center justify-center mx-auto">
                    <Heart className="w-7 h-7" />
                  </div>
                  <h4 className="text-sm font-bold text-slate-800">{t('favorites.empty_title')}</h4>
                  <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                    {t('favorites.empty_desc')}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setShowFavoritesModal(false);
                      navigate('/menu');
                    }}
                    className="px-4 py-2 rounded-xl bg-[#FF6B1A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Utensils className="w-3.5 h-3.5" />
                    <span>{t('favorites.browse_menu')}</span>
                  </button>
                </div>
              )}
            </div>

            {favoriteFoods.length > 0 && (
              <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowFavoritesModal(false);
                    navigate('/cart');
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#202124] hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4 text-[#FF6B1A]" />
                  <span>{lang === 'bn' ? 'শপিং কার্টে যান' : 'Go to Cart'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Multi-City & Delivery Area Picker Modal (Foodpanda / Foodi Style) */}
      {showLocationModal && (
        <div
          onClick={() => setShowLocationModal(false)}
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200 animate-in slide-in-from-bottom-4 duration-200"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-orange-50/50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-orange-100 text-[#FF6B1A] flex items-center justify-center">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {lang === 'bn'
                      ? 'আপনার শহর ও ডেলিভারি এলাকা বেছে নিন'
                      : 'Select Your City & Delivery Area'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {lang === 'bn'
                      ? 'আপনার এলাকার রেস্তোরাঁ ও ডেলিভারি চার্জ দেখতে লোকেশন সিলেক্ট করুন'
                      : 'Choose your location to see local restaurants & delivery fees'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLocationModal(false)}
                className="p-2 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-5">
              {/* Merged Auto GPS Location Card inside Header Location Modal */}
              <div className="bg-gradient-to-r from-orange-50 via-white to-amber-50 p-3.5 sm:p-4 rounded-2xl border border-orange-200/90 shadow-2xs flex flex-col gap-3">
                <div className="flex items-center gap-3 w-full">
                  <div className="w-9 h-9 rounded-xl bg-orange-100 text-[#FF6B1A] flex items-center justify-center shrink-0">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-extrabold text-slate-900">
                        {lang === 'bn'
                          ? `বর্তমান লোকেশন: ${selectedCity.name_bn}`
                          : `Location: ${selectedCity.name}`}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        {lang === 'bn' ? 'সরাসরি ডেলিভারি' : 'Live Delivery'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                      {gpsMessage ||
                        (lang === 'bn'
                          ? 'ফোনের লোকেশন অন করে জিপিএস দিয়ে নিকটস্থ রেস্তোরাঁ ও মেন্যু খুঁজুন'
                          : 'Turn on device location to detect closest restaurants')}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAutoDetectGPS}
                  disabled={isLocating}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all shadow-xs cursor-pointer disabled:opacity-50"
                >
                  <Navigation className={`w-3.5 h-3.5 ${isLocating ? 'animate-spin' : ''}`} />
                  <span>
                    {isLocating
                      ? lang === 'bn'
                        ? 'শনাক্ত হচ্ছে...'
                        : 'Locating...'
                      : lang === 'bn'
                      ? 'স্বয়ংক্রিয় লোকেশন সনাক্ত করুন'
                      : 'Auto Detect Location'}
                  </span>
                </button>
              </div>

              {/* Step 1: Select City / Upazila */}
              <div>
                <label className="block text-xs font-extrabold text-slate-700 uppercase tracking-wider mb-2.5">
                  {lang === 'bn' ? '১. অথবা শহর / উপজেলা নির্বাচন করুন:' : '1. Or Select City / Upazila:'}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {activeCities.map((city) => {
                    const isSelected = selectedCity.id === city.id;
                    return (
                      <button
                        key={city.id}
                        type="button"
                        onClick={() => setSelectedCity(city)}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-1.5 ${
                          isSelected
                            ? 'border-[#FF6B1A] bg-orange-50/90 text-[#202124] ring-1 ring-[#FF6B1A]'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="block text-xs font-extrabold truncate">
                            {lang === 'bn' ? city.name_bn : city.name}
                          </span>
                          {(city.district_bn || city.district) && (
                            <span className="block text-[10px] text-slate-500 truncate">
                              {lang === 'bn' ? city.district_bn : city.district}
                            </span>
                          )}
                        </div>
                        {isSelected && (
                          <CheckCircle2 className="w-4 h-4 text-[#FF6B1A] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Select Delivery Area inside the selected City */}
              <div>
                <label className="block text-xs font-extrabold text-slate-700 uppercase tracking-wider mb-2.5">
                  {lang === 'bn'
                    ? `২. ${selectedCity.name_bn}-এর ডেলিভারি এলাকা:`
                    : `2. Delivery Area in ${selectedCity.name}:`}
                </label>
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {availableAreas.map((area) => {
                    const isSelected = selectedArea.id === area.id;
                    return (
                      <button
                        key={area.id}
                        type="button"
                        onClick={() => {
                          setSelectedArea(area);
                          setShowLocationModal(false);
                        }}
                        className={`w-full p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                          isSelected
                            ? 'border-[#FF6B1A] bg-orange-50/70 text-[#202124]'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <MapPin
                            className={`w-4 h-4 shrink-0 ${
                              isSelected ? 'text-[#FF6B1A]' : 'text-slate-400'
                            }`}
                          />
                          <div className="min-w-0">
                            <span className="block text-xs sm:text-sm font-bold truncate">
                              {lang === 'bn' ? area.name_bn : area.name}
                            </span>
                            <span className="block text-[11px] text-slate-500">
                              ⏱️ {lang === 'bn' ? area.estimatedTimeBn : area.estimatedTime}
                            </span>
                          </div>
                        </div>
                        {isSelected && (
                          <span className="px-2 py-0.5 rounded-full bg-[#FF6B1A] text-white text-[10px] font-bold shrink-0">
                            {lang === 'bn' ? 'নির্বাচিত' : 'Selected'}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50">
              <button
                type="button"
                onClick={() => setShowLocationModal(false)}
                className="w-full py-2.5 px-4 rounded-xl bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {lang === 'bn'
                    ? `${selectedCity.name_bn} — ${selectedArea.name_bn} কনফার্ম করুন`
                    : `Confirm ${selectedCity.name} — ${selectedArea.name}`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
