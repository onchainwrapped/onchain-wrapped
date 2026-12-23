// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Base64} from "./Base64.sol";
import {YappersArtStore} from "./YappersArtStore.sol";

/// @title YappersRenderer
/// @notice Builds fully onchain tokenURI JSON whose image is an SVG composite of stored PNG layers.
contract YappersRenderer {
    YappersArtStore public immutable art;

    uint8 internal constant LAYER_BG = 0;
    uint8 internal constant LAYER_AURA = 1;
    uint8 internal constant LAYER_WEARABLE = 2;
    uint8 internal constant LAYER_BASE = 3;
    uint8 internal constant LAYER_OUTFITS = 4;
    uint8 internal constant LAYER_SHOES = 5;
    uint8 internal constant LAYER_EXPRESSIONS = 6;
    uint8 internal constant LAYER_HEADWEAR = 7;
    uint8 internal constant LAYER_MODEL = 8;
    uint8 internal constant LAYER_VIEWER = 9;
    uint8 internal constant MODEL_BASE = 0;

    uint8 internal constant OUTFIT_NONE = 19;
    uint8 internal constant HEADWEAR_NONE = 19;
    uint8 internal constant SHOES_NONE = 14;
    uint8 internal constant WEARABLE_NONE = 19;
    uint8 internal constant AURA_NONE = 19;
    uint8 internal constant BASE_FALLBACK = 14; // iridescent

    struct Traits {
        uint8 bg;
        uint8 base;
        uint8 colorway;
        uint8 expressions;
        uint8 outfits;
        uint8 headwear;
        uint8 shoes;
        uint8 wearable;
        uint8 aura;
    }

    constructor(address artStore) {
        art = YappersArtStore(artStore);
    }

    /// @notice Decode packedTraits using the same layout as public/wallet.js packTraitsUint64.
    /// @dev Bytes 0-7 of the uint64 are written first for
    ///      base, colorway, expressions, outfits, headwear, shoes, wearable, aura.
    ///      Then bgIndex is OR-ed at bit 4, which occupies the unused high nibble of the base byte
    ///      because every base index is < 16. Decode:
    ///        base      = packed & 0x0f
    ///        bg        = (packed >> 4) & 0x0f
    ///        colorway  = (packed >> 8)  & 0xff
    ///        expressions = (packed >> 16) & 0xff
    ///        outfits   = (packed >> 24) & 0xff
    ///        headwear  = (packed >> 32) & 0xff
    ///        shoes     = (packed >> 40) & 0xff
    ///        wearable  = (packed >> 48) & 0xff
    ///        aura      = (packed >> 56) & 0xff
    function decodeTraits(uint64 packed) public pure returns (Traits memory t) {
        uint8 baseByte = uint8(packed);
        t.base = baseByte & 0x0f;
        t.bg = (baseByte >> 4) | (uint8(packed >> 8) & 0xf0);
        t.colorway = uint8(packed >> 8) & 15;
        t.expressions = uint8(packed >> 16);
        t.outfits = uint8(packed >> 24);
        t.headwear = uint8(packed >> 32);
        t.shoes = uint8(packed >> 40);
        t.wearable = uint8(packed >> 48);
        t.aura = uint8(packed >> 56) & 127;
    }

    function tokenURI(uint256 tokenId, uint64 packed) external view returns (string memory) {
        Traits memory t = decodeTraits(packed);
        string memory svg = renderSVG(t);
        string memory image = string.concat("data:image/svg+xml;base64,", Base64.encode(bytes(svg)));
        string memory animation = (packed >> 63) == 1 ? _animation(t, image) : "";
        string memory json = string.concat(
            '{"name":"Onchain Wrapped #',
            _toString(tokenId),
            '","description":"Fully onchain Onchain Wrapped, composited from the original layered PNG artwork.",',
            '"image":"',
            image,
            bytes(animation).length == 0 ? "" : string.concat('","animation_url":"', animation),
            '","attributes":',
            _attributes(t),
            "}"
        );
        return string.concat("data:application/json;base64,", Base64.encode(bytes(json)));
    }

    function renderSVG(Traits memory t) public view returns (string memory) {
        bytes memory svg = bytes(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">'
            '<rect width="800" height="800" fill="#090d1a"/>'
        );

        if (t.bg < 34 && art.hasImage(LAYER_BG, t.bg, 0)) {
            svg = bytes.concat(svg, _image(LAYER_BG, t.bg, 0, "0", "0", "800", "800", false));
        } else {
            svg = bytes.concat(svg, '<rect width="800" height="800" fill="#bfb2f3"/>');
        }

        svg = bytes.concat(
            svg,
            '<defs><radialGradient id="g" cx="400" cy="718" r="145" gradientUnits="userSpaceOnUse">'
            '<stop offset="0" stop-color="#090512" stop-opacity="0.56"/>'
            '<stop offset="1" stop-color="#090512" stop-opacity="0"/>'
            '</radialGradient>'
            '<clipPath id="head"><rect x="60" y="70" width="680" height="413.44"/></clipPath>'
            "</defs>"
            '<ellipse cx="400" cy="718" rx="145" ry="24" fill="url(#g)"/>'
        );

        svg = _maybeLayer(svg, LAYER_AURA, t.aura, 0, t.aura != AURA_NONE && t.aura < 19, false);

        svg = _maybeLayer(svg, LAYER_WEARABLE, t.wearable, 0, t.wearable != WEARABLE_NONE && t.wearable < 19, false);

        uint8 baseIndex = t.base < 15 ? t.base : BASE_FALLBACK;
        svg = _maybeLayer(svg, LAYER_BASE, baseIndex, 0, true, false);

        uint8 cw = t.colorway < 5 ? t.colorway : 0;
        svg = _maybeLayer(svg, LAYER_OUTFITS, t.outfits, cw, t.outfits != OUTFIT_NONE && t.outfits < 19, false);

        svg = _maybeLayer(svg, LAYER_SHOES, t.shoes, 0, t.shoes != SHOES_NONE && t.shoes < 14, false);

        svg = _maybeLayer(svg, LAYER_BASE, baseIndex, 0, true, true);

        svg = _maybeLayer(svg, LAYER_EXPRESSIONS, t.expressions, 0, t.expressions < 15, false);

        svg = _maybeLayer(svg, LAYER_HEADWEAR, t.headwear, 0, t.headwear != HEADWEAR_NONE && t.headwear < 19, false);

        svg = bytes.concat(svg, "</svg>");
        return string(svg);
    }

    function _maybeLayer(
        bytes memory svg,
        uint8 layer,
        uint8 traitIndex,
        uint8 colorway,
        bool include,
        bool headClip
    ) internal view returns (bytes memory) {
        if (!include) return svg;
        uint8 cw = colorway;
        if (!art.hasImage(layer, traitIndex, cw)) {
            if (cw != 0 && art.hasImage(layer, traitIndex, 0)) cw = 0;
            else return svg;
        }
        return bytes.concat(svg, _image(layer, traitIndex, cw, "60", "70", "680", "680", headClip));
    }

    function _image(
        uint8 layer,
        uint8 traitIndex,
        uint8 colorway,
        string memory x,
        string memory y,
        string memory w,
        string memory h,
        bool headClip
    ) internal view returns (bytes memory) {
        bytes memory png = art.readImage(layer, traitIndex, colorway);
        bytes memory tag = bytes.concat(
            '<image href="data:image/png;base64,',
            bytes(Base64.encode(png)),
            '" x="',
            bytes(x),
            '" y="',
            bytes(y),
            '" width="',
            bytes(w),
            '" height="',
            bytes(h),
            '"'
        );
        if (headClip) tag = bytes.concat(tag, ' clip-path="url(#head)"');
        return bytes.concat(tag, "/>");
    }

    function _attributes(Traits memory t) internal pure returns (string memory) {
        return string.concat(
            "[",
            _attr("Background", _bgName(t.bg)),
            ",",
            _attr("Base", _baseName(t.base < 15 ? t.base : BASE_FALLBACK)),
            ",",
            _attr("Colorway", _colorwayName(t.colorway < 5 ? t.colorway : 0)),
            ",",
            _attr("Expression", _expressionName(t.expressions < 15 ? t.expressions : 0)),
            ",",
            _attr("Outfit", _outfitName(t.outfits)),
            ",",
            _attr("Headwear", _headwearName(t.headwear)),
            ",",
            _attr("Shoes", _shoesName(t.shoes)),
            ",",
            _attr("Wearable", _wearableName(t.wearable)),
            ",",
            _attr("Aura", _auraName(t.aura)),
            "]"
        );
    }

    function _attr(string memory traitType, string memory value) internal pure returns (string memory) {
        return string.concat('{"trait_type":"', traitType, '","value":"', value, '"}');
    }

    function _bgName(uint8 i) internal pure returns (string memory) {
        if (i == 0) return "lab-chamber";
        if (i == 1) return "opensea-dark";
        if (i == 2) return "ethereum";
        if (i == 3) return "base";
        if (i == 4) return "polygon";
        if (i == 5) return "bnb";
        if (i == 6) return "arbitrum";
        if (i == 7) return "optimism";
        if (i == 8) return "avalanche";
        if (i == 9) return "scroll";
        if (i == 10) return "abstract";
        if (i == 11) return "apechain";
        if (i == 12) return "zora";
        if (i == 13) return "omnichain";
        if (i == 14) return "opensea-whale";
        if (i == 15) return "sei";
        if (i == 16) return "berachain";
        if (i == 17) return "flow";
        if (i == 18) return "soneium";
        if (i == 19) return "shape";
        if (i == 20) return "unichain";
        if (i == 21) return "ronin";
        if (i == 22) return "solana";
        if (i == 23) return "gunz";
        if (i == 24) return "hyperevm";
        if (i == 25) return "somnia";
        if (i == 26) return "monad";
        if (i == 27) return "robinhood";
        if (i == 28) return "animechain";
        if (i == 29) return "megaeth";
        if (i == 30) return "ink";
        if (i == 31) return "stable";
        if (i == 32) return "arc";
        if (i == 33) return "elysium";
        return "lab-chamber";
    }

    function _baseName(uint8 i) internal pure returns (string memory) {
        if (i == 0) return "icy";
        if (i == 1) return "crimson";
        if (i == 2) return "chrome";
        if (i == 3) return "galactic";
        if (i == 4) return "forest";
        if (i == 5) return "midnight";
        if (i == 6) return "glacier";
        if (i == 7) return "orange";
        if (i == 8) return "purple";
        if (i == 9) return "red";
        if (i == 10) return "cobalt";
        if (i == 11) return "xray";
        if (i == 12) return "liquid";
        if (i == 13) return "butter";
        return "iridescent";
    }

    function _colorwayName(uint8 i) internal pure returns (string memory) {
        if (i == 1) return "shadow";
        if (i == 2) return "dusk";
        if (i == 3) return "wildwood";
        if (i == 4) return "winter";
        return "original";
    }

    function _expressionName(uint8 i) internal pure returns (string memory) {
        if (i == 0) return "chill";
        if (i == 1) return "crybaby";
        if (i == 2) return "bored";
        if (i == 3) return "lockedin";
        if (i == 4) return "smitten";
        if (i == 5) return "confused";
        if (i == 6) return "anxious";
        if (i == 7) return "sparkly";
        if (i == 8) return "rage";
        if (i == 9) return "sus";
        if (i == 10) return "spellbound";
        if (i == 11) return "cursed";
        if (i == 12) return "freefall";
        if (i == 13) return "possessed";
        return "awkward";
    }

    function _outfitName(uint8 i) internal pure returns (string memory) {
        if (i == 0) return "baddie";
        if (i == 1) return "streamer";
        if (i == 2) return "camper";
        if (i == 3) return "trashcan";
        if (i == 4) return "athlete";
        if (i == 5) return "cowpoke";
        if (i == 6) return "goth";
        if (i == 7) return "astronaut";
        if (i == 8) return "traveler";
        if (i == 9) return "jester";
        if (i == 10) return "mage";
        if (i == 11) return "mech";
        if (i == 12) return "knight";
        if (i == 13) return "magical";
        if (i == 14) return "diamond";
        if (i == 15) return "whale";
        if (i == 16) return "cyberknight";
        if (i == 17) return "nitrosuit";
        if (i == 18) return "wumpusfit";
        return "none";
    }

    function _headwearName(uint8 i) internal pure returns (string memory) {
        if (i == 0) return "elven";
        if (i == 1) return "headphones";
        if (i == 2) return "piercings";
        if (i == 3) return "banana";
        if (i == 4) return "headband";
        if (i == 5) return "sunglasses";
        if (i == 6) return "cap";
        if (i == 7) return "leaf";
        if (i == 8) return "fire";
        if (i == 9) return "halo";
        if (i == 10) return "brain";
        if (i == 11) return "cone";
        if (i == 12) return "teddy";
        if (i == 13) return "crown";
        if (i == 14) return "ledger";
        if (i == 15) return "sailcrown";
        if (i == 16) return "diamondhalo";
        if (i == 17) return "lasereyes";
        if (i == 18) return "wumpusears";
        return "none";
    }

    function _shoesName(uint8 i) internal pure returns (string memory) {
        if (i == 0) return "sneakers";
        if (i == 1) return "socks";
        if (i == 2) return "wumpus";
        if (i == 3) return "bionic";
        if (i == 4) return "platforms";
        if (i == 5) return "boots";
        if (i == 6) return "kitty";
        if (i == 7) return "skates";
        if (i == 8) return "snow";
        if (i == 9) return "icarus";
        if (i == 10) return "clown";
        if (i == 11) return "heels";
        if (i == 12) return "ballet";
        if (i == 13) return "cyber";
        return "none";
    }

    function _wearableName(uint8 i) internal pure returns (string memory) {
        if (i == 0) return "angel";
        if (i == 1) return "stickers";
        if (i == 2) return "tote";
        if (i == 3) return "skateboard";
        if (i == 4) return "dragon";
        if (i == 5) return "takeout";
        if (i == 6) return "wizstaff";
        if (i == 7) return "wrench";
        if (i == 8) return "mechwings";
        if (i == 9) return "sword";
        if (i == 10) return "tail";
        if (i == 11) return "magstaff";
        if (i == 12) return "butterfly";
        if (i == 13) return "catpack";
        if (i == 14) return "orbshield";
        if (i == 15) return "trident";
        if (i == 16) return "ethhalos";
        if (i == 17) return "phoenix";
        if (i == 18) return "nitrobot";
        return "none";
    }

    function _auraName(uint8 i) internal pure returns (string memory) {
        if (i == 0) return "blaze";
        if (i == 1) return "blossom";
        if (i == 2) return "prism";
        if (i == 3) return "shock";
        if (i == 4) return "fated";
        if (i == 5) return "luster";
        if (i == 6) return "bubbles";
        if (i == 7) return "spooky";
        if (i == 8) return "cursed";
        if (i == 9) return "magnetic";
        if (i == 10) return "radioactive";
        if (i == 11) return "elemental";
        if (i == 12) return "shimmer";
        if (i == 13) return "witchy";
        if (i == 14) return "superchain";
        if (i == 15) return "openseapulse";
        if (i == 16) return "whalevault";
        if (i == 17) return "hyperdrive";
        if (i == 18) return "godlightning";
        return "none";
    }

    function _animation(Traits memory t, string memory image) internal view returns (string memory) {
        // Compact edition: viewer at layer 10 reuses the exact rendered SVG.
        if (art.hasImage(10,0,0)) {
            bytes memory page = bytes.concat(
                '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#080d19}canvas{display:block;width:100vw;height:100vh;touch-action:none}</style><canvas></canvas><script>const image="',
                bytes(image),'";',art.readImage(10,0,0),'</script>'
            );
            return string.concat("data:text/html;base64,",Base64.encode(page));
        }
        if (!art.hasImage(LAYER_MODEL, MODEL_BASE, 0) || !art.hasImage(LAYER_VIEWER, 0, 0)) {
            return "";
        }

        bytes memory html = bytes.concat(
            '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#stage{margin:0;width:100%;height:100%;background:#04090f;overflow:hidden}canvas{display:block;width:100%;height:100%}</style></head><body><div id="stage"></div><script>window.YAPPER={traits:',
            bytes(_traitsJson(t)),
            ",models:{base:'",
            bytes(_modelDataUri(MODEL_BASE)),
            "'"
        );

        uint8 headModel = _headModelIndex(t.headwear);
        if (headModel != 255 && art.hasImage(LAYER_MODEL, headModel, 0)) {
            html = bytes.concat(html, ",head:'", bytes(_modelDataUri(headModel)), "'");
        }
        uint8 wearModel = _wearModelIndex(t.wearable);
        if (wearModel != 255 && art.hasImage(LAYER_MODEL, wearModel, 0)) {
            html = bytes.concat(html, ",wearable:'", bytes(_modelDataUri(wearModel)), "'");
        }

        html = bytes.concat(
            html,
            "}};</script><script>",
            art.readImage(LAYER_VIEWER, 0, 0),
            "</script></body></html>"
        );
        return string.concat("data:text/html;base64,", Base64.encode(html));
    }

    function _modelDataUri(uint8 modelIndex) internal view returns (string memory) {
        return string.concat(
            "data:model/gltf-binary;base64,",
            Base64.encode(art.readImage(LAYER_MODEL, modelIndex, 0))
        );
    }

    function _traitsJson(Traits memory t) internal pure returns (string memory) {
        return string.concat(
            '{"bg":"', _bgName(t.bg),
            '","base":"', _baseName(t.base < 15 ? t.base : BASE_FALLBACK),
            '","colorway":"', _colorwayName(t.colorway),
            '","expressions":"', _expressionName(t.expressions),
            '","outfits":"', _outfitName(t.outfits),
            '","shoes":"', _shoesName(t.shoes),
            '","headwear":"', _headwearName(t.headwear),
            '","wearable":"', _wearableName(t.wearable),
            '","aura":"', _auraName(t.aura),
            '"}'
        );
    }

    function _headModelIndex(uint8 headwear) internal pure returns (uint8) {
        if (headwear == 13) return 1;
        if (headwear == 15) return 2;
        return 255;
    }

    function _wearModelIndex(uint8 wearable) internal pure returns (uint8) {
        if (wearable == 4) return 3;
        if (wearable == 8) return 4;
        if (wearable == 15) return 5;
        if (wearable == 17) return 6;
        if (wearable == 9) return 7;
        return 255;
    }

    function _toString(uint256 value) internal pure returns (string memory) {
        if (value == 0) return "0";
        uint256 temp = value;
        uint256 digits;
        while (temp != 0) {
            digits++;
            temp /= 10;
        }
        bytes memory buffer = new bytes(digits);
        while (value != 0) {
            digits -= 1;
            buffer[digits] = bytes1(uint8(48 + (value % 10)));
            value /= 10;
        }
        return string(buffer);
    }
}
