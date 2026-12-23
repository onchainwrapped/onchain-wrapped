// Bot oficial leve (sem dependencias externas, usa WebSocket nativo do Node 24)
// Escuta o canal #import-checkpoint quando usuarios usam SHARE/Forward do Checkpoint 2026.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const RECAPS_FILE = path.join(ROOT_DIR, 'data', 'imported-recaps.json');

function loadEnv() {
  const envFile = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envFile)) return;
  for (const raw of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq > 0 && !(line.slice(0, eq).trim() in process.env)) {
      process.env[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
    }
  }
}

loadEnv();
const TOKEN = process.env.DISCORD_BOT_TOKEN;
const CHANNEL_ID = process.env.IMPORT_CHANNEL_ID;

if (!TOKEN) {
  console.error('Defina DISCORD_BOT_TOKEN no .env antes de rodar o bot.');
  process.exit(1);
}

function saveImportedPayload(authorId, payload) {
  fs.mkdirSync(path.dirname(RECAPS_FILE), { recursive: true });
  let db = {};
  try { db = JSON.parse(fs.readFileSync(RECAPS_FILE, 'utf8')); } catch {}
  db[authorId] = { ...(db[authorId] || {}), ...payload, updatedAt: new Date().toISOString() };
  fs.writeFileSync(RECAPS_FILE, JSON.stringify(db, null, 2), 'utf8');
}

function extractTextFromComponents(components = []) {
  const texts = [];
  for (const c of components) {
    if (c.content) texts.push(c.content);
    if (Array.isArray(c.components)) texts.push(...extractTextFromComponents(c.components));
  }
  return texts.join('\n');
}

function handleMessageCreate(msg) {
  if (!msg || !msg.author || msg.author.bot) return;
  if (CHANNEL_ID && msg.channel_id !== CHANNEL_ID) return;

  const snap = msg.message_snapshots?.[0]?.message || msg;
  const embedText = (snap.embeds || []).map(e => `${e.title || ''} ${e.description || ''}`).join('\n');
  const compText = extractTextFromComponents(snap.components || []);
  const rawBlob = `${snap.content || ''}\n${embedText}\n${compText}`;

  const hasAttachment = Array.isArray(snap.attachments) && snap.attachments.length > 0;
  const looksLikeCheckpoint = hasAttachment || /checkpoint|voice|messages|summary|yapper/i.test(rawBlob);
  if (!looksLikeCheckpoint) return;

  // Salva payload bruto + URL do card compartilhado para conferência e parsing
  saveImportedPayload(msg.author.id, {
    source: 'discord-share-channel',
    channelId: msg.channel_id,
    messageId: msg.id,
    attachmentUrl: snap.attachments?.[0]?.url || null,
    rawSnapshotText: rawBlob.slice(0, 2000)
  });

  console.log(`[SHARE RECEBIDO] user=${msg.author.username} (${msg.author.id}) msg=${msg.id}`);
}

const ws = new WebSocket('wss://gateway.discord.gg/?v=10&encoding=json');
let hbTimer = null;

ws.addEventListener('message', (event) => {
  const pkt = JSON.parse(event.data);
  if (pkt.op === 10) {
    const interval = pkt.d.heartbeat_interval;
    clearInterval(hbTimer);
    hbTimer = setInterval(() => ws.send(JSON.stringify({ op: 1, d: null })), interval);
    ws.send(JSON.stringify({
      op: 2,
      d: {
        token: TOKEN,
        intents: (1 << 9) | (1 << 15), // GUILD_MESSAGES + MESSAGE_CONTENT
        properties: { os: 'windows', browser: 'yappers-bot', device: 'yappers-bot' }
      }
    }));
  } else if (pkt.op === 0 && pkt.t === 'READY') {
    console.log(`Bot conectado como ${pkt.d.user.username}. Aguardando SHARE no canal ${CHANNEL_ID || '(todos)'}...`);
  } else if (pkt.op === 0 && pkt.t === 'MESSAGE_CREATE') {
    handleMessageCreate(pkt.d);
  }
});
