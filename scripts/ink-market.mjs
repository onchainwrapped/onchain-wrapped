// Restricted OpenSea collection editing. No order scopes, hosted keys or access to chain signing.
import {getAddress,verifyMessage} from 'ethers';
import {check,digest} from './ink-plan.mjs';
import {beneficiary,zone,validateCreator,baseDigest} from './ink-creator.mjs';
import {sleep} from './ink-network.mjs';

const api='https://api.opensea.io/api/v2/';
const scope='write:collections';
const home='https://onchainwrapped.pages.dev';
export const terms='Click to sign in and accept the Platform Terms of Service (https://opensea.io/tos) and Privacy Policy (https://opensea.io/privacy).';
const images=[
 ['profile_picture','collection.png','eccc068102bd6ac1af31d80929d6d77a755a54a444ae02b261dbf195a4ec50f5'],
 ['banner_image','wrapped-2026.png','01d83cc64bafaac747f09f3bbfc8e60e65f7fc6865bf874587cef0175c208c5a']
];
const description='Your 2026 in one character. Onchain Wrapped turns Discord and NFT activity into nine traits you can mix and match. Each character has a layered image stored on Ink. S+ characters also include an interactive 3D view.\n\n[Official site](https://onchainwrapped.pages.dev) · [X](https://x.com/Wrapped_2026) · [Source code](https://github.com/onchainwrapped/onchain-wrapped)';
const address=(a,b)=>typeof a==='string'&&a.toLowerCase()===b.toLowerCase();
const slugOK=s=>typeof s==='string'&&/^[a-z0-9-]{1,100}$/.test(s);
export function matchesOwner(plan,details){
 return details?.contracts?.length===1&&details.contracts[0].chain==='ink'&&address(details.contracts[0].address,plan.collection)&&
   address(details.owner,plan.owner)&&!details.is_disabled;
}
export function confirmedFees(plan,details,policy){
 const earnings=details?.fees?.filter(f=>address(f.recipient,beneficiary))||[];
 return matchesOwner(plan,details)&&policy?.eligible===true&&policy?.enabled===true&&address(details.required_zone,zone)&&
  earnings.length===1&&earnings[0].required===true&&Number(earnings[0].fee)*100===plan.bps&&
  details.fees.every(f=>address(f.recipient,beneficiary)||address(f.recipient,'0x07d3a100c3880830dd43fe5c938b5144721ce9d6'));
}
export function studioFields(plan,logo,banner){
 check([500,1000].includes(plan.bps)&&plan.beneficiary===beneficiary&&logo&&banner,'invalid profile');
 return {name:'Onchain Wrapped',description,external_url:home,logo_image_token:logo,banner_image_token:banner,
   creator_fees:[{address:beneficiary,basis_points:plan.bps}]};
}
export async function readStudioMedia(){
 return Promise.all(images.map(async ([type,name,sha])=>{
   const r=await fetch(home+'/social/'+name,{redirect:'error',signal:AbortSignal.timeout(16000)});
   check(r.ok&&r.headers.get('content-type')?.startsWith('image/png'),'missing profile media');
   const data=Buffer.from(await r.arrayBuffer());
   check(digest(data)===sha,'unexpected profile image');
   return {type,name,data};
 }));
}
async function request(path,method='GET',headers={},body){
 // A Pages binding can supply application credentials server-side. Authentication
 // endpoints always use the issuer directly and never go through this transport.
 const transport=headers['X-API-KEY'];
 const response=typeof transport==='function'?await transport(path,method,headers.Authorization,body):await fetch(api+path,{method,headers:{Accept:'application/json',...headers,...(body?{'Content-Type':'application/json'}:{})},
   body:body?JSON.stringify(body):undefined,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
 if(!response.ok){
   const err=Error('OpenSea HTTP '+response.status);
   err.status=response.status;throw err;
 }
 return response;
}
async function json(...args){return (await request(...args)).json()}

const cookieJar=r=>{
 const cookies=new Map();
 for(const hdr of r.headers.getSetCookie()){
  const field=hdr.split(';')[0];const idx=field.indexOf('='),name=field.slice(0,idx);
  if(idx>0&&['access_token','refresh_token'].includes(name))cookies.set(name,field);
 }
 check(cookies.size===2,'OpenSea session not created');
 return [...cookies.values()].join('; ');
};
async function revoke(cookie,id){
 check(typeof id==='string'&&/^[a-zA-Z0-9_-]+$/.test(id),'invalid scope ID');
 try{ await request('auth/tokens/'+id,'DELETE',{Cookie:cookie});return; }catch{}
 const next=cookieJar(await request('auth/session/refresh','POST',{Cookie:cookie}));
 await request('auth/tokens/'+id,'DELETE',{Cookie:next});
}
export function signInData(owner,nonce,issuedAt){
 check(getAddress(owner)===owner&&/^[a-zA-Z0-9-]{8,128}$/.test(nonce),'invalid OpenSea challenge');
 const message={domain:'opensea.io',address:owner,statement:terms,uri:'https://opensea.io',version:'1',chainId:'1',nonce,issuedAt,accountType:'Ethereum'};
 const text=['opensea.io wants you to sign in with your Ethereum account:',owner,'',terms,'','URI: https://opensea.io','Version: 1','Chain ID: 1','Nonce: '+nonce,'Issued At: '+issuedAt].join('\n');
 return {message,text};
}
async function session(owner,signMessage,action){
 const {nonce}=await json('auth/siwe/nonce','POST');
 const {message,text}=signInData(owner,nonce,new Date().toISOString());
 const signature=await signMessage(text);
 check(verifyMessage(text,signature)===owner,'invalid owner authentication');
 const cookie=cookieJar(await request('auth/siwe/verify','POST',{},{message,signature,chainArch:'EVM'}));
 const pat=await json('auth/tokens','POST',{Cookie:cookie},{label:'Wrapped Ink collection setup '+Date.now(),scopes:[scope],expiresInDays:1});
 try{
  check(pat?.scopes?.length===1&&pat.scopes[0]===scope&&pat.token,'unexpected OpenSea permissions');
  const result=await json('auth/tokens/exchange','POST',{},{subjectToken:pat.token,subjectTokenType:'ACCESS_TOKEN'});
  check(result.accessToken&&(!result.tokenScopes||(result.tokenScopes.length===1&&result.tokenScopes[0]===scope)),'bad OpenSea authorization');
  return await action('Bearer '+result.accessToken);
 }finally{ await revoke(cookie,pat.id) }
}
async function upload(slug,headers,file){
 const c=await json('collections/'+slug+'/images/'+file.type+'?content_type=image%2Fpng','POST',headers);
 const url=new URL(c.url);
 check(url.protocol==='https:'&&!url.username&&!url.password&&/\.(amazonaws\.com|googleapis\.com|opensea\.io|cloudflarestorage\.com)$/.test('.'+url.hostname)&&
  c.token&&['POST','PUT'].includes(c.method),'unexpected media destination');
 const args={method:c.method,redirect:'error',signal:AbortSignal.timeout(35000)};
 if(c.method==='POST'){
  const form=new FormData();
  for(const [k,v] of Object.entries(c.fields)){check(k!=='file'&&typeof v==='string','invalid field');form.append(k,v)}
  form.append('file',new Blob([file.data],{type:'image/png'}),file.name);
  args.body=form;
 }else{args.body=file.data;args.headers={'Content-Type':'image/png'}}
 // Only public artwork and the ephemeral upload fields. No wallet or API credentials.
 check((await fetch(url,args)).ok,'OpenSea media upload failed');
 return c.token;
}
export async function inspectMarket(plan,key){
 const headers={'X-API-KEY':key};
 const meta=await json('chain/ink/contract/'+plan.collection.toLowerCase(),'GET',headers);
 const slug=meta.collection;
 check(slugOK(slug)&&address(meta.address,plan.collection),'unknown OpenSea contract');
 const url='collections/'+slug;
 const details=await json(url,'GET',headers);
 check(matchesOwner(plan,details)&&details.collection===slug,'OpenSea ownership mismatch');
 const policy=await json(url+'/creator_fee_enforcement','GET',headers);
 return {slug,details,policy,confirmed:confirmedFees(plan,details,policy)};
}
export async function setupMarket(plan,sha,key,signMessage,log=()=>{}){
 check(validateCreator(plan)===sha&&plan.previous===baseDigest,'unreviewed market target');
 return await syncProfile(plan,key,signMessage,log);
}

export function profileReady(plan,{details,policy}){
 return confirmedFees(plan,details,policy)&&Boolean(details.image_url&&details.banner_image_url&&details.name==='Onchain Wrapped'&&
     details.description?.includes('Wrapped_2026')&&details.project_url?.replace(/\/$/,'')===home);
}

export async function syncProfile(plan,key,signMessage,log=()=>{}){
 check(plan.beneficiary===beneficiary&&[500,1000].includes(plan.bps),'unexpected fee plan');
 const media=await readStudioMedia();
 let slug,updated=false;
 // Poll indexing inside this one authorized session. Never send a transaction returned by an API.
 for(let attempt=0;attempt<45;attempt++){
  let state;
  try{state=await inspectMarket(plan,key)}
  catch(e){if(![404,409,429,502,503].includes(e.status))throw e}
  if(state){
   if(slug)check(slug===state.slug,'OpenSea slug changed');
   slug=state.slug;
   const {policy}=state;
   if(profileReady(plan,state)){
      log('OpenSea confirmed '+slug);return true;
   }
   if(policy.eligible===true&&policy.enabled===true&&!updated){
    await session(plan.owner,signMessage,async Authorization=>{
     const headers={'X-API-KEY':key,Authorization};
     const logo=await upload(slug,headers,media[0]);
     const banner=await upload(slug,headers,media[1]);
     const pre=await inspectMarket(plan,key);
     check(pre.slug===slug&&pre.policy.eligible===true&&pre.policy.enabled===true,'creator policy changed');
     const result=await json('collections/'+slug,'PATCH',headers,studioFields(plan,logo,banner));
     check(result.success===true,'OpenSea edit not accepted');
     updated=true;
    });
    log('OpenSea saved, waiting for public confirmation');
    continue;
   }
  }
  if(attempt%6===0)log('Checking OpenSea indexing and fees');
  await sleep(15000);
 }
 throw Error('OpenSea not confirmed, mint stays closed');
}
