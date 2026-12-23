import {copyFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
mkdirSync('public/fonts',{recursive:true});
const font='node_modules/@fontsource-variable/pixelify-sans/';
copyFileSync(font+'files/pixelify-sans-latin-wght-normal.woff2','public/fonts/pixelify-latin.woff2');
copyFileSync(font+'LICENSE','public/fonts/OFL.txt');
execFileSync(process.execPath,['node_modules/tailwindcss/lib/cli.js','--content','public/index.html,public/wallet.js','--minify','--output','public/ui.css'],{stdio:'inherit',windowsHide:true});
