// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {SSTORE2} from "./SSTORE2.sol";

/// @title YappersArtStore
/// @notice Holds compressed copies of the site PNG layers in SSTORE2 chunks.
/// @dev Layer ids: 0 bg, 1 aura, 2 wearable, 3 base, 4 outfits, 5 shoes, 6 expressions, 7 headwear,
///      8 original 3D GLB models, 9 onchain 3D viewer script.
///      Outfit colorways use colorway 0-4; every other layer uses colorway 0.
contract YappersArtStore {
    address public owner;
    bool public frozen;

    mapping(bytes32 => address[]) private _chunks;
    mapping(bytes32 => uint256) public imageBytes;

    error NotOwner();
    error Frozen();
    error EmptyImage();
    error UnknownImage();

    event ImageWritten(uint8 indexed layer, uint8 indexed traitIndex, uint8 indexed colorway, uint256 byteLength, uint256 chunkCount);
    event ArtFrozen();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    function imageKey(uint8 layer, uint8 traitIndex, uint8 colorway) public pure returns (bytes32) {
        return keccak256(abi.encodePacked(layer, traitIndex, colorway));
    }

    function chunkCount(uint8 layer, uint8 traitIndex, uint8 colorway) external view returns (uint256) {
        return _chunks[imageKey(layer, traitIndex, colorway)].length;
    }

    function hasImage(uint8 layer, uint8 traitIndex, uint8 colorway) public view returns (bool) {
        return _chunks[imageKey(layer, traitIndex, colorway)].length > 0;
    }

    function writeImage(uint8 layer, uint8 traitIndex, uint8 colorway, bytes calldata data) external onlyOwner {
        if (frozen) revert Frozen();
        if (data.length == 0) revert EmptyImage();

        bytes32 key = imageKey(layer, traitIndex, colorway);
        delete _chunks[key];

        uint256 offset = 0;
        uint256 count = 0;
        while (offset < data.length) {
            uint256 len = data.length - offset;
            if (len > SSTORE2.MAX_CHUNK) len = SSTORE2.MAX_CHUNK;
            _chunks[key].push(SSTORE2.write(data[offset:offset + len]));
            offset += len;
            count += 1;
        }

        imageBytes[key] = data.length;
        emit ImageWritten(layer, traitIndex, colorway, data.length, count);
    }

    function freeze() external onlyOwner {
        frozen = true;
        emit ArtFrozen();
    }

    function readImage(uint8 layer, uint8 traitIndex, uint8 colorway) external view returns (bytes memory out) {
        bytes32 key = imageKey(layer, traitIndex, colorway);
        address[] storage ptrs = _chunks[key];
        uint256 n = ptrs.length;
        if (n == 0) revert UnknownImage();

        uint256 total = imageBytes[key];
        out = new bytes(total);
        uint256 written = 0;
        for (uint256 i = 0; i < n; i++) {
            bytes memory chunk = SSTORE2.read(ptrs[i]);
            uint256 len = chunk.length;
            assembly {
                let src := add(chunk, 32)
                let dst := add(add(out, 32), written)
                let off := 0
                for {} lt(add(off, 32), len) { off := add(off, 32) } {
                    mstore(add(dst, off), mload(add(src, off)))
                }
                for {} lt(off, len) { off := add(off, 1) } {
                    mstore8(add(dst, off), shr(248, mload(add(src, off))))
                }
            }
            written += len;
        }
    }
}
