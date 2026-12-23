// Ship a local, lazy ES module. No editor tools, offline gallery or GLB exporter in production.
import {build} from 'esbuild';
import {readFileSync,writeFileSync} from 'node:fs';
const license=readFileSync('node_modules/three/LICENSE','utf8');
const {outputFiles:[file],metafile}=await build({
  entryPoints:['studio/stage.mjs'],bundle:true,write:false,format:'esm',target:'es2020',
  minify:true,metafile:true,legalComments:'inline',charset:'utf8',
  banner:{js:'/*! Three.js\n'+license.trim()+'\n*/'}
});
if(Object.keys(metafile.inputs).some(f=>f.includes('GLTFExporter')||f.includes('studio/app.')))throw Error('Offline tooling in website');
if(Object.values(metafile.outputs).some(x=>x.imports.length))throw Error('Unexpected runtime dependency');
if(file.contents.length>900000)throw Error('3D module over budget');
writeFileSync('public/volume-stage.js',file.text.replace(/[ \t]+$/gm,''));
console.log('Local 3D module',file.contents.length,'bytes');
