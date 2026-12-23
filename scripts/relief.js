(async()=>{
const c=document.querySelector('canvas'),g=c.getContext('webgl2',{antialias:true,alpha:false});
if(!g){document.body.innerHTML='<img style="width:100%" src="'+image+'">';return}
const doc=new DOMParser().parseFromString(atob(image.split(',')[1]),'image/svg+xml');
const program=g.createProgram();
function shader(kind,src){
 const sh=g.createShader(kind);g.shaderSource(sh,'#version 300 es\n'+src);g.compileShader(sh);
 if(!g.getShaderParameter(sh,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(sh));g.attachShader(program,sh)
}
shader(g.VERTEX_SHADER,`in vec3 pos;in vec2 uv;out vec2 v;uniform vec2 rot,fit;
void main(){v=uv;float a=rot.x,b=rot.y;
vec3 p=vec3(pos.x*cos(a)+pos.z*sin(a),pos.y,pos.z*cos(a)-pos.x*sin(a));
gl_Position=vec4(fit*vec2(p.x,p.y*cos(b)-p.z*sin(b)),-(p.z*cos(b)+p.y*sin(b))*.45,1.);}`);
shader(g.FRAGMENT_SHADER,`precision highp float;in vec2 v;out vec4 col;uniform sampler2D tex;uniform float shade;
void main(){col=texture(tex,v);if(col.a<.01)discard;col.rgb*=shade;}`);
g.linkProgram(program);if(!g.getProgramParameter(program,g.LINK_STATUS))throw Error(g.getProgramInfoLog(program));g.useProgram(program);
const layers=[];
for(const el of doc.querySelectorAll('image')){
 const im=new Image();im.src=el.getAttribute('href');await im.decode();
 const x=+el.getAttribute('x'),y=+el.getAttribute('y'),w=+el.getAttribute('width'),h=+el.getAttribute('height');
 const n=im.width, m=im.height,cut=el.hasAttribute('clip-path')?.608:1;
 const tex=g.createTexture();g.bindTexture(g.TEXTURE_2D,tex);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,im);
 for(const k of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,k,g.CLAMP_TO_EDGE);
 g.generateMipmap(g.TEXTURE_2D);
 const head=cut<1,body=!head&&el.getAttribute("href")===doc.querySelector("image[clip-path]")?.getAttribute("href");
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
 layers.push({tex,buf,count:data.length/5})
}
let angle=0,start=0,drag=false,last=0;
c.onpointerdown=e=>{drag=true;start=e.clientX;c.setPointerCapture(e.pointerId)};
c.onpointermove=e=>{if(drag){angle=Math.max(-.66,Math.min(.66,angle+(e.clientX-start)*3/c.clientWidth));start=e.clientX}};
c.onpointerup=c.onpointercancel=()=>{drag=false;last=performance.now()};
g.enable(g.BLEND);g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA);
const loc=k=>g.getUniformLocation(program,k);
function frame(time){
 const scale=Math.min(2,devicePixelRatio),w=Math.round(c.clientWidth*scale),h=Math.round(c.clientHeight*scale);
 if(c.width!==w||c.height!==h){c.width=w;c.height=h;g.viewport(0,0,w,h)}
 if(!drag&&time-last>800)angle+=((matchMedia('(prefers-reduced-motion: reduce)').matches?0:.29*Math.sin(time*.001))-angle)*.06;
 g.clearColor(.035,.05,.1,1);g.clear(g.COLOR_BUFFER_BIT);
 g.uniform2f(loc('fit'),Math.min(1,h/w),Math.min(1,w/h));g.uniform2f(loc('rot'),angle,angle*.16);
 for(const l of layers){
 g.bindTexture(g.TEXTURE_2D,l.tex);g.bindBuffer(g.ARRAY_BUFFER,l.buf);
 for(const [k,size,off] of [['pos',3,0],['uv',2,12]]){const i=g.getAttribLocation(program,k);g.enableVertexAttribArray(i);g.vertexAttribPointer(i,size,g.FLOAT,false,20,off)}
 g.uniform1f(loc('shade'),.64);g.drawArrays(g.TRIANGLES,6,l.count-6);g.uniform1f(loc('shade'),1);g.drawArrays(g.TRIANGLES,0,6)
 }
 c.dataset.layers=layers.length;requestAnimationFrame(frame)
}
frame(0)
})()
