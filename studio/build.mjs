import {build} from 'esbuild';
import fs from 'node:fs';import path from 'node:path';
import {TRAIT_LISTS as lists} from '../public/wallet.js';
const dir='artifacts/sculpt';fs.mkdirSync(dir,{recursive:true});
const data={};
for(const key of ['expressions','aura','bg']){
 data[key]={};
 for(const id of lists[key]){
  if(id==='none')continue;
  const f=(key==='bg'&&lists.bg.indexOf(id)>=15?'public/networks/':'public/assets/'+key+'/')+id+'.png';
  data[key][id]='data:image/png;base64,'+fs.readFileSync(f).toString('base64');
 }
}
const r=await build({entryPoints:['studio/app.mjs'],bundle:true,minify:true,target:'es2020',write:false,legalComments:'inline',format:'iife'});
const out=fs.readFileSync('studio/preview.html','utf8').replace('<!--bundle-->',()=>'<script>window.WRAPPED_IMAGES='+JSON.stringify(data)+'; window.LISTS='+JSON.stringify(lists)+';<\/script>\n<script>'+r.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'<\/script>');
fs.writeFileSync(dir+'/Onchain-Wrapped-3D.html',out);console.log(out.length)
