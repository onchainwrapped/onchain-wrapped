// The default check is offline. The explicit --pin-samples mode publishes only
// two fixed, local rehearsal artworks. It never signs anything or touches D1/KV.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {packTraitsUint64} from '../public/wallet.js';
import {makeArchive,preparePinnedMedia} from '../lib/mint-media.mjs';
import {folderCID,readArchive} from './test-archive.mjs';

const args=process.argv.slice(2);
const online=args.length===1&&args[0]==='--pin-samples';
if(args.length&&!online)throw Error('Run without arguments to check offline.');
const dir='artifacts/token3d-compact/';
const json=f=>JSON.parse(read(dir+f+'.json'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const proof=json('verified');
assert(proof.ipfs && proof.closed && proof.transactions===1);
assert.equal(sha(read(dir+'unsigned.json')),proof.manifest);
const samples=[];
for(const [index,label] of [[2,'normal'],[1,'heavy']]){
  const {obj,animated}=proof.stats[index];
  assert.equal(animated,label==='heavy');
  const packed=packTraitsUint64(obj,animated);
  const meta=json(label);
  const {files,cid,mediaRoot,car}=await makeArchive(packed);
  assert.equal(meta.image,'ipfs://'+cid+'/image.svg');
  assert.equal(meta.animation_url,animated?'ipfs://'+cid+'/player.html':undefined);
  const decoded=readArchive(car);
  assert.equal(decoded.cid,cid);
  assert.equal(await folderCID(files),cid);
  assert.deepEqual(Object.keys(files).sort(),animated?['image.svg','player.html']:['image.svg']);
  if(animated)assert(files['player.html'].length>262144);
  const hashes={};
  for(const [name,bytes] of Object.entries(files)){
    const ext=name.split('.')[1];
    assert(bytes.equals(decoded.files[name]));
    assert(bytes.equals(read('artifacts/token3d/'+index+'.'+ext)));
    hashes[name]=sha(bytes);
  }
  samples.push({label,packed,mediaRoot,cid,hashes});
}
const result={scope:online?'public-provider':'offline',when:new Date().toISOString(),samples:[]};
if(online){
  const {IPFS_PINATA_JWT,IPFS_GATEWAY}=process.env;
  if(!IPFS_PINATA_JWT||!IPFS_GATEWAY)throw Error('The provider credentials and gateway must be configured server-side.');
  const store={get:async()=>null,put:async()=>{}};
  for(const item of samples){
    const {label,packed,mediaRoot,cid,hashes}=item;
    const root=await preparePinnedMedia(packed,{IPFS_PINATA_JWT,IPFS_GATEWAY},store);
    assert.equal(root,mediaRoot);
    result.samples.push({label,cid,hashes});
  }
}else for(const {label,cid,hashes} of samples)result.samples.push({label,cid,hashes});
write(dir+'provider-'+result.scope+'.json',JSON.stringify(result,null,2)+'\n');
console.log('Checked',result.scope, result.samples.map(x=>x.label+' '+Object.keys(x.hashes).join(', ')).join(' / '));
