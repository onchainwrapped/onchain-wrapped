// Geometry is authored in original-art pixels. +Y is up, +Z faces the viewer.
import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
export const PI=Math.PI, TAU=PI*2, S=[-1,1], V=(...a)=>new T.Vector3(...a);
export const pos=(obj,p)=>{obj.position.set(...p);return obj};
export function group(parent,name,p=[0,0,0]){
 const obj=new T.Group();obj.name=name;parent?.add(obj);return pos(obj,p);
}
export function paint(hex,name='',roughness=.42,metalness=.05,extra={}){
 const m=new T.MeshStandardMaterial({color:hex,roughness,metalness,...extra});m.name=name||'Vinyl_'+m.color.getHexString();return m;
}
export function luminous(c,intensity=.7,name=''){
 return paint(c,name,.28,.17,{emissive:c,emissiveIntensity:intensity});
}
export function mesh(parent,geo,m,p=[0,0,0],rot=null){
 const o=new T.Mesh(geo,m);parent.add(o);pos(o,p);if(rot)o.rotation.set(...rot);return o;
}
export function oval(parent,m,p,scale,rot=null,n=32){
 return mesh(parent,new T.SphereGeometry(1,n,Math.max(10,Math.floor(n*.65))).scale(...scale),m,p,rot);
}
export function box(parent,m,p,sz,round=4,rot=null){
 return mesh(parent,new RoundedBoxGeometry(...sz,2,round),m,p,rot)
}
export function arc(parent,m,p,r,t,scale=[1,1,1],rot=null,a=TAU,n=48){
 return mesh(parent,new T.TorusGeometry(r,t,9,n,a).scale(...scale),m,p,rot)
}
export function rod(parent,m,p,q,r,r2=r,segments=18){
 const a=V(...p),b=V(...q),d=b.clone().sub(a),mid=b.add(a).multiplyScalar(.5);
 const ob=mesh(parent,new T.CylinderGeometry(r2,r,d.length(),segments),m,mid.toArray());
 ob.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());return ob;
}
export function line(parent,m,points,r,closed=false,n=0,caps=false){
 const curve=new T.CatmullRomCurve3(points.map(p=>V(...p)),closed);
 const length=n||Math.max(12,points.length*5);
 if(caps)for(const p of [points[0],points.at(-1)])oval(parent,m,p,[r,r,r],null,12);
 return mesh(parent,new T.TubeGeometry(curve,length,r,8,closed),m)
}
export function panel(parent,m,points,depth=10,r=2,p=[0,0,0],rot=null){
 const sh=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
 const g=new T.ExtrudeGeometry(sh,{depth,bevelThickness:r,bevelSize:r,bevelSegments:3,curveSegments:8});
 g.translate(0,0,-depth/2);return mesh(parent,g,m,p,rot)
}
export function star(parent,m,p,r,depth,n=4,inner=.43,rot=null){
 return panel(parent,m,Array.from({length:2*n},(_,i)=>{let a=i/n*PI,s=r*(i%2?inner:1);return [s*Math.sin(a),s*Math.cos(a)]}),depth,Math.min(1.4,r*.07),p,rot);
}
export function jewel(parent,m,p,sc,rot=null){
 return mesh(parent,new T.OctahedronGeometry(1).scale(...sc),m,p,rot);
}
// Closed circumferential rings. One row per parallel, welded normals across the seam.
export function surface(parent,m,cols,rows,f,reverse=false,uvMap=null){
 const a=[],uv=[],index=[];
 for(let j=0;j<=rows;j++)for(let i=0;i<cols;i++){
   const u=i/cols,v=j/rows,p=f(u*TAU,v,j,i);a.push(...p);
   if(uvMap)uv.push(...uvMap(...p));else uv.push(u,v);
   if(j===rows)continue;
   const k=j*cols+i,l=j*cols+(i+1)%cols;
   if(reverse)index.push(k,l+cols,l,k,k+cols,l+cols);
   else index.push(k,l,l+cols,k,l+cols,k+cols);
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(a,3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setIndex(index);geo.computeVertexNormals();return mesh(parent,geo,m)
}
// A vertical cut pattern wrapped around the full garment. Profile runs bottom up.
export function lathe(parent,m,profile,options={}){
 const {cols=48,flutes=0,ripple=0,shift=null}=options;
 return surface(parent,m,cols,profile.length-1,(t,v,j)=>{
   const [y,rx,rz=rx,z=0,x=0,pleat=1]=profile[j];
   const a=1+Math.cos(flutes*t)*ripple*pleat;
   const p=[x+Math.sin(t)*rx*a,y,z+Math.cos(t)*rz*a];
   return shift?shift(p,t,v,j):p
 });
}
export function taper(parent,m,p,q,rx,rz,ax=rx,az=rz,lip=0){
 const v=V(...q).sub(V(...p)),h=v.length(),b=Math.min(lip,h*.5,rx*.6,ax*.6);
 const ob=lathe(parent,m,[[0,.01,.01],[0,rx-b,rz-b],[b,rx,rz],[h-b,ax,az],[h,ax-b,az-b],[h,.01,.01]],{cols:28});
 pos(ob,p);ob.quaternion.setFromUnitVectors(V(0,1,0),v.normalize());return ob
}
export function ring(parent,m,y,rx,rz,h,th=2,z=0){
 return lathe(parent,m,[[y-h/2,rx-th,rz-th,z],[y-h/2,rx,rz,z],[y-h/2+Math.min(h/4,1),rx+1,rz+1,z],[y+h/2-1,rx+1,rz+1,z],[y+h/2,rx,rz,z],[y+h/2,rx-th,rz-th,z],[y-h/2,rx-th,rz-th,z]]);
}
// Preserve articulation while reducing draw calls. Every merged primitive shares one material.
export function weldParts(root){
 const all=[];root.traverse(g=>{if(g.isGroup)all.push(g)});
 for(const group of all){
   const buckets=new Map();
   for(const item of group.children){
     if(!item.isMesh||item.userData.dynamic)continue;
     const m=item.material;if(!buckets.has(m))buckets.set(m,[]);
     buckets.get(m).push(item);
   }
   for(const [m,parts] of buckets){
     if(parts.length===1){parts[0].name=group.name+'_'+m.name;continue}
     const list=parts.map(o=>{o.updateMatrix();let g=o.geometry;g.applyMatrix4(o.matrix);if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));g.clearGroups();return g});
     const geo=mergeGeometries(list,false);if(!geo)throw Error('Merge failed '+group.name);
     group.remove(...parts);list.forEach(g=>g.dispose());const ob=mesh(group,geo,m);ob.name=group.name+'_'+m.name;
   }
 }
 return root;
}
export function release(root){
 const geos=new Set(),mats=new Set(),maps=new Set();
 root?.traverse(o=>{if(o.geometry)geos.add(o.geometry);if(o.material){mats.add(o.material);if(o.material.map)maps.add(o.material.map)}});
 for(const o of [...geos,...mats,...maps])o.dispose();
}
