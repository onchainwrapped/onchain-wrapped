// Read-only test fixture. The registry must match on both public Ink endpoints.
import {mkdirSync,writeFileSync} from 'node:fs';
import {keccak256} from 'ethers';
import {check} from './ink-plan.mjs';
import {publicReads,head} from './ink-network.mjs';
import {registry,registryHash} from './ink-creator.mjs';
const net=publicReads(),block=await head(net);
const codes=await Promise.all(net.clients.map(c=>c.one('eth_getCode',[registry,block.tag])));
check(codes.length===2&&codes.every(code=>keccak256(code)===registryHash),'unexpected registry code on Ink');
mkdirSync('artifacts/ink-royalties',{recursive:true});
writeFileSync('artifacts/ink-royalties/registry.hex',codes[0]+'\n');
console.log('Transfer registry matched both providers at block',block.number);
