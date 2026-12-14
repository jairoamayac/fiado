<p align="center"><img src="docs/img/brand.png" alt="Fiado logo" width="820"></p>

<p align="center">
  <a href="https://github.com/jairoamayac/fiado/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/jairoamayac/fiado/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Stellar testnet" src="https://img.shields.io/badge/Stellar-testnet-7d00ff">
  <img alt="Soroban" src="https://img.shields.io/badge/Soroban-SDK%2027-f7931a">
  <img alt="Caatinga" src="https://img.shields.io/badge/deployed%20with-Caatinga%203.14-1fa971">
  <img alt="Tests" src="https://img.shields.io/badge/tests-25%20passing-1fa971">
  <img alt="Contracts" src="https://img.shields.io/badge/contracts-6%20(11%20instances)-16161d">
  <img alt="Integrations" src="https://img.shields.io/badge/integrations-Reflector%20%C2%B7%20Blend%20%C2%B7%20Etherfuse%20%C2%B7%20Truway-1e42d8">
  <img alt="Languages" src="https://img.shields.io/badge/app-EN%20%C2%B7%20ES%20%C2%B7%20PT-3e6fe0">
</p>

# Fiado — the corner-shop tab, on Stellar

**Pay in dollars. Keep your bitcoin.** Leave BTC as backing, pay any shop in dollars, and the payment goes on your tab. The shop is paid instantly by a savers' pool, and you repay whenever you want. The spending limits you set are enforced by the contracts, not by the app.

Submission for the Caatinga (GrantFox) bounty **Multi-Contract & Composable DeFi**, by the [Truway](#built-by-truway) team.

| | |
|---|---|
| 🌐 **Live app** (testnet, no sign-up demo) | https://fiado.jairoamayac.workers.dev |
| 🎬 **Demo video** (2:51, English) | [video/fiado-demo.mp4](video/fiado-demo.mp4) |
| 💡 **The product** | [Problem, value proposition, business model](#-the-product) · [Roadmap](#️-roadmap) |
| 🛠️ **Caatinga friction log** | **[FRICTION_LOG.md](FRICTION_LOG.md)**: 19 issues with steps, impact, workaround and timings |
| 📜 **Contracts on testnet** | [Deployed contracts](#deployed-on-testnet) |
| 🧾 **On-chain proof** | [Transactions](#on-chain-proof) |
| 🔁 **Price relayer** (Cloudflare Worker, live status) | https://fiado-relayer.jairoamayac.workers.dev |

## 🛠️ Caatinga friction log

> **We logged every problem we hit with Caatinga while building this project:** bugs, documentation gaps, slow or noisy commands, and design limits of the wiring model. Each entry has steps to reproduce, expected vs. actual behaviour, impact, the workaround we used and a concrete suggestion. Full log: **[FRICTION_LOG.md](FRICTION_LOG.md)**.

**19 issues:** 5 high · 7 medium · 7 low, plus what worked well and an [appendix with the verbatim error output](FRICTION_LOG.md#appendix-verbatim-output). The most important ones:

| | Issue | What happened |
|---|---|---|
| 🔴 | **#356 alias resolution** | `C…` IDs, literal addresses, Symbols and integers in `postDeploy` and `ctg invoke` are treated as identity aliases, leaving the deploy half-wired. We escape with `\\` |
| 🔴 | **`ctg wire` re-runs every hook** | Side-effect hooks run again on each wire: every `ctg wire` mints and deposits another 5,000 fUSD |
| 🔴 | **Write-once wiring vs. re-runs** | A write-once `set_borrower` broke the second `ctg wire`. We made the contract idempotent and redeployed |
| 🟠 | **One fix = redeploy everything** | Hardening 2 contracts meant `--force` on all 11, with new IDs everywhere. Happened 3 times |
| 🟠 | **Single-contract deploy skips hooks** | `ctg deploy <contract>` never runs that contract's `postDeploy` wiring |
| 🟡 | **Measured: `ctg build` 5.0 s vs `cargo` 0.6 s** | Builds once per instance (11) instead of once per crate (6) |
| 🟡 | **`ctg status` noise** | 88 of its 104 output lines are the same binding warning |

## 💡 The product

### The problem

In Latin America, people **save in crypto but live in cash and informal credit**:

- **57.7M** Latin Americans held digital assets by early 2025, and stablecoins make up most of the region's **US$1.5T** in crypto flows from 2022 to 2025. **122M** adults have unequal access to banking (Lumen Loop, *State of stablecoins in Latin America*, Jun 2026).
- To pay for groceries, a bitcoin saver has to **sell**: they lose the upside, pay spreads, and in some countries trigger a tax event.
- The alternative is **"fiado"**, credit written in the corner shop's notebook. The shop carries all the risk, there is no collateral, and collecting is informal. Businesses that sell on credit struggle to know **who owes, how much and since when**.

### The value proposition

| For | Fiado gives | Instead of |
|---|---|---|
| **People who save in BTC** | Pay any shop in dollars **without selling**, within limits they set themselves (per payment, per day) | Selling BTC, or a credit card that requires a credit history they don't have |
| **Shops and businesses** | Paid in full, **instantly**, with **zero credit risk**, and the sale lands ready for their books (Truway journal) | Lending from their own till and collecting informally |
| **Dollar savers** | Earn the 0.5 % of every payment, and idle dollars earn in Blend | Dollars sitting idle |

**In one line:** the corner-shop tab, but the bitcoin backs it, the shop gets paid now, and the rules are enforced by contracts.

### The business model

| Revenue | How it works | Status |
|---|---|---|
| **Payment fee (0.5 %)** | Paid by the buyer on each payment. Today 100 % goes to savers; the product split is **80 % savers / 20 % Fiado** (one parameter in `credit_pool`) | Fee live on testnet; split planned |
| **Yield spread** | Idle pool liquidity earns in Blend (~15 % APR on Blend's testnet USDC reserve, Dec 2026). Part of it can fund the treasury | Live on testnet |
| **B2B through Truway** | Businesses that sell on credit get Fiado as a payment option, bundled with Truway's accounting SaaS | Export live; bundle planned |
| **Free for merchants** | Getting paid by QR costs the shop nothing: the key to adoption against card fees | Live |

**Illustration, not a forecast:** at US$1M of monthly payment volume, the 0.5 % fee is US$5,000 a month. Savers get US$4,000 and Fiado US$1,000, plus the yield spread on idle liquidity.

**Hypotheses we still have to prove:** willingness to pay 0.5 % (interviews with 10 shops and 20 BTC holders); a trusted BTC issuer on Stellar (anchor or Writz-style light client); consumer-credit rules per country. Full validation with sources: [docs/validation.md](docs/validation.md).

## 🗺️ Roadmap

Fiado is not a hackathon throwaway: it is the credit rail for the businesses [Truway](#built-by-truway) already works with.

| Phase | When | What ships | Done when |
|---|---|---|---|
| **0 · Testnet MVP** ✅ | Dec 2026 | 6 contracts / 11 instances; Reflector, Blend, Etherfuse and Truway integrations; no sign-up demo; EN/ES/PT app | Live today: [fiado.jairoamayac.workers.dev](https://fiado.jairoamayac.workers.dev) |
| **1 · Pilot readiness** | Q1 2027 | 80/20 fee split; per-user signing (Privy) only; Scout static analysis and SEP-55 verifiable builds; a historical event indexer (RPC keeps ~1 day); choose the real-BTC issuer | 5 shops from Truway's network test it on testnet with real customers |
| **2 · Mainnet, capped** | Q2 2027 | Mainnet with per-payment and per-pool caps; Circle USDC on Blend mainnet; real BTC as collateral; independent audit before raising caps | First US$10,000 of verifiable payment volume on Stellar Expert |
| **3 · Grow the rail** | H2 2027 | Lower collateral with on-chain repayment history (reputation); local stablecoins (COP, BRL, MXN) as payout; native Truway ledger events on repayment | US$100,000 monthly volume and 3 countries |

**What we need to get there:** a security audit, initial liquidity for the savers' pool, and a licensed partner for fiat payouts (anchor or SDP).

## Bounty checklist

| Requirement | Where |
|---|---|
| ≥ 3 contracts with real cross-contract calls | 6 contracts, 11 instances. Flow: [docs/architecture.md](docs/architecture.md) |
| `caatinga.config.ts` declaring deploy order and wiring | [caatinga.config.ts](caatinga.config.ts): `dependsOn` and 17 `postDeploy` hooks |
| `ctg wire` | Re-runnable: the wiring hooks are idempotent. The two seed hooks (mint and deposit) add liquidity again on each run ([FRICTION_LOG.md #4–5](FRICTION_LOG.md#wiring-and-redeploy-design)) |
| Tests of cross-contract auth | 25 tests, see [Tests](#tests) |
| Docs on composability risks | [docs/risks.md](docs/risks.md) |
| Architecture diagram | [docs/architecture.md](docs/architecture.md): C4 levels 1–4, component interfaces, data model, sequence diagrams (pay, invest, liquidate, relayer), deployment diagram. ADRs in [docs/architecture-decisions.md](docs/architecture-decisions.md) |
| Artifacts file | [caatinga.artifacts.json](caatinga.artifacts.json) |
| Reproducible deploy | [Reproduce it](#reproduce-it) and [scripts/demo.sh](scripts/demo.sh) |
| `ctg status` on testnet | [docs/ctg-status-testnet.txt](docs/ctg-status-testnet.txt) |
| Demo video ≤ 3 min | [video/fiado-demo.mp4](video/fiado-demo.mp4) |
| **Caatinga friction log** | ✅ **[FRICTION_LOG.md](FRICTION_LOG.md)**: 19 issues (bugs, docs, performance with timings) plus what worked well. [Highlights above](#️-caatinga-friction-log) |

Extra: the problem, value proposition, competitors and business model are validated with Raven in [docs/validation.md](docs/validation.md).

Everything in this repository is in English. The app is in English, Spanish and Portuguese.

## How a payment works

One user signature, then a chain of real cross-contract calls:

```
user ──pay──▶ libreta ──check_borrow──▶ margin_guard ──lastprice──▶ price_oracle ◀── relayer ◀── Reflector
                 │
                 └──borrow──▶ credit_pool ──(if short: withdraw)──▶ Blend pool
                                   │
                                   └──transfer──▶ shop (dollars)
```

1. **`libreta`** checks your mandate: per-payment and daily caps.
2. **`margin_guard`** reads the BTC price from **`price_oracle`** and refuses the payment if the price is stale or your backing would drop below 150 %.
3. **`credit_pool`** lends exactly the amount to the shop. It accepts calls only from its wired libreta, through invoker auth.
4. If the pool is short on cash, it pulls the difference back from **Blend** automatically.

## Screens

<p align="center"><img src="docs/img/screens.png" alt="No sign-up demo, payment receipt with every contract call, and where the dollars earn (Blend and Etherfuse)" width="760"></p>
<p align="center"><sub>No sign-up demo · receipt with every contract call · idle dollars earning in Blend, Etherfuse yields on-chain</sub></p>

## Integrations

| Integration | What Fiado uses it for | How |
|---|---|---|
| **[Reflector](https://reflector.network)** | Real BTC/USD price | On-chain: relayer → `price_oracle` (circuit breaker) |
| **[Blend](https://blend.capital)** | Idle pool dollars earn interest | On-chain: `credit_pool` → Blend `submit` / `get_positions` |
| **[Etherfuse](https://etherfuse.com)** | Bond yields (CETES, TESOURO, USTRY) as a benchmark | On-chain: relayer → `yield_feed` → `credit_pool.benchmark` |
| **[Truway](https://truway.xyz)** | Automatic accounting for the shop and the customer | App: journal (*libro diario*) of credit sales and Proof of Spend (`proof-of-spend/1`) export. See [docs/truway.md](docs/truway.md) |

Plus Privy and Stellar Wallets Kit for sign-in, and Cloudflare Workers for the app and the relayer.

## Contracts

| Contract | Instances | Role |
|---|---|---|
| `libreta` | 3 | BTC backing, mandate, payments, statement, repay, permissionless liquidation |
| `credit_pool` | 3 | Savers' pool. Lends only to its libreta, supplies idle dollars to **Blend** (max 80 %), has an emergency pause |
| `margin_guard` | 1 | 150 % to open debt, collectable below 120 % |
| `price_oracle` | 1 | BTC/USD from Reflector via the relayer. **Circuit breaker**: refuses > 30 % jumps per update |
| `yield_feed` | 1 | Real **Etherfuse** bond yields (CETES, TESOURO, USTRY), published by the relayer |
| `test_token` | 2 | **tBTC** and **fUSD**: test tokens we mint, with no backing |

Three markets run the **same WASM**; only the dollar token changes:

| Market | Dollar | Status |
|---|---|---|
| fUSD | Our test dollar | Live in the app |
| USDC · Blend | Blend's testnet USDC. Idle funds earn in Blend | Live in the app, 70 USDC supplied to Blend |
| USDC · Circle | Circle's testnet USDC | Deployed and wired, pool not funded (hidden in the app) |

## Deployed on testnet

| Contract | ID |
|---|---|
| tbtc | [CCXP2NUXGZ5JUNZM5DQJGOKRUQ43IDYUMOYCKYK5GX3QDJ5Z2YY6I2LD](https://stellar.expert/explorer/testnet/contract/CCXP2NUXGZ5JUNZM5DQJGOKRUQ43IDYUMOYCKYK5GX3QDJ5Z2YY6I2LD) |
| fusd | [CBUYNGLQRCDGLLEABOIG7D7KLVLEY3G7LPMFG5F4D5O6G45PVCBEHC4D](https://stellar.expert/explorer/testnet/contract/CBUYNGLQRCDGLLEABOIG7D7KLVLEY3G7LPMFG5F4D5O6G45PVCBEHC4D) |
| price_oracle | [CCT457N47KSC55OG65RSXNOGTGXGMZLNYBPDK64IMVGNCAD2MBHWI5K4](https://stellar.expert/explorer/testnet/contract/CCT457N47KSC55OG65RSXNOGTGXGMZLNYBPDK64IMVGNCAD2MBHWI5K4) |
| yield_feed | [CATIEQF5H7JCWNZ6XJPK6PZ66WDAD7CUWL2TUHRZBKOFOAJTXWE5GADZ](https://stellar.expert/explorer/testnet/contract/CATIEQF5H7JCWNZ6XJPK6PZ66WDAD7CUWL2TUHRZBKOFOAJTXWE5GADZ) |
| margin_guard | [CBL6L3NVI6O2DYJN7KXNEONY2P4FDF64D2NH7U7S6SWEVQDTZNLDFZMY](https://stellar.expert/explorer/testnet/contract/CBL6L3NVI6O2DYJN7KXNEONY2P4FDF64D2NH7U7S6SWEVQDTZNLDFZMY) |
| credit_pool | [CCTJMZOWOFXOTNXAAXKJ5KD725XUTTPP2MDWHD2CCZ7OWQOWHJQOCCRA](https://stellar.expert/explorer/testnet/contract/CCTJMZOWOFXOTNXAAXKJ5KD725XUTTPP2MDWHD2CCZ7OWQOWHJQOCCRA) |
| libreta | [CDOMTAXFZHCCSFMXOCWSOYV4CFNWF4IP5KQY3FVL6B6E4UTWQQXQTFDX](https://stellar.expert/explorer/testnet/contract/CDOMTAXFZHCCSFMXOCWSOYV4CFNWF4IP5KQY3FVL6B6E4UTWQQXQTFDX) |
| credit_pool_blend | [CAKI3GAA45EZPA6R4HMNN6SU7TLVNA5NBXDGN2C4LTQHL3NUPPYP5ZXO](https://stellar.expert/explorer/testnet/contract/CAKI3GAA45EZPA6R4HMNN6SU7TLVNA5NBXDGN2C4LTQHL3NUPPYP5ZXO) |
| libreta_blend | [CBMK6MXY6LRD5BM74SZATMKWZRNF3NILCOUGYQP2ZLPIZNJVL4YH5EW2](https://stellar.expert/explorer/testnet/contract/CBMK6MXY6LRD5BM74SZATMKWZRNF3NILCOUGYQP2ZLPIZNJVL4YH5EW2) |
| credit_pool_usdc | [CDNBQUAQZRIGMWXIJLTGIS4J5WI37VLBOVLEU5FSGYNLNHOOWJ5JJO5E](https://stellar.expert/explorer/testnet/contract/CDNBQUAQZRIGMWXIJLTGIS4J5WI37VLBOVLEU5FSGYNLNHOOWJ5JJO5E) |
| libreta_usdc | [CADQXG7MOEL6W2GCRULFI3HOQ6GE56XA2OMSSRV2KZOUZPZ5IPJNCBS4](https://stellar.expert/explorer/testnet/contract/CADQXG7MOEL6W2GCRULFI3HOQ6GE56XA2OMSSRV2KZOUZPZ5IPJNCBS4) |
| Reflector BTC/USD (external) | [CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) |
| Blend pool TestnetV2 (external) | [CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF](https://stellar.expert/explorer/testnet/contract/CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF) |

All IDs come from [caatinga.artifacts.json](caatinga.artifacts.json). The app and the relayer import that file, so a redeploy needs no copied IDs.

## On-chain proof

Real testnet transactions against the contracts above:

| What | Transaction |
|---|---|
| A tab payment: `libreta.pay` → guard → oracle → pool → shop | [0d1311…bf0f](https://stellar.expert/explorer/testnet/tx/0d1311533ed1a81022e55c06f5472a4aba7021d7b0741a19f0dd4eea3936bf0f) |
| The pool supplies idle USDC to Blend (`invest` → Blend `submit`) | [9d8408…0f60](https://stellar.expert/explorer/testnet/tx/9d84080fdb50a34a8baecc3184b261e13f8cb5d6ae969956e86b801f81e20f60) |
| The relayer copies Reflector's BTC price (`set_price`) | [07f96a…9ba9](https://stellar.expert/explorer/testnet/tx/07f96a359e7027836b3b41ce452cdba403bcf83a76b3b0b332beee9c55b49ba9) |
| The relayer publishes an Etherfuse yield (`set_rate`) | [35117e…f4c5](https://stellar.expert/explorer/testnet/tx/35117e0140eee2a351a4b1f07043cf804879bc3de6117634bd9fe49b2f28f4c5) |

Live state you can check yourself:
- The relayer's status (price and freshness): https://fiado-relayer.jairoamayac.workers.dev
- The pool's position in Blend: run `stellar contract invoke --id CAKI3GAA45EZPA6R4HMNN6SU7TLVNA5NBXDGN2C4LTQHL3NUPPYP5ZXO --network testnet --source <any> --send=no -- invested`. It returns ~70 USDC plus the interest earned since it was supplied.
- `ctg status` output: [docs/ctg-status-testnet.txt](docs/ctg-status-testnet.txt)

## Tests

`cargo test` runs **25 tests**, all passing. The cross-contract authorization tests use explicit auth trees, not `mock_all_auths`.

| Test | What it proves |
|---|---|
| [`pay_works_with_an_explicit_auth_tree_and_fails_for_a_stranger`](contracts/libreta/src/test.rs#L93) | One user signature covers the whole payment, and a stranger's signature fails |
| [`repay_needs_the_payer_to_authorize_the_nested_token_transfer`](contracts/libreta/src/test.rs#L127) | Non-root auth: without the nested `transfer` in the auth tree, repay fails |
| [`stranger_cannot_borrow_and_borrower_is_write_once`](contracts/credit_pool/src/lib.rs#L354) | Only the wired libreta can borrow. `set_borrower` cannot be redirected, and re-running it is a no-op |
| [`guard_refuses_payments_when_btc_falls`](contracts/libreta/src/test.rs#L196) | The guard blocks new debt when the backing is short |
| [`liquidation_is_permissionless_bounded_and_pays_a_bonus`](contracts/libreta/src/test.rs#L221) | Anyone can collect below 120 %, at most 50 % per call, with a bonus |
| [Re-entrancy test](contracts/libreta/src/test.rs#L259) | A hostile guard calling back into the libreta is rejected by the host |
| [`idle_dollars_earn_in_blend_and_come_back_for_payments`](contracts/credit_pool/src/lib.rs#L435) | Supply to Blend, then a payment pulls the shortfall back |
| [`at_most_80_percent_goes_to_blend`](contracts/credit_pool/src/lib.rs#L477) | The investment cap is enforced |
| [`pause_stops_new_credit_but_never_blocks_exits`](contracts/credit_pool/src/lib.rs#L489) | The emergency pause stops new credit but never withdrawals; only the admin can pause |
| [`a_broken_blend_does_not_brick_the_pool`](contracts/credit_pool/src/lib.rs#L506) | If Blend fails, payments and withdrawals keep working (`try_` calls) |
| [`benchmark_reads_the_etherfuse_feed`](contracts/credit_pool/src/lib.rs#L523) | The pool reads Etherfuse yields cross-contract |
| [`circuit_breaker_refuses_manipulated_jumps`](contracts/price_oracle/src/lib.rs#L132) | A 100x price print is refused; only a logged admin override can force a move |

## Security

Hardened after a Raven review against the Stellar smart-contract security checklist and real incidents (details in [docs/risks.md](docs/risks.md) and [docs/validation.md](docs/validation.md)):

- **Oracle manipulation.** In the Feb-2026 USTRY/Reflector case, ~$10M was borrowed against a 100x price. Fiado's oracle refuses jumps above 30 % per update.
- **Dependency failure.** The Aug-2026 Comet incident forced Blend v2's backstop wind-down. Fiado reads Blend with `try_` calls, so a frozen Blend cannot block payments or withdrawals.
- **Storage rent.** All live state extends its TTL to 30 days on every use.
- **Emergency pause.** `credit_pool.set_paused` stops new credit; exits are never blocked.
- **Contracts are immutable.** There is no upgrade key. A fix means a new deploy with `ctg deploy`.

## Reproduce it

Requirements: Node 22+, Rust with the `wasm32v1-none` target, Stellar CLI ≥ 23.

```bash
npm install
npx ctg doctor
stellar keys generate fiado-admin --network testnet --fund
cargo test                                                   # 25 tests
npx ctg build
npx ctg deploy --network testnet --source fiado-admin       # deploys the graph in order and runs postDeploy
npx ctg wire --network testnet --source fiado-admin         # re-runs the wiring (idempotent)
curl -X POST https://fiado-relayer.jairoamayac.workers.dev/sync          # first real BTC price
curl -X POST https://fiado-relayer.jairoamayac.workers.dev/sync-yields   # Etherfuse yields
npm run extend                                               # prepays storage rent (Caatinga #359)
npx ctg status --network testnet
bash scripts/demo.sh                                         # fresh user → faucet → deposit → mandate → pay → statement
```

[`scripts/demo.sh`](scripts/demo.sh) creates and funds a new user on every run and stops at the first failing step.

## App

**TypeScript + React + Tailwind v4 + shadcn/ui**, mobile-first, in **English, Spanish and Portuguese**.

- **No sign-up demo:** "Try the demo" creates a test wallet in your browser, then takes 3 taps: get test bitcoin, use it as backing (limits $50 per payment / $100 a day), and pay $25 to a café. The receipt animates every contract call.
- **Sign in** with email or Google (Privy embedded Stellar wallet), or with Freighter, xBull, Lobstr and others via Stellar Wallets Kit.
- **Screens:**
  - **Home:** how much you can pay, and a gauge with the state in words: "Healthy · can drop −93 % BTC".
  - **Pay** and **Get paid (QR)**.
  - **Save:** the pool, plus where the dollars earn: Blend live and Etherfuse yields.
  - **More:** past-due radar, price source and themes.
- **Relayer** ([relayer/](relayer/)): a Cloudflare Worker cron with its own key. It can only publish prices (every 5 min) and yields (hourly).

```bash
npm run web                      # http://localhost:5174
npm --prefix web run deploy      # build + wrangler deploy
npm run crash                    # demo: BTC −50 % (admin override, logged on-chain)
npm run relayer                  # back to Reflector's real price
```

## Built by Truway

Fiado is built by the **[Truway](https://truway.xyz)** team (Truway-Devteam). Truway records on Stellar what each payment bought, using its open standard **Proof of Spend** (`proof-of-spend/1`, [spec and contracts](https://github.com/truway-xyz/soroban-contracts)).

**Truway module:**
- **Shop side** (Get paid → *Sales on credit*): who bought on credit, how much and when, each with its on-chain proof, plus a **journal export** (*libro diario*, Colombian PUC) for Truway's automatic accounting. The shop is paid at the moment of sale, and the pool carries the credit.
- **Customer side:** the libreta's statement can be downloaded in Proof of Spend shape (the **Truway** button next to "Export CSV"). A shop, NGO or cooperative paying on credit with Fiado can then import its spending into a Truway budget. It is an export, not a conformance claim: Proof of Spend requires two approvers per payment, and a Fiado payment has one signer. Details and next steps: [docs/truway.md](docs/truway.md). Code: [web/src/lib/truway.ts](web/src/lib/truway.ts).

## Prior art and positioning

Checked with Raven (Scout, Lumen Loop):
- **Writz** does BTC lending with a light client.
- **Lendoor** does uncollateralized LATAM credit (SCF #45).
- **Lumen Later** is BNPL on Soroban.

No record shows a BTC-backed tab for paying shops. Fiado does not claim the idea of "spend without selling". Its contribution is the **composition**: separate guard, oracle, pool and libreta contracts, wired by Caatinga and plugged into Reflector, Blend, Etherfuse and Truway, with an on-chain mandate per payment. See [docs/validation.md](docs/validation.md).

**Test assets only** (tBTC, fUSD, testnet USDC). No real funds.
