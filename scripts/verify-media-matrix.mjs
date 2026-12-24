// Compare the real Solidity renderer with independently decoded UnixFS artifacts.
// Cover every selection plus all outfits/backgrounds crossed with every dye.
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {createHash} from 'node:crypto';
import {makeArchive} from '../lib/mint-media.mjs';
import {readArchive,folderCID} from './test-archive.mjs';
import {TRAIT_LISTS as slots,packTraitsUint64} from '../public/wallet.js';

export async function compareMatrix(renderer,example,match,gasLimit) {
  const cases=new Map(), coverage={}, digests=createHash('sha256');
  const add=row=>cases.set(packTraitsUint64(row,true),row);
  for(const [name,options] of Object.entries(slots)){
    coverage[name]=options.length;
    for(const id of options) add({...example,[name]:id});
  }
  for(const colorway of slots.colorway){
    for(const outfits of slots.outfits)add({...example,colorway,outfits});
    for(const bg of slots.bg)add({...example,colorway,bg});
  }
  let count=0, maxBytes=0;
  for(const [packed,row] of cases) {
    const uri=await renderer.tokenURI(1,packed,{gasLimit});
    const prefix='data:application/json;base64,';
    assert(uri.startsWith(prefix));maxBytes=Math.max(maxBytes,uri.length);
    const json=JSON.parse(Buffer.from(uri.slice(prefix.length),'base64').toString());
    const {svg,html}=match(json,row,true);
    const {files,cid}=readArchive((await makeArchive(packed)).car);
    assert.equal(await folderCID(files),cid);
    assert(files['image.svg'].equals(Buffer.from(svg)),'Image mismatch: '+packed);
    assert(files['player.html'].equals(Buffer.from(html)),'3D mismatch: '+packed);
    digests.update(packed+' '+cid+'\n');
    if(++count%40===0)console.log('Equivalent S+ media',count,'/',cases.size);
  }
  assert.equal(count,cases.size);
  return {count,coverage,allOutfitsWithDyes:slots.outfits.length*slots.colorway.length,
    allBackgroundsWithDyes:slots.bg.length*slots.colorway.length,maxBytes,digest:digests.digest('hex')};
}
