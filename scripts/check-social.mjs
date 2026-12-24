// Local preview and integration tests. No social API calls, user accounts or posts.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { join, resolve, sep, extname } from 'node:path';
import { mkdirSync,readFileSync,writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { TRAIT_LISTS } from '../public/wallet.js';
const published=process.argv.includes('--live');
const generate=process.argv.includes('--build');
assert(!published||!generate);
const web=resolve('public'),art='artifacts/social/',site='https://onchainwrapped.pages.dev/',handle='@Wrapped_2026';
const repo='https://github.com/onchainwrapped/onchain-wrapped';
const card='social/wrapped-2026.png',profile='https://x.com/Wrapped_2026';
mkdirSync(art,{recursive:true});
const mime={'.html':'text/html','.css':'text/css','.js':'application/javascript','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.mp4':'video/mp4'};
const server=createServer((req,res)=>{
 const {pathname}=new URL(req.url,'http://localhost');
 const file=resolve(web,'.'+(pathname==='/'?'/index.html':pathname));
 try{
   if(!file.startsWith(web+sep))throw Error();
   const b=readFileSync(file);
   res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream'});res.end(b);
 }catch{res.writeHead(404);res.end()}
});
if(!published){server.listen(0,'127.0.0.1');await once(server,'listening')}
const origin=published?site:'http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'});
const results={published,views:[]};
const tag=published?'live':'local';
async function test(width,height){
 const mobile=width<600;
 const c=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',isMobile:mobile,hasTouch:mobile,serviceWorkers:'block',deviceScaleFactor:1});
 const p=await c.newPage(),network=[],failures=[];
 p.setDefaultTimeout(8000);p.on('pageerror',e=>failures.push(e.message));
 let signed=false;
 const unlocks=Object.fromEntries(['expressions','headwear','outfits','shoes','wearable','aura'].map(k=>[k,2**TRAIT_LISTS[k].length-1]));
 await c.route('**/*',r=>{
   const url=new URL(r.request().url());
   if(url.origin!==new URL(origin).origin){
     network.push(url.origin);return r.fulfill({status:200,body:'Intercepted link'});
   }
   if(url.pathname==='/api/session')return r.fulfill({json:{authenticated:signed,oauthConfigured:true,user:signed?{eligible:true,unlocks,legacyPoints:100,username:'not_public'}:null,web3:{chainId:57073,mintReady:false,mintMode:'closed',contractAddress:''}}});
   if(url.pathname==='/api/onchain-profile')return r.fulfill({json:{ok:true,onchain:{tradeStatus:'complete',topChain:'ink'}}});
   if(url.pathname.startsWith('/api/')){failures.push(url.pathname);return r.abort()}
   return r.continue();
 });
 await p.addInitScript(()=>{window.ethereum={isMetaMask:true,on:()=>{},request:async({method})=>{
   if(method==='eth_chainId')return '0xdef1';
   if(method==='eth_requestAccounts')return ['0x'+'1'.repeat(40)];
   throw Error('Unexpected wallet method '+method)
 }}});
 const go=async()=>{await p.goto(origin+'?source=not_public&screen='+(signed?'wallet':'start')+'#not_public',{waitUntil:'domcontentloaded'});await p.waitForSelector('#entryAction');await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())))};
 const action=async e=>{if(mobile)await e.tap();else await e.click()};
 const usable=async e=>{
   assert(await e.isVisible());
   await e.scrollIntoViewIfNeeded();
   assert(await e.evaluate(el=>{
     const r=el.getBoundingClientRect();
     return r.left>=0 && r.right<=innerWidth+1 && r.top>=-1 && r.bottom<=innerHeight+1 &&
       el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
   }),await e.getAttribute('class'));
 };
 const testLink=async(e,target)=>{
   await usable(e);
   assert.equal(await e.getAttribute('target'),'_blank');
   assert.equal(await e.getAttribute('rel'),'noopener noreferrer');
   const ev=c.waitForEvent('page');
   await action(e); const child=await ev;
   await child.waitForLoadState('domcontentloaded');
   assert.equal(child.url(),target);await child.close();
 };
 await go();
 const entry=p.locator('#entryAction'),link=p.locator('.x-profile'),github=p.locator('.github-profile');
 assert.match(await entry.innerText(),/Connect Discord/);
 await usable(entry);
 const pageMeta=await p.evaluate(()=>Object.fromEntries([...document.querySelectorAll('meta')].map(x=>[x.name||x.getAttribute('property'),x.content])));
 assert.equal(pageMeta['twitter:site'],handle);assert.equal(pageMeta['twitter:creator'],handle);
 assert.equal(pageMeta['twitter:card'],'summary_large_image');assert.equal(pageMeta['og:url'],site);
 assert.equal(pageMeta['twitter:image'],site+card);assert.equal(pageMeta['og:image'],site+card);
 assert.equal(await p.locator('link[rel=canonical]').getAttribute('href'),site);
 assert.equal(await p.locator('link[rel=me]').getAttribute('href'),profile);
 assert.deepEqual(network,[]);
 await p.screenshot({path:art+tag+'-'+width+'.png',fullPage:true});
 await testLink(link,profile);
 await testLink(github,repo);
 if(generate&&width===1200){
   // Capture the site's own layered character in a dedicated 1200 x 630 share layout.
   const preview=await c.newPage();
   await preview.goto(origin,{waitUntil:'domcontentloaded'});
   await preview.waitForSelector('.collectible');
   await preview.addStyleTag({content:`
     body,#appRoot{width:1200px;height:630px;overflow:hidden}
     #appRoot header,#appRoot footer,.cover p,.entryAction,.fine,#premiere{display:none!important}
     #mainStage{padding:0}.arrival{width:1060px;margin:auto;padding:0;grid-template-columns:560px 500px}
     .edition{font:700 20px/1 monospace;letter-spacing:.075em}
     .cover h1{font-size:97px;letter-spacing:-.063em;margin:38px 0;line-height:.99}
     .cover:after{content:'@Wrapped_2026';font:600 23px/1 monospace;color:#ecdbff}
     .jewel{width:494px}
   `});
   await preview.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));
   mkdirSync(join(web,'social'),{recursive:true});
   await preview.screenshot({path:join(web,card)});await preview.close();
 }
 signed=true;await go();
 assert.match(await entry.innerText(),/Connect Wallet/);await usable(entry);
 await action(entry);await action(p.locator('.w-pick-btn').first());await p.waitForSelector('#randomTrait');
 await usable(link);await usable(github);
 await action(p.locator('[aria-label="Finalize"]'));
 await action(p.locator('#btnNextScreen'));
 await p.waitForSelector('#btnSummaryMint');assert(await p.isDisabled('#btnSummaryMint'));
 const share=p.locator('#shareOnX');const href=await share.getAttribute('href'),intent=new URL(href);
 assert.equal(intent.origin+intent.pathname,'https://x.com/intent/tweet');
 assert.equal(intent.searchParams.get('url'),site);
 assert.equal(intent.searchParams.get('text'),'I built my character with @Wrapped_2026. What does yours look like?');
 assert.deepEqual([...intent.searchParams.keys()],['text','url']);
 assert.equal(intent.hash,'');assert(!href.includes('not_public'));
 await usable(p.locator('#btnSummarySharePng'));
 await p.screenshot({path:art+tag+'-summary-'+width+'.png',fullPage:true});
 await testLink(share,href);
 assert.deepEqual(network,['https://x.com','https://github.com','https://x.com']);assert.deepEqual(failures,[]);
 const result={width,height,profile,repository:repo,share:href,loginOrder:'Discord then wallet',mint:'closed',intercepted:true};
 results.views.push(result);console.log(width, 'OK');await c.close();
}
try{
 for(const [w,h] of [[1200,630],[1366,820],[390,844],[320,650]])await test(w,h);
 const r=await fetch(origin+card,{headers:{'user-agent':'Twitterbot/1.0'}});
 assert(r.ok&&r.headers.get('content-type')?.startsWith('image/png'));
 const data=Buffer.from(await r.arrayBuffer());
 assert(data.length<5_000_000 && data.readUInt32BE(16)===1200 && data.readUInt32BE(20)===630);
 assert(data.equals(readFileSync(join(web,card))));
 results.image={bytes:data.length,hash:createHash('sha256').update(data).digest('hex')};
 writeFileSync(art+tag+'.json',JSON.stringify(results,null,2));
 console.log('Card verified',results.image.bytes);
}finally{await browser.close();server.close()}
