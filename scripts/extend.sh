#!/usr/bin/env bash
# Prepay storage rent so the first user does not pay ~150x the normal fee (Caatinga issue #359).
set -euo pipefail
for id in $(node -e 'const a=require("./caatinga.artifacts.json");const n=a.networks?.testnet?.contracts??a.contracts??{};for(const c of Object.values(n))console.log(c.contractId)'); do
  stellar contract extend --id "$id" --ledgers-to-extend 500000 --durability persistent --network testnet --source fiado-admin || true
done
