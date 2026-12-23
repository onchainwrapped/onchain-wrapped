// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "../contracts/DiscordYappers2026.sol";

interface Vm {
    function addr(uint256 privateKey) external returns (address);
    function sign(uint256 privateKey, bytes32 digest) external returns (uint8 v, bytes32 r, bytes32 s);
    function prank(address msgSender) external;
    function warp(uint256 newTimestamp) external;
    function expectRevert(bytes4 revertData) external;
}

contract DiscordYappers2026Test {
    Vm constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    uint256 constant SIGNER_PK = 0xA11CE;
    DiscordYappers2026 nft;
    address signerAddr;

    function setUp() public {
        vm.warp(1798000000);
        signerAddr = vm.addr(SIGNER_PK);
        nft = new DiscordYappers2026(5, signerAddr, "https://yappers.vercel.app/api/metadata/");
    }

    function _signVoucher(address minter, uint256 discordId, uint64 traits, uint256 deadline) internal returns (bytes memory) {
        bytes32 payloadHash = keccak256(
            abi.encodePacked(block.chainid, address(nft), minter, discordId, traits, deadline)
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", payloadHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(SIGNER_PK, digest);
        return abi.encodePacked(r, s, v);
    }

    function testFreeMintWithValidVoucher() public {
        address alice = address(0xBEEF);
        uint256 discordId = 900000000000000001;
        uint64 traits = 0x0102030405060708;
        uint256 deadline = block.timestamp + 600;
        bytes memory sig = _signVoucher(alice, discordId, traits, deadline);

        vm.prank(alice);
        uint256 id = nft.freeMint(discordId, traits, deadline, sig);

        assert(id == 1);
        assert(nft.totalSupply() == 1);
        assert(nft.maxSupply() == 5);
        assert(nft.ownerOf(1) == alice);
        assert(nft.tokenDiscordId(1) == discordId);
        assert(nft.tokenTraits(1) == traits);
        assert(keccak256(bytes(nft.tokenURI(1))) == keccak256(bytes("https://yappers.vercel.app/api/metadata/1")));
    }

    function testBlocksDuplicateDiscordId() public {
        address alice = address(0xBEEF);
        address bob = address(0xCAFE);
        uint256 discordId = 123456789012345678;
        uint256 deadline = block.timestamp + 600;

        vm.prank(alice);
        nft.freeMint(discordId, 42, deadline, _signVoucher(alice, discordId, 42, deadline));

        bytes memory bobSig = _signVoucher(bob, discordId, 42, deadline);
        vm.prank(bob);
        vm.expectRevert(DiscordYappers2026.AlreadyMintedDiscord.selector);
        nft.freeMint(discordId, 42, deadline, bobSig);
    }

    function testBlocksDuplicateWallet() public {
        address alice = address(0xBEEF);
        uint256 deadline = block.timestamp + 600;

        vm.prank(alice);
        nft.freeMint(111, 1, deadline, _signVoucher(alice, 111, 1, deadline));

        bytes memory sig2 = _signVoucher(alice, 222, 1, deadline);
        vm.prank(alice);
        vm.expectRevert(DiscordYappers2026.AlreadyMintedWallet.selector);
        nft.freeMint(222, 1, deadline, sig2);
    }

    function testRejectsBadSignatureAndExpiredVoucher() public {
        address alice = address(0xBEEF);
        uint256 deadline = block.timestamp + 100;
        bytes memory badSig = _signVoucher(address(0xDEAD), 999, 7, deadline);

        vm.prank(alice);
        vm.expectRevert(DiscordYappers2026.InvalidSignature.selector);
        nft.freeMint(999, 7, deadline, badSig);

        bytes memory goodSig = _signVoucher(alice, 999, 7, deadline);
        vm.warp(deadline + 1);
        vm.prank(alice);
        vm.expectRevert(DiscordYappers2026.ExpiredVoucher.selector);
        nft.freeMint(999, 7, deadline, goodSig);
    }

    function testUnsignedMintRejected() public {
        vm.expectRevert(DiscordYappers2026.InvalidSignature.selector);
        nft.freeMint(555666777, 99, block.timestamp + 60, "");
    }

    function testRejectsNewDiscordAccountUnderOneYear() public {
        address newbie = address(0xF00D);
        uint256 createdSec = block.timestamp - 30 days;
        uint256 newDiscordId = ((createdSec - 1420070400) * 1000) << 22;
        uint256 deadline = block.timestamp + 600;
        bytes memory sig = _signVoucher(newbie, newDiscordId, 5, deadline);

        vm.prank(newbie);
        vm.expectRevert(DiscordYappers2026.AccountTooNew.selector);
        nft.freeMint(newDiscordId, 5, deadline, sig);

        // Exactly 365 days later becomes eligible
        vm.warp(createdSec + 365 days);
        uint256 deadline2 = block.timestamp + 600;
        bytes memory sig2 = _signVoucher(newbie, newDiscordId, 5, deadline2);
        vm.prank(newbie);
        uint256 id = nft.freeMint(newDiscordId, 5, deadline2, sig2);
        assert(id == 1);
    }
}
