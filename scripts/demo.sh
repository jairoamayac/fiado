#!/usr/bin/env bash
# End-to-end demo on testnet: faucet tBTC -> deposit -> mandate -> pay a shop in fUSD -> read the libreta.
set -uo pipefail
NET="--network testnet --source fiado-admin"
ADMIN=$(stellar keys address fiado-admin)
stellar keys address fiado-tienda >/dev/null 2>&1 || stellar keys generate fiado-tienda --network testnet >/dev/null
TIENDA=$(stellar keys address fiado-tienda)
inv() { npx ctg invoke "$1" $NET --no-resolve-aliases -- "${@:2}" 2>&1 | grep -E "Hint|✔|^ℹ \"|^ℹ \[|^ℹ [0-9]" | tail -1; }
rd()  { echo -n "$1 → "; npx ctg read "$1" $NET --no-resolve-aliases -- "${@:2}" 2>&1 | grep -E "Hint|✔|^ℹ \"|^ℹ \[|^ℹ [0-9]" | tail -1; }

inv tbtc.faucet --to "$ADMIN" || true                      # 0.01 tBTC (one-time per address)
inv libreta.deposit --user "$ADMIN" --amount 100000         # 0.01 BTC = 1,000 USD at 100k
inv libreta.set_mandate --user "$ADMIN" --per_payment_cap 1000000000 --daily_cap 3000000000
inv libreta.pay --user "$ADMIN" --payee "$TIENDA" --amount 250000000 --memo tienda   # 25 fUSD
rd libreta.position --user "$ADMIN"
rd libreta.health --user "$ADMIN"
rd libreta.statement --user "$ADMIN"
rd fusd.balance --id "$TIENDA"
rd credit_pool.outstanding
