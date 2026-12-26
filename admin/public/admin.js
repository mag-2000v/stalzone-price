"use strict";
if(window.top!==window.self){document.body.textContent="";throw new Error("Приложение нельзя встраивать в чужую страницу")}
// Приложение владельца: кто может заходить на сайт с ценами. Все проверки делает сервер, здесь только экран.
const LIVE=document.querySelector('meta[name="live"]').content,SITE=document.querySelector('meta[name="site"]').content,$=i=>document.getElementById(i),m=$("m"),dg=$("d");
const esc=s=>String(s??"").replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;").replace(/'/g,"&#39;");
let a="",S=null,q="",shown=new Set,opened=new Set,tt=0;try{a=localStorage.getItem("sz-admin")||""}catch{}
const say=t=>{$("t").textContent=t;$("t").hidden=false;clearTimeout(tt);tt=setTimeout(()=>$("t").hidden=true,3500)};
const pl=(n,x,y,z)=>{const h=n%100,d=n%10;return n+" "+(h>10&&h<20?z:d===1?x:d>1&&d<5?y:z)};
const ago=t=>{if(!t)return"ещё не заходил";const s=Math.max(0,(Date.now()-t)/1e3);return s<120?"сейчас на сайте или только что":s<3600?"был "+pl(Math.round(s/60),"минуту","минуты","минут")+" назад":s<86400?"был "+pl(Math.round(s/3600),"час","часа","часов")+" назад":"был "+pl(Math.round(s/86400),"день","дня","дней")+" назад"};
async function api(path,body={}){
  let r;try{r=await fetch(LIVE+"admin/"+path,{method:"POST",body:JSON.stringify(path==="login"?body:{a,...body}),referrerPolicy:"no-referrer"})}catch{throw new Error("Нет связи с сервером. Проверь интернет.")}
  const j=await r.json().catch(()=>({}));if(r.ok)return j;if(r.status===401&&path!=="login"){forget();login(j.error)}throw Object.assign(new Error(j.error||"Сервер не ответил."),{setup:j.setup,old:r.status===404})}
const forget=()=>{a="";S=null;shown.clear();opened.clear();try{localStorage.removeItem("sz-admin")}catch{}};
// Пока пароль не дошёл до сервера, сами проверяем раз в 15 секунд и открываем вход, как только он появится.
let waiting=0;const mode=()=>fetch(LIVE+"mode",{referrerPolicy:"no-referrer"}).then(r=>r.json());
const setup=()=>{clearInterval(waiting);waiting=setInterval(()=>document.hidden||mode().then(j=>{if(j.admin){clearInterval(waiting);login()}}).catch(()=>{}),15e3);m.innerHTML=`<div class="info"><h1>Остался один шаг</h1><p class="gap">Придумай пароль администратора и добавь его в GitHub. Кроме тебя его никто не увидит.</p><ol><li>Открой <a href="https://github.com/mag-2000v/stalzone-price/settings/secrets/actions/new" target="_blank" rel="noopener">страницу нового секрета</a>. Если там 404, нажми sign in и войди в свой аккаунт GitHub.</li><li>В поле Name впиши <code>ADMIN_PASSWORD</code></li><li>В поле Secret впиши пароль, лучше от 12 символов и не такой, как у прайса.</li><li>Нажми Add secret и подожди до 40 минут. Этот экран сам сменится на вход.</li></ol><p class="m">Не хочешь ждать: открой <a href="https://github.com/mag-2000v/stalzone-price/actions/workflows/cloudflare.yml" target="_blank" rel="noopener">«Выложить на Cloudflare»</a> и нажми Run workflow.</p></div>`};
function login(msg=""){
  if(!msg)mode().then(j=>{if(j.admin===false&&!a)setup()}).catch(()=>{});
  $("re").hidden=true;m.innerHTML=`<form id="f"><h1>Вход владельца</h1><p class="m">Это отдельный пароль администратора, не пароль от прайса.</p><input type="text" name="username" autocomplete="username" value="Владелец прайса" hidden><label>Пароль администратора<input id="p" type="password" autocomplete="current-password" autocapitalize="none" spellcheck="false" required></label><p class="d" id="e" role="alert">${esc(msg)}</p><button class="go">Войти</button></form>`;
  $("f").onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector("button");if(b.disabled)return;b.disabled=true;b.textContent="Проверяю…";
    try{a=(await api("login",{p:$("p").value})).a;try{localStorage.setItem("sz-admin",a)}catch{}await load()}
    catch(x){if(x.setup||x.old)setup();
      else{$("e").textContent=x.message;b.disabled=false;b.textContent="Войти"}}};
}
async function load(){S=await api("list");draw()}
function draw(){
  $("re").hidden=false;const w=q.toLowerCase(),L=S.users.filter(u=>(u.nick+" "+(u.note||"")).toLowerCase().includes(w));
  m.innerHTML=`${S.weak?`<div class="info warn"><p>Пароль администратора короткий. Он открывает пароли всех, поэтому смени ADMIN_PASSWORD на GitHub на 12 символов и длиннее, потом запусти «Выложить на Cloudflare».</p></div>`:""}<form id="add"><h1>Новый пользователь</h1><div class="two"><label>Ник<input name="n" maxlength="32" autocomplete="off" autocapitalize="none" required></label><label>Пароль<input name="p" maxlength="64" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Придумать самому"></label></div><label>Заметка для себя<input name="note" maxlength="80" autocomplete="off" placeholder="Например, друг из клана"></label><p class="m">Если пароль не вписать, он создастся сам.</p><button class="go">Добавить</button></form>
  <h2>Пользователи: ${S.users.length}</h2>${S.users.length>6?`<label>Поиск<input type="search" id="q" value="${esc(q)}"></label>`:""}
  <div id="ul">${L.map(u=>`<details class="usr" data-id="${u.id}" ${opened.has(u.id)?"open":""}><summary><b>${esc(u.nick)}</b><span class="${u.banned?"d":u.dev?"u":"m"}">${u.banned?"забанен":u.dev?pl(u.dev,"устройство","устройства","устройств"):""}</span><span class="m">${esc([u.note,ago(u.seen)].filter(Boolean).join(", "))}</span></summary><div class="box"><dl><dt>Пароль</dt><dd><code>${shown.has(u.id)?esc(u.pw??"не читается, задай новый"):"••••••••••"}</code></dd><dt>IP</dt><dd>${esc(u.ip||"неизвестен")}</dd><dt>Добавлен</dt><dd>${new Date(u.made).toLocaleDateString("ru-RU")}</dd></dl>
    <div class="act"><button data-x="show">${shown.has(u.id)?"Скрыть пароль":"Показать пароль"}</button><button data-x="copy">Скопировать доступ</button><button data-x="pass">Новый пароль</button><button data-x="note">Заметка</button>${u.dev?`<button data-x="out">Выйти везде</button>`:""}</div>
    <div class="act">${u.banned?`<button data-x="unban">Разбанить</button>`:`<button class="bad" data-x="ban">Забанить</button>`}<button class="bad" data-x="del">Удалить</button></div></div></details>`).join("")||`<div class="info"><p>${S.users.length?"Никого не нашлось.":"Пока никого нет. Добавь первого пользователя выше."}</p></div>`}</div>
  <h2>Бан по IP: ${S.bans.length}</h2>${S.bans.map(b=>`<div class="ban"><span>${esc(b.ip)}</span><button data-ip="${esc(b.ip)}">Снять</button><span class="m">${esc([b.note,new Date(b.at).toLocaleDateString("ru-RU")].filter(Boolean).join(", "))}</span></div>`).join("")}
  <form id="bi" class="gap"><label>IP-адрес<input name="ip" autocomplete="off" inputmode="text" placeholder="Например, 91.180.1.2" required></label><button>Забанить IP</button></form><p class="m gap">Мобильный интернет часто меняет IP, и один IP бывает у нескольких людей. Поэтому надёжнее банить вместе с аккаунтом. Твой IP сейчас: ${esc(S.ip)}.</p>
  <h2>Общий вход</h2><label class="sw"><input type="checkbox" id="sh" ${S.shared?"checked":""}>Пускать по общему нику и паролю</label><p class="m">Пока он включён, баны почти не работают: кто знает общий пароль, видит цены даже с забаненного IP, закрываются только живые лоты. Когда у всех будет свой ник, выключи.</p>
  <h2>Этот телефон</h2><button id="bye">Выйти</button>`;
}
function ask(title,html,buttons){return new Promise(done=>{dg.innerHTML=`<h2>${esc(title)}</h2>${html}<div class="act">${buttons.map(([t,v,c])=>`<button class="${c||""}" data-v="${v}">${t}</button>`).join("")}<button data-v="">${buttons.some(b=>b[2]==="bad")||html.includes("<label")?"Отмена":"Закрыть"}</button></div>`;let r="";dg.onclick=e=>{const b=e.target.closest("[data-v]");if(b){r=b.dataset.v;dg.close()}};dg.onclose=()=>done(r&&{v:r,t:dg.querySelector("input")?.value});dg.showModal()})}
const access=(n,p)=>`Прайс STALZONE: ${SITE}\nНик: ${n}\nПароль: ${p}`;
const copy=(n,p)=>(navigator.clipboard?.writeText(access(n,p))||Promise.reject()).then(()=>say("Скопировано: ссылка, ник и пароль."),()=>ask("Скопируй вручную",`<p class="raw">${esc(access(n,p))}</p>`,[]));
async function act(f,t){try{const r=await f();await load();if(t)say(t);return r}catch(x){say(x.message)}}
m.addEventListener("submit",async e=>{const f=e.target;if(f.id==="f")return;e.preventDefault();const b=f.querySelector("button:not([data-x])");b.disabled=true;
  if(f.id==="add"){const r=await act(()=>api("add",{n:f.n.value,p:f.p.value,note:f.note.value}));if(r?.p){const c=await ask("Готово, "+r.n+" добавлен",`<p>Пароль: <code>${esc(r.p)}</code></p><p class="m">Отправь ему ссылку, ник и пароль одним сообщением. Предупреди, что при входе сохраняется его IP.</p>`,[["Скопировать доступ","1","go"]]);if(c)copy(r.n,r.p)}else b.disabled=false}
  if(f.id==="bi"){await act(()=>api("banip",{ip:f.ip.value}),"IP забанен.");b.disabled=false}});
m.addEventListener("toggle",e=>{const id=+e.target.dataset?.id;if(id)e.target.open?opened.add(id):opened.delete(id)},true);
m.addEventListener("input",e=>{if(e.target.id!=="q")return;q=e.target.value;const p=e.target.selectionStart;draw();$("q").focus();$("q").setSelectionRange(p,p)});
m.addEventListener("change",async e=>{if(e.target.id!=="sh")return;const on=e.target.checked;if(!on&&!S.users.some(u=>!u.banned)&&!await ask("Точно выключить?","<p>Ни у кого ещё нет своего ника, поэтому на сайт никто не зайдёт, и ты тоже. Сначала добавь себя.</p>",[["Всё равно выключить","1","bad"]])){e.target.checked=true;return}
  act(()=>api("shared",{on}),on?"Общий вход включён. На сайте это появится в течение получаса.":"Общий вход выключен. Живые лоты по нему закрыты сразу, цены закроются в течение получаса.")});
m.addEventListener("click",async e=>{const b=e.target.closest("button");if(!b)return;if(b.id==="bye"){try{await api("bye")}catch{}forget();return login()}if(b.dataset.ip)return act(()=>api("unbanip",{ip:b.dataset.ip}),"Бан снят.");
  const x=b.dataset.x,u=x&&S.users.find(u=>u.id===+b.closest(".usr").dataset.id);if(!u)return;const id=u.id;
  if(x==="show"){shown.has(id)?shown.delete(id):shown.add(id);draw()}
  else if(x==="copy")u.pw?copy(u.nick,u.pw):say("Пароль не читается, задай новый.");
  else if(x==="pass"){const r=await ask("Новый пароль: "+u.nick,`<label>Пароль<input maxlength="64" autocomplete="off" autocapitalize="none" placeholder="Оставь пустым, создастся сам"></label><p class="m gap">Все его устройства выйдут, и надо будет войти заново.</p>`,[["Сменить","1","go"]]);if(r){const j=await act(()=>api("pass",{id,p:r.t}),"Пароль сменён.");if(j){shown.add(id);draw()}}}
  else if(x==="note"){const r=await ask("Заметка: "+u.nick,`<label>Текст<input maxlength="80" value="${esc(u.note)}"></label>`,[["Сохранить","1","go"]]);if(r)act(()=>api("note",{id,note:r.t}),"Сохранено.")}
  else if(x==="out")act(()=>api("out",{id}),"Все его устройства вышли.");
  else if(x==="unban")act(()=>api("unban",{id}),u.nick+" снова может войти.");
  else if(x==="ban"){const r=await ask("Забанить: "+u.nick,`<p>Он сразу выйдет на всех устройствах.${u.ip?` С баном по IP ${esc(u.ip)} оттуда нельзя будет войти и под другим ником.`:" IP ещё неизвестен, потому что он не заходил."}</p>`,[...(u.ip?[["Аккаунт и IP","ip","bad"]]:[]),["Только аккаунт","acc","bad"]]);if(r)act(()=>api("ban",{id,ip:r.v==="ip"}),u.nick+" забанен.")}
  else if(x==="del"){if(await ask("Удалить: "+u.nick,"<p>Доступ пропадёт сразу, вернуть запись нельзя. Можно будет добавить его заново.</p>",[["Удалить","1","bad"]]))act(()=>api("del",{id}),"Удалён.")}
});
$("re").onclick=()=>act(async()=>{},"Обновлено.");
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&S&&!dg.open&&!m.contains(document.activeElement))load().catch(()=>{})});
if(a)load().catch(x=>{if(a){m.innerHTML=`<div class="info"><p>${esc(x.message)}</p><button class="go" id="ag">Попробовать ещё раз</button></div>`;$("ag").onclick=()=>location.reload()}});else login();
navigator.serviceWorker?.register("sw.js").catch(()=>{});
// Установка отдельным приложением.
let inst=null;const inApp=()=>matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
function offer(){const b=$("ins");b.hidden=inApp();if(b.hidden)return;b.innerHTML=`<div class="info">${inst?`<p>Поставь «Доступы» отдельным приложением со своей иконкой.</p><button class="go" id="ib">Установить</button>`:/iPhone|iPad/.test(navigator.userAgent)?`<p>Чтобы поставить на iPhone: открой страницу в Safari, нажми «Поделиться», потом «На экран „Домой“».</p>`:`<p>Чтобы поставить отдельным приложением: открой эту страницу в Chrome, нажми ⋮ справа сверху и выбери «Установить приложение» или «Добавить на главный экран».</p>`}</div>`;
  if(inst)$("ib").onclick=async()=>{const x=inst;inst=null;x.prompt();await x.userChoice;offer()}}
addEventListener("beforeinstallprompt",e=>{e.preventDefault();inst=e;offer()});addEventListener("appinstalled",()=>{inst=null;$("ins").hidden=true;say("Готово, иконка «Доступы» на главном экране.")});offer();
