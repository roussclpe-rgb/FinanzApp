# Cuentas

**Estado: CONGELADA.** Para el estado de autoridad, consultar `../00-Estado-y-Decisiones.md`.

## Objetivo

Cuentas responde: **¿dónde está mi dinero?**

## Alcance oficial implementado

- Mostrar la organización del dinero mediante espacios financieros y cuentas.
- Permitir la gestión mínima de espacios financieros desde Cuentas: crear y renombrar espacios.
- Permitir establecer el saldo inicial al crear una cuenta con valores positivos, cero o negativos.
- Permitir corregirlo posteriormente mediante registros append-only, motivo obligatorio y confirmación `Antes → Ahora`.
- Permitir consultar su trazabilidad contextual y recalcular automáticamente el saldo de cuenta, el subtotal del espacio y `Mi dinero`.
- Garantizar que crear o corregir un saldo inicial no genere movimientos ficticios.

La gestión del saldo inicial pertenece exclusivamente al contexto de la cuenta dentro de Cuentas. No aparece en Inicio, Movimientos, accesos globales ni acciones rápidas.

## Integración visual aprobada

Las acciones secundarias de una cuenta se agrupan en un menú contextual discreto de tres puntos con este contenido:

- `Renombrar cuenta`.
- `Corregir saldo inicial`.
- `Ver trazabilidad del saldo inicial`.

El activador aparece al hover o foco en escritorio y permanece disponible como activador táctil en móvil. No se añaden botones permanentes a las filas. El saldo actual continúa como dato principal de la cuenta, el subtotal continúa como respuesta principal del espacio y el saldo inicial no se muestra permanentemente en el listado.

## Estructura lógica del flujo de saldo inicial

### 1. Creación de cuenta

El flujo de creación solicita nombre, espacio financiero y saldo inicial. El campo de saldo inicial permanece visible y editable, aparece con `S/ 0.00` por defecto y admite valores positivos, cero o negativos. De este modo, cero no queda oculto y una cuenta que realmente empieza vacía no exige escritura adicional. Como ayuda secundaria y breve se utiliza exactamente: “Dinero que ya tenías en esta cuenta al empezar a registrarla en FinanzApp. No se registrará como ingreso.”

La cuenta y su `initialBalance` original se persisten en una única operación. El valor original queda asociado a la cuenta y no se sobrescribe posteriormente.

### 2. Corrección posterior

`Corregir saldo inicial` es una acción disponible únicamente desde el contexto de una cuenta. Muestra el saldo inicial vigente y permite proponer uno nuevo. No es una edición directa, una conciliación ni un registro de movimiento.

La operación requiere un cambio real y un motivo obligatorio. Al guardar, crea una nueva `InitialBalanceCorrection` enlazada con la corrección anterior cuando corresponda. Si la versión vigente cambió mientras el formulario estaba abierto, la operación se rechaza y solicita revisar nuevamente los valores.

### 3. Confirmación

La confirmación siempre muestra:

- Saldo inicial vigente `Antes → Ahora`.
- Saldo actual de la cuenta `Antes → Ahora`.
- Motivo obligatorio.
- Una explicación breve de que la corrección quedará preservada.

Cuando la cuenta ya tiene movimientos, muestra además una advertencia explícita:

- Se está modificando el punto de partida histórico de la cuenta.
- El cambio afectará el saldo actual y todos los saldos derivados.
- Si la diferencia corresponde a una operación posterior no registrada, debe registrarse o corregirse ese movimiento en lugar de cambiar el saldo inicial.

La existencia de movimientos no bloquea la corrección.

Cuando la cuenta todavía no tiene movimientos, la confirmación conserva saldo inicial `Antes → Ahora`, saldo actual `Antes → Ahora` y motivo obligatorio, pero no muestra la advertencia reforzada sobre el punto de partida histórico ni sobre operaciones posteriores faltantes.

### 4. Trazabilidad del saldo inicial

La trazabilidad se consulta desde la cuenta y presenta, en lenguaje comprensible:

1. Saldo inicial original.
2. Correcciones en orden cronológico.
3. Valor anterior y nuevo de cada corrección.
4. Motivo y fecha.
5. Saldo inicial vigente.

No se muestra como movimiento, no modifica la trazabilidad de un movimiento y no aparece en el historial económico de Movimientos.

### 5. Estados y validaciones

| Estado | Comportamiento lógico |
|---|---|
| Creación | Presentar `S/ 0.00` por defecto y exigir un importe válido con hasta dos decimales; cero y valores negativos son válidos. |
| Sin correcciones | Usar `Account.initialBalance` como saldo inicial vigente. |
| Con correcciones | Derivar el valor vigente desde la última corrección válida. |
| Sin cambio real | No permitir confirmar. |
| Motivo vacío | No permitir confirmar una corrección. |
| Conflicto concurrente | No guardar y solicitar que se revisen los valores vigentes. |
| Guardando | Evitar confirmaciones duplicadas. |
| Error de persistencia | Conservar el formulario y explicar que no se guardó ningún cambio. |
| Éxito | Cerrar el flujo, actualizar los saldos derivados y mostrar confirmación temporal. |

Los importes se validan y persisten en centavos enteros. Cerrar un formulario con datos escritos solicita confirmación antes de descartarlos.

### 6. Escritorio y móvil

En escritorio, el saldo inicial forma parte del drawer de creación de cuenta y la corrección utiliza un drawer contextual de la cuenta. En móvil, los mismos flujos pueden ocupar la mayor parte o totalidad de la pantalla y usan entrada numérica adecuada. La información, validaciones y confirmaciones son equivalentes en ambos formatos.

Esta integración está implementada y validada en escritorio y móvil. Su composición conserva la jerarquía de Cuentas y los patrones vigentes de drawers, menús contextuales y divulgación progresiva.

### 7. Impacto sobre saldos

El saldo de cuenta se deriva del saldo inicial vigente más el efecto de sus movimientos. Una corrección actualiza inmediatamente:

- El saldo de la cuenta.
- El subtotal del espacio financiero al que pertenece.
- `Mi dinero` como saldo consolidado.

No crea, modifica ni elimina movimientos y no cambia el contenido del historial de Movimientos.

### 8. Riesgos de experiencia de usuario

- Confundir saldo inicial con un ingreso: se mitiga explicando su significado al crear la cuenta.
- Usarlo para cuadrar una diferencia posterior: se mitiga con motivo obligatorio y advertencia reforzada cuando existen movimientos.
- No comprender el alcance de la corrección: se mitiga mostrando el saldo inicial y el saldo actual antes y después.
- Corregir sobre información desactualizada: se mitiga validando la versión vigente antes de persistir.
- Perder cambios escritos al cerrar: se mitiga confirmando el descarte.

Las entidades y la derivación de saldos se documentan en `../06-Modelo-de-Datos.md`. Las reglas visuales y de composición se consultan en los documentos globales correspondientes.

## Congelación

Con la incorporación oficial del saldo inicial, Cuentas queda nuevamente **CONGELADA**. No se realizarán cambios funcionales o visuales salvo instrucción explícita posterior.
