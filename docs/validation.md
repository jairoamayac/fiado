# Validation: problem, value proposition and business model

Research done with Raven, the Stellar ecosystem gateway (Scout, Lumen Loop, Stellar Docs and the security portal), on 2026-12-06. Every figure carries its source and date. When a figure is what a project says about itself, that is noted.

## 1. The problem

**In Latin America, people save in crypto but buy with cash or informal credit.**

| Evidence | Source |
|---|---|
| 57.7M Latin Americans held digital assets by early 2025. Stablecoins make up most of the region's US$1.5T in crypto flows between 2022 and 2025. | *State of stablecoins in Latin America*, Lumen Loop, 2026-06-12 |
| 122M adults have unequal access to banking, and in economies like Argentina and Bolivia currency instability pushes people to save in dollars. | Same source |
| Argentina holds about US$200B in physical dollars and US$90B in stablecoin volume, driven by distrust of the formal system. | *Inside Argentina's $300 Billion Parallel Economy*, 2025-11-04 |
| 186M adults in Latin America have no credit history. This is the project's own figure; SCF #45 awarded US$85,000 to that thesis. | Lendoor, SCF #45 (Awarded) |

"Fiado" (buying on credit, written in the corner shop's notebook) already exists and people use it. It has three problems: the shop carries all the risk, there is no collateral, and collecting is informal. Meanwhile, a bitcoin saver has to sell to buy groceries: they lose the upside, pay the spread and, in some countries, trigger a tax event.

## 2. Value proposition

| For | Fiado offers | Instead of |
|---|---|---|
| **People who save in BTC** | Pay in dollars without selling their bitcoin, within per-payment and daily caps they set themselves (the mandate) | Selling BTC, or a credit card that requires a history they don't have |
| **The shop** | Dollars instantly, with no default risk, because the pool lends and the bitcoin backs it | Informal fiado: the shop lends from its own till and collects however it can |
| **Dollar savers** | The 0.5 % of every payment, and idle dollars earn in **Blend** | Idle dollars, or chasing yield on their own |

**What is real on testnet today:**
- The BTC price (Reflector).
- The Blend yield: the pool supplies and withdraws. On 2026-12-06 it earned 0.0163 USDC in a few hours.
- The Etherfuse rates, published on-chain by the relayer and refreshed hourly. On 2026-12-06 they were CETES 5.34 %, TESOURO 11.88 % and USTRY 3.55 %; on 2026-12-11, TESOURO was 11.86 % and USTRY 3.47 %.

**What is test-only:** tBTC and fUSD, both issued by us.

## 3. Competitors and prior art (Scout, 2026-12-06)

| Project | What it does | How Fiado differs |
|---|---|---|
| **Writz Protocol** (HackMeridian 2026 and Real-World ZK; did not win) | Lending against native BTC verified by a light client on Soroban; the borrower receives USDC | Writz is a lending protocol. Fiado is **point-of-sale credit**: a mandate with caps, direct payment to the shop and a statement. They are **complementary**: Writz's BTC could be Fiado's collateral |
| **Lendoor** (SCF #45, US$85k, live) | Uncollateralised microcredit with an on-chain score | Fiado uses collateral, so it needs no history and serves people who hold BTC but have no score |
| **Kredible** (winner of the Stellar LATAM Hackathon) | On-chain reputation for Latin America | A reputation layer; Fiado could use it later to lower collateral |
| **Blend** | Lending primitive with isolated pools | Fiado **composes** on Blend: idle pool dollars are supplied there |
| **Orbit CDP** | CDP with Etherfuse bonds as collateral | An RWA-collateral case; Fiado uses Etherfuse as a benchmark rate |

Scout's hackathon brief found no verified contract for "BTC-backed BNPL for shops in Latin America". That absence of evidence does not prove nothing exists on mainnet.

## 4. Business model (hypotheses to validate)

1. **Payment fee (0.5 %)**, paid by the buyer. Today all of it goes to the pool. For the product we propose **80 % to savers and 20 % to Fiado's treasury**, which is a one-parameter change in `credit_pool`.
2. **Yield spread.** Idle liquidity earns in Blend (15 % a year on the testnet USDC reserve, 2026-12-05). The yield raises the value of savers' shares.
3. **Free for the shop.** Getting paid by QR costs the merchant nothing, which matters against card fees.
4. **Distribution** through wallets, exchanges and businesses that already have users with BTC in Latin America. It is the same embedded model Lendoor proposes with Bitso, plus the businesses Truway works with.

**Still to validate:**
- Willingness to pay 0.5 %: interviews with 10 shops and 20 BTC holders.
- A real BTC issuer on Stellar. The options are a SEP-6/24 anchor or a Writz-style approach.
- Consumer-credit rules in each country (see `risks.md`).

## 5. Risks Raven helped find, already mitigated in code

| Real incident | Lesson | What Fiado does |
|---|---|---|
| **USTRY/Reflector, Feb 2026.** A single DEX trade moved the price from ~$1.05 to ~$106.73. The YieldBlox pool's oracle only compared against the previous window, and ~$10.2M was borrowed (Lumen Loop, 2026-05-20) | An oracle must not accept any jump | `price_oracle` has a **circuit breaker**: it refuses changes above 30 % per update (`PriceJump`). Only the admin can force a price with `override_price`, which is logged as an event. Covered by `circuit_breaker_refuses_manipulated_jumps` |
| **Comet BLND-USDC, 2026-08-25.** A bug in the Comet pool let an attacker take 717,518 USDC and forced Blend v2's backstop to wind down (post-mortem, 2026-08-28) | A dependency you compose with can freeze | `credit_pool` reads Blend with `try_` calls. If Blend does not answer, the position counts as 0 and **payments, deposits and withdrawals keep working**. At most 80 % of the pool goes to Blend (`InvestCap`). Tests: `a_broken_blend_does_not_brick_the_pool`, `at_most_80_percent_goes_to_blend` |
| **Halborn audit of Peridot.** `env.invoke_contract()` panics on any failure | Cross-contract calls without `try_` propagate the failure | Same `try_` pattern in `invested()` |

## 6. Fit with the "Multi-Contract & Composable DeFi" bounty

| Requirement | Where |
|---|---|
| ≥ 3 contracts with real cross-contract calls | 6 of our contracts in 11 instances, plus 2 external ones (Reflector and Blend). A payment flows libreta → guard → oracle → pool → token → shop |
| `caatinga.config.ts` with deploy order and wiring | `dependsOn` and 17 `postDeploy` hooks |
| `ctg wire` | Re-runnable; the wiring hooks are idempotent (see FRICTION_LOG #4–5) |
| Cross-contract auth tests | 25 tests (`cargo test`): invoker auth, `authorize_as_current_contract` toward Blend, relayer-only and admin-only |
| Composability risks doc | `docs/risks.md` and section 5 above |
| Repo, diagram and artifacts | README, `docs/architecture.md`, `caatinga.artifacts.json` |
| Reproducible deploy and `ctg status` on testnet | `ctg deploy --force` + `ctg wire`; `docs/ctg-status-testnet.txt` |
| Video ≤ 3 min and friction log | 2:51 video and `FRICTION_LOG.md` (19 issues plus verbatim output) |
