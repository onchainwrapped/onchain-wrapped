import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
const rate=48000, a=new Float32Array(rate*12);
function note(t,n,v,d){let freq=440*2**((n-69)/12);for(let i=0;i<d*rate&&i+Math.round(rate*t)<a.length;i++){let s=i/rate,x=s*freq*6.283185;a[Math.round(rate*t)+i]+=v*Math.min(1,s*80)*Math.exp(-4*s/d)*(1-s/d)*(Math.sin(x)+.29*Math.sin(2.004*x)+.13*Math.sin(3.02*x))}}
for(const [t,ns] of [[0,[50,57,65,69]],[2,[46,53,62,65]],[4,[53,60,65,69]],[6,[48,55,62,67]],[8,[46,53,62,69]],[10,[53,60,65,72]]])ns.forEach((n,i)=>note(t+i*.09,n,.113,3.5));
[74,81,77,76,74,77,81,84,89,88,84,81,79,76,72,79,77,74,81,84,89].forEach((n,i)=>note(.22+i*.5,n,.095,1.2));
for(let j=0;j<12;j++)note(2.85+j*.084,69+[0,4,7,12,16,19][j%6]+12*Math.floor(j/6),.042,.86);
for(let i=0;i<a.length;i++)a[i]*=Math.min(1,(a.length-i)/48000);
fs.writeFileSync('onchain-art/preview/score.f32',Buffer.from(a.buffer));
let filters=['scale=1080:1920'];
const x=spawnSync('ffmpeg',['-v','error','-y','-i','onchain-art/preview/keepsake-mobile.mp4','-f','f32le','-ar','48000','-ac','1','-i','onchain-art/preview/score.f32','-vf',filters.join(','),'-af','afade=t=out:st=5.8:d=1.2','-t','7','-c:v','libx264','-preset','fast','-crf','18','-c:a','aac','-b:a','160k','-movflags','+faststart','onchain-art/preview/Onchain-Wrapped.mp4'],{stdio:'inherit'});process.exitCode=x.status
