# Principio de Trazabilidad Financiera

Este es el documento canónico para toda decisión que afecte información financiera.

## Decisiones aprobadas

- Un movimiento representa un hecho financiero histórico.
- Los movimientos deben considerarse inmutables por defecto.
- Los saldos son valores derivados del historial de movimientos, junto con el saldo inicial aplicable de la cuenta.
- Las correcciones preservan el registro original mediante relaciones append-only; no lo sobrescriben ni eliminan.
- Toda funcionalidad financiera futura debe respetar la trazabilidad.

## Saldo inicial y sus correcciones

El saldo inicial representa el punto de partida histórico de una cuenta antes de sus movimientos registrados. No constituye un hecho económico normal y no se modela como ingreso, gasto, transferencia, reversión ni reemplazo de movimiento.

- `Account.initialBalance` conserva el valor original y no se sobrescribe.
- Las correcciones posteriores se registran mediante `InitialBalanceCorrection` en una cadena append-only propia de la cuenta.
- Cada corrección conserva valor anterior, valor nuevo, motivo obligatorio y fecha de registro.
- El saldo inicial vigente se deriva de la última corrección válida o del valor original cuando no existen correcciones.
- La corrección no crea movimientos y no aparece en el historial económico de Movimientos.
- Su trazabilidad se consulta exclusivamente desde el contexto de la cuenta dentro de Cuentas.

Cuando la cuenta ya tiene movimientos, la corrección continúa permitida porque puede reparar un punto de partida incorrecto. Antes de confirmar, la interfaz debe advertir explícitamente que:

- Se está modificando el punto de partida histórico de la cuenta.
- El cambio afectará el saldo actual de la cuenta y todos los saldos derivados.
- Si la diferencia corresponde a una operación posterior no registrada, debe registrarse o corregirse ese movimiento en lugar de cambiar el saldo inicial.

Si la cuenta todavía no tiene movimientos, se mantienen la comparación del saldo inicial, el efecto sobre el saldo actual y el motivo obligatorio, pero no se muestra esta advertencia reforzada.

El saldo inicial no se utiliza como mecanismo de conciliación o “cuadre”. La confirmación muestra el valor anterior, el valor nuevo y el efecto sobre el saldo actual. La corrección y su relación con la versión vigente deben persistirse de forma atómica y rechazar propuestas construidas sobre una versión que haya cambiado concurrentemente.

## Corrección de movimientos aprobada

### Corrección descriptiva

- Solo puede cambiar `concept` o `category` de un gasto.
- No crea movimientos financieros ni altera saldos.
- La corrección conserva explícitamente, por cada campo modificado, su valor anterior y su valor nuevo: `{ from, to }`.
- El motivo es opcional.

### Corrección financiera y anulación

- Monto, tipo o cuenta no se editan directamente.
- Una corrección financiera crea, en una única transacción atómica, una reversión que neutraliza exactamente el efecto financiero del movimiento objetivo y un movimiento de reemplazo con los datos correctos.
- Cuando una corrección financiera sigue a correcciones descriptivas, el movimiento de reemplazo se construye con los valores vigentes completos del hecho al confirmar: conserva, por ejemplo, concepto o categoría ya corregidos salvo que la nueva propuesta los cambie. Las correcciones descriptivas de una versión financiera anterior no se reaplican sobre una versión posterior.
- Si la nueva propuesta cambia gasto a ingreso, el reemplazo normaliza la categoría a `null`. Si cambia ingreso a gasto, solo conserva categoría cuando la propuesta aporta una categoría válida.
- Si el movimiento no debió existir, se crea solo la reversión y se considera una anulación.
- El motivo es obligatorio tanto en corrección financiera como en anulación.
- Una reversión es un movimiento técnico: no representa un ingreso o gasto económico normal para futuras métricas, reportes o análisis. Su naturaleza se deriva inequívocamente de su relación con la corrección.

### Relación, estados y saldos

- Una corrección relaciona el movimiento objetivo, el hecho económico raíz mediante `rootMovementId`, su reversión y, cuando corresponda, su reemplazo.
- No se agregan estados persistidos a `Movement` en esta etapa. Los estados se derivan de las relaciones: vigente, corregido descriptivamente, revertido/anulado o reemplazado.
- Los saldos incluyen el original, su reversión y su reemplazo; la reversión neutraliza el original y el reemplazo aplica el efecto correcto.
- La operación no puede persistir a medias: no puede existir una corrección financiera sin sus movimientos relacionados ni una reversión sin una corrección asociada.

### Proyección económica principal

El historial económico principal no es el ledger técnico. Muestra una única representación comprensible por cada `rootMovementId`; las reversiones técnicas quedan disponibles únicamente en la trazabilidad.

La proyección se calcula de forma determinista:

1. Identificar `rootMovementId`.
2. Recorrer la cadena financiera y determinar el último movimiento económico vigente.
3. Tomar de ese movimiento tipo, monto, cuenta, concepto y categoría.
4. Aplicar después, en orden cronológico, las correcciones descriptivas que correspondan a la versión vigente.
5. Si la cadena termina en anulación, conservar como valores visibles los últimos valores económicos previos a la anulación y marcar la fila como `Anulado`.

La posición cronológica usa `economicOccurredAt`, derivado del `createdAt` del movimiento raíz. `lastCorrectedAt` se deriva del `createdAt` de la corrección más reciente. Ninguno de los dos es un campo persistido nuevo.

Por ejemplo, si un gasto raíz de S/ 500 se reemplaza por un gasto de S/ 50 y luego se anula, el historial económico muestra `Gasto S/ 50 · Anulado` en la fecha del movimiento raíz. La trazabilidad conserva la raíz, ambas reversiones, el reemplazo y la anulación.

## Experiencia aprobada de corrección y trazabilidad

La interfaz no exige que la persona usuaria comprenda el mecanismo append-only. La experiencia cotidiana es: identificar el movimiento, elegir corregir, modificar el dato y confirmar.

- El acceso es contextual y secundario al historial: el menú mínimo de un movimiento contiene únicamente `Corregir movimiento` y `Ver trazabilidad`.
- En escritorio, el activador contextual aparece al hover o foco; en móvil existe un activador táctil discreto. No hay botones permanentes de corrección en reposo.
- `Corregir movimiento` abre un drawer u hoja separado. Muestra los valores vigentes y permite modificar tipo, monto, cuenta, concepto y, solo en gastos, categoría.
- El sistema clasifica la operación sin que la persona elija una clase: modificar únicamente concepto o categoría implica corrección descriptiva; modificar monto, tipo o cuenta implica corrección financiera.
- La confirmación descriptiva es ligera, muestra los cambios reales y permite motivo opcional.
- La confirmación financiera muestra únicamente los campos que realmente cambian en formato `Antes → Ahora`; el motivo es obligatorio y se explica que el historial conservará la corrección. No usa términos técnicos de implementación.
- Anular es una acción separada dentro del flujo de corrección. Solicita motivo obligatorio, explica que el movimiento seguirá registrado como `Anulado` y nunca usa lenguaje de eliminación.
- En el historial, `Corregido` es un indicador discreto y secundario. `Anulado` tiene mayor claridad visual; su importe no debe parecer un gasto o ingreso vigente.
- `Ver trazabilidad` es una consulta del movimiento seleccionado, no una pantalla principal de navegación. En escritorio se presenta como panel o drawer amplio; en móvil puede ocupar casi toda la pantalla.
- La trazabilidad se expresa en lenguaje comprensible y ordena: registro original, corrección financiera si existe, correcciones descriptivas si existen, anulación si existe y valores vigentes. No muestra por defecto reversiones técnicas, IDs ni detalles internos.

## Transferencias entre cuentas propias implementadas y congeladas

Una transferencia es un hecho histórico interno, distinto de un ingreso o gasto. Su registro raíz conserva origen, destino, importe, `occurredAt`, `createdAt` y concepto opcional; no tiene categoría. Los saldos se derivan aplicando simultáneamente −importe al origen y +importe al destino. Su efecto consolidado es siempre cero.

Las correcciones y anulaciones son append-only en una cadena propia de `TransferCorrection`: una corrección descriptiva modifica solo el concepto; una financiera agrega una reversión técnica que invierte los extremos e importe vigente y una transferencia de reemplazo; una anulación agrega solo la reversión. Corrección financiera y anulación exigen motivo. La operación se escribe como unidad atómica y una proyección muestra una única fila por transferencia raíz, con estados `Corregida` discreto y `Anulada` claramente sin efecto vigente. Las reversiones técnicas e IDs solo se exponen en trazabilidad técnica derivada, no en la lectura cotidiana.

Cada reemplazo financiero contiene los valores vigentes completos al momento de corregir. Las correcciones descriptivas de una versión financiera anterior no se reaplican ambiguamente sobre versiones posteriores. Las reversiones técnicas neutralizan exactamente su objetivo, participan en los saldos y permanecen relacionadas mediante `reversalTransferId`, pero no cuentan como traslados deliberados ni aparecen como actividad normal.

`occurredAt` determina el orden económico del historial y puede cambiar mediante corrección financiera; `createdAt` y `TransferCorrection.createdAt` preservan por separado la cronología técnica. Una anulación conserva el último `occurredAt` vigente anterior, permanece en esa posición y aparece como `Anulada`. La trazabilidad distingue explícitamente cuándo ocurrió el traslado y cuándo se registró cada corrección.

El historial de Transferencias se mantiene separado de Movimientos. Su lectura principal es origen → destino, importe, fecha/hora económica, concepto cuando exista y estado. El espacio se muestra solo para desambiguar las cuentas o cuando los extremos pertenecen a espacios distintos. No se guardan nombres históricos: el nombre visible se resuelve por ID y la preservación de nombres queda pendiente.

Las correcciones y anulaciones verifican dentro de la misma transacción la última corrección esperada. Si otra pestaña modificó la cadena, la propuesta obsoleta se rechaza sin escrituras parciales.

## Alcance pendiente

- Preservación futura de nombres históricos de cuentas o espacios.
- Métricas, reportes y análisis que distingan movimientos económicos normales de reversión técnica.
