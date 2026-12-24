// Browser test. All API responses and the wallet are fixtures, including with --live.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {resolve,sep,extname} from 'node:path';
import {readFileSync as read} from 'node:fs';
import {MINT_END,TRAIT_LISTS} from '../public/wallet.js';

assert.equal(new Date(MINT_END*1000).toISOString(),'2026-12-31T23:59:00.000Z');
const live=process.argv.includes('--live'),root=resolve('public');
const server=createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 const p=resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
 try{
  assert(p.startsWith(root+sep));
  const bytes=read(p);
  const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.png':'image/png','.woff2':'font/woff2','.mp4':'video/mp4'};
  res.writeHead(200,{'Content-Type':mime[extname(p)]||'application/octet-stream'}).end(bytes);
 }catch{res.writeHead(404).end()}
});
if(!live){server.listen(0,'127.0.0.1');await once(server,'listening')}
const origin=live?'https://onchainwrapped.pages.dev':'http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'});
try{
 for(const width of [1366,390,320]){
  const mobile=width<600;
  const ctx=await browser.newContext({viewport:{width,height:width===320?650:844},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce',serviceWorkers:'block',timezoneId:mobile?'America/Sao_Paulo':'Asia/Tokyo'});
  const page=await ctx.newPage();
  const fails=[];
  page.on('pageerror',e=>fails.push(e.message));
  page.setDefaultTimeout(7000);
  const end=MINT_END*1000,unlocks=Object.fromEntries(['expressions','headwear','outfits','shoes','wearable','aura'].map(k=>[k,2**TRAIT_LISTS[k].length-1]));
  let signed=false,serverTimeMs=end-86401000;
  await ctx.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort();
    if(url.pathname==='/api/session')return route.fulfill({json:{authenticated:signed,oauthConfigured:true,user:signed?{eligible:true,unlocks,legacyPoints:100}:null,web3:{chainId:57073,mintMode:'onchain',mintReady:true,serverTimeMs,mintEndsAt:MINT_END,contractAddress:'0x'+'2'.repeat(40)}}});
    if(url.pathname==='/api/mint-clock')return route.fulfill({json:{serverTimeMs,mintEndsAt:MINT_END}});
    if(url.pathname==='/api/onchain-profile')return route.fulfill({json:{ok:true,onchain:{tradeStatus:'complete',topChain:'ink'}}});
    if(url.pathname==='/api/receipt')return route.fulfill({json:{ok:true,mint:null}});
    if(url.pathname.startsWith('/api/')){fails.push(url.pathname);return route.abort()}
    return route.continue();
  });
  await page.addInitScript(()=>{
    window.ethereum={isMetaMask:true,on(){},request:async({method})=>{
      if(method==='eth_chainId')return '0xdef1';
      if(method==='eth_requestAccounts')return ['0x'+'1'.repeat(40)];
      throw Error('No transaction allowed');
    }};
    Date.now=()=>Date.parse('2040-07-14T03:00:00Z') + window.elapsed;
    window.elapsed=0;
    Object.defineProperty(performance,'now',{value:()=>window.elapsed});
  });
  const go=async()=>{await page.goto(origin+'/',{waitUntil:'domcontentloaded'});await page.waitForSelector('#entryAction')};
  const verify=async(expected)=>{
    assert.deepEqual(await page.locator('#mintClock .digits b').allTextContents(),expected);
    assert(await page.locator('#mintClock .digits').isVisible());
    assert(await page.evaluate(()=>{
      const c=document.querySelector('#mintClock').getBoundingClientRect();
      return c.x>=0&&c.right<=innerWidth&&c.top>=0&&[...document.querySelectorAll('header a,header button, #btnToggleMusic')].every(el=>{
        const r=el.getBoundingClientRect();return !r.width || r.left>=c.right || r.right<=c.left || r.bottom<=c.top || r.top>=c.bottom;
      });
    }),'Clock overlaps a control: '+width);
  };
  const advance=ms=>page.evaluate(t=>{window.elapsed=t;document.dispatchEvent(new Event('visibilitychange'))},ms);
  await go();
  await verify(['01','00','00','01']);
  await advance(2000);
  await verify(['00','23','59','59']);
  signed=true;serverTimeMs=end-15000;await go();
  const click=async sel=>{const e=page.locator(sel).first();return mobile?e.tap():e.click()};
  await click('#entryAction');await click('.w-pick-btn');await page.waitForSelector('#randomTrait');
  await verify(['00','00','00','15']);
  await click('[aria-label="Summary"]');await click('#btnSummaryMint');
  await click('#wizDisclaimerChk');await click('#wizNext3');
  const confirm=page.locator('#wizConfirmMintBtn');
  await confirm.waitFor();
  await advance(14999);
  assert(await confirm.isEnabled());
  const modalClock=page.locator('#reviewCountdown');
  assert(await modalClock.isVisible());
  assert.match(await modalClock.textContent(),/00d 00h 00m 01s/);
  await advance(15000);
  assert(await confirm.isDisabled());assert(await page.isDisabled('#btnSummaryMint'));
  assert.equal(await page.textContent('#mintEndLabel'),'Mint ended');
  assert(await page.locator('#mintClock .digits').isHidden());
  signed=false;serverTimeMs=end+100;await go();
  assert.equal(await page.textContent('#mintEndLabel'),'Mint ended');
  assert.match(await page.innerText('#mintEntryInfo'),/Mint ended/);
  assert(await page.isEnabled('#entryAction'));
  assert.deepEqual(fails,[]);
  console.log(width,'UTC cutoff, skewed device clock, open modal, refresh and controls OK');
  await ctx.close();
 }
}finally{await browser.close();server.close()}
