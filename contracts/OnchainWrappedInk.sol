// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {DiscordYappers2026} from "./DiscordYappers2026.sol";

interface ICreatorToken {
    event TransferValidatorUpdated(address oldValidator, address newValidator);
    function getTransferValidator() external view returns (address validator);
    function getTransferValidationFunction() external view returns (bytes4 functionSignature, bool isViewFunction);
    function setTransferValidator(address validator) external;
}

interface ITransferValidator721 {
    function validateTransfer(address caller, address from, address to, uint256 tokenId) external view;
}

/// @notice Closed at deployment. The mint and artwork follow the original signed-pass release.
/// @dev The fee recipient is independent of contract ownership. A compatible marketplace must
/// configure its creator earnings and authorize each operator transfer through the registry.
contract OnchainWrappedInk is DiscordYappers2026, ICreatorToken {
    address public constant ROYALTY_RECEIVER = 0xE581661169Cb0D1cb676adC96bd3886CAe245A3E;
    address public constant INK_REGISTRY = 0xA000027A9B2802E1ddf7000061001e5c005A0000;
    uint16 public immutable royaltyBps;
    address private _validator;

    error InvalidRoyalty();
    error InvalidValidator();

    constructor(address issuer, address media, uint16 feeBps) DiscordYappers2026(issuer, "") {
        if (media.code.length == 0) revert RendererNotSet();
        if (feeBps != 500 && feeBps != 1000) revert InvalidRoyalty();
        royaltyBps = feeBps;
        renderer = media;
        emit RendererUpdated(media);
        _setValidator(INK_REGISTRY);
    }

    function supportsInterface(bytes4 id) public pure override returns (bool) {
        return id == type(ICreatorToken).interfaceId || id == 0xa07d229a || super.supportsInterface(id);
    }

    function royaltyInfo(uint256, uint256 salePrice) external view override returns (address, uint256) {
        // Both supported rates are exact divisors of 10,000. Avoid overflow at uint256.max.
        return (ROYALTY_RECEIVER, salePrice / (10000 / royaltyBps));
    }

    function getTransferValidator() external view override returns (address) {
        return _validator;
    }

    function getTransferValidationFunction() external pure override returns (bytes4, bool) {
        return (ITransferValidator721.validateTransfer.selector, true);
    }

    function setTransferValidator(address validator) external override onlyOwner {
        _setValidator(validator);
    }

    function _setValidator(address validator) private {
        if (validator == address(this) || validator.code.length == 0) revert InvalidValidator();
        emit TransferValidatorUpdated(_validator, validator);
        _validator = validator;
    }

    function _validateTransfer(address caller, address from, address to, uint256 tokenId) internal view override {
        ITransferValidator721(_validator).validateTransfer(caller, from, to, tokenId);
    }

    /// @dev ERC-7572 collection profile. Per-token art and playback remain fully onchain.
    function contractURI() external pure returns (string memory) {
        return "data:application/json;base64,eyJuYW1lIjoiT25jaGFpbiBXcmFwcGVkIiwiZGVzY3JpcHRpb24iOiJZb3VyIDIwMjYgaW4gb25lIGNoYXJhY3Rlci4gTWl4IG5pbmUgdHJhaXRzIHVubG9ja2VkIGJ5IERpc2NvcmQgYW5kIE5GVCBhY3Rpdml0eS4gVGhlIGFydHdvcmsgbGl2ZXMgb24gSW5rLiBTKyBjaGFyYWN0ZXJzIGluY2x1ZGUgYW4gaW50ZXJhY3RpdmUgM0Qgdmlldy4iLCJpbWFnZSI6Imh0dHBzOi8vb25jaGFpbndyYXBwZWQucGFnZXMuZGV2L3NvY2lhbC9jb2xsZWN0aW9uLnBuZyIsImJhbm5lcl9pbWFnZSI6Imh0dHBzOi8vb25jaGFpbndyYXBwZWQucGFnZXMuZGV2L3NvY2lhbC93cmFwcGVkLTIwMjYucG5nIiwiZXh0ZXJuYWxfbGluayI6Imh0dHBzOi8vb25jaGFpbndyYXBwZWQucGFnZXMuZGV2In0=";
    }
}
