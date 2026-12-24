// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {SSTORE2} from "./SSTORE2.sol";

/// @title YappersArtStore
/// @notice Holds compressed copies of the site PNG layers in SSTORE2 chunks.
/// @dev Layer ids: 0 bg, 1 aura, 2 wearable, 3 base, 4 outfits, 5 shoes, 6 expressions, 7 headwear,
///      8-10 reserved (retired), 11 packed player parts, 12 lossless 3D expressions.
///      Outfit colorways use colorway 0-4; every other layer uses colorway 0.
contract YappersArtStore {
    address public owner;
    bool public frozen;

    struct Asset {
        uint8 layer;
        uint8 traitIndex;
        uint8 colorway;
        bytes data;
    }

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
        _writeImage(layer, traitIndex, colorway, data);
    }

    /// @notice Write multiple assets atomically. Readback and freeze remain separate.
    function writeBatch(Asset[] calldata items) external onlyOwner {
        if (frozen) revert Frozen();
        if (items.length == 0) revert EmptyImage();
        for (uint256 i; i < items.length; ++i) {
            Asset calldata item = items[i];
            _writeImage(item.layer, item.traitIndex, item.colorway, item.data);
        }
    }

    function _writeImage(uint8 layer, uint8 traitIndex, uint8 colorway, bytes calldata data) private {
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
            address ptr = ptrs[i];
            uint256 len = ptr.code.length;
            if (len <= 1 || len - 1 > total - written) revert UnknownImage();
            --len; // SSTORE2 prepends one STOP byte.
            assembly ("memory-safe") {
                extcodecopy(ptr, add(add(out,32),written), 1, len)
            }
            written += len;
        }
    }
}
