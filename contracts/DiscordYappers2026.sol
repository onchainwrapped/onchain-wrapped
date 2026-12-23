// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title DiscordYappers2026
/// @notice Community Free Mint ERC-721 inspired by Discord Checkpoint 2026 (1 per Discord account + packed 8-layer traits).
interface IYappersRenderer {
    function tokenURI(uint256 tokenId, uint64 packedTraits) external view returns (string memory);
}

contract DiscordYappers2026 {
    string public name = "Onchain Wrapped";
    string public symbol = "YAP26";
    string public baseURI;


    uint256 public totalSupply;

    address public owner;
    address public signer;
    address public renderer;
    bool public mintOpen;
    bool public constant requireSignature = true;
    uint256 public minAccountAge = 365 days;

    mapping(uint256 => address) private _owners;
    mapping(address => uint256) private _balances;
    mapping(uint256 => address) private _tokenApprovals;
    mapping(address => mapping(address => bool)) private _operatorApprovals;

    mapping(uint256 => bool) public mintedByDiscord;
    mapping(address => bool) public mintedByWallet;
    mapping(uint256 => uint256) public tokenDiscordId;
    mapping(uint256 => uint64) public tokenTraits;

    uint256 private _locked = 1;

    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId);
    event ApprovalForAll(address indexed owner, address indexed operator, bool approved);
    event YapperMinted(address indexed minter, uint256 indexed tokenId, uint256 indexed discordId, uint64 packedTraits);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event SignerUpdated(address indexed newSigner);
    event RendererUpdated(address indexed newRenderer);

    error NotOwner();
    error MintClosed();

    error AlreadyMintedDiscord();
    error AlreadyMintedWallet();
    error InvalidDiscordId();
    error AccountTooNew();
    error ExpiredVoucher();
    error InvalidSignature();
    error ZeroAddress();
    error NotAuthorized();
    error NonexistentToken();
    error UnsafeRecipient();
    error Reentrancy();
    error RendererNotSet();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier nonReentrant() {
        if (_locked != 1) revert Reentrancy();
        _locked = 2;
        _;
        _locked = 1;
    }

    constructor(address _signer, string memory _initialBaseURI) {
        if (_signer == address(0)) revert ZeroAddress();
        owner = msg.sender;
        signer = _signer;

        baseURI = _initialBaseURI;
        emit OwnershipTransferred(address(0), msg.sender);
        emit SignerUpdated(_signer);
    }



    function mintPrice() external pure returns (uint256) {
        return 0;
    }

    function setMintOpen(bool open) external onlyOwner {
        if (open && renderer.code.length == 0) revert RendererNotSet();
        mintOpen = open;
    }


    function setSigner(address newSigner) external onlyOwner {
        if (newSigner == address(0)) revert ZeroAddress();
        signer = newSigner;
        emit SignerUpdated(newSigner);
    }

    function setBaseURI(string calldata newBaseURI) external onlyOwner {
        baseURI = newBaseURI;
    }

    function setRenderer(address newRenderer) external onlyOwner {
        if (newRenderer == address(0)) revert ZeroAddress();
        renderer = newRenderer;
        emit RendererUpdated(newRenderer);
    }

    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert ZeroAddress();
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
    }

    function setMinAccountAge(uint256 ageSeconds) external onlyOwner {
        minAccountAge = ageSeconds;
    }

    function freeMint(
        uint256 discordId,
        uint64 packedTraits,
        uint256 deadline,
        bytes calldata signature
    ) external nonReentrant returns (uint256 tokenId) {
        if (!mintOpen) revert MintClosed();

        if (discordId == 0) revert InvalidDiscordId();
        if (minAccountAge > 0) {
            uint256 createdSec = (discordId >> 22) / 1000 + 1420070400;
            if (createdSec > block.timestamp || block.timestamp - createdSec < minAccountAge) {
                revert AccountTooNew();
            }
        }
        if (mintedByDiscord[discordId]) revert AlreadyMintedDiscord();
        if (mintedByWallet[msg.sender]) revert AlreadyMintedWallet();

        {
            if (block.timestamp > deadline) revert ExpiredVoucher();
            bytes32 payloadHash = keccak256(
                abi.encodePacked(block.chainid, address(this), msg.sender, discordId, packedTraits, deadline)
            );
            bytes32 ethSigned = keccak256(
                abi.encodePacked("\x19Ethereum Signed Message:\n32", payloadHash)
            );
            if (_recover(ethSigned, signature) != signer) revert InvalidSignature();
        }

        mintedByDiscord[discordId] = true;
        mintedByWallet[msg.sender] = true;

        tokenId = ++totalSupply;
        tokenDiscordId[tokenId] = discordId;
        tokenTraits[tokenId] = packedTraits;

        _balances[msg.sender] += 1;
        _owners[tokenId] = msg.sender;

        emit Transfer(address(0), msg.sender, tokenId);
        emit YapperMinted(msg.sender, tokenId, discordId, packedTraits);
    }

    // Minimal ERC-721 + ERC-165 + ERC-2981 (5% community reporting)
    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return
            interfaceId == 0x01ffc9a7 || // ERC165
            interfaceId == 0x80ac58cd || // ERC721
            interfaceId == 0x5b5e139f || // ERC721Metadata
            interfaceId == 0x2a55205a;   // ERC2981
    }

    function royaltyInfo(uint256, uint256 salePrice) external view returns (address, uint256) {
        return (owner, (salePrice * 500) / 10000);
    }

    function balanceOf(address account) external view returns (uint256) {
        if (account == address(0)) revert ZeroAddress();
        return _balances[account];
    }

    function ownerOf(uint256 tokenId) public view returns (address tokenOwner) {
        tokenOwner = _owners[tokenId];
        if (tokenOwner == address(0)) revert NonexistentToken();
    }

    function tokenURI(uint256 tokenId) external view returns (string memory) {
        if (_owners[tokenId] == address(0)) revert NonexistentToken();
        address renderer_ = renderer;
        if (renderer_ == address(0)) revert RendererNotSet();
        // Hosted baseURI is ignored. Metadata and the composited PNG image are produced onchain.
        return IYappersRenderer(renderer_).tokenURI(tokenId, tokenTraits[tokenId]);
    }

    function getApproved(uint256 tokenId) external view returns (address) {
        if (_owners[tokenId] == address(0)) revert NonexistentToken();
        return _tokenApprovals[tokenId];
    }

    function isApprovedForAll(address tokenOwner, address operator) external view returns (bool) {
        return _operatorApprovals[tokenOwner][operator];
    }

    function approve(address to, uint256 tokenId) external {
        address tokenOwner = ownerOf(tokenId);
        if (msg.sender != tokenOwner && !_operatorApprovals[tokenOwner][msg.sender]) revert NotAuthorized();
        _tokenApprovals[tokenId] = to;
        emit Approval(tokenOwner, to, tokenId);
    }

    function setApprovalForAll(address operator, bool approved) external {
        _operatorApprovals[msg.sender][operator] = approved;
        emit ApprovalForAll(msg.sender, operator, approved);
    }

    function transferFrom(address from, address to, uint256 tokenId) public {
        address tokenOwner = ownerOf(tokenId);
        if (tokenOwner != from) revert NotAuthorized();
        if (to == address(0)) revert ZeroAddress();
        if (
            msg.sender != from &&
            msg.sender != _tokenApprovals[tokenId] &&
            !_operatorApprovals[from][msg.sender]
        ) revert NotAuthorized();

        delete _tokenApprovals[tokenId];
        _balances[from] -= 1;
        _balances[to] += 1;
        _owners[tokenId] = to;
        emit Transfer(from, to, tokenId);
    }

    function safeTransferFrom(address from, address to, uint256 tokenId) external {
        safeTransferFrom(from, to, tokenId, "");
    }

    function safeTransferFrom(address from, address to, uint256 tokenId, bytes memory data) public {
        transferFrom(from, to, tokenId);
        if (to.code.length > 0) {
            (bool ok, bytes memory ret) = to.call(
                abi.encodeWithSelector(0x150b7a02, msg.sender, from, tokenId, data)
            );
            if (!ok || ret.length < 32 || abi.decode(ret, (bytes4)) != 0x150b7a02) {
                revert UnsafeRecipient();
            }
        }
    }

    function _recover(bytes32 digest, bytes calldata sig) internal pure returns (address) {
        if (sig.length != 65) return address(0);
        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly {
            r := calldataload(sig.offset)
            s := calldataload(add(sig.offset, 32))
            v := byte(0, calldataload(add(sig.offset, 64)))
        }
        if (v < 27) v += 27;
        if (v != 27 && v != 28) return address(0);
        if (uint256(s) > 0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0) return address(0);
        return ecrecover(digest, v, r, s);
    }

    function _toString(uint256 value) internal pure returns (string memory) {
        if (value == 0) return "0";
        uint256 temp = value;
        uint256 digits;
        while (temp != 0) {
            digits++;
            temp /= 10;
        }
        bytes memory buffer = new bytes(digits);
        while (value != 0) {
            digits -= 1;
            buffer[digits] = bytes1(uint8(48 + (value % 10)));
            value /= 10;
        }
        return string(buffer);
    }
}
