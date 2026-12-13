# Architecture proposal: Fiado

Follows the method in [arquitectura-de-software](https://github.com/jairoamayac/arquitectura-de-software): drivers → quality scenarios → C4 → ADRs → fitness functions → risks.

## 1. Executive summary

Fiado lets people pay in dollars from their bitcoin without selling it. The system is an **on-chain modular monolith**: six modules (contracts), each with one responsibility, deployed and wired as a unit by Caatinga. There is no backend: state and rules live on Soroban. Two small off-chain pieces support it: a relayer Worker for prices and yields, and the web app.

## 2. Drivers

| Type | Driver |
|---|---|
| Functional | Pay a third party with BTC-backed debt; repay; liquidate past-due positions; savers fund the pool |
| Constraint | ≥ 3 contracts with real calls; deployed with Caatinga; testnet |
| Attribute #1 | **Security**: nobody but the user can put them in debt, and nobody but the libreta can take money out of the pool |
| Attribute #2 | **Modifiability**: swap the oracle or the guard without touching the libreta |
| Attribute #3 | **Deployability**: a clean, reproducible deploy from scratch, with no hand-copied IDs |

## 3. Quality scenarios (source → stimulus → response → measure)

| # | Attribute | Scenario | Measure | Verified by |
|---|---|---|---|---|
| S1 | Security | A third party calls `credit_pool.borrow` | Refused | `stranger_cannot_borrow_and_borrower_is_write_once` |
| S2 | Security | A third party signs `libreta.pay` on the user's behalf | Refused; 0 fUSD moved | `pay_works_with_an_explicit_auth_tree_and_fails_for_a_stranger` |
| S3 | Security | BTC drops 50 % and the user tries to pay | Payment refused by the guard | `guard_refuses_payments_when_btc_falls` |
| S4 | Risk availability | The oracle stops updating for > 1 h | New debt blocked; liquidation still possible | `stale_price_blocks_new_debt` |
| S5 | Security | A hostile dependency tries to re-enter | At most one payment; the host rejects re-entry | `host_rejects_reentry_from_a_hostile_dependency` |
| S6 | Deployability | Deploy from scratch on testnet | One command (`ctg deploy`) + `ctg wire`; IDs in `caatinga.artifacts.json` | [ctg-status-testnet.txt](ctg-status-testnet.txt) |
| S7 | Modifiability | Replace our oracle with another source | Change the guard's `deployArgs`; the libreta is untouched | Dependency review in `caatinga.config.ts` |
| S8 | Security | A manipulated price print (100x) | Refused by the circuit breaker | `circuit_breaker_refuses_manipulated_jumps` |
| S9 | Availability | Blend freezes | Payments and withdrawals keep working | `a_broken_blend_does_not_brick_the_pool` |

## 4. C4 views

### Level 1: context

```mermaid
flowchart TB
    user["User with bitcoin<br/>(pays without selling)"]
    shop["Shop / payee<br/>(receives fUSD/USDC)"]
    saver["Saver<br/>(funds the pool)"]
    liq["Liquidator<br/>(collects past-due tabs)"]
    relayer["Relayer Worker<br/>(Reflector price, Etherfuse yields)"]
    blend["Blend<br/>(lending pool)"]
    fiado(["Fiado<br/>Soroban contracts on Stellar"])
    user -->|deposits BTC, pays, repays| fiado
    fiado -->|pays in dollars| shop
    saver -->|deposits / withdraws| fiado
    liq -->|liquidates| fiado
    relayer -->|publishes BTC/USD and yields| fiado
    fiado -->|supplies idle dollars| blend
```

### Level 2: containers (contracts)

```mermaid
flowchart LR
    subgraph Fiado["Fiado (deployed by Caatinga)"]
        L["libreta<br/>collateral, mandate, payments, statement"]
        G["margin_guard<br/>margin policy"]
        O["price_oracle<br/>BTC/USD + circuit breaker"]
        P["credit_pool<br/>liquidity, shares, Blend strategy"]
        F["yield_feed<br/>Etherfuse yields"]
        B["tbtc<br/>(test_token)"]
        U["fusd<br/>(test_token)"]
    end
    L -->|check_borrow / is_liquidatable| G
    G -->|lastprice| O
    L -->|borrow / repaid| P
    P -->|benchmark| F
    P -->|transfer| U
    L -->|transfer| B
    L -->|transfer| U
```

Patterns applied (GoF/GRASP):
- **Strategy:** `margin_guard` encapsulates the risk policy, so another guard (a different LTV or oracle) can be swapped without touching the libreta. Blend is the pool's yield strategy.
- **Adapter:** the libreta talks to the oracle only through the guard (a minimal `contractclient`). Swapping in another oracle only needs a SEP-40 adapter.
- **Information Expert / high cohesion:** the pool is the only one that knows shares; the libreta is the only one that knows positions and mandates.
- **Low coupling:** dependencies are interfaces (`contractclient`), not crates linked into the WASM.

## 5. ADRs

### ADR-0001: Separate guard, pool and libreta into distinct contracts
- **Status:** Accepted · **Date:** 2026-12-01 · **Deciders:** Truway-Devteam
- **Context:** the bounty requires real composition, and we want to change the risk policy (S7) without migrating positions.
- **Options:** (1) a single contract; (2) libreta + pool; (3) libreta + guard + pool + oracle.
- **Decision:** option 3.
- **Consequences:** + modifiability, least privilege per contract. − more cross-contract calls (more CPU per payment) and more wiring surface.
- **Verification:** S1–S5 in `cargo test`; `ctg status` shows the dependency graph.

### ADR-0002: The pool trusts a single, write-once borrower
- **Status:** Accepted (amended 2026-12-03 to be idempotent)
- **Context:** there is a circular dependency (pool ↔ libreta), and the pool holds the savers' money.
- **Options:** (1) a borrower list the admin can edit; (2) one borrower set by a `postDeploy` hook, immutable.
- **Decision:** option 2. `set_borrower` refuses a different borrower; setting the same one again is a no-op, so `ctg wire` can be re-run.
- **Consequences:** + the admin cannot redirect liquidity. − changing the libreta requires a new pool.
- **Verification:** `stranger_cannot_borrow_and_borrower_is_write_once`.

### ADR-0003: Immutable contracts (no `upgrade`)
- **Status:** Accepted
- **Context:** on Soroban an upgrade keeps the address, so a dependency could change behaviour without notice.
- **Options:** (1) `upgrade` with an admin; (2) `upgrade` with a timelock; (3) immutable, with a redeploy versioned by Caatinga.
- **Decision:** option 3.
- **Consequences:** + nothing changes under the user's feet. − a bug requires a redeploy and a manual migration (it happened three times; see FRICTION_LOG #7).
- **Verification:** `version()` in every contract and `wasmHash` in `caatinga.artifacts.json`.

### ADR-0004: BTC collateral as a generic SEP-41 token
- **Status:** Accepted
- **Context:** there is no canonical BTC on Stellar testnet (checked with Raven on 2026-12-01).
- **Options:** (1) wait for a bridge; (2) deploy our own tBTC and accept any SEP-41 token as collateral.
- **Decision:** option 2. The same `test_token` is deployed as `tbtc` and `fusd`.
- **Consequences:** + going to production only changes the token address. − production adds the trust risk of the bridge or issuer.
- **Verification:** the tests use a SAC as collateral, just like a bridged BTC.

### ADR-0005: Idle liquidity goes to Blend, with a cap and failure isolation
- **Status:** Accepted · **Date:** 2026-12-05
- **Context:** idle pool dollars earn nothing, and Blend is Stellar's lending primitive. Blend v2 had a backstop incident in Aug 2026.
- **Decision:** the pool supplies up to 80 % to Blend, pulls funds back on demand, and reads Blend with `try_` calls so a Blend failure cannot block the pool.
- **Verification:** `idle_dollars_earn_in_blend_and_come_back_for_payments`, `at_most_80_percent_goes_to_blend`, `a_broken_blend_does_not_brick_the_pool`.

## 6. Fitness functions

| Architectural rule | How it is checked |
|---|---|
| Only the libreta can borrow from the pool | Test S1, on every `cargo test` and in CI |
| No payment without the user's signature | Test S2 with an explicit auth tree (no `mock_all_auths`) |
| The deploy is reproducible | `ctg deploy` + `ctg wire` + `ctg status` on an empty `caatinga.artifacts.json` |
| The wiring is correct after deploy | `postDeployRead` checks `version()` and that `credit_pool_blend.strategy` is Blend's pool |

## 7. Risk register

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Our oracle has a single relayer | Medium | High | Stale-price rejection, 30 % circuit breaker, logged admin override |
| Bad debt in a sharp BTC drop | Medium | High | 150 % to open debt, liquidation at 120 % with a bonus; no insurance fund yet |
| Guard admin changes parameters | Low | High | Multisig and timelock in production |
| Blend freezes or is exploited | Low | Medium | Max 80 % invested; `try_` reads; local liquidity keeps the pool working |
| Storage rent paid by the first user | High in a demo | Medium | `scripts/extend.sh`; contracts extend TTL on every use |
