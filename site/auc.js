"use strict";
// Раздел «Аукцион»: настоящие лоты выбранного предмета прямо сейчас. Файл грузится, только когда раздел открыли.
document.head.append(Object.assign(document.createElement("style"),{textContent:`
.lh{display:grid;grid-template-columns:52px minmax(0,1fr) auto;gap:4px 12px;align-items:center;margin:4px 0 16px}.lh h1{font-size:clamp(21px,5.5vw,30px);margin:0;overflow-wrap:anywhere}.lh .m{grid-column:2/-1}
.lot{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 14px;border-bottom:1px solid #14244f;padding:12px 6px;align-items:baseline}.lot .num{font-size:19px}.lot .r{text-align:right}.lot.good{background:linear-gradient(90deg,rgb(75 215 157/.16),transparent 70%)}.lot .end{font-variant-numeric:tabular-nums}
.sts{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;min-height:44px;margin-bottom:6px}`}));
const AU=Object.assign({q:"",k:"Все",lim:60,sort:"buyout_price",r:"",l:""},{sort:mem.get("aucsort","buyout_price")});
let auId="",auData={},auErr="",auBusy=false,auTimer=0;
const auItem=()=>BY.get(auId)||[...D,...X].find(d=>d.id===auId);
const left=ms=>{const s=Math.max(0,Math.floor(ms/1e3)),h=Math.floor(s/3600),m=Math.floor(s%3600/60);return!s?"закончился":h>=24?Math.floor(h/24)+" д "+h%24+" ч":h?h+" ч "+m+" мин":m+":"+String(s%60).padStart(2,"0")};
async function auLoad(){
  const id=auId,sort=AU.sort;if(!id||auBusy||!LIVE)return;
  auBusy=true;auErr="";auShow();
  try{const r=await fetch(LIVE+"item",{method:"POST",body:JSON.stringify({t:locked?pass():"",id,sort})}),j=await r.json().catch(()=>({}));
    if(!r.ok){if(locked&&key&&(r.status===403||(r.status===401&&key.s))){auBusy=false;return lose(j.error||"Войди заново.")}throw Object.assign(new Error(),{say:j.error})}
    auData[id+sort]=j}
  catch(e){if(id===auId)auErr=e.say||"Лоты не загрузились. Проверь интернет."}
  auBusy=false;if(id!==auId||sort!==AU.sort)return void(auId&&auLoad());auShow();
}
const auShow=()=>{if(sec==="auc"&&$("out"))put($("out"),V.auc.list())};
V.auc={
  shell(){auId=location.hash.split("/")[2]||"";const d=auId&&auItem();if(!d)auId="";
    if(!d)return`<div class="head"><h1>Аукцион</h1><p>Выбери предмет и увидишь его лоты на EU: цену за штуку, ставку и сколько осталось до конца.</p></div>
    <div class="ctl"><label class="wide">Поиск на русском или английском<input type="search" data-a="q" value="${esc(AU.q)}" placeholder="Например, Огромный подарок"></label></div>${chips("Категория",[...cats([...D,...X]).map(k=>[k,k]),["fav","Избранное"]],AU.k)}<div id="out"></div>`;
    const v=d.w,L=v?[...new Set(Object.keys(v).map(k=>+k.split("_")[1]))].sort((a,b)=>a-b):[];
    return`<p style="margin:0 0 10px"><a href="#/auc">Все предметы</a></p><div class="lh">${img(d)}<h1>${esc(d.ru)}</h1></div>
    <div class="seg" role="group" aria-label="Порядок"><button data-s="buyout_price" aria-pressed="${AU.sort==="buyout_price"}">Сначала дешёвые</button><button data-s="time_left" aria-pressed="${AU.sort==="time_left"}">Скоро закончатся</button></div>
    ${v?`<div class="ctl"><label>Редкость<select data-a="r">${opts([["","Любая"],...QN.map((n,i)=>[i,n])],AU.r)}</select></label>${isArt(d)?`<label>Заточка<select data-a="l">${opts([["","Любая"],...Array.from({length:16},(_,i)=>[i,"+"+i])],AU.l)}</select></label>`:""}</div>`:""}<div id="out"></div>`},
  list(){return auId?this.lots():this.items()},
  items(){const q=low(AU.q.trim()),fit=d=>(AU.k==="Все"||(AU.k==="fav"?fav.has(d.id):d.k===AU.k))&&d.z.includes(q),Vv=d=>d.w&&d.sum?d.sum/(d.s||14):d.v||0,R=[...D.filter(fit).sort((a,b)=>Vv(b)-Vv(a)),...(q||AU.k!=="Все"?X.filter(fit):[])];
    if(!R.length)return`<div class="empty"><p>${AU.k==="fav"&&!q?"Здесь будут предметы со звездой. Открой предмет в прайсе и нажми на звезду.":"Ничего не найдено. Попробуй часть названия."}</p></div>`;
    return`<p class="m">Сначала те, что чаще продаются</p>`+R.slice(0,AU.lim).map(d=>{const lot=d.w?0:d.b;return`<a class="row" style="text-decoration:none;color:inherit" href="#/auc/${esc(d.id)}">${img(d)}<b>${esc(d.ru)}</b><span class="num">${lot?sh(lot)+" ₽":d.p&&!d.w?sh(d.p)+" ₽":""}</span><span class="m">${esc(d.k)}</span><span class="r m">${lot?"самый дешёвый":d.p&&!d.w?"обычная цена":""}</span></a>`}).join("")+moreBtn(R.length,AU.lim)},
  lots(){const d=auItem(),j=auData[auId+AU.sort],bar=`<div class="sts"><button data-up ${auBusy?"disabled":""}>${auBusy?"Загружаю…":"Обновить лоты"}</button>${j?`<span class="m">Проверено <span data-at="${j.at}">${clock(now()-j.at)}</span> назад</span>`:""}</div>${auErr?`<p class="d" role="alert">${esc(auErr)}</p>`:j?.wait?`<p class="warn">Сейчас много запросов, показаны прошлые лоты.</p>`:""}`;
    if(!j)return bar+(auBusy?`<div class="empty"><p>Спрашиваю у сервера игры. Обычно это занимает 5–10 секунд.</p></div>`:"");
    const mixedBag=mixed(d)&&!d.w,L=j.lots.filter(x=>(AU.r===""||!d.w||x[4]===+AU.r)&&(AU.l===""||!isArt(d)||x[5]===+AU.l));
    if(!L.length)return bar+`<div class="empty"><p>${j.lots.length?"Среди загруженных лотов таких нет. Поменяй редкость или заточку.":"Сейчас этот предмет никто не продаёт."}</p></div>`;
    return bar+`<p class="m">${j.total>j.lots.length?`Всего лотов: ${nf(j.total)}, загружены первые ${j.lots.length}.`:`Лотов: ${nf(j.total)}.`} ${!d.w&&d.p&&!mixedBag?`Обычная цена ${f(d.p)}.`:""}</p>`+L.map(([b,cur,n,end,q,l])=>{
      const v=d.w?get(d,q+"_"+l):l||mixedBag?null:d,p=v&&!v.lot&&v.p||0,one=b/n,diff=b&&p?(one/p-1)*100:null,good=diff!==null&&diff<=-8,gain=good?(p*NET-one)*n:0;
      return`<div class="lot${good?" good":""}"><span class="num">${b?f(one):"Без выкупа"}${n>1&&b?` <span class="m">за 1 шт.</span>`:""}</span><span class="r end ${end&&end-now()<9e5?"warn":"m"}" ${end?`data-end="${end}"`:""}>${end?left(end-now()):""}</span>
      <span class="m">${[d.w?vtag(q+"_"+l,d):l?"+"+l:"",n>1?`${nf(n)} шт.${b?" за "+sh(b)+" ₽":""}`:"",cur?"ставка "+sh(cur)+" ₽"+(n>1?` (${sh(cur/n)} за 1)`:""):""].filter(Boolean).join(", ")}</span><span class="r ${diff===null?"m":cls(-diff)}">${diff===null?"":Math.abs(diff)<1?"как обычно":pc(diff)}</span>${gain>0?`<span class="u" style="grid-column:1/-1">Можно заработать около ${sh(gain)} ₽ после комиссии</span>`:""}</div>`}).join("")},
  start(){clearInterval(auTimer);if(!auId)return;const j=auData[auId+AU.sort];if(!j||Date.now()-j.at>45e3)auLoad();
    auTimer=setInterval(()=>{if(document.hidden||sec!=="auc")return;const t=now();main.querySelectorAll("[data-end]").forEach(e=>{const x=left(e.dataset.end-t);if(e.textContent!==x)e.textContent=x});main.querySelectorAll("[data-at]").forEach(e=>e.textContent=clock(t-e.dataset.at));
      // Сам обновляет раз в минуту, пока ты смотришь лоты. Если отошёл на 5 минут, перестаёт, чтобы не тратить общий лимит.
      const j=auData[auId+AU.sort];if(j&&!auBusy&&t-j.at>6e4&&Date.now()-lastUse<3e5&&!(auErr&&t%3e4>1e3))auLoad()},1e3)},
  stop(){clearInterval(auTimer)},
  path(){const id=location.hash.split("/")[2]||"";if(id!==auId){auErr="";section("auc",true);scrollTo(0,0)}},
  on(x){const t=x.target;if(x.type==="input"||x.type==="change"){const k=t.dataset.a;if(!k||AU[k]===t.value)return;AU[k]=t.value;AU.lim=60;list();return}
    if(x.type!=="click")return;const b=t.closest("button");if(!b)return;const z=b.dataset;
    if(z.chip!==undefined){AU.k=z.chip;AU.lim=60;b.parentNode.querySelectorAll("button").forEach(e=>e.setAttribute("aria-pressed",e===b));list()}
    else if(z.more!==undefined){AU.lim+=60;list()}
    else if(z.up!==undefined)auLoad();
    else if(z.s){AU.sort=z.s;mem.set("aucsort",z.s);b.parentNode.querySelectorAll("button").forEach(e=>e.setAttribute("aria-pressed",e===b));auErr="";list();const j=auData[auId+AU.sort];if(!j||Date.now()-j.at>45e3)auLoad()}}
};
