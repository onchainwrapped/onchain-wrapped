import * as T from 'three';
import {S,PI,TAU,paint,luminous,mesh,oval,box,arc,rod,line,lathe,surface,taper,group,ring,jewel,star,panel} from './shape.mjs';
export function fabrics(id){
 const make=(base,n,r=.58,metal=.13)=>{
  const c=new T.Color(base);
  if(id!=='original'){
    let {h,s,l}=c.getHSL({});
    if(id==='shadow')c.setHSL(h+.54,Math.min(1,s*1.32),l*.55);
    else if(id==='dusk')c.setHSL(h+.708,Math.min(1,s*1.8),l*.88);
    else if(id==='wildwood')c.setHSL(h+.264,Math.min(1,s*1.6),l*.8);
    else if(id==='winter')c.setHSL(h,s*.42,Math.min(.97,l*1.55+.086));
  }
  return paint(c,n,r,metal);
 };
 return {make,coat:make('#403b50','Wool'),dark:make('#242234','Lining'),trim:make('#a0a4c1','Silver',.31,.62),belt:make('#8c4b31','Leather',.49,.12),welt:make('#4c261c','Welt'),light:make('#e5e3ff','Stitch',.32,.4),gem:make('#86ecff','Crystal',.19,.4),gold:make('#ffbf50','Gold',.24,.68)};
}
function belt(g,f,{bag=true,y=205,rx=120,rz=107}={}){
 const holder=group(g,'Belt',[0,y,0]);
 ring(holder,f.welt,0,rx,rz,31,8);ring(holder,f.belt,0,rx+2,rz+2,24,4);
 for(let sign of S)for(let d of [.5,1.9,2.85]){
  const a=sign*d;box(holder,f.welt,[Math.sin(a)*(rx+3),0,Math.cos(a)*(rz+3)],[13,33,11],3,[0,a,0]);
  box(holder,f.belt,[Math.sin(a)*(rx+6),0,Math.cos(a)*(rz+6)],[8,31,9],2,[0,a,0])
 }
 for(let i=-2;i<3;i++)oval(holder,f.welt,[i*17,0,rz+4-i*i*1.1],[2.8,2.8,2.8],null,10);
 const z=rz+8;
 line(holder,f.trim,[[-20,0,z],[-17,14,z],[1,16,z],[11,12,z],[13,0,z],[10,-13,z],[0,-16,z],[-16,-14,z]],3.8,true,36);
 box(holder,f.belt,[22,0,z+1],[54,21,8],4);rod(holder,f.trim,[-21,0,z+3],[-6,0,z+3],3.1);
 if(bag){
  const pouch=group(holder,'Pouch',[-98,-32,rz*.81]);pouch.rotation.set(-.14,-.51,-.2);
  box(pouch,f.welt,[0,-1,0],[62,72,38],11);
  box(pouch,f.belt,[0,0,3],[58,69,39],11);
  box(pouch,f.welt,[0,11,22],[63,43,10],5);
  box(pouch,f.belt,[0,14,23],[60,41,10],5);
  box(pouch,f.welt,[0,-4,28],[16,24,6],3);oval(pouch,f.trim,[0,-6,34],[5,5,3],null,14);
 }
}
function robe(g,b,f,variant){
 const goth=variant==='goth',main=goth?f.make('#482746','Brocade'):f.coat;
 const cape=f.make(goth?'#27222e':'#302f44','Cape');
 const skirt=group(g,'Skirt');
 const fold=(p,t,v,j)=>[p[0],p[1]+Math.cos(t*9+.1)*4*(1-v),p[2]];
 lathe(skirt,main,[[48,.1,.1],[48,148,129,0,0,1],[54,150,132,0,0,1],[87,143,125,0,0,.85],[132,132,119,0,0,.65],[207,110,96,0,0,.2],[212,1,1]],{cols:108,flutes:12,ripple:.054,shift:fold});
 lathe(skirt,f.trim,[[50,150,132],[58,150,133]],{cols:108,flutes:12,ripple:.055,shift:(p,t)=>[p[0],p[1]+Math.cos(t*9+.1)*3.3,p[2]]});
 lathe(g,main,[[180,1],[188,114,100],[210,115,102],[240,113,99],[279,122,103],[304,121,93],[319,108,89],[355,81,79],[356,.1]],{flutes:10,ripple:.017,cols:80});
 // Heavy cloak, raised shoulders, piping and individual pleats.
 const sheet=(t,v)=>{
  let a=.37+.15*v+t/TAU*(TAU-.74-.30*v),w=(1-v),u=Math.cos(a*12)*w*.042;
  return [Math.sin(a)*(182-79*v)*(1+u),66+247*v+Math.sin(10*a)*6*w-18*Math.cos(a)*w,Math.cos(a)*(148-47*v)*(1+u)-17*w];
 };
 const drape=surface(g,cape,85,16,(t,v)=>sheet(t*85/84,v)); // close with an inner return, not a front chord
 const geo=drape.geometry,old=geo.index.array,ix=[];
 for(let i=0;i<old.length;i+=6)if((i/6)%85!==84)ix.push(...old.slice(i,i+6));geo.setIndex(ix);geo.computeVertexNormals();cape.side=T.DoubleSide;
 line(g,f.trim,Array.from({length:85},(_,i)=>sheet(i*TAU/84,0)),3,false,126);
 for(let end of [0,TAU]){
  line(g,f.trim,Array.from({length:12},(_,j)=>sheet(end,j/11)),3);
 }
 for(const sign of S){
  line(g,f.trim,[[sign*22,201,102],[sign*34,231,99],[sign*32,256,102],[sign*16,303,99]],3.2);
  line(g,f.dark,[[sign*27,203,104],[sign*39,231,100],[sign*37,256,103],[sign*21,303,101]],2.2);
  line(g,f.trim,[[sign*15,192,109],[sign*64,165,120],[sign*111,151,100],[sign*137,146,73]],3.9);
 }
 for(let i=0;i<2;i++){
  const opts={cols:72,ripple:.022,flutes:10,shift:(p,t)=>[p[0],p[1]-(20-6*i)*Math.cos(t*2)-Math.cos(t)*9,p[2]]};
  lathe(g,i?f.coat:f.dark,[[289+10*i,10,10],[291+10*i,144-i*8,121-i*5],[305+10*i,147-i*8,119-i*5],[330+10*i,130-i*4,111-i*3],[353,110,90],[360,20,20]],opts);
 }
 line(g,f.trim,Array.from({length:64},(_,i)=>{const t=i*TAU/64;return [148*Math.sin(t)*(1+.022*Math.cos(10*t)),297-20*Math.cos(t*2)-Math.cos(t)*9,122*Math.cos(t)*(1+.022*Math.cos(10*t))]}),3.3,true,100);
 if(!goth){
  star(g,f.trim,[0,284,128],28,7,8);
  star(g,f.light,[0,284,134],26,5,4);
  jewel(g,f.gem,[0,284,142],[12,17,10]);
  line(g,f.belt,[[-111,161,79],[-68,168,117],[-21,189,118],[0,208,112]],6);
  belt(g,f);
 }else{
  for(let i=0;i<5;i++)for(let sign of S)line(g,f.trim,[[sign*22,261-15*i,103],[-sign*22,246-15*i,108]],2.3);
  belt(g,f,{bag:false,y:179,rx:128,rz:119});star(g,f.gold,[0,285,133],16,8,5);
 }
 for(const sign of S){
  const a=b[sign>0?'Arm_R':'Arm_L'];
  const groupSleeve=group(a,'BellSleeve'+sign);
  groupSleeve.rotation.z=sign*-2.12;
  lathe(groupSleeve,f.coat,[[-20,.1],[-16,38],[1,51],[20,49],[60,43],[102,50],[127,56],[133,55],[133,45],[119,42],[113,.1]],{cols:40,flutes:8,ripple:.02});
  ring(groupSleeve,f.trim,126,57,57,10,4);
  lathe(groupSleeve,f.dark,[[131,52],[131,1]]);
 }
}
export function dress(b,m,s){
 const f=fabrics(s.colorway),g=b.Coat,k=s.outfits;
 if(k==='none')return;
 for(const sign of S){
  const l=b[sign>0?'Foot_R':'Foot_L'];
  taper(l,f.dark,[0,37,0],[0,152,0],50,56,56,58,11);
 }
 if(k==='mage'||k==='goth')robe(g,b,f,k);
 else otherOutfits(g,b,f,k);
}
export function footwear(b,s){
 const id=s.shoes;
 if(id==='none')return;
 const gold=paint('#edb75d','Brass',.29,.68),pearl=paint('#fff6eb','Satin',.35,.12),black=paint('#211d32','Sole');
 for(let sign of S){
  let l=b[sign>0?'Foot_R':'Foot_L'];
  const boot=group(l,'Shoe_'+(sign>0?'R':'L'));boot.rotation.y=sign*.12;
  if(id==='icarus'){
   lathe(boot,pearl,[[1,1,1,13],[2,47,67,13],[10,54,72,13],[19,55,71,13],[31,54,66,12],[41,53,57,3],[63,51,54],[79,54,57],[81,.1]]);
   ring(boot,gold,13,55,72,5,3,13);
   ring(boot,gold,72,54,58,10,7);
   for(let d of S){
    line(boot,gold,[[d*51,53,18],[d*23,45,53],[-d*6,36,70],[-d*42,21,62]],5);
    for(let i=0;i<3;i++){
     oval(boot,pearl,[d*60,43+i*8,-24],[9,11,28+i*6],[.23+i*.29,-d*.28,0],18);
    }
    box(boot,gold,[d*54,46,-2],[10,18,23],3);
   }
  }else otherShoes(boot,id,sign,{gold,pearl,black});
 }
}

const thread={
 baddie:['#fa5789','#391d33','#ffadca'],streamer:['#142157','#3373df','#88b5ff'],camper:['#88744e','#4f4137','#ffbf0b'],
 trashcan:['#c5d2e9','#262d43','#edf7ff'],athlete:['#18cb70','#034e44','#ffd35e'],cowpoke:['#ab5825','#782c0d','#ffe2a1'],
 astronaut:['#e6edff','#ccd4f0','#474f85'],traveler:['#ffdfb7','#754a31','#a56f50'],jester:['#773283','#8e4197','#ffc545'],
 mech:['#395cb3','#283466','#badeff'],knight:['#515367','#252938','#c2d3e6'],magical:['#ffbfcf','#c34a8f','#fff8ff'],
 diamond:['#41caff','#1376ae','#c8f2ff'],whale:['#2883e2','#102c62','#fbb743'],cyberknight:['#172336','#101831','#0bdff3'],
 nitrosuit:['#b52edc','#5f227f','#fc58bc'],wumpusfit:['#9c99fa','#4046b9','#6964dd']
};
function otherOutfits(g,b,f,k){
 const [a,d,c]=thread[k],armor=['mech','knight','cyberknight','diamond','trashcan'].includes(k);
 const main=f.make(a,'Fabric_'+k,armor?.32:.59,armor?.5:.04),pant=f.make(d,'Trousers_'+k),hem=f.make(c,'Edge_'+k,.31,armor?.42:.17);
 const suit=group(g,'Outfit_'+k);

 for(let sign of S){
  const foot=b[sign>0?'Foot_R':'Foot_L'],arm=b[sign>0?'Arm_R':'Arm_L'];
  taper(foot,pant,[0,34,0],[0,162,0],54,57,64,60,10);
  ring(foot,k==='athlete'?f.light:main,79,58,61,10);
  if(k==='jester'||k==='astronaut')oval(foot,k==='jester'?pant:main,[0,117,0],[68,52,68]);
  if(armor)box(foot,main,[0,97,55],[78,47,19],7);
  if(k==='trashcan')continue;
  const sleeve=group(arm,'Sleeve'+(sign===1?'R':'L'));
  sleeve.rotation.z=sign*-2.12;
  const len=['athlete','camper','streamer','diamond','wumpusfit','nitrosuit','whale'].includes(k)?77:120;
  const col=k==='magical'||k==='cowpoke'?hem:main;
  taper(sleeve,col,[0,-19,0],[0,len,0],52,53,46,45,11);
  ring(sleeve,k==='traveler'?col:hem,len-8,48,49,13,6);
  oval(sleeve,col,[0,3,0],[52,48,52]);
  if(armor||k==='astronaut'||k==='traveler'){
   const met=k==='traveler'&&sign===1?hem:main;
   taper(sleeve,met,[0,-9,0],[0,50,0],53,55,60,60,7);
   ring(sleeve,k==='traveler'?f.belt:hem,44,61,61,11);
   ring(sleeve,col,81,51,52,13);
   if(armor)jewel(sleeve,f.light,[0,16,59],[13,16,6]);
  }
 }
 if(k==='trashcan'){
  lathe(suit,main,[[90,.1],[90,137,119],[308,154,137],[326,155,139],[326,.1]],{cols:96,flutes:16,ripple:.027});
  for(const y of [96,317])ring(suit,y===96?f.dark:hem,y,y===96?142:161,y===96?125:143,15,10);
  for(const sign of S)arc(suit,f.trim,[sign*148,187,0],33,8);
  for(const sign of S)oval(suit,f.gold,[67+sign*19,279,149],[14,43,10],[0,0,sign*.57]);
  return;
 }
 lathe(suit,main,[[123,.01],[124,104,96],[130,123,106],[151,128,110],[216,118,106],[275,126,105],[302,130,96],[329,114,88],[345,88,78],[346,1]],{cols:56});
 ring(suit,k==='streamer'?main:pant,157,130,113,17,8);
 const badge=(m,x,y,z,r=19)=>oval(suit,m,[x,y,z],[r,r,6],null,18);
 if(['magical','baddie','jester','knight'].includes(k)){
  const n=k==='magical'?8:20;
  lathe(suit,k==='magical'?main:pant,[[67,119,91],[68,154,128],[82,155,129],[113,143,125],[166,132,119]],{cols:120,flutes:n,ripple:.04});
  lathe(suit,k==='baddie'?main:hem,[[78,157,131],[85,157,131]],{cols:120,flutes:n,ripple:.04});
  if(k==='baddie'){
    for(let i=0;i<36;i++){const t=i*TAU/36;line(suit,i%2?main:f.light,[[Math.sin(t)*128,156,Math.cos(t)*117],[Math.sin(t)*148,110,Math.cos(t)*128],[Math.sin(t)*157,74,Math.cos(t)*134]],1.3)}
  }
 }
 if(k==='astronaut'){
  for(let y of [178,213,248,283,318])ring(suit,main,y,132,114,23,9);
  for(const sign of S)box(suit,hem,[sign*85,172,96],[54,45,39],9,[0,sign*.56,0]);
  box(suit,hem,[0,173,126],[51,34,14]);box(suit,f.gem,[0,173,134],[38,25,7]);
  box(suit,f.trim,[0,245,114],[10,110,7]);
 }else if(k==='jester'){
  for(let i=-3;i<=3;i++)for(let j=0;j<3;j++){
   let x=i*30,y=j*33+192+(i%2===0?15:0),z=Math.sqrt(1-(x/130)**2)*110;
   jewel(suit,[hem,main,f.gem,f.make('#bf2878','Berry')][(i+4+j)%4],[x,y,z],[22,24,9],[0,i*.24,0]);
  }
  ring(suit,hem,168,130,113,11,10);
  for(let i=-3;i<=3;i++){oval(suit,f.light,[i*32,304,103-i*i*4],[25,28,21],[0,0,i*.14]);badge(f.gold,i*32,280,124-i*i*4,6)}
 }else if(k==='camper'){
  panel(suit,hem,[[-88,44],[88,44],[0,-20]],9,5,[0,258,107]);badge(f.gold,0,266,118,8);
  for(const i of S){box(suit,pant,[i*73,204,91],[61,50,17],5,[0,i*.45,0]);box(suit,main,[i*73,220,98],[62,16,17],3,[0,i*.45,0])}
  belt(suit,f,{bag:false,y:155,rx:131,rz:114});
 }else if(k==='traveler'){
  belt(suit,f,{y:174,rx:128,rz:114});
  line(suit,hem,[[-109,186,66],[-72,209,98],[0,243,116],[70,280,98],[108,309,70]],13);
  box(suit,f.trim,[12,250,128],[28,29,7],3,[0,0,.47]);
 }else if(k==='baddie'){
  box(suit,pant,[0,228,105],[75,150,14]);
  for(const i of S){
   panel(suit,main,[[0,52],[i*50,19],[i*28,5],[i*51,-8],[0,-57]],8,3,[29*i,254,117]);
   for(let j=0;j<3;j++)badge(f.trim,i*(40+j*6),270-j*26,127,5)
  }
  belt(suit,f,{bag:false,y:160,rx:131,rz:114});
  panel(suit,main,[[0,-15],[-18,4],[-10,12],[0,6],[10,12],[18,4]],4,3,[0,160,134])
 }else if(k==='magical'){
  for(let i of S)panel(suit,pant,[[0,0],[39*i,-19],[39*i,19]],9,3,[0,271,113]);
  badge(f.gold,0,271,124,11);ring(suit,pant,170,131,116,16,6)
 }else if(k==='streamer'||k==='wumpusfit'){
  panel(suit,pant,[[-82,-23],[-58,28],[58,28],[82,-23]],11,7,[0,196,108]);
  if(k==='streamer'){
   for(let i of S)line(suit,f.light,[[34*i,312,93],[30*i,274,108],[35*i,230,114]],3,false,12,true);
   ring(suit,main,319,130,105,31,20)
  } else {
   oval(suit,f.light,[0,267,110],[42,27,11]);
   for(let i of S)badge(f.dark,15*i,268,121,6)
  }
 }else if(k==='cowpoke'){
  lathe(suit,hem,[[160,129,115],[254,130,110]]);
  lathe(suit,main,[[229,148,123],[236,165,130],[296,142,117],[326,119,103],[333,1]]);
  badge(f.gold,0,266,132,10);ring(suit,f.welt,151,131,114,26);oval(suit,f.gold,[0,151,118],[28,18,9]);
 }else if(k==='nitrosuit'){
  panel(suit,f.gold,[[-6,42],[28,1],[6,1],[20,-44],[-28,7],[-8,7]],6,2,[0,239,110]);ring(suit,hem,170,129,115,8);
 }else if(k==='athlete'||k==='whale'){
  for(let sign of S){
   line(suit,hem,[[0,253,107],[50*sign,278,99],[90*sign,305,74]],5);
   if(k==='whale')panel(suit,hem,[[0,-28],[-37,14],[37,14]],8,6,[sign*96,298,86]);
  }
  badge(f.gold,k==='athlete'?61:0,k==='athlete'?205:161,k==='athlete'?98:117,k==='athlete'?10:17);
 }else if(armor){
  const col=k==='knight'?f.trim:hem;
  for(const i of S){
   line(suit,col,[[112*i,297,72],[82*i,272,91],[35*i,225,109],[0,217,109]],5);
   if(k!=='cyberknight')panel(suit,main,[[0,10],[88*i,45],[90*i,4],[35*i,-26],[0,-15]],11,4,[0,251,110],[0,i*.24,0]);
  }
  if(k==='knight')belt(suit,f,{bag:false,y:167,rx:129,rz:115});
  else jewel(suit,k==='mech'?f.gem:col,[0,251,126],[23,32,14]);
  if(k==='mech'||k==='knight')for(let i=0;i<3;i++)box(suit,col,[0,155+i*23,113],[72+12*i,21,10],4);
 }
}

const bootColors={sneakers:['#792eeb','#feffff'],socks:['#e5e9ff','#b9bcdb'],wumpus:['#a385ff','#4c23a0'],bionic:['#202945','#02c5ff'],platforms:['#0a101b','#272433'],boots:['#7d351b','#e6931a'],kitty:['#ff9cb4','#ee2862'],skates:['#57e6ff','#ff56b1'],snow:['#86441e','#fff2df'],clown:['#ee4346','#ffe880'],heels:['#da2456','#4e112d'],ballet:['#ffbce3','#fee2f6'],cyber:['#273253','#27fffa']};
function otherShoes(g,id,sign,{gold,pearl,black}){
 const [a,c]=bootColors[id], shoe=paint(a,'Boot_'+id,.34,.15),trim=['cyber','bionic'].includes(id)?luminous(c):paint(c,'Sole_'+id,.4,.19);
 const platform=id==='platforms',roll=id==='skates',high=['boots','snow','cyber','wumpus'].includes(id),sole=platform?29:roll?25:10,h=(high?92:75)+(platform?9:0),extra=id==='clown'?21:0;
 lathe(g,shoe,[[sole-3,.1],[sole,52,66+extra,17+extra],[sole+8,57,72+extra,17+extra],[sole+21,55,69+extra,14+extra],[sole+32,52,60+extra,6+extra],[h-14,53,56],[h,55,59],[h+2,.1]]);
 ring(g,trim,h-6,55,59,id==='snow'?21:8,8);
 if(!roll)taper(g,platform?black:trim,[0,0,16+extra],[0,sole,16+extra],58,74+extra,58,74+extra,3);
 if(roll){
  taper(g,pearl,[0,17,14],[0,24,14],58,73,58,74,3);
  for(let d of S)for(let j of S){
   rod(g,trim,[d*39,13,17+j*42],[d*58,13,17+j*42],13);rod(g,black,[d*58,13,17+j*42],[d*60,13,17+j*42],6);
  }
 }
 if(id==='clown'||id==='heels')oval(g,trim,[0,40,78+extra],[17,16,18]);
 if(id==='sneakers'||id==='ballet')for(let i=0;i<3;i++)box(g,pearl,[0,36+8*i,74-9*i],[43,5,6],2);
 if(id==='kitty'||id==='wumpus'){
  oval(g,trim,[0,27,89],[6,5,4]);for(let i of S)oval(g,id==='wumpus'?black:trim,[i*15,30,85],[4,5,4]);
  if(id==='wumpus')line(g,paint('#99d11e'),[[-17,70,46],[0,92,48],[19,71,46]],3);
 }
 if(id==='boots'||id==='snow')ring(g,black,15,58,72,8,3,16);
 if(id==='bionic'||id==='cyber'){
  line(g,trim,[[-51,31,45],[-30,37,67],[0,39,71],[30,37,67],[51,31,45]],3);
  rod(g,trim,[sign*43,34,17],[sign*61,34,17],13)
 }
}
