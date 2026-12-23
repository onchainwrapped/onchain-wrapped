// Reproducible offline catalogue. Reads only collection art and trait definitions.
import {readFileSync as read, writeFileSync as write, mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {TRAIT_LISTS as lists, EXTRA_NETWORKS, getTraitRarity} from '../public/wallet.js';
const target=resolve('artifacts/traits');mkdirSync(target,{recursive:true});
const src=read('public/index.html','utf8');
const labels=['Background','Base','Colorway','Expression','Outfit','Headwear','Shoes','Wearable','Aura'];
const palette=['#b6ff43','#5bf8d3','#ffba54','#ffa1d4','#b6acff','#fdff97','#74e1ff','#ffc56a','#ff9ac9'];
const filters=Object.fromEntries([...src.matchAll(/\.cw-(\w+)\s*\{ filter: ([^;]+);/g)].map(m=>[m[1],m[2]]));
const slots=Object.keys(lists),images={},names={},tiers={};
const sections=['BACKGROUNDS','BASES','COLORWAYS','EXPRESSIONS','OUTFITS','HEADWEARS','SHOES','WEARABLES','AURAS'];
for(const [i,k] of slots.entries()){
 const s=src.split('const '+sections[i]+' = [')[1].split('];')[0];
 names[k]=Object.fromEntries([...s.matchAll(/id: '([^']+)', name: '([^']+)'/g)].map(m=>[m[1],m[2]]));
 if(!i)for(const [id,n] of EXTRA_NETWORKS)names[k][id]=n;
 images[k]={};tiers[k]={};
 for(const id of lists[k]){
   if(!names[k][id])throw Error('Missing trait name '+k+'/'+id);
   tiers[k][id]=getTraitRarity(k,id);
   if(id==='none'||k==='colorway')continue;
   const path='public/'+(k==='bg'&&lists.bg.indexOf(id)>=15?'networks':'assets/'+k)+'/'+id+'.png';
   images[k][id]='data:image/png;base64,'+read(path).toString('base64');
 }
}
const all=slots.reduce((s,k)=>s+lists[k].filter(id=>id!=='none').length,0);
const page=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Onchain Wrapped / Trait archive</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#110f1a;color:white;font:15px Arial,sans-serif}button{color:inherit;font:inherit;cursor:pointer;border:0;background:transparent}button:focus-visible{outline:3px solid white}header{display:flex;align-items:center;justify-content:space-between;font-size:18px;font-weight:900;letter-spacing:-.8px;padding:20px 4vw;border-bottom:1px solid #373642}header i{font:700 12px monospace;letter-spacing:1.2px;color:#ccff57}main{display:grid;grid-template-columns:min(40vw,555px) 1fr;gap:4vw;max-width:1600px;margin:auto;padding:32px 4vw}aside{position:sticky;top:20px;align-self:start}#avatar{width:100%;display:block;border-radius:16px}nav{display:flex;flex-wrap:wrap;gap:4px}nav button,#reset{padding:10px 14px;border-radius:30px;background:#282633;font-size:14px;font-weight:bold}#reset{float:right}nav [aria-pressed=true]{background:var(--c);color:#191626}.info{display:flex;align-items:center;gap:10px;margin:14px 0}#legend{margin:16px 0;color:#d6d1e5;line-height:1.45;font-size:14px}#legend div{display:inline-block;margin:0 14px 5px 0}#legend small{color:#9992ab;margin-right:4px}.page{padding:0;--c:#aff}h1{display:flex;align-items:baseline;gap:15px;margin:25px 0 18px;font-size:40px;letter-spacing:-1.6px}h1 span{color:var(--c);font:bold 14px monospace;letter-spacing:.3px}h1 small{margin-left:auto;font:700 12px monospace;color:#c4bbd2;letter-spacing:1px}.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:11px}.tile{display:flex;flex-direction:column;gap:6px;text-align:left;padding:6px 6px 11px;border-radius:12px;background:#1e1b2b;min-width:0}.tile canvas{width:100%;border-radius:8px;background:radial-gradient(ellipse at center,#504863,#272438)}.tile b,.tile em{padding-left:6px}.tile b{font-size:14px}.tile em{font:700 10px monospace;letter-spacing:1px;color:#bbb7cc}.tile[aria-pressed=true]{outline:2px solid var(--c)}.tile[aria-pressed=true] em{color:var(--c)}.tile:hover{background:#353144}.proof{display:none}.muted{color:#b2adbf;font-size:13px}
@media(max-width:740px){main{display:block;padding:10px 14px}aside{background:#110f1a;position:sticky;top:0;padding:8px 0;z-index:1}#avatar{width:40vw;max-width:220px;margin:auto}#legend{display:none}.info{margin:7px 0}.tiles{grid-template-columns:repeat(3,1fr);gap:6px}.tile b{font-size:12px}h1{font-size:28px}nav button{font-size:12px;padding:7px 10px}header{font-size:15px}header i{font-size:10px}.muted{font-size:12px}}
body.print header,body.print aside,body.print nav{display:none}body.print main{display:block;padding:0;width:1200px;margin:0}body.print .page{padding:46px 50px 30px;background:#110f1a;break-inside:avoid;break-after:page}body.print .proof{display:flex;justify-content:space-between;font:bold 15px monospace;letter-spacing:2px;color:var(--c)}body.print h1{font-size:55px}body.print h1 small{font-size:16px}body.print .tiles{grid-template-columns:repeat(5,1fr);gap:14px}body.print .tile{border-radius:13px;padding:8px 8px 13px}body.print .tile b{font-size:17px}body.print .tile em{font-size:12px}body.print .tile[aria-pressed=true]{outline:none}body.print .tile[aria-pressed=true] em{color:#bbb7cc}body.print .tile[data-id=none]{display:none}body.print #page-bg .tiles{grid-template-columns:repeat(6,1fr)}body.print #page-bg .tile b{font-size:15px}body.print #page-bg .tile{gap:4px}body.print #page-bg .tile canvas{height:154px}body.print #page-colorway .tiles{grid-template-columns:repeat(3,1fr)}
@page{size:1200px 1640px;margin:0}
</style><header>✳ ONCHAIN WRAPPED <i>TRAIT ARCHIVE / ${all}</i></header>
<main><aside><canvas id="avatar" width="1024" height="1024"></canvas><div class="info"><strong>Try a look</strong><span class="muted">Offline · All options</span><button id="reset" style="margin-left:auto">Reset</button></div><div id="legend"></div></aside><section><nav></nav><div id="pages"></div></section></main>
<script>
const lists=${JSON.stringify(lists)},names=${JSON.stringify(names)},tiers=${JSON.stringify(tiers)},images=${JSON.stringify(images)},filters=${JSON.stringify(filters)},labels=${JSON.stringify(labels)},palette=${JSON.stringify(palette)},slots=Object.keys(lists);
const defaults={bg:'ink',base:'iridescent',expressions:'smitten',outfits:'mage',colorway:'original',shoes:'icarus',headwear:'brain',wearable:'mechwings',aura:'bubbles'};
let current={...defaults},active='bg'; const book=location.hash==='#book';if(book)document.body.className='print';
const cache=new Map();
async function picture(k,id){
 if(id==='none')return;
 const key=k+'/'+id;
 if(!cache.has(key)){const im=new Image();im.src=images[k][id];cache.set(key,im.decode().then(()=>im))}
 return cache.get(key)
}
function draw(ctx,im,region,filter='none',head=false){
 if(!im)return;const [x,y,w]=region,sz=ctx.canvas.width;ctx.filter=filter;
 ctx.drawImage(im,-x/w*sz,-y/w*sz,1024/w*sz,1024/w*sz);
 ctx.filter='none'
}
const crop={base:[197,88,626],expressions:[293,195,438],outfits:[229,470,566],headwear:[128,-49,768],shoes:[306,681,412],wearable:[0,0,1024],aura:[0,0,1024],colorway:[229,470,566]};
async function preview(cv,k,id){
 const ctx=cv.getContext('2d');
 if(id==='none'){ctx.fillStyle='#aba5c6';ctx.font='60px Arial';ctx.fillText('—',cv.width/2-30,cv.width/2+20);return}
 if(k==='bg'){ctx.drawImage(await picture(k,id),0,0,cv.width,cv.height);return}
 if(k==='expressions'||k==='headwear')draw(ctx,await picture('base','iridescent'),crop[k]);
 draw(ctx,await picture(k==='colorway'?'outfits':k,k==='colorway'?'jester':id),crop[k],k==='colorway'?filters[id]:'none');
}
let serial=0;
async function refresh(){
 const q=++serial,cam=document.querySelector('#avatar'),ctx=cam.getContext('2d'),s={...current};
 document.querySelector('#legend').innerHTML=slots.map((k,i)=>'<div><small>'+labels[i]+'</small>'+names[k][s[k]]+'</div>').join('');
 const arr=['bg','aura','wearable','base','outfits','shoes','base','expressions','headwear'];
 const ims=await Promise.all(arr.map(k=>picture(k,s[k])));if(q!==serial)return;
 ctx.clearRect(0,0,1024,1024);ctx.drawImage(ims[0],0,0,1024,1024);
 for(let i=1;i<ims.length;i++){let im=ims[i];if(!im)continue;ctx.save();if(i===6){ctx.beginPath();ctx.rect(0,0,1024,620);ctx.clip()}if(i===4)ctx.filter=filters[s.colorway];ctx.drawImage(im,77,90,870,870);ctx.restore()}
 document.querySelectorAll('.tile').forEach(el=>el.setAttribute('aria-pressed',s[el.dataset.slot]===el.dataset.id));
}
const jobs=[];
function select(k){active=k;document.documentElement.style.setProperty('--c',palette[slots.indexOf(k)]);for(let btn of document.querySelectorAll('nav button'))btn.setAttribute('aria-pressed',btn.dataset.slot===k);for(let page of document.querySelectorAll('.page'))page.hidden=!book&&page.id!=='page-'+k}
for(const [i,k] of slots.entries()){
 let nav=document.createElement('button');nav.textContent=labels[i];nav.dataset.slot=k;nav.onclick=()=>select(k);document.querySelector('nav').append(nav);
 let page=document.createElement('div');page.id='page-'+k;page.className='page';page.style.setProperty('--c',palette[i]);
 page.innerHTML='<div class="proof"><span>✳ ONCHAIN WRAPPED</span><span>TRAIT ARCHIVE  /  2026</span></div><h1>'+labels[i]+' <span>'+lists[k].filter(t=>t!=='none').length+' options</span><small>0'+(i+1)+' / 09</small></h1><div class="tiles"></div>';
 document.querySelector('#pages').append(page);
 for(let id of lists[k]){let tile=document.createElement('button');tile.className='tile';tile.dataset.slot=k;tile.dataset.id=id;tile.onclick=()=>{current[k]=id;if(k==='colorway'&&current.outfits==='none')current.outfits='jester';refresh()};tile.innerHTML='<canvas width="360" height="360"></canvas><b>'+names[k][id]+'</b><em>'+tiers[k][id]+'</em>';page.lastChild.append(tile);jobs.push(()=>preview(tile.firstChild,k,id))}
}
document.querySelector('#reset').onclick=()=>{current={...defaults};refresh()};
select('bg');(async()=>{await refresh();for(let i=0;i<jobs.length;i+=6)await Promise.all(jobs.slice(i,i+6).map(f=>f()));window.completeBook=true})()
</script></html>`;
write(target+'/Onchain-Wrapped.html',page);
write(target+'/index.json',JSON.stringify({all,slots,lists,names,tiers},null,2));
console.log(all,'traits,',Object.values(images).flatMap(x=>Object.values(x)).length,'layers,',Math.round(page.length/1024),'KiB');
