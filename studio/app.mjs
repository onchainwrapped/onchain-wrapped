import {Yapper3DStage} from './stage.mjs';
import {Group} from 'three';
import {defaults,clips} from './model.mjs';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
window.exportModel=async()=>{const s=window.stage,model=s.model;
 const anim=clips(model);const unit=new Group();unit.name='MeterScale';unit.scale.setScalar(.001);unit.add(model.root);
 try{const data=await new GLTFExporter().parseAsync(unit,{binary:true,animations:anim,onlyVisible:true,trs:true});return await new Promise(ok=>{const reader=new FileReader();reader.onload=()=>ok(reader.result.split(',')[1]);reader.readAsDataURL(new Blob([data]))})}
 finally{s.rig.add(model.root);s.render()}
}
const $=id=>document.getElementById(id), capture=location.hash==='#capture';
const s=window.stage=new Yapper3DStage($('stage'),{capture,expressions:window.WRAPPED_IMAGES.expressions,decorate:q=>{for(const key of ['bg','aura'])$(key).src=window.WRAPPED_IMAGES[key][q[key]]||'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='}});
window.ready=s.init({},defaults);

if(capture)document.body.classList.add('capture');
const looks={mage:defaults,knight:{base:'midnight',bg:'ethereum',expressions:'lockedin',headwear:'crown',outfits:'knight',wearable:'sword',shoes:'bionic',aura:'fated',colorway:'original'},pilot:{bg:'base',base:'liquid',headwear:'headphones',expressions:'smitten',outfits:'astronaut',shoes:'cyber',wearable:'orbshield',aura:'openseapulse',colorway:'original'},royal:{bg:'zora',base:'butter',headwear:'sailcrown',expressions:'sparkly',outfits:'magical',shoes:'ballet',wearable:'angel',aura:'blossom',colorway:'original'}};
const titles=['Background','Base','Palette','Expression','Outfit','Headwear','Shoes','Wearable','Aura'];
const format=id=>id.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const select={};let active={...defaults};
function set(id,state){$(id).setAttribute('aria-pressed',String(state))}
function error(e){$('error').textContent='Could not show this model. Open the file in a browser with WebGL 2.';console.error(e)}
function selectLook(x,key){
 active={...x};for(const k of Object.keys(select))select[k].value=x[k];
 for(const l in looks)set(l,key===l);
 return s.applyEquipped(x).catch(error)
}
for(const [key,list] of Object.entries(window.LISTS)){
 const label=document.createElement('label');label.textContent=titles[Object.keys(select).length];
 const el=select[key]=document.createElement('select');el.id='look-'+key;
 for(const id of list)el.add(new Option(format(id),id));
 el.value=active[key];el.onchange=()=>selectLook({...active,[key]:el.value});label.append(el);$('controls').append(label)
}
const div=document.createElement('div');div.className='flex';div.innerHTML='<button id="shuffle">Shuffle look</button>';$('controls').append(div);
$('shuffle').onclick=()=>selectLook(Object.fromEntries(Object.entries(LISTS).map(([k,v])=>[k,v[Math.floor(Math.random()*v.length)]])));
for(const [id,look] of Object.entries(looks))$(id).onclick=()=>selectLook(look,id);
function rotate(value){s.rotate=value;set('turn',value)}
s.onDrag=()=>rotate(false);
$('turn').onclick=()=>rotate(!s.rotate);
for(const [id,a] of [['side',Math.PI/2],['front',0]])$(id).onclick=()=>{rotate(false);s.turn=a;s.pitch=.05;s.render()};
for(const id of ['idle','victory'])$(id).onclick=()=>{s.playClip(id==='idle'?0:1);set('idle',id==='idle');set('victory',id==='victory')};
window.ready.catch(error);
