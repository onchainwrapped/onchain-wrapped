#!/usr/bin/env node
/**
 * Local-only view path: start anvil on 127.0.0.1, deploy art + renderer + NFT,
 * mint one token, read tokenURI, then stop anvil.
 * Never talks to a public RPC.
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ethers } from "ethers";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ANVIL = process.env.ANVIL_PATH || "anvil";
const FORGE_OUT = join(ROOT, "out");
const PORT = 18545;
const RPC = `http://127.0.0.1:${PORT}`;

function loadArtifact(rel) {
  return JSON.parse(readFileSync(join(FORGE_OUT, rel), "utf8"));
}

function packTraits(equipped) {
  const lists = {
    bg: ["lab-chamber","opensea-dark","ethereum","base","polygon","bnb","arbitrum","optimism","avalanche","scroll","abstract","apechain","zora","omnichain","opensea-whale"],
    base: ["icy","crimson","chrome","galactic","forest","midnight","glacier","orange","purple","red","cobalt","xray","liquid","butter","iridescent"],
    colorway: ["original","shadow","dusk","wildwood","winter"],
    expressions: ["chill","crybaby","bored","lockedin","smitten","confused","anxious","sparkly","rage","sus","spellbound","cursed","freefall","possessed","awkward"],
    outfits: ["baddie","streamer","camper","trashcan","athlete","cowpoke","goth","astronaut","traveler","jester","mage","mech","knight","magical","diamond","whale","cyberknight","nitrosuit","wumpusfit","none"],
    headwear: ["elven","headphones","piercings","banana","headband","sunglasses","cap","leaf","fire","halo","brain","cone","teddy","crown","ledger","sailcrown","diamondhalo","lasereyes","wumpusears","none"],
    shoes: ["sneakers","socks","wumpus","bionic","platforms","boots","kitty","skates","snow","icarus","clown","heels","ballet","cyber","none"],
    wearable: ["angel","stickers","tote","skateboard","dragon","takeout","wizstaff","wrench","mechwings","sword","tail","magstaff","butterfly","catpack","orbshield","trident","ethhalos","phoenix","nitrobot","none"],
    aura: ["blaze","blossom","prism","shock","fated","luster","bubbles","spooky","cursed","magnetic","radioactive","elemental","shimmer","witchy","superchain","openseapulse","whalevault","hyperdrive","godlightning","none"]
  };
  const keys = ["base", "colorway", "expressions", "outfits", "headwear", "shoes", "wearable", "aura"];
  let packed = 0n;
  keys.forEach((k, idx) => {
    const i = Math.max(0, lists[k].indexOf(String(equipped[k] || "")));
    packed |= BigInt(i & 0xff) << BigInt(idx * 8);
  });
  packed |= BigInt(Math.max(0, lists.bg.indexOf(equipped.bg))) << 4n;
  return packed;
}

async function waitForRpc(provider, tries = 50) {
  for (let i = 0; i < tries; i++) {
    try {
      await provider.getBlockNumber();
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  throw new Error("anvil did not start");
}

async function main() {
  const manifestPath = join(ROOT, "onchain-art", "manifest.json");
  if (!existsSync(manifestPath)) throw new Error("run scripts/build-onchain-art.py first");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

  const anvil = spawn(ANVIL, ["--host", "127.0.0.1", "--port", String(PORT), "--chain-id", "31337"], {
    stdio: "ignore"
  });
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    try { anvil.kill(); } catch {}
    if (anvil.pid) {
      try { spawn("taskkill", ["/pid", String(anvil.pid), "/f", "/t"], { stdio: "ignore" }); } catch {}
    }
  };
  process.on("exit", stop);
  process.on("SIGINT", stop);

  try {
    const provider = new ethers.JsonRpcProvider(RPC, 31337, { staticNetwork: true, cacheTimeout: -1 });
    await waitForRpc(provider);
    console.error("anvil ready");
    const owner = await provider.getSigner(0);
    const minter = ethers.Wallet.createRandom().connect(provider);
    const signer = ethers.Wallet.createRandom().connect(provider);
    await (await owner.sendTransaction({ to: minter.address, value: ethers.parseEther("10") })).wait();

    const artArt = loadArtifact("YappersArtStore.sol/YappersArtStore.json");
    const rendererArt = loadArtifact("YappersRenderer.sol/YappersRenderer.json");
    const nftArt = loadArtifact("DiscordYappers2026.sol/DiscordYappers2026.json");

    const art = await new ethers.ContractFactory(artArt.abi, artArt.bytecode.object, owner).deploy();
    await art.waitForDeployment();
    const renderer = await new ethers.ContractFactory(rendererArt.abi, rendererArt.bytecode.object, owner).deploy(await art.getAddress());
    await renderer.waitForDeployment();
    const nft = await new ethers.ContractFactory(nftArt.abi, nftArt.bytecode.object, owner).deploy(
      5,
      signer.address,
      "ignored-hosted-base/"
    );
    await nft.waitForDeployment();
    await (await nft.setRenderer(await renderer.getAddress())).wait();
    await (await nft.setMintOpen(true)).wait();
    console.error("deployed", await nft.getAddress());

    let uploaded = 0;
    for (const img of manifest.images) {
      const bytes = readFileSync(join(ROOT, "onchain-art", img.file));
      const tx = await art.writeImage(img.layerId, img.index, img.colorwayIndex, bytes);
      await tx.wait();
      uploaded += 1;
      if (uploaded % 25 === 0 || uploaded === manifest.images.length) {
        console.error("uploaded", uploaded, "/", manifest.images.length);
      }
    }

    const equipped = {
      bg: "ethereum",
      base: "icy",
      colorway: "shadow",
      expressions: "chill",
      outfits: "mage",
      headwear: "halo",
      shoes: "sneakers",
      wearable: "sword",
      aura: "blaze"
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

    console.error("calling tokenURI");
    const t0 = Date.now();
    const uri = await nft.tokenURI(1, { gasLimit: 250_000_000 });
    console.error("tokenURI ms", Date.now() - t0, "len", uri.length);
    if (!uri.startsWith("data:application/json;base64,")) throw new Error("tokenURI prefix mismatch");
    if (/https?:\/\//i.test(uri)) throw new Error("tokenURI contains an http URL");
    const jsonB64 = uri.slice("data:application/json;base64,".length);
    const jsonBuf = Buffer.from(jsonB64, "base64");
    mkdirSync(join(ROOT, "onchain-art", "preview"), { recursive: true });
    writeFileSync(join(ROOT, "onchain-art", "preview", "token-1.uri.txt"), uri);
    writeFileSync(join(ROOT, "onchain-art", "preview", "token-1.decoded.bin"), jsonBuf);
    console.error("b64len", jsonB64.length, "decodedLen", jsonBuf.length, "decodedHead", jsonBuf.subarray(0, 80).toString("utf8"));
    const json = JSON.parse(jsonBuf.toString("utf8"));
    if (!json.name || !json.description || !json.image) throw new Error("metadata missing fields");
    if (!json.image.startsWith("data:image/svg+xml;base64,")) throw new Error("image is not an onchain svg");
    if (/https?:\/\//i.test(json.image)) throw new Error("image contains an http URL");
    const svg = Buffer.from(json.image.slice("data:image/svg+xml;base64,".length), "base64").toString("utf8");
    if (!svg.includes("data:image/png;base64,")) throw new Error("svg does not embed png layers");
    if (!svg.includes('clip-path="url(#head)"')) throw new Error("head overlay clip missing");

    const decoded = await renderer.decodeTraits(packed);
    const previewDir = join(ROOT, "onchain-art", "preview");
    mkdirSync(previewDir, { recursive: true });
    writeFileSync(join(previewDir, "token-1.svg"), svg);
    writeFileSync(join(previewDir, "token-1.json"), JSON.stringify({
      name: json.name,
      description: json.description,
      attributes: json.attributes,
      imagePrefix: json.image.slice(0, 40),
      uriPrefix: uri.slice(0, 40),
      uriLength: uri.length,
      svgLength: svg.length,
      packed: packed.toString(),
      decoded: {
        bg: Number(decoded.bg),
        base: Number(decoded.base),
        colorway: Number(decoded.colorway),
        expressions: Number(decoded.expressions),
        outfits: Number(decoded.outfits),
        headwear: Number(decoded.headwear),
        shoes: Number(decoded.shoes),
        wearable: Number(decoded.wearable),
        aura: Number(decoded.aura)
      }
    }, null, 2));

    const html = `<!doctype html><html><body style="margin:0;background:#111;display:flex;justify-content:center"><img alt="token 1" src="token-1.svg" width="800" height="800"/></body></html>`;
    writeFileSync(join(previewDir, "token-1.html"), html);

    console.log(JSON.stringify({
      ok: true,
      uriPrefix: uri.slice(0, 40),
      uriLength: uri.length,
      name: json.name,
      attributes: json.attributes,
      artBytes: manifest.totalBytes,
      svgHasPng: true,
      packed: packed.toString(),
      shaHint: createHash("sha256").update(uri).digest("hex").slice(0, 12)
    }));
  } finally {
    stop();
    await new Promise((r) => setTimeout(r, 400));
  }
}

main().catch((err) => {
  console.error(err && err.message ? err.message : err);
  process.exitCode = 1;
});
