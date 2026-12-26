// Сначала сеть, без неё последний сохранённый экран. Список пользователей и пароли на телефоне не хранятся.
const C="admin-v3";
self.addEventListener("install",e=>e.waitUntil(caches.open(C).then(c=>c.addAll(["./","admin.css","admin.js","qr.js"])).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith("admin-")&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==location.origin)return;e.respondWith(fetch(e.request,{cache:"no-cache"}).then(r=>{if(r.ok){const k=r.clone();caches.open(C).then(c=>c.put(e.request,k))}return r}).catch(async()=>(await caches.match(e.request,{ignoreSearch:true}))||Response.error()))});
