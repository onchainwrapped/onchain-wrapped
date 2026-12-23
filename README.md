# Onchain Wrapped (`@Wrapped_2026`)

Interactive **Discord Checkpoint x OpenSea 2026** identity card builder, 2.5D / interactive WebGL viewer, and EIP-191 verified free-mint platform hosted on Cloudflare Pages, with D1, KV, and Workers AI.

Live app: [onchainwrapped.pages.dev](https://onchainwrapped.pages.dev) · X: [@Wrapped_2026](https://x.com/Wrapped_2026)

## Collection

- **Fully onchain metadata.** The collection target is onchain metadata: `tokenURI` returns `data:application/json;base64` with the image embedded. A hosted `/api/metadata` URL is not the source of truth.
- **Artwork.** Art stays the existing layered PNG character art. Onchain rendering composites those same layers.
- **Free mint.** Mint price is **0.00 ETH**. Network gas still applies when minting opens.
- **Mint status.** Mint is **closed** until the contract is deployed later.
- **Profile data.** Discord connect and wallet connect pull the profile data. No upload is required.
- **Preview.** [`/onchain-preview.html`](https://onchainwrapped.pages.dev/onchain-preview.html) shows site art, the onchain image, and the 3D model for the same packed traits.

## Architecture

- **Frontend** — 2.5D for everyone, plus a draggable S+ volume generated from the selected PNG layers in public/volume-stage.js. The standalone HTML in the local token sample uses a smaller relief renderer. Neither is a collection of individually rigged 3D garments.
- **API & Edge Worker (`functions/api/[[path]].js`, `lib/core.mjs`)**:
  - Discord OAuth2 verification + first-verification snapshot lock.
  - Multi-chain on-chain & follower aggregation powering weighted rarity tiers (`Poor` -> `Degen` -> `Holder` -> `Whale` -> `S+ Onchain God`).
  - Cloudflare Workers AI OCR fallback (`env.AI`) for Checkpoint card verification.
  - Cloudflare D1 (`MINT_DB`) & KV (`YAPPERS_KV`) persistence + fail-closed Web3 mint gate until `CONTRACT_ADDRESS`, `MINT_SIGNER_PRIVATE_KEY`, and `MINT_DB` are configured.
- **Smart Contract (`contracts/DiscordYappers2026.sol`, `test/DiscordYappers2026.t.sol`)**: ERC-721 with compact uint64 packed trait encoding and EIP-191 mint voucher verification. Collection metadata is intended to be fully onchain once the contract is deployed.
- **Optional Discord Companion (`bot/import-bot.mjs`)**: Lightweight Node 24 WebSocket listener for Checkpoint share ingestion.
- **Hosting**: Cloudflare Pages.

## Security & Open-Source Model

- **Zero secrets committed**: All API tokens, OAuth secrets, session secrets, and EIP-191 signer private keys live exclusively in `.env` (git-ignored) or Cloudflare Pages encrypted environment variables.
- **Configuration template**: Copy [`.env.example`](./.env.example) for local development.
- **Never commit**: `.env*`, `data/`, `artifacts/`, `.wrangler/`, or deployment logs.

## Local Development

```bash
npm install
cp .env.example .env
# Fill in DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, SESSION_SECRET, etc.
node server.mjs
```

### Cloudflare Pages Setup

1. Create D1 database and apply schema:
   ```bash
   npx wrangler d1 execute discord-yappers-2026-mints --remote --file=mint-schema.sql
   ```
2. Configure bindings in `wrangler.jsonc` (`MINT_DB`, `YAPPERS_KV`, `AI`) and set secrets with `wrangler pages secret put`:
   - `DISCORD_CLIENT_ID`
   - `DISCORD_CLIENT_SECRET`
   - `SESSION_SECRET`
   - `GEMINI_API_KEY` (optional fallback alongside `env.AI`)
   - `MINT_SIGNER_PRIVATE_KEY` (only when enabling live contract minting)
3. Deploy static assets + Pages Functions:
   ```bash
   npx wrangler pages deploy public --project-name discord-yappers-2026
   ```

### Smart Contract Tests (Foundry)

```bash
forge test
```
