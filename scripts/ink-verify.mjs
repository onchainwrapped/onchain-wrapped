import {getAddress,getBytes,keccak256,ZeroAddress} from 'ethers';
import {check,artAPI,renderAPI,nftAPI,digest,samplePacked,END,NETWORK} from './ink-plan.mjs';
import {checkCreator,checkCreatorLogs} from './ink-creator.mjs';
import {accounts} from './ink-network.mjs';

const read=(to,api,name,args=[],tag='latest')=>['eth_call',[{to,data:api.encodeFunctionData(name,args)},tag]];
async function stateChecks(client,requests){
 if(!requests.length)return;
 const results=await client.batch(requests.map(([to,api,name])=>read(to,api,name)));
 requests.forEach(([,api,name,expected],i)=>{
  const [value]=api.decodeFunctionResult(name,results[i]);
  check(value===expected,'changed contract property: '+name);
 });
}
export async function checkState(plan,net,completed){
 const {codes,balance}=await accounts(plan,net,completed);
 const [art,renderer,nft]=plan.addresses,requests=[];
 for(let i=0;i<Math.min(3,completed);i++)check(keccak256(codes[i])===plan.runtime[i],'deployed bytecode differs');
 if(completed>=1)requests.push([art,artAPI,'owner',plan.owner],[art,artAPI,'frozen',false]);
 if(completed>=2)requests.push([renderer,renderAPI,'art',art]);
 if(completed>=3){
  for(const [name,value] of Object.entries({owner:plan.owner,signer:plan.issuer,renderer:plan.version===1&&completed===36?renderer:ZeroAddress,mintOpen:false,
   mintPrice:0n,totalSupply:0n,MINT_END:BigInt(END),authorizationVersion:2n,minAccountAge:31536000n,requireSignature:true,baseURI:''})){
   requests.push([nft,nftAPI,name,value]);
  }
 }
 await Promise.all(net.clients.map(async c=>{
  await stateChecks(c,requests);
  if(plan.version===2)await checkCreator(plan,c,completed,nftAPI);
 }));
 return balance;
}
export async function checkFiles(plan,net){
 const art=plan.addresses[0],renderer=plan.addresses[1];
 for(let i=0;i<plan.assets.length;i+=6){
  const group=plan.assets.slice(i,i+6);
  const output=await net.clients[(i/6)%2].batch(group.map(t=>read(art,artAPI,'readImage',t.key)));
  group.forEach((t,j)=>{
   const [data]=artAPI.decodeFunctionResult('readImage',output[j]);
   check(digest(getBytes(data))===t.sha256,'stored media changed');
  });
 }
 for(const [i,packed] of samplePacked.entries()){
  const [method,params]=read(renderer,renderAPI,'tokenURI',[i+1,packed]);
  const encoded=await net.clients[i%2].one(method,params);
  const [uri]=renderAPI.decodeFunctionResult('tokenURI',encoded);
  check(digest(uri)===plan.samples[i],'render output changed');
 }
}
const normalize=a=>a?getAddress(a):null;
export function verifyInclusion(plan,row,intent,tx,receipt){
 check(receipt&&tx&&receipt.transactionHash===intent.hash&&tx.hash===intent.hash&&Number(receipt.status)===1,'failed or missing receipt');
 check(receipt.blockHash&&receipt.blockHash===tx.blockHash&&receipt.blockNumber===tx.blockNumber,'inconsistent transaction block');
 check(normalize(tx.from)===plan.owner&&normalize(receipt.from)===plan.owner&&Number(tx.nonce)===row.nonce&&Number(tx.chainId)===NETWORK,'transaction sender or chain changed');
 check(normalize(tx.to)===row.to&&normalize(receipt.to)===row.to&&tx.input===row.data&&BigInt(tx.value)===0n&&Number(tx.gas)===row.gasLimit,'transaction content changed');
 check(Number(tx.type)===2&&BigInt(tx.maxPriorityFeePerGas)===BigInt(intent.tip)&&BigInt(tx.maxFeePerGas)===BigInt(intent.max),'transaction fees changed');
 const creator=plan.version===2;
 const issuing=creator&&row.nonce===27;
 check(normalize(receipt.contractAddress)===(issuing?plan.collection:row.nonce<3?plan.addresses[row.nonce]:null),'wrong creation address');
 if(issuing)checkCreatorLogs(plan,receipt);
 if(creator&&row.nonce===36)check(receipt.logs.length===0,'unexpected activation event');
 if(row.nonce>=3&&row.nonce<(creator?36:35)&&!issuing){
  check(receipt.logs.length===row.keys.length,'incomplete media logs');
  for(const [i,log] of receipt.logs.entries()){
   check(normalize(log.address)===row.to&&!log.removed,'unexpected write emitter');
   const item=artAPI.parseLog(log),key=row.keys[i];
   check(item?.name==='ImageWritten'&&key.every((v,j)=>v===Number(item.args[j])),'wrong media slot');
   const a=plan.assets.find(t=>t.key.join(':')===key.join(':'));
   check(a.bytes===Number(item.args[3])&&Math.ceil(a.bytes/24575)===Number(item.args[4]),'incomplete media upload');
  }
 }
 if(!creator&&row.nonce===35){
  const event=nftAPI.parseLog(receipt.logs[0]);
  check(receipt.logs.length===1&&normalize(receipt.logs[0].address)===row.to&&event?.name==='RendererUpdated'&&event.args[0]===plan.addresses[1],'wrong renderer');
 }
 const gas=BigInt(receipt.gasUsed),price=BigInt(receipt.effectiveGasPrice);
 check(gas>0n&&gas<=BigInt(row.gasLimit)&&price<=BigInt(intent.max),'invalid receipt fee');
 const l1=receipt.l1Fee==null?BigInt(intent.reservedL1):BigInt(receipt.l1Fee);
 const operator=receipt.operatorFee!=null?BigInt(receipt.operatorFee):
  receipt.operatorFeeScalar!=null&&receipt.operatorFeeConstant!=null?
    BigInt(receipt.operatorFeeConstant)+gas*BigInt(receipt.operatorFeeScalar)*100n:BigInt(intent.maxOp);
 check(l1>=0n&&operator>=0n,'invalid data fee');
 return {hash:tx.hash,block:Number(receipt.blockNumber),blockHash:receipt.blockHash,wei:String(gas*price+l1+operator),gas:Number(gas)};
}
