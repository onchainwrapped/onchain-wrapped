// Real Pages bundle and browser UI, running entirely in isolated local fixtures.
// No extension wallet, hosted database, production OAuth or real upload.
import {Miniflare,Response as MFResponse,convertV4MiniflareOptions} from 'miniflare';
import {chromium} from 'playwright-core';
import {readFileSync as read,writeFileSync as save} from 'node:fs';
import {extname,resolve,sep} from 'node:path';
import {randomBytes} from 'node:crypto';
import {strict as assert} from 'node:assert';
import {walletCacheKey} from '../lib/privacy.mjs';
import {inspectUpload} from './test-archive.mjs';

export async function checkPagesMint({provider,nft,env,compact,root}) {
 const expected=Number(env.MINT_CHAIN_ID);
 assert([31337,57073].includes(expected));
 const ink=expected===57073,hex='0x'+expected.toString(16);
 assert.match(provider._getConnection().url,/^http:\/\/127\.0\.0\.1:\d+\/?$/);
 assert.equal(await provider.send('eth_chainId',[]),hex);
 assert.match(await provider.send('web3_clientVersion',[]),/anvil/i);
 const dir=resolve('public'),origin='https://rehearsal.test',rpc='https://rpc.test';
 const unexpected=[],pins=new Map(),runs=[];
 let id, pinCount=0;
 const outbound=async request=>{
   const u=new URL(request.url);
   if(u.origin===rpc){
     const {id,method,params}=await request.json();
     assert(['eth_chainId','eth_getCode','eth_call','eth_getTransactionReceipt','eth_getTransactionByHash'].includes(method));
     return MFResponse.json({jsonrpc:'2.0',id,result:await provider.send(method,params)});
   }
   if(u.origin==='https://discord.com'){
     if(u.pathname.endsWith('/oauth2/token'))return MFResponse.json({access_token:'test'});
     if(u.pathname.endsWith('/users/@me'))return MFResponse.json({id,username:'REDACT_THIS_FIXTURE'});
     if(u.pathname.endsWith('/guilds')||u.pathname.endsWith('/connections'))return MFResponse.json([]);
   }
   if(compact && u.href==='https://api.pinata.cloud/pinning/pinFileToIPFS'){
     const wire=Buffer.from(await request.clone().arrayBuffer());
     const {cid,files}=await inspectUpload(await request.formData(),wire);
     for(const [k,b] of Object.entries(files))pins.set('/ipfs/'+cid+'/'+k,b);
     pinCount++;return MFResponse.json({IpfsHash:cid});
   }
   if(compact && u.origin==='https://gateway.test' && pins.has(u.pathname))return new MFResponse(pins.get(u.pathname));
   unexpected.push(u.hostname);return new MFResponse('External access disabled',{status:403});
 };
 const settings=Object.fromEntries(Object.entries(env).filter(([,v])=>typeof v==='string'));
 const bindings={...settings,RPC_URL:rpc,PUBLIC_URL:origin,DISCORD_REDIRECT_URI:origin+'/api/auth/discord/callback',
    ACCOUNT_KEY:randomBytes(32).toString('hex'),SESSION_SECRET:randomBytes(32).toString('hex')};
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,scriptPath:'artifacts/token3d/functions/index.js',
    host:'127.0.0.1',port:0,compatibilityDate:'2026-01-01',compatibilityFlags:['nodejs_compat'],
    bindings,d1Databases:['MINT_DB'],kvNamespaces:['YAPPERS_KV'],outboundService:outbound}));
 let browser;
 const local=(path,init={})=>mf.dispatchFetch(origin+'/api/'+path,{...init,redirect:'manual'});
 try{
   const kv=await mf.getKVNamespace('YAPPERS_KV'),db=await mf.getD1Database('MINT_DB');
   await db.exec(read('mint-schema.sql','utf8').trim());
   const health=await local('health'),h=await health.json();
   assert.equal(h.web3?.mintReady,true);assert.equal(h.web3.chainId,expected);
   if(ink){
     assert.equal(h.voucherSigner,await nft.signer());
     assert.equal(h.web3.rpcUrl,'https://rpc-gel.inkonchain.com');
     assert.equal(h.web3.explorerUrl,'https://explorer.inkonchain.com');
     assert.equal(h.web3.chainName,'Ink');
     assert(!JSON.stringify(h).includes(env.MINT_SIGNER_PRIVATE_KEY));
   }
   assert.equal(h.web3.mediaMode,compact?'ipfs':'onchain');
   console.log('Pages bundle ready',h.mintStorage,h.web3.mediaMode);
   browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--enable-unsafe-swiftshader','--enable-gpu','--host-resolver-rules=MAP * ~NOTFOUND']});
   for(const [index,width,rare] of [[6,1366,true],[7,390,false],[8,390,true],[9,1366,false]]){
     const mobile=width===390,signer=await provider.getSigner(index);
     const address=(await signer.getAddress()).toLowerCase();
     id=String(880000000000000000n+BigInt(index));
     const cacheKey='wrapped:os:v6:'+walletCacheKey({accountKey:bindings.ACCOUNT_KEY},address);
     const profile={fetchedAt:Date.now(),topChain:'ink',topChainName:'Ink',tradeCounts:{ink:8},tradeStatus:'complete',
       ...(rare?{totalTxs:800,activeChainsCount:5,nftCount:90,totalFollowers:1800,osEventsCount:40,osJoinedYear:2020,osVerified:true}:{})};
     await kv.put(cacheKey,JSON.stringify(profile));
     const ctx=await browser.newContext({viewport:{width,height:mobile?844:860},reducedMotion:'reduce',hasTouch:mobile,isMobile:mobile,serviceWorkers:'block'});
     const page=await ctx.newPage();
     const failures=[],routes=[];
     let sent=0,checks=0,confirmations=0,hash;
     // Desktop already has Ink, mobile needs to add it, then explicitly switch.
     let chain=ink&&index!==9?'0x1':hex,registered=!mobile,switches=0,adds=0;
     page.setDefaultTimeout(11000);
     page.on('pageerror',e=>failures.push(e.message.slice(0,140)));
     await page.exposeFunction('localWallet',async({method,params})=>{
        if(method==='eth_requestAccounts'||method==='eth_accounts')return [address];
        if(method==='eth_chainId')return chain;
        if(ink&&method==='wallet_switchEthereumChain'){
          assert.deepEqual(params,[{chainId:hex}]);switches++;
          if(!registered)return {missing:true};
          chain=hex;return null;
        }
        if(ink&&method==='wallet_addEthereumChain'){
          assert(!registered);
          assert.deepEqual(params,[{chainName:'Ink',chainId:hex,nativeCurrency:{name:'ETH',symbol:'ETH',decimals:18},
             rpcUrls:['https://rpc-gel.inkonchain.com'],blockExplorerUrls:['https://explorer.inkonchain.com']}]);
          registered=true;adds++;return null;
        }
        if(method==='eth_call'||method==='eth_sendTransaction'){
          assert.equal(chain,hex);const [tx]=params;assert.equal(tx.to.toLowerCase(),nft.target.toLowerCase());
          assert.equal(tx.from,address);assert.equal(tx.value,'0x0');
          const op=compact?'freeMintWithMedia':'freeMint';
          assert.equal(tx.data.slice(0,10),nft.interface.getFunction(op).selector);
          if(method==='eth_call'){checks++;return provider.send(method,params)}
          assert.equal(checks,1);assert.equal(++sent,1);
          hash=(await signer.sendTransaction({to:nft.target,data:tx.data})).hash;return hash;
        }
        if(method==='eth_getTransactionReceipt'){assert.equal(params[0],hash);return provider.send(method,params)}
        throw Error('Unexpected wallet request');
     });
     await page.addInitScript(()=>{window.ethereum={isMetaMask:true,request:async arg=>{
       const response=await window.localWallet(arg);
       if(response?.missing)throw Object.assign(new Error('Unknown chain'),{code:4902});
       return response;
     },on:()=>{}}});
     await ctx.route('**/*',async route=>{
       const req=route.request(),u=new URL(req.url());
       try{

         if(u.origin!==origin){unexpected.push(u.hostname);return await route.abort()}
         if(u.pathname.startsWith('/api/')){
           const headers=await req.allHeaders(),body=req.postDataBuffer();
           const resp=await local(u.pathname.slice(5)+u.search,{method:req.method(),headers:{cookie:headers.cookie||'','content-type':'application/json'},...(body?{body}: {})});
           const output=Buffer.from(await resp.arrayBuffer());
           assert(!output.includes('REDACT_THIS_FIXTURE'));
           const next=Object.fromEntries(resp.headers.entries());
           delete next['content-encoding'];delete next['content-length'];
           const cookies=resp.headers.getSetCookie();
           if(cookies.length)next['set-cookie']=cookies.join('\n');
           routes.push([u.pathname,resp.status]);
           // Keep redirects in this closed fixture. No third-party OAuth page is visited.
           if(resp.status===302){
             const redirect=new URL(next.location,origin);
             let target;
             if (u.pathname==='/api/auth/discord'){
                assert.equal(redirect.origin+redirect.pathname,'https://discord.com/oauth2/authorize');
                assert.equal(redirect.searchParams.get('redirect_uri'),origin+'/api/auth/discord/callback');
                target=origin+'/api/auth/discord/callback?code=simulation&state='+redirect.searchParams.get('state');
             }else{
                assert.equal(redirect.origin,origin);
                assert.equal(redirect.searchParams.get('oauth'),'1');
                target=redirect.href;
             }
             return await route.fulfill({status:200,headers:{'set-cookie':cookies.join('\n'),'content-type':'text/html'},body:'<script>location.replace('+JSON.stringify(target)+')</script>'});
           }
           if(u.pathname==='/api/mint' && resp.status===201)confirmations++;
           return await route.fulfill({status:resp.status,headers:next,body:output});
         }
         const path=resolve(dir,'.'+(u.pathname==='/'?'/index.html':u.pathname));assert(path.startsWith(dir+sep));
         const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.mp3':'audio/mpeg','.woff2':'font/woff2','.mp4':'video/mp4'};
         return await route.fulfill({path,contentType:mime[extname(path)]});
       }catch(err){failures.push([u.pathname,err.message.slice(0,120)]);return route.abort().catch(()=>{})}
     });
     const click=async sel=>{const t=page.locator(sel).first();await t.scrollIntoViewIfNeeded();return mobile?t.tap():t.click()};
     try{
       await page.goto(origin,{waitUntil:'domcontentloaded'});
       await page.locator('#entryAction').waitFor();
       assert.match(await page.locator('#entryAction').innerText(),/discord/i);
       assert.equal(sent,0);
       await click('#entryAction');
       await page.waitForFunction(()=>document.querySelector('#entryAction')?.textContent.toLowerCase().includes('wallet'));
       await click('#entryAction');await click('.w-pick-btn');
       await page.waitForSelector('#randomTrait');
       const mode='[data-vmode="3d"]';
       assert.equal(await page.locator(mode).count(),rare?1:0);
       await click('[aria-label="Summary"]');await click('#btnSummaryMint');
       assert(await page.locator('#wizNext3').isDisabled());
       await click('#wizDisclaimerChk');await click('#wizNext3');
       assert.equal(sent,0);await click('#wizConfirmMintBtn');
       await page.waitForFunction(()=>document.querySelector('#modalTitle')?.textContent.startsWith('Free Mint #')||document.querySelector('#summaryMintStatus')?.textContent?.includes('Error:'));
       assert.match(await page.locator('#modalTitle').textContent(),/^Free Mint #/);
       assert.equal(sent,1);assert.equal(checks,1);assert.equal(confirmations,1);
       if(ink){assert.equal(switches,mobile?2:index===9?0:1);assert.equal(adds,mobile?1:0)}
       const token=Number((await page.locator('#modalTitle').textContent()).split('#')[1]);
       assert.equal((await nft.ownerOf(token)).toLowerCase(),address);
       const meta=await (await local('metadata/'+token)).json();
       assert.equal(meta.attributes.length,9);assert.equal(!!meta.animation_url,rare);
       assert(!JSON.stringify(meta).includes('REDACT_THIS_FIXTURE'));
       await page.reload({waitUntil:'domcontentloaded'});
       await click('#entryAction');await click('.w-pick-btn');
       await page.waitForSelector('#randomTrait');await click('[aria-label="Summary"]');
       assert.match((await page.locator('#btnSummaryMint').innerText()),/view receipt/i);
       assert.equal(await page.locator(mode).count(),rare?1:0);
       assert.equal(sent,1);
       if(rare){
         await click(mode);await page.waitForSelector('#stage3dCanvasHost canvas[data-renderer=wrapped-3d]');
         assert.equal(await page.locator('#stage3dCanvasHost canvas').count(),1);
       }
       assert.deepEqual(unexpected,[]);assert.deepEqual(failures,[]);
       runs.push({width,token,chain,switches,adds,animated:!!meta.animation_url,verified:confirmations,preflight:checks,sends:sent,restored:true});
       console.log('Browser receipt OK',width,token,!!meta.animation_url);
     }catch(error){
        const message=await page.locator('#summaryMintStatus').first().textContent({timeout:350}).catch(()=>'');
        console.error('Pages check failed',width,pinCount,routes.slice(-12),failures.slice(0,3),[...new Set(unexpected)],message.slice(0,150));
        throw error;
     }finally{await ctx.close()}
   }
   assert.equal(pinCount,compact?2:0);
   save(root+'pages.json',JSON.stringify({runs,pinCount,unexpected,isolated:true},null,2));
 }finally{await browser?.close();await mf.dispose()}
}
