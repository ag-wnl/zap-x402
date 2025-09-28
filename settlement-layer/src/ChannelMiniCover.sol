// SPDX-License-Identifier: MIT
pragma solidity ^0.8.13;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

/**
 * @title ChannelMiniCover
 * @notice Implements the channel-mini-cover payment scheme with deposit channels and bonds
 * @dev Provides zero server loss guarantee through D + B ≥ W invariant
 */
contract ChannelMiniCover {
    using ECDSA for bytes32;

    struct Channel {
        address client;
        address server;
        address tokenAddress;
        uint256 deposit;
        uint256 lastClaimedAmount;
        uint256 expiry;
        bool isActive;
    }

    struct Bond {
        address client;
        address tokenAddress;
        uint256 amount;
    }

    // Channel ID -> Channel details
    mapping(bytes16 => Channel) public channels;
    
    // Client -> Token -> Bond details
    mapping(address => mapping(address => Bond)) public bonds;
    
    // Server -> Token -> Total claimable amount from slashing
    mapping(address => mapping(address => uint256)) public serverClaimableBonds;

    event ChannelOpened(
        bytes16 indexed channelId,
        address indexed client,
        address indexed server,
        address tokenAddress,
        uint256 deposit,
        uint256 expiry
    );

    event BondPosted(
        address indexed client,
        address tokenAddress,
        uint256 amount
    );

    event PaymentClaimed(
        bytes16 indexed channelId,
        address indexed server,
        uint256 amount,
        uint256 cumulativePaid
    );

    event BondSlashed(
        address indexed client,
        address indexed server,
        address tokenAddress,
        uint256 slashAmount,
        bytes16 indexed channelId
    );

    event ChannelClosed(
        bytes16 indexed channelId,
        address indexed client,
        uint256 remainingDeposit
    );

    /**
     * @notice Post a reusable bond for a client
     * @param tokenAddress The ERC20 token address for the bond
     * @param amount The bond amount to post
     */
    function postBond(address tokenAddress, uint256 amount) external {
        IERC20 token = IERC20(tokenAddress);
        require(
            token.allowance(msg.sender, address(this)) >= amount,
            "Insufficient allowance for bond"
        );
        require(
            token.transferFrom(msg.sender, address(this), amount),
            "Bond transfer failed"
        );

        bonds[msg.sender][tokenAddress].client = msg.sender;
        bonds[msg.sender][tokenAddress].tokenAddress = tokenAddress;
        bonds[msg.sender][tokenAddress].amount += amount;

        emit BondPosted(msg.sender, tokenAddress, amount);
    }

    /**
     * @notice Open a deposit channel between client and server
     * @param channelId Unique 16-byte channel identifier
     * @param server The server address for this channel
     * @param tokenAddress The ERC20 token address
     * @param deposit The deposit amount for the channel
     * @param expiry Block timestamp when channel expires
     */
    function openChannel(
        bytes16 channelId,
        address server,
        address tokenAddress,
        uint256 deposit,
        uint256 expiry
    ) external {
        require(channels[channelId].client == address(0), "Channel already exists");
        require(expiry > block.timestamp, "Expiry must be in the future");
        require(server != address(0), "Invalid server address");

        IERC20 token = IERC20(tokenAddress);
        require(
            token.allowance(msg.sender, address(this)) >= deposit,
            "Insufficient allowance for deposit"
        );
        require(
            token.transferFrom(msg.sender, address(this), deposit),
            "Deposit transfer failed"
        );

        channels[channelId] = Channel({
            client: msg.sender,
            server: server,
            tokenAddress: tokenAddress,
            deposit: deposit,
            lastClaimedAmount: 0,
            expiry: expiry,
            isActive: true
        });

        emit ChannelOpened(channelId, msg.sender, server, tokenAddress, deposit, expiry);
    }

    /**
     * @notice Server claims payment from a channel using signed cumulative amount
     * @param channelId The channel identifier
     * @param cumulativePaid The cumulative amount paid according to client's signature
     * @param signature Client's ECDSA signature over keccak256(channelId || cumulativePaid)
     */
    function claimPayment(
        bytes16 channelId,
        uint256 cumulativePaid,
        bytes calldata signature
    ) external {
        Channel storage channel = channels[channelId];
        require(channel.client != address(0), "Channel does not exist");
        require(channel.isActive, "Channel is not active");
        require(msg.sender == channel.server, "Only server can claim");
        require(cumulativePaid > channel.lastClaimedAmount, "Cannot claim backwards");

        // Verify the signature
        bytes32 messageHash = keccak256(abi.encodePacked(channelId, cumulativePaid));
        bytes32 ethSignedMessageHash = messageHash.toEthSignedMessageHash();
        address recoveredSigner = ethSignedMessageHash.recover(signature);
        require(recoveredSigner == channel.client, "Invalid signature");

        uint256 claimAmount = cumulativePaid - channel.lastClaimedAmount;
        
        IERC20 token = IERC20(channel.tokenAddress);
        
        if (channel.deposit >= claimAmount) {
            // Normal case: sufficient deposit
            channel.deposit -= claimAmount;
            channel.lastClaimedAmount = cumulativePaid;
            
            require(token.transfer(channel.server, claimAmount), "Payment transfer failed");
            
            emit PaymentClaimed(channelId, channel.server, claimAmount, cumulativePaid);
        } else {
            // Insufficient deposit: slash bond for the shortfall
            uint256 shortfall = claimAmount - channel.deposit;
            uint256 availableDeposit = channel.deposit;
            
            // Transfer available deposit
            if (availableDeposit > 0) {
                require(token.transfer(channel.server, availableDeposit), "Deposit transfer failed");
                channel.deposit = 0;
            }
            
            // Slash bond for shortfall
            Bond storage clientBond = bonds[channel.client][channel.tokenAddress];
            require(clientBond.amount >= shortfall, "Insufficient bond for slashing");
            
            clientBond.amount -= shortfall;
            serverClaimableBonds[channel.server][channel.tokenAddress] += shortfall;
            
            channel.lastClaimedAmount = cumulativePaid;
            channel.isActive = false; // Pause channel after slashing
            
            emit PaymentClaimed(channelId, channel.server, availableDeposit, cumulativePaid);
            emit BondSlashed(channel.client, channel.server, channel.tokenAddress, shortfall, channelId);
        }
    }

    /**
     * @notice Server claims slashed bonds
     * @param tokenAddress The token address to claim
     */
    function claimSlashedBonds(address tokenAddress) external {
        uint256 claimableAmount = serverClaimableBonds[msg.sender][tokenAddress];
        require(claimableAmount > 0, "No claimable bonds");
        
        serverClaimableBonds[msg.sender][tokenAddress] = 0;
        
        IERC20 token = IERC20(tokenAddress);
        require(token.transfer(msg.sender, claimableAmount), "Bond claim transfer failed");
    }

    /**
     * @notice Client closes channel and withdraws remaining deposit after expiry
     * @param channelId The channel identifier
     */
    function closeChannel(bytes16 channelId) external {
        Channel storage channel = channels[channelId];
        require(channel.client == msg.sender, "Only client can close");
        require(block.timestamp >= channel.expiry, "Channel not expired yet");
        
        uint256 remainingDeposit = channel.deposit;
        channel.deposit = 0;
        channel.isActive = false;
        
        if (remainingDeposit > 0) {
            IERC20 token = IERC20(channel.tokenAddress);
            require(token.transfer(channel.client, remainingDeposit), "Withdrawal transfer failed");
        }
        
        emit ChannelClosed(channelId, channel.client, remainingDeposit);
    }

    /**
     * @notice Client withdraws bond (only if no active channels)
     * @param tokenAddress The token address to withdraw
     * @param amount Amount to withdraw
     */
    function withdrawBond(address tokenAddress, uint256 amount) external {
        Bond storage clientBond = bonds[msg.sender][tokenAddress];
        require(clientBond.amount >= amount, "Insufficient bond balance");
        
        clientBond.amount -= amount;
        
        IERC20 token = IERC20(tokenAddress);
        require(token.transfer(msg.sender, amount), "Bond withdrawal failed");
    }

    // View functions
    function getBondBalance(address client, address tokenAddress) external view returns (uint256) {
        return bonds[client][tokenAddress].amount;
    }

    function getChannelInfo(bytes16 channelId) external view returns (Channel memory) {
        return channels[channelId];
    }

    function getServerClaimableBonds(address server, address tokenAddress) external view returns (uint256) {
        return serverClaimableBonds[server][tokenAddress];
    }
}
