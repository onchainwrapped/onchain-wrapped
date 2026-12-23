import {createRequire} from 'node:module';import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--enable-unsafe-swiftshader']});
const dir='artifacts/sculpt';
try{
for(const width of [1320,390]){
const p=await b.newPage({viewport:{width,height:850},hasTouch:width===390,isMobile:width===390,reducedMotion:'reduce'});let errs=[];
p.on('request',r=>{if(r.url().startsWith('http'))errs.push('network')});p.on('pageerror',e=>errs.push(e.message.slice(0,90)));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,150))});
await p.goto(pathToFileURL(path.resolve(dir+'/Onchain-Wrapped-3D.html')).href);
await p.evaluate(()=>window.ready);await p.screenshot({fullPage:true,path:dir+'/studio-'+width+'.png'});
assert.equal(await p.locator('select').count(),9);assert.equal(await p.locator('select option').count(),164);assert(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
for(let id of ['side','front','turn','knight','pilot','royal','mage','victory','idle','shuffle']){
 if(width===390)await p.tap('#'+id);else await p.click('#'+id);
 if(['knight','pilot','royal','mage','shuffle'].includes(id))await p.waitForFunction(()=>Object.keys(LISTS).every(k=>stage.model.s[k]===document.getElementById('look-'+k).value),null,{timeout:6000});
 if(id==='side')assert.equal(await p.evaluate(()=>stage.turn),Math.PI/2);
 if(['victory','idle'].includes(id))assert.equal(await p.evaluate(()=>stage.playing),Number(id==='victory'));
}
await p.click('#front');await p.focus('#stage canvas');await p.keyboard.press('ArrowRight');assert.equal(await p.evaluate(()=>stage.turn),.22);
await p.selectOption('#look-expressions','crybaby');await p.waitForFunction(()=>stage.model.s.expressions==='crybaby');
console.log(width,'passed',errs);assert.deepEqual(errs,[]);await p.close();
}
}finally{await b.close()}