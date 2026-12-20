// Offline cache. Raise VERSION after every update so the iPhone loads the new files.
const VERSION="cz-v3";
const FILES=["./","index.html","app.js","verbs.json","manifest.webmanifest","icon-180.png","icon-192.png","icon-512.png",
  "react.production.min.js","react-dom.production.min.js","htm.umd.js"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(VERSION).then(c=>c.addAll(FILES)));self.skipWaiting()});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==VERSION).map(k=>caches.delete(k)))));self.clients.claim()});
self.addEventListener("fetch",e=>{e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))});
