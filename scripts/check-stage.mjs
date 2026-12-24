// Real UI and assets, synthetic Discord / wallet and receipt boundaries. No real signing or write requests.
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,sep,extname} from 'node:path';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {TRAIT_LISTS as catalog,packTraitsUint64,computeCharacterRarity} from '../public/wallet.js';
import {defaults} from '../studio/model.mjs';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const live=process.argv.includes('--live'),quick=process.argv.includes('--quick'),where=live?'live':'local';
const dir='artifacts/stage/'+where;mkdirSync(dir,{recursive:true});
const sha=v=>createHash('sha256').update(v).digest('hex');
const root=resolve('public');
const serve=createServer((req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost'),pathname=url.pathname;
  const file=resolve(root,'.'+(pathname==='/'?'/index.html':pathname==='/onchain-preview'?pathname+'.html':pathname));
  if(!file.startsWith(root+sep))throw Error('Path');
  const buf=readFileSync(file);
  const type={'.html':'text/html','.js':'application/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.woff2':'font/woff2','.mp4':'video/mp4','.mp3':'audio/mpeg'};
  res.setHeader('Content-Type',type[extname(file)]||'application/octet-stream');res.end(buf)
 }catch{res.writeHead(404);res.end()}
});
if(!live){serve.listen(0,'127.0.0.1');await once(serve,'listening')}
const origin=live?'https://onchainwrapped.pages.dev':'http://127.0.0.1:'+serve.address().port;
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--enable-unsafe-swiftshader','--enable-gpu']});
const rare={tradeStatus:'complete',tradeCounts:Object.fromEntries(catalog.bg.map(b=>[b,3])),topChain:'ink',topChainName:'Ink',nftCount:120,activeChainsCount:6,osEventsCount:30,osJoinedYear:2020,totalTxs:800,totalFollowers:2000};
const edge={tradeStatus:'complete',topChain:'ink',topChainName:'Ink',nftCount:50,activeChainsCount:4,totalTxs:4,totalFollowers:2000};
const bits=Object.fromEntries(['expressions','headwear','outfits','shoes','wearable','aura'].map(k=>[k,2**catalog[k].length-1]));
const normal={topChain:'ink',tradeStatus:'complete'};
const screen='#stage3dCanvasHost canvas[data-renderer="wrapped-3d"]';
const mode='[data-vmode="3d"]';
const report={where,fixtures:true,widths:[]};const results=()=>writeFileSync(dir+'/results'+(process.argv.includes('--mobile')?'-mobile':process.argv.includes('--desktop')?'-desktop':'')+'.json',JSON.stringify(report,null,2));
const dims=process.argv.includes('--mobile')?[390]:process.argv.includes('--desktop')?[1366]:[1366,390];
async function setup(width,kind='all'){
 const mobile=width<640;
 const context=await browser.newContext({viewport:{width,height:mobile?844:870},reducedMotion:'reduce',isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,serviceWorkers:'block'});
 const p=await context.newPage();p.setDefaultTimeout(12000);const failures=[];let loads=0;
 p.on('pageerror',e=>failures.push(e.message.slice(0,100)));
 p.on('request',r=>{if(new URL(r.url()).pathname==='/volume-stage.js')loads++});
 p.on('response',r=>{if(r.status()>=400)failures.push([r.status(),new URL(r.url()).pathname])});
 const address='0x'+'1'.repeat(40);
 const low=kind==='low'||kind==='savedPlus', edgeCase=kind.startsWith('edge'),receipt=kind.startsWith('saved');
 const oc=low?normal:edgeCase?edge:rare;
 const points=edgeCase?Number(kind.slice(4))-computeCharacterRarity(defaults,{legacyPoints:0,unlocks:bits,onchain:edge}).score:low?0:130;
 const session={authenticated:true,oauthConfigured:true,user:{eligible:kind!=='ineligible',unlocks:bits,legacyPoints:points},
  web3:{chainId:57073,mintReady:false,mintMode:'closed',contractAddress:kind==='savedCard'?'0xCF13000EF83de214deb4bC8d0ae5f50A7979F1AB':receipt?'0x'+'2'.repeat(40):'',explorerUrl:'https://explorer.inkonchain.com'}};
 await p.addInitScript(address=>{
    const hooks={};window.ethereum={isMetaMask:true,on:(k,cb)=>{hooks[k]=cb},request:async({method})=>{
     if(method==='eth_chainId')return '0xdef1';
     if(method==='eth_requestAccounts')return [address];
     throw Error('Unexpected wallet method '+method)
    }};window.testAccountChange=()=>hooks.accountsChanged?.([]);
 },address);
 await p.route('**/api/**',async r=>{
  const route=new URL(r.request().url()).pathname.slice(5);
  if(route==='session')return r.fulfill({json:session});
  if(route==='onchain-profile'&&receipt)failures.push('Replayed builder after mint');
  if(route==='onchain-profile')return r.fulfill({json:{ok:true,onchain:oc}});
  if(route==='metadata/1'&&kind==='savedCard')return live?r.continue():r.fulfill({json:await (await fetch('https://onchainwrapped.pages.dev/api/metadata/1')).json()});
  if(route==='receipt'&&receipt)return r.fulfill({json:{mint:{tokenId:kind==='savedCard'?1:8,txHash:'0x'+'a'.repeat(64),chainId:57073,packedTraits:kind==='savedCard'?'363675612944793630':String(packTraitsUint64(defaults,kind==='savedPlus')),equipped:defaults}}});
  failures.push('Unexpected API '+route);return r.abort()
 });
 await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
 const hit=async q=>{
   const el=p.locator(q).first();
   if(!mobile) return el.click();
   await el.scrollIntoViewIfNeeded();
   const box=await el.boundingBox();
   if(!box || box.y+box.height>844||box.y<0)throw Error('Mobile control unreachable: '+q);
   await el.tap()
 };
 await hit('#entryAction');await hit('.w-pick-btn');await p.waitForSelector(receipt?'#btnSummaryMint':'#randomTrait');
 const check=async()=>{
   assert.deepEqual(failures,[]);await context.close();
 };
 return {context,p,hit,check,loads:()=>loads,failures}
}
const wait3=async p=>{await p.waitForSelector(screen);await p.waitForSelector('#stage3dCanvasHost:not([aria-busy])')};
async function validate(width){
 const stat={width,slots:{},gate:{}};report.widths.push(stat);results();
 const {p,hit,check,loads,failures}=await setup(width);
 const shot=name=>p.screenshot({path:dir+'/'+width+'-'+name+'.png',fullPage:false});
 try{
 await wait3(p);
 await hit(mode);await wait3(p);await shot('3d');
 await hit('[aria-label="Finalize"]');await wait3(p);
 const canvas=p.locator(screen);
 assert.equal(await canvas.count(),1);
 const first=await canvas.evaluate(c=>JSON.parse(c.dataset.equipped));
 for(const k of Object.keys(defaults))assert.equal(first[k],defaults[k],k);
 await shot('edit');
 const read=async(k,id)=>{
    await p.waitForFunction(([selector,key,id])=>{
       const c=document.querySelector(selector);
       return c&&JSON.parse(c.dataset.equipped)[key]===id&&!c.parentElement.hasAttribute('aria-busy');
    },[screen,k,id],{timeout:5000});
    await p.locator('.sculpted img').evaluateAll(ims=>Promise.all(ims.map(im=>im.decode())));
    const sel=await canvas.evaluate(c=>JSON.parse(c.dataset.equipped));
    assert.equal(sel[k],id);assert.equal(await canvas.count(),1);
    // Compare only the artwork, excluding animated status controls and the surrounding beam.
    const pic=await canvas.screenshot({animations:'disabled',timeout:6500});
    const raw=await sharp(pic).resize(180,180,{fit:'fill'}).removeAlpha().raw().toBuffer();
    return {pic,raw};
 };
 for(const [k,ids] of Object.entries(catalog)){
   await hit('[data-fintab="'+k+'"]');await wait3(p);
   assert.deepEqual((await p.locator('[data-trait]').evaluateAll(xs=>xs.map(el=>el.dataset.trait))).sort(),[...ids].sort(),k);
   const set=new Map();
   const delta=(a,b)=>{
     let count=0;for(let i=0;i<a.length;i+=3)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>45)count++;
     return count;
   };
   for(const id of quick?[ids[0],ids.at(-1)]:ids){
     await hit('[data-trait="'+id+'"]');
     const sample=await read(k,id);
     for(const [prior,other] of set)assert(delta(sample.raw,other.raw)>15,'No visual change '+k+' '+id+' vs '+prior);
     set.set(id,sample);
   }
   await hit('[data-trait="'+defaults[k]+'"]');await wait3(p);
   const restored=await read(k,defaults[k]);
   if(!quick){
     const reference=set.get(defaults[k]);
     const changes=delta(reference.raw,restored.raw);
     if(changes>65){
      writeFileSync(dir+'/'+width+'-ref.png',reference.pic);writeFileSync(dir+'/'+width+'-restored.png',restored.pic);
      throw Error('Restore '+k+' changed '+changes+' pixels at 180x180')
     }
   }
   stat.slots[k]=set.size;results();console.log(width,k,set.size);
 }
 await hit('[data-anim3d="1"]');await p.waitForSelector(screen+'[data-clip="1"]');
 const v1=await canvas.screenshot();await p.waitForTimeout(310);const v2=await canvas.screenshot();
 assert.notEqual(sha(v1),sha(v2));await hit('[data-anim3d="0"]');await p.waitForSelector(screen+'[data-clip="0"]');
 const box=await canvas.boundingBox(),x=box.x+box.width*.29,y=box.y+box.height*.48;
 const before=sha(await canvas.screenshot());
 if(width<640){
   const cdp=await p.context().newCDPSession(p);
   for(let i=0;i<=9;i++)await cdp.send('Input.dispatchTouchEvent',{type:i===0?'touchStart':i===9?'touchEnd':'touchMove',touchPoints:i===9?[]:[{x:x+box.width*.38*i/8,y}]});
   await cdp.detach();
 }else{await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+box.width*.38,y,{steps:7});await p.mouse.up()}
 assert.notEqual(sha(await canvas.screenshot()),before,'Drag');
 await shot('side');
 if(width===390)await p.waitForTimeout(120);
 await hit('#btnNextScreen');await p.waitForSelector('#btnSummaryMint');await wait3(p);await shot('summary');
 assert(await p.isDisabled('#btnSummaryMint'));
 const clips=await p.locator('[data-anim3d="1"]').boundingBox();const switcher=await p.locator(mode).boundingBox();
 assert(clips.y+clips.height<=switcher.y,'Clip overlap');
 await hit('[data-vmode="2d"]');assert.equal(await p.locator('#stage3dCanvasHost').count(),0);
 await hit(mode);await wait3(p);await p.evaluate(()=>window.testAccountChange());
 await p.waitForSelector('#entryAction');assert.equal(await p.locator('#stage3dCanvasHost').count(),0);
 await check();stat.switches=true;results();
 }catch(e){await shot('failed').catch(()=>{});console.log('Failed',width,failures.slice(0,5));throw e}
 for(const kind of ['low','ineligible','edge619','edge620','savedNormal','savedPlus']){
   const z=await setup(width,kind);
   const enabled=['edge620','savedPlus'].includes(kind);
   await wait3(z.p);assert.equal((await z.p.locator(mode).innerText()).trim(),enabled?'3D VIEW':'3D PREVIEW',kind);
   if(enabled){await z.hit(mode);await wait3(z.p)}
   else assert.equal(z.loads(),1);
   if(kind==='edge620'){
     await z.hit('[data-trait="chill"]');await wait3(z.p);assert.equal((await z.p.locator(mode).innerText()).trim(),'3D PREVIEW')
   }
   if(kind.startsWith('saved'))assert.equal(await z.p.locator('[data-trait]').count(),0);
   stat.gate[kind]=enabled;await z.check();console.log(width,kind,enabled);results();
 }
}
async function recap(width){
 const {p,hit,check,context}=await setup(width);
 await p.emulateMedia({reducedMotion:'no-preference'});
 const scene=()=>p.locator('#appRoot').getAttribute('data-scene');
 const initial=await scene();
 await hit('#btnOpenConnectModal');
 await p.waitForSelector('#accountDialog[open]');
 assert.match(await p.innerText('#accountContent'),/Verified/);
 assert.match(await p.innerText('#accountContent'),/Ink/);
 assert.equal(await p.innerText('.account-address'),'0x'+'1'.repeat(40));
 assert.ok(await p.locator('#accountDialog').evaluate(d=>d.scrollWidth<=d.clientWidth));
 await p.waitForTimeout(280);
 await p.screenshot({path:dir+'/'+width+'-account.png'});
 await p.keyboard.press('Escape');
 assert.equal(await scene(),initial);
 await hit('#randomTrait');assert.equal(await scene(),initial);
 await hit('#btnToggleMusic');assert.equal(await scene(),initial);
 await hit('#btnToggleMusic');
 await p.waitForFunction(()=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('recap.mp3')));
 await hit('#btnPrevScreen');
 await p.waitForSelector('.recap');
 await p.waitForTimeout(900);
 await p.screenshot({path:dir+'/'+width+'-recap.png'});
 await hit('.recap-score');assert.equal(await scene(),initial);
 await hit('#btnNextScreen');assert.equal(await scene(),'messages-intro');
 await hit('.recap-title');assert.equal(await scene(),'outfits-lab');
 await hit('#btnNextScreen');assert.equal(await scene(),'servers-intro');
 await hit('.recap-title');assert.equal(await scene(),'headwear-lab');
 await hit('#btnPrevScreen');assert.equal(await scene(),'servers-intro');
 await hit('#btnOpenConnectModal');await hit('#accountDisconnect');
 assert.match(await p.innerText('#accountContent'),/Not connected/);
 await hit('.account-close');await hit('#switchAccount');await hit('#accountWallet');
 await hit('.w-pick-btn');await p.waitForSelector('#randomTrait');
 await check();
 const z=await setup(width,'low');
 await wait3(z.p);
 for(const name of ['Outfits','Headwear','Wearables','Auras','Backgrounds','Finalize','Shoes']){
   await z.hit('[aria-label="'+name+'"]');await wait3(z.p);
   assert.equal(await z.p.locator(screen).count(),1);
 }
 await z.p.waitForTimeout(530);
 await z.p.screenshot({path:dir+'/'+width+'-shoes.png'});
 assert.equal(await z.p.locator('.shoe-detail').count(),14);
 for (const id of ['boots','sneakers','icarus']){
    await z.hit('[data-trait="'+id+'"]');
    await z.p.waitForFunction(id=>JSON.parse(document.querySelector('#stage3dCanvasHost canvas')?.dataset.equipped||'{}').shoes===id,id);
 }
 await z.hit('[aria-label="Summary"]');
 await wait3(z.p);assert.equal((await z.p.locator(mode).innerText()).trim(),'3D PREVIEW');
 await z.check();console.log('Recap OK',width);
}
async function receiptCard(width){
 const {p,hit,check}=await setup(width,'savedCard');
 assert.equal(await p.locator('[data-trait]').count(),0);
 assert.equal(await p.locator('#btnPrevScreen').isVisible(),false);
 await wait3(p);
 const model=await p.locator(screen).evaluate(c=>JSON.parse(c.dataset.equipped));
 assert.equal(model.headwear,'cone');assert.equal(model.shoes,'icarus');assert.equal(model.outfits,'mech');
 await p.screenshot({path:dir+'/'+width+'-owned.png'});
 await hit('#btnSummaryMint');
 await p.waitForSelector('#receiptModel canvas');
 await p.screenshot({path:dir+'/'+width+'-receipt3d.png'});
 await hit('#receipt2d');
 await p.waitForSelector('#receiptArt[data-source="metadata"]');
 assert.equal(await p.locator('#receiptCollection').getAttribute('href'),'https://opensea.io/collection/onchain-wrapped-2026-ink');
 assert.equal(await p.locator('#receiptSea').getAttribute('href'),'https://opensea.io/item/ink/0xcf13000ef83de214deb4bc8d0ae5f50a7979f1ab/1');
 assert.ok(await p.locator('#receiptArt').evaluate(el=>el.complete&&el.naturalWidth===800));
 await p.screenshot({path:dir+'/'+width+'-receipt.png'});
 const download=p.waitForEvent('download');await hit('#btnReceiptPng');assert.equal((await download).suggestedFilename(),'onchain-wrapped-1.png');
 await hit('#receipt3d');await hit('#receiptModel [data-anim3d="1"]');
 await p.waitForSelector('#receiptModel canvas[data-clip="1"]');
 await hit('#btnCloseModal');await wait3(p);
 await hit('[data-vmode="2d"]');await hit('#btnSummaryMint');await hit('#receipt3d');await wait3(p);
 await check();console.log('Receipt OK',width);
}
try{for(const width of dims)await (process.argv.includes('--card')?receiptCard:process.argv.includes('--recap')?recap:validate)(width);console.log('Stage OK',where)}finally{await browser.close();serve.close()}
