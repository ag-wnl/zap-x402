# x402-fetch-channel-mini-cover

Client library for the x402 "channel-mini-cover" payment scheme. This scheme provides faster payments than x402-flash with zero server loss guarantee through deposit channels and bonds.

## Features

- **Zero Server Loss**: Combines deposit channels (D) with bonds (B) to ensure D + B ≥ W (max unpaid window)
- **Fast Payments**: Off-chain signatures for immediate service delivery
- **Reusable Bonds**: Post a bond once, use across multiple channels
- **Automatic Slashing**: Server protection through bond slashing on insufficient funds

## Installation

```bash
npm install x402-fetch-channel-mini-cover
```

## Quick Start

```typescript
import { createChannelMiniCoverFetch } from "x402-fetch-channel-mini-cover";
import { privateKeyToAccount } from "viem/accounts";

// Create account
const account = privateKeyToAccount("0x...");

// Create fetch wrapper (opens channel and posts bond automatically)
const fetchWithPayment = await createChannelMiniCoverFetch(
  account,
  "0x1234567890123456789012345678901234567890", // server address
  "0xA0b86a33E6847C8CB82D0EC16CC9C2b60d1A1C34", // USDC token address
  BigInt(1_000_000), // 1 USDC deposit (6 decimals)
  BigInt(100_000), // 0.1 USDC bond
  BigInt(1_000), // 0.001 USDC per call
  24 // 24 hour expiry
);

// Use like regular fetch - payment headers added automatically
const response = await fetchWithPayment("https://api.example.com/data");
console.log(await response.json());
```

## Advanced Usage

### Manual Channel Management

```typescript
import { ChannelMiniCoverClient } from "x402-fetch-channel-mini-cover";

const client = new ChannelMiniCoverClient({ account });

// Post bond
await client.postBond(tokenAddress, BigInt(100_000)); // 0.1 USDC

// Open channel
const channelId = await client.openChannel(
  serverAddress,
  tokenAddress,
  BigInt(1_000_000), // 1 USDC deposit
  Math.floor(Date.now() / 1000) + 86400 // 24h expiry
);

// Get wrapped fetch for this channel
const fetchFn = client.wrapFetch(channelId, BigInt(1_000)); // 0.001 USDC per call

// Make requests
await fetchFn("https://api.example.com/endpoint1");
await fetchFn("https://api.example.com/endpoint2");

// Close channel after expiry
await client.closeChannel(channelId);
```

### Channel Information

```typescript
// Check bond balance
const bondBalance = await client.getBondBalance(tokenAddress);
console.log(`Bond balance: ${bondBalance}`);

// Get channel details
const channelInfo = await client.getChannelInfo(channelId);
console.log(`Remaining deposit: ${channelInfo.deposit}`);
console.log(`Is active: ${channelInfo.isActive}`);

// List local channels
const channels = client.getChannels();
for (const [id, config] of channels) {
  console.log(`Channel ${id}: paid ${config.cumulativePaid}`);
}
```

## Payment Flow

1. **Setup** (once):

   - Client posts reusable bond `B`
   - Client opens deposit channel `D` with server

2. **Per Request**:

   - Client increments cumulative paid amount
   - Client signs: `keccak256(channelId || uint256(cumulativePaid))`
   - Client sends headers: `X402-Channel-Id`, `X402-Paid`, `X402-Sig`
   - Server verifies signature and payment progression
   - Server responds immediately

3. **Settlement** (periodic):
   - Server claims payment delta from channel
   - If insufficient funds: server slashes bond for shortfall
   - Channel paused until refilled/reopened

## Headers

The client automatically adds these headers to requests:

- `X402-Channel-Id`: 16-byte hex channel identifier
- `X402-Paid`: Cumulative amount paid in micro-units (string)
- `X402-Sig`: ECDSA signature over `keccak256(channelId || uint256(paid))`

## Error Handling

```typescript
try {
  const response = await fetchWithPayment("/api/data");
  // Handle response
} catch (error) {
  if (error.message.includes("Channel payment failed")) {
    // Channel paused - need to refill or reopen
    console.log("Channel needs refill");
  }
  // Handle other errors
}
```

## Configuration

```typescript
const client = new ChannelMiniCoverClient({
  account,
  contractAddress: "0x...", // Custom contract address
  rpcUrl: "https://...", // Custom RPC URL
});
```

## Security Considerations

- **Bond Size**: Ensure `D + B ≥ W` where W is max unpaid window
- **Private Keys**: Securely manage account private keys
- **Expiry**: Set reasonable channel expiry times
- **Monitoring**: Monitor bond balance and channel state

## Contract Integration

The client integrates with the `ChannelMiniCover` smart contract which provides:

- `postBond(tokenAddress, amount)` - Post reusable bond
- `openChannel(channelId, server, tokenAddress, deposit, expiry)` - Open payment channel
- `claimPayment(channelId, cumulativePaid, signature)` - Server claims payment
- `closeChannel(channelId)` - Client withdraws remaining deposit
- Bond slashing on insufficient channel funds

## License

MIT
