// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {OnchainWrappedCompact} from "../contracts/OnchainWrappedCompact.sol";
import {DiscordYappers2026} from "../contracts/DiscordYappers2026.sol";
import {YappersArtStore} from "../contracts/YappersArtStore.sol";

interface Sim {
    function warp(uint256 timestamp) external;
    function addr(uint256 key) external returns (address);
    function sign(uint256 key,bytes32 hash) external returns (uint8,bytes32,bytes32);
    function expectRevert(bytes4 selector) external;
    function prank(address user) external;
}

contract CompactTest {
    Sim constant vm = Sim(address(uint160(uint256(keccak256("hevm cheat code")))));
    uint256 constant FIXTURE_SIGNER = 0xA11CE;
    address constant PLAYER = address(0xCAFE);
    bytes32 constant PASS = keccak256("v3-fixture");
    bytes32 constant ROOT = 0x2e2d5ca72cb0d61f3c26d9ab255d13d35f5b6411f55022e19cab28a162df361c;
    uint64 constant RARE = (uint64(1) << 63) | 42;
    OnchainWrappedCompact nft;

    function setUp() public {
        nft = new OnchainWrappedCompact(vm.addr(FIXTURE_SIGNER));
    }

    function testCompactCutoffRejectsPreviouslySignedVoucher() public {
        uint256 end = 1798761540;
        vm.warp(end-1);
        nft.setMintOpen(true);
        bytes memory proof=sig(RARE,ROOT,3);
        vm.warp(end);
        assert(!nft.mintOpen());
        vm.prank(PLAYER);
        vm.expectRevert(DiscordYappers2026.MintClosed.selector);
        nft.freeMintWithMedia(PASS,RARE,end+29,ROOT,proof);
        assert(nft.mediaRootOf(1)==0 && nft.totalSupply()==0);
        vm.warp(end+1);
        vm.expectRevert(DiscordYappers2026.MintClosed.selector);
        nft.setMintOpen(true);
    }

    function testCompactLastSecondAndReadAfterEnd() public {
        uint256 end = 1798761540;
        vm.warp(end-1);
        nft.setMintOpen(true);
        bytes memory proof=sig(RARE,ROOT,3);
        vm.prank(PLAYER);
        nft.freeMintWithMedia(PASS,RARE,end+29,ROOT,proof);
        bytes32 hash=keccak256(bytes(nft.tokenURI(1)));
        vm.warp(end+1 days);
        assert(keccak256(bytes(nft.tokenURI(1)))==hash && nft.ownerOf(1)==PLAYER);
    }

    function sig(uint64 traits, bytes32 root, uint256 version) private returns (bytes memory) {
        bytes32 digest = keccak256(abi.encodePacked(
            block.chainid, address(nft), PLAYER, version, nft.minAccountAge(), PASS, traits, block.timestamp+30, root
        ));
        (uint8 v,bytes32 r,bytes32 s) = vm.sign(FIXTURE_SIGNER,
            keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32",digest)));
        return abi.encodePacked(r,s,v);
    }

    function attempt(bytes32 pass, uint64 traits, bytes32 root, bytes memory proof, bytes4 error) private {
        vm.expectRevert(error);
        vm.prank(PLAYER);
        nft.freeMintWithMedia(pass,traits,block.timestamp+30,root,proof);
    }

    function testSingleDeploymentClosed() public {
        assert(!nft.mintOpen() && nft.totalSupply()==0 && nft.mintPrice()==0);
        assert(nft.owner()==address(this) && nft.renderer()==address(nft));
        assert(nft.authorizationVersion()==3);
        vm.expectRevert(DiscordYappers2026.NonexistentToken.selector);
        nft.tokenURI(1);
        attempt(PASS,RARE,ROOT,sig(RARE,ROOT,3),DiscordYappers2026.MintClosed.selector);
        vm.expectRevert(DiscordYappers2026.NotOwner.selector);
        vm.prank(PLAYER);
        nft.setMintOpen(true);
    }

    function testPinnedMediaRequired() public {
        nft.setMintOpen(true);
        vm.expectRevert(OnchainWrappedCompact.FixedRenderer.selector);
        nft.setRenderer(address(0xCAFE));
        vm.expectRevert(OnchainWrappedCompact.FixedRenderer.selector);
        nft.setBaseURI("unused");
        vm.expectRevert(OnchainWrappedCompact.MediaRequired.selector);
        nft.freeMint(PASS,RARE,block.timestamp+30,"");
        attempt(PASS,RARE,0,"",OnchainWrappedCompact.MediaRequired.selector);
    }

    function testOnlySignedMediaAndTraits() public {
        nft.setMintOpen(true);
        bytes memory proof = sig(RARE,ROOT,3);
        bytes4 err = DiscordYappers2026.InvalidSignature.selector;
        attempt(PASS,RARE,keccak256("other"),proof,err);
        attempt(PASS,42,ROOT,proof,err);
        attempt(keccak256("other"),RARE,ROOT,proof,err);
        attempt(PASS,RARE,ROOT,sig(RARE,ROOT,2),err);
        vm.expectRevert(err);
        nft.freeMintWithMedia(PASS,RARE,block.timestamp+30,ROOT,proof);
        nft.setMinAccountAge(366 days);
        attempt(PASS,RARE,ROOT,proof,err);
        assert(nft.totalSupply()==0 && !nft.spentPass(PASS));
    }

    function testFuzzStableAfterTransfer(bytes32 root, bool rare) public {
        if(root==0)root=ROOT;
        uint64 traits = rare ? RARE : 42;
        nft.setMintOpen(true);
        bytes memory proof = sig(traits,root,3);
        vm.prank(PLAYER);
        uint256 id=nft.freeMintWithMedia(PASS,traits,block.timestamp+30,root,proof);
        assert(id==1 && nft.ownerOf(id)==PLAYER && nft.mediaRootOf(id)==root && nft.tokenTraits(id)==traits);
        bytes32 beforeHash=keccak256(bytes(nft.tokenURI(id)));
        vm.prank(PLAYER);
        nft.transferFrom(PLAYER,address(this),id);
        nft.setMintOpen(false);
        assert(nft.ownerOf(id)==address(this) && keccak256(bytes(nft.tokenURI(id)))==beforeHash);
        nft.setMintOpen(true);
        attempt(PASS,traits,root,proof,DiscordYappers2026.AlreadyMintedAccount.selector);
        attempt(keccak256("new"),traits,root,proof,DiscordYappers2026.AlreadyMintedWallet.selector);
    }
}

contract BatchTest {
    Sim constant vm = Sim(address(uint160(uint256(keccak256("hevm cheat code")))));
    function testBatchAtomicOwnerAndFreeze() public {
        YappersArtStore store=new YappersArtStore();
        YappersArtStore.Asset[] memory group=new YappersArtStore.Asset[](2);
        group[0]=YappersArtStore.Asset(11,1,0,"model");
        group[1]=YappersArtStore.Asset(12,2,0,"");
        vm.expectRevert(YappersArtStore.EmptyImage.selector);
        store.writeBatch(group);
        assert(!store.hasImage(11,1,0));
        group[1].data="eyes";
        vm.expectRevert(YappersArtStore.NotOwner.selector);
        vm.prank(address(0xCAFE));
        store.writeBatch(group);
        store.writeBatch(group);
        assert(keccak256(store.readImage(11,1,0))==keccak256("model"));
        assert(keccak256(store.readImage(12,2,0))==keccak256("eyes"));
        store.freeze();
        vm.expectRevert(YappersArtStore.Frozen.selector);
        store.writeBatch(group);
    }
}
