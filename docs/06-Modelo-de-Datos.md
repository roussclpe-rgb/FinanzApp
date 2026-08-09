# Modelo de datos

Este documento describe el modelo actualmente persistido. No define por sí mismo flujos futuros de Movimientos.

## Entidades

| Entidad | Propósito | Relación |
|---|---|---|
| `FinancialSpace` | Agrupa la organización financiera del usuario. | Contiene cuentas. |
| `Account` | Representa una cuenta dentro de un espacio financiero. | Pertenece a un espacio y tiene saldo inicial. |
| `Movement` | Representa un registro financiero asociado a una cuenta. | Pertenece a una cuenta. |
| `MovementCorrection` | Registra una corrección append-only sobre un movimiento. | Relaciona objetivo, reversión y reemplazo cuando corresponda. |
| `InitialBalanceCorrection` | Registra una corrección append-only del saldo inicial de una cuenta. | Pertenece a una cuenta y enlaza, cuando corresponde, la corrección anterior. |
| `Transfer` | Representa un traslado interno entre dos cuentas propias. | Tiene cuenta origen y cuenta destino; no es ingreso ni gasto. |
| `TransferCorrection` | Registra una corrección append-only sobre una transferencia. | Relaciona objetivo, reversión y reemplazo cuando corresponda. |

## Transferencias entre cuentas propias implementadas

`Transfer` se persiste con `sourceAccountId`, `destinationAccountId`, `amount`, `occurredAt`, `concept` opcional y `createdAt`. `occurredAt` expresa el momento económico vigente y determina la posición de la fila en el historial; `createdAt` expresa el momento técnico de registro. Los vínculos se basan exclusivamente en IDs; no se persisten snapshots de nombres históricos en esta etapa.

Una transferencia reduce origen y aumenta destino por el mismo importe. Por eso el consolidado no cambia; si ambos extremos pertenecen al mismo espacio, tampoco cambia su subtotal, y si pertenecen a espacios distintos sus subtotales varían en sentidos opuestos. No posee categoría y no es un subtipo de `Movement`.

`TransferCorrection` aplica una regla append-only propia: corrección descriptiva solo para concepto; corrección financiera mediante transferencia técnica inversa y reemplazo; anulación mediante transferencia técnica inversa sin reemplazo. Un reemplazo financiero se construye desde los valores vigentes completos, incluidas correcciones descriptivas anteriores. Las relaciones, motivos obligatorios de corrección financiera/anulación y el conjunto relacionado se persisten atómicamente. La proyección principal muestra una sola transferencia por hecho raíz y reserva los registros técnicos para saldos y trazabilidad.

## Saldo inicial de una cuenta

`Account.initialBalance` representa el valor original con el que la cuenta comenzó a ser controlada por FinanzApp. Es el punto de partida anterior a sus movimientos registrados y puede ser positivo, cero o negativo. No representa un ingreso, gasto, transferencia ni ajuste genérico de conciliación.

El valor original de `Account.initialBalance` no se sobrescribe. Una corrección posterior se conserva mediante `InitialBalanceCorrection` con la estructura conceptual mínima:

```text
id
accountId
previousCorrectionId?
fromAmount
toAmount
reason
createdAt
```

`reason` es obligatorio. `fromAmount` debe coincidir con el saldo inicial vigente al comenzar la operación y `previousCorrectionId` enlaza la cadena append-only cuando existe una corrección previa. El saldo inicial vigente se deriva del `toAmount` de la última corrección válida o, si no existen correcciones, de `Account.initialBalance`.

Las cuentas existentes con `initialBalance = 0` permanecen intactas. Cero es un valor válido y no implica por sí mismo un estado incompleto; la persona puede corregirlo explícitamente desde el contexto de la cuenta cuando no represente su punto de partida real.

## Correcciones aprobadas e implementadas

`Movement` permanece inmutable y no recibe estados persistidos. La corrección se representará mediante `MovementCorrection` con una estructura conceptual mínima:

```text
id
kind: descriptive | financial | void
targetMovementId
rootMovementId
reversalMovementId?
replacementMovementId?
descriptiveChanges?: {
  concept?: { from, to }
  category?: { from, to }
}
reason?
createdAt
```

`reason` será obligatorio para `financial` y `void`, y opcional para `descriptive`. `rootMovementId` identifica el hecho económico único representado por la cadena. Las relaciones derivan el estado del movimiento y permiten identificar una reversión como movimiento técnico, sin añadir campos de estado a `Movement`.

La lectura económica principal deriva, sin persistir nuevos campos, `economicOccurredAt` desde el movimiento raíz y `lastCorrectedAt` desde la corrección más reciente. Sus valores visibles se resuelven desde el último movimiento económico vigente, más las correcciones descriptivas posteriores que correspondan a esa versión vigente; una anulación conserva los últimos valores previos y los marca como anulados. Un reemplazo financiero persiste los valores vigentes completos al momento de crearlo, por lo que no reaplica correcciones descriptivas de la versión anterior. Los movimientos técnicos de reversión no forman parte de esta proyección.

## Saldos

El saldo de una cuenta se deriva de su saldo inicial vigente, sus movimientos y sus transferencias: los ingresos suman, los gastos restan, una transferencia resta en origen y suma exactamente el mismo importe en destino. El saldo de un espacio financiero agrega los saldos de sus cuentas; el saldo consolidado agrega los espacios financieros y no cambia por una transferencia interna.

El historial de movimientos es la fuente histórica de los cambios de saldo. Una corrección financiera conserva el original, agrega una reversión exacta y, cuando corresponde, un reemplazo; la reversión no representa actividad económica normal para análisis futuros. Consultar `07-Trazabilidad-Financiera.md` para las reglas canónicas.

Una corrección del saldo inicial no genera movimientos. Modifica el punto de partida derivado de la cuenta y, por ello, afecta su saldo actual, el subtotal de su espacio y el saldo consolidado, sin incorporarse al historial económico de Movimientos.

## Persistencia

Las entidades se persisten localmente en IndexedDB versión 6. Los almacenes `transfers` y `transferCorrections` se incorporaron mediante la migración física v5 → v6 sin transformar ni eliminar datos existentes. Los repositorios y servicios de finanzas aíslan la persistencia del resto de la aplicación.

`InitialBalanceCorrection` está implementada como una colección append-only. La creación de una cuenta persiste explícitamente su `initialBalance`, incluso cuando es cero. La corrección del saldo inicial añade un nuevo registro de trazabilidad sin sobrescribir `Account.initialBalance` y sin crear, modificar ni eliminar movimientos.
