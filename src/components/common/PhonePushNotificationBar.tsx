import { Bell, BellRing, Download, X } from 'lucide-react';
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
            const riderId = riderRaw.trim().startsWith('{')
              ? JSON.parse(riderRaw)?.id
              : riderRaw.trim();
            if (riderId) {
              Store.updateRiderLocation(String(riderId), lat, lng, true);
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
            const parsedId = riderRaw.trim().startsWith('{')
              ? JSON.parse(riderRaw)?.id
              : riderRaw.trim();
            if (parsedId) loggedRiderId = String(parsedId);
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

      // Read guest session order IDs from sessionStorage
      let guestOrderKeys = new Set<string>();
      if (typeof window !== 'undefined') {
        try {
          const rawSession = sessionStorage.getItem('pengufood_guest_session_orders_v1');
          if (rawSession) {
            const parsed = JSON.parse(rawSession);
            if (Array.isArray(parsed)) {
              guestOrderKeys = new Set(parsed.map(String));
            }
          }
        } catch {
          // ignore
        }
      }

      const cleanCustomerPhone = (loggedCustomerPhone || '').replace(/\D/g, '');

      if (triggerNotifications && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        // 1. Check Order Events
        for (const order of orders) {
          const prev = prevOrdersMapRef.current.get(order.id);
          const distText = order.distance_km ? ` • দূরত্ব: ${order.distance_km.toFixed(1)} কি.মি.` : '';
          const cleanOrderPhone = (order.customer_phone || '').replace(/\D/g, '');
          const isCustomerOrder =
            cleanCustomerPhone && cleanCustomerPhone.length >= 10
              ? cleanOrderPhone === cleanCustomerPhone
              : guestOrderKeys.has(order.id) || guestOrderKeys.has(order.order_code);

          if (!prev) {
            // Brand new order arrived
            const orderAgeMs = Date.now() - new Date(order.created_at).getTime();

            if (role === 'admin') {
              if (orderAgeMs < 180000) {
                showBrowserNotification(`🚨 নতুন অর্ডার এসেছে! (#${order.order_code})`, {
                  body: `${order.customer_name} • মোট ৳${order.total_amount}${distText}`,
                  tag: `admin-new-order-${order.id}`,
                  url: '/admin/orders',
                });
              }
            } else if (role === 'partner') {
              const belongsToPartner =
                !loggedRestaurantId ||
                order.items?.some((it) => it.restaurant_id === loggedRestaurantId);
              if (belongsToPartner && orderAgeMs < 180000) {
                showBrowserNotification(`🍽️ নতুন অর্ডার এসেছে! (#${order.order_code})`, {
                  body: `কাস্টমার: ${order.customer_name} • মোট ৳${order.total_amount}`,
                  tag: `partner-new-order-${order.id}`,
                  url: '/dashboard',
                });
              }
            } else if (role === 'rider') {
              if (loggedRiderId && order.assigned_rider_id === loggedRiderId && orderAgeMs < 180000) {
                showBrowserNotification(`🛵 আপনাকে নতুন ডেলিভারি দেওয়া হয়েছে! (#${order.order_code})`, {
                  body: `${order.delivery_address} • বিল ৳${order.total_amount}${distText}`,
                  tag: `rider-assigned-${order.id}`,
                  url: '/',
                });
              } else if (
                loggedRiderId &&
                !order.assigned_rider_id &&
                !Store.isOrderBlockedForRiderAccept(order) &&
                orderAgeMs < 180000
              ) {
                showBrowserNotification(`📦 নতুন ডেলিভারি অর্ডার উপলব্ধ! (#${order.order_code})`, {
                  body: `${order.delivery_area || order.delivery_address} • ৳${order.total_amount}${distText}`,
                  tag: `rider-pool-${order.id}`,
                  url: '/',
                });
              }
            } else if (role === 'customer') {
              // Only alert if this order belongs to the customer AND was placed within last 3 minutes
              if (isCustomerOrder && orderAgeMs < 180000) {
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
        let firstVisitBaseline = 0;
        if (typeof window !== 'undefined') {
          try {
            const rawFirstVisit = localStorage.getItem('pengufood_first_visit_time_v1');
            if (rawFirstVisit) {
              const parsed = parseInt(rawFirstVisit, 10);
              if (!isNaN(parsed) && parsed > 0) firstVisitBaseline = parsed;
            } else {
              firstVisitBaseline = Date.now();
              localStorage.setItem('pengufood_first_visit_time_v1', String(firstVisitBaseline));
            }
          } catch {
            // ignore
          }
        }

        for (const notif of customNotifs) {
          if (!prevCustomNotifIdsRef.current.has(notif.id)) {
            const notifTime = new Date(notif.created_at).getTime();
            const notifAgeMs = Date.now() - notifTime;
            // Only push notify if broadcast was created after user's first visit AND within last 5 minutes
            if (
              !isNaN(notifTime) &&
              notifTime >= firstVisitBaseline &&
              notifAgeMs >= 0 &&
              notifAgeMs < 300000
            ) {
              const targetClean = (notif.target_phone || '').replace(/\D/g, '');
              const matchesTarget =
                !targetClean ||
                (cleanCustomerPhone && cleanCustomerPhone.length >= 10 && cleanCustomerPhone === targetClean);

              if (matchesTarget && role === 'customer') {
                showBrowserNotification(notif.title_bn || notif.title || '🔔 PenguFood আপডেট', {
                  body: notif.message_bn || notif.message,
                  tag: `custom-notif-${notif.id}`,
                  url: notif.target_route || '/',
                });
              }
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
    let firstHubHydrated = false;

    const unsub = subscribeToStore((event) => {
      if (
        event?.type === 'BACKEND_HUB_SYNCED' &&
        !firstHubHydrated &&
        prevOrdersMapRef.current.size === 0 &&
        prevCustomNotifIdsRef.current.size === 0
      ) {
        firstHubHydrated = true;
        syncSnapshots(false);
        return;
      }
      if (event?.type === 'BACKEND_HUB_SYNCED') {
        firstHubHydrated = true;
      }
      syncSnapshots(initializedRef.current);
    });

    return () => unsub();
  }, [role]);

  const handleEnableNotifications = async () => {
    await requestBrowserNotificationPermission(role);
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermission(Notification.permission);
    }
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

  // If permission already granted or user dismissed, stay hidden while listening silently in background
  if (permission === 'granted' || dismissed) {
    return null;
  }

  return (
    <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 text-white px-3.5 py-2 shadow-sm border-b border-emerald-500/20 relative z-50">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="w-6 h-6 rounded-full bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
            <BellRing className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-semibold text-white leading-tight truncate">
              {permission === 'denied'
                ? 'ব্রাউজার সেটিংস থেকে Notification "Allow" করুন'
                : 'লাইভ অর্ডার ও ডেলিভারি আপডেট পেতে চান?'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {permission !== 'denied' && (
            <button
              type="button"
              onClick={handleEnableNotifications}
              className="inline-flex items-center gap-1 px-4 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-sm transition-all cursor-pointer active:scale-95"
            >
              <Bell className="w-3 h-3 fill-slate-950" />
              <span>Allow</span>
            </button>
          )}

          {deferredPrompt && !isStandalone && (
            <button
              type="button"
              onClick={handleInstallApp}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white font-medium text-xs border border-white/15 transition-all cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ইনস্টল</span>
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

