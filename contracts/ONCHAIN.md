# Onchain Wrapped

## Fixed mint deadline

Both editions stop accepting new mints at **2026-12-31 23:59:00 UTC** (Unix second `1798761540`, exclusive). A transaction must be included in a block whose timestamp is earlier. A wallet submission or a voucher issued before the deadline cannot extend the window. No closing transaction or scheduled job is needed. Even the owner cannot reopen mint after the deadline. Existing tokens remain transferable and metadata stays available.

The site reads the clock from the session response and resynchronizes on resume. The API checks the contract's deadline and caps authorization expiry at the final eligible second. The closed prelaunch status is independent of this countdown. Use `npm run test:deadline` to exercise the cutoff with synthetic sessions in desktop and touch browsers.

## Selected deployment on Ink

The site targets Ink mainnet, chain ID 57073. The full edition starts closed, with no collection supply cap. The constructor takes the public voucher signer returned by the two sites at /api/health. The deploying account becomes owner. Keep those roles separate. Leave the API disabled and the address blank until deployment and independent verification. Opening is a separate owner decision.

The plan creates YappersArtStore, YappersRenderer and DiscordYappers2026, writes 253 assets in 32 batches, then sets the renderer. Those 36 transactions have zero attached ETH and require network fees. They do not open mint or freeze the store. The owner can replace assets until the store is frozen and can change the selected renderer even after a store freeze. Check the final onchain contents and ownership before deciding on either action.

The JSON is a Base64 data URI. Its image is an SVG containing the equipped PNGs. The server-authorized S+ flag at bit 63 (at least 620 points) also enables an embedded HTML player in animation_url. It uses the articulated stage without external scripts. The alternate compact contract and IPFS tests are retained for comparison only. The Ink release needs no pinning provider.

## Preflight

Install dependencies with npm ci using Node 24. With Foundry and Chrome installed, run npm run test:ink. This builds the media, runs contract tests, and rehearses the API, wallet and deployment locally with isolated Anvil and D1. Two Ink endpoints are checked using temporary eth_call state overrides only. The browser checks the embedded media offline. Marketplace display still needs confirmation with a deployed address and a real token.

Use npm run quote:ink after a successful rehearsal. Fees are based on local execution receipts, both Ink endpoints, the L1 data fee oracle and operator fees. The opening estimate is separate. Fees may change. Retries, bridging and user transactions are excluded. Never put private keys into scripts, build outputs or command arguments. Run npm run build:media after a fresh checkout and before direct Wrangler use. Keep MINT_MEDIA_MODE=onchain.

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
