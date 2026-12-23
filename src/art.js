// 絵。海図の二色刷り。海岸線は毎フレーム、各マスの「陸の度合い」から距離場を作り、等値線を追って描く。
const TAU=Math.PI*2,clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,mix=(a,b,t)=>a+(b-a)*t,ease=t=>t*t*(3-2*t);
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),css=(c,a=1)=>`rgba(${c[0]|0},${c[1]|0},${c[2]|0},${a})`;
const mixc=(a,b,t)=>[0,1,2].map(i=>mix(a[i],b[i],t));
const hash=(x,y,k=0)=>{let h=Math.imul(x+374,668265263)^Math.imul(y+91,374761393)^Math.imul(k+7,1274126177);h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296};

// 等値線。D<iso の側を囲む閉路を path に足す。点は (x0+i/r, y0+j/r)
let nextE=new Int32Array(0),ptX=new Float32Array(0),ptY=new Float32Array(0);
function contour(path,D,nx,ny,iso,x0,y0,r){
  const N=nx*ny;if(nextE.length<N*2){nextE=new Int32Array(N*2);ptX=new Float32Array(N*2);ptY=new Float32Array(N*2)}
  nextE.fill(-1,0,N*2);const used=[];
  const H=(x,y)=>{const i=y*nx+x,a=D[i],b=D[i+1];ptX[i]=x0+(x+(iso-a)/(b-a))/r;ptY[i]=y0+y/r;return i};
  const V=(x,y)=>{const i=y*nx+x,a=D[i],b=D[i+nx];ptX[N+i]=x0+x/r;ptY[N+i]=y0+(y+(iso-a)/(b-a))/r;return N+i};
  const seg=(a,b)=>{nextE[a]=b;used.push(a)};
  for(let y=0;y<ny-1;y++)for(let x=0,i=y*nx;x<nx-1;x++,i++){
    const c=(D[i]<iso?1:0)|(D[i+1]<iso?2:0)|(D[i+nx+1]<iso?4:0)|(D[i+nx]<iso?8:0);if(c===0||c===15)continue;
    switch(c){ // 内側を右手に見て進む
      case 1:seg(H(x,y),V(x,y));break;case 2:seg(V(x+1,y),H(x,y));break;case 3:seg(V(x+1,y),V(x,y));break;
      case 4:seg(H(x,y+1),V(x+1,y));break;case 5:seg(H(x,y),V(x,y));seg(H(x,y+1),V(x+1,y));break;
      case 6:seg(H(x,y+1),H(x,y));break;case 7:seg(H(x,y+1),V(x,y));break;case 8:seg(V(x,y),H(x,y+1));break;
      case 9:seg(H(x,y),H(x,y+1));break;case 10:seg(V(x+1,y),H(x,y));seg(V(x,y),H(x,y+1));break;
      case 11:seg(V(x+1,y),H(x,y+1));break;case 12:seg(V(x,y),V(x+1,y));break;case 13:seg(H(x,y),V(x+1,y));break;case 14:seg(V(x,y),H(x,y))}
  }
  for(const s of used){if(nextE[s]<0)continue;const p=[];let e=s;while(e>=0&&nextE[e]>=0){p.push(e);const n=nextE[e];nextE[e]=-1;e=n}
    const m=p.length;if(m<3)continue;let ax=ptX[p[m-1]],ay=ptY[p[m-1]];path.moveTo((ax+ptX[p[0]])/2,(ay+ptY[p[0]])/2);
    for(let i=0;i<m;i++){const a=p[i],b=p[(i+1)%m];path.quadraticCurveTo(ptX[a],ptY[a],(ptX[a]+ptX[b])/2,(ptY[a]+ptY[b])/2)}path.closePath()}
}
// 距離場。cell(x,y) が 0..1 の陸の度合い、open(x,y) が盤内か。盤の縁に接する陸は縁の外まで伸ばして隙間を残さない
// 陸からの距離と海からの距離を同じやり方で作って引き合わせる(陸と海は対等)
let DF=new Float32Array(0),DS=new Float32Array(0);
function splat(D,nx,ny,x0,y0,r,cx,cy,v,open,grow,rad,reach){
  const l=open(cx-1,cy)?0:grow,R=open(cx+1,cy)?0:grow,u=open(cx,cy-1)?0:grow,d=open(cx,cy+1)?0:grow;
  const hx=.5+(l+R)/2-rad,hy=.5+(u+d)/2-rad,mx=cx+.5+(R-l)/2,my=cy+.5+(d-u)/2,off=(1-v)*.72-rad;
  const i0=Math.max(0,((cx-reach-x0)*r)|0),i1=Math.min(nx-1,((cx+1+reach-x0)*r)|0),j0=Math.max(0,((cy-reach-y0)*r)|0),j1=Math.min(ny-1,((cy+1+reach-y0)*r)|0);
  for(let j=j0;j<=j1;j++){const qy=Math.abs(y0+j/r-my)-hy,b=qy>0?qy:0;for(let i=i0,k=j*nx+i0;i<=i1;i++,k++){const qx=Math.abs(x0+i/r-mx)-hx,a=qx>0?qx:0;
    const e=(a&&b?Math.sqrt(a*a+b*b):a+b)+(qx>qy?(qx<0?qx:0):(qy<0?qy:0))+off,o=D[k],h=.16-(o>e?o-e:e-o);D[k]=(o<e?o:e)-(h>0?h*h*1.56:0)}}
}
function field(x0,y0,x1,y1,r,value,open,grow=.4,rad=.3,wob=.035){
  const nx=(x1-x0)*r+1,ny=(y1-y0)*r+1,N=nx*ny;if(DF.length<N){DF=new Float32Array(N);DS=new Float32Array(N)}DF.fill(2.4,0,N);DS.fill(.7,0,N);
  for(let cy=y0;cy<y1;cy++)for(let cx=x0;cx<x1;cx++){if(!open(cx,cy))continue;const v=value(cx,cy);
    if(v>.01)splat(DF,nx,ny,x0,y0,r,cx,cy,v,open,grow,rad,2);if(v<.99)splat(DS,nx,ny,x0,y0,r,cx,cy,1-v,open,grow,rad,.6)}
  for(let j=0,k=0;j<ny;j++)for(let i=0;i<nx;i++,k++){const s=DS[k];let d=DF[k]-(s>0?s:0)+.012;if(wob){const x=x0+i/r,y=y0+j/r;d+=wob*(Math.sin(x*5.1+Math.sin(y*3.3))+Math.sin(y*4.7+Math.sin(x*2.9)))*.6}DF[k]=d}
  for(let i=0;i<nx;i++)DF[i]=DF[N-1-i]=9;for(let j=0;j<ny;j++)DF[j*nx]=DF[j*nx+nx-1]=9;
  return{D:DF,nx,ny,x0,y0,r}
}
const iso=(F,t)=>{const p=new Path2D();contour(p,F.D,F.nx,F.ny,t,F.x0,F.y0,F.r);return p};

// 刷りむら(紙の目)の敷き模様
function grain(col,n,a){const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');for(let i=0;i<n;i++){g.fillStyle=css(col,a*(.3+.7*hash(i,1)));const s=.5+hash(i,2)*1.4;g.fillRect(hash(i,3)*256,hash(i,4)*256,s*(1+2*hash(i,5)),s)}return c}

// 盤を描く。g は 1 マス = 1 の座標。W=世界, view={x0,y0,x1,y1,r,reg(-1で全部)}, P=色 {land,sea,paper}
function drawBoard(g,W,view,P,T,opt={}){
  const {x0,y0,x1,y1,r,reg}=view,ocean=reg<0,P0=P;
  const open=(x,y)=>ocean||(x>=0&&y>=0&&x<W.w&&y<W.h&&W.reg[y*W.w+x]===reg);
  const inW=(x,y)=>x>=0&&y>=0&&x<W.w&&y<W.h,val=(x,y)=>inW(x,y)&&open(x,y)?W.vis[y*W.w+x]:0;
  const dark=P.dark||mixc(P.sea,[0,0,0],.35),seaF=opt.seaFill||css(P.sea),landF=opt.landFill||css(P.land);
  if(!ocean){let o=W.outline.get(reg);if(!o){o=iso(field(x0,y0,x1,y1,r,(x,y)=>open(x,y)?1:0,()=>true,0,.3,.02),.05);W.outline.set(reg,o)}
    g.save();g.fillStyle=seaF;g.fill(o);g.globalCompositeOperation='source-atop'} // 盤の形からはみ出さないように重ねる(切り抜きより速い)。g は空の層であること
  else{g.save();g.fillStyle=seaF;g.fillRect(x0,y0,x1-x0,y1-y0)}
  const F=field(x0,y0,x1,y1,r,val,open);
  // 海: 古い海図の水線。岸から離れるほど細く淡く、ゆっくり寄せる
  const br=opt.still?0:Math.sin(T*.9)*.018,LV=[.13,.27,.44,.64,.88,1.16,1.5,1.9];
  g.lineJoin='round';g.strokeStyle=opt.lineFill||css(P.land);for(let i=0;i<LV.length;i+=2){const p=new Path2D();for(const j of[i,i+1])if(j<(opt.lines||8))contour(p,F.D,F.nx,F.ny,LV[j]+br*(1+j*.8),F.x0,F.y0,F.r);g.globalAlpha=.46*Math.pow(.62,i/2);g.lineWidth=.026-.0015*i;g.stroke(p)}g.globalAlpha=1;
  // 淵
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(inW(x,y)&&open(x,y)&&W.kind[y*W.w+x]===2){const P=opt.pal?opt.pal(y):P0,dark=mixc(P.sea,[0,0,0],.35);g.save();g.translate(x+.5,y+.5);g.fillStyle=css(dark);g.beginPath();for(let a=0;a<=48;a++){const q=a/48*TAU,R=.43+.025*Math.sin(q*3+T*.4);g.lineTo(Math.cos(q)*R,Math.sin(q)*R)}g.fill();
    g.strokeStyle=css(P.land,.85);g.lineWidth=.035;g.lineCap='round';for(let k=0;k<3;k++){g.beginPath();for(let a=0;a<=26;a++){const u=a/26,q=k*TAU/3+u*3.6-T*.35,R=.07+u*.29;g.lineTo(Math.cos(q)*R,Math.sin(q)*R)}g.stroke()}g.restore()}
  // 陸: 崖の影、面、岸の彫り跡
  const L=iso(F,0);g.save();g.translate(0,.085);g.fillStyle=css(dark);g.fill(L);g.restore();g.fillStyle=landF;g.fill(L);
  g.strokeStyle=css(P.paper);g.lineWidth=.05;g.stroke(L);
  g.strokeStyle=opt.seaFill||css(P.sea);g.lineWidth=.02;g.globalAlpha=.5;g.stroke(iso(F,-.2));
  g.lineCap='round';g.globalAlpha=.62;g.lineWidth=.028;const tuft=new Path2D(); // 草の彫り
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const v=val(x,y);if(v<.35||W.kind[y*W.w+x]===1)continue;const q=clamp((v-.35)/.5);
    for(let i=0;i<4;i++){const tx=x+.18+.64*hash(x,y,i),ty=y+.24+.58*hash(x,y,i+9),s=(.05+.04*hash(x,y,i+20))*q;tuft.moveTo(tx-s*.8,ty-s);tuft.lineTo(tx-s*.2,ty);tuft.moveTo(tx,ty-s*1.5);tuft.lineTo(tx,ty);tuft.moveTo(tx+s*.8,ty-s);tuft.lineTo(tx+s*.2,ty)}}
  g.stroke(tuft);g.globalAlpha=1;
  // 岩
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(inW(x,y)&&open(x,y)&&W.kind[y*W.w+x]===1){const P=opt.pal?opt.pal(y):P0;g.save();g.translate(x+.5,y+.52);const s=mixc(P.sea,P.land,.12);
    for(const[mx,my,z]of[[.17,.04,.62],[-.1,.12,.9]]){g.save();g.translate(mx,my);g.scale(z,z);g.beginPath();g.moveTo(-.38,.24);g.lineTo(-.14,-.26);g.lineTo(-.04,-.19);g.lineTo(.06,-.36);g.lineTo(.4,.24);g.closePath();g.fillStyle=css(P.paper);g.fill();g.beginPath();g.moveTo(.06,-.36);g.lineTo(.4,.24);g.lineTo(.02,.24);g.lineTo(.1,.02);g.lineTo(0,-.1);g.closePath();g.fillStyle=css(s);g.fill();g.beginPath();g.moveTo(-.38,.24);g.lineTo(-.14,-.26);g.lineTo(-.04,-.19);g.lineTo(.06,-.36);g.lineTo(.4,.24);g.closePath();g.strokeStyle=css(s);g.lineWidth=.045;g.lineJoin='round';g.stroke();g.restore()}g.restore()}
  // マスの角の見当印
  if(!opt.noDots){g.strokeStyle=css(P.paper,.55);g.lineWidth=.022;g.beginPath();for(let y=y0+1;y<y1;y++)for(let x=x0+1;x<x1;x++)if(open(x,y)&&open(x-1,y)&&open(x,y-1)&&open(x-1,y-1)){g.moveTo(x-.05,y);g.lineTo(x+.05,y);g.moveTo(x,y-.05);g.lineTo(x,y+.05)}g.stroke()}
  if(!ocean){g.globalCompositeOperation='destination-over';g.translate(.05,.1);g.fillStyle=css(mixc(P.paper,P.sea,.32));g.fill(W.outline.get(reg))}
  g.restore();
}

// 生きもの。原点中心・1マス=1。a={t,face,walk(0..1),hop,awake,joy}
function beast(g,a,fill,line,edge,T,ghost){
  g.save();g.scale(a.face<0?-.0104:.0104,.0104);g.lineCap='round';g.lineJoin='round';
  const w=Math.sin((a.walk||0)*TAU),br=ghost?0:Math.sin(T*2+a.t)*1.1*(a.awake?1:.5),joy=a.joy||0;
  if(a.t===0){ // 象
    const leg=(x,s,l=33)=>{g.moveTo(x,6);g.lineTo(x+s*7,l-Math.max(0,s)*5)};
    const body=()=>{g.beginPath();g.moveTo(-37,14);g.bezierCurveTo(-43,-14,-28,-31+br,-7,-29+br);g.bezierCurveTo(2,-29+br,6,-32,14,-33+br);g.bezierCurveTo(31,-35+br,37,-22,35,-9);g.bezierCurveTo(34,4,24,8,17,8);g.bezierCurveTo(12,18,-6,19,-14,18);g.bezierCurveTo(-24,20,-34,20,-37,14);g.closePath()};
    const trunk=()=>{g.beginPath();const u=joy;g.moveTo(31,-14);g.bezierCurveTo(mix(42,46,u),mix(-2,-14,u),mix(40,50,u),mix(14,-22,u),mix(41,46,u),mix(25,-38,u));g.quadraticCurveTo(mix(43,42,u),mix(30,-43,u),mix(48,38,u),mix(28,-39,u))};
    const legs=()=>{g.beginPath();leg(-29,w);leg(-15,-w);leg(3,w);leg(15,-w)};
    const tail=()=>{g.beginPath();g.moveTo(-37,2);g.quadraticCurveTo(-45,6,-44,17)};
    const all=(add,col)=>{g.strokeStyle=g.fillStyle=col;g.lineWidth=11+add;legs();g.stroke();g.lineWidth=9.5+add;trunk();g.stroke();g.lineWidth=3.5+add;tail();g.stroke();body();g.lineWidth=add+1;g.stroke();g.fill()};
    if(ghost){ghostly(g,all,edge,fill);g.restore();return}
    all(edge?11:0,css(line));all(0,css(fill));
    g.strokeStyle=css(line);g.lineWidth=2.6;g.beginPath();g.moveTo(7,-26+br);g.bezierCurveTo(-9,-27+br,-8,-3+br,3,1+br);g.bezierCurveTo(11,2+br,17,-8,16,-16);g.stroke(); // 耳
    g.beginPath();g.moveTo(29,1);g.quadraticCurveTo(34,10,mix(43,43,joy),7);g.lineWidth=4.2;g.stroke(); // 牙
    eye(g,25,-15+br,a.awake,line);
  }else{ // 鯨
    g.rotate((a.awake?Math.sin(T*1.7)*.03:0)-joy*.16);const tw=Math.sin((a.walk||0)*TAU)*9+(ghost?0:Math.sin(T*2.1)*2.2);
    const body=()=>{g.beginPath();g.moveTo(41,1);g.bezierCurveTo(42,-20,22,-29,0,-26);g.bezierCurveTo(-18,-23,-25,-12,-33,-11+tw*.5);g.bezierCurveTo(-37,-14+tw,-40,-26+tw,-49,-27+tw);g.bezierCurveTo(-49,-19+tw,-46,-12+tw,-41,-7+tw);g.bezierCurveTo(-46,-4+tw,-50,2+tw,-48,9+tw);g.bezierCurveTo(-39,8+tw,-35,3+tw,-31,1+tw*.5);g.bezierCurveTo(-24,16,-6,25,13,24);g.bezierCurveTo(32,23,41,14,41,1);g.closePath()};
    const fin=()=>{g.beginPath();g.moveTo(6,12);g.bezierCurveTo(3,24,-6,30+w*4,-14,31+w*5);g.bezierCurveTo(-13,22,-8,15,-4,10);g.closePath()};
    const all=(add,col)=>{g.strokeStyle=g.fillStyle=col;g.lineWidth=add+1;body();g.stroke();g.fill();fin();g.stroke();g.fill()};
    if(ghost){ghostly(g,all,edge,fill);g.restore();return}
    all(edge?11:0,css(line));all(0,css(fill));
    const ink=edge||[20,30,40];g.strokeStyle=css(ink);g.lineWidth=2.4;g.beginPath();g.moveTo(40,5);g.bezierCurveTo(28,11,18,9,12,4);g.stroke();
    g.lineWidth=1.7;for(let i=0;i<4;i++){g.beginPath();g.moveTo(33-i*6.5,13+i*.9);g.quadraticCurveTo(27-i*7,18+i,20-i*7,17.5+i*1.1);g.stroke()}
    g.beginPath();g.moveTo(6,13);g.bezierCurveTo(3,23,-5,29+w*4,-13,30+w*5);g.lineWidth=2;g.stroke();
    eye(g,17,-5,a.awake,ink);
    if(joy>.02){g.strokeStyle=css(line,joy);g.lineWidth=4;for(const s of[-1,1]){g.beginPath();g.moveTo(9,-30);g.quadraticCurveTo(9+s*2,-46,9+s*14*joy,-44);g.stroke()}}
  }
  g.restore();
}
function eye(g,x,y,awake,c){g.strokeStyle=g.fillStyle=css(c);g.beginPath();if(awake){g.arc(x,y,2.9,0,TAU);g.fill()}else{g.lineWidth=2.2;g.arc(x,y-1.5,3.4,.35,Math.PI-.35);g.stroke()}}
// 行き先。姿の輪郭だけが白く待っている
function ghostly(g,all,edge,fill){all(10,css(edge));all(1,css(fill))}
