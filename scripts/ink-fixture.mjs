// Assemble a disposable local history for testing recovery. Never export production
// data. The only difference in the legacy base build is the Solidity metadata tail.
// Both the creation and runtime hashes must still match the historical release.
import {readFileSync,mkdtempSync,writeFileSync} from 'node:fs';
import {join,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {check,makePlan,digest} from './ink-plan.mjs';
export const rehearsalDir=process.env.OW_TEST_BPS==='500'?'artifacts/ink-royalties/full-500/':'artifacts/ink-royalties/full/';
export function historyFixture(owner,issuer){
 const info=JSON.parse(readFileSync(rehearsalDir+'verified.json'));
 const input=readFileSync(rehearsalDir+'unsigned.json');
 check(info.manifest===digest(input)&&info.matrix?.count===364&&info.assets===253&&info.transactions===35&&info.closed,'creator run is incomplete');
 const build=JSON.parse(input);
 const code=JSON.parse(readFileSync('out/DiscordYappers2026.sol/DiscordYappers2026.json')).bytecode.object;
 const archiveTail='25a76a9fae8c5bb5e9c3b9e016efa8560f768d9363104d26e622bd06bde6569c64736f6c634300081c0033';
 build.contracts.DiscordYappers2026={bytecode:code.slice(0,-archiveTail.length)+archiveTail};
 delete build.contracts.OnchainWrappedInk;
 const gas=build.gasByAction;
 gas.DiscordYappers2026=1650360;gas.setRenderer=47260;
 build.gas+=gas.DiscordYappers2026+gas.setRenderer-gas.OnchainWrappedInk;
 delete gas.OnchainWrappedInk;
 build.transactions=36;
 build.configuration=['setRenderer(renderer)'];
 const dir=mkdtempSync(join(tmpdir(),'wrapped-fixture-'))+sep;
 const unsigned=JSON.stringify(build);
 writeFileSync(dir+'unsigned.json',unsigned,{flag:'wx'});
 writeFileSync(dir+'verified.json',JSON.stringify({...info,transactions:36,gas:build.gas,manifest:digest(unsigned)}),{flag:'wx'});
 return makePlan(owner,issuer,dir);
}
