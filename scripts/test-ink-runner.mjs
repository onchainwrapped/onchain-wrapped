// Loopback-only end-to-end test with fresh throwaway accounts. No public send path.
import {spawn} from 'node:child_process';
import {historyFixture} from './ink-fixture.mjs';
import {makeCreatorPlan,validateCreator,registry,registryHash} from './ink-creator.mjs';
const creator=process.argv.includes('--creator');
import {once} from 'node:events';
import {mkdtempSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {Wallet,Transaction,toBeHex,parseEther,keccak256} from 'ethers';
import {makePlan,validate,artAPI} from './ink-plan.mjs';
import {client,sleep} from './ink-network.mjs';
import {runBatch,review} from './ink-runner.mjs';
const port=22000+Math.floor(Math.random()*18000);
const url='http://127.0.0.1:'+port;
const server=spawn('anvil',['--host','127.0.0.1','--port',String(port),'--chain-id','57073','--network','optimism','--gas-limit','30000000',
 '--block-base-fee-per-gas','1000000','--gas-price','1000000','--memory-limit','536870912','--silent'],{windowsHide:true,stdio:'ignore'});
async function local(method,params=[]){
 assert(server.exitCode===null&&server.pid);
 const res=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),headers:{'content-type':'application/json'},
  body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
 const {result,error}=await res.json();
 if(error)throw Error(method+' '+error.code+' '+String(error.message).slice(0,90));
 return result;
}
try{
 for(let i=0;i<45;i++){try{await local('eth_chainId');break}catch{await sleep(100)}}
 assert.match(await local('web3_clientVersion'),/anvil/i);
 const owner=Wallet.createRandom(),issuer=Wallet.createRandom(),plan=(creator?historyFixture:makePlan)(owner.address,issuer.address),sha=validate(plan);
 const dir=mkdtempSync(join(tmpdir(),'ink-closed-test-'));
 const rpc=client(url);
 const larger=process.argv.includes('--optional-limit');
 let badChain=false,high=false,badSigner=false;
 const make=()=>({one:rpc.one,batch:async q=>{
  // Anvil has no live L1 pricing contract. Feed deterministic OP quotes and tips only.
  if(q[0][0]==='eth_call'&&q[0][1][0].to==='0x420000000000000000000000000000000000000F')return [toBeHex(1000000000n,32),toBeHex(0,32),toBeHex(0,32)];
  const result=await rpc.batch(q);
  if(creator)q.forEach(([m,a],i)=>{if(m==='eth_call'&&a[0].to===registry&&a[0].data.startsWith('0x3cda743a'))result[i]=toBeHex(1,32)});
  return q.map(([m],i)=>m==='eth_gasPrice'?high?'0x3b9aca00':larger?'0xe4e1c0':'0x1e8480':m==='eth_maxPriorityFeePerGas'?'0xf4240':badChain&&m==='eth_chainId'?'0x1':result[i]);
 }});
 // Preserve the live registry bytecode. Its lists need a real fork for the authorization test.
 if(creator){
   const code=readFileSync('artifacts/ink-royalties/registry.hex','utf8').trim();
   assert.equal(keccak256(code),registryHash);
   await local('anvil_setCode',[registry,code]);
 }
 const net={clients:[make(),make()],issuer:async()=>badSigner?owner.address:issuer.address,confirmations:0};
 const sent=[],saved=[],signed=[];
 let cutBefore=true,cutAfter=true;
 const signer={address:owner.address,signTransaction:async tx=>{const raw=await owner.signTransaction(tx);signed.push(keccak256(raw));return raw}};
 async function send(raw){
  const tx=Transaction.from(raw);
  assert.equal(tx.from,owner.address);assert.equal(tx.value,0n);assert.equal(tx.chainId,57073n);assert.equal(tx.nonce,sent.length);
  if(tx.nonce===4&&cutBefore){cutBefore=false;throw Error('simulated loss before send')}
  const h=await local('eth_sendRawTransaction',[raw]);sent.push(h);
  if(tx.nonce===9&&cutAfter){cutAfter=false;throw Error('simulated loss after send')}
  return h;
 }
 const start=(overrides={})=>runBatch({plan,sha,net,dir,signer,send,progress:p=>saved.push(p.completed),limit:parseEther(larger?'0.008':'0.006'),...overrides});
 await assert.rejects(start({net:{...net,confirmations:1}}),/original mainnet release superseded/);
 assert.equal(signed.length,0);
 const mutation=(fn,why)=>{const bad=structuredClone(plan);fn(bad);assert.throws(()=>validate(bad),why)};
 mutation(p=>p.rows[12].value='1',/value/);
 mutation(p=>p.rows[35].data='0x',/final action/);
 mutation(p=>p.rows[0].data+='00',/constructor/);
 mutation(p=>p.rows[4].data+='00',/art transactions/);
 mutation(p=>p.rows[2].nonce=3,/nonce/);
 mutation(p=>p.issuer=p.owner,/roles/);
 await assert.rejects(start({limit:parseEther('0.009')}),/unknown fee limit/);
 await assert.rejects(start({signer:issuer}),/account/);
 await assert.rejects(start({sha:'bad'}),/digest/);
 badChain=true;await assert.rejects(start(),/wrong chain/);badChain=false;
 badSigner=true;await assert.rejects(start(),/signer changed/);badSigner=false;
 await assert.rejects(start(),/balance below/);
 await local('anvil_setBalance',[owner.address,'0x'+parseEther(larger?'0.008':'0.006').toString(16)]);
 if(larger)await assert.rejects(start({limit:parseEther('0.006')}),/above limit/);
 high=true;await assert.rejects(start(),/above limit/);
 await assert.rejects(start({limit:parseEther('0.008')}),/above limit/);high=false;
 await local('anvil_setNonce',[owner.address,'0x1']);await assert.rejects(start(),/nonce/);await local('anvil_setNonce',[owner.address,'0x0']);
 assert.equal(signed.length,0);
 await local('anvil_setBalance',[owner.address,'0x'+parseEther(larger?'0.000012':'0.000002').toString(16)]);
 await assert.rejects(start(),/insufficient balance/);
 assert.equal(sent.length,1);
 console.log('Partial funding stopped after one confirmed step');
 await local('anvil_setBalance',[owner.address,'0x'+parseEther(larger?'0.008':'0.006').toString(16)]);
 console.log('Negative checks OK. Wrong role, network, nonce, digest, payload, issuer, gas and balance blocked.');
 await assert.rejects(start(),/simulated loss before/);
 assert.equal(sent.length,4);assert.equal(signed.length,5);
 console.log('Interrupted before broadcast of 5, restarting');
 await assert.rejects(start(),/simulated loss after/);
 assert.equal(sent.length,10);assert.equal(signed[4],signed[5]);
 console.log('Response lost after broadcast of 10, verifying receipts');
 const pre=await review(plan,sha,net,dir);
 assert.equal(pre.completed,10);assert.equal(pre.pending.length,1);
 if(creator){
  await assert.rejects(start({progress:r=>{if(r.completed===27)throw Error('checkpoint 27')}}),/checkpoint 27/);
  assert.equal(sent.length,27);
  const bytes=JSON.parse(readFileSync('out/OnchainWrappedInk.sol/OnchainWrappedInk.json')).bytecode.object;
  net.priorityCap=100000n;
  const next=makeCreatorPlan(plan,bytes,Number(process.env.OW_TEST_BPS||1000)),newSha=validateCreator(next);
  const newDir=mkdtempSync(join(tmpdir(),'ink-creator-test-'));
  for(const file of readdirSync(dir))if(file!=='release.json')writeFileSync(join(newDir,file),readFileSync(join(dir,file)),{flag:'wx'});
  writeFileSync(join(newDir,'release.json'),JSON.stringify({chain:next.chainId,owner:next.owner,sha:newSha}),{flag:'wx'});
  const continueBatch=(opts={})=>start({plan:next,sha:newSha,dir:newDir,...opts});
  for(const change of [b=>b.rows[27].data+='00',b=>b.rows[30].value='1',b=>b.beneficiary=b.owner,b=>b.rows[36].to=b.addresses[2],b=>b.rows[36].data='0x',b=>b.rows[34].nonce=88,b=>b.bps=750]){
    const bad=structuredClone(next);change(bad);assert.throws(()=>validateCreator(bad));
  }
  await assert.rejects(continueBatch({authorizeOpening:async()=>false}),/opening not authorized/);
  assert.equal(sent.length,36);
  assert.equal(await local('eth_call',[{to:next.collection,data:'0x'+(await import('ethers')).id('mintOpen()').slice(2,10)},'latest']),toBeHex(0,32));
  const final=await continueBatch({authorizeOpening:async()=>true});
  assert.equal(final.completed,37);assert.equal(final.closed,false);
  assert.equal(sent.length,37);assert.equal(new Set(sent).size,37);
  const repeated=await continueBatch();assert.equal(repeated.used,final.used);assert.equal(sent.length,37);
  console.log('Creator continuation OK. 27 carried over, 1 new contract, 8 art writes, 253 checked, 5 media proofs. Opening denied until approved. 37 unique sends. Local only.');
 }else{
 const result=await start();
 assert.equal(result.completed,36);assert.equal(result.closed,true);assert.equal(result.assets,253);
 assert.equal(new Set(sent).size,36);assert.equal(sent.length,36);assert.equal(signed.length,37);
 assert.equal(Number(await local('eth_getTransactionCount',[owner.address,'latest'])),36);
 const done=await start();assert.equal(done.used,result.used);assert.equal(sent.length,36);assert.equal(signed.length,37);
 const files=readdirSync(dir);assert.equal(files.length,73);
 for(const file of files){
  const json=readFileSync(join(dir,file),'utf8');
  assert(!json.includes(owner.privateKey.slice(2)));assert(!/0x[0-9a-fA-F]{66,}/.test(json));
 }
 console.log('36 confirmed once, 253 files, 5 tokenURI digests, zero attached ETH, mint closed. Restart OK.');
 // Verify a changed asset would stop finalization, even with all other reads unchanged.
 const snap=await local('evm_snapshot');
 const bad=make();
 bad.batch=async q=>{
  const res=await net.clients[0].batch(q);
  if(q[0][0]==='eth_call'&&q[0][1][0].data.startsWith(artAPI.getFunction('readImage').selector))res[0]=artAPI.encodeFunctionResult('readImage',['0x1234']);
  return res;
 };
 await assert.rejects(review(plan,sha,{...net,clients:[bad,make()]},dir),/stored media changed/);
 await local('evm_revert',[snap]);
 const f=join(dir,'07-confirmed.json'),receipt=JSON.parse(readFileSync(f));
 writeFileSync(f,JSON.stringify({...receipt,wei:'0'}));
 await assert.rejects(start(),/saved receipt/);
 assert.equal(sent.length,36);
 console.log('Changed asset and altered journal rejected.');
 writeFileSync('artifacts/ink-ready/recovery'+(larger?'-optional':'')+'.json',JSON.stringify({test:'isolated local Ink simulation',transactions:sent.length,confirmed:result.completed,unique:new Set(sent).size,assets:result.assets,mediaDigests:5,
  retriesBeforeSend:1,receiptLostAfterSend:1,duplicateBroadcasts:0,closed:true,checkedAt:new Date().toISOString()},null,2));
 }
}finally{
 if(server.exitCode===null){const done=once(server,'exit');server.kill();await done}
}
