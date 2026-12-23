import {createRequire} from 'node:module';import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--enable-unsafe-swiftshader']});
const dir='artifacts/sculpt';
try{
const page=await b.newPage({viewport:{width:400,height:400}});const errs=[];page.on('pageerror',e=>errs.push(e.message.slice(0,140)));page.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,120))});page.on('request',r=>{if(r.url().startsWith('http'))errs.push('network')});
await page.goto(pathToFileURL(path.resolve(dir+'/Onchain-Wrapped-3D.html')).href+'#capture');await page.evaluate(()=>window.ready);
for(const i of [0,1,2,3]){
const res=await page.evaluate(async start=>{
 const s=window.stage,c=document.createElement('canvas');c.width=1100;c.height=220*2;const ctx=c.getContext('2d');
 const stats=[];
 for(let n=0;n<10;n++){
  const idx=start*10+n;
  const look=Object.fromEntries(Object.entries(LISTS).map(([k,ids])=>[k,ids[idx%ids.length]]));
  await s.applyEquipped(look);
  const t=s.model.root;
  t.traverse(o=>{if(o.isMesh)for(const [k,v] of Object.entries(o.geometry.attributes)){if(!v.array.every(Number.isFinite))throw Error('Bad mesh '+o.name+k)}});
  await Promise.all(['bg','aura'].map(k=>document.getElementById(k).decode()));
  s.turn=(start>=2?1.7:-.16);s.time=.3;s.render();
  const args=[(n%5)*220,Math.floor(n/5)*220,220,220];
  for(let el of [document.getElementById('bg'),document.getElementById('aura'),s.canvas])ctx.drawImage(el,...args);
  stats.push({look,calls:s.r.info.render.calls,tris:s.r.info.render.triangles});
 }return {stats,img:c.toDataURL().split(',')[1]}
},i);
fs.writeFileSync(dir+'/sample'+i+'.png',Buffer.from(res.img,'base64'));fs.writeFileSync(dir+'/samples'+i+'.json',JSON.stringify(res.stats)); console.log(i,Math.max(...res.stats.map(x=>x.calls)),Math.max(...res.stats.map(x=>x.tris)))
}
assert.deepEqual(errs,[]);console.log('OK')
}finally{await b.close()}