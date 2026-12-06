#!/usr/bin/env bash
# End-to-end demo on testnet: faucet tBTC -> deposit -> mandate -> pay a shop in fUSD -> read the libreta.
set -uo pipefail
NET="--network testnet --source fiado-admin"
ADMIN=$(stellar keys address fiado-admin)
stellar keys address fiado-tienda >/dev/null 2>&1 || stellar keys generate fiado-tienda --network testnet >/dev/null
TIENDA=$(stellar keys address fiado-tienda)
# Every step stops the demo on failure (no half-run that still prints "done").
run() {
  local kind=$1; shift
  local out
  if ! out=$(npx ctg "$kind" "$1" $NET --no-resolve-aliases -- "${@:2}" 2>&1); then
    echo "✖ $1 failed:"; echo "$out" | grep -E "Error|error|Hint" | head -5; exit 1
  fi
  echo "$out" | grep -E "✔|^ℹ \"|^ℹ \[|^ℹ [0-9]" | tail -1
}
inv() { run invoke "$@"; }
rd()  { echo -n "$1 → "; run read "$@"; }

npx ctg invoke tbtc.faucet $NET --no-resolve-aliases -- --to "$ADMIN" >/dev/null 2>&1 || echo "ℹ faucet already used by this address (one-time), continuing"
inv libreta.deposit --user "$ADMIN" --amount 100000         # 0.01 BTC as backing (priced by the oracle)
inv libreta.set_mandate --user "$ADMIN" --per_payment_cap 1000000000 --daily_cap 3000000000
inv libreta.pay --user "$ADMIN" --payee "$TIENDA" --amount 250000000 --memo tienda   # 25 fUSD
rd libreta.position --user "$ADMIN"
rd libreta.health --user "$ADMIN"
rd libreta.statement --user "$ADMIN"
rd fusd.balance --id "$TIENDA"
rd credit_pool.outstanding
