// SPDX-License-Identifier: MIT
pragma solidity ^0.8.13;

import "forge-std/Script.sol";
import "../src/ChannelMiniCover.sol";

contract DeployChannelMiniCover is Script {
    function run() external {
        uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
        vm.startBroadcast(deployerPrivateKey);

        ChannelMiniCover channelMiniCover = new ChannelMiniCover();
        
        console.log("ChannelMiniCover deployed at:", address(channelMiniCover));

        vm.stopBroadcast();
    }
}
