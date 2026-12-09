# Fiado — la libreta de la tienda, en Soroban

**Paga en dólares desde tu bitcoin sin venderlo.** Cada pago pide prestado exactamente lo que
necesita, queda como una línea en tu libreta y obedece un mandato que hacen cumplir los contratos.

Envío para el bounty *Multi-Contract & Composable DeFi* de Caatinga (GrantFox).

- Idea completa: [docs/concept.md](docs/concept.md)
- Diagrama y árboles de autorización: [docs/architecture.md](docs/architecture.md)
- Riesgos (upgrades, reentrada, oráculo): [docs/risks.md](docs/risks.md)
- Validación del problema, propuesta de valor, modelo de negocio y competencia (con Raven): [docs/validation.md](docs/validation.md)
- Friction log: [FRICTION_LOG.md](FRICTION_LOG.md)

## Seis contratos (11 instancias), todos se llaman entre sí

| Contrato | Rol |
|---|---|
| `test_token` ×2 | **tBTC** (colateral, faucet 0,01) y **fUSD** (dólar de la demo, faucet 1.000). **Ambos los emite Fiado**: son tokens de prueba sin respaldo |
| `price_oracle` | Precio BTC/USD con marca de tiempo; un solo relayer; **cortacircuitos** de 30 % por actualización |
| `yield_feed` | Tasas reales de los bonos de Etherfuse (CETES, TESOURO, USTRY), publicadas por el relayer |
| `margin_guard` | Lee el oráculo; sí/no a nueva deuda (150 %), liquidable bajo 120 % |
| `credit_pool` ×3 | Fondo de ahorradores; presta solo a su libreta; invierte lo ocioso en **Blend** (máx. 80 %); pausa de emergencia |
| `libreta` ×3 | Colateral BTC, mandato (topes), pagos, estado de cuenta, repago y liquidación permisionless |

Tres mercados con el **mismo WASM**: fUSD (nuestro), USDC de Blend (con rendimiento en Blend) y USDC de Circle (desplegado, pool sin fondos).
Detalle, diagrama y checklist de seguridad: [docs/architecture.md](docs/architecture.md).

## Desplegado en testnet (2026-12-06)

| Contrato | ID |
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
| Reflector BTC/USD (externo) | [CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) |
| Blend pool TestnetV2 (externo) | [CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF](https://stellar.expert/explorer/testnet/contract/CCEBVDYM32YNYCVNRXQKDFFPISJJCV557CDZEIRBEE4NCV4KHPQ44HGF) |

Pago real ejecutado con `scripts/demo.sh`: 0,01 tBTC de colateral → pago de 25 fUSD a una tienda
(comisión 0,125), firmado por un usuario nuevo en cada corrida. Salida de `ctg status`: [docs/ctg-status-testnet.txt](docs/ctg-status-testnet.txt).
Decisiones de arquitectura (C4, ADR, escenarios de calidad): [docs/architecture-decisions.md](docs/architecture-decisions.md).

## Procedimiento limpio y reproducible

Requisitos: Node 22+, Rust con target `wasm32v1-none`, Stellar CLI ≥ 23.

```bash
npm install
npx ctg doctor
stellar keys generate fiado-admin --network testnet --fund
cargo test                                   # 25 tests
npx ctg build
npx ctg deploy --network testnet --source fiado-admin   # despliega el grafo en orden y corre postDeploy
npx ctg wire --network testnet --source fiado-admin     # re-ejecuta el cableado (idempotente)
curl -X POST https://fiado-relayer.jairoamayac.workers.dev/sync          # primer precio real
curl -X POST https://fiado-relayer.jairoamayac.workers.dev/sync-yields   # tasas de Etherfuse
npm run extend                               # prepaga la renta (issue #359)
npx ctg status --network testnet
bash scripts/demo.sh                         # usuario nuevo → faucet → depósito → mandato → pago → libreta (se detiene ante el primer error)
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

Integraciones y lecciones de incidentes reales (25 tests en total):
- `idle_dollars_earn_in_blend_and_come_back_for_payments`, `at_most_80_percent_goes_to_blend`, `a_broken_blend_does_not_brick_the_pool`, `only_admin_moves_money_into_blend` (Blend)
- `benchmark_reads_the_etherfuse_feed`, `only_relayer_sets_rates` (Etherfuse)
- `circuit_breaker_refuses_manipulated_jumps` (oráculo, tras el ataque USTRY/Reflector)
- `pause_stops_new_credit_but_never_blocks_exits` (pausa de emergencia)

## Prior art (validado con Raven, 2026-12-01)

No somos los primeros en "gastar sin vender" en Stellar: existen **Vants** (Ideatón Stellar Chile,
idea sin repo), **Lumen Later** (BNPL sobre Soroban, live) y guardas de gasto para agentes
(**SpendGuard**, **StellarGuard**). Fiado no reclama la idea: su aporte es la **composición**
(guardián, oráculo, pool y libreta separados, cableados por Caatinga) y el formato de libreta
por pago, con mandato on-chain.

## App web (`web/`)

**En vivo:** https://fiado.jairoamayac.workers.dev (Cloudflare Workers, testnet)

**Demo en 1 minuto, sin registro:** "Probar la demo" crea una wallet de prueba en tu navegador (llave local, fondeada con Friendbot). Luego 3 botones:
1. pedir 0,01 tBTC;
2. dejarlo de respaldo con topes de $50 por pago y $100 al día;
3. pagar $25 al Café Demo.

Al final ves el recibo y una animación de las llamadas entre contratos: libreta → guardián → oráculo → pool → tienda.

**Relayer de precio (Worker con cron):** https://fiado-relayer.jairoamayac.workers.dev
- Cada 5 minutos copia BTC/USD de Reflector al oráculo de Fiado; cada hora, las tasas de Etherfuse a `yield_feed`.
- Firma con una llave dedicada (`fiado-relayer`) que solo puede llamar a `set_price` y `set_rate`.
- `GET /` devuelve la frescura del precio; `POST /sync` y `POST /sync-yields` fuerzan una sincronización.

```bash
npm run web                      # http://localhost:5174
npm --prefix web run deploy      # build + wrangler deploy
```

App móvil (PWA) en **TypeScript + React + Tailwind v4 + shadcn/ui**, en **español, portugués e inglés**.

- **Identidad propia, "Cuaderno y sats"**: papel de libreta con renglones y margen rojo, naranja bitcoin, menta dólar y azul renglón. Las entradas de la libreta van con letra manuscrita (Caveat). Tiene un set de iconos de línea propios y otro de ilustraciones "clay" en SVG (libreta, moneda ₿, moneda $, escudo, alcancía, tienda, martillo, gráfico). Todo está en `web/src/brand/`.
- **Cuatro temas**: Cuaderno, Noche, Sats y Menta.
- **Entrar con email o Google (Privy)**: crea una wallet Stellar embebida, sin extensión, y firma el hash de la transacción con ed25519 (`useSignRawHash`). Friendbot fondea la cuenta sola.
- **O con tu wallet**, vía Stellar Wallets Kit: Freighter, xBull, Albedo, Lobstr, Hana, Rabet, Ledger…
- **Integración con Blend (real, en testnet)**: el mercado **USDC · Blend** usa el USDC de testnet de Blend. El `credit_pool` deposita los dólares que no presta en el pool `TestnetV2` de Blend (`submit` con `request_type` 0) y los retira solo cuando un pago o un retiro los necesita (`ensure_liquid`). El préstamo de Blend se lleva la transferencia con `authorize_as_current_contract`, porque esa llamada va un nivel por debajo del pool. `total_assets` suma lo invertido: `b_tokens × b_rate`, leído de Blend.
- **Integración con Etherfuse (tasas reales en cadena)**: el contrato `yield_feed` guarda el rendimiento actual de los Stablebonds **CETES, TESOURO y USTRY**. El Worker relayer lo copia cada hora de la API pública de Etherfuse (`api.etherfuse.com/lookup/bonds/cost`, campo `current_basis_points`). Cada pool lo lee con una llamada entre contratos (`benchmark`). En testnet no se compran bonos: es la tasa de referencia contra la que se compara Blend.
- **Mercados en la app**: **fUSD**, un dólar de prueba que emitimos nosotros (etiqueta "NUESTRO"), y **USDC de Blend**, que **no es nuestro** (etiqueta "EXTERNO"). El mercado de USDC de Circle usa el mismo código y está desplegado, pero no se muestra porque su pool no tiene fondos.
- **Inicio**:
  - cuánto puedes pagar, con un medidor que dice el estado en palabras (Tranquilo · Cuidado · En mora) y cuánto puede caer el BTC;
  - acciones rápidas;
  - los 3 pasos para empezar;
  - la libreta, exportable a CSV.
- **Pagar**: monto grande, notas rápidas y una vista previa de lo que revisarán los contratos (comisión, tope del mandato y margen después del pago).
- **Cobrar**: QR con el logo de Fiado y link de cobro prellenado.
- **Ahorrar**: depositar o retirar del pool, fondo prestado, tus partes y **dónde rinden los dólares** (Blend en vivo y tasas de Etherfuse).
- **Más**:
  - radar de mora (eventos `pay` del RPC): cada libreta con su estado y cuánto aguanta, y el botón "Cobrar 50 %" cuando está en mora;
  - precio de Reflector contra el oráculo de Fiado;
  - idioma, tema y contratos.
- **Relayer manual**: `npm run crash` baja el precio 50 % para la demo y `npm run relayer` lo devuelve al real (ambos con `override_price` del admin, que queda registrado).

Los IDs se leen de `caatinga.artifacts.json`: tras un `ctg deploy`, la app apunta sola a los contratos nuevos.

