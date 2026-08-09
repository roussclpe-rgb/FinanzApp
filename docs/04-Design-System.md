# Product Design System

| Campo | Valor |
|---|---|
| Nombre del documento | Product Design System |
| Versión | 1.0.0 |
| Estado | Oficial — cerrado |
| Fecha de última actualización | 31 de julio de 2026 |

## Control de cambios

Cualquier modificación futura del Design System deberá actualizar la versión de este documento y dejar constancia del motivo del cambio.

---

## Principios del Design System

Todas las decisiones visuales deben responder a estos principios: claridad, consistencia, divulgación progresiva, jerarquía antes que color, rapidez percibida, accesibilidad y “menos es más”.

## 1. Sistema de espaciados

Usar una escala modular representada por `space-1`, `space-2`, `space-3`, `space-4`, `space-5`, `space-6`, `space-8`, `space-10`, `space-12` y `space-16`.

`space-1` se reserva para ajustes mínimos; `space-2` para separación interna compacta; `space-3` para controles relacionados; `space-4` para padding estándar; `space-5` para grupos; `space-6` para tarjetas y secciones; `space-8` para bloques principales; `space-10` y `space-12` para separación amplia; y `space-16` para separación excepcional. No usar márgenes arbitrarios fuera de la escala.

## 2. Sistema de tipografía

La familia tipográfica definitiva se elegirá durante el diseño visual. Debe ser una sans-serif contemporánea, legible en escritorio y móvil, con buena lectura en tamaños pequeños, pesos suficientes, números tabulares, soporte completo para español y licencia compatible con el producto.

La tipografía distingue interfaz y datos financieros. Se permiten los pesos Regular, Medium, Semibold y Bold; este último queda reservado para el importe o dato más importante de un contexto.

## 3. Tamaños de títulos y textos

| Rol | Token tipográfico | Peso | Uso |
|---|---|---:|---|
| Display financiero | `type-display-financial` | Bold | Importe principal |
| Título de pantalla | `type-page-title` | Semibold | Nombre del contexto |
| Título de sección | `type-section-title` | Semibold | Agrupaciones importantes |
| Título de tarjeta | `type-card-title` | Semibold | Navegación o resumen |
| Texto base | `type-body` | Regular | Descripciones y contenido |
| Texto compacto | `type-body-compact` | Regular o Medium | Ayuda y metadatos |
| Etiqueta | `type-label` | Medium o Semibold | Labels y estados |

El texto base debe preservar legibilidad en cualquier dispositivo. El display financiero puede responder al espacio disponible sin perder protagonismo. No usar mayúsculas sostenidas para textos largos.

## 4. Bordes y radios

Usar `radius-sm` para elementos pequeños, `radius-md` para inputs, botones y menús, `radius-lg` para tarjetas y superficies flotantes, `radius-xl` para contenedores destacados y `radius-pill` para badges. Los bordes usan `border-subtle` y no deben competir con el contenido.

## 5. Elevaciones y sombras

| Nivel | Uso |
|---|---|
| `elevation-0` | Fondo y secciones normales |
| `elevation-1` | Tarjetas interactivas |
| `elevation-2` | Popovers y menús |
| `elevation-3` | Drawers y modales |
| `elevation-4` | Elementos transitorios críticos |

La interfaz debe depender principalmente del espacio y de las superficies. Las sombras son discretas; los modales y drawers se distinguen también mediante overlay.

## 6. Sistema de botones

Variantes: Primario, Secundario, Terciario/Ghost, Peligro e Icono. Los tamaños se expresan mediante `control-compact`, `control-default` y `control-large`.

Como norma, cada contexto tiene un único botón primario visible. Pueden coexistir varias acciones primarias cuando pertenezcan al objetivo principal del contexto y tengan la misma importancia funcional; en Inicio, “Registrar ingreso” y “Registrar gasto” constituyen esta excepción. Las áreas interactivas deben cumplir el token mínimo táctil del sistema.

## 7. Sistema de tarjetas

| Tipo | Propósito |
|---|---|
| Tarjeta de dato | Comunicar un importe o estado relevante |
| Tarjeta de navegación | Llevar a un módulo completo |
| Tarjeta de resumen | Mostrar información secundaria agregada |

No usar tarjetas para acciones frecuentes. Una tarjeta debe tener jerarquía clara y las tarjetas navegables deben responder a hover, foco y pulsación.

## 8. Sistema de inputs

Los formularios usan label visible, campo y texto de ayuda o validación solo cuando aporte valor. El placeholder no sustituye al label. Usar `control-default` como altura de referencia, `control-large` en interacciones táctiles prioritarias, `radius-md`, `space-3`, `border-subtle`, `type-label` y `type-body-compact` según corresponda.

Validar al perder foco o al enviar. Los mensajes deben ser específicos. No introducir campos innecesarios en los drawers de ingreso y gasto.

## 9. Drawers

Son el patrón principal para registrar y editar sin perder contexto. Aparecen a la derecha en escritorio y ocupan la mayor parte o totalidad de la pantalla en móvil. El ancho de escritorio se define mediante `drawer-width-default`.

Contienen título, cierre, contenido desplazable y pie de acciones fijo cuando corresponda. Si hay datos escritos, al cerrar se solicita confirmación; si está vacío, se cierra inmediatamente. Las transiciones deben ser breves, fluidas y no retrasar la acción.

## 10. Popovers

Muestran detalle contextual breve y se anclan al elemento que los invoca. No contienen flujos largos ni formularios extensos. Usan `space-3` o `space-4`, `radius-lg`, `elevation-2` y `popover-width-default`. En móvil, el hover se transforma en una interacción táctil explícita.

## 11. Modales

Son excepcionales y se reservan para confirmar descarte de cambios, acciones destructivas o bloqueos que no puedan resolverse en contexto. Tienen una decisión clara, un máximo de dos acciones, foco contenido y no se apilan. No se usan para registrar ingresos o gastos.

## 12. Estados de interacción

Todos los componentes deben contemplar reposo, hover, focus visible, activo, deshabilitado, carga, error y éxito. El foco es visible para teclado, los errores nunca dependen solo del color y la carga evita acciones duplicadas. Las transiciones son breves, sutiles y coherentes; no se usan rebotes ni desplazamientos grandes.

## 13. Reglas de iconografía

Usar un único set de iconos lineales, de geometría simple y consistente. Los tamaños se definen mediante tokens de icono. Todo icono interactivo sin texto tiene etiqueta accesible y tooltip en escritorio. Los iconos complementan el texto y no reemplazan acciones ambiguas.

## 14. Sistema de colores

La estructura semántica contempla `background`, `surface`, `surface-subtle`, `text-primary`, `text-secondary`, `text-muted`, `border-subtle`, `border-strong`, `accent`, `accent-contrast`, `success`, `warning`, `danger`, `info`, `focus-ring` y `overlay`.

Cada grupo tendrá variantes de intensidad, sin añadir colores específicos por componente. La paleta futura debe alcanzar contraste accesible, no depender solo del color para comunicar estados y quedar preparada para un posible modo oscuro.

## 15. Estados vacíos

Los estados vacíos orientan sin generar sensación de error. Deben explicar de forma clara y contextual qué falta, indicar una única acción principal solo cuando sea el siguiente paso natural y mantener la jerarquía de la pantalla.

No usar mensajes genéricos como “No hay datos”. Diferenciar vacío inicial, resultados vacíos por búsqueda o filtro y errores de carga. Una ilustración o icono solo se usa si aporta orientación o calidez, sin dominar la interfaz.
