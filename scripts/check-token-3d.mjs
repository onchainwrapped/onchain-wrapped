// Open only the actual animation_url returned by the local ERC-721 contract.
// Fail on any network dependency. Compare against the site's own standalone module.
import {chromium} from 'playwright-core';
import {readFileSync as read, writeFileSync as write,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import assert from 'node:assert/strict';

const dir=process.argv.includes('--creator')?(process.env.OW_TEST_BPS==='500'?'artifacts/ink-royalties/full-500/':'artifacts/ink-royalties/full/'):process.argv.includes('--ink')?'artifacts/ink-ready/full/':'artifacts/token3d/';
const json=p=>JSON.parse(read(dir+p,'utf8'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const sample=json('sample.json');
const report={engine:'Chromium',networkRequests:[],views:[]};
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--enable-gpu','--enable-unsafe-swiftshader']});
const shell='<meta name="viewport" content="width=device-width,initial-scale=1"><style>*{margin:0}iframe{width:100vw;height:100vh;border:0;display:block}</style><iframe sandbox="allow-scripts"></iframe>';
const check=async (meta,size,name,actions,sideBySide)=>{
 const mobile=size<500;
 const ctx=await browser.newContext({viewport:{width:size,height:size},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
 const p=await ctx.newPage();const failures=[];
 p.setDefaultTimeout(15000);
 await ctx.route(/^https?:/,route=>{report.networkRequests.push(route.request().url().slice(0,80));return route.abort()});
 p.on('pageerror',e=>failures.push(e.message.slice(0,110)));
 p.on('console',m=>{if(m.type()==='error')failures.push(m.text().slice(0,100))});
 await p.setContent(shell);
 await p.locator('iframe').evaluate((el,src)=>el.src=src,meta.animation_url);
 const fr=p.frameLocator('iframe');
 await fr.locator('body[data-ready]').waitFor({state:'attached'});
 assert.equal(await fr.locator('body').getAttribute('data-ready'),'true',failures.join('; '));
 const canvas=fr.locator('canvas[data-renderer="wrapped-3d"]');
 await canvas.waitFor();
 assert.equal(await canvas.count(),1);
 const look=await canvas.evaluate(c=>JSON.parse(c.dataset.equipped));
 const expected=['bg','base','colorway','expressions','outfits','headwear','shoes','wearable','aura'];
 assert.deepEqual(look,Object.fromEntries(meta.attributes.map((a,i)=>[expected[i],a.value])));
 assert(await fr.locator('#bg').evaluate(el=>el.complete&&el.naturalWidth>0));
 assert.equal(await fr.locator('#aura').count(),look.aura==='none'?0:1);
 const snap=async file=>p.screenshot({path:file?dir+name+'-'+file+'.png':undefined});
 const front=await snap('front');
 const rec={name,size,look,faceOn:sha(front)};
 if(sideBySide){
   // The model should be identical pixel for pixel, apart from the backdrop
   // and aura which come from the smaller onchain 2D set.
   const site=await ctx.newPage();await site.setContent(shell);const page=site.frames()[1];
   const scripts=read('public/volume-stage.js').toString('base64');

   const compare=await fr.locator('body').evaluate(async b=>{
      const style=document.createElement('style');
      style.textContent='img,#clips{display:none!important}body{background:#090d1a}';
      b.append(style);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return true
   });
   assert(compare);
   const rendered=await snap();
   for (const [ext,root] of [['webp','onchain-art/articulated/face-'],['png','public/assets/expressions/']]) {
   const expression='data:image/'+ext+';base64,'+read(root+look.expressions+'.'+ext).toString('base64');
   await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;background:#090d1a"><main style="width:100vw;height:100vh"></main></body>');
   await page.evaluate(async({scripts,expression,look})=>{
     const {Yapper3DStage}=await import('data:text/javascript;base64,'+scripts);
     const s=new Yapper3DStage(document.querySelector('main'),{expressions:{[look.expressions]:expression}});
     await s.init(null,look)
   },{scripts,expression,look});
   const one=await sharp(rendered).removeAlpha().raw().toBuffer(),two=await sharp(await site.screenshot()).removeAlpha().raw().toBuffer();
   assert.equal(one.length,two.length);
   let changed=0,diff=0;
   for(let i=0;i<one.length;i+=3){let d=Math.max(...[0,1,2].map(n=>Math.abs(one[i+n]-two[i+n])));if(d>0)changed++;diff=Math.max(diff,d)}
   const delta={changed,maximumChannelDelta:diff};
   if(ext==='webp'){
     rec.canvasDiff=delta;
     assert.equal(changed,0,name+' model mismatch against identical site textures: '+JSON.stringify(delta));
   }else{
     // Different browser decoders round semi-transparent texels differently.
     // The build also checks every visible source RGBA byte before compression.
     rec.sitePngDiff=delta;
     assert(diff<=3 && changed<=size*size*0.01,name+' browser PNG mismatch: '+JSON.stringify(delta));
   }
   }
   await site.close();
   await fr.locator('body').evaluate(b=>b.querySelector('style').remove());

 }
 if(actions){
   const x=size*.29,y=size*.52;
   if(mobile){
     const c=await ctx.newCDPSession(p);
     for(let i=0;i<10;i++) await c.send('Input.dispatchTouchEvent',{type:i===0?'touchStart':i===9?'touchEnd':'touchMove',touchPoints:i===9?[]:[{x:x+size*.37*i/8,y}]});
     await c.detach()
   }else{
     await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+size*.37,y,{steps:9});await p.mouse.up()
   }
   const side=await snap('side');assert.notEqual(sha(front),sha(side),'Drag did not change the model');
   rec.drag=mobile?'touch':'mouse';
   await canvas.focus();await p.keyboard.press('Home');
   const btns=fr.locator('button');
   const hit=async index=>mobile?btns.nth(index).tap():btns.nth(index).click();
   await hit(1);
   assert.equal(await canvas.getAttribute('data-clip'),'1');
   const a=await snap();await p.waitForTimeout(430);const action=await snap('victory');
   assert.notEqual(sha(a),sha(action),'Victory should move');
   await hit(0);assert.equal(await canvas.getAttribute('data-clip'),'0');
   rec.clips=['Victory','Idle'];
   if(mobile){await p.setViewportSize({width:844,height:390});assert((await canvas.boundingBox()).width<=390)}
 }
 assert.deepEqual(failures,[]);
 await ctx.close();report.views.push(rec);console.log(name,rec.drag,rec.canvasDiff,rec.sitePngDiff)
};
try{
 for(const size of [720,390])await check(sample,size,'SPlus-'+size,true,true);
 if(existsSync(dir+'heavy.json'))await check(json('heavy.json'),540,'Heavy',true,true);
 if(existsSync(dir+'minimal.json'))await check(json('minimal.json'),390,'EmptySlots',false,true);
 assert.deepEqual(report.networkRequests,[]);
 write(dir+'browser.json',JSON.stringify(report,null,2));
}finally{await browser.close()}
