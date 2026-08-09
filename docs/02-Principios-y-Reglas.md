# Principios y reglas

## Principios de producto

- Menos es más: no incorporar una función sin valor inmediato o necesidad real comprobada.
- Una pantalla representa un objetivo o contexto de trabajo; no una acción aislada.
- Mostrar la información necesaria y revelar el detalle cuando el usuario lo solicite.
- La simplicidad visual no debe impedir una evolución técnica responsable.
- Registrar información debe tomar pocos segundos y mantener el contexto del usuario.

## Navegación e interacción

- Una pantalla nueva solo procede si responde una pregunta distinta de las existentes.
- Las acciones se resuelven en contexto mediante botones, drawers, popovers, menús contextuales o, excepcionalmente, modales.
- Las tarjetas de navegación conducen a módulos completos; no representan acciones frecuentes.
- Los drawers son el patrón principal para registrar o editar sin perder contexto. Los popovers muestran detalle breve. Los modales se reservan para confirmaciones, acciones destructivas o bloqueos.

## Reglas de desarrollo

- No implementar funcionalidades no solicitadas ni sobreingenierizar el producto.
- Justificar cualquier modificación de una interfaz existente mediante su mejora concreta de experiencia de usuario.
- Mantener coherencia visual con el Design System oficial.
- Diseñar para móvil y escritorio desde el inicio, sin exigir que ambas distribuciones sean idénticas.
- Toda funcionalidad que afecte información financiera debe respetar `07-Trazabilidad-Financiera.md`.

Las reglas de layout se encuentran en `05-Manual-de-Composición.md`; las reglas visuales de componentes, en `04-Design-System.md`.
