// Onchain Wrapped, Ink only. Reuse the 27 confirmed transactions verbatim.
// No signer, network write or secret access in this module.
import {Interface,AbiCoder,getCreateAddress,keccak256,ZeroAddress} from 'ethers';
import {readFileSync} from 'node:fs';
import {validate,check,digest,END} from './ink-plan.mjs';
export const registry='0xA000027A9B2802E1ddf7000061001e5c005A0000';
export const zone='0x000056F7000000EcE9003ca63978907a00FFD100';
export const beneficiary='0xE581661169Cb0D1cb676adC96bd3886CAe245A3E';
export const registryHash='0xc7dfe8ae4da5613f6406eab346f0808ee2322316f44d186136c830a71491366c';
export const baseDigest='0e2bd96f38d77c4870ad471860eb1fef2ab1f1b9188d6912f853271fd934e8cc';
export const prefixLength=27;
const initHash='0x24caec1ee46e1ff82c42de3af64f55234c8bec9458f97692833df5cf5778527d';
const runtime={
  500:'0x91eb5d49429450d9c77c42b8567744ca82629b3aa70a8d60fedf8651ff26b48d',
  1000:'0x1e48fb58229fa2993904742f3209989b70d8ae4463b0a9a74bf7b39c537d4237'
};
export const creatorABI=new Interface([
 'function royaltyInfo(uint256,uint256) view returns(address,uint256)',
 'function supportsInterface(bytes4) view returns(bool)',
 'function getTransferValidator() view returns(address)',
 'function getTransferValidationFunction() view returns(bytes4,bool)',
 'function royaltyBps() view returns(uint16)','function contractURI() view returns(string)',
 'function setMintOpen(bool)','function name() view returns(string)','function symbol() view returns(string)',
 'event OwnershipTransferred(address indexed previousOwner,address indexed newOwner)',
 'event SignerUpdated(address indexed newSigner)','event RendererUpdated(address indexed newRenderer)',
 'event TransferValidatorUpdated(address oldValidator,address newValidator)'
]);
const registryABI=new Interface(['function isAccountAuthorizerOfCollection(address,address) view returns(bool)']);
const hash=o=>digest(JSON.stringify(o));
const inputs=(p,bps)=>AbiCoder.defaultAbiCoder().encode(['address','address','uint16'],[p.issuer,p.addresses[1],bps]).slice(2);
function action(nonce,to,data,gas){
 return {nonce,value:'0',to,data,gas,gasLimit:Math.ceil(gas*1.10),keys:[]};
}
export function makeCreatorPlan(legacy,creation,bps){
 const previous=validate(legacy);
 check([500,1000].includes(bps)&&keccak256(creation)===initHash,'unreviewed rate or creation code');
 const collection=getCreateAddress({from:legacy.owner,nonce:prefixLength});
 const rows=[...legacy.rows.slice(0,prefixLength),
   action(27,null,creation+inputs(legacy,bps),1990824),
   ...legacy.rows.slice(27,35).map(t=>({...t,nonce:t.nonce+1})),
   action(36,collection,creatorABI.encodeFunctionData('setMintOpen',[true]),31658)];
 // The final action is separate from deploying closed. It requires verified public fees.
 return {...legacy,version:2,closed:false,previous,bps,beneficiary,registry,collection,
  creatorRuntime:runtime[bps],legacyFinal:legacy.rows[35],rows};
}
export function validateCreator(plan){
 check(plan.version===2&&plan.rows.length===37&&plan.closed===false,'unexpected continuation length');
 const {previous,bps,beneficiary:receiver,registry:gate,collection,creatorRuntime,legacyFinal,...base}=plan;
 const old={...base,version:1,closed:true,rows:[...plan.rows.slice(0,27),
   ...plan.rows.slice(28,36).map(t=>({...t,nonce:t.nonce-1})),legacyFinal]};
 check(validate(old)===previous,'changed original plan');
 const init=plan.rows[27].data.slice(0,-192);
 check(hash(makeCreatorPlan(old,init,bps))===hash(plan),'unreviewed creator actions');
 return hash(plan);
}
export function prepareCreatorPlan(legacy,root='artifacts/ink-royalties/full/'){
 check(validate(legacy)===baseDigest,'wrong production history');
 const load=name=>JSON.parse(readFileSync(root+name+'.json'));
 const report=load('verified'),build=load('unsigned'),rpc=load('rpc'),browser=load('browser'),pages=load('pages');
 const compiled=build.contracts.OnchainWrappedInk;
 check(report.manifest===hash(build)&&report.closed&&report.assets===253&&report.batches===32&&report.transactions===35&&
   report.matrix?.count===364&&report.matrix.digest==='73a03f1279f8ac1e466bc243457054be5c36dd436a73ffaed3963ee51b55238d'&&
   hash(report.stats.map(t=>t.sha256))===hash(legacy.samples)&&hash(build.assets)===hash(legacy.assets),'incomplete creator rehearsal');
 check(rpc.plan===report.manifest&&rpc.simulationOnly&&rpc.readings.length===6&&rpc.readings.every(r=>r.ok&&r.sha256===legacy.samples[r.token-1]),'unverified token reads');
 check(browser.views?.length>=4&&browser.networkRequests?.length===0&&pages.runs.length===4&&pages.runs.every(r=>r.verified===1&&r.restored&&r.sends===1),'incomplete browser proofs');
 check(Math.abs(report.gasByAction.OnchainWrappedInk-1990824)<100&&report.activationGas===31658,'execution changed');
 const plan=makeCreatorPlan(legacy,compiled.bytecode,compiled.args[2]);
 validateCreator(plan);
 return plan;
}
export function checkCreatorLogs(plan,receipt){
 const expected=[['OwnershipTransferred',ZeroAddress,plan.owner],['SignerUpdated',plan.issuer],
  ['RendererUpdated',plan.addresses[1]],['TransferValidatorUpdated',ZeroAddress,registry]];
 check(receipt.logs.length===expected.length,'unexpected constructor logs');
 receipt.logs.forEach((raw,i)=>{
  const decoded=creatorABI.parseLog(raw);
  check(raw.address.toLowerCase()===plan.collection.toLowerCase()&&!raw.removed&&
   hash([decoded.name,...decoded.args])===hash(expected[i]),'constructor event mismatch');
 });
}
export async function checkCreator(plan,client,completed,tokenABI){
 const deployed=completed>=28,open=completed===37;
 const [code,gate]=await client.batch([plan.collection,registry].map(a=>['eth_getCode',[a,'latest']]));
 check(keccak256(gate)===registryHash,'unexpected transfer registry');
 check(deployed?keccak256(code)===plan.creatorRuntime:code==='0x','unexpected collection code');
 if(!deployed)return;
 const queries=[];
 function add(api,name,values,args=[],to=plan.collection){
  queries.push({api,name,values,args,to});
 }
 for(const [name,value] of Object.entries({owner:plan.owner,signer:plan.issuer,renderer:plan.addresses[1],
    mintOpen:open,mintPrice:0n,MINT_END:BigInt(END),authorizationVersion:2n,minAccountAge:31536000n,requireSignature:true,baseURI:''}))
    add(tokenABI,name,[value]);
 if(!open)add(tokenABI,'totalSupply',[0n]);
 add(creatorABI,'name',['Onchain Wrapped']);
 add(creatorABI,'symbol',['YAP26']);
 add(creatorABI,'royaltyInfo',[beneficiary,BigInt(plan.bps)],[1,10000]);
 add(creatorABI,'royaltyBps',[BigInt(plan.bps)]);
 add(creatorABI,'getTransferValidator',[registry]);
 add(creatorABI,'getTransferValidationFunction',['0xcaee23ea',true]);
 for(const id of ['0xad0d7f6c','0x2a55205a','0x80ac58cd'])add(creatorABI,'supportsInterface',[true],[id]);
 add(registryABI,'isAccountAuthorizerOfCollection',[true],[plan.collection,zone],registry);
 const results=[];
 for(let i=0;i<queries.length;i+=9)results.push(...await client.batch(queries.slice(i,i+9).map(q=>['eth_call',[{to:q.to,data:q.api.encodeFunctionData(q.name,q.args)},'latest']])));
 queries.forEach((q,i)=>{
  const got=q.api.decodeFunctionResult(q.name,results[i]);
  check(got.length===q.values.length&&q.values.every((val,k)=>val===got[k]),'creator property changed: '+q.name);
 });
}
