# 🚀 ZAP Protocol Demo Script (1 Hour Demo Ready)

## Quick Start Commands

### 1. Start Backend (Terminal 1)

```bash
cd /Users/agwnl/Developer/dev/x402-flash/demo-api-server
pnpm start
```

_Wait for: "Server listening on port 3002"_

### 2. Start Frontend (Terminal 2)

```bash
cd /Users/agwnl/Developer/dev/x402-flash/demo-frontend
pnpm dev
```

_Wait for: "Local: http://localhost:3000"_

---

## 🔥 ZAP Protocol Tests

### Test 1: Check ZAP Protocol is Active

```bash
curl -s http://localhost:3002/hello | jq .
```

**Expected**: `{"scheme": "zap", "network": "polygon-amoy"}`

### Test 2: Check Both Endpoints

```bash
# Hello endpoint ($0.001 USDC)
curl -s http://localhost:3002/hello | jq .

# Random endpoint ($0.0001 USDC)
curl -s http://localhost:3002/random | jq .
```

---

## ⚡ ZAP Payment Flow Demo

### Test 3: ZAP Scheme Payment (X-Payment header)

```bash
# Create payment data
PAYMENT_DATA='{"x402Version":1,"scheme":"zap","network":"polygon-amoy","payload":"0xdeadbeef1234"}'
ENCODED=$(echo -n "$PAYMENT_DATA" | base64)

# Make ZAP payment
curl -s -X GET "http://localhost:3002/hello" \
  -H "X-Payment: $ENCODED" \
  -H "Accept: application/json" | jq .
```

**Expected**: `{"message": "Hello, world!"}`

### Test 4: Channel Mini Cover Payment (Revolutionary Zero Server Loss)

```bash
# Make channel payment with D + B ≥ W guarantee
curl -s -X GET "http://localhost:3002/random" \
  -H "X402-Channel-Id: 1234567890abcdef1234567890abcdef" \
  -H "X402-Paid: 1000" \
  -H "X402-Sig: 0xdeadbeef1234567890abcdef1234567890abcdef1234567890abcdef1234567890ab" \
  -H "Accept: application/json" | jq .
```

**Expected**: `{"value": [random_number]}`

### Test 5: Show Payment Response Headers

```bash
curl -s -X GET "http://localhost:3002/random" \
  -H "X402-Channel-Id: abcdef123456789abcdef123456789ab" \
  -H "X402-Paid: 2000" \
  -H "X402-Sig: 0x1111111111111111111111111111111111111111111111111111111111111111ab" \
  -H "Accept: application/json" -D /tmp/headers.txt > /dev/null

echo "=== ZAP Payment Response ==="
grep X-Payment-Response /tmp/headers.txt | cut -d' ' -f2 | base64 -d | jq .
```

---

## 🎯 Demo Talking Points

### 1. ZAP Protocol Features ⚡

- **Two Payment Schemes**: ZAP + Channel Mini Cover
- **Sub-second API responses**: No blockchain reads needed
- **Polygon Amoy**: Real testnet integration ready
- **Zero Server Loss**: D + B ≥ W mathematical guarantee

### 2. Channel Mini Cover Innovation 🔥

- **D** = Deposit channel amount
- **B** = Reusable bond amount
- **W** = Max unpaid window
- **Guarantee**: D + B ≥ W (automatic bond slashing if violated)

### 3. Real Settlement Layer 🔒

- `ChannelMiniCover.sol` smart contract ready
- Off-chain ECDSA signature validation
- Automatic bond slashing on shortfall
- Reusable bonds across multiple channels

---

## 📱 Frontend Demo

1. **Open**: http://localhost:3000
2. **Connect Wallet**: MetaMask/WalletConnect
3. **Test ZAP Payments**: Click API endpoints
4. **Show Network**: Polygon Amoy integration

---

## 🐛 Troubleshooting

### Backend Issues

```bash
# Kill any running processes
pkill -f "demo-api-server"
cd /Users/agwnl/Developer/dev/x402-flash/demo-api-server
rm -rf dist && pnpm start
```

### Frontend Issues

```bash
# Kill and restart frontend
pkill -f "next dev"
cd /Users/agwnl/Developer/dev/x402-flash/demo-frontend
rm -rf .next && pnpm dev
```

### Quick Health Check

```bash
# Check if both servers are running
lsof -i :3000  # Frontend
lsof -i :3002  # Backend
```

---

1. **"This is ZAP - the revolutionary micropayment protocol"**

   - Show 402 response: `curl -s http://localhost:3002/hello | jq .`

2. **"Two payment schemes - both instant, zero server loss"**

   - ZAP scheme payment demo
   - Channel Mini Cover payment demo

3. **"Real settlement layer with mathematical guarantees"**

   - Show D + B ≥ W in code
   - Explain bond slashing mechanism

4. **"Production ready on Polygon"**
   - Show smart contracts compiled
   - Show frontend integration working
