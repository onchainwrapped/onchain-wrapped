// Publish only the canonical Solidity sources matched to an existing public receipt.
// Never send credentials, user data, the operator journal or unrelated files.
import {readFileSync} from 'node:fs';
import {keccak256,getAddress} from 'ethers';
import {check} from './ink-plan.mjs';
import {publicReads,sleep} from './ink-network.mjs';
const [contract,addressArg,creationTransactionHash,opt]=process.argv.slice(2);
const sourcesAllowed={
 YappersArtStore:['SSTORE2','YappersArtStore'],
 YappersRenderer:['Base64','SSTORE2','WrappedTraits','YappersArtStore','YappersRenderer'],
 OnchainWrappedInk:['DiscordYappers2026','OnchainWrappedInk']
};
check(Object.hasOwn(sourcesAllowed,contract)&&/^0x[a-f0-9]{64}$/i.test(creationTransactionHash),'expected name, address and creation hash');
check(!opt||opt==='--publish-source','unexpected verification option');
const address=getAddress(addressArg);
const compiled=JSON.parse(readFileSync('out/'+contract+'.sol/'+contract+'.json'));
const {settings:metaSettings,compiler}=compiled.metadata;
const {compilationTarget,...settings}=metaSettings;
const file='contracts/'+contract+'.sol';
check(compiler.version==='0.8.28+commit.7893614a'&&compilationTarget[file]===contract,'unexpected compiler or target');
const sources={};
for(const name of sourcesAllowed[contract]){
 const f='contracts/'+name+'.sol';
 const src=readFileSync(f);
 check(keccak256(src)===compiled.metadata.sources[f]?.keccak256,'source mismatch '+name);
 sources[f]={content:src.toString('utf8')};
}
check(Object.keys(sources).length===Object.keys(compiled.metadata.sources).length,'unexpected dependency');
const proof={stdJsonInput:{language:'Solidity',sources,settings},compilerVersion:compiler.version,contractIdentifier:file+':'+contract,creationTransactionHash};
const net=publicReads();
const results=await Promise.all(net.clients.map(async c=>{
 const [network,tx,receipt,runtime]=await c.batch([['eth_chainId'],['eth_getTransactionByHash',[creationTransactionHash]],['eth_getTransactionReceipt',[creationTransactionHash]],['eth_getCode',[address,'latest']]]);
 check(Number(network)===57073&&Number(tx?.chainId)===57073&&tx.to===null&&Number(receipt?.status)===1&&receipt.transactionHash===creationTransactionHash&&getAddress(receipt.contractAddress)===address,'unexpected chain, transaction or receipt');
 check(tx.input.startsWith(compiled.bytecode.object)&&tx.input.length===compiled.bytecode.object.length+({YappersArtStore:0,YappersRenderer:64,OnchainWrappedInk:192})[contract],'creation code mismatch');
 const deployed=compiled.deployedBytecode,normalized=Buffer.from(runtime.slice(2),'hex');
 for(const refs of Object.values(deployed.immutableReferences||{})){
  for(const {start,length} of refs)normalized.fill(0,start,start+length);
 }
 check('0x'+normalized.toString('hex')===deployed.object,'runtime mismatch');
 return keccak256(runtime);
}));
check(results[0]===results[1],'providers disagree on runtime');
console.log(contract,address,results[0],'matched two providers,',Object.keys(sources).length,'source files');
if(opt==='--publish-source'){
 const root='https://sourcify.dev/server/v2/';
 async function get(url,options={}){
  const r=await fetch(root+url,{...options,redirect:'error',signal:AbortSignal.timeout(30000)});
  const data=await r.json();
  return {status:r.status,data};
 }
 const link='contract/57073/'+address;
 const isVerified=({status,data})=>status===200&&data.runtimeMatch==='exact_match'&&data.creationMatch==='exact_match';
 const existing=await get(link);
 if(!isVerified(existing)){
  check([200,404].includes(existing.status),'Sourcify preflight failed');
  const queued=await get('verify/57073/'+address,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(proof)});
  check([200,201,202].includes(queued.status)&&/^[0-9a-f-]{30,40}$/i.test(queued.data.verificationId),'verification submission HTTP '+queued.status);
  let done=false;
  for(let i=0;i<30;i++){
    await sleep(2500);
    const job=await get('verify/'+queued.data.verificationId);
    if(job.status===200&&job.data.isJobCompleted){done=true;break}
  }
  check(done,'verification job pending');
 }
 const checked=await get(link);
 console.log(contract,checked.status,checked.data.creationMatch,checked.data.runtimeMatch);
 check(isVerified(checked),'source match not confirmed');
}
