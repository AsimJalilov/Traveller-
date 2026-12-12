/* TravelApp service worker: offline fallback page + push notifications.
 * Only the four static offline pages are cached; personal pages are never stored. */
const CACHE = 'travelapp-offline-v1';
const LOCALES = ['az', 'en', 'ru', 'tr'];
const OFFLINE = LOCALES.map((l) => `/${l}/offline`);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(OFFLINE))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Network first for page navigations; if the network is unreachable show the offline page
// in the page's language. Other requests are not touched.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.mode !== 'navigate' || req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(req).catch(async () => {
      const locale =
        LOCALES.find((l) => url.pathname === `/${l}` || url.pathname.startsWith(`/${l}/`)) || 'az';
      const cached = await caches.match(`/${locale}/offline`);
      return cached || Response.error();
    }),
  );
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'TravelApp', body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'TravelApp', {
      body: data.body || '',
      icon: '/icon.svg',
      badge: '/icon.svg',
      data: { url: data.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  // Only open pages of this site.
  let target = '/';
  try {
    const u = new URL(event.notification.data && event.notification.data.url, self.location.origin);
    if (u.origin === self.location.origin) target = u.href;
  } catch {
    /* keep "/" */
  }
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      for (const w of wins) if (w.url === target && 'focus' in w) return w.focus();
      return self.clients.openWindow(target);
    }),
  );
});
