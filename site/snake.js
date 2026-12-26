"use strict";
// Змейка: ЦА в «Альбатросе-Разведчике» собирает сталкоины, за ним тянется очередь таких же.
document.head.append(Object.assign(document.createElement("style"),{textContent:`
.sn{display:block;width:100%;max-width:520px;aspect-ratio:1;border:2px solid var(--line);border-radius:6px;background:#050d24;touch-action:none}.snb{max-width:520px;display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px}.snb .num{font-size:22px}
.pad{max-width:270px;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:14px 0}.pad button{height:62px;font-size:24px;padding:0;touch-action:manipulation;user-select:none;-webkit-user-select:none}.pad [data-d="0"]{grid-column:2}.pad [data-d="3"]{grid-column:1;grid-row:2}.pad [data-d="2"]{grid-column:2;grid-row:2}.pad [data-d="1"]{grid-column:3;grid-row:2}
@media(min-width:760px){.pad{display:none}}`}));
const SZ=15,DIR=[[0,-1],[1,0],[0,1],[-1,0]];let sg=null,face=new Image;face.src="ic/knqkv.webp";
const snRec=()=>mem.get("snake",0);
function snNew(){sg={b:[[7,8],[6,8],[5,8]],d:1,q:[],n:0,over:false,on:false,t:0,coin:null};snCoin()}
function snCoin(){const f=[];for(let x=0;x<SZ;x++)for(let y=0;y<SZ;y++)if(!sg.b.some(b=>b[0]===x&&b[1]===y))f.push([x,y]);sg.coin=f.length?f[Math.random()*f.length|0]:null}
function snDraw(){const c=$("sn");if(!c)return;const g=c.getContext("2d"),W=c.width,s=W/SZ;g.clearRect(0,0,W,W);g.fillStyle="#081538";for(let x=0;x<SZ;x++)for(let y=x%2;y<SZ;y+=2)g.fillRect(x*s,y*s,s,s);
  if(sg.coin){const[x,y]=sg.coin,X=(x+.5)*s,Y=(y+.5)*s,r=s*.38;g.beginPath();g.arc(X,Y,r,0,7);g.fillStyle="#f0c04a";g.fill();g.lineWidth=s*.08;g.strokeStyle="#8a5a08";g.stroke();g.fillStyle="#5c3a00";g.font=`700 ${s*.42}px Tektur,sans-serif`;g.textAlign="center";g.textBaseline="middle";g.fillText("СК",X,Y+s*.03)}
  for(let i=sg.b.length-1;i>=0;i--){const[x,y]=sg.b[i],k=i?.86:1.12,w=s*k,X=(x+.5)*s-w/2,Y=(y+.5)*s-w/2;g.beginPath();g.roundRect((x+.04)*s,(y+.04)*s,s*.92,s*.92,s*.2);g.fillStyle=i?"#21397c":"#2352f5";g.fill();if(face.complete&&face.naturalWidth){const h=w*face.naturalHeight/face.naturalWidth;g.drawImage(face,X,(y+.5)*s-h/2,w,h)}}
  if(!sg.on){g.fillStyle="rgb(0 0 0/.62)";g.fillRect(0,0,W,W);g.fillStyle="#fff";g.textAlign="center";g.textBaseline="middle";g.font=`700 ${W*.065}px Tektur,sans-serif`;g.fillText(sg.over?"Маслину поймал":sg.n?"Пауза":"Нажми, чтобы начать",W/2,W*.45);if(sg.over){g.font=`${W*.042}px Golos,sans-serif`;g.fillText("Нажми, чтобы сыграть ещё раз",W/2,W*.54)}}}
const snText=()=>{if($("snn")){$("snn").textContent=nf(sg.n);$("snr").textContent=nf(Math.max(snRec(),sg.n))}};
function snEnd(){sg.on=false;sg.over=true;if(sg.n>snRec())mem.set("snake",sg.n);snText();snDraw()}
function snStep(){while(sg.q.length){const d=sg.q.shift();if((d+2)%4!==sg.d&&d!==sg.d){sg.d=d;break}}
  const h=[sg.b[0][0]+DIR[sg.d][0],sg.b[0][1]+DIR[sg.d][1]],eat=sg.coin&&h[0]===sg.coin[0]&&h[1]===sg.coin[1],body=eat?sg.b:sg.b.slice(0,-1);
  if(h[0]<0||h[1]<0||h[0]>=SZ||h[1]>=SZ||body.some(b=>b[0]===h[0]&&b[1]===h[1]))return snEnd();sg.b=[h,...body];if(eat){sg.n++;snCoin();snText();if(!sg.coin)return snEnd()}snDraw()}
function snLoop(){clearTimeout(sg.t);if(!sg.on||sec!=="snake")return;sg.t=setTimeout(()=>{if(document.hidden)return void snStop();snStep();snLoop()},Math.max(85,190-sg.n*3))}
function snGo(){if(sg.over)snNew();if(sg.on)return;sg.on=true;snText();snDraw();snLoop()}
function snStop(){if(!sg)return;clearTimeout(sg.t);sg.on=false;snDraw()}
function snTurn(d){if(!sg.on)snGo();if(sg.q.length<3)sg.q.push(d)}
const snKey=e=>{if(sec!=="snake"||dlg.open)return;const d=({ArrowUp:0,KeyW:0,ArrowRight:1,KeyD:1,ArrowDown:2,KeyS:2,ArrowLeft:3,KeyA:3})[e.code];if(d!==undefined){e.preventDefault();snTurn(d)}else if(e.code==="Space"){e.preventDefault();sg.on?snStop():snGo()}};
V.snake={still:true,
  shell:()=>`<div class="head"><h1>Змейка</h1><p>Твой ЦА в разведке собирает сталкоины. Не врежься в стену и в своих.</p></div><div class="snb"><span class="m">Сталкоины <span class="num" id="snn" style="color:var(--ink)">0</span></span><span class="m">Рекорд <span class="num" id="snr" style="color:var(--ink)">0</span></span></div><canvas class="sn" id="sn" width="900" height="900" role="img" aria-label="Поле змейки"></canvas>
  <div class="pad" role="group" aria-label="Управление">${["↑","→","↓","←"].map((t,i)=>`<button data-d="${i}" aria-label="${["Вверх","Вправо","Вниз","Влево"][i]}">${t}</button>`).join("")}</div><p class="m">На телефоне проведи пальцем по полю или жми кнопки. На ПК стрелки или WASD, пробел ставит паузу.</p>`,
  start(){if(!sg)snNew();snText();snDraw();face.onload=snDraw;document.fonts?.load("700 40px Tektur").then(snDraw,()=>{});addEventListener("keydown",snKey);let p=null;const c=$("sn");
    c.onpointerdown=e=>{p=[e.clientX,e.clientY,false];c.setPointerCapture?.(e.pointerId)};c.onpointermove=e=>{if(!p)return;const x=e.clientX-p[0],y=e.clientY-p[1];if(Math.max(Math.abs(x),Math.abs(y))<22)return;snTurn(Math.abs(x)>Math.abs(y)?x>0?1:3:y>0?2:0);p=[e.clientX,e.clientY,true]};c.onpointerup=()=>{if(p&&!p[2])sg.on?snStop():snGo();p=null};
    main.querySelector(".pad").onpointerdown=e=>{const b=e.target.closest("[data-d]");if(b)snTurn(+b.dataset.d)}},
  stop(){snStop();removeEventListener("keydown",snKey)},
  on(x){const b=x.type==="click"&&x.detail===0&&x.target.closest("[data-d]");if(b)snTurn(+b.dataset.d)} // нажатие с клавиатуры
};
