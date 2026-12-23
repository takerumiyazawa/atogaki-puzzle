// 裏方(Worker)。ヒントの探索と、果てしない面の生成。engine.js と連結して動く
const SP=new Space(19);
function hintFor(L,hist){ // hist: 古い順の [{land,pos}]。最後がいまの状態
  const B=compile(L),now=hist[hist.length-1],r=solve(B,now,SP);if(r.ok)return{ok:true,moves:r.moves,n:r.n};
  let lo=0,hi=hist.length-1;while(hi-lo>1){const m=lo+hi>>1;solve(B,hist[m],SP).ok?lo=m:hi=m} // 「まだ解ける」は一度失うと戻らないので二分探索できる
  return{ok:false,back:hist.length-1-lo}
}
const KINDS={pass:{who:[0,1],fix:0,max:12},rock:{who:[0,1],fix:.22,max:14},three:{who:[0,0,1],fix:.1,max:12},three2:{who:[0,1,1],fix:.1,max:12},draw:{who:[0,1],fix:.06,max:13,draw:1}};
function generate(n,seed,ms=1800){
  const R=rng(seed),ri=(a,b)=>a+(R()*(b-a+1)|0),kind=['pass','draw','rock',n%8<4?'three':'three2'][n%4],K=KINDS[kind],want=Math.min(24,8+n*.4)+(n%3-1)*3,t0=Date.now();
  let best=null,tried=0,states=0;
  while((Date.now()-t0<ms||!best)&&tried<4000){tried++;
    const w=ri(3,5),h=ri(3,5),v=R()*.35,l=.2+R()*.6,sym=ri(0,3),g=Array(w*h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,m=sym===1?y*w+w-1-x:sym===2?(h-1-y)*w+w-1-x:sym===3?(h-1-y)*w+x:i;g[i]=m<i&&R()<.8?g[m]:R()<v?' ':R()<K.fix?(R()<.5?'^':'~'):R()<l?'o':'.'}
    const cells=[];g.forEach((c,i)=>c!==' '&&cells.push(i));if(cells.length<7||cells.length>K.max)continue;
    const seen=new Set([cells[0]]),q=[cells[0]];while(q.length){const i=q.pop(),x=i%w;for(const j of[x?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<w*h&&g[j]!==' '&&!seen.has(j)){seen.add(j);q.push(j)}}if(seen.size!==cells.length)continue;
    const who=[],used=new Set();for(const t of K.who){for(let k=0;k<30;k++){const i=cells[R()*cells.length|0];if(used.has(i)||g[i]===(t?'^':'~'))continue;used.add(i);if(g[i]==='o'||g[i]==='.')g[i]=t?'.':'o';who.push([t,i%w,i/w|0]);break}}if(who.length<K.who.length)continue;
    const rows=[];for(let y=0;y<h;y++)rows.push(g.slice(y*w,y*w+w).join(''));const L={rows,who},B=compile(L);
    if(!flood(B,B.start,SP,60000)||SP.n<30)continue;states+=SP.n;
    const first=new Map();for(let i=0;i<SP.n;i++){const k=K.draw?SP.A[i]:SP.P[i],f=first.get(k);f?f[1]++:first.set(k,[SP.dep[i],1])}
    let top=null;for(const[k,[d,c]]of first){if(d<5)continue;let s=-Math.abs(d-want)-Math.log2(c)*.25-cells.length*.15;
      if(K.draw){let e=0;const at=(x,y)=>{const i=B.id[y*w+x];return i<0?-1:isLand(B,k,i)?1:0};for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(at(x,y)!==at(w-1-x,y))e++;s-=e*1.2}
      if(!top||s>top.s)top={s,k,d}}
    if(!top||(best&&top.s<=best.s))continue;
    const M={...L};if(K.draw)M.chart=rows.map((r,y)=>[...r].map((c,x)=>{const i=B.id[y*w+x];return i<0?' ':isLand(B,top.k,i)?'o':'.'}).join(''));else M.home=K.who.map((t,k)=>[t,...B.xy[top.k>>>(6*k)&63]]);
    best={s:top.s,L:M};
  }
  // 出題前に、別途もう一度解き、その手順を一手ずつ規則にかけて確かめる
  const B=compile(best.L),r=solve(B,B.start,SP);let s=B.start;for(const m of r.moves)s=s&&apply(B,s,m);
  if(!r.ok||!s||!won(B,s))return generate(n,seed+1,ms);
  return{...best.L,par:r.moves.length,kind,tried,states}
}
if(typeof document==='undefined'&&typeof self!=='undefined'&&typeof postMessage==='function')self.onmessage=e=>{const m=e.data;postMessage({id:m.id,r:m.cmd==='hint'?hintFor(m.L,m.hist):generate(m.n,m.seed)})};
