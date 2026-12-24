// Export only a verified local token. Network and wallet access are unnecessary.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync as read,writeFileSync as write} from 'node:fs';
import {createHash} from 'node:crypto';
import {TRAIT_LISTS} from '../public/wallet.js';
const sha=b=>createHash('sha256').update(b).digest('hex');
const dir='artifacts/token3d/';
const report=JSON.parse(read(dir+'verified.json'));
const meta=JSON.parse(read(dir+'sample.json'));
assert.equal(report.closed,true);
assert.equal(report.ipfs,false);
assert.equal(report.manifest,sha(read(dir+'unsigned.json')));
assert.equal(report.assets,253);
assert.equal(report.stats[0].animated,true);
const json=JSON.stringify(meta).replace(/^\{/,'{  ');
const uri='data:application/json;base64,'+Buffer.from(json).toString('base64');
assert.equal(sha(uri),report.stats[0].sha256,'Rehearse the full contract first');
const image=Buffer.from(meta.image.split(',')[1],'base64');
const player=Buffer.from(meta.animation_url.split(',')[1],'base64');
assert(image.equals(read(dir+'0.svg'))&&player.equals(read(dir+'0.html')));
const page=read('public/onchain-preview.html','utf8');
for(const [i,[key]] of Object.entries(Object.entries(TRAIT_LISTS))) {
  assert(page.slice(page.indexOf('const DEFAULTS ='),page.indexOf('const CW_FILTER =')).includes(key+": '"+meta.attributes[i].value+"'"));
}
const output=process.argv.includes('--public-sample')?'public/proof/':'onchain-art/preview/';
mkdirSync(output,{recursive:true});
if(process.argv.includes('--public-sample')){
  write(output+'animation.html',player);write(output+'image.svg',image);write(output+'metadata.json',JSON.stringify(meta));
}else{
  write(output+'token-1.uri.txt',uri);write(output+'token-1.decoded.bin',json);
  write(output+'token-1.svg',image);write(output+'token-1.json',JSON.stringify(meta));write(output+'token-1.html',player);
}
console.log('Verified local sample',sha(uri),output);
