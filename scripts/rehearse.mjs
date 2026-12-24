import {spawn} from 'node:child_process';
import {readFileSync as read,writeFileSync as save,mkdirSync} from 'node:fs';
import {createHash,randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {ethers as E} from 'ethers';
import {getPlatformProxy} from 'wrangler';
import {subjectFor,mintPass,statsOnly,walletReceiptKey,walletCacheKey,openSession} from '../lib/privacy.mjs';
import {handleApiRequest as api} from '../lib/core.mjs';
import {MINT_END,packTraitsUint64,executeOnchainFreeMint,TRAIT_LISTS} from '../public/wallet.js';
import {groupAssets} from './group-assets.mjs';
import {makeArchive} from '../lib/mint-media.mjs';
import {readArchive,inspectUpload,folderCID} from './test-archive.mjs';
const compact=process.argv.includes('--ipfs');
const ink=process.argv.includes('--ink');
const royalties=process.argv.includes('--creator');
assert(!royalties||ink,'Creator release is Ink only');
const fee=Number(process.env.OW_TEST_BPS||1000);
const registry='0xA000027A9B2802E1ddf7000061001e5c005A0000';
const recipient='0xE581661169Cb0D1cb676adC96bd3886CAe245A3E';
assert(!ink||!compact,'Ink uses the full renderer');
const localId=ink?57073:31337;
const hexId=E.toQuantity(localId);
const chainFlags=ink?['--network','optimism','--chain-id',String(localId),'--gas-limit','30000000']:['--hardfork','osaka','--gas-limit','60000000'];
const root=royalties?(process.env.OW_TEST_BPS==='500'?'artifacts/ink-royalties/full-500/':'artifacts/ink-royalties/full/'):ink?'artifacts/ink-ready/full/':compact?'artifacts/token3d-compact/':'artifacts/token3d/';
mkdirSync(root,{recursive:true});
const digest=b=>createHash('sha256').update(b).digest('hex');
const json=f=>JSON.parse(read(f,'utf8'));
const port=21000+Math.floor(Math.random()*20000),url='http://127.0.0.1:'+port;
const local=spawn('anvil',['--host','127.0.0.1','--port',String(port),...chainFlags,'--memory-limit','536870912','--silent'],{windowsHide:true,stdio:'ignore'});
let mf;
const actual=global.fetch;
try{
 await new Promise(r=>setTimeout(r,850));assert.equal(local.exitCode,null);
 const provider=new E.JsonRpcProvider(url,localId,{staticNetwork:true,cacheTimeout:-1,batchMaxCount:1});
 assert.equal(await provider.send('eth_chainId',[]),hexId);
 assert.match(await provider.send('web3_clientVersion',[]),/anvil/i);
 if(ink)assert.equal((await provider.getBlock('latest')).gasLimit,30000000n);
 const owner=await provider.getSigner(0),user=await provider.getSigner(1),signer=E.Wallet.createRandom();
 const wallet=(await user.getAddress()).toLowerCase();
 const plan={chain:ink?57073:1,open:false,mode:'articulated S+',fork:ink?'op-stack':'osaka',transactions:0,gasByAction:{},contracts:{},assets:[],configuration:['setRenderer(renderer)'],gas:0,maxGas:0};
 if(compact){plan.mode='IPFS S+';plan.configuration=[]}
 const record=(r,action='setRenderer')=>{assert.equal(r.status,1);plan.transactions++;plan.gasByAction[action]=(plan.gasByAction[action]||0)+Number(r.gasUsed);plan.gas+=Number(r.gasUsed);plan.maxGas=Math.max(plan.maxGas,Number(r.gasUsed));assert(Number(r.gasUsed)<16000000)};
 async function deploy(name,args,template){
  const {abi,bytecode}=json('out/'+name+'.sol/'+name+'.json');
  const c=await new E.ContractFactory(abi,bytecode.object,owner).deploy(...args);
  record(await c.deploymentTransaction().wait(),name);
  plan.contracts[name]={abi,bytecode:bytecode.object,args:template};
  return c
 }
 const art=compact?null:await deploy('YappersArtStore',[],[]);
 const renderer=compact?null:await deploy('YappersRenderer',[art.target],['$art']);
 if(royalties){
   const code=read('artifacts/ink-royalties/registry.hex','utf8').trim();
   assert.equal(E.keccak256(code),'0xc7dfe8ae4da5613f6406eab346f0808ee2322316f44d186136c830a71491366c');
   await provider.send('anvil_setCode',[registry,code]);
   plan.configuration=['constructor: renderer, validator and creator fee'];
 }
 const nft=royalties?await deploy('OnchainWrappedInk',[signer.address,renderer.target,fee],['$signer','$renderer',fee]):compact?await deploy('OnchainWrappedCompact',[signer.address],['$signer']):await deploy('DiscordYappers2026',[signer.address,''],['$signer','']);
 assert.equal(await nft.mintOpen(),false);assert.equal(await nft.mintPrice(),0n);
 const images=json('onchain-art/manifest.json').images;
 const player=json('onchain-art/articulated/manifest.json');
 for(const [path,hash] of Object.entries(player.sourceHashes))assert.equal(digest(read(path,'utf8').replace(/\r\n/g,'\n')),hash,'Rebuild 3D from '+path);
 const all=[...images,...player.assets];
 plan.batches=[];
 if(!compact&&!process.argv.includes('--smoke')){
   const entries=all.map(img=>{
     const bytes=read('onchain-art/'+img.file),key=[img.layerId,img.index,img.colorwayIndex];
     assert.equal(bytes.length,img.bytes);
     if(img.sha256)assert.equal(digest(bytes),img.sha256);
     return {key,bytes};
   });
   assert.equal(entries.length,new Set(entries.map(e=>e.key.join(':'))).size);
   for (const items of groupAssets(entries)) {
     const data=art.interface.encodeFunctionData('writeBatch',[items]);
     const receipt=await (await owner.sendTransaction({to:art.target,data,gasLimit:15500000})).wait();
     record(receipt,'artBatches');
     assert(Number(receipt.gasUsed)<15000000);
     assert.equal(receipt.logs.length,items.length);
     plan.batches.push({data,gas:Number(receipt.gasUsed),keys:items.map(x=>x.slice(0,3))});
   }
   for (const {key,bytes} of entries){
     assert.equal(digest(E.getBytes(await art.readImage(...key))),digest(bytes));
     plan.assets.push({key,sha256:digest(bytes),bytes:bytes.length});
   }
 }
 if(compact) {
   assert.equal(plan.transactions,1);
   assert.equal(await nft.authorizationVersion(),3n);
   assert.equal(await nft.renderer(),nft.target);
 }else if(royalties){
   assert.equal(await nft.renderer(),renderer.target);
   assert.equal(await nft.getTransferValidator(),registry);
   assert.equal(await nft.supportsInterface('0xad0d7f6c'),true);
   assert.deepEqual([...(await nft.royaltyInfo(1,10000))],[recipient,BigInt(fee)]);
   const profile=JSON.parse(Buffer.from((await nft.contractURI()).split(',')[1],'base64'));
   assert.equal(profile.name,'Onchain Wrapped');
   assert.equal(profile.image,'https://onchainwrapped.pages.dev/social/collection.png');
 }else record(await (await nft.setRenderer(renderer.target)).wait());
 assert.equal(await nft.mintOpen(),false);
 if(compact||plan.assets.length)save(root+'unsigned.json',JSON.stringify(plan));
 console.log('Verified writes',plan.assets.length,plan.gas,plan.maxGas,plan.gasByAction);
 save(root+'wrangler.jsonc',JSON.stringify({name:'rehearse',compatibility_date:'2025-12-01',d1_databases:[{binding:'MINT_DB',database_name:'local',database_id:'local'}],kv_namespaces:[{binding:'YAPPERS_KV',id:'local'}]}));
 mf=await getPlatformProxy({configPath:root+'wrangler.jsonc',persist:false,remoteBindings:false});
 const {MINT_DB:db,YAPPERS_KV:kv}=mf.env;
 await db.exec(read('mint-schema.sql','utf8').trim());
 const env={ACCOUNT_KEY:randomBytes(32).toString('hex'),MINT_DB:db,YAPPERS_KV:kv,PUBLIC_URL:'https://example.test',DISCORD_CLIENT_ID:'local',DISCORD_CLIENT_SECRET:'local',SESSION_SECRET:randomBytes(32).toString('hex'),MINT_SIGNER_PRIVATE_KEY:signer.privateKey,CONTRACT_ADDRESS:nft.target,MINT_CHAIN_ID:String(localId),RPC_URL:url};
 if(royalties)Object.assign(env,{INK_ROYALTY_BPS:String(fee),INK_RENDERER:renderer.target});
 if(compact) Object.assign(env,{MINT_MEDIA_MODE:'ipfs',IPFS_GATEWAY:'https://gateway.test',IPFS_PINATA_JWT:'simulation-only'});
 let pinState='ok',pinCount=0,misses=0;const pinned=new Map();
 const id='900000000000000001';
 let loginId=id;
 const marker='PRIVATE_FIXTURE';
 const safe=value=>{
   const body=JSON.stringify(value);
   for(const bad of [id,marker,'discordId','globalName','username','"handle"','"avatar"','topServer','"subject"','"clanTag"'])assert(!body.includes(bad),'Unexpected identity field');
 };
 global.fetch=async (u,o)=>{
  const path=String(u);
  if(path===url)return actual(u,o);
  if(compact&&path==='https://api.pinata.cloud/pinning/pinFileToIPFS'){
   assert.equal(o.redirect,'manual');
   const {cid,files}=await inspectUpload(o.body);pinCount++;
   for(const [file,buf] of Object.entries(files))pinned.set('https://gateway.test/ipfs/'+cid+'/'+file,buf);
   return Response.json({IpfsHash:pinState==='wrong'?'mismatch':cid});
  }
  if(compact&&path.startsWith('https://gateway.test/ipfs/')){
   assert.equal(o.redirect,'manual');if(pinState==='redirect')return new Response(null,{status:302,headers:{location:'https://another.test'}});
   if(pinState==='propagating'&&misses++===0)return new Response('not ready',{status:503});
   if(pinState==='oversize')return new Response(new Uint8Array(1048577));
   if(pinState==='offline'||!pinned.has(path))return new Response('missing',{status:404});
   return new Response(pinState==='corrupt'?'wrong bytes':pinned.get(path));
  }
  if(path.endsWith('/oauth2/token'))return Response.json({access_token:'local'});
  if(path.endsWith('/users/@me'))return Response.json({id:loginId,username:marker,global_name:marker,avatar:marker,clan:{tag:marker},premium_type:0});
  if(path.endsWith('/guilds'))return Response.json([{name:marker,id:'40',owner:false}]);
  if(path.endsWith('/connections'))return Response.json([{name:marker,type:'steam',id:marker}]);
  throw Error('Unexpected external request')
 };
 const call=(path,cookie='',body)=>api(new Request(env.PUBLIC_URL+'/api/'+path,{headers:{cookie,'Content-Type':'application/json'},...(body?{method:'POST',body:JSON.stringify(body)}:{})}),env);
 const cookie=(r,k)=>r.headers.getSetCookie().find(x=>x.startsWith(k+'=')).split(';')[0];
 const start=await call('auth/discord'),state=new URL(start.headers.get('location')).searchParams.get('state');
 assert.equal((await call('auth/discord/callback?code=test&state=wrong')).status,400);
 const login=await call('auth/discord/callback?code=test&state='+state,cookie(start,'yapper_oauth'));
 assert.equal(login.status,302);
 const sid=cookie(login,'yapper_sid');
 if(ink){
   const original=env.MINT_SIGNER_PRIVATE_KEY;
   const before=await (await call('health')).json();
   assert.equal(before.voucherSigner,signer.address);
   assert.equal(before.web3.mintReady,false);
   assert(!JSON.stringify(before).includes(original));
   env.MINT_SIGNER_PRIVATE_KEY='not-a-key';
   assert.equal((await (await call('health')).json()).voucherSigner,null);
   env.MINT_SIGNER_PRIVATE_KEY=original;
 }
 const session=async()=>await (await call('session',sid)).json();
 const profile=await session();assert(profile.authenticated);safe(profile);safe(sid);
 const sub=subjectFor(env.ACCOUNT_KEY,id);
 assert.equal(profile.user.snapshotLocked,true);assert.deepEqual(Object.keys(profile.user).sort(),['eligible','legacyPoints','snapshotLocked','unlocks']);assert(profile.user.unlocks.headwear>0);
 assert.equal((await kv.list({prefix:'yappers:snap:'})).keys.length,0);
 const snap=await kv.get('wrapped:stats:v2:'+sub,'json');safe(snap);assert(snap.snapshotLocked);assert.deepEqual(Object.keys(snap).sort(),['legacyPoints','snapshotLocked','unlocks']);assert.deepEqual(statsOnly(snap),snap);
 assert.equal((await call('import-recap',sid,{source:'ocr-image-upload'})).status,410);
 assert.equal((await call('parse-recap-image',sid,{})).status,410);
 const stale=await call('session','yapper_sid=legacy.cookie; yapper_recap=old; yapper_mint=old');
 assert(!(await stale.json()).authenticated);assert.equal(stale.headers.getSetCookie().length,3);
 const another=async who=>{
   loginId=who;
   const oauth=await call('auth/discord'),st=new URL(oauth.headers.get('location')).searchParams.get('state');
   const res=await call('auth/discord/callback?code=test&state='+st,cookie(oauth,'yapper_oauth'));
   loginId=id;
   return cookie(res,'yapper_sid');
 };
 const young=await another(String((BigInt(Date.now()-1420070400000-86400000))<<22n));
 const bob=await another('800000000000000002');
 const again=await another(id);assert.notEqual(again,sid);
 assert.equal((await (await call('session',young)).json()).user.eligible,false);
 const equipped={bg:'ink',base:'iridescent',colorway:'original',expressions:'smitten',outfits:'mage',headwear:'brain',wearable:'mechwings',shoes:'icarus',aura:'bubbles'};
 const body={wallet,equipped,prepareVoucher:true};
 assert.equal((await call('mint','',body)).status,401);
 assert.equal((await call('mint',sid,body)).status,503);
 await kv.put('wrapped:os:v6:'+walletCacheKey({accountKey:env.ACCOUNT_KEY},wallet),JSON.stringify({fetchedAt:Date.now(),topChain:'ink',topChainName:'Ink',tradeCounts:{ink:60},totalTxs:800,activeChainsCount:5,nftCount:90,totalFollowers:1800,osEventsCount:40,osJoinedYear:2020,osVerified:true}));
 const activationGas=Number((await (await nft.setMintOpen(true)).wait()).gasUsed);
 assert.equal((await session()).web3.mintReady,false);
 env.MINT_ENABLED='true';
 assert.equal((await call('mint',young,body)).status,403);
 assert.equal((await call('mint',sid.slice(0,-5)+'00000',body)).status,401);
 const active=(await session()).web3;
 assert.equal(active.mintReady,true);
 if(royalties){
   for(const [key,bad] of [['INK_ROYALTY_BPS',''],['INK_ROYALTY_BPS',fee===500?'1000':'500'],['INK_RENDERER',''],['INK_RENDERER',wallet]]){
     const prev=env[key];
     env[key]=bad;
     assert.equal((await session()).web3.mintReady,false,key+' mismatch must close mint');
     assert.equal((await call('mint',sid,body)).status,503,key+' mismatch must not issue a voucher');
     env[key]=prev;
   }
   assert.equal((await session()).web3.mintReady,true);
   console.log('Ink guard OK. Missing or wrong fee and renderer blocked before issuance.');
 }
 assert.equal(MINT_END,1798761540);
 assert.equal(await nft.MINT_END(),BigInt(MINT_END));
 assert.equal(active.mintEndsAt,MINT_END);
 assert.equal(active.mintEnded,false);
 const mode=env.MINT_MEDIA_MODE;
 env.MINT_MEDIA_MODE=compact?'onchain':'ipfs';
 const mismatch=await session();assert.equal(mismatch.web3.mintReady,false);
 env.MINT_MEDIA_MODE=mode;
 assert.equal((await call('mint',sid,{...body,equipped:{...equipped,headwear:'crown'},nitro:true})).status,403);
 if(compact){
   const token=env.IPFS_PINATA_JWT;
   delete env.IPFS_PINATA_JWT;assert.equal((await session()).web3.mintReady,false);env.IPFS_PINATA_JWT=token;
   assert.equal(pinCount,0);
   for(const fault of ['wrong','offline','corrupt','oversize','redirect']){
      pinState=fault;const result=await call('mint',sid,body);
      assert.equal(result.status,503);assert(!(await result.json()).voucher);
   }
   pinState='propagating';
 }
 const prep=await call('mint',sid,body),v=await prep.json();
 assert.equal(prep.status,200,v.error);assert.equal(v.voucher.packedTraits,packTraitsUint64(equipped,true));
 safe(v);const v2=await (await call('mint',again,body)).json();
 assert.equal(v.voucher.passId,v2.voucher.passId);
 assert.notEqual(v.voucher.passId,'0x'+sub);
 assert.notEqual(v.voucher.passId,(await (await call('mint',bob,body)).json()).voucher.passId);
 assert.equal(v.voucher.passId,mintPass({accountKey:env.ACCOUNT_KEY,mintChainId:localId,contractAddress:nft.target},id));
 const browser={request:async({method,params=[]})=>{
  if(method==='eth_sendTransaction')return (await user.sendTransaction({to:params[0].to,data:params[0].data})).hash;
  return provider.send(method,params)
 }};
 if(compact){
    assert(misses>=2);assert.equal(pinCount,2);
    assert.equal(v.voucher.mediaRoot,(await makeArchive(v.voucher.packedTraits)).mediaRoot);
    const wrong={...v.voucher,mediaRoot:'0x'+'11'.repeat(32)};
    await assert.rejects(executeOnchainFreeMint({provider:browser,account:wallet,voucher:wrong,chainConfig:active}));
    assert.equal(await nft.totalSupply(),0n);
 }
 for(const bad of [{...active,mintReady:false},profile.web3,{...active,contractAddress:wallet}]){
   await assert.rejects(executeOnchainFreeMint({provider:browser,account:wallet,voucher:v.voucher,chainConfig:bad}),/closed|contract changed/);
 }
 // Server time can pass the cutoff while the player is confirming the network.
 const actualNow=Date.now;
 let afterCutoffSession;
 try{
   Date.now=()=>(MINT_END-1)*1000;
   afterCutoffSession=await another(id);
   const last=await call('mint',afterCutoffSession,body);
   const lastBody=await last.json();
   assert.equal(last.status,200,lastBody.error);
   assert.equal(lastBody.voucher.deadline,MINT_END-1);
   const seen=[];
   const clocked={request:async({method})=>{
     seen.push(method);
     if(method==='eth_chainId')return hexId;
     if(method==='eth_call'){Date.now=()=>MINT_END*1000;return '0x'}
     throw Error('Unexpected wallet request');
   }};
   await assert.rejects(executeOnchainFreeMint({provider:clocked,account:wallet,voucher:lastBody.voucher,chainConfig:active}),/Mint ended/);
   assert.deepEqual(seen,['eth_chainId','eth_call']);
   for(const path of ['health','session']){
     const result=await (await call(path,afterCutoffSession)).json();
     assert.equal(result.web3.mintReady,false);
     assert.equal(result.web3.mintMode,'closed');
     assert.equal(result.web3.mintEnded,true);
   }
   assert.deepEqual(await (await call('mint-clock')).json(),{serverTimeMs:MINT_END*1000,mintEndsAt:MINT_END});
   const late=await call('mint',afterCutoffSession,body);
   assert.equal(late.status,410);assert.equal((await late.json()).voucher,undefined);
   assert.equal(pinCount,compact?2:0);
 }finally{Date.now=actualNow}
 const tx=await executeOnchainFreeMint({provider:browser,account:wallet,voucher:v.voucher,chainConfig:active});
 assert.equal(tx.tokenId,1);assert.equal((await nft.ownerOf(1)).toLowerCase(),wallet);
 const txdata=await provider.getTransaction(tx.txHash);
 assert(!txdata.data.includes(BigInt(id).toString(16).padStart(64,'0')));
 const receipt=await provider.getTransactionReceipt(tx.txHash);
 const logged=nft.interface.parseLog(receipt.logs.at(-1));
 assert.equal(logged.args.length,3);
 assert.equal(logged.name,'YapperMinted');assert(!JSON.stringify(receipt.logs).includes(v.voucher.passId.slice(2)));
 const report={wallet,equipped,txHash:tx.txHash,handle:marker,discordId:id,stats:{name:marker},imageBase64:'data:image/png;base64,'+Buffer.from(marker).toString('base64')};
 assert.equal((await call('mint',bob,report)).status,403);
 assert.equal((await call('mint',sid,{...report,equipped:{...equipped,bg:'base'}})).status,403);
 const results=await Promise.all(Array.from({length:6},()=>call('mint',sid,report)));
 console.log('Concurrent receipts',results.map(x=>x.status));
 assert.equal(results.filter(x=>x.status===201).length,1);
 assert(results.every(x=>x.ok));assert(!('existingMint' in await session()));
 try{
   Date.now=()=>(MINT_END+30)*1000;
   const restored=await call('mint',afterCutoffSession,report);
   assert.equal(restored.status,200);
   assert.equal((await restored.json()).mint.tokenId,1);
   console.log('UTC end checked: voucher expiry, no late wallet request, late receipt OK');
 }finally{Date.now=actualNow}
 const recover=async address=>(await (await call('receipt','',{wallet:address})).json()).mint;
 assert.equal((await recover(wallet)).tokenId,1);
 assert.equal(await recover(await owner.getAddress()),null);
 assert.equal((await call('mint',sid,{...body,wallet:await owner.getAddress()})).status,409);
 assert.equal((await session()).totalMints,1);assert.equal((await (await call('mint',sid,body)).json()).alreadyMinted,true);
 const row=await db.prepare('SELECT * FROM mint_receipts WHERE token=1').first();safe(row);
 assert(!row.payload.includes(sub));assert(!row.payload.includes(v.voucher.passId));assert.deepEqual(Object.keys(row).sort(),['payload','token','tx','wallet_key']);
 assert(!JSON.stringify(row).includes(wallet));assert(!JSON.stringify(row).includes(sub));
 assert.equal(row.wallet_key,walletReceiptKey({mintChainId:localId,contractAddress:nft.target,accountKey:env.ACCOUNT_KEY},wallet));
 assert(!(await kv.get('yappers:img:1')));
 const meta=await (await call('metadata/1')).json();assert.equal(meta.attributes.length,9);safe(meta);safe(await session());
 assert.equal((await call('mint',bob,body)).status,409);
 assert(!('existingMint' in await (await call('session',bob)).json()));
 assert(!('existingMint' in await (await call('session',again)).json()));
 console.log('Privacy, eligibility, browser wallet adapter, local receipt, concurrent D1 save and reload OK');
 global.fetch=actual;
 if(process.argv.includes('--smoke'))process.exitCode=0;else{ const decode=(s,p)=>{assert(s.startsWith(p));return Buffer.from(s.slice(p.length),'base64').toString()};
 const stats=[];
 const assetsByKey=new Map(all.map(a=>[[a.layerId,a.index,a.colorwayIndex].join(':'),read('onchain-art/'+a.file).toString('base64')]));
 const png=(key,layer,obj)=>obj[key]==='none'?'':assetsByKey.get([layer,TRAIT_LISTS[key].indexOf(obj[key]),key==='outfits'?TRAIT_LISTS.colorway.indexOf(obj.colorway):0].join(':'));
 function match(meta,obj,animated) {
   safe(meta);
   const svg=decode(meta.image,'data:image/svg+xml;base64,');
   safe(svg);
   assert.deepEqual(meta.attributes.map(a=>a.value),Object.keys(TRAIT_LISTS).map(k=>obj[k]));
   const list=['bg','aura','wearable','base','outfits','shoes','base','expressions','headwear'];
   const expected = list.map((k,i)=>png(k,[0,1,2,3,4,5,3,6,7][i],obj)).filter(Boolean);
   assert.deepEqual([...svg.matchAll(/data:image\/png;base64,([^"]+)/g)].map(m=>digest(m[1])),expected.map(m=>digest(m)));
   assert.deepEqual(Object.keys(meta).sort(),animated?['animation_url','attributes','description','image','name']:['attributes','description','image','name']);
   if(!animated)return {svg};
   const html=decode(meta.animation_url,'data:text/html;base64,');
   safe(html);assert(!html.includes(meta.image));assert(!/https?:\/\//i.test(html));
   const [look,bg,aura,face]=JSON.parse(html.split('<script id="look" type="application/json">')[1].split('</script>')[0]);
   assert.deepEqual(look,obj);
   assert.equal(digest(bg),digest(png('bg',0,obj)));
   assert.equal(digest(aura),digest(png('aura',1,obj)));
   assert.equal(digest(face),digest(png('expressions',12,obj)));
   return {svg,html};
 }
 const gasCap=ink?30_000_000:45_000_000;
 const minimal={...equipped,bg:'elysium',base:'butter',expressions:'chill',headwear:'none',outfits:'none',wearable:'none',shoes:'none',aura:'none'};
 const worst={};
 for(const [key,values] of Object.entries(TRAIT_LISTS)){
  if(key==='colorway')continue;
  const x=images.filter(i=>i.layer===key).sort((a,b)=>b.bytes-a.bytes)[0];
  worst[key]=values[x.index];if(key==='outfits')worst.colorway=TRAIT_LISTS.colorway[x.colorwayIndex];
 }
 for(const [i,obj] of [equipped,worst,{...equipped},minimal,{...worst}].entries()){
  const rare=i!==2&&i!==4;const packed=packTraitsUint64(obj,rare);let mintGas=Number(receipt.gasUsed);
  if(i){const expires=(await provider.getBlock('latest')).timestamp+600;
   const pass=E.hexlify(randomBytes(32));
   const media=compact?(await makeArchive(packed)).mediaRoot:null;
   const actor=await provider.getSigner(i+1);
   const hash=E.solidityPackedKeccak256(['uint256','address','address','uint256','uint256','bytes32','uint64','uint256',...(compact?['bytes32']:[])],[localId,nft.target,await actor.getAddress(),compact?3:2,await nft.minAccountAge(),pass,packed,expires,...(compact?[media]:[])]);
   const sig=await signer.signMessage(E.getBytes(hash));
   const issue=compact?nft.connect(actor).freeMintWithMedia(pass,packed,expires,media,sig):nft.connect(actor).freeMint(pass,packed,expires,sig);
   mintGas=Number((await (await issue).wait()).gasUsed)}
  const uri=await nft.tokenURI(i+1,{gasLimit:gasCap});
  const meta=JSON.parse(decode(uri,'data:application/json;base64,'));
  assert.equal(meta.name,'Onchain Wrapped #'+(i+1));
  assert.equal(uri,'data:application/json;base64,'+Buffer.from(decode(uri,'data:application/json;base64,')).toString('base64'));
  let portable=meta;
  if(compact){
    const archive=await makeArchive(packed);
    const {files,cid}=readArchive(archive.car);
    assert.equal(await folderCID(files),cid);
    assert.equal(meta.image,'ipfs://'+cid+'/image.svg');
    assert.equal(meta.animation_url,rare?'ipfs://'+cid+'/player.html':undefined);
    assert.equal(archive.mediaRoot,await nft.mediaRootOf(i+1));
    assert.equal(!!files['player.html'],rare);

    save(root+i+'.car',archive.car);
    portable={...meta,image:'data:image/svg+xml;base64,'+files['image.svg'].toString('base64')};
    if(rare)portable.animation_url='data:text/html;base64,'+files['player.html'].toString('base64');
    for(const [file,b] of Object.entries(files)){
      const ext=file.split('.')[1];assert.equal(digest(b),digest(read('artifacts/token3d/'+i+'.'+ext)),'Media mismatch: '+file);
    }
  }
  const {svg,html}=match(portable,obj,rare);
  if(!i){
    assert.equal(digest(JSON.stringify(meta)),digest(JSON.stringify(await (await call('metadata/1')).json())));
    const res=await call('nft-image/1.svg');assert.equal(res.status,200);assert.equal(digest(await res.text()),digest(svg));
  }
  if(!rare)assert.equal(digest(svg),digest(read(root+(i===2?0:1)+'.svg')));
  if(rare)save(root+i+'.html',html);
  save(root+i+'.svg',svg);
  save(root+['sample','heavy','normal','minimal','normal-heavy'][i]+'.json',JSON.stringify(meta));
  const gas=Number(await nft.tokenURI.estimateGas(i+1,{gasLimit:gasCap}));
  stats.push({obj,animated:rare,gas,mintGas,length:uri.length,sha256:digest(uri)});console.log('read',i,gas,uri.length,mintGas);
 }
 let matrix=null;
 if(!compact&&process.argv.includes('--matrix')){
    const {compareMatrix}=await import('./verify-media-matrix.mjs');
    matrix=await compareMatrix(renderer,equipped,match,gasCap);
    console.log('Matrix passed',matrix.count);
 }
 const firstURI=await nft.tokenURI(1,{gasLimit:gasCap});
 await (await nft.connect(user).transferFrom(wallet,await owner.getAddress(),1)).wait();
 assert.equal(digest(await nft.tokenURI(1,{gasLimit:gasCap})),digest(firstURI));
 if(process.argv.includes('--pages')){
    const {checkPagesMint}=await import('./check-pages-mint.mjs');
    await checkPagesMint({provider,nft,env,compact,root});
 }
 await (await nft.setMintOpen(false)).wait();assert.equal(await nft.mintOpen(),false);
 save(root+'verified.json',JSON.stringify({stats,matrix,closed:true,activationGas,batches:plan.batches.length,assets:plan.assets.length,ipfs:compact,simulatedPins:pinCount,transactions:plan.transactions,gasByAction:plan.gasByAction,manifest:digest(read(root+'unsigned.json')),gas:plan.gas,maxGas:plan.maxGas},null,2));
}}finally{global.fetch=actual;local.kill();await mf?.dispose()}
