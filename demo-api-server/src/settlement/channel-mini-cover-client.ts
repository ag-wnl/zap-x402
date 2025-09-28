import {
  createPublicClient,
  createWalletClient,
  http,
  parseAbi,
  getContract,
  Hex,
} from "viem";
import { polygonAmoy } from "viem/chains";

/**
 * ChannelMiniCover Contract Integration for ZAP Protocol
 *
 * This client enables the server to:
 * 1. Verify channel states on-chain
 * 2. Claim payments from deposit channels
 * 3. Automatically slash bonds when D + B < W
 * 4. Maintain the zero server loss guarantee
 */

const CHANNEL_MINI_COVER_ABI = parseAbi([
  // View functions
  "function getChannelInfo(bytes16 channelId) view returns (tuple(address client, address server, address tokenAddress, uint256 deposit, uint256 lastClaimedAmount, uint256 expiry, bool isActive))",
  "function getBondBalance(address client, address tokenAddress) view returns (uint256)",
  "function getServerClaimableBonds(address server, address tokenAddress) view returns (uint256)",

  // Write functions
  "function claimPayment(bytes16 channelId, uint256 cumulativePaid, bytes calldata signature) external",
  "function claimSlashedBonds(address tokenAddress) external",

  // Events
  "event PaymentClaimed(bytes16 indexed channelId, address indexed server, uint256 amount, uint256 cumulativePaid)",
  "event BondSlashed(address indexed client, address indexed server, address tokenAddress, uint256 slashAmount, bytes16 indexed channelId)",
]);

export interface ChannelInfo {
  client: string;
  server: string;
  tokenAddress: string;
  deposit: bigint;
  lastClaimedAmount: bigint;
  expiry: bigint;
  isActive: boolean;
}

export class ChannelMiniCoverClient {
  private publicClient;
  private walletClient;
  private contractAddress: string;

  constructor(contractAddress: string, privateKey: Hex) {
    this.contractAddress = contractAddress;

    this.publicClient = createPublicClient({
      chain: polygonAmoy,
      transport: http("https://rpc-amoy.polygon.technology"),
    });

    this.walletClient = createWalletClient({
      chain: polygonAmoy,
      transport: http("https://rpc-amoy.polygon.technology"),
      account: privateKey,
    });
  }

  /**
   * Get channel information from the smart contract
   */
  async getChannelInfo(channelId: string): Promise<ChannelInfo> {
    const channelIdBytes = `0x${channelId}` as Hex;

    const result = await this.publicClient.readContract({
      address: this.contractAddress as Hex,
      abi: CHANNEL_MINI_COVER_ABI,
      functionName: "getChannelInfo",
      args: [channelIdBytes],
    });

    return {
      client: result.client,
      server: result.server,
      tokenAddress: result.tokenAddress,
      deposit: result.deposit,
      lastClaimedAmount: result.lastClaimedAmount,
      expiry: result.expiry,
      isActive: result.isActive,
    };
  }

  /**
   * Get client's bond balance for a token
   */
  async getBondBalance(
    clientAddress: string,
    tokenAddress: string
  ): Promise<bigint> {
    return await this.publicClient.readContract({
      address: this.contractAddress as Hex,
      abi: CHANNEL_MINI_COVER_ABI,
      functionName: "getBondBalance",
      args: [clientAddress as Hex, tokenAddress as Hex],
    });
  }

  /**
   * Claim payment from a channel using client's signature
   * This is the core of the ZAP protocol - instant settlements with zero server loss
   */
  async claimPayment(
    channelId: string,
    cumulativePaid: bigint,
    signature: string
  ): Promise<string> {
    const channelIdBytes = `0x${channelId}` as Hex;

    const { request } = await this.publicClient.simulateContract({
      address: this.contractAddress as Hex,
      abi: CHANNEL_MINI_COVER_ABI,
      functionName: "claimPayment",
      args: [channelIdBytes, cumulativePaid, signature as Hex],
      account: this.walletClient.account,
    });

    const hash = await this.walletClient.writeContract(request);
    console.log(`ZAP payment claimed! TxHash: ${hash}`);

    return hash;
  }

  /**
   * Check if D + B ≥ W (zero server loss guarantee)
   */
  async verifyZeroLossGuarantee(
    channelId: string,
    clientAddress: string,
    tokenAddress: string,
    maxUnpaidWindow: bigint
  ): Promise<{
    guaranteed: boolean;
    deposit: bigint;
    bond: bigint;
    shortfall: bigint;
  }> {
    const channelInfo = await this.getChannelInfo(channelId);
    const bondBalance = await this.getBondBalance(clientAddress, tokenAddress);

    const totalCover = channelInfo.deposit + bondBalance; // D + B
    const guaranteed = totalCover >= maxUnpaidWindow; // D + B ≥ W
    const shortfall = guaranteed ? BigInt(0) : maxUnpaidWindow - totalCover;

    return {
      guaranteed,
      deposit: channelInfo.deposit,
      bond: bondBalance,
      shortfall,
    };
  }

  /**
   * Claim slashed bonds (server recovery mechanism)
   */
  async claimSlashedBonds(tokenAddress: string): Promise<string> {
    const { request } = await this.publicClient.simulateContract({
      address: this.contractAddress as Hex,
      abi: CHANNEL_MINI_COVER_ABI,
      functionName: "claimSlashedBonds",
      args: [tokenAddress as Hex],
      account: this.walletClient.account,
    });

    const hash = await this.walletClient.writeContract(request);
    console.log(`Slashed bonds claimed! TxHash: ${hash}`);

    return hash;
  }
}
