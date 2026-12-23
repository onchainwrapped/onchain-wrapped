// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title SSTORE2
/// @notice Stores bytecode blobs behind STOP-prefixed contracts (max 24,575 data bytes).
/// @dev CREATE runs init code that RETURNs `0x00 || data` as the runtime bytecode.
library SSTORE2 {
    error WriteFailed();
    error ReadFailed();

    uint256 internal constant MAX_CHUNK = 24575;

    function write(bytes memory data) internal returns (address pointer) {
        uint256 length = data.length;
        if (length > MAX_CHUNK) revert WriteFailed();

        // 12-byte init: PUSH2 len+1, DUP1, PUSH1 12, PUSH1 0, CODECOPY, PUSH1 0, RETURN
        // Runtime: STOP || data
        bytes memory init = abi.encodePacked(
            hex"61",
            bytes2(uint16(length + 1)),
            hex"80600c6000396000f300",
            data
        );
        assembly {
            pointer := create(0, add(init, 32), mload(init))
        }
        if (pointer == address(0)) revert WriteFailed();
    }

    function read(address pointer) internal view returns (bytes memory data) {
        uint256 size;
        assembly {
            size := extcodesize(pointer)
        }
        if (size <= 1) revert ReadFailed();
        unchecked {
            size -= 1;
        }
        data = new bytes(size);
        assembly {
            extcodecopy(pointer, add(data, 32), 1, size)
        }
    }
}
