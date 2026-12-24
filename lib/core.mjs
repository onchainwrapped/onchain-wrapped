import {subjectFor,mintPass,sealSession,openSession,statsOnly,visualRecord,validKey,walletCacheKey,walletReceiptKey} from './privacy.mjs';
import {preparePinnedMedia,makeArchive} from './mint-media.mjs';
import {rankSales} from './sales.mjs';
import crypto from 'node:crypto';
import { Interface, Wallet, getBytes, solidityPackedKeccak256 } from 'ethers';
import { MINT_END, packTraitsUint64, TRAIT_LISTS as SHARED_TRAIT_LISTS, isTraitUnlocked, computeCharacterRarity } from '../public/wallet.js';

const DISCORD_EPOCH_MS = 1420070400000;

const ASSET_VER = '2026v8';
const verUrl = (p) => `${p}?v=${ASSET_VER}`;

export const DEFAULT_ASSETS_MANIFEST = {
  bg: Object.fromEntries(SHARED_TRAIT_LISTS.bg.map((id,i)=>[id,verUrl((i>=15?'/networks/':'/assets/bg/')+id+'.png')])),
  base: Object.fromEntries(['icy','crimson','chrome','galactic','forest','midnight','glacier','orange','purple','red','cobalt','xray','liquid','butter','iridescent'].map(id => [id, verUrl(`/assets/base/${id}.png`)])),
  expressions: Object.fromEntries(['chill','crybaby','bored','lockedin','smitten','confused','anxious','sparkly','rage','sus','spellbound','cursed','freefall','possessed','awkward'].map(id => [id, verUrl(`/assets/expressions/${id}.png`)])),
  outfits: Object.fromEntries(['baddie','streamer','camper','trashcan','athlete','cowpoke','goth','astronaut','traveler','jester','mage','mech','knight','magical','diamond','whale','cyberknight','nitrosuit','wumpusfit'].map(id => [id, verUrl(`/assets/outfits/${id}.png`)])),
  headwear: Object.fromEntries(['elven','headphones','piercings','banana','headband','sunglasses','cap','leaf','fire','halo','brain','cone','teddy','crown','ledger','sailcrown','diamondhalo','lasereyes','wumpusears'].map(id => [id, verUrl(`/assets/headwear/${id}.png`)])),
  shoes: Object.fromEntries(['sneakers','socks','wumpus','bionic','platforms','boots','kitty','skates','snow','icarus','clown','heels','ballet','cyber'].map(id => [id, verUrl(`/assets/shoes/${id}.png`)])),
  wearable: Object.fromEntries(['angel','stickers','tote','skateboard','dragon','takeout','wizstaff','wrench','mechwings','sword','tail','magstaff','butterfly','catpack','orbshield','trident','ethhalos','phoenix','nitrobot'].map(id => [id, verUrl(`/assets/wearable/${id}.png`)])),
  aura: Object.fromEntries(['blaze','blossom','prism','shock','fated','luster','bubbles','spooky','cursed','magnetic','radioactive','elemental','shimmer','witchy','superchain','openseapulse','whalevault','hyperdrive','godlightning'].map(id => [id, verUrl(`/assets/aura/${id}.png`)])),
  models3d: {
    baseModel: verUrl('/assets/3d/yapper_base.glb'),
    headwear: {
      crown: verUrl('/assets/3d/prop_crown.glb'),
      sailcrown: verUrl('/assets/3d/prop_sailcrown.glb')
    },
    wearable: {
      dragon: verUrl('/assets/3d/prop_dragon.glb'),
      mechwings: verUrl('/assets/3d/prop_mechwings.glb'),
      trident: verUrl('/assets/3d/prop_trident.glb'),
      phoenix: verUrl('/assets/3d/prop_phoenix.glb'),
      sword: verUrl('/assets/3d/prop_sword.glb')
    }
  }
};

export { SHARED_TRAIT_LISTS as TRAIT_LISTS, packTraitsUint64 };

export function getDiscordAccountInfo(id, minAgeDays = 365, nowMs = Date.now()) {
  try {
    const raw = String(id || '').trim();
    if (!/^\d+$/.test(raw)) {
      return { valid: false, eligible: false, minAgeDays, reason: 'Invalid Discord ID.' };
    }
    const sf = BigInt(raw);
    if (sf <= 0n) {
      return { valid: false, eligible: false, minAgeDays, reason: 'Invalid Discord ID.' };
    }
    const createdAtMs = Number((sf >> 22n) + BigInt(DISCORD_EPOCH_MS));
    if (!Number.isFinite(createdAtMs) || createdAtMs < DISCORD_EPOCH_MS || createdAtMs > nowMs + 60000) {
      return { valid: false, eligible: false, minAgeDays, reason: 'Invalid or future Discord Snowflake.' };
    }
    const ageDays = Math.floor((nowMs - createdAtMs) / 86400000);
    const createdAt = new Date(createdAtMs).toISOString().slice(0, 10);
    const accountYear = new Date(createdAtMs).getUTCFullYear();
    const eligible = ageDays >= minAgeDays;
    return {
      valid: true,
      createdAtMs,
      createdAt,
      accountYear,
      ageDays,
      minAgeDays,
      eligible,
      reason: eligible
        ? ''
        : `Account created ${createdAt} (${ageDays}d). Minimum ${minAgeDays} days (1 year) required for Checkpoint 2026.`
    };
  } catch {
    return { valid: false, eligible: false, minAgeDays, reason: 'Invalid Discord ID.' };
  }
}

export function snowflakeYear(id, minAgeDays = 365) {
  return getDiscordAccountInfo(id, minAgeDays).accountYear || 2024;
}

const memoryFallback = { snapshots: {} };

export function createCloudflareKvStorage(env = {}) {
  const kv = env.YAPPERS_KV;
  if (kv && typeof kv.get === 'function' && typeof kv.put === 'function') {
    return {
      mode: 'cloudflare-kv',
      durable: true,
      async getUserSnapshot(subject) {
        return (await kv.get(`wrapped:stats:v2:${subject}`, 'json')) || null;
      },
      async saveUserSnapshot(subject, snapshot) {
        const key = `wrapped:stats:v2:${subject}`;
        const existing = await kv.get(key, 'json');
        if (existing) return existing;
        await kv.put(key, JSON.stringify(snapshot));
        return snapshot;
      },
      async getCache(key) {
        return (await kv.get(key, 'json')) || null;
      },
      async putCache(key, val, ttlSec = 600) {
        await kv.put(key, JSON.stringify(val), { expirationTtl: Math.max(60, Number(ttlSec || 600)) });
        return true;
      }
    };
  }

  const kvUrl = String(env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL || '').replace(/\/$/, '');
  const kvToken = String(env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || '');
  if (kvUrl && kvToken) {
    const kvGet = async (key, fallback) => {
      try {
        const res = await fetch(`${kvUrl}/get/${encodeURIComponent(key)}`, {
          headers: { Authorization: `Bearer ${kvToken}` }
        });
        if (!res.ok) return fallback;
        const j = await res.json();
        if (j?.result == null) return fallback;
        return typeof j.result === 'string' ? JSON.parse(j.result) : j.result;
      } catch {
        return fallback;
      }
    };
    const kvSet = async (key, val) => {
      try {
        const res = await fetch(`${kvUrl}/set/${encodeURIComponent(key)}`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${kvToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(JSON.stringify(val))
        });
        return res.ok;
      } catch {
        return false;
      }
    };
    return {
      mode: 'rest-kv',
      durable: true,
      async getUserSnapshot(subject) { return kvGet(`wrapped:stats:v2:${subject}`, null); },
      async saveUserSnapshot(subject, snapshot) {
        const key = `wrapped:stats:v2:${subject}`;
        const existing = await kvGet(key, null);
        if (existing) return existing;
        await kvSet(key, snapshot);
        return snapshot;
      }
    };
  }

  return {
    mode: 'memory-ephemeral',
    durable: false,
    async getUserSnapshot(subject) { return memoryFallback.snapshots[subject] || null; },
    async saveUserSnapshot(subject, snapshot) {
      if (memoryFallback.snapshots[subject]) return memoryFallback.snapshots[subject];
      memoryFallback.snapshots[subject] = snapshot;
      return snapshot;
    }
  };
}

function resolveRuntimeConfig(env = {}, request) {
  const reqUrl = new URL(request.url);
  const reqOrigin = reqUrl.origin;
  const publicUrl = String(env.PUBLIC_URL || reqOrigin).replace(/\/$/, '');

  const mintChainId = Number(env.MINT_CHAIN_ID || 57073);
  const chainName = env.CHAIN_NAME || (
    mintChainId === 31337 ? 'Anvil Local'
      : mintChainId === 1 ? 'Ethereum'
        : mintChainId === 57073 ? 'Ink'
          : mintChainId === 763373 ? 'Ink Sepolia'
            : mintChainId === 8453 ? 'Base'
              : mintChainId === 84532 ? 'Base Sepolia'
                : mintChainId === 11155111 ? 'Sepolia'
                  : `Chain ${mintChainId}`
  );
  const rpcUrl = env.RPC_URL || (
    mintChainId === 31337 ? 'http://127.0.0.1:8545'
      : mintChainId === 1 ? 'https://ethereum-rpc.publicnode.com'
        : mintChainId === 57073 ? 'https://rpc-gel.inkonchain.com'
          : mintChainId === 763373 ? 'https://rpc-gel-sepolia.inkonchain.com'
            : mintChainId === 84532 ? 'https://sepolia.base.org'
              : mintChainId === 8453 ? 'https://mainnet.base.org'
                : mintChainId === 11155111 ? 'https://ethereum-sepolia-rpc.publicnode.com'
                  : ''
  );
  const explorerUrl = String(env.EXPLORER_URL || (
    mintChainId === 1 ? 'https://etherscan.io'
      : mintChainId === 57073 ? 'https://explorer.inkonchain.com'
        : mintChainId === 763373 ? 'https://explorer-sepolia.inkonchain.com'
          : mintChainId === 8453 ? 'https://basescan.org'
            : mintChainId === 84532 ? 'https://sepolia.basescan.org'
              : mintChainId === 11155111 ? 'https://sepolia.etherscan.io'
                : ''
  )).replace(/\/$/, '');

  const discordClientId = String(env.DISCORD_CLIENT_ID || '');
  const discordClientSecret = String(env.DISCORD_CLIENT_SECRET || '');
  const contractAddress = String(env.CONTRACT_ADDRESS || '').trim();
  const mintSignerPrivateKey = String(env.MINT_SIGNER_PRIVATE_KEY || '').trim();
  const minAccountAgeDays = Math.max(0, Number(env.MIN_ACCOUNT_AGE_DAYS ?? 365));

  const sessionSecret = env.SESSION_SECRET || '';

  return {
    publicUrl,
    redirectUri: env.DISCORD_REDIRECT_URI || `${publicUrl}/api/auth/discord/callback`,
    discordClientId,
    discordClientSecret,
    discordBotToken: String(env.DISCORD_BOT_TOKEN || ''),
    requiredGuildId: String(env.REQUIRED_GUILD_ID || ''),
    autoJoinGuild: String(env.AUTO_JOIN_GUILD || 'false').toLowerCase() === 'true',
    discordInviteUrl: String(env.DISCORD_INVITE_URL || ''),
    openseaApiKey: String(env.OPENSEA_API_KEY || ''),
    minAccountAgeDays,
    mintChainId,
    chainName,
    rpcUrl,
    explorerUrl,
    contractAddress,
    mintSignerPrivateKey,
    mediaMode: env.MINT_MEDIA_MODE || 'onchain',
    inkRoyaltyBps: Number(env.INK_ROYALTY_BPS || 0),
    inkRenderer: String(env.INK_RENDERER || '').toLowerCase(),

    accountKey: String(env.ACCOUNT_KEY || ''),
    sessionSecret,
    runtime: env.RUNTIME || (env.YAPPERS_KV ? 'cloudflare-pages' : 'node-local')
  };
}

function signPayload(dataObj, secret, ttlSeconds = 7 * 86400) {
  const payload = { ...dataObj, exp: Math.floor(Date.now() / 1000) + ttlSeconds };
  const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(b64).digest('base64url');
  return `${b64}.${sig}`;
}

function verifyPayload(token, secret) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [b64, sig, extra] = token.split('.');
  if (extra !== undefined || !/^[a-zA-Z0-9_-]{43}$/.test(sig)) return null;
  const expected = crypto.createHmac('sha256', secret).update(b64).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
    if (parsed.exp && parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookiesHeader(cookieHeader = '') {
  const out = {};
  for (const part of String(cookieHeader || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    try { out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim()); } catch {}
  }
  return out;
}

function buildCookie(name, value, publicUrl, maxAgeSec = 7 * 86400) {
  const secure = publicUrl.startsWith('https://') ? '; Secure' : '';
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`;
}

function makeResponse(status, body = null, headersObj = {}, setCookies = []) {
  const headers = new Headers(headersObj);
  headers.set('Cache-Control','private, no-store');
  headers.set('Referrer-Policy','no-referrer');
  for (const c of setCookies) headers.append('Set-Cookie', c);
  return new Response(body, { status, headers });
}

function sendJson(status, payload, setCookies = []) {
  return makeResponse(
    status,
    JSON.stringify(payload),
    { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    setCookies
  );
}

async function readJsonBody(request) {
  const text = await request.text();
  if (text.length > 24 * 1024) throw new Error('Payload too large');
  return text ? JSON.parse(text) : {};
}

const mintEnded = () => Date.now() >= MINT_END * 1000;
function getPublicChainConfig(cfg) {
  const serverTimeMs = Date.now();
  const ended = serverTimeMs >= MINT_END*1000;
  const ready = !ended && cfg.mintReady;
  return {
    chainId: cfg.mintChainId,
    chainName: cfg.chainName,
    mediaMode: cfg.mediaMode,
    // Serve only the documented public endpoints. The server's RPC URL may be private.
    rpcUrl: cfg.mintChainId===57073 ? 'https://rpc-gel.inkonchain.com'
      : cfg.mintChainId===1 ? 'https://ethereum-rpc.publicnode.com' : undefined,
    explorerUrl: cfg.explorerUrl,
    contractAddress: cfg.contractAddress,
    maxSupply: null, unlimitedSupply: true,
    minAccountAgeDays: cfg.minAccountAgeDays,
    mintEndsAt: MINT_END, serverTimeMs, mintEnded: ended,
    mintReady: ready, mintMode: ready ? 'onchain' : 'closed',
    signerRequired: Boolean(cfg.contractAddress && cfg.mintSignerPrivateKey),
    baseTokenUri: `${cfg.publicUrl}/api/metadata/`
  };
}

const ONCHAIN_RPCS = [
  ['ethereum',  'Ethereum',  ['https://eth.drpc.org', 'https://ethereum-rpc.publicnode.com']],
  ['base',      'Base',      ['https://mainnet.base.org', 'https://base-rpc.publicnode.com']],
  ['arbitrum',  'Arbitrum',  ['https://arb1.arbitrum.io/rpc', 'https://arbitrum-one-rpc.publicnode.com']],
  ['optimism',  'Optimism',  ['https://mainnet.optimism.io', 'https://optimism-rpc.publicnode.com']],
  ['polygon',   'Polygon',   ['https://polygon-bor-rpc.publicnode.com', 'https://polygon.drpc.org']],
  ['bnb',       'BNB Chain', ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.binance.org']],
  ['avalanche', 'Avalanche', ['https://avalanche-c-chain-rpc.publicnode.com', 'https://api.avax.network/ext/bc/C/rpc']],
  ['zora',      'Zora',      ['https://rpc.zora.energy']],
  ['abstract',  'Abstract',  ['https://api.mainnet.abs.xyz']],
  ['apechain',  'ApeChain',  ['https://rpc.apechain.com/http']],
  ['scroll',    'Scroll',    ['https://scroll-rpc.publicnode.com', 'https://rpc.scroll.io']],
  ['linea',     'Linea',     ['https://rpc.linea.build', 'https://linea-rpc.publicnode.com']]
];

async function cacheRead(storage, key) {
  if (storage && typeof storage.getCache === 'function') {
    const v = await storage.getCache(key);
    if (v) return v;
  }
  const hit = memoryFallback.cache?.[key];
  if (hit && hit.exp > Date.now()) return hit.val;
  return null;
}

async function cacheWrite(storage, key, val, ttlSec = 600) {
  if (!memoryFallback.cache) memoryFallback.cache = {};
  memoryFallback.cache[key] = { val, exp: Date.now() + ttlSec * 1000 };
  if (storage && typeof storage.putCache === 'function') {
    try { await storage.putCache(key, val, ttlSec); } catch {}
  }
}

const OPENSEA_HOLDING_CHAINS = ['ethereum', 'base', 'arbitrum', 'optimism', 'polygon', 'avalanche', 'zora', 'ape_chain'];

async function fetchOpenSeaNftHoldings(addr, osHeaders) {
  if (!osHeaders) return { ok: false, nftCount: 0, topCollections: [], chainCounts: {} };
  const chainCounts = {};
  const collections = [];
  let ok = false;
  let pagesLeft = 12;

  const readPage = async (chain, next) => {
    const url = new URL(`https://api.opensea.io/api/v2/chain/${chain}/account/${addr}/nfts`);
    url.searchParams.set('limit', '200');
    if (next) url.searchParams.set('next', next);
    const res = await fetch(url, { headers: osHeaders, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return { nfts: [], next: '' };
    ok = true;
    const json = await res.json();
    return {
      nfts: Array.isArray(json?.nfts) ? json.nfts : [],
      next: String(json?.next || '')
    };
  };

  const states = OPENSEA_HOLDING_CHAINS.map(chain => ({ chain, next: '', done: false }));
  for (let wave = 0; wave < 3 && pagesLeft > 0; wave += 1) {
    const active = states.filter(s => !s.done).slice(0, pagesLeft);
    if (!active.length) break;
    pagesLeft -= active.length;
    const pages = await Promise.all(active.map(async (state) => {
      try {
        return { state, page: await readPage(state.chain, state.next) };
      } catch {
        return { state, page: { nfts: [], next: '' } };
      }
    }));
    for (const { state, page } of pages) {
      let added = 0;
      for (const nft of page.nfts) {
        added += 1;
        const name = String(nft?.collection || '').trim();
        if (name) collections.push(name);
      }
      chainCounts[state.chain] = (chainCounts[state.chain] || 0) + added;
      state.next = page.next;
      state.done = !page.next;
    }
  }

  return {
    ok,
    nftCount: Object.values(chainCounts).reduce((sum, n) => sum + n, 0),
    topCollections: [...new Set(collections)].slice(0, 4),
    chainCounts
  };
}

const NATIVE_TOKEN_ADDRESSES = new Set([
  '0x0000000000000000000000000000000000000000',
  '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee'
]);

function isPositiveTokenBalance(token) {
  const qty = Number(token?.quantity);
  if (Number.isFinite(qty) && qty > 0) return true;
  const raw = String(token?.quantity_raw ?? '').trim();
  return raw !== '' && raw !== '0' && !/^0+$/.test(raw);
}

async function fetchOpenSeaErc20Holdings(addr, osHeaders) {
  const headers = osHeaders || { Accept: 'application/json' };
  const seen = new Set();
  let cursor = '';
  let ok = false;
  try {
    for (let page = 0; page < 12; page += 1) {
      const url = new URL(`https://api.opensea.io/api/v2/account/${addr}/tokens`);
      url.searchParams.set('limit', '100');
      if (cursor) url.searchParams.set('cursor', cursor);
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
      if (!res.ok) break;
      ok = true;
      const json = await res.json();
      const balances = Array.isArray(json?.token_balances) ? json.token_balances : [];
      for (const token of balances) {
        if (token?.identifier != null || token?.token_id != null) continue;
        const standard = String(token?.standard || token?.token_standard || '').toLowerCase();
        if (standard.includes('721') || standard.includes('1155')) continue;
        const contract = String(token?.address || '').trim().toLowerCase();
        if (!/^0x[0-9a-f]{40}$/.test(contract) || NATIVE_TOKEN_ADDRESSES.has(contract)) continue;
        if (!isPositiveTokenBalance(token)) continue;
        const chain = String(token?.chain || '').trim().toLowerCase();
        seen.add(`${chain}:${contract}`);
      }
      cursor = String(json?.next || '');
      if (!cursor || !balances.length) break;
    }
  } catch {}
  return { ok, erc20Count: seen.size };
}

export async function fetchOnchainProfile(address, cfg, storage, refresh = false) {
  const addr = String(address || '').trim().toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(addr)) return null;
  const walletKey = walletCacheKey(cfg,addr);
  const cacheKey = `wrapped:os:v6:${walletKey}`;
  if (!refresh) {
    const cached = await cacheRead(storage, cacheKey);
    if (cached && cached.fetchedAt) return cached;
  }

  const osApiKey = cfg.openseaApiKey;
  const osHeaders = osApiKey ? { 'x-api-key': osApiKey, Accept: 'application/json' } : null;

  const rpcPromise = Promise.allSettled(ONCHAIN_RPCS.map(async ([id, name, urls]) => {
    for (const url of urls) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_getTransactionCount', params: [addr, 'latest'] }),
          signal: AbortSignal.timeout(2600)
        });
        const j = await res.json();
        if (j?.result) {
          return { id, name, txCount: parseInt(j.result, 16) || 0 };
        }
      } catch {}
    }
    return { id, name, txCount: 0 };
  }));

  const rsHeaders = { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 discord-yappers-2026/1.0' };
  const routescan721P = fetch(`https://api.routescan.io/v2/network/mainnet/evm/all/address/${addr}/erc721-holdings?limit=25&count=true`, { headers: rsHeaders, signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : null).catch(() => null);
  const routescan1155P = fetch(`https://api.routescan.io/v2/network/mainnet/evm/all/address/${addr}/erc1155-holdings?limit=15&count=true`, { headers: rsHeaders, signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : null).catch(() => null);
  const routescan20P = fetch(`https://api.routescan.io/v2/network/mainnet/evm/all/address/${addr}/erc20-holdings?limit=25&count=true`, { headers: rsHeaders, signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : null).catch(() => null);

  const efpP = fetch(`https://api.ethfollow.xyz/api/v1/users/${addr}/stats`, { headers: rsHeaders, signal: AbortSignal.timeout(3500) }).then(r => r.ok ? r.json() : null).catch(() => null);
  const w3bP = fetch(`https://api.web3.bio/profile/${addr}`, { headers: rsHeaders, signal: AbortSignal.timeout(3800) }).then(r => r.ok ? r.json() : null).catch(() => null);

  const osAccP = osHeaders
    ? fetch(`https://api.opensea.io/api/v2/accounts/${addr}`, { headers: osHeaders, signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : null).catch(() => null)
    : Promise.resolve(null);
  const osEvP = osHeaders
    ? fetch(`https://api.opensea.io/api/v2/events/accounts/${addr}?limit=40`, { headers: osHeaders, signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : null).catch(() => null)
    : Promise.resolve(null);
  const progressKey='wrapped:trade-progress:v2:'+walletKey;
  const progress=await cacheRead(storage,progressKey);
  const salesP=rankSales(addr,osHeaders,fetch,progress?.next?progress:null);
  const osNftP = fetchOpenSeaNftHoldings(addr, osHeaders);
  const osErc20P = fetchOpenSeaErc20Holdings(addr, osHeaders);

  const [rpcList, rs721, rs1155, rs20, efp, w3b, osAcc, osEv, osNfts, osErc20] = await Promise.all([
    rpcPromise, routescan721P, routescan1155P, routescan20P, efpP, w3bP, osAccP, osEvP, osNftP, osErc20P
  ]);

  const chains = {};
  const chainRank = [];
  for (const r of rpcList) {
    if (r.status === 'fulfilled' && r.value) {
      const { id, name, txCount } = r.value;
      const osChainId = id === 'apechain' ? 'ape_chain' : id;
      chains[id] = { id, name, txCount, nftCount: Number(osNfts?.chainCounts?.[osChainId] || 0) };
      chainRank.push(chains[id]);
    }
  }
  chainRank.sort((a, b) => b.txCount - a.txCount);

  const osEvents = Array.isArray(osEv?.asset_events) ? osEv.asset_events : [];
  const sales=await salesP;
  if(sales.checkpoint)await cacheWrite(storage,progressKey,sales.checkpoint,900);
  else if(progress?.next && sales.status==='complete')await cacheWrite(storage,progressKey,{},60);
  const topChainObj = (sales.status==='complete' && sales.ranked[0]) || {id:'',name:'',txCount:0};
  const totalTxs = chainRank.reduce((s, c) => s + (c.txCount || 0), 0);
  const activeChainsCount = chainRank.filter(c => c.txCount > 0).length;

  const c721 = Number(rs721?.count ?? rs721?.items?.length ?? 0);
  const c1155 = Number(rs1155?.count ?? rs1155?.items?.length ?? 0);
  const routescanNftCount = c721 + c1155;
  const openseaNftCount = Number(osNfts?.nftCount || 0);
  const nftCount = Math.max(routescanNftCount, openseaNftCount);
  let erc20Count = Math.max(
    Number(osErc20?.erc20Count || 0),
    Number(rs20?.count ?? rs20?.items?.length ?? 0)
  );
  if (erc20Count <= 0) {
    try {
      const ep = await fetch(`https://api.ethplorer.io/getAddressInfo/${addr}?apiKey=freekey`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(8000)
      }).then(r => r.ok ? r.json() : null);
      const tokens = Array.isArray(ep?.tokens) ? ep.tokens.length : 0;
      if (tokens > erc20Count) erc20Count = tokens;
    } catch {}
  }
  let farcasterFollowers = 0;
  let lensFollowers = 0;
  if (Array.isArray(w3b)) {
    for (const prof of w3b) {
      if (prof?.platform === 'farcaster') {
        farcasterFollowers = Math.max(farcasterFollowers, Number(prof.social?.follower || 0));
      }
      if (prof?.platform === 'lens') {
        lensFollowers = Math.max(lensFollowers, Number(prof.social?.follower || 0));
      }
    }
  }
  const efpFollowers = Number(efp?.followers_count || 0);
  const osFollowers = Number(osAcc?.follower_count || 0);
  const totalFollowers = osFollowers + farcasterFollowers + lensFollowers + efpFollowers;
  const osJoinedDate = String(osAcc?.joined_date || '');
  const osJoinedYear = /^\d{4}/.test(osJoinedDate) ? Number(osJoinedDate.slice(0, 4)) : 0;

  const result = {
    topChain: topChainObj.id,
    topChainName: topChainObj.name,
    topChainTxs: topChainObj.txCount,
    totalTxs,
    activeChainsCount,
    chains,
    topChains: sales.ranked.slice(0,5), tradeCounts:sales.counts, tradeStatus:sales.status,
    nftCount,
    erc20Count,
    osVerified: Boolean(osAcc?.is_verified),
    osJoinedYear,
    osEventsCount: osEvents.length,
    osFollowers,
    efpFollowers,
    farcasterFollowers,
    lensFollowers,
    totalFollowers,
    fetchedAt: new Date().toISOString()
  };
  if(sales.status==='complete') await cacheWrite(storage, cacheKey, result, 600);
  return result;
}

const counterCache = new WeakMap();
const readiness = new Map();
async function checkContract(cfg){
  try{
    const signer=new Wallet(cfg.mintSignerPrivateKey).address;
    const key=[cfg.rpcUrl,cfg.mintChainId,cfg.contractAddress,signer,cfg.minAccountAgeDays,cfg.mediaMode,cfg.inkRoyaltyBps,cfg.inkRenderer].join(':');
    if(readiness.get(key)?.until>Date.now())return readiness.get(key).value;
    const abi=new Interface(['function MINT_END() view returns(uint256)','function mintOpen() view returns(bool)','function signer() view returns(address)','function renderer() view returns(address)','function minAccountAge() view returns(uint256)','function mintPrice() view returns(uint256)','function authorizationVersion() view returns(uint256)',
      'function royaltyInfo(uint256,uint256) view returns(address,uint256)','function getTransferValidator() view returns(address)',
      'function getTransferValidationFunction() view returns(bytes4,bool)','function supportsInterface(bytes4) view returns(bool)']);
    const rpc=async(method,params)=>{
      const resp=await fetch(cfg.rpcUrl,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(5000)});
      if(!resp.ok)throw Error('RPC unavailable');
      return (await resp.json()).result;
    };
    const call=async (name,args=[])=>abi.decodeFunctionResult(name,await rpc('eth_call',[{to:cfg.contractAddress,data:abi.encodeFunctionData(name,args)},'latest']));
    const read=async name=>(await call(name))[0];
    const value=(async()=>{
      if(Number(await rpc('eth_chainId',[]))!==cfg.mintChainId||!await read('mintOpen')||await read('authorizationVersion')!==(cfg.mediaMode==='ipfs'?3n:2n))return false;
      const [who,renderer,age,price,end]=await Promise.all(['signer','renderer','minAccountAge','mintPrice','MINT_END'].map(read));
      if(end!==BigInt(MINT_END))return false;
      if(cfg.mintChainId===57073){
        if(![500,1000].includes(cfg.inkRoyaltyBps)||renderer.toLowerCase()!==cfg.inkRenderer)return false;
        const [validator,[selector,isView],[payee,amount],[creator]]=await Promise.all([
          read('getTransferValidator'),call('getTransferValidationFunction'),call('royaltyInfo',[1,10000]),call('supportsInterface',['0xad0d7f6c'])
        ]);
        if(!creator||validator!=='0xA000027A9B2802E1ddf7000061001e5c005A0000'||selector!=='0xcaee23ea'||!isView||
          payee!=='0xE581661169Cb0D1cb676adC96bd3886CAe245A3E'||amount!==BigInt(cfg.inkRoyaltyBps))return false;
      }
      return (cfg.mediaMode!=='ipfs'||renderer.toLowerCase()===cfg.contractAddress.toLowerCase()) && who===signer && price===0n && Number(age)===cfg.minAccountAgeDays*86400 && /^0x[0-9a-f]{2,}$/i.test(await rpc('eth_getCode',[renderer,'latest']));
    })().catch(()=>false);
    readiness.set(key,{until:Date.now()+10000,value});
    return value;
  }catch{return false}
}

export async function handleApiRequest(request, env = {}, customStorage = null, customAssetsManifest = null) {
  const cfg = resolveRuntimeConfig(env, request);
  const authReady = Boolean(cfg.discordClientId && cfg.discordClientSecret && env.SESSION_SECRET && validKey(cfg.accountKey));
  cfg.mintReady = Boolean(!mintEnded() && authReady && env.MINT_ENABLED === "true" && cfg.discordClientId && cfg.discordClientSecret && cfg.contractAddress && cfg.mintSignerPrivateKey && env.MINT_DB);
  if (cfg.mediaMode==='ipfs') {
    cfg.mintReady=Boolean(cfg.mintReady && (cfg.mintChainId===1||cfg.mintChainId===31337) &&
      env.IPFS_PINATA_JWT && /^https:\/\/[a-z0-9.-]+\/?$/i.test(env.IPFS_GATEWAY||'') && env.YAPPERS_KV);
  } else if (cfg.mediaMode!=='onchain') cfg.mintReady=false;
  const storage = customStorage || createCloudflareKvStorage(env);
  const url = new URL(request.url);
  const pathname = url.pathname;
  if(cfg.mintReady && ['/api/mint','/api/session','/api/health'].includes(pathname))cfg.mintReady=await checkContract(cfg);
  const method = request.method.toUpperCase();
  const db = env.MINT_DB;
  const lookup = async (column, value) => {
    if (!db) return null;
    const row = await db.prepare('SELECT payload FROM mint_receipts WHERE '+column+' = ?').bind(value).first();
    return row ? visualRecord(JSON.parse(row.payload)) : null;
  };
  const count = async () => {
    if (!db) return 0;
    let cached = counterCache.get(db);
    if (!cached || cached.until < Date.now()) {
      cached = { until: Date.now()+15000, value: db.prepare('SELECT COUNT(*) AS n FROM mint_receipts').first().then(row=>row.n) };
      counterCache.set(db,cached);
      cached.value.catch(()=>counterCache.delete(db));
    }
    return cached.value;
  };
  const cookies = parseCookiesHeader(request.headers.get('cookie') || '');

  // No RPC, account lookup or database query needed to resync a resumed tab.
  if (pathname === '/api/mint-clock' && method === 'GET') {
    return sendJson(200,{serverTimeMs:Date.now(),mintEndsAt:MINT_END});
  }

  // The issuer is also public in the NFT constructor. Never echo malformed key input.
  // Only health exposes the address, never the key or a signed message.
  // GET /api/health
  if (pathname === '/api/health') {
    let voucherSigner = null;
    if (cfg.mintChainId===57073 && cfg.mediaMode==='onchain' && cfg.mintSignerPrivateKey) {
      try { voucherSigner = new Wallet(cfg.mintSignerPrivateKey).address; } catch {}
    }
    return sendJson(200, {
      ok: true,
      voucherSigner,
      runtime: cfg.runtime,
      mintStorage: db ? 'D1' : 'unbound',
      storageMode: storage.mode,
      durableStorage: storage.durable,
      oauthConfigured: authReady,
      botConfigured: Boolean(cfg.discordBotToken),
      guildGateRequired: Boolean(cfg.requiredGuildId),
      minAccountAgeDays: cfg.minAccountAgeDays,
      redirectUri: cfg.redirectUri,
      totalMints: await count(),
      web3: getPublicChainConfig(cfg)
    });
  }

  // GET /api/assets-manifest
  if (pathname === '/api/assets-manifest' && method === 'GET') {
    return sendJson(200, { manifest: customAssetsManifest || DEFAULT_ASSETS_MANIFEST });
  }

  // GET /api/session
  if (pathname === '/api/session' && method === 'GET') {
    const session = authReady ? openSession(cookies.yapper_sid,cfg) : null;
    const sessionUser = session ? {...statsOnly(session.stats),eligible:!!session.eligible} : null;
    // A pre-v2 cookie held profile fields. Replace it on the first visit.
    const clear = ['yapper_mint','yapper_recap', ...(!session?['yapper_sid']:[])]
      .filter(name=>cookies[name]).map(name=>buildCookie(name,'',cfg.publicUrl,0));
    return sendJson(200, {
      oauthConfigured: authReady,
      guildGateRequired: Boolean(cfg.requiredGuildId),
      discordInviteUrl: cfg.discordInviteUrl,
      minAccountAgeDays: cfg.minAccountAgeDays,
      authenticated: Boolean(sessionUser),
      user: sessionUser,
      totalMints: await count(),
      web3: getPublicChainConfig(cfg)
    }, clear);
  }

  // GET /api/auth/discord
  if (pathname === '/api/auth/discord' && method === 'GET') {
    if (!authReady) {
      return sendJson(400, {
        error: 'Discord OAuth2 is not configured yet.',
        redirectUri: cfg.redirectUri
      });
    }
    const st = crypto.randomBytes(16).toString('hex');
    const signedState = signPayload({ st }, cfg.sessionSecret, 600);
    const scope = (cfg.autoJoinGuild && cfg.requiredGuildId) ? 'identify guilds connections guilds.join' : 'identify guilds connections';
    const authUrl = new URL('https://discord.com/oauth2/authorize');
    authUrl.searchParams.set('client_id', cfg.discordClientId);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('redirect_uri', cfg.redirectUri);
    authUrl.searchParams.set('scope', scope);
    authUrl.searchParams.set('state', st);

    return makeResponse(
      302,
      null,
      { Location: authUrl.toString() },
      [buildCookie('yapper_oauth', signedState, cfg.publicUrl, 600)]
    );
  }

  // GET /api/auth/discord/callback
  if (pathname === '/api/auth/discord/callback' && method === 'GET') {
    if (url.searchParams.get('error')) {
      return makeResponse(302, null, { Location: '/?oauth=cancelled' }, [
        buildCookie('yapper_oauth', '', cfg.publicUrl, 0)
      ]);
    }
    if (!authReady) return sendJson(503, {error:'Login unavailable.'});
    const code = url.searchParams.get('code');
    const st = url.searchParams.get('state');
    const savedState = verifyPayload(cookies.yapper_oauth, cfg.sessionSecret);
    if (!code || !st || !savedState || savedState.st !== st) {
      return makeResponse(400, 'Invalid or expired OAuth2 state.', { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    try {
      const tokenRes = await fetch('https://discord.com/api/v10/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: cfg.discordClientId,
          client_secret: cfg.discordClientSecret,
          grant_type: 'authorization_code',
          code,
          redirect_uri: cfg.redirectUri
        })
      });
      const tokenData = await tokenRes.json();
      if (!tokenRes.ok || !tokenData.access_token) {
        return sendJson(502, { error: 'Failed to exchange OAuth2 code' });
      }
      const headers = { Authorization: `Bearer ${tokenData.access_token}` };
      const [meRes, guildsRes, connRes] = await Promise.all([
        fetch('https://discord.com/api/v10/users/@me', { headers }),
        fetch('https://discord.com/api/v10/users/@me/guilds', { headers }),
        fetch('https://discord.com/api/v10/users/@me/connections', { headers })
      ]);
      const me = await meRes.json();
      if (!meRes.ok || !me?.id) {
        return sendJson(502, { error: 'Failed to fetch Discord user profile' });
      }
      if(!guildsRes.ok || !connRes.ok)return sendJson(502,{error:'Discord activity unavailable. Please retry.'});
      const guilds = await guildsRes.json();
      const rawConns = await connRes.json();
      if (!Array.isArray(guilds)||!Array.isArray(rawConns))return sendJson(502,{error:'Invalid Discord response.'});
      const safeGuilds = Array.isArray(guilds) ? guilds : [];
      const safeConns = Array.isArray(rawConns) ? rawConns : [];

      let inRequiredGuild = !cfg.requiredGuildId || safeGuilds.some(g => g.id === cfg.requiredGuildId);
      if (!inRequiredGuild && cfg.autoJoinGuild && cfg.requiredGuildId && cfg.discordBotToken) {
        const joinRes = await fetch(`https://discord.com/api/v10/guilds/${cfg.requiredGuildId}/members/${me.id}`, {
          method: 'PUT',
          headers: { Authorization: `Bot ${cfg.discordBotToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ access_token: tokenData.access_token })
        });
        if (joinRes.ok || joinRes.status === 201 || joinRes.status === 204) inRequiredGuild = true;
      }

      const ownedGuilds = safeGuilds.filter(g => Boolean(g.owner));
      const adminGuilds = safeGuilds.filter(g => {
        if (g.owner) return true;
        try {
          const p = BigInt(g.permissions || 0);
          return (p & 0x8n) !== 0n || (p & 0x20n) !== 0n;
        } catch { return false; }
      });
      const GAMING_PLATFORMS = new Set(['steam', 'epicgames', 'battlenet', 'playstation', 'xbox', 'riotgames', 'twitch', 'youtube', 'spotify', 'roblox', 'leagueoflegends', 'crunchyroll']);
      const gamingConnections = safeConns.filter(c => GAMING_PLATFORMS.has(String(c.type || '').toLowerCase()));

      const DISCORD_FLAGS = [
        [1 << 0, 'Staff'], [1 << 1, 'Partner'], [1 << 2, 'HypeSquad Events'],
        [1 << 3, 'Bug Hunter'], [1 << 6, 'Bravery'], [1 << 7, 'Brilliance'],
        [1 << 8, 'Balance'], [1 << 9, 'Early Supporter'], [1 << 14, 'Bug Hunter II'],
        [1 << 17, 'Bot Dev'], [1 << 18, 'Mod Alumni'], [1 << 22, 'Active Dev']
      ];
      const pubFlags = Number(me.public_flags || 0);
      const badges = DISCORD_FLAGS.filter(([bit]) => (pubFlags & bit) !== 0).map(([, name]) => name);
      const ogBadgeBonus = badges.some(b => ['Staff', 'Partner', 'HypeSquad Events', 'Bug Hunter', 'Bug Hunter II', 'Early Supporter', 'Bot Dev', 'Mod Alumni'].includes(b));
      // This is the sole boundary where a raw account identifier is needed.
      const acct = getDiscordAccountInfo(me.id, cfg.minAccountAgeDays);
      if(!acct.valid)return sendJson(403,{error:'Account verification failed.'});
      const subject = subjectFor(cfg.accountKey,me.id);
      const prior = await storage.getUserSnapshot(subject);
      const fresh=statsOnly({eligible:acct.eligible,
        hasAvatar:Boolean(me.avatar || me.banner),hasDecoration:Boolean(me.avatar_decoration_data),
        hasClan:Boolean(me.clan?.tag || me.primary_guild?.tag),hasBadge:badges.length>0,ogBadgeBonus,
        ageDays:acct.ageDays,nitro:Number(me.premium_type)>0,
        guildsCount:safeGuilds.length,ownedGuildsCount:ownedGuilds.length,adminGuildsCount:adminGuilds.length,
        connectionsCount:safeConns.length,gamingConnectionsCount:gamingConnections.length,
        snapshotLocked:acct.eligible
      });
      const stats=prior?.snapshotLocked ? statsOnly(prior)
        : acct.eligible ? statsOnly(await storage.saveUserSnapshot(subject,fresh)) : fresh;
      const sid=sealSession({stats,inRequiredGuild,eligible:acct.eligible,
        chain:cfg.mintChainId,contract:cfg.contractAddress.toLowerCase(),passId:acct.eligible?mintPass(cfg,me.id):null,
        policy:cfg.minAccountAgeDays,guild:cfg.requiredGuildId},cfg.sessionSecret);
      return makeResponse(302,null,{Location:'/?oauth=1'},[
        buildCookie('yapper_sid',sid,cfg.publicUrl,86400),
        ...['yapper_oauth','yapper_mint','yapper_recap'].map(n=>buildCookie(n,'',cfg.publicUrl,0))
      ]);
    } catch {
      return sendJson(500,{error:'OAuth2 callback failed. Please reconnect.'});
    }
  }

  // POST /api/auth/logout
  if (pathname === '/api/auth/logout' && method === 'POST') {
    return sendJson(200, { ok: true }, [
      buildCookie('yapper_sid', '', cfg.publicUrl, 0),
      buildCookie('yapper_oauth', '', cfg.publicUrl, 0),
      buildCookie('yapper_recap', '', cfg.publicUrl, 0),
      buildCookie('yapper_mint', '', cfg.publicUrl, 0)
    ]);
  }

  // Uploaded recaps could carry account details. Only the OAuth check is used.
  if (['/api/parse-recap-image','/api/import-recap'].includes(pathname))
    return sendJson(410,{error:'Recap uploads are unavailable.'});

  // GET /api/onchain-profile?address=0x...
  if (pathname === '/api/onchain-profile' && (method === 'POST' || method === 'GET')) {
    const body = method === 'POST' ? (await readJsonBody(request).catch(()=>null)) : null;
    const addr=String((method==='POST'?body?.address:url.searchParams.get('address'))||'').trim();
    if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) {
      return sendJson(400, { error: 'Valid EVM wallet address (0x...) required.' });
    }
    const refresh = method === 'POST' ? body?.refresh===true : url.searchParams.get('refresh') === '1';
    const onchain = await fetchOnchainProfile(addr, cfg, storage, refresh);
    return sendJson(200, { ok: true, onchain });
  }

  // Receipt recovery uses the connected public wallet independently of login.
  // No table or API maps a Discord subject or mint pass to a token.
  if (pathname === '/api/receipt' && method === 'POST') {
    const body=await readJsonBody(request).catch(()=>null);
    if (typeof body?.wallet!=='string'||!/^0x[0-9a-f]{40}$/i.test(body.wallet)) return sendJson(400,{error:'Invalid wallet.'});
    const mint = cfg.contractAddress && validKey(cfg.accountKey)
      ? await lookup('wallet_key', walletReceiptKey(cfg,body.wallet)) : null;
    return sendJson(200,{mint});
  }

  // POST /api/mint
  if (pathname === '/api/mint' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const session=authReady ? openSession(cookies.yapper_sid,cfg) : null;
      if(!session)return sendJson(401, {error:'Connect Discord first.'});
      if (cfg.requiredGuildId && session && !session.inRequiredGuild) {
        return sendJson(403, { error: 'Join the official Discord server to unlock Free Mint.' });
      }
      const passId=session.passId;
      const wallet = String(body.wallet || '').trim();
      if (mintEnded() && (body.prepareVoucher || !body.txHash)) return sendJson(410,{error:"Mint ended."});
      if (!cfg.mintReady && (body.prepareVoucher || !body.txHash)) return sendJson(503,{error:"Mint is closed."});
      if (!cfg.contractAddress || !cfg.mintSignerPrivateKey || !env.MINT_DB) return sendJson(503,{error:'Mint is not open.'});
      const rawEq = Object.fromEntries(Object.keys(SHARED_TRAIT_LISTS).map(k=>[k,String(body.equipped?.[k] || '')]));
      const equipped = { ...rawEq, bg: String(rawEq.bg || 'ethereum') };
      const txHash = body.txHash ? String(body.txHash).trim() : '';


      if (!/^0x[0-9a-fA-F]{40}$/.test(wallet)) return sendJson(400,{error:'Invalid wallet.'});
      if(!session.eligible)return sendJson(403,{error:'Account age requirement not met.'});
      const receiptKey = walletReceiptKey(cfg,wallet);
      if (body.prepareVoucher) {

        // The contract is authoritative even if the tab was closed after signing.
        const abi=new Interface(['function spentPass(bytes32) view returns(bool)','function mintedByWallet(address) view returns(bool)']);
        const used=async(name,arg)=>{
          const response=await fetch(cfg.rpcUrl,{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(8000),
            body:JSON.stringify({jsonrpc:'2.0',id:1,method:'eth_call',params:[{to:cfg.contractAddress,data:abi.encodeFunctionData(name,[arg])},'latest']})});
          return abi.decodeFunctionResult(name,(await response.json()).result)[0];
        };
        let usedFlags;
        try {usedFlags=await Promise.all([used('spentPass',passId),used('mintedByWallet',wallet)])}
        catch {return sendJson(503,{error:'Could not verify eligibility. Please try again.'})}
        if(usedFlags[1]) {
          const existing=await lookup('wallet_key',receiptKey);
          if(existing && usedFlags[0])return sendJson(200,{ok:true,alreadyMinted:true,mint:existing});
        }
        if(usedFlags.some(Boolean))return sendJson(409,{error:'This account or wallet has already minted.'});
      }
      const onchain=body.prepareVoucher ? await fetchOnchainProfile(wallet,cfg,storage).catch(()=>null) : null;
      if(body.prepareVoucher && !onchain)return sendJson(503,{error:'Wallet data unavailable.'});
      const unlockProfile={...session.stats,eligible:true,onchain};
      for (const slot of ['bg', 'base', 'colorway', 'expressions', 'outfits', 'headwear', 'shoes', 'wearable', 'aura']) {
        const val = String(equipped[slot] || '');
        if (!SHARED_TRAIT_LISTS[slot]?.includes(val)) {
          return sendJson(400, { error: `Invalid option for ${slot}.` });
        }
        if (body.prepareVoucher && unlockProfile && !isTraitUnlocked(slot, val, unlockProfile)) {
          return sendJson(403, { error: `Trait "${val}" (${slot}) is locked for your verified Discord & Onchain snapshot.` });
        }
      }

      let packedTraits = packTraitsUint64(equipped,computeCharacterRarity(equipped,unlockProfile||{}).rank==='S+');
      if (body.prepareVoucher && cfg.contractAddress) {
        if(mintEnded())return sendJson(410,{error:'Mint ended.'});
        if(!cfg.mintReady)return sendJson(503,{error:'Mint is closed.'});
        const compact=cfg.mediaMode==='ipfs';
        let mediaRoot;
        if(compact){
          try{mediaRoot=await preparePinnedMedia(packedTraits,env,env.YAPPERS_KV)}
          catch{return sendJson(503,{error:'Artwork is not confirmed on IPFS yet. Retry before signing.'})}
        }
        const now=Math.floor(Date.now()/1000);
        if(now>=MINT_END)return sendJson(410,{error:'Mint ended.'});
        const deadline = Math.min(now + 900, MINT_END - 1);
        let signature = '0x';
        if (cfg.mintSignerPrivateKey) {
          const signerWallet = new Wallet(cfg.mintSignerPrivateKey);
          const payloadHash = solidityPackedKeccak256(
            ['uint256', 'address', 'address', 'uint256', 'uint256', 'bytes32', 'uint64', 'uint256',...(compact?['bytes32']:[])],
            [BigInt(cfg.mintChainId), cfg.contractAddress, wallet, compact?3:2, BigInt(cfg.minAccountAgeDays*86400), passId, BigInt(packedTraits), BigInt(deadline),...(compact?[mediaRoot]:[])]
          );
          signature = await signerWallet.signMessage(getBytes(payloadHash));
          if(mintEnded())return sendJson(410,{error:'Mint ended.'});
        }
        return sendJson(200, {
          ok: true,
          alreadyMinted: false,
          voucher: {
            chainId: cfg.mintChainId,
            contractAddress: cfg.contractAddress,
            passId,
            packedTraits,
            ...(compact?{mediaRoot}:{}),
            deadline,
            signature
          }
        });
      }

      if (!/^0x[0-9a-f]{64}$/i.test(txHash)) return sendJson(400,{error:'Transaction receipt required.'});
      const rpc = async (method,params) => {
        const res = await fetch(cfg.rpcUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(8000)});
        return (await res.json()).result;
      };
      const [chain,receipt] = await Promise.all([rpc('eth_chainId',[]),rpc('eth_getTransactionReceipt',[txHash])]);
      if (Number(chain)===Number(cfg.mintChainId) && receipt?.status==='0x0') return sendJson(409,{reverted:true,error:'Transaction reverted.'});
      if (Number(chain)!==Number(cfg.mintChainId) || receipt?.status !== '0x1' || receipt.transactionHash.toLowerCase() !== txHash.toLowerCase()) return sendJson(409,{error:'Receipt not confirmed.'});
      // Validate the exact call as well as the log. Only the opaque pass travels in calldata.
      const operation=cfg.mediaMode==='ipfs'?'freeMintWithMedia':'freeMint';
      const abi = new Interface(['event YapperMinted(address indexed minter,uint256 indexed tokenId,uint64 packedTraits)',
        'function freeMint(bytes32 passId,uint64 packedTraits,uint256 deadline,bytes signature)',
        'function freeMintWithMedia(bytes32 passId,uint64 packedTraits,uint256 deadline,bytes32 mediaRoot,bytes signature)']);
      const tx=await rpc('eth_getTransactionByHash',[txHash]);
      if(tx?.to?.toLowerCase()!==cfg.contractAddress.toLowerCase() || tx.from?.toLowerCase()!==wallet.toLowerCase() ||
        tx.hash?.toLowerCase()!==txHash.toLowerCase() || tx.blockHash!==receipt.blockHash ||
        tx.input?.slice(0,10)!==abi.getFunction(operation).selector)
          return sendJson(403,{error:'Mint verification failed.'});
      const args=abi.decodeFunctionData(operation,tx.input);
      if(args.passId!==passId)return sendJson(403,{error:'Mint verification failed.'});
      const event=receipt.logs.filter(l=>l.address.toLowerCase()===cfg.contractAddress.toLowerCase())
        .map(l=>abi.parseLog(l)?.args).find(a=>a && a.minter.toLowerCase()===wallet.toLowerCase() &&
          a.packedTraits===args.packedTraits && (a.packedTraits & ((1n<<63n)-1n)).toString()===packTraitsUint64(equipped));
      if (!event) return sendJson(403,{error:'Mint does not match this account and artwork.'});
      packedTraits=String(event.packedTraits);
      const tokenId = Number(event.tokenId);
      const existing = await lookup('token',tokenId);
      if (existing) return sendJson(200,{ok:true,alreadyMinted:true,mint:existing});
      const record = visualRecord({tokenId,chainId:cfg.mintChainId,txHash,packedTraits});
      const inserted=await db.prepare('INSERT INTO mint_receipts(token,wallet_key,tx,payload) VALUES(?,?,?,?) ON CONFLICT(token) DO NOTHING').bind(tokenId,receiptKey,txHash.toLowerCase(),JSON.stringify(record)).run();
      if(inserted?.meta?.changes===0)return sendJson(200,{ok:true,alreadyMinted:true,mint:await lookup('token',tokenId)});
      counterCache.delete(db);
      return sendJson(201,{ok:true,alreadyMinted:false,mint:record});
    } catch {
      return sendJson(400,{error:'Could not verify mint.'});
    }
  }

  // GET /api/mints
  if (pathname === '/api/mints' && method === 'GET') {
    const rows = db ? (await db.prepare('SELECT token, tx FROM mint_receipts ORDER BY token DESC LIMIT 20').all()).results : [];
    return sendJson(200,{total:await count(),mints:rows});
  }

  // The token is authoritative. Never persist user-supplied images or profile fields.
  if ((pathname.startsWith('/api/metadata/') || pathname.startsWith('/api/nft-image/')) && method === 'GET') {
    const match=pathname.match(/^\/api\/(metadata|nft-image)\/([1-9]\d*)(?:\.png|\.svg)?$/);
    const id=Number(match?.[2]);
    if (!Number.isSafeInteger(id) || !cfg.contractAddress) return sendJson(404,{error:'Token not found'});
    const item=await lookup('token',id);
    if (!item || item.tokenId!==id) return sendJson(404,{error:'Token not found'});
    try {
      const abi=new Interface(['function tokenURI(uint256 id) view returns(string)']);
      const response=await fetch(cfg.rpcUrl,{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({jsonrpc:'2.0',id:1,method:'eth_call',params:[{to:cfg.contractAddress,data:abi.encodeFunctionData('tokenURI',[id])},'latest']}),
        signal:AbortSignal.timeout(12000)});
      const [uri]=abi.decodeFunctionResult('tokenURI',(await response.json()).result);
      const prefix='data:application/json;base64,',svgPrefix='data:image/svg+xml;base64,';
      if(!uri.startsWith(prefix))throw Error();
      const meta=JSON.parse(Buffer.from(uri.slice(prefix.length),'base64').toString());
      let svg;
      if(cfg.mediaMode==='ipfs'){
        const {cid,files}=await makeArchive(item.packedTraits);
        if(meta.image!=='ipfs://'+cid+'/image.svg' ||
           meta.animation_url!==(files['player.html']?'ipfs://'+cid+'/player.html':undefined))throw Error();
        if(match[1]==='metadata')return sendJson(200,meta);
        svg=files['image.svg'];
      }else{
        if(!meta.image.startsWith(svgPrefix))throw Error();
        if(match[1]==='metadata')return sendJson(200,meta);
        svg=Buffer.from(meta.image.slice(svgPrefix.length),'base64');
      }
      return makeResponse(200,svg,{
        'Content-Type':'image/svg+xml','Content-Security-Policy':"default-src 'none'; img-src data:; sandbox",'X-Content-Type-Options':'nosniff'});
    } catch { return sendJson(503,{error:'Artwork unavailable.'}); }
  }

  return sendJson(404, { error: 'API route not found' });
}
