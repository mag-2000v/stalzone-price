"use strict";
// «Доступы» переехали на свой адрес. Здесь убираем старый вход владельца и старую копию приложения с этого устройства.
try{localStorage.removeItem("sz-admin")}catch{}
navigator.serviceWorker?.getRegistrations().then(L=>{for(const r of L)if(new URL(r.scope).pathname.endsWith("/admin/"))r.unregister()}).catch(()=>{});
window.caches?.keys().then(k=>{for(const x of k)if(x.startsWith("admin-"))caches.delete(x)}).catch(()=>{});
