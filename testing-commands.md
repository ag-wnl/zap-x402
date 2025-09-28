```
PAYMENT_DATA='{"x402Version":1,"scheme":"zap","network":"polygon-amoy","payload":"0xdeadbeef1234"}'
ENCODED=$(echo -n "$PAYMENT_DATA" | base64)
echo "Testing ZAP payment with: $ENCODED"
```

```
PAYMENT_DATA='{"x402Version":1,"scheme":"zap","network":"polygon-amoy","payload":"0xdeadbeef1234"}'
ENCODED=$(echo -n "$PAYMENT_DATA" | base64)
curl -s -X GET "http://localhost:3002/hello" \
  -H "X-Payment: $ENCODED" \
  -H "Accept: application/json" | jq .
```
