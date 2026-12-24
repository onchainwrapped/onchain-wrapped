// Ethereum compact edition only. Generate the two files from allowed visual traits;
// neither the browser nor a pinning service gets to choose token metadata.
import {createHash} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {UnixFS} from 'ipfs-unixfs';
import * as pb from '@ipld/dag-pb';
import {CID} from 'multiformats/cid';
import {sha256} from 'multiformats/hashes/sha2';
import {createWriter,headerLength,blockLength} from '@ipld/car/buffer-writer';
import {TRAIT_LISTS,unpackTraitsUint64,packTraitsUint64} from '../public/wallet.js';
import {images,header} from './media-data.generated.mjs';

const sum = b=>createHash('sha256').update(b).digest('hex');
const required = v=>{if(!v)throw Error('Missing visual asset');return v};

export function drawFiles(packed) {
  const look=unpackTraitsUint64(packed);
  const rare=(BigInt(packed)>>63n)===1n;
  const t=Object.fromEntries(['bg','base','colorway','expressions','outfits','shoes','headwear','wearable','aura'].map(key=>[key,look[key]]));
  if(packTraitsUint64(t,rare)!==String(packed)||!Object.keys(t).every(k=>TRAIT_LISTS[k].includes(t[k])))throw Error('Unknown trait');
  const image=k=>t[k]==='none'?'':required(images[[k,t[k],k==='outfits'?t.colorway:'original'].join('/')]);
  const layer=(k,clip=false)=>t[k]==='none'?'':'<image href="data:image/png;base64,'+image(k)+'" '+
    (k==='bg'?'x="0" y="0" width="800" height="800"':'x="60" y="70" width="680" height="680"')+
    (clip?' clip-path="url(#head)"':'')+'/>';
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800"><rect width="800" height="800" fill="#090d1a"/>'+
    layer('bg')+'<defs><radialGradient id="g" cx="400" cy="718" r="145" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#090512" stop-opacity="0.56"/><stop offset="1" stop-color="#090512" stop-opacity="0"/></radialGradient><clipPath id="head"><rect x="60" y="70" width="680" height="413.44"/></clipPath></defs><ellipse cx="400" cy="718" rx="145" ry="24" fill="url(#g)"/>'+
    layer('aura')+layer('wearable')+layer('base')+layer('outfits')+layer('shoes')+layer('base',true)+layer('expressions')+layer('headwear')+'</svg>';
  const files={'image.svg':Buffer.from(svg)};
  if(rare){
    const face=required(images['face/'+TRAIT_LISTS.expressions.indexOf(t.expressions)]);
    files['player.html']=Buffer.from(header+JSON.stringify([t,image('bg'),image('aura'),face])+'</script></html>');
  }
  return files;
}

export async function makeArchive(packed) {
  const files=drawFiles(packed);
  const blocks=[],links=[];
  for (const [Name,bytes] of Object.entries(files)) {
    // Standard CIDv1 import: 256 KiB raw leaves, with a UnixFS parent only
    // when player.html crosses the chunk boundary. CAR is a local backup.
    if(bytes.length>1048576)throw Error('Media exceeds file budget');
    const children=[], file=new UnixFS({type:'file'});
    for(let start=0;start<bytes.length;start+=262144){
      const raw=bytes.subarray(start,start+262144);
      const cid=CID.createV1(0x55,await sha256.digest(raw));
      blocks.push({cid,bytes:raw});
      children.push({Name:'',Hash:cid,Tsize:raw.length});
      file.addBlockSize(BigInt(raw.length));
    }
    if(children.length===1)links.push({...children[0],Name});
    else{
      const parent=pb.encode(pb.prepare({Data:file.marshal(),Links:children}));
      const cid=CID.createV1(pb.code,await sha256.digest(parent));
      blocks.push({cid,bytes:parent});
      links.push({Name,Hash:cid,Tsize:bytes.length+parent.length});
    }
  }
  // UnixFS Data: field 1, type Directory. Files use raw CIDv1 leaves.
  const bytes=pb.encode(pb.prepare({Data:Uint8Array.of(8,1),Links:links}));
  const cid=CID.createV1(pb.code,await sha256.digest(bytes));
  blocks.unshift({cid,bytes});
  const roots=[cid],length=headerLength({roots})+blocks.reduce((n,b)=>n+blockLength(b),0);
  const writer=createWriter(new ArrayBuffer(length),{roots});
  for (const b of blocks)writer.write(b);
  const car=writer.close();
  return {cid:cid.toString(),mediaRoot:'0x'+Buffer.from(cid.multihash.digest).toString('hex'),files,car};
}

function gatewayURL(value) {
  const u=new URL(value);
  if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/')throw Error('Invalid gateway origin');
  return u.origin;
}

// The same CID can be reused by different people without linking their accounts.
// Verify BOTH files byte for byte through the gateway before signing any voucher.
export async function preparePinnedMedia(packed,env,kv) {
  const gateway=gatewayURL(env.IPFS_GATEWAY);
  const {cid,mediaRoot,files}=await makeArchive(packed);
  const key='wrapped:ipfs:v1:'+cid;
  if(!await kv.get(key)) {
    const body = new FormData();
    // Standard multipart folder upload. Never send a paid CAR import or a user identifier.
    const folder=Object.keys(files).length>1;
    for(const [name,bytes] of Object.entries(files)){
      const type=name==='image.svg'?'image/svg+xml':'text/html';
      body.append('file',new Blob([bytes],{type}),folder?cid+'/'+name:name);
    }
    body.set('pinataMetadata',JSON.stringify({name:cid}));
    body.set('pinataOptions',JSON.stringify({cidVersion:1,...(!folder?{wrapWithDirectory:true}:{})}));
    const response=await fetch('https://api.pinata.cloud/pinning/pinFileToIPFS',{
      method:'POST',redirect:'manual',headers:{Authorization:'Bearer '+env.IPFS_PINATA_JWT},
      body,signal:AbortSignal.timeout(15000)
    });
    if(!response.ok)throw Error('Media pin unavailable');
    const data=await response.json();
    if(data?.IpfsHash!==cid)throw Error('Pin not confirmed');
    await kv.put(key,'1',{expirationTtl:86400});
  }
  await Promise.all(Object.entries(files).map(async([file,local])=>{
    const url=gateway+'/ipfs/'+cid+'/'+file;
    // A pin may propagate a little later than the upload acknowledgement.
    // Retry only the read, within one budget. Never retry a pin or a bad digest.
    const signal=AbortSignal.timeout(10000);
    for (const delay of [0,350,900]) {
      if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
      const response=await fetch(url,{redirect:'manual',signal});
      if(response.status!==200 || !response.body || Number(response.headers.get('content-length'))>1048576) {
        await response.body?.cancel();
        if([404,502,503,504].includes(response.status))continue;
        throw Error('Media not ready');
      }
      const reader=response.body.getReader(),hash=createHash('sha256');
      let length=0;
      for(;;) {
        const {done,value}=await reader.read();
        if(done)break;
        length+=value.byteLength;
        if(length>local.length){await reader.cancel();throw Error('Gateway mismatch')}
        hash.update(value);
      }
      if(length!==local.length||hash.digest('hex')!==sum(local))throw Error('Gateway mismatch');
      return;
    }
    throw Error('Media not ready');
  }));
  return mediaRoot;
}
