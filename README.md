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
| `test_token` ×2 | Mismo WASM desplegado dos veces por Caatinga: **tBTC** (colateral, faucet 0,01) y **fUSD** (dólar que se presta, faucet 1.000). **Ambos los emite Fiado**: son tokens de prueba sin respaldo |
| `price_oracle` | Precio BTC/USD con marca de tiempo; un solo relayer |
| `margin_guard` | Lee el oráculo; sí/no a nueva deuda (150 %), liquidable bajo 120 % |
| `credit_pool` | Fondo de ahorradores; presta solo a la libreta cableada; la comisión sube el valor de las shares |
| `libreta` | Colateral BTC, mandato (topes), pagos, estado de cuenta, repago y liquidación permisionless |

## Desplegado en testnet (2026-12-01)

| Contrato | ID |
|---|---|
| tbtc | [CADFVXDW3KKIODMECA2LDI6LMCS5L5D3ZG2QJW2WLSKEPKLIVCHX3MPA](https://stellar.expert/explorer/testnet/contract/CADFVXDW3KKIODMECA2LDI6LMCS5L5D3ZG2QJW2WLSKEPKLIVCHX3MPA) |
| fusd | [CD6FWYA2JDO5ORIQAQVLABUYA7DIIQLKRWIQTM6M3GOQPBHY4G4MM2SV](https://stellar.expert/explorer/testnet/contract/CD6FWYA2JDO5ORIQAQVLABUYA7DIIQLKRWIQTM6M3GOQPBHY4G4MM2SV) |
| price_oracle | [CB5R5EEWXNM7HOHA3LSAR7PYOFNSYW7NO47RLXBETACMVQMZ23FIRU5M](https://stellar.expert/explorer/testnet/contract/CB5R5EEWXNM7HOHA3LSAR7PYOFNSYW7NO47RLXBETACMVQMZ23FIRU5M) |
| margin_guard | [CB2L6M7FBDL3GA2NFYMALIDQEG6BYN3OEFWDD5NFHDMPXQZ73HO6LRQZ](https://stellar.expert/explorer/testnet/contract/CB2L6M7FBDL3GA2NFYMALIDQEG6BYN3OEFWDD5NFHDMPXQZ73HO6LRQZ) |
| credit_pool | [CBP7FWVJYWAAXARJLOQQSEMPEQWA6HGSTUAN6DGNKI27TN6ZVW7IXDTV](https://stellar.expert/explorer/testnet/contract/CBP7FWVJYWAAXARJLOQQSEMPEQWA6HGSTUAN6DGNKI27TN6ZVW7IXDTV) |
| libreta | [CBPXO2TSFIE6VVXR2YMRMDHRVGZX5MFIUAVMHRYQZYROAWIDJDBFWXZY](https://stellar.expert/explorer/testnet/contract/CBPXO2TSFIE6VVXR2YMRMDHRVGZX5MFIUAVMHRYQZYROAWIDJDBFWXZY) |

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
| credit_pool_usdc | [CC6SL7HA…](https://stellar.expert/explorer/testnet/contract/CC6SL7HA4ZQ3QKXARLLOW3BHWOSPVXMJJZM7F64U23GQ52RNS3QFZVCE) |
| libreta_usdc | [CCFKR6GX…](https://stellar.expert/explorer/testnet/contract/CCFKR6GXKXCVAQ36PHVSLH7RK7IR7GRPTUI45F7HEIGPK6GAG4QMKGHO) |
| yield_feed | [CDCKGOAOG6LGIQL2LIW2K7ZC5FMFFQIR4CZNQCYOBNMSPUOOOLIGQFBR](https://stellar.expert/explorer/testnet/contract/CDCKGOAOG6LGIQL2LIW2K7ZC5FMFFQIR4CZNQCYOBNMSPUOOOLIGQFBR) |
| credit_pool_blend | [CDWXSFLQKENEX7YF7NWQ4IIQ3NNPZA2S5Y6OHQ7A3WSR5T4BEPNAKANT](https://stellar.expert/explorer/testnet/contract/CDWXSFLQKENEX7YF7NWQ4IIQ3NNPZA2S5Y6OHQ7A3WSR5T4BEPNAKANT) |
| libreta_blend | [CDGBRNX7B3SDLARKIVXLBAIXG24W6CG6A7L3TWOGYSJMRZIETJUHQGOL](https://stellar.expert/explorer/testnet/contract/CDGBRNX7B3SDLARKIVXLBAIXG24W6CG6A7L3TWOGYSJMRZIETJUHQGOL) |
| Reflector BTC/USD (externo) | [CCYOZJCO…](https://stellar.expert/explorer/testnet/contract/CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63) |
