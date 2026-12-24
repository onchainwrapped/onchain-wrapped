// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {DiscordYappers2026} from "./DiscordYappers2026.sol";
import {WrappedTraits} from "./WrappedTraits.sol";
import {Base64} from "./Base64.sol";

/// @notice Single-transaction Ethereum deployment, initially closed. The JSON and
/// nine traits are onchain. Each mint permanently commits to a UnixFS directory
/// containing the rendered image and, exclusively for S+, the interactive player.
contract OnchainWrappedCompact is DiscordYappers2026, WrappedTraits {
    bytes internal constant ALPHABET = "abcdefghijklmnopqrstuvwxyz234567";
    mapping(uint256 => bytes32) public mediaRootOf;
    error MediaRequired();
    error FixedRenderer();

    constructor(address signer_) DiscordYappers2026(signer_, "") {
        renderer = address(this);
        emit RendererUpdated(address(this));
    }

    function authorizationVersion() public pure override returns (uint256) { return 3; }

    function setRenderer(address) external pure override { revert FixedRenderer(); }
    function setBaseURI(string calldata) external pure override { revert FixedRenderer(); }

    /// @dev The older signature did not bind a media root. Never accept it here.
    function freeMint(bytes32,uint64,uint256,bytes calldata) external pure override returns (uint256) {
        revert MediaRequired();
    }

    function freeMintWithMedia(
        bytes32 passId, uint64 packedTraits, uint256 deadline, bytes32 mediaRoot, bytes calldata signature
    ) external nonReentrant returns (uint256 tokenId) {
        if (mediaRoot == bytes32(0)) revert MediaRequired();
        tokenId = _issue(passId,packedTraits,deadline,signature,mediaRoot);
        mediaRootOf[tokenId] = mediaRoot;
    }

    /// @dev Multibase base32 lower case. CIDv1 + dag-pb + sha2-256 + 32-byte length.
    /// A raw file hash must never be substituted for the UnixFS directory digest.
    function _cid(bytes32 digest) private pure returns (string memory) {
        bytes memory data = abi.encodePacked(hex"01701220",digest);
        bytes memory result = new bytes(59);
        bytes memory alphabet = ALPHABET;
        result[0] = "b";
        uint256 accumulator;
        uint256 nbits;
        uint256 ptr = 1;
        for (uint256 i = 0; i < data.length; ++i) {
            accumulator = (accumulator << 8) | uint8(data[i]);
            nbits += 8;
            while (nbits >= 5) {
                nbits -= 5;
                result[ptr++] = alphabet[(accumulator >> nbits) & 31];
            }
        }
        if (nbits != 0) result[ptr] = alphabet[(accumulator << (5 - nbits)) & 31];
        return string(result);
    }

    function tokenURI(uint256 tokenId) external view override returns (string memory) {
        ownerOf(tokenId);
        uint64 packed = tokenTraits[tokenId];
        string memory root = string.concat("ipfs://",_cid(mediaRootOf[tokenId]));
        string memory animation = (packed >> 63) == 1
            ? string.concat(',"animation_url":"',root,'/player.html"')
            : "";
        string memory json = string.concat(
            '{"name":"Onchain Wrapped #',_toString(tokenId),
            '","description":"Onchain Wrapped. Traits on Ethereum. Artwork on IPFS.",',
            '"image":"',root,'/image.svg"',animation,
            ',"attributes":',_attributes(decodeTraits(packed)),'}'
        );
        return string.concat("data:application/json;base64,",Base64.encode(bytes(json)));
    }
}
