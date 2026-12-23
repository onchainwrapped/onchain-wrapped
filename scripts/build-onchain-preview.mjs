import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRAIT_LISTS } from '../public/wallet.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const PREVIEW_HTML = path.join(PUBLIC_DIR, 'onchain-preview.html');
const ASSETS_DIR = path.join(PUBLIC_DIR, 'assets');

const REQUIRED_SNIPPETS = [
  '<title>Onchain Preview</title>',
  'Site art',
  'Onchain image',
  "from '/wallet.js'",
  'packTraitsUint64',
  'TRAIT_LISTS'
];

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

if (!fs.existsSync(PREVIEW_HTML)) {
  fail(`Missing preview page: ${PREVIEW_HTML}`);
  process.exit(1);
}

const html = fs.readFileSync(PREVIEW_HTML, 'utf8');
for (const snippet of REQUIRED_SNIPPETS) {
  if (!html.includes(snippet)) fail(`Preview HTML is missing: ${snippet}`);
}

const missing = [];
let checked = 0;
for (const [slot, ids] of Object.entries(TRAIT_LISTS)) {
  if (slot === 'colorway') continue;
  for (const id of ids) {
    if (id === 'none') continue;
    checked += 1;
    const filePath = slot==='bg' && ids.indexOf(id)>=15 ? path.join(PUBLIC_DIR,'networks',id+'.png') : path.join(ASSETS_DIR, slot, `${id}.png`);
    if (!fs.existsSync(filePath)) missing.push(`/assets/${slot}/${id}.png`);
  }
}

if (missing.length) {
  fail(`Missing ${missing.length} asset file(s):\n${missing.join('\n')}`);
} else {
  console.log(`Onchain preview assets OK (${checked} PNG files).`);
}

if (!process.exitCode) {
  console.log('Preview page: /onchain-preview.html');
}
