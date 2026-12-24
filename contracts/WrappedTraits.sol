// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// One visual vocabulary and packed format for both Ethereum editions.
abstract contract WrappedTraits {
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

    /// @notice Decode packedTraits using the same layout as public/wallet.js packTraitsUint64.
    /// @dev Low nibbles of bytes 0/1 are base/colorway. The two high nibbles form the
    /// background. Byte 7 holds a seven-bit aura and the server-signed S+ bit.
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
