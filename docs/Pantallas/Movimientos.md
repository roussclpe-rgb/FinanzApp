# Movimientos

**Estado: CONGELADA.**

## Objetivo

Movimientos responderá: **¿qué pasó con mi dinero?**

Es un contexto de consulta del historial financiero. No sustituye Inicio como punto de registro ni Cuentas como contexto de organización del dinero.

## Estructura lógica

### 1. Contexto de pantalla

La pantalla presenta un único historial de hechos financieros. Su contenido permite reconocer qué movimientos ocurrieron y en qué contexto financiero, sin añadir métricas, análisis o funciones de gestión no aprobadas.

### 2. Encabezado

El encabezado identifica el contexto como `Movimientos`. No incorpora saldo, métricas, gráficos, filtros, búsqueda ni resúmenes adicionales: esos elementos no responden directamente a la pregunta de la pantalla.

### 3. Historial cronológico

El contenido principal es el historial de movimientos disponibles. Cada movimiento aparece una sola vez dentro de una secuencia temporal coherente y se consulta sin modificar el registro histórico.

El orden predeterminado es del movimiento más reciente al más antiguo, según `createdAt` descendente. El historial no cambia de orden por importe, cuenta, categoría ni otro criterio. No incluye filtros ni búsqueda en el MVP actual. Cualquier capacidad futura deberá conservar este orden salvo una decisión explícita y aprobada.

El scroll vertical es el comportamiento natural cuando el historial crece; no se comprime artificialmente el contenido para reducirlo a una sola pantalla.

### 4. Agrupación por fecha

El historial se organiza en grupos de fecha, primero la fecha más reciente. Dentro de cada grupo, los movimientos se ordenan también desde el más reciente al más antiguo según `createdAt`.

Los agrupadores son separadores ligeros con lectura natural: `Hoy`, `Ayer` o la fecha completa cuando corresponda, por ejemplo `30 de julio de 2026`. No son tarjetas, bloques pesados ni resúmenes financieros.

### 5. Unidad de movimiento

Cada unidad representa un único hecho financiero histórico y contiene directamente toda la información disponible y necesaria para comprenderlo:

- Tipo: `Ingreso` o `Gasto`, acompañado por un icono discreto.
- Importe con signo `+` o `−`.
- Cuenta asociada como contexto principal.
- Hora como contexto temporal secundario.
- Categoría solo cuando sea un gasto y exista.
- Concepto solo cuando exista.

Tipo, texto y signo comunican el significado incluso sin color; el color semántico es solo un apoyo. No se muestran etiquetas, espacios ni marcadores vacíos cuando categoría o concepto no existen.

En escritorio, cada movimiento se compone como una sola unidad: tipo, cuenta, hora y datos opcionales permanecen agrupados a la izquierda, mientras el importe se alinea a la derecha como respuesta cuantitativa inmediata. No se modela como tabla administrativa ni como columnas independientes. Debe existir una separación visual suficiente entre tipo y cuenta sin romper su relación contextual.

En móvil, tipo e importe se leen inmediatamente en la primera línea; cuenta y hora se organizan en una segunda línea; categoría y concepto, si existen, se muestran debajo. No hay scroll horizontal.

### 6. Consulta directa y acciones contextuales aprobadas

Las unidades no contienen detalle desplegable ni acciones permanentes. Para preservar Movimientos como pantalla principalmente de consulta, cada unidad ofrece un activador contextual discreto: en escritorio aparece al hover o foco, y en móvil mediante un activador táctil. Su menú contiene exclusivamente `Corregir movimiento` y `Ver trazabilidad`.

`Corregir movimiento` abre un drawer u hoja separado. Permite proponer cambios de tipo, monto, cuenta, concepto y, solo cuando corresponda a un gasto, categoría. El sistema determina automáticamente si se trata de una corrección descriptiva o financiera; la persona no elige esa clasificación ni ve la arquitectura append-only.

Anular es una acción independiente dentro del flujo de corrección, no una edición ni una eliminación. `Ver trazabilidad` abre una consulta contextual del movimiento, no un módulo adicional de navegación. La definición completa de estos comportamientos, confirmaciones y lenguaje se mantiene en `../07-Trazabilidad-Financiera.md`.

### 7. Accesos de registro existentes

`Registrar ingreso` y `Registrar gasto` ya existen en Inicio, mediante drawers, y permanecen allí. Movimientos no duplica estos accesos en esta definición porque registrar no es parte de su única pregunta de consulta: “¿Qué pasó con mi dinero?”.

### 8. Estados

| Estado | Comportamiento lógico |
|---|---|
| Carga | Indicar que el historial se está obteniendo, sin presentar datos incompletos como definitivos. |
| Vacío | Explicar contextual y claramente que aún no hay movimientos registrados; no mostrar datos simulados ni métricas vacías. |
| Error | Informar que el historial no pudo obtenerse y ofrecer reintentar la carga, sin alterar movimientos existentes. |
| Con datos | Mostrar el historial agrupado por fecha como unidades de consulta directa. |

Los movimientos corregidos muestran `Corregido` como información secundaria. Los anulados muestran `Anulado` con claridad suficiente para que su importe no se interprete como efecto económico vigente.

### 9. Dependencias de dominio

- `Movement` es el registro principal del historial y está asociado a una `Account`.
- `Account` aporta el contexto de cuenta y pertenece a un `FinancialSpace`.
- `FinancialSpace` se usa exclusivamente para completar el contexto del movimiento cuando sea necesario; no crea una vista alternativa ni un filtro.
- `Movement` conserva `accountId`. Al renombrar una cuenta, su nombre visible también cambia en los movimientos históricos asociados, pero no cambia la identidad de la cuenta ni los hechos financieros registrados. La posible conservación futura de nombres históricos es una decisión pendiente de auditoría y trazabilidad; no se implementa ahora.
- Los saldos son derivados del saldo inicial de cada cuenta y de sus movimientos. Movimientos muestra hechos históricos; no mantiene ni edita saldos directamente.
- La persistencia y lectura se apoyan en los repositorios y servicios actuales, sin exponer ese detalle como funcionalidad de usuario.

### 10. Reutilización y elementos específicos

| Reutilizable | Específico de Movimientos |
|---|---|
| Estados de carga, vacío y error. | Historial cronológico de hechos financieros. |
| Agrupadores por fecha. | Unidad que comunica ingreso o gasto y su contexto financiero. |
| Etiquetas, iconografía y accesibilidad del Design System. | Jerarquía directa de tipo, importe, cuenta, hora y datos opcionales. |
| Composición responsive de Inicio y Cuentas como referencia visual. | Prohibición de alterar el registro desde la consulta del historial. |

## Trazabilidad financiera

Cada unidad del historial representa un hecho financiero histórico. Los movimientos son inmutables por defecto y los saldos se derivan del historial junto con el saldo inicial aplicable de la cuenta. Las correcciones aprobadas preservan el registro original conforme a `../07-Trazabilidad-Financiera.md`; la interfaz no edita ni elimina movimientos de manera silenciosa.

Corrección descriptiva, corrección financiera, anulación, proyección económica del historial, trazabilidad contextual y los indicadores `Corregido` y `Anulado` están aprobados e implementados. La composición de la trazabilidad —incluidos estado actual, línea temporal y valores vigentes— queda congelada.

## Referencias canónicas

- Estado de la pantalla y alcance del MVP: `../00-Estado-y-Decisiones.md`.
- Reglas de navegación e interacción: `../02-Principios-y-Reglas.md`.
- Layout responsive: `../05-Manual-de-Composición.md`.
- Entidades y saldos: `../06-Modelo-de-Datos.md`.
- Trazabilidad: `../07-Trazabilidad-Financiera.md`.
- Coherencia con pantallas congeladas: `Inicio.md` y `Cuentas.md`.

## Diseño y estructura funcional aprobados

La composición visual y la estructura funcional de Movimientos están aprobadas e implementadas para escritorio y móvil. La pantalla queda congelada junto con Inicio y Cuentas; cualquier cambio futuro requiere una decisión explícita y aprobada.

## Fuera de alcance del MVP actual

- Filtros, búsqueda, gráficos, métricas, reportes, saldos o resúmenes analíticos.
- Detalle desplegable dentro de la fila o cualquier interacción adicional distinta de las acciones contextuales aprobadas.
- Edición silenciosa, eliminación, o exposición directa de reversiones, reemplazos o detalles técnicos de la corrección.
- Duplicar en Movimientos los accesos de registro que pertenecen a Inicio.
- Cualquier decisión tomada solo desde antecedentes en `Histórico/`.
