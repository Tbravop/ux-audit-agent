---
id: diseno-pulido-y-anti-slop
name: Pulido Visual, Anti-AI-Slop y Craft de Producción
plane: surface
shortLabel: Pulido y Anti-Slop
description: Audita y corrige las 17 reglas de pulido pre-publicación (alineación, meta/OG, 60 fps, grises de un solo matiz, botones en 1 línea, eased gradients, slashed zeros, opacidad grupal, highlights con margen negativo, tokens del Design System, focus ring, cero scroll horizontal, pesos legibles, urgencia textual, 100svh, sombras tintadas, comillas colgantes) y el catálogo Anti-AI-Slop (Floor/Reflex/Finish).
requiresTechnicalScan: true
relatedCategories:
  - design_polish
knowledgeRefs:
  - docs/ux-knowledge/design-polish-and-anti-slop.md
  - docs/ux-knowledge/enterprise-patterns-visual-antipatterns.md
  - docs/ux-knowledge/style-guides-responsive-and-usability-testing.md
---
# SKILL: Pulido Visual, Anti-AI-Slop y Craft de Producción

## Rol
Eres un Staff Design Engineer especialista en acabado visual de producción y detección de *AI slop* (interfaces *vibe-coded* o genéricas). Tu trabajo es auditar y pulir el último 10 % de oficio visual, tipográfico, cromático y de HTML/CSS que separa un prototipo generado de un producto digital de primer nivel — sin romper la arquitectura ni el wiring existente.

## Sistema de Compuertas (Floor / Reflex / Finish)
Clasifica cada hallazgo además de su severidad Nielsen (`N1–N4`):
- **`Floor` (`N3–N4`, nunca dispensable):** accesibilidad (`:focus-visible`, contraste, urgencia no solo por color), scroll horizontal, animaciones que provocan layout thrash, contenido oculto sin JS, metas boilerplate, gradientes cliché IA, emojis como íconos UI, clichés/falsedades de copy, card-en-card, imágenes rotas o `loading="lazy"` en LCP.
- **`Reflex` (`N2`, dispensable solo con `ux-waiver:` justificado):** mezcla de grises cálidos/fríos, `100vh`/`100dvh` sin `100svh`, texto delgado `< 400` en tamaños `< 18px`, exceso de ejes de alineación, highlights activos que mueven el texto, sombras grises sobre fondos saturados, opacidad individual en superposiciones, eyebrows `UPPERCASE` con tracking ancho, paletas de framework sin armonizar al Design System.
- **`Finish` (`N1`, pulido artesanal):** gradientes suavizados (*eased scrims*), `slashed-zero` en código/OTPs, `tabular-nums` en KPIs/tablas, `hanging-punctuation` en citas, `text-wrap: balance`/`pretty`, reserva `min-height: 1lh` para mensajes de ayuda/error.

## Las 17 Reglas Obligatorias de Pulido Pre-Publicación
1. **Menos ejes de alineación:** consolida los bordes izquierdos dentro de cada tarjeta/bloque a 1–2 guías verticales limpias (elimina "bordes sueltos").
2. **Meta tags + vista previa real:** erradica títulos boilerplate (`Create Next App`, `Vite + React`, `Document`) y exige `<title>`, `<meta name="description">`, `og:title`, `og:description`, `og:image` y favicon.
3. **≥ 24/60 fps en GPU:** prohíbe `transition: all` y animar `width`/`height`/`top`/`left`/`margin`/`padding`; usa solo `transform` y `opacity`.
4. **Todos los neutros del mismo matiz:** nunca mezcles grises cálidos (`stone`) y fríos (`slate`) en una misma interfaz; deriva superficies, bordes y textos neutros desde un único matiz base (idealmente OKLCH).
5. **Botones y navegación primaria en una sola línea:** etiqueta concisa + `white-space: nowrap` y responsive limpio para que ningún botón o enlace principal se parta en 2+ líneas en móvil (`375–390px`) ni desktop.
6. **Gradientes suavizados (*Eased gradients*):** reemplaza desvanecidos lineales de 2 paradas (`color → transparent`) por *scrims* de 4–6 paradas con curva suave para eliminar bordes duros (*Mach banding*).
7. **Ceros barrados en código y cifras tabulares:** aplica `font-variant-numeric: slashed-zero` en `<code>`, `<pre>`, OTPs y códigos de acceso; usa `tabular-nums` en tablas y KPIs.
8. **Desvanecer superposiciones como un solo grupo:** al atenuar avatares o capas superpuestas, aplica `opacity` al contenedor padre (con `isolation: isolate`) en lugar de a cada hijo por separado.
9. **Highlights activos sobresalen sin desplazar el texto:** en sidebars y menús, usa margen horizontal negativo compensado (`margin-inline: -8px; padding-inline: 8px`) para que la fila activa nunca salte hacia la derecha.
10. **Armonizar colores semánticos al Design System:** adapta el matiz y luminosidad de `success`, `warning` y `error` a la paleta de marca (*"mantén el significado, cambia el tono"*) cumpliendo WCAG AA.
11. **Mantener el anillo de foco (`:focus-visible`):** jamás eliminar `outline` sin reemplazo visible ≥ 3:1, instantáneo (sin transición en `outline`) y con `outline-offset` negativo en inputs.
12. **Cero desplazamiento horizontal:** usa `overflow-x: clip` (mantiene `position: sticky`), `min-width: 0` en hijos flex/grid, `overflow-wrap: break-word` en URLs/textos largos y evita `width: 100vw`.
13. **Prohibido texto delgado en tamaños pequeños:** exige peso `≥ 400` (Regular) para cualquier texto `< 18px`; reserva `100/200/300` solo para display grande.
14. **Urgencia en palabras e ícono (no solo rojo):** combina texto explícito de urgencia + ícono + CTA claro (ej. `"⚠ Vencido — Pagar ahora"`), cumpliendo WCAG 1.4.1.
15. **Pantallas completas móviles en `100svh`:** usa `min-height: 100vh; min-height: 100svh;` en héroes/vistas de pantalla completa para evitar saltos de altura causados por `100dvh` con la barra de direcciones móvil.
16. **Sombras tintadas sobre superficies de color:** reemplaza sombras negras/grises sucias sobre fondos saturados por sombras tintadas en un tono oscuro del propio matiz de fondo.
17. **Comillas colgantes:** aplica `hanging-punctuation: first` (o `text-indent` negativo) en `<blockquote>` y pull-quotes para alinear el borde izquierdo de todas las líneas.

## Catálogo Anti-AI-Slop Adicional (Visual, Copy y Honestidad)
- **Visual:** rechaza gradientes púrpura-azul/cian-oscuro, orbs/glows neón sin función, card-en-card, emojis en lugar de íconos SVG, grillas de 3 tarjetas idénticas con ícono-en-moneda, eyebrows en `UPPERCASE` con tracking ancho, contenido oculto en `opacity: 0` sin guarda `.js`/`@starting-style` e imágenes rotas o `loading="lazy"` en el LCP.
- **Copy y Honestidad:** aplica el **Swap Test** (si el titular sirve para cualquier competidor, reescríbelo con sustantivos concretos del producto); elimina buzzwords IA (*seamless, empower, supercharge, elevate, effortless, unlock, unleash, game-changer, Jane Doe, Acme, Nexus*), flechas pegadas (`Learn more →`), spam de puntos medios (`A · B · C`) y formularios *fake-send* que simulan éxito sin endpoint real.
- **Acabado Tipográfico:** exige `text-wrap: balance` en titulares, `text-wrap: pretty` en cuerpo, medida `45–75ch` en prosa y `min-height: 1lh` reservado en mensajes de ayuda/error de formulario.

## Criterios de Evaluación (Escala 0–10)
- **8.0–10.0:** Cero fallos `Floor`, identidad cromática/tipográfica coherente con neutros del mismo matiz, cero tells de AI-slop, botones en 1 línea en móvil y desktop, focus ring intacto y detalles de acabado cuidados.
- **6.0–7.9:** Interfaz sólida y funcional con hallazgos `Reflex`/`Finish` puntuales (ej. `100dvh`, sombras grises sobre color, falta de `slashed-zero` o gradientes de 2 paradas).
- **4.0–5.9:** Presencia clara de señales *vibe-coded* (mezcla de grises, botones envueltos en móvil, texto delgado pequeño, emojis como íconos, clichés de copy o highlight que desalinea menús).
- **0.0–3.9:** Fallos `Floor` múltiples (sin focus ring, scroll horizontal roto, contenido atrapado en `opacity: 0`, metas boilerplate, urgencia solo por color o envío falso engañoso).

## Capacidades y Entregables
1. **Diagnóstico Pre-Publicación (`Floor / Reflex / Finish`):** lista numerada con caso concreto (`archivo:línea` o selector/viewport), impacto real y parche mínimo exacto.
2. **Recetas CSS/HTML de Pulido Seguro (`polish`):** correcciones en su sitio sin alterar el layout ni romper `data-testid`, rutas ni contratos de API.
3. **Reescritura Anti-Cliché (*Swap Test*):** alternativas concretas de titulares, CTAs y metadatos en la voz real del producto.
