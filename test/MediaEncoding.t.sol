// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Base64} from "../contracts/Base64.sol";
import {YappersArtStore} from "../contracts/YappersArtStore.sol";

interface TestVM {
    function expectRevert(bytes4) external;
    function prank(address) external;
}

contract MediaEncodingTest {
    TestVM private constant vm = TestVM(address(uint160(uint256(keccak256("hevm cheat code")))));
    bytes private constant ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

    // RFC 4648 reference. No shared logic with the bulk encoder.
    function reference64(bytes memory src) internal pure returns (bytes memory result) {
        result = new bytes((src.length + 2) / 3 * 4);
        uint256 p;
        for (uint256 i; i < src.length; i += 3) {
            uint256 n = uint256(uint8(src[i])) << 16;
            if (i + 1 < src.length) n |= uint256(uint8(src[i+1])) << 8;
            if (i + 2 < src.length) n |= uint256(uint8(src[i+2]));
            result[p++] = ALPHABET[n >> 18];
            result[p++] = ALPHABET[(n >> 12) & 63];
            result[p++] = i + 1 < src.length ? ALPHABET[(n >> 6) & 63] : bytes1("=");
            result[p++] = i + 2 < src.length ? ALPHABET[n & 63] : bytes1("=");
        }
    }

    function encodedReturn(bytes calldata data) external pure returns (string memory) {
        Base64.returnEncoded(data);
    }

    function testFuzzExactReturnIncludingPadding(bytes memory data) public view {
        (bool ok,bytes memory returned) = address(this).staticcall(abi.encodeCall(this.encodedReturn,(data)));
        assert(ok);
        assert(keccak256(returned) == keccak256(abi.encode(reference64(data))));
    }

    function testFuzzEncoderMatchesReference(bytes memory data) public pure {
        assert(keccak256(bytes(Base64.encode(data))) == keccak256(reference64(data)));
    }

    function testAllByteValuesAndTailLengths() public pure {
        bytes memory b = new bytes(307);
        for (uint256 i; i < b.length; ++i) b[i] = bytes1(uint8(i));
        for (uint256 n = 307; n >= 256; --n) {
            assembly ("memory-safe") { mstore(b,n) }
            assert(keccak256(bytes(Base64.encode(b))) == keccak256(reference64(b)));
        }
    }

    function testImageChunkEdgesAndOverwrite() public {
        YappersArtStore store = new YappersArtStore();
        uint256[6] memory lengths = [uint256(1), 24574, 24575, 24576, 49150, 33];
        for (uint256 i; i < lengths.length; ++i) {
            bytes memory input = new bytes(lengths[i]);
            input[0] = 0x61;
            input[input.length-1] = 0xab;
            if (input.length>24575) { input[24574]=0x12; input[24575]=0x7f; }
            store.writeImage(11,1,0,input);
            assert(store.chunkCount(11,1,0) == (input.length+24574)/24575);
            assert(keccak256(input)==keccak256(store.readImage(11,1,0)));
        }
    }

    function testEmptyMissingOwnerAndFreeze() public {
        YappersArtStore store = new YappersArtStore();
        vm.expectRevert(YappersArtStore.EmptyImage.selector);
        store.writeImage(11,0,0,"");
        vm.expectRevert(YappersArtStore.UnknownImage.selector);
        store.readImage(11,0,0);
        vm.prank(address(0x111));
        vm.expectRevert(YappersArtStore.NotOwner.selector);
        store.writeImage(11,0,0,"ignored");
        store.writeImage(11,0,0,"stable");
        store.freeze();
        vm.expectRevert(YappersArtStore.Frozen.selector);
        store.writeImage(11,0,0,"ignored");
        assert(keccak256(store.readImage(11,0,0))==keccak256("stable"));
    }
}
