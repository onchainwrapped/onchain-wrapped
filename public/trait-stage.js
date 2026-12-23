import {TRAIT_LISTS} from '/wallet.js?v=super1';
const filters=['none','brightness(0.76) hue-rotate(195deg) saturate(1.25)','hue-rotate(255deg) saturate(1.35) brightness(.95)','hue-rotate(95deg) saturate(1.2) brightness(.9)','brightness(1.35) saturate(.45) contrast(1.06)'];
export function paths(sel){
 return ['bg','aura','wearable','base','outfits','shoes','base','expressions','headwear'].flatMap((k,i)=>{
 const id=sel[k];if(!id||id==='none')return [];
 if(!TRAIT_LISTS[k].includes(id))throw Error('Unknown trait');
 return [[k,(k==='bg'&&TRAIT_LISTS.bg.indexOf(id)>=15?'/networks/':'/assets/'+k+'/')+id+'.png',i===6]]
 })
}
export class Yapper3DStage {
 constructor(host){this.container=host;this.seq=0;this.clip=0}
 attachToContainer(el){this.container=el;if(this.canvas)el.replaceChildren(this.canvas)}
 init(_,sel){return this.applyEquipped(sel)}
 playClip(i){this.clip=i;if(this.canvas)this.canvas.dataset.clip=i}
 dispose(){this.seq++;this.cleanup?.();this.canvas?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();this.canvas=null}
 async applyEquipped(input){
 const sel={...input},seq=++this.seq;
 const images=await Promise.all(paths(sel).map(async ([key,url,crop])=>{
 const im=new Image();im.src=url;await im.decode();
 const cv=document.createElement('canvas');cv.width=cv.height=Math.min(1024,im.naturalWidth);
 const ctx=cv.getContext('2d');
 if(key==='outfits')ctx.filter=filters[TRAIT_LISTS.colorway.indexOf(sel.colorway)]||'none';
 ctx.drawImage(im,0,0,cv.width,cv.height);return [key,cv,crop]
 }));
 if(seq!==this.seq)return;
 this.cleanup?.();
 const c=this.canvas||document.createElement('canvas');this.canvas=c;c.style.cssText='display:block;width:100%;height:100%;touch-action:none;border-radius:16px';c.dataset.clip=this.clip;c.dataset.equipped=JSON.stringify(sel);
 this.container.replaceChildren(c);
 const g=c.getContext('webgl2',{alpha:false,antialias:true});
 if(!g){this.cleanup=null;const ctx=c.getContext('2d');c.width=c.height=800;for(const [k,im,crop] of images){const x=k==='bg'?0:60;ctx.save();if(crop){ctx.beginPath();ctx.rect(0,0,800,483);ctx.clip()}ctx.drawImage(im,x,x?70:0,800-2*x,800-2*x);ctx.restore()}return}
 let raf=0;
 this.cleanup=()=>{cancelAnimationFrame(raf);for(const l of layers){g.deleteTexture(l.tex);g.deleteBuffer(l.buf)}g.deleteProgram(program)};
const program=g.createProgram();
function shader(kind,src){
 const sh=g.createShader(kind);g.shaderSource(sh,'#version 300 es\n'+src);g.compileShader(sh);
 if(!g.getShaderParameter(sh,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(sh));g.attachShader(program,sh);g.deleteShader(sh)
}
shader(g.VERTEX_SHADER,`in vec3 pos;in vec2 uv;out vec2 v;uniform vec2 rot,fit,motion;
void main(){v=uv;float a=rot.x,b=rot.y;
vec3 p=vec3(pos.x*cos(a)+pos.z*sin(a),pos.y,pos.z*cos(a)-pos.x*sin(a));
p.xy=mat2(cos(motion.y),sin(motion.y),-sin(motion.y),cos(motion.y))*p.xy+vec2(0.,motion.x);gl_Position=vec4(fit*vec2(p.x,p.y*cos(b)-p.z*sin(b)),-(p.z*cos(b)+p.y*sin(b))*.45,1.);}`);
shader(g.FRAGMENT_SHADER,`precision highp float;in vec2 v;out vec4 col;uniform sampler2D tex;uniform float shade;
void main(){col=texture(tex,v);if(col.a<.01)discard;col.rgb*=shade;}`);
g.linkProgram(program);if(!g.getProgramParameter(program,g.LINK_STATUS))throw Error(g.getProgramInfoLog(program));g.useProgram(program);
const layers=[];
for(const [key,im,crop] of images){
 const x=key==='bg'?0:60,y=x?70:0,w=x?680:800,h=w,n=im.width,m=im.height,cut=crop?.608:1;
 const tex=g.createTexture();g.bindTexture(g.TEXTURE_2D,tex);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,im);
 for(const k of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,k,g.CLAMP_TO_EDGE);
 g.generateMipmap(g.TEXTURE_2D);
 const head=cut<1,body=key==='base'&&!head;
 const top=body?.608:0;
 const z=x===0?-.36:head?.055:body?-.055:Math.max(-.18,(layers.length-3)*.031),d=.03;
 const data=[];
 function point(u,v,t,U=u,V=v){data.push((x+w*u)/400-1,1-(y+h*v)/400,t,U,V)}
 function face(t){for(const [u,v] of [[0,top],[1,top],[1,cut],[0,top],[1,cut],[0,cut]])point(u,v,t)}
 face(z);
 if(x!==0){
 const cv=document.createElement('canvas');cv.width=n;cv.height=m;const ctx=cv.getContext('2d');ctx.drawImage(im,0,0);
 const a=ctx.getImageData(0,0,n,m).data;
 const solid=(i,j)=>i>=0&&j>=m*top&&i<n&&j<m*cut&&a[4*(j*n+i)+3]>156;
 for(let j=0;j<m*cut;j++)for(let i=0;i<n;i++)if(solid(i,j)){
 function wall(l,r,s,t){for(const [u,v,k] of [[l,r,z],[s,t,z],[s,t,z-d],[l,r,z],[s,t,z-d],[l,r,z-d]])point(u/n,v/m,k,(i+.5)/n,(j+.5)/m)}
 if(!solid(i-1,j))wall(i,j,i,j+1);if(!solid(i+1,j))wall(i+1,j,i+1,j+1);
 if(!solid(i,j-1))wall(i,j,i+1,j);if(!solid(i,j+1))wall(i,j+1,i+1,j+1)
 }}
 const buf=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,buf);g.bufferData(g.ARRAY_BUFFER,new Float32Array(data),g.STATIC_DRAW);
 layers.push({key,tex,buf,count:data.length/5})
}
let angle=0,start=0,drag=false,last=0;
c.onpointerdown=e=>{drag=true;start=e.clientX;c.setPointerCapture(e.pointerId)};
c.onpointermove=e=>{if(drag){angle=Math.max(-.66,Math.min(.66,angle+(e.clientX-start)*3/c.clientWidth));start=e.clientX}};
c.onpointerup=c.onpointercancel=()=>{drag=false;last=performance.now()};
g.enable(g.BLEND);g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA);
const loc=k=>g.getUniformLocation(program,k);
function frame(time){if(!c.isConnected){raf=requestAnimationFrame(frame);return;}
 const scale=Math.min(2,devicePixelRatio),w=Math.round(c.clientWidth*scale),h=Math.round(c.clientHeight*scale);
 if(c.width!==w||c.height!==h){c.width=w;c.height=h;g.viewport(0,0,w,h)}
 if(!drag&&time-last>800)angle+=((matchMedia('(prefers-reduced-motion: reduce)').matches?0:.29*Math.sin(time*.001))-angle)*.06;
 g.clearColor(.035,.05,.1,1);g.clear(g.COLOR_BUFFER_BIT);
 g.uniform2f(loc('fit'),Math.min(1,h/w),Math.min(1,w/h));g.uniform2f(loc('rot'),angle,angle*.16);
 for(const l of layers){
 const bg=l.key==='bg',victory=c.dataset.clip==='1';
 const pulse=bg||matchMedia('(prefers-reduced-motion: reduce)').matches?0:Math.sin(time*.003);
 g.uniform2f(loc('rot'),bg?0:angle,bg?0:angle*.16);
 g.uniform2f(loc('motion'),pulse*.013+(victory&&!bg?.15*Math.abs(Math.sin(time*.005)):0),victory&&!bg?.12*pulse:0);
 g.bindTexture(g.TEXTURE_2D,l.tex);g.bindBuffer(g.ARRAY_BUFFER,l.buf);
 for(const [k,size,off] of [['pos',3,0],['uv',2,12]]){const i=g.getAttribLocation(program,k);g.enableVertexAttribArray(i);g.vertexAttribPointer(i,size,g.FLOAT,false,20,off)}
 g.uniform1f(loc('shade'),.64);g.drawArrays(g.TRIANGLES,6,l.count-6);g.uniform1f(loc('shade'),1);g.drawArrays(g.TRIANGLES,0,6)
 }
 c.dataset.layers=layers.length;raf=requestAnimationFrame(frame)
}
frame(0)
}}