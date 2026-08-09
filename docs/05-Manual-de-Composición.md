# Manual de composición

## Objetivo

La composición debe conservar una jerarquía clara, mucho espacio útil y la simplicidad de FinanzApp en todos los tamaños de pantalla.

## Layout responsive

- Cada pantalla se diseña considerando la acción principal en teléfono y en computadora.
- En escritorio, se aprovecha el ancho disponible para reducir desplazamiento vertical y mantener visibles la información y acciones esenciales cuando sea razonable.
- No se limita el contenido a un ancho máximo fijo salvo que una pantalla lo requiera por legibilidad.
- En móvil, se priorizan la consulta y el registro rápidos; puede cambiar la distribución, no la jerarquía funcional.
- El scroll se reserva para contenido naturalmente largo —listas, tablas e historiales—, no para alcanzar la acción principal.

## Composición de contextos

- No llenar el espacio disponible con información que no aporta al objetivo de la pantalla.
- Distribuir bloques según la jerarquía de lectura, antes que forzar composiciones verticales innecesarias.
- Las tarjetas de navegación, listas, formularios y superficies flotantes deben aplicar las reglas de `04-Design-System.md`.

Las excepciones exclusivas de una pantalla se documentan en su archivo dentro de `Pantallas/`.
