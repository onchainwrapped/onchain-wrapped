// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {OnchainWrappedInk, ICreatorToken, ITransferValidator721} from "../contracts/OnchainWrappedInk.sol";
import {DiscordYappers2026} from "../contracts/DiscordYappers2026.sol";

interface VmInk {
    function addr(uint256 privateKey) external returns (address);
    function sign(uint256 privateKey, bytes32 digest) external returns (uint8 v, bytes32 r, bytes32 s);
    function prank(address sender) external;
    function warp(uint256 timestamp) external;
    function expectRevert(bytes4 errorSelector) external;
    function etch(address target,bytes calldata code) external;
}

contract InkValidatorTestDouble {
    error Blocked();
    function validateTransfer(address caller,address from,address to,uint256 id) external view {
        // A vector for the exact arguments, including the original operator and previous ownership.
        if (caller != from || id != 1 || to != address(0xB0B) || OnchainWrappedInk(msg.sender).ownerOf(id)!=from) {
            revert Blocked();
        }
    }
}

interface IZoneRegistry {
    function beforeAuthorizedTransfer(address token, uint256 tokenId) external;
    function afterAuthorizedTransfer(address token, uint256 tokenId) external;
    function isAccountAuthorizerOfCollection(address token,address account) external view returns (bool);
}

contract OnchainWrappedInkTest {
    VmInk constant vm = VmInk(address(uint160(uint256(keccak256("hevm cheat code")))));
    address constant REGISTRY = 0xA000027A9B2802E1ddf7000061001e5c005A0000;
    address constant ZONE = 0x000056F7000000EcE9003ca63978907a00FFD100;
    address constant PAYEE = 0xE581661169Cb0D1cb676adC96bd3886CAe245A3E;
    address constant HOLDER = address(0xA11CE);
    address constant BUYER = address(0xB0B);
    address constant OPERATOR = address(0xABBA);
    uint256 constant ISSUER = 0x81F00D;
    OnchainWrappedInk nft;
    bool forked;

    function setUp() public {
        forked = block.chainid == 57073 && REGISTRY.code.length != 0;
        if (!forked) vm.etch(REGISTRY,type(InkValidatorTestDouble).runtimeCode);
        vm.warp(1798080000);
        nft = new OnchainWrappedInk(vm.addr(ISSUER),address(this),1000);
    }

    function issue() private {
        assert(!nft.mintOpen() && nft.totalSupply()==0 && nft.mintPrice()==0);
        nft.setMintOpen(true);
        bytes32 pass=keccak256("local test only");
        uint256 deadline=block.timestamp+600;
        bytes32 payload=keccak256(abi.encodePacked(block.chainid,address(nft),HOLDER,uint256(2),uint256(365 days),pass,uint64(42),deadline));
        (uint8 v,bytes32 r,bytes32 s)=vm.sign(ISSUER,keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32",payload)));
        vm.prank(HOLDER);
        nft.freeMint(pass,42,deadline,abi.encodePacked(r,s,v));
        assert(nft.ownerOf(1)==HOLDER);
        vm.prank(HOLDER);
        nft.approve(OPERATOR,1);
    }

    function testDiscoveryAndClosedMint() public view {
        assert(nft.supportsInterface(0xad0d7f6c) && nft.supportsInterface(type(ICreatorToken).interfaceId));
        assert(nft.supportsInterface(0xa07d229a) && nft.supportsInterface(0x2a55205a));
        assert(nft.supportsInterface(0x80ac58cd) && nft.supportsInterface(0x5b5e139f));
        assert(nft.supportsInterface(0x01ffc9a7) && !nft.supportsInterface(0xffffffff));
        assert(nft.getTransferValidator()==REGISTRY && !nft.mintOpen());
        (bytes4 selector,bool isView)=nft.getTransferValidationFunction();
        assert(selector==0xcaee23ea && selector==ITransferValidator721.validateTransfer.selector && isView);
    }

    function testFuzzRoyaltyIndependentOfOwner(uint256 price) public {
        nft.transferOwnership(BUYER);
        (address payee,uint256 value)=nft.royaltyInfo(1,price);
        assert(payee==PAYEE && value==price/10);
    }

    function testInvalidSettingsAndOwnerRestrictions() public {
        address signer=nft.signer();
        vm.expectRevert(OnchainWrappedInk.InvalidRoyalty.selector);
        new OnchainWrappedInk(signer,address(this),1001);
        vm.expectRevert(DiscordYappers2026.RendererNotSet.selector);
        new OnchainWrappedInk(signer,BUYER,500);
        vm.expectRevert(OnchainWrappedInk.InvalidValidator.selector);
        nft.setTransferValidator(address(0));
        vm.expectRevert(OnchainWrappedInk.InvalidValidator.selector);
        nft.setTransferValidator(address(nft));
        vm.expectRevert(OnchainWrappedInk.InvalidValidator.selector);
        nft.setTransferValidator(BUYER);
        vm.expectRevert(DiscordYappers2026.NotOwner.selector);
        vm.prank(PAYEE);
        nft.setTransferValidator(REGISTRY);
        vm.expectRevert(DiscordYappers2026.NotOwner.selector);
        vm.prank(PAYEE);
        nft.setMintOpen(true);
        nft.setTransferValidator(REGISTRY);
        vm.warp(nft.MINT_END());
        vm.expectRevert(DiscordYappers2026.MintClosed.selector);
        nft.setMintOpen(true);
    }

    function testEveryTransferEntryPointAndAtomicity() public {
        issue();
        bytes4 denial=forked?bytes4(0x1de5204e):InkValidatorTestDouble.Blocked.selector;
        vm.expectRevert(denial);
        vm.prank(OPERATOR);
        nft.transferFrom(HOLDER, BUYER, 1);
        vm.expectRevert(denial);
        vm.prank(OPERATOR);
        nft.safeTransferFrom(HOLDER, BUYER, 1);
        vm.expectRevert(denial);
        vm.prank(OPERATOR);
        nft.safeTransferFrom(HOLDER, BUYER, 1, hex"01");
        assert(nft.ownerOf(1)==HOLDER && nft.balanceOf(HOLDER)==1 && nft.balanceOf(BUYER)==0);
        assert(nft.getApproved(1)==OPERATOR);
        vm.prank(HOLDER);
        nft.safeTransferFrom(HOLDER, BUYER, 1);
        assert(nft.ownerOf(1)==BUYER && nft.getApproved(1)==address(0));
    }

    function testDelegatedApprovalCannotBypassRegistry() public {
        issue();
        vm.prank(HOLDER);
        nft.approve(address(0),1);
        vm.prank(HOLDER);
        nft.setApprovalForAll(OPERATOR,true);
        vm.expectRevert(forked?bytes4(0x1de5204e):InkValidatorTestDouble.Blocked.selector);
        vm.prank(OPERATOR);
        nft.transferFrom(HOLDER,BUYER,1);
    }

    // On a real Ink fork only. Exercises the registry hooks in the same transaction.
    // This does not submit a Seaport order or claim an OpenSea server signature.
    function testInkForkZoneScopedOperator() public {
        if (!forked) return;
        assert(REGISTRY.codehash==0xc7dfe8ae4da5613f6406eab346f0808ee2322316f44d186136c830a71491366c);
        issue();
        IZoneRegistry registry=IZoneRegistry(REGISTRY);
        assert(registry.isAccountAuthorizerOfCollection(address(nft),ZONE));
        vm.prank(ZONE);
        registry.beforeAuthorizedTransfer(address(nft),1);
        vm.prank(OPERATOR);
        nft.safeTransferFrom(HOLDER,BUYER,1);
        vm.prank(ZONE);
        registry.afterAuthorizedTransfer(address(nft),1);
        assert(nft.ownerOf(1)==BUYER);
        vm.prank(BUYER);
        nft.approve(OPERATOR,1);
        vm.expectRevert(bytes4(0x1de5204e));
        vm.prank(OPERATOR);
        nft.transferFrom(BUYER,HOLDER,1);
    }
}
