# Arquitectura

Cada flecha es una llamada real entre contratos (cross-contract call).

```mermaid
flowchart LR
    U((Usuario)) -->|pay / deposit / repay / withdraw| L[libreta]
    Liq((Liquidador)) -->|liquidate| L
    S((Ahorrador)) -->|deposit / withdraw| P[credit_pool]

    L -->|check_borrow, is_liquidatable,<br/>collateral_for, ratio| G[margin_guard]
    G -->|lastprice| O[price_oracle]
    L -->|borrow, repaid| P
    P -->|transfer pool→payee| T[test_token fUSD]
    L -->|transfer user→libreta,<br/>libreta→user/liquidator| X[tBTC]
    L -->|transfer payer→pool| T
    R((Relayer)) -->|set_price| O
```

## Flujo de `pay(user, payee, amount, memo)`

1. `user.require_auth()`: la única firma del flujo.
2. Libreta revisa el **mandato**: tope por pago y tope diario.
3. Libreta → `margin_guard.check_borrow(collateral, debt_after)` → `price_oracle.lastprice()`.
   Si el precio tiene más de 1 h o el margen queda bajo 150 %, el pago se rechaza.
4. Libreta actualiza la deuda y la libreta (efectos antes que interacciones).
5. Libreta → `credit_pool.borrow(payee, amount, fee)`. El pool exige `borrower.require_auth()`,
   y el host lo satisface solo porque la libreta es el **llamador directo** (invoker auth).
6. Pool → `test_token.transfer(pool → payee)`.

## Árboles de autorización (probados en `contracts/libreta/src/test.rs`)

| Llamada | Quién firma | Árbol |
|---|---|---|
| `libreta.pay` | usuario | `libreta.pay` (sin sub-invocaciones: `pool.borrow` usa invoker auth) |
| `libreta.repay` | quien paga | `libreta.repay` → `test_token.transfer(payer → pool)` (auth no-raíz) |
| `libreta.liquidate` | liquidador | `libreta.liquidate` → `test_token.transfer(liq → pool)` |
| `credit_pool.borrow` llamada por terceros | — | siempre falla: no son el borrower cableado |

## Despliegue y cableado (Caatinga)

Orden resuelto por `dependsOn` en [`caatinga.config.ts`](../caatinga.config.ts):

```
tbtc, fusd, price_oracle → margin_guard(oracle) → credit_pool(fusd) → libreta(tbtc, fusd, pool, guard)
```

La dependencia circular (el pool debe conocer a la libreta, que necesita al pool) se rompe
con un hook `postDeploy`: `credit_pool.set_borrower(${contracts.libreta.contractId})`. Es de una
sola escritura: el admin no puede cambiar el borrower después.
