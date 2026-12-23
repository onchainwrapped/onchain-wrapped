import * as T from 'three';
import {S,PI,TAU,paint,luminous,mesh,oval,box,arc,rod,line,lathe,surface,taper,group,ring,jewel,star,panel,V} from './shape.mjs';
export function metals(){
 return {gold:paint('#ffbb3b','SunGold',.25,.66),silver:paint('#e4ebff','Platinum',.26,.58),dark:paint('#20213b','Inlay',.36,.5),blue:paint('#177fb3','Azure',.26,.51),cyan:luminous('#4ddcff',.38,'BlueGlow'),gem:luminous('#adeaff',.44,'LightGem'),pink:paint('#ff519a','Berry',.29,.26),red:paint('#b52a3f','Scarlet',.4,.33)}
}
function brain(h){
 const p=group(h,'Mind',[0,218,68]);p.rotation.x=.26;
 const body=paint('#c58fea','Lavender',.45,.07),highlight=paint('#e0a7ff','Candy',.42,.1),shade=paint('#794e9a','Violet',.58,.03);
 for (const d of S){
  oval(p,shade,[d*51,0,0],[53,64,83]);
  oval(p,body,[d*50,0,0],[49,65,82]);
  const folds=[
  [[13,22,70],[30,17,80],[42,2,80],[33,-10,77],[13,-10,76]],
  [[63,28,67],[70,8,72],[60,-9,79],[61,-23,73],[80,-28,62]],
  [[83,-9,62],[97,3,50],[100,-4,22],[105,-17,10]],
  [[14,57,23],[25,51,46],[49,44,57],[56,33,58]],
  [[88,30,45],[69,50,32],[58,51,13],[65,56,-4]],
  [[33,62,18],[35,62,-6],[18,55,-21],[22,47,-46]],
  [[98,17,18],[91,23,-5],[98,6,-30],[94,-10,-48]],
  [[16,15,-71],[23,30,-64],[46,39,-62],[66,25,-69],[74,9,-68]],
  [[44,56,-20],[62,54,-30],[85,31,-42]],
  [[18,-12,-75],[35,-6,-81],[52,7,-83],[61,-12,-74],[82,-16,-63]]];
  for(let [i,v] of folds.entries())line(p,i%4===2?body:highlight,v.map(([x,y,z])=>[x*d,y,z]),12.4,false,16,true)
 }
}
function mechanical(g,d,m){
 const teal=paint('#15caec','PlasmaPlate',.24,.38);
 const upper=[[0,0],[31,67],[94,126],[172,158],[347,251],[320,190],[205,97],[112,35],[7,-20]];
 const lower=[[0,-8],[61,36],[149,35],[335,57],[300,17],[175,-12],[106,-47],[54,-25],[10,-34]];
 for(let i=0;i<2;i++){
  const t=group(g,'Fin'+d+'_'+i,[0,i?-18:0,0]);
  const path=i?lower:upper;
  panel(t,m.dark,path.map(([x,y])=>[x*d,y]),17,4);
  for(let j of S){
   const base=path.map(([x,y])=>[d*(x*.97+5),i?y*.91:y*.945+4]);
   panel(t,m.blue,base,5,2,[0,0,11*j]);
   const halves=i?[
    [[78,16],[123,26],[311,50],[280,25],[158,-3],[114,-27]],
    [[14,-3],[56,24],[90,22],[112,-26],[51,-13]]]:
    [[[99,117],[327,233],[303,193],[218,119],[155,84]],
    [[28,36],[65,96],[112,115],[149,76],[93,39]]];
   halves.forEach((points,k)=>panel(t,k?m.blue:teal,points.map(([x,y])=>[x*d,y]),3,1,[0,0,j*16]));
   const segments=i?[[[123,11],[159,20],[285,39]],[[59,12],[72,5],[92,-12]]]:[[[43,53],[74,101],[122,108],[153,78]],[[161,136],[189,151],[304,211]]];
   for(let path of segments)line(t,m.cyan,path.map(([x,y])=>[x*d,y,j*19]),2.25,false,8,true);
   for(let [x,y,r] of i?[[168,12,1],[222,23,.89]]:[[190,131,.48],[256,176,.36]])
    box(t,m.blue,[d*x,y,j*18],[5,i?25:44,3],1,[0,0,d*r]);
  }
 }
 taper(g,m.dark,[0,-15,0],[d*33,25,0],32,37,25,27,5);
 for(let j of S){rod(g,m.silver,[d*19,4,j*21],[d*19,4,j*39],16);rod(g,m.cyan,[d*19,4,j*40],[d*19,4,j*41],11)}
}
export function equip(b,s){
 const m=metals();
 if(s.headwear==='brain')brain(b.Head);
 else if(s.headwear!=='none')hat(b.Head,s.headwear,m);
 if(s.wearable==='mechwings'){
  box(b.Back,m.dark,[0,-15,8],[192,97,82],23);
  for(let sign of S){
   const part=sign>0?b.Wing_R:b.Wing_L;
   mechanical(part,sign,m);
  }
 }else if(s.wearable!=='none')backpack(b,s.wearable,m)
}

function hat(h,id,m){
 const g=group(h,'Headwear_'+id);
 const green=paint('#22bc5e','Leaf',.51),purple=paint('#6921b4','Purple'),orange=paint('#ff6916','Mandarin');
 if(id==='elven'){
  for(let i of S){
   line(g,m.gold,[[0,95,189],[46*i,112,169],[103*i,133,142],[178*i,138,103]],8);
  }
  jewel(g,m.gold,[0,96,195],[28,36,15]);jewel(g,m.cyan,[0,96,208],[18,26,11])
 }else if(id==='headphones'){
  for(let c of [m.silver,m.dark]){
   arc(g,c,[0,0,-12],c===m.dark?288:299,11,[1,.99,1],null,PI,80);
  }
  for(let i of S){
   box(g,m.dark,[i*280,-17,0],[66,159,140],26);
   rod(g,m.silver,[i*311,-18,0],[i*320,-18,0],54);rod(g,m.blue,[i*320,-18,0],[i*326,-18,0],45);
   rod(g,m.cyan,[i*326,-18,0],[i*332,-18,0],28);
   oval(g,m.cyan,[i*277,-18,70],[13,13,5]);
  }
 }else if(id==='piercings'){
  for(let i of [0,1])arc(g,m.silver,[-244-14*i,204-47*i,40],23+i*6,5,[1,1,1],[0,.51,.24]);
  oval(g,m.silver,[-221,240,47],[9,9,9]);
 }else if(id==='banana'){
  for(let i=0;i<4;i++){
   const p=group(g,'Peel'+i,[0,229,37]);p.rotation.y=i*PI/2+.25;
   line(p,m.gold,[[0,61,0],[0,32,48],[0,8,104],[0,-4,155]],12);
   oval(p,m.gold,[0,26,78],[32,17,88],[.40,0,0]);
  }
  rod(g,paint('#5d311d'),[0,269,37],[-6,305,37],8,11);
 }else if(id==='headband'){
  ring(g,purple,122,250,210,49,11,-9);oval(g,paint('#bf6cfd'),[0,124,203],[21,21,7]);
  line(g,purple,[[227,121,-49],[262,110,-81],[279,59,-115],[275,33,-144]],16)
 }else if(id==='sunglasses'||id==='ledger'||id==='lasereyes'){
  for(let i of S){
   const x=i*92;
   if(id==='sunglasses'){
    const glass=paint('#620d4d','Lens',.19,.22,{transparent:true,opacity:.85});
    const lens=[[-66,13],[-50,-26],[-14,-46],[30,-41],[68,-13],[82,30],[3,34]];
    for(let [f,z,sz] of [[m.pink,0,1],[glass,9,.86]])panel(g,f,lens.map(([a,b])=>[i*a*sz,b*sz]),9,4,[x,0,221+z],[0,i*.25,0]);
    line(g,m.pink,[[i*160,17,206],[i*207,22,166],[i*266,40,62]],6);
    line(g,m.silver,[[x-24,23,240],[x-7,-6,236]],2);
   }else if(id==='lasereyes'){
    oval(g,m.red,[x,0,213],[30,26,20]);rod(g,luminous('#fb2435',1.2),[x,0,226],[i*396,42,296],19,9);
    rod(g,luminous('#fff5fe',2),[x,0,242],[i*396,42,305],7,3)
   }
  }
  if(id==='sunglasses')line(g,m.pink,[[-36,9,233],[0,18,232],[36,9,233]],5);
  if(id==='ledger'){
   box(g,m.dark,[0,-1,213],[376,66,29],14);box(g,m.cyan,[0,0,228],[354,43,14],8);box(g,m.gem,[-110,10,236],[78,5,3],1)
  }
 }else if(id==='cap'||id==='teddy'){
  const mat=id==='teddy'?paint('#9395a9','Bear'):green;
  const cap=group(g,'Beanie',[0,203,0]);cap.rotation.x=.28;
  lathe(cap,mat,[[-12,.1],[-12,169,163],[15,163,157],[56,143,138],[85,115,119],[104,82,93],[118,41,52],[122,.1]]);
  if(id==='cap'){
   oval(cap,mat,[22,-12,140],[183,13,94]);oval(cap,mat,[0,119,0],[13,10,13]);ring(cap,paint('#127342'),-9,170,164,7)
  }else{
   for(let i of S){
    oval(cap,mat,[i*116,74,0],[46,46,33]);oval(cap,m.dark,[i*48,31,148],[8,8,9])
   }
   oval(cap,m.silver,[0,18,156],[24,14,10]);oval(cap,m.dark,[0,24,164],[10,7,4])
  }
 }else if(id==='leaf'){
  rod(g,green,[0,207,0],[0,296,0],6,3);
  for(let d of S){
   oval(g,green,[d*64,269-6*d,0],[69,37,17],[0,0,d*.37]);
   line(g,paint('#127342'),[[0,247,0],[d*38,270,14],[d*97,282,11]],3);
  }
 }else if(id==='fire'){
  for(let j=-3;j<=3;j++)for(let d of [0,1]){
   let x=33*j,hi=357-24*Math.abs(j)+(j%2)*22-d*31;
   lathe(g,d?luminous('#ffd254'):orange,[[203,1,1,60+d*33,x],[234,35,42,60+d*33,x],[hi-37,22,22,60+d*33,x-Math.cos(j)*18],[hi,1,1,60+d*33,x+13]])
  }
 }else if(id==='halo'||id==='diamondhalo'){
  const a=group(g,'Halo',[0,316,0]);a.rotation.z=-.086;
  arc(a,id==='halo'?m.gold:m.cyan,[0,0,0],id==='halo'?136:154,id==='halo'?15:9,[1,1,1],[PI/2,0,0]);
  if(id==='diamondhalo')jewel(a,m.gem,[0,0,154],[17,25,16]);
 }else if(id==='cone'){
  const c=group(g,'Cone',[0,226,16]);c.rotation.z=-.14;
  lathe(c,orange,[[-8,1],[-8,115],[5,118],[11,96],[144,27],[147,24],[147,1]]);
  for(let x of [35,81])lathe(c,m.silver,[[x,103-x*.52],[x+20,93-x*.52]]);
 }else if(id==='crown'||id==='sailcrown'){
  const c=group(g,'Crown',[0,203,40]);c.rotation.x=.19;
  const silver=id==='crown',w=silver?121:141,mat=silver?m.silver:m.blue;
  ring(c,m.gold,4,w+2,w+2,21,10);
  lathe(c,mat,[[0,w-8],[0,w],[54,w+8],[115,w+22],[115,w+14],[54,w],[0,w-8]],{cols:128,shift:(p,t,v,j)=>[p[0],p[1]-((j===3||j===4)?56*(1-Math.abs(1-(t/TAU*16%2))):0),p[2]]});
  for(let i=0;i<8;i++){
   let a=i*PI/4,x=Math.sin(a),z=Math.cos(a);
   jewel(c,silver?m.gold:m.cyan,[x*(w+10),48,z*(w+10)],[19,29,12],[0,a,0]);
   jewel(c,silver?m.cyan:m.gem,[x*(w+18),48,z*(w+18)],[13,21,9],[0,a,0])
  }
 }else if(id==='wumpusears'){
  for(let i of S)oval(g,purple,[i*102,215,90],[68,33,32],[0,0,-i*.33]);
  jewel(g,m.pink,[0,213,129],[29,36,18]);
 }else throw Error('Unknown headwear');
}

function backpack(b,id,m){
 const g=group(b.Back,'Gear_'+id);
 if(['angel','dragon','phoenix','butterfly','ethhalos'].includes(id)){
  box(g,m.dark,[0,-38,19],[193,92,69],19);
  for(let i of S){
   const w=i>0?b.Wing_R:b.Wing_L;
   if(id==='angel'){
    for(let j=0;j<11;j++){
     const t=.66-j*.144,dx=Math.cos(t),dy=Math.sin(t);
     for(let k=0;k<3;k++){
      const l=(147-j*6)*(1-.28*k),r=k===0?36:30;
      oval(w,k===0?m.silver:paint(k===1?'#d6d9f7':'#fff9ff','Plume'),[(l+14)*i*dx,(l+8)*dy+j*-1.5,k*22],[l+10,r,19],[0,0,i*t],16)
     }
    }
   }else if(id==='dragon'||id==='phoenix'){
    const fire=id==='phoenix',mat=fire?paint('#b136df','Ember'):m.red;
    const co=fire?m.gold:paint('#731d3b','Rib');
    const ab=[[0,-70],[23,51],[110,169],[147,211],[154,176],[237,112],[294,38],[339,-86],[290,-57],[248,-63],[222,-100],[188,-65],[148,-58],[110,-77],[106,-102],[66,-66],[27,-62]];
    panel(w,mat,ab.map(([x,y])=>[i*x,y]),16,4);
    for(let side of S){
     const z=side*15;
     if(fire)panel(w,co,[[30,2],[99,116],[135,155],[218,101],[270,40],[154,68]].map(([x,y])=>[x*i,y]),5,3,[0,0,z]);
     else for(let path of [[[7,12],[89,102],[147,202]],[[147,202],[115,70],[106,-102]],[[147,202],[194,81],[222,-100]],[[147,202],[257,81],[339,-86]]])line(w,co,path.map(([x,y])=>[x*i,y,z]),6,false,16,true)
    }
   }else if(id==='butterfly'){
    const mat=paint('#97b1de','Fairy',.34,.14);
    for(let k of S){
     oval(w,mat,[i*130,47*k-19,0],[k===1?169:131,k===1?82:50,24],[0,0,.54*k*i]);
     for(let side of S)oval(w,k===1?m.silver:m.gem,[184*i,k*95-22,18*side],[32,29,7]);
    }
   }else{
    let points=[[27,-69],[84,-10],[147,115],[317,233],[278,95],[339,58],[224,-14]];
    panel(w,m.blue,points.map(([x,y])=>[i*x,y]),23,5);
    for(let side of S)jewel(w,m.gem,[213*i,97,10*side],[47,86,20],[0,0,-i*.55]);
   }
  }
 }else if(['sword','wizstaff','wrench','magstaff','trident'].includes(id)){
  const obj=group(g,'Weapon',[0,-11,-63]);obj.rotation.z=id==='trident'?-.63:-.895;
  let isSword=id==='sword',wand=id==='wizstaff',hammer=id==='wrench',tip=hammer?m.silver:wand?paint('#703222','Oak'):id==='trident'?m.gold:m.silver;
  box(g,m.dark,[0,-53,0],[94,129,137],21,[0,0,-.7]);
  rod(obj,tip,[0,-313,0],[0,isSword?-143:426,0],hammer?21:12);
  if(isSword){
   box(obj,m.gold,[0,-163,0],[136,21,26],6);jewel(obj,m.gem,[0,-163,16],[18,20,9]);
   panel(obj,m.red,[[-22,-154],[-21,363],[0,443],[21,363],[22,-154]],11,4);
   for(let i of S)rod(obj,m.pink,[0,-154,i*8],[0,386,i*8],6,2)
  }else if(hammer){
   box(obj,m.silver,[0,421,0],[98,28,34],5);for(let d of S)box(obj,m.silver,[43*d,449,0],[21,67,34],5);
  }else if(wand){
   jewel(obj,paint('#0ceb83','Emerald'),[0,435,0],[42,49,38]);
  }else if(id==='trident'){
   panel(obj,m.blue,[[-65,-19],[-72,64],[-28,19],[0,108],[28,19],[72,64],[65,-19]],19,4,[0,419,0]);
  }else{
   arc(obj,m.silver,[0,456,0],46,8);star(obj,m.gold,[0,456,0],29,12)
  }
 }else if(id==='tail'){
   line(g,m.red,[[0,-114,39],[88,-134,-41],[205,-157,-79],[281,-81,-93],[273,60,-79],[324,77,-67]],11);
   panel(g,m.red,[[0,25],[46,4],[0,-24]],18,5,[317,75,-68]);
 }else if(id==='tote'||id==='takeout'||id==='skateboard'){
   const p=group(b.Arm_L,'Carry',[-120,-84,32]);
   if(id==='skateboard'){
    const board=group(g,'Board',[-196,-9,0]);board.rotation.z=.29;
    box(board,paint('#ff852c','Deck'),[0,0,0],[107,381,27],13);
    for(let i of S)for(let j of S)rod(board,m.pink,[i*45,109*j,28],[i*66,109*j,28],18)
   }else{
    const co=id==='tote'?paint('#ffe8b5','Canvas'):m.silver;
    for(let side of S)arc(p,m.dark,[0,-36,side*20],30,4,[1,1.35,1]);
    box(p,co,[0,-72,0],[112,102,64],6);box(p,id==='tote'?m.dark:m.red,[0,-98,33],[113,13,3],1);
    if(id==='takeout')star(p,m.red,[0,-63,34],17,2,5);
   }
 }else if(id==='catpack'||id==='nitrobot'||id==='orbshield'){
   const p=group(g,'Satellite',[id==='orbshield'?-302:306,id==='catpack'?-23:72,67]);
   if(id==='orbshield'){
    oval(p,m.blue,[0,0,0],[61,61,61]);arc(p,m.cyan,[0,0,0],81,5,[1,1,1],[1.23,.44,.1]);oval(p,m.gem,[-24,34,46],[10,10,5])
   }else{
    if(id==='catpack')box(p,paint('#7b7257','Pack'),[0,0,0],[106,138,87],20);
    else {oval(p,paint('#9e4aca','Drone'),[0,0,0],[62,52,48]);rod(p,m.silver,[0,39,0],[0,88,0],3);oval(p,m.pink,[0,88,0],[12,12,12])}
    oval(p,m.dark,[0,3,40],[41,29,15]);for(let d of S)oval(p,m.cyan,[d*14,7,54],[5,8,3]);
   }
 }else if(id==='stickers'){
  const t=group(g,'Pins',[0,0,180]);
  star(t,m.cyan,[-310,51,0],42,10,5);
  panel(t,m.red,[[0,-23],[-28,8],[-19,22],[0,14],[19,22],[28,8]],9,4,[-330,-63,0]);
  rod(t,m.gold,[310,53,0],[310,53,13],33);
  for(let i of S)oval(t,m.dark,[310+i*11,60,14],[3,4,2]);line(t,m.dark,[[295,49,14],[310,40,14],[325,49,14]],3);
  box(t,m.pink,[329,-60,0],[62,39,12],6)
 }else throw Error('Unknown wearable')
}
