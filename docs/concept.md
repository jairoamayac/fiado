# Fiado: la libreta de la tienda, en Soroban

## La idea

En cualquier tienda de barrio de Latinoamérica existe la **libreta del fiado**. El tendero te
conoce, sabe que tienes con qué responder, y anota: "Doña Marta, $12.000, leche y pan". Pagas
después. No vendes nada para comprar hoy.

**Fiado** lleva esa libreta a Stellar. Tienes bitcoin y no lo quieres vender (pierdes exposición y,
en muchos países, realizas una ganancia gravable). Hoy no hay un BTC canónico en Stellar
testnet, así que la demo usa **tBTC**; en producción sería un BTC puenteado (SAC). Con Fiado:

1. **Depositas tu bitcoin** como respaldo en tu libreta.
2. **Pagas a quien sea en dólares** (fUSD): cada pago pide prestado *exactamente* ese monto
   al fondo de crédito y queda como una línea en tu libreta: a quién, cuánto, comisión y memo.
3. **Tu mandato lo hacen cumplir los contratos**: tope por pago, tope diario y un margen mínimo
   (150 %). Si el bitcoin cae, el guardián rechaza los pagos riesgosos.
4. **Cualquiera puede "cobrar" una libreta en mora**: si el margen baja de 120 %, un liquidador
   paga parte de la deuda y recibe BTC con un 5 % de bono. Es permisionless, no hay un keeper
   privilegiado.
5. **Los ahorradores ponen la plata del fondo** y ganan la comisión de cada pago (0,5 %).

Inspirado en Ardoise (pagar desde tu bitcoin sin venderlo, con un mandato que los contratos
hacen cumplir), simplificado para Stellar y para que quepa en un hackathon.

## Por qué es componible

Cada responsabilidad vive en su propio contrato y se llaman entre sí:

| Contrato | Rol | Llama a |
|---|---|---|
| `test_token` ×2 | Tokens SEP-41 de prueba: tBTC (colateral) y fUSD (préstamo), con faucet | — |
| `price_oracle` | Precio BTC/USD con marca de tiempo | — |
| `margin_guard` | Calcula el margen y dice sí/no a nueva deuda | `price_oracle` |
| `credit_pool` | Fondo de ahorradores; solo presta a la libreta cableada | fUSD |
| `libreta` | Cuenta del usuario: colateral, mandato, pagos, estado de cuenta, liquidación | `margin_guard`, `credit_pool`, tBTC, fUSD |

El guardián y el oráculo son intercambiables: la libreta solo conoce sus direcciones, que
Caatinga resuelve y cablea. Ver [architecture.md](architecture.md).
