"use strict";
// Раздел «Ещё», калькулятор доната, ёлочка, помощник для Снеговика и карта. Файл грузится, только когда их открыли.
document.head.append(Object.assign(document.createElement("style"),{textContent:`
.tl .i{padding:12px;stroke:var(--sky);fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.tl{text-decoration:none;color:var(--ink);grid-template-columns:52px minmax(0,1fr)}.tl b{font-family:Tektur,Golos,sans-serif;grid-row:1}.tl .m{grid-row:2}
.sw{display:flex;align-items:center;gap:12px;min-height:52px;font-size:16px;color:var(--ink);cursor:pointer;border-bottom:1px solid #14244f;padding:8px 6px}.sw input{width:24px;height:24px;min-height:0;accent-color:var(--blue)}
.dn{display:grid;grid-template-columns:52px minmax(0,1fr) 104px;gap:4px 12px;align-items:center;border-bottom:1px solid #14244f;padding:12px 6px}.dn .i{grid-row:1/3}.dn b{font-size:17px;line-height:1.25}.dn .m{line-height:1.4}.dn label{grid-column:3;grid-row:1/3}.dn input{padding:6px 10px;text-align:right}
.gf{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 14px;align-items:center;border-bottom:1px solid #14244f;padding:12px 6px}.gf.best{background:var(--p1)}.gf .num{font-size:20px;text-align:right}.gf label{grid-column:1/-1;max-width:260px}.gf b{font-size:17px}
.bd{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;max-width:560px;margin-bottom:14px}.bd button{aspect-ratio:1;padding:0;position:relative;font:700 clamp(14px,4vw,20px) Tektur,Golos,sans-serif;background:var(--p1);border-width:2px;color:var(--mute);min-height:0}
.bd .next{border-color:#fff;box-shadow:0 0 0 3px var(--blue);color:#fff}.bd .r0{background:#1b2233;border-style:dashed;border-color:#8793b3;color:#8793b3}.bd .r1{background:#1b2233;border-style:dashed;border-color:var(--warn);color:var(--warn)}.bd .r2{background:#8a5a08;border-style:dashed;border-color:#fff;color:#fff}.bd .r3{background:#8a5a08;border-style:dashed;border-color:var(--warn);color:#fff}.bd .sel{outline:3px solid var(--sky);outline-offset:2px}.bd .hot{color:var(--warn)}
.res4{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px;max-width:560px;margin-bottom:14px}.res4 button{text-align:left;display:grid;gap:1px;padding:10px 12px}.res4 button small{color:var(--mute);font-size:13px;line-height:1.3}
.mapf{width:100%;height:min(72dvh,760px);border:1px solid var(--line);border-radius:6px;background:var(--p1)}
.mymap{position:relative;overflow:auto;max-height:72dvh;border:1px solid var(--line);border-radius:6px;background:var(--p1);touch-action:pan-x pan-y}.mymap div{position:relative;width:max-content}.mymap img{display:block;max-width:none}.pin{position:absolute;transform:translate(-50%,-50%);width:30px;height:30px;min-height:0;padding:0;border-radius:50%;border:3px solid #000;background:var(--c);color:#000;font:700 14px Golos,sans-serif;box-shadow:0 0 0 2px var(--c)}.pin.sel{box-shadow:0 0 0 4px #fff}
.sum b{display:block}.lg td:last-child,.lg th:last-child{text-align:left}`}));
const SVGI=p=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>`;
const nv=(v,d=0)=>{const n=Number(String(v??"").replace(/\s/g,"").replace(",","."));return isFinite(n)&&n>=0?n:d};
const priceOf=id=>{const d=BY.get(id);return d&&d.p>0?d:null};

// ---------- «Ещё» ----------
V.more={still:true,
  shell(){const L=[
    ["build","M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4","Калькулятор сборок","Броня, контейнер и артефакты: живучесть, скорость, заражения и цена"],
    ["mods","M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9","Модули","Сколько стоят модули и каждый плюс"],
    ["deals","M4 8h16v11H4zM9 8V5h6v3","Мои сделки","Что купил, что продал и сколько заработал"],
    ["donate","M12 3a9 9 0 100 18 9 9 0 000-18zM9 9h4a2 2 0 010 4h-3a2 2 0 000 4h5M12 7v10","Калькулятор доната","Что купить за сталкоины, чтобы продать дороже"],
    ["tree","M12 3l5 6h-3l4 5h-4l4 5H6l4-5H6l4-5H7zM12 19v3","Ёлочка и подарки","Сколько подарков нужно до твоей лиги и во что это обойдётся"],
    ["snow","M12 3a4 4 0 100 8 4 4 0 000-8zM12 11a5 5 0 100 10 5 5 0 000-10zM10.5 6.5h.01M13.5 6.5h.01M5 13l3 1M19 13l-3 1","Помощник для Снеговика","Какую клетку открыть, чтобы быстрее найти четыре кейса"],
    ["map","M9 4L4 6v14l5-2 6 2 5-2V4l-5 2zM9 4v14M15 6v14","Карта Зоны","Тайники, сейфы и события, плюс твои метки"],
    ["snake","M4 18h10a4 4 0 000-8H9a3 3 0 010-6h7M19 4h.01","Змейка","ЦА в разведке собирает сталкоины"],
    ["install","M7 3h10v18H7zM11 18h2","Установить на телефон","Прайс откроется своей иконкой, как приложение"]];
    return`<div class="head"><h1>Ещё</h1></div>${L.map(([h,p,t,s])=>`<a class="row tl" href="#/${h}">${SVGI(p)}<b>${t}</b><span class="m">${s}</span></a>`).join("")}
    <label style="margin-top:22px;max-width:360px">Оформление сайта<select data-deco>${opts([["auto","По календарю"],["off","Выключить"],...(window.DECOS||[])],mem.get("deco","auto"))}</select></label>${key?.n?`<p class="m" style="margin-top:14px">Ты вошёл как ${esc(key.n)}.</p>`:""}`},
  on(x){if(x.type==="change"&&x.target.dataset.deco!==undefined){mem.set("deco",x.target.value);window.deco?.()}}
};

// ---------- донат ----------
// Цены в сталкоинах из магазина игры: [предмет, сталкоины, штук в пакете]. Сверено 26.12.2026.
const SHOP=[["g49mp",1499,1],["zz02n",2299,1],["5l6n0",3499,1],["2opw0",599,1],["3gv2z",1497,1],["7l9d3",2394,1],["y3nmw",39,1],["y3nmw",369,10],["y3nmw",869,25],["l0og1",29,1],["l0og1",269,10],["l0og1",649,25],["j0w96",19,1],["j0w96",179,10],["j0w96",419,25],
  ["6wlq6",1999,1],["2ogqm",1699,1],["zzoln",1699,1],["j5go6",1699,1],["wj0dd",1699,1],["m0ym7",1699,1],["g4pn5",899,1],["wjz6o",799,1],["1r1wg",799,1],["ly521",799,1],["n4g01",799,1],["zzo3m",799,1],["oknm0",799,1],["p65pw",799,1]];
const DON=Object.assign({sk:1500,bonus:0,eur:"",own:{}},mem.get("don",{}));
function donRows(){const have=Math.floor(nv(DON.sk)*(1+nv(DON.bonus)/100));
  return SHOP.map(([id,sk,n])=>{const c=nv(DON.own[id+"_"+n],sk)||sk,d=BY.get(id),cat=X.find(x=>x.id===id)||d,p=priceOf(id)?d.p:0,rate=p?p*NET*n/c:0,cnt=Math.floor(have/c);return{id,n,c,d:cat,p,v:d?.v||0,rate,cnt,sum:p*NET*n*cnt,rest:have-cnt*c}}).sort((a,b)=>b.rate-a.rate||a.c-b.c)}
V.donate={
  shell:()=>`<div class="head"><h1>Калькулятор доната</h1><p>Что купить в магазине игры за сталкоины и продать на аукционе, чтобы получить больше рублей. Комиссия 5% уже вычтена.</p></div>
  <div class="ctl"><label>Сталкоинов покупаешь<input data-d="sk" inputmode="numeric" value="${esc(DON.sk)}"></label><label>Бонус пополнения, %<input data-d="bonus" inputmode="numeric" value="${esc(DON.bonus)}"></label><label>Сколько за них платишь, €<input data-d="eur" inputmode="decimal" placeholder="Необязательно" value="${esc(DON.eur)}"></label></div><div id="out"></div>`,
  list(){const R=donRows(),ok=R.filter(r=>r.rate&&r.cnt),pool=ok.some(r=>r.v>=1)?ok.filter(r=>r.v>=1):ok,sure=pool.sort((a,b)=>b.sum-a.sum)[0],eur=nv(DON.eur),big=priceOf("j0gv7");
    const top=sure?`<div class="sum"><div><span class="m">Выгоднее всего</span><b>${esc(sure.d?.ru||sure.id)}${sure.n>1?", пакет "+sure.n+" шт.":""}</b></div><div><span class="m">Купишь ${sure.cnt}, останется ${nf(sure.rest)} СК</span><span class="num u">≈ ${sh(sure.sum)} ₽</span></div>${eur?`<div><span class="m">1 млн рублей обойдётся в</span><span class="num">${nf(eur/(sure.sum/1e6),2)} €</span></div>`:""}${big?`<div><span class="m">Хватит на огромные подарки</span><span class="num">≈ ${nf(Math.floor(sure.sum/big.p))} шт.</span></div>`:""}</div>`:`<div class="empty"><p>На эту сумму ничего не купить. Впиши больше сталкоинов.</p></div>`;
    return top+`<p class="m">Цены в сталкоинах сверены 26 декабря и могут отличаться у тебя в магазине. Если отличаются, впиши свою справа, она запомнится. Вещи после покупки проверь: некоторые нельзя передать, если их надеть.</p>`+
    R.map(r=>`<div class="dn">${r.d?icon(r.d):'<span class="i"></span>'}<b>${esc(r.d?.ru||r.id)}${r.n>1?` <span class="m">${r.n} шт.</span>`:""}</b><span class="m">${r.rate?`${nf(r.rate)} ₽ за 1 СК, ${r.v>=1?"продаётся ≈"+nf(r.v)+" в день":'<span class="warn">продаётся редко</span>'}`:"на EU давно не продавали"}</span><label>Цена, СК<input data-own="${r.id}_${r.n}" inputmode="numeric" value="${r.c}"></label></div>`).join("")},
  on(x){if(x.type!=="input"&&x.type!=="change")return;const t=x.target,k=t.dataset.d,o=t.dataset.own;if(k)DON[k]=t.value;else if(o){const n=nv(t.value);if(n)DON.own[o]=n;else delete DON.own[o];if(x.type==="input")return void mem.set("don",DON)}else return;mem.set("don",DON);put($("out"),V.donate.list())}
};
const icon=d=>img(d);

// ---------- ёлочка ----------
// Очки украшений по уровням измерили игроки (открытый калькулятор ghostgames462-spec/stalzone-calc): [значение на 6 уровне, прибавка за уровень].
// Слоты: верхушка, три мишуры, две гирлянды (проценты) и восемь игрушек. С уровня L на следующий нужно 2^L таких же украшений.
const SETS={master:["Мастерский",[29523,978],[[9539,373],[14308,561],[19078,691.5]],[[103.6,7.9],[116.6,8.4]],[5419,84]],veteran:["Ветеранский",[19800,775],[[6450,138],[9675,207],[12900,277]],[[75,5.7],[84.5,6.1]],[3700,32]],stalker:["Сталкерский",[13100,510],[[4250,91],[6375,137],[8500,183]],[[52,4],[58.5,4.2]],[2450,21]],novice:["Новичковый",[8400,330],[[2750,59],[4125,89],[5500,118]],[[36,2.8],[40.5,3]],[1600,14]]};
// Доля украшений нужного набора в каждом подарке (14 вещей набора из всех, что в нём бывают).
const GIFTS=[["huge","Огромный подарок","j0gv7",{master:14/21}],["large","Большой подарок","465r",{master:14/35,veteran:14/35}],["normal","Обычный подарок","w102",{veteran:.5,stalker:.5}],["small","Маленький подарок","",{stalker:.5,novice:.5}],["modest","Скромный подарок","",{novice:1}]];
const LEAGUES=[["70000","Деревянная"],["130000","Бронзовая"],["300000","Серебряная"],["480000","Золотая"],["own","Своё число"]];
const TREE=Object.assign({goal:"480000",own:"",now:"",set:"master",flat:"",price:{}},mem.get("tree",{}));
const pts=(s,l)=>Math.max(0,s[0]+s[1]*(l-6));
// Средний счёт, если на каждый слот пришло в среднем c украшений: слоты заполняются независимо, поэтому хватает распределения Пуассона.
function levels(c){const P=[];let cdf=0,L=0,p=Math.exp(-c),k=0,left=1;if(c>400){const sd=Math.sqrt(c),F=x=>{const z=(x-c)/sd,t=1/(1+.2316419*Math.abs(z)),d=.3989423*Math.exp(-z*z/2)*t*(.3193815+t*(-.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));return z>0?1-d:d};for(L=0;L<26;L++){const a=F(2**L-1.5+(L?0:-1e9)),b=F(2**(L+1)-1.5);P.push(Math.max(0,b-a))}return P}
  for(L=0;L<26&&left>1e-9;L++){let s=0;for(;k<2**(L+1)-1;k++){s+=p;p*=c/(k+1)}P.push(s);left-=s}return P}
function score(set,c){const[,top,tin,gar,toy]=SETS[set],P=levels(c),E=s=>P.reduce((a,p,l)=>l?a+p*pts(s,l):0,0);return(E(top)+tin.reduce((a,s)=>a+E(s),0)+8*E(toy))*(1+(E(gar[0])+E(gar[1]))/100)}
function solve(f,goal,hi=2e6){if(f(hi)<goal)return Infinity;let lo=0;for(let i=0;i<40&&hi-lo>.5;i++){const m=(lo+hi)/2;f(m)<goal?lo=m:hi=m}return Math.ceil(hi)}
V.tree={
  shell:()=>`<div class="head"><h1>Ёлочка и подарки</h1><p>Сколько ещё подарков открыть, чтобы дойти до лиги, и какие выгоднее купить на аукционе.</p></div>
  <div class="ctl"><label class="wide">До какой лиги<select data-t="goal">${opts(LEAGUES.map(([v,t])=>[v,v==="own"?t:`${t}, ${nf(+v)} очков`]),TREE.goal)}</select></label><label id="ownl" ${TREE.goal==="own"?"":"hidden"}>Сколько очков нужно<input data-t="own" inputmode="numeric" value="${esc(TREE.own)}"></label><label>Очков сейчас<input data-t="now" inputmode="numeric" placeholder="0" value="${esc(TREE.now)}"></label><label>Собираешь набор<select data-t="set">${opts(Object.entries(SETS).map(([k,v])=>[k,v[0]]),TREE.set)}</select></label><label>Из них за снежинки и икру<input data-t="flat" inputmode="numeric" placeholder="0" value="${esc(TREE.flat)}"></label></div><div id="out"></div>`,
  list(){const goal=TREE.goal==="own"?nv(TREE.own):+TREE.goal,cur=nv(TREE.now),flat=Math.min(cur,nv(TREE.flat)),set=TREE.set;if(!goal)return`<div class="empty"><p>Впиши, сколько очков нужно.</p></div>`;if(cur>=goal)return`<div class="empty"><p class="u">Эта цель уже выполнена. Выбери следующую лигу.</p></div>`+this.info();
    const c0=cur>flat?solve(x=>score(set,x/100),cur-flat,1e8)/100:0;
    const R=GIFTS.map(([k,name,id,sh])=>{const share=sh[set]||0,d=id?BY.get(id):[...D,...X].find(z=>z.ru===name),auto=d?.p||0,p=nv(TREE.price[k],auto)||auto,n=share?solve(x=>score(set,c0+x*share/14)+flat+x,goal):Infinity;return{k,name,n,p,auto,cost:p&&isFinite(n)?n*p:0}}),W=R.filter(r=>isFinite(r.n)),best=W.filter(r=>r.cost).sort((a,b)=>a.cost-b.cost)[0];
    return`<div class="sum"><div><span class="m">Осталось набрать</span><span class="num">${nf(goal-cur)}</span></div>${best?`<div><span class="m">Дешевле всего</span><b>${best.name}</b></div><div><span class="m">Примерно</span><span class="num u">${nf(best.n)} шт., ${sh(best.cost)} ₽</span></div>`:""}</div>
    ${W.map(r=>`<div class="gf${r===best?" best":""}"><b>${r.name}</b><span class="num">≈ ${nf(r.n)} шт.</span><span class="m">${r.p?"если открывать только их":"цены на аукционе EU нет, впиши свою"}</span><span class="m" style="text-align:right">${r.cost?"≈ "+sh(r.cost)+" ₽":""}</span><label>Цена за штуку, ₽<input data-p="${r.k}" inputmode="numeric" value="${r.p||""}" placeholder="0"></label></div>`).join("")}
    ${W.some(r=>r.n>3e3)?`<p class="warn" style="margin-top:14px">Числа больше 3 000 очень примерные: на таких высоких уровнях очки никто точно не измерял.</p>`:""}
    <p class="m" style="margin-top:14px">Это средний результат. Украшения выпадают случайно, поэтому бери запас 10–15%. Очки по уровням измерили игроки, у разработчиков точных таблиц нет. Каждый подарок ещё даёт снежинку, она посчитана как 1 очко.</p>${this.info()}`},
  info:()=>`<h2 class="sub">Что дают уровни ёлочки</h2><div class="tb lg"><table><thead><tr><th>Уровень</th><th>Награда</th></tr></thead><tbody>${["2 кейса сразу и 1 кейс в день из календаря","5 кейсов сразу и 2 кейса в день","Лотерея Снеговика и 3 кейса в день","10 кейсов сразу","Рудольф и 4 кейса в день","20 кейсов сразу","Кейсы в магазине и 5 кейсов в день"].map((t,i)=>`<tr><td>${i+1}</td><td style="white-space:normal">${t}</td></tr>`).join("")}</tbody></table></div><p class="m">Борьба за Платиновую и Ледяную лиги идёт до 30 декабря, 23:59. Лиги до Золотой можно брать до 13 января. 10 снежинок меняются на 1 уголёк для Снеговика или на 10 очков.</p>`,
  on(x){if(x.type!=="input"&&x.type!=="change")return;const t=x.target;if(t.dataset.t){TREE[t.dataset.t]=t.value;$("ownl").hidden=TREE.goal!=="own"}else if(t.dataset.p){if(nv(t.value))TREE.price[t.dataset.p]=nv(t.value);else delete TREE.price[t.dataset.p];if(x.type==="input")return void mem.set("tree",TREE)}else return;mem.set("tree",TREE);clearTimeout(this.w);this.w=setTimeout(()=>sec==="tree"&&put($("out"),V.tree.list()),120)}
};

// ---------- Снеговик ----------
// Поле 5 на 6, четыре кейса. Рамка клетки жёлтая, если кейс есть у соседа сверху, снизу, слева или справа.
// Держим все 27 405 раскладов и оставляем те, что сходятся с открытыми клетками.
const ADJ=Array.from({length:30},(_,i)=>{const r=i/6|0,c=i%6;return(r?1<<i-6:0)|(r<4?1<<i+6:0)|(c?1<<i-1:0)|(c<5?1<<i+1:0)});
let ALLS=null;const layouts=()=>{if(ALLS)return ALLS;ALLS=[];for(let a=0;a<27;a++)for(let b=a+1;b<28;b++)for(let c=b+1;c<29;c++)for(let d=c+1;d<30;d++)ALLS.push(1<<a|1<<b|1<<c|1<<d);return ALLS};
const hit=(L,i)=>(L>>i&1?2:0)+(L&ADJ[i]?1:0),SN=Object.assign({o:[],turbo:false},mem.get("snow",{}));let snSel=-1;
function think(){const o=SN.o,seen=new Set(o.map(x=>x[0]));let S=layouts();for(const[i,r]of o)S=S.filter(L=>hit(L,i)===r);const n=S.length,P=[];let best=-1,bv=-1;
  for(let i=0;i<30;i++){const c=[0,0,0,0];for(const L of S)c[hit(L,i)]++;const g=n?(c[2]+c[3])/n:0;P.push(g);if(!n||seen.has(i))continue;let h=0;for(const x of c)if(x)h-=x/n*Math.log2(x/n);const v=g===1?99:h+g;if(v>bv){bv=v;best=i}}return{n,P,best}}
V.snow={still:true,
  shell:()=>`<div class="head"><h1>Помощник для Снеговика</h1><p>Открывай в игре клетку с синей рамкой, отмечай здесь, что выпало. Помощник сам считает, где кейсы. В среднем хватает 11 клеток из 30.</p></div><div id="out"></div>`,
  list(){const{n,P,best}=think(),at=new Map(SN.o),gold=SN.o.filter(x=>x[1]>1).length,done=gold===4;if(snSel<0&&!done&&n)snSel=best;const cell=i=>`ряд ${(i/6|0)+1}, место ${i%6+1}`;
    return`<div class="bd" role="group" aria-label="Поле 5 на 6">${P.map((p,i)=>{const r=at.get(i),c=[r!==undefined?"r"+r:"",i===best&&!done?"next":"",i===snSel&&!done?"sel":"",r===undefined&&p>=.4?"hot":""].join(" ");return`<button class="${c}" data-c="${i}" aria-label="${cell(i)}: ${r!==undefined?["пусто","пусто, рамка жёлтая","кейс","кейс, рамка жёлтая"][r]:"шанс кейса "+Math.round(p*100)+"%"}">${r===undefined?(done?"":Math.round(p*100)+"%"):r>1?"★":"✕"}</button>`}).join("")}</div>
    ${done?`<div class="empty" style="margin-bottom:14px"><p class="u">Все четыре кейса найдены за ${pl(SN.o.length,"клетку","клетки","клеток")}. Остальное можно не открывать.</p></div>`:!n?`<div class="empty" style="margin-bottom:14px"><p class="warn">Так не бывает: отметки спорят друг с другом. Отмени последнюю и проверь цвет рамки.</p></div>`:`<p>${snSel===best?"Открой":"Выбрана"} клетку: <b>${cell(snSel)}</b>. Что выпало?</p><div class="res4">${[["Пусто","Рамка не жёлтая"],["Пусто, жёлтая рамка","Кейс рядом"],["Кейс","Рамка не жёлтая"],["Кейс, жёлтая рамка","Рядом ещё один кейс"]].map(([a,b],r)=>`<button data-r="${r}">${a}<small>${b}</small></button>`).join("")}</div>`}
    <div class="act" style="margin:0 0 14px"><button data-z ${SN.o.length?"":"disabled"}>Отменить ход</button><button data-n ${SN.o.length?"":"disabled"}>Новая карта</button></div>
    <label class="sw"><input type="checkbox" data-turbo ${SN.turbo?"checked":""}>Это Турбовик, клетка стоит 10 угольков</label>
    <p class="m" style="margin-top:12px">Найдено кейсов: ${gold} из 4. Потрачено угольков: ${nf(SN.o.length*(SN.turbo?10:1))}. Осталось возможных раскладов: ${nf(n)}.</p>`},
  on(x){if(x.type==="change"&&x.target.dataset.turbo!==undefined){SN.turbo=x.target.checked;mem.set("snow",SN);list();return}if(x.type!=="click")return;const b=x.target.closest("button");if(!b)return;const z=b.dataset;
    if(z.c!==undefined){const i=+z.c;if(SN.o.some(o=>o[0]===i))return;snSel=i}else if(z.r!==undefined){if(snSel<0)return;SN.o.push([snSel,+z.r]);snSel=-1}else if(z.z!==undefined){SN.o.pop();snSel=-1}else if(z.n!==undefined){SN.o=[];snSel=-1}else return;
    mem.set("snow",SN);put($("out"),V.snow.list())}
};

// ---------- карта ----------
const MAPS=[["north-zone","Северная Зона"],["south-zone","Южная Зона"],["lyubech","Любеч-3"],["graveyard","Могильник"],["labyrinth","Лабиринт"],["my","Мои метки"]];
const PINS=[["#ffcf66","Тайник"],["#ff8a80","Опасно"],["#4bd79d","Убежище"],["#dc92f7","Артефакты"],["#9ab7ff","Другое"]];
const MP=Object.assign({m:"north-zone",pins:[],c:0,z:1},mem.get("map",{}));let mapUrl="",pinSel=-1;
const mdb=()=>new Promise((a,b)=>{const q=indexedDB.open("sz-map",1);q.onupgradeneeded=()=>q.result.createObjectStore("f");q.onsuccess=()=>a(q.result);q.onerror=()=>b(q.error)});
const mget=async()=>{const d=await mdb();return new Promise((a,b)=>{const q=d.transaction("f").objectStore("f").get("img");q.onsuccess=()=>a(q.result);q.onerror=()=>b(q.error)})},mset=async v=>{const d=await mdb();return new Promise((a,b)=>{const t=d.transaction("f","readwrite");v?t.objectStore("f").put(v,"img"):t.objectStore("f").delete("img");t.oncomplete=()=>a();t.onerror=()=>b(t.error)})};
V.map={still:true,
  shell:()=>`<div class="head"><h1>Карта Зоны</h1></div>${chips("Локация",MAPS,MP.m)}<div id="out"></div>`,
  list(){if(MP.m!=="my"){const u="https://stalzone.wiki/maps/"+MP.m,t=MAPS.find(m=>m[0]===MP.m)[1];return`<iframe class="mapf" src="${u}" title="Карта: ${t}" loading="lazy" allow="fullscreen" referrerpolicy="no-referrer"></iframe><p class="m" style="margin-top:10px">Карта сделана командой STALZONE WIKI. Если она здесь не открылась, <a href="${u}" target="_blank" rel="noopener">открой её на их сайте</a>.</p>`}
    if(!mapUrl)return`<div class="empty"><p>Сделай в игре скриншот карты и добавь его сюда. На нём можно ставить свои метки: тайники, опасные места, убежища. Картинка и метки остаются только на этом устройстве.</p><label class="go" style="display:inline-block;color:#fff;border-radius:6px;padding:12px 16px;font-size:16px;cursor:pointer">Выбрать скриншот<input type="file" accept="image/*" data-img style="position:absolute;width:1px;height:1px;opacity:0"></label><p id="mm" class="d" role="alert"></p></div>`;
    const s=MP.pins[pinSel];return`<div class="seg" role="group" aria-label="Вид метки">${PINS.map(([c,t],i)=>`<button data-pc="${i}" aria-pressed="${i===MP.c}"><span class="q" style="--c:${c}">${t}</span></button>`).join("")}</div>
    <div class="mymap" id="mw"><div><img id="mi" src="${mapUrl}" alt="Твоя карта" style="width:${Math.round(MP.z*100)}vw">${MP.pins.map((p,i)=>`<button class="pin${i===pinSel?" sel":""}" data-pin="${i}" style="left:${p.x*100}%;top:${p.y*100}%;--c:${PINS[p.c][0]}" aria-label="${esc(PINS[p.c][1]+(p.t?": "+p.t:""))}">${i+1}</button>`).join("")}</div></div>
    ${s?`<div class="ctl" style="margin-top:12px"><label class="wide">Подпись к метке ${pinSel+1}<input data-pt value="${esc(s.t||"")}" maxlength="60" placeholder="Например: сейф за забором"></label><button data-pd>Удалить метку</button></div>`:`<p class="m" style="margin-top:10px">Нажми на карту, чтобы поставить метку. Нажми на метку, чтобы подписать её или удалить.</p>`}
    <div class="act"><button data-mz="1">Крупнее</button><button data-mz="-1">Мельче</button><button data-mx>Убрать карту</button></div>`},
  async start(){if(MP.m!=="my"||mapUrl)return;try{const f=await mget();if(f){mapUrl=URL.createObjectURL(f);if(sec==="map"&&MP.m==="my")list()}}catch{}},
  on(x){const t=x.target,save=()=>mem.set("map",MP),again=()=>{const w=$("mw"),l=w?.scrollLeft,y=w?.scrollTop;list();if($("mw")){$("mw").scrollLeft=l;$("mw").scrollTop=y}};
    if(x.type==="change"&&t.dataset.img!==undefined){const f=t.files[0];if(!f)return;if(!/^image\//.test(f.type)||f.size>3e7)return void($("mm").textContent="Нужна картинка до 30 МБ.");mset(f).catch(()=>{});mapUrl=URL.createObjectURL(f);MP.pins=[];MP.z=innerWidth<760?2:1;pinSel=-1;save();list();return}
    if(x.type==="input"&&t.dataset.pt!==undefined){MP.pins[pinSel].t=t.value;save();return}if(x.type!=="click")return;
    if(t.id==="mi"){const r=t.getBoundingClientRect();MP.pins.push({x:(x.clientX-r.left)/r.width,y:(x.clientY-r.top)/r.height,c:MP.c});pinSel=MP.pins.length-1;save();again();return}
    const b=t.closest("button");if(!b)return;const z=b.dataset;
    if(z.chip!==undefined){MP.m=z.chip;save();const sl=main.querySelector(".chips").scrollLeft;section("map",true);main.querySelector(".chips").scrollLeft=sl}
    else if(z.pc!==undefined){MP.c=+z.pc;if(MP.pins[pinSel])MP.pins[pinSel].c=MP.c;save();again()}else if(z.pin!==undefined){pinSel=pinSel===+z.pin?-1:+z.pin;again()}
    else if(z.pd!==undefined){MP.pins.splice(pinSel,1);pinSel=-1;save();again()}else if(z.mz){MP.z=Math.min(6,Math.max(.5,MP.z*(z.mz>0?1.35:.74)));save();$("mi").style.width=Math.round(MP.z*100)+"vw"}
    else if(z.mx!==undefined&&confirm("Убрать карту и все метки?")){mset(null).catch(()=>{});URL.revokeObjectURL(mapUrl);mapUrl="";MP.pins=[];pinSel=-1;save();list()}}
};
