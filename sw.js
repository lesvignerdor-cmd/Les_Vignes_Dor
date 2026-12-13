/* Les Vignes d'Or — funcționare offline după prima vizită */
var V = 'lvdo-v1';
self.addEventListener('install', function(e){ e.waitUntil(caches.open(V).then(function(c){ return c.addAll(['./', 'index.html', 'manifest.webmanifest']); }).then(function(){ return self.skipWaiting(); })); });
self.addEventListener('activate', function(e){ e.waitUntil(caches.keys().then(function(ks){ return Promise.all(ks.filter(function(k){ return k !== V; }).map(function(k){ return caches.delete(k); })); }).then(function(){ return self.clients.claim(); })); });
self.addEventListener('fetch', function(e){
  var r = e.request; if(r.method !== 'GET') return;
  var u = new URL(r.url); if(u.origin !== location.origin) return;
  if(/\.mp4$/i.test(u.pathname) || r.headers.has('range')) return;
  if(r.mode === 'navigate'){
    e.respondWith(fetch(r).then(function(res){ var cp = res.clone(); caches.open(V).then(function(c){ c.put('index.html', cp); }); return res; }).catch(function(){ return caches.match('index.html').then(function(x){ return x || caches.match('./'); }); }));
    return;
  }
  e.respondWith(caches.match(r).then(function(hit){ return hit || fetch(r).then(function(res){ if(res.ok){ var cp = res.clone(); caches.open(V).then(function(c){ c.put(r, cp); }); } return res; }); }));
});
