/* plann'er (version gratuite) — service worker : app disponible hors ligne */
const VERSION = 'planner-sync-v1.15.0';
const SHELL = ['./', 'index.html', 'styles.css', 'manifest.webmanifest', 'config.js', 'firebase-bundle.js', 'sync.js',
  'core.js', 'store.js', 'hebcal.js', 'ui.js', 'planner.js', 'home.js', 'itemform.js',
  'timer.js', 'business.js', 'shortcuts.js', 'settings.js', 'progress.js', 'timetable.js', 'photos.js', 'weeknote.js', 'qnotes.js', 'revisions.js', 'local.js', 'app.js',
  'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== 'hebcal').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.hostname === 'www.hebcal.com') {
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open('hebcal').then(ca => ca.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
    return;
  }
  if (url.origin !== location.origin) return;
  if (url.pathname.endsWith('/config.js')) { e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(VERSION).then(ca => ca.put(e.request, c)); return r; }).catch(() => caches.match(e.request))); return; }
  const home = new URL('./', self.registration.scope).href;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(VERSION).then(ca => ca.put(home, c)); return r; }).catch(() => caches.match(home)));
    return;
  }
  e.respondWith(caches.match(e.request).then(hit => {
    const net = fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(VERSION).then(ca => ca.put(e.request, c)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of cs) { if ('focus' in c) { await c.focus(); c.postMessage({ type: 'navigate', url }); return; } }
    await self.clients.openWindow(url);
  })());
});
