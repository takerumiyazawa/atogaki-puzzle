// 音。すべてその場で合成する。象は木の音、鯨は水の音。解けたら、いまの手順そのものが旋律として返る
const makeSound=()=>{let C=null,out,on=true,wave;
  const SC=[[0,2,4,7,9],[0,3,5,7,10],[0,2,5,7,9],[0,2,3,7,8],[0,4,5,7,11],[0,2,4,6,9],[0,2,4,7,11]];let sc=0,deg=0;
  const hz=(d,o=0)=>{const s=SC[sc%SC.length];return 196*Math.pow(2,(s[((d%5)+5)%5]+12*Math.floor(d/5)+12*o)/12)};
  function start(){if(C){if(C.state==='suspended')C.resume();return}const A=window.AudioContext||window.webkitAudioContext;if(!A)return;try{C=new A()}catch{return}
    out=C.createGain();out.gain.value=on?.8:0;const k=C.createDynamicsCompressor();out.connect(k);k.connect(C.destination);
    const n=C.sampleRate*5,b=C.createBuffer(1,n,C.sampleRate),d=b.getChannelData(0);let l=0;for(let i=0;i<n;i++){l+=((Math.random()*2-1)-l)*.045;d[i]=l*2.4}for(let i=0;i<9000;i++){const t=i/9000;d[i]=d[i]*t+d[n-9000+i]*(1-t)}
    const s=C.createBufferSource();s.buffer=b;s.loop=true;s.loopEnd=(n-9000)/C.sampleRate;wave=b;const f=C.createBiquadFilter();f.type='lowpass';f.frequency.value=520;const g=C.createGain();g.gain.value=.085;const lfo=C.createOscillator(),lg=C.createGain();lfo.frequency.value=.11;lg.gain.value=.05;lfo.connect(lg);lg.connect(g.gain);lfo.start();s.connect(f);f.connect(g);g.connect(out);s.start()}
  function tone(f,t,len,type,vol,f2,atk=.004){const o=C.createOscillator(),g=C.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+len*.5);g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(vol,t+atk);g.gain.exponentialRampToValueAtTime(.0001,t+len);o.connect(g);g.connect(out);o.start(t);o.stop(t+len+.02)}
  function hush(t,len,f,vol,f2){const s=C.createBufferSource(),q=C.createBiquadFilter(),g=C.createGain();s.buffer=wave;q.type='bandpass';q.Q.value=.8;q.frequency.setValueAtTime(f,t);q.frequency.exponentialRampToValueAtTime(f2,t+len);g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(vol,t+len*.25);g.gain.exponentialRampToValueAtTime(.0001,t+len);s.connect(q);q.connect(g);g.connect(out);s.start(t,Math.random()*3,len+.1)}
  const wood=(d,t,v=.26)=>{const f=hz(d);tone(f,t,.38,'sine',v);tone(f*3.93,t,.09,'sine',v*.35);tone(f*.5,t,.2,'triangle',v*.4)};
  const water=(d,t,v=.2)=>{const f=hz(d,1);tone(f*.72,t,.42,'sine',v,f,.02);tone(f*2.01,t+.03,.25,'sine',v*.16,f*2.2,.02)};
  const go=f=>(...a)=>{if(C&&on)f(C.currentTime+.005,...a)};
  return{start,get on(){return on},set on(v){on=v;if(out)out.gain.linearRampToValueAtTime(v?.8:0,C.currentTime+.12)},
    chapter(c){sc=c;deg=0},reset(){deg=0},
    step:go((t,ty,d)=>{deg=(deg+(d===0||d===3?1:-1)+10)%10;ty?water(deg,t):wood(deg,t);ty?hush(t+.03,.22,900,.5,1900):hush(t+.05,.32,700,.55,240)}),
    pass:go(t=>{wood(2,t,.22);water(4,t+.05,.2);wood(6,t+.11,.18);water(9,t+.17,.16)}),
    undo:go(t=>{tone(hz(deg,1),t,.12,'triangle',.09,hz(deg-3,1))}),bump:go(t=>{tone(92,t,.13,'sine',.3,60);hush(t,.08,300,.4,160)}),
    pick:go((t,ty)=>ty?water(5,t,.09):wood(5,t,.12)),tap:go(t=>tone(hz(5,1),t,.09,'triangle',.08)),
    hint:go(t=>{tone(hz(5,1),t,.5,'sine',.08);tone(hz(7,1),t+.09,.6,'sine',.07)}),
    win:go((t,mv)=>{const n=Math.min(mv.length,20),m=mv.slice(-n),dt=Math.min(.085,1.1/n);let d=0;m.forEach(([ty,q],i)=>{d=(d+(q===0||q===3?1:-1)+10)%10;ty?water(d,t+i*dt,.13):wood(d,t+i*dt,.16)});const e=t+n*dt+.06;[0,2,4,7].forEach((q,i)=>tone(hz(q+5),e+i*.05,1.7,'sine',.11,0,.02));hush(e,1.4,500,.6,1500)}),
    flood:go(t=>{hush(t,4,180,2.2,900);[0,2,4,5,7,9].forEach((q,i)=>tone(hz(q),t+.4+i*.42,3.4,'sine',.1,0,.3))}),
    join:go(t=>{[0,4,7,9,12].forEach((q,i)=>{tone(hz(q),t+i*.09,1.6,'sine',.11,0,.01)})})}
};
const Sound=makeSound();
