// Всё, кроме цен, берём из памяти телефона сразу. Цены всегда спрашиваем у сети, без интернета показываем последние.
const SHELL="price-v10",ICONS="price-icons",DATA="sz-data";
const FONTS=["tektur","golos"].flatMap(f=>["latin","latin-ext","cyrillic"].map(s=>`fonts/${f}-${s}.woff2`));
const used=html=>[...html.matchAll(/[\w.-]+\?v=\w+/g)].map(m=>m[0]).filter(x=>!/^(fast|hist)/.test(x));
self.addEventListener("install",e=>e.waitUntil((async()=>{
  const c=await caches.open(SHELL),r=await fetch("./",{cache:"no-cache"}),html=await r.clone().text();
  await c.put("./",r);await c.addAll([...new Set(used(html)),...FONTS]);self.skipWaiting();
})()));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith("price-")&&x!==SHELL&&x!==ICONS).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
async function first(cache,req,old){ // сначала память, потом сеть
  const c=await caches.open(cache),hit=await c.match(req);if(hit)return hit;
  try{const r=await fetch(req);if(r.ok){await c.put(req,r.clone());if(old)for(const k of await c.keys())if(new URL(k.url).pathname===new URL(req.url).pathname&&k.url!==req.url)c.delete(k)}return r}
  catch(e){const any=await c.match(req,{ignoreSearch:true});if(any)return any;throw e}
}
// Страницу показываем из памяти сразу, свежую качаем фоном. Если изменился сам сайт, а не только цены, говорим об этом странице.
const code=html=>html.replace(/(fast|hist|catalog|mods|gear)\.json\?v=\w+/g,"");
async function renew(c,old,url="./"){
  const r=await fetch(url,{cache:"no-cache"});if(!r.ok)return;const html=await r.clone().text(),before=await old.text();if(html===before)return;
  const fresh=code(html)!==code(before);if(fresh)await c.addAll([...new Set(used(html))]);
  await c.put("./",r);if(fresh)for(const w of await self.clients.matchAll())w.postMessage("new");
}
// Страница узнала из ver.json о новой версии и просит её скачать.
self.addEventListener("message",e=>{const v=e.data?.renew;if(!v||!/^\w+$/.test(v))return;
  e.waitUntil((async()=>{const c=await caches.open(SHELL),old=await c.match("./");if(old)await renew(c,old,"./?v="+v);e.source.postMessage("new")})().catch(()=>{}))});
async function page(e){
  const c=await caches.open(SHELL),hit=await c.match("./");if(!hit)return fetch(e.request);
  e.waitUntil(renew(c,hit.clone()).catch(()=>{}));return hit;
}
self.addEventListener("fetch",e=>{
  const u=new URL(e.request.url),f=u.pathname.split("/").pop();
  if(e.request.method!=="GET"||u.origin!==location.origin||u.pathname.includes("/admin/"))return; // приложение администратора живёт отдельно
  if(e.request.mode==="navigate")return void e.respondWith(page(e));
  if(u.pathname.includes("/ic/"))return void e.respondWith(first(ICONS,e.request));
  if(f==="fast.json"||f==="hist.json")return void e.respondWith(fetch(e.request.url,{cache:"no-cache"}).catch(async()=>(await(await caches.open(DATA)).match(f))||Response.error()));
  if(u.searchParams.has("v")||u.pathname.includes("/fonts/"))return void e.respondWith(first(SHELL,e.request,u.searchParams.has("v")));
  e.respondWith(fetch(e.request).catch(async()=>(await caches.match(e.request,{ignoreSearch:true}))||Response.error()));
});
// Уведомления о бурях и выбросах присылает сервер. Текст приходит готовым.
self.addEventListener("push",e=>{let d={};try{d=e.data.json()}catch{}
  e.waitUntil(self.registration.showNotification(String(d.t||"Бури и выбросы"),{body:String(d.b||"Открой прайс, там расписание."),icon:"icon-192.png",badge:"badge.png",tag:String(d.k||"when"),renotify:true,vibrate:d.k==="emission"?[300,120,300,120,300]:[200,100,200],data:"#/when"}))});
self.addEventListener("notificationclick",e=>{e.notification.close();const go=e.notification.data||"#/when";
  e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(async L=>{const c=L.find(x=>x.url.startsWith(self.registration.scope));if(!c)return self.clients.openWindow("./"+go);await c.focus().catch(()=>{});c.postMessage({go})}))});
