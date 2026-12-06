# Fiado — la libreta de la tienda, en Soroban

**Paga en dólares desde tu bitcoin sin venderlo.** Cada pago pide prestado exactamente lo que
necesita, queda como una línea en tu libreta y obedece un mandato que hacen cumplir los contratos.

Envío para el bounty *Multi-Contract & Composable DeFi* de Caatinga (GrantFox).

- Idea completa: [docs/concept.md](docs/concept.md)
- Diagrama y árboles de autorización: [docs/architecture.md](docs/architecture.md)
- Riesgos (upgrades, reentrada, oráculo): [docs/risks.md](docs/risks.md)
- Validación del problema, propuesta de valor, modelo de negocio y competencia (con Raven): [docs/validation.md](docs/validation.md)
- Friction log: [FRICTION_LOG.md](FRICTION_LOG.md)

## Cinco contratos (seis instancias), todos se llaman entre sí

| Contrato | Rol |
|---|---|
| `test_token` ×2 | Mismo WASM desplegado dos veces por Caatinga: **tBTC** (colateral, faucet 0,01) y **fUSD** (dólar que se presta, faucet 1.000). **Ambos los emite Fiado**: son tokens de prueba sin respaldo |
| `price_oracle` | Precio BTC/USD con marca de tiempo; un solo relayer |
| `margin_guard` | Lee el oráculo; sí/no a nueva deuda (150 %), liquidable bajo 120 % |
| `credit_pool` | Fondo de ahorradores; presta solo a la libreta cableada; la comisión sube el valor de las shares |
| `libreta` | Colateral BTC, mandato (topes), pagos, estado de cuenta, repago y liquidación permisionless |

## Desplegado en testnet (2026-12-01)

| Contrato | ID |
|---|---|
| tbtc | [CAJNN5MJLIKJWQN7YEJ5FDTPQOPQ5F63MVLLVGVUFCDMUTJOHXR7N5CX](https://stellar.expert/explorer/testnet/contract/CAJNN5MJLIKJWQN7YEJ5FDTPQOPQ5F63MVLLVGVUFCDMUTJOHXR7N5CX) |
| fusd | [CAKW2NMOBJHGLRAC4XLVRCX5KMVLR2J5UCJ22TN3CJ5XRKH3HJMLW72J](https://stellar.expert/explorer/testnet/contract/CAKW2NMOBJHGLRAC4XLVRCX5KMVLR2J5UCJ22TN3CJ5XRKH3HJMLW72J) |
| price_oracle | [CBTB5DUL443J6P5GXR4Z6JEVUCH7YLXDS4SZZC5XKIAECU5GHBBT7UAE](https://stellar.expert/explorer/testnet/contract/CBTB5DUL443J6P5GXR4Z6JEVUCH7YLXDS4SZZC5XKIAECU5GHBBT7UAE) |
| margin_guard | [CD2NHTI2NZB4YKRFRA2MG34CAD473GEC4VXXIGEO54OE54CQIKEMXLNI](https://stellar.expert/explorer/testnet/contract/CD2NHTI2NZB4YKRFRA2MG34CAD473GEC4VXXIGEO54OE54CQIKEMXLNI) |
| credit_pool | [CAZITAIOWZZJPWEC4CEDHE77GQFHLLTXQBCXSR564NSNXGXWCT4OM4TI](https://stellar.expert/explorer/testnet/contract/CAZITAIOWZZJPWEC4CEDHE77GQFHLLTXQBCXSR564NSNXGXWCT4OM4TI) |
| libreta | [CBIGFITWCSSZ3NOOM6T3T7YKBEVLZI3H6RAIQBKW6G6ET53BD5EV3SYR](https://stellar.expert/explorer/testnet/contract/CBIGFITWCSSZ3NOOM6T3T7YKBEVLZI3H6RAIQBKW6G6ET53BD5EV3SYR) |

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

Integraciones y lecciones de incidentes reales (24 tests en total):
- `idle_dollars_earn_in_blend_and_come_back_for_payments`, `at_most_80_percent_goes_to_blend`, `a_broken_blend_does_not_brick_the_pool`, `only_admin_moves_money_into_blend` (Blend)
- `benchmark_reads_the_etherfuse_feed`, `only_relayer_sets_rates` (Etherfuse)
- `circuit_breaker_refuses_manipulated_jumps` (oráculo, tras el ataque USTRY/Reflector)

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
- Cada 5 minutos copia BTC/USD de Reflector al oráculo de Fiado.
- Firma con una llave dedicada (`fiado-relayer`) que solo puede llamar a `set_price`, autorizada con `price_oracle.set_relayer`.
- `GET /` devuelve la frescura del precio y `POST /sync` fuerza una sincronización.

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
- **Dos mercados con el mismo código**: **fUSD**, un dólar de prueba que emitimos nosotros (sin respaldo, para que la demo siempre tenga liquidez), y **USDC**, que **no es nuestro**: es el contrato oficial de Circle en testnet. En producción solo quedaría USDC.
- **Inicio**:
  - cuánto puedes pagar, con un anillo de margen y marcas en 120 % y 150 %;
  - acciones rápidas;
  - los 3 pasos para empezar;
  - la libreta, exportable a CSV.
- **Pagar**: monto grande, notas rápidas y una vista previa de lo que revisarán los contratos (comisión, tope del mandato y margen después del pago).
- **Cobrar**: QR con el logo de Fiado y link de cobro prellenado.
- **Ahorrar**: depositar o retirar del pool, utilización y tus partes.
- **Más**:
  - radar de mora (eventos `pay` del RPC) con el botón "Cobrar 50 %";
  - precio de Reflector contra el oráculo de Fiado;
  - idioma, tema y contratos.
- **Relayer**: `npm run relayer` sincroniza el precio real y `npm run crash` lo baja 50 % para la demo.

Los IDs se leen de `caatinga.artifacts.json`: tras un `ctg deploy`, la app apunta sola a los contratos nuevos.

| Mercado USDC | ID |
|---|---|
| credit_pool_usdc | [CCWQDF2G…](https://stellar.expert/explorer/testnet/contract/CCWQDF2GERM5TRJKOBUVVW4PE2JWEL4R26HR2XZOD3CRDF35T5K57BGJ) |
| libreta_usdc | [CAALCTMR…](https://stellar.expert/explorer/testnet/contract/CAALCTMRBJ6UPIQSET33AKTMWWEQEDV5PUWQ2K3BQEYMEOYQZZMP4F66) |
| yield_feed | [CBZU5IBR43WWATAPI4RFHPN3DIW3NYVZBGUWMGG6GPRLAPTKAVIYPGIL](https://stellar.expert/explorer/testnet/contract/CBZU5IBR43WWATAPI4RFHPN3DIW3NYVZBGUWMGG6GPRLAPTKAVIYPGIL) |
| credit_pool_blend | [CBGNCBFF7M27EC7KEN4HDWQ7LUPUKZZKHA5AXYYW54AOO6ZWHKWADPN2](https://stellar.expert/explorer/testnet/contract/CBGNCBFF7M27EC7KEN4HDWQ7LUPUKZZKHA5AXYYW54AOO6ZWHKWADPN2) |
| libreta_blend | [CAMMFFGNHXQBP7AOPBZV5FQSMEO6T4MAV4DR6RGSCQ57SWR3MXMSCEHG](https://stellar.expert/explorer/testnet/contract/CAMMFFGNHXQBP7AOPBZV5FQSMEO6T4MAV4DR6RGSCQ57SWR3MXMSCEHG) |
| Reflector BTC/USD (externo) | [CCYOZJCO…](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) |
