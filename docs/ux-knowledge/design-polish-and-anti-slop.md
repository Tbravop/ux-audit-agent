# Pulido Visual, Anti-AI-Slop y Oficio de Producción (*Design Polish & Craft*)

Base técnica autocontenida para auditar y corregir señales de interfaces genéricas o generadas sin criterio (*AI slop / vibe-coded UI*), combinando las **17 Reglas de Pulido Pre-Publicación**, el sistema de compuertas **Floor / Reflex / Finish**, el catálogo **Anti-AI-Slop** y el **Contrato de Preservación en Remediación**.

---

## 1. Sistema de Compuertas en 3 Niveles (Floor / Reflex / Finish)

Para priorizar sin ruido ni dogmatismo, cada criterio de pulido se mapea tanto a la escala de severidad de **Jakob Nielsen (`0–4`)** como a su nivel de compuerta:

| Nivel de Compuerta | Equivalencia Nielsen | Política de Aprobación | Qué incluye |
| --- | --- | --- | --- |
| **Floor (Piso obligatorio)** | `N4 Crítico` / `N3 Alto` | **Nunca dispensable.** Debe corregirse antes de publicar. | Accesibilidad (`:focus-visible`, contraste WCAG AA, urgencia no solo por color), scroll horizontal, animaciones que bloquean el hilo/layout, ausencia de `prefers-reduced-motion`, contenido oculto en reposo sin fallback, metas/títulos boilerplate, emojis como íconos UI, clichés/falsedades evidentes, card-en-card. |
| **Reflex (Reflejo de IA / plantilla)** | `N2 Medio` | **Dispensable con justificación explícita (`ux-waiver:`).** Señala un hábito mecánico de plantilla o modelo que suele delatar UI genérica. | Mezcla de grises cálidos y fríos, `100vh`/`100dvh` sin `100svh`, texto fino en tamaños pequeños, *eyebrows* en mayúsculas con tracking excesivo, paletas por defecto sin armonizar al Design System, exceso de ejes de alineación, sombras grises sobre color. |
| **Finish (Acabado artesanal)** | `N1 Bajo` | **Pulido de último 2 %.** Reportado y accionable; nunca bloquea un lanzamiento por sí solo. | Gradientes suavizados (*eased scrims*), ceros barrados en código (`slashed-zero`), `tabular-nums`, comillas colgantes (`hanging-punctuation`), `text-wrap: balance/pretty`, reserva `min-height: 1lh` en textos de ayuda. |

---

## 2. Las 17 Reglas de Pulido Pre-Publicación

Cada regla responde a un defecto concreto observable en DOM, CSS o capturas reales:

| # | Regla de Pulido | Señal de Defecto (*Antes*) | Corrección de Oficio (*Después*) | Compuerta |
| --- | --- | --- | --- | --- |
| **1** | **Menos ejes de alineación** (*Fewer alignment lines*) | Dentro de una misma tarjeta o bloque, ícono, título, lista y botón arrancan en 4 o más ejes verticales distintos ("un borde suelto hace que todo se vea mal"). | Consolidar los bordes izquierdos a **1–2 ejes limpios** (ícono, título, ítems y CTA alineados sobre la misma guía vertical). | `Reflex` |
| **2** | **Meta tags + imagen de vista previa** | `<title>Create Next App</title>`, `Vite + React`, `Document`, ausencia de `<meta name="description">`, sin `og:title`/`og:description`/`og:image` ni favicon. | Definir `<title>` propio, descripción de una oración clara, Open Graph (`og:title`, `og:description`, `og:image` 1200×630) y favicon real. | `Floor` |
| **3** | **24 fps o más (objetivo 60 fps en GPU)** | Animaciones entrecortadas por animar `width`, `height`, `top`, `left`, `margin`, `padding` o usar `transition: all`. | Animar solo propiedades compuestas en GPU (`transform`, `opacity`, y puntualmente `clip-path`/`filter` aislados). Listar propiedades explícitas en `transition`. | `Floor` |
| **4** | **Todos los neutros del mismo matiz** (*All shades the same hue*) | Mezclar grises fríos (`slate`/`gray` azulados) con grises cálidos (`stone`/`warm` arenosos) en la misma pantalla — delator clásico de código generado. | Derivar toda la escala de superficies, bordes y textos neutros desde un único matiz base en OKLCH/HSL (croma `0.005–0.018` hacia el tono ancla de marca). | `Reflex` |
| **5** | **Botones y navegación primaria en una sola línea** | Etiquetas largas (`"Comenzar prueba gratuita ahora"`) se parten en 2–3 líneas dentro de botones o links principales en móviles de `375–390px`. | Etiquetas concisas (1–3 palabras) + `white-space: nowrap` y tamaño/padding adaptable para que ningún botón o ítem primario envuelva de forma torpe. | `Floor` |
| **6** | **Gradientes suavizados (*Eased gradients*)** | `linear-gradient(to bottom, #000, transparent)` de solo 2 paradas produce un borde duro visible (*Mach banding*). | Usar gradientes *scrim* de 4–6 paradas siguiendo una curva cúbica/senoidal (`0%`, `19%`, `34%`, `47%`, `65%`, `100%`) para desvanecidos invisibles. | `Finish` |
| **7** | **Ceros barrados en código y cifras tabulares** | En códigos de acceso, OTPs, IDs o bloques `<code>`, `0` y `O` se confunden; en KPIs/tablas las cifras saltan al cambiar. | Aplicar `font-variant-numeric: slashed-zero` (`font-feature-settings: "zero" 1`) en `<code>`, `<pre>` y códigos; `font-variant-numeric: tabular-nums` en tablas y KPIs. | `Finish` |
| **8** | **Desvanecer superposiciones como un solo grupo** | Aplicar `opacity: 0.5` individualmente a cada avatar o tarjeta solapada revela las costuras internas de solapamiento. | Aplicar `opacity` sobre el contenedor padre (con `isolation: isolate`) para que el conjunto se atenúe como una sola capa compuesta. | `Reflex` |
| **9** | **Highlights activos sobresalen sin mover el texto** (*Highlights stick out*) | Al activar un ítem de sidebar/menú con fondo pill + padding extra, su ícono y texto saltan hacia la derecha respecto a los ítems inactivos. | Usar margen horizontal negativo compensado (`margin-inline: -8px; padding-inline: 8px` o `-mx-2 px-2`) para que el fondo sobresalga mientras el eje del texto/ícono permanece inmóvil. | `Reflex` |
| **10** | **Armonizar colores semánticos al Design System** | Usar verdes/rojos por defecto de framework (`#22c55e`, `#ef4444`, `indigo-500`) que chocan visualmente con la paleta cálida o editorial de la marca. | "Mantén el significado, adapta el matiz": derivar los tokens `--color-success`, `--color-warning`, `--color-error` en luminosidad/temperatura coherente con el sistema de marca, garantizando WCAG AA. | `Reflex` |
| **11** | **Mantener el anillo de foco (`:focus-visible`)** | `outline: none` o `outline: 0` borra la orientación de usuarios de teclado; o bien el foco aparece con retardo/transición. | Mantener `:focus-visible` instantáneo (sin `transition` sobre `outline`), con contraste ≥ 3:1 contra fondo y elemento; en inputs usar `outline-offset` negativo o anillo consistente sin cambiar `border-width`. | `Floor` |
| **12** | **Cero desplazamiento horizontal** | URLs largas sin salto, tablas rígidas o `width: 100vw` hacen que la página "baile" horizontalmente en móvil. | Usar `overflow-x: clip` (preserva `position: sticky`, a diferencia de `hidden`), `width: 100%`, `min-width: 0` en hijos flex/grid y `overflow-wrap: break-word` en bloques de texto/enlaces. | `Floor` |
| **13** | **Sin texto delgado en tamaños pequeños** | `font-weight: 100`, `200` o `300` en textos `< 18px` vuelve los trazos frágiles e ilegibles en pantallas no-Retina o exteriores. | Peso mínimo **`400` (Regular)** para cualquier texto `< 18px`; reservar pesos `Light/Thin` exclusivamente para tipografía display grande (`≥ 32px`) con contraste holgado. | `Reflex` |
| **14** | **Urgencia en palabras e ícono (no solo rojo)** | Mostrar `"Vence 9 Ago"` pintado de rojo y botón genérico `"Pagar"` deja sin señal a personas con daltonismo o baja visión. | Expresar explícitamente la urgencia en texto + ícono + CTA específico: `"⚠ Vencido — Pagar ahora"` (cumple WCAG 1.4.1 *Use of Color*). | `Floor` |
| **15** | **Pantallas completas móviles en `100svh`** | Usar `100vh` (recorta contenido) o `100dvh` (provoca saltos bruscos de layout al aparecer/ocultarse la barra de direcciones móvil al hacer scroll). | Usar `min-height: 100vh; min-height: 100svh;` en héroes y vistas de pantalla completa para estabilidad total en móvil. | `Reflex` |
| **16** | **Sombras tintadas sobre superficies de color** | Una sombra gris/negra (`rgba(0, 0, 0, 0.2)`) sobre una superficie naranja, azul o amarilla se ve sucia y apagada. | Tintar la sombra con una versión más oscura y saturada del matiz subyacente (ej. en fondo naranja: `0 10px 24px oklch(35% 0.14 45 / 0.28)`). | `Reflex` |
| **17** | **Comillas colgantes (*Hanging quote marks*)** | La comilla de apertura `“` empuja la primera línea de una cita hacia la derecha rompiendo el borde izquierdo del párrafo. | Aplicar `hanging-punctuation: first;` (y fallback `text-indent: -0.45em;` en pull-quotes) para que todas las líneas de texto compartan el mismo eje vertical. | `Finish` |

---

## 3. Catálogo Anti-AI-Slop (Señales que Delatan UI Generada)

### 3.1 Superficie, Color y Composición
- **Gradientes cliché IA (`Floor`):** gradientes púrpura-a-azul, púrpura-a-rosa o cian neón sobre fondo oscuro, incluido `background-clip: text` decorativo sobre titulares.
- **Orbs, halos y ruido luminoso (`Reflex`):** manchas radiales difuminadas detrás de textos, brillos de neón sin desplazamiento (`0 0 24px color`) en modo oscuro, o blobs decorativos sin función comunicativa.
- **Doble contención (`Floor`):** tarjeta dentro de tarjeta (`.card .card`) o combinar simultáneamente un borde fino (`1px`) y una sombra suave muy ancha (`blur >= 24px`) sobre el mismo contenedor (`Finish`).
- **Emojis sustituyendo íconos UI (`Floor`):** usar `🚀`, `✨`, `⚡`, `🔥`, `💡` dentro de botones, navegación o títulos de tarjetas en lugar de una familia de íconos SVG coherente.
- **Reflejo de 3 tarjetas con ícono en moneda (`Reflex`):** tres columnas idénticas con un ícono dentro de un círculo/cuadrado coloreado encima de cada subtítulo como plantilla por defecto.
- **Eyebrows en mayúsculas con tracking excesivo (`Reflex`):** micro-etiquetas `≤ 15px` en `UPPERCASE` con `letter-spacing >= 0.08em` encima de cada encabezado (*"FEATURES"*, *"TRUSTED BY"*). Preferir encabezados que se anuncien solos o micro-etiquetas en *sentence case* sin tracking artificial.
- **Absolutos puros fuera de tokens (`Reflex`):** `#000000` y `#ffffff` dispersos en CSS sin tokenizar, o tonos por defecto de framework (`indigo-500`, `violet-600`, `slate-900`) sin cohesión de sistema.
- **Contenido oculto en reposo (`Floor`):** clases `.reveal` o `.fade-in` que declaran `opacity: 0` esperando a que un script JS las revele, sin prefijo `.js` ni `@starting-style` (si falla JS, la página queda en blanco).

### 3.2 Copy, Honestidad y Confianza
- **Prueba de intercambio (*The Swap Test*):** si un titular o subtítulo puede copiarse intacto en la página de un competidor sin cambiar una palabra (*"Software moderno que potencia tu negocio"*), es texto de relleno. Reescribir con sustantivos concretos, cifras reales y verbos de acción del producto.
- **Clichés y buzzwords IA (`Floor`):** *seamless, robust, empower, supercharge, elevate, effortless, unlock, unleash, next-generation, world-class, best-in-class, industry-leading, mission-critical, future-proof, game-changer*, aperturas de relleno (*"Built for the modern team"*, *"In today's landscape"*), placeholders (*Jane Doe, Acme, Nexus, Lorem ipsum*).
- **Puntuación de plantilla (`Floor`/`Reflex`):** flechas pegadas a CTAs genéricos (`Learn more →`, `Ver más →`), cadenas de metadatos saturadas de puntos medios (`A · B · C · D`), o guiones largos artificiales (`—`) abusivos.
- **Envío falso (*Fake Send*, `Floor`):** formularios que imprimen `"¡Enviado con éxito!"` o `"Gracias por suscribirte"` sin enviar realmente una petición a un endpoint ni advertir que es una vista demostrativa.
- **Métricas o testimonios inventados (`Floor`):** nunca inventar cifras (`"50,000+ equipos"`), citas ni logos de clientes que el usuario no haya provisto.

### 3.3 Acabado Tipográfico y Rendimiento Técnico (*Finish Checks*)
- `text-wrap: balance` en titulares (`h1–h3`) y `text-wrap: pretty` en párrafos largos para eliminar palabras huérfanas.
- Medida de lectura cómoda en prosa corrida: `max-width: 45ch` a `75ch` (ideal `65ch`), interlineado `1.5–1.65`.
- **Reserva de altura en mensajes de campo (`min-height: 1lh`):** el espacio bajo un input debe reservar 1 línea para que al aparecer el error no salte todo el formulario (cero CLS).
- **Imágenes y LCP (`Floor`):** toda `<img>` debe cargar sin error (`naturalWidth > 0`) y reservar proporción (`width`/`height` o `aspect-ratio`); **nunca** poner `loading="lazy"` en la imagen principal visible sobre el pliegue (LCP).
- **Oclusión de texto (`Floor`):** ningún texto legible debe quedar parcialmente cubierto por otro elemento opaco o caja superpuesta.

---

## 4. Contrato de Preservación en Remediación (`polish` / `restyle` / `full`)

Al aplicar mejoras UX sobre un proyecto existente, declarar siempre la profundidad de cambio aprobada por el usuario:

| Profundidad | Qué permanece intacto | Qué se modifica | Cuándo usar |
| --- | --- | --- | --- |
| **`polish`** *(por defecto)* | Layout, estructura de rutas y sistema visual del proyecto. | Solo defectos concretos, accesibilidad, estados, contrastes y tells anti-slop en su lugar. | Cuando el usuario pide corregir hallazgos puntuales o eliminar aspectos *vibe-coded* sin rediseñar. |
| **`restyle`** | Estructura de pantallas y layout principal. | Tokens de color/tipografía, radios, sombras, controles y consistencia entre vistas. | Cuando el proyecto carece de sistema visual coherente pero su arquitectura funciona. |
| **`full`** | Contenido real del usuario y todo el wiring funcional. | Layout, navegación, composición de pantallas y arquitectura de información (requiere plan archivo por archivo aprobado). | Cuando la auditoría detecta fallos estructurales graves de IA, flujos o jerarquía. |

### Regla *Kept-Wiring Integrity* (Obligatoria en cualquier profundidad)
Antes y después de aplicar cambios, verificar que permanecen intactos:
1. **Contenido real:** hechos, precios, fechas, textos legales, descargos y claims propios del negocio.
2. **Wiring funcional:** todos los `href`, rutas, `form`, campos (`name`, `id`, `type`), handlers, eventos de analítica, claves de `localStorage`/`sessionStorage`, endpoints de API y selectores de prueba (`data-testid`).
3. **Disciplina Lean:** reutilizar componentes y tokens existentes del proyecto antes de introducir nuevas abstracciones; preferir HTML/CSS nativo antes que agregar dependencias; verificar todos los consumidores con búsqueda global antes de editar una clase o componente compartido.
