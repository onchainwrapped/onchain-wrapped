import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { AbiCoder } from 'ethers';
import { DEFAULT_ASSETS_MANIFEST, handleApiRequest } from './lib/core.mjs';

const ROOT_DIR = process.cwd();
loadDotEnv(path.join(ROOT_DIR, '.env'));

const PORT = Number(process.env.PORT || 4173);
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const MINTS_FILE = path.join(DATA_DIR, 'mints.json');
const RECAPS_FILE = path.join(DATA_DIR, 'imported-recaps.json');
const SNAPSHOTS_FILE = path.join(DATA_DIR, 'snapshots.json');

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const rawLine of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (key && !(key in process.env)) process.env[key] = val;
  }
}

function ensureLocalDataFiles() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(MINTS_FILE)) fs.writeFileSync(MINTS_FILE, '[]', 'utf8');
  if (!fs.existsSync(RECAPS_FILE)) fs.writeFileSync(RECAPS_FILE, '{}', 'utf8');
  if (!fs.existsSync(SNAPSHOTS_FILE)) fs.writeFileSync(SNAPSHOTS_FILE, '{}', 'utf8');
}

function readLocalJson(filePath, fallback) {
  ensureLocalDataFiles();
  try { return JSON.parse(fs.readFileSync(filePath, 'utf8')); } catch { return fallback; }
}

function writeLocalJson(filePath, data) {
  ensureLocalDataFiles();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

const localDiskStorage = {
  mode: 'local-json',
  durable: true,
  async getMints() { return readLocalJson(MINTS_FILE, []); },
  async saveMints(mints) { writeLocalJson(MINTS_FILE, mints); return true; },
  async getRecapsMap() { return readLocalJson(RECAPS_FILE, {}); },
  async saveRecapsMap(map) { writeLocalJson(RECAPS_FILE, map); return true; },
  async getUserSnapshot(discordId) {
    const all = readLocalJson(SNAPSHOTS_FILE, {});
    return all[discordId] || null;
  },
  async saveUserSnapshot(discordId, snapshot) {
    const all = readLocalJson(SNAPSHOTS_FILE, {});
    if (all[discordId]) return all[discordId];
    all[discordId] = snapshot;
    writeLocalJson(SNAPSHOTS_FILE, all);
    return snapshot;
  },
  async saveNftImage(id, bytes) {
    const imgDir = path.join(DATA_DIR, 'images');
    fs.mkdirSync(imgDir, { recursive: true });
    fs.writeFileSync(path.join(imgDir, `${id}.png`), bytes);
    return true;
  },
  async getNftImage(id) {
    const p = path.join(DATA_DIR, 'images', `${id}.png`);
    return fs.existsSync(p) ? fs.readFileSync(p) : null;
  }
};

function scanAssetsManifest() {
  const manifest = JSON.parse(JSON.stringify(DEFAULT_ASSETS_MANIFEST));
  const assetsDir = path.join(PUBLIC_DIR, 'assets');
  if (fs.existsSync(assetsDir)) {
    for (const layer of fs.readdirSync(assetsDir)) {
      const lp = path.join(assetsDir, layer);
      if (!fs.statSync(lp).isDirectory()) continue;
      manifest[layer] = manifest[layer] || {};
      for (const file of fs.readdirSync(lp)) {
        const ext = path.extname(file).toLowerCase();
        if (['.png', '.webp', '.svg', '.jpg'].includes(ext)) {
          manifest[layer][path.basename(file, ext).toLowerCase()] = `/assets/${layer}/${file}`;
        }
      }
    }
  }
  return manifest;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml'
};

async function readNodeRequestBody(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 10 * 1024 * 1024) throw new Error('Payload too large');
    chunks.push(chunk);
  }
  return chunks.length ? Buffer.concat(chunks) : undefined;
}

const server = http.createServer(async (req, res) => {
  const fullUrl = new URL(req.url || '/', `http://${req.headers.host || `localhost:${PORT}`}`);
  const pathname = fullUrl.pathname;

  if (pathname.startsWith('/api/')) {
    try {
      const bodyBuf = await readNodeRequestBody(req);
      const webReq = new Request(fullUrl.toString(), {
        method: req.method,
        headers: req.headers,
        body: bodyBuf
      });
      const env = { ...process.env, RUNTIME: 'node-local' };
      const webRes = await handleApiRequest(webReq, env, localDiskStorage, scanAssetsManifest());

      res.statusCode = webRes.status;
      webRes.headers.forEach((value, key) => {
        if (key.toLowerCase() !== 'set-cookie') res.setHeader(key, value);
      });
      const cookies = webRes.headers.getSetCookie?.() || [];
      if (cookies.length) res.setHeader('set-cookie', cookies);

      const buf = Buffer.from(await webRes.arrayBuffer());
      res.end(buf);
    } catch (err) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  if (pathname === '/__deployer' && req.method === 'GET') {
    const artifactPath = path.join(ROOT_DIR, 'out', 'DiscordYappers2026.sol', 'DiscordYappers2026.json');
    if (!fs.existsSync(artifactPath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Artifact not found. Run forge build first.');
      return;
    }
    const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
    const maxSupply = BigInt(process.env.MAX_SUPPLY || '10000');
    const signerAddr = process.env.DEPLOY_SIGNER_ADDRESS || '0xF96dC0555Ee49801943e7FcE5DecaA8ED15eB90c';
    const baseUri = process.env.DEPLOY_BASE_URI || 'https://discord-yappers-2026.pages.dev/api/metadata/';
    const encodedArgs = AbiCoder.defaultAbiCoder().encode(['uint256', 'address', 'string'], [maxSupply, signerAddr, baseUri]);
    const bytecode = artifact.bytecode.object.startsWith('0x') ? artifact.bytecode.object : ('0x' + artifact.bytecode.object);
    const deployData = bytecode + encodedArgs.slice(2);
    const deployerHtml = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>Local Burner Deployer · DiscordYappers2026</title>
<style>body{font-family:system-ui,sans-serif;background:#070c16;color:#e2e8f0;max-width:720px;margin:40px auto;padding:24px;border:1px solid #1e293b;border-radius:16px}
.box{background:#0f172a;border:1px solid #334155;border-radius:10px;padding:14px;margin:12px 0;font-family:monospace;font-size:13px;word-break:break-all}
button{background:#22d3ee;color:#020617;border:0;padding:12px 18px;border-radius:10px;font-weight:800;cursor:pointer;margin-right:8px}
button:disabled{opacity:.4;cursor:not-allowed}.ok{color:#34d399}.err{color:#fb7185}</style></head>
<body>
<h2>Deploy Local ERC-721 (Ethereum Mainnet · Chain 1)</h2>
<p>Esta pagina roda apenas no localhost (nunca vai para o Cloudflare Pages). Use sua <strong>carteira burner/nova</strong>.</p>
<div class="box">
  <div><b>Rede:</b> Ethereum Mainnet (chainId 1)</div>
  <div><b>Max Supply:</b> ${maxSupply.toString()}</div>
  <div><b>Voucher Signer (Cloudflare Secret):</b> ${signerAddr}</div>
  <div><b>Base URI:</b> ${baseUri}</div>
</div>
<div id="wallets" style="margin:14px 0">Detectando carteiras EIP-6963...</div>
<div id="info" class="box">Nenhuma carteira conectada ainda.</div>
<button id="btnDeploy" disabled>1-Click Deploy na Ethereum Mainnet</button>
<div id="status" class="box">Aguardando conexao da carteira burner...</div>
<script>
const DEPLOY_DATA = ${JSON.stringify(deployData)};
const providers = [];
let activeProvider = null, activeAddr = '';
window.addEventListener('eip6963:announceProvider', (e) => {
  if (!providers.some(p => p.info?.uuid === e.detail?.info?.uuid)) { providers.push(e.detail); renderWallets(); }
});
window.dispatchEvent(new Event('eip6963:requestProvider'));
setTimeout(() => { if (!providers.length && window.ethereum) { providers.push({ info: { name: 'Browser Wallet', uuid: 'win' }, provider: window.ethereum }); } renderWallets(); }, 350);
function renderWallets() {
  const wEl = document.getElementById('wallets');
  if (!providers.length) { wEl.innerHTML = '<span class="err">Nenhuma wallet detectada neste navegador. Abra no Brave.</span>'; return; }
  wEl.innerHTML = providers.map((p, i) => '<button onclick="connect(' + i + ')">Conectar ' + (p.info?.name || 'Wallet') + '</button>').join('');
}
async function connect(idx) {
  const st = document.getElementById('status'), info = document.getElementById('info');
  try {
    activeProvider = providers[idx].provider;
    const accs = await activeProvider.request({ method: 'eth_requestAccounts' });
    activeAddr = accs[0];
    try { await activeProvider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x1' }] }); } catch (e) {}
    const chainHex = await activeProvider.request({ method: 'eth_chainId' });
    const [balHex, gasPriceHex, gasEstHex] = await Promise.all([
      activeProvider.request({ method: 'eth_getBalance', params: [activeAddr, 'latest'] }),
      activeProvider.request({ method: 'eth_gasPrice' }),
      activeProvider.request({ method: 'eth_estimateGas', params: [{ from: activeAddr, data: DEPLOY_DATA, value: '0x0' }] }).catch(() => '0x1c2000')
    ]);
    const balEth = Number(BigInt(balHex)) / 1e18;
    const estCostEth = (Number(BigInt(gasEstHex) * BigInt(gasPriceHex)) / 1e18);
    info.innerHTML = '<div><b>Burner/Owner conectada:</b> ' + activeAddr + '</div><div><b>ChainId atual:</b> ' + parseInt(chainHex, 16) + '</div><div><b>Saldo ETH:</b> ' + balEth.toFixed(6) + ' ETH</div><div><b>Custo estimado agora:</b> ~' + estCostEth.toFixed(6) + ' ETH (' + parseInt(gasEstHex, 16).toLocaleString() + ' gas)</div>';
    document.getElementById('btnDeploy').disabled = (parseInt(chainHex, 16) !== 1);
    st.innerHTML = parseInt(chainHex, 16) === 1 ? '<span class="ok">Pronto! Confira se a carteira acima e a BURNER e clique em Deploy.</span>' : '<span class="err">Troque a carteira para Ethereum Mainnet (chainId 1).</span>';
  } catch (err) { st.innerHTML = '<span class="err">Erro: ' + (err?.message || err) + '</span>'; }
}
document.getElementById('btnDeploy').onclick = async () => {
  const st = document.getElementById('status');
  try {
    st.textContent = 'Confirme a transacao de Deploy na carteira...';
    const txHash = await activeProvider.request({ method: 'eth_sendTransaction', params: [{ from: activeAddr, data: DEPLOY_DATA, value: '0x0' }] });
    st.innerHTML = 'Tx enviada: <a style="color:#22d3ee" target="_blank" href="https://etherscan.io/tx/' + txHash + '">' + txHash + '</a><br>Aguardando mineracao...';
    for (let i = 0; i < 120; i++) {
      const r = await activeProvider.request({ method: 'eth_getTransactionReceipt', params: [txHash] });
      if (r && r.contractAddress) {
        st.innerHTML = '<div class="ok"><b>CONTRATO PUBLICADO!</b><br>CONTRACT_ADDRESS: <b>' + r.contractAddress + '</b><br>Tx: <a style="color:#22d3ee" target="_blank" href="https://etherscan.io/address/' + r.contractAddress + '">' + r.contractAddress + '</a></div>';
        return;
      }
      await new Promise(ok => setTimeout(ok, 2000));
    }
  } catch (err) { st.innerHTML = '<span class="err">Deploy cancelado/erro: ' + (err?.message || err) + '</span>'; }
};
</script></body></html>`;
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(deployerHtml);
    return;
  }

  const safePath = path.normalize(pathname === '/' ? '/index.html' : pathname).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(PUBLIC_DIR, safePath);
  if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, () => {
  console.log(`Discord Yappers Mint rodando em http://localhost:${PORT}`);
});
