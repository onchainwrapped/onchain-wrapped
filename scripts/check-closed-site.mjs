// Read-only release check. No Discord login, wallet connection or mint attempt.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const known=['discord-yappers-2026','onchainwrapped'];
const names=process.argv.slice(2);
if(!names.length)names.push(...known);
const sha=x=>createHash('sha256').update(x).digest('hex');
const tidy=b=>Buffer.from(b.toString('utf8').replace(/\r\n/g,'\n'));
const compare=(path,b)=>sha(path.endsWith('.png')?b:tidy(b));
for(const name of names){
  assert(known.includes(name));
  const site='https://'+name+'.pages.dev';
  const get=async path=>{
    const res=await fetch(site+path,{redirect:'manual',signal:AbortSignal.timeout(16000),headers:{'Cache-Control':'no-cache'}});
    assert.equal(res.status,200,path);
    return res;
  };
  const callback=site+'/api/auth/discord/callback';
  const h=await (await get('/api/health')).json();
  const s=await (await get('/api/session')).json();
  assert.equal(h.ok,true);
  assert.equal(h.mintStorage,'D1');
  assert.equal(h.durableStorage,true);
  assert.equal(h.redirectUri,callback);
  assert.equal(s.authenticated,false);
  assert.equal(s.user,null);
  for(const v of [h,s]){
    assert.equal(v.oauthConfigured,true);
    assert.equal(v.totalMints,0);
    assert.equal(v.web3.chainId,1);
    assert.equal(v.web3.contractAddress,'');
    assert.equal(v.web3.mintMode,'closed');
    assert.equal(v.web3.mintReady,false);
    assert.equal(v.web3.unlimitedSupply,true);
    assert.equal(v.web3.maxSupply,null);
    assert(['ipfs','onchain'].includes(v.web3.mediaMode));
  }
  const login=await fetch(site+'/api/auth/discord',{redirect:'manual',signal:AbortSignal.timeout(16000)});
  assert.equal(login.status,302);
  const loc=new URL(login.headers.get('location'));
  assert.equal(loc.origin,'https://discord.com');
  assert.equal(loc.searchParams.get('redirect_uri'),callback);
  const paths=['index.html','wallet.js','volume-stage.js','social/wrapped-2026.png','proof/image.svg','proof/metadata.json','proof/animation.html','onchain-preview.html'];
  for(const path of paths){
    const remote=await get(path==='index.html'?'/':path.replace(/\.html$/,''));
    const b=Buffer.from(await remote.arrayBuffer());
    assert.equal(compare(path,b),compare(path,readFileSync('public/'+path)),path+' is not the expected build.');
  }
  console.log(site,'OK. Ethereum, no address, no mints, closed. D1, OAuth callback and',paths.length,'published files checked.');
}
