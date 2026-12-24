// Fully offline. Only disposable addresses are used. Fail on any unrecognized URL.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Wallet,verifyMessage} from 'ethers';
import {beneficiary,zone} from './ink-creator.mjs';
import {confirmedFees,profileReady,studioFields,syncProfile,terms,signInData} from './ink-market.mjs';
const account=Wallet.createRandom(),collection=Wallet.createRandom().address;
const plan={owner:account.address,collection,beneficiary,bps:1000};
const slug='wrapped-synthetic',root='https://onchainwrapped.pages.dev',scope='write:collections';
const old={owner:account.address.toLowerCase(),contracts:[{chain:'ink',address:collection.toLowerCase()}],
 collection:slug,fees:[],name:'Unconfigured'};
const valid={...old,name:'Onchain Wrapped',required_zone:zone.toLowerCase(),fees:[{fee:10,recipient:beneficiary.toLowerCase(),required:true}]};
const fees={eligible:true,enabled:true};
assert.equal(confirmedFees(plan,valid,fees),true);
assert.equal(confirmedFees({...plan,bps:500},{...valid,fees:[{fee:5,recipient:beneficiary,required:true}]},fees),true);
for(const change of [{is_disabled:true},{owner:beneficiary},{contracts:[...valid.contracts,...valid.contracts]},
 {contracts:[{address:collection,chain:'ethereum'}]},{contracts:[{address:beneficiary,chain:'ink'}]},
 {fees:[]},{required_zone:beneficiary},{fees:[...valid.fees,...valid.fees]},
 ...[{fee:5},{required:false},{recipient:account.address}].map(diff=>({fees:[{...valid.fees[0],...diff}]})),
 {fees:[...valid.fees,{recipient:account.address,fee:1,required:true}]}]){
 assert.equal(confirmedFees(plan,{...valid,...change},fees),false);
}
for(const policy of [{eligible:false,enabled:true},{eligible:true,enabled:false},{eligible:'true',enabled:true},null])
 assert.equal(confirmedFees(plan,valid,policy),false);
assert.equal(profileReady(plan,{details:valid,policy:fees}),false);
assert.throws(()=>studioFields({...plan,bps:2000},'a','b'));
assert.throws(()=>signInData(account.address,'wrong\nnewline',new Date().toISOString()));
let tests=0;
for(const scenario of ['success','wrongAccount','badScope','badZone','uploadError','badHost','changedOwner','rejectUpdate']){
 const json=(body,code=200)=>Response.json(body,{status:code});
 const calls={login:0,deleted:0,updates:0,images:0,reads:0,signatures:0};
 let details=structuredClone(old);
 const remote=async(path,method,auth,body)=>{
  if(path==='chain/ink/contract/'+collection.toLowerCase())return json({chain:'ink',address:collection,collection:slug});
  if(path==='collections/'+slug&&method==='GET'){
   calls.reads++;
   if(scenario==='changedOwner'&&calls.reads===2)return json({...details,owner:beneficiary});
   if(scenario==='wrongAccount')return json({...details,owner:beneficiary});
   return json(details);
  }
  if(path==='collections/'+slug+'/creator_fee_enforcement')return json(scenario==='badZone'&&calls.reads===2?{enabled:false,eligible:true}:fees);
  assert.equal(auth,'Bearer synthetic');
  if(method==='POST'&&path.startsWith('collections/'+slug+'/images/')){
   assert.equal(body,undefined);
   const type=path.includes('profile_picture')?'profile':'banner';
   return json({method:'POST',url:scenario==='badHost'?'https://cdn.invalid.example':'https://mock.amazonaws.com/upload',fields:{'Content-Type':'image/png'},token:type});
  }
  assert.equal(path,'collections/'+slug);assert.equal(method,'PATCH');
  assert.deepEqual(body,studioFields(plan,'profile','banner'));
  assert.deepEqual(body.creator_fees,[{address:beneficiary,basis_points:1000}]);
  calls.updates++;
  details={...valid,project_url:root+'/',image_url:'profile',banner_image_url:'banner',description:body.description};
  return json({success:scenario!=='rejectUpdate'});
 };
 globalThis.fetch=async(url,options)=>{
  assert.equal(options.redirect,'error');
  if(String(url).startsWith(root+'/social/')){
   const file=String(url).slice(root.length);
   assert(['/social/collection.png','/social/wrapped-2026.png'].includes(file));
   return new Response(readFileSync('public'+file),{headers:{'Content-Type':'image/png'}});
  }
  if(String(url)==='https://mock.amazonaws.com/upload'){
    assert(!options.headers);assert(options.body instanceof FormData);assert(options.body.get('file').size>0);
    calls.images++;return json({},scenario==='uploadError'?400:200);
  }
  assert(String(url).startsWith('https://api.opensea.io/api/v2/auth/'));
  assert(!options.headers['X-API-KEY']);
  const body=options.body?JSON.parse(options.body):null;
  const route=String(url).split('/auth/').pop();
  if(route==='siwe/nonce')return json({nonce:'mockNonceOnly'});
  if(route==='siwe/verify'){
    calls.login++;
    const expected=signInData(account.address,'mockNonceOnly',body.message.issuedAt);
    assert.deepEqual(expected.message,body.message);
    assert.equal(verifyMessage(expected.text,body.signature),account.address);
    const r=json({});r.headers.append('Set-Cookie','access_token=a; HttpOnly');r.headers.append('Set-Cookie','refresh_token=b; HttpOnly');
    return r;
  }
  if(route==='tokens/exchange'){
   assert.deepEqual(body,{subjectToken:'mock',subjectTokenType:'ACCESS_TOKEN'});
   return json({accessToken:'synthetic',tokenScopes:[scope]});
  }
  assert.equal(options.headers.Cookie,'access_token=a; refresh_token=b');
  if(route==='tokens'){
   assert.deepEqual(body.scopes,[scope]);assert.equal(body.expiresInDays,1);
   return json({token:'mock',id:'test',scopes:scenario==='badScope'?[scope,'write:orders']:[scope]});
  }
  assert.equal(route,'tokens/test');assert.equal(options.method,'DELETE');calls.deleted++;return new Response(null,{status:204});
 };
 const run=()=>syncProfile(plan,remote,async text=>{assert(text.includes(terms));calls.signatures++;return account.signMessage(text)});
 if(scenario==='success'){
    assert.equal(await run(),true);assert.equal(await run(),true);
    assert.equal(calls.updates,1);assert.equal(calls.signatures,1);assert.equal(calls.images,2);
 }else{
   await assert.rejects(run(),/OpenSea|ownership|creator policy changed|unexpected media destination/);
   assert.equal(calls.updates,scenario==='rejectUpdate'?1:0);
 }
 assert.equal(calls.login,scenario==='wrongAccount'?0:1);
 assert.equal(calls.deleted,calls.login);
 tests++;
}
console.log('OpenSea offline tests OK. Both rates, blocked mismatches and',tests,'profile flows. No live login or transaction.');
