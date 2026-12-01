# Propuesta de arquitectura: Fiado

Sigue el método de [arquitectura-de-software](https://github.com/jairoamayac/arquitectura-de-software):
drivers → escenarios de calidad → C4 → ADR → fitness functions → riesgos.

## 1. Resumen ejecutivo

Fiado deja pagar en dólares desde bitcoin sin venderlo. El sistema es un **monolito modular
on-chain**: cinco módulos (contratos) con una responsabilidad cada uno, desplegados y cableados
como una unidad por Caatinga. No hay backend: el estado y las reglas viven en Soroban.

## 2. Drivers

| Tipo | Driver |
|---|---|
| Funcional | Pagar a un tercero con deuda respaldada en BTC; repagar; liquidar posiciones en mora; ahorradores que fondean |
| Restricción | ≥ 3 contratos con llamadas reales; despliegue con Caatinga; 6 días; testnet |
| Atributo #1 | **Seguridad**: nadie que no sea el usuario puede endeudarlo, y nadie que no sea la libreta puede sacar fondos del pool |
| Atributo #2 | **Modificabilidad**: cambiar el oráculo o el guardián sin tocar la libreta |
| Atributo #3 | **Desplegabilidad**: un despliegue limpio y reproducible desde cero, sin copiar IDs a mano |

## 3. Escenarios de calidad (fuente → estímulo → respuesta → medida)

| # | Atributo | Escenario | Medida | Verificado por |
|---|---|---|---|---|
| E1 | Seguridad | Un tercero llama `credit_pool.borrow` | Rechazado | `stranger_cannot_borrow_and_borrower_is_write_once` |
| E2 | Seguridad | Un tercero firma `libreta.pay` en nombre del usuario | Rechazado, 0 fUSD movidos | `pay_works_with_an_explicit_auth_tree_and_fails_for_a_stranger` |
| E3 | Seguridad | BTC cae 50 % y el usuario intenta pagar | Pago rechazado por el guardián | `guard_refuses_payments_when_btc_falls` |
| E4 | Disponibilidad del riesgo | El oráculo deja de actualizar > 1 h | Se bloquea deuda nueva; liquidar sigue posible | `stale_price_blocks_new_debt` |
| E5 | Seguridad | Una dependencia hostil intenta reentrar | Máximo un pago; el host rechaza la reentrada | `host_rejects_reentry_from_a_hostile_dependency` |
| E6 | Desplegabilidad | Despliegue desde cero en testnet | 1 comando (`ctg deploy`) + `ctg wire`; IDs en `caatinga.artifacts.json` | [ctg-status-testnet.txt](ctg-status-testnet.txt) |
| E7 | Modificabilidad | Reemplazar el oráculo propio por Reflector | Cambia `deployArgs` del guardián; la libreta no se toca | Revisión de dependencias en `caatinga.config.ts` |

## 4. Vistas C4

### Nivel 1: contexto

```mermaid
flowchart TB
    user["Usuario con bitcoin<br/>(paga sin vender)"]
    shop["Tienda / beneficiario<br/>(recibe fUSD/USDC)"]
    saver["Ahorrador<br/>(fondea el pool)"]
    liq["Liquidador<br/>(cobra libretas en mora)"]
    relayer["Relayer de precio<br/>(hoy propio; luego Reflector)"]
    fiado(["Fiado<br/>contratos Soroban en Stellar"])
    user -->|deposita BTC, paga, repaga| fiado
    fiado -->|paga en dólares| shop
    saver -->|deposita / retira| fiado
    liq -->|liquida| fiado
    relayer -->|publica BTC/USD| fiado
```

### Nivel 2: contenedores (contratos)

```mermaid
flowchart LR
    subgraph Fiado["Fiado (desplegado por Caatinga)"]
        L["libreta<br/>colateral, mandato, pagos, estado de cuenta"]
        G["margin_guard<br/>política de margen"]
        O["price_oracle<br/>BTC/USD"]
        P["credit_pool<br/>liquidez y shares"]
        B["tbtc<br/>(test_token)"]
        U["fusd<br/>(test_token)"]
    end
    L -->|check_borrow / is_liquidatable| G
    G -->|lastprice| O
    L -->|borrow / repaid| P
    P -->|transfer| U
    L -->|transfer| B
    L -->|transfer| U
```

Patrones aplicados (GoF/GRASP):
- **Strategy**: `margin_guard` encapsula la política de riesgo; otro guardián (otro LTV, otro oráculo) se cambia sin tocar la libreta.
- **Adapter**: la libreta habla con el oráculo solo a través del guardián (`contractclient` mínimo). Para pasar a Reflector basta un adaptador SEP-40.
- **Information Expert / alta cohesión**: el pool es el único que conoce las shares; la libreta, la única que conoce posiciones y mandatos.
- **Bajo acoplamiento**: las dependencias son interfaces (`contractclient`), no crates enlazados en el WASM.

## 5. ADR

### ADR-0001: Separar guardián, pool y libreta en contratos distintos
- **Estado**: Aceptado · **Fecha**: 2026-12-01 · **Decisores**: equipo Truway-Devteam
- **Contexto**: el bounty exige composición real; además queremos cambiar la política de riesgo (E7) sin migrar posiciones.
- **Opciones**: (1) un solo contrato; (2) libreta + pool; (3) libreta + guardián + pool + oráculo.
- **Decisión**: opción 3.
- **Consecuencias**: + modificabilidad, permisos mínimos por contrato. − más llamadas entre contratos (más CPU por pago) y más superficie de cableado.
- **Verificación**: E1–E5 en `cargo test`; `ctg status` muestra el grafo de dependencias.

### ADR-0002: El pool confía en un solo borrower, de una sola escritura
- **Estado**: Aceptado
- **Contexto**: hay una dependencia circular (pool ↔ libreta) y el pool custodia la plata de los ahorradores.
- **Opciones**: (1) lista de borrowers editable por el admin; (2) un borrower fijado por hook `postDeploy`, inmutable.
- **Decisión**: opción 2: `set_borrower` falla la segunda vez.
- **Consecuencias**: + el admin no puede redirigir la liquidez. − cambiar la libreta exige un pool nuevo.
- **Verificación**: `stranger_cannot_borrow_and_borrower_is_write_once`.

### ADR-0003: Contratos inmutables (sin `upgrade`)
- **Estado**: Aceptado
- **Contexto**: en Soroban un upgrade conserva la dirección, así que una dependencia podría cambiar de comportamiento sin aviso.
- **Opciones**: (1) `upgrade` con admin; (2) `upgrade` con timelock; (3) inmutable + redeploy versionado por Caatinga.
- **Decisión**: opción 3 para el hackathon.
- **Consecuencias**: + nada cambia bajo los pies del usuario. − un bug exige redeploy y migración manual.
- **Verificación**: `version()` en cada contrato y `wasmHash` en `caatinga.artifacts.json`.

### ADR-0004: Colateral BTC como token SEP-41 genérico
- **Estado**: Aceptado
- **Contexto**: no hay un BTC canónico en Stellar testnet (revisado con Raven el 2026-12-01).
- **Opciones**: (1) esperar un puente; (2) desplegar tBTC propio y aceptar cualquier SEP-41 como colateral.
- **Decisión**: opción 2: el mismo `test_token` se despliega como `tbtc` y `fusd`.
- **Consecuencias**: + producción solo cambia la dirección del token. − en producción se suma el riesgo de confianza del puente/emisor.
- **Verificación**: los tests usan un SAC como colateral, igual que lo haría un BTC puenteado.

## 6. Fitness functions

| Regla arquitectónica | Cómo se verifica |
|---|---|
| Solo la libreta puede tomar prestado del pool | Test E1, en cada `cargo test` |
| Ningún pago sin la firma del usuario | Test E2 con árbol de auth explícito (sin `mock_all_auths`) |
| El despliegue es reproducible | `ctg deploy` + `ctg wire` + `ctg status` sobre un `caatinga.artifacts.json` vacío |
| Cada contrato declara versión | `postDeployRead` exige `version() == 1` |

## 7. Registro de riesgos

| Riesgo | Prob. | Impacto | Mitigación |
|---|---|---|---|
| Oráculo propio con un solo relayer | Alta | Alto | Rechazo de precio viejo; migrar a Reflector (E7) |
| Deuda incobrable en caída brusca de BTC | Media | Alto | Margen 150 %, liquidación al 120 % con bono; falta un fondo de seguro |
| Admin del guardián cambia parámetros | Baja | Alto | Multisig + timelock en producción |
| Renta de storage pagada por el primer usuario | Alta en demo | Medio | `scripts/extend.sh` |
