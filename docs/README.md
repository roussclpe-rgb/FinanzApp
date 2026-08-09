# Documentación de FinanzApp

Este directorio es la fuente de verdad documental del proyecto. Su objetivo es separar las decisiones vigentes de los antecedentes y evitar que una decisión sustituida se interprete como actual.

## Jerarquía de autoridad

Ante un conflicto, consultar en este orden:

1. `00-Estado-y-Decisiones.md`.
2. El documento canónico específico del tema.
3. La documentación de pantallas congeladas.
4. Los documentos en definición.
5. `Futuro/`.
6. `Histórico/`.

Los documentos históricos nunca prevalecen sobre documentación vigente, aunque describan una alternativa con mayor detalle.

## Índice

- `00-Estado-y-Decisiones.md`: estado de las pantallas y decisiones vigentes.
- `01-Visión-del-Proyecto.md`: propósito y dirección de producto.
- `02-Principios-y-Reglas.md`: principios de producto, UX y desarrollo.
- `03-Arquitectura-Funcional.md`: arquitectura actual y arquitectura objetivo.
- `04-Design-System.md`: Design System oficial, cerrado.
- `05-Manual-de-Composición.md`: reglas transversales de layout y composición.
- `06-Modelo-de-Datos.md`: entidades, relaciones y derivación de saldos actuales.
- `07-Trazabilidad-Financiera.md`: principio financiero canónico.
- `08-Respaldo-y-Restauracion-Local.md`: contrato implementado, validado y congelado del respaldo y restauración local, incluido el esquema 5 con transferencias.
- `Pantallas/`: contratos funcionales por pantalla.
- `Futuro/`: elementos sin decisión vigente o pendientes.
- `Histórico/`: documentos originales y versiones sustituidas.
- `99-Instrucciones-para-Codex.md`: instrucciones operativas, no decisiones de producto.
