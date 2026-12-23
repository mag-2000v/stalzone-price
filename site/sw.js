// Сначала сеть, без интернета - последняя сохранённая копия.
const C="price-v7",F=["./","style.css","app.js","rank.js","prices.json","catalog.json","icon-192.png",...["tektur","golos"].flatMap(f=>["latin","latin-ext","cyrillic"].map(s=>`fonts/${f}-${s}.woff2`))];
self.addEventListener("install",e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(x=>new Request(x,{cache:"no-cache"})))).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith("price-")&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=="GET"||u.origin!==location.origin)return;
  const key=u.origin+u.pathname;
  e.respondWith(fetch(e.request.url,{cache:"no-cache"}).then(r=>{if(r.ok){const k=r.clone();e.waitUntil(caches.open(C).then(c=>c.put(key,k)));}return r;}).catch(()=>caches.match(key).then(r=>r||Response.error())));
});
