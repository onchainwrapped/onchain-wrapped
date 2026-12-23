import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {build,pose,defaults} from './model.mjs';
import {release,group,mesh} from './shape.mjs';
export class Yapper3DStage{
 constructor(host,options={}){
  this.host=host;this.opts=options;this.turn=-.28;this.pitch=.054;this.mag=1;
  this.version=0;this.playing=0;this.time=0;this.move=true;this.rotate=false;
 }
 async init(assets,selection){
  this.paths=assets;
  const r=this.r=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance',preserveDrawingBuffer:!!this.opts.capture});
  r.outputColorSpace=T.SRGBColorSpace;
  r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=.91;
  this.scene=new T.Scene();
  const gen=new T.PMREMGenerator(r),env=new RoomEnvironment();
  this.target=gen.fromScene(env,.038);this.scene.environment=this.target.texture;this.scene.environmentIntensity=.56;
  gen.dispose();env.dispose();
  this.camera=new T.OrthographicCamera(-600,600,600,-600,1,8500);
  const key=(hex,x,y,z,power)=>{
    const light=new T.DirectionalLight(hex,power);light.position.set(x,y,z);this.scene.add(light)
  }
  key(0xfff4ed,-.68,1,.61,1.72);key(0xc1d4ff,1,.15,.46,.71);
  key(0x88cfff,.8,.6,-.7,2.32);key(0xe6b4ff,-.6,.21,-1,1.56);
  this.scene.add(new T.HemisphereLight(0xf6f0ff,0x9e809e,.5));
  this.rig=group(this.scene,'Pivot');
  const c=r.domElement;this.canvas=c;c.style.cssText='width:100%;height:100%;display:block;touch-action:none;cursor:grab';
  c.setAttribute('aria-label','3D character. Drag or use arrow keys to rotate.');c.tabIndex=0;c.dataset.clip='0';
  this.attachToContainer(this.host);
  const drag=e=>{if(!this.drag)return;this.turn=this.drag.turn+(e.clientX-this.drag.x)*5/c.clientWidth;this.pitch=T.MathUtils.clamp(this.drag.pitch+(e.clientY-this.drag.y)*2/c.clientHeight,-.28,.68);this.render()};
  c.onpointerdown=e=>{this.rotate=false;this.onDrag?.();this.drag={x:e.clientX,y:e.clientY,turn:this.turn,pitch:this.pitch};c.setPointerCapture(e.pointerId);c.style.cursor='grabbing'};
  c.addEventListener('webglcontextlost',()=>{if(!this.dead)this.opts.onLost?.()});
  c.onpointermove=drag;c.onlostpointercapture=()=>{this.drag=null;c.style.cursor='grab'};
  c.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Home'].includes(e.key))return;e.preventDefault();this.rotate=false;this.onDrag?.();this.turn+=e.key==='ArrowLeft'?-.22:e.key==='ArrowRight'?.22:0;this.pitch=T.MathUtils.clamp(this.pitch+(e.key==='ArrowUp'?.08:e.key==='ArrowDown'?-.08:0),-.28,.68);if(e.key==='Home'){this.turn=0;this.pitch=.05}this.render()};
  this.shadow=new T.Group();this.scene.add(this.shadow);
  for(const [x,y,w,h,o] of [[0,0,180,34,.39],[-64,2,64,17,.64],[64,2,64,17,.64]]){
    const s=document.createElement('canvas');s.width=s.height=128;const ctx=s.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'#090118');g.addColorStop(.55,'#090118aa');g.addColorStop(1,'#09011800');ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
    const t=new T.CanvasTexture(s);const m=new T.MeshBasicMaterial({map:t,transparent:true,opacity:o,depthWrite:false});mesh(this.shadow,new T.PlaneGeometry(w*2,h*2),m,[x,y,-65]);
  }
  this.reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  await this.applyEquipped(selection);
  if(this.opts.capture||this.dead)return;
  const tick=t=>{
   this.raf=requestAnimationFrame(tick);const delta=Math.min(.075,(t-(this.last||t))/1000);if(delta>0&&delta<1/61)return;
   this.last=t;if(document.hidden||!this.canvas.isConnected||!this.canvas.offsetWidth)return;
   if(this.move&&(!this.reduce||this.playing))this.time+=delta;
   if(this.rotate)this.turn+=delta*.63;
   if(this.rotate||(this.move&&(!this.reduce||this.playing)))this.render();
  };this.raf=requestAnimationFrame(tick)
 }
 attachToContainer(host){
  this.host=host;this.observer?.disconnect();host.replaceChildren(this.canvas);
  this.observer=new ResizeObserver(()=>this.resize());this.observer.observe(host);this.resize()
 }
 resize(){
  const {clientWidth:w,clientHeight:h}=this.host;if(!w||!h||this.dead)return;
  if(w===this.width&&h===this.height&&this.dpr===devicePixelRatio)return;
  this.width=w;this.height=h;this.dpr=devicePixelRatio;
  const r=this.r; r.setPixelRatio(Math.min(devicePixelRatio,2,1600/Math.max(w,h)));r.setSize(w,h,false);
  this.aspect=w/h;this.render()
 }
 async applyEquipped(selection){
  const s={...defaults,...selection};const version=++this.version;
  const previous=this.model?.s;
  // Backdrop and aura are original, separately rendered art. Keep the rig while they change.
  const rebuild=!previous||Object.keys(defaults).some(k=>k!=='bg'&&k!=='aura'&&s[k]!==previous[k]);
  if (!rebuild) {
    this.model.s=s;
    this.model.root.userData.look=s;
    this.finishSelection(s);
    return;
  }
  const im=this.expressionId===s.expressions?this.expression:new Image();
  if(im!==this.expression){
    im.src=this.opts.expressions?.[s.expressions]||this.paths?.expressions?.[s.expressions]||'/assets/expressions/'+s.expressions+'.png';
    await im.decode();
  }
  if(this.dead||version!==this.version)return;
  this.expression=im;this.expressionId=s.expressions;
  const model=build(s,im);if(this.model){this.rig.remove(this.model.root);release(this.model.root)}
  this.model=model;this.rig.add(model.root);this.finishSelection(s)
 }
 finishSelection(s){
  this.canvas.dataset.renderer='wrapped-3d';this.canvas.dataset.equipped=JSON.stringify(s);this.canvas.dataset.layers=Object.values(s).filter(v=>v!=='none').length;
  this.opts.decorate?.(s);
  this.render()
 }
 playClip(index){this.playing=index?1:0;this.time=0;this.move=true;this.canvas.dataset.clip=String(this.playing);this.render()}
 render(){
  if(!this.model||this.dead)return;
  const cam=this.camera,a=this.aspect||1,half=(this.playing?599:548)/this.mag,focus=this.playing?453:425;
  cam.left=-half*Math.max(1,a);cam.right=-cam.left;cam.top=half*Math.max(1,1/a);cam.bottom=-cam.top;cam.updateProjectionMatrix();
  cam.position.set(0,focus+2900*Math.sin(this.pitch),2900*Math.cos(this.pitch));cam.lookAt(0,focus,0);
  pose(this.model,this.time,this.playing,this.reduce&&!this.playing?0:1);
  this.rig.rotation.y=this.turn;
  this.shadow.position.set(0,-Math.sin(this.pitch)*64,0);this.shadow.scale.setScalar(1-this.model.root.position.y*.0028);
  this.r.render(this.scene,cam);
 }
 dispose(){
  if(this.dead)return;
  this.dead=true;this.version++;this.observer?.disconnect();cancelAnimationFrame(this.raf);release(this.scene);
  this.target?.dispose();this.r?.dispose();this.r?.forceContextLoss();this.canvas?.remove();this.expression=null;this.model=null
 }
}
