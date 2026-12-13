# Fiado: the corner-shop tab, on Soroban

## The idea

Every neighbourhood shop in Latin America keeps a **"fiado" notebook**. The shopkeeper knows you, knows you can pay, and writes it down: "Doña Marta, $12,000, milk and bread". You pay later. You don't sell anything to buy today.

**Fiado** brings that notebook to Stellar. You hold bitcoin and don't want to sell it: you would lose the exposure and, in many countries, realise a taxable gain. There is no canonical BTC on Stellar testnet, so the demo uses **tBTC**; in production it would be a bridged or anchored BTC exposed as a SAC. With Fiado:

1. **You deposit your bitcoin** as backing in your tab (the *libreta*).
2. **You pay anyone in dollars.** Each payment borrows *exactly* that amount from the credit pool and becomes a line in your tab: to whom, how much, the fee and a memo.
3. **The contracts enforce your mandate:** a per-payment cap, a daily cap and a minimum backing of 150 %. If bitcoin falls, the guard refuses risky payments.
4. **Anyone can collect a past-due tab.** If backing drops below 120 %, a liquidator repays part of the debt and receives BTC with a 5 % bonus. It is permissionless: there is no privileged keeper.
5. **Savers fund the pool** and earn the fee on every payment (0.5 %). Idle dollars earn in Blend.

Inspired by Ardoise (pay from your bitcoin without selling it, with a mandate the contracts enforce), simplified for Stellar.

## Why it is composable

Each responsibility lives in its own contract, and they call each other:

| Contract | Role | Calls |
|---|---|---|
| `test_token` ×2 | SEP-41 test tokens: tBTC (collateral) and fUSD (the dollar), with a faucet | — |
| `price_oracle` | BTC/USD price with a timestamp and a circuit breaker | — |
| `yield_feed` | Etherfuse bond yields | — |
| `margin_guard` | Computes the backing ratio and says yes or no to new debt | `price_oracle` |
| `credit_pool` | Savers' pool. Lends only to its wired libreta, invests idle dollars in Blend | token, Blend, `yield_feed` |
| `libreta` | The user's account: collateral, mandate, payments, statement, liquidation | `margin_guard`, `credit_pool`, tBTC, dollar token |

The guard and the oracle are swappable: the libreta only knows their addresses, which Caatinga resolves and wires. See [architecture.md](architecture.md).
