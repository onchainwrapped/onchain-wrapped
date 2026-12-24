// Offline payload builder plus public read-only checks. Pass a public address only.
import {isAddress,formatEther} from 'ethers';
import {existsSync,writeFileSync as write,readFileSync as read} from 'node:fs';
import {makePlan,validate,check,digest} from './ink-plan.mjs';
import {publicReads,quote,accounts,publicCost} from './ink-network.mjs';
const owner=process.argv[2],dir='artifacts/ink-ready/full/';
check(process.argv.length===3&&isAddress(owner),'Pass only a public deployment address.');
const net=publicReads(),issuer=await net.issuer();
const plan=makePlan(owner,issuer),sha=validate(plan),file=dir+'release.json';
const proof=JSON.parse(read(dir+'rpc.json'));
check(proof.plan===plan.source&&proof.simulationOnly&&proof.readings.length===6&&proof.readings.every(t=>t.ok&&t.sha256===plan.samples[t.token-1]),'repeat the two read-only RPC tests');
if(existsSync(file))check(digest(read(file))===sha,'release already pinned, use the original folder');
const a=await accounts(plan,net,0);
const q=await quote(plan,net);
if(!existsSync(file))write(file,JSON.stringify(plan),{flag:'wx',flush:true});
const report={mode:'read-only',sha256:sha,transactions:plan.rows.length,assets:plan.assets.length,attachedValue:'0',balanceETH:formatEther(a.balance),
 enoughAtQuote:a.balance>=q.estimate,fees:publicCost(q)};
write(dir+'release-cost.json',JSON.stringify(report,null,2)+'\n');
console.log(report);
