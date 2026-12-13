// Speed Trust United service worker: lets the site install as an app, open offline, and show notifications.
var CACHE = 'stu-shell-v3'; // change this number with each release so installed apps are offered the update
var SHELL = ['./', 'index.html', 'terms.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).catch(function () {}));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

// Pages: try the network first so customers always get the newest version, fall back to the saved copy offline.
// Other files from this site: show the saved copy straight away and refresh it in the background.
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Firebase, fonts etc. go straight to the network
  if (req.cache === 'no-store' || req.cache === 'reload') return; // the app's own "is there a newer version?" check must reach the network
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put('index.html', copy); });
        return res;
      }).catch(function () { return caches.match('index.html').then(function (r) { return r || caches.match('./'); }); })
    );
    return;
  }
  e.respondWith(
    caches.match(req).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
        return res;
      }).catch(function () { return hit; });
      return hit || net;
    })
  );
});

// Notifications sent from a server (push). Expects JSON like {"title":"...","body":"...","code":"STU-1234AB"}.
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : '' }; }
  var code = d.code || '';
  e.waitUntil(self.registration.showNotification(d.title || 'Speed Trust United', {
    body: d.body || 'Your package has an update.',
    icon: 'icon-192.png', badge: 'icon-192.png', tag: code ? 'stu-' + code : 'stu', data: { code: code }
  }));
});

// Tapping a notification opens the app on that package.
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var code = e.notification.data && e.notification.data.code;
  var target = new URL(code ? './?track=' + encodeURIComponent(code) : './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url.indexOf(self.registration.scope) === 0 && 'focus' in c) {
        if (code && 'navigate' in c) { return c.navigate(target).then(function (w) { return w && w.focus(); }); }
        return c.focus();
      }
    }
    return self.clients.openWindow(target);
  }));
});
