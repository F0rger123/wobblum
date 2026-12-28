// Offline play, self-update and reminders. tools/stamp.js fills in VERSION and FILES at release.
import { reminder } from './js/reminder.js';

const VERSION = 'dev';
const FILES = [];
const CACHE = `wobblum-${VERSION}`;

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // Skip the HTTP cache so a release never mixes old and new files.
    await c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys())
      if (k.startsWith('wobblum-') && k !== CACHE && k !== 'wobblum-notes') await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const page = e.request.mode === 'navigate';
    return (await c.match(page ? './' : e.request, { ignoreSearch: true })) || fetch(e.request);
  })());
});

// Pushes arrive empty. The message is written here, from progress stored on this device.
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    self.registration.update().catch(() => {});
    let note = {};
    try { note = await (await (await caches.open('wobblum-notes')).match('progress')).json(); } catch { /* no progress yet */ }
    const { title, body, url } = reminder(note, new Date());
    await self.registration.showNotification(title, { body, tag: 'wobblum', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: url });
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const url = new URL(e.notification.data || './', self.registration.scope).href;
    const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (open) { await open.focus(); open.postMessage({ open: e.notification.data }); } else await self.clients.openWindow(url);
  })());
});
