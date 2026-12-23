// 規則とソルバ。ゲーム本体・Worker・レベル探索が同じこのファイルを使う。
// 規則: 陸の者(t=0)は陸を歩き、離れたマスは海になる。海の者(t=1)は海を泳ぎ、離れたマスは陸になる。
// 隣り合う二者は互いのマスへ同時に移れる(離れた跡が、ちょうど相手の足場になるので矛盾しない)。
// 盤の文字: ' '=盤外  '.'=海  'o'=陸  '^'=岩(沈まない陸)  '~'=淵(埋まらない海)
const DX=[1,0,-1,0],DY=[0,1,0,-1];

function compile(L){ // L={rows:[..], who:[[t,x,y]..], home:[[t,x,y]..] | chart:[rows]}
  const h=L.rows.length,w=Math.max(...L.rows.map(r=>r.length)),id=new Int8Array(w*h).fill(-1),xy=[],kind=[],bit=[];
  let free=0,land0=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const c=L.rows[y][x]||' ';if(c===' ')continue;
    id[y*w+x]=xy.length;xy.push([x,y]);kind.push(c==='^'?1:c==='~'?2:0);
    if(c==='.'||c==='o'){bit.push(free);if(c==='o')land0|=1<<free;free++}else bit.push(-1)}
  if(free>32||xy.length>63)throw Error('盤が大きすぎる');
  const n=xy.length,nb=[];
  for(let i=0;i<n;i++){const a=[];for(let d=0;d<4;d++){const x=xy[i][0]+DX[d],y=xy[i][1]+DY[d];a.push(x<0||y<0||x>=w||y>=h?-1:id[y*w+x])}nb.push(a)}
  const at=(x,y)=>id[y*w+x],who=L.who.map(([t,x,y])=>[t,at(x,y)]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const home=(L.home||[]).map(([t,x,y])=>[t,at(x,y)]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  let chart=null;
  if(L.chart){chart=0;for(let i=0;i<n;i++)if(bit[i]>=0&&L.chart[xy[i][1]][xy[i][0]]==='o')chart|=1<<bit[i];chart>>>=0}
  return {w,h,n,id,xy,kind,bit,nb,free,types:who.map(a=>a[0]),start:{land:land0>>>0,pos:who.map(a=>a[1])},home,homePos:home.length?packPos(home.map(a=>a[1])):-1,chart};
}
const packPos=p=>{let v=0;for(let i=0;i<p.length;i++)v|=p[i]<<(6*i);return v>>>0};
const isLand=(B,land,c)=>B.kind[c]===1||(B.kind[c]===0&&(land>>>B.bit[c]&1)===1);

// 一手。k番の者を d の向きへ。できなければ null。who の並びは保つ(ソルバ側で正規化する)
function step(B,s,k,d){
  const a=s.pos[k],b=B.nb[a][d];if(b<0)return null;
  const t=B.types[k],o=s.pos.indexOf(b);let land=s.land;
  if(o>=0){ // すれちがい
    if(B.types[o]===t||B.kind[a]||B.kind[b])return null;
    land^=(1<<B.bit[a])|(1<<B.bit[b]);const pos=s.pos.slice();pos[k]=b;pos[o]=a;return{land:land>>>0,pos,swap:o}
  }
  if(isLand(B,land,b)!==(t===0))return null;
  if(B.kind[a]===0)land^=1<<B.bit[a];
  const pos=s.pos.slice();pos[k]=b;return{land:land>>>0,pos,swap:-1}
}
const canon=(B,p)=>{const q=p.slice(),T=B.types;for(let i=1;i<q.length;i++)for(let j=i;j>0&&T[j]===T[j-1]&&q[j]<q[j-1];j--){const t=q[j];q[j]=q[j-1];q[j-1]=t}return q};
const won=(B,s)=>B.chart!==null?s.land===B.chart:packPos(canon(B,s.pos))===B.homePos;

// 幅優先探索。cap 状態まで。all=true なら終わりまで調べ、goal の判定をしない
class Space{
  constructor(bits=20){this.size=1<<bits;this.table=new Int32Array(this.size).fill(-1);this.max=(this.size*.7)|0;
    this.A=new Uint32Array(this.max);this.P=new Uint32Array(this.max);this.par=new Int32Array(this.max);this.act=new Uint16Array(this.max);this.dep=new Uint16Array(this.max);this.where=new Int32Array(this.max);this.n=0}
  clear(){if(this.n>this.size/8)this.table.fill(-1);else for(let i=0;i<this.n;i++)this.table[this.where[i]]=-1;this.n=0}
  slot(a,p){const m=this.size-1;let h=Math.imul(a^Math.imul(p,0x9E3779B1),0x85EBCA6B);h^=h>>>15;h=Math.imul(h,0xC2B2AE35);h^=h>>>13;h&=m;
    for(;;){const v=this.table[h];if(v<0||(this.A[v]===a&&this.P[v]===p))return h;h=(h+1)&m}}
  find(a,p){return this.table[this.slot(a,p)]}
  add(a,p,par,act,dep){const h=this.slot(a,p);if(this.table[h]>=0)return -1;if(this.n>=this.max)return -2;const i=this.n++;
    this.table[h]=i;this.where[i]=h;this.A[i]=a;this.P[i]=p;this.par[i]=par;this.act[i]=act;this.dep[i]=dep;return i}
}
// 状態 (land,P) からの次状態を f(land,P,行動) に渡す。行動 = 出発マス | 行先マス<<6
function expand(B,land,P,f){
  const m=B.types.length,T=B.types,q=[0,0,0,0];
  for(let i=0;i<m;i++)q[i]=P>>>(6*i)&63;
  for(let k=0;k<m;k++){const a=q[k],t=T[k];
    for(let d=0;d<4;d++){const b=B.nb[a][d];if(b<0)continue;let o=-1;for(let i=0;i<m;i++)if(q[i]===b)o=i;
      let L;
      if(o>=0){if(T[o]===t||t===1||B.kind[a]||B.kind[b])continue;L=land^((1<<B.bit[a])|(1<<B.bit[b]))}
      else{if((B.kind[b]===1||(B.kind[b]===0&&(land>>>B.bit[b]&1)===1))!==(t===0))continue;L=B.kind[a]?land:land^(1<<B.bit[a])}
      let NP;
      if(m<=2&&T[0]!==T[1]){NP=o>=0?(q[1-k]<<(6*k))|(q[k]<<(6*(1-k))):(P&~(63<<(6*k)))|(b<<(6*k))}
      else{const r=[];for(let i=0;i<m;i++)r.push(q[i]);r[k]=b;if(o>=0)r[o]=a;NP=packPos(canon(B,r))}
      f(L>>>0,NP>>>0,a|b<<6)}}
}
function solve(B,s,sp){ // 最短解。{ok,moves:[[from,to]],n} / 解なし {ok:false,full:true} / 打ち切り {ok:false,full:false}
  sp.clear();const goalP=B.homePos,ch=B.chart,hit=(a,p)=>ch!==null?a===ch:p===goalP;
  const p0=packPos(canon(B,s.pos));sp.add(s.land,p0,-1,0,0);
  let found=hit(s.land,p0)?0:-1,over=false,i=0;
  for(;i<sp.n&&found<0&&!over;i++){const dp=sp.dep[i]+1;
    expand(B,sp.A[i],sp.P[i],(a,p,act)=>{if(found>=0||over)return;const j=sp.add(a,p,i,act,dp);if(j===-2)over=true;else if(j>=0&&hit(a,p))found=j})}
  if(found<0)return{ok:false,full:!over,n:sp.n};
  const mv=[];for(let j=found;sp.par[j]>=0;j=sp.par[j])mv.push([sp.act[j]&63,sp.act[j]>>>6]);
  return{ok:true,moves:mv.reverse(),n:sp.n}
}
// 全到達状態を調べる
function flood(B,s,sp,cap=1e9){sp.clear();sp.add(s.land,packPos(canon(B,s.pos)),-1,0,0);let over=false;
  for(let i=0;i<sp.n&&!over;i++){const dp=sp.dep[i]+1;if(sp.n>cap){over=true;break}
    expand(B,sp.A[i],sp.P[i],(a,p,act)=>{if(sp.add(a,p,i,act,dp)===-2)over=true})}
  return !over}
// [出発,行先] を適用
function apply(B,s,[a,b]){const k=s.pos.indexOf(a),d=B.nb[a].indexOf(b);return k<0||d<0?null:step(B,s,k,d)}
function rng(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
