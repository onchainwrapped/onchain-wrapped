// One release only. A media or compiler change requires an explicit new review.
// This module does not load a wallet, sign, submit or enable minting.
import {createHash} from 'node:crypto';
import {readFileSync as read} from 'node:fs';
import {getAddress,getCreateAddress,Interface,ZeroAddress,AbiCoder,keccak256,getBytes,zeroPadValue} from 'ethers';
export const NETWORK=57073;
export const END=1798761540;
// This default never rises automatically. Only a future, explicit console
// confirmation can select the second printed maximum for that run.
export const LIMIT=6000000000000000n;
export const OPTIONAL_LIMIT=8000000000000000n;
export const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const fingerprint=x=>digest(JSON.stringify(x));
export function check(ok,reason){if(!ok)throw new Error(reason)}
export const types=['YappersArtStore','YappersRenderer','DiscordYappers2026'];
const createHashes=[
 '0x97eed9656fe7dc5e8e7033617d5f08645589f9c260b6decf06dd8047d01f177f',
 '0xf98b383ae22c2fce9fb98f6cb17ba5d317d13fc5fb4eb8755905206d67279587',
 '0x38cd0bfa647ffaaea0486ac1ac8a1ab20b57a5f8eb8f19578593475283964203'
];
const runtimeHashes=[
 '0xd34dbc53888baa71b0d90c2028557c2a4eea4e67e89a50eaccb38f10baf317b7',
 '0x7724b45f6b105e4d57b515e9000add3582750a10aba956d6a79ae74b83512e97',
 '0xa333ffda524b643c478e3610c5b0f02fea2b55ecb25698a3f36ba0432610ca47'
];
export const samplePacked=['9657979339618390254','10160130659399242542','434607302763614446','10597829823218851869','936758622544466734'];
export const artAPI=new Interface([
 'function writeBatch((uint8 layer,uint8 traitIndex,uint8 colorway,bytes data)[] items)',
 'function readImage(uint8,uint8,uint8) view returns(bytes)',
 'function owner() view returns(address)','function frozen() view returns(bool)',
 'event ImageWritten(uint8 indexed layer,uint8 indexed traitIndex,uint8 indexed colorway,uint256 byteLength,uint256 chunkCount)'
]);
export const renderAPI=new Interface(['function art() view returns(address)','function tokenURI(uint256,uint64) view returns(string)']);
export const nftAPI=new Interface([
 'function setRenderer(address)','function renderer() view returns(address)','function owner() view returns(address)',
 'function signer() view returns(address)','function mintOpen() view returns(bool)','function mintPrice() view returns(uint256)',
 'function totalSupply() view returns(uint256)','function MINT_END() view returns(uint256)','function authorizationVersion() view returns(uint256)',
 'function minAccountAge() view returns(uint256)','function requireSignature() view returns(bool)','function baseURI() view returns(string)',
 'event RendererUpdated(address indexed newRenderer)'
]);
const abi=AbiCoder.defaultAbiCoder();
const tail=(types,args)=>abi.encode(types,args).slice(2);
const addrs=from=>[0,1,2].map(nonce=>getCreateAddress({from,nonce}));
function runtime(plan){
 const renderer=getBytes(plan.rendererRuntime);
 check(keccak256(renderer)===runtimeHashes[1],'renderer template mismatch');
 const address=getBytes(zeroPadValue(plan.addresses[0],32));
 for(const i of [131,350,561,655,1397,4669,4987,5155,5527])renderer.set(address,i);
 return [runtimeHashes[0],keccak256(renderer),runtimeHashes[2]];
}
function deploymentArgs(plan){
 return ['',tail(['address'],[plan.addresses[0]]),tail(['address','string'],[plan.issuer,''])];
}
export function validate(plan){
 check(plan.version===1&&plan.chainId===NETWORK&&plan.deadline===END&&plan.capWei===String(LIMIT)&&plan.closed===true,'release configuration mismatch');
 check(plan.owner===getAddress(plan.owner)&&plan.issuer===getAddress(plan.issuer)&&plan.issuer!==plan.owner&&![plan.owner,plan.issuer].includes(ZeroAddress),'invalid or identical roles');
 check(JSON.stringify(plan.addresses)===JSON.stringify(addrs(plan.owner))&&!plan.addresses.includes(plan.issuer),'predicted addresses mismatch');
 check(fingerprint(plan.runtime)===fingerprint(runtime(plan)),'runtime mismatch');
 const rows=plan.rows,args=deploymentArgs(plan);
 check(rows.length===36,'expected 36 transactions');
 for(const [i,t] of rows.entries()){
  check(t.nonce===i&&t.value==='0'&&t.to===(i<3?null:i===35?plan.addresses[2]:plan.addresses[0]),'nonce, value or target mismatch');
  check(Number.isSafeInteger(t.gas)&&t.gas>21000&&t.gasLimit===Math.ceil(t.gas*1.10)&&t.gasLimit<=16777216,'gas limit mismatch');
  if(i<3){
   check(t.data.endsWith(args[i])&&keccak256(t.data.slice(0,t.data.length-args[i].length))===createHashes[i],'unexpected constructor');
   check(Math.abs(t.gas-[680896,3582783,1650360][i])<=600,'unexpected constructor gas');
  }
 }
 check(rows[35].data===nftAPI.encodeFunctionData('setRenderer',[plan.addresses[1]])&&Math.abs(rows[35].gas-47260)<=100,'final action mismatch');
 const batches=rows.slice(3,35);
 check(fingerprint(batches.map(b=>b.data))==='b6a3267ce7db8081f24e9cb2464caec9a3471f01667c7faa3badf38ed067c534','art transactions changed');
 check(fingerprint(batches.map(b=>b.gas))==='e6e817a327cdef7a1a35a09d82d88cf9974dc8a3e4ed7ac1ac05dcba2000cce7','batch gas mismatch');
 check(fingerprint(plan.assets)==='9c31c81272f1a5a44a8b962619bfb27a9419eee0f87532fca5672b35069d738c','art catalog changed');
 check(fingerprint(plan.samples)==='bacf49668d5a10df39aa3aa07a187ef2e0b9d8271ef4e297365dc74a9bb2287e','media proofs mismatch');
 const lookup=new Map(plan.assets.map(a=>[a.key.join(':'),a]));
 for(const row of batches){
  const [items]=artAPI.decodeFunctionData('writeBatch',row.data);
  const keys=items.map(([a,b,c,d])=>{
   const key=[Number(a),Number(b),Number(c)],asset=lookup.get(key.join(':'));
   const bytes=getBytes(d);
   check(asset&&asset.bytes===bytes.length&&asset.sha256===digest(bytes),'bad or duplicate media');
   lookup.delete(key.join(':'));return key;
  });
  check(fingerprint(keys)===fingerprint(row.keys),'art keys mismatch');
 }
 check(lookup.size===0,'missing media');
 return fingerprint(plan);
}
export function makePlan(owner,issuer,dir='artifacts/ink-ready/full/'){
 const source=read(dir+'unsigned.json'),p=JSON.parse(source),v=JSON.parse(read(dir+'verified.json'));
 check(v.manifest===digest(source)&&p.chain===NETWORK&&p.open===false&&v.closed===true&&p.fork==='op-stack'&&p.mode==='articulated S+','invalid rehearsal');
 check(p.transactions===36&&v.transactions===36&&v.matrix?.count===364&&v.gas===p.gas&&p.batches.length===32&&p.assets.length===253,'incomplete rehearsal');
 check(JSON.stringify(p.configuration)==='["setRenderer(renderer)"]','unexpected execution step');
 const compiled=types.map(n=>JSON.parse(read('out/'+n+'.sol/'+n+'.json')));
 // This is a regression-only replay of the historical bytecode. The base now offers
 // virtual hooks, which changed only its compiler metadata. Never substitute a
 // different executable or use this path to create a second legacy release.
 const base=compiled[2],archive=p.contracts.DiscordYappers2026.bytecode;
 if(keccak256(archive)===createHashes[2]&&base.bytecode.object.slice(0,-86)===archive.slice(0,-86)){
  base.bytecode.object=archive;
  base.deployedBytecode.object=base.deployedBytecode.object.slice(0,-86)+archive.slice(-86);
 }
 for(const [i,c] of compiled.entries()){
  check(keccak256(c.deployedBytecode.object)===runtimeHashes[i]&&c.bytecode.object===p.contracts[types[i]].bytecode,'run the reviewed build first');
 }
 const plan={version:1,chainId:NETWORK,deadline:END,capWei:String(LIMIT),closed:true,source:v.manifest,owner:getAddress(owner),issuer:getAddress(issuer),
  addresses:addrs(owner),rendererRuntime:compiled[1].deployedBytecode.object,assets:p.assets,samples:v.stats.map(a=>a.sha256),rows:[]};
 plan.runtime=runtime(plan);
 function add(to,data,gas,keys=[]){
  plan.rows.push({nonce:plan.rows.length,value:'0',to,data,gas,gasLimit:Math.ceil(gas*1.10),keys});
 }
 for(const [i,args] of deploymentArgs(plan).entries())add(null,compiled[i].bytecode.object+args,p.gasByAction[types[i]]);
 for(const b of p.batches)add(plan.addresses[0],b.data,b.gas,b.keys);
 add(plan.addresses[2],nftAPI.encodeFunctionData('setRenderer',[plan.addresses[1]]),p.gasByAction.setRenderer);
 check(plan.rows.reduce((n,t)=>n+t.gas,0)===p.gas,'rehearsal gas mismatch');
 validate(plan);
 return plan;
}
