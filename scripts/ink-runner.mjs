// The runner never obtains a private key. Sending requires both an explicitly
// supplied signer and a separate transport. A dry review cannot send anything.
import {existsSync,mkdirSync,readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {keccak256,Transaction,toQuantity,getAddress} from 'ethers';
import {LIMIT,OPTIONAL_LIMIT,END,check,validate} from './ink-plan.mjs';
import {head,quote,txFor,dataFee,sleep,projection} from './ink-network.mjs';
import {checkState,checkFiles,verifyInclusion} from './ink-verify.mjs';

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function save(file,data){
 // Fail closed on partial writes and competing attempts, never overwrite a receipt.
 writeFileSync(file,JSON.stringify(data)+'\n',{flag:'wx',flush:true,mode:0o600});
}
function records(dir){
 const path=(i,kind)=>join(dir,String(i+1).padStart(2,'0')+'-'+kind+'.json');
 const get=(i,kind)=>existsSync(path(i,kind))?JSON.parse(readFileSync(path(i,kind))):null;
 return {get,put:(i,kind,data)=>save(path(i,kind),data)};
}
async function attest(plan,net,row,intent,wait){
 const deadline=Date.now()+(wait?120000:0);
 while(true){
  const results=await Promise.all(net.clients.map(c=>c.batch([
   ['eth_getTransactionByHash',[intent.hash]],['eth_getTransactionReceipt',[intent.hash]],['eth_blockNumber']
  ])));
  if(results.every(([tx,r,block])=>tx?.blockHash&&r?.blockHash&&Number(block)>=Number(r.blockNumber)+(net.confirmations??1))){
   const views=results.map(([tx,r])=>verifyInclusion(plan,row,intent,tx,r));
   check(same(views[0],views[1]),'receipts differ');
   return views[0];
  }
  if(!wait&&results.every(([t,r])=>!t&&!r))return null;
  check(wait&&Date.now()<deadline,'awaiting confirmation. Review again before continuing');
  await sleep(net.confirmations===0?80:1400);
 }
}
async function inspect(plan,net,log,sha){
 let completed=0,used=0n,interrupted=null,receipts=[];
 const pending=[];
 for(const row of plan.rows){
  const i=row.nonce,intent=log.get(i,'intent'),receipt=log.get(i,'confirmed');
  if(!intent){check(!receipt,'missing intent');continue}
  check(i===completed&&!interrupted&&intent.plan===sha&&intent.nonce===i&&/^0x[0-9a-f]{64}$/.test(intent.hash),'invalid journal sequence');
  const proof=await attest(plan,net,row,intent,!!receipt);
  if(!proof){check(!receipt,'network history changed');interrupted=intent;continue}
  if(receipt)check(same(receipt,proof),'saved receipt no longer matches');
  else pending.push({i,proof});
  receipts.push(proof);used+=BigInt(proof.wei);completed++;
 }
 const balance=await checkState(plan,net,completed);
 return {completed,used,interrupted,receipts,balance,pending};
}
function journal(plan,dir,sha){
 const meta={chain:plan.chainId,owner:plan.owner,sha};
 const file=join(dir,'release.json');
 if(existsSync(file))check(same(JSON.parse(readFileSync(file)),meta),'journal belongs to another release');
 else if(existsSync(dir))check(readdirSync(dir).length===0,'missing journal header');
 return {meta,file,log:records(dir)};
}
export async function review(plan,expectedDigest,net,dir){
 const sha=validate(plan);
 check(sha===expectedDigest,'release digest mismatch');
 await head(net);
 check(await net.issuer()===plan.issuer,'authorization signer changed');
 const j=journal(plan,dir,sha),state=await inspect(plan,net,j.log,sha);
 if(state.completed===36)await checkFiles(plan,net);
 const cost=await quote(plan,net,state.completed,state.used);
 return {...state,cost,sha};
}
function requireBudget(state,limit){
 check(state.cost.projected<=limit,'estimated total above limit');
 check(state.balance>=state.cost.estimate,'balance below estimate');
}
async function feeGuard(plan,net,row,used,balance,prior,previous,limit){
 const h=await head(net);
 const fee=prior??h;
 check(BigInt(fee.max)>=h.base+BigInt(fee.tip)&&BigInt(fee.tip)>=0n,'pending fee below current base');
 const reads=await Promise.all(net.clients.map(c=>dataFee(c,row,fee,h.tag)));
 check(same(Object.values(reads[0]).map(String),Object.values(reads[1]).map(String)),'current oracle disagreement');
 const {l1,maxOp}=reads[0];
 const reserve=BigInt(row.gasLimit)*BigInt(fee.max)+2n*l1+maxOp;
 const all=previous.fees.slice(row.nonce-previous.start);
 all[0]=reads[0];
 const now=projection(plan.rows.slice(row.nonce),all,h,used);
 check(now.projected<=limit&&used+reserve<=limit,'fee protection stopped the batch');
 check(balance>=reserve&&balance>=now.estimate,'insufficient balance');
 const call={from:plan.owner,...row.to&&{to:row.to},data:row.data,value:'0x0',gas:toQuantity(row.gasLimit)};
 const estimate=await net.clients[0].one('eth_estimateGas',[call]);
 check(Number(estimate)>0&&Number(estimate)<=row.gasLimit,'unexpected execution gas');
 check(Date.now()/1000<END&&Math.abs(Date.now()/1000-h.time)<90,'estimate expired');
 return {max:String(fee.max),tip:String(fee.tip),maxOp:String(maxOp),reservedL1:String(l1*2n)};
}
export async function runBatch({plan,sha,net,dir,signer,send,progress=()=>{},limit=LIMIT}){
 check(limit===LIMIT||limit===OPTIONAL_LIMIT,'unknown fee limit');
 check(getAddress(signer.address)===plan.owner&&typeof send==='function','unexpected authorized account');
 const state=await review(plan,sha,net,dir);
 requireBudget(state,limit);
 const j=journal(plan,dir,sha);
 mkdirSync(dir,{recursive:true,mode:0o700});
 if(!existsSync(j.file))save(j.file,j.meta);
 for(const p of state.pending)j.log.put(p.i,'confirmed',p.proof);
 let used=state.used,prior=state.interrupted,cost={...state.cost,start:state.completed};
 for(const row of plan.rows.slice(state.completed)){
  const i=row.nonce;
  if(i===35)await checkFiles(plan,net);
  if(i===35||i===3||Date.now()/1000-cost.state.time>90){
   check(await net.issuer()===plan.issuer,'site configuration changed');
   cost={...await quote(plan,net,i,used),start:i};
  }
  const balance=await checkState(plan,net,i);
  const fee=await feeGuard(plan,net,row,used,balance,prior,cost,limit);
  const request=txFor(row,fee);
  const raw=await signer.signTransaction(request),tx=Transaction.from(raw);
  check(tx.from===plan.owner&&tx.unsignedSerialized===Transaction.from(request).unsignedSerialized,'signature or payload mismatch');
  const hash=keccak256(raw),intent=prior??{plan:sha,nonce:i,hash,...fee};
  check(hash===intent.hash,'interrupted payload changed. Cannot send');
  if(!prior)j.log.put(i,'intent',intent);
  check(Date.now()<END*1000,'window elapsed');
  check(await send(raw)===hash,'RPC returned another hash');
  const receipt=await attest(plan,net,row,intent,true);
  j.log.put(i,'confirmed',receipt);
  used+=BigInt(receipt.wei);
  prior=null;
  progress({completed:i+1,hash,used});
  check(used<=limit,'total receipt fees exceeded the projection limit');
 }
 await checkState(plan,net,36);
 if(state.completed!==36)await checkFiles(plan,net);
 return {completed:36,assets:plan.assets.length,used,closed:true};
}
