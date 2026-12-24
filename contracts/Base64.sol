// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice RFC 4648 Base64 for large onchain media. Process one output word per loop.
library Base64 {
    // For top-level calls returning exactly one ABI string. Reserve its offset
    // word before allocating the encoded bytes. No second full-size copy.
    function returnEncoded(bytes memory data) internal pure {
        if (data.length == 0) {
            assembly ("memory-safe") { mstore(0,32) mstore(32,0) return(0,64) }
        }
        assembly ("memory-safe") { mstore(64,add(mload(64),32)) }
        string memory output = encode(data);
        assembly ("memory-safe") {
            let start := sub(output,32)
            mstore(start,32)
            return(start,add(64,and(add(mload(output),31),not(31))))
        }
    }

    function encode(bytes memory data) internal pure returns (string memory) {
        if (data.length == 0) return "";
        uint256 encodedLen = 4 * ((data.length + 2) / 3);
        bytes memory result = new bytes(encodedLen);
        assembly ("memory-safe") {
            // Read the low 24 bytes of each word. The final partial block is loaded
            // from the end of the input, so no read passes its allocated memory.
            let cursor := add(data,24)
            let end := add(cursor,mload(data))
            let out := add(result,32)
            for {} lt(cursor,end) { cursor := add(cursor,24) } {
                let nextWord := add(cursor,24)
                let x
                switch gt(nextWord,end)
                case 0 { x := mload(cursor) }
                default { x := shl(mul(8,sub(nextWord,end)),mload(add(data,mload(data)))) }
                x := and(x,0x0000000000000000ffffffffffffffffffffffffffffffffffffffffffffffff)
                // Split 192 packed bits into 32 independent 6-bit symbols.
                let hi := and(x,0x0000000000000000ffffffffffffffffffffffff000000000000000000000000)
                x := or(xor(x,hi),shl(32,hi))
                hi := and(x,0x00000000ffffffffffff00000000000000000000ffffffffffff000000000000)
                x := or(xor(x,hi),shl(16,hi))
                hi := and(x,0x0000ffffff0000000000ffffff0000000000ffffff0000000000ffffff000000)
                x := or(xor(x,hi),shl(8,hi))
                hi := and(x,0x00fff00000fff00000fff00000fff00000fff00000fff00000fff00000fff000)
                x := or(xor(x,hi),shl(4,hi))
                hi := and(x,0x0fc00fc00fc00fc00fc00fc00fc00fc00fc00fc00fc00fc00fc00fc00fc00fc0)
                x := or(xor(x,hi),shl(2,hi))
                // Per-byte threshold masks. The largest input lane is 63, so
                // these additions cannot carry across byte boundaries.
                let top := 0x8080808080808080808080808080808080808080808080808080808080808080
                let c := add(x,0x4141414141414141414141414141414141414141414141414141414141414141)
                c := add(c,mul(6,shr(7,and(top,add(x,0x6666666666666666666666666666666666666666666666666666666666666666)))))
                c := sub(c,mul(75,shr(7,and(top,add(x,0x4c4c4c4c4c4c4c4c4c4c4c4c4c4c4c4c4c4c4c4c4c4c4c4c4c4c4c4c4c4c4c4c)))))
                c := sub(c,mul(15,shr(7,and(top,add(x,0x4242424242424242424242424242424242424242424242424242424242424242)))))
                c := add(c,mul(3,shr(7,and(top,add(x,0x4141414141414141414141414141414141414141414141414141414141414141)))))
                mstore(out,c)
                out := add(out,32)
            }
            let finish := add(add(result,32),encodedLen)
            let last := sub(out,32)
            mstore(last,and(mload(last),shl(mul(8,sub(out,finish)),not(0))))
            switch mod(mload(data),3)
            case 1 { mstore8(sub(finish,2),61) mstore8(sub(finish,1),61) }
            case 2 { mstore8(sub(finish,1),61) }
        }
        return string(result);
    }
}
