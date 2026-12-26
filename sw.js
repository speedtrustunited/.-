/* Speed Trust United - service worker.
   Change VERSION whenever you publish new files so installed apps pick up the update. */
var VERSION = 'stu-2026-12-21-1';
var CACHE = 'stu-cache-' + VERSION;
var CDN = [
  'https://cdn.jsdelivr.net/npm/firebase@10.12.2/firebase-app-compat.js',
  'https://cdn.jsdelivr.net/npm/firebase@10.12.2/firebase-firestore-compat.js',
  'https://cdn.jsdelivr.net/npm/firebase@10.12.2/firebase-auth-compat.js',
  'https://cdn.jsdelivr.net/npm/@emailjs/browser@4/dist/email.min.js'
];
var CORE = ['./', 'index.html', 'terms.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-180.png'];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      var all = CORE.map(function (u) { return cache.add(u).catch(function () {}); });
      CDN.forEach(function (u) { all.push(fetch(u, { mode: 'cors' }).then(function (r) { if (r.ok) return cache.put(u, r); }).catch(function () {})); });
      return Promise.all(all);
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.indexOf('stu-cache-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

// The page shows an "Update" button and sends this when the customer taps it.
self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', function (event) {
  var req = event.request, url = new URL(req.url);
  // The Firebase libraries: saved copy first (loads instantly and survives a flaky network), refreshed in the background.
  if (req.method === 'GET' && url.hostname === 'cdn.jsdelivr.net'){
    event.respondWith(caches.match(req).then(function (hit) {
      var net = fetch(req).then(function (res) { if (res && res.ok){ var c = res.clone(); caches.open(CACHE).then(function (cc) { cc.put(req, c); }); } return res; }).catch(function () { return hit; });
      return hit || net;
    }));
    return;
  }
  // Only handle our own pages and files. Firebase, fonts and other sites go straight to the network.
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    // Pages: newest version first, saved copy when offline.
    event.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); });
        return res;
      }).catch(function () {
        return caches.match(req).then(function (hit) { return hit || caches.match('index.html'); });
      })
    );
    return;
  }
  // Icons and other files: saved copy first, refreshed in the background.
  event.respondWith(
    caches.match(req).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
        return res;
      }).catch(function () { return hit; });
      return hit || net;
    })
  );
});
