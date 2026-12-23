import { EXTRA_NETWORKS } from '../public/wallet.js';
const names={ethereum:'Ethereum',base:'Base',arbitrum:'Arbitrum',polygon:'Polygon',optimism:'Optimism',avalanche:'Avalanche',zora:'Zora',apechain:'ApeChain',abstract:'Abstract',bnb:'BNB Chain',scroll:'Scroll',...Object.fromEntries(EXTRA_NETWORKS.map(([id,name])=>[id,name]))};
const aliases={matic:'polygon',eth:'ethereum',bsc:'bnb',avalanchec:'avalanche',robinhoodchain:'robinhood',stablechain:'stable',gunzilla:'gunz',ape:'apechain'};
export async function rankSales(address,headers,request=fetch,checkpoint=null){
 const counts=new Map(checkpoint?.counts), seen=new Set(checkpoint?.seen), cursors=new Set(), latest=new Map(checkpoint?.latest);
 const addr=address.toLowerCase(),signal=AbortSignal.timeout(11000);
 let next=checkpoint?.next||'',status=next?'partial':'unavailable';
 try{
 if(headers)for(let page=0;page<20;page++){
 const url=new URL('https://api.opensea.io/api/v2/events/accounts/'+addr);
 url.searchParams.set('event_type','sale');url.searchParams.set('limit','50');
 if(next)url.searchParams.set('next',next);
 const res=await request(url,{headers,signal});
 if(!res.ok)break;
 const data=await res.json();if(!Array.isArray(data.asset_events))break;
 status='partial';
 for(const e of data.asset_events){
 if(e.event_type!=='sale')continue;
 const side=x=>String(x?.address||x||'').toLowerCase();
 const buyer=side(e.buyer), seller=side(e.seller);
 if(buyer===seller||![buyer,seller].includes(addr))continue;
 const nft=e.nft||e.asset||e.item;
 const raw=String(e.chain||nft?.chain||'').toLowerCase().replace(/[^a-z0-9]/g,'');
 const id=Object.hasOwn(aliases,raw)?aliases[raw]:raw;
 if(!Object.hasOwn(names,id))continue;
 const key=JSON.stringify([id,e.event_id||e.id||[e.transaction?.hash||e.transaction,e.order_hash,nft?.contract,nft?.identifier,e.event_timestamp,buyer,seller]]);
 if(seen.has(key))continue;
 seen.add(key);counts.set(id,(counts.get(id)||0)+1);
 latest.set(id,Math.max(latest.get(id)||0,Number(e.event_timestamp)||0));
 }
 next=data.next;if(!next){status='complete';break}
 if(cursors.has(next))break;cursors.add(next)
 }
 }catch{}
 const ranked=[...counts].map(([id,txCount])=>({id,name:names[id],txCount})).sort((a,b)=>b.txCount-a.txCount||latest.get(b.id)-latest.get(a.id)||a.id.localeCompare(b.id));
 return {status,ranked,counts:Object.fromEntries(counts),checkpoint:status==='partial'&&next&&seen.size<30000?{counts:[...counts],seen:[...seen],latest:[...latest],next}:null};
}
