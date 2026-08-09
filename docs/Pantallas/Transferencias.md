# Transferencias

**Estado: CONGELADA.** Para el estado de autoridad, consultar `../00-Estado-y-Decisiones.md`.

## Objetivo

Transferencias representa y permite consultar traslados internos entre dos cuentas propias. No registra ingresos ni gastos, no usa categoría y no altera `Mi dinero`.

## Navegación y creación

Transferencias es la cuarta área principal, junto con Inicio, Cuentas y Movimientos. Datos y respaldo permanece como utilidad global separada. `Nueva transferencia` pertenece al propio módulo y abre un drawer u hoja con:

- `Desde`, sin preselección.
- `Hacia`, sin preselección y distinta del origen.
- Importe positivo.
- Fecha y hora económica.
- Concepto opcional.

En móvil, `Desde` y `Hacia` se presentan verticalmente para conservar legibilidad y reducir errores. El flujo no introduce scroll horizontal.

Antes de confirmar se explica: “Se descontarán S/ X de A y se añadirán a B. Mi dinero no cambia.” Si las cuentas pertenecen a espacios distintos, se añade de forma secundaria `Espacio origen: − S/ X` y `Espacio destino: + S/ X`. Dentro del mismo espacio no se muestra ese desglose.

## Historial

El historial es independiente de Movimientos y se ordena por el `occurredAt` vigente, desde el más reciente. Cada hecho raíz aparece una sola vez y muestra como lectura principal:

- Cuenta origen → cuenta destino.
- Importe neutral, sin semántica de ingreso o gasto.
- Fecha y hora económica.
- Concepto cuando exista.
- Estado cuando corresponda.

El espacio solo se muestra para desambiguar cuentas o cuando origen y destino pertenecen a espacios distintos. `Corregida` es discreto. `Anulada` comunica que el traslado ya no tiene efecto vigente. Las reversiones y reemplazos técnicos no aparecen como filas normales.

## Corrección, anulación y trazabilidad

Las acciones son contextuales: corregir, anular y consultar trazabilidad. La corrección descriptiva modifica únicamente el concepto. Cambiar importe, origen, destino o `occurredAt` es una corrección financiera y exige motivo. El reemplazo parte de todos los valores vigentes; la anulación conserva la fila y el último `occurredAt`, pero neutraliza su efecto.

La trazabilidad distingue el momento económico del traslado de los momentos técnicos de creación, corrección y anulación. La implementación es append-only, atómica y rechaza propuestas obsoletas cuando otra pestaña modificó antes la misma transferencia.

## Saldos

Cada transferencia resta exactamente el importe a la cuenta origen y lo suma a la cuenta destino. Si cruza espacios, sus subtotales cambian en sentidos opuestos. El consolidado `Mi dinero` permanece invariable.

## Responsive aprobado

La composición está aprobada en escritorio y en móvil 390×844. Los drawers, hojas, controles táctiles, menú contextual y trazabilidad conservan el mismo contrato funcional en ambos tamaños, sin scroll horizontal.

## Referencias canónicas

- Estado y alcance: `../00-Estado-y-Decisiones.md`.
- Arquitectura: `../03-Arquitectura-Funcional.md`.
- Modelo: `../06-Modelo-de-Datos.md`.
- Trazabilidad: `../07-Trazabilidad-Financiera.md`.
- Respaldo y restauración: `../08-Respaldo-y-Restauracion-Local.md`.

## Fuera de alcance congelado

- Fecha/hora económica para ingresos y gastos normales.
- Snapshots históricos de nombres de cuentas o espacios.
- Filtros, búsqueda, métricas, reportes y sincronización.

Cualquier cambio funcional o visual futuro requiere una decisión explícita y aprobada.
