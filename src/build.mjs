// src/ の素のコードを一枚の index.html にまとめる。使う文字だけのフォント(SIL OFL)を埋め込む
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
const R=f=>readFileSync(new URL(f,import.meta.url),'utf8'),W=(f,t)=>writeFileSync(new URL(f,import.meta.url),t);
const parts=['engine','gen','art','sound','levels','game'].map(f=>[f,R(f+'.js')]),P=Object.fromEntries(parts),page=R('page.html'),css=R('style.css');
const chars=[...new Set(page.replace(/<[^>]+>/g,'')+P.levels+P.game.replace(/\/\/.*$/gm,'')+'0123456789')].filter(c=>c>' ').sort().join('');
async function font(fam,wt,name){const key=fam+wt+chars,cache=new URL('../lab/font-'+name+'.json',import.meta.url);if(existsSync(cache)){const c=JSON.parse(readFileSync(cache));if(c.key===key)return c.css}
  const t=await(await fetch(`https://fonts.googleapis.com/css2?family=${fam.replace(/ /g,'+')}:wght@${wt}&text=${encodeURIComponent(chars)}`,{headers:{'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'}})).text();
  const u=[...t.matchAll(/url\((.*?)\)/g)].map(m=>m[1]);if(u.length!==1)throw Error('font css: '+t.slice(0,300));const b=Buffer.from(await(await fetch(u[0])).arrayBuffer());if(b.subarray(0,4).toString()!=='wOF2')throw Error('woff2 でない');
  const out=`/* ${fam}, SIL Open Font License 1.1 */@font-face{font-family:${name};font-weight:${name==='Head'?400:'400 900'};src:url(data:font/woff2;base64,${b.toString('base64')}) format("woff2")}`;writeFileSync(cache,JSON.stringify({key,css:out}));console.log(name,b.length);return out}
const fonts=await font(process.env.HEAD||'Dela Gothic One',400,'Head')+'\n'+await font('Zen Kaku Gothic New',700,'Body');
const js=`const WORKER_SRC=${JSON.stringify(P.engine+'\n'+P.gen).replace(/<\//g,'<\\/')};\n`+parts.map(p=>p[1]).join('\n');
const out=page.replace('/*CSS*/',()=>fonts+'\n'+css).replace('/*JS*/',()=>`(()=>{'use strict';\n${js}\n})()`);new Function(js);W('../index.html',out);console.log('index.html',out.length);
