const C = 'wam-1798056465', M = 'wam-media';
/* M (photos, posters, belts) survives site updates so offline pictures don't have to download again */
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(['/', '/manifest.webmanifest', '/icon-192.png', '/favicon.png']))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C && k !== M).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const isMedia = p => /^\/(images|art|gallery|belts|splash)\//.test(p);
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin || /config\.json$/.test(u.pathname)) return;
  /* pages: try the network (fresh results), fall back to the saved copy when offline */
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(C).then(c => c.put(u.pathname.startsWith('/s/') ? r : '/', cp)); } return res; })
      .catch(() => caches.match(r).then(m => m || caches.match('/'))));
    return;
  }
  if (isMedia(u.pathname)) {
    /* show the saved picture right away, then quietly check for a newer one (so replaced photos still update) */
    e.respondWith(caches.open(M).then(c => c.match(r).then(m => {
      const net = fetch(r).then(res => { if (res.ok) c.put(r, res.clone()); return res; });
      if (m) { e.waitUntil(net.catch(() => {})); return m; }
      /* a new version (?v=) of a picture: get it from the network; only fall back to an older saved copy when offline */
      return net.catch(() => c.match(r, {ignoreSearch: true}).then(o => o || Promise.reject(new Error('offline'))));
    })));
    return;
  }
  /* everything else (data files): network first, saved copy when offline */
  e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(C).then(c => c.put(r, cp)); } return res; }).catch(() => caches.match(r)));
});
/* the page sends the list of every photo and poster; save the missing ones a few at a time */
self.addEventListener('message', e => {
  const d = e.data || {}; if (d.type !== 'warm' || !Array.isArray(d.urls)) return;
  e.waitUntil(caches.open(M).then(async c => {
    const list = d.urls.map(x => new URL(x, self.location.origin).href).filter(x => x.startsWith(self.location.origin));
    for (let i = 0; i < list.length; i += 6) {
      await Promise.all(list.slice(i, i + 6).map(async x => { try { if (await c.match(x)) return; const res = await fetch(x); if (res.ok) await c.put(x, res); } catch (_) {} }));
    }
  }));
});
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) { d = {body: e.data ? e.data.text() : ''}; }
  e.waitUntil(self.registration.showNotification(d.title || 'WAM', {body: d.body || '', icon: '/icon-192.png', badge: '/icon-192.png', tag: d.tag || undefined, renotify: !!d.tag, data: {url: d.url || '/'}}));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(cs => {
    for (const c of cs) if (c.url.startsWith(self.location.origin)) return c.navigate(url).then(w => (w || c).focus()).catch(() => c.focus());
    return self.clients.openWindow(url);
  }));
});
