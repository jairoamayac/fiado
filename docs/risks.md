# Composability risks

To be upfront: the contracts are **not audited** and run on testnet with test assets.

## 1. Dependency upgrades

On Soroban, an upgraded contract (`update_current_contract_wasm`) **keeps its address and its storage**. The libreta stores addresses, not code: if the guard or the oracle changed behaviour, the libreta would not notice.

- **No contract exposes `upgrade` today.** All six are immutable. To change a piece, a new one is deployed along with a new libreta. Caatinga records the new `contractId` and `wasmHash` in `caatinga.artifacts.json`, so every change is in Git history.
- Every contract exposes `version()`, and `postDeployRead` checks the wiring after each deploy.
- Before each demo, `ctg status` compares the deployed hashes with the local ones.
- **Remaining risk:** the guard's `admin` can change the margin parameters (`set_params`), and the oracle's `admin` can change the relayer or force a price (`override_price`). Both are trusted. In production they would sit behind a multisig with a timelock.

## 2. Re-entrancy

The Soroban host **forbids** a contract from re-entering itself while it is on the call stack (`Error(Context, InvalidAction)`). That is why there are no re-entrancy guards in storage: they would never fire and would cost a read on every call.

Even so:
- Checks-effects-interactions is applied: the debt and the tab are written **before** calling the pool or the token.
- The test `host_rejects_reentry_from_a_hostile_dependency` sets up a hostile guard that tries to call `libreta.pay` again from `check_borrow`. The test requires the nested call never to succeed and at most one payment to go out. If a future host version allowed it, the test would fail.

## 3. Hostile or faulty dependencies

- **Oracle.** A manipulated or stale price is the main risk. Mitigations:
  - a price older than 1 hour is refused for new debt;
  - only one authorised relayer can publish;
  - the price must be greater than zero;
  - liquidations accept any price, so a dead oracle cannot block closing risk.
- **Circuit breaker (since 2026-12-06).** A relayer update cannot move the price by more than 30 % (`PriceJump`). It was motivated by the Feb-2026 USTRY/Reflector attack, where ~$10.2M was borrowed against a 100x-inflated price in a Blend pool. Only the admin can bypass it with `override_price`, which emits an `override` event visible on-chain.
- **Collateral token.** On testnet it is our tBTC. In production it would be a bridged BTC exposed as a SAC, and its issuer or bridge would be an extra trust assumption.
- **The pool lends only to its wired libreta**, set once. A third party cannot borrow.
- **Blend (external dependency).** `credit_pool_blend` supplies up to 80 % of its dollars to Blend's `TestnetV2` pool.
  - If Blend freezes or changes, as Blend v2's backstop did after the Comet incident of 2026-08-25, `invested()` uses `try_get_reserve` and `try_get_positions` and counts the position as 0.
  - Payments, deposits and withdrawals keep working with the local liquidity (test `a_broken_blend_does_not_brick_the_pool`).
  - Whatever stays in Blend is recovered with `divest` when Blend answers again.
- **Etherfuse feed.** It trusts a relayer that copies Etherfuse's public API. It is only a benchmark rate: no money flow depends on it, and `set_rate` refuses values above 100 %.

## 4. Non-root authorization

`repay` and `liquidate` require the payer to also authorise the nested token `transfer`. The tests build that tree explicitly with `mock_auths` and check that it **fails** without the sub-invocation.

The libreta never uses `authorize_as_current_contract`. It does not need it, because it is always the direct caller of whatever it moves from its own balance.

The `credit_pool` **does** use it, for exactly one thing. When it supplies to Blend, Blend moves the tokens with `transfer(pool, blend, n)`, a call one level below the pool. The pool pre-authorises exactly that transfer (fixed contract, function and arguments), nothing else.

## 5. Accepted economic risks

- **Bad debt.** If bitcoin falls faster than liquidators act, the pool takes the loss. There is no insurance fund.
- **No interest over time.** There is only a fixed fee per payment (0.5 %).
- **Bounded statement.** The libreta keeps the last 50 lines per user. The full history lives in the `pay` events.

## 6. Storage rent (TTL) and emergencies

- **TTL.** Right after deploy, TTLs are at the minimum and the first user would pay the rent (Caatinga issue #359). `scripts/extend.sh` prepays it. Since 2026-12-06 every contract also extends its instance and persistent entries to 30 days whenever they are used.
- **Emergency pause.** `credit_pool.set_paused` (admin only) stops new credit and deposits. Withdrawals and repayments are never blocked.
