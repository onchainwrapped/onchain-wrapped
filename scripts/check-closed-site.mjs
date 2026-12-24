// Read-only release check. No Discord login, wallet connection or mint attempt.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const known=['discord-yappers-2026','onchainwrapped'];
const names=process.argv.slice(2);
const active=names[0]==='--live'?names.splice(0,2)[1]:null;
if(process.argv[2]==='--live')assert.match(active,/^0x[a-fA-F0-9]{40}$/);
if(!names.length)names.push(...known);
const sha=x=>createHash('sha256').update(x).digest('hex');
const tidy=b=>Buffer.from(b.toString('utf8').replace(/\r\n/g,'\n'));
const compare=(path,b)=>sha(/\.(png|mp3)$/.test(path)?b:tidy(b));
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
  const clock=await get('/api/mint-clock');
  assert.match(clock.headers.get('cache-control'),/no-store/);
  const stamp=await clock.json();
  assert.equal(stamp.mintEndsAt,1798761540);
  assert(Math.abs(stamp.serverTimeMs-s.web3.serverTimeMs)<30000);
  assert.equal(h.ok,true);
  assert.equal(h.mintStorage,'D1');
  assert.equal(h.durableStorage,true);
  assert.equal(h.redirectUri,callback);
  assert.equal(s.authenticated,false);
  assert.equal(s.user,null);
  for(const v of [h,s]){
    assert.equal(v.oauthConfigured,true);
    if(active)assert(Number.isSafeInteger(v.totalMints)&&v.totalMints>=0);
    else assert.equal(v.totalMints,0);
    assert.equal(v.web3.chainId,57073);
    assert.equal(v.web3.chainName,'Ink');
    assert.equal(v.web3.rpcUrl,'https://rpc-gel.inkonchain.com');
    assert.equal(v.web3.explorerUrl,'https://explorer.inkonchain.com');
    assert.equal(v.web3.mintEndsAt,1798761540);
    assert(Number.isSafeInteger(v.web3.serverTimeMs));
    assert.equal(v.web3.mintEnded,v.web3.serverTimeMs>=1798761540000);
    assert.equal(v.web3.contractAddress.toLowerCase(),active?active.toLowerCase():'');
    assert.equal(v.web3.mintMode,active?'onchain':'closed');
    assert.equal(v.web3.mintReady,Boolean(active));
    assert.equal(v.web3.signerRequired,Boolean(active));
    assert.equal(v.web3.unlimitedSupply,true);
    assert.equal(v.web3.maxSupply,null);
    assert.equal(v.web3.mediaMode,'onchain');
  }
  assert.match(h.voucherSigner,/^0x[0-9a-fA-F]{40}$/);
  assert(!('voucherSigner' in s));
  const login=await fetch(site+'/api/auth/discord',{redirect:'manual',signal:AbortSignal.timeout(16000)});
  assert.equal(login.status,302);
  const loc=new URL(login.headers.get('location'));
  assert.equal(loc.origin,'https://discord.com');
  assert.equal(loc.searchParams.get('redirect_uri'),callback);
  const anon=await fetch(site+'/api/mint',{method:'POST',redirect:'error',headers:{Origin:site,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(12000)});
  assert.equal(anon.status,401);
  assert.deepEqual(await anon.json(),{error:'Connect Discord first.'});
  const paths=['index.html','wrapped.css','music.js','recap.mp3','wallet.js','volume-stage.js','social/collection.png','social/wrapped-2026.png','proof/image.svg','proof/metadata.json','proof/animation.html','onchain-preview.html'];
  for(const path of paths){
    const route=path==='index.html'?'/':'/'+path.replace(/\.html$/,'');
    const expected=compare(path,readFileSync('public/'+path));
    // A new Pages deployment can reach different files at different times.
    // Only read the canonical URL. A permanent mismatch must fail the check.
    let actual;
    for(const delay of [0,2000,5000,10000]){
      if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
      const remote=await get(route);
      actual=compare(path,Buffer.from(await remote.arrayBuffer()));
      if(actual===expected)break;
    }
    assert.equal(actual,expected,path+' is not the expected build.');
  }
  console.log(site,'OK. Ink',active?'active':'closed','D1, OAuth callback and',paths.length,'published files checked.');
}
