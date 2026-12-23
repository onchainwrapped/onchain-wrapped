import {rankSales} from './sales.mjs';
import crypto from 'node:crypto';
import { Interface, Wallet, getBytes, solidityPackedKeccak256 } from 'ethers';
import { packTraitsUint64, TRAIT_LISTS as SHARED_TRAIT_LISTS, isTraitUnlocked, computeCharacterRarity } from '../public/wallet.js';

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

const memoryFallback = { mints: [], recaps: {}, snapshots: {}, cache: {} };

export function createCloudflareKvStorage(env = {}) {
  const kv = env.YAPPERS_KV;
  if (kv && typeof kv.get === 'function' && typeof kv.put === 'function') {
    return {
      mode: 'cloudflare-kv',
      durable: true,
      async getMints() {
        return (await kv.get('yappers:mints', 'json')) || [];
      },
      async saveMints(mints) {
        await kv.put('yappers:mints', JSON.stringify(mints));
        return true;
      },
      async getRecapsMap() {
        return (await kv.get('yappers:recaps', 'json')) || {};
      },
      async saveRecapsMap(map) {
        await kv.put('yappers:recaps', JSON.stringify(map));
        return true;
      },
      async getUserSnapshot(discordId) {
        return (await kv.get(`yappers:snap:${discordId}`, 'json')) || null;
      },
      async saveUserSnapshot(discordId, snapshot) {
        const key = `yappers:snap:${discordId}`;
        const existing = await kv.get(key, 'json');
        if (existing) return existing;
        await kv.put(key, JSON.stringify(snapshot));
        return snapshot;
      },
      async saveNftImage(id, bytes) {
        await kv.put(`yappers:img:${id}`, bytes);
        return true;
      },
      async getNftImage(id) {
        const ab = await kv.get(`yappers:img:${id}`, 'arrayBuffer');
        return ab ? new Uint8Array(ab) : null;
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
      async getMints() { return (await kvGet('yappers:mints', [])) || []; },
      async saveMints(mints) { return kvSet('yappers:mints', mints); },
      async getRecapsMap() { return (await kvGet('yappers:recaps', {})) || {}; },
      async saveRecapsMap(map) { return kvSet('yappers:recaps', map); },
      async getUserSnapshot(discordId) { return kvGet(`yappers:snap:${discordId}`, null); },
      async saveUserSnapshot(discordId, snapshot) {
        const key = `yappers:snap:${discordId}`;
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
    async getMints() { return memoryFallback.mints; },
    async saveMints(mints) { memoryFallback.mints = mints; return true; },
    async getRecapsMap() { return memoryFallback.recaps; },
    async saveRecapsMap(map) { memoryFallback.recaps = map; return true; },
    async getUserSnapshot(discordId) { return memoryFallback.snapshots[discordId] || null; },
    async saveUserSnapshot(discordId, snapshot) {
      if (memoryFallback.snapshots[discordId]) return memoryFallback.snapshots[discordId];
      memoryFallback.snapshots[discordId] = snapshot;
      return snapshot;
    }
  };
}

function resolveRuntimeConfig(env = {}, request) {
  const reqUrl = new URL(request.url);
  const xfProto = String(request.headers.get('x-forwarded-proto') || '').split(',')[0].trim();
  const xfHost = String(request.headers.get('x-forwarded-host') || request.headers.get('host') || '').split(',')[0].trim();
  const reqOrigin = (xfProto && xfHost) ? `${xfProto}://${xfHost}` : reqUrl.origin;
  const publicUrl = String(env.PUBLIC_URL || reqOrigin).replace(/\/$/, '');

  const mintChainId = Number(env.MINT_CHAIN_ID || 1);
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
        : mintChainId === 57073 ? 'https://ink.drpc.org'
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

  const sessionSecret = env.SESSION_SECRET || crypto.createHash('sha256').update(
    `yappers:${discordClientSecret || 'dev'}:${mintSignerPrivateKey || 'local'}:${contractAddress || 'open'}`
  ).digest('hex');

  return {
    publicUrl,
    redirectUri: env.DISCORD_REDIRECT_URI || `${publicUrl}/api/auth/discord/callback`,
    discordClientId,
    discordClientSecret,
    discordBotToken: String(env.DISCORD_BOT_TOKEN || ''),
    requiredGuildId: String(env.REQUIRED_GUILD_ID || ''),
    autoJoinGuild: String(env.AUTO_JOIN_GUILD || 'false').toLowerCase() === 'true',
    discordInviteUrl: String(env.DISCORD_INVITE_URL || ''),
    geminiApiKey: String(env.GEMINI_API_KEY || ''),
    openseaApiKey: String(env.OPENSEA_API_KEY || ''),
    minAccountAgeDays,
    mintChainId,
    chainName,
    rpcUrl,
    explorerUrl,
    contractAddress,
    mintSignerPrivateKey,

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
  const [b64, sig] = token.split('.');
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
  if (text.length > 10 * 1024 * 1024) throw new Error('Payload too large');
  return text ? JSON.parse(text) : {};
}

function getPublicChainConfig(cfg) {
  return {
    chainId: cfg.mintChainId,
    chainName: cfg.chainName,
    rpcUrl: cfg.rpcUrl,
    explorerUrl: cfg.explorerUrl,
    contractAddress: cfg.contractAddress,
    maxSupply: null, unlimitedSupply: true,
    minAccountAgeDays: cfg.minAccountAgeDays,
    mintReady: cfg.mintReady, mintMode: cfg.mintReady ? 'onchain' : 'closed',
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

async function getOpenSeaKey(cfg, storage) {
  if (cfg.openseaApiKey) return cfg.openseaApiKey;
  const cached = await cacheRead(storage, 'yappers:os_free_key');
  if (cached?.apiKey) return cached.apiKey;
  try {
    const r = await fetch('https://api.opensea.io/api/v2/auth/keys', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(3000)
    });
    if (!r.ok) return '';
    const j = await r.json();
    if (j?.api_key) {
      await cacheWrite(storage, 'yappers:os_free_key', { apiKey: j.api_key }, 6 * 86400);
      return j.api_key;
    }
  } catch {}
  return '';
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
  const cacheKey = `yappers:os_profile:v5:${addr}`;
  if (!refresh) {
    const cached = await cacheRead(storage, cacheKey);
    if (cached && cached.fetchedAt) return cached;
  }

  const osApiKey = await getOpenSeaKey(cfg, storage);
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
  const progressKey='wrapped:trade-progress:v1:'+addr;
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
  const topCollections = [...new Set([
    ...(rs721?.items || []).map(x => x?.collectionName).filter(Boolean),
    ...(osNfts?.topCollections || [])
  ])].slice(0, 4);

  let farcasterFollowers = 0;
  let lensFollowers = 0;
  let ensName = String(osAcc?.ens_name || '');
  let farcasterHandle = '';
  if (Array.isArray(w3b)) {
    for (const prof of w3b) {
      if (prof?.platform === 'ens' && !ensName) ensName = String(prof.identity || '');
      if (prof?.platform === 'farcaster') {
        farcasterHandle = String(prof.identity || '');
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
    address: addr,
    topChain: topChainObj.id,
    topChainName: topChainObj.name,
    topChainTxs: topChainObj.txCount,
    totalTxs,
    activeChainsCount,
    chains,
    topChains: sales.ranked.slice(0,5), tradeCounts:sales.counts, tradeStatus:sales.status,
    nftCount,
    erc20Count,
    topCollections,
    ensName,
    osUsername: String(osAcc?.username || ''),
    osDisplayName: String(osAcc?.display_name || ensName || ''),
    osVerified: Boolean(osAcc?.is_verified),
    osJoinedDate,
    osJoinedYear,
    osEventsCount: osEvents.length,
    osFollowers,
    efpFollowers,
    farcasterFollowers,
    lensFollowers,
    farcasterHandle,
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
    const key=[cfg.rpcUrl,cfg.mintChainId,cfg.contractAddress,signer,cfg.minAccountAgeDays].join(':');
    if(readiness.get(key)?.until>Date.now())return readiness.get(key).value;
    const abi=new Interface(['function mintOpen() view returns(bool)','function signer() view returns(address)','function renderer() view returns(address)','function minAccountAge() view returns(uint256)','function mintPrice() view returns(uint256)']);
    const rpc=async(method,params)=>{
      const resp=await fetch(cfg.rpcUrl,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),signal:AbortSignal.timeout(5000)});
      if(!resp.ok)throw Error('RPC unavailable');
      return (await resp.json()).result;
    };
    const read=async name=>abi.decodeFunctionResult(name,await rpc('eth_call',[{to:cfg.contractAddress,data:abi.encodeFunctionData(name)},'latest']))[0];
    const value=(async()=>{
      if(Number(await rpc('eth_chainId',[]))!==cfg.mintChainId||!await read('mintOpen'))return false;
      const [who,renderer,age,price]=await Promise.all(['signer','renderer','minAccountAge','mintPrice'].map(read));
      return who===signer && price===0n && Number(age)===cfg.minAccountAgeDays*86400 && /^0x[0-9a-f]{2,}$/i.test(await rpc('eth_getCode',[renderer,'latest']));
    })().catch(()=>false);
    readiness.set(key,{until:Date.now()+10000,value});
    return value;
  }catch{return false}
}

export async function handleApiRequest(request, env = {}, customStorage = null, customAssetsManifest = null) {
  const cfg = resolveRuntimeConfig(env, request);
  cfg.mintReady = Boolean(env.MINT_ENABLED === "true" && cfg.discordClientId && cfg.discordClientSecret && cfg.contractAddress && cfg.mintSignerPrivateKey && env.MINT_DB);
  const storage = customStorage || createCloudflareKvStorage(env);
  const url = new URL(request.url);
  const pathname = url.pathname;
  if(cfg.mintReady && ['/api/mint','/api/session','/api/health'].includes(pathname))cfg.mintReady=await checkContract(cfg);
  const method = request.method.toUpperCase();
  const db = env.MINT_DB;
  const lookup = async (column, value) => {
    if (!db) return null;
    const row = await db.prepare('SELECT payload FROM mints WHERE '+column+' = ?').bind(value).first();
    return row ? JSON.parse(row.payload) : null;
  };
  const count = async () => {
    if (!db) return 0;
    let cached = counterCache.get(db);
    if (!cached || cached.until < Date.now()) {
      cached = { until: Date.now()+15000, value: db.prepare('SELECT COUNT(*) AS n FROM mints').first().then(row=>row.n) };
      counterCache.set(db,cached);
      cached.value.catch(()=>counterCache.delete(db));
    }
    return cached.value;
  };
  const cookies = parseCookiesHeader(request.headers.get('cookie') || '');

  // GET /api/health
  if (pathname === '/api/health') {
    return sendJson(200, {
      ok: true,
      runtime: cfg.runtime,
      mintStorage: db ? 'D1' : 'unbound',
      storageMode: storage.mode,
      durableStorage: storage.durable,
      oauthConfigured: Boolean(cfg.discordClientId && cfg.discordClientSecret),
      botConfigured: Boolean(cfg.discordBotToken),
      guildGateRequired: Boolean(cfg.requiredGuildId),
      ocrConfigured: Boolean(cfg.geminiApiKey || env.AI),
      ocrProvider: cfg.geminiApiKey ? 'gemini' : (env.AI ? 'cloudflare-ai' : 'browser-ocr'),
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
    const login = verifyPayload(cookies.yapper_sid, cfg.sessionSecret);
      const session = login?.purpose === "discord-login" ? login : null;
    const cookieRecap = verifyPayload(cookies.yapper_recap, cfg.sessionSecret);
    const cookieMint = verifyPayload(cookies.yapper_mint, cfg.sessionSecret);
    const recaps = session && !env.YAPPERS_KV ? await storage.getRecapsMap() : {};
    if (session && env.YAPPERS_KV) recaps[session.discordId] = await env.YAPPERS_KV.get('recap:'+session.discordId,'json');

    const imported = session
      ? (recaps[session.discordId] || (cookieRecap?.discordId === session.discordId ? cookieRecap : null))
      : null;
    const existingMint = session
      ? (await lookup('discord',session.discordId) || (cookieMint?.discordId === session.discordId ? cookieMint : null))
      : null;

    const lockedSnap = session?.discordId && typeof storage.getUserSnapshot === 'function'
      ? await storage.getUserSnapshot(session.discordId)
      : null;

    const sessionUser = session?.discordId
      ? (lockedSnap
        ? {
            ...lockedSnap,
            handle: session.handle || lockedSnap.handle,
            globalName: session.globalName || lockedSnap.globalName,
            avatar: session.avatar || lockedSnap.avatar,
            inRequiredGuild: session.inRequiredGuild ?? lockedSnap.inRequiredGuild
          }
        : { ...session, ...getDiscordAccountInfo(session.discordId, cfg.minAccountAgeDays) })
      : session;

    return sendJson(200, {
      oauthConfigured: Boolean(cfg.discordClientId && cfg.discordClientSecret),
      guildGateRequired: Boolean(cfg.requiredGuildId),
      discordInviteUrl: cfg.discordInviteUrl,
      ocrConfigured: Boolean(cfg.geminiApiKey || env.AI),
      minAccountAgeDays: cfg.minAccountAgeDays,
      authenticated: Boolean(sessionUser),
      user: sessionUser,
      importedRecap: imported,
      existingMint,
      totalMints: await count(),
      web3: getPublicChainConfig(cfg)
    });
  }

  // GET /api/auth/discord
  if (pathname === '/api/auth/discord' && method === 'GET') {
    if (!cfg.discordClientId || !cfg.discordClientSecret) {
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
        return sendJson(502, { error: 'Failed to exchange OAuth2 code', details: tokenData });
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
      const guilds = guildsRes.ok ? await guildsRes.json() : [];
      const rawConns = connRes.ok ? await connRes.json() : [];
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
      const prioritizedGuilds = [...ownedGuilds, ...adminGuilds.filter(g => !g.owner), ...safeGuilds.filter(g => !g.owner)]
        .filter((g, i, arr) => arr.findIndex(x => x.id === g.id) === i)
        .slice(0, 3);
      const topServers = prioritizedGuilds.map(g => {
        const nm = String(g.name || 'Server').slice(0, 28);
        const badge = nm.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || 'DC';
        return { name: nm, owner: Boolean(g.owner), badge };
      });
      const GAMING_PLATFORMS = new Set(['steam', 'epicgames', 'battlenet', 'playstation', 'xbox', 'riotgames', 'twitch', 'youtube', 'spotify', 'roblox', 'leagueoflegends', 'crunchyroll']);
      const gamingConnections = safeConns.filter(c => GAMING_PLATFORMS.has(String(c.type || '').toLowerCase()));
      const connections = safeConns.slice(0, 6).map(c => String(c.type || '').toLowerCase()).filter(Boolean);

      const DISCORD_FLAGS = [
        [1 << 0, 'Staff'], [1 << 1, 'Partner'], [1 << 2, 'HypeSquad Events'],
        [1 << 3, 'Bug Hunter'], [1 << 6, 'Bravery'], [1 << 7, 'Brilliance'],
        [1 << 8, 'Balance'], [1 << 9, 'Early Supporter'], [1 << 14, 'Bug Hunter II'],
        [1 << 17, 'Bot Dev'], [1 << 18, 'Mod Alumni'], [1 << 22, 'Active Dev']
      ];
      const pubFlags = Number(me.public_flags || 0);
      const badges = DISCORD_FLAGS.filter(([bit]) => (pubFlags & bit) !== 0).map(([, name]) => name);
      const ogBadgeBonus = badges.some(b => ['Staff', 'Partner', 'HypeSquad Events', 'Bug Hunter', 'Bug Hunter II', 'Early Supporter', 'Bot Dev', 'Mod Alumni'].includes(b));
      const clanTag = String(me.clan?.tag || me.primary_guild?.tag || '').slice(0, 8);
      const hasDecoration = Boolean(me.avatar_decoration_data);

      const acct = getDiscordAccountInfo(me.id, cfg.minAccountAgeDays);
      const existingSnap = typeof storage.getUserSnapshot === 'function'
        ? await storage.getUserSnapshot(me.id)
        : null;

      const freshSnapshot = {
        discordId: me.id,
        handle: `@${me.username}`,
        globalName: me.global_name || me.username,
        avatar: me.avatar,
        hasAvatar: Boolean(me.avatar || me.banner),
        hasDecoration,
        clanTag,
        publicFlags: pubFlags,
        badges,
        hasBadge: badges.length > 0,
        ogBadgeBonus,
        accountYear: acct.accountYear || snowflakeYear(me.id, cfg.minAccountAgeDays),
        createdAt: acct.createdAt || '',
        ageDays: acct.ageDays ?? null,
        eligible: acct.eligible,
        eligibilityReason: acct.reason || '',
        nitro: Boolean(me.premium_type && me.premium_type > 0),
        inRequiredGuild,
        guildsCount: safeGuilds.length,
        ownedGuildsCount: ownedGuilds.length,
        adminGuildsCount: adminGuilds.length,
        topServers,
        topServer: topServers[0]?.name || 'Discord',
        connectionsCount: safeConns.length,
        gamingConnectionsCount: gamingConnections.length,
        connections,
        topConnection: connections[0] || 'Discord'
      };

      let sessionUser;
      if (existingSnap && existingSnap.snapshotLocked) {
        sessionUser = {
          ...existingSnap,
          badges: Array.isArray(existingSnap.badges) ? existingSnap.badges : badges,
          ogBadgeBonus: Boolean(existingSnap.ogBadgeBonus ?? ogBadgeBonus),
          clanTag: existingSnap.clanTag ?? clanTag,
          hasDecoration: Boolean(existingSnap.hasDecoration ?? hasDecoration),
          handle: `@${me.username}`,
          globalName: me.global_name || me.username,
          avatar: me.avatar,
          inRequiredGuild
        };
      } else if (acct.eligible) {
        const locked = {
          ...freshSnapshot,
          snapshotLocked: true,
          firstVerifiedAt: new Date().toISOString()
        };
        sessionUser = typeof storage.saveUserSnapshot === 'function'
          ? await storage.saveUserSnapshot(me.id, locked)
          : locked;
      } else {
        sessionUser = {
          ...freshSnapshot,
          snapshotLocked: false
        };
      }

      const sidToken = signPayload({ ...sessionUser, purpose: "discord-login" }, cfg.sessionSecret, 7 * 86400);
      return makeResponse(302, null, { Location: '/?oauth=1' }, [
        buildCookie('yapper_sid', sidToken, cfg.publicUrl, 7 * 86400),
        buildCookie('yapper_oauth', '', cfg.publicUrl, 0)
      ]);
    } catch (err) {
      return sendJson(500, { error: 'OAuth2 callback failed', message: err.message });
    }
  }

  // POST /api/auth/logout
  if (pathname === '/api/auth/logout' && method === 'POST') {
    return sendJson(200, { ok: true }, [
      buildCookie('yapper_sid', '', cfg.publicUrl, 0),
      buildCookie('yapper_recap', '', cfg.publicUrl, 0),
      buildCookie('yapper_mint', '', cfg.publicUrl, 0)
    ]);
  }

  // POST /api/parse-recap-image
  if (pathname === '/api/parse-recap-image' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const login = verifyPayload(cookies.yapper_sid, cfg.sessionSecret);
      const session = login?.purpose === "discord-login" ? login : null;
      if (session?.purpose !== 'discord-login' || !session.discordId) return sendJson(401,{error:'Connect Discord first.'});
      const discordId = session.discordId;
      const dataUrl = String(body.imageBase64 || '');
      const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (!match) return sendJson(400, { error: 'Invalid base64 image' });
      if (discordId) {
        const acct = getDiscordAccountInfo(discordId, cfg.minAccountAgeDays);
        if (!acct.eligible) return sendJson(403, { error: acct.reason, accountInfo: acct });
      }
      const hasWorkersAi = Boolean(env.AI && typeof env.AI.run === 'function');
      if (!cfg.geminiApiKey && !hasWorkersAi) {
        return sendJson(200, {
          ok: false,
          needsApiKey: true,
          message: 'Server OCR unavailable; falling back to local screenshot scan.'
        });
      }

      const OCR_PROMPT = 'Extract the Discord Checkpoint Summary stats from this image. Return ONLY valid raw JSON (no markdown, no backticks) with keys: voiceMinutes (integer, e.g. 59624), messagesSent (integer, e.g. 15033), topServerDays (integer, e.g. 322), topServer (string), emojisSent (integer, e.g. 2039), favoriteEmoji (string), gameDays (integer, e.g. 123), mostPlayedGame (string). Read pixel-art digits carefully.';

      const parseAiJson = (raw) => {
        const txt = String(raw || '').trim();
        const block = txt.match(/\{[\s\S]*\}/)?.[0] || txt;
        return JSON.parse(block);
      };

      let parsed = null;
      if (cfg.geminiApiKey) {
        const gemRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(cfg.geminiApiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [
              { text: OCR_PROMPT },
              { inline_data: { mime_type: match[1], data: match[2] } }
            ] }],
            generationConfig: { responseMimeType: 'application/json' }
          })
        });
        const gemJson = await gemRes.json();
        const textOut = gemJson?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!gemRes.ok || !textOut) return sendJson(502, { error: 'Failed to scan screenshot', details: gemJson });
        parsed = parseAiJson(textOut);
      } else if (hasWorkersAi) {
        let lastErr = null;
        try {
          const out = await env.AI.run('@cf/mistralai/mistral-small-3.1-24b-instruct', {
            messages: [
              {
                role: 'user',
                content: [
                  { type: 'text', text: OCR_PROMPT },
                  { type: 'image_url', image_url: { url: dataUrl } }
                ]
              }
            ],
            max_tokens: 300,
            temperature: 0
          });
          parsed = parseAiJson(out?.response ?? out?.choices?.[0]?.message?.content ?? JSON.stringify(out));
        } catch (err) {
          lastErr = err;
        }
        if (!parsed) {
          try {
            const out2 = await env.AI.run('@cf/meta/llama-3.2-11b-vision-instruct', {
              messages: [{ role: 'user', content: OCR_PROMPT }],
              image: dataUrl,
              max_tokens: 300,
              temperature: 0
            });
            parsed = parseAiJson(out2?.response ?? JSON.stringify(out2));
          } catch (err2) {
            return sendJson(200, {
              ok: false,
              needsApiKey: true,
              message: err2?.message || lastErr?.message || 'Workers AI fallback to local OCR'
            });
          }
        }
      }

      const toInt = (v) => {
        if (typeof v === 'number' && Number.isFinite(v)) return Math.max(0, Math.round(v));
        return Number(String(v || '').replace(/[^0-9]/g, '')) || 0;
      };
      const vMin = toInt(parsed.voiceMinutes);
      const mSent = toInt(parsed.messagesSent);
      const sDays = toInt(parsed.topServerDays);
      const eSent = toInt(parsed.emojisSent);
      const gDays = toInt(parsed.gameDays);
      const recap = {
        voiceMinutes: vMin, voicePct: vMin >= 30000 ? 5 : vMin >= 3000 ? 25 : vMin > 0 ? 60 : 100,
        messagesSent: mSent, msgPct: mSent >= 10000 ? 4 : mSent >= 1500 ? 25 : mSent > 0 ? 60 : 100,
        topServer: String(parsed.topServer || 'Discord'),
        topServerDays: sDays, serverPct: sDays >= 200 ? 2 : sDays >= 50 ? 25 : sDays > 0 ? 60 : 100,
        emojisSent: eSent, emojiPct: eSent >= 1500 ? 6 : eSent >= 300 ? 25 : eSent > 0 ? 60 : 100,
        favoriteEmoji: String(parsed.favoriteEmoji || ':gm:'),
        gamesPlayed: gDays > 0 ? 15 : 0, gamesPct: gDays >= 80 ? 20 : 60,
        mostPlayedGame: String(parsed.mostPlayedGame || '—'),
        gameDays: gDays, gameDaysPct: gDays >= 100 ? 29 : gDays >= 30 ? 50 : 100,
        source: 'ocr-image-upload',
        importedAt: new Date().toISOString()
      };
      if (discordId) {
        recap.discordId = discordId;
      if (env.YAPPERS_KV) await env.YAPPERS_KV.put('recap:'+discordId,JSON.stringify(recap));
      else { const map = await storage.getRecapsMap(); map[discordId] = recap; await storage.saveRecapsMap(map); }
      }
      return sendJson(200, { ok: true, recap }, [
        buildCookie('yapper_recap', signPayload(recap, cfg.sessionSecret, 30 * 86400), cfg.publicUrl, 30 * 86400)
      ]);
    } catch (err) {
      return sendJson(500, { error: err.message });
    }
  }

  // POST /api/import-recap
  if (pathname === '/api/import-recap' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const login = verifyPayload(cookies.yapper_sid, cfg.sessionSecret);
      const session = login?.purpose === "discord-login" ? login : null;
      if (!cfg.discordClientId || !cfg.discordClientSecret || session?.purpose !== 'discord-login' || !session.discordId) {
        return sendJson(401, { error: 'Please login with Discord first.' });
      }
      if (cfg.requiredGuildId && session && !session.inRequiredGuild) {
        return sendJson(403, { error: 'Join the official Discord server to unlock Free Mint.' });
      }
      const discordId = String(session.discordId).trim();
      if (!discordId) return sendJson(400, { error: 'discordId is required' });
      const acct = getDiscordAccountInfo(discordId, cfg.minAccountAgeDays);
      if (!acct.eligible) return sendJson(403, { error: acct.reason, accountInfo: acct });

      const isVerifiedRecap = ['ocr-image-upload', 'browser-ocr', 'oauth-import', 'discord-share-channel'].includes(body.source);
      const allowedSource = isVerifiedRecap ? String(body.source) : 'starter-profile';

      const recap = isVerifiedRecap ? {
        voiceMinutes: Number(body.voiceMinutes || 0),
        voicePct: Number(body.voicePct || 100),
        messagesSent: Number(body.messagesSent || 0),
        msgPct: Number(body.msgPct || 100),
        topServer: String(body.topServer || 'Discord'),
        topServerDays: Number(body.topServerDays || 0),
        serverPct: Number(body.serverPct || 100),
        emojisSent: Number(body.emojisSent || 0),
        emojiPct: Number(body.emojiPct || 100),
        favoriteEmoji: String(body.favoriteEmoji || ':gm:'),
        gamesPlayed: Number(body.gamesPlayed || 0),
        gamesPct: Number(body.gamesPct || 100),
        mostPlayedGame: String(body.mostPlayedGame || '—'),
        gameDays: Number(body.gameDays || 0),
        gameDaysPct: Number(body.gameDaysPct || 100),
        source: allowedSource,
        importedAt: new Date().toISOString()
      } : {
        voiceMinutes: 0, voicePct: 100, messagesSent: 0, msgPct: 100,
        topServer: 'Discord', topServerDays: 0, serverPct: 100,
        emojisSent: 0, emojiPct: 100, favoriteEmoji: '—',
        gamesPlayed: 0, gamesPct: 100, mostPlayedGame: '—',
        gameDays: 0, gameDaysPct: 100, source: 'starter-profile',
        importedAt: new Date().toISOString()
      };
      recap.discordId = discordId;
      if (env.YAPPERS_KV) await env.YAPPERS_KV.put('recap:'+discordId,JSON.stringify(recap));
      else { const map = await storage.getRecapsMap(); map[discordId] = recap; await storage.saveRecapsMap(map); }
      return sendJson(200, { ok: true, recap }, [
        buildCookie('yapper_recap', signPayload(recap, cfg.sessionSecret, 30 * 86400), cfg.publicUrl, 30 * 86400)
      ]);
    } catch (err) {
      return sendJson(400, { error: err.message });
    }
  }

  // GET /api/onchain-profile?address=0x...
  if (pathname === '/api/onchain-profile' && method === 'GET') {
    const addr = String(url.searchParams.get('address') || '').trim();
    if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) {
      return sendJson(400, { error: 'Valid EVM wallet address (0x...) required.' });
    }
    const refresh = url.searchParams.get('refresh') === '1';
    const onchain = await fetchOnchainProfile(addr, cfg, storage, refresh);
    return sendJson(200, { ok: true, onchain });
  }

  // POST /api/mint
  if (pathname === '/api/mint' && method === 'POST') {
    try {
      const body = await readJsonBody(request);
      const login = verifyPayload(cookies.yapper_sid, cfg.sessionSecret);
      const session = login?.purpose === "discord-login" ? login : null;
      if (!cfg.discordClientId || !cfg.discordClientSecret || session?.purpose !== 'discord-login' || !session.discordId) {
        return sendJson(401, { error: 'Please login with Discord first.' });
      }
      if (cfg.requiredGuildId && session && !session.inRequiredGuild) {
        return sendJson(403, { error: 'Join the official Discord server to unlock Free Mint.' });
      }
      const discordId = String(session.discordId).trim();
      const wallet = String(body.wallet || '').trim();
      if (!cfg.mintReady && (body.prepareVoucher || !body.txHash)) return sendJson(503,{error:"Mint is closed."});
      if (!cfg.contractAddress || !cfg.mintSignerPrivateKey || !env.MINT_DB) return sendJson(503,{error:'Mint is not open.'});
      const rawEq = Object.fromEntries(Object.keys(SHARED_TRAIT_LISTS).map(k=>[k,String(body.equipped?.[k] || '')]));
      const equipped = { ...rawEq, bg: String(rawEq.bg || 'ethereum') };
      const stats = { ageDays: session.ageDays, guildsCount: session.guildsCount };
      const txHash = body.txHash ? String(body.txHash).trim() : '';


      if (!discordId || !/^0x[0-9a-fA-F]{40}$/.test(wallet)) {
        return sendJson(400, { error: 'discordId and valid EVM wallet (0x...) are required.' });
      }
      const acct = getDiscordAccountInfo(discordId, cfg.minAccountAgeDays);
      if (!acct.eligible) {
        return sendJson(403, { error: acct.reason, accountInfo: acct });
      }

      const lockedSnap = typeof storage.getUserSnapshot === 'function'
        ? await storage.getUserSnapshot(discordId)
        : null;
      const baseUnlockProfile = lockedSnap || (session?.discordId === discordId ? session : null);
      const onchainSnap = await fetchOnchainProfile(wallet, cfg, storage).catch(() => null);
      const unlockProfile = baseUnlockProfile ? { ...baseUnlockProfile, onchain: onchainSnap } : null;
      for (const slot of ['bg', 'base', 'colorway', 'expressions', 'outfits', 'headwear', 'shoes', 'wearable', 'aura']) {
        const val = String(equipped[slot] || '');
        if (!SHARED_TRAIT_LISTS[slot]?.includes(val)) {
          return sendJson(400, { error: `Invalid trait "${val}" for slot "${slot}".` });
        }
        if (body.prepareVoucher && unlockProfile && !isTraitUnlocked(slot, val, unlockProfile)) {
          return sendJson(403, { error: `Trait "${val}" (${slot}) is locked for your verified Discord & Onchain snapshot.` });
        }
      }

      let packedTraits = packTraitsUint64(equipped,computeCharacterRarity(equipped,unlockProfile||{}).rank==='S+');
      const imgMatch = String(body.imageBase64 || '').match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
      const imgBytes = (imgMatch && imgMatch[1].length <= 2_800_000) ? Uint8Array.from(Buffer.from(imgMatch[1], 'base64')) : null;

      if (body.prepareVoucher && cfg.contractAddress) {
        if(!cfg.mintReady)return sendJson(503,{error:'Mint is closed.'});
        const existing = await lookup('discord',discordId) || await lookup('wallet',wallet.toLowerCase());
        if (existing) return sendJson(200, { ok: true, alreadyMinted: true, mint: existing });


        const deadline = Math.floor(Date.now() / 1000) + 900;
        let signature = '0x';
        if (cfg.mintSignerPrivateKey) {
          const signerWallet = new Wallet(cfg.mintSignerPrivateKey);
          const payloadHash = solidityPackedKeccak256(
            ['uint256', 'address', 'address', 'uint256', 'uint64', 'uint256'],
            [BigInt(cfg.mintChainId), cfg.contractAddress, wallet, BigInt(discordId), BigInt(packedTraits), BigInt(deadline)]
          );
          signature = await signerWallet.signMessage(getBytes(payloadHash));
        }
        return sendJson(200, {
          ok: true,
          alreadyMinted: false,
          voucher: {
            chainId: cfg.mintChainId,
            contractAddress: cfg.contractAddress,
            discordId,
            packedTraits,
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
      const abi = new Interface(['event YapperMinted(address indexed minter,uint256 indexed tokenId,uint256 indexed discordId,uint64 packedTraits)']);
      const event = receipt.logs.filter(l=>l.address.toLowerCase()===cfg.contractAddress.toLowerCase()).map(l=>abi.parseLog(l)?.args).find(a=>a && a.minter.toLowerCase()===wallet.toLowerCase() && String(a.discordId)===discordId && (a.packedTraits & ((1n<<63n)-1n)).toString()===packTraitsUint64(equipped));
      if (!event) return sendJson(403,{error:'Mint does not match this account and artwork.'});
      packedTraits=String(event.packedTraits);
      const tokenId = Number(event.tokenId);
      const existing = await lookup('token',tokenId);
      if (existing) return sendJson(200,{ok:true,alreadyMinted:true,mint:existing});
      let hasRenderedImage = false;
      if (typeof storage.saveNftImage === 'function') {
        const toSave = imgBytes;
        if (toSave) {
          await storage.saveNftImage(tokenId, toSave);
          hasRenderedImage = true;
        }
      }
      const voucherHash = '0x' + crypto.createHash('sha256')
        .update(`${tokenId}:${discordId}:${wallet}:${packedTraits}:${JSON.stringify(equipped)}`)
        .digest('hex');

      const raritySummary = computeCharacterRarity(equipped, unlockProfile || session || {});
      const record = {
        tokenId,
        onchainTokenId: tokenId,
        chainId: cfg.contractAddress ? cfg.mintChainId : 0,
        txHash: txHash || null,
        discordId,
        handle: String(session?.handle || body.handle || '@yapper'),
        wallet: wallet.toLowerCase(),
        packedTraits,
        equipped,
        rarity: raritySummary,
        badges: Array.isArray(unlockProfile?.badges) ? unlockProfile.badges : (Array.isArray(session?.badges) ? session.badges : []),
        onchainSummary: onchainSnap ? {
          topChain: onchainSnap.topChainName,
          nftCount: onchainSnap.nftCount,
          totalTxs: onchainSnap.totalTxs,
          activeChainsCount: onchainSnap.activeChainsCount,
          totalFollowers: onchainSnap.totalFollowers
        } : null,
        stats,
        hasRenderedImage,
        voucherHash,
        mintedAt: new Date().toISOString()
      };
      const inserted=await db.prepare('INSERT INTO mints(token,discord,wallet,tx,payload) VALUES(?,?,?,?,?) ON CONFLICT(token) DO NOTHING').bind(tokenId,discordId,record.wallet,txHash.toLowerCase(),JSON.stringify(record)).run();
      if(inserted?.meta?.changes===0)return sendJson(200,{ok:true,alreadyMinted:true,mint:await lookup('token',tokenId)});
      counterCache.delete(db);
      return sendJson(201, { ok: true, alreadyMinted: false, mint: record }, [
        buildCookie('yapper_mint', signPayload(record, cfg.sessionSecret, 365 * 86400), cfg.publicUrl, 365 * 86400)
      ]);
    } catch (err) {
      return sendJson(400, { error: err.message });
    }
  }

  // GET /api/mints
  if (pathname === '/api/mints' && method === 'GET') {
    const rows = db ? (await db.prepare('SELECT token, tx FROM mints ORDER BY token DESC LIMIT 20').all()).results : [];
    return sendJson(200,{total:await count(),mints:rows});
  }

  // GET /api/nft-image/:id.png
  if (pathname.startsWith('/api/nft-image/') && method === 'GET') {
    const id = String(pathname.split('/').pop() || '').replace(/\.png$/i, '');
    if (!/^\d+$/.test(id)) return makeResponse(404, 'Not found');
    const bytes = typeof storage.getNftImage === 'function' ? await storage.getNftImage(id) : null;
    if (!bytes) return makeResponse(404, 'Image not found');
    return makeResponse(200, bytes, {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=31536000, immutable'
    });
  }

  // GET /api/metadata/:id
  if (pathname.startsWith('/api/metadata/') && method === 'GET') {
    const id = Number(pathname.split('/').pop());
    const item = await lookup('token',id);
    if (!item) return sendJson(404, { error: 'Token not found' });
    const hasImg = item.hasRenderedImage || Boolean(typeof storage.getNftImage === 'function' && await storage.getNftImage(id));
    const rarityObj = item.rarity || computeCharacterRarity(item.equipped || {}, {});
    const badgeAttrs = Array.isArray(item.badges) && item.badges.length
      ? [{ trait_type: 'Discord Badges', value: item.badges.join(', ') }]
      : [];
    const ocAttrs = item.onchainSummary ? [
      { trait_type: 'Top Network', value: item.onchainSummary.topChain || 'Unranked' },
      { trait_type: 'NFTs Held', value: Number(item.onchainSummary.nftCount || 0) },
      { trait_type: 'Onchain Txs', value: Number(item.onchainSummary.totalTxs || 0) },
      { trait_type: 'Web3 Followers', value: Number(item.onchainSummary.totalFollowers || 0) }
    ] : [];
    return sendJson(200, {
      name: `Onchain Wrapped #${id}`,
      description: 'Community Unofficial Free Mint inspired by Discord Checkpoint 2026 & OpenSea Wrapped.',
      external_url: cfg.publicUrl,
      image: hasImg ? `${cfg.publicUrl}/api/nft-image/${id}.png` : `${cfg.publicUrl}/assets/base/${item.equipped?.base || 'iridescent'}.png`,
      attributes: [
        ...Object.entries(item.equipped || {}).map(([trait_type, value]) => ({ trait_type, value })),
        { trait_type: 'Rarity Rank', value: `${rarityObj.rank} (${rarityObj.label})` },
        { trait_type: 'Rarity Score', value: rarityObj.score },
        { trait_type: 'Estimated Rank', value: `#${rarityObj.estRank}` },
        { trait_type: 'Rarity Percentile', value: rarityObj.topPct },
        ...badgeAttrs,
        ...ocAttrs
      ]
    });
  }

  return sendJson(404, { error: 'API route not found' });
}
