// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "../contracts/DiscordYappers2026.sol";
import "../contracts/YappersArtStore.sol";
import "../contracts/YappersRenderer.sol";
import "../contracts/Base64.sol";

contract Base64Harness {
    function encode(bytes memory data) external pure returns (string memory) {
        return Base64.encode(data);
    }
}

interface Vm {
    function addr(uint256 privateKey) external returns (address);
    function sign(uint256 privateKey, bytes32 digest) external returns (uint8 v, bytes32 r, bytes32 s);
    function prank(address msgSender) external;
    function warp(uint256 newTimestamp) external;
    function expectRevert(bytes4 revertData) external;
}

contract SupplyHarness is DiscordYappers2026 {
    constructor(address signer_) DiscordYappers2026(signer_, "") { totalSupply = 10000; }
}

contract DiscordYappers2026Test {
    Vm constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    uint256 constant SIGNER_PK = 0xA11CE;
    DiscordYappers2026 nft;
    YappersArtStore art;
    YappersRenderer renderer;
    address signerAddr;

    function setUp() public {
        vm.warp(1798000000);
        signerAddr = vm.addr(SIGNER_PK);
        nft = new DiscordYappers2026(signerAddr, "https://yappers.vercel.app/api/metadata/");
        art = new YappersArtStore();
        renderer = new YappersRenderer(address(art));
        nft.setRenderer(address(renderer));
        nft.setMintOpen(true);
    }

    function _signVoucher(address minter, uint256 discordId, uint64 traits, uint256 deadline) internal returns (bytes memory) {
        bytes32 payloadHash = keccak256(
            abi.encodePacked(block.chainid, address(nft), minter, discordId, traits, deadline)
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", payloadHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(SIGNER_PK, digest);
        return abi.encodePacked(r, s, v);
    }

    function testMintPastTenThousand() public {
        nft = new SupplyHarness(signerAddr);
        nft.setRenderer(address(renderer));
        nft.setMintOpen(true);
        uint256 deadline=block.timestamp+60;
        address alice=address(0xBEEF);
        bytes memory sig=_signVoucher(alice,900000000000000001,0,deadline);
        vm.prank(alice);
        assert(nft.freeMint(900000000000000001,0,deadline,sig)==10001);
        assert(nft.ownerOf(10001)==alice);
    }

    function testClosedAtDeployment() public {
        DiscordYappers2026 fresh = new DiscordYappers2026(signerAddr, "");
        assert(!fresh.mintOpen());
        vm.expectRevert(DiscordYappers2026.RendererNotSet.selector);
        fresh.setMintOpen(true);
        fresh.setRenderer(address(renderer));
        assert(!fresh.mintOpen());
        vm.expectRevert(DiscordYappers2026.MintClosed.selector);
        fresh.freeMint(1,0,block.timestamp+60,"");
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

        assert(nft.ownerOf(1) == alice);
        assert(nft.tokenDiscordId(1) == discordId);
        assert(nft.tokenTraits(1) == traits);

        string memory uri = nft.tokenURI(1);
        assert(_startsWith(uri, "data:application/json;base64,"));
        assert(!_contains(uri, "http"));
    }

    function testTokenURIRevertsForNonexistentToken() public {
        vm.expectRevert(DiscordYappers2026.NonexistentToken.selector);
        nft.tokenURI(1);

        address alice = address(0xBEEF);
        uint256 discordId = 900000000000000001;
        uint64 traits = 0x0102030405060708;
        uint256 deadline = block.timestamp + 600;
        bytes memory sig = _signVoucher(alice, discordId, traits, deadline);

        vm.prank(alice);
        nft.freeMint(discordId, traits, deadline, sig);

        vm.expectRevert(DiscordYappers2026.NonexistentToken.selector);
        nft.tokenURI(2);
    }

    function testBase64EncodesKnownVector() public {
        Base64Harness harness = new Base64Harness();
        assert(keccak256(bytes(harness.encode(bytes("Man")))) == keccak256(bytes("TWFu")));
        assert(keccak256(bytes(harness.encode(bytes("Ma")))) == keccak256(bytes("TWE=")));
        assert(keccak256(bytes(harness.encode(bytes("M")))) == keccak256(bytes("TQ==")));
    }

    function testBackgroundExtensionPreservesAllColors() public view {
        for(uint64 i=0;i<34;i++) for(uint64 c=0;c<5;c++){
            uint64 legacy=14 | ((i&15)<<4) | (c<<8) | (12<<16);
            uint64 packed=legacy | ((i>>4)<<12);
            if(i<16) assert(packed==legacy);
            YappersRenderer.Traits memory t=renderer.decodeTraits(packed);
            assert(t.bg==i && t.base==14 && t.colorway==c && t.expressions==12);
        }
    }

    function testTokenURIIncludesOnchain3DAnimation() public {
        art.writeImage(8, 0, 0, bytes("glb-base"));
        art.writeImage(8, 4, 0, bytes("glb-wings"));
        art.writeImage(9, 0, 0, bytes("window.YAPPER_READY=1;"));

        address alice = address(0xBEEF);
        uint256 discordId = 900000000000000001;
        uint64 traits = (uint64(0x08) << 48) | (uint64(1)<<63); // wearable mechwings
        uint256 deadline = block.timestamp + 600;
        bytes memory sig = _signVoucher(alice, discordId, traits, deadline);

        vm.prank(alice);
        uint256 id = nft.freeMint(discordId, traits, deadline, sig);
        string memory uri = nft.tokenURI(id);
        assert(_startsWith(uri, "data:application/json;base64,"));
        assert(!_contains(uri, "http"));
    }

    function testTokenURIIsFullyOnchainAfterMint() public {
        address alice = address(0xBEEF);
        uint256 discordId = 900000000000000001;
        uint64 traits = 0x0102030405060708;
        uint256 deadline = block.timestamp + 600;
        bytes memory sig = _signVoucher(alice, discordId, traits, deadline);

        vm.prank(alice);
        uint256 id = nft.freeMint(discordId, traits, deadline, sig);
        assert(id == 1);

        string memory uri = nft.tokenURI(id);
        assert(_startsWith(uri, "data:application/json;base64,"));
        assert(!_contains(uri, "http"));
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

    function _startsWith(string memory value, string memory prefix) internal pure returns (bool) {
        bytes memory valueBytes = bytes(value);
        bytes memory prefixBytes = bytes(prefix);
        if (valueBytes.length < prefixBytes.length) return false;
        for (uint256 i = 0; i < prefixBytes.length; i++) {
            if (valueBytes[i] != prefixBytes[i]) return false;
        }
        return true;
    }

    function _contains(string memory value, string memory needle) internal pure returns (bool) {
        bytes memory valueBytes = bytes(value);
        bytes memory needleBytes = bytes(needle);
        if (needleBytes.length == 0) return true;
        if (valueBytes.length < needleBytes.length) return false;
        for (uint256 i = 0; i <= valueBytes.length - needleBytes.length; i++) {
            bool matched = true;
            for (uint256 j = 0; j < needleBytes.length; j++) {
                if (valueBytes[i + j] != needleBytes[j]) {
                    matched = false;
                    break;
                }
            }
            if (matched) return true;
        }
        return false;
    }
}
