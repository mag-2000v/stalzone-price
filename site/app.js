"use strict";
const QN=["Обычное","Необычное","Особое","Редкое","Исключительное","Легендарное"],QC=["#c3cde6","#5fbf74","#2b74ee","#dc92f7","#ec4a40","#f0c04a"];
const ICON="https://raw.githubusercontent.com/EXBO-Studio/stalzone-database/main/global",FEE=.05,NET=1-FEE,HD=30,QS=[5,10,20,30,40,50,60,70,80,90,95];
const $=i=>document.getElementById(i),main=$("main"),dlg=$("dlg");
const esc=s=>String(s).replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;");
const nf=(n,d=0)=>n.toLocaleString("ru-RU",{maximumFractionDigits:d});
const f=n=>nf(Math.round(n))+" ₽";
const sh=n=>{const a=Math.abs(n);return a>=999500?nf(n/1e6,a>=1e8?0:2)+" млн":a>=1e4?nf(Math.round(n/1e3))+" тыс.":nf(Math.round(n))};
const pc=n=>(n>0?"+":n<0?"−":"")+nf(Math.abs(Math.round(n)))+"%";
const pl=(n,a,b,c)=>{const x=n%100,y=n%10;return nf(n)+" "+(x>10&&x<20?c:y===1?a:y>1&&y<5?b:c)};
const med=a=>{if(!a.length)return 0;const s=[...a].sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
const at=(s,q)=>s[Math.min(s.length-1,Math.round(q*(s.length-1)))];
const low=t=>t.toLowerCase().replace(/ё/g,"е").replace(/[«»]/g,"");
const mem={get(k,d){try{return JSON.parse(localStorage.getItem("sz-"+k))??d}catch{return d}},set(k,v){try{localStorage.setItem("sz-"+k,JSON.stringify(v));return true}catch{return false}}};
const cls=n=>n>0?"u":n<0?"d":"";

// ---------- данные ----------
let info={items:[]},D=[],BY=new Map,LV=[0,15],hist=false,hasQ=false;
let fav=new Set(mem.get("fav",[])),deals=mem.get("deals",[]);
const st={price:{q:"",k:"Все",s:"a",lim:60},arts:{q:"",r:0,l:0,s:"v",lim:60},flip:{t:"top",w:"all",s:"p",lim:40,...mem.get("flip",{bud:"",min:10,n:5,k:"Все",sc:""})}};
const vname=k=>{const[q,l]=k.split("_");return QN[q]+", +"+l};
const vtag=k=>{const[q,l]=k.split("_");return`<span class="q" style="--c:${QC[q]}">${QN[q]}, +${l}</span>`};
// Сводка по истории: коридор за 14 дней, обычная цена за 30 дней, изменение за неделю.
function stat(v){
  if(v._s!==undefined)return v._s;
  const pts=(v.h||[]).map((p,i)=>({i,p,m:v.m?.[i]||0})).filter(x=>x.p>0),r=pts.filter(x=>x.i>=HD-14).map(x=>x.p).sort((a,b)=>a-b);
  const a=pts.filter(x=>x.i>=HD-3).map(x=>x.p),b=pts.filter(x=>x.i>=HD-10&&x.i<HD-6).map(x=>x.p);
  const o={pts,ok:r.length>=5,norm:pts.length>=10?med(pts.map(x=>x.p)):0,c:a.length&&b.length>1?(med(a)/med(b)-1)*100:null};
  if(o.ok){o.lo=at(r,.1);o.hi=at(r,.9);o.sw=Math.round((o.hi-o.lo)/med(r)*100)}
  return v._s=o;
}
function load(j){
  info=j;D=j.items;BY=new Map(D.map(d=>[d.id,d]));const L=new Set([0,15]);hist=hasQ=false;
  const norm=v=>{v.p=v.p||0;v.n=v.n||0;v.b=v.b||0;v.lot=!v.p&&v.b>0;if(v.lot)v.p=v.b;if(stat(v).ok)hist=true;if(v.q)hasQ=true};
  for(const d of D){d.z=low(d.ru)+" "+low(d.en);if(d.w){for(const k in d.w){norm(d.w[k]);if(!d.w[k].p)delete d.w[k];else L.add(+k.split("_")[1])}d.top=Object.entries(d.w).sort((a,b)=>b[1].n-a[1].n)[0]?.[0];d.sum=Object.values(d.w).reduce((s,v)=>s+v.n,0)}else{d.cw=d.c;norm(d)}}
  LV=[...L].sort((a,b)=>a-b);
}
const get=(d,k)=>d?.w?d.w[k]:d;
const perDay=(d,v)=>d.w?v.n/14:d.v||0;
const chg=(d,v)=>d.w?stat(v).c:d.cw??stat(v).c;
const odd=(d,q,l,v)=>l>0&&d.w[q+"_0"]&&v.p<d.w[q+"_0"].p*.5;
// Насколько цене можно верить.
function risk(d,k){
  const v=get(d,k);if(!v)return"";
  if(v.lot)return"Продаж не было, это цена самого дешёвого лота.";
  if(d.w){const[q,l]=k.split("_").map(Number),base=d.w[q+"_0"];
    if(v.n<3)return`Продаж всего ${v.n} за 2 недели, цена неточная.`;
    if(l>0&&base&&base.n>=3&&v.p<base.p*.7)return"Заточенный дешевле, чем +0. Похоже на ошибочную продажу."}
  else{if(/Module/.test(d.en))return"Цена сильно зависит от свойств модуля.";if(d.v!=null&&d.v<1)return"Продаётся реже раза в день, цена приблизительная."}
  const c=chg(d,v);if(c!==null&&c!==undefined&&Math.abs(c)>=50)return"За неделю цена резко изменилась, проверь лоты в игре.";
  return"";
}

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
  if(mode==="one"){const v=get(d,k);return[{name:d.w?vname(k):d.ru,c:d.w?QC[q]:"#9ab7ff",v}]}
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
const img=d=>`<img class="i" loading="lazy" alt="" src="${esc(ICON+d.i)}">`;
const link=(d,k)=>`data-open="${esc(d.id+(k?"/"+k:""))}"`;
const chips=(name,list,cur)=>`<div class="chips" role="group" aria-label="${name}">${list.map(([v,t,x])=>`<button data-chip="${esc(v)}" aria-pressed="${String(v)===String(cur)}" ${x||""}>${t}</button>`).join("")}</div>`;
const opts=(list,cur)=>list.map(([v,t])=>`<option value="${esc(v)}"${String(v)===String(cur)?" selected":""}>${t}</option>`).join("");
const cats=()=>["Все",...[...new Set(D.map(d=>d.k))].sort((a,b)=>a.localeCompare(b,"ru"))];
const moreBtn=(n,lim)=>n>lim?`<button class="more" data-more>Показать ещё</button>`:"";
let sec="";

// Сколько вложить в 1 шт.: [ключ, подпись, от, до]
const WL=[["all","Любая сумма",0,Infinity],["500","До 500 тыс.",0,5e5],["3","До 3 млн",0,3e6],["10","До 10 млн",0,1e7],["max","Дороже 10 млн",1e7,Infinity]];
const perTxt=x=>x>=1?"≈"+nf(Math.round(x))+" в день":"≈"+nf(Math.max(1,Math.round(x*7)))+" в неделю";
const age=()=>{const h=(Date.now()-Date.parse(info.updated))/36e5;return h>1?`<p class="warn">Лоты собраны ${h<48?pl(Math.round(h),"час","часа","часов"):pl(Math.round(h/24),"день","дня","дней")} назад. Самые выгодные могли уже купить.</p>`:""};
const V={
price:{
  shell(){const s=st.price;return`<div class="head"><h1>За сколько продавать</h1><p>Нажми на предмет: увидишь цену, прибыль и до какой суммы его выгодно брать.</p></div>
<div class="ctl"><label class="wide">Поиск на русском или английском<input type="search" data-f="q" value="${esc(s.q)}" placeholder="Например, Морозец"></label><label>Сортировка<select data-f="s">${opts([["a","По алфавиту"],["p","Сначала дорогие"],["v","Чаще продаются"],["c","Сильнее выросли"],["d","Сильнее упали"]],s.s)}</select></label></div>
${chips("Категория",[...cats().map(k=>[k,k]),["fav","Избранное"]],s.k)}<div id="out"></div>`},
  list(){const s=st.price,q=low(s.q.trim()),P=d=>d.w?Math.max(0,...Object.values(d.w).filter(v=>v.n>=3).map(v=>v.p)):d.p,Vv=d=>d.w?d.sum/14:d.v||0,C=d=>d.w?chg(d,d.w[d.top]||{}):chg(d,d);
    const O={a:(a,b)=>a.z.localeCompare(b.z,"ru"),p:(a,b)=>P(b)-P(a),v:(a,b)=>Vv(b)-Vv(a),c:(a,b)=>(C(b)??-1e9)-(C(a)??-1e9),d:(a,b)=>(C(a)??1e9)-(C(b)??1e9)};
    const R=D.filter(d=>(s.k==="Все"||(s.k==="fav"?fav.has(d.id):d.k===s.k))&&d.z.includes(q)).sort(O[s.s]);
    if(!R.length)return s.k==="fav"&&!q?`<div class="empty"><p>Здесь будут предметы, за которыми ты следишь. Открой любой предмет и нажми на звезду.</p></div>`:`<div class="empty"><p>Ничего не найдено. Попробуй часть названия или категорию «Все».</p></div>`;
    return`<p class="m">Предметов: ${R.length}</p>`+R.slice(0,s.lim).map(d=>{const c=C(d),sv=d.w?"от "+sh(Math.min(...Object.values(d.w).filter(v=>!v.lot).map(v=>v.p),Infinity)===Infinity?0:Math.min(...Object.values(d.w).filter(v=>!v.lot).map(v=>v.p)))+" ₽":d.p?f(d.p):"нет продаж";
      const t=d.w?pl(d.sum,"продажа","продажи","продаж")+" за 2 недели":d.v?d.v<1?"реже 1 продажи в день":"≈"+nf(Math.round(d.v))+" в день":s.k==="Все"?d.k:"";
      return`<button class="row" ${link(d)}>${img(d)}<b>${esc(d.ru)}</b><span class="num">${sv}</span><span class="m">${t}</span><span class="r ${cls(c)}">${c==null?"":pc(c)+" за 7 дней"}</span></button>`}).join("")+moreBtn(R.length,s.lim)}
},
arts:{
  shell(){const s=st.arts;return`<div class="head"><h1>Как скачут артефакты</h1><p>Выбери редкость и заточку. Внутри артефакта будет таблица всех вариантов сразу.</p></div>
${chips("Редкость",QN.map((n,i)=>[i,n,`class="rq" style="--c:${QC[i]}"`]),s.r)}
<div class="ctl"><label>Заточка<select data-f="l">${opts(LV.map(l=>[l,"+"+l]),s.l)}</select></label><label>Сортировка<select data-f="s">${opts([["v","Чаще продаются"],...(hist?[["w","Сильнее скачут"],["c","Сильнее выросли"],["d","Сильнее упали"]]:[]),["p","Сначала дорогие"],["a","По алфавиту"]],s.s)}</select></label><label class="wide">Поиск<input type="search" data-f="q" value="${esc(s.q)}" placeholder="Например, Атом"></label></div>
${hist?"":`<p class="warn">Графиков колебаний пока нет: сайту нужны цены за каждый день. Они появятся после первого обновления с ключом игры. Сейчас видны средние цены и самые дешёвые лоты.</p>`}<div id="out"></div>`},
  list(){const s=st.arts,q=low(s.q.trim()),k=s.r+"_"+s.l,g=d=>d.w[k],c=d=>stat(g(d)).c;
    const O={a:(a,b)=>a.z.localeCompare(b.z,"ru"),p:(a,b)=>g(b).p-g(a).p,v:(a,b)=>g(b).n-g(a).n,w:(a,b)=>(stat(g(b)).sw??-1)-(stat(g(a)).sw??-1),c:(a,b)=>(c(b)??-1e9)-(c(a)??-1e9),d:(a,b)=>(c(a)??1e9)-(c(b)??1e9)};
    const R=D.filter(d=>d.w&&d.w[k]&&d.z.includes(q)).sort(O[s.s]||O.v);
    if(!R.length)return`<div class="empty"><p>Для этой редкости и заточки ${q?"ничего не найдено":"продаж нет"}. Выбери другой вариант.</p></div>`;
    return`<p class="m">${vname(k)}. Артефактов: ${R.length}</p>`+R.slice(0,s.lim).map(d=>{const v=g(d),o=stat(v),sp=spark(v,QC[s.r],64,20);
      return`<button class="row" ${link(d,k)}>${img(d)}<b>${esc(d.ru)}</b><span class="num">${sh(v.p)} ₽</span><span class="m sp">${sp}${v.lot?"продаж не было":pl(v.n,"продажа","продажи","продаж")}</span><span class="r m">${o.ok?"скачет на "+o.sw+"%":v.b&&!v.lot?"лот от "+sh(v.b):""}</span></button>`}).join("")+moreBtn(R.length,s.lim)}
},
flip:{
  tabs(){return[["top","Топ"],["low","Ниже рынка"],...(hasQ?[["catch","Ловить дёшево"]]:[]),["up","Точить и продать"],["dip","Просели"],["peak","Подорожали"],["tips","Памятка"]]},
  shell(){const s=st.flip,T=this.tabs();if(!T.some(t=>t[0]===s.t))s.t="top";
    const H={top:"Лучшее для перекупа по прибыли, скорости продажи и надёжности цены. Выбери, сколько готов вложить в 1 шт.",low:"Лоты, которые дешевле обычной цены. Прибыль посчитана уже после комиссии 5%.",catch:"Предметы, у которых цена сильно гуляет в течение дня. Жди лот не дороже указанной суммы и продавай по обычной цене.",up:"Сколько остаётся на заточку, если купить +0 и продать заточенный. Если твоя заточка дешевле, точить выгодно.",dip:hist?"Дешевле своей обычной цены за 30 дней. Проверь, почему упало, прежде чем брать про запас.":"Подешевели за неделю на 10% и больше. Проверь, почему упало, прежде чем брать про запас.",peak:hist?"Дороже своей обычной цены за 30 дней. Если лежит в запасе, момент продать.":"Подорожали за неделю на 15% и больше. Если лежит в запасе, момент продать.",tips:""};
    return`<div class="head"><h1>Где заработать</h1></div>${chips("Способ",T,s.t)}${H[s.t]?`<p>${H[s.t]}</p>`:""}${s.t==="top"?`<div class="chips" role="group" aria-label="Сколько вложить">${WL.map(([v,t])=>`<button data-w="${v}" aria-pressed="${v===s.w}">${t}</button>`).join("")}</div>`:""}${s.t==="tips"||s.t==="top"?"":`<div class="ctl"><label>Бюджет на 1 шт., ₽<input type="number" min="0" inputmode="numeric" data-f="bud" value="${esc(s.bud)}" placeholder="Любой"></label>
${s.t==="up"?`<label>Моя заточка стоит, ₽<input type="number" min="0" inputmode="numeric" data-f="sc" value="${esc(s.sc)}" placeholder="Не знаю"></label>`:""}
${s.t==="low"||s.t==="catch"?`<label>Прибыль от<select data-f="min">${opts([5,10,20,30].map(x=>[x,x+"%"]),s.min)}</select></label>`:""}
<label>Продаж за 2 недели от<select data-f="n">${opts([3,5,10,30].map(x=>[x,x]),s.n)}</select></label>
${s.t==="up"?"":`<label>Категория<select data-f="k">${opts(cats().map(k=>[k,k]),s.k)}</select></label>`}
${s.t==="low"||s.t==="up"?`<label>Сначала<select data-f="s">${opts([["p","Больше прибыль, ₽"],["r","Больше прибыль, %"]],s.s)}</select></label>`:""}</div>`}<div id="out"></div>`},
  list(){const s=st.flip,bud=+s.bud||Infinity,m=s.min/100,N=+s.n;if(s.t==="tips")return tips();
    const all=[];for(const d of D){if(s.t!=="up"&&s.k!=="Все"&&d.k!==s.k)continue;if(d.w)for(const k in d.w)all.push([d,k,d.w[k]]);else all.push([d,"",d])}
    const cnt=(d,v)=>d.w?v.n:v.n||Math.round((d.v||0)*14),ok=(d,k,v)=>v.p&&!v.lot&&cnt(d,v)>=N&&!/ошибочную|свойств/.test(risk(d,k));
    const row=(d,k,cells,note,n="")=>`<button class="row deal" ${link(d,k)}>${img(d)}<b>${n}${esc(d.ru)}</b><span class="m">${[k?vtag(k):d.k,note].filter(Boolean).join("<br>")}</span><span class="t">${cells.map(([t,x,c])=>`<span>${t}<span class="num ${c||""}">${x}</span></span>`).join("")}</span></button>`;
    if(s.t==="top"){
      const[,,from,to]=WL.find(x=>x[0]===s.w)||WL[0],fit=x=>x>from&&x<=to,only=(L,n)=>{const c={};return L.filter(x=>(c[x.d.id]=(c[x.d.id]||0)+1)<=n)};
      const good=all.filter(([d,k,v])=>v.p&&!v.lot&&cnt(d,v)>=8&&!risk(d,k));
      // Взять сейчас: прибыль с лота, поделённая на время, пока деньги лежат в товаре. Скидка больше 60% похожа на ошибку.
      const now=only(good.filter(([d,k,v])=>v.b&&fit(v.b)).map(([d,k,v])=>{const g=v.p*NET-v.b,pd=perDay(d,v);return{d,k,v,pd,g,r:g/v.b*100,sc:g/(1+1/pd)}}).filter(x=>x.r>=8&&x.r<60).sort((a,b)=>b.sc-a.sc),2).slice(0,10);
      // Ходовые: берут каждый день, цена не падает. С историей ранжируем по прибыли с дешёвых продаж, без неё по обороту.
      const run=only(good.map(([d,k,v])=>{const buy=v.p*NET/1.1,pd=perDay(d,v),c=chg(d,v),sr=v.q?share(v,buy):null;return{d,k,v,buy,pd,c,sr,g:v.p*NET-buy,sc:hasQ?(v.p*NET-buy)*Math.min(5,pd*(sr||0)):v.p*pd}}).filter(x=>fit(x.buy)&&x.pd>=1&&(x.c??0)>=-5&&(!hasQ||x.sr>=.05)).sort((a,b)=>b.sc-a.sc),1).slice(0,15);
      const none="<div class=\"empty\"><p>На эту сумму сейчас ничего подходящего нет. Попробуй другую.</p></div>",N=(x,i)=>`${i+1}. `;
      return`<section class="topb"><h2>Взять сейчас</h2><p class="m">Лот уже стоит дешевле обычной цены. Чем выше место, тем больше прибыль и тем быстрее продашь.</p>${now.length?age()+now.map((x,i)=>row(x.d,x.k,[["Лот стоит",sh(x.v.b)+" ₽"],["Продавай за",sh(x.v.p)+" ₽"],["Прибыль "+pc(x.r),"+"+sh(x.g)+" ₽","u"]],"продаётся "+perTxt(x.pd),N(x,i))).join(""):none}</section>
<section class="topb"><h2>Держать под присмотром</h2><p class="m">Ходовой товар: берут каждый день, цена за неделю почти не упала или выросла. Жди лот не дороже «Бери до», тогда заработаешь от 10% после комиссии. Цены указаны для предметов без заточки, если она не написана.</p>${run.length?run.map((x,i)=>row(x.d,x.k,[["Бери до",sh(x.buy)+" ₽"],["Продавай за",sh(x.v.p)+" ₽"],["Прибыль с 1 шт.","+"+sh(x.g)+" ₽","u"]],"продаётся "+perTxt(x.pd)+(x.c!=null&&Math.abs(x.c)>=5?`, <span class="${cls(x.c)}">${pc(x.c)} за неделю</span>`:"")+(x.sr?"<br>так дёшево "+Math.round(x.sr*100)+"% продаж":""),N(x,i))).join(""):none}</section>`;
    }
    let R=[],draw;
    if(s.t==="low"){
      R=all.filter(([d,k,v])=>ok(d,k,v)&&v.b&&v.b<=bud).map(([d,k,v])=>({d,k,v,g:v.p*NET-v.b,r:(v.p*NET/v.b-1)*100})).filter(x=>x.r>=s.min).sort((a,b)=>s.s==="r"?b.r-a.r:b.g-a.g);
      draw=x=>row(x.d,x.k,[["Лот стоит",sh(x.v.b)+" ₽"],["Обычно",sh(x.v.p)+" ₽"],["Прибыль "+pc(x.r),"+"+sh(x.g)+" ₽","u"]],x.r>=60?`<span class="warn">Слишком дёшево, проверь лот</span>`:pl(cnt(x.d,x.v),"продажа","продажи","продаж")+" за 2 недели");
    }else if(s.t==="catch"){
      R=all.filter(([d,k,v])=>ok(d,k,v)&&v.q).map(([d,k,v])=>{const buy=v.p*NET/(1+m),sr=share(v,buy);return{d,k,v,buy,sr,pd:perDay(d,v)*sr,g:v.p*NET-buy}}).filter(x=>x.buy<=bud&&x.sr>=.05&&x.pd>=.2).sort((a,b)=>b.g*Math.min(b.pd,10)-a.g*Math.min(a.pd,10));
      draw=x=>row(x.d,x.k,[["Бери до",sh(x.buy)+" ₽"],["Продавай за",sh(x.v.p)+" ₽"],["Прибыль с 1 шт.","+"+sh(x.g)+" ₽","u"]],"таких продаж "+perTxt(x.pd));
    }else if(s.t==="up"){
      const sc=+s.sc||0;
      for(const d of D)if(d.w)for(let q=0;q<6;q++){const a=d.w[q+"_0"];if(!a||a.lot||a.n<N||a.p>bud)continue;for(const l of LV){const b=d.w[q+"_"+l];if(l<5||!b||b.lot||b.n<N||risk(d,q+"_"+l).includes("ошибочную"))continue;const g=b.p*NET-a.p-sc;R.push({d,k:q+"_"+l,a,b,l,g,r:g/(a.p+sc)*100})}}
      R=R.filter(x=>x.g>0).sort((a,b)=>s.s==="r"?b.r-a.r:b.g-a.g);
      draw=x=>row(x.d,x.k,[["Купить +0",sh(x.a.p)+" ₽"],["Продать +"+x.l,sh(x.b.p)+" ₽"],[sc?"Прибыль":"Остаётся на заточку",(sc?"+":"")+sh(x.g)+" ₽","u"]],pl(x.b.n,"продажа","продажи","продаж")+" за 2 недели");
    }else{
      const up=s.t==="peak";
      R=all.filter(([d,k,v])=>ok(d,k,v)&&v.p<=bud).map(([d,k,v])=>{const o=stat(v),c=o.norm?(v.p/o.norm-1)*100:hist?null:chg(d,v);return c==null?null:{d,k,v,c,nrm:o.norm||v.p/(1+c/100)}}).filter(x=>x&&(up?x.c>=15:x.c<=-10)).sort((a,b)=>up?b.c-a.c:a.c-b.c);
      draw=x=>row(x.d,x.k,[["Сейчас",sh(x.v.p)+" ₽"],[hist?"Обычно за 30 дней":"Неделю назад",sh(x.nrm)+" ₽"],["Разница",pc(x.c),up?"u":"d"]],risk(x.d,x.k)?`<span class="warn">${risk(x.d,x.k)}</span>`:"");
    }
    return R.length?(s.t==="low"?age():"")+`<p class="m">Найдено: ${R.length}</p>`+R.slice(0,s.lim).map(draw).join("")+moreBtn(R.length,s.lim):`<div class="empty"><p>По таким условиям ничего нет. Подними бюджет или снизь требования к прибыли и числу продаж.</p></div>`}
},
deals:{
  shell(){return`<div class="head"><h1>Мои сделки</h1><p>Записывай покупки: сайт сам посчитает прибыль после комиссии. Записи хранятся только в этом браузере.</p></div><div id="out"></div>`},
  list(){if(!deals.length)return`<div class="empty"><p>Пока пусто. Открой предмет, впиши цену покупки и нажми «Добавить в мои сделки».</p><p><a href="#/flip">Посмотреть, что выгодно взять</a></p></div>`;
    const O=deals.filter(x=>!x.s),C=deals.filter(x=>x.s),now=x=>get(BY.get(x.id),x.k)?.p||0,inv=O.reduce((s,x)=>s+x.p*x.n,0),cur=O.reduce((s,x)=>s+(now(x)*NET-x.p)*x.n,0),done=C.reduce((s,x)=>s+(x.s*NET-x.p)*x.n,0);
    const card=x=>{const d=BY.get(x.id);if(!d)return`<div class="my"><p>Предмет больше не продаётся. <button data-del="${x.t}">Удалить</button></p></div>`;const p=x.s||now(x),g=(p*NET-x.p)*x.n;
      return`<div class="my"><div class="n">${img(d)}<div><b>${esc(d.ru)}</b><br><span class="m">${[x.k?vtag(x.k):"",x.n+" шт."].filter(Boolean).join(" ")}</span></div></div><div class="t"><span>Купил за<span class="num">${sh(x.p)} ₽</span></span><span>${x.s?"Продал за":"Сейчас"}<span class="num">${p?sh(p)+" ₽":"нет цены"}</span></span>${x.s?"":`<span>В ноль<span class="num">${sh(Math.ceil(x.p/NET))} ₽</span></span>`}<span>Прибыль<span class="num ${cls(g)}">${p?(g>0?"+":"")+sh(g)+" ₽":"нет"}</span></span></div><div class="act" style="margin:0">${x.s?"":`<button data-sold="${x.t}">Продал</button>`}<button ${link(d,x.k)}>Открыть</button><button data-del="${x.t}">Удалить</button></div></div>`};
    return`<div class="sum"><div><span class="m">Вложено сейчас</span><span class="num">${sh(inv)} ₽</span></div><div><span class="m">Если продать сейчас</span><span class="num ${cls(cur)}">${cur>0?"+":""}${sh(cur)} ₽</span></div><div><span class="m">Уже заработано</span><span class="num ${cls(done)}">${done>0?"+":""}${sh(done)} ₽</span></div></div>${O.map(card).join("")}${C.length?`<h2 style="margin-top:28px">Проданные</h2>${C.map(card).join("")}`:""}`}
}};
// Доля продаж по цене не выше x, по разбросу внутри дня.
function share(v,x){const r=x/v.p*100,q=v.q;if(!q||r<q[0])return 0;for(let i=1;i<q.length;i++)if(r<q[i])return(QS[i-1]+(QS[i]-QS[i-1])*(r-q[i-1])/(q[i]-q[i-1]||1))/100;return .95}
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
const list=()=>{$("out").innerHTML=V[sec].list()};
function section(s,force){if(s===sec&&!force)return;const y=s!==sec;sec=s;document.querySelectorAll("nav a").forEach(a=>a.dataset.s===s?a.setAttribute("aria-current","page"):a.removeAttribute("aria-current"));main.innerHTML=V[s].shell();list();if(y)scrollTo(0,0)}

// ---------- карточка предмета ----------
let it=null; // {d,k,mode,buy,sell,cnt}
const STAR='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.8 5.9 6.2.8-4.5 4.4 1.1 6.3L12 17.3 6.4 20.4l1.1-6.3L3 9.7l6.2-.8z"/></svg>',XX='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>';
function matrix(d,cur){
  const L=[...new Set([0,15,...Object.keys(d.w).map(k=>+k.split("_")[1])])].sort((a,b)=>a-b);
  return`<div class="mx"><table><thead><tr><th></th>${L.map(l=>`<th scope="col">+${l}</th>`).join("")}</tr></thead><tbody>${QN.map((n,q)=>`<tr><th scope="row"><span class="q" style="--c:${QC[q]}">${n}</span></th>${L.map(l=>{const k=q+"_"+l,v=d.w[k];if(!v)return`<td><span class="none">нет</span></td>`;const o=stat(v);
    return`<td><button data-v="${k}" aria-pressed="${k===cur}"><span class="num">${sh(v.p)}</span>${o.ok?spark(v,k===cur?"#fff":QC[q],72,20)+`<small>скачет ${o.sw}%</small>`:`<small${/ошибочную/.test(risk(d,k))||odd(d,q,l,v)?' class="warn">странная цена':">"+(v.lot?"только лот":pl(v.n,"продажа","продажи","продаж"))}</small>`}</button></td>`}).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function card(){
  const{d,k}=it,v=get(d,k),o=stat(v||{}),w=risk(d,k),c=v?chg(d,v):null,multi=m=>d.w&&v&&series(d,k,m).length>1;
  const graph=o.pts.length>=3;if(!graph||(it.mode!=="one"&&!multi(it.mode)))it.mode="one";
  dlg.innerHTML=`<div class="dh">${img(d)}<h2 id="dt">${esc(d.ru)}</h2><button data-fav aria-pressed="${fav.has(d.id)}" aria-label="В избранное">${STAR}</button><button data-x aria-label="Закрыть">${XX}</button></div><div class="db">
${d.w?`<section><h3>Редкость и заточка</h3>${matrix(d,k)}</section>`:""}
${v?`<section><h3>${d.w?vname(k):"Цена"}</h3><div class="big"><div><span class="m">Обычная цена</span><span class="num">${f(v.p)}</span></div><div><span class="m">Продать быстро, −5%</span><span class="num">${f(v.p*.95)}</span></div>${v.b&&!v.lot?`<div><span class="m">Самый дешёвый лот</span><span class="num">${f(v.b)}</span></div>`:""}${o.ok?`<div><span class="m">Гуляет за 2 недели</span><span class="num wrap">от ${sh(o.lo)} до ${sh(o.hi)} ₽</span></div>`:""}${c!=null?`<div><span class="m">За неделю</span><span class="num ${cls(c)}">${pc(c)}</span></div>`:""}<div><span class="m">Продаётся</span><span class="num">${v.lot?"нет продаж":(x=>x>=1?"≈"+nf(Math.round(x))+" в день":x*7>=1?"≈"+Math.round(x*7)+" в неделю":x>0?"реже раза в неделю":"неизвестно")(perDay(d,v))}</span></div></div>${w?`<p class="warn" style="margin:12px 0 0">${w}</p>`:""}</section>
<section><h3>Колебания цены</h3>${graph?`${multi("q")||multi("l")?`<div class="seg"><button data-mode="one" aria-pressed="${it.mode==="one"}">Цена</button>${multi("q")?`<button data-mode="q" aria-pressed="${it.mode==="q"}">Все редкости на +${k.split("_")[1]}</button>`:""}${multi("l")?`<button data-mode="l" aria-pressed="${it.mode==="l"}">Разная заточка</button>`:""}</div>`:""}<div class="ch" id="ch"></div><p class="m" style="margin-top:8px">${it.mode==="one"?o.ok?"Синяя полоса показывает, где цена держалась чаще всего за 2 недели.":"":"Насколько цена ушла от своего уровня в начале графика."}</p>${table()}`:`<p class="m">Графика пока нет: сайту нужны цены за каждый день. ${info.source==="api"?"Продаж этого варианта было слишком мало.":"Он появится после первого обновления с ключом игры."}</p>`}</section>
<section><h3>Посчитать перекуп</h3><p class="m">Бери не дороже, чтобы заработать:</p><div class="buy">${[5,10,20].map(m=>{const x=Math.floor(v.p*NET/(1+m/100)),s=v.q?share(v,x):null;return`<button data-buy="${x}">${m}% прибыли<span class="num">${sh(x)} ₽</span>${s===null?"":`<span>${s<.05?"почти не бывает":"так дёшево "+Math.round(s*100)+"% продаж"}</span>`}</button>`}).join("")}</div>
<div class="ctl"><label>Куплю за 1 шт., ₽<input id="cb" type="number" min="0" inputmode="numeric" value="${it.buy}"></label><label>Продам за 1 шт., ₽<input id="cs" type="number" min="0" inputmode="numeric" value="${it.sell}"></label><label>Количество<input id="cn" type="number" min="1" inputmode="numeric" value="${it.cnt}"></label></div><div class="big" id="res" aria-live="polite"></div>
<div class="act"><button class="go" data-add>Добавить в мои сделки</button><button data-copy>Скопировать название</button></div><p id="msg" class="m" role="status" style="margin:10px 0 0"></p></section>${sharp(d,k)}`:`<p class="warn">Для этого варианта продаж нет. Выбери другой в таблице.</p>`}</div>`;
  if(v){calc();if(graph)chart($("ch"),series(d,k,it.mode),it.mode!=="one")}
}
function table(){const S=series(it.d,it.k,it.mode),I=[...new Set(S.flatMap(s=>stat(s.v).pts.map(p=>p.i)))].sort((a,b)=>b-a);return`<details><summary>Показать числами</summary><div class="tb"><table><thead><tr><th>День</th>${S.map(s=>`<th>${S.length>1?s.name:"Цена, ₽"}</th>`).join("")}${S.length===1?"<th>Продаж</th>":""}</tr></thead><tbody>${I.map(i=>`<tr><td>${day(i)}</td>${S.map(s=>`<td>${s.v.h[i]?nf(s.v.h[i]):""}</td>`).join("")}${S.length===1?`<td>${S[0].v.m?.[i]||""}</td>`:""}</tr>`).join("")}</tbody></table></div></details>`}
function sharp(d,k){if(!d.w)return"";const q=k.split("_")[0],a=d.w[q+"_0"];if(!a||a.lot)return"";const R=Object.keys(d.w).filter(x=>x[0]===q&&!x.endsWith("_0")&&!d.w[x].lot).sort((x,y)=>x.split("_")[1]-y.split("_")[1]);if(!R.length)return"";
  return`<section><h3>Стоит ли точить</h3><p class="m">${QN[q]}: сколько остаётся на заточку, если купить +0 за ${sh(a.p)} ₽ и продать заточенный, уже после комиссии.</p><div class="tb"><table><thead><tr><th>Заточка</th><th>Цена, ₽</th><th>Остаётся на заточку, ₽</th></tr></thead><tbody>${R.map(x=>{const b=d.w[x],g=b.p*NET-a.p;return`<tr><td>+${x.split("_")[1]}${b.n<3?` <span class="warn">мало продаж</span>`:""}</td><td>${sh(b.p)}</td><td class="${cls(g)}">${g>0?sh(g):"в минус "+sh(-g)}</td></tr>`}).join("")}</tbody></table></div></section>`}
function calc(){const b=it.buy,s=it.sell,n=it.cnt,g=(s*NET-b)*n;$("res").innerHTML=`<div><span class="m">Прибыль после 5%</span><span class="num ${cls(g)}">${g>0?"+":""}${f(g)}</span></div><div><span class="m">Это от вложенного</span><span class="num ${cls(g)}">${b>0?pc((s*NET/b-1)*100):"нет цены"}</span></div><div><span class="m">В ноль, если продать за</span><span class="num">${f(Math.ceil(b/NET))}</span></div>`}
function fill(){const v=get(it.d,it.k);if(!v)return;it.sell=v.p;it.buy=v.b&&v.b<v.p*NET?v.b:Math.floor(v.p*NET/1.1);it.cnt=1}
let from=false;
function openItem(id,k){const d=BY.get(id);if(!d)return closeItem();if(d.w&&!d.w[k])k=d.top;if(!d.w)k="";const same=it&&it.d.id===id&&dlg.open;it={d,k,mode:same?it.mode:"one"};fill();const y=dlg.scrollTop,mx=dlg.querySelector(".mx")?.scrollLeft;card();if(!dlg.open)dlg.showModal();dlg.scrollTop=same?y:0;if(same&&mx!==undefined)dlg.querySelector(".mx").scrollLeft=mx;document.documentElement.style.overflow="hidden"}
function closeItem(){it=null;document.documentElement.style.overflow="";if(dlg.open)dlg.close()}
const leave=()=>{if(from){from=false;history.back()}else location.hash="#/"+(sec||"price")};
function route(){const[a,b,c]=location.hash.replace(/^#\/?/,"").split("/");if(a==="item"){if(!sec)section(BY.get(b)?.w?"arts":"price");openItem(b,c)}else{closeItem();from=false;section(V[a]?a:"price")}}

// ---------- события ----------
addEventListener("hashchange",route);
document.addEventListener("click",x=>{const o=x.target.closest("[data-open]");if(o){from=!dlg.open;location.hash="#/item/"+o.dataset.open}});
main.addEventListener("click",x=>{const b=x.target.closest("button");if(!b)return;const s=st[sec];
  if(b.dataset.chip!==undefined){if(sec==="price")s.k=b.dataset.chip;if(sec==="arts")s.r=+b.dataset.chip;if(sec==="flip")s.t=b.dataset.chip;s.lim=60;const sl=main.querySelector(".chips").scrollLeft;section(sec,true);main.querySelector(".chips").scrollLeft=sl;main.querySelector(`[data-chip="${CSS.escape(b.dataset.chip)}"]`)?.focus({preventScroll:true})}
  else if(b.dataset.w){s.w=b.dataset.w;b.parentNode.querySelectorAll("button").forEach(z=>z.setAttribute("aria-pressed",z===b));list()}
  else if(b.dataset.more!==undefined){s.lim+=60;list()}
  else if(b.dataset.del){deals=deals.filter(d=>String(d.t)!==b.dataset.del);mem.set("deals",deals);list()}
  else if(b.dataset.sold){const d=deals.find(d=>String(d.t)===b.dataset.sold),p=prompt("За сколько продал 1 шт., ₽?",get(BY.get(d.id),d.k)?.p||d.p),n=+String(p??"").replace(/[^\d.]/g,"");if(p!==null&&n>0){d.s=n;mem.set("deals",deals);list()}}});
main.addEventListener("input",x=>{const k=x.target.dataset.f;if(!k)return;const s=st[sec];s[k]=x.target.value;s.lim=60;if(sec==="flip")mem.set("flip",{bud:s.bud,min:s.min,n:s.n,k:s.k,sc:s.sc});list()});
dlg.addEventListener("cancel",x=>{x.preventDefault();leave()});
dlg.addEventListener("click",x=>{if(x.target===dlg)return leave();const b=x.target.closest("button");if(!b||!it)return;const z=b.dataset;
  if(z.x!==undefined)leave();
  else if(z.v){history.replaceState(null,"","#/item/"+it.d.id+"/"+z.v);openItem(it.d.id,z.v);dlg.querySelector(`[data-v="${z.v}"]`)?.focus({preventScroll:true})}
  else if(z.mode){it.mode=z.mode;const y=dlg.scrollTop;card();dlg.scrollTop=y;dlg.querySelector(`[data-mode="${z.mode}"]`)?.focus({preventScroll:true})}
  else if(z.buy){it.buy=+z.buy;$("cb").value=it.buy;calc()}
  else if(z.fav!==undefined){const i=it.d.id;fav.has(i)?fav.delete(i):fav.add(i);mem.set("fav",[...fav]);b.setAttribute("aria-pressed",fav.has(i));if(sec==="price")list()}
  else if(z.add!==undefined){if(!(it.buy>0))return void($("msg").textContent="Впиши цену покупки.");deals.unshift({id:it.d.id,k:it.k,p:it.buy,n:Math.max(1,it.cnt||1),t:Date.now()});$("msg").innerHTML=mem.set("deals",deals)?`Добавлено. <a href="#/deals">Открыть мои сделки</a>`:"Браузер не даёт сохранять записи. Проверь, не включён ли приватный режим.";if(sec==="deals")list()}
  else if(z.copy!==undefined)(navigator.clipboard?.writeText(it.d.ru)||Promise.reject()).then(()=>$("msg").textContent="Название скопировано.",()=>$("msg").textContent="Не удалось скопировать: "+it.d.ru)});
dlg.addEventListener("input",x=>{const k={cb:"buy",cs:"sell",cn:"cnt"}[x.target.id];if(k){it[k]=+x.target.value||0;calc()}});
let rw=innerWidth;addEventListener("resize",()=>{if(innerWidth===rw)return;rw=innerWidth;if(it&&$("ch"))chart($("ch"),series(it.d,it.k,it.mode),it.mode!=="one")});

// ---------- обновление ----------
function ago(){const m=Math.max(0,Math.round((Date.now()-Date.parse(info.updated))/6e4));
  $("upd").textContent="Регион "+info.region+". Цены за "+new Date(info.updated).toLocaleString("ru-RU",{day:"numeric",month:"long",hour:"2-digit",minute:"2-digit"})+(m<60?` (${m} мин. назад)`:m<2880?` (${Math.round(m/60)} ч. назад)`:` (${Math.round(m/1440)} дн. назад)`)+(m>360?". Они могли устареть, проверь лоты в игре.":".");
  $("src").innerHTML=info.source==="api"?'Цены берутся из <a href="https://eapi.stalzone.com">официального API STALZONE</a> и обновляются примерно раз в 2 часа.':'Это стартовые цены с <a href="https://craftzone.drouz.com/auction">CraftZone</a> и <a href="https://stalzone.krum3l.dev">Stalzone Toolkit</a>. Автообновление ещё не включено.'}
async function refresh(){
  try{const r=await fetch("prices.json?t="+Math.floor(Date.now()/3e5));if(!r.ok)throw 0;const j=await r.json();
    if(!info.updated||j.updated>info.updated){const first=!info.updated;load(j);if(first)route();else if(!it&&!main.contains(document.activeElement))section(sec,true)}ago()}
  catch(e){if(info.updated)return ago();$("upd").textContent="Цены не загрузились.";main.innerHTML=`<div class="empty"><p>Не удалось загрузить цены. Проверь интернет и попробуй ещё раз.</p><button class="go" onclick="location.reload()">Загрузить снова</button></div>`;console.error(e)}}
refresh();setInterval(()=>document.hidden||refresh(),6e5);
if(location.protocol==="https:"&&"serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});
