#!/usr/bin/env bash
# Sync the real BTC/USD price from Reflector (SEP-40, testnet) into Fiado's oracle.
#   bash scripts/relayer.sh             -> one sync
#   bash scripts/relayer.sh --loop      -> every 5 min
#   bash scripts/relayer.sh --crash 50  -> demo: publish BTC 50 % below Reflector
set -uo pipefail
REFLECTOR="${REFLECTOR:-CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63}" # Reflector CEX/DEX, 14 decimals
ORACLE=$(python3 -c "import json;print(json.load(open('caatinga.artifacts.json'))['networks']['testnet']['contracts']['price_oracle']['contractId'])")
DROP=0
if [[ "${1:-}" == "--crash" ]]; then DROP="${2:-50}"; fi

sync() {
  raw=$(stellar contract invoke --id "$REFLECTOR" --source fiado-admin --network testnet --send=no \
    -- lastprice --asset '{"Other":"BTC"}' | python3 -c "import json,sys;print(json.load(sys.stdin)['price'])")
  price=$(python3 -c "print(int($raw) // 10**7 * (100 - $DROP) // 100)") # 14 -> 7 decimals
  echo "Reflector BTC = $(python3 -c "print(round($raw/1e14,2))") USD -> oracle $price (drop ${DROP}%)"
  stellar contract invoke --id "$ORACLE" --source fiado-admin --network testnet \
    -- set_price --price "$price" >/dev/null && echo "ok set_price"
}

if [[ "${1:-}" == "--loop" ]]; then
  while true; do sync; sleep 300; done
else
  sync
fi
