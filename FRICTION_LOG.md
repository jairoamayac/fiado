# Caatinga friction log

Every problem we hit with Caatinga while building Fiado (6 contracts, 11 instances, 17 wiring hooks, 3 markets, several full redeploys on testnet between 2026-12-01 and 2026-12-09). It covers bugs, documentation gaps, slow or noisy commands, and things that worked well.

**Environment:** `@caatinga/cli` 3.14.0, `@caatinga/core` 3.14.0, Stellar CLI 27.1.0, Rust 1.97.1, soroban-sdk 27.0.6, macOS (Apple Silicon), Node 26, testnet.

## Summary

| # | Area | Problem | Severity |
|---|---|---|---|
| 1 | Bug | Placeholders in `postDeploy` are resolved as identity aliases (#356) | 🔴 High |
| 2 | Bug | Literal `C…` addresses and `Symbol` values in `postDeploy` also treated as aliases | 🔴 High |
| 3 | Bug | Plain integers in `ctg invoke` treated as aliases | 🔴 High |
| 4 | Design | `ctg wire` re-runs every hook, including ones with side effects (mint, deposit) | 🔴 High |
| 5 | Design | Write-once wiring breaks a second `ctg wire` | 🔴 High |
| 6 | Design | Deploying a single contract skips `postDeploy` | 🟠 Medium |
| 7 | Design | Fixing one contract means `--force` redeploying all 11, with new IDs everywhere | 🟠 Medium |
| 8 | Bug | Storage rent left at the minimum after deploy (#359) | 🟠 Medium |
| 9 | Bug | Project not created by `ctg init` fails with `CAATINGA_ARTIFACT_NOT_FOUND` | 🟠 Medium |
| 10 | Performance | `ctg build` takes 5.0 s for a no-op build that `cargo` does in 0.6 s | 🟡 Low |
| 11 | Noise | `ctg status`: 88 of 104 output lines are repeated binding warnings | 🟡 Low |
| 12 | Bug | False "WASM may be stale" warning when only tests changed | 🟡 Low |
| 13 | DX | `ctg build` suggests deploying contracts one by one | 🟡 Low |
| 14 | DX | `--source` is required on every deploy/wire, though the config already names the admin | 🟡 Low |
| 15 | Docs | Multi-contract schema (`dependsOn`, `deployArgs`, `postDeploy`) only discoverable in `.d.ts` files | 🟠 Medium |
| 16 | Docs | `${source.address}` placeholder undocumented | 🟡 Low |
| 17 | Docs | Unclear when values are alias-resolved (`deployArgs` vs `postDeploy` vs `invoke`) | 🟠 Medium |
| 18 | Template | `ctg init --minimal` is single-contract and not a Cargo workspace | 🟠 Medium |
| 19 | DX | No machine-readable output found for `ctg invoke` / `ctg read`, so scripts grep emoji lines | 🟡 Low |

---

## Bugs

### 1. Placeholders in `postDeploy` resolved as identity aliases (#356, reproduced) 🔴

- **Steps:** add a hook `{ contract: "credit_pool", method: "set_borrower", args: { borrower: "${contracts.libreta.contractId}" } }`, then run `ctg deploy`.
- **Expected:** the placeholder becomes the libreta's `C…` ID and is passed as an `Address`.
- **Actual:** all contracts deploy, then the hook fails with `CAATINGA_ADDRESS_ALIAS_UNRESOLVED`. The `C…` ID is looked up as a Stellar CLI identity alias.
- **Impact:** a deploy that is only half-wired. The pool exists but cannot lend.
- **Workaround:** escape the placeholder as `"\\${contracts.libreta.contractId}"`, then re-run `ctg wire`.
- **Suggestion:** never alias-resolve a value that is already a valid `C…`/`G…` strkey.

### 2. Literal `C…` addresses and Symbols in `postDeploy` treated as aliases 🔴

- **Steps:** add hooks `credit_pool_blend.set_strategy({ blend_pool: "CCEBVDYM…" })` (Blend's pool) and `yield_feed.set_rate({ bond: "CETES" })`.
- **Actual:** both fail with `CAATINGA_ADDRESS_ALIAS_UNRESOLVED`, the second with the hint `got identity alias "CETES"`, even though `bond` is a `Symbol`, not an `Address`.
- **Inconsistency:** the same literal `C…` address works fine inside `deployArgs` (Circle's USDC).
- **Workaround:** `"\\" + BLEND_POOL` and `"\\CETES"` ([caatinga.config.ts](caatinga.config.ts)).
- **Suggestion:** resolve aliases only for parameters whose contract type is `Address`. The WASM spec already says which ones are.

### 3. Plain integers in `ctg invoke` treated as aliases 🔴

- **Steps:** `ctg invoke libreta.deposit -- --user G… --amount 100000`.
- **Actual:** fails; `100000` is looked up as an alias.
- **Workaround:** `ctg invoke --no-resolve-aliases`. `ctg wire` has **no** such flag, which is why bugs 1 and 2 needed escaping instead.
- **Suggestion:** same as above: use the spec types, and add `--no-resolve-aliases` to `ctg wire`.

### 8. Storage rent at the minimum after deploy (#359) 🟠

- Right after `ctg deploy`, instance and code entries have the minimum TTL, so the first user's transaction pays the restore/rent cost.
- **Workaround:** [scripts/extend.sh](scripts/extend.sh) (`npm run extend`) prepays it. The contracts now also extend their own TTL on every use.
- **Suggestion:** an `extendTtl` option per contract in the config, applied after deploy.

### 9. `CAATINGA_ARTIFACT_NOT_FOUND` outside `ctg init` 🟠

- A project not scaffolded by `ctg init` fails `ctg doctor` and `ctg deploy` until `caatinga.artifacts.json` exists.
- **Workaround:** create an empty artifacts file by hand.
- **Suggestion:** `ctg deploy` creates the file when it is missing.

### 12. False "WASM may be stale" warning 🟡

- **Actual:** after editing only `contracts/libreta/src/test.rs`, `ctg deploy` printed `WASM for "libreta" may be stale: contract sources under src/ are newer than the WASM file`, three times, once per libreta instance.
- **Why it is false:** test-only files do not change the WASM (`#[cfg(test)]`).
- **Suggestion:** compare the WASM hash after a build instead of file timestamps, or ignore `test.rs` and `#[cfg(test)]` modules.

## Wiring and redeploy design

### 4. `ctg wire` re-runs every hook, including side effects 🔴

- `ctg wire` re-executes all 17 hooks. Ours include `fusd.mint` and `credit_pool.deposit` to seed liquidity, so **every `ctg wire` mints and deposits another 5,000 fUSD**.
- Re-running is documented as the way to fix a half-wired deploy (#356), so this happens in practice.
- **Suggestion:** mark hooks as `once` (recorded in the artifacts) versus `always`, or support `skipIf` with a read that returns the current state.

### 5. Write-once wiring breaks the second `ctg wire` 🔴

- `credit_pool.set_borrower` is write-once by design, so the pool can never be redirected to another borrower. The second `ctg wire` failed with `Error(Contract, #5)`.
- **Workaround:** we changed the contract: setting the **same** borrower again is a no-op. Then we redeployed from scratch with `ctg deploy --force`.
- **Lesson worth documenting:** every hook must be idempotent, because `ctg wire` will call it again.

### 6. Deploying one contract skips `postDeploy` 🟠

- **Steps:** with the project already deployed, add `credit_pool_usdc` and `libreta_usdc`, then run `ctg deploy credit_pool_usdc libreta_usdc`.
- **Actual:** both deploy and the existing IDs are reused, but the `set_borrower` hook for the new pool never runs. Hooks only run after a full deploy.
- **Workaround:** `stellar contract invoke … set_borrower` by hand.
- **Suggestion:** `ctg wire --only credit_pool_usdc`, or run the hooks that target the contracts that were just deployed.

### 7. Fixing one contract means redeploying all of them 🟠

- After hardening `price_oracle` and `credit_pool`, `ctg deploy --force` redeployed all 11 instances with new IDs.
- That forced several follow-ups:
  - re-funding the pools;
  - moving the Blend position from the old pool to the new one;
  - redeploying the relayer Worker, which bundles the IDs;
  - redeploying the app;
  - updating every ID in the docs.
- `--if-changed` exists but skips hooks (see 6). We did this three times.
- **Suggestion:** `ctg deploy --changed-only` that redeploys changed WASM plus its dependents, and re-runs only their hooks.

## Performance and noise

Measured on 2026-12-09 on the deployed project (11 instances):

| Command | Time | Same thing with plain tools |
|---|---|---|
| `ctg build` (nothing changed) | **5.0 s** | `cargo build --target wasm32v1-none --release`: **0.6 s** |
| `ctg read libreta.version` | 1.1 s | `stellar contract invoke --send=no`: 0.75 s |
| `ctg status --network testnet` | 0.3 s | — |
| `ctg --version` | 0.3 s | — |

### 10. `ctg build` is ~8× slower than cargo on a no-op build 🟡

- **Cause:** `ctg build` builds once per config entry. 11 instances share 6 crates, and `test_token` alone is built twice for `tbtc` and `fusd`, the same `path`.
- **Suggestion:** deduplicate builds by `path` and skip when cargo reports nothing changed.

### 11. `ctg status` output is 85 % warnings 🟡

- **Actual:** 104 lines, of which 88 are the same 8-line "Bindings unknown … add a frontend section" block, repeated once per contract. The project has a frontend; it reads `caatinga.artifacts.json` directly.
- **Suggestion:** one summary line ("bindings not configured for 11 contracts"), or silence it when `frontend` is absent on purpose.

### 13. `ctg build` suggests deploying one by one 🟡

- At the end, `ctg build` suggests `ctg deploy <contract>` for each contract. With `dependsOn`, a single `ctg deploy` already deploys the whole graph in order, and per-contract deploys skip hooks (see 6).
- **Suggestion:** suggest `ctg deploy` once when the config has dependencies.

### 14. `--source` required on every deploy and wire 🟡

- `ctg deploy` without `--source` fails with `required option '-s, --source <source>' not specified`, although the config already uses the `fiado-admin` identity in every `deployArgs`.
- **Suggestion:** a `defaultSource` per network in the config.

### 19. No machine-readable output for scripts 🟡

- [scripts/demo.sh](scripts/demo.sh) has to `grep` lines that start with `✔` or `ℹ` to know whether `ctg invoke` and `ctg read` succeeded. We did not find a documented `--json` flag.
- **Suggestion:** `--json` that prints `{ ok, result, txHash, error }`.

## Documentation

### 15. Multi-contract schema not documented with an example 🟠

The syntax of `dependsOn`, `deployArgs`, `postDeploy` and `postDeployRead` was learned by reading the `.d.ts` files in `@caatinga/core`. A complete multi-contract example in the README would have saved hours; [our config](caatinga.config.ts) could serve as one.

### 16. `${source.address}` undocumented 🟡

It works, but it is not in the types or the README. We found it in the hint of an error message. It should be listed next to `${contracts.<name>.contractId}`.

### 17. When are values alias-resolved? 🟠

The same literal behaves differently depending on where it appears (bugs 1–3):

| Where | Literal `C…` address | Placeholder | Integer or Symbol |
|---|---|---|---|
| `deployArgs` | ✅ works | ✅ works | ✅ works |
| `postDeploy` | ❌ needs `\\` escape | ❌ needs `\\` escape | ❌ needs `\\` escape (Symbol) |
| `ctg invoke` | — | — | ❌ needs `--no-resolve-aliases` |

This table belongs in the docs until the bugs are fixed.

### 18. `ctg init --minimal` is single-contract 🟠

The template is not a Cargo workspace. For 6 contracts we wrote the workspace `Cargo.toml` by hand and pointed every `wasm` path to `./target/wasm32v1-none/release/…`. A `--workspace` multi-contract template would fit this bounty exactly.

## What worked well ✅

- **`dependsOn` ordering:** 11 instances with dependencies on each other deployed in the right order every time, with no manual sequencing.
- **One WASM, many instances:** `test_token` ×2, `credit_pool` ×3 and `libreta` ×3 are tracked separately in the artifacts. That is what made three markets possible from the same code.
- **`caatinga.artifacts.json` as the single source of truth:** the React app and the relayer Worker `import` it directly, so after a redeploy nothing is copied by hand.
- **`ctg status`:** apart from the noise in 11, it gives a correct, quick overview of the deployed graph and dependencies ([docs/ctg-status-testnet.txt](docs/ctg-status-testnet.txt)).
- **`postDeployRead`:** good for asserting the wiring right after deploy. For example, `credit_pool_blend.strategy` must equal Blend's pool.
- **Clear error codes and hints:** the hints on alias errors pointed directly to the workaround.

## Appendix: verbatim output

These are the exact messages Caatinga 3.14.0 printed, copied from our terminal sessions. They match the issues above.

**#1: placeholder in `postDeploy` treated as an alias** (first `ctg deploy`)

```text
✔ Deploy complete
⚠ Deploy succeeded, but post-deploy wiring failed.
⚠   Method arg "borrower" looks like a CLI identity alias but could not be resolved to an Address. (CAATINGA_ADDRESS_ALIAS_UNRESOLVED)
```

**#2: literal `C…` address in `postDeploy`** (Blend pool)

```text
⚠ Deploy succeeded, but post-deploy wiring failed.
⚠   Method arg "blend_pool" looks like a CLI identity alias but could not be resolved to an Address. (CAATINGA_ADDRESS_ALIAS_UNRESOLVED)
⚠   Hint: expected Address (G...), got identity alias "CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF". If the value is a plain String arg, escape it with a leading backslash ("\CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF") or pass --no-resolve-aliases. Otherwise use ${source.address} or pass the resolved G... address.
```

**#2: a `Symbol` argument treated as an alias** (`ctg wire`)

```text
  ✖ Error
  Method arg "bond" looks like a CLI identity alias but could not be resolved to an Address.

  Code: CAATINGA_ADDRESS_ALIAS_UNRESOLVED

  Hint: expected Address (G...), got identity alias "CETES". If the value is a plain String arg, escape it with a leading backslash ("\CETES") or pass --no-resolve-aliases. Otherwise use ${source.address} or pass the resolved G... address.
```

**#5: second `ctg wire` against a write-once hook**

```text
❌ error: transaction simulation failed: HostError: Error(Contract, #5)
```

`#5` is `PoolError::BorrowerAlreadySet` in `credit_pool`.

**#12: false stale-WASM warning** (only `contracts/libreta/src/test.rs` had changed)

```text
⚠ WASM for "libreta" may be stale: contract sources under src/ are newer than the WASM file. Run `ctg build` before deploy.
⚠ WASM for "libreta_usdc" may be stale: contract sources under src/ are newer than the WASM file. Run `ctg build` before deploy.
⚠ WASM for "libreta_blend" may be stale: contract sources under src/ are newer than the WASM file. Run `ctg build` before deploy.
```

**#14: missing `--source`**

```text
error: required option '-s, --source <source>' not specified
```

**#11: the block `ctg status` repeats for each of the 11 contracts**

```text
⚠ Bindings unknown for tbtc (frontend bindings are not configured)
⚠   Add a frontend section to caatinga.config.ts:
⚠
⚠     frontend: {
⚠       bindingsOutput: "./src/contracts/generated"
⚠     }
⚠
⚠   Bindings are written to that directory, one subdirectory per contract.
```

Full `ctg status` output: [docs/ctg-status-testnet.txt](docs/ctg-status-testnet.txt).
