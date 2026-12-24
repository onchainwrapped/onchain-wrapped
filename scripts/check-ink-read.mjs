// Read-only compatibility check. The synthetic ERC-721, renderer, art slots and SSTORE2
// data exist only as temporary eth_call state overrides. Nothing is deployed.
import * as E from 'ethers';
import assert from 'node:assert/strict';
import {readFileSync as read,writeFileSync as save} from 'node:fs';
import {createHash} from 'node:crypto';
import {packTraitsUint64,TRAIT_LISTS} from '../public/wallet.js';
const creator=process.argv.includes('--creator');
const root=creator?(process.env.OW_TEST_BPS==='500'?'artifacts/ink-royalties/full-500/':'artifacts/ink-royalties/full/'):'artifacts/ink-ready/full/';
const nft=creator?'OnchainWrappedInk':'DiscordYappers2026';
const json=path=>JSON.parse(read(path));
const v=json(root+'verified.json'),p=json(root+'unsigned.json');
const sha=b=>createHash('sha256').update(b).digest('hex');
assert.equal(sha(read(root+'unsigned.json')),v.manifest);
assert(v.closed&&p.chain===57073&&p.open===false);
const makeAddress=label=>'0x'+E.id('Onchain Wrapped eth_call test only '+label).slice(-40);
const art=makeAddress('store'),renderer=makeAddress('renderer'),token=makeAddress('collection');
const word=value=>E.toBeHex(value,32);
const slot=(key,n)=>E.keccak256(E.concat([word(key),word(n)]));
function code(name) {
  const compiled=json('out/'+name+'.sol/'+name+'.json');
  assert.equal(p.contracts[name].bytecode,compiled.bytecode.object,'Rebuild fixtures first');
  const bytes=E.getBytes(compiled.deployedBytecode.object);
  if(name==='YappersRenderer'||name==='OnchainWrappedInk'){
    const refs=Object.values(compiled.deployedBytecode.immutableReferences);
    assert.equal(refs.length,1);
    for(const ref of refs[0]){
      assert.equal(ref.length,32);bytes.set(E.getBytes(word(name==='YappersRenderer'?art:p.contracts[nft].args[2])),ref.start);
    }
  }
  return E.hexlify(bytes);
}
const storeCode=code('YappersArtStore'),rendererCode=code('YappersRenderer'),tokenCode=code(nft);
const abi=new E.Interface(p.contracts[nft].abi);
const images=json('onchain-art/manifest.json').images,player=json('onchain-art/articulated/manifest.json').assets;
function overrides(i){
 const row=v.stats[i],n=i+1,t=row.obj;
 const state={[word(6)]:word(renderer),[word(3)]:word(n),[slot(n,8)]:word(makeAddress('holder')),[slot(n,14)]:word(packTraitsUint64(t,row.animated))};
 const storage={};
 const mapping={
   [token]:{code:tokenCode,stateDiff:state},
   [renderer]:{code:rendererCode},
   [art]:{code:storeCode,stateDiff:storage}
 };
 const chosen=images.filter(a=>a.index===TRAIT_LISTS[a.layer].indexOf(t[a.layer])&&a.colorwayIndex===(a.layer==='outfits'?TRAIT_LISTS.colorway.indexOf(t.colorway):0));
 if(row.animated)chosen.push(...player.filter(a=>a.layerId===11||a.index===TRAIT_LISTS.expressions.indexOf(t.expressions)));
 for(const a of chosen){
   const args=[a.layerId,a.index,a.colorwayIndex];
   const k=E.solidityPackedKeccak256(['uint8','uint8','uint8'],args);
   const buf=read('onchain-art/'+a.file);
   assert.equal(sha(buf),p.assets.find(x=>x.key.join()===args.join()).sha256);
   const wordKey=slot(k,1),base=BigInt(E.keccak256(wordKey)),count=Math.ceil(buf.length/24575);
   storage[wordKey]=word(count);storage[slot(k,2)]=word(buf.length);
   for(let j=0;j<count;j++){
      const ptr=makeAddress(k+'#'+j);
      storage[word(base+BigInt(j))]=word(ptr);
      mapping[ptr]={code:'0x00'+buf.subarray(j*24575,(j+1)*24575).toString('hex')};
   }
 }
 return mapping;
}
async function rpc(url,method,params){
 assert(['eth_chainId','eth_getBlockByNumber','eth_call'].includes(method));
 const payload=JSON.stringify({jsonrpc:'2.0',id:1,method,params});
 const response=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(25000),headers:{'content-type':'application/json'},body:payload});
 if(!response.ok)throw Error('HTTP '+response.status+' body size '+payload.length);
 const {result,error}=await response.json();
 if(error)throw Error('RPC '+error.code+' '+String(error.message).slice(0,96));
 return result;
}
const report={simulationOnly:true,plan:v.manifest,at:new Date().toISOString(),readings:[]};
for(const url of ['https://rpc-gel.inkonchain.com','https://rpc-qnd.inkonchain.com']){
 assert.equal(Number(await rpc(url,'eth_chainId',[])),57073);
 const b=await rpc(url,'eth_getBlockByNumber',['latest',false]);
 for(const i of [2,0,1]){
   const row=v.stats[i],data=abi.encodeFunctionData('tokenURI',[i+1]);
   const details={url,block:Number(b.number),token:i+1,animated:row.animated,bytes:row.length,ok:false};
   try{
     const result=await rpc(url,'eth_call',[{to:token,data},b.number,overrides(i)]);
     const [uri]=abi.decodeFunctionResult('tokenURI',result);
     assert.equal(sha(uri),row.sha256);
     const meta=JSON.parse(Buffer.from(uri.split(',')[1],'base64').toString());
     assert.equal(meta.attributes.length,9);
     assert(meta.image.startsWith('data:image/svg+xml;base64,'));
     assert.equal(!!meta.animation_url,row.animated);
     if(row.animated)assert(meta.animation_url.startsWith('data:text/html;base64,'));
     Object.assign(details,{sha256:sha(uri),ok:true});
   }catch(error){details.problem=error.message.slice(0,114)}
   report.readings.push(details);
   console.log(new URL(url).host,i+1,details.bytes,details.ok?'matched':details.problem);
 }
}
save(root+'rpc.json',JSON.stringify(report,null,2)+'\n');
assert(report.readings.every(t=>t.ok),'Some simulated reads failed');
