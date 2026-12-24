// Read-only fee simulation. No wallet, signing, transaction submission or external uploads.
import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {ContractFactory,Interface,Transaction,getCreateAddress,formatEther,dataLength,id} from 'ethers';
const endpoints=['https://rpc-gel.inkonchain.com','https://rpc-qnd.inkonchain.com'];
const oracle='0x420000000000000000000000000000000000000F';
const abi=new Interface(['function getL1Fee(bytes) view returns(uint256)','function getOperatorFee(uint256) view returns(uint256)']);
const file=path=>JSON.parse(read(path,'utf8'));
const fx=file('artifacts/token3d/quote.json');
assert(Math.abs(Date.now()-Date.parse(fx.when))<1800000 && fx.usd>0,'First run node scripts/quote-ethereum.mjs');
async function call(endpoint,calls) {
 const body=calls.map(([method,params],i)=>({jsonrpc:'2.0',id:i+1,method,params}));
 const r=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(22000),redirect:'error'});
 if(!r.ok)throw Error('RPC '+r.status);
 const result=await r.json();
 return body.map(({id})=>{
  const item=result.find(t=>t.id===id);
  if(!item?.result)throw Error('Ink: '+(item?.error?.message||'Missing read response').slice(0,110));
  return item.result;
 });
}
const heads=await Promise.all(endpoints.map(async endpoint=>{
 const [chain,n,price,tip]=await call(endpoint,[['eth_chainId',[]],['eth_blockNumber',[]],['eth_gasPrice',[]],['eth_maxPriorityFeePerGas',[]]]);
 assert.equal(Number(chain),57073);
 return {endpoint,head:Number(n),price:Number(price),tip:Number(tip)};
}));
const block='0x'+(Math.min(...heads.map(h=>h.head))-3).toString(16);
const [[b],[mirror]]=await Promise.all(endpoints.map(url=>call(url,[['eth_getBlockByNumber',[block,false]]])));
assert.equal(b.hash,mirror.hash);
assert(Math.abs(Date.now()-Number(b.timestamp)*1000)<240000);
const tip=BigInt(Math.max(...heads.map(h=>h.tip))),base=BigInt(b.baseFeePerGas);
const fee=BigInt(Math.max(...heads.map(h=>h.price),Number(tip+base)));
const address=s=>'0x'+id('Ink estimate only: '+s).slice(-40);
const from=address('synthetic deployer'),signer=address('synthetic issuer');
const plans=async compact=>{
 const dir='artifacts/token3d'+(compact?'-compact':'')+'/';
 const p=file(dir+'unsigned.json'),v=file(dir+'verified.json');
 assert(v.closed && !p.open);
 assert.equal(v.manifest,createHash('sha256').update(read(dir+'unsigned.json')).digest('hex'));
 const records=[];
 function add(label,gas,to,data){
  const nonce=records.length,gasLimit=Math.ceil(gas*1.10);
  assert(gasLimit<=Number(b.gasLimit) && gasLimit<=16777216);
  const raw=Transaction.from({type:2,chainId:57073,nonce,to,data,value:0n,gasLimit,maxFeePerGas:2n*base+tip,maxPriorityFeePerGas:tip}).unsignedSerialized;
  records.push({label,nonce,raw,gas,bytes:dataLength(raw)});
  return getCreateAddress({from,nonce});
 }
 async function deploy(label,args){
  const {abi,bytecode}=p.contracts[label];
  const data=(await new ContractFactory(abi,bytecode).getDeployTransaction(...args)).data;
  return add(label,p.gasByAction[label],null,data);
 }
 const art=compact?null:await deploy('YappersArtStore',[]);
 const renderer=compact?null:await deploy('YappersRenderer',[art]);
 const contract=compact?'OnchainWrappedCompact':'DiscordYappers2026';
 const nft=await deploy(contract,compact?[signer]:[signer,'']);
 const coder=new Interface(p.contracts[contract].abi);
 for(const [i,batch] of p.batches.entries())add('art '+(i+1),batch.gas,art,batch.data);
 if(!compact)add('setRenderer',p.gasByAction.setRenderer,nft,coder.encodeFunctionData('setRenderer',[renderer]));
 assert.equal(records.length,v.transactions);
 assert.equal(records.reduce((n,t)=>n+t.gas,0),v.gas);
 add('open separately',v.activationGas,nft,coder.encodeFunctionData('setMintOpen',[true]));
 return {records,sha256:v.manifest};
};
function money(wei){
 const eth=formatEther(wei);
 return {eth,usd:+(Number(eth)*fx.usd).toFixed(7),brl:fx.brl?+(Number(eth)*fx.brl).toFixed(7):null};
}
async function quote(item,idx){
 const query=(method,arg)=>['eth_call',[{to:oracle,data:abi.encodeFunctionData(method,[arg])},block]];
 const reads=[query('getL1Fee',item.raw),query('getOperatorFee',item.gas)];
 let last;
 for(let n=0;n<3;n++){
  try{
   const [l1,op]=(await call(endpoints[(idx+n)%2],reads)).map(BigInt);
   assert(l1>0n);
   return {label:item.label,nonce:item.nonce,gas:item.gas,bytes:item.bytes,l1,op,execution:BigInt(item.gas)*fee};
  }catch(e){last=e;await new Promise(r=>setTimeout(r,500*(1+n)))}
 }
 throw last;
}
function summary(rows){
 const sum=k=>rows.reduce((n,t)=>n+t[k],0n);
 const execution=sum('execution'),l1=sum('l1'),operator=sum('op'),total=execution+l1+operator;
 return {transactions:rows.length,gas:rows.reduce((n,t)=>n+t.gas,0),execution:money(execution),l1:money(l1),operator:money(operator),total:money(total)};
}
async function report(compact){
 const {records,sha256}=await plans(compact),rows=[];
 for(let i=0;i<records.length;i+=2)rows.push(...await Promise.all(records.slice(i,i+2).map((t,j)=>quote(t,i+j))));
 const i=compact?0:3;
 assert.deepEqual(rows[i],await quote(records[i],i+1));
 return {sha256,deploy:summary(rows.slice(0,-1)),activation:summary(rows.slice(-1)),rows};
}
const full=await report(false),compact=await report(true);
const result={when:new Date().toISOString(),block:Number(block),blockTime:new Date(Number(b.timestamp)*1000).toISOString(),hash:b.hash,blockGasLimit:Number(b.gasLimit),heads,feeWei:fee,oracle,fxTime:fx.when,usd:fx.usd,brl:fx.brl,full,compact,
 scope:'Local EVM receipts; simulated unsigned envelopes with synthetic addresses and nonces. Ink gas price and L1 + operator oracle reads. No bridge, pinning, retries, user mints or optional freeze.'};
write('artifacts/token3d/ink-quote.json',JSON.stringify(result,(_,v)=>typeof v==='bigint'?v.toString():v,2)+'\n');
console.log(JSON.stringify({block:result.block,blockTime:result.blockTime,price:Number(fee),full:full.deploy,compact:compact.deploy,activation:full.activation.total}));
