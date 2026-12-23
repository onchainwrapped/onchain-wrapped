import crypto from 'node:crypto';
import { TRAIT_LISTS, unpackTraitsUint64, isTraitUnlocked, computeCharacterRarity } from '../public/wallet.js';

// Domain-separated pseudonyms. No Discord name or snowflake beyond the OAuth callback.
// Keep ACCOUNT_KEY stable for this collection, independent of session & voucher key rotation.
const tag = (secret, purpose, value) => crypto.createHmac('sha256', secret)
  .update('Onchain Wrapped/2026/v2/' + purpose + '\0' + value, 'utf8').digest('hex');

export function validKey(key) {
  return typeof key === 'string' && /^[0-9a-f]{64}$/i.test(key) && !/^0+$/.test(key);
}
export function subjectFor(secret, rawId) {
  if (!validKey(secret) || !/^[1-9]\d{0,19}$/.test(rawId) || BigInt(rawId) > 0xffffffffffffffffn) {
    throw new Error('Verification unavailable.');
  }
  return tag(secret, 'subject', rawId);
}
export function mintPass(cfg, rawId) {
  if(!cfg.contractAddress) return null;
  if(!validKey(cfg.accountKey) || !/^[1-9]\d{0,19}$/.test(rawId)) throw Error('Verification unavailable.');
  // Derive from the ephemeral OAuth response independently from the unlock lookup key.
  return '0x'+tag(cfg.accountKey, 'pass', [cfg.mintChainId,cfg.contractAddress.toLowerCase(),rawId].join('/'));
}
export function walletCacheKey(cfg, address) {
  const key = cfg.accountKey || cfg.sessionSecret || crypto.randomBytes(32);
  return tag(key, 'wallet-stats', address.toLowerCase());
}
export function sealSession(session, secret) {
  const iv=crypto.randomBytes(12);
  const key=crypto.createHmac('sha256',secret).update('wrapped/session/v2').digest();
  const c=crypto.createCipheriv('aes-256-gcm',key,iv);
  const bytes=Buffer.concat([c.update(JSON.stringify({...session, expires:Date.now()+86400000}),'utf8'),c.final()]);
  return Buffer.concat([iv,bytes,c.getAuthTag()]).toString('base64url');
}
export function openSession(token, cfg) {
  if(!token || token.length > 4096 || !validKey(cfg.accountKey) || !/^[\w-]+$/.test(token))return null;
  try {
    const raw=Buffer.from(token,'base64url');
    const key=crypto.createHmac('sha256',cfg.sessionSecret).update('wrapped/session/v2').digest();
    const c=crypto.createDecipheriv('aes-256-gcm',key,raw.subarray(0,12));
    c.setAuthTag(raw.subarray(-16));
    const s=JSON.parse(Buffer.concat([c.update(raw.subarray(12,-16)),c.final()]).toString('utf8'));
    if(s.contract!==cfg.contractAddress.toLowerCase() || s.chain!==cfg.mintChainId)return null;
    if(cfg.contractAddress && s.eligible && !/^0x[a-f0-9]{64}$/.test(s.passId))return null;
    if(!Number.isFinite(s.expires)||s.expires<=Date.now()||s.policy!==cfg.minAccountAgeDays||s.guild!==cfg.requiredGuildId)return null;
    return s;
  } catch { return null }
}
const categories = ['expressions','outfits','headwear','shoes','wearable','aura'];
// Convert Discord data once. Only a bit per unlocked item and the combined score
// can leave the verification boundary. The order matches the packed artwork.
export function statsOnly(source) {
  const snapshotLocked = source.snapshotLocked === true;
  if (source.unlocks) {
    const {legacyPoints} = source;
    if (!Number.isInteger(legacyPoints) || legacyPoints < 0 || legacyPoints > 155)
      throw Error('Invalid unlock score.');
    const unlocks = {};
    for (const slot of categories) {
      const mask = source.unlocks[slot];
      if(!Number.isInteger(mask) || mask<0 || mask>=2**TRAIT_LISTS[slot].length)
        throw Error('Invalid unlock set.');
      unlocks[slot]=mask;
    }
    return {unlocks, legacyPoints, snapshotLocked};
  }
  const profile = {...source, hasClan:!!(source.hasClan || source.clanTag), onchain:null, totalFollowers:0};
  const unlocks = {};
  for(const slot of categories){
    unlocks[slot]=TRAIT_LISTS[slot].reduce((mask,id,i)=>isTraitUnlocked(slot,id,profile) ? mask | (1<<i) : mask,0);
  }
  const score = computeCharacterRarity({},profile);
  return {unlocks, legacyPoints:score.discordScore - score.traitsScore, snapshotLocked};
}

export function walletReceiptKey(cfg, wallet) {
  return tag(cfg.accountKey, 'wallet-receipt', [cfg.mintChainId,cfg.contractAddress.toLowerCase(),wallet.toLowerCase()].join('/'));
}
export function visualRecord(item) {
  if(!item) return null;
  const packedTraits=String(item.packedTraits);
  if(!/^\d{1,20}$/.test(packedTraits)||BigInt(packedTraits)>0xffffffffffffffffn)throw Error('Invalid artwork record.');
  const equipped=unpackTraitsUint64(packedTraits);
  for(const [k,options] of Object.entries(TRAIT_LISTS))if(!options.includes(equipped[k]))throw Error('Invalid artwork option.');
  return { tokenId:Number(item.tokenId),chainId:Number(item.chainId),txHash:/^0x[0-9a-f]{64}$/i.test(item.txHash)?item.txHash:null,packedTraits,equipped };
}
export function visualAttributes(equipped){
  const labels=['Background','Base','Colorway','Expression','Outfit','Headwear','Shoes','Wearable','Aura'];
  return Object.keys(TRAIT_LISTS).map((slot,i)=>({trait_type:labels[i],value:equipped[slot]}));
}
