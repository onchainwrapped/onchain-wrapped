import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_ASSETS_MANIFEST, handleApiRequest } from './lib/core.mjs';

const ROOT_DIR = process.cwd();
loadDotEnv(path.join(ROOT_DIR, '.env'));

const PORT = Number(process.env.PORT || 4173);
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DATA_DIR = path.join(ROOT_DIR, 'data');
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
  async getUserSnapshot(subject) {
    const all = readLocalJson(SNAPSHOTS_FILE, {});
    return all[subject] || null;
  },
  async saveUserSnapshot(subject, snapshot) {
    const all = readLocalJson(SNAPSHOTS_FILE, {});
    if (all[subject]) return all[subject];
    all[subject] = snapshot;
    writeLocalJson(SNAPSHOTS_FILE, all);
    return snapshot;
  },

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
  '.woff2':'font/woff2',
  '.mp4':'video/mp4',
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
      res.end(JSON.stringify({ error: 'Cannot process request.' }));
    }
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

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Discord Yappers Mint rodando em http://127.0.0.1:${PORT}`);
});
