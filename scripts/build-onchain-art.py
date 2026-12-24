#!/usr/bin/env python3
"""Regenerate compressed onchain PNG copies from public/assets.

Never writes under public/assets. Outfit colorways are pre-baked from the
original outfit PNGs using the same CSS filter stacks as the site canvas.
"""
from __future__ import annotations

import json
import math
import os
from io import BytesIO
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "public" / "assets"
OUT = ROOT / "onchain-art"
PNG_OUT = OUT / "png"

SIZE = 320
COLORS = 128

TRAIT_LISTS = {
    "bg": [
        "lab-chamber", "opensea-dark", "ethereum", "base", "polygon", "bnb",
        "arbitrum", "optimism", "avalanche", "scroll", "abstract", "apechain",
        "zora", "omnichain", "opensea-whale","sei","berachain","flow","soneium","shape","unichain","ronin","solana","gunz","hyperevm","somnia","monad","robinhood","animechain","megaeth","ink","stable","arc","elysium",
    ],
    "base": [
        "icy", "crimson", "chrome", "galactic", "forest", "midnight", "glacier",
        "orange", "purple", "red", "cobalt", "xray", "liquid", "butter", "iridescent",
    ],
    "colorway": ["original", "shadow", "dusk", "wildwood", "winter"],
    "expressions": [
        "chill", "crybaby", "bored", "lockedin", "smitten", "confused", "anxious",
        "sparkly", "rage", "sus", "spellbound", "cursed", "freefall", "possessed", "awkward",
    ],
    "outfits": [
        "baddie", "streamer", "camper", "trashcan", "athlete", "cowpoke", "goth",
        "astronaut", "traveler", "jester", "mage", "mech", "knight", "magical",
        "diamond", "whale", "cyberknight", "nitrosuit", "wumpusfit",
    ],
    "headwear": [
        "elven", "headphones", "piercings", "banana", "headband", "sunglasses", "cap",
        "leaf", "fire", "halo", "brain", "cone", "teddy", "crown", "ledger",
        "sailcrown", "diamondhalo", "lasereyes", "wumpusears",
    ],
    "shoes": [
        "sneakers", "socks", "wumpus", "bionic", "platforms", "boots", "kitty",
        "skates", "snow", "icarus", "clown", "heels", "ballet", "cyber",
    ],
    "wearable": [
        "angel", "stickers", "tote", "skateboard", "dragon", "takeout", "wizstaff",
        "wrench", "mechwings", "sword", "tail", "magstaff", "butterfly", "catpack",
        "orbshield", "trident", "ethhalos", "phoenix", "nitrobot",
    ],
    "aura": [
        "blaze", "blossom", "prism", "shock", "fated", "luster", "bubbles", "spooky",
        "cursed", "magnetic", "radioactive", "elemental", "shimmer", "witchy",
        "superchain", "openseapulse", "whalevault", "hyperdrive", "godlightning",
    ],
}

LAYER_IDS = {
    "bg": 0,
    "aura": 1,
    "wearable": 2,
    "base": 3,
    "outfits": 4,
    "shoes": 5,
    "expressions": 6,
    "headwear": 7,
}


def clamp(v: float) -> float:
    return 0.0 if v < 0.0 else 1.0 if v > 1.0 else v


def apply_matrix(r: float, g: float, b: float, m: list[float]) -> tuple[float, float, float]:
    return (
        clamp(m[0] * r + m[1] * g + m[2] * b),
        clamp(m[3] * r + m[4] * g + m[5] * b),
        clamp(m[6] * r + m[7] * g + m[8] * b),
    )


def brightness_m(amount: float) -> list[float]:
    return [amount, 0, 0, 0, amount, 0, 0, 0, amount]


def contrast_m(amount: float) -> tuple[list[float], float]:
    # CSS contrast: intercept = 0.5 - 0.5 * amount, applied after matrix.
    return [amount, 0, 0, 0, amount, 0, 0, 0, amount], 0.5 - 0.5 * amount


def saturate_m(amount: float) -> list[float]:
    return [
        0.213 + 0.787 * amount, 0.715 - 0.715 * amount, 0.072 - 0.072 * amount,
        0.213 - 0.213 * amount, 0.715 + 0.285 * amount, 0.072 - 0.072 * amount,
        0.213 - 0.213 * amount, 0.715 - 0.715 * amount, 0.072 + 0.928 * amount,
    ]


def hue_rotate_m(degrees: float) -> list[float]:
    angle = math.radians(degrees)
    c = math.cos(angle)
    s = math.sin(angle)
    return [
        0.213 + 0.787 * c - 0.213 * s, 0.715 - 0.715 * c - 0.715 * s, 0.072 - 0.072 * c + 0.928 * s,
        0.213 - 0.213 * c + 0.143 * s, 0.715 + 0.285 * c + 0.140 * s, 0.072 - 0.072 * c - 0.283 * s,
        0.213 - 0.213 * c - 0.787 * s, 0.715 - 0.715 * c + 0.715 * s, 0.072 + 0.928 * c + 0.072 * s,
    ]


FILTERS = {
    "original": [],
    "shadow": [("brightness", 0.76), ("hue-rotate", 195), ("saturate", 1.25)],
    "dusk": [("hue-rotate", 255), ("saturate", 1.35), ("brightness", 0.95)],
    "wildwood": [("hue-rotate", 95), ("saturate", 1.2), ("brightness", 0.90)],
    "winter": [("brightness", 1.35), ("saturate", 0.45), ("contrast", 1.06)],
}


def apply_filters(im: Image.Image, colorway: str) -> Image.Image:
    steps = FILTERS[colorway]
    if not steps:
        return im
    src = im.convert("RGBA")
    px = src.load()
    w, h = src.size
    out = Image.new("RGBA", (w, h))
    dest = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                dest[x, y] = (0, 0, 0, 0)
                continue
            rf, gf, bf = r / 255.0, g / 255.0, b / 255.0
            for kind, amount in steps:
                if kind == "brightness":
                    rf, gf, bf = apply_matrix(rf, gf, bf, brightness_m(amount))
                elif kind == "saturate":
                    rf, gf, bf = apply_matrix(rf, gf, bf, saturate_m(amount))
                elif kind == "hue-rotate":
                    rf, gf, bf = apply_matrix(rf, gf, bf, hue_rotate_m(amount))
                elif kind == "contrast":
                    matrix, intercept = contrast_m(amount)
                    rf, gf, bf = apply_matrix(rf, gf, bf, matrix)
                    rf, gf, bf = clamp(rf + intercept), clamp(gf + intercept), clamp(bf + intercept)
            dest[x, y] = (int(rf * 255 + 0.5), int(gf * 255 + 0.5), int(bf * 255 + 0.5), a)
    return out


def compress_png(im: Image.Image) -> bytes:
    rgba = im.convert("RGBA")
    if rgba.size != (SIZE, SIZE):
        rgba = rgba.resize((SIZE, SIZE), Image.Resampling.LANCZOS)
    quantized = rgba.quantize(colors=COLORS, method=Image.Quantize.FASTOCTREE)
    buf = BytesIO()
    quantized.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def write_png(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def main() -> None:
    if not SRC.is_dir():
        raise SystemExit("public/assets is missing")

    PNG_OUT.mkdir(parents=True, exist_ok=True)
    images = []
    total = 0

    for layer, ids in TRAIT_LISTS.items():
        if layer == "colorway":
            continue
        for index, trait_id in enumerate(ids):
            src = SRC / layer / f"{trait_id}.png"
            if layer == "bg" and index >= 15: src = ROOT / "public" / "networks" / f"{trait_id}.png"
            if not src.is_file():
                raise SystemExit(f"missing source layer {layer}/{trait_id}.png")
            original = Image.open(src)
            if layer == "outfits":
                for cw_index, colorway in enumerate(TRAIT_LISTS["colorway"]):
                    filtered = apply_filters(original, colorway)
                    data = compress_png(filtered)
                    rel = f"png/outfits/{trait_id}__{colorway}.png"
                    write_png(OUT / rel, data)
                    images.append({
                        "layer": layer,
                        "layerId": LAYER_IDS[layer],
                        "id": trait_id,
                        "index": index,
                        "colorway": colorway,
                        "colorwayIndex": cw_index,
                        "file": rel.replace("\\", "/"),
                        "bytes": len(data),
                    })
                    total += len(data)
            else:
                data = compress_png(original)
                rel = f"png/{layer}/{trait_id}.png"
                write_png(OUT / rel, data)
                images.append({
                    "layer": layer,
                    "layerId": LAYER_IDS[layer],
                    "id": trait_id,
                    "index": index,
                    "colorway": "original",
                    "colorwayIndex": 0,
                    "file": rel.replace("\\", "/"),
                    "bytes": len(data),
                })
                total += len(data)

    manifest = {
        "size": SIZE,
        "colors": COLORS,
        "source": "public/assets",
        "note": "Compressed copies only. public/assets is never modified.",
        "imageCount": len(images),
        "totalBytes": total,
        "images": images,
        "decode": {
            "base": "packed & 0x0f",
            "bg": "((packed >> 4) & 15) | ((packed >> 8) & 240)",
            "colorway": "(packed >> 8) & 15",
            "expressions": "(packed >> 16) & 0xff",
            "outfits": "(packed >> 24) & 0xff",
            "headwear": "(packed >> 32) & 0xff",
            "shoes": "(packed >> 40) & 0xff",
            "wearable": "(packed >> 48) & 0xff",
            "aura": "(packed >> 56) & 0x7f",
            "animated": "(packed >> 63) & 1",
        },
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"images={len(images)} totalBytes={total} size={SIZE} colors={COLORS}")


if __name__ == "__main__":
    main()
