# Respaldo y restauración local

**Estado: IMPLEMENTADA, VALIDADA Y CONGELADA.**

La implementación final fue validada mediante build de producción, lint, pruebas automatizadas —incluidos round-trip, atomicidad y concurrencia— y validación manual de exportación, restauración, respaldo preventivo, transferencias y flujo responsive móvil.

Este documento define el mínimo necesario para respaldar y restaurar de forma verificable los datos locales de FinanzApp. No define interfaz, backend, sincronización ni multiusuario.

## Objetivo

Permitir que la persona conserve fuera del navegador una copia completa de sus datos financieros y pueda reemplazar de forma segura la base local con una copia válida.

La primera versión será manual: exportar un archivo y restaurarlo explícitamente cuando sea necesario.

## 1. Contenido de un respaldo completo

El respaldo contiene una fotografía coherente de todas las colecciones persistidas que permiten reconstruir el estado financiero y su trazabilidad:

- Espacios financieros.
- Cuentas, incluido su `initialBalance` original.
- Movimientos originales y movimientos técnicos relacionados con correcciones.
- Correcciones de movimientos.
- Transferencias originales, reversiones técnicas y reemplazos.
- Correcciones de transferencias.
- Correcciones del saldo inicial.
- Metadatos internos necesarios para reconocer la instalación y reconstruir el conjunto sin ejecutar una inicialización indebida.

Debe conservar IDs, relaciones, importes en centavos, motivos y fechas. No incluye archivos de la aplicación, cachés ni preferencias puramente visuales del navegador.

## 2. Formato

La primera versión utiliza un único archivo JSON UTF-8, legible y portable, con una extensión reconocible como `.finanzapp.json`.

El archivo contiene dos partes:

- Un manifiesto con identificador de formato, versión del formato de respaldo, versión del esquema de datos, fecha de exportación, conteos por colección y una huella SHA-256 calculada sobre una representación canónica del bloque de datos.
- Un bloque de datos con todas las colecciones del respaldo.

Los importes se representan como enteros en centavos y las fechas como valores ISO 8601. La versión del formato de respaldo es independiente de la versión interna de IndexedDB.

La primera versión no cifra el archivo. Puede contener información financiera sensible, puede ser leído con herramientas externas a FinanzApp y debe almacenarse en un lugar seguro. FinanzApp no controla ni puede proteger lo que ocurra con el archivo después de entregarlo al navegador para su guardado.

## 3. Verificación de validez

Antes de permitir una restauración, FinanzApp valida el archivo completo sin modificar la base actual:

1. Que sea JSON válido y corresponda al formato de FinanzApp.
2. Que la versión sea compatible o tenga una migración conocida.
3. Que existan todas las colecciones y campos obligatorios.
4. Que IDs, fechas e importes tengan tipos y valores válidos.
5. Que no existan IDs duplicados.
6. Que todas las relaciones apunten a entidades incluidas.
7. Que las cadenas append-only de movimientos, transferencias y saldos iniciales sean íntegras y no tengan bifurcaciones, ciclos ni registros huérfanos.
8. Que los conteos declarados coincidan con el contenido.
9. Que la huella de integridad del bloque de datos coincida.

La huella SHA-256 verifica la integridad del contenido y permite detectar corrupción o modificaciones accidentales. No constituye autenticación, firma digital, prueba de origen ni protección frente a manipulación maliciosa. En esta etapa no existe firma criptográfica ni clave secreta.

## 4. Funcionamiento de la restauración

La primera versión restaura el respaldo completo. No mezcla datos, no importa cuentas aisladas y no intenta deduplicar historiales.

El flujo funcional es:

1. Seleccionar el archivo.
2. Leerlo, migrarlo en memoria si corresponde y validarlo completamente.
3. Mostrar un resumen comprensible del respaldo y de los datos locales que serán reemplazados.
4. Si existen datos actuales, intentar generar obligatoriamente un respaldo de seguridad previo y entregarlo al navegador para que la persona tenga oportunidad de guardarlo.
5. Habilitar la confirmación final únicamente después de que el respaldo previo se haya generado correctamente y se haya ofrecido para guardado. Si su generación falla o el navegador informa que el guardado fue cancelado, detener la restauración.
6. Sustituir todas las colecciones incluidas dentro de una única operación atómica.
7. Verificar el conjunto escrito antes de considerar terminada la operación.
8. Recargar el estado visible desde los datos restaurados y comunicar el resultado.

## 5. Datos actuales al restaurar

Una restauración reemplaza por completo los datos financieros actuales. No conserva ni combina registros locales que no estén en el archivo.

Antes del reemplazo debe generarse correctamente un respaldo de seguridad del estado actual cuando existan datos. La restauración no puede continuar basándose solo en una casilla o declaración de la persona. Primero debe entregarse el archivo al mecanismo de guardado del navegador y darse una oportunidad real de conservarlo.

Si la generación falla, la restauración se detiene. Si el navegador puede informar que la selección de destino o descarga fue cancelada, también se detiene. Cuando el navegador no informa si el archivo llegó físicamente al disco, FinanzApp solo puede garantizar que lo generó correctamente y lo entregó al mecanismo de descarga; esta limitación debe comunicarse sin afirmar que el archivo quedó guardado.

## 6. Prevención de restauraciones parciales o corruptas

La base actual no se modifica durante la lectura, migración ni validación del archivo.

El borrado y la escritura de todas las colecciones forman una sola transacción. La verificación del conjunto restaurado pertenece a esa misma operación lógica. Ante cualquier error, la transacción se aborta y los datos anteriores permanecen intactos.

No se admite una restauración que haya escrito solo parte de los espacios, cuentas, movimientos, transferencias o correcciones.

## 7. Versiones antiguas

Cada archivo declara su versión de formato y su versión de esquema.

- Una versión antigua solo se acepta cuando existe una migración explícita, determinista y probada hacia el esquema actual.
- La migración ocurre en memoria antes de tocar la base actual.
- El resultado migrado se valida con todas las reglas actuales.
- Un formato más nuevo o una versión desconocida se rechaza sin intentar interpretarla parcialmente.

No se promete compatibilidad genérica con cualquier archivo histórico; cada versión admitida debe estar declarada y probada.

## 8. Preservación de movimientos y trazabilidad

La restauración conserva los registros originales y todas sus relaciones append-only. No aplana historiales ni convierte correcciones en valores finales.

Se preservan íntegramente:

- Movimientos raíz, reversiones técnicas y reemplazos.
- Correcciones descriptivas, financieras y anulaciones.
- Transferencias raíz, reversiones técnicas, reemplazos y sus correcciones.
- Correcciones del saldo inicial.
- Relaciones entre registros, motivos y fechas.

Después de restaurar, los saldos y las vistas vigentes vuelven a derivarse desde esos datos; no se respaldan como totales independientes.

## 9. Archivo dañado o incompleto

Si el archivo no puede leerse, está incompleto, tiene una huella incorrecta o incumple una regla de integridad:

- No se modifica ningún dato actual.
- No se ofrece continuar ignorando errores.
- Se informa de forma clara que el archivo no puede restaurarse y la clase general del problema.
- Los detalles técnicos internos e IDs no se muestran como requisito para la persona usuaria.

## 10. Confirmaciones antes del reemplazo

Antes de restaurar deben mostrarse como mínimo:

- Fecha del respaldo.
- Versión reconocida.
- Cantidad de espacios, cuentas, movimientos, transferencias y correcciones.
- Resumen equivalente de los datos actuales.
- Advertencia explícita de que los datos actuales serán reemplazados, no combinados.
- Constancia de que el respaldo previo se generó correctamente y fue ofrecido al mecanismo de guardado del navegador, cuando existan datos.
- Acción final inequívoca: `Reemplazar datos y restaurar`.

La confirmación ocurre únicamente después de que el archivo haya superado toda la validación.

## 11. Estrategia inicial

Conviene implementar primero exportación e importación manuales.

Esta estrategia resuelve el riesgo inmediato de depender exclusivamente de IndexedDB, mantiene el control en la persona usuaria y no introduce cuentas, servidores, permisos, programación en segundo plano ni conflictos entre dispositivos.

Copias automáticas, recordatorios de respaldo o destinos externos pueden evaluarse después de validar el uso real. No forman parte de esta primera versión.

## 12. Limitaciones posteriores

## Transferencias incluidas en el esquema 5

El respaldo de esquema 5 incorpora las colecciones `transfers` y `transferCorrections`, sus conteos y su contenido en la canonicalización SHA-256. La restauración valida referencias de cuenta, importes, `occurredAt`, `createdAt`, cadenas append-only y que cada reversión invierta exactamente origen, destino e importe del objetivo. El reemplazo abarca todas las colecciones en una única transacción.

Los respaldos válidos de esquema 4 se verifican primero con sus propias reglas y huella SHA-256; después se migran determinísticamente en memoria a esquema 5 incorporando `transfers: []` y `transferCorrections: []`, recalculando el candidato y validándolo de nuevo bajo las reglas actuales. No se acepta ningún respaldo parcial que incluya una transferencia sin las relaciones necesarias o que omita las nuevas colecciones tras la migración.

Incluso con respaldo local implementado:

- FinanzApp seguirá sin sincronización entre navegadores o dispositivos.
- Los cambios realizados en dos instalaciones podrán divergir y no se fusionarán.
- La persona deberá crear y custodiar los archivos manualmente.
- Se podrán perder cambios posteriores al último respaldo.
- Perder el dispositivo y el archivo de respaldo seguirá implicando pérdida de datos.
- El archivo sin cifrar deberá protegerse como información financiera sensible.
- La restauración será completa; no habrá importación selectiva ni combinación de datos.
- No habrá recuperación automática en la nube, historial remoto, multiusuario ni colaboración.

## Decisión mínima aprobada

La primera entrega debe limitarse a dos capacidades: exportar un respaldo completo verificable y restaurarlo mediante reemplazo total, validado y atómico. Todo mecanismo automático o remoto queda fuera de alcance.

## Estructura lógica aprobada

Esta sección define estados y secuencias funcionales. No define composición visual ni autoriza implementación.

### A. Flujo de exportación

1. La persona inicia `Exportar respaldo`.
2. FinanzApp abre una única transacción IndexedDB `readonly` que abarca simultáneamente todas las colecciones incluidas en el respaldo.
3. Lee todas las colecciones dentro de esa transacción y construye una fotografía única del conjunto; no encadena transacciones ni mezcla datos leídos en momentos diferentes.
4. Valida internamente la fotografía antes de exportarla.
5. Genera el manifiesto y el bloque de datos.
6. Serializa el bloque de datos de forma canónica y calcula su SHA-256.
7. Incorpora la huella al manifiesto y genera el archivo `.finanzapp.json`.
8. Entrega el archivo al mecanismo de guardado o descarga disponible en el navegador.
9. Comunica si el archivo fue generado y entregado correctamente, cancelado por la persona cuando el navegador pueda informarlo, o no pudo generarse.

La exportación es una fotografía: los cambios posteriores no quedan incluidos y requerirán un nuevo respaldo.

### B. Generación del manifiesto

El manifiesto se genera desde la misma fotografía que contiene el archivo e incluye como mínimo:

- Identificador inequívoco del formato FinanzApp.
- Versión del formato de respaldo.
- Versión del esquema de datos exportado.
- Fecha y hora de exportación.
- Conteo por cada colección.
- Algoritmo de integridad: `SHA-256`.
- Huella del bloque de datos canónico.

No incluye afirmaciones sobre autoría, dispositivo de origen o autenticidad criptográfica.

### C. Cálculo y verificación de integridad

Para exportar, FinanzApp construye un contenido de integridad con exactamente estos elementos: identificador de formato, versión del formato de respaldo, versión del esquema, fecha de exportación, conteos por colección y bloque de datos. El campo que almacena la huella queda excluido de su propio cálculo.

La serialización canónica de ese contenido sigue una única regla versionada:

1. Cada colección se ordena por su clave primaria estable: `id` para las entidades financieras y `key` para los metadatos.
2. Las propiedades de todos los objetos se ordenan recursivamente por nombre de clave.
3. Los arrays conservan el orden resultante y los valores primitivos conservan su valor JSON.
4. El contenido se serializa como JSON compacto, sin indentación ni espacios opcionales.
5. SHA-256 se calcula sobre los bytes UTF-8 exactos de esa serialización.

La presentación final del archivo puede usar o no indentación para facilitar su lectura: esa apariencia no participa en la huella. Durante la restauración se reconstruye el mismo contenido de integridad desde el JSON analizado y se aplica la misma regla canónica correspondiente a su versión.

Para restaurar, FinanzApp vuelve a canonicalizar el bloque recibido con la versión de formato declarada, calcula SHA-256 y compara el resultado con el manifiesto antes de migrar o escribir datos.

Una diferencia detiene el proceso. La coincidencia solo acredita que el contenido coincide con la huella incluida; no acredita origen legítimo ni descarta manipulación intencional del archivo y de su huella.

### D. Descarga y guardado

FinanzApp genera completamente el archivo antes de solicitar su guardado.

- Si el navegador ofrece un selector de ubicación y confirma el guardado, se comunica éxito.
- Si el navegador usa descargas automáticas, FinanzApp puede confirmar la entrega al navegador, pero no que el archivo permanezca físicamente en disco.
- Si el navegador bloquea la descarga, rechaza permisos o informa cancelación, se comunica que el respaldo no fue guardado.

Cancelar una exportación no modifica IndexedDB ni deja una exportación parcial dentro de FinanzApp.

### E. Selección de archivo para restaurar

1. La persona inicia `Restaurar respaldo`.
2. El navegador solicita seleccionar un archivo local.
3. Si la selección se cancela, el flujo termina sin error financiero y sin modificar datos.
4. Si existe un archivo, FinanzApp lo lee en memoria sin escribir todavía en IndexedDB.

La extensión ayuda a identificar el archivo, pero nunca reemplaza la validación de su contenido.

### F. Validación previa

La validación ocurre por etapas y se detiene en el primer conjunto de errores suficiente para declarar inválido el archivo:

1. Lectura y JSON válido.
2. Identificador y versión de formato reconocibles.
3. Manifiesto completo.
4. Conteos coherentes.
5. SHA-256 coincidente.
6. Estructura, tipos y campos obligatorios válidos para la versión declarada.
7. IDs únicos y relaciones referenciales completas.
8. Integridad de movimientos, correcciones y cadenas append-only.

Hasta completar estas etapas, ninguna acción de reemplazo está disponible.

### G. Migración en memoria

Si el archivo usa una versión antigua compatible:

1. Se conserva inalterado el objeto leído del archivo.
2. Se aplican en memoria las migraciones conocidas, en orden y sin saltar versiones.
3. Se obtiene un candidato con el esquema actual.
4. Se repiten sobre el candidato todas las validaciones estructurales, referenciales y de trazabilidad actuales.

La SHA-256 valida primero el contenido original según su propia versión de formato. La migración no reescribe el archivo seleccionado ni modifica IndexedDB. Si falta una migración o el resultado no es válido, el proceso termina.

### H. Respaldo previo obligatorio

Después de validar y migrar el archivo entrante, FinanzApp determina si existen datos financieros locales. Los metadatos internos por sí solos no cuentan como datos financieros.

Cuando existen datos:

1. Se ejecuta el mismo flujo completo de exportación sobre la base actual.
2. El nombre del archivo lo identifica como respaldo previo a restauración.
3. La confirmación final permanece bloqueada mientras se lee, valida, serializa o calcula la huella.
4. Solo se habilita después de generar correctamente el archivo y entregarlo al mecanismo de guardado del navegador.
5. Si la generación falla, la restauración se detiene.
6. Si el navegador informa cancelación, bloqueo o rechazo del guardado, la restauración se detiene y puede reintentarse desde el respaldo previo.

Cuando no existen datos financieros locales, este paso se omite porque no hay un estado financiero anterior que proteger.

### I. Resumen previo y confirmación final

Una vez validados el respaldo entrante y, cuando corresponda, el respaldo previo, se presenta un resumen con:

- Fecha y versión del archivo entrante.
- Indicación de migración en memoria, si ocurrió.
- Conteos de espacios, cuentas, movimientos, transferencias y sus clases de correcciones que serán restaurados.
- Conteos equivalentes de los datos actuales que serán reemplazados.
- Estado del respaldo previo obligatorio.
- Advertencia de reemplazo total y ausencia de combinación.

La acción final es explícita: `Reemplazar datos y restaurar`. Cerrar o cancelar en este punto conserva la base actual.

### J. Restauración atómica

Después de la confirmación final:

1. Se abre una única transacción de escritura que abarque todas las colecciones financieras y metadatos necesarios.
2. Dentro de ella se eliminan los datos actuales y se escriben todas las colecciones del candidato validado.
3. Se comprueban los resultados de escritura y los conteos dentro de la operación lógica.
4. Cualquier error aborta la transacción completa.
5. Solo al completarse la transacción se considera reemplazada la base.
6. FinanzApp vuelve a leer el estado persistido, recalcula sus proyecciones y comunica éxito.

No existe un estado válido en el que convivan parcialmente datos anteriores y restaurados.

### K. Manejo de errores

Los errores se clasifican sin exponer detalles internos innecesarios:

- No se pudo leer o analizar el archivo.
- Formato o versión no compatible.
- Integridad SHA-256 incorrecta.
- Datos incompletos o relaciones inválidas.
- Migración no disponible o fallida.
- No se pudo generar el respaldo previo obligatorio.
- Descarga o guardado cancelado o bloqueado, cuando el navegador lo informe.
- No se pudo completar la transacción de restauración.

Antes del inicio de la transacción o después de su aborto, los datos actuales permanecen intactos. No se ofrece continuar parcialmente ni ignorar errores de integridad.

### L. Estados de carga y disponibilidad

Los estados lógicos mínimos son:

| Estado | Acciones permitidas |
|---|---|
| Inactivo | Iniciar exportación o restauración. |
| Leyendo datos | Esperar o cancelar antes del guardado; no iniciar otra operación. |
| Generando manifiesto | Esperar; no duplicar acciones. |
| Calculando integridad | Esperar; no confirmar todavía. |
| Esperando guardado | Completar o cancelar la interacción del navegador. |
| Leyendo archivo | Esperar; la base sigue intacta. |
| Validando | Esperar; no restaurar. |
| Migrando en memoria | Esperar; no restaurar. |
| Generando respaldo previo | Esperar o reintentar si falla; confirmación final bloqueada. |
| Listo para confirmar | Revisar resumen, cancelar o confirmar una vez. |
| Restaurando | No cerrar el flujo ni iniciar otra operación; evitar doble confirmación. |
| Completado | Recargar datos y comunicar resultado. |
| Cancelado | Volver al estado anterior sin modificar datos. |
| Error | Conservar datos, explicar la etapa fallida y ofrecer únicamente un reintento seguro. |

### M. Escritorio y móvil

El contrato funcional es idéntico en escritorio y móvil: mismo contenido, validación, respaldo previo, resumen y atomicidad.

Las diferencias dependen del sistema operativo y del navegador: selector de archivos, ubicación de descargas, permisos y capacidad de elegir una carpeta. En móvil puede abrirse la hoja nativa de archivos o descargas. El flujo no depende de arrastrar y soltar, hover ni acceso visible al sistema de carpetas.

### N. Cancelaciones del navegador

- Cancelar la selección del archivo entrante termina el flujo sin error y sin cambios.
- Cancelar el guardado de una exportación normal conserva la aplicación sin cambios y permite reintentar.
- Cancelar el guardado del respaldo previo, cuando el navegador pueda detectarlo, bloquea la restauración.
- Si una descarga automática no expone su resultado, FinanzApp no afirma que el archivo quedó guardado; solo registra que fue generado y entregado al navegador.
- Revocar permisos o bloquear descargas se trata como fallo de guardado, nunca como respaldo completado.

### O. Automatización y límites del navegador

FinanzApp puede automatizar:

- Lectura coherente de todas las colecciones mediante una única transacción `readonly`.
- Generación del manifiesto.
- Serialización canónica y SHA-256.
- Validación, migración en memoria e integridad referencial.
- Generación del respaldo previo.
- Sustitución transaccional y recarga de proyecciones.

Dependen del navegador y de la persona:

- Elegir el archivo que se desea restaurar.
- Autorizar descargas o acceso al sistema de archivos.
- Elegir ubicación y nombre cuando el navegador lo permita.
- Conservar, mover, copiar o eliminar el archivo después de la exportación.
- Confirmar físicamente la presencia del archivo cuando el navegador no informa el resultado final.

FinanzApp no puede guardar silenciosamente archivos en una ubicación arbitraria, verificar permanentemente que siguen existiendo ni protegerlos una vez fuera de la aplicación. No se programa ninguna exportación automática en segundo plano en esta etapa.

## Gestión de respaldo pendiente aprobada

Esta extensión conserva el mismo formato `.finanzapp.json`, su manifiesto, validación y SHA-256. No introduce backend, nube, sincronización, cuentas, un segundo formato ni una segunda copia dentro de IndexedDB.

### Fuente de verdad y revisión

IndexedDB continúa siendo la fuente de verdad. Dentro de `operationCoordination` se mantendrá una revisión entera monotónica `dataRevision`; sustituye cualquier uso de marcas `Date.now()` para comparar cambios de datos. Cada operación lógica que escriba una colección incluida en el respaldo incrementa `dataRevision` exactamente una vez, dentro de la misma transacción que escribe los datos.

Son operaciones respaldables: inicialización que crea datos, creación y renombrado de espacios o cuentas, saldo inicial al crear una cuenta, correcciones de saldo inicial, ingresos, gastos, correcciones y anulaciones de movimientos, transferencias, correcciones y anulaciones de transferencias, restauración completa y toda futura escritura de una colección incorporada al respaldo. Lecturas, intentos fallidos, cancelaciones, preferencias visuales y los propios metadatos de seguimiento no incrementan la revisión.

Una instalación existente que no tenga un historial confirmado se inicia conservadoramente como pendiente. No se intenta inferir retrospectivamente si un archivo externo fue guardado.

### Metadatos locales mínimos

El registro local de seguimiento, separado de las colecciones incluidas en el archivo, conservará como mínimo:

- `dataRevision`.
- `lastConfirmedBackupRevision`, o ausencia de valor cuando no existe cobertura confirmada.
- Fecha y hora, SHA-256 y resultado del último respaldo confirmado.
- Resultado y fecha del último intento: `saved`, `delivered`, `cancelled` o `failed`.

Estos metadatos no se exportan ni se restauran. Describen evidencia y estado de esta instalación, no el contenido financiero del archivo.

### Regla de cobertura

Existe `respaldo pendiente` cuando no existe `lastConfirmedBackupRevision` o cuando `dataRevision` es distinta de la revisión confirmada más reciente. Un respaldo cubre solo la fotografía de datos que originó su archivo; cambios producidos mientras se espera el guardado mantienen pendiente la instalación actual.

La diferencia entre revisiones puede conservarse para diagnóstico y pruebas, pero no se mostrará como «N cambios pendientes» en la interfaz inicial: cuenta operaciones lógicas y podría sugerir incorrectamente N movimientos o N hechos financieros. La comunicación visible será `Respaldo pendiente`, acompañada de la fecha del último respaldo confirmado cuando exista.

### Qué confirma un respaldo

- Con `showSaveFilePicker`, solo una escritura completada y el cierre exitoso del flujo de archivo puede marcar como confirmada la revisión fotografiada.
- Con descarga convencional, `delivered` significa que FinanzApp generó el archivo y lo entregó al navegador. No acredita su guardado en disco y no limpia `respaldo pendiente`.
- Cancelación, bloqueo o error no modifican la cobertura existente.
- Tras una restauración válida y atómica, la nueva revisión queda cubierta por el archivo entrante que fue leído y validado. Se registra el manifiesto utilizado localmente, sin importar metadatos de seguimiento desde ese archivo.

### Interfaz y ciclo de vida

La navegación global mostrará un indicador persistente y discreto:

- Sin pendiente: `Último respaldo: [fecha]`.
- Pendiente: `Respaldo pendiente` y, si existe, `Último respaldo: [fecha]`.
- Entregado sin confirmar: `Respaldo pendiente` con una nota breve de que el archivo fue entregado al navegador pero no puede confirmarse su guardado.

El indicador ofrece `Crear respaldo`, sin abrir una pantalla nueva ni bloquear la aplicación. Al abrir FinanzApp, si hay pendiente, se muestra una única notificación discreta con esa misma acción; no reaparece después de cada movimiento. La implementación no depende de cerrar o recargar: no iniciará descargas ni exportaciones desde `beforeunload`. Si se incorpora, `beforeunload` se limita a una advertencia secundaria, genérica y solo mientras exista pendiente.

Datos y respaldo se descongela exclusivamente para registrar el resultado real de su exportación actual y compartir la acción de crear respaldo con el indicador global. Inicio, Cuentas, Movimientos y Transferencias permanecen sin cambios funcionales ni visuales.

### Pestañas concurrentes

Las transacciones de IndexedDB son la autoridad para incrementar revisiones, comprobar si una fotografía sigue vigente y actualizar cobertura. `BroadcastChannel` puede avisar a las demás pestañas para refrescar su indicador, pero nunca sustituye una lectura de IndexedDB. Al recuperar foco o visibilidad, una pestaña vuelve a leer el estado; así también se corrige si perdió un mensaje. La coordinación de restauración completa se conserva: una escritura ajena invalida la preparación y una restauración no puede sobrescribirla.

El respaldo automático a una carpeta elegida queda fuera de esta entrega y es una evolución opcional futura, dependiente de permisos y compatibilidad del navegador.
