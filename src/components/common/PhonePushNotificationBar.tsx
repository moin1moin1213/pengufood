import { Bell, BellRing, CheckCircle2, Download, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { Store, subscribeToStore } from '../../services/store';
import {
  getOrderStatusNotificationContent,
  registerPushServiceWorker,
  requestBrowserNotificationPermission,
  showBrowserNotification,
  subscribeToPushNotifications,
} from '../../utils/notifications';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PhonePushNotificationBarProps {
  role: 'customer' | 'admin' | 'rider' | 'partner';
}

export const PhonePushNotificationBar: React.FC<PhonePushNotificationBarProps> = ({ role }) => {
  const [permission, setPermission] = useState<NotificationPermission>(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      return Notification.permission;
    }
    return 'default';
  });

  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return sessionStorage.getItem(`pengufood_push_bar_dismissed_${role}`) === '1';
    }
    return false;
  });

  const [justEnabled, setJustEnabled] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);

  // Track previous orders & custom notifications to detect real-time changes
  const prevOrdersMapRef = useRef<
    Map<string, { status: string; assignedRiderId?: string }>
  >(new Map());
  const prevCustomNotifIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  useEffect(() => {
    registerPushServiceWorker().then(() => {
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        subscribeToPushNotifications(role);
      }
    });

    if (typeof window !== 'undefined') {
      const standalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as any).standalone === true;
      setIsStandalone(standalone);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, [role]);

  // Universal Auto-GPS Tracking & Real-time Cross-Portal Auto-Sync
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const applyLiveGpsCoordinates = (lat: number, lng: number) => {
      if (Number.isNaN(lat) || Number.isNaN(lng)) return;

      // Save latest device GPS globally for instant checkout / map access
      try {
        localStorage.setItem(
          'pengufood_live_customer_gps',
          JSON.stringify({
            latitude: Number(lat.toFixed(6)),
            longitude: Number(lng.toFixed(6)),
            updated_at: new Date().toISOString(),
          })
        );
      } catch {
        // ignore
      }

      if (role === 'rider') {
        try {
          const riderRaw = localStorage.getItem('pengufood_rider_session');
          if (riderRaw) {
            const parsed = JSON.parse(riderRaw);
            if (parsed?.id) {
              Store.updateRiderLocation(String(parsed.id), lat, lng, true);
            }
          }
        } catch {
          // ignore
        }
      } else if (role === 'customer') {
        try {
          let customerPhone = '';
          const authRaw = localStorage.getItem('pengufood_auth_user');
          if (authRaw) {
            const parsed = JSON.parse(authRaw);
            if (parsed?.phone) customerPhone = String(parsed.phone).trim();
          }

          const activeOrders = Store.getOrders().filter(
            (o) =>
              o.status !== 'delivered' &&
              o.status !== 'cancelled' &&
              (!customerPhone ||
                o.customer_phone?.includes(customerPhone) ||
                customerPhone.includes(o.customer_phone || ''))
          );

          // Update customer's live GPS & KM distance on their most recent active order(s)
          for (const activeOrder of activeOrders.slice(0, 2)) {
            Store.updateOrderCustomerLocation(activeOrder.id, lat, lng);
          }
        } catch {
          // ignore
        }
      } else if (role === 'partner') {
        try {
          const restRaw = localStorage.getItem('pengufood_restaurant_session_v1');
          if (restRaw) {
            const parsed = JSON.parse(restRaw);
            const restId = parsed?.restaurantId || parsed?.id;
            if (restId) {
              const currentRest = Store.getRestaurantById(String(restId));
              // Auto-sync restaurant GPS if unset or still on default fallback coordinates
              if (
                currentRest &&
                (!currentRest.latitude ||
                  !currentRest.longitude ||
                  (Math.abs(currentRest.latitude - 22.2876) < 0.0001 &&
                    Math.abs(currentRest.longitude - 89.961) < 0.0001))
              ) {
                Store.updateRestaurantLocation(String(restId), lat, lng);
              }
            }
          }
        } catch {
          // ignore
        }
      }
    };

    let watchId: number | null = null;
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => applyLiveGpsCoordinates(pos.coords.latitude, pos.coords.longitude),
        () => {},
        { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
      );

      watchId = navigator.geolocation.watchPosition(
        (pos) => applyLiveGpsCoordinates(pos.coords.latitude, pos.coords.longitude),
        () => {},
        { enableHighAccuracy: true, maximumAge: 8000, timeout: 20000 }
      );
    }

    const syncInterval = window.setInterval(() => {
      Store.syncNow();
      if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          (pos) => applyLiveGpsCoordinates(pos.coords.latitude, pos.coords.longitude),
          () => {},
          { enableHighAccuracy: true, maximumAge: 8000, timeout: 10000 }
        );
      }
    }, 8000);

    return () => {
      if (watchId !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchId);
      }
      window.clearInterval(syncInterval);
    };
  }, [role]);

  // Listen to Store changes and trigger real phone notifications
  useEffect(() => {
    const syncSnapshots = (triggerNotifications: boolean) => {
      const orders = Store.getOrders();
      const customNotifs = Store.getCustomNotifications();

      // Determine active user/rider/partner identity
      let loggedCustomerPhone = '';
      let loggedRiderId = '';
      let loggedRestaurantId = '';

      if (typeof window !== 'undefined') {
        try {
          const authRaw = localStorage.getItem('pengufood_auth_user');
          if (authRaw) {
            const parsed = JSON.parse(authRaw);
            if (parsed?.phone) loggedCustomerPhone = String(parsed.phone).trim();
          }
        } catch {
          // ignore
        }

        try {
          const riderRaw = localStorage.getItem('pengufood_rider_session');
          if (riderRaw) {
            const parsed = JSON.parse(riderRaw);
            if (parsed?.id) loggedRiderId = String(parsed.id);
          }
        } catch {
          // ignore
        }

        try {
          const restRaw = localStorage.getItem('pengufood_restaurant_session_v1');
          if (restRaw) {
            const parsed = JSON.parse(restRaw);
            if (parsed?.restaurantId) loggedRestaurantId = String(parsed.restaurantId);
            else if (parsed?.id) loggedRestaurantId = String(parsed.id);
          }
        } catch {
          // ignore
        }
      }

      if (triggerNotifications && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        // 1. Check Order Events
        for (const order of orders) {
          const prev = prevOrdersMapRef.current.get(order.id);
          const distText = order.distance_km ? ` • দূরত্ব: ${order.distance_km.toFixed(1)} কি.মি.` : '';

          if (!prev) {
            // Brand new order arrived
            if (role === 'admin') {
              showBrowserNotification(`🚨 নতুন অর্ডার এসেছে! (#${order.order_code})`, {
                body: `${order.customer_name} • মোট ৳${order.total_amount}${distText}`,
                tag: `admin-new-order-${order.id}`,
                url: '/admin/orders',
              });
            } else if (role === 'partner') {
              const belongsToPartner =
                !loggedRestaurantId ||
                order.items?.some((it) => it.restaurant_id === loggedRestaurantId);
              if (belongsToPartner) {
                showBrowserNotification(`🍽️ নতুন অর্ডার এসেছে! (#${order.order_code})`, {
                  body: `কাস্টমার: ${order.customer_name} • মোট ৳${order.total_amount}`,
                  tag: `partner-new-order-${order.id}`,
                  url: '/dashboard',
                });
              }
            } else if (role === 'rider') {
              if (loggedRiderId && order.assigned_rider_id === loggedRiderId) {
                showBrowserNotification(`🛵 আপনাকে নতুন ডেলিভারি দেওয়া হয়েছে! (#${order.order_code})`, {
                  body: `${order.delivery_address} • বিল ৳${order.total_amount}${distText}`,
                  tag: `rider-assigned-${order.id}`,
                  url: '/',
                });
              } else if (!order.assigned_rider_id) {
                showBrowserNotification(`📦 নতুন ডেলিভারি অর্ডার উপলব্ধ! (#${order.order_code})`, {
                  body: `${order.delivery_area || order.delivery_address} • ৳${order.total_amount}${distText}`,
                  tag: `rider-pool-${order.id}`,
                  url: '/',
                });
              }
            } else if (role === 'customer') {
              const isCustomerOrder =
                !loggedCustomerPhone ||
                order.customer_phone?.includes(loggedCustomerPhone) ||
                loggedCustomerPhone.includes(order.customer_phone || '');
              if (isCustomerOrder) {
                showBrowserNotification(`🎉 আপনার অর্ডার সফলভাবে প্লেস হয়েছে! (#${order.order_code})`, {
                  body: `মোট বিল: ৳${order.total_amount}। অর্ডার ট্র্যাক করতে ট্যাপ করুন।`,
                  tag: `customer-new-${order.id}`,
                  url: `/orders/${order.order_code}`,
                });
              }
            }
          } else {
            // Existing order updated
            if (prev.status !== order.status) {
              if (role === 'customer') {
                const isCustomerOrder =
                  !loggedCustomerPhone ||
                  order.customer_phone?.includes(loggedCustomerPhone) ||
                  loggedCustomerPhone.includes(order.customer_phone || '');
                if (isCustomerOrder) {
                  const content = getOrderStatusNotificationContent(order.status, order.order_code);
                  showBrowserNotification(content.title, {
                    body: content.body,
                    tag: `customer-status-${order.id}-${order.status}`,
                    url: `/orders/${order.order_code}`,
                  });
                }
              } else if (role === 'admin') {
                showBrowserNotification(`🔔 অর্ডার #${order.order_code} আপডেট (${order.status})`, {
                  body: `${order.customer_name} • রাইডার: ${order.assigned_rider_name || 'নির্ধারিত নয়'}`,
                  tag: `admin-status-${order.id}-${order.status}`,
                  url: '/admin/orders',
                });
              } else if (role === 'rider') {
                if (
                  (!loggedRiderId || order.assigned_rider_id === loggedRiderId) &&
                  order.status === 'ready'
                ) {
                  showBrowserNotification(`📦 খাবার পিকআপের জন্য প্রস্তুত! (#${order.order_code})`, {
                    body: `রেস্তোরাঁ থেকে খাবারটি পিকআপ করুন। ${order.delivery_address}${distText}`,
                    tag: `rider-ready-${order.id}`,
                    url: '/',
                  });
                }
              }
            }

            // Rider newly assigned to existing order
            if (
              role === 'rider' &&
              order.assigned_rider_id &&
              prev.assignedRiderId !== order.assigned_rider_id &&
              (!loggedRiderId || order.assigned_rider_id === loggedRiderId)
            ) {
              showBrowserNotification(`🛵 নতুন ডেলিভারি অ্যাসাইন হয়েছে! (#${order.order_code})`, {
                body: `ঠিকানা: ${order.delivery_address} • বিল: ৳${order.total_amount}${distText}`,
                tag: `rider-assign-update-${order.id}`,
                url: '/',
              });
            }
          }
        }

        // 2. Check Custom Broadcast Notifications (from Admin Promotions/Announcements)
        for (const notif of customNotifs) {
          if (!prevCustomNotifIdsRef.current.has(notif.id)) {
            const matchesTarget =
              !notif.target_phone ||
              !loggedCustomerPhone ||
              notif.target_phone.trim() === loggedCustomerPhone;
            if (matchesTarget) {
              showBrowserNotification(notif.title_bn || notif.title || '🔔 PenguFood আপডেট', {
                body: notif.message_bn || notif.message,
                tag: `custom-notif-${notif.id}`,
                url: notif.target_route || '/',
              });
            }
          }
        }
      }

      // Update snapshot refs
      const nextOrdersMap = new Map<string, { status: string; assignedRiderId?: string }>();
      for (const o of orders) {
        nextOrdersMap.set(o.id, {
          status: o.status,
          assignedRiderId: o.assigned_rider_id,
        });
      }
      prevOrdersMapRef.current = nextOrdersMap;

      const nextCustomIds = new Set<string>();
      for (const n of customNotifs) {
        nextCustomIds.add(n.id);
      }
      prevCustomNotifIdsRef.current = nextCustomIds;
    };

    // Initial baseline snapshot (do not fire historical notifications on page load)
    syncSnapshots(false);
    initializedRef.current = true;

    const unsub = subscribeToStore(() => {
      syncSnapshots(initializedRef.current);
    });

    return () => unsub();
  }, [role]);

  const handleEnableNotifications = async () => {
    const granted = await requestBrowserNotificationPermission(role);
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermission(Notification.permission);
    }
    if (granted) {
      setJustEnabled(true);
      setTimeout(() => {
        setJustEnabled(false);
      }, 6000);
    }
  };

  const handleSendTestNotification = async () => {
    const roleTitles: Record<typeof role, { title: string; body: string }> = {
      customer: {
        title: '🛵 PenguFood লাইভ অর্ডার আপডেট!',
        body: 'আপনার ফোনে পুশ নোটিফিকেশন সচল আছে। অর্ডারের প্রতিটি আপডেট এখানে দেখতে পাবেন!',
      },
      admin: {
        title: '🚨 অ্যাডমিন অর্ডার অ্যালার্ট সচল!',
        body: 'কাস্টমার নতুন অর্ডার করলেই দূরত্ব (KM) ও লোকেশনসহ আপনার ফোনে নোটিফিকেশন আসবে।',
      },
      rider: {
        title: '🛵 রাইডার ডেলিভারি অ্যালার্ট সচল!',
        body: 'নতুন অর্ডার বা ডেলিভারি অ্যাসাইন হলেই আপনার ফোনে ভাইব্রেশন ও নোটিফিকেশন আসবে।',
      },
      partner: {
        title: '🍽️ রেস্তোরাঁ অর্ডার অ্যালার্ট সচল!',
        body: 'নতুন অর্ডার আসামাত্রই আপনার ফোনে সাথে সাথে নোটিফিকেশন বেজে উঠবে।',
      },
    };
    const msg = roleTitles[role];
    await showBrowserNotification(msg.title, {
      body: msg.body,
      tag: `pengufood-test-${Date.now()}`,
    });
  };

  const handleInstallApp = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  };

  const handleDismiss = () => {
    setDismissed(true);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(`pengufood_push_bar_dismissed_${role}`, '1');
    }
  };

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return null;
  }

  // Show confirmation bar briefly right after user enables notifications
  if (permission === 'granted' && justEnabled) {
    return (
      <div className="bg-emerald-600 text-white px-4 py-2.5 shadow-md relative z-50">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>ফোনে পুশ নোটিফিকেশন সফলভাবে চালু হয়েছে!</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSendTestNotification}
              className="px-3 py-1 rounded-full bg-white text-emerald-700 font-bold text-xs hover:bg-emerald-50 transition-colors cursor-pointer"
            >
              🔔 টেস্ট নোটিফিকেশন দেখুন
            </button>
            <button
              type="button"
              onClick={() => setJustEnabled(false)}
              className="p-1 text-white/80 hover:text-white cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // If permission already granted and no install prompt needed or dismissed, stay invisible while listening in background
  if (permission === 'granted' || dismissed) {
    return null;
  }

  return (
    <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 text-white px-3.5 py-2.5 shadow-md border-b border-emerald-500/20 relative z-50">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-full bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
            <BellRing className="w-4 h-4 text-emerald-400 animate-bounce" />
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold text-white leading-tight">
              ফোনে লাইভ অর্ডার নোটিফিকেশন চালু করুন
            </p>
            <p className="text-[11px] text-slate-300 truncate">
              {permission === 'denied'
                ? 'ব্রাউজার সেটিংস থেকে সাইট পারমিশনে Notification "Allow" করুন'
                : 'অর্ডার ও ডেলিভারির প্রতিটি আপডেট ফোনের নোটিফিকেশন বারে পেতে চালু করুন'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {permission !== 'denied' && (
            <button
              type="button"
              onClick={handleEnableNotifications}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs shadow-sm transition-all cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5 fill-slate-950" />
              <span>নোটিফিকেশন চালু করুন</span>
            </button>
          )}

          {deferredPrompt && !isStandalone && (
            <button
              type="button"
              onClick={handleInstallApp}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white font-semibold text-xs border border-white/15 transition-all cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">অ্যাপ ইনস্টল</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDismiss}
            className="p-1 text-slate-400 hover:text-white rounded-full transition-colors cursor-pointer"
            aria-label="Dismiss notification prompt"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
