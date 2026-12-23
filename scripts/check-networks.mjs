import assert from 'node:assert/strict';
import {rankSales} from '../lib/sales.mjs';
import {TRAIT_LISTS,packTraitsUint64,unpackTraitsUint64} from '../public/wallet.js';
assert.equal(TRAIT_LISTS.bg.length,34);
for(const bg of TRAIT_LISTS.bg)for(const colorway of TRAIT_LISTS.colorway){
 const obj={bg,colorway,base:'iridescent',expressions:'freefall',outfits:'mage',shoes:'icarus',wearable:'mechwings',headwear:'brain',aura:'bubbles'};
 assert.deepEqual(unpackTraitsUint64(packTraitsUint64(obj)),obj)
}
const a='0xabc',b='0xdef';
const sale=(chain,id,buyer=a,seller=b)=>({event_type:'sale',event_id:id,chain,buyer,seller,event_timestamp:id});
const pages=[{asset_events:[sale('base',1),sale('ink',2),sale('base',3,a,a),{...sale('base',4),event_type:'transfer'}],next:'second'},{asset_events:[sale('ink',2),sale('ink',5,b,a),sale('ape_chain',6)]}];
const result=await rankSales(a,{},async url=>{assert.equal(url.searchParams.get('event_type'),'sale');return Response.json(pages[url.searchParams.has('next')?1:0])});
assert.equal(result.status,'complete');assert.equal(result.ranked[0].id,'ink');assert.deepEqual(result.counts,{ink:2,base:1,apechain:1});
assert.equal((await rankSales(a,{},async()=>Response.json(pages[0]))).status,'partial');
assert.equal((await rankSales(a,{},async()=>Response.json({asset_events:[]}))).ranked.length,0);
assert.equal((await rankSales(a,null)).status,'unavailable');
console.log('170 roundtrips, paginated sales, duplicates, self transfers, aliases, missing and partial data OK')

const first=await rankSales(a,{},async u=>u.searchParams.has('next')?new Response(null,{status:429}):Response.json(pages[0]));
assert.equal(first.status,'partial');
const resumed=await rankSales(a,{},async u=>{assert.equal(u.searchParams.get('next'),'second');return Response.json(pages[1])},first.checkpoint);
assert.deepEqual(resumed.counts,result.counts);
assert.equal(resumed.status,'complete');
console.log('Resumed pagination OK');
