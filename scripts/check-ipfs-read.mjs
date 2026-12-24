// Load the actual compact token URIs from an independent UnixFS reader.
// No provider, public upload, wallet or network is needed.
import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {createServer} from 'node:http';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {CarBufferReader} from '@ipld/car/buffer-reader';
import {exporter} from 'ipfs-unixfs-exporter';
import {chromium} from 'playwright-core';

const dir='artifacts/token3d-compact/';
const files=new Map(), looks=[], checks=[];
for(const [i,label] of ['sample','heavy','normal','minimal','normal-heavy'].entries()){
  const meta=JSON.parse(read(dir+label+'.json'));
  const reader=CarBufferReader.fromBytes(read(dir+i+'.car'));
  const [root]=reader.getRoots();
  const blocks={async *get(cid){yield reader.get(cid).bytes}};
  for(const [url,ext] of [[meta.image,'svg'],[meta.animation_url,'html']]){
    if(!url){assert(ext==='html'&&label.startsWith('normal'));continue}
    assert.equal(url,'ipfs://'+root.toString()+'/'+(ext==='svg'?'image.svg':'player.html'));
    const f=await exporter(url.slice(7),blocks);
    assert(['file','raw'].includes(f.type));
    const bytes=Buffer.concat(await Array.fromAsync(f.content()));
    assert(bytes.equals(read('artifacts/token3d/'+i+'.'+ext)));
    files.set('/ipfs/'+url.slice(7),{bytes,ext});
  }
  looks.push({label,meta});
}
const server=createServer((req,res)=>{
  const item=files.get(req.url);
  if(!item){res.writeHead(404);res.end();return}
  res.writeHead(200,{'Content-Type':item.ext==='svg'?'image/svg+xml':'text/html','Content-Length':item.bytes.length});
  res.end(item.bytes);
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--enable-gpu','--enable-unsafe-swiftshader']});
  for(const size of [720,390]){
    const ctx=await browser.newContext({viewport:{width:size,height:size},isMobile:size<500,hasTouch:size<500,serviceWorkers:'block',reducedMotion:'reduce'});
    const errors=[];
    await ctx.route(/^https?:/,route=>{
      const u=new URL(route.request().url());
      if(u.origin===base&&files.has(u.pathname))return route.continue();
      errors.push('Unexpected network request');return route.abort();
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror',e=>errors.push(e.message.slice(0,80)));
    for(const {label,meta} of looks){
      const local=url=>base+'/ipfs/'+url.slice(7);
      await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><img style="width:100%"><iframe sandbox="allow-scripts" style="width:100%;height:100%;border:0"></iframe>');
      const picture=page.locator('img');
      assert.equal(await picture.evaluate(async(img,url)=>{img.src=url;await img.decode();return img.naturalWidth},local(meta.image)),800);
      if(meta.animation_url){
        await picture.evaluate(el=>el.remove());
        await page.locator('iframe').evaluate((el,url)=>el.src=url,local(meta.animation_url));
        const fr=page.frameLocator('iframe');
        const model=fr.locator('body[data-ready=true] canvas[data-renderer="wrapped-3d"]');
        const look=await model.evaluate(c=>JSON.parse(c.dataset.equipped));
        const fields=['bg','base','colorway','expressions','outfits','headwear','shoes','wearable','aura'];
        assert.deepEqual(look,Object.fromEntries(meta.attributes.map((a,i)=>[fields[i],a.value])));
        await fr.locator('button').nth(1).click();
        assert.equal(await model.getAttribute('data-clip'),'1');
      }
      checks.push({size,label,animated:Boolean(meta.animation_url)});
    }
    assert.deepEqual(errors,[]);await ctx.close();
  }
  write(dir+'unixfs-browser.json',JSON.stringify({files:files.size,checks,scope:'offline-loopback'},null,2));
  console.log('Offline UnixFS: %d files from %d directories. %d successful browser checks.',files.size,looks.length,checks.length);
}finally{await browser?.close();server.close()}
