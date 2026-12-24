// First excluded second, shared by the website and Pages API.
export const MINT_END = Date.parse('2026-12-31T23:59:00Z') / 1000;

export const EXTRA_NETWORKS=[["sei","Sei","ff4747"],["berachain","Berachain","ff973b"],["flow","Flow","13f8ac"],["soneium","Soneium","eadcfb"],["shape","Shape","e8f879"],["unichain","Unichain","ff58bc"],["ronin","Ronin","57aaff"],["solana","Solana","5bf6c4"],["gunz","GUNZ","f8ee48"],["hyperevm","HyperEVM","69edcb"],["somnia","Somnia","a98aff"],["monad","Monad","926aff"],["robinhood","Robinhood Chain","c1ff18"],["animechain","AnimeChain","fdb5d9"],["megaeth","MegaETH","b5dbff"],["ink","Ink","995bff"],["stable","Stable Chain","4ee6f9"],["arc","Arc","85acff"],["elysium","Elysium","ffd470"]];
// Bridge EIP-6963 + Preflight eth_call + SendTransaction inspirada no checkout do Quantum Chickens.
const ADDRESS_RE = /^0x[0-9a-f]{40}$/i;

export const TRAIT_LISTS = {
  bg: ['lab-chamber','opensea-dark','ethereum','base','polygon','bnb','arbitrum','optimism','avalanche','scroll','abstract','apechain','zora','omnichain','opensea-whale',...EXTRA_NETWORKS.map(n=>n[0])],
  base: ['icy','crimson','chrome','galactic','forest','midnight','glacier','orange','purple','red','cobalt','xray','liquid','butter','iridescent'],
  colorway: ['original','shadow','dusk','wildwood','winter'],
  expressions: ['chill','crybaby','bored','lockedin','smitten','confused','anxious','sparkly','rage','sus','spellbound','cursed','freefall','possessed','awkward'],
  outfits: ['baddie','streamer','camper','trashcan','athlete','cowpoke','goth','astronaut','traveler','jester','mage','mech','knight','magical','diamond','whale','cyberknight','nitrosuit','wumpusfit','none'],
  headwear: ['elven','headphones','piercings','banana','headband','sunglasses','cap','leaf','fire','halo','brain','cone','teddy','crown','ledger','sailcrown','diamondhalo','lasereyes','wumpusears','none'],
  shoes: ['sneakers','socks','wumpus','bionic','platforms','boots','kitty','skates','snow','icarus','clown','heels','ballet','cyber','none'],
  wearable: ['angel','stickers','tote','skateboard','dragon','takeout','wizstaff','wrench','mechwings','sword','tail','magstaff','butterfly','catpack','orbshield','trident','ethhalos','phoenix','nitrobot','none'],
  aura: ['blaze','blossom','prism','shock','fated','luster','bubbles','spooky','cursed','magnetic','radioactive','elemental','shimmer','witchy','superchain','openseapulse','whalevault','hyperdrive','godlightning','none']
};

export const RARITY_META = {
  DEFAULT: { label: 'NORMIE',    cls: 'bg-yellow-400 text-slate-950', tri: '#eab308' },
  COMMON:  { label: 'POOR',      cls: 'bg-emerald-500 text-slate-950', tri: '#10b981' },
  RARE:    { label: 'DEGEN',     cls: 'bg-sky-400 text-slate-950',     tri: '#38bdf8' },
  EPIC:    { label: 'HOLDER',    cls: 'bg-violet-500 text-white',      tri: '#a855f7' },
  ULTRA:   { label: 'WHALE',     cls: 'bg-orange-500 text-white',      tri: '#f97316' },
  NITRO:   { label: 'NITRO VIP', cls: 'bg-pink-500 text-white',        tri: '#ec4899' },
  NONE:    { label: 'NONE',      cls: 'bg-slate-600 text-white',       tri: '#475569' }
};

export function shortAddr(a) {
  return a ? `${a.slice(0, 6)}...${a.slice(-4)}` : '';
}

export function normalizeAccount(v) {
  return typeof v === 'string' && ADDRESS_RE.test(v) && !/^0x0{40}$/i.test(v) ? v.toLowerCase() : '';
}

export function parseChainId(v) {
  if (!/^(?:0x[0-9a-f]+|[0-9]+)$/i.test(String(v || ''))) return 0;
  const n = typeof v === 'string' && /^0x/i.test(v) ? Number.parseInt(v, 16) : Number(v);
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

const clean = (s, max = 64) => typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim().slice(0, max) : '';
const legacyName = p => p.isRabby ? 'Rabby Wallet' : p.isOKExWallet || p.isOkxWallet ? 'OKX Wallet' : p.isPhantom ? 'Phantom' : p.isBraveWallet ? 'Brave Wallet' : p.isCoinbaseWallet ? 'Coinbase Wallet' : p.isTrust ? 'Trust Wallet' : p.isMetaMask ? 'MetaMask' : 'Web3 Wallet';
const keyNorm = s => String(s || '').toLowerCase().replace(/[\s-]|wallet/g, '');

export async function discoverProviders(waitMs = 350) {
  const discovered = [], seen = new Set(), brands = new Set(), uuids = new Set();
  const add = (provider, info = {}, legacy = false) => {
    if (!provider || typeof provider.request !== 'function' || seen.has(provider) || discovered.length >= 24) return;
    const uuid = clean(info?.uuid, 64).toLowerCase();
    const name = legacy ? legacyName(provider) : (clean(info?.name) || legacyName(provider));
    const icon = !legacy && typeof info?.icon === 'string' && /^data:image\/(?:png|jpeg|webp|svg\+xml);base64,/i.test(info.icon) ? info.icon : '';
    if (legacy && name && brands.has(keyNorm(name))) return;
    if (!legacy && uuid && uuids.has(uuid)) return;
    seen.add(provider);
    if (uuid) uuids.add(uuid);
    if (name) brands.add(keyNorm(name));
    discovered.push({ provider, info: { name, icon, legacy, uuid } });
  };

  const onAnnounce = (e) => { try { add(e?.detail?.provider, e?.detail?.info, false); } catch {} };
  window.addEventListener('eip6963:announceProvider', onAnnounce);
  try {
    window.dispatchEvent(new window.Event('eip6963:requestProvider'));
    await new Promise(r => setTimeout(r, waitMs));
  } finally {
    window.removeEventListener('eip6963:announceProvider', onAnnounce);
  }

  try {
    const p = window.ethereum;
    const list = Array.isArray(p?.providers) && p.providers.length ? p.providers : (p ? [p] : []);
    for (const item of list) add(item, {}, true);
  } catch {}
  for (const getP of [() => window.rabby, () => window.phantom?.ethereum, () => window.okxwallet?.ethereum, () => window.coinbaseWalletExtension, () => window.trustwallet]) {
    try { const p = getP(); if (p) add(p, {}, true); } catch {}
  }
  return discovered;
}

export function packTraitsUint64(equipped = {}, superRare=false) {
  const keys = ['base', 'colorway', 'expressions', 'outfits', 'headwear', 'shoes', 'wearable', 'aura'];
  let packed = superRare===true ? 1n<<63n : 0n;
  keys.forEach((k, idx) => {
    const i = Math.max(0, (TRAIT_LISTS[k] || []).indexOf(String(equipped[k] || '')));
    packed |= (BigInt(i & 0xff) << BigInt(idx * 8));
  });
  // The unused upper nibble of the base byte stores the network background.
  const bg=BigInt(Math.max(0,TRAIT_LISTS.bg.indexOf(equipped.bg)));
  packed |= ((bg & 15n)<<4n) | ((bg>>4n)<<12n);
  return packed.toString();
}

export function unpackTraitsUint64(packed) {
  const keys = ['base', 'colorway', 'expressions', 'outfits', 'headwear', 'shoes', 'wearable', 'aura'];
  const value = BigInt(packed || 0) & ((1n<<63n)-1n);
  const equipped = {};
  keys.forEach((k, idx) => {
    let i = Number((value >> BigInt(idx * 8)) & 0xffn);
    // Base occupies only the lower nibble; the upper nibble is the background.
    if (k === 'base' || k === 'colorway') i &= 0x0f;
    equipped[k] = (TRAIT_LISTS[k] || [])[i] || '';
  });
  const bgIndex = Number(((value >> 4n) & 15n) | ((value >> 8n) & 240n));
  equipped.bg = TRAIT_LISTS.bg[bgIndex] || '';
  return equipped;
}

const TRAIT_TIER_MAP = {
  bg: {
    'lab-chamber': 'DEFAULT', 'opensea-dark': 'DEFAULT', ethereum: 'DEFAULT',
    base: 'COMMON', polygon: 'COMMON', bnb: 'COMMON',
    arbitrum: 'RARE', optimism: 'RARE', avalanche: 'RARE', scroll: 'RARE',
    abstract: 'EPIC', apechain: 'EPIC', zora: 'EPIC',
    omnichain: 'ULTRA', 'opensea-whale': 'ULTRA'
  },
  expressions: {
    chill: 'DEFAULT', crybaby: 'DEFAULT', bored: 'DEFAULT', lockedin: 'DEFAULT', smitten: 'DEFAULT', confused: 'DEFAULT',
    anxious: 'COMMON', sparkly: 'COMMON', rage: 'COMMON',
    sus: 'RARE', spellbound: 'RARE',
    cursed: 'EPIC', freefall: 'EPIC',
    possessed: 'NITRO', awkward: 'NITRO'
  },
  outfits: {
    baddie: 'DEFAULT', streamer: 'DEFAULT', camper: 'DEFAULT', trashcan: 'DEFAULT', athlete: 'DEFAULT', cowpoke: 'DEFAULT',
    goth: 'COMMON', astronaut: 'COMMON', traveler: 'COMMON', jester: 'COMMON',
    mage: 'RARE', mech: 'RARE', diamond: 'RARE',
    cyberknight: 'EPIC',
    whale: 'ULTRA',
    knight: 'NITRO', magical: 'NITRO', nitrosuit: 'NITRO', wumpusfit: 'NITRO'
  },
  headwear: {
    elven: 'DEFAULT', headphones: 'DEFAULT', piercings: 'DEFAULT', banana: 'DEFAULT', headband: 'DEFAULT', sunglasses: 'DEFAULT',
    cap: 'COMMON', leaf: 'COMMON', fire: 'COMMON', halo: 'COMMON',
    brain: 'RARE', cone: 'RARE', ledger: 'RARE',
    diamondhalo: 'EPIC',
    sailcrown: 'ULTRA',
    teddy: 'NITRO', crown: 'NITRO', lasereyes: 'NITRO', wumpusears: 'NITRO'
  },
  shoes: {
    sneakers: 'DEFAULT', socks: 'DEFAULT', wumpus: 'DEFAULT', bionic: 'DEFAULT', platforms: 'DEFAULT',
    boots: 'COMMON', kitty: 'COMMON', skates: 'COMMON', snow: 'COMMON',
    icarus: 'RARE', clown: 'RARE',
    heels: 'EPIC', ballet: 'EPIC',
    cyber: 'ULTRA'
  },
  wearable: {
    angel: 'DEFAULT', stickers: 'DEFAULT', tote: 'DEFAULT', skateboard: 'DEFAULT', takeout: 'DEFAULT', wrench: 'DEFAULT',
    wizstaff: 'COMMON', tail: 'COMMON', magstaff: 'COMMON', butterfly: 'COMMON',
    dragon: 'RARE', catpack: 'RARE', orbshield: 'RARE',
    mechwings: 'EPIC', sword: 'EPIC',
    trident: 'ULTRA', ethhalos: 'ULTRA',
    phoenix: 'NITRO', nitrobot: 'NITRO'
  },
  aura: {
    blaze: 'DEFAULT', blossom: 'DEFAULT', prism: 'DEFAULT', shock: 'DEFAULT', fated: 'DEFAULT', luster: 'DEFAULT',
    bubbles: 'COMMON', spooky: 'COMMON', cursed: 'COMMON', magnetic: 'COMMON',
    radioactive: 'RARE', elemental: 'RARE', shimmer: 'RARE',
    witchy: 'EPIC', superchain: 'EPIC',
    openseapulse: 'ULTRA', whalevault: 'ULTRA',
    hyperdrive: 'NITRO', godlightning: 'NITRO'
  }
};

export function getTraitRarity(layerKey, traitId) {
  if (traitId === 'none') return 'NONE';
  const list = TRAIT_LISTS[layerKey];
  if (!list) return '';
  const idx = list.indexOf(String(traitId || ''));
  if (idx === -1) return '';
  if (layerKey === 'base') return 'DEFAULT';
  if (layerKey === 'colorway') return ['DEFAULT', 'COMMON', 'RARE', 'EPIC', 'ULTRA'][idx] || 'DEFAULT';
  return TRAIT_TIER_MAP[layerKey]?.[String(traitId)] || 'COMMON';
}

export function isTraitUnlocked(layerKey, traitId, p = {}) {
  const rarity = getTraitRarity(layerKey, traitId);
  if (!rarity) return false;
  if (layerKey === 'base' || layerKey === 'colorway' || rarity === 'DEFAULT' || rarity === 'NONE') return true;
  // The creation flow only receives collection unlock bits, never a raw profile.
  // The Discord and wallet conditions in the rules below are independent alternatives.
  if (p?.unlocks) {
    if (p.eligible === false) return false;
    const idx = TRAIT_LISTS[layerKey].indexOf(traitId);
    if (layerKey !== 'bg' && (Number(p.unlocks[layerKey]) & (1 << idx))) return true;
    return isTraitUnlocked(layerKey, traitId, {onchain:p.onchain, eligible:true});
  }
  if (rarity === 'NITRO') return Boolean(p?.nitro);
  if (p?.eligible === false) return false;

  const age = Number(p?.ageDays || 0);
  const guilds = Number(p?.guildsCount || 0);
  const owned = Number(p?.ownedGuildsCount || 0);
  const admin = Number(p?.adminGuildsCount || 0);
  const conns = Number(p?.connectionsCount || 0);
  const gaming = Number(p?.gamingConnectionsCount || 0);
  const nitro = Boolean(p?.nitro);
  const hasBadge = Boolean(p?.hasBadge || (Array.isArray(p?.badges) && p.badges.length > 0) || Number(p?.publicFlags || 0) > 0);
  const ogBadge = Boolean(p?.ogBadgeBonus);
  const hasDecor = Boolean(p?.hasDecoration);
  const hasClan = Boolean(p?.hasClan);

  // OpenSea Wrapped + Onchain Multi-Chain + Web3 Followers signals
  const oc = p?.onchain || {};
  const topChain = String(oc.topChain || '');
  const chains = oc.chains || {};
  const nftCount = Number(oc.nftCount || 0);
  const totalTxs = Number(oc.totalTxs || 0);
  const activeChains = Number(oc.activeChainsCount || 0);
  const erc20Count = Number(oc.erc20Count || 0);
  const osEvents = Number(oc.osEventsCount || 0);
  const osVerified = Boolean(oc.osVerified);
  const osJoinedYear = Number(oc.osJoinedYear || 0);
  const followers = Number(oc.totalFollowers ?? p?.totalFollowers ?? 0);

  if (layerKey === 'bg') {
    if (topChain === traitId || oc.tradeCounts?.[traitId]>0) return true;
    if(EXTRA_NETWORKS.some(n=>n[0]===traitId))return false;
    if (Number(chains?.[traitId]?.txCount || 0) >= 1 || Number(chains?.[traitId]?.nftCount || 0) >= 1) return true;
    if (traitId === 'scroll' && Number(chains?.linea?.txCount || 0) >= 1) return true;
    if (rarity === 'COMMON') return totalTxs >= 5 || nftCount >= 1 || followers >= 5;
    if (rarity === 'RARE') return activeChains >= 2 || totalTxs >= 25 || followers >= 25;
    if (traitId === 'zora') return nftCount >= 5 || osEvents >= 3 || activeChains >= 2 || followers >= 50;
    if (rarity === 'EPIC') return activeChains >= 3 || nftCount >= 12 || osEvents >= 4 || followers >= 120;
    if (traitId === 'omnichain') return activeChains >= 4 || (activeChains >= 3 && totalTxs >= 100);
    if (traitId === 'opensea-whale') return nftCount >= 35 || totalTxs >= 300 || osEvents >= 10 || osVerified || followers >= 500;
    return false;
  }

  if (layerKey === 'expressions') {
    if (rarity === 'COMMON') return age >= 365;
    if (rarity === 'RARE') return age >= 730 || guilds >= 10 || followers >= 25;
    if (rarity === 'EPIC') return age >= 1095 || (ogBadge && age >= 730) || nftCount >= 12 || followers >= 120;
    if (rarity === 'ULTRA') return age >= 2190 || (ogBadge && age >= 1460) || followers >= 500;
  }
  if (layerKey === 'outfits') {
    if (rarity === 'COMMON') return age >= 365 || guilds >= 3 || totalTxs >= 1 || nftCount >= 1 || followers >= 1;
    if (rarity === 'RARE') return guilds >= 12 || totalTxs >= 15 || nftCount >= 3 || followers >= 25;
    if (rarity === 'EPIC') return guilds >= 35 || admin >= 1 || (ogBadge && guilds >= 20) || nftCount >= 12 || activeChains >= 3 || followers >= 120;
    if (rarity === 'ULTRA') return guilds >= 75 || (ogBadge && guilds >= 50) || nftCount >= 45 || totalTxs >= 300 || followers >= 500;
  }
  if (layerKey === 'headwear') {
    if (rarity === 'COMMON') return age >= 365;
    if (rarity === 'RARE') return guilds >= 12 || age >= 730 || hasClan || nftCount >= 3 || followers >= 25;
    if (rarity === 'EPIC') return admin >= 1 || guilds >= 35 || (hasBadge && age >= 730) || osEvents >= 4 || (osJoinedYear > 0 && osJoinedYear <= 2023) || followers >= 120;
    if (rarity === 'ULTRA') return (owned >= 1 && guilds >= 25) || guilds >= 75 || ogBadge || osVerified || nftCount >= 45 || followers >= 500;
  }
  if (layerKey === 'shoes') {
    if (rarity === 'COMMON') return age >= 365 && p?.hasAvatar !== false;
    if (rarity === 'RARE') return conns >= 1 || age >= 730 || hasDecor || activeChains >= 2 || followers >= 25;
    if (rarity === 'EPIC') return conns >= 2 || age >= 1460 || (hasDecor && age >= 730) || totalTxs >= 75 || followers >= 120;
    if (rarity === 'ULTRA') return conns >= 3 || age >= 2190 || ogBadge || totalTxs >= 300 || followers >= 500;
  }
  if (layerKey === 'wearable') {
    if (rarity === 'COMMON') return age >= 365 || conns >= 1 || guilds >= 5 || nftCount >= 1 || followers >= 1;
    if (rarity === 'RARE') return gaming >= 1 || age >= 730 || erc20Count >= 3 || nftCount >= 3 || followers >= 25;
    if (rarity === 'EPIC') return gaming >= 2 || age >= 1460 || (gaming >= 1 && hasBadge) || osEvents >= 4 || activeChains >= 3 || followers >= 120;
    if (rarity === 'ULTRA') return gaming >= 3 || (ogBadge && gaming >= 1) || nftCount >= 45 || totalTxs >= 300 || followers >= 500;
  }
  if (layerKey === 'aura') {
    if (rarity === 'COMMON') return age >= 365;
    if (rarity === 'RARE') return guilds >= 12 || totalTxs >= 15 || nftCount >= 3 || followers >= 25;
    if (rarity === 'EPIC') return (age >= 1460 && guilds >= 25) || (nitro && age >= 730) || activeChains >= 3 || nftCount >= 12 || followers >= 120;
    if (rarity === 'ULTRA') return (age >= 2190 && guilds >= 50) || (ogBadge && age >= 1460) || nftCount >= 45 || totalTxs >= 300 || osVerified || followers >= 500;
  }
  return false;
}

export function getTraitUnlockHint(layerKey, traitId, p = {}) {
  const rarity = getTraitRarity(layerKey, traitId);
  if (rarity === 'DEFAULT' || rarity === 'NONE' || layerKey === 'base' || layerKey === 'colorway') return 'Unlocked for everyone.';
  const ok = isTraitUnlocked(layerKey, traitId, p);
  const age = Number(p?.ageDays || 0);
  const guilds = Number(p?.guildsCount || 0);
  const conns = Number(p?.connectionsCount || 0);
  const gaming = Number(p?.gamingConnectionsCount || 0);
  const oc = p?.onchain || {};
  const nftCount = Number(oc.nftCount || 0);
  const totalTxs = Number(oc.totalTxs || 0);
  const activeChains = Number(oc.activeChainsCount || 0);
  const followers = Number(oc.totalFollowers ?? p?.totalFollowers ?? 0);

  if (p?.unlocks && layerKey !== 'bg') {
    if (p.eligible === false) return 'Your account does not meet the age requirement yet.';
    return ok ? 'Unlocked · ' + (RARITY_META[rarity]?.label || rarity) : 'Locked · ' + (RARITY_META[rarity]?.label || rarity);
  }
  if (rarity === 'NITRO') return ok ? 'Unlocked via active Discord Nitro (NITRO VIP).' : 'Requires Discord Nitro (NITRO VIP).';
  if (p?.eligible === false) return 'Your account does not meet the age requirement yet.';
  const rLabel = RARITY_META[rarity]?.label || rarity;
  if (ok) {
    if (layerKey === 'bg' && oc.topChain === traitId) return `Auto-matched: #1 NFT trading network (${oc.topChainName || traitId}).`;
    if (layerKey === 'bg') return `Unlocked via on-chain activity (${rLabel} backdrop).`;
    if (p?.ogBadgeBonus && (rarity === 'EPIC' || rarity === 'ULTRA')) return `Unlocked via Discord OG Badge / OpenSea stats (${rLabel}).`;
    return `Unlocked (${rLabel} tier achieved).`;
  }
  if (layerKey === 'bg') {
    if (traitId === 'omnichain') return `Locked (${rLabel}): use 4+ chains or 3+ chains & 100+ txs (yours: ${activeChains} chains, ${totalTxs} txs).`;
    if (traitId === 'opensea-whale') return `Locked (${rLabel}): 35+ NFTs, 300+ txs, 10+ OpenSea events, or 500+ followers (yours: ${followers} followers).`;
    return `Locked (${rLabel}): transact on ${traitId.toUpperCase()} or hit multi-chain/follower milestones.`;
  }
  if (layerKey === 'expressions') {
    const need = { COMMON: 365, RARE: 730, EPIC: 1095, ULTRA: 2190 }[rarity] || 365;
    const fNeed = { RARE: 25, EPIC: 120, ULTRA: 500 }[rarity];
    return `Locked (${rLabel}): need ${need.toLocaleString('en-US')}d on Discord${fNeed ? ` or ${fNeed}+ followers` : ''} (yours: ${age.toLocaleString('en-US')}d, ${followers} followers).`;
  }
  if (layerKey === 'outfits') {
    const need = { COMMON: 3, RARE: 12, EPIC: 35, ULTRA: 75 }[rarity] || 3;
    const fNeed = { COMMON: 1, RARE: 25, EPIC: 120, ULTRA: 500 }[rarity];
    return `Locked (${rLabel}): need ${need}+ servers, ${fNeed}+ followers, or Whale NFT milestone (yours: ${guilds} servers, ${nftCount} NFTs, ${followers} followers).`;
  }
  if (layerKey === 'headwear') {
    if (rarity === 'RARE') return `Locked (${rLabel}): need 12+ servers, 2y+ Discord, 3+ NFTs, or 25+ followers.`;
    if (rarity === 'EPIC') return `Locked (${rLabel}): need Admin/Mod, Badge+2y, OpenSea pre-2024/4+ events, 35+ servers, or 120+ followers.`;
    if (rarity === 'ULTRA') return `Locked (${rLabel}): need Owner+25 servers, OG Badge, 45+ NFTs, or 500+ followers.`;
  }
  if (layerKey === 'shoes') {
    const need = { RARE: 1, EPIC: 2, ULTRA: 3 }[rarity] || 1;
    const fNeed = { RARE: 25, EPIC: 120, ULTRA: 500 }[rarity];
    return `Locked (${rLabel}): need ${need}+ Discord links, veteran age, ${fNeed}+ followers, or multi-chain txs (yours: ${conns} links, ${followers} followers).`;
  }
  if (layerKey === 'wearable') {
    const need = { COMMON: 1, RARE: 1, EPIC: 2, ULTRA: 3 }[rarity] || 1;
    const fNeed = { COMMON: 1, RARE: 25, EPIC: 120, ULTRA: 500 }[rarity];
    return `Locked (${rLabel}): need ${need}+ gaming links, ${fNeed}+ followers, or OpenSea Whale milestone (yours: ${gaming} gaming, ${nftCount} NFTs, ${followers} followers).`;
  }
  if (layerKey === 'aura') {
    if (rarity === 'RARE') return `Locked (${rLabel}): need 12+ servers, 15+ txs, 3+ NFTs, or 25+ followers.`;
    if (rarity === 'EPIC') return `Locked (${rLabel}): need 4y+25 servers, Nitro+2y, 3+ chains, 12+ NFTs, or 120+ followers.`;
    if (rarity === 'ULTRA') return `Locked (${rLabel}): need 45+ NFTs, 300+ txs, OG 6y+50 servers, or 500+ followers.`;
  }
  return `Locked (${rLabel}) by Discord / OpenSea requirement.`;
}

export function computeCharacterRarity(equipped = {}, p = {}) {
  // Primary weight (~70%): OpenSea Wrapped, NFTs, multi-chain activity & Web3 followers
  const oc = p?.onchain || {};
  const nftCount = Number(oc.nftCount || 0);
  const totalTxs = Number(oc.totalTxs || 0);
  const activeChains = Number(oc.activeChainsCount || 0);
  const osEvents = Number(oc.osEventsCount || 0);
  const osJoinedYear = Number(oc.osJoinedYear || 0);
  const followers = Number(oc.totalFollowers ?? p?.totalFollowers ?? 0);

  const nftPts = Math.min(150, nftCount * 3) + (nftCount >= 45 ? 40 : nftCount >= 12 ? 22 : nftCount >= 1 ? 15 : 0);
  const osAgePts = osJoinedYear > 0 ? (osJoinedYear <= 2021 ? 45 : osJoinedYear <= 2023 ? 25 : 10) : 0;
  const osPts = Math.min(80, osEvents * 6) + osAgePts + (oc.osVerified ? 35 : 0);
  const chainPts = Math.min(75, activeChains * 15) + Math.min(85, Math.round(Math.sqrt(Math.max(0, totalTxs)) * 4.5));
  const followerPts = followers >= 1000 ? 175
    : followers >= 500 ? 140
      : followers >= 120 ? 90
        : followers >= 25 ? 45
          : followers >= 1 ? 18 : 0;
  const openseaScore = nftPts + osPts + chainPts + followerPts;

  // Secondary weight (~30%): Equipped Trait tiers + Discord Legacy/Badges
  const traitWeights = { NONE: 0, DEFAULT: 2, COMMON: 5, RARE: 10, EPIC: 17, ULTRA: 25, NITRO: 22 };
  let traitsScore = 0;
  for (const slot of ['bg', 'base', 'colorway', 'expressions', 'outfits', 'headwear', 'shoes', 'wearable', 'aura']) {
    const rar = getTraitRarity(slot, equipped[slot]);
    traitsScore += (traitWeights[rar] ?? 2);
  }
  const age = Number(p?.ageDays || 0);
  const guilds = Number(p?.guildsCount || 0);
  const owned = Number(p?.ownedGuildsCount || 0);
  const admin = Number(p?.adminGuildsCount || 0);
  const discordAgePts = age >= 2190 ? 45 : age >= 1460 ? 32 : age >= 730 ? 20 : age >= 365 ? 10 : 0;
  const discordGuildPts = Math.min(30, guilds >= 80 ? 30 : Math.floor(guilds / 3));
  const discordBadgePts = p?.ogBadgeBonus ? 40 : ((p?.hasBadge || (Array.isArray(p?.badges) && p.badges.length > 0)) ? 18 : 0);
  const discordRolePts = owned >= 1 ? 15 : admin >= 1 ? 8 : 0;
  const discordLegacyPts = discordAgePts + discordGuildPts + discordBadgePts + discordRolePts + (p?.nitro ? 25 : 0);
  const discordScore = traitsScore + (p?.unlocks ? p.legacyPoints : discordLegacyPts);

  const score = openseaScore + discordScore;

  const tier = score >= 620 ? { rank: 'S+', label: 'ONCHAIN GOD', cls: 'bg-amber-400 text-slate-950' }
    : score >= 440 ? { rank: 'S',  label: 'WHALE',       cls: 'bg-orange-500 text-white' }
      : score >= 260 ? { rank: 'A',  label: 'HOLDER',      cls: 'bg-violet-500 text-white' }
        : score >= 130 ? { rank: 'B',  label: 'DEGEN',       cls: 'bg-sky-400 text-slate-950' }
          : score >= 55  ? { rank: 'C',  label: 'POOR',        cls: 'bg-emerald-500 text-slate-950' }
            : { rank: 'D', label: 'BROKE', cls: 'bg-slate-400 text-slate-950' };

  const powerPct = Math.min(100, Math.max(4, Math.round((score / 850) * 100)));
  return { score, openseaScore, discordScore, traitsScore, followerPts, powerPct, ...tier };
}

// ABI for freeMint(bytes32,uint64,uint256,bytes). Reject legacy numeric IDs.
export const FREE_MINT_SELECTOR = '0x4caf4d68';
export const MEDIA_MINT_SELECTOR = '0x04577ea6';

const pad64 = (hexNoPrefix) => hexNoPrefix.padStart(64, '0');
export function encodeFreeMintCalldata(passId, packedTraits, deadline, signatureHex, selector = FREE_MINT_SELECTOR, mediaRoot) {
  const compact = selector === MEDIA_MINT_SELECTOR;
  if (compact ? (!/^0x[0-9a-f]{64}$/i.test(mediaRoot) || BigInt(mediaRoot)===0n) : (selector !== FREE_MINT_SELECTOR || mediaRoot !== undefined)) throw Error('Invalid media commitment.');
  if ( !/^0x[0-9a-f]{64}$/i.test(passId) || BigInt(passId) <= 0xffffffffffffffffn) throw Error('Invalid mint pass.');
  if (!/^0x[0-9a-f]{130}$/i.test(signatureHex) || !/^\d+$/.test(packedTraits) || BigInt(packedTraits) > 0xffffffffffffffffn || !Number.isSafeInteger(Number(deadline)) || Number(deadline) < 1) throw Error('Invalid voucher.');
  const passHex = passId.slice(2);
  const trHex = BigInt(packedTraits).toString(16);
  const dlHex = BigInt(deadline || 0).toString(16);
  const cleanSig = String(signatureHex || '0x').replace(/^0x/i, '');
  const sigByteLen = cleanSig.length / 2;
  const sigPaddedLen = Math.ceil(sigByteLen / 32) * 64;
  const sigData = cleanSig.padEnd(sigPaddedLen, '0');
  const offset = ((compact?5:4) * 32).toString(16);
  return selector +
    pad64(passHex) +
    pad64(trHex) +
    pad64(dlHex) +
    (compact?mediaRoot.slice(2):'') +
    pad64(offset) +
    pad64(sigByteLen.toString(16)) +
    sigData;
}

const KNOWN_ERROR_SELECTORS = {
  '589ed34b': 'Mint is currently closed on contract.',

  'a0811a93': 'This Discord account has already minted.',
  'de99dafe': 'This wallet has already minted.',
  '2057e0e2': 'Invalid mint pass.',
  '8baa579f': 'Invalid voucher signature.',
  'ee5806a2': 'Voucher expired. Please try again.'
};

export function parseWeb3Error(err) {
  const code = err?.code ?? err?.error?.code;
  if (code === 4001 || code === 'ACTION_REJECTED') return 'Transaction or signature rejected in wallet.';
  if (code === -32002) return 'A request is already pending in your wallet.';
  const raw = String(err?.data || err?.error?.data || err?.message || '');
  const hexSel = raw.match(/0x([0-9a-fA-F]{8})/)?.[1]?.toLowerCase();
  if (hexSel && KNOWN_ERROR_SELECTORS[hexSel]) return KNOWN_ERROR_SELECTORS[hexSel];
  if (/AlreadyMintedAccount/i.test(raw)) return 'This Discord account has already minted.';
  if (/AlreadyMintedWallet/i.test(raw)) return 'This wallet has already minted.';
  if (/insufficient funds/i.test(raw)) return 'Insufficient funds for gas (mint is 0.00 ETH free).';
  return clean(err?.shortMessage || err?.message || 'Wallet communication error.', 160);
}

export async function switchOrAddChain(provider, chainConfig) {
  if (!chainConfig?.chainId) return 0;
  const cur = parseChainId(await provider.request({ method: 'eth_chainId' }));
  if (cur === chainConfig.chainId) return cur;
  const targetHex = '0x' + Number(chainConfig.chainId).toString(16);
  try {
    await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: targetHex }] });
  } catch (err) {
    if (err?.code === 4902 && chainConfig.rpcUrl) {
      await provider.request({
        method: 'wallet_addEthereumChain',
        params: [{
          chainId: targetHex,
          chainName: chainConfig.chainName || `Chain ${chainConfig.chainId}`,
          nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 },
          rpcUrls: [chainConfig.rpcUrl],
          ...(chainConfig.explorerUrl ? { blockExplorerUrls: [chainConfig.explorerUrl] } : {})
        }]
      });
      // Some wallets only register the network and leave the previous chain active.
      if (parseChainId(await provider.request({ method:'eth_chainId' }))!==chainConfig.chainId) {
        await provider.request({ method:'wallet_switchEthereumChain', params:[{chainId:targetHex}] });
      }
    } else {
      throw err;
    }
  }
  return parseChainId(await provider.request({ method: 'eth_chainId' }));
}

export async function executeOnchainFreeMint({ provider, account, voucher, chainConfig, selector, onStatus, onSubmitted, nowMs = () => Date.now() }) {
  const checkTime=()=>{
    const now=nowMs();
    if(now >= MINT_END*1000)throw Error('Mint ended.');
    if(Math.floor(now/1000)>Number(voucher?.deadline))throw Error('Mint authorization expired. Please try again.');
  };
  checkTime();
  if(!chainConfig?.mintReady || chainConfig.mintMode!=='onchain')throw Error('Mint is closed.');
  if(!/^0x[0-9a-f]{40}$/i.test(chainConfig.contractAddress) ||
     chainConfig.contractAddress.toLowerCase()!==String(voucher?.contractAddress).toLowerCase())throw Error('Mint contract changed. Refresh before confirming.');
  const expected=chainConfig.mediaMode==='ipfs'?MEDIA_MINT_SELECTOR:FREE_MINT_SELECTOR;
  if(selector!==undefined&&selector!==expected)throw Error('Unexpected mint mode.');
  onStatus?.('Checking wallet network...');
  const actualChain=await switchOrAddChain(provider, chainConfig);
  if (!actualChain || actualChain!==Number(chainConfig.chainId) || Number(voucher.chainId)!==actualChain) throw Error('Switch to the mint network before continuing.');

  const calldata = encodeFreeMintCalldata(
    voucher.passId,
    voucher.packedTraits,
    voucher.deadline,
    voucher.signature,
    expected,
    voucher.mediaRoot
  );
  const txObj = { from: account, to: voucher.contractAddress, value: '0x0', data: calldata };

  checkTime();
  onStatus?.('Simulating mint preflight...');
  await provider.request({ method: 'eth_call', params: [txObj, 'latest'] });

  checkTime();
  onStatus?.('Confirm Free Mint (0.00 ETH) in your wallet...');
  const txHash = await provider.request({ method: 'eth_sendTransaction', params: [txObj] });

  onSubmitted?.(txHash);
  onStatus?.(`Tx submitted (${shortAddr(txHash)}). Waiting confirmation...`);
  for (let i = 0; i < 60; i++) {
    const receipt = await provider.request({ method: 'eth_getTransactionReceipt', params: [txHash] });
    if (receipt) {
      if (receipt.status === '0x0' || receipt.status === 0) {
        throw new Error('Transaction reverted on-chain.');
      }
      // Extrair tokenId do Transfer(address(0), to, tokenId) topic[3]
      const transferTopic = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
      const ev = (receipt.logs || []).find(l => (l.topics?.[0] || '').toLowerCase() === transferTopic && l.topics?.[3]);
      const tokenId = ev ? Number(BigInt(ev.topics[3])) : null;
      return { txHash, tokenId, blockNumber: parseChainId(receipt.blockNumber) };
    }
    await new Promise(r => setTimeout(r, 1500));
  }
  return { txHash, tokenId: null, blockNumber: null };
}
