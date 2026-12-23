import {spawn} from 'node:child_process';
import {readFileSync as read,writeFileSync as save,mkdirSync} from 'node:fs';
import {createHash,randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {ethers as E} from 'ethers';
import {getPlatformProxy} from 'wrangler';
import {subjectFor,mintPass,statsOnly,walletReceiptKey,walletCacheKey,openSession} from '../lib/privacy.mjs';
import {handleApiRequest as api} from '../lib/core.mjs';
import {packTraitsUint64,executeOnchainFreeMint,TRAIT_LISTS} from '../public/wallet.js';
const root='artifacts/rehearsal/';
mkdirSync(root,{recursive:true});
const digest=b=>createHash('sha256').update(b).digest('hex');
const json=f=>JSON.parse(read(f,'utf8'));
const port=21000+Math.floor(Math.random()*20000),url='http://127.0.0.1:'+port;
const local=spawn('anvil',['--host','127.0.0.1','--port',String(port),'--hardfork','cancun','--gas-limit','100000000000','--memory-limit','536870912','--silent'],{windowsHide:true,stdio:'ignore'});
let mf;
const actual=global.fetch;
try{
 await new Promise(r=>setTimeout(r,850));assert.equal(local.exitCode,null);
 const provider=new E.JsonRpcProvider(url,31337,{staticNetwork:true,cacheTimeout:-1});
 assert.equal(await provider.send('eth_chainId',[]),'0x7a69');
 assert.match(await provider.send('web3_clientVersion',[]),/anvil/i);
 const owner=await provider.getSigner(0),user=await provider.getSigner(1),signer=E.Wallet.createRandom();
 const wallet=(await user.getAddress()).toLowerCase();
 const plan={chain:1,open:false,mode:'compact relief',contracts:{},assets:[],configuration:['setRenderer(renderer)'],gas:0,maxGas:0};
 const record=r=>{plan.gas+=Number(r.gasUsed);plan.maxGas=Math.max(plan.maxGas,Number(r.gasUsed));assert(Number(r.gasUsed)<16000000)};
 async function deploy(name,args,template){
  const {abi,bytecode}=json('out/'+name+'.sol/'+name+'.json');
  const c=await new E.ContractFactory(abi,bytecode.object,owner).deploy(...args);
  record(await c.deploymentTransaction().wait());
  plan.contracts[name]={abi,bytecode:bytecode.object,args:template};
  return c
 }
 const art=await deploy('YappersArtStore',[],[]);
 const renderer=await deploy('YappersRenderer',[art.target],['$art']);
 const nft=await deploy('DiscordYappers2026',[signer.address,''],['$signer','']);
 assert.equal(await nft.mintOpen(),false);
 const images=json('onchain-art/manifest.json').images;
 for(const img of [...images,{file:'../scripts/relief.js',layerId:10,index:0,colorwayIndex:0}]){
  if(process.argv.includes("--smoke"))continue; const bytes=read('onchain-art/'+img.file),args=[img.layerId,img.index,img.colorwayIndex];
  const data=art.interface.encodeFunctionData('writeImage',[...args,bytes]);
  const r=await (await owner.sendTransaction({to:art.target,data,gasLimit:15000000})).wait();record(r);
  assert.equal(digest(E.getBytes(await art.readImage(...args))),digest(bytes));
  plan.assets.push({key:args,sha256:digest(bytes),gas:Number(r.gasUsed),data});
 }
 record(await (await nft.setRenderer(renderer.target)).wait());
 assert.equal(await nft.mintOpen(),false);
 if(plan.assets.length)save(root+'unsigned.json',JSON.stringify(plan));
 console.log('Verified writes',plan.assets.length,plan.gas,plan.maxGas);
 save(root+'wrangler.jsonc',JSON.stringify({name:'rehearse',compatibility_date:'2025-12-01',d1_databases:[{binding:'MINT_DB',database_name:'local',database_id:'local'}],kv_namespaces:[{binding:'YAPPERS_KV',id:'local'}]}));
 mf=await getPlatformProxy({configPath:root+'wrangler.jsonc',persist:false,remoteBindings:false});
 const {MINT_DB:db,YAPPERS_KV:kv}=mf.env;
 await db.exec(read('mint-schema.sql','utf8').trim());
 const env={ACCOUNT_KEY:randomBytes(32).toString('hex'),MINT_DB:db,YAPPERS_KV:kv,PUBLIC_URL:'https://example.test',DISCORD_CLIENT_ID:'local',DISCORD_CLIENT_SECRET:'local',SESSION_SECRET:randomBytes(32).toString('hex'),MINT_SIGNER_PRIVATE_KEY:signer.privateKey,CONTRACT_ADDRESS:nft.target,MINT_CHAIN_ID:'31337',RPC_URL:url};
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
 await (await nft.setMintOpen(true)).wait();
 assert.equal((await session()).web3.mintReady,false);
 env.MINT_ENABLED='true';
 assert.equal((await call('mint',young,body)).status,403);
 assert.equal((await call('mint',sid.slice(0,-5)+'00000',body)).status,401);
 assert.equal((await session()).web3.mintReady,true);
 assert.equal((await call('mint',sid,{...body,equipped:{...equipped,headwear:'crown'},nitro:true})).status,403);
 const prep=await call('mint',sid,body),v=await prep.json();
 assert.equal(prep.status,200,v.error);assert.equal(v.voucher.packedTraits,packTraitsUint64(equipped,true));
 safe(v);const v2=await (await call('mint',again,body)).json();
 assert.equal(v.voucher.passId,v2.voucher.passId);
 assert.notEqual(v.voucher.passId,'0x'+sub);
 assert.notEqual(v.voucher.passId,(await (await call('mint',bob,body)).json()).voucher.passId);
 assert.equal(v.voucher.passId,mintPass({accountKey:env.ACCOUNT_KEY,mintChainId:31337,contractAddress:nft.target},id));
 const browser={request:async({method,params=[]})=>{
  if(method==='eth_sendTransaction')return (await user.sendTransaction({to:params[0].to,data:params[0].data})).hash;
  return provider.send(method,params)
 }};
 const tx=await executeOnchainFreeMint({provider:browser,account:wallet,voucher:v.voucher,chainConfig:{chainId:31337}});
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
 const recover=async address=>(await (await call('receipt','',{wallet:address})).json()).mint;
 assert.equal((await recover(wallet)).tokenId,1);
 assert.equal(await recover(await owner.getAddress()),null);
 assert.equal((await call('mint',sid,{...body,wallet:await owner.getAddress()})).status,409);
 assert.equal((await session()).totalMints,1);assert.equal((await (await call('mint',sid,body)).json()).alreadyMinted,true);
 const row=await db.prepare('SELECT * FROM mint_receipts WHERE token=1').first();safe(row);
 assert(!row.payload.includes(sub));assert(!row.payload.includes(v.voucher.passId));assert.deepEqual(Object.keys(row).sort(),['payload','token','tx','wallet_key']);
 assert(!JSON.stringify(row).includes(wallet));assert(!JSON.stringify(row).includes(sub));
 assert.equal(row.wallet_key,walletReceiptKey({mintChainId:31337,contractAddress:nft.target,accountKey:env.ACCOUNT_KEY},wallet));
 assert(!(await kv.get('yappers:img:1')));
 const meta=await (await call('metadata/1')).json();assert.equal(meta.attributes.length,9);safe(meta);safe(await session());
 assert.equal((await call('mint',bob,body)).status,409);
 assert(!('existingMint' in await (await call('session',bob)).json()));
 assert(!('existingMint' in await (await call('session',again)).json()));
 console.log('Privacy, eligibility, browser wallet adapter, local receipt, concurrent D1 save and reload OK');
 global.fetch=actual;
 if(process.argv.includes('--smoke'))process.exitCode=0;else{ const decode=(s,p)=>{assert(s.startsWith(p));return Buffer.from(s.slice(p.length),'base64').toString()};
 const stats=[];
 const worst={};
 for(const [key,values] of Object.entries(TRAIT_LISTS)){
  if(key==='colorway')continue;
  const x=images.filter(i=>i.layer===key).sort((a,b)=>b.bytes-a.bytes)[0];
  worst[key]=values[x.index];if(key==='outfits')worst.colorway=TRAIT_LISTS.colorway[x.colorwayIndex];
 }
 for(const [i,obj] of [equipped,worst,{...equipped}].entries()){
  const packed=packTraitsUint64(obj,i<2);
  if(i){const expires=(await provider.getBlock('latest')).timestamp+600;
   const pass=E.hexlify(randomBytes(32));
   const hash=E.solidityPackedKeccak256(['uint256','address','address','uint256','uint256','bytes32','uint64','uint256'],[31337,nft.target,await (await provider.getSigner(i+1)).getAddress(),2,await nft.minAccountAge(),pass,packed,expires]);
   await (await nft.connect(await provider.getSigner(i+1)).freeMint(pass,packed,expires,await signer.signMessage(E.getBytes(hash)))).wait()}
  const uri=await nft.tokenURI(i+1,{gasLimit:300000000});
  const meta=JSON.parse(decode(uri,'data:application/json;base64,'));
  safe(meta);const svg=decode(meta.image,'data:image/svg+xml;base64,');safe(svg);assert.deepEqual(Object.keys(meta).sort(),(i===2?['attributes','description','image','name']:['animation_url','attributes','description','image','name']));if(!i){assert.deepEqual(meta.attributes,(await (await call('metadata/1')).json()).attributes)}
  if(i===2){assert(!meta.animation_url);assert.equal(svg,read(root+'0.svg','utf8'));console.log('Normal token image only',uri.length);continue}
  if(!i)save(root+'sample.json',JSON.stringify(meta));
  const html=decode(meta.animation_url,'data:text/html;base64,');
  safe(html);assert.equal(meta.attributes.length,9);assert(html.includes(meta.image));assert.equal((svg.match(/data:image\/png/g)||[]).length,9);
  save(root+i+'.html',html);save(root+i+'.svg',svg);
  const gas=Number(await nft.tokenURI.estimateGas(i+1,{gasLimit:300000000}));
  stats.push({obj,gas,length:uri.length});console.log('read',i,gas,uri.length);
 }
 save(root+'verified.json',JSON.stringify({stats,manifest:digest(read(root+'unsigned.json')),gas:plan.gas,maxGas:plan.maxGas},null,2));
}}finally{global.fetch=actual;local.kill();await mf?.dispose()}
