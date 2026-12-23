import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ethers } from "ethers";

const ROOT = process.cwd();
const RPC = process.env.PROOF_RPC || "http://127.0.0.1:18546";
import assert from "node:assert/strict";
assert.match(RPC, /^http:\/\/127\.0\.0\.1:\d+$/);
const provider = new ethers.JsonRpcProvider(RPC, 31337, { staticNetwork: true });
assert.equal(await provider.send("eth_chainId", []), "0x7a69");
assert.match(await provider.send("web3_clientVersion", []), /anvil/i);
const owner = await provider.getSigner(0);
const minter = ethers.Wallet.createRandom().connect(provider);
const signer = ethers.Wallet.createRandom().connect(provider);
await (await owner.sendTransaction({ to: minter.address, value: ethers.parseEther("10") })).wait();

const manifest = JSON.parse(readFileSync(join(ROOT, "onchain-art", "manifest.json"), "utf8"));
const artArt = JSON.parse(readFileSync(join(ROOT, "out/YappersArtStore.sol/YappersArtStore.json"), "utf8"));
const rendererArt = JSON.parse(readFileSync(join(ROOT, "out/YappersRenderer.sol/YappersRenderer.json"), "utf8"));
const nftArt = JSON.parse(readFileSync(join(ROOT, "out/DiscordYappers2026.sol/DiscordYappers2026.json"), "utf8"));

const art = await new ethers.ContractFactory(artArt.abi, artArt.bytecode.object, owner).deploy();
await art.waitForDeployment();
const renderer = await new ethers.ContractFactory(rendererArt.abi, rendererArt.bytecode.object, owner).deploy(await art.getAddress());
await renderer.waitForDeployment();
const nft = await new ethers.ContractFactory(nftArt.abi, nftArt.bytecode.object, owner).deploy(signer.address, "ignored-hosted-base/");
await nft.waitForDeployment();
await (await nft.setRenderer(await renderer.getAddress())).wait();
await (await nft.setMintOpen(true)).wait();

let gas = 0n, maxWrite=0n;
const compact=process.argv.includes('--compact');
let uploaded = 0;
const three = JSON.parse(readFileSync("onchain-art/3d/manifest.json"));
for (const img of [...manifest.images,...(compact?[{layerId:10,index:0,colorwayIndex:0,file:'../scripts/relief.js'}]:[...three.models,three.viewer])]) {
  const bytes = readFileSync(join(ROOT, "onchain-art", img.file));
  const receipt=await (await art.writeImage(img.layerId, img.index, img.colorwayIndex, bytes, {gasLimit: 3000000000n})).wait();
  gas+=receipt.gasUsed; if(receipt.gasUsed>maxWrite) maxWrite=receipt.gasUsed;
  uploaded += 1;
}

import {packTraitsUint64 as packTraits} from '../public/wallet.js';
const equipped = {
  bg: process.env.PROOF_BG || "base",
  base: "iridescent",
  colorway: "original",
  expressions: "freefall",
  outfits: "mage",
  headwear: "brain",
  shoes: "icarus",
  wearable: "mechwings",
  aura: "bubbles"
};
const packed = packTraits(equipped);
const passId = ethers.hexlify(ethers.randomBytes(32));
const deadline = BigInt((await provider.getBlock("latest")).timestamp + 600);
const chainId = (await provider.getNetwork()).chainId;
const payloadHash = ethers.solidityPackedKeccak256(
  ["uint256", "address", "address", "uint256", "uint256", "bytes32", "uint64", "uint256"],
  [chainId, await nft.getAddress(), minter.address, 2, await nft.minAccountAge(), passId, packed, deadline]
);
const signature = await signer.signMessage(ethers.getBytes(payloadHash));
await (await nft.connect(minter).freeMint(passId, packed, deadline, signature)).wait();

const t0 = Date.now();
console.log({uploaded,gas,maxWrite});
if(compact) console.log("read gas",await nft.tokenURI.estimateGas(1));
const uri = await nft.tokenURI(1,{gasLimit: 90000000000n});
assert.ok(uri.startsWith("data:application/json;base64,"));
const json = JSON.parse(Buffer.from(uri.slice("data:application/json;base64,".length), "base64").toString("utf8"));
const svg = Buffer.from(json.image.slice("data:image/svg+xml;base64,".length), "base64").toString("utf8");
const previewDir = join(ROOT, "onchain-art", "preview");
mkdirSync(previewDir, { recursive: true });
assert.ok(json.image.startsWith("data:image/svg+xml;base64,"));
assert.ok(svg.includes("data:image/png;base64,"));
assert.ok(json.animation_url.startsWith("data:text/html;base64,"));
assert.ok(!/https?:\/\//i.test(JSON.stringify(json)));
const html = Buffer.from(json.animation_url.split(",")[1],"base64").toString();
if(compact) {
  assert.ok(html.includes(json.image));
  assert.ok(html.includes(readFileSync("scripts/relief.js","utf8")));
} else {
assert.deepEqual(JSON.parse(html.match(/window\.YAPPER=\{traits:(.+?),models:/)[1]),equipped);
assert.ok(html.includes(readFileSync("onchain-art/3d/viewer.js","utf8")));
for(const i of [0,4]) assert.ok(html.includes(readFileSync("onchain-art/"+three.models[i].file).toString("base64")));
}
const dest=compact?join(previewDir,"compact"):join(ROOT,"public","proof");
mkdirSync(dest,{recursive:true});
writeFileSync(join(dest,"animation.html"),html);
writeFileSync(join(dest,"image.svg"),svg);
writeFileSync(join(dest,"metadata.json"),JSON.stringify({...json,image:"data:image/svg+xml;base64,…",animation_url:"data:text/html;base64,…"}));
writeFileSync(join(previewDir, "token-1.svg"), svg);
writeFileSync(join(previewDir, "token-1.html"), `<!doctype html><meta charset="utf-8"><title>Onchain tokenURI</title><body style="margin:0;background:#111;display:flex;justify-content:center"><img alt="token 1" src="token-1.svg" width="800" height="800"></body>`);

console.log(JSON.stringify({
  uploaded,
  uriPrefix: uri.slice(0, 40),
  uriLength: uri.length,
  hasHttp: /https?:\/\//i.test(uri),
  imagePrefix: json.image.slice(0, 32),
  svgHasPng: svg.includes("data:image/png;base64,"),
  pngEmbeds: (svg.match(/data:image\/png;base64,/g) || []).length,
  name: json.name,
  attributes: json.attributes,
  ms: Date.now() - t0,
  artBytes: manifest.totalBytes
}));
