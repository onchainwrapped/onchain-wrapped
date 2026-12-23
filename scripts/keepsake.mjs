import * as T from 'three';
import {RoundedBoxGeometry as Box} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
const scene=new T.Scene(),cam=new T.PerspectiveCamera(36,innerWidth/innerHeight,.05,90),r=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
r.setSize(innerWidth,innerHeight);document.body.append(r.domElement);r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;
scene.background=new T.Color(0x291d48);scene.fog=new T.FogExp2(0x392454,.055);
const V=(x,y,z)=>new T.Vector3(x,y,z);
function group(parent,x=0,y=0,z=0){let g=new T.Group;parent.add(g);g.position.set(x,y,z);return g}
function mesh(p,geo,c,x,y,z){let o=new T.Mesh(geo,typeof c==='object'?c:new T.MeshStandardMaterial({color:c,roughness:.44}));p.add(o);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;return o}
const box=(p,x,y,z,w,h,d,c,b=.04)=>mesh(p,new Box(w,h,d,2,b),c,x,y,z);
function ball(p,x,y,z,w,h,d,c){let o=mesh(p,new T.SphereGeometry(1,32,22),c,x,y,z);o.scale.set(w,h,d);return o}
const gold=new T.MeshStandardMaterial({color:0xffbc48,metalness:.46,roughness:.26}), glow=new T.MeshBasicMaterial({color:0xffeb9b}),dark=0x241335,plum=0x482472,cream=0xfff3df,lav=0xbb83ff,pink=0xff6e99,red=0xc52959;
function star(p,x,y,z,s,c=gold){let a=new T.Shape;for(let i=0;i<10;i++){let k=i*Math.PI/5,l=i%2?.48:1;a[i?'lineTo':'moveTo'](Math.sin(k)*l,Math.cos(k)*l)}a.closePath();let o=mesh(p,new T.ExtrudeGeometry(a,{depth:.11,bevelSize:.055,bevelThickness:.05,bevelSegments:2}),c,x,y,z);o.scale.setScalar(s);return o}
scene.add(new T.HemisphereLight(0xffe5ff,0xb27492,1.44));let key=new T.DirectionalLight(0xffe6bc,2.45);key.position.set(-4,7,5);key.castShadow=true;key.shadow.mapSize.set(1024,1024);scene.add(key);
let rim=new T.DirectionalLight(0x91ccff,3);rim.position.set(3,3,-4);scene.add(rim);
let lamp=new T.PointLight(0xff9f36,3,6);lamp.position.set(0,1.2,1.3);scene.add(lamp);
box(scene,0,-.16,0,36,.3,30,0x33234b);
for(let j=0;j<8;j++){let o=mesh(scene,new T.TorusGeometry(2.1+j*.61,j%3?.008:.025,6,110),gold,0,.005,0);o.rotation.x=Math.PI/2}
for(let i=0;i<33;i++){let a=i*2.4,h=.6+Math.sin(i*17)*.38,x=Math.cos(a)*(3.1+i%5),z=Math.sin(a)*3-3;if(Math.abs(x)<2.2&&z>-2)continue;let p=group(scene,x,0,z);p.rotation.y=i;box(p,0,h/2,0,.78,h,.8,[red,plum,0x177883][i%3]);box(p,0,h,0,.84,.15,.86,gold);box(p,0,h/2,0,.1,h+.18,.87,cream);star(p,0,h+.3,0,.18)}
for(let i=0;i<100;i++){let x=Math.sin(i*13)*11,y=4+.95*Math.sin(x*1.1+i%3)+i%3;ball(scene,x,y,-6-i%4,.055,.055,.055,glow)}
const base=group(scene);
box(base,0,.18,0,3.03,.22,2.19,gold,.1);
for(let s of [-1,1]){box(base,s*1.37,.64,0,.2,.93,2,plum);box(base,0,.64,s*.93,2.86,.93,.17,plum);box(base,s*1.24,.65,1.027,.13,.89,.05,gold);for(let j=0;j<3;j++)star(base,s*(.51+j*.27),.65,1.035,.05+j*.018)}
for(let y of [.31,1.05])box(base,0,y,0,2.99,.08,2.12,gold);box(base,0,1.09,0,2.7,.05,1.8,0x70123b);
ball(base,0,.66,1.04,.34,.34,.09,gold);ball(base,0,.66,1.1,.28,.28,.08,red);star(base,0,.67,1.19,.205,glow);
const lid=group(base,0,1.11,-1.04);
box(lid,0,.18,1.04,3.06,.36,2.19,plum,.105);
for(let y of [.04,.296])box(lid,0,y,1.04,3.08,.055,2.2,gold);
box(lid,0,.375,1.04,2.79,.035,1.91,gold);box(lid,0,.4,1.04,2.73,.028,1.85,0x38215f);
const emblem=group(lid,0,.43,1.04);emblem.rotation.x=-Math.PI/2;
star(emblem,0,0,0,.67);
for(let s of [-1,1])for(let j=0;j<5;j++)star(emblem,s*(.78+j%2*.25),j*.3-.59,0,.062);
box(lid,0,-.022,1.04,2.8,.04,1.94,gold);box(lid,0,-.055,1.04,2.74,.04,1.88,0x20183e);
const inner=group(lid,0,-.09,1.04);inner.rotation.x=Math.PI/2;

for(let s of [-1,1])for(let j=0;j<4;j++)star(inner,s*(1+j%2*.15),j*.35-.73,.01,.08);
const jewel=group(base);
star(jewel,0,0,0,.54,gold);
star(jewel,0,0,.101,.395,glow);
const sparks=Array.from({length:50},(_,i)=>star(scene,0,0,0,.025+i%4*.012,i%2?gold:glow));
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
window.drawFrame=t=>{
 const a=smooth((t-1.35)/1.28),b=smooth((t-2.22)/.85),k=smooth(t/5.9);
 lid.rotation.x=-1.665*a;
 const focus=smooth((t-2.18)/1.85);
 jewel.visible=b>0;jewel.position.set(0,.39+1.61*b+.065*Math.sin(3*t),0);
 jewel.rotation.y=(1-b)*Math.PI*2+.24*Math.sin(2*t);jewel.rotation.z=.09*Math.sin(t*2.5);
 lamp.intensity=.18+3.9*Math.sin(Math.PI*a)+.29*b;
 sparks.forEach((o,i)=>{let f=(t-1.98-i%9*.08)/3.6;o.visible=f>0&&f<1;o.position.set(Math.sin(i*23)*(.4+2.4*f),1+f*(5+i%7*.7)-7*f*f,Math.cos(i*23)*(.25+1.5*f));if(Math.abs(o.position.x)<1.14)o.position.z=-.55;o.rotation.z=i+f*6});
 const portrait=cam.aspect<1;
 cam.position.set(1.53*Math.sin(Math.PI*k)*(1-focus)+.07*(1-k),6.6-4.16*smooth(t/3.45),1.6+4.55*smooth(t/2.65)-1.2*focus-.26*k);
 cam.fov=(portrait?59:33)-(portrait?4:-4)*focus;cam.updateProjectionMatrix();
 cam.lookAt(0,1.32+.59*smooth((t-2.12)/1.28),.38*focus);r.render(scene,cam)
};window.drawFrame(0);
