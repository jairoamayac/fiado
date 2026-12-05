# Caatinga friction log

Entorno: `@caatinga/cli` 3.14.0, Stellar CLI 27.1.0, Rust 1.97.1, soroban-sdk 27.0.6, macOS.

| # | Paso | Qué pasó | Impacto | Workaround / propuesta |
|---|---|---|---|---|
| 1 | `ctg init --minimal` | La plantilla es de un solo contrato y no es un workspace de Cargo. Para 5 contratos hubo que crear el `Cargo.toml` de workspace a mano y cambiar las rutas `wasm` a `./target/...` | Medio | Plantilla `--workspace` multi-contrato |
| 2 | Docs del esquema | La sintaxis de `dependsOn`, `deployArgs` y `postDeploy` la encontré leyendo los `.d.ts` de `@caatinga/core`, no en el README | Medio | Un ejemplo multi-contrato completo en la doc |
| 3 | Placeholders | `${source.address}` existe, pero no aparece en los tipos ni en el README: lo descubrí por el *hint* de un error | Bajo | Documentarlo junto a `${contracts.<name>.contractId}` |
| 4 | `ctg build` | Al final sugiere `ctg deploy <contrato>` uno por uno, cinco veces, aunque `ctg deploy` sin argumento despliega el grafo completo en orden | Bajo (confuso) | Sugerir `ctg deploy` una vez cuando hay `dependsOn` |
| 5 | Renta tras deploy | Conocido (#359): el primer usuario paga la renta | Alto en demo | `scripts/extend.sh` |
| 6 | **Reproducido (#356)** | `ctg deploy` desplegó los 6 contratos pero el hook `credit_pool.set_borrower` falló: el `contractId` de la libreta (C…) se trató como alias de identidad (`CAATINGA_ADDRESS_ALIAS_UNRESOLVED`) | Alto: deploy a medias | Escapar el placeholder (`"\\${contracts.libreta.contractId}"`) y re-ejecutar `ctg wire` |
| 6b | **Reproducido (#356, enteros)** | `ctg invoke libreta.deposit -- --amount 100000` falló: el entero se trató como alias | Alto | `ctg invoke --no-resolve-aliases`; `ctg wire` **no** tiene esa opción |
| 8 | `ctg doctor` / deploy sin artefactos | Un proyecto que no nace de `ctg init` falla con `CAATINGA_ARTIFACT_NOT_FOUND`; hubo que crear `caatinga.artifacts.json` vacío a mano | Medio | Que `ctg deploy` cree el archivo si falta |
| 9 | `ctg status` sin frontend | Imprime un bloque de advertencia de bindings por cada contrato (6×8 líneas) aunque no haya frontend | Bajo (ruido) | Una sola advertencia, o silenciar si no hay `frontend` |
| 7 | Mismo WASM dos veces | `tbtc` y `fusd` apuntan al mismo `path`/`wasm`; `ctg build` lo compila dos veces (una por entrada) en vez de una | Bajo (tiempo de build) | Deduplicar builds por `path` |

Despliegue de referencia en testnet: ver [docs/ctg-status-testnet.txt](docs/ctg-status-testnet.txt).

## Segunda ronda: mercado USDC (Circle)

| # | Paso | Qué pasó | Impacto | Workaround / propuesta |
|---|---|---|---|---|
| 10 | `ctg deploy <contrato>` sobre un proyecto ya desplegado | Desplegar solo `credit_pool_usdc` y `libreta_usdc` funciona y reutiliza los IDs existentes, pero **no corre los `postDeploy`** (solo corren tras un deploy completo). Un deploy completo, a su vez, re-ejecutaría `set_borrower` sobre el pool viejo, que es de una sola escritura, y fallaría | Medio | Cablear a mano con `stellar contract invoke … set_borrower`. Propuesta: hooks con `contract` filtrables (`ctg wire --only credit_pool_usdc`) o idempotencia declarada (`skipIf`) |
| 11 | Direcciones externas en `deployArgs` | Una dirección C… literal (USDC de Circle) funcionó como argumento; no hizo falta escapar como en #356 | — | Documentar que las direcciones literales sí se aceptan |
| 12 | Frontend | `caatinga.artifacts.json` se importa directo desde Vite (`import artifacts from "../../caatinga.artifacts.json"`), así la app sigue cualquier redeploy sin copiar IDs | Positivo | Mencionarlo en la doc como patrón |
| 13 | `ctg wire` re-ejecutable | Los hooks `postDeploy` se re-ejecutan completos en cada `ctg wire`. Con un `set_borrower` de una sola escritura, el segundo `ctg wire` fallaba (`Error(Contract, #5)`). Lo arreglamos en el contrato (idempotente si es el mismo borrower) y redesplegamos desde cero con `ctg deploy --force` | Alto (reproducibilidad) | Propuesta: `skipIf`/`postDeployRead` previo por hook, o marcar hooks como `once` en los artefactos |
| 14 | **#356 también en literales** | En `postDeploy`, una dirección C… literal (el pool de Blend) y un `Symbol` (`"CETES"`) fallaron con `CAATINGA_ADDRESS_ALIAS_UNRESOLVED`: Caatinga los toma como alias de identidad. En `deployArgs` (fila 11) la dirección literal sí funcionó | Alto: wiring a medias | Escapar con `"\\" + BLEND_POOL` y `"\\CETES"`. Propuesta: resolver alias solo si el argumento es de tipo `Address` y el valor no es un C…/G… válido |
