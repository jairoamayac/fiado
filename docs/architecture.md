# Architecture

This document follows the method in [arquitectura-de-software](https://github.com/jairoamayac/arquitectura-de-software). It covers the five design artifacts (data and classes, architecture, components, interfaces and deployment) and documents them with the **C4 model** at four levels: context, containers, components and code. Drivers, quality scenarios and ADRs are in [architecture-decisions.md](architecture-decisions.md); composability risks are in [risks.md](risks.md).

**Contents**
1. [Architectural style](#1-architectural-style)
2. [C4 level 1: system context](#2-c4-level-1-system-context)
3. [C4 level 2: containers](#3-c4-level-2-containers)
4. [C4 level 3: components (contracts)](#4-c4-level-3-components-contracts)
5. [C4 level 4: code (data model)](#5-c4-level-4-code-data-model)
6. [Dynamic views: sequence diagrams](#6-dynamic-views-sequence-diagrams)
7. [Interfaces](#7-interfaces)
8. [Deployment](#8-deployment)
9. [Authorization trees](#9-authorization-trees)
10. [Security checklist review](#10-review-against-the-soroban-security-checklist)
11. [Deploy and wiring with Caatinga](#11-deploy-and-wiring-with-caatinga)

**Legend used in every diagram**

| Shape | Meaning |
|---|---|
| `((circle))` | Person (actor) |
| `[rectangle]` | Something we build and deploy |
| `[[double border]]` | External system we do not control |
| `[(cylinder)]` | State or data store |
| Solid arrow | Synchronous call (cross-contract call, HTTP, RPC) |
| Dotted arrow | Asynchronous or scheduled flow (cron, events) |

## 1. Architectural style

Fiado is an **on-chain modular monolith in layers**, the option the method recommends for a small system and a small team before splitting into services.

| Layer | What lives there | Technology |
|---|---|---|
| Presentation | Mobile-first web app, in English, Spanish and Portuguese | React 19, TypeScript, Tailwind v4, shadcn/ui on Cloudflare Workers |
| Integration | Price and yield relayer | Cloudflare Worker with a cron trigger |
| Domain (rules and state) | Six Soroban contracts: libreta, margin_guard, credit_pool, price_oracle, yield_feed, test_token | Rust, soroban-sdk 27, deployed and wired with Caatinga |
| Settlement | Ledger, SAC tokens, external protocols | Stellar testnet, Reflector, Blend |

There is **no backend and no database**. All state and every rule live in the contracts. The off-chain pieces only display state and publish external data, and each publishing key is limited to that one job.

## 2. C4 level 1: system context

```mermaid
flowchart TB
    user(("Bitcoin saver<br/><i>Person</i><br/>pays shops without selling BTC"))
    shop(("Shop / business<br/><i>Person</i><br/>sells on credit, gets paid now"))
    saver(("Dollar saver<br/><i>Person</i><br/>funds the pool, earns the fee"))
    liq(("Liquidator<br/><i>Person or bot</i><br/>collects past-due tabs"))

    fiado["<b>Fiado</b><br/><i>Software system</i><br/>BTC-backed tab: pay in dollars,<br/>repay later, mandate enforced on-chain"]

    stellar[["Stellar network<br/><i>External system</i><br/>ledger, SAC tokens, Soroban"]]
    reflector[["Reflector<br/><i>External system</i><br/>BTC/USD oracle"]]
    blend[["Blend<br/><i>External system</i><br/>lending pools"]]
    etherfuse[["Etherfuse<br/><i>External system</i><br/>bond yields API"]]
    truway[["Truway<br/><i>External system</i><br/>automatic accounting"]]
    privy[["Privy / Wallets Kit<br/><i>External system</i><br/>sign-in and signing"]]

    user -->|"deposits BTC, pays, repays"| fiado
    fiado -->|"pays in dollars"| shop
    saver -->|"deposits / withdraws dollars"| fiado
    liq -->|"liquidates past-due tabs"| fiado
    fiado -->|"runs on"| stellar
    fiado -->|"reads BTC price"| reflector
    fiado -->|"supplies idle dollars"| blend
    fiado -->|"reads yields"| etherfuse
    fiado -.->|"exports journal and Proof of Spend"| truway
    user -->|"signs in with"| privy
```

## 3. C4 level 2: containers

```mermaid
flowchart LR
    user(("User / shop / saver"))

    subgraph cf["Cloudflare Workers"]
        app["<b>Web app</b><br/><i>Container: React SPA</i><br/>pay, get paid, save, radar,<br/>Truway export"]
        relayer["<b>Relayer</b><br/><i>Container: Worker + cron</i><br/>own key: set_price, set_rate only"]
    end

    subgraph soroban["Stellar testnet: Soroban (deployed by Caatinga)"]
        contracts["<b>Fiado contracts</b><br/><i>Container: 6 contracts, 11 instances</i><br/>all state and rules"]
        state[("Contract storage<br/><i>instance + persistent</i><br/>positions, shares, prices")]
    end

    rpc[["Stellar RPC<br/>soroban-testnet.stellar.org"]]
    reflector[["Reflector oracle"]]
    blend[["Blend pool TestnetV2"]]
    efapi[["Etherfuse public API"]]
    privy[["Privy / Wallets Kit"]]

    user -->|"HTTPS"| app
    app -->|"JSON-RPC: simulate, send, getEvents"| rpc
    app -->|"sign tx"| privy
    rpc --> contracts
    contracts --- state
    contracts -->|"cross-contract: submit, get_positions"| blend
    relayer -.->|"cron every 5 min: lastprice"| reflector
    relayer -.->|"hourly: HTTPS GET"| efapi
    relayer -->|"JSON-RPC: set_price, set_rate"| rpc
```

| Container | Technology | Responsibility | Source |
|---|---|---|---|
| Web app | React 19 + Vite, Tailwind v4, shadcn/ui, `@stellar/stellar-sdk` | Builds and simulates transactions, asks the wallet to sign, reads state and events. Holds no keys (the demo wallet lives in the user's browser) | [`web/`](../web) |
| Relayer | Cloudflare Worker, cron `*/5 * * * *` | Copies Reflector's BTC/USD price and Etherfuse yields on-chain. Its key can only call `set_price` and `set_rate` | [`relayer/`](../relayer) |
| Fiado contracts | Rust, soroban-sdk 27 | All business rules and state | [`contracts/`](../contracts) |

## 4. C4 level 3: components (contracts)

Each contract is a component with interfaces it **provides** (its public functions) and interfaces it **requires** from other components (the cross-contract calls it makes).

```mermaid
flowchart LR
    subgraph fiado["Fiado contracts"]
        L["<b>libreta</b> ×3<br/>tab: collateral, mandate,<br/>payments, statement, liquidation"]
        G["<b>margin_guard</b><br/>risk policy: 150 % open, 120 % collect"]
        O["<b>price_oracle</b><br/>BTC/USD, max age 1 h,<br/>30 % circuit breaker"]
        P["<b>credit_pool</b> ×3<br/>savers' shares, lending,<br/>Blend strategy, pause"]
        F["<b>yield_feed</b><br/>Etherfuse yields by bond"]
        BTC["<b>tbtc</b><br/>test_token (SEP-41)"]
        USD["<b>dollar token</b><br/>fUSD / Blend USDC / Circle USDC"]
    end
    B[["Blend pool"]]

    L -->|"IGuard: check_borrow, is_liquidatable,<br/>collateral_for, ratio"| G
    G -->|"IOracle: lastprice"| O
    L -->|"IPool: borrow, repaid"| P
    L -->|"IToken: transfer"| BTC
    L -->|"IToken: transfer"| USD
    P -->|"IToken: transfer, balance"| USD
    P -->|"IBlendPool: submit,<br/>get_reserve, get_positions"| B
    P -->|"IFeed: rate"| F
```

| Component | Provides (public interface) | Requires | GRASP / GoF role |
|---|---|---|---|
| `libreta` | `deposit`, `set_mandate`, `pay`, `repay`, `withdraw`, `liquidate`, `position`, `health`, `statement` | IGuard, IPool, IToken ×2 | **Controller** of the payment use case; **Information Expert** on positions and mandates |
| `margin_guard` | `check_borrow`, `is_liquidatable`, `collateral_for`, `ratio`, `fresh_price`, `set_params` | IOracle | **Strategy**: the risk policy can be swapped without touching the libreta |
| `price_oracle` | `lastprice`, `set_price`, `override_price`, `set_relayer` | — | **Adapter** boundary between external price data and the guard |
| `credit_pool` | `deposit`, `withdraw`, `borrow`, `repaid`, `invest`, `divest`, `set_paused`, `benchmark`, `total_assets` | IToken, IBlendPool, IFeed | **Information Expert** on shares; Blend is its yield **Strategy** |
| `yield_feed` | `rate`, `set_rate`, `set_relayer` | — | Pure data component |
| `test_token` | SEP-41 (`transfer`, `balance`…) + `faucet`, `mint` | — | Standard token interface |

**Design principles at work.** Low coupling: dependencies are thin `contractclient` interfaces, not crates linked into the WASM. High cohesion: each contract has one reason to change. Dependency inversion: the libreta depends on the guard's interface, not on any oracle implementation.

## 5. C4 level 4: code (data model)

Contract storage is the system's only database. The data model below lists the persisted types and storage keys.

```mermaid
classDiagram
    direction LR
    class Libreta {
        <<contract>>
        Config config
        Map~Address,Position~ Pos
        Map~Address,Mandate~ Mandate
        Map~Address,(u64,i128)~ Spent
        Map~Address,Vec~Line~~ Lines
    }
    class Config {
        Address collateral_token
        Address stable_token
        Address pool
        Address guard
        i128 fee_bps
    }
    class Position {
        i128 collateral
        i128 debt
    }
    class Mandate {
        i128 per_payment_cap
        i128 daily_cap
    }
    class Line {
        Address payee
        i128 amount
        i128 fee
        Symbol memo
        u64 timestamp
    }
    class CreditPool {
        <<contract>>
        Address admin
        Address token
        Address borrower
        i128 outstanding
        i128 total_shares
        Map~Address,i128~ shares
        Address strategy
        Address feed
        bool paused
    }
    class MarginGuard {
        <<contract>>
        Address admin
        Address oracle
        Params params
    }
    class Params {
        i128 min_ratio_bps = 15000
        i128 liq_ratio_bps = 12000
        u64 max_age_secs = 3600
    }
    class PriceOracle {
        <<contract>>
        Address admin
        Address relayer
        PriceData last
    }
    class PriceData {
        i128 price
        u64 timestamp
    }
    class YieldFeed {
        <<contract>>
        Address admin
        Address relayer
        Map~Symbol,Rate~ rates
    }
    class Rate {
        u32 bps
        u64 timestamp
    }
    Libreta *-- Config
    Libreta *-- "0..*" Position
    Libreta *-- "0..*" Mandate
    Libreta *-- "0..50 per user" Line
    Libreta --> MarginGuard : uses
    Libreta --> CreditPool : borrows from
    MarginGuard *-- Params
    MarginGuard --> PriceOracle : reads
    PriceOracle *-- PriceData
    CreditPool --> YieldFeed : benchmark
    YieldFeed *-- "0..*" Rate
```

**Units.** Every amount is `i128` with 7 decimals (Stellar's asset precision). Ratios are basis points (`15000` = 150 %). Prices have 7 decimals: 1 BTC = `price / 10^7` USD.

**Storage tiers.** `Config`, admin keys and pool totals sit in *instance* storage. Per-user data (positions, mandates, daily spend, statement, shares) and rates sit in *persistent* storage. Every entry extends its TTL to 30 days on use.

## 6. Dynamic views: sequence diagrams

### 6.1 Pay a shop: `libreta.pay`

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant App as Web app
    participant L as libreta
    participant G as margin_guard
    participant O as price_oracle
    participant P as credit_pool
    participant B as Blend pool
    participant T as dollar token
    actor S as Shop

    U->>App: Pay $25 to shop
    App->>App: simulate tx (Stellar RPC)
    App->>U: sign (one signature)
    U-->>App: signed
    App->>L: pay(user, shop, 25, "cafe")
    L->>L: user.require_auth()
    L->>L: check mandate: per-payment and daily caps
    L->>G: check_borrow(collateral, debt_after)
    G->>O: lastprice()
    O-->>G: price, timestamp
    G->>G: price fresh (< 1 h)? ratio ≥ 150 %?
    G-->>L: ok
    L->>L: write debt + statement line (effects first)
    L->>P: borrow(shop, 25, fee)
    P->>P: borrower.require_auth() → satisfied by invoker auth
    alt pool cash < 25
        P->>B: submit(withdraw shortfall)
        B->>T: transfer(blend → pool)
    end
    P->>T: transfer(pool → shop, 25)
    T-->>S: +25 dollars
    L-->>App: Line {payee, amount, fee, memo, timestamp}
    L--)App: event pay(user, shop) = 25
```

If any step fails (mandate cap, stale price, backing below 150 %, no liquidity), the whole transaction reverts: Soroban transactions are atomic.

### 6.2 Idle dollars to Blend: `credit_pool.invest`

```mermaid
sequenceDiagram
    autonumber
    actor A as Admin
    participant P as credit_pool
    participant B as Blend pool
    participant T as USDC (SAC)

    A->>P: invest(70)
    P->>P: admin.require_auth(), not paused
    P->>B: get_reserve / get_positions (try_)
    P->>P: invested + 70 ≤ 80 % of total assets?
    P->>P: authorize_as_current_contract(<br/>transfer(pool → blend, 70) only)
    P->>B: submit(from=pool, spender=pool, to=pool, [Supply 70])
    B->>T: transfer(pool → blend, 70)
    B-->>P: Positions (b-tokens)
    P--)A: event invest = 70
    Note over P,B: total_assets = cash + outstanding + b_tokens × b_rate
```

### 6.3 Collect a past-due tab: `libreta.liquidate`

```mermaid
sequenceDiagram
    autonumber
    actor Q as Liquidator
    participant L as libreta
    participant G as margin_guard
    participant O as price_oracle
    participant T as dollar token
    participant P as credit_pool
    participant X as tBTC

    Q->>L: liquidate(liquidator, user, amount)
    L->>L: liquidator.require_auth()
    L->>G: is_liquidatable(collateral, debt)
    G->>O: lastprice()
    G-->>L: true (ratio < 120 %)
    L->>L: amount ≤ 50 % of debt (close factor)?
    L->>G: collateral_for(amount × 105 %)
    G-->>L: BTC to seize (with 5 % bonus)
    L->>L: debt minus amount, collateral minus seize
    L->>T: transfer(liquidator → pool, amount)
    L->>P: repaid(amount)
    L->>X: transfer(libreta → liquidator, seize)
    L--)Q: event cobro(user, liquidator) = seize
```

### 6.4 Keep external data fresh: the relayer

```mermaid
sequenceDiagram
    autonumber
    participant C as Cron (every 5 min)
    participant W as Relayer Worker
    participant R as Reflector
    participant O as price_oracle
    participant E as Etherfuse API
    participant F as yield_feed

    C->>W: scheduled()
    W->>R: lastprice(BTC) via RPC simulate
    R-->>W: price (14 decimals)
    W->>O: set_price(price / 10^7)
    O->>O: relayer.require_auth(), change ≤ 30 % or PriceJump
    alt top of the hour
        W->>E: GET /lookup/bonds/cost
        E-->>W: current_basis_points per bond
        loop CETES, TESOURO, USTRY
            W->>F: set_rate(bond, bps)
        end
    end
```

## 7. Interfaces

| Kind | Interface | Notes |
|---|---|---|
| User interface | Web app: Home, Pay, Get paid (QR), Save, More | EN/ES/PT; no sign-up demo; [screens](../README.md#screens) |
| External (provided) | Contract functions in section 4; events `pay`, `cobro`, `price`, `override`, `rate`, `invest`, `divest`, `paused` | Anyone can read events from Stellar RPC |
| External (required) | Reflector SEP-40 `lastprice`; Blend v2 `submit` / `get_reserve` / `get_positions`; Etherfuse `GET /lookup/bonds/cost` | Blend client generated from its WASM (`contractimport!`, [`vendor/blend_pool.wasm`](../vendor)) |
| External (exports) | Truway journal CSV and `proof-of-spend/1` JSON | [truway.md](truway.md) |
| Internal | `contractclient` interfaces between our contracts | Thin traits, no shared crates |

## 8. Deployment

```mermaid
flowchart TB
    subgraph device["User device"]
        browser["Browser (mobile or desktop)<br/>Fiado SPA + optional demo key<br/>in localStorage"]
    end

    subgraph cloudflare["Cloudflare edge (Workers)"]
        w1["Worker: fiado<br/>static assets, SPA routing<br/>fiado.jairoamayac.workers.dev"]
        w2["Worker: fiado-relayer<br/>cron */5 * * * *<br/>secret: RELAYER_SECRET"]
    end

    subgraph stellar["Stellar testnet"]
        rpc["Stellar RPC<br/>soroban-testnet.stellar.org"]
        ledger[("Ledger<br/>11 Fiado contract instances<br/>+ Reflector, Blend, SAC tokens")]
    end

    subgraph ext["Third-party services"]
        privy["Privy (auth, embedded wallet)"]
        fb["Friendbot (testnet funding)"]
        ef["Etherfuse API"]
    end

    gh["GitHub<br/>repo + CI (cargo test, wasm build, web build)"]

    browser -->|"HTTPS"| w1
    browser -->|"HTTPS JSON-RPC"| rpc
    browser -->|"HTTPS"| privy
    browser -->|"HTTPS"| fb
    w2 -->|"HTTPS JSON-RPC"| rpc
    w2 -->|"HTTPS"| ef
    rpc --- ledger
    gh -.->|"wrangler deploy"| w1
    gh -.->|"ctg deploy / ctg wire"| ledger
```

| Node | Runs | Secrets |
|---|---|---|
| User browser | The SPA; signs with Privy, an extension wallet, or the demo key | Demo key only, local to the browser |
| Cloudflare Worker `fiado` | Static assets with SPA fallback | None |
| Cloudflare Worker `fiado-relayer` | Cron sync of price and yields | `RELAYER_SECRET`, a key that can only call `set_price` and `set_rate` |
| Stellar testnet | All contracts and state | — |
| Developer machine and CI | `cargo test`, `ctg build`, `ctg deploy`, `ctg wire`, `wrangler deploy` | Admin key in the Stellar CLI keystore, never in the repo |

## 9. Authorization trees

| Call | Who signs | Tree |
|---|---|---|
| `libreta.pay` | user | `libreta.pay` (no sub-invocations: `pool.borrow` uses invoker auth) |
| `libreta.repay` | payer | `libreta.repay` → `token.transfer(payer → pool)` (non-root auth) |
| `libreta.liquidate` | liquidator | `libreta.liquidate` → `token.transfer(liq → pool)` |
| `credit_pool.invest` | admin | `credit_pool.invest` → Blend `submit`. The pool pre-authorises **only** `token.transfer(pool → blend, n)` with `authorize_as_current_contract` |
| `credit_pool.borrow` called by anyone else | — | Always fails: they are not the wired borrower |

All five trees are tested in [`contracts/libreta/src/test.rs`](../contracts/libreta/src/test.rs) and [`contracts/credit_pool/src/lib.rs`](../contracts/credit_pool/src/lib.rs).

## 10. Review against the Soroban security checklist

Source: Raven, `stellar-dev/smart-contracts` skill, reviewed 2026-12-06.

| # | Checklist item | Status in Fiado |
|---|---|---|
| 1 | Every privileged function calls `require_auth` on an address loaded from storage | ✅ Admin and relayer are read from storage; no function trusts a caller-supplied address |
| 2 | Re-auth at every layer (no middleware replay) | ✅ `pay`, `repay`, `withdraw`, `liquidate`, `deposit` and `set_mandate` authorise the owner at the entry layer |
| 3 | Initialization only once | ✅ `__constructor` everywhere, no `initialize` |
| 4 | Calls only to allowed contracts | ✅ Token, pool, guard, oracle and Blend are set in the constructor or by the admin, never by a user argument |
| 5 | Arithmetic and signs | ✅ `overflow-checks = true` in release; amounts ≤ 0 rejected (`BadAmount`) |
| 6 | Typed storage keys | ✅ `#[contracttype]` enums |
| 8 | TTL | ✅ Instance and persistent entries extend to 30 days on every use |
| 9 | Validate return values from other contracts | ✅ Maximum price age and a 30 % circuit breaker; Blend read with `try_` calls |
| 10 | Bounded loops | ✅ The libreta keeps at most 50 lines per user |
| — | Emergency pause | ✅ `credit_pool.set_paused` stops new credit and deposits; withdrawals and repayments are never blocked |
| — | Upgrades | Immutable contracts, no `update_current_contract_wasm`. A fix means a new deploy with `ctg deploy` |
| — | Verifiable builds (SEP-55) | ⏳ Planned before mainnet |
| — | Static analysis (CoinFabrik Scout) | ⏳ Planned before mainnet |

## 11. Deploy and wiring with Caatinga

The order is resolved by `dependsOn` in [`caatinga.config.ts`](../caatinga.config.ts):

```mermaid
flowchart LR
    tbtc["tbtc"] --> lib
    fusd["fusd"] --> cp
    oracle["price_oracle"] --> guard["margin_guard"]
    feed["yield_feed"]
    cp["credit_pool ×3"] --> lib["libreta ×3"]
    guard --> lib
    lib -. "postDeploy: set_borrower" .-> cp
    feed -. "postDeploy: set_feed" .-> cp
    blend[["Blend pool"]] -. "postDeploy: set_strategy" .-> cp
```

Dependencies a constructor cannot resolve (circular or external) are `postDeploy` hooks, which `ctg wire` can re-run:

- `credit_pool*.set_borrower(libreta*)`: the pool needs the libreta, which needs the pool. It is write-once; repeating it with the same libreta does nothing.
- `credit_pool_blend.set_strategy(Blend)` and `credit_pool*.set_feed(yield_feed)`.
- `price_oracle.set_relayer` and `yield_feed.set_relayer`, pointing to the Worker's key.

Problems we hit with this model are in the [friction log](../FRICTION_LOG.md).
