// Offline regression proof for the six masks, rarity points and guarded account flows.
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {statsOnly, subjectFor, mintPass, walletReceiptKey, sealSession, openSession} from '../lib/privacy.mjs';
import {TRAIT_LISTS,isTraitUnlocked,computeCharacterRarity} from '../public/wallet.js';
const wallets=[
  {}, {nftCount:2,activeChainsCount:1,totalTxs:5,totalFollowers:25,tradeCounts:{ink:4}},
  {nftCount:12,activeChainsCount:3,totalTxs:110,osJoinedYear:2021,erc20Count:4},
  {nftCount:100,osVerified:true,osEventsCount:900,totalFollowers:700,activeChainsCount:7,totalTxs:1300}
];
const ages=[365,729,730,1094,1095,1459,1460,2189,2190,3801];
const guilds=[0,1,3,5,10,12,20,25,34,35,49,50,74,75,80,111];
const fields=Object.keys(TRAIT_LISTS);
let checks=0,profiles=0,scored=0;
for(const ageDays of ages)for(const guildsCount of guilds)for(let k=0;k<12;++k){
 const p={eligible:true,snapshotLocked:true,ageDays,guildsCount,adminGuildsCount:k%2,ownedGuildsCount:k%3===2?1:0,connectionsCount:k%5,gamingConnectionsCount:k%4,hasBadge:k%2===0,ogBadgeBonus:k%4===0,hasAvatar:k%3>0,hasDecoration:k%5===1,hasClan:k%3===0,nitro:k%3===2};
 const slim=statsOnly({...p,username:'do-not-keep',globalName:'private',topServers:['secret'],discordId:'999999999999999999',avatar:'private'});
 assert.deepEqual(Object.keys(slim).sort(),['legacyPoints','snapshotLocked','unlocks']);
 assert.deepEqual(Object.keys(slim.unlocks),['expressions','outfits','headwear','shoes','wearable','aura']);
 assert.deepEqual(slim,statsOnly(slim));profiles++;
 for(const onchain of wallets){
   const a={...p,onchain}, b={...slim,eligible:true,onchain};
   const eq=Object.fromEntries(fields.map((f,i)=>[f,TRAIT_LISTS[f][(profiles+i)%TRAIT_LISTS[f].length]]));
   assert.deepEqual(computeCharacterRarity(eq,a),computeCharacterRarity(eq,b));scored++;
   for(const f of fields)for(const id of TRAIT_LISTS[f]){
      if(isTraitUnlocked(f,id,a)!==isTraitUnlocked(f,id,b))throw Error('Unlock mismatch '+f+'/'+id);
      checks++;
   }
 }
}
const cfg={accountKey:randomBytes(32).toString('hex'),sessionSecret:randomBytes(32).toString('hex'),contractAddress:'0x'+'2'.repeat(40),mintChainId:31337,requiredGuildId:'',minAccountAgeDays:365};
const id='900000000000000001';
const passId=mintPass(cfg,id),subject=subjectFor(cfg.accountKey,id);
assert.notEqual(passId,'0x'+subject);
assert.notEqual(passId,mintPass({...cfg,mintChainId:1},id));
assert.notEqual(passId,mintPass({...cfg,contractAddress:'0x'+'3'.repeat(40)},id));
assert.notEqual(subject,walletReceiptKey(cfg,cfg.contractAddress));
const session=sealSession({chain:31337,contract:cfg.contractAddress,passId,eligible:true,guild:'',policy:365},cfg.sessionSecret);
assert(openSession(session,cfg)?.eligible);
assert.equal(openSession(session,{...cfg,contractAddress:''}),null);
assert.equal(openSession(session,{...cfg,minAccountAgeDays:1}),null);
assert.equal(openSession(session,{...cfg,mintChainId:1}),null);
assert.equal(openSession(session,{...cfg,sessionSecret:'different'}),null);
console.log({profiles,scored,checks,errors:0});
