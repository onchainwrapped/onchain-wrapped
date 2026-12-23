import sharp from 'sharp';
import fs from 'node:fs';
import {EXTRA_NETWORKS} from '../public/wallet.js';
fs.mkdirSync('public/networks',{recursive:true});
for(const [i,[id,name,hue]] of EXTRA_NETWORKS.entries()){
 const color='#'+hue, fan=6+i%8;
 const motif=Array.from({length:12},(_,k)=>'<rect x="-'+(200+k*20)+'" y="-'+(200+k*20)+'" width="'+(400+k*40)+'" height="'+(400+k*40)+'" rx="'+(20+(i%5)*36)+'" transform="rotate('+(i*12+k*(i%2?5:-5))+')" stroke="'+color+'" stroke-opacity=".32" fill="none" stroke-width="2"/>').join('');
 const rays=Array.from({length:fan},(_,k)=>'<path d="M0 0L-50 -680H50Z" transform="rotate('+k*360/fan+')" fill="'+color+'" opacity=".06"/>').join('');
 const svg='<svg width="800" height="800" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="gl"><stop stop-color="'+color+'"/><stop offset="1" stop-color="#090821"/></radialGradient></defs><rect width="800" height="800" fill="url(#gl)"/><g transform="translate(400 400)">'+rays+motif+'</g><rect x="18" y="18" width="764" height="764" rx="28" fill="none" stroke="'+color+'" stroke-width="2"/><ellipse cx="400" cy="708" rx="225" ry="35" stroke="'+color+'" stroke-width="5" fill="#04051d" opacity=".75"/></svg>';
 const badge=Buffer.from('<svg width="100" height="100" xmlns="http://www.w3.org/2000/svg"><circle cx="50" cy="50" r="40" fill="#090c21" stroke="'+color+'" stroke-width="2"/></svg>');
 const mask=Buffer.from('<svg width="54" height="54" xmlns="http://www.w3.org/2000/svg"><circle cx="27" cy="27" r="27" fill="white"/></svg>');
 const dark=["shape","soneium","megaeth","stable","arc"].includes(id);
 const icon=await sharp('scripts/network-icons/'+id+'.png').resize(54,54,{fit:'contain',background:'#090c21'}) .flatten({background:dark?'#e7edff':'#090c21'}).ensureAlpha().composite([{input:mask,blend:'dest-in'}]).png().toBuffer();
 await sharp(Buffer.from(svg)).composite([{input:badge,left:30,top:30},{input:icon,left:53,top:53}]).png().toFile('public/networks/'+id+'.png')
}
