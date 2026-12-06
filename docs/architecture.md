# Arquitectura

Cada flecha es una llamada real entre contratos (cross-contract call). Los nodos punteados son
protocolos externos que no controlamos.

```mermaid
flowchart LR
    U((Usuario)) -->|pay / deposit / repay / withdraw| L[libreta]
    Liq((Liquidador)) -->|liquidate| L
    S((Ahorrador)) -->|deposit / withdraw| P[credit_pool]

    L -->|check_borrow, is_liquidatable,<br/>collateral_for, ratio| G[margin_guard]
    G -->|lastprice| O[price_oracle]
    L -->|borrow, repaid| P
    P -->|transfer pool→tienda| T[dólar: fUSD · USDC]
    L -->|transfer user→libreta,<br/>libreta→user/liquidador| X[tBTC]
    L -->|transfer payer→pool| T

    P -->|submit supply/withdraw,<br/>get_reserve, get_positions| B[[Blend pool TestnetV2]]
    P -->|benchmark → rate| F[yield_feed]

    W((Relayer Worker<br/>llave propia)) -->|set_price ≤30 %/update| O
    W -->|set_rate| F
    REF[[Reflector BTC/USD]] -.->|lastprice| W
    ETF[[API Etherfuse]] -.->|current_basis_points| W
    A((Admin)) -->|override_price · set_paused · invest/divest| O & P
```

## Contratos

| Contrato | Instancias | Rol | Guarda dinero |
|---|---|---|---|
| `libreta` | 3 (fUSD, Blend USDC, Circle USDC) | Posición, mandato y libreta de cada usuario; orquesta pagos | tBTC de respaldo |
| `credit_pool` | 3 | Fondo de ahorradores; presta solo a su libreta; invierte lo ocioso en Blend | Dólares |
| `margin_guard` | 1 (compartido) | Reglas de margen: 150 % para abrir deuda, 120 % para cobrar | No |
| `price_oracle` | 1 | Precio BTC/USD con cortacircuitos de 30 % | No |
| `yield_feed` | 1 | Tasas de los bonos de Etherfuse (CETES, TESOURO, USTRY) | No |
| `test_token` | 2 (tBTC, fUSD) | Tokens de prueba emitidos por nosotros | — |

Tres mercados con el **mismo WASM**: solo cambia el token de dólar en `deployArgs`. Eso es la
composabilidad que pide el bounty, no copias del código.

## Flujo de `pay(user, payee, amount, memo)`

1. `user.require_auth()`: la única firma del flujo.
2. Libreta revisa el **mandato**: tope por pago y tope diario.
3. Libreta → `margin_guard.check_borrow(collateral, debt_after)` → `price_oracle.lastprice()`.
   Si el precio tiene más de 1 h o el margen queda bajo 150 %, el pago se rechaza.
4. Libreta actualiza la deuda y la libreta (efectos antes que interacciones).
5. Libreta → `credit_pool.borrow(payee, amount, fee)`. El pool exige `borrower.require_auth()`,
   y el host lo satisface solo porque la libreta es el **llamador directo** (invoker auth).
6. Si el pool no tiene efectivo suficiente, **retira la diferencia de Blend** (`ensure_liquid`).
7. Pool → `token.transfer(pool → payee)`.

## Árboles de autorización (probados)

| Llamada | Quién firma | Árbol |
|---|---|---|
| `libreta.pay` | usuario | `libreta.pay` (sin sub-invocaciones: `pool.borrow` usa invoker auth) |
| `libreta.repay` | quien paga | `libreta.repay` → `token.transfer(payer → pool)` (auth no-raíz) |
| `libreta.liquidate` | liquidador | `libreta.liquidate` → `token.transfer(liq → pool)` |
| `credit_pool.invest` | admin | `credit_pool.invest` → Blend `submit`; el pool pre-autoriza **solo** `token.transfer(pool → blend, n)` con `authorize_as_current_contract` |
| `credit_pool.borrow` llamada por terceros | — | siempre falla: no son el borrower cableado |

## Revisión contra el checklist de seguridad Soroban (Raven, `stellar-dev/smart-contracts`, 2026-12-06)

| # | Punto del checklist | Estado en Fiado |
|---|---|---|
| 1 | Toda función privilegiada pide `require_auth` de una dirección guardada en storage | ✅ admin y relayer se leen de storage; ninguna función confía en una dirección que pasa el llamador |
| 2 | Re-auth en cada capa (sin replay por middleware) | ✅ `pay`, `repay`, `withdraw`, `liquidate`, `deposit` y `set_mandate` autorizan al dueño en la capa de entrada |
| 3 | Inicialización única | ✅ `__constructor` en todos (no hay `initialize`) |
| 4 | Llamadas solo a contratos permitidos | ✅ token, pool, guardián, oráculo y Blend se fijan en el constructor o por el admin, nunca por argumento del usuario |
| 5 | Aritmética y signos | ✅ `overflow-checks = true` en release; montos ≤ 0 rechazados (`BadAmount`) |
| 6 | Claves de storage tipadas | ✅ enums `#[contracttype]` |
| 8 | TTL | ✅ **desde 2026-12-06**: instancia y entradas persistentes (posición, mandato, gasto diario, libreta, partes, tasas) se extienden a 30 días en cada uso |
| 9 | Validar retornos de otros contratos | ✅ precio con antigüedad máxima y cortacircuitos de 30 %; lecturas de Blend con `try_` (si Blend falla, cuenta 0 y el pool sigue) |
| 10 | Loops acotados | ✅ la libreta guarda máximo 50 líneas por usuario |
| — | Pausa de emergencia | ✅ **desde 2026-12-06**: `credit_pool.set_paused` frena crédito nuevo y depósitos; retiros y repagos nunca se bloquean |
| — | Upgrades | Contratos inmutables (sin `update_current_contract_wasm`): no hay llave que pueda cambiar el código. Una corrección = nuevo despliegue con `ctg deploy` |
| — | Build verificable (SEP-55) | ⏳ pendiente para mainnet |
| — | Análisis estático (Scout de CoinFabrik) | ⏳ pendiente para mainnet |

## Despliegue y cableado (Caatinga)

Orden resuelto por `dependsOn` en [`caatinga.config.ts`](../caatinga.config.ts):

```
tbtc, fusd, price_oracle, yield_feed → margin_guard(oracle) → credit_pool×3(token)
  → libreta×3(tbtc, token, pool, guard)
```

Las dependencias que un constructor no puede resolver (circulares o externas) van como hooks
`postDeploy`, que `ctg wire` puede re-ejecutar sin romper nada:

- `credit_pool*.set_borrower(libreta*)`: el pool necesita a la libreta, que necesita al pool.
  Es de una sola escritura; repetirla con la misma libreta no hace nada.
- `credit_pool_blend.set_strategy(Blend)` y `credit_pool*.set_feed(yield_feed)`.
- `price_oracle.set_relayer` y `yield_feed.set_relayer` → la llave del Worker.
