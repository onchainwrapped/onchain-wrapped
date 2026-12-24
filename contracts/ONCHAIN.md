# Onchain Wrapped

## Fixed mint deadline

Both editions stop accepting new mints at **2026-12-31 23:59:00 UTC** (Unix second `1798761540`, exclusive). A transaction must be included in a block whose timestamp is earlier. A wallet submission or a voucher issued before the deadline cannot extend the window. No closing transaction or scheduled job is needed. Even the owner cannot reopen mint after the deadline. Existing tokens remain transferable and metadata stays available.

The site reads the clock from the session response and resynchronizes on resume. The API checks the contract's deadline and caps authorization expiry at the final eligible second. The closed prelaunch status is independent of this countdown. Use `npm run test:deadline` to exercise the cutoff with synthetic sessions in desktop and touch browsers.

## Ink creator release

Ink mainnet has chain ID 57073. The public application reads its current status from [the API](https://onchainwrapped.pages.dev/api/health). The free mint requires a signed pass. Each eligible Discord account and each wallet can mint once. There is no fixed supply cap.

The release uses [OnchainWrappedInk.sol](OnchainWrappedInk.sol), derived from the original ERC-721. The constructor takes the public authorization signer, an existing renderer and the royalty rate in basis points. It starts closed. The deployer is the owner. The fee recipient is independent of ownership.

| Setting | Value |
| --- | --- |
| Fee recipient | `0xE581661169Cb0D1cb676adC96bd3886CAe245A3E` |
| Constructor choices | 500 or 1,000 basis points, immutable once deployed |
| Transfer registry | `0xA000027A9B2802E1ddf7000061001e5c005A0000` |
| OpenSea SignedZone | `0x000056F7000000EcE9003ca63978907a00FFD100` |
| Validation | `validateTransfer(address,address,address,uint256)` · `0xcaee23ea` |
| Creator interface | `0xad0d7f6c` |

All three ERC-721 transfer paths consult the validator before changing ownership or approvals. The registry can allow direct holder transfers. A wallet transfer cannot establish whether a separate sale took place. Compatible marketplace orders use the [OpenSea creator fee mechanism](https://docs.opensea.io/docs/creator-fee-enforcement). ERC-2981 reports the recipient and amount. Confirm [eligibility and enforcement](https://docs.opensea.io/reference/get_creator_fee_enforcement), the zone and the required fee on the exact collection before opening. A successful fork simulation alone cannot establish that OpenSea has indexed the contract or paid a seller.

The owner can select a new nonzero validator with code, rotate the signer, change the renderer, or close mint. The owner of the art store can change stored media until explicitly frozen. This release does not freeze the store or transfer ownership. The image and S+ animation in each token URI are self-contained. The collection-level profile uses the public site for its logo and banner.

The public sources for the [art store](https://sourcify.dev/server/v2/contract/57073/0x6a182969A3dD7e7dE223FCd2027567C97B3a621c) and [renderer](https://sourcify.dev/server/v2/contract/57073/0x7FF6502641C3a97e99826B5A106D73e6298c73CB) match both creation and runtime bytecode on Ink. Neither address is the NFT contract.

## Verification

Use Node 24 and Foundry with Solidity 0.8.28. Install the browser needed by the tests. Run `npm ci` and `npm run test:ink`. This rebuilds the media and Pages functions, fetches the pinned registry code from two Ink providers, and runs an isolated rehearsal with disposable accounts, local D1 and a local EVM. The receipt exercise includes interrupted requests before and after broadcast, fee limits, independent checks on the old prefix and a denied opening. Use `OW_TEST_BPS=500` for the second fixture. The default fixture is 1,000. A fixture never selects the production rate.

Run `forge test --match-contract OnchainWrappedInkTest --fork-url https://rpc-gel.inkonchain.com` for the actual Ink registry's transfer checks on a local fork. The test impersonates the zone locally. It does not sign a marketplace order. Run `npm run quote:ink` to estimate a fresh deployment of 35 transactions and one separate opening. The real continuation costs less because it reuses existing data. Gas, operator fees and L1 data fees vary with each block.

## Recovery from the original release

1. Preserve the immutable release record and the first 27 receipts. They cover the art store, renderer, superseded NFT and 24 media batches. The superseded NFT must remain closed and empty. Never continue its original signing sequence.
2. Verify both providers, the public issuer, nonce, code, receipts and locked media digests. The next transaction creates the new collection with the existing renderer and the marketplace validator. Eight further transactions complete the 32 media batches. These nine actions send zero ETH to contracts and incur Ink network fees.
3. Read all 253 entries back and reproduce the five token URI proofs. Check both providers for the selected royalty recipient and amount, the creator interface and the active registry. Verify the new contract address and owner on OpenSea. Check the profile artwork, description, website, required fee and zone. Use the narrow collection-editing permission only and revoke temporary access after the edit.
4. Action 37 is the distinct owner call to open mint. Require the marketplace checks and owner approval. Keep the API closed through the receipt check. Set production variables `CONTRACT_ADDRESS`, `INK_RENDERER`, `INK_ROYALTY_BPS`, `MINT_MEDIA_MODE=onchain` and `MINT_ENABLED=true` only after the checks pass. Keep preview deployments closed and never expose the owner's key or voucher key.
5. Before opening, `node scripts/check-closed-site.mjs` checks the closed hosts. After activation, use `node scripts/check-closed-site.mjs --live <collection-address>` to verify the public configuration, anonymous refusal, callbacks and media. A real mint and marketplace display must be checked separately against an issued token.

A per-nonce intent and receipt journal keeps only public hashes and fees. Recovery verifies the same payload and fees on both RPC providers and stops if a receipt or sender has changed. Never send other transactions from this account during the release. The operator package is kept outside the repo. Its reviewed projection limit is 0.006 ETH including prior receipts. The onchain cost may change between a quote and inclusion. Signing sessions end on error.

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
