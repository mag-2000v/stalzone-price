(()=>{
// Раздел «Бури и выбросы»: два таймера, расписание и уведомления. Время считает сервер (cloudflare/src/alarm.js), здесь только показ.
const hm=t=>new Date(t).toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"});
const un64=t=>Uint8Array.from(atob(t.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
const IOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
// Можно ли здесь включить уведомления. Возвращает текст, если нельзя.
function noBell(){
  if(DK)return DK.note?"":"В этой версии программы уведомлений о бурях ещё нет. Нужна версия 1.1 или новее.";
  if(!key?.s)return"Уведомления работают под своим ником. Выйди внизу страницы и войди под ним.";
  if(IOS&&!navigator.standalone&&!matchMedia("(display-mode: standalone)").matches)return"На iPhone уведомления приходят только в установленный прайс. Открой сайт в Safari, нажми «Поделиться», затем «На экран Домой», и включи их уже там.";
  if(!("PushManager"in window)||!("Notification"in window)||!SW)return"Этот браузер не умеет показывать уведомления. Открой прайс в Chrome, Edge или Firefox.";
  if(Notification.permission==="denied")return"Уведомления для прайса запрещены в браузере. Нажми на значок слева от адреса сайта, открой «Уведомления» и выбери «Разрешить». Потом вернись сюда.";
  return"";
}
async function bellSet(k,quiet,test){
  if(DK){bell={k,q:quiet,at:Date.now()};mem.set("bell",bell);if(test)DK.note("Уведомления работают","Так придёт сообщение о буре или выбросе.","#/when");return}
  const reg=await SW.ready;let sub=await reg.pushManager.getSubscription();
  if(!k.length){if(sub){await server("push",{s:key.s,ep:sub.endpoint,k:[]}).catch(()=>{});await sub.unsubscribe().catch(()=>{})}bell={k:[],q:quiet,at:0};mem.set("bell",bell);return}
  if(Notification.permission!=="granted"&&await Notification.requestPermission()!=="granted")throw Object.assign(new Error,{say:noBell()||"Без разрешения уведомления не придут. Нажми ещё раз и выбери «Разрешить»."});
  const r=await fetch(LIVE+"when"),pk=(await r.json()).pk;if(!pk)throw new Error;
  const own=sub?.options?.applicationServerKey;if(own&&btoa(String.fromCharCode(...new Uint8Array(own)))!==btoa(String.fromCharCode(...un64(pk)))){await sub.unsubscribe();sub=null}
  sub??=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:un64(pk)});const j=sub.toJSON();
  await server("push",{s:key.s,ep:j.endpoint,pk:j.keys.p256dh,au:j.keys.auth,k,quiet,tz:-new Date().getTimezoneOffset(),test});bell={k,q:quiet,at:Date.now()};mem.set("bell",bell);
}
// Раз в сутки подтверждаем подписку: браузер мог сменить адрес, а человек часовой пояс.
window.bellSync=()=>{if(!DK&&!noBell()&&Notification.permission==="granted")bellSet(bell.k,bell.q).catch(()=>{})};
const BELLS=[["storm","Снежная буря","За 5 минут до начала"],["emission","Выброс","Когда может начаться и когда начался"],["after","Конец выброса","Пора за артефактами"]];
V.when={still:true,
  shell(){const no=noBell();return`<div class="head"><h1>Бури и выбросы</h1><p>Сервер EU, время по твоим часам.</p></div><div id="wt"></div><div id="wl"></div>
  <section class="bell"><h2>Уведомления</h2>${no?`<p class="warn">${no}</p>`:""}${!no&&DK&&deskOff?'<p class="warn">В настройках программы уведомления выключены. Нажми «Настройки» вверху и включи их.</p>':""}<p class="m">${DK?"Приходят, пока программа открыта или свёрнута в трей.":"Приходят, даже когда прайс закрыт. Включать надо на каждом устройстве отдельно."}</p>
  ${BELLS.map(([k,t,s])=>`<label class="ck"><input type="checkbox" data-bell="${k}" ${bell.k.includes(k)?"checked":""} ${no?"disabled":""}><span><b>${t}</b><small>${s}</small></span></label>`).join("")}
  <label class="ck"><input type="checkbox" data-bell="q" ${bell.q?"checked":""} ${no?"disabled":""}><span><b>Ночью не беспокоить</b><small>С 23:00 до 8:00 молчим</small></span></label>
  <div class="act"><button data-try ${no||!bell.k.length?"disabled":""}>Прислать пробное</button></div><p id="bs" role="status"></p></section>
  <details class="how"><summary>Насколько это точно</summary><p>Начало и конец выброса приходят из официального API игры. Следующий выброс начинается через 2 ч 26 мин – 3 ч 56 мин после начала прошлого, минуту игра выбирает случайно. Поэтому таймер показывает, когда выброс станет возможен и когда он начнётся самое позднее.</p><p>Время бурь API не отдаёт. Сайт считает его от конца выброса: первая буря примерно через 5 минут, вторая через 70 минут после первой. Ошибка бывает до 3 минут. Интервалы нашли игроки: <a href="https://github.com/coldteacup/sz-storm">SZ Storm</a>. Бури идут до 3 февраля.</p></details>`},
  start(){V.when.draw()},
  draw(){const a=$("wt");if(!a||sec!=="when")return;const w=W,n=now();if(!w){a.innerHTML='<p class="empty">Время выброса ещё не пришло с сервера. Обычно хватает минуты.</p>';return}
    const T=tiles(w,n),max=w.to+6e5,min=w.c||w.s,x=t=>Math.min(100,Math.max(0,(t-min)/(max-min)*100)).toFixed(2),end=w.c?w.till:w.e,seg=(c,p,q)=>`<i class="${c}" style="left:${x(p)}%;width:${(x(q)-x(p)).toFixed(2)}%"></i>`;
    put(a,`<div class="tms">${T.map(t=>`<div class="tmr ${t.c}"><span>${t.l}</span><b class="tv">${t.v}</b><small>${t.s}</small></div>`).join("")}</div>
    <div class="line" role="img" aria-label="Шкала от прошлого выброса до следующего">${seg("e",min,end)}${w.storms.map(s=>seg("s",s[0],s[1])).join("")}${seg("m",w.from,w.to)}<u style="left:${x(n)}%"></u></div>`);
    const st=(p,q)=>n<p?"через "+clock(p-n):n<q?"идёт сейчас":"прошла",R=[["e",hm(min)+" – "+hm(end),"Выброс",w.c&&n<end?"идёт сейчас":"прошёл"],...w.storms.map((s,i)=>["s","≈ "+hm(s[0])+" – "+hm(s[1]),i?"Вторая буря":"Первая буря",st(...s)]),["m",hm(w.from)+" – "+hm(w.to),"Следующий выброс",n<w.from?"возможен через "+clock(w.from-n):"может начаться сейчас"]];
    put($("wl"),`<ul class="plan">${R.map(([c,t,l,s])=>`<li class="${c}${/прош/.test(s)?" old":""}"><b class="tv">${t}</b><span>${l}</span><small>${s}</small></li>`).join("")}</ul>`)},
  async on(x){
    const t=x.target,b=t.closest?.("[data-try]"),s=$("bs");if(!(x.type==="change"&&t.dataset.bell)&&!(x.type==="click"&&b))return;
    const all=[...main.querySelectorAll("[data-bell]")],k=all.filter(i=>i.dataset.bell!=="q"&&i.checked).map(i=>i.dataset.bell),q=all.at(-1).checked;for(const i of all)i.disabled=true;const tb=main.querySelector("[data-try]");tb.disabled=true;s.className="m";s.textContent=b?"Отправляю…":"Сохраняю…";
    try{await bellSet(k,q,!!b);s.className="u";s.textContent=b?(DK?"Отправлено. Если ничего не появилось, проверь уведомления в настройках Windows.":"Отправлено. Если за минуту ничего не пришло, проверь, не выключены ли уведомления браузера в настройках телефона."):k.length?"Готово, на этом устройстве включено.":"Уведомления выключены."}
    catch(e){s.className="d";s.textContent=e.say||noBell()||"Не получилось включить. Проверь интернет и попробуй ещё раз.";for(const i of all)i.checked=i.dataset.bell==="q"?!!bell.q:bell.k.includes(i.dataset.bell)}
    for(const i of all)i.disabled=!!noBell();tb.disabled=!!noBell()||!bell.k.length}
};

})();
