# Onchain Wrapped (`@Wrapped_2026`)

Interactive **Discord Checkpoint x OpenSea 2026** identity card builder, 2.5D / interactive WebGL viewer, and EIP-191 verified free-mint platform hosted on Cloudflare Pages, with D1 and KV.

Live app: [onchainwrapped.pages.dev](https://onchainwrapped.pages.dev) · X: [@Wrapped_2026](https://x.com/Wrapped_2026)

## Collection

- **Metadata on Ethereum.** Both versions return a Base64 JSON tokenURI with nine decoded traits. The full version embeds the media. The compact version commits to each immutable IPFS directory and depends on continued pinning. See [deployment choices](contracts/ONCHAIN.md).
- **Artwork.** Art stays the existing layered PNG character art. Onchain rendering composites those same layers.
- **Free mint.** Mint price is **0.00 ETH**. Network gas still applies when minting opens.
- **Mint status.** Mint is **closed** until the contract is deployed later.
- **Profile data.** Connect Discord first, then a wallet. No checkpoint uploads. Only wearable unlocks and a combined point value are persisted under an opaque lookup key.
- **Preview.** [`/onchain-preview.html`](https://onchainwrapped.pages.dev/onchain-preview.html) shows site art, the onchain image, and the 3D model for the same packed traits.

## Architecture

- **Frontend** — 2.5D for all characters. Only S+ (620 points or the signed flag after mint) has a draggable 3D view with Idle and Victory. The site uses articulated geometry, a curved expression texture and the original backgrounds and auras. The local S+ sample uses the same articulated stage with embedded textures.
- **API & Edge Worker (`functions/api/[[path]].js`, `lib/core.mjs`)**:
  - Discord OAuth2 verification + first-verification snapshot lock.
  - Multi-chain on-chain & follower aggregation powering weighted rarity tiers (`Poor` -> `Degen` -> `Holder` -> `Whale` -> `S+ Onchain God`).
  - Checkpoint uploads are disabled. The sharing action exports a square image of the art only.
  - Cloudflare D1 (`MINT_DB`) & KV (`YAPPERS_KV`) persistence + fail-closed Web3 mint gate until `CONTRACT_ADDRESS`, `MINT_SIGNER_PRIVATE_KEY`, and `MINT_DB` are configured.
- **Smart Contract (`contracts/DiscordYappers2026.sol`, `test/DiscordYappers2026.t.sol`)**: ERC-721 with compact uint64 packed trait encoding and EIP-191 mint voucher verification. The compact alternative in `contracts/OnchainWrappedCompact.sol` also signs a media root. Both start closed.
- **Hosting**: Cloudflare Pages.

## Security & Open-Source Model

- **Zero secrets committed**: All API tokens, OAuth secrets, session secrets, and EIP-191 signer private keys live exclusively in `.env` (git-ignored) or Cloudflare Pages encrypted environment variables.
- **Configuration template**: Copy [`.env.example`](./.env.example) for local development.
- **Never commit**: `.env*`, `data/`, `artifacts/`, `.wrangler/`, or deployment logs.

## Local Development

```bash
npm ci
npm run build:media
npm run build:ui
cp .env.example .env
# Fill in DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, SESSION_SECRET and a separate development ACCOUNT_KEY.
node server.mjs
```

### Cloudflare Pages Setup

1. Create D1 database and apply schema:
   ```bash
   npx wrangler d1 execute discord-yappers-2026-mints --remote --file=mint-schema.sql
   ```
2. Configure bindings in `wrangler.jsonc` (`MINT_DB`, `YAPPERS_KV`) and set secrets with `wrangler pages secret put`:
   - `DISCORD_CLIENT_ID`
   - `DISCORD_CLIENT_SECRET`
   - `SESSION_SECRET`
   - `ACCOUNT_KEY` (32 random bytes as 64 hex digits, in a secret store, stable for the collection lifetime)
   - `OPENSEA_API_KEY` (NFT trade history)
   - `MINT_SIGNER_PRIVATE_KEY` (only when enabling live contract minting)
3. Build the verified media from the source art with Node 24. Keep the production bindings of each project separate. The primary site proxies API requests to the backend. Use the corresponding project configuration for each upload.
   ```bash
   npm ci
   npm run build:media
   npx wrangler pages deploy public --project-name discord-yappers-2026
   npx wrangler pages deploy public --project-name onchainwrapped
   ```

Before launch, `node scripts/check-closed-site.mjs` checks the closed state, both Discord callbacks and published file hashes on the two hosts. Run this only before the collection is deployed.

### Privacy and local validation

See [identity boundaries](contracts/ONCHAIN.md#identity-boundaries). The first eligible check locks the items that Discord unlocks. Individual Discord names, dates, servers, connections, tags and IDs are not stored in the unlock record, receipt, public artwork or metadata. The ERC-721 wallet and transactions remain public. A receipt is restored from the connected mint wallet, independently of the login.

### Smart Contract Tests (Foundry)

Run `npm run test:rehearsal` with Node 24, local Foundry tools and Chrome installed. This exercises both closed deployment plans and their local mint cycles. Run `npm run quote:eth` afterwards for a read-only Ethereum estimate. Rebuild with `npm run build:media` after every clean checkout before using the API or directly invoking Wrangler. Review [launch prerequisites](contracts/ONCHAIN.md) before choosing a version.


```bash
forge test
node scripts/check-privacy.mjs
node scripts/check-networks.mjs
node scripts/check-combinations.mjs
node scripts/rehearse.mjs
```

## X and sharing

The public profile is [@Wrapped_2026](https://x.com/Wrapped_2026). The homepage and link preview use the main Pages domain. Sharing opens a draft with public copy only. The downloadable character PNG must be attached by the user. No X sign-in, tracking widget or upload runs on the site.

Use `npm run build:social` to regenerate the 1200 × 630 card from the homepage art. Run `npm run test:social` locally or `npm run test:social -- --live` after a Pages release. The browser checks intercept X navigation, wallet and session calls and never send a post.

## S+ 3D checks

Run `npm ci`, `npm run build:stage` and `npm run test:stage` with Chrome installed. Set `BROWSER_CHANNEL` to choose another installed Chromium channel. Use `npm run test:stage -- --live` to verify the deployed site with intercepted Discord, wallet and receipt fixtures. The browser checks include all 164 selections across nine groups (159 visual states plus five empty slots), visibility at 619 and 620 points, previously issued flags, touch drag, animation, switching back to 2.5D and disabled mint. Report files stay in the ignored artifacts directory. The test never signs or sends anything.

`studio/stage.mjs` is the site entry point. The separate offline study builds with `node studio/build.mjs`. Run `node studio/check-ui.mjs` and `node studio/verify.mjs` to check that study. Export the Mage using `node studio/export.mjs` and run `blender -b --factory-startup --python-exit-code 2 --python studio/skeletal.py` from the project root for the optional FBX conversion. The offline study, exported files, video and test fixtures are outside the Pages output. The S+ player is built from the same stage. Rebuild and verify the local token before releasing any new version.
