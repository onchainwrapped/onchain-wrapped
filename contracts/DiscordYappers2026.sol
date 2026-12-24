// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title DiscordYappers2026
/// @notice Community Free Mint ERC-721 inspired by Discord Checkpoint 2026 (1 per Discord account + nine visual traits).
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
    // Exclusive deadline. Both editions use this gate, even for outstanding vouchers.
    uint256 public constant MINT_END = 1_798_761_540; // 2026-12-31 23:59:00 UTC
    bool private _mintEnabled;
    bool public constant requireSignature = true;
    uint256 public minAccountAge = 365 days;

    mapping(uint256 => address) private _owners;
    mapping(address => uint256) private _balances;
    mapping(uint256 => address) private _tokenApprovals;
    mapping(address => mapping(address => bool)) private _operatorApprovals;

    // One server-authorized, collection-specific pass per eligible account.
    // No account number or account-to-token mapping is accepted.
    mapping(bytes32 => bool) public spentPass;
    function authorizationVersion() public pure virtual returns (uint256) { return 2; }
    mapping(address => bool) public mintedByWallet;
    mapping(uint256 => uint64) public tokenTraits;

    uint256 private _locked = 1;

    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId);
    event ApprovalForAll(address indexed owner, address indexed operator, bool approved);
    event YapperMinted(address indexed minter, uint256 indexed tokenId, uint64 packedTraits);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event SignerUpdated(address indexed newSigner);
    event RendererUpdated(address indexed newRenderer);

    error NotOwner();
    error MintClosed();

    error AlreadyMintedAccount();
    error AlreadyMintedWallet();
    error InvalidPass();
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

    function mintOpen() public view returns (bool) {
        return _mintEnabled && block.timestamp < MINT_END;
    }

    function setMintOpen(bool open) external onlyOwner {
        if (open && block.timestamp >= MINT_END) revert MintClosed();
        if (open && renderer.code.length == 0) revert RendererNotSet();
        _mintEnabled = open;
    }


    function setSigner(address newSigner) external onlyOwner {
        if (newSigner == address(0)) revert ZeroAddress();
        signer = newSigner;
        emit SignerUpdated(newSigner);
    }

    function setBaseURI(string calldata newBaseURI) external virtual onlyOwner {
        baseURI = newBaseURI;
    }

    function setRenderer(address newRenderer) external virtual onlyOwner {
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
        bytes32 passId,
        uint64 packedTraits,
        uint256 deadline,
        bytes calldata signature
    ) external virtual nonReentrant returns (uint256 tokenId) {
        return _issue(passId, packedTraits, deadline, signature, bytes32(0));
    }

    function _issue(
        bytes32 passId,
        uint64 packedTraits,
        uint256 deadline,
        bytes calldata signature,
        bytes32 mediaRoot
    ) internal returns (uint256 tokenId) {
        if (!mintOpen()) revert MintClosed();

        // The signer verifies the account age on login. The signed minimum
        // prevents a voucher from surviving a change in the eligibility policy.
        if (uint256(passId) <= type(uint64).max) revert InvalidPass();
        if (spentPass[passId]) revert AlreadyMintedAccount();
        if (mintedByWallet[msg.sender]) revert AlreadyMintedWallet();

        {
            if (block.timestamp > deadline) revert ExpiredVoucher();
            bytes memory payload = abi.encodePacked(
                block.chainid, address(this), msg.sender, authorizationVersion(), minAccountAge,
                passId, packedTraits, deadline
            );
            if (mediaRoot != bytes32(0)) payload = bytes.concat(payload,mediaRoot);
            bytes32 payloadHash = keccak256(payload);
            bytes32 ethSigned = keccak256(
                abi.encodePacked("\x19Ethereum Signed Message:\n32", payloadHash)
            );
            if (_recover(ethSigned, signature) != signer) revert InvalidSignature();
        }

        spentPass[passId] = true;
        mintedByWallet[msg.sender] = true;

        tokenId = ++totalSupply;
        tokenTraits[tokenId] = packedTraits;

        _balances[msg.sender] += 1;
        _owners[tokenId] = msg.sender;

        emit Transfer(address(0), msg.sender, tokenId);
        emit YapperMinted(msg.sender, tokenId, packedTraits);
    }

    // Minimal ERC-721 + ERC-165 + ERC-2981 (5% community reporting)
    function supportsInterface(bytes4 interfaceId) public pure virtual returns (bool) {
        return
            interfaceId == 0x01ffc9a7 || // ERC165
            interfaceId == 0x80ac58cd || // ERC721
            interfaceId == 0x5b5e139f || // ERC721Metadata
            interfaceId == 0x2a55205a;   // ERC2981
    }

    function royaltyInfo(uint256, uint256 salePrice) external view virtual returns (address, uint256) {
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

    function tokenURI(uint256 tokenId) external view virtual returns (string memory) {
        if (_owners[tokenId] == address(0)) revert NonexistentToken();
        address renderer_ = renderer;
        if (renderer_ == address(0)) revert RendererNotSet();
        // Hosted baseURI is ignored. Metadata and the composited PNG image are produced onchain.
        if (renderer_.code.length == 0) revert RendererNotSet();
        bytes memory input = abi.encodeCall(IYappersRenderer.tokenURI, (tokenId, tokenTraits[tokenId]));
        // Same ABI on both sides. Forward the dynamic response once, including errors.
        assembly ("memory-safe") {
            let ok := staticcall(gas(), renderer_, add(input,32), mload(input), 0, 0)
            let ptr := mload(0x40)
            returndatacopy(ptr, 0, returndatasize())
            if iszero(ok) { revert(ptr, returndatasize()) }
            return(ptr, returndatasize())
        }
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

    function _validateTransfer(address, address, address, uint256) internal view virtual {}

    function transferFrom(address from, address to, uint256 tokenId) public {
        address tokenOwner = ownerOf(tokenId);
        if (tokenOwner != from) revert NotAuthorized();
        if (to == address(0)) revert ZeroAddress();
        if (
            msg.sender != from &&
            msg.sender != _tokenApprovals[tokenId] &&
            !_operatorApprovals[from][msg.sender]
        ) revert NotAuthorized();

        _validateTransfer(msg.sender, from, to, tokenId);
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

}
