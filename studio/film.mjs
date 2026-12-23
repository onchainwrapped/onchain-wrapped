import {createRequire} from 'node:module';import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import {spawn} from 'node:child_process';import {once} from 'node:events';
const {chromium}=createRequire(import.meta.url)('playwright-core');
const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--enable-unsafe-swiftshader','--enable-gpu']});
const dir='artifacts/sculpt';
try{
const p=await b.newPage({viewport:{width:960,height:960}});p.on('pageerror',e=>console.log(e.message.slice(0,140)));
await p.goto(pathToFileURL(path.resolve(dir+'/Onchain-Wrapped-3D.html')).href+'#capture');await p.evaluate(()=>window.ready);
const fps=30,duration=12;
const ff=spawn('ffmpeg',['-y','-v','error','-f','image2pipe','-framerate',String(fps),'-i','-','-an','-c:v','libx264','-threads','4','-pix_fmt','yuv420p','-crf','16','-preset','fast','-movflags','+faststart',dir+'/Turntable.mp4'],{stdio:['pipe','ignore','inherit']});
const ended=once(ff,'exit');
try{
 await p.evaluate(async()=>{
  const cv=document.createElement('canvas');cv.height=1706;cv.width=960;const g=cv.getContext('2d',{alpha:false});
  const bg=document.getElementById('bg'),aura=document.getElementById('aura'),stage=window.stage;
  const flat=document.createElement('canvas');flat.width=960;flat.height=1706;
  const layer=flat.getContext('2d');
  window.snap=async t=>{
   const shot=t<6?0:t<8?1:t<9.6?2:3;
   if(shot!==window.shot){
    window.shot=shot;if(shot>0){
     document.getElementById(['mage','knight','pilot','royal'][shot]).click();
     for(let i=0;i<120&&stage.model.s.outfits!==['mage','knight','astronaut','magical'][shot];i++)await new Promise(r=>setTimeout(r,16));
    }
    await Promise.all([bg.decode(),aura.decode()]);layer.fillStyle='#0e0b1d';layer.fillRect(0,0,960,1706);
    layer.save();layer.filter='blur(65px) brightness(46%)';layer.drawImage(bg,-550,-208,2080,2080);layer.restore();
    layer.save();layer.beginPath();layer.roundRect(0,373,960,960,28);layer.clip();layer.drawImage(bg,0,373,960,960);
    layer.drawImage(aura,33,406,894,894);layer.restore();
    layer.font='bold 27px Arial';layer.fillStyle='#f6f7ff';layer.textAlign='left';layer.fillText('ONCHAIN WRAPPED',40,287);
    layer.font='24px monospace';layer.textAlign='right';layer.fillStyle='#c2fc58';layer.fillText('0'+(shot+1)+' / 04',920,287);
    layer.textAlign='left';layer.fillStyle='#fbfaff';layer.font='bold 68px Arial';layer.fillText(['Mage','Knight','Pilot','Royal'][shot],40,1455);
    layer.textAlign='right';layer.font='bold 27px Arial';layer.fillStyle='#c2fc58';layer.fillText(shot===3?'VICTORY':'360°  /  3D',920,1447);
   }
   const u=t/6,pi=Math.PI;
   stage.playing=shot===3?1:0;stage.time=shot===3?t-9.6:t;stage.pitch=.065+.065*Math.sin(t*1.4);
   stage.turn=shot===0?-.27+2*pi*u-.52*Math.sin(2*pi*u):shot===1?-.47+1.55*Math.sin((t-6)*1.5):shot===2?.51-1.55*Math.sin((t-8)*1.76):-.3+.49*Math.sin((t-9.6)*1.75);
   stage.render();
   g.drawImage(flat,0,0);g.drawImage(stage.canvas,0,373,960,960);
   return cv.toDataURL('image/jpeg',.965).split(',')[1]
  }
 });
 for(let i=0;i<fps*duration;i++){
  const img=await p.evaluate(t=>window.snap(t),i/fps);const bytes=Buffer.from(img,'base64');
  if(!ff.stdin.write(bytes))await once(ff.stdin,'drain');
  if(i%60===0)console.log(i);
 }
}finally{ff.stdin.end()}
const [code]=await ended;if(code)throw Error('Render failed '+code);console.log('OK')
}finally{await b.close()}
