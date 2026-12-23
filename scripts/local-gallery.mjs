import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const media=['network1150.png','network390.png','opening.mp4','compact/demo.mp4','compact/front.png','compact/side.png','1120.png','390.png','compact/animation.html'];
const root=path.resolve('public');
http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost').pathname;
 if(u==='/'){res.setHeader('Content-Type','text/html');return res.end('<meta name="viewport" content="width=device-width"><style>body{background:#09091b;color:white;font:18px system-ui;margin:4%}img,video{display:block;max-width:100%;margin:24px auto}a{color:#caff42}</style><h1>Onchain Wrapped</h1><a href="/onchain-preview.html">Try all 34 backgrounds</a> · <a href="/compact/animation.html">Ink relief</a><h2>Desktop & mobile</h2>'+media.slice(0,-1).map(m=>m.endsWith('mp4')?'<video controls loop muted src="/'+m+'"></video>':'<img src="/'+m+'">').join(''))}
 const f=media.includes(u.slice(1))?path.resolve('onchain-art/preview',u.slice(1)):path.resolve(root,'.'+u);
 if((!media.includes(u.slice(1))&&!f.startsWith(root+path.sep))||!fs.statSync(f,{throwIfNoEntry:false})?.isFile()){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',({'.png':'image/png','.mp4':'video/mp4','.js':'text/javascript','.html':'text/html; charset=utf-8','.svg':'image/svg+xml','.css':'text/css','.json':'application/json'})[path.extname(f)]||'application/octet-stream');
 fs.createReadStream(f).pipe(res)
}).listen(43762,'127.0.0.1')
