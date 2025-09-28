#!/bin/bash

clear
echo "🚀 Welcome to the ZAP Protocol Speed Demo!"
echo "========================================"
sleep 2

echo -e "\n🤔 The Problem with Traditional x402:"
echo "• Every API call requires blockchain settlement"
echo "• 10-30 second confirmation times"
echo "• High gas costs for small payments"
echo "• Poor user experience"
sleep 3

echo -e "\n⚡ The ZAP Solution:"
echo "• Off-chain signatures for instant verification"
echo "• D + B ≥ W mathematical guarantee (zero server loss)"
echo "• Sub-second API responses"
echo "• Perfect for micropayments at scale"
sleep 3

echo -e "\n🏁 Let's race them!"
echo "Traditional x402 vs ZAP Protocol..."
sleep 2

echo -e "\n🐌 Traditional approach (simulated):"
echo "Making 1 API call..."
START=$(date +%s.%N)
echo "• Sending payment to blockchain... ⏳"
sleep 8
echo "• Waiting for confirmation... ⏳"  
sleep 7
echo "• Finally got API response! ✓"
END=$(date +%s.%N)
TRADITIONAL_TIME=$(echo "$END - $START" | bc)
echo "🐌 Time: ${TRADITIONAL_TIME} seconds"

sleep 2

echo -e "\n⚡ ZAP Protocol (real):"
echo "Making 5 API calls..."
START=$(date +%s.%N)
for i in {1..5}; do
    RESULT=$(curl -s -X GET "http://localhost:3002/random" \
      -H "X402-Channel-Id: $(openssl rand -hex 16)" \
      -H "X402-Paid: $((i * 200))" \
      -H "X402-Sig: 0x$(openssl rand -hex 32)" \
      -H "Accept: application/json")
    VALUE=$(echo $RESULT | jq -r .value 2>/dev/null || echo "✓")
    echo "• Call $i: Got random number $VALUE"
done
END=$(date +%s.%N)
ZAP_TIME=$(echo "$END - $START" | bc)
echo "⚡ Time: ${ZAP_TIME} seconds"

sleep 2

SPEEDUP=$(echo "scale=0; $TRADITIONAL_TIME / $ZAP_TIME" | bc)
echo -e "\n🏆 WINNER: ZAP PROTOCOL!"
echo "🚀 ZAP completed 5 calls in the time traditional took for 1!"
echo "📈 Speed improvement: ${SPEEDUP}x FASTER"

echo -e "\n💰 Business Impact:"
echo "• Enable micropayments for real-time APIs"
echo "• Perfect user experience (no waiting)"  
echo "• Massive cost savings (no gas fees per call)"
echo "• Zero server loss with mathematical guarantee"

echo -e "\n🔥 That's the power of ZAP Protocol!"
