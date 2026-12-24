/* Cortex service worker: lets the installed app open with no internet.
   App files: fresh from the web when online, saved copy when offline.
   Building blocks (editor, fonts): saved on first use, then reused.
   W06s: Android Share → Cortex sends links and pictures here (./share-target); pictures wait in "cortex-share" until Cortex opens. */
const APP_CACHE = 'cortex-app-W11a';
const LIB_CACHE = 'cortex-libs-1';
const SHARE_CACHE = 'cortex-share';
const APP_FILES = ['./', './index.html', './view.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/fluent3d.json'];
const LIB_HOSTS = ['esm.sh', 'fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net', 'cdnjs.cloudflare.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(APP_CACHE).then((c) => c.addAll(APP_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== APP_CACHE && k !== LIB_CACHE && k !== SHARE_CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
async function shareIn(req){
  const home = new URL('./', self.location).href;
  try {
    const f = await req.formData(), q = new URLSearchParams();
    ['st', 'sx', 'su'].forEach((k) => { const v = f.get(k); if (typeof v === 'string' && v) q.set(k, v); });
    const files = f.getAll('sf').filter((x) => x && typeof x === 'object' && x.size);
    if (files.length) {
      const c = await caches.open(SHARE_CACHE), id = String(Date.now());
      await Promise.all(files.map((x, i) => c.put(new URL(`./shared/${id}/${i}`, self.location).href, new Response(x, { headers: { 'content-type': x.type || 'application/octet-stream', 'x-name': encodeURIComponent(x.name || '') } }))));
      q.set('sp', id);
    }
    const s = q.toString();
    return Response.redirect(home + (s ? '?' + s : ''), 303);
  } catch (err) { return Response.redirect(home, 303); }
}
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method === 'POST' && url.origin === self.location.origin && url.pathname.endsWith('/share-target')) { e.respondWith(shareIn(req)); return; }
  if (req.method !== 'GET') return;
  if (url.origin === self.location.origin && url.pathname.endsWith('/share-target')) { e.respondWith(Response.redirect(new URL('./', self.location).href + url.search, 303)); return; }   /* an old GET share */
  if (url.origin === self.location.origin) {
    e.respondWith(
      fetch(req).then((res) => {
        if (res.ok && !url.search) { const copy = res.clone(); caches.open(APP_CACHE).then((c) => c.put(req, copy)); }   /* W06m: a shared link (?su=…) is not kept */
        return res;
      }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./index.html')))
    );
    return;
  }
  if (LIB_HOSTS.includes(url.hostname)) {
    e.respondWith(caches.open(LIB_CACHE).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }));
  }
});
