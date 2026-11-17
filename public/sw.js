/* PenguFood Service Worker for Mobile Phone Push Notifications & Offline Support */

const ICON_URL = '/icon-192.png?v=10';
const BADGE_URL = '/badge-pengu-96.png?v=10';
const CACHE_NAME = 'pengufood-pwa-v10';

function resolveNotificationUrl(urlPath) {
  if (!urlPath) return undefined;
  if (urlPath.startsWith('http://') || urlPath.startsWith('https://')) return urlPath;
  try {
    return new URL(urlPath, self.location.origin).href;
  } catch {
    return urlPath;
  }
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache
        .addAll([
          '/',
          '/manifest.json',
          ICON_URL,
          BADGE_URL,
          '/badge-96.png',
          '/badge-pengu-96.png',
          '/icon-192.png',
          '/icon-512.png',
          '/icon-maskable-192.png',
          '/icon-maskable-512.png',
          '/apple-touch-icon.png',
        ])
        .catch(() => {
          // Ignore non-critical pre-cache errors
        });
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME) {
              return caches.delete(key);
            }
            return Promise.resolve();
          })
        )
      ),
    ])
  );
});

// Listen for Web Push events from PushManager / VAPID servers
self.addEventListener('push', (event) => {
  let payload = {
    title: 'PenguFood অর্ডার অ্যালার্ট',
    body: 'আপনার অর্ডারের নতুন রিয়েল-টাইম আপডেট এসেছে।',
    url: '/',
    tag: 'pengufood-order-alert',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  const iconUrl = resolveNotificationUrl(payload.icon || ICON_URL);
  const badgeUrl = resolveNotificationUrl(payload.badge || BADGE_URL);

  const options = {
    body: payload.body,
    icon: iconUrl,
    badge: badgeUrl,
    vibrate: [250, 120, 250, 120, 400],
    tag: payload.tag || 'pengufood-push',
    renotify: true,
    requireInteraction: false,
    data: {
      url: payload.url || '/',
    },
    actions: [
      {
        action: 'open',
        title: 'অর্ডার দেখুন (View)',
      },
    ],
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

// Listen for direct client messages to trigger native OS phone notification
self.addEventListener('message', (event) => {
  if (!event.data) return;

  if (event.data.type === 'SHOW_PHONE_NOTIFICATION') {
    const { title, options = {} } = event.data;
    const iconUrl = resolveNotificationUrl(options.icon || ICON_URL);
    const badgeUrl = resolveNotificationUrl(options.badge || BADGE_URL);

    const mergedOptions = {
      vibrate: [250, 120, 250, 120, 400],
      renotify: true,
      requireInteraction: false,
      ...options,
      icon: iconUrl,
      badge: badgeUrl,
    };

    event.waitUntil(
      self.registration.showNotification(title || 'PenguFood', mergedOptions)
    );
  } else if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Focus or open the app when the user taps the notification on their phone
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data && event.notification.data.url) || '/';
  const resolvedUrl = resolveNotificationUrl(rawUrl) || `${self.location.origin}/`;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(async (clientList) => {
        const sameOriginClients = clientList.filter(
          (c) => typeof c.url === 'string' && c.url.startsWith(self.location.origin)
        );
        const preferredClient =
          sameOriginClients.find((c) => c.visibilityState === 'visible') ||
          sameOriginClients[0] ||
          clientList[0];

        if (preferredClient && 'focus' in preferredClient) {
          try {
            await preferredClient.focus();
          } catch {
            // ignore focus rejection on some mobile browsers
          }
          try {
            preferredClient.postMessage({
              type: 'NOTIFICATION_CLICK_NAVIGATE',
              url: rawUrl,
            });
          } catch {
            // ignore postMessage errors
          }
          return;
        }

        if (self.clients.openWindow) {
          return self.clients.openWindow(resolvedUrl);
        }
      })
  );
});
