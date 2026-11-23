import {
  ArrowRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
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
  Search,
  ShoppingBag,
  Sparkles,
  Star,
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
  const {
    favoriteFoods,
    favoriteRestaurants,
    favoriteCount,
    removeFavorite,
    removeRestaurantFavorite,
    clearFavorites,
  } = useFavorites();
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
  const [activeFavTab, setActiveFavTab] = useState<'foods' | 'restaurants'>('foods');
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [gpsMessage, setGpsMessage] = useState('');
  const [tick, setTick] = useState(0);
  const [isScrolled, setIsScrolled] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);

  const isHomeRoute = currentRoute === '/' || currentRoute.startsWith('/?');
  const useHeroHeader = isHomeRoute;

  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 12);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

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
    if (currentUser?.phone || currentUser?.id) {
      Store.touchCustomerActivity(currentUser.phone || currentUser.id);
    }
    const unsub = subscribeToStore(() => {
      setTick((prev) => prev + 1);
    });
    return () => unsub();
  }, [currentUser?.id, currentUser?.phone]);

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
    const firstVisitTime = getOrInitFirstVisitTime();
    const rawUserCreated = currentUser?.created_at
      ? new Date(currentUser.created_at).getTime()
      : 0;
    const userCreatedTime = !isNaN(rawUserCreated) && rawUserCreated > 0 ? rawUserCreated : 0;
    const baselineTime = Math.max(firstVisitTime, userCreatedTime);

    customNotifs.forEach((cn) => {
      if (deletedIds.includes(cn.id)) return;

      const createdTime = new Date(cn.created_at).getTime();
      if (isNaN(createdTime)) return;

      const matchesViewer = Store.isCustomNotificationForViewer(cn, currentUser, myOrders);
      if (!matchesViewer) return;

      const timeStr = new Date(createdTime).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      const isGuestSpecial = cn.target_audience === 'guest_only';
      const isActiveSpecial = cn.target_audience === 'active_users';
      const isPersonalTargeted =
        cn.target_audience === 'selected_customers' ||
        Boolean(cn.target_phone) ||
        Boolean(cn.target_phones && cn.target_phones.length > 0);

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
        descBn:
          (isGuestSpecial
            ? '🎁 অ্যাপ ইউজার স্পেশাল: '
            : isActiveSpecial
            ? '🟢 অ্যাক্টিভ ইউজার অফার: '
            : isPersonalTargeted
            ? '✨ আপনার জন্য বিশেষ বার্তা: '
            : '') + (cn.message_bn || cn.message),
        descEn: cn.message || cn.message_bn,
        timeLabel: timeStr,
        timestamp: createdTime,
        targetRoute: cn.target_route || (isGuestSpecial ? '/auth' : '/'),
        badgeColor:
          cn.type === 'alert'
            ? 'bg-amber-100 text-amber-700'
            : cn.type === 'order_update'
            ? 'bg-blue-100 text-blue-700'
            : isGuestSpecial
            ? 'bg-purple-100 text-purple-700'
            : isActiveSpecial
            ? 'bg-emerald-100 text-emerald-700'
            : 'bg-orange-100 text-[#FF6B1A]',
      });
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

  if (!isHomeRoute) {
    return null;
  }

  return (
    <>
      <header
        className={`sticky top-0 z-40 transition-shadow duration-200 bg-gradient-to-r from-[#FF5500] via-[#FF620D] to-[#FF6B1A] text-white ${
          isScrolled ? 'shadow-[0_4px_18px_-4px_rgba(217,65,0,0.28)]' : ''
        }`}
      >
        {useHeroHeader && (
          <div
            aria-hidden="true"
            className="absolute inset-0 overflow-hidden pointer-events-none opacity-[0.12]"
          >
            <svg
              className="w-full h-full"
              viewBox="0 0 600 80"
              preserveAspectRatio="xMidYMid slice"
              fill="none"
            >
              <circle cx="95" cy="24" r="18" stroke="white" strokeWidth="1.5" strokeDasharray="3 3" />
              <path d="M84 26c6-7 16-7 22 0M86 22h18" stroke="white" strokeWidth="1.4" strokeLinecap="round" />
              <path d="M250 18l16 32h-32l16-32z" stroke="white" strokeWidth="1.4" strokeLinejoin="round" />
              <circle cx="250" cy="36" r="2.2" fill="white" />
              <circle cx="430" cy="34" r="16" stroke="white" strokeWidth="1.4" />
              <path d="M420 34h20M424 27c4-3 8-3 12 0" stroke="white" strokeWidth="1.3" strokeLinecap="round" />
              <path d="M530 16c9 0 15 6 15 14s-6 14-15 14" stroke="white" strokeWidth="1.4" strokeDasharray="3 2" />
            </svg>
          </div>
        )}
        <div className="relative z-10 max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 h-14 sm:h-15 flex items-center justify-between gap-2 sm:gap-4 md:gap-8">
          {/* Zone 1: Clean Top-Left Location Picker (Deliver to + Location Name) */}
          <div className="flex items-center min-w-0 flex-1 sm:flex-initial">
            <button
              type="button"
              onClick={() => {
                setShowLocationModal(true);
                setShowFavoritesModal(false);
                setShowNotifications(false);
              }}
              className="flex items-center gap-2 py-1 text-left transition-opacity hover:opacity-85 cursor-pointer min-w-0 max-w-[240px] sm:max-w-[300px]"
              title={lang === 'bn' ? 'ডেলিভারি লোকেশন পরিবর্তন করুন' : 'Change delivery location'}
            >
              <MapPin
                className={`w-4.5 h-4.5 sm:w-5 sm:h-5 shrink-0 ${
                  useHeroHeader ? 'text-white' : 'text-[#FF6B1A]'
                }`}
              />
              <div className="truncate leading-tight min-w-0">
                <span
                  className={`block text-[10px] sm:text-[11px] font-medium truncate ${
                    useHeroHeader ? 'text-white/80' : 'text-slate-400'
                  }`}
                >
                  {lang === 'bn' ? 'ডেলিভারি লোকেশন' : 'Deliver to'}
                </span>
                <span
                  className={`flex items-center gap-1 text-xs sm:text-sm font-extrabold truncate ${
                    useHeroHeader ? 'text-white' : 'text-[#202124]'
                  }`}
                >
                  <span className="truncate">
                    {lang === 'bn' ? selectedArea.name_bn : selectedArea.name}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-85" />
                </span>
              </div>
            </button>
          </div>

          {/* Zone 2: Clean Desktop Nav Links */}
          <nav
            className={`hidden md:flex items-center gap-6 text-sm font-medium ${
              useHeroHeader ? 'text-white/90' : 'text-slate-700'
            }`}
          >
            <button
              onClick={() => navigate('/')}
              className={`transition-colors whitespace-nowrap cursor-pointer ${
                useHeroHeader
                  ? currentRoute === '/'
                    ? 'text-white font-bold underline underline-offset-4'
                    : 'hover:text-white'
                  : currentRoute === '/'
                  ? 'text-[#FF6B1A] font-semibold'
                  : 'hover:text-[#FF6B1A]'
              }`}
            >
              {t('nav.home')}
            </button>
            <button
              onClick={() => navigate('/menu')}
              className={`transition-colors whitespace-nowrap cursor-pointer ${
                useHeroHeader
                  ? 'hover:text-white'
                  : currentRoute === '/menu'
                  ? 'text-[#FF6B1A] font-semibold'
                  : 'hover:text-[#FF6B1A]'
              }`}
            >
              {t('nav.menu')}
            </button>
            <button
              onClick={() => navigate('/orders')}
              className={`transition-colors whitespace-nowrap cursor-pointer ${
                useHeroHeader
                  ? 'hover:text-white'
                  : currentRoute.startsWith('/orders')
                  ? 'text-[#FF6B1A] font-semibold'
                  : 'hover:text-[#FF6B1A]'
              }`}
            >
              {t('nav.orders')}
            </button>
            <button
              onClick={() => navigate('/cart')}
              className={`transition-colors whitespace-nowrap cursor-pointer ${
                useHeroHeader
                  ? 'hover:text-white'
                  : currentRoute === '/cart'
                  ? 'text-[#FF6B1A] font-semibold'
                  : 'hover:text-[#FF6B1A]'
              }`}
            >
              {t('nav.cart')}
            </button>
            <button
              onClick={() => navigate('/profile')}
              className={`transition-colors whitespace-nowrap cursor-pointer ${
                useHeroHeader
                  ? 'hover:text-white'
                  : currentRoute === '/profile'
                  ? 'text-[#FF6B1A] font-semibold'
                  : 'hover:text-[#FF6B1A]'
              }`}
            >
              {t('nav.profile')}
            </button>
          </nav>

          {/* Zone 3: Header Actions -> Search, Favorites (❤️), and In-App Notifications (🔔) */}
          <div className="flex items-center gap-2 shrink-0">
            {/* WhatsApp Link on Desktop */}
            <a
              href="https://wa.me/8801813097020"
              target="_blank"
              rel="noopener noreferrer"
              className={`hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                useHeroHeader
                  ? 'bg-white/20 hover:bg-white/30 text-white backdrop-blur-xs'
                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
              }`}
              title="WhatsApp: 01813097020"
            >
              <MessageCircle
                className={`w-3.5 h-3.5 ${useHeroHeader ? 'text-white' : 'text-emerald-600'}`}
              />
              <span className="font-mono text-[11px]">01813097020</span>
            </a>

            {/* Search Button (Shown on inner pages, desktop, or once scrolled past top search bar) */}
            <button
              type="button"
              onClick={() => {
                setShowFavoritesModal(false);
                setShowNotifications(false);
                setShowLocationModal(false);
                navigate('/search');
              }}
              className={`w-9.5 h-9.5 sm:w-10 sm:h-10 rounded-full transition-all items-center justify-center cursor-pointer active:scale-95 ${
                isHomeRoute && !isScrolled ? 'hidden md:flex' : 'flex'
              } ${
                useHeroHeader
                  ? 'bg-white/20 hover:bg-white/30 text-white backdrop-blur-xs'
                  : currentRoute.startsWith('/search')
                  ? 'bg-orange-100 text-[#FF6B1A]'
                  : 'bg-white text-slate-700 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)] hover:text-[#FF6B1A]'
              }`}
              title={lang === 'bn' ? 'খাবার বা রেস্তোরাঁ খুঁজুন' : 'Search foods & restaurants'}
              aria-label="Search"
            >
              <Search className="w-4 h-4" />
            </button>

            {/* Favorites Button */}
            <button
              type="button"
              onClick={() => {
                setShowFavoritesModal(true);
                setShowNotifications(false);
              }}
              className={`relative w-9.5 h-9.5 sm:w-10 sm:h-10 rounded-full transition-all flex items-center justify-center cursor-pointer active:scale-95 ${
                useHeroHeader
                  ? 'bg-white/20 hover:bg-white/30 text-white backdrop-blur-xs'
                  : favoriteCount > 0
                  ? 'bg-rose-50 text-rose-600 shadow-[0_2px_10px_-3px_rgba(244,63,94,0.2)] hover:bg-rose-100'
                  : 'bg-white text-slate-700 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)] hover:text-rose-500'
              }`}
              title={lang === 'bn' ? 'পছন্দের খাবার (Favorites)' : 'Saved Favorites'}
              aria-label="Favorites"
            >
              <Heart
                className={`w-4 h-4 ${
                  useHeroHeader
                    ? favoriteCount > 0
                      ? 'fill-white text-white'
                      : 'text-white'
                    : favoriteCount > 0
                    ? 'fill-rose-500 text-rose-500'
                    : 'text-slate-700'
                }`}
              />
              {favoriteCount > 0 && (
                <span
                  className={`absolute -top-0.5 -right-0.5 min-w-4.5 h-4.5 px-1 rounded-full text-[10px] font-bold font-mono flex items-center justify-center shadow-xs ${
                    useHeroHeader ? 'bg-white text-[#D94100]' : 'bg-rose-500 text-white'
                  }`}
                >
                  {favoriteCount}
                </span>
              )}
            </button>

            {/* In-App Notifications Button */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setShowNotifications((prev) => !prev);
                  setShowFavoritesModal(false);
                }}
                className={`relative w-9.5 h-9.5 sm:w-10 sm:h-10 rounded-full transition-all flex items-center justify-center cursor-pointer active:scale-95 ${
                  useHeroHeader
                    ? 'bg-white/20 hover:bg-white/30 text-white backdrop-blur-xs'
                    : showNotifications || unreadCount > 0
                    ? 'bg-orange-50 text-[#FF6B1A] shadow-[0_2px_10px_-3px_rgba(255,107,26,0.22)] hover:bg-orange-100'
                    : 'bg-white text-slate-700 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.08)] hover:text-[#FF6B1A]'
                }`}
                title={lang === 'bn' ? 'নোটিফিকেশন (Notifications)' : 'Notifications'}
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span
                    className={`absolute -top-0.5 -right-0.5 min-w-4.5 h-4.5 px-1 rounded-full text-[10px] font-bold font-mono flex items-center justify-center shadow-xs animate-pulse ${
                      useHeroHeader ? 'bg-white text-[#D94100]' : 'bg-[#FF6B1A] text-white'
                    }`}
                  >
                    {unreadCount}
                  </span>
                )}
              </button>

              {/* In-App Notifications Dropdown Panel */}
              {showNotifications && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-3xl shadow-[0_20px_50px_-12px_rgba(15,23,42,0.24)] border border-slate-100 z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-4 py-3.5 bg-[#FAFAFC] border-b border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Bell className="w-4 h-4 text-[#FF6B1A] shrink-0" />
                      <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                        {lang === 'bn' ? 'নোটিফিকেশন ও অফার' : 'Notifications & Offers'}
                      </h3>
                      {unreadCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FFF0E6] text-[#FF6B1A] text-[10px] font-bold shrink-0">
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
                    </div>
                  </div>

                  <div className="max-h-88 overflow-y-auto p-2.5 space-y-2 bg-[#FAFAFC]">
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
                            className={`p-3 rounded-2xl transition-all cursor-pointer flex items-start gap-3 group relative shadow-[0_4px_14px_-4px_rgba(15,23,42,0.06)] ${
                              isUnread ? 'bg-[#FFF9F5]' : 'bg-white hover:bg-slate-50'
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

                            <div className="flex-1 min-w-0 pr-1">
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

                            <button
                              type="button"
                              onClick={(e) => handleDeleteNotification(notif.id, e)}
                              className="p-1.5 rounded-full text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition-all shrink-0 cursor-pointer self-start"
                              title={lang === 'bn' ? 'মুছে ফেলুন' : 'Delete'}
                              aria-label="Delete notification"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })
                    ) : (
                      <div className="p-8 text-center text-slate-500 bg-white rounded-2xl">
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

                  {notifications.length > 0 && (
                    <div className="p-3 bg-white border-t border-slate-100">
                      <button
                        type="button"
                        onClick={handleClearAllNotifications}
                        className="w-full py-2.5 rounded-full bg-[#FFF0E6] hover:bg-orange-100 text-[#FF6B1A] text-xs font-extrabold transition-colors cursor-pointer"
                      >
                        {lang === 'bn' ? 'সব মুছুন' : 'Clear All'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Favorites Drawer / Modal (Screen #15) */}
      {showFavoritesModal && (
        <div
          onClick={() => setShowFavoritesModal(false)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#FAFAFC] w-full sm:max-w-lg rounded-t-[28px] sm:rounded-3xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl animate-in slide-in-from-bottom-4 duration-200"
          >
            <div className="px-5 py-4 bg-white border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center">
                  <Heart className="w-4.5 h-4.5 fill-rose-500" />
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
                className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            {/* Tabs for Foods & Restaurants */}
            <div className="px-5 pt-3 bg-white border-b border-slate-100 flex gap-4">
              <button
                type="button"
                onClick={() => setActiveFavTab('foods')}
                className={`pb-2.5 text-xs sm:text-sm font-extrabold border-b-2 transition-colors cursor-pointer ${
                  activeFavTab === 'foods'
                    ? 'border-[#FF6B1A] text-[#FF6B1A]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {lang === 'bn' ? 'পছন্দের খাবার' : 'Favorite Foods'} ({favoriteFoods.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveFavTab('restaurants')}
                className={`pb-2.5 text-xs sm:text-sm font-extrabold border-b-2 transition-colors cursor-pointer ${
                  activeFavTab === 'restaurants'
                    ? 'border-[#FF6B1A] text-[#FF6B1A]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {lang === 'bn' ? 'পছন্দের রেস্তোরাঁ' : 'Favorite Restaurants'} ({favoriteRestaurants.length})
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-3">
              {activeFavTab === 'foods' ? (
                favoriteFoods.length > 0 ? (
                  favoriteFoods.map((food) => {
                    const qty = getItemQuantity(food.id);
                    const rest = Store.getRestaurantById(food.restaurant_id);
                    const displayName = lang === 'bn' ? food.name_bn : food.name;
                    const restName = rest ? (lang === 'bn' ? rest.name_bn : rest.name) : '';

                    return (
                      <div
                        key={food.id}
                        className="p-3 rounded-2xl bg-white flex items-center justify-between gap-3 shadow-[0_6px_20px_-6px_rgba(15,23,42,0.07)]"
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
                            referrerPolicy="no-referrer"
                            className="w-15 h-15 rounded-xl object-cover bg-slate-100 shrink-0"
                          />
                          <div className="min-w-0">
                            <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                              {displayName}
                            </h4>
                            {restName && (
                              <p className="text-[11px] font-semibold text-slate-500 truncate flex items-center gap-1">
                                <StoreIcon className="w-3 h-3 text-[#FF6B1A] shrink-0" />
                                <span className="truncate">{restName}</span>
                              </p>
                            )}
                            <p className="text-xs font-extrabold text-[#FF6B1A] font-mono mt-0.5 tabular-nums">
                              {formatPrice(food.price)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {qty > 0 ? (
                            <div className="flex items-center gap-1.5 bg-[#FFF0E6] p-1 rounded-full">
                              <button
                                type="button"
                                onClick={() => updateQuantity(food.id, qty - 1)}
                                className="w-6 h-6 rounded-full bg-white text-slate-700 flex items-center justify-center cursor-pointer shadow-2xs"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="text-xs font-bold font-mono min-w-4 text-center">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => addToCart(food, 1)}
                                className="w-6 h-6 rounded-full bg-[#FF6B1A] text-white flex items-center justify-center cursor-pointer shadow-2xs"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => addToCart(food, 1)}
                              className="w-8 h-8 rounded-full bg-[#FFF0E6] hover:bg-[#FF6B1A] text-[#FF6B1A] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                              aria-label="Add to cart"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => removeFavorite(food.id)}
                            className="w-8 h-8 rounded-full hover:bg-rose-50 text-rose-500 flex items-center justify-center transition-colors cursor-pointer"
                            title="Remove from favorites"
                          >
                            <Heart className="w-4 h-4 fill-rose-500" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="py-12 text-center space-y-3 bg-white rounded-3xl">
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
                      className="px-5 py-2.5 rounded-full bg-[#FF6B1A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Utensils className="w-3.5 h-3.5" />
                      <span>{t('favorites.browse_menu')}</span>
                    </button>
                  </div>
                )
              ) : (
                favoriteRestaurants.length > 0 ? (
                  favoriteRestaurants.map((rest) => {
                    const restName = lang === 'bn' ? rest.name_bn : rest.name;
                    return (
                      <div
                        key={rest.id}
                        className="p-3 rounded-2xl bg-white flex items-center justify-between gap-3 shadow-[0_6px_20px_-6px_rgba(15,23,42,0.07)]"
                      >
                        <div
                          onClick={() => {
                            setShowFavoritesModal(false);
                            navigate(`/restaurant/${rest.id}`);
                          }}
                          className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                        >
                          <img
                            src={rest.image_url}
                            alt={restName}
                            referrerPolicy="no-referrer"
                            className="w-15 h-15 rounded-xl object-cover bg-slate-100 shrink-0"
                          />
                          <div className="min-w-0">
                            <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                              {restName}
                            </h4>
                            <p className="text-[11px] font-semibold text-slate-500 truncate flex items-center gap-1 mt-0.5">
                              <StoreIcon className="w-3 h-3 text-[#FF6B1A] shrink-0" />
                              <span className="truncate">{rest.category_name || rest.tags?.[0] || (lang === 'bn' ? 'রেস্তোরাঁ' : 'Restaurant')}</span>
                            </p>
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md mt-1">
                              <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                              <span>{rest.rating}</span>
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setShowFavoritesModal(false);
                              navigate(`/restaurant/${rest.id}`);
                            }}
                            className="px-3 py-1.5 rounded-full bg-[#FFF0E6] hover:bg-[#FF6B1A] text-[#FF6B1A] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                          >
                            {lang === 'bn' ? 'মেনু দেখুন' : 'View Menu'}
                          </button>

                          <button
                            type="button"
                            onClick={() => removeRestaurantFavorite(rest.id)}
                            className="w-8 h-8 rounded-full hover:bg-rose-50 text-rose-500 flex items-center justify-center transition-colors cursor-pointer"
                            title="Remove from favorites"
                          >
                            <Heart className="w-4 h-4 fill-rose-500" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="py-12 text-center space-y-3 bg-white rounded-3xl">
                    <div className="w-14 h-14 rounded-full bg-rose-50 text-rose-400 flex items-center justify-center mx-auto">
                      <Heart className="w-7 h-7" />
                    </div>
                    <h4 className="text-sm font-bold text-slate-800">
                      {lang === 'bn' ? 'কোনো পছন্দের রেস্তোরাঁ নেই' : 'No Favorite Restaurants'}
                    </h4>
                    <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                      {lang === 'bn' ? 'আপনার পছন্দের রেস্তোরাঁগুলোর হার্ট আইকনে ক্লিক করে সেভ করুন' : 'Tap the heart icon on any restaurant to save it here'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setShowFavoritesModal(false);
                        navigate('/');
                      }}
                      className="px-5 py-2.5 rounded-full bg-[#FF6B1A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <StoreIcon className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'রেস্তোরাঁগুলো দেখুন' : 'Explore Restaurants'}</span>
                    </button>
                  </div>
                )
              )}
            </div>

            {favoriteFoods.length > 0 && (
              <div className="p-4 bg-white border-t border-slate-100 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => clearFavorites()}
                  className="flex-1 py-3 px-4 rounded-full bg-[#FFF0E6] hover:bg-orange-100 text-[#FF6B1A] text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'সব মুছুন' : 'Clear All'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowFavoritesModal(false);
                    navigate('/cart');
                  }}
                  className="flex-[1.3] py-3 px-4 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shadow-[0_8px_20px_-6px_rgba(255,107,26,0.45)]"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'কার্টে যান' : 'Go to Cart'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Multi-City & Delivery Area Picker Modal (Screen #14) */}
      {showLocationModal && (
        <div
          onClick={() => setShowLocationModal(false)}
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#FAFAFC] w-full sm:max-w-lg rounded-t-[28px] sm:rounded-3xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl animate-in slide-in-from-bottom-4 duration-200"
          >
            <div className="px-5 py-4 bg-white border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#FFF0E6] text-[#FF6B1A] flex items-center justify-center shrink-0">
                  <MapPin className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {lang === 'bn' ? 'লোকেশন নির্বাচন করুন' : 'Select Location'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {lang === 'bn'
                      ? 'আপনার শহর ও ডেলিভারি এলাকা বেছে নিন'
                      : 'Choose city & delivery area'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLocationModal(false)}
                className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-5">
              {/* Auto GPS Location Quick Trigger */}
              <div className="bg-white p-3.5 sm:p-4 rounded-2xl shadow-[0_6px_20px_-6px_rgba(15,23,42,0.07)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-[#FFF0E6] text-[#FF6B1A] flex items-center justify-center shrink-0">
                    <Navigation className={`w-4 h-4 ${isLocating ? 'animate-spin' : ''}`} />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-xs font-extrabold text-slate-900 truncate">
                      {lang === 'bn'
                        ? `বর্তমান শহর: ${selectedCity.name_bn}`
                        : `Current: ${selectedCity.name}`}
                    </span>
                    <p className="text-[11px] text-slate-500 leading-snug truncate">
                      {gpsMessage ||
                        (lang === 'bn'
                          ? 'জিপিএস দিয়ে স্বয়ংক্রিয় লোকেশন খুঁজুন'
                          : 'Detect closest area via GPS')}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAutoDetectGPS}
                  disabled={isLocating}
                  className="px-3.5 py-2 rounded-full bg-[#FFF0E6] hover:bg-[#FF6B1A] text-[#FF6B1A] hover:text-white text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {isLocating
                    ? lang === 'bn'
                      ? 'খুঁজছে...'
                      : 'Locating'
                    : lang === 'bn'
                    ? 'অটো GPS'
                    : 'Auto GPS'}
                </button>
              </div>

              {/* Step 1: Select City / Upazila */}
              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-2.5">
                  {lang === 'bn' ? 'শহর / উপজেলা' : 'Select City / Upazila'}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {activeCities.map((city) => {
                    const isSelected = selectedCity.id === city.id;
                    return (
                      <button
                        key={city.id}
                        type="button"
                        onClick={() => setSelectedCity(city)}
                        className={`p-3 rounded-2xl text-left transition-all cursor-pointer flex items-center justify-between gap-1.5 ${
                          isSelected
                            ? 'bg-[#FFF0E6] text-[#FF6B1A] ring-1.5 ring-[#FF6B1A]'
                            : 'bg-white shadow-[0_4px_14px_-4px_rgba(15,23,42,0.06)] hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="block text-xs font-extrabold truncate">
                            {lang === 'bn' ? city.name_bn : city.name}
                          </span>
                          {(city.district_bn || city.district) && (
                            <span className="block text-[10px] opacity-75 truncate">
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

              {/* Step 2: Connected Vertical Timeline Radio Area Selector (Matching Screen #14) */}
              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-3">
                  {lang === 'bn'
                    ? `এলাকা নির্বাচন করুন (${selectedCity.name_bn})`
                    : `Select Area (${selectedCity.name})`}
                </label>
                <div className="bg-white rounded-3xl p-4 shadow-[0_6px_22px_-6px_rgba(15,23,42,0.06)] max-h-64 overflow-y-auto">
                  <div className="relative space-y-1">
                    {availableAreas.map((area, idx) => {
                      const isSelected = selectedArea.id === area.id;
                      const isLast = idx === availableAreas.length - 1;
                      return (
                        <button
                          key={area.id}
                          type="button"
                          onClick={() => setSelectedArea(area)}
                          className={`w-full relative py-2.5 px-2 rounded-2xl text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                            isSelected ? 'bg-[#FFF5EE]' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            {/* Timeline Node + Continuous Vertical Connector Line */}
                            <div className="relative w-7 h-7 flex items-center justify-center shrink-0">
                              {!isLast && (
                                <span
                                  aria-hidden="true"
                                  className="absolute left-1/2 -translate-x-1/2 top-7 w-[2px] h-7 bg-slate-200"
                                />
                              )}
                              {isSelected ? (
                                <span className="relative z-10 w-7 h-7 rounded-full bg-[#FF6B1A] text-white flex items-center justify-center shadow-[0_4px_10px_-2px_rgba(255,107,26,0.5)]">
                                  <MapPin className="w-3.5 h-3.5" />
                                </span>
                              ) : (
                                <span className="relative z-10 w-4.5 h-4.5 rounded-full bg-white border-2 border-slate-300" />
                              )}
                            </div>

                            <div className="min-w-0">
                              <span
                                className={`block text-xs sm:text-sm truncate ${
                                  isSelected
                                    ? 'font-extrabold text-[#202124]'
                                    : 'font-semibold text-slate-600'
                                }`}
                              >
                                {lang === 'bn' ? area.name_bn : area.name}
                              </span>
                              <span className="block text-[11px] text-slate-400">
                                {lang === 'bn' ? area.estimatedTimeBn : area.estimatedTime}
                              </span>
                            </div>
                          </div>

                          {isSelected && (
                            <span className="w-5 h-5 rounded-full bg-[#FF6B1A] text-white flex items-center justify-center shrink-0">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 bg-white border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowLocationModal(false)}
                className="w-full py-3.5 px-5 rounded-full bg-[#FF6B1A] hover:bg-[#E85B0D] text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-[0_8px_20px_-6px_rgba(255,107,26,0.45)]"
              >
                <span>{lang === 'bn' ? 'কনফার্ম করুন' : 'Confirm'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
