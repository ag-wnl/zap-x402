# Channel Mini Cover Implementation

This document describes the implementation of the **channel-mini-cover** payment scheme - a faster alternative to x402-flash with zero server loss guarantee.

## Overview

Channel mini cover combines deposit channels with reusable bonds to enable:

- ⚡ **Faster payments**: Off-chain signatures for immediate service delivery
- 🔒 **Zero server loss**: Safety invariant D + B ≥ W guarantees server protection
- 💰 **Capital efficiency**: Reusable bonds across multiple channels
- 🛡️ **Automatic slashing**: Bond penalties for insufficient channel funds

## Architecture

### Components Added

1. **Smart Contract** (`ChannelMiniCover.sol`)

   - Manages deposit channels and reusable bonds
   - Handles payment claims with signature verification
   - Implements slashing for insufficient funds

2. **Server Middleware**

   - Extended payment middleware to recognize channel-mini-cover
   - Header verification (`X402-Channel-Id`, `X402-Paid`, `X402-Sig`)
   - In-memory channel state tracking

3. **Client Library** (`x402-fetch-channel-mini-cover`)

   - Channel and bond management
   - Automatic signature generation
   - Fetch wrapper with payment headers

4. **Frontend UI**
   - Bond management interface
   - Channel creation and monitoring
   - Payment simulation tools

## Payment Flow

### 1. Setup (One-time)

```typescript
// Post reusable bond
await client.postBond(tokenAddress, bondAmount);

// Open deposit channel
const channelId = await client.openChannel(
  serverAddress,
  tokenAddress,
  depositAmount,
  expiryTime
);
```

### 2. Per Request

```typescript
// Client increments cumulative amount
channel.cumulativePaid += pricePerCall;

// Generate signature
const signature = await client.signPayment(channelId, channel.cumulativePaid);

// Add headers to request
headers.set("X402-Channel-Id", channelId);
headers.set("X402-Paid", channel.cumulativePaid.toString());
headers.set("X402-Sig", signature);
```

### 3. Server Processing

```typescript
// Verify signature and payment progression
if (newPaid <= lastPaid) return 400;
if (newPaid - lastPaid < routePrice) return 400;

// Update channel state atomically
channelStates.set(channelId, { lastPaid: newPaid, isActive: true });

// Serve immediately
next();
```

### 4. Settlement (Periodic)

```solidity
// Server claims payment delta
claimPayment(channelId, cumulativePaid, signature)

// If insufficient deposit:
// 1. Transfer available deposit
// 2. Slash bond for shortfall
// 3. Pause channel
```

## Smart Contract API

### Bond Management

```solidity
// Post reusable bond
function postBond(address tokenAddress, uint256 amount) external

// Withdraw bond (when no active channels)
function withdrawBond(address tokenAddress, uint256 amount) external

// Get bond balance
function getBondBalance(address client, address tokenAddress) external view returns (uint256)
```

### Channel Management

```solidity
// Open deposit channel
function openChannel(
    bytes16 channelId,
    address server,
    address tokenAddress,
    uint256 deposit,
    uint256 expiry
) external

// Server claims payment
function claimPayment(
    bytes16 channelId,
    uint256 cumulativePaid,
    bytes calldata signature
) external

// Client closes channel (after expiry)
function closeChannel(bytes16 channelId) external
```

## Safety Invariant

**D + B ≥ W** where:

- **D** = Channel deposit
- **B** = Client bond balance
- **W** = Maximum unpaid window (server's risk tolerance)

This guarantees zero server loss even if:

- Client stops paying mid-stream
- Channel runs out of deposit
- Network issues prevent immediate settlement

## Usage Examples

### Basic Integration

```typescript
import { createChannelMiniCoverFetch } from "x402-fetch-channel-mini-cover";

// One-time setup
const fetchWithPayment = await createChannelMiniCoverFetch(
  account, // Wallet account
  serverAddress, // Server address
  tokenAddress, // USDC address
  BigInt(1_000_000), // 1 USDC deposit
  BigInt(100_000), // 0.1 USDC bond
  BigInt(1_000), // 0.001 USDC per call
  24 // 24 hour expiry
);

// Use like regular fetch
const response = await fetchWithPayment("/api/data");
```

### Advanced Management

```typescript
import { ChannelMiniCoverClient } from "x402-fetch-channel-mini-cover";

const client = new ChannelMiniCoverClient({ account });

// Post bond once, reuse across channels
await client.postBond(tokenAddress, BigInt(1_000_000)); // 1 USDC

// Open multiple channels
const channel1 = await client.openChannel(
  server1,
  tokenAddress,
  deposit,
  expiry
);
const channel2 = await client.openChannel(
  server2,
  tokenAddress,
  deposit,
  expiry
);

// Get wrapped fetch for each channel
const fetch1 = client.wrapFetch(channel1, pricePerCall);
const fetch2 = client.wrapFetch(channel2, pricePerCall);
```

## Server Integration

### Express Middleware

```typescript
import { multiSchemePaymentMiddleware } from "x402-express-flash";

const middleware = multiSchemePaymentMiddleware(
  paymentAddress,
  {
    "GET /api/data": {
      price: "$0.001",
      network: "base-sepolia",
    },
  },
  { url: "http://localhost:3000" }
);

app.use(middleware);
```

The middleware automatically detects channel-mini-cover headers and processes them accordingly.

## Frontend UI

The demo frontend includes a comprehensive management interface:

- **Overview**: Bond balance and active channel summary
- **Bonds**: Post/withdraw bond functionality
- **Channels**: Open/close channels, view channel details
- **Payment**: Simulate payments and signature generation

Access at `/` in the demo frontend after connecting your wallet.

## Deployment

### 1. Deploy Contract

```bash
cd settlement-layer
forge script script/DeployChannelMiniCover.sol:DeployChannelMiniCover --rpc-url $RPC_URL --private-key $PRIVATE_KEY --broadcast
```

### 2. Update Contract Address

Update the contract address in:

- `demo-frontend/src/hooks/useChannelMiniCover.ts`
- `x402-fetch-channel-mini-cover/index.ts`

### 3. Start Services

```bash
# Start demo server
cd demo-api-server && npm start

# Start frontend
cd demo-frontend && npm run dev
```

## Comparison with x402-flash

| Feature                | x402-flash                 | channel-mini-cover        |
| ---------------------- | -------------------------- | ------------------------- |
| **Speed**              | Transaction per request    | Signature per request     |
| **Server Risk**        | Escrow protection          | Zero loss guarantee       |
| **Capital Efficiency** | Per-server escrows         | Reusable bonds            |
| **Setup Cost**         | Medium (escrow per server) | Low (bond once)           |
| **Gas Cost**           | High (tx per request)      | Low (periodic settlement) |

## Security Considerations

### For Clients

- Secure private key management for signing
- Monitor bond balance to prevent slashing
- Set appropriate channel expiry times
- Ensure D + B ≥ expected usage

### For Servers

- Implement periodic settlement tasks
- Monitor channel states for anomalies
- Set appropriate maximum unpaid windows
- Validate signatures correctly

### Smart Contract Security

- Reentrancy protection on all state changes
- Overflow protection on arithmetic operations
- Access control on admin functions
- Emergency pause mechanisms

## Monitoring & Analytics

Track key metrics:

- Bond utilization rates
- Channel success/failure rates
- Settlement frequency and amounts
- Slashing events and recovery
- Average payment latency

## Troubleshooting

### Common Issues

**Channel Payment Failed**

- Check channel is active and not paused
- Verify sufficient deposit + bond balance
- Confirm signature generation is correct

**Transaction Reverts**

- Check token allowances are sufficient
- Verify channel hasn't expired
- Confirm signatures match expected format

**Server 402 Responses**

- Channel may be paused after slashing
- Need to refill deposit or reopen channel
- Check server endpoint configuration

## Future Enhancements

Potential improvements:

- Multi-token bond support
- Channel renewal without closing
- Batch settlement optimization
- Cross-chain bridge integration
- Advanced slashing policies

## Contributing

To extend or modify the channel-mini-cover implementation:

1. Smart contracts in `settlement-layer/src/`
2. Server middleware in `x402-express-flash/` and `demo-api-server/src/middleware/`
3. Client library in `x402-fetch-channel-mini-cover/`
4. Frontend components in `demo-frontend/src/components/channel-mini-cover/`

Follow the existing patterns for consistency and run full integration tests before deployment.
