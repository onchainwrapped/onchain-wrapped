import {TRAIT_LISTS as slots, packTraitsUint64 as pack,unpackTraitsUint64 as unpack} from '../public/wallet.js';
import {readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const keys=Object.keys(slots),base=Object.fromEntries(keys.map(k=>[k,slots[k][0]]));
const art=JSON.parse(readFileSync('onchain-art/manifest.json')).images;
for(const i of art){assert(existsSync('onchain-art/'+i.file));assert.equal(slots[i.layer][i.index],i.id)}
const seen=new Set;
let pairs=0;
for(const [i,k] of keys.entries())for(const id of slots[k]){
 if(k!=='colorway'&&id!=='none'){
 assert(existsSync((k==='bg'&&slots.bg.indexOf(id)>=15?'public/networks/':'public/assets/'+k+'/')+id+'.png'),id);
 assert.equal(art.filter(a=>a.layer===k&&a.id===id).length,k==='outfits'?5:1,id)
 }
 for(const other of keys.slice(i+1))for(const v of slots[other]){
 const row={...base,[k]:id,[other]:v};pairs++;
 for(const rare of [true,false]){
 const value=pack(row,rare);assert.equal(BigInt(value)>>63n,BigInt(rare));assert.deepEqual(unpack(value),row);
 seen.add(value);
 }
 }
}
console.log({pairs,uniquePacked:seen.size,all:keys.reduce((n,k)=>n*slots[k].length,1),assets:art.length});
