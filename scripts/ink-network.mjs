// The public RPC clients expose reads only. A separate, explicitly authorized
// session can supply a sender. RPC responses are never printed verbatim.
import {getAddress,Interface,Transaction,toQuantity,formatEther} from 'ethers';
import {check,END,NETWORK,LIMIT} from './ink-plan.mjs';
export const urls=['https://rpc-gel.inkonchain.com','https://rpc-qnd.inkonchain.com'];
const hosts=['https://onchainwrapped.pages.dev','https://discord-yappers-2026.pages.dev'];
const allowed=new Set(['eth_getTransactionCount','eth_chainId','eth_blockNumber','eth_getBlockByNumber','eth_gasPrice',
 'eth_maxPriorityFeePerGas','eth_getBalance','eth_getCode','eth_getTransactionReceipt','eth_getTransactionByHash','eth_call','eth_estimateGas']);
export const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export function client(url){
 check(urls.includes(url)||/^http:\/\/127\.0\.0\.1:[0-9]+$/.test(url),'endpoint denied');
 const batch=async queries=>{
  check(queries.length>0&&queries.length<=24&&queries.every(([name])=>allowed.has(name)),'read method denied');
  const body=JSON.stringify(queries.map(([method,params=[]],i)=>({id:i+1,jsonrpc:'2.0',method,params})));
  for(let n=0;n<3;n++){
   try{
    const res=await fetch(url,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body,signal:AbortSignal.timeout(20000)});
    check(res.ok,'RPC unavailable');
    const data=await res.json();
    check(Array.isArray(data)&&data.length===queries.length,'incomplete RPC response');
    return queries.map(([name],i)=>{
     const x=data.find(v=>v.id===i+1);
     check(x&&'result' in x&&!x.error,'read failed for '+name);
     return x.result;
    });
   }catch(e){if(n===2)throw new Error('read unavailable: '+queries[0][0]);await sleep(500*(n+1))}
  }
 };
 return {batch,one:async(method,params=[])=>(await batch([[method,params]]))[0]};
}
export async function issuerFromSites(){
 const addresses=await Promise.all(hosts.map(async host=>{
  const response=await fetch(host+'/api/health',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
  check(response.ok,'site unavailable');
  const h=await response.json(),w=h.web3;
  check(h.ok&&h.durableStorage===true&&h.mintStorage==='D1'&&h.oauthConfigured===true&&h.totalMints===0,'site configuration changed');
  check(w.chainId===NETWORK&&w.chainName==='Ink'&&w.mintReady===false&&w.mintMode==='closed'&&w.contractAddress===''&&
    w.mintEndsAt===END&&!w.mintEnded&&w.mediaMode==='onchain'&&Math.abs(w.serverTimeMs-Date.now())<120000,'site no longer staged');
  return getAddress(h.voucherSigner);
 }));
 check(addresses[0]===addresses[1],'inconsistent public issuer');
 return addresses[0];
}
export function publicReads(){
 return {clients:urls.map(client),issuer:issuerFromSites};
}
export async function head(net){
 for(let attempt=0;;attempt++){
  try{return await agreedHead(net)}
  catch(e){if(attempt>=2||e.message!=='block mismatch')throw e;await sleep(1000)}
 }
}
async function agreedHead(net){
 const pair=await Promise.all(net.clients.map(c=>c.batch([['eth_chainId'],['eth_blockNumber'],['eth_gasPrice'],['eth_maxPriorityFeePerGas']])));
 check(pair.length===2&&pair.every(v=>Number(v[0])===NETWORK),'wrong chain');
 const latest=Math.min(...pair.map(v=>Number(v[1])));
 // Compare a common recent block instead of racing the two RPC heads.
 const number=net.confirmations===0?latest:Math.max(0,latest-2);
 check(Number.isSafeInteger(number)&&number>=0&&Math.abs(Number(pair[0][1])-Number(pair[1][1]))<=16,'nodes out of sync');
 const tag=toQuantity(number),blocks=await Promise.all(net.clients.map(c=>c.one('eth_getBlockByNumber',[tag,false])));
 const block=blocks[0];
 check(block?.hash&&block.hash===blocks[1]?.hash&&Number(block.number)===number,'block mismatch');
 check(Math.abs(Number(block.timestamp)*1000-Date.now())<120000&&Number(block.timestamp)<END&&Date.now()<END*1000,'stale chain or deadline reached');
 check(Number(block.gasLimit)>=16777216,'block size changed');
 const high=(a,b)=>a>b?a:b;
 const suggested=high(...pair.map(v=>BigInt(v[3]))),base=BigInt(block.baseFeePerGas);
 // Only the reviewed Ink continuation elects a lower priority fee. Keep the
 // base fee headroom and receipt bounds even when the tip is capped.
 const economy=net.priorityCap===100000n;
 const tip=economy&&suggested>net.priorityCap?net.priorityCap:suggested;
 const price=economy?base+tip:high(high(...pair.map(v=>BigInt(v[2]))),base+tip);
 const max=high(price,base*11n/10n+tip);
 check(price>0n&&price>=tip&&tip>=0n,'invalid network fee');
 return {tag,number,time:Number(block.timestamp),hash:block.hash,price,max,tip,base};
}
const oracle='0x420000000000000000000000000000000000000F';
const abi=new Interface(['function getL1Fee(bytes) view returns(uint256)','function getOperatorFee(uint256) view returns(uint256)']);
export function txFor(row,fee){
 return {chainId:NETWORK,type:2,to:row.to,data:row.data,value:0n,nonce:row.nonce,gasLimit:BigInt(row.gasLimit),
  maxPriorityFeePerGas:BigInt(fee.tip),maxFeePerGas:BigInt(fee.max)};
}
export async function dataFee(client,row,fee,tag){
 const unsigned=Transaction.from(txFor(row,fee)).unsignedSerialized;
 const read=(method,arg)=>['eth_call',[{to:oracle,data:abi.encodeFunctionData(method,[arg])},tag]];
 const [l1,op,maxOp]=(await client.batch([read('getL1Fee',unsigned),read('getOperatorFee',row.gas),read('getOperatorFee',row.gasLimit)])).map(BigInt);
 check(l1>0n&&op>=0n&&maxOp>=op,'invalid oracle response');
 return {l1,op,maxOp};
}
export function projection(rows,fees,state,used=0n){
 const total=k=>fees.reduce((s,f)=>s+f[k],0n);
 const gas=rows.reduce((s,r)=>s+BigInt(r.gas),0n),l1=total('l1'),operator=total('op');
 const execution=gas*state.price,estimate=execution+l1+operator;
 return {gas,execution,l1,operator,estimate,projected:used+estimate,exceeds:used+estimate>LIMIT};
}
export async function quote(plan,net,start=0,used=0n){
 const state=await head(net),rows=plan.rows.slice(start),fees=[];
 for(let i=0;i<rows.length;i+=2){
  fees.push(...await Promise.all(rows.slice(i,i+2).map((row,j)=>dataFee(net.clients[j],row,state,state.tag))));
 }
 if(rows.length){
  const i=Math.min(3,rows.length-1),second=await dataFee(net.clients[1-(i%2)],rows[i],state,state.tag);
  check(second.l1===fees[i].l1&&second.op===fees[i].op&&second.maxOp===fees[i].maxOp,'fee oracle disagreement');
 }
 return {state,fees,...projection(rows,fees,state,used)};
}
export async function accounts(plan,net,expected,tag='latest'){
 const all=await Promise.all(net.clients.map(c=>c.batch([
  ['eth_getTransactionCount',[plan.owner,'latest']],['eth_getTransactionCount',[plan.owner,'pending']],
  ['eth_getBalance',[plan.owner,tag]],['eth_getCode',[plan.owner,'latest']],
  ...plan.addresses.map(a=>['eth_getCode',[a,'latest']])
 ])));
 check(all.every(a=>Number(a[0])===expected&&Number(a[1])===expected),'unexpected nonce or transaction pending');
 check(all.every(a=>a[3]==='0x'),'not an undelegated deployer');
 const codes=all[0].slice(4);
 check(codes.every((code,i)=>code===all[1][4+i]&&(i<expected?code!=='0x':code==='0x')),'unexpected deployment state');
 return {codes,balance:all.reduce((b,a)=>BigInt(a[2])<b?BigInt(a[2]):b,BigInt(all[0][2]))};
}
export function publicCost(q){
 return {chainId:NETWORK,block:q.state.number,blockHash:q.state.hash,utc:new Date(q.state.time*1000).toISOString(),
  remainingTransactions:q.fees.length,gas:q.gas.toString(),priceWei:String(q.state.price),
  execution:formatEther(q.execution),l1:formatEther(q.l1),operator:formatEther(q.operator),eth:formatEther(q.projected),cap:formatEther(LIMIT),overCap:q.exceeds};
}
