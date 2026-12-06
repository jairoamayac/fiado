# Riesgos de composabilidad

Dicho de frente: los contratos **no están auditados** y corren en testnet con un dólar de prueba.

## 1. Actualización de dependencias

En Soroban, un contrato actualizado (`update_current_contract_wasm`) **conserva su dirección y su
storage**. La libreta guarda direcciones, no código: si el guardián o el oráculo cambiaran de
comportamiento, la libreta no se enteraría.

- **Hoy ningún contrato expone `upgrade`.** Los cinco son inmutables. Para cambiar una pieza,
  se despliega una nueva y una nueva libreta; Caatinga registra el nuevo `contractId` y
  `wasmHash` en `caatinga.artifacts.json`, así que el cambio queda en el historial de Git.
- Cada contrato expone `version()`, y `postDeployRead` lo verifica tras cada despliegue.
- Antes de cada demo, `ctg status` compara los hashes desplegados con los locales.
- **Riesgo que sí queda:** el `admin` del guardián puede cambiar los parámetros de margen
  (`set_params`), y el `admin` del oráculo puede cambiar el relayer. Ambos son de confianza.
  En producción irían detrás de un multisig con timelock.

## 2. Reentrada

El host de Soroban **prohíbe** que un contrato vuelva a entrar en sí mismo mientras está en la
pila (`Error(Context, InvalidAction)`). Por eso no hay guards de reentrada en storage: nunca se
dispararían y costarían lecturas en cada llamada.

Aun así:
- Se aplica checks-effects-interactions: la deuda y la libreta se escriben **antes** de llamar
  al pool o al token.
- El test `host_rejects_reentry_from_a_hostile_dependency` monta un guardián hostil que intenta
  llamar de nuevo a `libreta.pay` desde `check_borrow`. El test exige que la llamada anidada nunca
  tenga éxito y que salga como máximo un pago. Si una versión futura del host lo permitiera,
  el test fallaría.

## 3. Dependencias hostiles o defectuosas

- **Oráculo:** un precio manipulado o viejo es el riesgo principal. Mitigaciones: rechazo de
  precio de más de 1 h para crear deuda, un solo relayer autorizado y precio > 0. Las
  liquidaciones aceptan cualquier precio, para que un oráculo caído no bloquee el cierre de riesgo.
  **Cortacircuitos (desde 2026-12-06):** una actualización del relayer no puede mover el precio más
  de un 30 % (`PriceJump`). Lo motivó el ataque USTRY/Reflector de feb-2026 (~$10,2 M prestados
  contra un precio inflado 100x en un pool de Blend). Solo el admin puede saltarlo con
  `override_price`, que emite un evento `override` visible on-chain.
- **Token de colateral:** en testnet es nuestro tBTC; en producción sería un BTC puenteado expuesto como SAC, y su emisor/puente sería un riesgo de confianza adicional.
- **El pool solo presta a la libreta cableada**, una sola vez. Un tercero no puede pedir prestado.

- **Blend (dependencia externa):** el `credit_pool_blend` deposita hasta el 80 % de sus dólares
  en el pool `TestnetV2` de Blend. Si Blend se congela o cambia (como el backstop de v2 tras el
  incidente Comet de 2026-08-25), `invested()` usa `try_get_reserve`/`try_get_positions` y cuenta
  la posición como 0: pagos, depósitos y retiros siguen funcionando con la liquidez local (test
  `a_broken_blend_does_not_brick_the_pool`). Lo que quede en Blend se recupera con `divest` cuando
  Blend responda.
- **Feed de Etherfuse:** confía en un relayer que copia la API pública de Etherfuse. Solo es una
  tasa de referencia: ningún flujo de dinero depende de ella, y `set_rate` rechaza valores > 100 %.

## 4. Autorización no-raíz

`repay` y `liquidate` piden que quien paga autorice también el `transfer` anidado del token.
Los tests construyen ese árbol explícitamente con `mock_auths` y comprueban que **falla** sin la
sub-invocación. La libreta nunca usa `authorize_as_current_contract`: no lo necesita, porque
siempre es el llamador directo de lo que mueve con su propio saldo. El `credit_pool` **sí** lo usa,
y solo para una cosa: al depositar en Blend, Blend mueve los tokens con `transfer(pool, blend, n)`,
una llamada un nivel por debajo del pool. El pool pre-autoriza exactamente esa transferencia
(contrato, función y argumentos fijos), nada más.

## 5. Riesgos económicos aceptados

- **Deuda incobrable:** si el bitcoin cae más rápido de lo que liquidan, el pool asume la pérdida.
  No hay fondo de seguro.
- **Sin interés en el tiempo:** solo hay una comisión fija por pago (0,5 %).
- **Libreta acotada:** guarda las últimas 50 líneas por usuario. El historial completo vive en
  los eventos `pay`.

## 6. Renta de storage (TTL)

Tras desplegar, el TTL está al mínimo y el primer usuario pagaría la renta (issue #359 de
Caatinga). `scripts/extend.sh` la prepaga antes de la demo.
