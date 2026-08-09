# Arquitectura funcional

## Arquitectura actual

La aplicación actual utiliza React y Vite. La persistencia es local mediante IndexedDB versión 6.

El dominio actual contiene las entidades `FinancialSpace`, `Account`, `Movement`, `MovementCorrection`, `InitialBalanceCorrection`, `Transfer` y `TransferCorrection`, además de metadatos internos de la aplicación. La persistencia está aislada por repositorios y servicios. Los saldos se derivan del saldo inicial vigente de cada cuenta, sus movimientos y los efectos de sus transferencias.

`Transfer` y `TransferCorrection` forman un agregado independiente. Una transferencia tiene dos efectos derivados inseparables sobre cuentas, pero no se representa mediante dos `Movement` ni se mezcla con ingresos o gastos. Los cálculos de saldo incluyen movimientos y transferencias; el historial económico de Movimientos conserva su contrato de ingreso/gasto y Transferencias tiene proyección, historial y trazabilidad propios.

Esta arquitectura actual no incluye backend, base de datos central, sincronización entre dispositivos ni soporte multiusuario. Incluye respaldo y restauración manual local verificables; su contrato se encuentra en `08-Respaldo-y-Restauracion-Local.md`.

## Deuda técnica conocida

- No existe infraestructura automatizada de pruebas UI.

Ambos puntos están registrados para una etapa posterior y no forman parte de la definición funcional de respaldo y restauración.

## Arquitectura objetivo

La dirección futura contempla:

- Backend.
- Base de datos central.
- Sincronización entre dispositivos.
- Multiusuario.
- Evolución a SaaS.

Estos puntos representan una dirección de arquitectura, no capacidades actualmente implementadas ni compromisos de alcance inmediato.

## Límites de evolución

No se anticipan planes, suscripciones, facturación, roles avanzados ni administración empresarial hasta que el uso real justifique su definición.
