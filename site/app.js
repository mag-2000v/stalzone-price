"use strict";
const QN=["Обычное","Необычное","Особое","Редкое","Исключительное","Легендарное"],QC=["#c3cde6","#5fbf74","#2b74ee","#dc92f7","#ec4a40","#f0c04a"];
const ICON="https://raw.githubusercontent.com/EXBO-Studio/stalzone-database/main/global";
const $=i=>document.getElementById(i),main=$("main"),dlg=$("dlg");
const esc=s=>String(s).replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;").replace(/'/g,"&#39;");
const nf=(n,d=0)=>n.toLocaleString("ru-RU",{maximumFractionDigits:d});
const f=n=>nf(Math.round(n))+" ₽";
const sh=n=>{const a=Math.abs(n);return a>=999500?nf(n/1e6,a>=1e8?0:2)+" млн":a>=1e4?nf(Math.round(n/1e3))+" тыс.":nf(Math.round(n))};
const pc=n=>(n>0?"+":n<0?"−":"")+nf(Math.abs(Math.round(n)))+"%";
const pl=(n,a,b,c)=>{const x=n%100,y=n%10;return nf(n)+" "+(x>10&&x<20?c:y===1?a:y>1&&y<5?b:c)};
const low=t=>t.toLowerCase().replace(/ё/g,"е").replace(/[«»]/g,"");
const mem={get(k,d){try{return JSON.parse(localStorage.getItem("sz-"+k))??d}catch{return d}},set(k,v){try{localStorage.setItem("sz-"+k,JSON.stringify(v));return true}catch{return false}}};
const cls=n=>n>0?"u":n<0?"d":"";

// ---------- вход по нику и паролю ----------
// Когда вход включён, файлы с ценами зашифрованы (scripts/lock.mjs). Ключ получается из ника и пароля прямо на устройстве, сами они никуда не уходят.
const LOCK=document.querySelector('meta[name="lock"]')?.content==="1",root=document.documentElement;
let key=mem.get("key",null),locked=LOCK,gating=null;
const enc=t=>new TextEncoder().encode(t),bytes=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0)),sealed=t=>t.startsWith('{"lock"');
const shut=m=>Object.assign(new Error(m),{shut:true});
async function unbox(k,t){const b=bytes(t);return crypto.subtle.decrypt({name:"AES-GCM",iv:b.subarray(0,12)},await crypto.subtle.importKey("raw",k,"AES-GCM",false,["decrypt"]),b.subarray(12))}
// Запрос к серверу входа. Отказ сервера показываем на экране входа.
async function server(path,body){const r=await fetch(LIVE+path,{method:"POST",body:JSON.stringify(body)}),j=await r.json().catch(()=>({}));if(r.ok)return j;const m=j.error||"Сервер входа не ответил.";throw r.status===401||r.status===403?Object.assign(shut(m),{status:r.status}):Object.assign(new Error(m),{say:m})}
// key: {k,t} у общего входа или {s,n,u} у своего ника: s сессия, u ключи последних выпусков цен.
async function unlock(t,k=key){
  if(!sealed(t))return t;locked=true;if(!k)throw shut("");const j=JSON.parse(t);let f;
  if(k.k){if(!j.k)throw shut("Общий вход выключен, теперь у каждого свой ник. Нажми «Создать свой».");try{f=await unbox(bytes(k.k),j.k)}catch{throw shut("Ник или пароль сменился. Введи новые.")}}
  else{let u=k.u?.[j.e];if(!u){u=(await server("key",{s:k.s,e:[j.e]})).k[j.e];k.u=Object.fromEntries([...Object.entries(k.u||{}),[j.e,u]].slice(-4));if(k===key)mem.set("key",key)}
    try{f=await unbox(bytes(u),j.u)}catch{throw shut("Войди заново.")}}
  return new Response(new Blob([await unbox(f,j.d)]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
}
const pass=()=>!key?"":key.s?"s:"+key.s:key.t; // пропуск к живым лотам
function lose(m){key=null;try{localStorage.removeItem("sz-key")}catch{}window.caches?.delete("sz-data").catch(()=>{});gate(m).then(()=>refresh())}
async function derive(n,p){
  const tidy=x=>x.trim().normalize("NFKC"),salt="stalzone-price mag-2000v"+(n?" "+tidy(n).toLowerCase():"");
  const raw=await crypto.subtle.importKey("raw",enc(tidy(p)),"PBKDF2",false,["deriveBits"]);
  const k=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:enc(salt),iterations:6e5},raw,256))));
  return{k,t:[...new Uint8Array(await crypto.subtle.digest("SHA-256",enc("live "+k)))].map(x=>x.toString(16).padStart(2,"0")).join("")}; // t: пропуск к живым лотам
}
// Экран входа. Ждёт верные ник и пароль и запоминает на устройстве ключ, поэтому второй раз спрашивать не надо.
function gate(msg=""){
  return gating??=new Promise(done=>{
    root.classList.add("locked");dlg.open&&dlg.close();const g=document.createElement("form");g.id="gate";g.className="w";main.before(g);let timer=0,wake=null;
    const drop=()=>{clearTimeout(timer);if(wake)document.removeEventListener("visibilitychange",wake);wake=null;try{localStorage.removeItem("sz-wait")}catch{}};
    const boot=()=>fetch(BOOT).then(r=>r.ok?r.text():Promise.reject(new TypeError("HTTP "+r.status)));
    const enter=k=>{drop();key=k;mem.set("key",k);g.remove();root.classList.remove("locked");gating=null;scrollTo(0,0);done()};
    // Пароль, который человек придумал сам, на сервер не уходит: только хеш от PBKDF2.
    const proof=async k=>[...new Uint8Array(await crypto.subtle.digest("SHA-256",enc("user "+k.k)))].map(x=>x.toString(16).padStart(2,"0")).join("");
    const able=()=>{if(!window.crypto?.subtle||!window.DecompressionStream)throw new Error("old")};
    const why=x=>x.status===403||x.say?x.message:x.shut?"Ник или пароль не подошёл. Проверь язык клавиатуры, а в пароле ещё большие и маленькие буквы.":x.message==="old"?"Этот браузер слишком старый. Обнови его и попробуй снова.":"Нет связи. Проверь интернет и попробуй ещё раз.";
    const eye=()=>{$("ps").onchange=e=>{$("pw").type=e.target.checked?"text":"password"}};
    function signin(msg="",nick=""){
      g.innerHTML=`<h1>Вход</h1><p class="m">Введи ник и пароль один раз, дальше это устройство помнит вход. Забыл пароль? Попроси владельца сайта задать новый.</p><label>Ник<input id="nk" type="text" name="username" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="next" aria-describedby="pe"></label><label>Пароль<input id="pw" type="password" name="password" autocomplete="current-password" autocapitalize="off" spellcheck="false" enterkeyhint="go" aria-describedby="pe"></label><label class="ck"><input type="checkbox" id="ps">Показать пароль</label><p id="pe" class="d" role="alert"></p><button class="go">Войти</button><button type="button" id="mk">Нет доступа? Создать свой</button><p class="m">При входе под своим ником владелец сайта видит твой IP-адрес и время визита. Это нужно, чтобы закрывать доступ нарушителям.</p>`;
      const nk=$("nk"),pw=$("pw"),er=$("pe"),bt=g.querySelector(".go");er.textContent=msg;nk.value=nick;nk.focus();eye();$("mk").onclick=()=>make(nk.value);
      g.onsubmit=async e=>{
        e.preventDefault();if(bt.disabled)return;if(!nk.value.trim()){er.textContent="Введи ник.";return nk.focus()}if(!pw.value.trim()){er.textContent="Введи пароль.";return pw.focus()}
        bt.disabled=true;bt.textContent="Проверяю…";er.textContent="";
        try{
          able();const t=await boot(),j=sealed(t)?JSON.parse(t):{},n=nk.value,p=pw.value;let k=null,o=null;
          // Сначала пробуем общий вход: он проверяется прямо на устройстве. Не подошёл, тогда спрашиваем сервер.
          if(j.k||!j.u){k=await derive(j.nick?n:"",p);if(j.nick)o=k;try{await unlock(t,k)}catch(x){if(!x.shut||!j.u)throw x;k=null}}
          if(!k){
            const q={n,d:await proof(o||await derive(n,p)),e:[j.e]};let r=await server("login",q);if(r.p)r=await server("login",{...q,p}); // пароль, который выдал владелец, проверяет сервер
            if(r.wait){mem.set("wait",{s:r.s,n:r.n});return wait({s:r.s,n:r.n})}k={s:r.s,n:r.n,u:r.k};await unlock(t,k)}
          enter(k);
        }catch(x){er.textContent=why(x);bt.disabled=false;bt.textContent="Войти";pw.select();pw.focus()}
      };
    }
    // Заявка: человек сам придумывает ник и пароль, владелец подтверждает её в приложении «Доступы».
    function make(nick=""){
      g.innerHTML=`<h1>Создать доступ</h1><p class="m">Придумай ник и пароль. Владелец сайта получит заявку, и после его подтверждения цены откроются сами.</p><label>Ник<input id="nk" type="text" name="username" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="32" enterkeyhint="next" aria-describedby="pe"></label><label>Пароль, от 8 символов<input id="pw" type="password" name="password" autocomplete="new-password" autocapitalize="off" spellcheck="false" maxlength="64" enterkeyhint="next" aria-describedby="pe"></label><label class="ck"><input type="checkbox" id="ps">Показать пароль</label><label>Кто ты, чтобы владелец узнал<input id="wh" type="text" maxlength="80" autocomplete="off" enterkeyhint="send" placeholder="Например, ник в игре или в Discord"></label><p id="pe" class="d" role="alert"></p><button class="go">Отправить заявку</button><button type="button" id="mk">Уже есть ник, войти</button><p class="m">Владелец увидит ник, эту подпись, твой IP-адрес и время визитов. Пароль он не увидит. Не ставь тот же пароль, что в игре или в почте.</p>`;
      const nk=$("nk"),pw=$("pw"),er=$("pe"),bt=g.querySelector(".go");nk.value=nick;scrollTo(0,0);nk.focus();eye();$("mk").onclick=()=>signin("",nk.value);
      fetch(LIVE+"mode").then(r=>r.json()).then(j=>{if(j.reg===false&&bt.isConnected){er.textContent="Владелец сейчас не принимает заявки. Напиши ему напрямую.";bt.disabled=true}}).catch(()=>{});
      g.onsubmit=async e=>{
        e.preventDefault();if(bt.disabled)return;const n=nk.value.trim(),p=pw.value.trim();if(n.length<2){er.textContent="Ник нужен от 2 символов.";return nk.focus()}if(p.length<8){er.textContent="Пароль нужен от 8 символов.";return pw.focus()}if(low(p)===low(n)){er.textContent="Пароль не должен совпадать с ником.";return pw.focus()}
        bt.disabled=true;bt.textContent="Отправляю…";er.textContent="";
        try{able();const r=await server("register",{n,d:await proof(await derive(n,p)),note:$("wh").value});mem.set("wait",{s:r.s,n:r.n});wait({s:r.s,n:r.n})}
        catch(x){er.textContent=why(x);bt.disabled=false;bt.textContent="Отправить заявку"}
      };
    }
    // Ждём подтверждения: первые 5 минут спрашиваем каждые 15 секунд, потом раз в минуту.
    function wait(w){
      g.onsubmit=e=>e.preventDefault();g.innerHTML=`<h1>Заявка отправлена</h1><p>Ник: <b></b></p><p class="m">Напиши владельцу, что отправил её. Как только он подтвердит, цены откроются сами. Страницу можно закрыть, заявка не пропадёт.</p><p id="pe" role="status"></p><button type="button" class="go" id="ag">Проверить сейчас</button><button type="button" id="mk">Отменить заявку</button>`;
      g.querySelector("b").textContent=w.n;scrollTo(0,0);const er=$("pe"),t0=Date.now();let on=false;
      const next=()=>{clearTimeout(timer);timer=setTimeout(()=>document.hidden?next():ask(),Date.now()-t0<3e5?15e3:6e4)};
      const ask=async by=>{
        if(on)return;on=true;clearTimeout(timer);
        try{const r=await server("wait",{s:w.s,e:[]});if(!er.isConnected)return;if(r.wait){er.textContent=by?"Пока не подтверждена.":"";return next()}const t=await boot(),k={s:w.s,n:r.n,u:{}};await unlock(t,k);enter(k)}
        catch(x){if(!er.isConnected)return;if(x.shut){drop();signin(x.status===403?x.message:"Заявку отклонили, или она устарела. Можно отправить новую.",w.n)}else{er.textContent=by?why(x):"";next()}}
        finally{on=false}
      };
      wake=()=>document.hidden||ask();document.addEventListener("visibilitychange",wake);$("ag").onclick=()=>ask(true);$("mk").onclick=()=>{server("cancel",{s:w.s}).catch(()=>{});drop();signin("",w.n)};ask();
    }
    const w=mem.get("wait",null);w?.s&&!msg?wait(w):signin(msg);
  });
}
$("bye").onclick=async()=>{try{const r=await SW?.getRegistration();await(await r?.pushManager?.getSubscription())?.unsubscribe();mem.set("bell",{k:[],q:true,at:0})}catch{}if(key?.s)await server("logout",{s:key.s}).catch(()=>{});localStorage.removeItem("sz-key");try{await caches.delete("sz-data")}catch{}location.reload()};
// ---------- данные ----------
let info={items:[]},D=[],BY=new Map,LV=[0,15],hist=false,hasQ=false;
let fav=new Set(mem.get("fav",[])),deals=mem.get("deals",[]);
const st={price:{q:"",k:"Все",s:mem.get("ps","v"),lim:60},arts:{q:"",r:0,l:0,s:"v",lim:60},flip:{t:"top",w:"all",s:"p",lim:40,bud:"",min:10,n:5,k:"Все",sc:"",...mem.get("flip",{})}};
const vname=(k,d)=>{const[q,l]=k.split("_");return QN[q]+(d&&!isArt(d)?"":", +"+l)};
const vtag=(k,d)=>`<span class="q" style="--c:${QC[k[0]]}">${vname(k,d)}</span>`;
function load(j){
  info=j;D=j.items;BY=new Map(D.map(d=>[d.id,d]));const L=new Set([0,15]);({hist,hasQ}=prep(D));if(j.more)[hist,hasQ]=j.more;
  for(const d of D){d.en??=d.ru;d.z=low(d.ru)+" "+low(d.en);if(d.w){for(const k in d.w)L.add(+k.split("_")[1]);d.top=Object.entries(d.w).sort((a,b)=>b[1].n-a[1].n)[0]?.[0];d.sum=Object.values(d.w).reduce((s,v)=>s+v.n,0)}}
  LV=[...L].sort((a,b)=>a-b);addCat();
}
// Все остальные предметы игры: цены для них пока нет.
let CATALOG=[],X=[];
// Версии файлов: файл с той же версией берётся из памяти телефона без сети.
const FILES=Object.fromEntries((document.querySelector('meta[name="files"]')?.content||"").split(" ").filter(Boolean).map(x=>[x.split("?")[0],x])),ver=x=>FILES[x]||x;
const getJ=async(u,o)=>{const r=await fetch(u,o);if(!r.ok)throw new Error(u+" "+r.status);return JSON.parse(await unlock(await r.text()))};
function addCat(){X=[];for(const[path,ru,en]of CATALOG){const id=path.split("/").pop();if(BY.has(id))continue;const i="/icons/"+path+".png",d={id,i,ru,en:en||ru,k:catOf(id,i),p:0,n:0,b:0,none:true};d.z=low(ru)+" "+low(d.en);X.push(d);BY.set(id,d)}}
async function getCat(){try{CATALOG=await getJ(ver("catalog.json"));addCat();if(it)return;if(sec==="price"&&!main.contains(document.activeElement))section(sec,true);else if(sec==="price")list();const m=location.hash.match(/^#\/item\/([\w-]+)/);if(m&&BY.has(m[1]))route()}catch(e){console.error(e)}}
// ---------- графики ----------
const day=i=>new Date(Date.parse(info.updated)-(HD-1-i)*864e5).toLocaleDateString("ru-RU",{day:"numeric",month:"short",timeZone:"UTC"});
function spark(v,color="#9ab7ff",w=84,h=26){
  const p=stat(v).pts.filter(x=>x.i>=HD-14);if(p.length<3)return"";
  const a=Math.min(...p.map(x=>x.p)),b=Math.max(...p.map(x=>x.p)),X=i=>2+(i-HD+14)/13*(w-6),Y=y=>b===a?h/2:3+(b-y)/(b-a)*(h-6),e=p.at(-1);
  return`<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="M${p.map(x=>X(x.i).toFixed(1)+" "+Y(x.p).toFixed(1)).join("L")}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round"/><circle cx="${X(e.i)}" cy="${Y(e.p)}" r="2.5" fill="${color}"/></svg>`;
}
const LC=["#ffffff","#a9c2ff","#5f8bff","#2b57e6"];
function series(d,k,mode){
  const[q,l]=(k||"0_0").split("_").map(Number);
  if(mode==="one"){const v=get(d,k);return[{name:d.w?vname(k,d):d.ru,c:d.w?QC[q]:"#9ab7ff",v}]}
  const ks=Object.keys(d.w).filter(x=>{const[a,b]=x.split("_").map(Number);return mode==="q"?b===l:a===q}).filter(x=>stat(d.w[x]).ok);
  if(mode==="q")return ks.sort().map(x=>({name:QN[x[0]],c:QC[x[0]],v:d.w[x]}));
  return ks.sort((a,b)=>d.w[b].n-d.w[a].n).slice(0,4).sort((a,b)=>a.split("_")[1]-b.split("_")[1]).map((x,i)=>({name:"+"+x.split("_")[1],c:LC[i],v:d.w[x]}));
}
function chart(el,S,pct){
  const W=Math.max(280,el.clientWidth),H=230,l=58,r=pct?96:14,t=12,b=26;
  S=S.map(s=>{const p=stat(s.v).pts,base=med(p.slice(0,5).map(x=>x.p));return{...s,p:p.map(x=>({...x,y:pct?(x.p/base-1)*100:x.p}))}}).filter(s=>s.p.length);
  const all=S.flatMap(s=>s.p.map(x=>x.y));let lo=Math.min(...all),hi=Math.max(...all);if(pct){lo=Math.min(lo,0);hi=Math.max(hi,0)}
  const raw=(hi-lo||hi*.1||1)/3,e=10**Math.floor(Math.log10(raw)),step=[1,2,2.5,5,10].map(x=>x*e).find(x=>x>=raw);lo=Math.floor(lo/step)*step;hi=Math.ceil(hi/step)*step;if(hi===lo)hi=lo+step;
  const i0=Math.min(HD-14,...S.flatMap(s=>s.p.map(x=>x.i))),X=i=>l+(i-i0)/(HD-1-i0)*(W-l-r),Y=y=>t+(hi-y)/(hi-lo)*(H-t-b),lab=y=>pct?pc(y):sh(y);let g="";
  for(let y=lo;y<=hi+step/2;y+=step)g+=`<line x1="${l}" x2="${W-r}" y1="${Y(y)}" y2="${Y(y)}" stroke="${pct&&Math.abs(y)<step/2?"#4d68b0":"#182a5c"}"/><text x="${l-8}" y="${Y(y)+4}" text-anchor="end">${lab(y)}</text>`;
  for(const[i,a]of[[i0,"start"],[Math.round((i0+HD-1)/2),"middle"],[HD-1,"end"]])g+=`<text x="${X(i)}" y="${H-4}" text-anchor="${a}">${day(i)}</text>`;
  const o=S.length===1&&stat(S[0].v);if(!pct&&o&&o.ok)g+=`<rect x="${X(HD-14)}" width="${X(HD-1)-X(HD-14)}" y="${Y(o.hi)}" height="${Math.max(2,Y(o.lo)-Y(o.hi))}" fill="#2352f5" opacity=".28"/>`;
  for(const s of S){g+=`<path d="M${s.p.map(x=>X(x.i)+" "+Y(x.y)).join("L")}" fill="none" stroke="${s.c}" stroke-width="2" stroke-linejoin="round"/>`;const z=s.p.at(-1);g+=`<circle cx="${X(z.i)}" cy="${Y(z.y)}" r="4" fill="${s.c}" stroke="#040a1c" stroke-width="2"/>`}
  if(pct){const L=S.map(s=>({s,y:Y(s.p.at(-1).y)})).sort((a,b)=>a.y-b.y);for(let i=1;i<L.length;i++)L[i].y=Math.max(L[i].y,L[i-1].y+16);const over=L.length?L.at(-1).y-(H-b):0;if(over>0)for(let i=L.length-1,y=H-b;i>=0;i--,y-=16)L[i].y=Math.min(L[i].y,y);
    for(const{s,y}of L)g+=`<text x="${W-r+10}" y="${y+4}" style="fill:#eef3ff"><tspan fill="${s.c}">●</tspan> ${s.name.length>10?s.name.slice(0,9)+".":s.name}</text>`}
  el.innerHTML=`<svg height="${H}" viewBox="0 0 ${W} ${H}" role="img" tabindex="0" aria-label="${esc(S.map(s=>s.name+": от "+sh(Math.min(...s.p.map(x=>x.p)))+" до "+sh(Math.max(...s.p.map(x=>x.p)))).join("; "))}">${g}<line class="x" y1="${t}" y2="${H-b}" stroke="#9ab7ff" visibility="hidden"/></svg><div class="tt" hidden></div>`;
  const svg=el.firstChild,tt=el.lastChild,xl=svg.querySelector(".x"),days=[...new Set(S.flatMap(s=>s.p.map(x=>x.i)))].sort((a,b)=>a-b);let cur=days.length-1;
  const show=i=>{const d=days[i];if(d===undefined)return;cur=i;xl.setAttribute("x1",X(d));xl.setAttribute("x2",X(d));xl.setAttribute("visibility","visible");
    tt.innerHTML=`<b>${day(d)}</b>`+S.map(s=>{const x=s.p.find(q=>q.i===d);return x?`<br>${S.length>1?`<span style="color:${s.c}">●</span> ${s.name}: `:""}${sh(x.p)} ₽${pct?" ("+pc(x.y)+")":""}${S.length===1&&x.m?"<br>"+pl(x.m,"продажа","продажи","продаж"):""}`:""}).join("");
    tt.hidden=false;const w=tt.offsetWidth,k=X(d)*el.clientWidth/W;tt.style.left=(k+w+14>el.clientWidth?Math.max(0,k-w-10):k+10)+"px"};
  const hide=()=>{tt.hidden=true;xl.setAttribute("visibility","hidden")};
  const mv=ev=>{const x=(ev.clientX-svg.getBoundingClientRect().left)*W/svg.clientWidth;let j=0;days.forEach((d,i)=>{if(Math.abs(X(d)-x)<Math.abs(X(days[j])-x))j=i});show(j)};
  svg.addEventListener("pointermove",mv);svg.addEventListener("pointerdown",mv);svg.addEventListener("pointerleave",e=>e.pointerType==="mouse"&&hide());svg.addEventListener("focus",()=>svg.matches(":focus-visible")&&show(cur));svg.addEventListener("blur",hide);
  svg.addEventListener("keydown",ev=>{const s=ev.key==="ArrowLeft"?-1:ev.key==="ArrowRight"?1:0;if(s){ev.preventDefault();show(Math.max(0,Math.min(days.length-1,cur+s)))}});
}

// ---------- разделы ----------
const img=d=>`<img class="i" loading="lazy" alt="" src="ic/${esc(d.id)}.webp" data-i="${esc(d.i)}">`;
const link=(d,k)=>`data-open="${esc(d.id+(k?"/"+k:""))}"`;
const chips=(name,list,cur)=>`<div class="chips" role="group" aria-label="${name}">${list.map(([v,t,x])=>`<button data-chip="${esc(v)}" aria-pressed="${String(v)===String(cur)}" ${x||""}>${esc(t)}</button>`).join("")}</div>`;
const opts=(list,cur)=>list.map(([v,t])=>`<option value="${esc(v)}"${String(v)===String(cur)?" selected":""}>${esc(t)}</option>`).join("");
const ORDER=["Артефакты","Модули","Заточка артефактов","Оружие","Броня","Обвесы"],rankK=k=>ORDER.indexOf(k)<0?99:ORDER.indexOf(k);
const cats=(L=D)=>["Все",...[...new Set(L.map(d=>d.k))].sort((a,b)=>rankK(a)-rankK(b)||a.localeCompare(b,"ru"))];
const moreBtn=(n,lim)=>n>lim?`<button class="more" data-more>Показать ещё</button>`:"";
let sec="";

const perTxt=x=>x>=1?"≈"+nf(Math.round(x))+" в день":"≈"+nf(Math.max(1,Math.round(x*7)))+" в неделю";
// d.s: за сколько дней робот видит продажи. У ходовых вещей это меньше двух недель.
const span=s=>!s||s>=13?"за 2 недели":s>=1.5?"за "+pl(Math.round(s),"день","дня","дней"):"за "+pl(Math.max(1,Math.round(s*24)),"час","часа","часов");
const mins=t=>{const m=Math.max(0,Math.round((now()-t)/6e4));return m?m+" мин. назад":"только что"};
const age=()=>{if(liveOn())return`<p class="m"><span class="u">Лоты обновляются сами.</span> Самые ходовые ${pl(Math.min(202,Object.keys(live.items).length),"вещь","вещи","вещей")} раз в 1–2 минуты, следующие ${nf(Math.max(0,Object.keys(live.items).length-202))} раз в 10–15 минут. Чаще не даёт лимит игры.</p>`;const h=(now()-Date.parse(info.updated))/36e5;return h>1?`<p class="warn">Лоты собраны ${h<48?pl(Math.round(h),"час","часа","часов"):pl(Math.round(h/24),"день","дня","дней")} назад. Самые выгодные могли уже купить.</p>`:""};
const ageAll=()=>liveOn()?`<p class="m">Лоты ходовых вещей проверяются раз в 1–2 минуты, остальных при полном сборе цен. У свежих лотов написано, когда их проверили.</p>`:age();
const V={
price:{
  shell(){const s=st.price;return`<div class="head"><h1>За сколько продавать</h1><p>Нажми на предмет, увидишь цену и прибыль.</p></div>
<div class="ctl one"><input type="search" data-f="q" value="${esc(s.q)}" placeholder="Поиск: Морозец" aria-label="Поиск на русском или английском"><select data-f="s" aria-label="Сортировка">${opts([["v","Ходовые"],["a","По алфавиту"],["p","Дорогие"],["c","Выросли"],["d","Упали"]],s.s)}</select></div>
${chips("Категория",[...cats([...D,...X]).map(k=>[k,k]),["fav","Избранное"]],s.k)}<div id="out"></div>`},
  list(){const s=st.price,q=low(s.q.trim()),P=d=>d.w?Math.max(0,...Object.values(d.w).filter(v=>v.n>=3||v.e).map(v=>v.p)):d.p,Vv=d=>d.w&&d.sum?d.sum/(d.s||14):d.v||0,C=d=>d.w?chg(d,d.w[d.top]||{}):chg(d,d);
    const O={a:(a,b)=>a.z.localeCompare(b.z,"ru"),p:(a,b)=>P(b)-P(a),v:(a,b)=>Vv(b)-Vv(a),c:(a,b)=>(C(b)??-1e9)-(C(a)??-1e9),d:(a,b)=>(C(a)??1e9)-(C(b)??1e9)};
    const fit=d=>(s.k==="Все"||(s.k==="fav"?fav.has(d.id):d.k===s.k))&&d.z.includes(q),R=D.filter(fit).sort(O[s.s]),Z=X.filter(fit).sort(O.a);
    const open=q||s.all||s.k==="fav"||!R.length,rest=Z.length?open?`<h2 class="sub">Без цены: ${nf(Z.length)}</h2><p class="m">Эти предметы есть в игре, но цен на них у сайта пока нет. Часть из них на аукционе могут и не продавать.</p>`+Z.slice(0,s.lim).map(d=>`<button class="row" ${link(d)}>${img(d)}<b>${esc(d.ru)}</b><span class="r m">цены нет</span><span class="m">${esc(d.k)}</span></button>`).join("")+(Z.length>s.lim?`<button class="more" data-more>Показать ещё</button>`:""):`<button class="more" data-all>Показать предметы без цены: ${nf(Z.length)}</button>`:"";
    if(!R.length&&Z.length)return rest;
    if(!R.length)return s.k==="fav"&&!q?`<div class="empty"><p>Здесь будут предметы, за которыми ты следишь. Открой любой предмет и нажми на звезду.</p></div>`:`<div class="empty"><p>Ничего не найдено. Попробуй часть названия или категорию «Все».</p></div>`;
    return`<p class="m">С ценой: ${nf(R.length)}${Z.length?", без цены: "+nf(Z.length):""}</p>`+R.slice(0,s.lim).map(d=>{const c=C(d),sv=mixed(d)&&!d.w?"≈"+f(d.p):d.w?"от "+sh(Math.min(...Object.values(d.w).filter(v=>!v.lot).map(v=>v.p),Infinity)===Infinity?0:Math.min(...Object.values(d.w).filter(v=>!v.lot).map(v=>v.p)))+" ₽":d.p?f(d.p):"нет продаж";
      const t=d.w&&d.sum&&!d.src?pl(d.sum,"продажа","продажи","продаж")+" "+span(d.s):d.v?d.v<1?"реже 1 продажи в день":"≈"+nf(Math.round(d.v))+" в день":s.k==="Все"?d.k:"";
      return`<button class="row" ${link(d)}>${img(d)}<b>${esc(d.ru)}</b><span class="num">${sv}</span><span class="m">${t}</span><span class="r ${cls(c)}">${c==null?"":pc(c)+" за 7 дней"}</span></button>`}).join("")+moreBtn(R.length,s.lim)+(R.length>s.lim&&!q?"":rest)}
},
arts:{
  shell(){const s=st.arts;return`<div class="head"><h1>Как скачут артефакты</h1><p>Выбери редкость и заточку, потом нажми на артефакт.</p></div>
${chips("Редкость",QN.map((n,i)=>[i,n,`class="rq" style="--c:${QC[i]}"`]),s.r)}
<div class="ctl"><label>Заточка<select data-f="l">${opts(LV.map(l=>[l,"+"+l]),s.l)}</select></label><label>Сортировка<select data-f="s">${opts([["v","Чаще продаются"],...(hist?[["w","Сильнее скачут"],["c","Сильнее выросли"],["d","Сильнее упали"]]:[]),["p","Сначала дорогие"],["a","По алфавиту"]],s.s)}</select></label><input class="wide" type="search" data-f="q" value="${esc(s.q)}" placeholder="Поиск: Атом" aria-label="Поиск артефакта"></div>
${hist?"":`<p class="warn">Графиков колебаний пока нет: сайту нужны цены за каждый день. Они появятся после первого обновления с ключом игры. Сейчас видны средние цены и самые дешёвые лоты.</p>`}<div id="out"></div>`},
  list(){const s=st.arts,q=low(s.q.trim()),k=s.r+"_"+s.l,g=d=>d.w[k],c=d=>stat(g(d)).c;
    const O={a:(a,b)=>a.z.localeCompare(b.z,"ru"),p:(a,b)=>g(b).p-g(a).p,v:(a,b)=>perDay(b,g(b))-perDay(a,g(a)),w:(a,b)=>(stat(g(b)).sw??-1)-(stat(g(a)).sw??-1),c:(a,b)=>(c(b)??-1e9)-(c(a)??-1e9),d:(a,b)=>(c(a)??1e9)-(c(b)??1e9)};
    const R=D.filter(d=>isArt(d)&&d.w?.[k]&&d.z.includes(q)).sort(O[s.s]||O.v);
    if(!R.length)return`<div class="empty"><p>Для этой редкости и заточки ${q?"ничего не найдено":"продаж нет"}. Выбери другой вариант.</p></div>`;
    return`<p class="m">${vname(k)}. Артефактов: ${R.length}</p>`+R.slice(0,s.lim).map(d=>{const v=g(d),o=stat(v),sp=spark(v,QC[s.r],64,20);
      return`<button class="row" ${link(d,k)}>${img(d)}<b>${esc(d.ru)}</b><span class="num">${sh(v.p)} ₽</span><span class="m sp">${sp}${v.lot?"продаж не было":d.src?pl(v.n,"продажа","продажи","продаж"):perTxt(perDay(d,v))}</span><span class="r m">${o.ok?"скачет на "+o.sw+"%":v.b&&!v.lot?"лот от "+sh(v.b):""}</span></button>`}).join("")+moreBtn(R.length,s.lim)}
},
flip:{
  tabs(){return[["top","Топ"],["low","Ниже рынка"],...(hasQ?[["catch","Ловить дёшево"]]:[]),["up","Точить и продать"],["dip","Просели"],["peak","Подорожали"],["tips","Памятка"]]},
  shell(){const s=st.flip,T=this.tabs();if(!T.some(t=>t[0]===s.t))s.t="top";if(!cats().includes(s.k))s.k="Все";
    const H={top:"Лучшее для перекупа по прибыли, скорости продажи и надёжности цены. Выбери, сколько готов вложить в 1 шт.",low:"Лоты, которые дешевле обычной цены. Прибыль посчитана уже после комиссии 5%.",catch:"Предметы, у которых цена сильно гуляет в течение дня. Жди лот не дороже указанной суммы и продавай по обычной цене.",up:"Сколько остаётся на заточку, если купить +0 и продать заточенный. Если твоя заточка дешевле, точить выгодно.",dip:hist?"Дешевле своей обычной цены за 30 дней. Проверь, почему упало, прежде чем брать про запас.":"Подешевели за неделю на 10% и больше. Проверь, почему упало, прежде чем брать про запас.",peak:hist?"Дороже своей обычной цены за 30 дней. Если лежит в запасе, момент продать.":"Подорожали за неделю на 15% и больше. Если лежит в запасе, момент продать.",tips:""};
    return`<div class="head"><h1>Где заработать</h1></div>${chips("Способ",T,s.t)}${H[s.t]?`<p>${H[s.t]}</p>`:""}${s.t==="top"?`<div class="chips" role="group" aria-label="Сколько вложить">${WL.map(([v,t])=>`<button data-w="${v}" aria-pressed="${v===s.w}">${t}</button>`).join("")}</div>`:""}${s.t==="tips"||s.t==="top"?"":`<div class="ctl"><label>Бюджет на 1 шт., ₽<input type="number" min="0" inputmode="numeric" data-f="bud" value="${esc(s.bud)}" placeholder="Любой"></label>
${s.t==="up"?`<label>Моя заточка стоит, ₽<input type="number" min="0" inputmode="numeric" data-f="sc" value="${esc(s.sc)}" placeholder="Не знаю"></label>`:""}
${s.t==="low"||s.t==="catch"?`<label>Прибыль от<select data-f="min">${opts([5,10,20,30].map(x=>[x,x+"%"]),s.min)}</select></label>`:""}
<label>Продаж от<select data-f="n">${opts([3,5,10,30].map(x=>[x,x]),s.n)}</select></label>
${s.t==="up"?"":`<label>Категория<select data-f="k">${opts(cats().map(k=>[k,k]),s.k)}</select></label>`}
${s.t==="low"||s.t==="up"?`<label>Сначала<select data-f="s">${opts([["p","Больше прибыль, ₽"],["r","Больше прибыль, %"]],s.s)}</select></label>`:""}</div>`}<div id="out"></div>`},
  list(){const s=st.flip,bud=+s.bud||Infinity,m=s.min/100,N=+s.n;if(s.t==="tips")return tips();
    const all=[];for(const d of D){if(s.t!=="up"&&s.k!=="Все"&&d.k!==s.k)continue;if(d.w)for(const k in d.w)all.push([d,k,d.w[k]]);else all.push([d,"",d])}
    const ok=(d,k,v)=>v.p&&!v.lot&&cnt(d,v)>=N&&!/ошибочную|свойств|качества/.test(risk(d,k));
    const row=(d,k,cells,note,n="")=>`<button class="row deal" ${link(d,k)}>${img(d)}<b>${n}${esc(d.ru)}</b><span class="m">${[k?vtag(k,d):d.k,note].filter(Boolean).join("<br>")}</span><span class="t">${cells.map(([t,x,c])=>`<span>${t}<span class="num ${c||""}">${x}</span></span>`).join("")}</span></button>`;
    if(s.t==="top"){
      const on=liveOn(),{now,run}=topList(D,{w:s.w,hasQ,live:on});
      const none="<div class=\"empty\"><p>На эту сумму сейчас ничего подходящего нет. Попробуй другую.</p></div>",N=(x,i)=>`${i+1}. `;
      return`<section class="topb"><h2>Взять сейчас</h2><p class="m">Лот уже стоит дешевле обычной цены. Чем выше место, тем больше прибыль и тем быстрее продашь.</p>${now.length?age()+now.map((x,i)=>row(x.d,x.k,[["Лот стоит",sh(x.v.b)+" ₽"],["Продавай за",sh(x.v.p)+" ₽"],["Прибыль "+pc(x.r),"+"+sh(x.g)+" ₽","u"]],"продаётся "+perTxt(x.pd)+(on?`, <span class="u">лот проверен ${mins(x.d.bt)}</span>`:""),N(x,i))).join(""):on?age()+`<div class="empty"><p>Прямо сейчас выгодных лотов на эту сумму нет. Список обновится сам.</p></div>`:none}</section>
<section class="topb"><h2>Держать под присмотром</h2><p class="m">Ходовой товар: берут каждый день, цена за неделю почти не упала или выросла. Жди лот не дороже «Бери до», тогда заработаешь от 10% после комиссии. Цены указаны для предметов без заточки, если она не написана.</p>${run.length?run.map((x,i)=>row(x.d,x.k,[["Бери до",sh(x.buy)+" ₽"],["Продавай за",sh(x.v.p)+" ₽"],["Прибыль с 1 шт.","+"+sh(x.g)+" ₽","u"]],"продаётся "+perTxt(x.pd)+(x.c!=null&&Math.abs(x.c)>=5?`, <span class="${cls(x.c)}">${pc(x.c)} за неделю</span>`:"")+(x.sr?"<br>так дёшево "+Math.round(x.sr*100)+"% продаж":""),N(x,i))).join(""):none}</section>`;
    }
    let R=[],draw;
    if(s.t==="low"){
      R=all.filter(([d,k,v])=>ok(d,k,v)&&v.b&&v.b<=bud).map(([d,k,v])=>({d,k,v,g:v.p*NET-v.b,r:(v.p*NET/v.b-1)*100})).filter(x=>x.r>=s.min).sort((a,b)=>s.s==="r"?b.r-a.r:b.g-a.g);
      draw=x=>row(x.d,x.k,[["Лот стоит",sh(x.v.b)+" ₽"],["Обычно",sh(x.v.p)+" ₽"],["Прибыль "+pc(x.r),"+"+sh(x.g)+" ₽","u"]],x.r>=60?`<span class="warn">Слишком дёшево, проверь лот</span>`:fresh(x.d,now())?`<span class="u">лот проверен ${mins(x.d.bt)}</span>`:pl(cnt(x.d,x.v),"продажа","продажи","продаж")+" "+span(x.d.s));
    }else if(s.t==="catch"){
      R=all.filter(([d,k,v])=>ok(d,k,v)&&v.q).map(([d,k,v])=>{const buy=v.p*NET/(1+m),sr=share(v,buy);return{d,k,v,buy,sr,pd:perDay(d,v)*sr,g:v.p*NET-buy}}).filter(x=>x.buy<=bud&&x.sr>=.05&&x.pd>=.2).sort((a,b)=>b.g*Math.min(b.pd,10)-a.g*Math.min(a.pd,10));
      draw=x=>row(x.d,x.k,[["Бери до",sh(x.buy)+" ₽"],["Продавай за",sh(x.v.p)+" ₽"],["Прибыль с 1 шт.","+"+sh(x.g)+" ₽","u"]],"таких продаж "+perTxt(x.pd));
    }else if(s.t==="up"){
      const sc=+s.sc||0;
      for(const d of D)if(d.w)for(let q=0;q<6;q++){const a=d.w[q+"_0"];if(!a||a.lot||a.n<N||a.p>bud)continue;for(const l of LV){const b=d.w[q+"_"+l];if(l<5||!b||b.lot||b.n<N||risk(d,q+"_"+l).includes("ошибочную"))continue;const g=b.p*NET-a.p-sc;R.push({d,k:q+"_"+l,a,b,l,g,r:g/(a.p+sc)*100})}}
      R=R.filter(x=>x.g>0).sort((a,b)=>s.s==="r"?b.r-a.r:b.g-a.g);
      draw=x=>row(x.d,x.k,[["Купить +0",sh(x.a.p)+" ₽"],["Продать +"+x.l,sh(x.b.p)+" ₽"],[sc?"Прибыль":"Остаётся на заточку",(sc?"+":"")+sh(x.g)+" ₽","u"]],pl(x.b.n,"продажа","продажи","продаж")+" "+span(x.d.s));
    }else{
      const up=s.t==="peak";
      R=all.filter(([d,k,v])=>ok(d,k,v)&&v.p<=bud).map(([d,k,v])=>{const o=stat(v),c=o.norm?(v.p/o.norm-1)*100:hist?null:chg(d,v);return c==null?null:{d,k,v,c,nrm:o.norm||v.p/(1+c/100)}}).filter(x=>x&&(up?x.c>=15:x.c<=-10)).sort((a,b)=>up?b.c-a.c:a.c-b.c);
      draw=x=>row(x.d,x.k,[["Сейчас",sh(x.v.p)+" ₽"],[hist?"Обычно за 30 дней":"Неделю назад",sh(x.nrm)+" ₽"],["Разница",pc(x.c),up?"u":"d"]],risk(x.d,x.k)?`<span class="warn">${risk(x.d,x.k)}</span>`:"");
    }
    return R.length?(s.t==="low"?ageAll():"")+`<p class="m">Найдено: ${R.length}</p>`+R.slice(0,s.lim).map(draw).join("")+moreBtn(R.length,s.lim):`<div class="empty"><p>По таким условиям ничего нет. Подними бюджет или снизь требования к прибыли и числу продаж.</p></div>`}
},
deals:{
  shell(){return`<div class="head"><h1>Мои сделки</h1><p>Записывай покупки: сайт сам посчитает прибыль после комиссии. Записи хранятся только в этом браузере.</p></div><div id="out"></div>`},
  list(){if(!deals.length)return`<div class="empty"><p>Пока пусто. Открой предмет, впиши цену покупки и нажми «Добавить в мои сделки».</p><p><a href="#/flip">Посмотреть, что выгодно взять</a></p></div>`;
    const O=deals.filter(x=>!x.s),C=deals.filter(x=>x.s),now=x=>get(BY.get(x.id),x.k)?.p||0,inv=O.reduce((s,x)=>s+x.p*x.n,0),cur=O.reduce((s,x)=>s+(now(x)*NET-x.p)*x.n,0),done=C.reduce((s,x)=>s+(x.s*NET-x.p)*x.n,0);
    const card=x=>{const d=BY.get(x.id);if(!d)return`<div class="my"><p>Предмет больше не продаётся. <button data-del="${x.t}">Удалить</button></p></div>`;const p=x.s||now(x),g=(p*NET-x.p)*x.n;
      return`<div class="my"><div class="n">${img(d)}<div><b>${esc(d.ru)}</b><br><span class="m">${[x.k?vtag(x.k,d):"",x.n+" шт."].filter(Boolean).join(" ")}</span></div></div><div class="t"><span>Купил за<span class="num">${sh(x.p)} ₽</span></span><span>${x.s?"Продал за":"Сейчас"}<span class="num">${p?sh(p)+" ₽":"нет цены"}</span></span>${x.s?"":`<span>В ноль<span class="num">${sh(Math.ceil(x.p/NET))} ₽</span></span>`}<span>Прибыль<span class="num ${cls(g)}">${p?(g>0?"+":"")+sh(g)+" ₽":"нет"}</span></span></div><div class="act" style="margin:0">${x.s?"":`<form data-sale="${x.t}"><input type="number" min="1" inputmode="numeric" required aria-label="За сколько продал 1 шт., ₽" value="${now(x)||x.p}"><button>Продал за эту цену</button></form>`}<button ${link(d,x.k)}>Открыть</button><button data-del="${x.t}">Удалить</button></div></div>`};
    return`<div class="sum"><div><span class="m">Вложено сейчас</span><span class="num">${sh(inv)} ₽</span></div><div><span class="m">Если продать сейчас</span><span class="num ${cls(cur)}">${cur>0?"+":""}${sh(cur)} ₽</span></div><div><span class="m">Уже заработано</span><span class="num ${cls(done)}">${done>0?"+":""}${sh(done)} ₽</span></div></div>${O.map(card).join("")}${C.length?`<h2 style="margin-top:28px">Проданные</h2>${C.map(card).join("")}`:""}`}
}};
function tips(){
  const T=[["Считай от цены после комиссии","Купил за 1 000 000 ₽, значит в ноль выйдешь только с 1 052 632 ₽. Перепродажа с разницей меньше 10% почти ничего не даёт."],
  ["Смотри три самых дешёвых лота","Один лот может быть ошибкой или приманкой. Если второй и третий стоят почти так же, рынок и правда опустился."],
  ["Число продаж важнее процента","Прибыль 40% на вещи, которую берут раз в неделю, держит деньги дольше, чем 10% на вещи, которую берут каждый день."],
  ["Не вкладывай всё в один предмет","После патча цена может упасть за вечер. Раздели бюджет хотя бы на 3 или 4 разных предмета."],
  ["Заточка окупается не всегда","Сравни разницу между +0 и +15 со своими затратами в отсеке «Точить и продать». Если разница меньше, проще купить готовый."],
  ["Во время ивента жди перекосов","Награды из подарков выносят на аукцион все сразу. Такие вещи могут просесть, а то, что нужно для ивента, подорожать."]];
  let h="";const A=info.hours;
  if(A?.length===24){const off=-new Date().getTimezoneOffset()/60,L=Array.from({length:24},(_,i)=>A[((i-off)%24+24)%24|0]),mx=Math.max(...L),tot=L.reduce((a,b)=>a+b,0);let bi=0,bs=0;for(let i=0;i<24;i++){const s=L[i]+L[(i+1)%24]+L[(i+2)%24];if(s>bs){bs=s;bi=i}}
    h=`<div class="tip"><h3>Больше всего покупают с ${bi}:00 до ${(bi+3)%24}:00</h3><p>На эти 3 часа приходится ${Math.round(bs/tot*100)}% продаж. Время твоё, местное. Выставляй лот к этому времени, а дешёвые ищи, когда покупателей мало.</p><div class="hr" role="img" aria-label="Продажи по часам, больше всего с ${bi} до ${(bi+3)%24} часов">${L.map((x,i)=>`<i class="${(i-bi+24)%24<3?"top":""}" style="height:${x/mx*100}%" title="${i}:00, ${(x/tot*100).toFixed(1)}% продаж"></i>`).join("")}</div><div class="hl m"><span>0:00</span><span>6:00</span><span>12:00</span><span>18:00</span><span>23:00</span></div></div>`}
  return h+T.map(([a,b])=>`<div class="tip"><h3>${a}</h3><p>${b}</p></div>`).join("");
}
// ---------- установка на телефон ----------
let ask=null;const UA=navigator.userAgent,isIOS=/iPhone|iPad|iPod/.test(UA)||(/Mac/.test(UA)&&navigator.maxTouchPoints>1),installed=()=>!!window.desk||matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
// ---------- модули ----------
let M=null,mwait=null;
const loadMods=()=>mwait??=(async()=>{const s=document.createElement("script");s.src=ver("mods.js");const ok=new Promise((a,b)=>{s.onload=a;s.onerror=b});document.head.append(s);const[j]=await Promise.all([getJ(ver("mods.json")),ok]);M=j})().catch(e=>{mwait=null;throw e});
const modEf=(m,q)=>{const a=MODP[q],b=MODP[q+1],val=(e,p)=>e[1]+(e[2]-e[1])*p/190;return m[3].map(e=>{const x=val(e,a),y=val(e,b),dg=Math.abs(y)<1?2:1,n=z=>nf(Math.abs(z),dg);return`${e[0]} ${x<0?"−":"+"}${n(x)}…${n(y)}%`}).join(", ")};
st.mods={r:1,c:"marksman",qc:"",a:"hip_spread_pre"};
V.mods={
  shell(){return`<div class="head"><h1>Модули</h1><p>Сколько в среднем дают на аукционе за каждый плюс. Редкость модуля равна редкости его лучшего свойства.</p></div><div id="out"></div>`},
  list(){
    if(!M){loadMods().then(()=>sec==="mods"&&list(),()=>sec==="mods"&&($("out").innerHTML=`<div class="empty"><p>Цены модулей не загрузились. Проверь интернет и открой раздел ещё раз.</p></div>`));return`<p class="m">Загружаю цены модулей…</p>`}
    const s=st.mods,q=+s.r,mod=BY.get("1pyq"),core=BY.get("9yow"),pr=x=>"≈"+sh(+x.toPrecision(3))+" ₽",cell=(d,k)=>{const v=d?.w?.[k+"_0"];return v?.p?(v.e||d.id==="1pyq"?"≈":"")+sh(+v.p.toPrecision(3)):"нет"};
    const all=t=>MODS.filter(m=>m[2]===t).map(m=>{const x=M.mul[m[0]];return{m,k:x?.[0],n:x?.[1]||0}}).sort((a,b)=>(b.k??-1)-(a.k??-1));
    const dif=k=>{const d=Math.round((k-1)*100);return Math.abs(d)<4?"как средний":k>=2?"в "+nf(k,1)+" раза дороже среднего":(d>0?"дороже":"дешевле")+" среднего на "+Math.abs(d)+"%"};
    const rows=t=>all(t).map(({m,k,n})=>`<div class="row pl"><b>${m[1]}</b><span class="num">${k?pr(M.base[q]*k):"нет данных"}</span><span class="m">${modEf(m,q)}</span><span class="r m">${k?n<5?`<span class="warn">мало данных</span>`:dif(k):""}</span></div>`).join("");
    const suf=all(1).filter(x=>x.n>=8).map(x=>x.k),sd=suf.length>5?Math.round((Math.max(...suf)/Math.min(...suf)-1)*100):99;
    return`<div class="tb rt"><table><thead><tr><th>Редкость</th><th>Ядро, ₽</th><th>Модуль, ₽</th></tr></thead><tbody>${QN.map((n,i)=>`<tr${i===q?' class="on"':""}><td><span class="q" style="--c:${QC[i]}">${n}</span></td><td>${cell(core,i)}</td><td>${cell(mod,i)}</td></tr>`).join("")}</tbody></table></div>
<p class="m" style="margin-top:10px">Цены примерные. ${M.source==="api"?`Посчитано по ${pl(M.sales,"продаже","продажам","продажам")} на EU ${span(M.days)}.`:`Посчитано вечером 23 декабря по ${M.lots} лотам и ${M.sales} продажам на EU. Чтобы точнее сравнить плюсы между собой, добавлены ${M.other} цен с RU.`}</p>
<h2 class="sub">Цены по плюсам</h2>${chips("Редкость модуля",QN.map((n,i)=>[i,n,`class="rq" style="--c:${QC[i]}"`]),q)}
<h3 class="pt">Главный плюс</h3><p class="m">Последнее слово в названии модуля. От него цена зависит сильнее всего.</p>${rows(2)}
<h3 class="pt">Второй плюс</h3><p class="m">Первое слово в названии. Меняет цену меньше.</p>${rows(0)}
${sd<30?`<h3 class="pt">Минус</h3><p>Второе слово в названии. На цену почти не влияет: между самым удачным и самым неудачным минусом разница около ${sd}%.</p>`:`<h3 class="pt">Минус</h3>${rows(1)}`}
<h2 class="sub">Посчитать свой модуль</h2><div class="ctl"><label>Редкость модуля<select data-f="r">${opts(QN.map((n,i)=>[i,n]),q)}</select></label><label>Главный плюс<select data-f="c">${opts(MODS.filter(m=>m[2]===2).map(m=>[m[0],m[1]]).sort((a,b)=>a[1].localeCompare(b[1],"ru")),s.c)}</select></label><label>Его редкость<select data-f="qc">${opts([["","Как у модуля"],...QN.slice(0,q).map((n,i)=>[i,n]).reverse()],s.qc)}</select></label><label>Второй плюс<select data-f="a">${opts(MODS.filter(m=>m[2]===0).map(m=>[m[0],m[1]]).sort((a,b)=>a[1].localeCompare(b[1],"ru")),s.a)}</select></label></div><div class="big" id="mres" aria-live="polite">${this.res()}</div>`},
  res(){const s=st.mods,q=+s.r,qc=s.qc===""||+s.qc>q?q:+s.qc,p=modPrice(M,q,s.c,s.a,qc),k=Math.exp(M.sd),r=x=>sh(+x.toPrecision(2));
    return`<div><span class="m">Примерная цена</span><span class="num">≈${r(p)} ₽</span></div><div><span class="m">Обычно продают</span><span class="num wrap">от ${r(p/k)} до ${r(p*k)} ₽</span></div><div><span class="m">Тебе после комиссии 5%</span><span class="num">≈${r(p*NET)} ₽</span></div>`}
};
V.install={
  shell(){return`<div class="head"><h1>Прайс на телефон</h1><p>Ставится за пару секунд, места почти не занимает. Откроется своей иконкой и покажет последние цены даже без интернета.</p></div><div id="out"></div>`},
  list(){
    if(installed())return`<div class="empty"><p class="u">Приложение уже установлено, ты сейчас в нём.</p><p><a href="#/price">Открыть прайс</a></p></div>`;
    const steps=L=>`<ol class="steps">${L.map(x=>`<li>${x}</li>`).join("")}</ol>`;
    if(isIOS)return`<div class="empty"><h2>На iPhone</h2>${steps(["Открой эту страницу в Safari.","Нажми «Поделиться»: квадрат со стрелкой вверх.","Выбери «На экран „Домой“» и нажми «Добавить»."])}</div>${linkBox()}`;
    return`<div class="empty">${ask?`<button class="go inst" data-install>Установить</button><p class="m">Телефон спросит ещё раз, нажми «Установить».</p>`:`<h2>На Android</h2>${steps(["Открой эту страницу в Chrome. В Telegram и других приложениях кнопки установки нет.","Если вверху не появилась кнопка «Установить», нажми меню с тремя точками справа сверху.","Выбери «Установить приложение» или «Добавить на главный экран»."])}`}</div>${linkBox()}`}
};
const linkBox=()=>`<div class="act"><button data-link>Скопировать ссылку</button></div><p class="m">Открой её в браузере телефона или отправь другу.</p><p id="lm" class="m" role="status"></p>`;
const banner=()=>{$("inst").hidden=installed()||sec==="install"||mem.get("noinst",false)||!matchMedia("(max-width:759px)").matches};
addEventListener("beforeinstallprompt",e=>{e.preventDefault();ask=e;if(sec==="install")list()});
addEventListener("appinstalled",()=>{ask=null;$("inst").hidden=true;if(sec==="install")$("out").innerHTML=`<div class="empty"><p class="u">Готово. Иконка «Прайс SZ» появится на главном экране.</p></div>`});
$("inst").addEventListener("click",e=>{if(e.target.closest("[data-noinst]")){mem.set("noinst",true);$("inst").hidden=true}});
// ---------- программа для ПК ----------
const DK=window.desk;let deskKey=false,deskOff=false;
if(DK){
  const b=document.createElement("div");b.className="desk";b.innerHTML='<button data-top aria-pressed="false">Поверх игры</button><button data-set>Настройки</button>';document.querySelector(".bar").append(b);$("tophone").hidden=true;
  b.addEventListener("click",e=>{const t=e.target.closest("button");if(t)t.dataset.top!==undefined?DK.top():DK.settings()});
  DK.onState(s=>{deskKey=s.key;deskOff=s.notify===false;b.firstChild.setAttribute("aria-pressed",s.top)});
  DK.onLive(j=>{try{gotLive(JSON.parse(j))}catch(e){console.error(e)}});
  DK.onOpen(h=>{location.hash=/^#\//.test(h)?h:"#/item/"+h});
}
// Эти разделы грузятся, только когда их открыли, чтобы прайс открывался так же быстро.
const LAZY={when:"when.js",players:"players.js",clans:"players.js",auc:"auc.js",build:"build.js",more:"tools.js",donate:"tools.js",tree:"tools.js",snow:"tools.js",map:"tools.js",snake:"snake.js"},loads={};
const lazy=f=>loads[f]??=new Promise((a,b)=>{const s=document.createElement("script");s.src=ver(f);s.onload=a;s.onerror=()=>{loads[f]=null;s.remove();b(new Error(f))};document.head.append(s)});
const list=()=>{if(V[sec]?.list)$("out").innerHTML=V[sec].list()};
function section(s,force){
  if(s===sec&&!force)return;const y=s!==sec,to=y&&nav==="traverse"?ys[s]||0:0;if(y){if(sec)ys[sec]=scrollY;V[sec]?.stop?.()}sec=s;document.documentElement.dataset.sec=s;const own=document.querySelector(`nav a[data-s="${s}"]`);
  document.querySelectorAll("nav a").forEach(a=>{a===own?a.setAttribute("aria-current","page"):a.removeAttribute("aria-current");a.classList.toggle("on",a.dataset.s==="more"&&(!own||own.classList.contains("wide")))});
  if(!V[s]){main.innerHTML='<div class="empty"><p>Открываю…</p></div>';scrollTo(0,0);lazy(LAZY[s]).then(()=>sec===s&&section(s,true),()=>{if(sec===s)main.innerHTML='<div class="empty"><p>Раздел не загрузился. Проверь интернет.</p><button class="go" data-again>Загрузить снова</button></div>'});return}
  main.innerHTML=V[s].shell();list();V[s].start?.();if(y){scrollTo(0,to);if(to)requestAnimationFrame(()=>scrollTo(0,to))}banner();getLive();
}

// ---------- карточка предмета ----------
let it=null; // {d,k,mode,buy,sell,cnt}
const STAR='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.8 5.9 6.2.8-4.5 4.4 1.1 6.3L12 17.3 6.4 20.4l1.1-6.3L3 9.7l6.2-.8z"/></svg>',XX='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>';
function matrix(d,cur){
  const L=[...new Set([...(isArt(d)?[0,15]:[]),...Object.keys(d.w).map(k=>+k.split("_")[1])])].sort((a,b)=>a-b);
  return`<div class="mx"><table><thead><tr><th></th>${L.map(l=>`<th scope="col">${isArt(d)?"+"+l:"Цена"}</th>`).join("")}</tr></thead><tbody>${QN.map((n,q)=>`<tr><th scope="row"><span class="q" style="--c:${QC[q]}">${n}</span></th>${L.map(l=>{const k=q+"_"+l,v=d.w[k];if(!v)return`<td><span class="none">нет</span></td>`;const o=stat(v);
    return`<td><button data-v="${k}" aria-pressed="${k===cur}"><span class="num">${sh(v.p)}</span>${o.ok?spark(v,k===cur?"#fff":QC[q],72,20)+`<small>скачет ${o.sw}%</small>`:`<small${/ошибочную/.test(risk(d,k))||odd(d,q,l,v)?' class="warn">странная цена':">"+(v.lot?"только лот":v.e?"по лотам: "+v.o:d.src?perTxt(v.n/14):pl(v.n,"продажа","продажи","продаж"))}</small>`}</button></td>`}).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function card(s){
  const draw=h=>{if(s)put(dlg,h);else dlg.innerHTML=h}; // s как в repaint: меняем только цифры
  const{d,k}=it,v=get(d,k),o=stat(v||{}),w=risk(d,k),c=v?chg(d,v):null,multi=m=>d.w&&v&&series(d,k,m).length>1;
  if(d.none){draw(`<div class="dh">${img(d)}<h2 id="dt">${esc(d.ru)}</h2><button data-fav aria-pressed="${fav.has(d.id)}" aria-label="В избранное">${STAR}</button><button data-x aria-label="Закрыть">${XX}</button></div><div class="db"><section><h3>Цены пока нет</h3><p>${d.k}${d.en!==d.ru?", "+esc(d.en):""}</p><p class="m">Сайт ещё не видел продаж этого предмета. Как только его продадут на аукционе, цена появится здесь сама.</p><div class="act"><button data-lots>Все лоты сейчас</button><button data-copy>Скопировать название</button></div><p id="msg" class="m" role="status" style="margin:10px 0 0"></p></section></div>`);return}
  const graph=o.pts.length>=3;if(!graph||(it.mode!=="one"&&!multi(it.mode)))it.mode="one";
  draw(`<div class="dh">${img(d)}<h2 id="dt">${esc(d.ru)}</h2><button data-fav aria-pressed="${fav.has(d.id)}" aria-label="В избранное">${STAR}</button><button data-x aria-label="Закрыть">${XX}</button></div><div class="db">
${d.w?`<section><h3>${isArt(d)?"Редкость и заточка":"Редкость"}</h3>${matrix(d,k)}</section>`:""}
${v?`<section><h3>${d.w?vname(k,d):"Цена"}</h3><div class="big"><div><span class="m">Обычная цена</span><span class="num">${f(v.p)}</span></div><div><span class="m">Продать быстро, −5%</span><span class="num">${f(v.p*.95)}</span></div>${v.b&&!v.lot?`<div><span class="m">Самый дешёвый лот${fresh(d,now())?", "+mins(d.bt):""}</span><span class="num">${f(v.b)}</span></div>`:""}${o.ok?`<div><span class="m">Гуляет за 2 недели</span><span class="num wrap">от ${sh(o.lo)} до ${sh(o.hi)} ₽</span></div>`:""}${c!=null?`<div><span class="m">За неделю</span><span class="num ${cls(c)}">${pc(c)}</span></div>`:""}<div><span class="m">${v.e?"Продаётся, все редкости":"Продаётся"}</span><span class="num">${v.lot?"нет продаж":(x=>x>=1?"≈"+nf(Math.round(x))+" в день":x*7>=1?"≈"+Math.round(x*7)+" в неделю":x>0?"реже раза в неделю":"неизвестно")(v.e?d.v||0:perDay(d,v))}</span></div></div>${w?`<p class="warn" style="margin:12px 0 0">${w}</p>`:""}${/^(1pyq|9yow)$/.test(d.id)?`<p style="margin:12px 0 0"><a href="#/mods">Сколько дают за каждый плюс модуля</a></p>`:""}${d.src?`<p class="m" style="margin:12px 0 0">Цена на вечер 23 декабря, источник: ${esc(d.src)}.</p>`:""}</section>
<section><h3>Колебания цены</h3>${graph?`${multi("q")||multi("l")?`<div class="seg"><button data-mode="one" aria-pressed="${it.mode==="one"}">Цена</button>${multi("q")?`<button data-mode="q" aria-pressed="${it.mode==="q"}">Все редкости${isArt(d)?" на +"+k.split("_")[1]:""}</button>`:""}${multi("l")?`<button data-mode="l" aria-pressed="${it.mode==="l"}">Разная заточка</button>`:""}</div>`:""}<div class="ch" id="ch"></div><p class="m" style="margin-top:8px">${it.mode==="one"?o.ok?"Синяя полоса показывает, где цена держалась чаще всего за 2 недели.":"":"Насколько цена ушла от своего уровня в начале графика."}</p>${table()}`:`<p class="m">Графика пока нет: сайту нужны цены за каждый день. ${info.source==="api"?d.s<5?"Эту вещь покупают очень часто, поэтому видны только продажи "+span(d.s)+". История копится, график появится через несколько дней.":"Продаж этого варианта было слишком мало.":"Он появится после первого обновления с ключом игры."}</p>`}</section>
<section><h3>Посчитать перекуп</h3><p class="m">Бери не дороже, чтобы заработать:</p><div class="buy">${[5,10,20].map(m=>{const x=Math.floor(v.p*NET/(1+m/100)),s=v.q?share(v,x):null;return`<button data-buy="${x}">${m}% прибыли<span class="num">${sh(x)} ₽</span>${s===null?"":`<span>${s<.05?"почти не бывает":"так дёшево "+Math.round(s*100)+"% продаж"}</span>`}</button>`}).join("")}</div>
<div class="ctl"><label>Куплю за 1 шт., ₽<input id="cb" type="number" min="0" inputmode="numeric" value="${it.buy}"></label><label>Продам за 1 шт., ₽<input id="cs" type="number" min="0" inputmode="numeric" value="${it.sell}"></label><label>Количество<input id="cn" type="number" min="1" inputmode="numeric" value="${it.cnt}"></label></div><div class="big" id="res" aria-live="polite"></div>
<div class="act"><button class="go" data-add>Добавить в мои сделки</button><button data-lots>Все лоты сейчас</button><button data-copy>Скопировать название</button></div><p id="msg" class="m" role="status" style="margin:10px 0 0"></p></section>${sharp(d,k)}`:`<p class="warn">Для этого варианта продаж нет. Выбери другой в таблице.</p>`}</div>`);
  if(v&&s!==1){calc();if(graph)chart($("ch"),series(d,k,it.mode),it.mode!=="one")}
}
function table(){const S=series(it.d,it.k,it.mode),I=[...new Set(S.flatMap(s=>stat(s.v).pts.map(p=>p.i)))].sort((a,b)=>b-a);return`<details><summary>Показать числами</summary><div class="tb"><table><thead><tr><th>День</th>${S.map(s=>`<th>${S.length>1?s.name:"Цена, ₽"}</th>`).join("")}${S.length===1?"<th>Продаж</th>":""}</tr></thead><tbody>${I.map(i=>`<tr><td>${day(i)}</td>${S.map(s=>`<td>${s.v.h[i]?nf(s.v.h[i]):""}</td>`).join("")}${S.length===1?`<td>${S[0].v.m?.[i]||""}</td>`:""}</tr>`).join("")}</tbody></table></div></details>`}
function sharp(d,k){if(!d.w)return"";const q=k.split("_")[0],a=d.w[q+"_0"];if(!a||a.lot)return"";const R=Object.keys(d.w).filter(x=>x[0]===q&&!x.endsWith("_0")&&!d.w[x].lot).sort((x,y)=>x.split("_")[1]-y.split("_")[1]);if(!R.length)return"";
  return`<section><h3>Стоит ли точить</h3><p class="m">${QN[q]}: сколько остаётся на заточку, если купить +0 за ${sh(a.p)} ₽ и продать заточенный, уже после комиссии.</p><div class="tb"><table><thead><tr><th>Заточка</th><th>Цена, ₽</th><th>Остаётся на заточку, ₽</th></tr></thead><tbody>${R.map(x=>{const b=d.w[x],g=b.p*NET-a.p;return`<tr><td>+${x.split("_")[1]}${b.n<3?` <span class="warn">мало продаж</span>`:""}</td><td>${sh(b.p)}</td><td class="${cls(g)}">${g>0?sh(g):"в минус "+sh(-g)}</td></tr>`}).join("")}</tbody></table></div></section>`}
function calc(){const b=it.buy,s=it.sell,n=it.cnt,g=(s*NET-b)*n;$("res").innerHTML=`<div><span class="m">Прибыль после 5%</span><span class="num ${cls(g)}">${g>0?"+":""}${f(g)}</span></div><div><span class="m">Это от вложенного</span><span class="num ${cls(g)}">${b>0?pc((s*NET/b-1)*100):"нет цены"}</span></div><div><span class="m">В ноль, если продать за</span><span class="num">${f(Math.ceil(b/NET))}</span></div>`}
function fill(){const v=get(it.d,it.k);if(!v)return;it.sell=v.p;it.buy=v.b&&v.b<v.p*NET?v.b:Math.floor(v.p*NET/1.1);it.cnt=1}
let from=false;
function openItem(id,k){const d=BY.get(id);if(!d)return closeItem();if(d.w&&!d.w[k])k=d.top;if(!d.w)k="";mem.set("seen",[id,...mem.get("seen",[]).filter(x=>x!==id)].slice(0,12));const same=it&&it.d.id===id&&dlg.open;it={d,k,mode:same?it.mode:"one"};fill();const y=dlg.scrollTop,mx=dlg.querySelector(".mx")?.scrollLeft;card();if(!dlg.open)dlg.showModal();dlg.scrollTop=same?y:0;if(same&&mx!==undefined)dlg.querySelector(".mx").scrollLeft=mx;document.documentElement.style.overflow="hidden"}
function closeItem(){it=null;document.documentElement.style.overflow="";if(dlg.open)dlg.close()}
const leave=()=>{if(from){from=false;history.back()}else location.hash="#/"+(sec||"price")};
// Кнопка «Назад» возвращает на то же место списка, а переход по меню открывает раздел сверху.
const ys={};let nav="";window.navigation?.addEventListener("navigate",e=>{nav=e.navigationType});try{history.scrollRestoration="manual"}catch{}
window.wentBack=()=>nav==="traverse";
function route(){if(fnd.open)fnd.close();const[a,b,c]=location.hash.replace(/^#\/?/,"").split("/");if(a==="item"){if(!sec)section(BY.get(b)?.w?"arts":"price");openItem(b,c)}else{closeItem();from=false;if(sec===a&&V[a]?.path)V[a].path(b,c);else section(V[a]||LAZY[a]?a:"price")}}

// ---------- общий поиск ----------
// Ищет сразу по предметам и разделам, открывается кнопкой в шапке или клавишами Ctrl+K и /.
const PLACES=[["price","Прайс","цены продать"],["arts","Артефакты","арты редкость"],["flip","Перекуп","топ выгодные лоты"],["auc","Аукцион","лоты"],["when","Бури и выбросы","таймер буря выброс уведомления"],["players","Игроки","игрок статистика ник профиль"],["clans","Кланы","клан сила рейтинг"],["build","Калькулятор сборок","сборка сборки билд броня контейнер"],["mods","Модули","модуль ядро ядра"],["deals","Мои сделки","прибыль"],["donate","Калькулятор доната","сталкоины"],["tree","Ёлочка и подарки","игрушки елка"],["snow","Помощник для Снеговика","снеговик турбовик кейсы"],["map","Карта Зоны","карта тайник тайники"],["snake","Змейка","игра"],["install","Установить на телефон","приложение"]];
const fnd=document.createElement("dialog");fnd.id="fnd";fnd.setAttribute("aria-label","Поиск");fnd.innerHTML=`<div class="fh"><input type="search" id="fq" placeholder="Предмет, раздел или ник" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"><button data-x aria-label="Закрыть">${XX}</button></div><div id="fr"></div>`;document.body.append(fnd);
const seen=()=>mem.get("seen",[]);
function hunt(){
  const q=low($("fq").value.trim()),R=[],item=d=>`<a class="row" href="#/item/${d.id}">${img(d)}<b>${esc(d.ru)}</b><span class="num">${d.w||!d.p?"":sh(d.p)+" ₽"}</span><span class="m">${esc(d.k)}</span></a>`,place=p=>`<a class="pc" href="#/${p[0]}">${p[1]}</a>`;
  if(!q){const L=seen().map(id=>BY.get(id)).filter(Boolean).slice(0,8);R.push(L.length?`<h3>Недавно открывал</h3>${L.map(item).join("")}`:"",`<h3>Разделы</h3><div class="pcs">${PLACES.map(place).join("")}</div>`)}
  else{const P=PLACES.filter(p=>low(p[1]+" "+p[2]).includes(q)),v=d=>d.w?d.sum||0:(d.v||0)*14,I=[...D,...X].filter(d=>d.z.includes(q)).sort((a,b)=>(low(b.ru).startsWith(q)-low(a.ru).startsWith(q))||v(b)-v(a)).slice(0,25),n=$("fq").value.trim();
    if(P.length)R.push(`<div class="pcs">${P.map(place).join("")}</div>`);R.push(I.map(item).join(""));if(/^[\p{L}\p{N}_.-]{2,32}$/u.test(n))R.push(`<a class="row pl" href="#/players/${encodeURIComponent(n)}"><b>Найти игрока «${esc(n)}»</b><span class="m">Статистика на EU, нужен точный ник</span></a>`);if(!P.length&&!I.length)R.unshift('<p class="empty">Предметов и разделов с таким названием нет.</p>')}
  $("fr").innerHTML=R.join("");$("fr").scrollTop=0;
}
function openFind(){if(gating||fnd.open)return;if(dlg.open)closeItem();$("fq").value="";hunt();document.documentElement.style.overflow="hidden";fnd.showModal();$("fq").focus()}
fnd.addEventListener("close",()=>{if(!dlg.open)document.documentElement.style.overflow=""});
$("fb").onclick=openFind;$("fq").oninput=hunt;fnd.addEventListener("click",e=>{if(e.target===fnd||e.target.closest("[data-x]"))fnd.close();else if(e.target.closest("a"))fnd.close()});
$("fq").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();$("fr").querySelector("a.row,a.pc")?.click()}});
addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.code==="KeyK"||(e.key==="/"&&!/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName))){e.preventDefault();openFind()}});
const upb=$("up");addEventListener("scroll",()=>{upb.hidden=scrollY<1400},{passive:true});upb.onclick=()=>scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"});

// ---------- события ----------
addEventListener("hashchange",route);
// Нет маленькой иконки (новый предмет): берём большую из базы EXBO.
document.addEventListener("error",e=>{const t=e.target;if(!t.classList?.contains("i"))return;const i=t.dataset.i;delete t.dataset.i;t.dataset.s??=t.getAttribute("src");if(i&&!i.includes("/x/"))t.src=ICON+i;else t.removeAttribute("src")},true);
document.addEventListener("click",x=>{if(x.target.closest("[data-again]"))return location.reload();const o=x.target.closest("[data-open]");if(o){from=!dlg.open;location.hash="#/item/"+o.dataset.open}});
// Разделы из отдельных файлов обрабатывают свои нажатия сами.
for(const t of["click","input","change","submit"])main.addEventListener(t,x=>V[sec]?.on?.(x));
main.addEventListener("click",x=>{const b=x.target.closest("button");if(!b||V[sec]?.on)return;const s=st[sec];
  if(b.dataset.install!==undefined){const a=ask;ask=null;a?.prompt();a?.userChoice.then(()=>sec==="install"&&!installed()&&list());return}
  if(b.dataset.link!==undefined){const u=location.origin+location.pathname+"#/install";(navigator.clipboard?.writeText(u)||Promise.reject()).then(()=>$("lm").textContent="Ссылка скопирована.",()=>$("lm").textContent=u);return}
  if(b.dataset.chip!==undefined){if(sec==="price")s.k=b.dataset.chip;if(sec==="arts"||sec==="mods")s.r=+b.dataset.chip;if(sec==="flip")s.t=b.dataset.chip;s.lim=60;const sl=main.querySelector(".chips").scrollLeft,sy=scrollY;section(sec,true);if(sec==="mods")scrollTo(0,sy);main.querySelector(".chips").scrollLeft=sl;main.querySelector(`[data-chip="${CSS.escape(b.dataset.chip)}"]`)?.focus({preventScroll:true})}
  else if(b.dataset.w){s.w=b.dataset.w;b.parentNode.querySelectorAll("button").forEach(z=>z.setAttribute("aria-pressed",z===b));list()}
  else if(b.dataset.all!==undefined){s.all=true;list()}
  else if(b.dataset.more!==undefined){s.lim+=60;list()}
  else if(b.dataset.del){deals=deals.filter(d=>String(d.t)!==b.dataset.del);mem.set("deals",deals);list()}
});
main.addEventListener("submit",x=>{x.preventDefault();if(V[sec]?.on)return;const f=x.target,d=deals.find(d=>String(d.t)===f.dataset.sale),n=+f.elements[0].value;if(d&&n>0){d.s=n;mem.set("deals",deals);list()}});
main.addEventListener("input",x=>{const k=x.target.dataset.f;if(!k||V[sec]?.on)return;const s=st[sec];s[k]=x.target.value;s.lim=60;if(sec==="mods"){if(k==="r"){list();main.querySelector('[data-f="r"]')?.focus({preventScroll:true})}else $("mres").innerHTML=V.mods.res();return}if(sec==="price"&&k==="s")mem.set("ps",s.s);if(sec==="flip")mem.set("flip",{bud:s.bud,min:s.min,n:s.n,k:s.k,sc:s.sc});list()});
dlg.addEventListener("cancel",x=>{x.preventDefault();leave()});
dlg.addEventListener("click",x=>{if(x.target===dlg)return leave();const b=x.target.closest("button");if(!b||!it)return;const z=b.dataset;
  if(z.x!==undefined)leave();
  else if(z.lots!==undefined){from=false;location.hash="#/auc/"+it.d.id}
  else if(z.v){history.replaceState(null,"","#/item/"+it.d.id+"/"+z.v);openItem(it.d.id,z.v);dlg.querySelector(`[data-v="${z.v}"]`)?.focus({preventScroll:true})}
  else if(z.mode){it.mode=z.mode;const y=dlg.scrollTop;card();dlg.scrollTop=y;dlg.querySelector(`[data-mode="${z.mode}"]`)?.focus({preventScroll:true})}
  else if(z.buy){it.buy=+z.buy;$("cb").value=it.buy;calc()}
  else if(z.fav!==undefined){const i=it.d.id;fav.has(i)?fav.delete(i):fav.add(i);mem.set("fav",[...fav]);b.setAttribute("aria-pressed",fav.has(i));if(sec==="price")list()}
  else if(z.add!==undefined){if(!(it.buy>0))return void($("msg").textContent="Впиши цену покупки.");deals.unshift({id:it.d.id,k:it.k,p:it.buy,n:Math.max(1,it.cnt||1),t:Date.now()});$("msg").innerHTML=mem.set("deals",deals)?`Добавлено. <a href="#/deals">Открыть мои сделки</a>`:"Браузер не даёт сохранять записи. Проверь, не включён ли приватный режим.";if(sec==="deals")list()}
  else if(z.copy!==undefined)(navigator.clipboard?.writeText(it.d.ru)||Promise.reject()).then(()=>$("msg").textContent="Название скопировано.",()=>$("msg").textContent="Не удалось скопировать: "+it.d.ru)});
dlg.addEventListener("input",x=>{const k={cb:"buy",cs:"sell",cn:"cnt"}[x.target.id];if(k){it[k]=+x.target.value||0;calc()}});
let rw=innerWidth;addEventListener("resize",()=>{if(innerWidth===rw)return;rw=innerWidth;if(it&&$("ch"))chart($("ch"),series(it.d,it.k,it.mode),it.mode!=="one")});

// ---------- обновление без перезапуска ----------
// Меняет на странице только то, что изменилось: иконки не мигают, прокрутка, фокус и набранный текст остаются на месте.
const calm=matchMedia("(prefers-reduced-motion:reduce)"),flash=e=>calm.matches||e.animate([{backgroundColor:"rgba(154,183,255,.55)"},{backgroundColor:"transparent"}],1400);
function morph(a,b,same=true){
  const A=[...a.childNodes],B=[...b.childNodes];
  B.forEach((n,i)=>{const o=A[i];if(!o)return void a.append(n);if(o.isEqualNode(n))return;
    if(o.nodeType!==n.nodeType||o.nodeName!==n.nodeName)return void o.replaceWith(n);
    if(o.nodeType!==1)return void(o.data=n.data);
    if(/^(ch|res|msg)$/.test(o.id)||(o.nodeName==="IMG"&&o.dataset.s===n.getAttribute("src")))return;
    const s=same&&o.dataset.open===n.dataset.open;if(s&&o.classList.contains("num")&&o.textContent!==n.textContent)flash(o);
    for(const t of[...o.attributes])if(!n.hasAttribute(t.name)&&t.name!=="open")o.removeAttribute(t.name);
    for(const t of n.attributes)if(o.getAttribute(t.name)!==t.value)o.setAttribute(t.name,t.value);
    morph(o,n,s)});
  A.slice(B.length).forEach(n=>n.remove());
}
const put=(el,h)=>{const t=document.createElement("template");t.innerHTML=h;morph(el,t.content)};
// Пока палец или кнопка мыши нажаты, строки не двигаем, чтобы не открылся чужой предмет.
let pressed=0,late=0,want=0,lastUse=0;
addEventListener("pointerdown",()=>{pressed=Date.now()},true);for(const t of["pointerup","pointercancel"])addEventListener(t,()=>{pressed=0},true);
for(const t of["pointerdown","keydown","wheel","touchmove"])addEventListener(t,()=>{lastUse=Date.now()},{passive:true,capture:true});
// s: 1, если пришли только свежие лоты, 2, если пришли все цены.
function repaint(s){
  want=Math.max(want,s);clearTimeout(late);if(pressed&&Date.now()-pressed<5e3)return void(late=setTimeout(()=>repaint(want),300));
  s=want;want=0;if(it&&BY.has(it.d.id)){it.d=BY.get(it.d.id);if(dlg.open)card(s)}
  if(sec&&$("out")&&V[sec]?.list&&!V[sec].still)put($("out"),V[sec].list());
}
// Таймеры в шапке. Часы телефона могут врать, поэтому сверяем их с временем сервера.
let skew=0;const now=()=>Date.now()+skew;
const clock=ms=>{const s=Math.max(0,Math.floor(ms/1e3)),m=Math.floor(s/60),h=Math.floor(m/60);return h>=48?pl(Math.round(h/24),"день","дня","дней"):h?h+" ч "+String(m%60).padStart(2,"0")+" мин":m+":"+String(s%60).padStart(2,"0")};
function tick(){
  if(!info.updated)return;const a=now()-Date.parse(info.updated),l=live?now()-live.t:0,set=(e,t)=>{if(e.textContent!==t)e.textContent=t};
  $("tl").hidden=!live;if(live){set($("tl").querySelector("b"),clock(l));$("tl").classList.toggle("old",l>5*6e4)}
  $("ta").hidden=false;set($("ta").querySelector("b"),clock(a));set($("tn"),navigator.onLine===false?"Нет интернета, показаны последние цены.":a>12*36e5?"Цены могли устареть, проверь лоты в игре.":"");
}
// Таймеры бури и выброса. Видны на каждом экране, нажатие открывает расписание и уведомления.
let W=null,bell=Object.assign({k:[],q:true,at:0},mem.get("bell",{})),synced=false;
const hms=ms=>{const s=Math.max(0,Math.round(ms/1e3)),p=x=>String(x).padStart(2,"0"),h=Math.floor(s/3600);return(h?h+":"+p(Math.floor(s/60)%60):Math.floor(s/60))+":"+p(s%60)};
function tiles(w,n){
  const at=t=>new Date(t).toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"}),T=[],on=w.storms.find(s=>n>=s[0]&&n<s[1]),next=w.storms.find(s=>n<s[0]);
  if(on)T.push({c:"live",l:"Идёт буря, ещё",v:hms(on[1]-n),s:"примерно до "+at(on[1])});
  else if(next)T.push({c:next[0]-n<3e5?"soon":"",l:"До бури",v:hms(next[0]-n),s:"примерно в "+at(next[0])});
  else if(n<w.season)T.push({c:"",l:"До бури",v:"после выброса",s:"через 5 минут после него"});
  if(w.c&&n<w.till)T.push({c:"alarm",l:"Идёт выброс, ещё",v:hms(w.till-n),s:"срочно в укрытие"});
  else if(n<w.from)T.push({c:w.from-n<6e5?"soon":"",l:"До выброса",v:hms(w.from-n),s:"не раньше "+at(w.from)});
  else if(n<w.to)T.push({c:"soon",l:"Выброс возможен",v:"в любой момент",s:"не позже "+at(w.to)});
  else T.push({c:"",l:"До выброса",v:n<w.to+18e5?"вот-вот":"нет данных",s:n<w.to+18e5?"уже пора":"возможно, техработы"});
  return T;
}
function timers(){
  const b=$("tms");b.hidden=!W;if(!W)return;
  put(b,tiles(W,now()).map(t=>`<a class="tmr ${t.c}" href="#/when"><span>${t.l}</span><b class="tv">${t.v}</b><small>${t.s}</small></a>`).join(""));if(sec==="when")V.when?.draw?.();
}
function gotWhen(w){
  if(!w?.from)return;W=w;timers();if(!synced&&bell.k.length&&!DK&&Date.now()-bell.at>864e5){synced=true;lazy("when.js").then(()=>window.bellSync()).catch(()=>{})}
  // Программа для ПК показывает уведомления сама, пока открыта или свёрнута в трей.
  if(!DK?.note||!bell.k.length)return;const h=new Date().getHours(),told=mem.get("told",[]);
  for(const x of w.notes||[]){if(told.includes(x.id)||now()-x.at>36e4||!bell.k.includes(x.k))continue;told.push(x.id);mem.set("told",told.slice(-20));if(!(bell.q&&(h>=23||h<8)))DK.note(x.t,x.b,"#/when")}
}
setInterval(()=>{if(!document.hidden){tick();timers()}},1e3);
function head(){
  const t=x=>new Date(x).toLocaleString("ru-RU",{day:"numeric",month:"long",hour:"2-digit",minute:"2-digit"});tick();$("ta").title="Полный сбор цен: "+t(info.updated);if(live)$("tl").title="Последняя проверка лотов: "+t(live.t);
  $("bye").hidden=!locked||!key;
  $("src").innerHTML=info.source==="api"?`Цены берутся из <a href="https://eapi.stalzone.com">официального API STALZONE</a>. Последний полный сбор: ${t(info.updated)}. Новые цены появляются на странице сами, перезапускать ничего не надо.`:'Это стартовые цены с <a href="https://craftzone.drouz.com/auction">CraftZone</a> и <a href="https://stalzone.krum3l.dev">Stalzone Toolkit</a>, протоартефакт с <a href="https://sccore.ru/auction">SC CORE</a>, модули и ядра с <a href="https://noomachine.com/auction">Noomachine</a> и <a href="https://waypointlab.ru">WaypointLab</a>. Автообновление ещё не включено.'}
// Живые лоты «Топа» с Cloudflare. Адрес в <meta name="live">, пустой адрес выключает эту часть.
const LIVE=document.querySelector('meta[name="live"]').content.trim();let live=null,liveAt=0;
const liveOn=()=>!!live&&now()-live.t<LIVE_MS;
function applyLive(){
  if(!live)return;
  for(const id in live.items){const d=BY.get(id),x=live.items[id];if(!d||x.t<=Date.parse(info.updated)-LIVE_MS*2)continue;d.bt=x.t;
    const set=(v,b)=>{if(b)v.b=b;else if(x.f)v.b=0;else return;if(v.lot&&v.b)v.p=v.b};
    if(d.w){for(const k in d.w)set(d.w[k],x.b[k])}else set(d,x.b[""])}
}
async function getLive(){
  if(!LIVE||gating||!info.updated||(!DK&&document.hidden)||Date.now()-liveAt<28e3)return;liveAt=Date.now();
  try{const r=await fetch(LIVE+"all?t="+Object.values(have).join(),locked&&key?{method:"POST",body:pass()}:{});if(!r.ok){if(locked&&key&&(r.status===403||(r.status===401&&key.s)))lose((await r.json().catch(()=>({}))).error||"Войди заново.");return}const j=await r.json();gotWhen(j.when);if(j.parts?.length){for(const p of j.parts)have[p.part||0]=p.updated;gotLive(...j.parts)}}catch{}
}
const have={}; // время каждой части лотов, которая у страницы уже есть
function gotLive(...L){
  const fresh=!!live;live??={t:0,items:{}};
  for(const j of L){live.t=Math.max(live.t,Date.parse(j.updated));for(const k in j.items)if(!(live.items[k]?.t>=j.items[k].t))live.items[k]=j.items[k]}
  applyLive();repaint(1);head();if(fresh)flash($("tl"));
  DK?.deals(topList(D,{hasQ,live:true,min:1,nowN:60}).now.map(x=>({id:x.d.id,k:x.k,name:x.d.ru+(x.k?", "+vname(x.k,x.d).toLowerCase():""),b:x.v.b,p:x.v.p,g:x.g,r:x.r})));
}
// Порядок: сразу показываем цены с прошлого входа, затем грузим новый лёгкий файл, после него историю для графиков.
const BOOT=document.querySelector('link[as="fetch"]')?.getAttribute("href")||"prices.json";let light="",bootUpd="",back=null;
const box=async()=>{try{return await caches.open("sz-data")}catch{}};
const keep=(k,t)=>box().then(c=>c?.put(k,new Response(t))).catch(()=>{});
const kept=async k=>{const r=await(await box())?.match(k);return r?r.text():""};
const sig=()=>[hist,hasQ,info.source,cats([...D,...X])].join();
function show(text,h){
  const j=JSON.parse(text);if(h)for(const d of j.items){const x=h.items[d.id];if(!x)continue;if(x.w){for(const k in x.w)if(d.w?.[k])Object.assign(d.w[k],x.w[k])}else Object.assign(d,x)}
  const first=!info.updated,was=sig();load(j);applyLive();
  if(first){route();if(back){if(it&&back.it){[it.buy,it.sell,it.cnt]=back.it;card()}scrollTo(0,back.y);dlg.scrollTop=back.dy;back=null}}
  else{if(sig()!==was&&!it&&!V[sec]?.still&&!main.contains(document.activeElement))section(sec,true);repaint(2)}
  head();
}
async function more(){ // история цен
  const text=light,j=JSON.parse(text);if(!j.more)return;
  let h=null;try{h=JSON.parse(await unlock(await kept("hist.json")))}catch{}
  if(h?.updated!==j.updated){const r=await fetch(FILES["hist.json"]&&j.updated===bootUpd?ver("hist.json"):"hist.json?t="+Date.now());if(!r.ok)return;const t=await r.text();h=JSON.parse(await unlock(t));if(h.updated!==j.updated)return;keep("hist.json",t)}
  if(light===text)show(text,h);
}
async function refresh(url){
  const k0=key;try{let r=await fetch(url||BOOT.split("?")[0]+"?t="+Math.floor(Date.now()/3e4));if(!r.ok)r=await fetch("prices.json");if(!r.ok)throw new Error("HTTP "+r.status);
    const raw=await r.text(),t=await unlock(raw),u=JSON.parse(t).updated;if(url)bootUpd=u;
    if(!info.updated||u>info.updated||(url&&t!==light)){const again=!!info.updated&&!url;light=t;show(t);keep("fast.json",raw);more().catch(console.error);
      if(again){flash($("ta"));$("say").textContent="Цены обновились.";if(M)getJ("mods.json?t="+encodeURIComponent(u)).then(m=>{if(m.base&&m.updated!==M.updated){M=m;repaint(2)}}).catch(()=>{})}}
    else head()}
  catch(e){if(e.shut){if(key===k0){key=null;try{localStorage.removeItem("sz-key")}catch{}window.caches?.delete("sz-data").catch(()=>{})}await gate(e.message);return refresh(url)}if(info.updated)return head();$("ta").hidden=true;$("tn").textContent="Цены не загрузились.";main.innerHTML=`<div class="empty"><p>Не удалось загрузить цены. Проверь интернет и попробуй ещё раз.</p><button class="go" data-again>Загрузить снова</button></div>`;console.error(e)}}
// Раз в минуту спрашиваем крошечный ver.json: u время последнего сбора цен, s версия самого сайта.
const SITE=document.querySelector('meta[name="site"]')?.content||"",SW=navigator.serviceWorker;let verAt=0,swapOn=false;
const ses={get(k){try{return JSON.parse(sessionStorage.getItem("sz-"+k))}catch{}},set(k,v){try{sessionStorage.setItem("sz-"+k,JSON.stringify(v));return true}catch{return false}}};
async function check(){
  if(!info.updated||(!DK&&document.hidden)||Date.now()-verAt<55e3)return;verAt=Date.now();
  try{const r=await fetch("ver.json?t="+Math.floor(Date.now()/3e4),{cache:"no-store"});if(!r.ok)return refresh();
    const d=Date.parse(r.headers.get("date"))+(+r.headers.get("age")||0)*1e3-Date.now();skew=Math.abs(d)>2e4?d:0;
    const j=await r.json();if(j.u>info.updated)await refresh();
    if(SITE&&j.s&&j.s!==SITE){const p=ses.get("try");if(p?.s===j.s&&Date.now()-p.t<6e5)return;if(!ses.set("try",{s:j.s,t:Date.now()}))return;
      if(SW?.controller)SW.controller.postMessage({renew:j.s});else{swapOn=true;swap()}}
  }catch{tick()}
}
// Вышла новая версия сайта: ставим её сами, когда человек секунд 20 ничего не трогает, и возвращаем на то же место.
function swap(){
  if(!swapOn||(!document.hidden&&Date.now()-lastUse<(/INPUT|SELECT/.test(document.activeElement?.tagName)?12e4:2e4)))return;swapOn=false;
  ses.set("back",{t:Date.now(),st,y:scrollY,dy:dlg.scrollTop,it:it&&[it.buy,it.sell,it.cnt]});location.reload();
}
SW?.addEventListener("message",e=>{if(e.data?.go)location.hash=e.data.go;if(e.data==="new"){swapOn=true;swap()}});
const beat=()=>{getLive();check();swap()};setInterval(beat,5e3);document.addEventListener("visibilitychange",()=>{tick();beat()});addEventListener("online",()=>{verAt=liveAt=0;beat()});
(async()=>{
  const b=ses.get("back");ses.set("back",null);if(b&&Date.now()-b.t<6e4){back=b;for(const k in b.st)if(st[k])Object.assign(st[k],b.st[k])}
  if(LOCK&&!key)await gate();
  const net=refresh(BOOT);
  // Старые незашифрованные цены из памяти не показываем, если на сайте уже есть пароль.
  try{const raw=await kept("fast.json"),t=LOCK&&!sealed(raw)?"":await unlock(raw);if(t&&!info.updated){light=t;show(t);more().catch(()=>{})}}catch(e){if(!e.shut)console.error(e)}
  await net;beat();const idle=window.requestIdleCallback||(f=>setTimeout(f,300));lazy("theme.js").catch(()=>{});idle(()=>getCat().then(()=>loadMods()).catch(()=>{}));
})();
if(location.protocol==="https:"&&SW)SW.register("sw.js").catch(()=>{});
