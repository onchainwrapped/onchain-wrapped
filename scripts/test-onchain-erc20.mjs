import fs from 'node:fs';
import { fetchOnchainProfile } from '../lib/core.mjs';

function loadKeyFromFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return '';
  for (const raw of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key === 'OPENSEA_API_KEY' && val) return val;
  }
  return '';
}

const address = String(process.argv[2] || '').trim();
if(!/^0x[0-9a-f]{40}$/i.test(address)) throw Error('Provide an EVM address.');
const openseaApiKey = String(process.env.OPENSEA_API_KEY || loadKeyFromFile(process.env.OPENSEA_KEY_FILE) || '');
const missingKey = process.argv.includes('--missing-key');

const profile = await fetchOnchainProfile(
  address,
  { openseaApiKey: missingKey ? '' : openseaApiKey },
  null,
  true
);

if (!profile) {
  console.log(JSON.stringify({ ok: false, error: 'null profile' }));
  process.exit(1);
}

console.log(JSON.stringify({
  ok: true,
  missingKey,
  hasOpenSeaKey: Boolean(!missingKey && openseaApiKey),
  nftCount: Number(profile.nftCount || 0),
  erc20Count: Number(profile.erc20Count || 0)
}));
