// Общий расчёт для сайта и робота: сводка по истории, доверие к цене и рейтинг «Топ».
"use strict";
const FEE=.05,NET=1-FEE,HD=30,QS=[5,10,20,30,40,50,60,70,80,90,95];
const med=a=>{if(!a.length)return 0;const s=[...a].sort((x,y)=>x-y),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};
const at=(s,q)=>s[Math.min(s.length-1,Math.round(q*(s.length-1)))];
// Сводка по истории: коридор за 14 дней, обычная цена за 30 дней, изменение за неделю.
function stat(v){
  if(v._s!==undefined)return v._s;
  const pts=(v.h||[]).map((p,i)=>({i,p,m:v.m?.[i]||0})).filter(x=>x.p>0),r=pts.filter(x=>x.i>=HD-14).map(x=>x.p).sort((a,b)=>a-b);
  const a=pts.filter(x=>x.i>=HD-3).map(x=>x.p),b=pts.filter(x=>x.i>=HD-10&&x.i<HD-6).map(x=>x.p);
  const o={pts,ok:r.length>=5,norm:pts.length>=10?med(pts.map(x=>x.p)):0,c:a.length&&b.length>1?(med(a)/med(b)-1)*100:null};
  if(o.ok){o.lo=at(r,.1);o.hi=at(r,.9);o.sw=Math.round((o.hi-o.lo)/med(r)*100)}
  return v._s=o;
}
// Раздел предмета по папке иконки из базы игры.
const CAT={weapon:"Оружие",armor:"Броня",artefact:"Артефакты",weapon_modules:"Модули",attachment:"Обвесы",backpacks:"Рюкзаки и контейнеры",containers:"Рюкзаки и контейнеры",device:"Детекторы",misc:"Ресурсы",supply:"Еда и медицина",medicine:"Еда и медицина",bullet:"Патроны и гранаты",grenade:"Патроны и гранаты",cosmetics:"Облики"};
const CAT_ID={"zjn9":"Модули","dm6l2":"Заточка артефактов","j5zpg":"Заточка артефактов","0r9wy":"Заточка артефактов","n4g62":"Заточка артефактов","96z7y":"Заточка артефактов","3gqkg":"Заточка артефактов","7l127":"Заточка артефактов"};
const catOf=(id,i)=>CAT_ID[id]||CAT[i.split("/")[2]]||"Разное",isArt=d=>d.k==="Артефакты";
const get=(d,k)=>d?.w?d.w[k]:d;
const perDay=(d,v)=>d.w?v.n/(d.s||14):d.v||0;
// У модулей и ядер вместе продаются разные качества и свойства, поэтому изменение средней цены ничего не значит.
const mixed=d=>d.id==="1pyq"||(d.id==="9yow"&&!d.w),chg=(d,v)=>mixed(d)?null:d.w?stat(v).c:d.cw??stat(v).c;
const odd=(d,q,l,v)=>l>0&&d.w[q+"_0"]&&v.p<d.w[q+"_0"].p*.5;
// Насколько цене можно верить.
function risk(d,k){
  const v=get(d,k);if(!v)return"";
  if(v.lot)return"Продаж не было, это цена самого дешёвого лота.";
  if(d.id==="1pyq")return"Цена сильно зависит от свойств модуля, а здесь средняя. Сравни похожие лоты в игре.";
  if(v.e)return"Цена примерная: посчитана по выставленным лотам.";
  if(d.w){const[q,l]=k.split("_").map(Number),base=d.w[q+"_0"];
    if(v.n<3)return`Продаж всего ${v.n}, цена неточная.`;
    if(l>0&&base&&base.n>=3&&v.p<base.p*.7)return"Заточенный дешевле, чем +0. Похоже на ошибочную продажу."}
  else{if(d.id==="9yow")return"Цена зависит от качества ядра, а здесь средняя по всем.";if(d.v!=null&&d.v<1)return"Продаётся реже раза в день, цена приблизительная."}
  const c=chg(d,v);if(c!==null&&c!==undefined&&Math.abs(c)>=50)return"За неделю цена резко изменилась, проверь лоты в игре.";
  return"";
}

// Доля продаж по цене не выше x, по разбросу внутри дня.
function share(v,x){const r=x/v.p*100,q=v.q;if(!q||r<q[0])return 0;for(let i=1;i<q.length;i++)if(r<q[i])return(QS[i-1]+(QS[i]-QS[i-1])*(r-q[i-1])/(q[i]-q[i-1]||1))/100;return .95}
// Сколько вложить в 1 шт.: [ключ, подпись, от, до]
const WL=[["all","Любая сумма",0,Infinity],["500","До 500 тыс.",0,5e5],["3","До 3 млн",0,3e6],["10","До 10 млн",0,1e7],["max","Дороже 10 млн",1e7,Infinity]];
// Приводит цены к одному виду. Возвращает, есть ли история и разброс внутри дня.
function prep(D){
  let hist=false,hasQ=false;
  const norm=v=>{v.p=v.p||0;v.n=v.n||0;v.b=v.b||0;v.lot=!v.p&&v.b>0;if(v.lot)v.p=v.b;if(stat(v).ok)hist=true;if(v.q)hasQ=true};
  for(const d of D){d.k=catOf(d.id,d.i);if(d.w){for(const k in d.w){norm(d.w[k]);if(!d.w[k].p)delete d.w[k]}}else{d.cw=d.c;norm(d)}}
  return{hist,hasQ};
}
const cnt=(d,v)=>d.w?v.n:v.n||Math.round((d.v||0)*14);
const variants=D=>D.flatMap(d=>d.w?Object.entries(d.w).map(([k,v])=>[d,k,v]):[[d,"",d]]);
// Главные вещи проверяются каждую минуту, остальные по очереди, обычно за несколько минут.
const LIVE_MS=10*6e4,fresh=(d,now=Date.now())=>!!d.bt&&now-d.bt<15*6e4;
// Рейтинг. w: ключ из WL. live: брать в «Взять сейчас» только вещи с недавно проверенными лотами.
function topList(D,{w="all",hasQ=false,live=false,min=8,nowN=10,runN=15}={}){
  const[,,from,to]=WL.find(x=>x[0]===w)||WL[0],fit=x=>x>from&&x<=to,only=(L,n)=>{const c={};return L.filter(x=>(c[x.d.id]=(c[x.d.id]||0)+1)<=n)};
  const good=variants(D).filter(([d,k,v])=>v.p&&!v.lot&&cnt(d,v)>=8&&!risk(d,k));
  // Взять сейчас: прибыль с лота, поделённая на время, пока деньги лежат в товаре. Скидка больше 60% похожа на ошибку.
  const now=only(good.filter(([d,k,v])=>v.b&&fit(v.b)&&(!live||fresh(d))).map(([d,k,v])=>{const g=v.p*NET-v.b,pd=perDay(d,v);return{d,k,v,pd,g,r:g/v.b*100,sc:g/(1+1/pd)}}).filter(x=>x.r>=min&&x.r<60).sort((a,b)=>b.sc-a.sc),2).slice(0,nowN);
  // Ходовые: берут каждый день, цена не падает. С историей ранжируем по прибыли с дешёвых продаж, без неё по обороту.
  const run=only(good.map(([d,k,v])=>{const buy=v.p*NET/1.1,pd=perDay(d,v),c=chg(d,v),sr=v.q?share(v,buy):null;return{d,k,v,buy,pd,c,sr,g:v.p*NET-buy,sc:hasQ?(v.p*NET-buy)*Math.min(5,pd*(sr||0)):v.p*pd}}).filter(x=>fit(x.buy)&&x.pd>=1&&(x.c??0)>=-5&&(!hasQ||x.sr>=.05)).sort((a,b)=>b.sc-a.sc),1).slice(0,runN);
  return{now,run};
}
// Какие вещи проверять каждую минуту: сначала главный «Топ», потом остальные суммы и запасные.
function watchList(D,hasQ,max=70){
  const ids=new Map,add=L=>L.forEach(x=>ids.set(x.d.id,x.d.w?1:0)),all=topList(D,{hasQ});
  const half=(a,b)=>{for(let i=0;i<Math.max(a.length,b.length);i++){if(a[i])add([a[i]]);if(b[i])add([b[i]])}};
  half(all.now,all.run);for(const x of WL.slice(1)){const t=topList(D,{w:x[0],hasQ});half(t.now,t.run)}
  const more=topList(D,{hasQ,min:-10,nowN:60,runN:60});half(more.now,more.run);
  // Остаток места занимают вещи с самым большим оборотом: сколько продаётся в день, умножить на цену.
  const turn=d=>d.w?Object.values(d.w).reduce((s,v)=>s+(v.p||0)*(v.n||0),0)/(d.s||14):(d.p||0)*(d.v||0);
  if(ids.size<max)add(D.filter(d=>!d.src&&!d.none&&(d.w?Object.values(d.w).reduce((s,v)=>s+(v.n||0),0)/(d.s||14):d.v||0)>=1).sort((a,b)=>turn(b)-turn(a)).map(d=>({d})));
  return[...ids].slice(0,max);
}
globalThis.RANK={prep,topList,watchList};
