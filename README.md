# Fiado — la libreta de la tienda, en Soroban

**Paga en dólares desde tu bitcoin sin venderlo.** Cada pago pide prestado exactamente lo que
necesita, queda como una línea en tu libreta y obedece un mandato que hacen cumplir los contratos.

Envío para el bounty *Multi-Contract & Composable DeFi* de Caatinga (GrantFox).

- Idea completa: [docs/concept.md](docs/concept.md)
- Diagrama y árboles de autorización: [docs/architecture.md](docs/architecture.md)
- Riesgos (upgrades, reentrada, oráculo): [docs/risks.md](docs/risks.md)
- Friction log: [FRICTION_LOG.md](FRICTION_LOG.md)

## Cinco contratos (seis instancias), todos se llaman entre sí

| Contrato | Rol |
|---|---|
| `test_token` ×2 | Mismo WASM desplegado dos veces por Caatinga: **tBTC** (colateral, faucet 0,01) y **fUSD** (dólar que se presta, faucet 1.000) |
| `price_oracle` | Precio BTC/USD con marca de tiempo; un solo relayer |
| `margin_guard` | Lee el oráculo; sí/no a nueva deuda (150 %), liquidable bajo 120 % |
| `credit_pool` | Fondo de ahorradores; presta solo a la libreta cableada; la comisión sube el valor de las shares |
| `libreta` | Colateral BTC, mandato (topes), pagos, estado de cuenta, repago y liquidación permisionless |

## Desplegado en testnet (2026-12-01)

| Contrato | ID |
|---|---|
| tbtc | [CCPCLPK72NZ6ED2B24OOPEJCXY2LZDB4EVV65N2EXNRXRHAPN2QXFQAY](https://stellar.expert/explorer/testnet/contract/CCPCLPK72NZ6ED2B24OOPEJCXY2LZDB4EVV65N2EXNRXRHAPN2QXFQAY) |
| fusd | [CB4ZQSXN3VU6F2HBIYSGKHR5IMYAQLNT2ZRJYUBI4C5HUBFFKKMMTGEE](https://stellar.expert/explorer/testnet/contract/CB4ZQSXN3VU6F2HBIYSGKHR5IMYAQLNT2ZRJYUBI4C5HUBFFKKMMTGEE) |
| price_oracle | [CA6KUWVOTEJ6KKCU5BKBEMSSHY7WUNDGMNRF3LJZGMELSCDCUXCD7D62](https://stellar.expert/explorer/testnet/contract/CA6KUWVOTEJ6KKCU5BKBEMSSHY7WUNDGMNRF3LJZGMELSCDCUXCD7D62) |
| margin_guard | [CBHGX5J32C4HUFJTCJ2Z4CWSQL5UEVZ7IAFJ2FTQS73RARHXLRTAPOWR](https://stellar.expert/explorer/testnet/contract/CBHGX5J32C4HUFJTCJ2Z4CWSQL5UEVZ7IAFJ2FTQS73RARHXLRTAPOWR) |
| credit_pool | [CBRS675CIENE4PPYNI7QJMVAAMALBLUUFLRFCMFXZRY35YHTKVQSZFEU](https://stellar.expert/explorer/testnet/contract/CBRS675CIENE4PPYNI7QJMVAAMALBLUUFLRFCMFXZRY35YHTKVQSZFEU) |
| libreta | [CC473Y74Z25E4DF3J7SSTK7IVSJC5NR42ZQIWMH4YBIEZJ6P4UOXLPJX](https://stellar.expert/explorer/testnet/contract/CC473Y74Z25E4DF3J7SSTK7IVSJC5NR42ZQIWMH4YBIEZJ6P4UOXLPJX) |

Pago real ejecutado con `scripts/demo.sh`: 0,01 tBTC de colateral → pago de 25 fUSD a una tienda
(comisión 0,125) → margen 3.980 %. Salida de `ctg status`: [docs/ctg-status-testnet.txt](docs/ctg-status-testnet.txt).
Decisiones de arquitectura (C4, ADR, escenarios de calidad): [docs/architecture-decisions.md](docs/architecture-decisions.md).

## Procedimiento limpio y reproducible

Requisitos: Node 22+, Rust con target `wasm32v1-none`, Stellar CLI ≥ 23.

```bash
npm install
npx ctg doctor
stellar keys generate fiado-admin --network testnet --fund
cargo test                                   # 17 tests
npx ctg build
npx ctg deploy --network testnet --source fiado-admin   # despliega el grafo en orden y corre postDeploy
npx ctg wire --network testnet --source fiado-admin     # re-ejecuta el cableado (idempotente salvo set_borrower)
npm run extend                               # prepaga la renta (issue #359)
npx ctg status --network testnet
bash scripts/demo.sh                         # faucet → depósito → mandato → pago → libreta
```

`caatinga.artifacts.json` guarda `contractId` y `wasmHash` por red y se versiona en Git:
nadie copia IDs a mano.

## Tests (`cargo test`)

Autorización entre contratos sin `mock_all_auths`:
- `pay_works_with_an_explicit_auth_tree_and_fails_for_a_stranger`
- `repay_needs_the_payer_to_authorize_the_nested_token_transfer`
- `stranger_cannot_borrow_and_borrower_is_write_once` (pool)
- `only_relayer_can_set_price` (oráculo)

Lógica y seguridad: topes del mandato con reinicio diario, margen que bloquea pagos cuando cae
el bitcoin, precio viejo, retiro que rompería el margen, liquidación con close factor y bono,
comisión para ahorradores, y reentrada rechazada por el host desde un guardián hostil.

## Prior art (validado con Raven, 2026-12-01)

No somos los primeros en "gastar sin vender" en Stellar: existen **Vants** (Ideatón Stellar Chile,
idea sin repo), **Lumen Later** (BNPL sobre Soroban, live) y guardas de gasto para agentes
(**SpendGuard**, **StellarGuard**). Fiado no reclama la idea: su aporte es la **composición**
(guardián, oráculo, pool y libreta separados, cableados por Caatinga) y el formato de libreta
por pago, con mandato on-chain.

## App web (`web/`)

```bash
npm run web          # http://localhost:5174
```

- **Entrar con email o Google (Privy)**: crea una wallet Stellar embebida, sin extensión. Se firma el hash de la transacción con ed25519 (`useSignRawHash`). La cuenta se fondea sola con Friendbot.
- **O con tu wallet** vía Stellar Wallets Kit: Freighter, xBull, Albedo, Lobstr, Hana, Rabet, Ledger…
- **Dos mercados con el mismo código**: fUSD de demo y **USDC real de Circle** (testnet), ambos respaldados por el mismo tBTC y el mismo guardián.
- **Pagar**: respaldo, mandato, pago con vista previa del margen, repago, retiro, libreta exportable a CSV.
- **Cobrar**: la tienda genera un QR/link de cobro; el cliente lo abre con todo prellenado.
- **Ahorrar**: depositar/retirar del pool, utilización y shares.
- **Liquidar**: radar de mora construido con eventos `pay` del RPC; botón "Cobrar 50 %".
- **Precio**: Reflector (SEP-40) vs oráculo de Fiado. `npm run relayer` sincroniza el precio real; `npm run crash` lo baja 50 % para la demo.

Los IDs se leen de `caatinga.artifacts.json`: tras un `ctg deploy`, la app apunta sola a los contratos nuevos.

| Mercado USDC | ID |
|---|---|
| credit_pool_usdc | [CDATTW5E…](https://stellar.expert/explorer/testnet/contract/CDATTW5EYMV5L6SUIQI3WMPI7U7NN7V3WQJQ7YAC46J7WF5TTOBDCLUF) |
| libreta_usdc | [CBR62AU5…](https://stellar.expert/explorer/testnet/contract/CBR62AU5NC475TWOBU44K5XI5TM7OYBETQJQ5YKWI2W77P3EOIWYVN7Q) |
| Reflector BTC/USD (externo) | [CCYOZJCO…](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) |
