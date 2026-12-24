// Offline only. No RPC, provider, wallet, environment variables, pinning or broadcast.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {ContractFactory,ZeroAddress,getAddress,keccak256,getBytes,AbiCoder} from 'ethers';

const [arg,...rest]=process.argv.slice(2);
const check=arg==='--check';
if(rest.length||(!check&&!/^0x[0-9a-fA-F]{40}$/.test(arg??'')))throw Error('Pass --check or exactly one public voucher signer address.');
const signer=getAddress(check?'0x1111111111111111111111111111111111111111':arg);
assert.notEqual(signer,ZeroAddress);
const dir='artifacts/token3d-compact/';
const input=readFileSync(dir+'unsigned.json');
const plan=JSON.parse(input), proof=JSON.parse(readFileSync(dir+'verified.json'));
const digest=createHash('sha256').update(input).digest('hex');
assert.equal(digest,proof.manifest);
assert(proof.closed && proof.ipfs && plan.chain===1 && plan.open===false);
assert.equal(plan.transactions,1);assert.equal(proof.transactions,1);
assert.equal(plan.gas,proof.gas);assert(plan.gas<16000000);
assert.deepEqual(plan.configuration,[]);
assert.deepEqual(Object.keys(plan.contracts),['OnchainWrappedCompact']);
const entry=plan.contracts.OnchainWrappedCompact;
assert.deepEqual(entry.args,['$signer']);
const current=JSON.parse(readFileSync('out/OnchainWrappedCompact.sol/OnchainWrappedCompact.json'));
assert(current.bytecode.object===entry.bytecode,'Build changed. Repeat local verification.');
assert.deepEqual(current.abi,entry.abi);
const factory=new ContractFactory(entry.abi,entry.bytecode);
const {data,to,value}=await factory.getDeployTransaction(signer);
assert(to==null && (value??0n)===0n);
assert(data===entry.bytecode+AbiCoder.defaultAbiCoder().encode(['address'],[signer]).slice(2));
assert(getBytes(data).length<=49152);
const hash=keccak256(data);
if(check){
  console.log('Offline check OK. No transaction file created.',getBytes(data).length,'bytes');
}else{
  const filename=dir+'ethereum-unsigned-'+hash.slice(2,18)+'.json';
  const dataToReview={purpose:'Unsigned Ethereum contract creation. Sender becomes owner. Mint starts closed.',voucherSigner:signer,planSha256:digest,initCodeHash:hash,transaction:{chainId:'0x1',value:'0x0',data}};
  writeFileSync(filename,JSON.stringify(dataToReview,null,2)+'\n',{flag:'wx'});
  console.log('Unsigned file created locally. Review roles and re-estimate fees before any signing.',filename);
}
