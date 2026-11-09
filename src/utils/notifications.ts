const BRAND_ICON = '/icon-192.png';
const BADGE_ICON = '/badge-96.png';
const PUSH_SUBSCRIPTION_STORAGE_KEY = 'pengufood_push_subscription_v1';

function toAbsoluteNotificationUrl(path: string): string {
  if (typeof window === 'undefined') return path;
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  try {
    return new URL(path, window.location.origin).href;
  } catch {
    return path;
  }
}

let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;
const recentNotificationTags = new Map<string, number>();

/**
 * Converts a URL-safe base64 VAPID public key to a Uint8Array for PushManager.subscribe().
 */
export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/**
 * Registers the Service Worker (/sw.js) so Android Chrome, Samsung Internet,
 * Edge, iOS 16.4+ PWA, and Desktop browsers can show native phone notifications.
 */
export function registerPushServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return Promise.resolve(null);
  }
  if (swRegistrationPromise) return swRegistrationPromise;

  swRegistrationPromise = navigator.serviceWorker
    .register('/sw.js', { scope: '/' })
    .then(async (reg) => {
      try {
        await navigator.serviceWorker.ready;
      } catch {
        // ignore
      }
      return reg;
    })
    .catch(() => null);

  return swRegistrationPromise;
}

/**
 * Subscribes the current browser/phone to Push Notifications via ServiceWorker & PushManager.
 * Stores the active subscription metadata in localStorage and returns the registration.
 */
export async function subscribeToPushNotifications(
  role: 'customer' | 'admin' | 'rider' | 'partner' = 'customer'
): Promise<{
  granted: boolean;
  registration: ServiceWorkerRegistration | null;
  subscription: PushSubscription | null;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { granted: false, registration: null, subscription: null };
  }

  const registration = await registerPushServiceWorker();

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    return { granted: false, registration, subscription: null };
  }

  let subscription: PushSubscription | null = null;

  if (registration && 'pushManager' in registration) {
    try {
      subscription = await registration.pushManager.getSubscription();
      const vapidPublicKey = (import.meta as any).env?.VITE_VAPID_PUBLIC_KEY;

      if (!subscription && vapidPublicKey && typeof vapidPublicKey === 'string') {
        const convertedVapidKey = urlBase64ToUint8Array(vapidPublicKey);
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: convertedVapidKey as unknown as BufferSource,
        });
      }
    } catch {
      // Fallback to ServiceWorkerRegistration.showNotification when VAPID server key is not required
    }
  }

  try {
    localStorage.setItem(
      PUSH_SUBSCRIPTION_STORAGE_KEY,
      JSON.stringify({
        enabled: true,
        role,
        endpoint: subscription?.endpoint || 'local-sw-push',
        subscribedAt: new Date().toISOString(),
      })
    );
  } catch {
    // ignore storage errors
  }

  return {
    granted: true,
    registration,
    subscription,
  };
}

/**
 * Checks whether the current device has granted and subscribed to phone notifications.
 */
export function isPushNotificationSubscribed(): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  return Notification.permission === 'granted';
}

/**
 * Plays a pleasant notification chime and triggers mobile vibration.
 */
export function playPhoneNotificationAlert(): void {
  if (typeof window === 'undefined') return;

  try {
    if ('vibrate' in navigator) {
      navigator.vibrate([220, 100, 220]);
    }
  } catch {
    // ignore
  }

  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.14); // A5
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.55);
    }
  } catch {
    // ignore
  }
}

export async function requestBrowserNotificationPermission(
  role: 'customer' | 'admin' | 'rider' | 'partner' = 'customer'
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;

  const wasAlreadyGranted = Notification.permission === 'granted';
  const { granted } = await subscribeToPushNotifications(role);

  if (granted && !wasAlreadyGranted) {
    await showBrowserNotification('🔔 ফোনে নোটিফিকেশন চালু হয়েছে!', {
      body: 'এখন থেকে নতুন অর্ডার এবং ডেলিভারির লাইভ আপডেট সরাসরি আপনার ফোনে নোটিফিকেশন হিসেবে আসবে।',
      tag: 'pengufood-permission-granted',
    });
  }
  return granted;
}

/**
 * Sends a real system notification to the user's phone or desktop notification bar.
 * Uses ServiceWorkerRegistration.showNotification() first (required on Android/mobile browsers)
 * with fallback to standard Notification constructor.
 */
export async function showBrowserNotification(
  title: string,
  options?: NotificationOptions & { url?: string }
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  // Deduplicate identical notification tags within 4 seconds
  const tagKey = options?.tag || `${title}-${options?.body || ''}`;
  const now = Date.now();
  const lastSent = recentNotificationTags.get(tagKey);
  if (lastSent && now - lastSent < 4000) {
    return;
  }
  recentNotificationTags.set(tagKey, now);

  playPhoneNotificationAlert();

  const resolvedIcon = toAbsoluteNotificationUrl(options?.icon || BRAND_ICON);
  const resolvedBadge = toAbsoluteNotificationUrl(options?.badge || BADGE_ICON);

  const mergedOptions: any = {
    vibrate: [250, 120, 250, 120, 400],
    renotify: true,
    requireInteraction: false,
    data: {
      url: options?.url || window.location.pathname || '/',
    },
    ...options,
    icon: resolvedIcon,
    badge: resolvedBadge,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg =
        (await navigator.serviceWorker.getRegistration()) ||
        (await registerPushServiceWorker());

      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, mergedOptions);
        return;
      }

      if (navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({
          type: 'SHOW_PHONE_NOTIFICATION',
          title,
          options: mergedOptions,
        });
        return;
      }
    }
  } catch {
    // Fallback to standard constructor below
  }

  try {
    new Notification(title, mergedOptions);
  } catch (e) {
    console.warn('Phone notification fallback notice:', e);
  }
}

export function getOrderStatusNotificationContent(
  status: string,
  orderCode: string
): { title: string; body: string } {
  switch (status) {
    case 'confirmed':
      return {
        title: `✅ অর্ডার কনফার্ম হয়েছে! (#${orderCode})`,
        body: 'আপনার অর্ডারটি রেস্তোরাঁ কর্তৃক সফলভাবে গ্রহণ করা হয়েছে।',
      };
    case 'preparing':
      return {
        title: `🍳 খাবার প্রস্তুত হচ্ছে! (#${orderCode})`,
        body: 'রেস্তোরাঁ আপনার খাবারটি গরম গরম তৈরি করছে।',
      };
    case 'ready':
      return {
        title: `📦 খাবার পিকআপের জন্য প্রস্তুত! (#${orderCode})`,
        body: 'রাইডার রেস্তোরাঁ থেকে আপনার খাবার সংগ্রহ করছেন।',
      };
    case 'out_for_delivery':
      return {
        title: `🛵 রাইডার খাবার নিয়ে পথে! (#${orderCode})`,
        body: 'রাইডার আপনার ঠিকানার দিকে আসছেন। অনুগ্রহ করে প্রস্তুত থাকুন!',
      };
    case 'delivered':
      return {
        title: `🎉 অর্ডার সফলভাবে ডেলিভারি হয়েছে! (#${orderCode})`,
        body: 'আপনার খাবার পৌঁছে দেওয়া হয়েছে। PenguFood-এর সাথে থাকার জন্য ধন্যবাদ!',
      };
    case 'cancelled':
      return {
        title: `❌ অর্ডার বাতিল হয়েছে (#${orderCode})`,
        body: 'দুঃখিত, আপনার অর্ডারটি বাতিল করা হয়েছে।',
      };
    default:
      return {
        title: `🔔 অর্ডার আপডেট (#${orderCode})`,
        body: `আপনার অর্ডারটির বর্তমান অবস্থা: ${status}`,
      };
  }
}
