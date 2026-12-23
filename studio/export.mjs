import {createRequire} from 'node:module';import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--enable-unsafe-swiftshader']});
const dir='artifacts/sculpt';
try{
const page=await b.newPage({viewport:{width:500,height:500}});page.on('pageerror',e=>console.log(e.message.slice(0,80)));
await page.goto(pathToFileURL(path.resolve(dir+'/Onchain-Wrapped-3D.html')).href+'#capture');await page.evaluate(()=>window.ready);
const source=await page.evaluate(()=>window.exportModel());
const raw=Buffer.from(source,'base64'),meta=JSON.parse(raw.subarray(20,20+raw.readUInt32LE(12)));
assert.equal(meta.animations.length,2);assert.ok(meta.nodes.some(n=>n.name==='Head'));assert.equal(meta.images.length,1);
assert.ok(!meta.buffers.some(b=>b.uri));assert.ok(!meta.images.some(b=>b.uri));
console.log({bytes:raw.length,mesh:meta.meshes.length,materials:meta.materials.length,animations:meta.animations.map(a=>[a.name,a.channels.length])});
fs.mkdirSync(dir+'/UE/SourceArt',{recursive:true});fs.writeFileSync(dir+'/UE/SourceArt/WrappedMage.glb',raw);
}finally{await b.close()}