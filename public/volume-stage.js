import {TRAIT_LISTS} from '/wallet.js?v=unlock3';
const filters=['none','brightness(0.76) hue-rotate(195deg) saturate(1.25)','hue-rotate(255deg) saturate(1.35) brightness(.95)','hue-rotate(95deg) saturate(1.2) brightness(.9)','brightness(1.35) saturate(.45) contrast(1.06)'];
export function paths(sel){
 return ['bg','aura','wearable','base','outfits','shoes','base','expressions','headwear'].flatMap((k,i)=>{
 const id=sel[k];if(!id||id==='none')return [];
 if(!TRAIT_LISTS[k].includes(id))throw Error('Unknown trait');
 return [[k,(k==='bg'&&TRAIT_LISTS.bg.indexOf(id)>=15?'/networks/':'/assets/'+k+'/')+id+'.png'+(k==='bg'&&TRAIT_LISTS.bg.indexOf(id)>=15?'?v=orbit3':''),i===6]]
 })
}
function volume(key,im,head,id){
 const n=192,cv=document.createElement('canvas');cv.width=cv.height=n;
 const ctx=cv.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0,n,n);
 const pixels=ctx.getImageData(0,0,n,n).data;
 const dist=new Float32Array(n*n),body=key==='base'&&!head;
 for(let i=0;i<n*n;i++){
 const y=Math.floor(i/n)/n;
 dist[i]=pixels[i*4+3]>100&&(!body||y>.59)&&(!head||y<.61)?100:0
 }
 for(const step of [1,-1])for(let i=step>0?0:n*n-1;i>=0&&i<n*n;i+=step){
 if(dist[i])dist[i]=Math.min(dist[i],1+(dist[i-step]||0),1+(dist[i-step*n]||0),1.414+(dist[i-step*n-step]||0),1.414+(dist[i-step*n+step]||0))
 }
 const data=[],front=[],back=[];
 for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){
 const u=j/n,v=i/n,x=(u-.5)*1.7,y=.975-1.7*v;
 const r=Math.max(0,((dist[i*n+j]||0)+(dist[i*n+j-1]||0)+(dist[i*n+j-n]||0)+(dist[i*n+j-n-1]||0))/(4*n)-.8/n);
 const cheek=Math.sqrt(Math.max(.003,.453**2-x*x-((y-.32)*1.06)**2))*.89;
 let a,b;
 if(head){a=Math.max(cheek,.06+Math.min(.105,r*2));b=-a}
 else if(body||key==='outfits'){a=.046+Math.min(.167,Math.sqrt(r)*.53)+(body?0:.044);b=-a}
 else if(key==='shoes'){a=.18+Math.min(.119,r*3);b=-.184}
 else if(key==='expressions'){a=cheek+.013;b=cheek-.009}
 else if(key==='headwear'){
 const glasses=['ledger','sunglasses','lasereyes','elven','headband','headphones','piercings'].includes(id);
 a=glasses?cheek+.052:Math.max(cheek+.023,.094+Math.sqrt(r)*.55);b=glasses?cheek-.03:-a*.57
 }else if(key==='wearable'){a=-.2+Math.min(.08,r*2);b=-.254-Math.min(.085,r*2)}
 else{a=-.81+.06*Math.sin(x*6);b=a-.026}
 const taper=Math.min(1,Math.sqrt(r*14)),mid=(a+b)/2;
 if(!['expressions','aura'].includes(key)){a=mid+(a-mid)*(.035+.965*taper);b=mid+(b-mid)*(.035+.965*taper)}
 if(head){

 a=Math.max(cheek,.123)*Math.min(1,Math.sqrt(r*32))+.005;
 b=-a;
 }
 if(key==='shoes'){a=.07+Math.sqrt(r)*.9;b=-a*.8}
 if(body||key==='outfits'){a=(body?.16:.205)*Math.min(1,Math.sqrt(r*21))+.008;b=-a}
 if(!r && key!=='expressions'){a=b=head||body||key==="outfits"?0:mid}
 if(body||key==='outfits'){
 const radius=(body?.159:.21)*(y<-.43?.72:1);
 const axis=Math.abs(x);
 const width=.215+Math.max(0.,y+.44)*.18;
 const curve=radius*Math.sqrt(Math.max(0,1-(axis/width)**2));
 const limb=axis>.19?Math.sqrt(Math.max(0,.082**2-(y+.16+axis*.36)**2))*(body?.82:1.1):0;
 a=Math.max(curve,limb,.035)*Math.min(1,Math.sqrt(r*52));b=-a;
 }
 const U=.5+(u-.5)*.978,V=(head?.38:body?.75:v)+(v-(head?.38:body?.75:v))*.965;
 front.push([x,y,a,head||body?U:u,V]);back.push([x,y,b,u,head?v+2:v])
 }
 function quad(a,b,c,d){data.push(...a,...b,...c,...a,...c,...d)}
 function wall(a,b){const set=p=>[...p.slice(0,3),-u,v];quad(set(front[a]),set(front[b]),set(back[b]),set(back[a]))}
 let u,v;
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){
 const k=i*n+j;if(!dist[k])continue;
 u=(j+.5)/n;v=(i+.5)/n;const a=k+i,b=a+1,c=b+n+1,d=c-1;
 quad(front[a],front[b],front[c],front[d]);quad(back[d],back[c],back[b],back[a]);
 if(!dist[k-1])wall(a,d);if(!dist[k+1])wall(c,b);if(!dist[k-n])wall(b,a);if(!dist[k+n])wall(d,c)
 }
 return data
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
shader(g.VERTEX_SHADER,`in vec3 pos;in vec2 uv;out vec2 v;out vec3 world;out vec3 local;uniform vec2 rot,fit,motion;
void main(){v=uv;float a=rot.x,b=rot.y;
vec3 p=vec3(pos.x*cos(a)+pos.z*sin(a),pos.y,pos.z*cos(a)-pos.x*sin(a));
p.xy=mat2(cos(motion.y),sin(motion.y),-sin(motion.y),cos(motion.y))*p.xy+vec2(0.,motion.x);local=pos;world=p;gl_Position=vec4(fit*vec2(p.x,p.y*cos(b)-p.z*sin(b)),-(p.z*cos(b)+p.y*sin(b))*.45,1.);}`);
shader(g.FRAGMENT_SHADER,`precision highp float;in vec2 v;in vec3 world;out vec4 col;uniform sampler2D tex;uniform float shade;uniform float kind;in vec3 local;
void main(){col=texture(tex,vec2(abs(v.x),fract(v.y)));if(v.x<0.||col.a<.45)col=textureLod(tex,mix(vec2(abs(v.x),fract(v.y)),vec2(.5,.49),.021),2.);if(v.y>1.)col=texture(tex,vec2(.5,.216));if(shade>0.){if(col.a<.06)col.rgb=textureLod(tex,vec2(abs(v.x),fract(v.y)),3.).rgb;col.a=1.;}vec3 normal=normalize(cross(dFdx(world),dFdy(world)));if(v.x<0.)normal=vec3(0.,0.,1.);if(kind>0.){
 float t=abs(local.z);
 vec3 tint=textureLod(tex,kind==1.?vec2(.50,.217):kind==2.?vec2(.54,.686):kind==3.?vec2(.477,.902):vec2(.5,.145),3.).rgb;
 if(kind==1.){float rim=smoothstep(.045,.196,local.z);if(local.y>.5)rim=max(rim,smoothstep(.025,.11,local.z));col.rgb=mix(tint,col.rgb,rim);
 normal=normalize(mix(normalize(vec3(world.x,world.y-.32,max(world.z,.04))),normal,rim));}
 else if(kind<4.){float rim=smoothstep(.06,.165,t);if(abs(local.x)>.19&&local.y>-.38)rim=smoothstep(.006,.056,t);col.rgb=mix(tint,col.rgb,rim);normal=normalize(mix(vec3(0.,.1,1.),normal,rim));}
 }
 col.rgb*=shade==0.?1.:.77+.29*max(0.,dot(normal,normalize(vec3(-.55,.7,.88))))+.16*pow(1.-abs(normal.z),2.);}`);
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
 const data=x===0?[]:volume(key,im,crop,sel[key]);
 function point(u,v,t,U=u,V=v){data.push((x+w*u)/400-1,1-(y+h*v)/400,t,U,V)}
 function face(t){for(const [u,v] of [[0,top],[1,top],[1,cut],[0,top],[1,cut],[0,cut]])point(u,v,t)}
 if(!x)face(-.97);
 const buf=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,buf);g.bufferData(g.ARRAY_BUFFER,new Float32Array(data),g.STATIC_DRAW);
 layers.push({kind:head?1:key==="outfits"||body?2:key==="shoes"?3:0,key,tex,buf,count:data.length/5})
}
let angle=this.angle||0,start=0,drag=false,last=this.angle?1:0;
c.onpointerdown=e=>{drag=true;start=e.clientX;c.setPointerCapture(e.pointerId)};
c.onpointermove=e=>{if(drag){this.angle=angle=(angle+(e.clientX-start)*6/c.clientWidth)%(2*Math.PI);start=e.clientX}};
c.onpointerup=c.onpointercancel=()=>{drag=false;last=performance.now()};
g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);g.enable(g.BLEND);g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA);
const loc=k=>g.getUniformLocation(program,k);
function frame(time){if(!c.isConnected){raf=requestAnimationFrame(frame);return;}
 const scale=Math.min(2,devicePixelRatio),w=Math.round(c.clientWidth*scale),h=Math.round(c.clientHeight*scale);
 if(c.width!==w||c.height!==h){c.width=w;c.height=h;g.viewport(0,0,w,h)}
 if(!drag&&!last)angle+=((matchMedia('(prefers-reduced-motion: reduce)').matches?0:.29*Math.sin(time*.001))-angle)*.06;
 g.clearColor(.035,.05,.1,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
 g.uniform2f(loc('fit'),Math.min(1,h/w),Math.min(1,w/h));g.uniform2f(loc('rot'),angle,0);
 for(const l of layers){
 const bg=l.key==='bg'||l.key==='aura',victory=c.dataset.clip==='1';
 const pulse=bg||matchMedia('(prefers-reduced-motion: reduce)').matches?0:Math.sin(time*.003);
 g.uniform2f(loc('rot'),bg?0:angle,0);
 g.uniform2f(loc('motion'),pulse*.013+(victory&&!bg?.15*Math.abs(Math.sin(time*.005)):0),victory&&!bg?.12*pulse:0);
 g.bindTexture(g.TEXTURE_2D,l.tex);g.bindBuffer(g.ARRAY_BUFFER,l.buf);
 for(const [k,size,off] of [['pos',3,0],['uv',2,12]]){const i=g.getAttribLocation(program,k);g.enableVertexAttribArray(i);g.vertexAttribPointer(i,size,g.FLOAT,false,20,off)}
 g.uniform1f(loc('kind'),l.kind);g.uniform1f(loc('shade'),l.key==="bg"?0:1);g.drawArrays(g.TRIANGLES,0,l.count)
 }
 c.dataset.layers=layers.length;raf=requestAnimationFrame(frame)
}
frame(0)
}}
