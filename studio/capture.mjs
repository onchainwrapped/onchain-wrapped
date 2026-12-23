import {createRequire} from 'node:module';import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--enable-unsafe-swiftshader']});
const dir='artifacts/sculpt';
try{
const page=await b.newPage({viewport:{width:720,height:720}});page.on('pageerror',e=>console.log('Error',e.message.slice(0,170)));page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,330))});
await page.goto(pathToFileURL(path.resolve(dir+'/Onchain-Wrapped-3D.html')).href+'#capture');
await page.evaluate(()=>window.ready);const frame=page.locator('#frame');
for(const a of [-.42,0,1.57,3.66]){console.log(a,await page.evaluate(a=>{const s=window.stage;s.turn=a;s.render();const {calls,triangles}=s.r.info.render;return [calls,triangles]},a));await frame.screenshot({path:dir+'/model'+a+'.png'})}
}finally{await b.close()}