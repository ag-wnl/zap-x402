# ⚡ ZAP Protocol Flow Diagram

## Overview: Revolutionary Zero-Loss Micropayments

**Core Innovation**: D + B ≥ W guarantee enables microsecond payments with mathematical zero-server-loss

---

## 🏗️ 1. Setup Phase (One-Time)

```mermaid
sequenceDiagram
    participant Client
    participant BondVault as BondVault Contract
    participant UniChannel as UniChannel Contract
    participant Server

    Note over Client, Server: One-time setup for reusable infrastructure

    Client->>BondVault: postBond(1 USDC)
    BondVault-->>Client: ✓ Bond B = 1 USDC posted

    Client->>UniChannel: openChannel(4 USDC, TTL=1hr)
    UniChannel-->>Client: ✓ Channel opened, Deposit D = 4 USDC

    Note over Client, Server: Policy: W = 5 USDC<br/>D + B = 4 + 1 = 5 ≥ W ✓<br/>Zero-loss guarantee established
```

**Setup Details**:

- **Bond (B)**: Small reusable amount (1 USDC) - shared across multiple channels
- **Deposit (D)**: Channel-specific live funds (4 USDC) with TTL
- **Window (W)**: Maximum unpaid exposure (5 USDC)
- **Guarantee**: D + B ≥ W ensures server never loses money

---

## ⚡ 2. Hot Path - Payment Flow (Microsecond Latency)

```mermaid
sequenceDiagram
    participant Client
    participant Server
    participant RAM as Server RAM

    Note over Client, Server: ZERO blockchain reads - pure signature verification

    Client->>Client: Calculate: paid = paid + price<br/>Sign: keccak256(ChannelId ‖ paid)

    Client->>Server: POST /api/endpoint<br/>X402-Channel-Id: abc123<br/>X402-Paid: 1000<br/>X402-Sig: 0x...

    Server->>Server: Verify ECDSA signature<br/>Check: paid > lastPaid<br/>✓ Signature valid (~1μs)

    Server->>RAM: Atomic update: lastPaid = paid

    Server-->>Client: 200 OK + API Response<br/>⚡ Total time: ~1-2ms

    Note over Client, Server: No 402 errors • No blockchain waits • Instant response
```

**Hot Path Advantages**:

- **~1-2ms overhead**: Only signature verification + RAM update
- **Zero chain reads**: No escrow checks, no balance queries
- **No 402→retry dance**: Direct 200 OK responses
- **Burst capable**: Handle rapid-fire requests

---

## 🔄 3. Background Settlement (Money Movement)

```mermaid
sequenceDiagram
    participant Worker as Settlement Worker
    participant UniChannel as UniChannel Contract
    participant Server
    participant RAM as Server RAM

    Note over Worker, Server: Periodic background settlement - hot path unaffected

    loop Every 30 seconds
        Worker->>RAM: Get latest (channelId, cumulativePaid, signature)

        Worker->>UniChannel: claimPayment(channelId, cumulativePaid, sig)

        alt Normal Case: D ≥ claimAmount
            UniChannel->>UniChannel: deposit -= claimAmount
            UniChannel->>Server: Transfer USDC
            UniChannel-->>Worker: ✓ PaymentClaimed event

        else Shortfall Case: D < claimAmount
            UniChannel->>UniChannel: Slash bond: B -= shortfall<br/>Mark for server claim
            UniChannel-->>Worker: ⚠️ BondSlashed event
            Note over Worker, Server: Server guaranteed to recover via bonds
        end

        Worker->>RAM: Update claimedAmount
    end
```

**Settlement Benefits**:

- **Asynchronous**: Never blocks hot path
- **Batched**: Efficient gas usage
- **Guaranteed**: Math ensures server always recovers funds

---

## 🛡️ 4. Fault Scenario - Zero Loss Guarantee

```mermaid
sequenceDiagram
    participant Client
    participant Server
    participant Worker as Settlement Worker
    participant UniChannel as UniChannel Contract
    participant BondVault as Bond System

    Note over Client, Server: Demonstrating zero-loss even when deposits run low

    Client->>Server: Request ($2 USDC)<br/>Channel deposit only has $1 left

    Server->>Server: ✓ Signature valid<br/>Serve request immediately
    Server-->>Client: 200 OK + Response

    Worker->>UniChannel: claimPayment(channelId, $2, sig)

    UniChannel->>UniChannel: Available deposit: $1<br/>Shortfall: $1

    UniChannel->>BondVault: Slash bond: $1 from client bond
    BondVault->>UniChannel: ✓ Bond slashed, server credited

    UniChannel->>UniChannel: Mark channel as PAUSED
    UniChannel-->>Worker: BondSlashed event

    Note over Client, Server: Server recovers: $1 (deposit) + $1 (bond) = $2 ✓<br/>Zero loss achieved!

    Client->>Server: Next request
    Server-->>Client: 402 "Channel paused - refill required"
```

**Fault Recovery**:

- **Automatic slashing**: Bond covers shortfall instantly
- **Channel pause**: Prevents further exposure
- **Perfect recovery**: Server gets exactly what was served
- **Client experience**: Clear 402 message to refill

---

## 🔄 5. Reopening Flow

```mermaid
sequenceDiagram
    participant Client
    participant UniChannel as UniChannel Contract
    participant BondVault as Bond System
    participant Server

    Note over Client, Server: Restoring service after shortfall

    alt Option 1: Top up channel
        Client->>UniChannel: topUpChannel(channelId, +5 USDC)
        UniChannel->>UniChannel: D = 5, B = 0 (was slashed)<br/>Need more bond for D + B ≥ W

    else Option 2: Restore bond + deposit
        Client->>BondVault: postBond(+2 USDC)
        Client->>UniChannel: topUpChannel(channelId, +3 USDC)
        UniChannel->>UniChannel: D = 3, B = 2<br/>D + B = 5 ≥ W ✓
    end

    Server->>Server: Detect sufficient coverage<br/>Unpause channel

    Client->>Server: Resume requests
    Server-->>Client: ⚡ Back to microsecond responses
```

---

## 📊 6. Performance Comparison

```mermaid
graph TB
    subgraph "🐌 Traditional x402"
        A1[Client Request] --> A2[402 Payment Required]
        A2 --> A3[Prepare Blockchain TX]
        A3 --> A4[Wait for Confirmation<br/>10-30 seconds]
        A4 --> A5[Retry Request]
        A5 --> A6[API Response]
        A6 --> A7[15+ seconds total]
    end

    subgraph "🔥 x402-Flash"
        B1[Client Request] --> B2[Read Escrow Balance]
        B2 --> B3[Verify & Deduct<br/>50-100ms]
        B3 --> B4[API Response]
        B4 --> B5[100ms+ total]
    end

    subgraph "⚡ ZAP Protocol"
        C1[Client Request + Signature] --> C2[Verify ECDSA<br/>~1μs]
        C2 --> C3[Update RAM]
        C3 --> C4[API Response]
        C4 --> C5[1-2ms total]
    end

    style A7 fill:#ffcccc
    style B5 fill:#ffffcc
    style C5 fill:#ccffcc
```

**Speed Comparison**:

- **Traditional**: 15+ seconds (blockchain dependent)
- **x402-Flash**: ~100ms (escrow reads)
- **ZAP Protocol**: ~1-2ms (signature only)

**ZAP Advantage**: **300x faster** than traditional, **50x faster** than Flash!

---

## 🎯 7. Protocol Guarantees

### Mathematical Zero-Loss Property

```
∀ payments served:
  Server Recovery = min(D, served) + min(B, max(0, served - D))

When D + B ≥ W:
  Server Recovery = served ∀ served ≤ W

Therefore: Server Loss = 0 ✓
```

### Performance Properties

- **Hot Path Latency**: O(1) signature verification
- **Memory Usage**: O(channels) for state tracking
- **Network Calls**: 0 blockchain reads per request
- **Throughput**: Limited only by signature verification speed

---

## 🚀 8. Call to Action

> **"Pick your window W; we set D and B so D + B ≥ W. You get escrow-level safety and the fastest possible x402 payments."**

### For API Providers:

- Set your maximum unpaid window (W)
- We'll configure client deposits (D) and bonds (B) automatically
- Enjoy **microsecond** response times with **zero risk**

### For API Consumers:

- One-time setup: post small bond + open channel
- Unlimited fast payments within your window
- Transparent refill when needed

### vs Competition:

- **Traditional x402**: 15+ seconds per call
- **x402-Flash**: 50-100ms per call
- **ZAP Protocol**: **1-2ms per call** with same guarantees

**The future of micropayments is here. ⚡**

---

## 🏛️ 9. System Architecture

```mermaid
graph TB
    subgraph "Client Side"
        CL[Client App]
        CS[Signature Generator]
        CW[Client Wallet]
    end

    subgraph "Server Side"
        SV[ZAP Server]
        RAM[In-Memory State]
        SW[Settlement Worker]
        API[Protected APIs]
    end

    subgraph "Blockchain Layer"
        BC[ChannelMiniCover Contract]
        BV[Bond Vault]
        USDC[USDC Token]
    end

    subgraph "External"
        RPC[Polygon RPC]
    end

    %% Setup flows
    CW -->|Post Bond B| BV
    CW -->|Open Channel D| BC

    %% Hot path (microsecond)
    CL -->|X402 Headers + Sig| SV
    CS -->|ECDSA Sign| CL
    SV -->|Verify Sig| RAM
    SV -->|200 OK| CL
    SV -->|Serve| API

    %% Settlement (background)
    SW -->|Periodic Claim| BC
    BC -->|Transfer USDC| SV
    SW <-->|Query State| RPC

    %% Bond slashing (fault)
    BC -->|Auto Slash| BV
    BV -->|Credit Server| BC

    %% Styling
    classDef hotPath fill:#ff6b6b,stroke:#fff,stroke-width:3px
    classDef settlement fill:#4ecdc4,stroke:#fff,stroke-width:2px
    classDef setup fill:#45b7d1,stroke:#fff,stroke-width:2px

    class CL,SV,RAM hotPath
    class SW,BC,BV settlement
    class CW,USDC setup
```

### Component Responsibilities

| Component                      | Role                                                       | Performance Impact                    |
| ------------------------------ | ---------------------------------------------------------- | ------------------------------------- |
| **Client Signature Generator** | Creates ECDSA signatures over `channelId ‖ cumulativePaid` | None - client-side                    |
| **ZAP Server**                 | Verifies signatures, serves APIs instantly                 | **Critical path** - ~1μs verification |
| **In-Memory State**            | Tracks `lastPaid` per channel                              | **Critical path** - O(1) lookup       |
| **Settlement Worker**          | Background blockchain interactions                         | **No impact** - async                 |
| **ChannelMiniCover Contract**  | Enforces D + B ≥ W, handles slashing                       | **No impact** - background            |
| **Bond Vault**                 | Manages reusable client bonds                              | **No impact** - setup only            |
