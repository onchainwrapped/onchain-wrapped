import * as T from 'three';
import {S,PI,TAU,paint,luminous,mesh,oval,box,arc,rod,line,lathe,surface,taper,group,ring,jewel,star,panel} from './shape.mjs';
const palette={
 icy:['aee9fc','5565ac'],crimson:['ac2027','bb321a'],chrome:['d6d9df','454d61'],galactic:['302669','885ccc'],
 forest:['87ac2f','b4bb40'],midnight:['302d69','503487'],glacier:['bfcfe2','b9a3be'],orange:['ff9c25','31afb8'],
 purple:['df91ef','a4c647'],red:['ff5141','dd641c'],cobalt:['858af8','855bbb'],xray:['c5fa64','4a94b0'],
 liquid:['a7e9ff','7cc4d6'],butter:['ffdf9f','c88565'],iridescent:['eaeaff','ac74db']};
export function plastics(id){
 const [color,face]=palette[id];let m=paint('#'+color,'Shell_'+id,.27,id==='chrome'?.83:.1);
 if(id==='iridescent'||id==='liquid'){
  m=new T.MeshPhysicalMaterial({color:'#'+color,roughness:.27,metalness:.15,iridescence:.72,iridescenceIOR:1.38,iridescenceThicknessRange:[110,420],clearcoat:.34,clearcoatRoughness:.22});
  m.name='Shell_'+id;
 }
 const shade=m.color.clone().multiplyScalar(.43);
 return {shell:m,base:id,face:'#'+face,piping:paint(shade,'HoodTrim',.31,.35),
   inner:paint(id==='iridescent'?'#f2bde0':m.color.clone().lerp(new T.Color('#f695c9'),.28),'InnerEar',.51,.01),
   liner:paint('#262044','Gasket',.43,.14),shine:paint('#eaf6ff','Spark',.18,.14)};
}
const sp=(v,p)=>Math.sign(v)*Math.pow(Math.abs(v),p);
export function faceDepth(x,y){
 const r=Math.min(1,(x/210)**2+((y+35)/168)**2);
 return 220-61*r-12*r*r;
}
function dome(t,r,z,rx=210,ry=168,ypos=-35){
 const ca=sp(Math.cos(t),.925);
 return [rx*r*sp(Math.sin(t),.925)*(1-.04*r*ca),ypos+ry*r*ca,z];
}
export function makeFaceTexture(im,hex){
 const cv=document.createElement('canvas');cv.width=cv.height=512;
 const ctx=cv.getContext('2d');ctx.fillStyle=hex;ctx.fillRect(0,0,512,512);
 ctx.drawImage(im,256,174,512,512,0,0,512,512);
 const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;t.name='Expression';return t;
}
function ear(h,m,side){
 const p=group(h,'Ear'+(side>0?'R':'L'),[side*170,187,-5]);p.rotation.z=-side*.15;
 // Rounded triangular bowls flow continuously from the back to the outer lip.
 const path=new T.CatmullRomCurve3([[0,84],[28,88],[51,68],[77,3],[81,-54],[54,-80],[5,-83],[-74,-62],[-88,-30],[-74,4],[-35,54]].map(([x,y])=>new T.Vector3(side*x,y,0)),true);
 const cache=Array.from({length:48},(_,i)=>path.getPoint(i/48));
 const bowl=(mat,profile)=>surface(p,mat,48,profile.length-1,(t,v,j,i)=>{
   let a=cache[i],[scale,z]=profile[j];return [a.x*scale,a.y*scale,z-a.y*.14*scale]
 },side>0);
 bowl(m.shell,[[.001,-76],[.4,-72],[.76,-56],[.94,-37],[1,-9],[1,14],[.97,32],[.9,48],[.8,58],[.72,58],[.69,54]]);
 bowl(m.piping,[[.69,54],[.66,50],[.65,43],[.63,39]]);
 bowl(m.inner,[[.63,39],[.55,34],[.32,28],[.001,26]]);
}
export function hood(h,m,im){
 const profile=[[-231,.0001,0],[-230,.10,0],[-225,.23,0],[-209,.42,0],[-182,.61,0],[-150,.758,0],[-114,.877,0],[-70,.956,0],[-28,.992,0],[6,1,0],[36,.997,-2],[65,.98,-6],[91,.947,-10],[115,.91,-17],[137,.86,-25],[150,.823,-31],[154,.805,-33],[154,.795,-34]];
 surface(h,m.shell,96,profile.length-1,(t,v,j)=>{
  const [z,r,y]=profile[j];return dome(t,r,z,270,242+Math.min(0,y)*.82,y)
 },true);
 // Trim and recess match the silhouette of the original visor.
 function gasket(mat,profile){surface(h,mat,96,profile.length-1,(t,v,j)=>{
   const [z,rx,ry,cy]=profile[j];return dome(t,1,z,rx,ry,cy??-35)
 },true)}
 gasket(m.shell,[[154,214.65,170.21,-34],[154,215,172,-35],[153,215,172]]);
 gasket(m.piping,[[153,215,172],[153,213,170],[152,212,169]]);
 gasket(m.liner,[[152,212,169],[150,209.6,167.8],[145,208.9,167.2],[143,207,166]]);
 const vis=paint('#ffffff','Face',.51,.02,{map:makeFaceTexture(im,m.face)});
 surface(h,vis,96,30,(t,v)=>{const [x,y]=dome(t,Math.max(.00005,v),0);return [x,y,faceDepth(x,y)]},false,(x,y)=>[.5+x/512,.5+(y+35)/512]);
 for(const side of S)ear(h,m,side);
 // A shallow seam and a fastening detail on the back of the hood.
 const outline=Array.from({length:64},(_,i)=>dome(i*TAU/64,.998,-8,270,242,0));
 line(h,m.piping,outline,1.7,true,112);
 if(m.base==='galactic')for(let i=1;i<100;i++){
  const u=(i*.61803398875%1)*TAU,q=(i%29)/29,depth=-217+343*q;
  const j=profile.findIndex(a=>a[0]>=depth);if(j<1)continue;
  const a=profile[j-1],b=profile[j],t=(depth-a[0])/(b[0]-a[0]),r=a[1]+t*(b[1]-a[1]),y=a[2]+t*(b[2]-a[2]);
  oval(h,m.shine,dome(u,r,depth,270,242+y*.82,y),[1.8,1.8,1.8],null,8);
 }
}
export function buildBody(bones,m,s,im){
 hood(bones.Head,m,im);
 const g=bones.Coat;
 if(s.outfits==='none'){
  lathe(g,m.shell,[[101,.1],[105,55,62],[114,91,78],[128,111,94],[151,126,109],[182,129,116],[219,123,111],[262,111,94],[323,93,86],[353,75,65],[360,.1]]);
  ring(g,m.piping,319,100,88,8);
 }
 oval(g,m.shell,[0,317,0],[78,58,73]);
 for(const sign of S){
  const arm=bones[sign>0?'Arm_R':'Arm_L'],leg=bones[sign>0?'Foot_R':'Foot_L'];
  // Sleeves and hands share the shoulder pivot.
  const length=s.outfits==='none'?1:.96;
  taper(arm,m.shell,[0,0,0],[sign*113*length,-72*length,7],36,36,29,29,14);
  oval(arm,m.shell,[0,0,0],[36,36,36]);oval(arm,m.shell,[sign*126*length,-81*length,9],[40,29,33],[0,0,-sign*.55]);
  oval(arm,m.shell,[sign*114*length,-98*length,27],[15,21,15],[0,0,sign*.78],20);
  if(s.outfits==='none')oval(leg,m.shell,[0,107,0],[55,99,64]);
  if(s.shoes==='none')oval(leg,m.shell,[0,28,14],[51,28,68]);
 }
}
