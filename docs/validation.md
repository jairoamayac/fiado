# Validación: problema, propuesta de valor y modelo de negocio

Investigación hecha con Raven, el gateway del ecosistema Stellar (Scout, Lumen Loop, Stellar Docs y el portal de seguridad), el 2026-12-06. Cada cifra lleva su fuente y su fecha. Si una cifra es lo que un proyecto dice de sí mismo, se indica.

## 1. El problema

**En LATAM se ahorra en cripto y se compra en efectivo o a crédito informal.**

| Evidencia | Fuente |
|---|---|
| 57,7 M de latinoamericanos tenían activos digitales a inicios de 2025. Las stablecoins son la mayoría de los US$1,5 T en flujos cripto de la región entre 2022 y 2025. | *State of stablecoins in Latin America*, Lumen Loop, 2026-06-12 |
| Hay 122 M de adultos con acceso desigual a la banca, y en economías como Argentina y Bolivia la inestabilidad cambiaria empuja a ahorrar en dólares. | misma fuente |
| En Argentina hay unos US$200 B en dólares físicos y US$90 B en volumen de stablecoins, por desconfianza en el sistema formal. | *Inside Argentina's $300 Billion Parallel Economy*, 2025-11-04 |
| Hay 186 M de adultos sin historial crediticio en LATAM. Es una cifra del propio proyecto; el SCF #45 le otorgó US$85.000 a esa tesis. | Lendoor, SCF #45 (Awarded) |

El "fiado" (comprar a crédito anotado en la libreta de la tienda del barrio) ya existe y la gente lo usa. Tiene tres problemas: la tienda asume todo el riesgo, no hay garantía y el cobro es informal. Por otro lado, quien ahorra en bitcoin tiene que venderlo para comprar comida. Así pierde la subida, paga el spread y en algunos países genera un evento fiscal.

## 2. Propuesta de valor

| Para | Fiado ofrece | Diferencia con la alternativa |
|---|---|---|
| **Quien ahorra en BTC** | Paga en dólares sin vender su bitcoin, con topes por pago y por día que pone él mismo (mandato) | Vender BTC o usar una tarjeta de crédito, que pide historial que no tiene |
| **La tienda** | Recibe dólares al instante y sin riesgo de impago, porque el fondo presta y el bitcoin respalda | El fiado informal: la tienda presta de su caja y cobra como puede |
| **Quien ahorra en dólares** | Gana el 0,5 % de cada pago, y lo que no se presta rinde en **Blend** | Dólares quietos, o buscar rendimiento por su cuenta |

**Qué es real hoy en testnet:**
- El precio del BTC (Reflector).
- El rendimiento de Blend: el pool deposita y retira; el 2026-12-06 ganó 0,0163 USDC en horas.
- Las tasas de Etherfuse, publicadas on-chain por el relayer y actualizadas cada hora: CETES 5,34 %, TESOURO 11,88 % y USTRY 3,55 % al 2026-12-06 (TESOURO 11,86 % y USTRY 3,47 % al 2026-12-11).

**Qué es de prueba:** tBTC y fUSD, ambos emitidos por nosotros.

## 3. Competencia y antecedentes (Scout, 2026-12-06)

| Proyecto | Qué hace | En qué se diferencia Fiado |
|---|---|---|
| **Writz Protocol**: HackMeridian 2026 y Real-World ZK; no ganó | Préstamo de BTC nativo verificado con un light client en Soroban; el deudor recibe USDC | Writz es un protocolo de préstamo. Fiado es **crédito en el punto de venta**: mandato con topes, pago directo a la tienda y libreta de movimientos. Son **complementarios**: el BTC de Writz podría ser el colateral de Fiado |
| **Lendoor**: SCF #45, US$85k, Live | Microcrédito sin colateral con score on-chain | Fiado usa colateral: no necesita historial, así que sirve a quien tiene BTC y no tiene score |
| **Kredible**: ganador del Stellar LATAM Hackathon | Reputación on-chain para LATAM | Capa de reputación; Fiado podría usarla en el futuro para bajar el colateral |
| **Blend** | Primitiva de préstamo con pools aislados | Fiado **compone** sobre Blend: deposita ahí lo que el fondo no presta |
| **Orbit CDP** | CDP con bonos de Etherfuse como colateral | Es un caso de colateral RWA; Fiado usa Etherfuse como tasa de referencia |

El brief de hackathon de Scout no encontró ningún contrato verificado de "BTC-backed BNPL para tiendas en LATAM". Esa ausencia de evidencia no prueba que no exista nada en mainnet.

## 4. Modelo de negocio (hipótesis por validar)

1. **Comisión por pago (0,5 %)**, que paga quien compra. Hoy va entera al fondo. Para el producto proponemos repartirla así: **80 % para ahorradores y 20 % para la tesorería** de Fiado. Es un cambio de un parámetro en `credit_pool`.
2. **Spread de rendimiento**: la liquidez ociosa rinde en Blend (15 % anual en la reserva USDC de testnet al 2026-12-05). El rendimiento sube el valor de las partes de los ahorradores.
3. **Tienda gratis**: cobrar con QR no tiene costo para el comercio. Esto es clave frente a las comisiones de las tarjetas.
4. **Distribución**: a través de wallets y exchanges que ya tienen usuarios con BTC en LATAM. Es el mismo modelo "embedded" que propone Lendoor con Bitso.

**Qué falta validar:**
- Disposición a pagar el 0,5 %, con entrevistas a 10 tiendas y 20 usuarios con BTC.
- Un emisor de BTC real en Stellar. Las opciones son un anchor SEP-6/24 o un enfoque tipo Writz.
- Requisitos regulatorios de crédito al consumo en cada país (ver `risks.md`).

## 5. Riesgos que Raven ayudó a encontrar y que ya están mitigados en el código

| Incidente real | Lección | Qué hace Fiado |
|---|---|---|
| **USTRY/Reflector, feb-2026**: un solo trade en el DEX llevó el precio de ~$1,05 a ~$106,73. El oráculo del pool de YieldBlox solo comparaba contra la ventana anterior, y se tomaron ~$10,2 M en préstamos (Lumen Loop, 2026-05-20) | Un oráculo no debe aceptar cualquier salto | `price_oracle` tiene un **cortacircuitos**: rechaza cambios mayores al 30 % por actualización (`PriceJump`). Solo el admin puede forzar un precio con `override_price`, que queda registrado como evento. Lo cubre el test `circuit_breaker_refuses_manipulated_jumps` |
| **Comet BLND-USDC, 2026-08-25**: un bug en el pool Comet permitió sacar 717.518 USDC y obligó a cerrar el backstop de Blend v2 (post-mortem, 2026-08-28) | Una dependencia de la que compones puede congelarse | `credit_pool` lee Blend con llamadas `try_`: si Blend no responde, la posición cuenta como 0 y **pagos, depósitos y retiros siguen funcionando**. Además, como máximo el 80 % del fondo va a Blend (`InvestCap`). Tests: `a_broken_blend_does_not_brick_the_pool` y `at_most_80_percent_goes_to_blend` |
| **Auditoría Halborn a Peridot**: `env.invoke_contract()` hace panic ante cualquier fallo | Las llamadas entre contratos sin `try_` propagan el fallo | Mismo patrón `try_` en `invested()` |

## 6. Encaje con el bounty "Multi-Contract & Composable DeFi"

| Requisito | Dónde está |
|---|---|
| ≥ 3 contratos con llamadas reales entre ellos | 6 contratos propios en 11 instancias, más 2 externos (Reflector y Blend). Flujo de un pago: libreta → guardián → oráculo → fondo → token → tienda |
| `caatinga.config.ts` con orden de despliegue y cableado | `dependsOn` y 17 hooks `postDeploy` |
| `ctg wire` | Re-ejecutable (idempotente). Ver FRICTION_LOG #13 |
| Tests de autorización entre contratos | 25 tests (`cargo test`): invoker auth, `authorize_as_current_contract` hacia Blend, solo-relayer y solo-admin |
| Documento de riesgos de composabilidad | `docs/risks.md` y la sección 5 de este documento |
| Repo, diagrama y artefactos | README, `docs/architecture.md` y `caatinga.artifacts.json` |
| Deploy reproducible y `ctg status` en testnet | `ctg deploy --force` + `ctg wire`; `docs/ctg-status-testnet.txt` |
| Video ≤ 3 min y friction log | Video de 2:51 (link en la entrega) y `FRICTION_LOG.md` (14 filas) |
