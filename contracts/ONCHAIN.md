# Onchain Wrapped

## Fixed mint deadline

Both editions stop accepting new mints at **2026-12-31 23:59:00 UTC** (Unix second `1798761540`, exclusive). A transaction must be included in a block whose timestamp is earlier. A wallet submission or a voucher issued before the deadline cannot extend the window. No closing transaction or scheduled job is needed. Even the owner cannot reopen mint after the deadline. Existing tokens remain transferable and metadata stays available.

The site reads the clock from the session response and resynchronizes on resume. The API checks the contract's deadline and caps authorization expiry at the final eligible second. The closed prelaunch status is independent of this countdown. Use `npm run test:deadline` to exercise the cutoff with synthetic sessions in desktop and touch browsers.

## Deployment choices

Both alternatives target Ethereum mainnet (chain ID 1), start closed and have no collection supply cap. The constructor takes the public voucher signer address. The deploying account becomes owner. Confirm these are the intended roles. Opening via `setMintOpen(true)` is a separate owner decision. Leave the API disabled and the address blank before deployment. Deploy **one** edition only.

- **Compact V3** — `OnchainWrappedCompact`, one creation transaction. Its renderer is fixed. Each voucher binds the media root and each token commits to that directory. The JSON and nine attributes live on Ethereum. The image and S+ player live on IPFS. This requires ongoing storage. Losing all pins can make media unavailable even though the reference is immutable.
- **Full V2** — `YappersArtStore`, `YappersRenderer`, `DiscordYappers2026`, 32 batch writes and `setRenderer` for 36 transactions in this rehearsal. Its image is an SVG containing the equipped PNGs. Its S+ HTML is embedded too. No automatic freeze. The store is writable until frozen, and freezing it does not lock the NFT's owner-controlled renderer selection. Verify all reads, provider gas limits and response sizes before any freeze or opening.

Both return `data:application/json;base64`. Bit 63 is the server-authorized S+ flag (at least 620 points). Only S+ tokens have an `animation_url`. The interactive player shares the website's articulated stage and uses no external scripts. The compact files reproduce the full version's decoded media for identical packed traits. Neither edition is a live contract.

## Preflight

Install with `npm ci` on Node 24 and run `npm run test:rehearsal` with Foundry and Chrome available. This builds the local media, runs Solidity tests, builds the Pages bundle and uses isolated Anvil, D1, simulated Discord and IPFS, and desktop and mobile browser fixtures. The two unsigned plans contain placeholders. They are not signed payloads. Only local test accounts are used. `node scripts/prepare-compact.mjs --check` checks offline creation with a fixture and writes nothing. Only after choosing V3, pass the public voucher signer address instead of `--check` for a local unsigned review file. It omits fees, nonce and sender. Never pass a private key. `npm run quote:eth` reads current fee suggestions and spot rates and checks the local receipt totals and plan digests. Deployment totals exclude opening, user gas, storage and optional freezes.

Use `npm run build:media` before direct Wrangler use. An unexpected media digest must be investigated and the parity checks repeated before accepting any new build. Leave `MINT_MEDIA_MODE=onchain` for V2. V3 requires `MINT_MEDIA_MODE=ipfs`, the server-only `IPFS_PINATA_JWT` and a dedicated HTTPS origin in `IPFS_GATEWAY`. Never include secrets in Pages static assets.

After the rehearsal, `npm run test:ipfs` checks two fixed examples and reads all five rehearsal archives with an independent UnixFS exporter. A loopback gateway displays the actual files on desktop and touch viewports, with all outside requests blocked. Only after approval to upload public files and configuration of the pinning account, running `node scripts/check-ipfs-provider.mjs --pin-samples` will publish those public test artworks, verify the gateway through the real API code and save a separate provider report. It can incur storage charges. Never pass credentials on the command line. No user wallets or identities are used.

Before enabling V3, test a single image and a large S+ directory on the intended pinning account. The API sends a standard multipart upload and requires an exact UnixFS CIDv1 match. Gateway paths `/ipfs/<cid>/image.svg` and, for S+, `/ipfs/<cid>/player.html` must return identical bytes without redirects before a voucher is issued. Local tests use simulated provider responses. No public upload is part of this rehearsal. Verify quotas, gateway behavior and independent retention. Files may remain pinned even when a user declines a mint. Confirm marketplace support separately after deployment. No OpenSea listing has been tested.

## Trait decode

Packing matches `packTraitsUint64` in `public/wallet.js`:

- bytes: `base`, `colorway`, `expressions`, `outfits`, `headwear`, `shoes`, `wearable`, `aura`
- bg occupies the high nibbles of both the first and second bytes

Implemented decode:

- `base = packed & 0x0f`
- `bg = ((packed >> 4) & 0x0f) | ((packed >> 8) & 0xf0)`
- `colorway = (packed >> 8) & 0x0f`
- `expressions = (packed >> 16) & 0xff`
- `outfits = (packed >> 24) & 0xff`
- `headwear = (packed >> 32) & 0xff`
- `shoes = (packed >> 40) & 0xff`
- `wearable = (packed >> 48) & 0xff`
- `aura = (packed >> 56) & 0x7f`

`none` skips that layer. Composite order matches the site canvas: bg, aura, wearable, base, outfit, shoes, base head overlay clipped to the top 60.8%, expressions, headwear.

## Art storage

`scripts/build-onchain-art.py` reads `public/assets` and writes compressed 320px / 128-color PNG copies under `onchain-art/`. Outfit colorways are pre-baked from the original outfit PNGs. `public/assets` is not modified.

The full rehearsal includes 230 PNGs, 8 player sections (layer 11) and 15 lossless expression textures (layer 12). The art store uses SSTORE2. Preserve the 34-network manifest.

## Identity boundaries

The OAuth callback checks eligibility in memory. The first eligible unlock set is reduced to six bit masks and one combined point value. A keyed pseudonym identifies that record in KV. A separate 24-hour encrypted, authenticated HttpOnly cookie carries eligibility and the items. Change the session secret to invalidate sessions. Keep the collection's independent ACCOUNT_KEY stable and backed up securely. Changing it would break both the unlock lock and the one-use pass.

Each version signs a 32-byte collection-specific pass independently of the unlock key, with the chain, collection, minter, authorization version, minimum age, artwork and deadline bound to the signature. V3 also binds a 32-byte IPFS root. The age check is a responsibility of the authorized signer. The contract rejects numeric Discord IDs, reused passes and reused minter addresses. The public event contains only the minter, token ID and packed artwork. The public transaction input contains the pass, deadline, signature and artwork. Never use a handle, a raw account ID or a plain hash of it as a pass.

D1 mint_receipts stores the token number, a scoped wallet key, a transaction hash and the visual receipt. There is no Discord-to-token lookup in this table or in the account session. A user returns with the original wallet to retrieve the public receipt. The application prevents profile strings from reaching the image and metadata. It is not an anonymity service. A person who controls the collection secret and knows the original ID can derive pseudonyms. The Discord provider, public wallet, transaction history and deductions from rare traits are outside this guarantee.

The unsigned rehearsal is local. Neither a Pages release nor a source commit deploys a contract or opens mint. Use the new schema before enabling the API and never roll back to a server that writes raw account records.
