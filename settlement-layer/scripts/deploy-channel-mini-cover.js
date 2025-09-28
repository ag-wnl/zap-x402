const hre = require("hardhat");

async function main() {
  console.log("Deploying ChannelMiniCover contract to Polygon Amoy...");

  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying contracts with the account:", deployer.address);

  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log("Account balance:", hre.ethers.formatEther(balance), "MATIC");

  // Deploy ChannelMiniCover contract
  const ChannelMiniCover = await hre.ethers.getContractFactory(
    "ChannelMiniCover"
  );
  const channelMiniCover = await ChannelMiniCover.deploy();

  await channelMiniCover.waitForDeployment();
  const contractAddress = await channelMiniCover.getAddress();

  console.log("ChannelMiniCover deployed to:", contractAddress);
  console.log(
    "Transaction hash:",
    channelMiniCover.deploymentTransaction().hash
  );

  const network = await hre.ethers.provider.getNetwork();
  console.log(
    "Deployed on network:",
    network.name,
    "chainId:",
    network.chainId
  );

  // Wait for confirmations on testnet
  if (network.chainId !== 31337n && network.chainId !== 1337n) {
    console.log("\nWaiting for block confirmations...");
    await channelMiniCover.deploymentTransaction().wait(5);
    console.log("Confirmed!");

    // Verify on Polygonscan if API key is available
    if (process.env.POLYGONSCAN_API_KEY) {
      console.log("\nVerifying contract on Polygonscan...");
      try {
        await hre.run("verify:verify", {
          address: contractAddress,
          constructorArguments: [],
        });
        console.log("Contract verified successfully!");
      } catch (error) {
        console.error("Verification failed:", error.message);
      }
    }
  }

  console.log("\n🎉 ChannelMiniCover Deployment Complete!");
  console.log("Contract Address:", contractAddress);
  console.log("\n📋 ZAP Protocol Configuration:");
  console.log(`CHANNEL_MINI_COVER_ADDRESS=${contractAddress}`);
  console.log(`NETWORK=polygon-amoy`);
  console.log(`CHAIN_ID=80002`);

  console.log("\n🔒 Zero Server Loss Guarantee:");
  console.log("D + B ≥ W invariant enforced by smart contract");
  console.log("- D = Deposit channel amount");
  console.log("- B = Reusable bond amount");
  console.log("- W = Max unpaid window");

  console.log("\n⚡ Features Enabled:");
  console.log("- Off-chain ECDSA payment signatures");
  console.log("- Instant API responses (no chain reads)");
  console.log("- Automatic bond slashing on shortfall");
  console.log("- Reusable bonds across multiple channels");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
