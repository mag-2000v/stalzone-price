"use strict";
// Сезонное оформление. Сайт сам выбирает его по дате на устройстве, грузится после цен и ничего не сдвигает.
(()=>{
const put=(x,y,k,s)=>`<g transform="translate(${x} ${y}) scale(${k})">${s}</g>`;
// Рисунки 20 на 20, точка подвеса сверху по центру.
const ART={
  bulb:c=>`<path d="M-2 0h4v4h-4z" fill="#c9d4f2"/><path d="M-4 9c0-3 2-5 4-5s4 2 4 5-2 7-4 7-4-4-4-7z" fill="${c}"/>`,
  ice:h=>`<path d="M-7-3h14L2 ${h}q-2 5-3 0z" fill="#dcebff" opacity=".85"/>`,
  pump:()=>`<path d="M0 0v5" stroke="#5fbf74" stroke-width="2.4"/><path d="M0 5c9-3 12 3 11 7s-5 7-11 7-10-3-11-7 2-10 11-7z" fill="#ff8a1f"/><path d="M-6 10l4 3h-5zM6 10l-4 3h5zM-6 15q6 4 12 0l-2 1-1-1-2 2-2-2-2 2-2-2z" fill="#2a0f00"/>`,
  bat:()=>`<path d="M0 6l2 2 2-2v3c3-3 7-3 10 0-3 0-4 2-4 4-2-2-4-1-5 0l-5 5-5-5c-1-1-3-2-5 0 0-2-1-4-4-4 3-3 7-3 10 0V6z" fill="#b7a4ff"/>`,
  heart:c=>`<path d="M0 17C-9 11-9 4-5 3-2 2 0 5 0 6c0-1 2-4 5-3 4 1 4 8-5 14z" fill="${c}"/>`,
  flower:(c,i="#ffd84d")=>[0,72,144,216,288].map(a=>`<ellipse cx="0" cy="4.5" rx="3.4" ry="5" fill="${c}" transform="rotate(${a} 0 10)"/>`).join("")+`<circle cx="0" cy="10" r="2.8" fill="${i}"/>`,
  sprig:()=>`<path d="M0 0c-6 2-7 7-3 11 4-3 5-7 3-11zM0 0c6 2 7 7 3 11-4-3-5-7-3-11z" fill="#5fbf74"/>`,
  flag:c=>`<path d="M-9-1H9L0 15z" fill="${c}"/>`,
  leaf:c=>`<path d="M0 0c1 3 3 3 5 3-1 2 0 4 4 5-3 1-4 3-3 6-3-1-5 0-6 5-1-5-3-6-6-5 1-3 0-5-3-6 4-1 5-3 4-5 2 0 4 0 5-3z" fill="${c}"/>`,
  berry:()=>`<path d="M0 0v5M0 2l-4 4M0 2l4 4" stroke="#8a6a3a" stroke-width="1.4" fill="none"/><g fill="#ec4a40"><circle cy="8" r="3.2"/><circle cx="-5" cy="9" r="3.2"/><circle cx="5" cy="9" r="3.2"/><circle cx="-2" cy="13" r="3.2"/><circle cx="3" cy="13" r="3.2"/></g>`,
  flake:()=>`<path d="M0 1v18M-8 5.5l16 9M8 5.5l-16 9M-3 3l3 3 3-3M-3 17l3-3 3 3" stroke="#e8f1ff" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
  dot:()=>`<circle cy="10" r="5" fill="#e8f1ff"/>`,
  tree:()=>`<path d="M0-2l1.4 3 3.2.3-2.4 2 .8 3.2L0 4.8l-3 1.7.8-3.2-2.4-2 3.2-.3z" fill="#ffd84d"/><path d="M0 4l6 7H3l5 6H-8l5-6h-3z" fill="#39b36a"/><path d="M-1.5 17h3v4h-3z" fill="#8a5a2a"/><circle cx="-2" cy="11" r="1.4" fill="#ff6b61"/><circle cx="3" cy="14.5" r="1.4" fill="#ffd84d"/><circle cx="-4" cy="15.5" r="1.4" fill="#8fd0ff"/>`,
  sun:()=>`<circle cy="10" r="5" fill="#ffd84d"/><path d="M0 0v2.5M0 17.5V20M-10 10h2.5M7.5 10H10M-7 3l1.8 1.8M5.2 15.2L7 17M7 3L5.2 4.8M-5.2 15.2L-7 17" stroke="#ffd84d" stroke-width="2" stroke-linecap="round"/>`,
  fly:()=>`<circle cy="10" r="3" fill="#fff3a8"/><circle cy="10" r="7" fill="#ffe66b" opacity=".25"/>`
};
// name, с какого дня, что висит, что падает, значок в шапке, цвет ссылок и линий, края шапки
const A=ART,T={
  ny:{n:"Новый год",a:[A.bulb("#ff6b61"),A.bulb("#ffd84d"),A.bulb("#5be08f"),A.bulb("#7cc7ff"),A.bulb("#ff8fd0"),A.bulb("#ffffff")],blink:1,fall:[A.flake(),A.dot()],logo:A.tree(),sky:"#a9c6ff",edge:"#0d3f8f",wire:"#3f8f5c"},
  winter:{n:"Зима",a:[A.ice(9),A.ice(15),A.ice(7),A.ice(12),A.ice(17),A.ice(8)],fall:[A.flake(),A.dot()],logo:A.flake(),sky:"#a9d4ff",edge:"#1766c4",wire:""},
  love:{n:"День влюблённых",a:[A.heart("#ff6f91"),A.heart("#ffd0dc"),A.heart("#ff9fb8"),A.heart("#ff6f91"),A.heart("#ffd0dc"),A.heart("#ff9fb8")],fall:[A.heart("#ff6f91"),A.heart("#ff9fb8")],logo:A.heart("#ff8fab"),sky:"#ffb0c6",edge:"#7a2fb8",wire:"#8a4a68"},
  spring:{n:"Весна",a:[A.sprig(),A.flower("#ffc2dd"),A.sprig(),A.flower("#fff","#ffb84d"),A.sprig(),A.flower("#c9b6ff")],fall:[A.heart("#ffc2dd"),A.sprig()],logo:A.flower("#ffc2dd"),sky:"#a8e6b4",edge:"#14806b",wire:"#4c9a5e"},
  summer:{n:"Лето",a:[A.flag("#ffd84d"),A.flag("#5fd0ff"),A.flag("#ff8f6b"),A.flag("#7be08f"),A.flag("#ffd84d"),A.flag("#ff9fd0")],fall:[A.fly()],logo:A.sun(),sky:"#ffdc7a",edge:"#0f86c9",wire:"#8ea9ff"},
  autumn:{n:"Осень",a:[A.leaf("#ff9d3c"),A.berry(),A.leaf("#f0c04a"),A.leaf("#e0623a"),A.berry(),A.leaf("#ffb35c")],fall:[A.leaf("#ff9d3c"),A.leaf("#e0623a"),A.leaf("#f0c04a")],logo:A.leaf("#ffb35c"),sky:"#ffc58a",edge:"#7a3b8f",wire:"#8a6a3a"},
  halloween:{n:"Хэллоуин",a:[A.pump(),A.bat(),A.pump(),A.pump(),A.bat(),A.pump()],fall:[A.bat()],logo:A.pump(),sky:"#ffb066",edge:"#5a1fa8",wire:"#6d5a2e"}
};
window.DECOS=Object.entries(T).map(([k,v])=>[k,v.n]);
// Какая тема сегодня. Праздники короче сезонов и главнее их.
const today=(d=new Date)=>{const x=(d.getMonth()+1)*100+d.getDate();return x>=1201||x<=114?"ny":x>=1020||x<=0?x<=1102?"halloween":"autumn":x>=210&&x<=215?"love":x<301?"winter":x<601?"spring":x<901?"summer":"autumn"};
window.decoToday=today;
const uri=s=>`url("data:image/svg+xml,${encodeURIComponent(s)}")`,svg=(w,h,s,v)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${v||`0 0 ${w} ${h}`}">${s}</svg>`;
const Y=x=>{const t=x%120/120;return 1+2*t*(1-t)*11};
const tile=(t,part)=>svg(240,30,(part?"":t.wire?`<path d="M0 1Q60 12 120 1Q180 12 240 1" fill="none" stroke="${t.wire}" stroke-width="2"/>`:"")+t.a.map((a,i)=>t.blink&&i%2!==part?"":put(20+i*40,t.wire?Y(20+i*40):2,1,a)).join(""));
window.deco=()=>{
  document.getElementById("deco")?.remove();document.getElementById("decos")?.remove();const w=mem.get("deco","auto"),k=T[w]?w:w==="off"||w===false?"":today(),t=T[k];if(!t)return;
  const quiet=matchMedia("(prefers-reduced-motion:reduce)").matches,box=document.createElement("div");box.id="deco";box.setAttribute("aria-hidden","true");
  const n=quiet?0:innerWidth<760?9:18,r=(a,b)=>a+Math.random()*(b-a);
  box.innerHTML=`<i class="str"></i>${t.blink?'<i class="str two"></i>':""}<i class="ico"></i><div class="fall">${Array.from({length:n},(_,i)=>`<i style="left:${r(0,100).toFixed(1)}%;--s:${r(8,18).toFixed(0)}px;--x:${r(-60,60).toFixed(0)}px;--r:${r(-260,260).toFixed(0)}deg;background-image:${uri(svg(20,20,t.fall[i%t.fall.length],"-10 0 20 20")).replace(/"/g,"'")};animation-duration:${r(14,30).toFixed(1)}s;animation-delay:-${r(0,30).toFixed(1)}s"></i>`).join("")}</div>`;
  const s=document.createElement("style");s.id="decos";s.textContent=`:root{--sky:${t.sky}}header,.strip{background:linear-gradient(90deg,#2352f5 35%,${t.edge})}header{position:relative}
#deco{position:relative;height:0;z-index:1;pointer-events:none}#deco i{display:block;position:absolute;background-repeat:no-repeat}
#deco .str{inset:0 0 auto;height:30px;background-image:${uri(tile(t,0))};background-repeat:repeat-x;background-position:50% 0}#deco .two{background-image:${uri(tile(t,1))};animation:dblink 2.4s ease-in-out infinite}${t.blink?"#deco .str:not(.two){animation:dblink 2.4s -1.2s ease-in-out infinite}":""}
@keyframes dblink{50%{opacity:.45}}
#deco .ico{right:74px;bottom:-12px;width:34px;height:34px;background-image:${uri(svg(34,34,t.logo,"-11 -2 22 24"))};z-index:5}
#deco .fall{position:fixed;inset:0;z-index:-1;overflow:hidden;opacity:${k==="summer"?.6:.3}}#deco{z-index:auto}#deco .str{z-index:1}#deco .fall i{top:-24px;width:var(--s);height:var(--s);background-size:contain;animation:dfall linear infinite;will-change:transform}
@keyframes dfall{to{transform:translate(var(--x),calc(100vh + 48px)) rotate(var(--r))}}
@media(min-width:760px) and (max-width:1239px){#deco .ico{display:none}}@media(min-width:1240px){#deco .ico{right:24px}}`;
  document.head.append(s);document.querySelector("header").after(box);
  // Гирлянда висит под синей полосой, над первым заголовком, где и так есть отступ.
  const str=box.querySelectorAll(".str"),strip=document.querySelector(".strip");const fit=()=>{const h=strip.offsetHeight+(document.getElementById("tms").offsetHeight||0)+(document.getElementById("inst").offsetHeight||0);str.forEach(e=>e.style.top=h+"px")};fit();window.decoFit?.disconnect();window.decoFit=new ResizeObserver(fit);decoFit.observe(strip);decoFit.observe(document.getElementById("inst"));decoFit.observe(document.getElementById("tms"));
};
deco();
})();
