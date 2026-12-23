import fs from 'node:fs';
import {build} from 'esbuild';
let src=fs.readFileSync('public/onchain-viewer3d.js','utf8');
src=src.slice(0,src.indexOf('  const clock ='))+`
  scene.background=new THREE.Color(0x07051a);
  scene.fog=new THREE.FogExp2(0x07051a,.075);
  const load=new THREE.TextureLoader();
  const images=await Promise.all(['ink','robinhood','monad','solana','megaeth','ronin','arc','sei'].map(name=>load.loadAsync('./networks/'+name+'.png')));
  images.forEach(t=>t.colorSpace=THREE.SRGBColorSpace);
  const hall=new THREE.Group();scene.add(hall);
  function mesh(geo,mat,x,y,z,parent=hall){
    const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);parent.add(m);return m
  }
  const neon=color=>new THREE.MeshBasicMaterial({color,toneMapped:false});
  const steel=new THREE.MeshStandardMaterial({color:0x232141,metalness:.6,roughness:.35});
  const colors=[0xa475ff,0xd1ff40,0x63d5ff];
  for(let i=0;i<12;i++){
    const z=i*1.56-3;
    for(const side of [-1,1]){
      const panel=new THREE.Group();panel.position.set(side*2.25,1.32,z);panel.rotation.y=-side*1.18;hall.add(panel);
      mesh(new THREE.BoxGeometry(1.42,1.42,.09),steel,0,0,0,panel);
      mesh(new THREE.PlaneGeometry(1.33,1.33),new THREE.MeshBasicMaterial({map:images[(i*2+(side>0?1:0))%8]}),0,0,.052,panel);
      mesh(new THREE.BoxGeometry(1.33,.016,.02),neon(colors[i%3]),0,-.79,0,panel);
      mesh(new THREE.BoxGeometry(.03,3.5,.03),neon(colors[i%3]),side*2.48,1.46,z+.73);
    }
    mesh(new THREE.BoxGeometry(5,.1,1.54),steel,0,-.24,z);
    mesh(new THREE.BoxGeometry(5,.012,.02),neon(0x433078),0,-.18,z+.76);
  }
  for(const x of [-1.8,-1.72,1.72,1.8])mesh(new THREE.BoxGeometry(.023,.02,20),neon(0x9580ff),x,-.174,6);
  mesh(new THREE.CylinderGeometry(1.15,1.25,.17,96),steel,0,-.09,0);
  const rings=[];
  for(let i=0;i<4;i++)rings.push(mesh(new THREE.TorusGeometry(1.45+i*.19,.018,8,96,5.5),neon(colors[i%3]),0,1,-1.68-i*.18));
  const dust=new THREE.BufferGeometry(),pts=[];
  for(let i=1;i<950;i++)pts.push(2.2*Math.sin(34*i),1.6+1.7*Math.sin(i*6.7),-3+17*(i%177)/177);
  dust.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
  scene.add(new THREE.Points(dust,new THREE.PointsMaterial({color:0xc3b1ff,size:.018})));
  const label=document.createElement('canvas');label.width=1536;label.height=288;
  const ctx=label.getContext('2d');ctx.font='1000 126px Arial';ctx.textAlign='center';ctx.fillStyle='#eeffbc';ctx.fillText('ONCHAIN',768,116);ctx.fillStyle='#beff39';ctx.fillText('WRAPPED',768,234);
  const titleTex=new THREE.CanvasTexture(label);titleTex.colorSpace=THREE.SRGBColorSpace;
  const title=mesh(new THREE.PlaneGeometry(3.7,.694),new THREE.MeshBasicMaterial({transparent:true,map:titleTex,toneMapped:false}),0,1.94,0);
  camera.fov=camera.aspect<1?74:43;camera.updateProjectionMatrix();
  window.drawFrame=t=>{
    let k=Math.min(t/3.55,1),q=1-Math.pow(1-k,2.6);
    let turn=1.02*Math.sin(Math.PI*q)*Math.sin(t*1.85);
    camera.position.set(turn, .47+1.12*q+.28*Math.sin(2.1*t)*(1-k),14.6-12.3*q+.94*Math.min(1,Math.max(0,(t-2.6)/1.8))**2);
    camera.lookAt(0,.9+.13*q,0);
    camera.rotateZ(.12*Math.sin(2.3*t)*(1-k));
    mixer?.setTime(t);auraGroup.rotation.y=t;
    rings.forEach((r,i)=>r.rotation.z=(i%2?1:-1)*(i+t*.7));
    title.material.opacity=Math.min(1,Math.max(0,(t-3.52)*3));
    title.position.y=1.88+.18*(1-title.material.opacity);
    renderer.render(scene,camera)
  };window.drawFrame(0);
}
boot().catch(console.error);
`;
const js=(await build({stdin:{contents:src,resolveDir:process.cwd()},bundle:true,minify:true,write:false})).outputFiles[0].text;
let html=fs.readFileSync('public/proof/animation.html','utf8').split('</script><script>')[0]+'</script><script>'+js+'</script>';
fs.writeFileSync('onchain-art/preview/scene.html',html.replaceAll('./networks/','../../public/networks/'));
