import * as T from 'three';
import {PI,TAU,release,group,weldParts} from './shape.mjs';
import {plastics,buildBody} from './body.mjs';
import {dress,footwear} from './wardrobe.mjs';
import {equip} from './props.mjs';
export const defaults={bg:'ink',base:'iridescent',expressions:'freefall',outfits:'mage',shoes:'icarus',wearable:'mechwings',colorway:'original',aura:'bubbles',headwear:'brain'};
export function build(selection,image){
 const s={...defaults,...selection},m=plastics(s.base);
 const rig={},create=(parent,n,p)=>rig[n]=group(parent,n,p);
 const root=create(null,'Wrapped'), body=create(root,'Body',[0,220,0]);
 create(body,'Head',[0,345,0]);create(body,'Coat',[0,-220,0]);create(body,'Back',[0,88,-154]);
 for(const [n,d] of [['L',-1],['R',1]]){
  create(body,'Arm_'+n,[98*d,89,0]); create(root,'Foot_'+n,[d*66,0,0]); create(rig.Back,'Wing_'+n,[d*94,0,0]);
 }
 buildBody(rig,m,s,image); dress(rig,m,s); footwear(rig,s);equip(rig,s);
 weldParts(root);root.userData.look=s;
 return {root,rig,s};
}
const bell=(t,c,w)=>{let x=Math.abs(t-c)/w;return x>=1?0:.5+.5*Math.cos(PI*x)};
export function pose({rig:b},time,clip=0,weight=1){
 const dur=clip===1?2.4:4,phase=(time/dur)%1,a=phase*TAU,
 ready=clip?bell(phase,.20,.125):0,jump=clip?Math.max(0,1-((phase-.424)/.123)**2):0,
 land=clip?bell(phase,.58,.062):0,arms=clip?bell(phase,.46,.215)+.41*bell(phase,.72,.15):0,
 swing=weight*(Math.sin(a)*.032+arms*.044),bob=weight*(Math.sin(a*2)*4+2);
 b.Wrapped.position.y=106*jump;
 b.Body.position.y=220+bob-15*ready-14*land;b.Body.rotation.set(.09*ready-.08*arms,.028*Math.sin(a)*weight,swing*.46);
 b.Head.rotation.set(-.04-.023*Math.sin(2*a)*weight+.17*ready-.14*arms,.055*Math.sin(a)*weight,swing);
 for(const [n,d] of [['L',-1],['R',1]]){
  b['Arm_'+n].rotation.set(-.03,-d*(.12+arms*.75),d*(.022*Math.sin(a*2)*weight-.067-.12*ready+.88*arms));
  b['Wing_'+n].rotation.set(0,d*(.17+weight*.065*Math.sin(a*2+.7)-.18*arms),d*(.028*Math.sin(2*a)*weight-.03+.18*arms));
  b['Foot_'+n].rotation.set(jump*.22,0,d*.16*jump);
  b['Foot_'+n].position.y=13*jump;
 }
}
export function clips(model){
 return [0,1].map(k=>{
  const dur=k?2.4:4,count=Math.round(30*dur),times=Array.from({length:count+1},(_,i)=>dur*i/count);
  const tracks=[];
  for(const [name,obj] of Object.entries(model.rig))for(const prop of ['position','quaternion']){
    const data=[];for(const t of times){pose(model,t,k);data.push(...obj[prop].toArray())}
    if(data.every((v,i)=>Math.abs(v-data[i%(prop==='position'?3:4)])<1e-7))continue;
    const Track=prop==='position'?T.VectorKeyframeTrack:T.QuaternionKeyframeTrack;
    tracks.push(new Track(name+'.'+prop,times,data))
  }
  pose(model,0,0,0);
  return new T.AnimationClip(k?'Victory':'Idle',dur,tracks);
 });
}
