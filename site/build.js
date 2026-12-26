"use strict";
// Калькулятор сборок: броня, контейнер и артефакты. Данные предметов из базы EXBO (gear.json), формулы артефактов проверены игроками.
document.head.append(Object.assign(document.createElement("style"),{textContent:`
.sl{display:grid;grid-template-columns:52px minmax(0,1fr) auto;gap:6px 12px;align-items:center;border-bottom:1px solid #14244f;padding:10px 6px}.sl>button.nm{grid-column:2;text-align:left;background:none;border:0;padding:0;font:600 17px/1.25 Golos,sans-serif;color:var(--ink);min-height:44px;overflow-wrap:anywhere}.sl .rm{width:44px;padding:0}.sl .cf{grid-column:1/-1;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.sl .cf label{min-width:0}.sl .cf select,.sl .cf input{width:100%}.sl .add{grid-column:1/-1;width:100%}.bn{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px;margin:2px 0 0}.bn>span{width:100%}.bn button{min-height:40px;padding:6px 12px;font-size:14px}.bn button[aria-pressed=true]{background:var(--p2);border-color:var(--sky);color:#fff}.bn button:disabled{opacity:1}.bn select{flex:1 1 220px;width:auto}
.st2{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 14px}.st2>*{padding:9px 6px;border-bottom:1px solid #14244f}.st2 .num{text-align:right;font-size:17px}
.pk .db{gap:8px}.pk .row{width:100%}
@media(min-width:900px){.bg{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:32px;align-items:start}.bg .res{position:sticky;top:76px}}`}));
let GR=null,pkFor=null;
const BD=Object.assign({a:"",al:0,c:"",s:[]},mem.get("build",{})),ACC=["radiation_accumulation","thermal_accumulation","biological_accumulation","psycho_accumulation"];
const tierOf=q=>q<=100?0:Math.min(5,Math.ceil((q-100)/15)),byId=(L,id)=>L.find(x=>x[0]===id);
const NOEFF=[...ACC,"frost_accumulation"]; // эффективность контейнера на заражения не действует
// Доп. свойства: на +5 открыто одно, на +10 два, на +15 все три. У «Рубика» ещё одно на +1. Какие именно, игра решает случайно, поэтому выбирает человек.
const slotsOf=(a,l)=>Math.min(a[5]?.length||0,(l>=5)+(l>=10)+(l>=15)+(a[0]==="9n7z"&&l>=1));
function picked(a,x){const n=slotsOf(a,x[2]),L=(x[3]||[]).filter((v,i,s)=>v<a[5].length&&s.indexOf(v)===i).slice(-n||99);if(!n)return[];for(let i=0;L.length<n;i++)if(!L.includes(i))L.push(i);return L}
const harm=q=>q<=100?q/100:.85+.15*(((q-100)-1)%15)/14; // вредные свойства внутри редкости растут от 85 до 100%
// Свойства всей сборки. Полезные растут с качеством и заточкой, вредные зависят только от качества.
function buildStats(b){
  const S={},add=(k,v)=>{S[k]=(S[k]||0)+v},A=byId(GR.armor,b.a),C=byId(GR.cont,b.c);let sum=0,miss=0;const cost=(id,k)=>{const d=BY.get(id),v=d&&(d.w?d.w[k]:d);v?.p>0?sum+=v.p:miss++};
  if(A){for(const k in A[5])add(k,A[5][k]);if(b.al)add("bullet_dmg_factor",A[6]?.[b.al-1]||0);cost(A[0],"");if(b.al)miss++}
  const eff=C?C[5]/100:1,inner=C?C[6]:0;if(C){for(const k in C[7])add(k,C[7][k]);cost(C[0],"")}
  for(const x of C?b.s.slice(0,C[4]):[]){const a=x&&byId(GR.art,x[0]);if(!a)continue;const[,q,l]=x;const good=(k,v)=>add(k,v*q/100*(1+.02*l)*(NOEFF.includes(k)?1:eff));for(const k in a[3]){if(a[4].includes(k))add(k,a[3][k]*harm(q)*(k.endsWith("_accumulation")?1:eff));else good(k,a[3][k])}for(const n of picked(a,x))good(...a[5][n]);cost(a[0],tierOf(q)+"_"+l)}
  const raw={};for(const k of ACC)if(S[k]>0){raw[k]=S[k];S[k]*=1-inner/100}
  const bul=S.bullet_dmg_factor||0,vit=S.health_bonus||0;return{S,raw,inner,sum,miss,ehp:(100+bul)*(100+vit)/100,spd:(S.speed_modifier||0),run:(S.speed_modifier||0)+(S.sprint_speed_modifier||0)}
}
const code=b=>btoa(JSON.stringify([b.a,b.al,b.c,b.s.map(x=>x?[x[0],x[1],x[2],...(x[3]?.length?[x[3]]:[])]:0)])).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
function decode(t){try{const[a,al,c,s]=JSON.parse(atob(t.replace(/-/g,"+").replace(/_/g,"/")));return{a:String(a||""),al:Math.min(15,Math.max(0,al|0)),c:String(c||""),s:(Array.isArray(s)?s:[]).slice(0,30).map(x=>Array.isArray(x)?[String(x[0]),Math.min(175,Math.max(1,+x[1]||100)),Math.min(15,Math.max(0,x[2]|0)),(Array.isArray(x[3])?x[3]:[]).map(n=>n|0).filter(n=>n>=0&&n<30).slice(0,4)]:null)}}catch{return null}}
const sgn=(v,u)=>(v>0?"+":v<0?"−":"")+nf(Math.abs(v),1)+(u==="%"?"%":""),ico=x=>`<img class="i" loading="lazy" alt="" src="ic/${esc(x[0])}.webp" data-i="/icons/${esc(x[1])}.png">`;
function bonus(a,x,i){
  const n=slotsOf(a,x[2]);if(!a[5]?.length)return"";if(!n)return`<p class="bn m">Доп. свойства откроются на ${a[0]==="9n7z"?"+1":"+5"}.</p>`;const on=picked(a,x),many=a[5].length>n;
  const val=([k,v])=>`${GR.stats[k][0]} ${sgn(v*x[1]/100*(1+.02*x[2]),GR.stats[k][1])}`;
  if(a[5].length>3)return`<div class="bn"><span class="m">Доп. свойства, открыто ${n}</span>${on.map((v,p)=>`<select data-ex="${i}" data-p="${p}" aria-label="Доп. свойство ${p+1}">${opts(a[5].map((e,j)=>[j,val(e)]).filter(([j])=>j===v||!on.includes(j)),v)}</select>`).join("")}</div>`;
  return`<div class="bn" role="group" aria-label="Доп. свойства"><span class="m">${many?`Доп. свойства: отметь ${n===1?"то, которое открылось":"два, которые открылись"}`:"Доп. свойства, открыты все"}</span>${a[5].map((e,j)=>`<button type="button" data-bn="${i}" data-j="${j}" aria-pressed="${on.includes(j)}" ${many?"":"disabled"}>${val(e)}</button>`).join("")}</div>`;
}
const slotRow=(x,kind,i,cfg)=>x?`<div class="sl">${ico(x)}<button class="nm" data-pick="${kind}" data-n="${i}">${esc(x[2])}</button><button class="rm" data-rm="${kind}" data-n="${i}" aria-label="Убрать: ${esc(x[2])}">✕</button>${cfg}</div>`:`<div class="sl"><button class="add" data-pick="${kind}" data-n="${i}">${{a:"Выбрать броню",c:"Выбрать контейнер",s:"Добавить артефакт"}[kind]}</button></div>`;
V.build={still:true,
  shell(){return`<div class="head"><h1>Калькулятор сборок</h1><p>Собери броню, контейнер и артефакты. Справа или ниже сразу видно живучесть, скорость, заражения и цену.</p></div><div id="out"></div><dialog class="pk" id="pk" aria-label="Выбор предмета"></dialog>`},
  list(){if(!GR)return`<div class="empty"><p>Загружаю предметы…</p></div>`;
    const A=byId(GR.armor,BD.a),C=byId(GR.cont,BD.c),n=C?C[4]:0,R=buildStats(BD),sv=mem.get("builds",[]),used=BD.s.slice(0,n).filter(Boolean).length,num=(t,v,c="")=>`<div><span class="m">${t}</span><span class="num ${c}">${v}</span></div>`;
    const keys=Object.keys(GR.stats).filter(k=>Math.abs(R.S[k]||0)>=.05);
    return`<div class="bg"><section><h2 class="sub" style="margin-top:0">Броня</h2>${slotRow(A,"a",0,A?`<div class="cf"><label>Заточка<select data-al>${opts(Array.from({length:16},(_,i)=>[i,"+"+i]),BD.al)}</select></label></div>`:"")}
    <h2 class="sub">Контейнер</h2>${slotRow(C,"c",0,"")}${C?`<p class="m" style="margin:8px 6px 0">${pl(n,"место","места","мест")}, эффективность ${nf(C[5],1)}%, внутренняя защита ${nf(C[6],1)}%.</p><h2 class="sub">Артефакты: ${used} из ${n}</h2>${Array.from({length:n},(_,i)=>{const x=BD.s[i],a=x&&byId(GR.art,x[0]);return slotRow(a,"s",i,a?`<div class="cf"><label>Редкость<select data-q="${i}">${opts(QN.map((t,q)=>[q,t]),tierOf(x[1]))}</select></label><label>Качество, %<input data-pr="${i}" inputmode="numeric" value="${x[1]}"></label><label>Заточка<select data-l="${i}">${opts(Array.from({length:16},(_,q)=>[q,"+"+q]),x[2])}</select></label>${bonus(a,x,i)}</div>`:"")}).join("")}${used&&used<n?`<div class="act"><button data-same>Заполнить пустые последним артефактом</button></div>`:""}`:`<p class="m" style="margin:8px 6px 0">Артефакты появятся, когда выберешь контейнер.</p>`}</section>
    <section class="res"><h2 class="sub" style="margin-top:0">Что получилось</h2><div class="sum">${num("Живучесть с бронёй",nf(R.ehp),"u")}${num("Скорость шага",sgn(R.spd,"%"),cls(R.spd))}${num("Скорость бега",sgn(R.run,"%"),cls(R.run))}${num("Стоит на аукционе",R.sum?"≈ "+sh(R.sum)+" ₽":"нет цен")}</div>
    ${R.miss&&(A||C)?`<p class="m">В цену не вошло: ${pl(R.miss,"вещь или заточка","вещи или заточки","вещей или заточек")}, их цены сайт не знает.</p>`:""}
    ${ACC.map(k=>{const v=R.S[k]||0;return v>.05?`<p class="${v>10?"d":"warn"}">${esc(GR.stats[k][0])}: ${sgn(v)}${R.raw[k]>v+.05?` (до защиты контейнера ${sgn(R.raw[k])})`:""}. ${v>10?"Это опасно, добавь артефакт, который её снимает.":"Обычно терпимо."}</p>`:""}).join("")}
    ${keys.length?`<div class="st2">${keys.map(k=>`<span>${esc(GR.stats[k][0])}</span><span class="num ${k.endsWith("_accumulation")||/^recoil|^wiggle/.test(k)?cls(-R.S[k]):cls(R.S[k])}">${sgn(R.S[k],GR.stats[k][1])}</span>`).join("")}</div>`:`<div class="empty"><p>Выбери броню или контейнер, и здесь появятся свойства.</p></div>`}
    <div class="act"><button class="go" data-save ${A||C?"":"disabled"}>Сохранить сборку</button><button data-share ${A||C?"":"disabled"}>Скопировать ссылку</button><button data-clear ${A||C?"":"disabled"}>Очистить</button></div><p id="bm" class="m" role="status" style="margin:10px 0 0"></p>
    ${sv.length?`<h2 class="sub">Мои сборки</h2>${sv.map((b,i)=>{const d=decode(b.c),r=d&&buildStats(d);return r?`<div class="sl" style="grid-template-columns:minmax(0,1fr) auto"><button class="nm" style="grid-column:1" data-load="${i}">${esc(b.n)}<br><span class="m">живучесть ${nf(r.ehp)}, бег ${sgn(r.run,"%")}, ≈ ${sh(r.sum)} ₽</span></button><button class="rm" data-drop="${i}" aria-label="Удалить сборку ${esc(b.n)}">✕</button></div>`:""}).join("")}`:""}
    <p class="m" style="margin-top:14px">Живучесть считается от пулестойкости и бонуса живучести, 100 это персонаж без брони. Дополнительные свойства на +5, +10 и +15 учтены: какие открылись у тебя, отметь под артефактом. На цену сборки они не влияют, в аукционе вещи с хорошими свойствами стоят дороже. Их значения взяты со <a href="https://stalzone.wiki">stalzone.wiki</a>. Данные предметов от ${new Date(GR.updated).toLocaleDateString("ru-RU")}.</p></section></div>`},
  async start(){this.link();if(GR)return;try{const r=await fetch(ver("gear.json"));if(!r.ok)throw 0;GR=await r.json();if(sec==="build")list()}catch{if(sec==="build")$("out").innerHTML='<div class="empty"><p>Предметы не загрузились. Проверь интернет и открой раздел ещё раз.</p></div>'}},
  link(){const c=location.hash.split("/")[2],d=c&&decode(c);if(!d)return;Object.assign(BD,d);mem.set("build",BD);history.replaceState(null,"","#/build");if(GR)list()},
  path(){this.link()},
  stop(){pkFor=null},
  pick(kind,n){pkFor=[kind,n];const L=GR[{a:"armor",c:"cont",s:"art"}[kind]],p=$("pk");let q="",cl="";
    const rows=()=>{const w=low(q.trim()),R=L.filter(x=>low(x[2]).includes(w)&&(!cl||x[4]===cl)).sort((a,b)=>kind==="a"?(b[5].bullet_dmg_factor||0)-(a[5].bullet_dmg_factor||0):kind==="c"?b[4]*b[5]-a[4]*a[5]:a[2].localeCompare(b[2],"ru"));
      return R.map(x=>{const d=BY.get(x[0]),pr=d?.p>0&&!d.w?sh(d.p)+" ₽":"",t=kind==="a"?`${x[4]}, ${x[3]}`:kind==="c"?`${pl(x[4],"место","места","мест")}, ${x[5]}%, защита ${x[6]}%`:Object.entries(x[3]).filter(([k])=>!x[4].includes(k)).slice(0,3).map(([k,v])=>`${GR.stats[k][0].toLowerCase()} ${sgn(v,GR.stats[k][1])}`).join(", ");return`<button class="row" data-id="${x[0]}">${ico(x)}<b>${esc(x[2])}</b><span class="num">${kind==="a"?nf(x[5].bullet_dmg_factor||0):""}</span><span class="m">${esc(t)}</span><span class="r m">${pr}</span></button>`}).join("")||`<div class="empty"><p>Ничего не найдено.</p></div>`};
    const cls2=kind==="a"?[...new Set(L.map(x=>x[4]))]:[];
    p.innerHTML=`<div class="dh"><span></span><h2>${{a:"Броня",c:"Контейнер",s:"Артефакт"}[kind]}</h2><span></span><button data-close aria-label="Закрыть">${XX}</button></div><div class="db"><label>Поиск<input type="search" id="pq"></label>${cls2.length?`<label>Вид<select id="pcl">${opts([["","Все"],...cls2.map(c=>[c,c])],"")}</select></label>`:""}<div id="pl">${rows()}</div></div>`;
    const re=()=>{$("pl").innerHTML=rows();p.scrollTop=0};$("pq").oninput=e=>{q=e.target.value;re()};if($("pcl"))$("pcl").onchange=e=>{cl=e.target.value;re()};
    p.onclick=e=>{if(e.target===p||e.target.closest("[data-close]"))return p.close();const b=e.target.closest("[data-id]");if(!b)return;e.stopPropagation();const id=b.dataset.id;if(kind==="a")BD.a=id;else if(kind==="c")BD.c=id;else{const o=BD.s[n]||BD.s.filter(Boolean).at(-1);BD.s[n]=[id,o?o[1]:100,o?o[2]:0]}p.close();mem.set("build",BD);put($("out"),V.build.list())};
    p.onclose=()=>{document.documentElement.style.overflow=""};document.documentElement.style.overflow="hidden";p.showModal()},
  on(x){const t=x.target,z=t.dataset,redo=()=>{mem.set("build",BD);put($("out"),V.build.list())};if(t.closest("#pk"))return;
    if(x.type==="change"){if(z.al!==undefined)BD.al=+t.value;else if(z.q!==undefined)BD.s[z.q][1]=[100,115,130,145,160,175][t.value];else if(z.l!==undefined)BD.s[z.l][2]=+t.value;else if(z.ex!==undefined){const s=BD.s[z.ex],L=picked(byId(GR.art,s[0]),s);L[z.p]=+t.value;s[3]=L}else if(z.pr!==undefined){BD.s[z.pr][1]=Math.min(175,Math.max(1,Math.round(+t.value)||100));t.value=BD.s[z.pr][1]}else return;redo();return}
    if(x.type!=="click")return;const b=t.closest("button");if(!b)return;const y=b.dataset,say=m=>{$("bm").textContent=m};
    if(y.bn!==undefined){const s=BD.s[y.bn],a=byId(GR.art,s[0]),L=picked(a,s),j=+y.j;if(L.includes(j))return;s[3]=[...L,j].slice(-slotsOf(a,s[2]));return redo()}
    if(y.pick)return this.pick(y.pick,+y.n);
    if(y.rm){if(y.rm==="a"){BD.a="";BD.al=0}else if(y.rm==="c")BD.c="";else BD.s[y.n]=null;redo()}
    else if(y.same!==undefined){const n=byId(GR.cont,BD.c)[4],l=BD.s.slice(0,n).filter(Boolean).at(-1);for(let i=0;i<n;i++)BD.s[i]??=[l[0],l[1],l[2],[...(l[3]||[])]];redo()}
    else if(y.clear!==undefined){Object.assign(BD,{a:"",al:0,c:"",s:[]});redo()}
    else if(y.save!==undefined){const L=mem.get("builds",[]),A=byId(GR.armor,BD.a),C=byId(GR.cont,BD.c),n=[A?.[2],C?.[2]].filter(Boolean).join(" + ");L.unshift({n,c:code(BD)});const ok=mem.set("builds",L.slice(0,30));redo();say(ok?"Сборка сохранена на этом устройстве.":"Браузер не даёт сохранять. Проверь, не включён ли приватный режим.")}
    else if(y.share!==undefined){const u=location.origin+location.pathname+"#/build/"+code(BD);(navigator.clipboard?.writeText(u)||Promise.reject()).then(()=>say("Ссылка скопирована. Друг откроет её и увидит эту сборку."),()=>say(u))}
    else if(y.load!==undefined){const d=decode(mem.get("builds",[])[y.load].c);if(d){Object.assign(BD,d);redo();scrollTo(0,0)}}
    else if(y.drop!==undefined){const L=mem.get("builds",[]);L.splice(y.drop,1);mem.set("builds",L);redo()}}
};
