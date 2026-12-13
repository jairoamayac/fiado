# Architecture

Every arrow is a real cross-contract call. Double-bordered nodes are external protocols we do not control.

```mermaid
flowchart LR
    U((User)) -->|pay / deposit / repay / withdraw| L[libreta]
    Liq((Liquidator)) -->|liquidate| L
    S((Saver)) -->|deposit / withdraw| P[credit_pool]

    L -->|check_borrow, is_liquidatable,<br/>collateral_for, ratio| G[margin_guard]
    G -->|lastprice| O[price_oracle]
    L -->|borrow, repaid| P
    P -->|transfer pool→shop| T[dollar: fUSD · USDC]
    L -->|transfer user→libreta,<br/>libreta→user/liquidator| X[tBTC]
    L -->|transfer payer→pool| T

    P -->|submit supply/withdraw,<br/>get_reserve, get_positions| B[[Blend pool TestnetV2]]
    P -->|benchmark → rate| F[yield_feed]

    W((Relayer Worker<br/>own key)) -->|set_price ≤30 %/update| O
    W -->|set_rate| F
    REF[[Reflector BTC/USD]] -.->|lastprice| W
    ETF[[Etherfuse API]] -.->|current_basis_points| W
    A((Admin)) -->|override_price · set_paused · invest/divest| O & P
```

## Contracts

| Contract | Instances | Role | Holds money |
|---|---|---|---|
| `libreta` | 3 (fUSD, Blend USDC, Circle USDC) | Each user's position, mandate and statement; orchestrates payments | tBTC backing |
| `credit_pool` | 3 | Savers' pool. Lends only to its libreta and invests idle dollars in Blend | Dollars |
| `margin_guard` | 1 (shared) | Margin rules: 150 % to open debt, 120 % to collect | No |
| `price_oracle` | 1 | BTC/USD price with a 30 % circuit breaker | No |
| `yield_feed` | 1 | Etherfuse bond yields (CETES, TESOURO, USTRY) | No |
| `test_token` | 2 (tBTC, fUSD) | Test tokens we issue | — |

Three markets run the **same WASM**; only the dollar token in `deployArgs` changes. That is the composability the bounty asks for, not copies of the code.

## Flow of `pay(user, payee, amount, memo)`

1. `user.require_auth()`: the only signature in the flow.
2. The libreta checks the **mandate**: per-payment cap and daily cap.
3. Libreta → `margin_guard.check_borrow(collateral, debt_after)` → `price_oracle.lastprice()`. If the price is older than 1 hour or the backing would drop below 150 %, the payment is refused.
4. The libreta updates the debt and the statement (effects before interactions).
5. Libreta → `credit_pool.borrow(payee, amount, fee)`. The pool requires `borrower.require_auth()`, and the host satisfies it only because the libreta is the **direct caller** (invoker auth).
6. If the pool is short on cash, it **pulls the difference back from Blend** (`ensure_liquid`).
7. Pool → `token.transfer(pool → payee)`.

## Authorization trees (tested)

| Call | Who signs | Tree |
|---|---|---|
| `libreta.pay` | user | `libreta.pay` (no sub-invocations: `pool.borrow` uses invoker auth) |
| `libreta.repay` | payer | `libreta.repay` → `token.transfer(payer → pool)` (non-root auth) |
| `libreta.liquidate` | liquidator | `libreta.liquidate` → `token.transfer(liq → pool)` |
| `credit_pool.invest` | admin | `credit_pool.invest` → Blend `submit`. The pool pre-authorises **only** `token.transfer(pool → blend, n)` with `authorize_as_current_contract` |
| `credit_pool.borrow` called by anyone else | — | Always fails: they are not the wired borrower |

## Review against the Soroban security checklist (Raven, `stellar-dev/smart-contracts`, 2026-12-06)

| # | Checklist item | Status in Fiado |
|---|---|---|
| 1 | Every privileged function calls `require_auth` on an address loaded from storage | ✅ Admin and relayer are read from storage; no function trusts a caller-supplied address |
| 2 | Re-auth at every layer (no middleware replay) | ✅ `pay`, `repay`, `withdraw`, `liquidate`, `deposit` and `set_mandate` authorise the owner at the entry layer |
| 3 | Initialization only once | ✅ `__constructor` everywhere, no `initialize` |
| 4 | Calls only to allowed contracts | ✅ Token, pool, guard, oracle and Blend are set in the constructor or by the admin, never by a user argument |
| 5 | Arithmetic and signs | ✅ `overflow-checks = true` in release; amounts ≤ 0 rejected (`BadAmount`) |
| 6 | Typed storage keys | ✅ `#[contracttype]` enums |
| 8 | TTL | ✅ **Since 2026-12-06**: instance and persistent entries (position, mandate, daily spend, statement, shares, rates) extend to 30 days on every use |
| 9 | Validate return values from other contracts | ✅ Maximum price age and a 30 % circuit breaker; Blend read with `try_` calls (if Blend fails, it counts as 0 and the pool keeps working) |
| 10 | Bounded loops | ✅ The libreta keeps at most 50 lines per user |
| — | Emergency pause | ✅ **Since 2026-12-06**: `credit_pool.set_paused` stops new credit and deposits; withdrawals and repayments are never blocked |
| — | Upgrades | Immutable contracts, no `update_current_contract_wasm`: no key can change the code. A fix means a new deploy with `ctg deploy` |
| — | Verifiable builds (SEP-55) | ⏳ Planned before mainnet |
| — | Static analysis (CoinFabrik Scout) | ⏳ Planned before mainnet |

## Deploy and wiring (Caatinga)

The order is resolved by `dependsOn` in [`caatinga.config.ts`](../caatinga.config.ts):

```
tbtc, fusd, price_oracle, yield_feed → margin_guard(oracle) → credit_pool×3(token)
  → libreta×3(tbtc, token, pool, guard)
```

Dependencies a constructor cannot resolve (circular or external) are `postDeploy` hooks, which `ctg wire` can re-run without breaking anything:

- `credit_pool*.set_borrower(libreta*)`: the pool needs the libreta, which needs the pool. It is write-once; repeating it with the same libreta does nothing.
- `credit_pool_blend.set_strategy(Blend)` and `credit_pool*.set_feed(yield_feed)`.
- `price_oracle.set_relayer` and `yield_feed.set_relayer`, pointing to the Worker's key.
