// Offline shell: cache the app's own files. Briefing data is cached separately by the app (marked as cached when shown).
const CACHE = 'clearway-shell-v3';
const SHELL = ['/', '/index.html', '/css/app.css', '/js/util.js', '/js/i18n.js', '/js/decode.js', '/js/briefing.js', '/js/api.js', '/js/sample.js',
  '/js/views/common.js', '/js/views/auth.js', '/js/views/home.js', '/js/views/create.js', '/js/views/briefing.js', '/js/views/assistant.js', '/js/views/history.js', '/js/views/profile.js', '/js/app.js', '/icons/icon.svg', '/icons/icon-192.png', '/manifest.webmanifest'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname === '/config.js') return;
  e.respondWith(fetch(e.request).then((res) => {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(e.request, copy));
    return res;
  }).catch(() => caches.match(e.request).then((r) => r || caches.match('/index.html'))));
});

// Push notifications from the server's briefing watcher.
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch { m = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(m.title || 'Clearway', {
    body: m.body || 'Your briefing has new information.', tag: m.tag || 'cw', renotify: !!m.tag,
    icon: '/icons/icon.svg', badge: '/icons/icon.svg', data: { url: m.url || '#briefings' },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = new URL('/' + (e.notification.data?.url || ''), self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const win = list.find((c) => new URL(c.url).origin === self.location.origin);
    if (win) return win.navigate(target).then((c) => (c || win).focus()).catch(() => win.focus());
    return self.clients.openWindow(target);
  }));
});
