// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Base64
/// @notice Encoder used for onchain JSON, SVG, and PNG data URIs.
library Base64 {
    bytes internal constant TABLE = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

    function encode(bytes memory data) internal pure returns (string memory) {
        if (data.length == 0) return "";

        bytes memory table = TABLE;
        uint256 encodedLen = 4 * ((data.length + 2) / 3);
        bytes memory result = new bytes(encodedLen);

        // Read groups from the low three bytes. Mask unused tail bytes.
        assembly ("memory-safe") {
            let alphabet := add(table,1)
            let out := add(result,32)
            let end := add(data,mload(data))
            for { let cursor := data } lt(cursor,end) {} {
                cursor := add(cursor,3)
                let x := mload(cursor)
                if gt(cursor,end) { x := and(x,shl(mul(8,sub(cursor,end)),not(0))) }
                mstore8(out,mload(add(alphabet,and(shr(18,x),63))))
                mstore8(add(out,1),mload(add(alphabet,and(shr(12,x),63))))
                mstore8(add(out,2),mload(add(alphabet,and(shr(6,x),63))))
                mstore8(add(out,3),mload(add(alphabet,and(x,63))))
                out := add(out,4)
            }
            switch mod(mload(data),3)
            case 1 { mstore8(sub(out,2),61) mstore8(sub(out,1),61) }
            case 2 { mstore8(sub(out,1),61) }
        }

        return string(result);
    }
}
