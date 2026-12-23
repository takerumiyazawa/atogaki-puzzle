// ゲーム本体
const $=s=>document.querySelector(s),pad=$('#pad');let cv=$('#c'),g=cv.getContext('2d');
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
const PAL=CHAPTERS.map(c=>({land:hex(c.land),sea:hex(c.sea),paper:hex(c.paper)}));
const COLS=6,ROWS=7,N=LEVELS.length;
let cw=0,ch=0,dpr=1,T=0,mode='title',S=null; // S=いま遊んでいる場
const ICON={0:'象',1:'鯨'};

// ---- 保存 ----
const KEY='atogaki-1';let save={done:{},cur:0,snd:true,fin:null,more:0};
try{const s=JSON.parse(localStorage.getItem(KEY));if(s&&s.done)save={...save,...s}}catch{}
const persist=()=>{try{localStorage.setItem(KEY,JSON.stringify(save))}catch{}};

// ---- 世界。42 の盤はすべて一枚の大きな格子の上にある ----
function makeWorld(w,h){return{w,h,kind:new Uint8Array(w*h),reg:new Int16Array(w*h).fill(-1),land:new Uint8Array(w*h),vis:new Float32Array(w*h),outline:new Map()}}
const slot=i=>{const c=i%COLS,r=i/COLS|0;return[1+c*6,2+r*7]};
function place(W,L,i,ox,oy){L.h=L.rows.length;L.w=Math.max(...L.rows.map(r=>r.length));L.ox=ox;L.oy=oy;L.cells=[];
  for(let y=0;y<L.h;y++)for(let x=0;x<L.w;x++){const c=L.rows[y][x]||' ';if(c===' ')continue;const k=(oy+y)*W.w+ox+x;W.reg[k]=i;W.kind[k]=c==='^'?1:c==='~'?2:0;W.land[k]=W.vis[k]=c==='o'||c==='^'?1:0;L.cells.push(k)}
  L.init=L.cells.map(k=>W.land[k]);
  if(L.chart)L.want=L.cells.map(k=>L.chart[(k/W.w|0)-oy][k%W.w-ox]==='o'?1:0)}
const MAIN=makeWorld(COLS*6+1,ROWS*7+6);
LEVELS.forEach((L,i)=>{const[sx,sy]=slot(i),w=Math.max(...L.rows.map(r=>r.length)),h=L.rows.length;L.i=i;place(MAIN,L,i,sx+(5-w>>1),sy+(5-h>>1))});
function putLand(L,bits){L.cells.forEach((k,j)=>{MAIN.land[k]=MAIN.vis[k]=bits?+bits[j]:L.init[j]});thumbs.delete(L.i)}
const thumbs=new Map();
LEVELS.forEach((L,i)=>{const d=save.done[i];if(d&&d.land?.length===L.cells.length)putLand(L,d.land);else delete save.done[i]});
const cleared=()=>Object.keys(save.done).length;
const unlocked=i=>{if(save.done[i])return true;let k=0;for(let j=0;j<i;j++)if(!save.done[j])k++;return k<3};

// ---- 場 ----
const creature=(t,x,y)=>({t,x,y,vx:x+.5,vy:y+.5,fx:x+.5,fy:y+.5,mt:1,arc:0,face:t?-1:1,walk:0,joy:0,joyT:0,bx:0,by:0});
function openStage(W,L,reg,ocean=false){
  S={W,L,reg,ocean,who:L.who.map(([t,x,y])=>creature(t,L.ox+x,L.oy+y)),home:(L.home||[]).map(([t,x,y])=>({t,x:L.ox+x,y:L.oy+y})),active:0,hist:[],moves:[],won:false,hintAt:null,arrow:null,tandem:0,joined:false,swaps:0,steps:[0,0]};
  S.who.forEach((a,i)=>{const h=S.home.find(h=>h.t===a.t);if(h&&h.x!==a.x)a.face=h.x<a.x?-1:1});
}
const inside=(x,y)=>x>=0&&y>=0&&x<S.W.w&&y<S.W.h&&(S.ocean||S.W.reg[y*S.W.w+x]===S.reg);
// 規則。engine.js とは別に書いてあり、自動プレイで両者の一致を確かめている
function rule(k,d){const a=S.who[k],W=S.W,x=a.x+DX[d],y=a.y+DY[d];if(!inside(x,y))return null;
  const A=a.y*W.w+a.x,B=y*W.w+x,o=S.who.findIndex(b=>b.x===x&&b.y===y);
  if(o>=0){if(S.who[o].t===a.t||W.kind[A]||W.kind[B])return null;return{k,o,x,y,ch:[[A,a.t?1:0],[B,a.t?0:1]]}}
  if(W.land[B]!==(a.t?0:1))return null;return{k,o:-1,x,y,ch:W.kind[A]?[]:[[A,a.t?1:0]]}}
const snap=()=>({p:S.who.map(a=>[a.x,a.y]),a:S.active,mv:S.moves.length,sw:S.swaps,st:S.steps.slice(),j:S.joined,td:S.tandem});
function commit(ch,meta){S.hist.push({...meta,d:ch.map(([i])=>[i,S.W.land[i]])});ch.forEach(([i,v])=>S.W.land[i]=v);S.hintAt=null;S.arrow=null}
function glide(a,x,y,arc=0){a.fx=a.vx;a.fy=a.vy;a.x=x;a.y=y;a.mt=0;a.arc=arc;const dx=x+.5-a.vx;if(Math.abs(dx)>.2)a.face=dx<0?-1:1}
const rip=[]; // 跡にひろがる輪
function move(k,d,quiet){
  if(S.won)return false;if(S.joined)return moveJoined(d);
  const m=rule(k,d);if(!m){const a=S.who[k];a.bx=DX[d]*.16;a.by=DY[d]*.16;if(!quiet)Sound.bump();return false}
  const a=S.who[k],from=[a.x,a.y],meta=snap();commit(m.ch,meta);S.active=k;S.moves.push([a.t,d]);m.ch.forEach(([,v])=>S.steps[v]++);
  if(m.o>=0){const b=S.who[m.o];glide(b,a.x,a.y,-.42);glide(a,m.x,m.y,.42);S.swaps++;Sound.pass()}else{glide(a,m.x,m.y);Sound.step(a.t,d)}
  rip.push({x:from[0]+.5,y:from[1]+.5,t:0,k:a.t});
  if(S.ocean){const o=S.last;S.tandem=o&&o.k!==k&&o.from[0]===m.x&&o.from[1]===m.y?S.tandem+1:m.o>=0?S.tandem:o&&o.k===k?0:S.tandem;S.last={k,from};if(S.tandem>=3&&S.who.every(a=>!S.W.kind[a.y*S.W.w+a.x]))join()}
  after();return true}
// 終章: 並んだ二者をひと組で進める。中身は規則どおりの一手を続けて打っているだけ
function join(){S.joined=true;Sound.join();S.who.forEach(a=>a.joyT=1);say('')}
function pairPlan(P,d,can){ // P=[先頭,後続] の座標。戻り値: 打つ手の列 [k,d]
  const[l,f]=P,t=[l.x+DX[d],l.y+DY[d]],back=f.x===t[0]&&f.y===t[1];if(back)return[[l.k,d]];
  if(can(l,d))return[[l.k,d],[f.k,dirOf(f,l)]];return[[f.k,dirOf(f,l)],[f.k,d],[l.k,dirOf(f,l)]]}
const dirOf=(a,b)=>[0,1,2,3].find(d=>a.x+DX[d]===b.x&&a.y+DY[d]===b.y);
function moveJoined(d){
  const lead=S.lead??0,meta=snap();meta.lead=lead;
  const l={...S.who[lead],k:lead},f={...S.who[1-lead],k:1-lead},plan=pairPlan([l,f],d,(a,d)=>!!rule(a.k,d));
  const save0=S.who.map(a=>[a.x,a.y]),land0=new Map(),done=[];let sw=0;
  if(S.W.kind[(l.y+DY[d])*S.W.w+l.x+DX[d]]){S.who.forEach(a=>{a.bx=DX[d]*.13;a.by=DY[d]*.13});Sound.bump();return false} // 岩と淵は、ひとりしか渡れない
  for(const[k,dd]of plan){const m=rule(k,dd);if(!m){for(const[i,v]of land0)S.W.land[i]=v;S.who.forEach((a,i)=>[a.x,a.y]=save0[i]);S.who.forEach(a=>{a.bx=DX[d]*.13;a.by=DY[d]*.13});Sound.bump();return false}
    m.ch.forEach(([i,v])=>{if(!land0.has(i))land0.set(i,S.W.land[i]);S.W.land[i]=v});const a=S.who[k];if(m.o>=0){[S.who[m.o].x,S.who[m.o].y]=[a.x,a.y];sw++}a.x=m.x;a.y=m.y;done.push([a.t,dd])}
  const end=S.who.map(a=>[a.x,a.y]);S.who.forEach((a,i)=>{[a.x,a.y]=save0[i]});
  S.hist.push({...meta,d:[...land0]});S.who.forEach((a,i)=>glide(a,...end[i],sw?(i?-.4:.4):0));S.swaps+=sw;done.forEach(m=>S.moves.push(m));
  // 先頭 = 進んだ向きの前にいる方
  const[p,q]=S.who,v=(p.x-q.x)*DX[d]+(p.y-q.y)*DY[d];S.lead=v>0?0:v<0?1:lead;if(plan.length===1)S.lead=lead;S.active=S.lead;
  sw?Sound.pass():Sound.step(S.who[S.lead].t,d);after();return true}
function after(){if(check())win()}
function check(){if(S.L.want)return S.L.cells.every((k,j)=>S.W.kind[k]||S.W.land[k]===S.L.want[j]);
  return S.home.length>0&&S.home.every(h=>S.who.some(a=>a.t===h.t&&a.x===h.x&&a.y===h.y))}
function undo(n=1){if(!S||S.won||!S.hist.length)return;for(;n>0&&S.hist.length;n--){const h=S.hist.pop();h.d.forEach(([i,v])=>S.W.land[i]=v);S.who.forEach((a,i)=>glide(a,...h.p[i]));S.active=h.a;S.moves.length=Math.min(h.mv,S.moves.length);if(h.all)S.moves=h.all;S.swaps=h.sw;S.steps=h.st;S.joined=h.j;S.tandem=h.td;if('lead'in h)S.lead=h.lead;S.last=null}S.hintAt=null;S.arrow=null;say('');Sound.undo()}
function restart(){if(!S||S.won||!S.hist.length||S.ocean)return;const c=S.L.cells.map((k,j)=>[k,S.L.init[j]]).filter(([k,v])=>S.W.land[k]!==v);commit(c,{...snap(),all:S.moves.slice()});S.moves=[];S.swaps=0;S.steps=[0,0];S.who.forEach((a,i)=>glide(a,S.L.ox+S.L.who[i][1],S.L.oy+S.L.who[i][2]));S.active=0;say('');Sound.undo()}
function pick(k){if(S.won||S.joined||k===S.active)return;S.active=k;S.who[k].hop=1;Sound.pick(S.who[k].t)}

// ---- 裏方 ----
let wk=null,wid=0;const wait={};
const local=m=>new Promise(r=>setTimeout(()=>r(m.cmd==='hint'?hintFor(m.L,m.hist):generate(m.n,m.seed,900)),30));
const wkDown=()=>{wk=null;for(const id in wait){const[r,m]=wait[id];delete wait[id];local(m).then(r)}}; // Worker が使えない環境では、その場で計算する
try{wk=new Worker(URL.createObjectURL(new Blob([WORKER_SRC],{type:'text/javascript'})));wk.onmessage=e=>{const w=wait[e.data.id];delete wait[e.data.id];w?.[0](e.data.r)};wk.onerror=wkDown}catch{wk=null}
const ask=m=>new Promise(r=>{if(!wk)return local(m).then(r);m.id=++wid;wait[m.id]=[r,m];wk.postMessage(m)});
const bare=L=>({rows:L.rows,who:L.who,home:L.home,chart:L.chart});
function states(){ // いままでの全状態をソルバの形で
  const B=compile(bare(S.L)),W=S.W,land=new Map(S.L.cells.map(k=>[k,W.land[k]])),out=[];
  const enc=p=>{let m=0;for(const[k,v]of land){const b=B.bit[B.id[((k/W.w|0)-S.L.oy)*S.L.w+k%W.w-S.L.ox]];if(b>=0&&v)m|=1<<b}
    const o=S.who.map((a,i)=>[a.t,B.id[(p[i][1]-S.L.oy)*S.L.w+p[i][0]-S.L.ox]]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);return{land:m>>>0,pos:o.map(a=>a[1])}};
  out.push(enc(S.who.map(a=>[a.x,a.y])));for(let i=S.hist.length-1;i>=0;i--){S.hist[i].d.forEach(([k,v])=>land.set(k,v));out.push(enc(S.hist[i].p))}
  return{B,list:out.reverse()}}
let busy=false;
async function hint(){
  if(!S||S.won||busy)return;if(S.ocean)return oceanHint();
  const h=S.hintAt;if(h){h.n++;if(h.back){undo(h.back);say('ここからなら届く');return}
    if(h.n===2){S.arrow=h.run;say('');Sound.hint();return}
    const run=h.run;busy=true;for(const[k,d]of run){if(!S||S.won)break;move(k,d);await new Promise(r=>setTimeout(r,170))}busy=false;return}
  busy=true;const st=S,{B,list}=states(),mark=S.hist.length;const r=await ask({cmd:'hint',L:bare(S.L),hist:list});busy=false;if(S!==st||S.hist.length!==mark||S.won)return;
  Sound.hint();if(!r.ok){S.hintAt={n:1,back:r.back};say(`もう届かない。${r.back}手前なら、まだ届く`);$('#undo').classList.add('call');setTimeout(()=>$('#undo').classList.remove('call'),2400);return}
  // 次に動く一者の、ひとつづきの道
  const pos=S.who.map(a=>[a.x-S.L.ox,a.y-S.L.oy]),run=[];let who=-1;for(const[a,b]of r.moves){const k=pos.findIndex(p=>p[0]===B.xy[a][0]&&p[1]===B.xy[a][1]);if(who<0)who=k;if(k!==who)break;const d=B.nb[a].indexOf(b),o=pos.findIndex(p=>p[0]===B.xy[b][0]&&p[1]===B.xy[b][1]);run.push([k,d]);if(o>=0)pos[o]=pos[k];pos[k]=B.xy[b].slice();if(run.length>=6)break}
  S.hintAt={n:1,run};S.active=who;S.who[who].joyT=1;S.who[who].hop=1;say(`あと${r.moves.length}手。つぎは${ICON[S.who[who].t]}`)}
let sayT=0;function say(t,big){const e=$('#say');e.textContent=t;e.classList.toggle('big',!!big);e.classList.toggle('on',!!t);clearTimeout(sayT);if(t)sayT=setTimeout(()=>e.classList.remove('on'),4200)}

// ---- 流れ ----
const cam={x:0,y:0,s:40,a:null};let P={...PAL[0]},PT=PAL[0],others=0,sel=0,tide=null,oceanOn=false;
function setPal(p){PT=p;const r=document.documentElement.style;r.setProperty('--sea',css(p.sea));r.setProperty('--land',css(p.land));r.setProperty('--paper',css(p.paper));$('#theme').content='#'+p.paper.map(v=>v.toString(16).padStart(2,'0')).join('')}
const pads=()=>({t:62,b:ch<560?70:96});
function fit(x0,y0,x1,y1,max=146,p=pads()){const s=Math.min(max,cw/(x1-x0),(ch-p.t-p.b)/(y1-y0));return{x:(x0+x1)/2,y:(y0+y1)/2+(p.b-p.t)/2/s,s}}
const fitLevel=L=>fit(L.ox-.45,L.oy-.35,L.ox+L.w+.45,L.oy+L.h+.45);
const fitChart=()=>fit(-.6,0,MAIN.w+.6,ROWS*7+2.2,60,{t:58,b:ch<560?60:92});
function fly(to,ms=900,dip=0){if(calm){ms=Math.min(ms,260);dip=0}return new Promise(r=>{cam.a?.r();cam.a={from:{x:cam.x,y:cam.y,s:cam.s},to,t:0,ms,dip,r}})}
function ui(){const p=mode==='play'||mode==='more'||mode==='fin';document.body.dataset.mode=mode;$('#tools').hidden=!p;$('#top').hidden=mode==='title';$('#title').hidden=mode!=='title';$('#end').hidden=mode!=='end';$('#foot').hidden=mode!=='chart';
  $('#swap').hidden=!(p&&S&&S.who.length>1);$('#redo').hidden=mode==='fin';$('#more').hidden=!save.fin;$('#afterword').hidden=cleared()<N;
  $('#name').textContent=mode==='chart'?'海図':mode==='fin'?'あとがき':mode==='more'?`つづき ${save.more+1}`:mode==='play'?S.L.n:''}
let token=0;
async function startLevel(i,fast){const me=++token,L=LEVELS[i];mode='play';others=1;sel=i;save.cur=i;persist();putLand(L,null);openStage(MAIN,L,i);Sound.chapter(i/COLS|0);setPal(PAL[i/COLS|0]);ui();say(i%COLS?'':CHAPTERS[i/COLS|0].n,true); // 章のはじめに、章の名を出す
  await fly(fitLevel(L),fast?500:1000,fast?0:.5);if(me===token)others=0}
function win(){S.won=true;const st=S;st.who.forEach(a=>a.joyT=1.6);Sound.win(st.moves);const me=++token,more=mode==='more',n=st.moves.length;
  if(mode==='fin')return finale(st);
  if(!more){const i=st.L.i,o=save.done[i];save.done[i]={land:st.L.cells.map(k=>MAIN.land[k]).join(''),best:Math.min(n,o?.best??1e9),st:st.steps};save.cur=Math.min(N-1,i+1)}else save.more++;persist();thumbs.delete(st.L.i);
  say(n<=st.L.par?`${n}手。これより短い道はない`:`${n}手`);
  st.next=()=>{st.next=null;if(me!==token)return;more?startMore():nextFrom(st.L.i)};setTimeout(()=>st.next?.(),calm?1300:1700)}
function nextFrom(i){let j=i+1;while(j<N&&save.done[j])j++;if(j>=N){j=0;while(j<N&&save.done[j])j++}if(cleared()>=N)return save.fin?openChart():startFin();startLevel(j)}
async function openChart(){++token;if(S&&mode==='play'){const d=save.done[S.L.i];putLand(S.L,d?d.land:null)}if(oceanOn)LEVELS.forEach((L,i)=>putLand(L,save.done[i]?.land));tide=null;oceanOn=false;mode='chart';S=null;others=1;sel=save.cur;setPal(PAL[sel/COLS|0]);ui();label();say('');await fly(fitChart(),800)}
function label(){const d=save.done[sel],L=LEVELS[sel];$('#label').textContent=unlocked(sel)?`${CHAPTERS[sel/COLS|0].n}　${L.n}${d?`　${d.best}手${d.best<=L.par?'(最短)':` / 最短${L.par}手`}`:''}`:'まだ描かれていない'}

// ---- 終章: 遊んだ跡そのものが、ひとつの海になる ----
const FIN={n:'あとがき',rows:[],init:[],cells:[]};
async function startFin(){const me=++token;LEVELS.forEach((L,i)=>{const d=save.done[i];if(d)putLand(L,d.land)});
  mode='chart';S=null;others=1;ui();$('#foot').hidden=true;$('#name').textContent='';say('');await fly(fitChart(),1500);if(me!==token)return;
  await new Promise(r=>setTimeout(r,500));if(me!==token)return;
  const ex=COLS*3,ey=ROWS*7+3,L1=LEVELS[0],hx=L1.ox+L1.who[0][1],hy=L1.oy+L1.who[0][2];for(let y=0;y<MAIN.h;y++)for(let x=0;x<MAIN.w;x++){const k=y*MAIN.w+x;if(MAIN.reg[k]<0)MAIN.land[k]=MAIN.vis[k]=0}
  MAIN.land[ey*MAIN.w+ex]=1;oceanOn=true;tide={t:0,x:ex+.5,y:ey+.5};Sound.chapter(6);Sound.flood();
  Object.assign(FIN,{ox:0,oy:0,w:MAIN.w,h:MAIN.h,who:[[0,ex,ey],[1,ex+1,ey]],home:[[0,hx,hy],[1,hx-1,hy]]});
  // 鯨の行き先: 象がはじめに立っていた場所の隣の海
  for(const d of[2,3,1,0]){const x=hx+DX[d],y=hy+DY[d],k=y*MAIN.w+x;if(x>=0&&y>=0&&!MAIN.kind[k]&&!MAIN.land[k]){FIN.home[1]=[1,x,y];break}}
  FIN.before=MAIN.land.slice();
  await new Promise(r=>setTimeout(r,calm?900:4200));if(me!==token)return;mode='fin';openStage(MAIN,FIN,-1,true);S.active=1;S.follow=true;ui();setPal(PAL[6]);
}
function oceanHint(){const[e,w]=S.who;Sound.hint();const near=Math.abs(e.x-w.x)+Math.abs(e.y-w.y)===1;if(S.joined){S.who.forEach(a=>a.joyT=1);return say('はじめに立っていた場所へ')}
  if(!near)return say('ふたりは、となりにいるとき強い');const d=dirOf(e,w);S.arrow=[[1,rule(1,3)?3:d],[0,d]];say('ひとりが離れた跡へ、もうひとりが')}
async function finale(st){const me=token,diff=[];for(let k=0;k<MAIN.land.length;k++)if(MAIN.land[k]!==FIN.before[k])diff.push(k);
  const t=[0,0];Object.values(save.done).forEach(d=>{t[0]+=d.st?.[0]||0;t[1]+=d.st?.[1]||0});
  const under=st.who.filter(a=>FIN.before[a.y*MAIN.w+a.x]!==MAIN.land[a.y*MAIN.w+a.x]).length;
  save.fin={sw:st.swaps,diff:diff.length-under,land:t[0],sea:t[1],joined:st.steps[0]};persist();
  await new Promise(r=>setTimeout(r,2200));if(me!==token)return;st.follow=false;mode='end';fillEnd();ui();
  fly(endFit(),calm?300:5200)}
const endFit=()=>cw>800?fit(-14-(cw/ch-1.2)*8,-1,MAIN.w+2,MAIN.h,60,{t:20,b:20}):fit(-1,-1,MAIN.w+1,MAIN.h+44*(390/cw)*(ch/844)*.9,60,{t:50,b:10});
function fillEnd(){const f=save.fin;$('#endtext').innerHTML=[`象が歩いて、<b>${f.land}</b>の陸が海になった。`,`鯨が泳いで、<b>${f.sea}</b>の海が陸になった。`,`ふたりで渡った海は、<b>${f.diff}</b>しか変わらなかった。`,`すれちがったのは、<b>${f.sw}</b>回。`,`この海図は、あなたの跡でできている。`].map(t=>`<p>${t}</p>`).join('')}

// ---- つづき: 端末の中で面を作り、解けることを確かめてから出す ----
let MORE=null,nextMore=null;const prep=n=>nextMore={n,p:ask({cmd:'gen',n,seed:(Math.random()*2**31)|0})};
async function startMore(){const me=++token,n=save.more;oceanOn=false;tide=null;if(!nextMore||nextMore.n!==n)prep(n);const q=nextMore;S=null;mode='more';others=0;ui();say('');$('#name').textContent='描いています';const L=await q.p;if(me!==token)return;
  MORE=makeWorld(7,7);place(MORE,L,0,1,1);const c=(n*5+2)%PAL.length;setPal(PAL[c]);Sound.chapter(c);openStage(MORE,L,0);const f=fitLevel(L);cam.a?.r();cam.a=null;Object.assign(cam,{...f,s:f.s*.86});fly(f,500);ui();prep(n+1)}

// ---- 入力 ----
let drag=null;const toCell=(px,py)=>[(px-cw/2)/cam.s+cam.x,(py-ch/2)/cam.s+cam.y];
const playing=()=>S&&!S.won&&!busy&&(mode==='play'||mode==='more'||mode==='fin');
const dirV=(x,y)=>Math.abs(x)>Math.abs(y)?(x>0?0:2):(y>0?1:3);
pad.addEventListener('pointerdown',e=>{Sound.start();if(S?.next){S.next();return}const[x,y]=toCell(e.clientX,e.clientY);
  if(mode==='chart'){if(tide)return;const c=Math.floor((x-.5)/6),r=Math.floor((y-1)/7),i=r*COLS+c;if(c>=0&&c<COLS&&r>=0&&r<ROWS&&i<N){if(unlocked(i)){Sound.tap();startLevel(i)}else{sel=i;label();Sound.bump()}}return}
  if(!playing())return;try{pad.setPointerCapture(e.pointerId)}catch{}
  let k=-1,b=.72;S.who.forEach((a,i)=>{const d=Math.hypot(a.x+.5-x,a.y+.5-y);if(d<b){b=d;k=i}});
  drag={k,x:e.clientX,y:e.clientY,moved:false,id:e.pointerId};if(k>=0)pick(k)});
pad.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id||!playing())return;
  if(drag.k>=0&&!S.joined){for(let n=0;n<4;n++){const a=S.who[drag.k],[x,y]=toCell(e.clientX,e.clientY),dx=x-a.x-.5,dy=y-a.y-.5;if(Math.max(Math.abs(dx),Math.abs(dy))<.62)return;const d=dirV(dx,dy);drag.moved=true;
      if(rule(drag.k,d)){move(drag.k,d);if(S.won){drag=null;return}continue}
      const h=S.hist[S.hist.length-1];if(h&&S.active===drag.k&&h.p[drag.k][0]===a.x+DX[d]&&h.p[drag.k][1]===a.y+DY[d]&&!S.who.some((b,i)=>i!==drag.k&&(h.p[i][0]!==b.x||h.p[i][1]!==b.y))){undo();continue} // 指を戻せば、手も戻る
      if(drag.bump!==d+','+a.x+','+a.y){drag.bump=d+','+a.x+','+a.y;move(drag.k,d)}return}}
  else{const dx=e.clientX-drag.x,dy=e.clientY-drag.y,th=drag.moved?Math.max(30,Math.min(46,cam.s*.55)):24;if(Math.max(Math.abs(dx),Math.abs(dy))<th)return;drag.moved=true;move(S.active,dirV(dx,dy));if(drag){drag.x=e.clientX;drag.y=e.clientY}if(S.won)drag=null}});
const endDrag=e=>{if(drag&&e.type==='pointerup'&&!drag.moved&&drag.k<0&&playing()){ // 隣のマスを叩いて進む
    const[x,y]=toCell(e.clientX,e.clientY).map(Math.floor),near=i=>{const a=S.who[i];return Math.abs(a.x-x)+Math.abs(a.y-y)===1&&rule(i,dirV(x-a.x,y-a.y))};
    if(S.joined){const a=S.who[S.lead??0];if(a.x!==x||a.y!==y)move(0,dirV(x-a.x,y-a.y))}
    else{const k=near(S.active)?S.active:S.who.findIndex((a,i)=>near(i));if(k>=0)move(k,dirV(x-S.who[k].x,y-S.who[k].y))}}drag=null};
pad.addEventListener('pointerup',endDrag);pad.addEventListener('pointercancel',()=>drag=null);
const KEYS={ArrowRight:0,ArrowDown:1,ArrowLeft:2,ArrowUp:3,d:0,s:1,a:2,w:3};
addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;Sound.start();const k=e.key.length===1?e.key.toLowerCase():e.key,d=KEYS[k],btn=document.activeElement?.tagName==='BUTTON';
  if(btn&&(k==='Enter'||k===' '))return;
  if(mode==='title'){if(k==='Enter'||k===' '||d!==undefined){e.preventDefault();begin()}return}
  if(S?.next&&(k==='Enter'||k===' '||d!==undefined)){e.preventDefault();if(!e.repeat)S.next();return}
  if(mode==='chart'){if(tide)return;if(d!==undefined){e.preventDefault();const c=sel%COLS+DX[d],r=(sel/COLS|0)+DY[d];if(c>=0&&c<COLS&&r>=0&&r<ROWS){sel=r*COLS+c;label();setPal(PAL[r]);Sound.tap()}}else if(k==='Enter'||k===' '){e.preventDefault();unlocked(sel)?startLevel(sel):Sound.bump()}return}
  if(!S||mode==='end')return;
  if(d!==undefined){e.preventDefault();if(playing())move(S.active,d)}else if(k===' '||k==='Tab'){if(k===' '||!e.shiftKey&&S.who.length>1&&!btn){e.preventDefault();if(playing())pick((S.active+1)%S.who.length)}}
  else if(k==='z'||k==='u'||k==='Backspace'){if(!busy)undo()}else if(k==='r'){if(!busy)restart()}else if(k==='h')hint();else if(k==='m'||k==='Escape')toChart()});
const toChart=()=>{if(mode==='fin'||mode==='end'||mode==='more'||mode==='play')openChart()};
function begin(){Sound.start();if(mode!=='title')return;const n=cleared();attract=null;if(n>=N&&save.fin)return openChart();cam.a=null;Object.assign(cam,fitLevel(LEVELS[save.cur]));cam.s*=1.5;startLevel(save.done[save.cur]?LEVELS.findIndex((L,i)=>!save.done[i])<0?N-1:LEVELS.findIndex((L,i)=>!save.done[i]):save.cur,true)}
const on=(id,f)=>$(id).addEventListener('click',e=>{Sound.start();f();if(e.detail)e.currentTarget.blur()});
on('#start',begin);on('#undo',()=>{if(!busy)undo()});on('#redo',()=>{if(!busy)restart()});on('#hint',hint);on('#swap',()=>playing()&&pick((S.active+1)%S.who.length));on('#map',toChart);
on('#more',()=>{Sound.tap();startMore()});on('#afterword',()=>{Sound.tap();startFin()});on('#endmap',openChart);on('#endmore',startMore);
const sndUI=()=>{$('#snd').setAttribute('aria-pressed',String(!save.snd));$('#snd').setAttribute('aria-label',save.snd?'音を消す':'音を出す');Sound.on=save.snd};on('#snd',()=>{save.snd=!save.snd;persist();sndUI()});sndUI();

// ---- 表紙: 規則そのものを、画面いっぱいの盤で動かしておく ----
let attract=null;
function makeAttract(){const w=24,h=16,W=makeWorld(w,h),R=rng(20);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const k=y*w+x,v=Math.sin(x*.55+1.2)+Math.cos(y*.8+x*.22)+(R()-.5)*1.1;W.land[k]=W.vis[k]=v>.1?1:0;W.reg[k]=0}
  const who=[];const put=(t,x,y)=>{const k=y*w+x;W.land[k]=W.vis[k]=t?0:1;who.push(creature(t,x,y))};put(0,10,9);put(1,12,8);put(1,8,6);put(0,15,7);put(0,6,10);put(1,17,10);attract={W,who,t:0,R,turn:0}}
function stepAttract(){const A=attract,W=A.W,keep=S;S={W,who:A.who,ocean:true};A.turn++;
  const k=A.turn%A.who.length,a=A.who[k],op=[0,1,2,3].filter(d=>{const m=rule(k,d);return m&&m.x>1&&m.y>1&&m.x<W.w-2&&m.y<W.h-2});if(op.length){let best=op[0],bs=-9;for(const d of op){const m=rule(k,d),sc=A.R()*1.2+(d===a.ld?.9:0)-(Math.abs(m.x-12)/9+Math.abs(m.y-8)/5);if(sc>bs){bs=sc;best=d}}
    const m=rule(k,best);m.ch.forEach(([i,v])=>W.land[i]=v);if(m.o>=0)glide(A.who[m.o],a.x,a.y,-.42);rip.push({x:a.x+.5,y:a.y+.5,t:0,k:a.t});glide(a,m.x,m.y,m.o>=0?.42:0);a.ld=best}S=keep}

// ---- 描画 ----
function resize(){dpr=Math.min([2,1.5,1,1][quality],devicePixelRatio||1);cw=innerWidth;ch=innerHeight;cv.width=cw*dpr;cv.height=ch*dpr;if(mode==='title')titleCam();else if(S&&(mode==='play'||mode==='more')){cam.a?.r();cam.a=null;Object.assign(cam,fitLevel(S.L))}else if(mode==='chart'){cam.a?.r();cam.a=null;Object.assign(cam,fitChart())}else if(mode==='end'){cam.a?.r();cam.a=null;Object.assign(cam,endFit())}}
function titleCam(){const s=Math.max(cw/13,ch/8.5,64);Object.assign(cam,{x:12,y:8.2,s})}
const viewOf=(L,r)=>({x0:L.ox-1,y0:L.oy-1,x1:L.ox+L.w+1,y1:L.oy+L.h+1,r,reg:L.i??0});
// いまの盤は一枚の層に刷ってから載せる。遅い端末では、地形が動いたときだけ刷り直す
const LY={c:null,g:null,key:'',q:-1};
function stageLayer(){const L=S.L,W=S.W,s=cam.s*dpr,moving=L.cells.some(k=>W.vis[k]!==W.land[k]),lazy=quality>1&&!moving,key=[L.i,mode,L.ox,L.oy,L.rows.join()].join(),same=LY.key===key&&LY.q===quality&&LY.land===L.cells.map(k=>W.land[k]).join('')+css(P.sea);
  if(!LY.c||LY.q!==quality){LY.c=document.createElement('canvas');LY.g=LY.c.getContext('2d',{willReadFrequently:quality===3});LY.q=quality;LY.key=''}
  if(!(lazy&&same&&(LY.s===s||cam.a))){const cwid=Math.ceil((L.w+2)*s),chei=Math.ceil((L.h+2)*s);if(LY.c.width!==cwid||LY.c.height!==chei){LY.c.width=cwid;LY.c.height=chei}else{LY.g.setTransform(1,0,0,1,0,0);LY.g.clearRect(0,0,cwid,chei)}
    LY.g.setTransform(s,0,0,s,-(L.ox-1)*s,-(L.oy-1)*s);drawBoard(LY.g,W,viewOf(L,quality>1?6:cam.s>50?9:7),P,T,{lines:quality>1?5:8});LY.s=s;LY.key=key;LY.land=moving?'':L.cells.map(k=>W.land[k]).join('')+css(P.sea)}
  g.drawImage(LY.c,L.ox-1,L.oy-1,LY.c.width/LY.s,LY.c.height/LY.s)}
function xf(c=g,s=cam.s*dpr){c.setTransform(s,0,0,s,(cw/2)*dpr-cam.x*s,(ch/2)*dpr-cam.y*s)}
function thumb(L){let t=thumbs.get(L.i);if(t)return t;L.cells.forEach(k=>MAIN.vis[k]=MAIN.land[k]);const k=Math.min(40,Math.ceil(cam.s*dpr<14?22:34)),c=document.createElement('canvas');c.width=(L.w+2)*k;c.height=(L.h+2)*k;const q=c.getContext('2d',{willReadFrequently:quality===3});q.setTransform(k,0,0,k,-(L.ox-1)*k,-(L.oy-1)*k);drawBoard(q,MAIN,viewOf(L,6),PAL[L.i/COLS|0],0,{still:true,noDots:true});thumbs.set(L.i,c);return c}
function drawChart(alpha,live){let built=0;
  LEVELS.forEach(L=>{if(L.i===live)return;const p=PAL[L.i/COLS|0],d=save.done[L.i],u=unlocked(L.i);if((L.ox+6-cam.x)*cam.s<-cw/2||(L.ox-1-cam.x)*cam.s>cw/2||(L.oy+6-cam.y)*cam.s<-ch/2||(L.oy-1-cam.y)*cam.s>ch/2)return;
    if(!thumbs.has(L.i)&&built++>5)return;g.globalAlpha=alpha*(d?1:u?.5:.13);g.drawImage(thumb(L),L.ox-1,L.oy-1,L.w+2,L.h+2);
    if(!d&&!u){}else if(L.i===sel&&mode==='chart'&&!tide){g.globalAlpha=alpha;g.strokeStyle=css(p.sea);g.lineWidth=.16;const o=.42+.07*Math.sin(T*3);g.beginPath();g.roundRect(L.ox-o,L.oy-o,L.w+2*o,L.h+2*o,.7);g.stroke()}});
  if(cam.s>=7&&cam.s<34){const k=cam.s*dpr;g.save();g.setTransform(1,0,0,1,0,0);g.globalAlpha=alpha;g.textBaseline='alphabetic';g.font=`${Math.max(13*dpr,1.2*k)}px Head`;CHAPTERS.forEach((c,r)=>{if(![0,1,2,3,4,5].some(k=>unlocked(r*COLS+k)))return;g.fillStyle=css(PAL[r].sea);g.fillText(c.n,(cw/2)*dpr+(1.1-cam.x)*k,(ch/2)*dpr+(1.5+r*7-cam.y)*k)});g.restore()}
  g.globalAlpha=1}
const gradFor=q=>{const G=g.createLinearGradient(0,0,0,ROWS*7+4);PAL.forEach((p,i)=>{const y=(1.1+i*7)/(ROWS*7+4),z=(6.5+i*7)/(ROWS*7+4);G.addColorStop(y,css(p[q]));G.addColorStop(z,css(p[q]))});return G};
const rowPal=y=>{const u=clamp((y-4.5)/7,0,ROWS-1.001),i=u|0,t=ease(clamp((u-i-.3)/.4)),a=PAL[i],b=PAL[i+1];return{land:mixc(a.land,b.land,t),sea:mixc(a.sea,b.sea,t),paper:mixc(a.paper,b.paper,t)}};
function drawOcean(){const m=1,x0=Math.floor(cam.x-cw/2/cam.s)-m,x1=Math.ceil(cam.x+cw/2/cam.s)+m,y0=Math.floor(cam.y-ch/2/cam.s)-m,y1=Math.ceil(cam.y+ch/2/cam.s)+m;const r=cam.s>40?7:cam.s>22?5:4;
  const big=(x1-x0)*(y1-y0)>1400;drawBoard(g,MAIN,{x0,y0,x1,y1,r:big?3:r,reg:-1},rowPal(cam.y),T,{seaFill:gradFor('sea'),landFill:gradFor('land'),lineFill:gradFor('land'),pal:rowPal,noDots:cam.s<30,lines:quality>1||big?4:7})}
function drawWho(list,act,pal,k=1){const o=list.map((a,i)=>[a,i]).sort((p,q)=>p[0].vy-q[0].vy||(p[1]===act)-(q[1]===act));
  for(const[a,i]of o){const p=pal(a),aw=act<0||i===act||S?.joined||a.joy>.05,e=ease(a.mt),h=Math.sin(Math.PI*a.mt),hop=(a.t?.03:.09)*h+(a.hopv||0);
    g.save();g.translate(a.vx+a.bx,a.vy+a.by-hop+.02);const sc=(aw?1:.92)*(1+a.joy*.06*Math.sin(T*9))*k;
    g.save();g.globalAlpha=.28;g.fillStyle=css(mixc(p.sea,[0,0,0],.4));if(!a.t){g.beginPath();g.ellipse(-.02,.36+hop,.36,.07,0,0,TAU);g.fill()}g.restore();
    if(aw&&act>=0&&!S?.won&&!S?.joined&&list.length>1){const b=.03*Math.sin(T*3.4);g.lineCap=g.lineJoin='round';for(const[c,w]of[[p.paper,.13],[mixc(p.sea,[0,0,0],.35),.055]]){g.strokeStyle=css(c);g.lineWidth=w;g.beginPath();g.moveTo(-.09,-.5+b);g.lineTo(0,-.42+b);g.lineTo(.09,-.5+b);g.stroke()}}
    g.scale(sc,sc);a.awake=aw;const dk=p.dark||mixc(p.sea,[0,0,0],.35);beast(g,a,a.t?p.land:dk,p.paper,a.t?dk:p.sea,T);g.restore()}}
function drawTarget(){const L=S.L,W=S.W,key='t'+L.i;let p=L.path;if(!p){const w=new Set(L.cells.filter((k,j)=>L.want[j]));p=L.path=iso(field(L.ox-1,L.oy-1,L.ox+L.w+1,L.oy+L.h+1,10,(x,y)=>w.has(y*W.w+x)?1:0,()=>true,0,.3,0),-.045)}
  L.cells.forEach((k,j)=>{if(W.kind[k])return;const x=k%W.w,y=k/W.w|0,v=W.vis[k],m=Math.abs(v-L.want[j]);if(m<.05)return;g.globalAlpha=m;
    if(L.want[j]){g.fillStyle=css(P.land);for(let a=0;a<4;a++)for(let b=0;b<4;b++){g.beginPath();g.arc(x+.2+a*.2+(b%2)*.05,y+.2+b*.2,.034,0,TAU);g.fill()}}
    else{g.strokeStyle=css(P.sea);g.lineWidth=.05;g.lineCap='round';for(let b=0;b<3;b++){g.beginPath();for(let a=0;a<=10;a++){const u=a/10;g.lineTo(x+.18+u*.64,y+.27+b*.23+Math.sin(u*TAU*1.5+T*1.5+b)*.035)}g.stroke()}}});
  g.globalAlpha=1;g.lineJoin='round';g.lineCap='butt';g.strokeStyle=css(mixc(P.sea,[0,0,0],.35));g.lineWidth=.115;if(S.won)g.setLineDash([]);else{g.setLineDash([.2,.13]);g.lineDashOffset=-T*.04}g.stroke(p);g.strokeStyle=css(P.paper);g.lineWidth=.06;g.stroke(p);g.setLineDash([])}
// 行き先は、姿の輪郭が待っている。別の者が立っているあいだは、隅の小さな札になる
function drawHomes(pal,front){const W=S.W;for(const h of S.home){const near=a=>Math.hypot(a.vx-h.x-.5,a.vy-h.y-.5)<.6;if(S.who.some(a=>a.t===h.t&&a.x===h.x&&a.y===h.y&&a.mt>.6))continue;
    const over=S.who.some(near)?1:0;if(!front)h.q=mix(h.q??over,over,.2);if((h.q>.5)!==front)continue;const p=pal(h),v=W.vis[h.y*W.w+h.x],dk=mixc(p.sea,[0,0,0],.3),z=mix(.9,.4,h.q),gr=mixc(p.sea,p.land,v);
    g.save();g.translate(h.x+.5-.29*h.q,h.y+.52-.35*h.q);g.scale(z,z);if(front)beast(g,{t:h.t,face:h.t?-1:1},p.paper,p.paper,dk,0,true);else beast(g,{t:h.t,face:h.t?-1:1},gr,p.paper,mixc(mixc(p.paper,dk,ease(v)),gr,.14+.14*Math.sin(T*2.6)),0,true);g.restore()}
  if(front&&S.ocean&&!S.won){const h=S.home[0],m=64/cam.s,hw=cw/2/cam.s-m,hh=ch/2/cam.s,dx=h.x+.5-cam.x,dy=h.y+.5-cam.y;if(Math.abs(dx)>hw||dy<-hh+m*1.7){ // 遠い行き先は、画面の縁で方角だけ知らせる
      const x=cam.x+clamp(dx,-hw,hw),y=cam.y+Math.max(dy,-hh+m*1.7),p=pal({y}),a=Math.atan2(dy,dx),z=.62*70/cam.s,b=.06*Math.sin(T*3);g.save();g.translate(x+Math.cos(a)*b,y+Math.sin(a)*b);g.save();g.scale(z,z);beast(g,{t:0,face:1},p.paper,p.paper,mixc(p.sea,[0,0,0],.3),0,true);g.restore();
      g.rotate(a);g.strokeStyle=css(p.paper);g.lineWidth=.09*z;g.lineCap=g.lineJoin='round';g.beginPath();g.moveTo(.72*z,-.14*z);g.lineTo(.88*z,0);g.lineTo(.72*z,.14*z);g.stroke();g.restore()}}}
function drawStage(pal){
  const W=S.W;if(S.L.want)drawTarget();
  drawHomes(pal,false);
  const first=S.L.i!==undefined&&S.L.i<9&&mode==='play';if(first&&!S.won){const a=S.who[S.active],p=pal(a);g.fillStyle=css(p.paper);for(let d=0;d<4;d++){const m=rule(S.active,d);if(!m||m.o>=0)continue;if(S.home.some(h=>h.x===m.x&&h.y===m.y))continue;const b=.075+.018*Math.sin(T*4);g.globalAlpha=.9*a.mt;g.beginPath();g.arc(m.x+.5,m.y+.5,b,0,TAU);g.fill()}g.globalAlpha=1}
  drawWho(S.who,S.active,pal);drawHomes(pal,true);
  if(S.arrow){const p=pal(S.who[0]);const pos=S.who.map(a=>[a.x+.5,a.y+.5]);let[k]=S.arrow[0],q=[pos[k].slice()];for(const[j,d]of S.arrow){if(j!==k)break;const z=q[q.length-1];q.push([z[0]+DX[d],z[1]+DY[d]])}
    const n=q.length-1,z=q[n],y=q[n-1],a=Math.atan2(z[1]-y[1],z[0]-y[0]);for(const[c,w]of[[mixc(p.sea,[0,0,0],.35),.2],[p.paper,.1]]){g.strokeStyle=css(c);g.lineWidth=w;g.lineCap=g.lineJoin='round';g.setLineDash(w<.15?[.16,.17]:[]);g.lineDashOffset=-T*.7;g.beginPath();q.forEach((c,i)=>i?g.lineTo(...c):g.moveTo(c[0]+Math.cos(a)*0,c[1]));g.stroke();g.setLineDash([]);g.beginPath();g.moveTo(z[0]-Math.cos(a-.6)*.22,z[1]-Math.sin(a-.6)*.22);g.lineTo(...z);g.lineTo(z[0]-Math.cos(a+.6)*.22,z[1]-Math.sin(a+.6)*.22);g.stroke()}}
}
function tick(W,dt,list){const f=1-Math.exp(-dt*(calm?40:11));for(let k=0;k<W.vis.length;k++){const d=W.land[k]-W.vis[k];if(d)W.vis[k]=Math.abs(d)<.004?W.land[k]:W.vis[k]+d*f}
  for(const a of list){if(a.mt<1){a.mt=Math.min(1,a.mt+dt/(calm?.05:a.arc?.26:.15));const e=1-Math.pow(1-a.mt,3),dx=a.x+.5-a.fx,dy=a.y+.5-a.fy,s=Math.sin(Math.PI*e)*a.arc;a.vx=a.fx+dx*e-dy*s;a.vy=a.fy+dy*e+dx*s;a.walk+=dt*(a.t?4:6.5)}else{a.vx=a.x+.5;a.vy=a.y+.5}
    const q=Math.exp(-dt*16);a.bx*=q;a.by*=q;a.joyT=Math.max(0,a.joyT-dt);a.joy+=((a.joyT>0?1:0)-a.joy)*(1-Math.exp(-dt*9));a.hop=Math.max(0,(a.hop||0)-dt*4);a.hopv=Math.sin(Math.PI*a.hop)*.13}}
let last=0,slow=0,jam=0,quality=0,calmF=0; // 遅い端末では、解像度→水線の数→CPU描画の順に落として手応えを守る
function frame(now){requestAnimationFrame(frame);const gap=now-last;last=now;draw(Math.min(.05,gap/1000||.016));
  if(document.visibilityState!=='visible'||quality>2)return;
  jam=gap>250?jam+(gap>1000?3:1):Math.max(0,jam-.01);if(jam>=4)return setQuality(3); // 極端に遅い、または描画が詰まるときは、すぐ一番軽い描き方へ
  slow+=((gap>45?1:0)-slow)*.03;if(slow>.75&&++calmF>20)setQuality(quality+1)}
function setQuality(q){quality=q;slow=0;calmF=0;if(q===3){const n=cv.cloneNode();cv.replaceWith(n);cv=n;g=cv.getContext('2d',{willReadFrequently:true});thumbs.clear()}resize()}
function draw(dt){
  T+=dt;const f=1-Math.exp(-dt*5);P={land:mixc(P.land,PT.land,f),sea:mixc(P.sea,PT.sea,f),paper:mixc(P.paper,PT.paper,f)};
  if(cam.a){const a=cam.a;a.t=Math.min(1,a.t+dt*1000/a.ms);const e=ease(a.t);cam.s=Math.exp(mix(Math.log(a.from.s),Math.log(a.to.s),e))*(1-a.dip*Math.sin(Math.PI*e));const z=a.from.s!==a.to.s&&!a.dip?(1/a.from.s-1/cam.s)/(1/a.from.s-1/a.to.s):e;cam.x=mix(a.from.x,a.to.x,z);cam.y=mix(a.from.y,a.to.y,z);if(a.t===1){cam.a=null;a.r()}}
  g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.fillStyle=css(P.paper);g.fillRect(0,0,cv.width,cv.height);
  if(mode==='title'){if(!attract)makeAttract();attract.t+=dt;if(attract.t>(calm?1.6:.42)){attract.t=0;stepAttract()}tick(attract.W,dt,attract.who);xf();const x0=Math.floor(cam.x-cw/2/cam.s)-1,x1=Math.ceil(cam.x+cw/2/cam.s)+1,y0=Math.floor(cam.y-ch/2/cam.s)-1,y1=Math.ceil(cam.y+ch/2/cam.s)+1;drawBoard(g,attract.W,{x0,y0,x1,y1,r:quality>1?4:5,reg:-1},P,T,{noDots:true,lines:quality>1?4:7});ripples(()=>P);drawWho(attract.who,-1,()=>P);return}
  tick(S?S.W:MAIN,dt,S?S.who:[]);
  if(S?.follow){const a=S.who[0],b=S.who[1],tx=(a.vx+b.vx)/2,ty=(a.vy+b.vy)/2,s=Math.min(cw/8.5,(ch-150)/8.5,86),k=1-Math.exp(-dt*3.2);cam.x+=(tx-cam.x)*k;cam.y+=(ty-cam.y)*k;cam.s+=(s-cam.s)*k*.6;setPalQuiet(rowPal(cam.y))}
  xf();
  if(oceanOn){if(tide)tide.t+=dt/(calm?.6:3.4);const full=!tide||tide.t>=1;if(!full){drawChart(1,-1);g.save();g.beginPath();const R=ease(clamp(tide.t))*70;for(let a=0;a<=90;a++){const q=a/90*TAU,u=R*(1+.05*Math.sin(q*7+T)+.03*Math.sin(q*13-T*2));g.lineTo(tide.x+Math.cos(q)*u,tide.y+Math.sin(q)*u)}g.clip()}drawOcean();if(!full)g.restore();else tide=null;if(S){ripples(a=>rowPal(a.y));drawStage(a=>rowPal(a.y??a.vy))}return}
  if(others>0&&mode!=='more')drawChart(cam.a&&mode==='play'?Math.sin(Math.PI*clamp(cam.a.t*.96+.02)):mode==='chart'&&cam.a?clamp(cam.a.t*2):1,S?S.reg:-1);
  if(S){stageLayer();ripples(()=>P);drawStage(()=>P)}}
function setPalQuiet(p){PT=p;const r=document.documentElement.style;r.setProperty('--sea',css(p.sea));r.setProperty('--land',css(p.land));r.setProperty('--paper',css(p.paper))}
function ripples(pal){for(let i=rip.length-1;i>=0;i--){const r=rip[i];r.t+=.022;if(r.t>=1){rip.splice(i,1);continue}const p=pal(r),e=1-Math.pow(1-r.t,2);g.strokeStyle=css(r.k?p.sea:p.paper,(1-r.t)*.8);g.lineWidth=.05*(1-r.t)+.01;g.beginPath();g.arc(r.x,r.y,.12+e*.42,0,TAU);g.stroke()}}
{const c=document.createElement('canvas');c.width=c.height=256;const q=c.getContext('2d');for(const k of[grain([255,255,255],900,.5),grain([20,20,30],500,.35)])q.drawImage(k,0,0);$('#grain').style.backgroundImage=`url(${c.toDataURL()})`} // 刷りむら
addEventListener('resize',resize);
document.addEventListener('visibilitychange',()=>{last=performance.now()});
setPal(PAL[0]);resize();ui();if(cleared())$('#start').textContent='つづける';
window.G={newSound:makeSound,get S(){return S},get mode(){return mode},save,cam,LEVELS,MAIN,move,undo,restart,pick,hint,startLevel,startFin,startMore,openChart,begin,rule,check,draw,states,compile,solve,generate,Space,get token(){return token},get quality(){return quality},setQuality,FIN};
requestAnimationFrame(frame);
