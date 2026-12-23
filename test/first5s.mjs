// The first five seconds after opening, as a strip of pictures: docs/shots/first5s_390.png and _1280.png.   node test/first5s.mjs
import {createRequire} from 'node:module';import fs from 'node:fs';
const P=new URL('../',import.meta.url).pathname;const {webkit}=createRequire(P+'package.json')('playwright-core');const sharp=createRequire(P+'package.json')('sharp');const {serve}=await import(P+'test/serve.mjs');const srv=await serve(P+'dist/');
const b=await webkit.launch();
for(const [w,h] of [[390,844],[1280,800]]){const p=await b.newPage({viewport:{width:w,height:h}});await p.goto(`http://127.0.0.1:${srv.address().port}/`,{waitUntil:'commit'});const t0=Date.now(),L=[],k=w<800?250/w:480/w;
 while(Date.now()-t0<5000){const t=Date.now()-t0;L.push([t,await p.screenshot()]);await p.waitForTimeout(120)}
 const pick=[0,600,1100,1600,2200,3000,4800].map(x=>L.reduce((a,c)=>Math.abs(c[0]-x)<Math.abs(a[0]-x)?c:a));const cw=Math.round(w*k),ch=Math.round(h*k),n=w<800?7:3,out=[];
 for(const [i,[t,q]] of pick.entries()){out.push({input:await sharp(q).resize(cw,ch).toBuffer(),left:(i%n)*(cw+10),top:Math.floor(i/n)*(ch+26)+20},{input:Buffer.from(`<svg width="200" height="20"><text x="4" y="15" font-size="14">${t} ms</text></svg>`),left:(i%n)*(cw+10),top:Math.floor(i/n)*(ch+26)})}
 await sharp({create:{width:n*(cw+10),height:Math.ceil(7/n)*(ch+26),channels:3,background:'#fff'}}).composite(out).png().toFile(`${P}docs/shots/first5s_${w}.png`);await p.close()}
await b.close();srv.close();
