# Estado y decisiones

Este documento tiene la máxima autoridad dentro de la documentación vigente.

## Estado de pantallas del MVP

| Pantalla | Estado | Decisión vigente |
|---|---|---|
| Inicio | CONGELADA | Pantalla para responder cuánto dinero tiene el usuario y registrar ingresos o gastos en contexto. |
| Cuentas | CONGELADA | Pantalla para responder dónde está el dinero, gestionar cuentas y espacios financieros, y establecer, corregir y consultar con trazabilidad el saldo inicial de cada cuenta. |
| Movimientos | CONGELADA | Pantalla de consulta destinada a responder qué pasó con el dinero. Incluye historial económico, correcciones auditadas y trazabilidad contextual aprobados. |
| Transferencias | CONGELADA | Contexto propio para crear y consultar traslados internos entre cuentas, con corrección, anulación y trazabilidad append-only. |
| Datos y respaldo | CONGELADA | Exportación manual verificable y restauración total, validada, atómica y con respaldo preventivo obligatorio. |

El MVP tiene cuatro áreas principales: Inicio, Cuentas, Movimientos y Transferencias. Datos y respaldo permanece como utilidad global separada en la zona inferior de navegación.

## Decisiones vigentes

- Configuración no es una pantalla del MVP.
- La preferencia de comportamiento de la barra lateral pertenece a la propia barra lateral.
- Desde Cuentas se permite la gestión mínima de espacios financieros: crear y renombrar espacios.
- El layout es responsive y aprovecha el ancho disponible en escritorio cuando ello preserve la jerarquía y simplicidad.
- Los movimientos y transferencias constituyen las fuentes históricas de los cambios de saldo; consultar `07-Trazabilidad-Financiera.md`.
- La corrección de movimientos es append-only: correcciones descriptivas auditadas y correcciones financieras mediante reversión y reemplazo. El historial económico principal deriva una única representación vigente por hecho; la trazabilidad técnica conserva la cadena completa. Diseño e implementación están aprobados y Movimientos queda congelado.
- El saldo inicial forma parte oficial e implementada de Cuentas. `Account.initialBalance` representa el valor original con el que una cuenta comenzó a ser controlada, admite valores positivos, cero y negativos, y no se sobrescribe. Las correcciones posteriores son append-only mediante `InitialBalanceCorrection`, exigen motivo y confirmación `Antes → Ahora`, preservan su propia trazabilidad y recalculan automáticamente cuenta, espacio y `Mi dinero`. Nunca crean movimientos ficticios.
- Cuando una cuenta ya tiene movimientos, la corrección del saldo inicial muestra la advertencia reforzada aprobada. La gestión y trazabilidad del saldo inicial pertenecen exclusivamente al contexto de la cuenta dentro de Cuentas.
- Los campos de registro disponibles desde Inicio están aprobados y se documentan en `Pantallas/Inicio.md`.
- Datos y respaldo está implementada y validada en escritorio y móvil. Exporta archivos `.finanzapp.json` verificables, restaura por reemplazo total atómico, genera respaldo preventivo cuando existen datos y evita una restauración obsoleta si otra pestaña cambió la base antes de confirmar.
- La gestión de respaldo pendiente queda aprobada como extensión mínima de Datos y respaldo. No crea una pantalla nueva ni modifica las áreas financieras congeladas. Usa una revisión entera monotónica de los datos respaldables y considera pendiente cuando la revisión actual no está cubierta por un respaldo confirmado. La interfaz global mostrará estados discretos; no mostrará por defecto una cantidad de «cambios pendientes» porque esa cifra representa operaciones lógicas, no hechos financieros distinguibles para la persona.

## Deuda técnica registrada

- No existe todavía infraestructura automatizada de pruebas UI. La validación de interfaz continúa siendo manual hasta que se apruebe esa infraestructura.

Estas deudas son independientes y no autorizan cambios funcionales ni su corrección inmediata.

## Restricción de alcance vigente

Inicio, Cuentas, Movimientos, Transferencias y Datos y respaldo están oficialmente congeladas. No se realizarán cambios funcionales o visuales en ellas salvo instrucción explícita posterior.

## Transferencias entre cuentas propias

`Transferencias` está implementada, validada y oficialmente congelada. Es la cuarta área principal, independiente de `Movimientos`; Datos y respaldo continúa como utilidad global separada en la zona inferior de navegación. Su contrato funcional y visual se documenta en `Pantallas/Transferencias.md`.

Una transferencia traslada dinero entre dos cuentas propias: reduce exactamente el saldo de origen y aumenta exactamente el saldo de destino, no es ingreso ni gasto, no tiene categoría y no cambia `Mi dinero`. Si las cuentas pertenecen a espacios distintos, cambia la distribución entre ellos sin alterar el consolidado. `Transfer` y `TransferCorrection` son entidades append-only independientes de `Movement` y `MovementCorrection`; creación, correcciones y anulaciones son atómicas y rechazan operaciones obsoletas entre pestañas.

El módulo tiene creación, historial y trazabilidad propios. El formulario usa `Desde`, `Hacia`, importe, fecha/hora económica y concepto opcional. En móvil, origen y destino se presentan siempre en secuencia vertical y ninguna cuenta se preselecciona. El historial usa como lectura principal origen → destino, importe, fecha/hora, concepto cuando exista y estados discretos; solo muestra espacio cuando desambigua o cruza espacios. Las reversiones técnicas afectan saldos y trazabilidad, pero no aparecen como filas normales ni representan nueva actividad económica. No se almacenan snapshots de nombres históricos en esta etapa: las relaciones se basan en IDs y la preservación histórica permanece como decisión futura.

La implementación quedó validada con suite completa 53/53, lint y build aprobados, comprobación responsive en escritorio y móvil 390×844, round-trip real de respaldo/restauración y concurrencia entre pestañas. La limitación del controlador automático sobre `datetime-local` no es bloqueante: persistencia, reordenamiento por `occurredAt` y conservación tras anulación están cubiertos por pruebas automatizadas.

El respaldo y restauración local están implementados, validados y congelados según `08-Respaldo-y-Restauracion-Local.md`.

## Regla de sustitución

Una decisión posterior incorporada en este documento reemplaza cualquier versión incompatible en documentos canónicos, futuros o históricos.
