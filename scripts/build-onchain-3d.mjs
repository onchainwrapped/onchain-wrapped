// Deterministic, self-contained S+ player. The web and token entry points share stage.mjs.
import {build} from 'esbuild';
import sharp from 'sharp';
import assert from 'node:assert/strict';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync as read,writeFileSync as write} from 'node:fs';
import {TRAIT_LISTS as catalog} from '../public/wallet.js';
import {keccak256} from 'ethers';

const dir = 'onchain-art/articulated/';
const hash = b => createHash('sha256').update(b).digest('hex');
const b64 = b => Buffer.from(b).toString('base64');
const license = read('node_modules/three/LICENSE','utf8').trim();
const {outputFiles:[result],metafile} = await build({
  entryPoints:['studio/token-entry.mjs'],bundle:true,write:false,format:'iife',target:'es2020',
  minify:true,metafile:true,legalComments:'inline',charset:'utf8',
  banner:{js:'/*! Three.js\n'+license+'\n*/'}
});
assert(!Object.values(metafile.outputs).some(x=>x.imports.length));
assert(Object.hasOwn(metafile.inputs,'studio/stage.mjs'));
assert(!Object.keys(metafile.inputs).some(s=>s.includes('GLTFExporter')||s.includes('studio/app.')));
const js = result.contents;
const packed = gzipSync(js,{level:9});
// Pin the gzip OS byte to the reference build on every host.
packed[9]=10;
assert(gunzipSync(packed).equals(Buffer.from(js)));
const manifest = {version:1,stage:'wrapped-3d',runtimeSha256:hash(js),gzipBytes:packed.length,
  sourceHashes:Object.fromEntries(Object.keys(metafile.inputs).filter(k=>k.startsWith('studio/')).map(k=>[k,hash(read(k,'utf8').replace(/\r\n/g,'\n'))])),
  assets:[]};
mkdirSync(dir,{recursive:true});
function store(layerId,index,file,buf){
  write(dir+file,buf);
  manifest.assets.push({layerId,index,colorwayIndex:0,file:'articulated/'+file,bytes:buf.length,sha256:hash(buf)});
}
// Build the static beginning of data:text/html. End on a 9-byte boundary so both nested
// Base64 streams can be concatenated without padding or encoding the large viewer at read time.
const head = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'"><title>Onchain Wrapped · S+</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#090d1a;overflow:hidden;color:#fff;font:600 13px system-ui}main{position:absolute;inset:0;margin:auto;width:min(100vw,100vh);height:min(100vw,100vh);isolation:isolate}img,#stage{position:absolute;inset:0;width:100%;height:100%}img{pointer-events:none;object-fit:contain}#bg{object-fit:cover;opacity:.95}#aura{transform:scale(.935)}
#clips,#status{position:absolute;left:50%;transform:translateX(-50%);bottom:2%;border-radius:99px;background:#040820e8;box-shadow:0 2px 14px #0005;border:1px solid #25bad575;padding:4px;white-space:nowrap}#status{padding:10px 16px}button{font:800 clamp(10px,1.7vmin,13px) system-ui;letter-spacing:.06em;color:#d6dff3;border:0;border-radius:99px;background:none;padding:clamp(7px,1.2vmin,11px) clamp(15px,2.8vmin,26px);cursor:pointer;text-transform:uppercase}button[aria-pressed=true]{color:#040820;background:#29d7ef}button+button[aria-pressed=true]{background:#ffc742}button:focus-visible{outline:2px solid white}canvas:focus-visible{outline:2px solid #29d7ef;outline-offset:-3px}
</style><main><img id="bg" alt=""><img id="aura" alt=""><div id="stage"></div><div id="status" role="status">Loading 3D…</div><div id="clips" hidden><button aria-pressed="true">Idle</button><button aria-pressed="false">Victory</button></div></main>
<script>
window.unavailable=()=>{const s=document.getElementById('status');s.textContent='3D unavailable · Open the NFT image';s.hidden=false;document.getElementById('clips').hidden=true;document.body.dataset.ready='false'};
addEventListener('DOMContentLoaded',async()=>{try{
 const zip=Uint8Array.from(atob('${b64(packed)}'),c=>c.charCodeAt(0));
 const bytes=new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip'));
 const code=document.createElement('script');code.textContent=await new Response(bytes).text();document.body.append(code);
}catch{window.unavailable()}},{once:true});
</script>`;
const header = head + ' '.repeat((9-Buffer.byteLength(head+'<script id="look" type="application/json">')%9)%9)+'<script id="look" type="application/json">';
assert.equal(Buffer.byteLength(header)%9,0);
const blob=Buffer.from(b64(b64(header)),'ascii');
manifest.headerHash=keccak256(blob);
manifest.headerLength=blob.length;
const size=49150;
for(let n=0;n*size<blob.length;n++)store(11,n,'player-'+n+'.bin',blob.subarray(n*size,(n+1)*size));
manifest.parts=manifest.assets.length;
assert(manifest.parts<=12);
// Keep every visible pixel in the original expression texture (including translucent edges).
for (const [i,name] of catalog.expressions.entries()) {
  const png=read('public/assets/expressions/'+name+'.png');
  const webp=await sharp(png).webp({lossless:true,effort:6}).toBuffer();
  const rgba=async b=>sharp(b).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const a=await rgba(png),b=await rgba(webp);
  assert.equal(a.info.width,b.info.width);assert.equal(a.info.height,b.info.height);
  for(let j=0;j<a.data.length;j+=4) {
    if(a.data[j+3]!==b.data[j+3]||(a.data[j+3]&&a.data.readUInt32LE(j)!==b.data.readUInt32LE(j)))
      throw Error('Pixel mismatch: '+name);
  }
  store(12,i,'face-'+name+'.webp',webp);
}
write(dir+'manifest.json',JSON.stringify(manifest,null,2)+'\n');
console.log({stage:manifest.stage,js:js.length,gzip:packed.length,header:blob.length,hash:manifest.headerHash,parts:manifest.parts,faces:catalog.expressions.length});
