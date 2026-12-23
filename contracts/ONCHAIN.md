# Onchain Wrapped

Production is closed. Run forge test, node scripts/check-combinations.mjs and node scripts/rehearse.mjs from the repo root. The latter uses ephemeral local Anvil, isolated D1 and OAuth fixtures. Its unsigned.json contains constructor templates, not wallet-ready transactions. Verify chain, owner and signer before deployment. Verify the renderer and read back every image before considering any freeze. Opening mint is separate.

Bit 63 is an S+ flag signed by the server (620 points or higher). Only flagged tokens get animation_url. Layer 10 stores a WebGL relief, not GLB. Layer 8/9 are not part of this plan. Validate high gas eth_call compatibility before launch.

`tokenURI(tokenId)` ignores the hosted `baseURI`. After `setRenderer`, it returns `data:application/json;base64,<json>` with `name`, `description`, `image`, and decoded `attributes`. The image is `data:image/svg+xml;base64,<svg>`. The SVG composites the equipped PNG layers as `data:image/png;base64,...`.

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

The unsigned rehearsal includes 230 PNG files (1,475,130 bytes) and one relief script. Each is stored through SSTORE2. Never replace the 34-network manifest with an older build. No collection cap.
