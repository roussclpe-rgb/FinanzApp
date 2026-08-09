# Inicio

**Estado: CONGELADA.** Para el estado de autoridad, consultar `../00-Estado-y-Decisiones.md`.

## Objetivo

Inicio debe poder entenderse en menos de cinco segundos y responder: **¿cuánto dinero tengo?**

Al abrirla, el usuario debe identificar inmediatamente:

- Cuánto dinero tiene.
- Cómo registrar un ingreso.
- Cómo registrar un gasto.
- Cómo ir a Cuentas.
- Cómo ir a Movimientos.

Si un elemento no apoya una de estas acciones, no pertenece a Inicio.

## Contenido y acciones aprobados

- `Mi dinero` es el elemento principal.
- El desglose por espacio financiero se muestra de forma contextual mediante popover; no abre otra pantalla ni un modal.
- No se muestran movimientos recientes en Inicio.
- Los accesos a Cuentas y Movimientos son navegación a módulos, no acciones financieras.
- Las acciones visibles son `Registrar ingreso` y `Registrar gasto`; no se utiliza `Nuevo movimiento`.
- El registro se abre en un drawer y, al guardar, actualiza el saldo, cierra el drawer y muestra una notificación temporal.

## Campos vigentes de registro

| Operación | Campos |
|---|---|
| Ingreso | Monto, Cuenta, Concepto. |
| Gasto | Monto, Cuenta, Categoría, Concepto. |

No agregar campos mientras no sean necesarios.

## Cancelación

Si el formulario está vacío, se cierra inmediatamente. Si contiene información escrita, se solicita confirmación antes de descartarla.

Las reglas globales de composición y componentes se referencian en `../05-Manual-de-Composición.md` y `../04-Design-System.md`.
