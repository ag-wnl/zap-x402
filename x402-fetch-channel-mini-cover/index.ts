import { baseSepolia } from "viem/chains";
import {
  createPublicClient,
  createWalletClient,
  encodeFunctionData,
  Hex,
  http,
  PrivateKeyAccount,
  keccak256,
  toBytes,
  padHex,
} from "viem";

// Currently only supports Base Sepolia.

// Deployed contract address on Base Sepolia testnet (to be updated with actual ChannelMiniCover contract)
const CHANNEL_MINI_COVER_CONTRACT_ADDRESS =
  "0x0000000000000000000000000000000000000000"; // TODO: Deploy and update
const BASE_SEPOLIA_RPC_URL = "https://sepolia-preconf.base.org";

interface ChannelConfig {
  channelId: string;
  serverId: string;
  tokenAddress: string;
  cumulativePaid: bigint;
}

interface ChannelMiniCoverClientConfig {
  account: PrivateKeyAccount;
  contractAddress?: string;
  rpcUrl?: string;
}

export class ChannelMiniCoverClient {
  private account: PrivateKeyAccount;
  private publicClient: any;
  private walletClient: any;
  private contractAddress: string;
  private channels: Map<string, ChannelConfig> = new Map();

  constructor(config: ChannelMiniCoverClientConfig) {
    this.account = config.account;
    this.contractAddress =
      config.contractAddress || CHANNEL_MINI_COVER_CONTRACT_ADDRESS;

    const rpcUrl = config.rpcUrl || BASE_SEPOLIA_RPC_URL;

    this.publicClient = createPublicClient({
      chain: baseSepolia,
      transport: http(rpcUrl),
    });

    this.walletClient = createWalletClient({
      chain: baseSepolia,
      transport: http(rpcUrl),
      account: this.account,
    });
  }

  /**
   * Posts a bond to the contract for future slashing protection
   */
  async postBond(tokenAddress: string, amount: bigint): Promise<Hex> {
    const calldata = encodeFunctionData({
      abi: [
        {
          type: "function",
          name: "postBond",
          stateMutability: "nonpayable",
          inputs: [
            { name: "tokenAddress", type: "address" },
            { name: "amount", type: "uint256" },
          ],
          outputs: [],
        },
      ],
      functionName: "postBond",
      args: [tokenAddress as Hex, amount],
    });

    const nonce = await this.publicClient.getTransactionCount({
      address: this.account.address,
    });
    const tx = {
      to: this.contractAddress as Hex,
      data: calldata,
      value: 0n,
      chainId: 84532,
      nonce,
      gas: 100000n,
      maxFeePerGas: 1000000n,
      maxPriorityFeePerGas: 1000000n,
      type: "eip1559" as const,
    };

    const signedTx = await this.account.signTransaction(tx);
    return await this.walletClient.sendRawTransaction({
      serializedTransaction: signedTx,
    });
  }

  /**
   * Opens a payment channel with specified parameters
   */
  async openChannel(
    serverId: string,
    tokenAddress: string,
    deposit: bigint,
    expiry: number
  ): Promise<string> {
    // Generate random 16-byte channel ID
    const channelId = this.generateChannelId();

    const calldata = encodeFunctionData({
      abi: [
        {
          type: "function",
          name: "openChannel",
          stateMutability: "nonpayable",
          inputs: [
            { name: "channelId", type: "bytes16" },
            { name: "server", type: "address" },
            { name: "tokenAddress", type: "address" },
            { name: "deposit", type: "uint256" },
            { name: "expiry", type: "uint256" },
          ],
          outputs: [],
        },
      ],
      functionName: "openChannel",
      args: [
        channelId as Hex,
        serverId as Hex,
        tokenAddress as Hex,
        deposit,
        BigInt(expiry),
      ],
    });

    const nonce = await this.publicClient.getTransactionCount({
      address: this.account.address,
    });
    const tx = {
      to: this.contractAddress as Hex,
      data: calldata,
      value: 0n,
      chainId: 84532,
      nonce,
      gas: 150000n,
      maxFeePerGas: 1000000n,
      maxPriorityFeePerGas: 1000000n,
      type: "eip1559" as const,
    };

    const signedTx = await this.account.signTransaction(tx);
    await this.walletClient.sendRawTransaction({
      serializedTransaction: signedTx,
    });

    // Store channel config
    const channelConfig: ChannelConfig = {
      channelId,
      serverId,
      tokenAddress,
      cumulativePaid: BigInt(0),
    };
    this.channels.set(channelId, channelConfig);

    return channelId;
  }

  /**
   * Wraps a fetch function to automatically handle channel-mini-cover payments
   */
  wrapFetch(channelId: string, pricePerCall: bigint): typeof fetch {
    return async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const channel = this.channels.get(channelId);
      if (!channel) {
        throw new Error(
          `Channel ${channelId} not found. Please open a channel first.`
        );
      }

      // Update cumulative paid amount
      channel.cumulativePaid += pricePerCall;

      // Generate signature
      const signature = await this.signPayment(
        channelId,
        channel.cumulativePaid
      );

      // Add x402 headers
      const headers = new Headers(init.headers || {});
      headers.set("X402-Channel-Id", channelId);
      headers.set("X402-Paid", channel.cumulativePaid.toString());
      headers.set("X402-Sig", signature);

      const response = await fetch(input, { ...init, headers });

      // Handle 402 responses (channel paused, need refill)
      if (response.status === 402) {
        throw new Error("Channel payment failed: " + (await response.text()));
      }

      return response;
    };
  }

  /**
   * Signs a payment message according to the channel-mini-cover spec
   */
  private async signPayment(
    channelId: string,
    cumulativePaid: bigint
  ): Promise<string> {
    // Create message: channelId (16 bytes) || cumulativePaid (32 bytes, big-endian)
    const channelIdBytes = toBytes(channelId as Hex, { size: 16 });
    const paidBytes = toBytes(
      padHex(`0x${cumulativePaid.toString(16)}`, { size: 32 })
    );

    const message = new Uint8Array(48);
    message.set(channelIdBytes, 0);
    message.set(paidBytes, 16);

    // Sign the message using EIP-191 standard
    const signature = await this.account.signMessage({
      message: { raw: message },
    });

    return signature;
  }

  /**
   * Closes a channel and withdraws remaining deposit (after expiry)
   */
  async closeChannel(channelId: string): Promise<Hex> {
    const calldata = encodeFunctionData({
      abi: [
        {
          type: "function",
          name: "closeChannel",
          stateMutability: "nonpayable",
          inputs: [{ name: "channelId", type: "bytes16" }],
          outputs: [],
        },
      ],
      functionName: "closeChannel",
      args: [channelId as Hex],
    });

    const nonce = await this.publicClient.getTransactionCount({
      address: this.account.address,
    });
    const tx = {
      to: this.contractAddress as Hex,
      data: calldata,
      value: 0n,
      chainId: 84532,
      nonce,
      gas: 100000n,
      maxFeePerGas: 1000000n,
      maxPriorityFeePerGas: 1000000n,
      type: "eip1559" as const,
    };

    const signedTx = await this.account.signTransaction(tx);
    const txHash = await this.walletClient.sendRawTransaction({
      serializedTransaction: signedTx,
    });

    // Remove from local storage
    this.channels.delete(channelId);

    return txHash;
  }

  /**
   * Withdraws bond balance
   */
  async withdrawBond(tokenAddress: string, amount: bigint): Promise<Hex> {
    const calldata = encodeFunctionData({
      abi: [
        {
          type: "function",
          name: "withdrawBond",
          stateMutability: "nonpayable",
          inputs: [
            { name: "tokenAddress", type: "address" },
            { name: "amount", type: "uint256" },
          ],
          outputs: [],
        },
      ],
      functionName: "withdrawBond",
      args: [tokenAddress as Hex, amount],
    });

    const nonce = await this.publicClient.getTransactionCount({
      address: this.account.address,
    });
    const tx = {
      to: this.contractAddress as Hex,
      data: calldata,
      value: 0n,
      chainId: 84532,
      nonce,
      gas: 100000n,
      maxFeePerGas: 1000000n,
      maxPriorityFeePerGas: 1000000n,
      type: "eip1559" as const,
    };

    const signedTx = await this.account.signTransaction(tx);
    return await this.walletClient.sendRawTransaction({
      serializedTransaction: signedTx,
    });
  }

  /**
   * Gets the current bond balance for a token
   */
  async getBondBalance(tokenAddress: string): Promise<bigint> {
    return await this.publicClient.readContract({
      address: this.contractAddress,
      abi: [
        {
          type: "function",
          name: "getBondBalance",
          stateMutability: "view",
          inputs: [
            { name: "client", type: "address" },
            { name: "tokenAddress", type: "address" },
          ],
          outputs: [{ name: "", type: "uint256" }],
        },
      ],
      functionName: "getBondBalance",
      args: [this.account.address, tokenAddress as Hex],
    });
  }

  /**
   * Gets channel information
   */
  async getChannelInfo(channelId: string): Promise<any> {
    return await this.publicClient.readContract({
      address: this.contractAddress,
      abi: [
        {
          type: "function",
          name: "getChannelInfo",
          stateMutability: "view",
          inputs: [{ name: "channelId", type: "bytes16" }],
          outputs: [
            {
              type: "tuple",
              components: [
                { name: "client", type: "address" },
                { name: "server", type: "address" },
                { name: "tokenAddress", type: "address" },
                { name: "deposit", type: "uint256" },
                { name: "lastClaimedAmount", type: "uint256" },
                { name: "expiry", type: "uint256" },
                { name: "isActive", type: "bool" },
              ],
            },
          ],
        },
      ],
      functionName: "getChannelInfo",
      args: [channelId as Hex],
    });
  }

  /**
   * Generates a random 16-byte channel ID
   */
  private generateChannelId(): string {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return (
      "0x" +
      Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("")
    );
  }

  /**
   * Gets the list of locally stored channels
   */
  getChannels(): Map<string, ChannelConfig> {
    return new Map(this.channels);
  }
}

/**
 * Simple wrapper function similar to existing x402-fetch-flash
 * Opens a channel and returns a fetch wrapper
 */
export async function createChannelMiniCoverFetch(
  account: PrivateKeyAccount,
  serverId: string,
  tokenAddress: string,
  deposit: bigint,
  bondAmount: bigint,
  pricePerCall: bigint,
  expiryHours: number = 24,
  config?: Partial<ChannelMiniCoverClientConfig>
): Promise<typeof fetch> {
  const client = new ChannelMiniCoverClient({ account, ...config });

  // Post bond if bondAmount > 0
  if (bondAmount > 0n) {
    await client.postBond(tokenAddress, bondAmount);
  }

  // Open channel
  const expiry = Math.floor(Date.now() / 1000) + expiryHours * 3600;
  const channelId = await client.openChannel(
    serverId,
    tokenAddress,
    deposit,
    expiry
  );

  // Return wrapped fetch function
  return client.wrapFetch(channelId, pricePerCall);
}
