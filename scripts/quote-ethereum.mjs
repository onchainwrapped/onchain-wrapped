// Read-only quote. No wallet, signer, RPC environment, transaction or upload.
import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {formatEther,formatUnits} from 'ethers';
const dir='artifacts/token3d/';
const dir2='artifacts/token3d-compact/';
const file=p=>JSON.parse(read(p,'utf8'));
const providers=['https://ethereum-rpc.publicnode.com','https://eth.drpc.org','https://eth.llamarpc.com'];
async function json(url,init) {
  const res=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(9000)});
  if(!res.ok)throw Error('HTTP '+res.status);
  return res.json();
}
async function network(rpc) {
  const calls=[['eth_chainId',[]],['eth_getBlockByNumber',['latest',false]],['eth_gasPrice',[]]];
  const batch=calls.map(([method,params],i)=>({jsonrpc:'2.0',id:i+1,method,params}));
  const answers=await json(rpc,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(batch)});
  const [id,b,fee]=batch.map(x=>answers.find(y=>x.id===y.id).result);
  assert.equal(Number(id),1);
  const timestamp=Number(b.timestamp)*1000;
  assert(Math.abs(Date.now()-timestamp)<300000);
  assert(BigInt(fee)>0n&&BigInt(b.baseFeePerGas)>0n);
  return {rpc,chainId:1,block:Number(b.number),blockTime:new Date(timestamp).toISOString(),blockHash:b.hash,
    blockGasLimit:Number(b.gasLimit),baseWei:Number(b.baseFeePerGas),suggestedWei:Number(fee)};
}
const readNetwork=async()=>{
 const results=(await Promise.allSettled(providers.slice(0,2).map(network))).filter(r=>r.status==='fulfilled').map(r=>r.value);
 if(!results.length)results.push(await network(providers[2]));
 return results;
};
const [networks,brl,prices]=await Promise.all([readNetwork(),
 json('https://api.coinbase.com/v2/prices/ETH-BRL/spot').then(x=>x.data.currency==='BRL'&&Number(x.data.amount)>0?Number(x.data.amount):null).catch(()=>null),Promise.allSettled([
 json('https://api.coinbase.com/v2/prices/ETH-USD/spot').then(x=>({provider:'Coinbase',usd:Number(x.data.amount)})),
 json('https://api.kraken.com/0/public/Ticker?pair=ETHUSD').then(x=>({provider:'Kraken',usd:Number(Object.values(x.result)[0].c[0])}))
])]);
const sources=prices.filter(v=>v.status==='fulfilled').map(v=>v.value).filter(x=>x.usd>0&&Number.isFinite(x.usd));
assert(sources.length,'ETH/USD unavailable');
const usd=sources[0].usd;
if(sources[1])assert(Math.abs(usd-sources[1].usd)/usd<0.04,'Check spot prices');
const fee=Math.max(...networks.map(n=>Math.max(n.baseWei,n.suggestedWei)));
const quote=(gas,wei=fee)=>{
 const eth=formatEther(BigInt(gas)*BigInt(wei));
 return {gas,eth,brl:brl?Number((Number(eth)*brl).toFixed(5)):null,usd:Number((Number(eth)*usd).toFixed(5))};
};
const edition=p=>{
 const v=file(p+'verified.json');
 assert(v.closed && file(p+'unsigned.json').open===false);
 assert.equal(v.manifest,createHash('sha256').update(read(p+'unsigned.json')).digest('hex'));
 assert.equal(v.gas,Object.values(v.gasByAction).reduce((a,b)=>a+b,0));
 const mint=v.stats.map(x=>x.mintGas);
 return {transactions:v.transactions,deploy:quote(v.gas),deploymentPlanSha256:v.manifest,
   openSeparately:quote(v.activationGas),mintMin:quote(Math.min(...mint)),mintMax:quote(Math.max(...mint)),
   maxTransactionGas:v.maxGas,gasForFiveDollarsGwei:5e9/(usd*v.gas),
   table:[0.05,0.1,0.5,1,2,5].map(gwei=>({gwei,...quote(v.gas,Math.round(gwei*1e9))}))};
};
const full=edition(dir),compact=edition(dir2);
const report={when:new Date().toISOString(),sources,networks,usd,brl,feeWei:fee,feeGwei:formatUnits(BigInt(fee),9),
  compact,full,gasSavingPercent:(1-compact.deploy.gas/full.deploy.gas)*100,
  scope:'Ethereum L1. Local Anvil Osaka receipts and current public fee suggestions. Activation, user mints and storage subscriptions excluded from deployment.'};
write(dir+'quote.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,compact:{...compact,table:undefined},full:{...full,table:undefined}}));
