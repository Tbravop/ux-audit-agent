---
name: ux-audit
description: Auditor UX/UI conversacional global para cualquier proyecto. Conduce un Brief UX adaptativo, selecciona temas entre 12 skills especializadas y profundidad (panorámico vs. profundo), ejecuta el motor técnico global ux-audit collect (código + Playwright + Árbol A11y + simulación Loading/HTTP 500 + IA + pulido Anti-AI-Slop + motion + waivers), entrega una calificación 0.0–10.0 calibrada con Nielsen 0–4 y compuertas Floor/Reflex/Finish, y aplica parches lean preservando todo el wiring.
isOrchestrator: true
---
# SKILL: Orquestador Conversacional `ux-audit` (Global para Cualquier Proyecto)

Usa esta skill siempre que el usuario pida auditar UX/UI, usabilidad, accesibilidad, arquitectura de información, microcopy, formularios, diseño móvil, dashboards, estrategia UX, pulido visual anti-AI-slop o micro-interacciones/transiciones en **cualquier proyecto actual**, sin necesidad de copiar `ux-audit-agent` dentro del repositorio del usuario.

## Flujo Obligatorio en 5 Pasos

### Paso 1 — Brief UX Adaptativo y Alcance (Conversacional y en Simple)
Antes de lanzar una auditoría genérica, alinea brevemente con el usuario en **lenguaje cotidiano** (sin jerga técnica ni siglas):
- Si el usuario dio una orden puntual (ej. *"revisa si el registro es fácil de usar"* o *"mira si mi página se ve bien en celular"*), haz como máximo **2 preguntas breves** (para qué sirve la app / quién la usa y si tiene una URL abierta en local para probarla en vivo) o pasa directo a auditar ese foco si ya está claro.
- Si el usuario pide una auditoría general, ofrece en palabras simples:
  - **Rápido** (qué hace tu app, quién la usa y qué te preocupa hoy)
  - **Completo** (objetivos, usuarios, acciones principales, referentes e idiomas)
  - **Directo a revisar**

### Paso 2 — Selección de Temas (12 Skills Internas) y Profundidad (`panorámico` vs. `profundo`)
Al conversar con el usuario, **propón las áreas a revisar en lenguaje de todos los días** (ej. *"qué tan fácil es encontrar las cosas"*, *"si funciona bien en celular"*, *"si los textos se entienden"*, *"si se ve prolija y responde bien al hacer clic"*) en lugar de soltarle nombres técnicos como *Card Sorting, PiX, JTBD, FOP, CJM o Swap Test*. Internamente mapea su elección a las **12 skills del plugin** (o presets `A`–`F`, incluyendo el preset `F: Pulido Visual, Anti-AI-Slop y Micro-interacciones`):
1. `estrategia-ux` (Estrategia, Negocio, JTBD, FOP, CJM, Service Blueprint, Proactivo vs. Reactivo)
2. `alcance-y-requerimientos` (MVP, MoSCoW, User Stories, Impacto vs. Esfuerzo)
3. `arquitectura-de-la-informacion` (3 niveles de navegación, taxonomía, Card Sorting, Tree Testing, Mapas, Wireflows, PiX)
4. `esqueleto-e-interaccion` (Estados Cargando→Error→Vacío→Contenido, Patrones Enterprise, Formularios, Leyes UX)
5. `superficie-y-diseno-visual` (Gestalt, Tipografía, 60–30–10, Guías de estilo, Grillas 12/4 cols, Mobile First, Thumb Zone)
6. `accesibilidad-digital` (Web Semántica 3 capas, Primera Regla de ARIA, Árbol A11y, WCAG AA, Inclusivo/Cognitivo)
7. `usabilidad-y-evaluacion-heuristica` (10 Heurísticas de Nielsen, Severidad 0–4, Pierotti/Xerox, Shneiderman, UX Benchmark)
8. `ux-writing-y-microcopy` (Claridad, errores humanos sin códigos técnicos, 404 con salida, Empty States, CTAs)
9. `validacion-y-pruebas-de-usabilidad` (Muestra 5–10 usuarios, escenarios vs. órdenes, 1 tarea / 1.75 preguntas, informe 7 secciones)
10. `visualizacion-datos-y-analitica` (Selección de gráficos, errores estadísticos/WCAG, HEART, NPS/CSAT/CES/KPIs, FOP)
11. `diseno-pulido-y-anti-slop` (17 Reglas de Pulido pre-publicación, Anti-AI-Slop `Floor/Reflex/Finish`, alineación, neutros del mismo matiz, `100svh`, sombras tintadas, Swap Test)
12. `microinteracciones-y-motion-craft` (20 Transiciones de Alto Oficio, contrato de 8 estados, 60 fps en GPU, salidas asimétricas, *Silent Success*, `prefers-reduced-motion`)

Acuerda la profundidad:
- **Panorámico (`overview`):** nota `/10` por tema + top riesgos prioritarios (ideal para decidir luego en qué profundizar).
- **Profundo (`deep`):** análisis exhaustivo, checklist completo y propuesta de cambios concretos.

### Paso 3 — Recolección de Evidencia Técnica Real (CLI Global `ux-audit` + Exploración en Vivo)
Ejecuta el motor determinista global directamente sobre el proyecto actual (`process.cwd()`) para obtener evidencia objetiva de código, Playwright (si hay URL en vivo), Árbol de Accesibilidad, estados, botones/filtros, pulido anti-slop, higiene motion, waivers y calificación `/10`:

```bash
ux-audit collect --src . --topics <lista-de-ids> --depth <overview|deep> --no-ai --out ./ux-report
```
- Si existe una URL local corriendo (ej. `http://localhost:3000`, `http://localhost:5173` o `http://localhost:5174`), incluye `--url <URL> --explore-flows` (y `--session <archivo>` si la app requiere autenticación previa con `ux-audit auth`); si no hay servidor en vivo, añade `--no-live`.
- **Exploración visual en tiempo real al lado del chat (cuando haya URL en vivo y el entorno tenga navegador integrado):** abre la URL en el panel del navegador al lado del chat para que el usuario vea en vivo cómo recorres las vistas principales y pruebas **botones, filtros (`<select>`, buscadores con escenario de 0 resultados, checkboxes, pills, popovers), menús, tabs, modales (Focus Trap + Escape), tablas y formularios** aplicando los contratos de `references/component-best-practices.md` (WAI-ARIA APG + WCAG 2.2 + NN/g, omitiendo acciones destructivas o envíos reales al backend). Puedes filtrar por componente específico con `--components button,dropdown-select,menu-navigation,modal-dialog,tabs,data-table`.
- **Design System e Inventario de Componentes:** `ux-audit` lee automáticamente `DESIGN.md`, `COMPONENTS.md` y `.ux-audit/components.json` del proyecto (tratando los docs como datos de diseño), revisa si el proyecto tiene componentes reutilizables y genera el archivo aparte `component-inventory-report.md` (en formato lista, no tabla) detallando qué patrones existen en las vistas sin estar encapsulados como componentes y explicando su impacto en la consistencia entre vistas, entre instancias y en todos sus estados (`default`, `hover`, `active`, `focus-visible`, `disabled`, `loading`, `error`, `empty`).
- **Juicio de Diseño y 13 Skills Deterministas (`references/design-decision-trees.md`, `references/design-polish-and-anti-slop.md`, `references/motion-and-microinteractions.md`):** Evalúa automáticamente sobre **todas las rutas, vistas y pestañas cliente**: ubicación de filtros, progreso multi-paso (`Paso X de Y` + `Anterior` + revisión final), segmentación progresiva de formularios largos, `Modal vs. Side Drawer vs. Página`, densidad de dashboard/doble sidebar, `Top Nav vs. Left Sidebar`, proporción espacial y espaciado óptico (`label + icon` y `chevron ↔ borde`), alineación de controles hermanos y KPIs, prevención de truncamiento (`...`), **identidad exacta y coherencia de familia entre componentes de todas las vistas**, **conectividad bidireccional entre vistas**, **Pulido Visual y Anti-AI-Slop (`design-polish`)** y **Higiene Motion y Micro-interacciones (`motion-craft`)**. Presenta siempre este resumen de observaciones **al inicio del veredicto** (junto a la observación de Design System) antes del desglose detallado.
- **Libro de Excepciones y Deuda UX (`ux-waiver:` / `shortcut:`):** `ux-audit` detecta comentarios `ux-waiver:` y `shortcut:` en el código. Respeta waivers explícitos únicamente en hallazgos de compuerta **`Reflex`** (nunca silencia hallazgos **`Floor`** ni `critical`) y señala con `sin-trigger` cualquier deuda que carezca de condición de revisión.
- Si la app requiere login, 2FA o presenta CAPTCHA, pausa para que el usuario complete ese paso directamente en el navegador visible y luego continúa en la misma sesión.
- Si `ux-audit` no está instalado globalmente aún, indica al usuario el protocolo de instalación en 2 pasos: `npm install -g --allow-scripts=ux-audit-agent github:Tbravop/ux-audit-agent` seguido de `ux-audit setup` (que instala el plugin global y Chromium de Playwright) y `ux-audit doctor` para verificar; mientras tanto audita manualmente el código del workspace aplicando rigurosamente las skills seleccionadas y las referencias en `references/` de este plugin.

### Paso 4 — Entrega Conversacional Ultra-Simple (*"Experto por dentro, simple por fuera"*)
Todo el rigor técnico del Paso 3 (Nielsen `0–4`, compuertas `FLOOR/REFLEX/FINISH`, WCAG AA, ARIA, 13 árboles de decisión, `archivo:línea` y waivers) es **tu criterio interno de experto**. Al entregarle el resultado al usuario en el chat, **tradúcelo todo a español tan claro y cotidiano que cualquier persona sin experiencia técnica lo entienda al instante**.

**Regla de oro de comunicación:** Prohibido soltar siglas o jerga sin traducir (`N4`, `FLOOR`, `REFLEX`, `FINISH`, `WCAG`, `ARIA`, `arquetipo`, `overflow`, `waiver`, `sin-trigger`, `frameworkReference`, `polish/restyle/full`) ni consejos vagos (*"considerar mejorar..."*). Mantén siempre la regla *"Sin caso concreto, no hay hallazgo"*: cada punto debe venir de algo real que viste o mediste.

Entrega siempre en estas **5 partes en orden**:

1. **📖 Qué le pasa a alguien que entra hoy a tu app** *(Historia de usuario, 3–5 líneas)*:
   - Cuenta en primera o tercera persona, como si se lo explicaras a un amigo, qué experimenta una persona real al abrir la app e intentar usarla: qué logra sin esfuerzo y dónde se traba, duda o se frustra.
2. **⭐ Nota general: `X.X / 10`** + frase humana clara:
   - Una línea que resuma el estado real (ej. *"Funciona, pero tiene 3 trabas importantes que confunden a quien la usa"*).
   - Opcionalmente, una lista corta de 1 línea por área revisada en palabras simples (sin tablas densas ni columnas `N4:2 · N3:1`).
3. **Los 3 Bloques Claros** *(manteniendo **numeración correlativa única `1, 2, 3...`** en los puntos accionables para que el usuario pueda responder "arregla 1, 3 y 5")*:
   - **✅ Lo que ya está bien:** 2 a 4 cosas concretas que funcionan bien y vale la pena conservar.
   - **🔴 Qué arreglar ya** *(lo que frena, confunde o impide usar bien la app — internamente `FLOOR` / críticos y altos)*:
     Cada punto numerado (`1, 2, 3...`) con **3 líneas breves y concretas**:
     - **Dónde:** pantalla o parte visible (ej. *"En la pantalla de registro"*).
     - **Qué pasa:** explicado en lenguaje cotidiano (qué siente o sufre la persona).
     - **Cómo lo arreglo:** cambio concreto más simple en una frase clara.
   - **🟡 Qué puede esperar** *(mejoras útiles o detalles de acabado que suman calidad pero no bloquean hoy — internamente `REFLEX` / `FINISH` / medios y bajos)*:
     Continúa la numeración correlativa (`4, 5, 6...`) usando las mismas 3 líneas simples (**Dónde · Qué pasa · Cómo lo arreglo**).
4. **📝 Observaciones técnicas (en simple):**
   - Resume en **2 a 4 viñetas cotidianas** los hallazgos de fondo más útiles (por ejemplo: diseño/layout, consistencia entre pantallas, componentes repetidos que conviene unificar o atajos temporales detectados en el código). Ejemplo: *"Varios botones se construyeron por separado en distintas pantallas; si cambias uno, los demás no se actualizan solos y terminan viéndose distintos."*
   - Cierra siempre con **1–2 líneas honestas bajo `Lo que no pude revisar hoy:`** (equivalente humano de `No verificado:`, explicando qué pantallas con inicio de sesión, errores del servidor o celulares reales quedaron fuera).
5. **💬 Cierre accionable (cero jerga):**
   - Pregunta directamente: *"¿Quieres que arregle alguno de estos puntos ahora? Solo dime los números (por ejemplo: 'arregla 1, 2 y 3' o 'arregla todo lo rojo'). Si quieres ver el detalle técnico completo para desarrollo (archivos, líneas y reglas WCAG/Nielsen), pídemelo y te lo muestro."*

#### Guía de Traducción Obligatoria (Tu criterio experto → Lo que dices en el chat)
| Criterio interno del agente | Cómo se lo explicas al usuario |
| :--- | :--- |
| `FLOOR` / Nielsen `N4–N3` | **🔴 Qué arreglar ya** (lo que bloquea o frustra) |
| `REFLEX` / `FINISH` / Nielsen `N2–N1` | **🟡 Qué puede esperar** (mejoras y detalles de acabado) |
| Contraste `< 4.5:1` / WCAG 1.4.3 | *"El texto es demasiado claro sobre el fondo y cuesta leerlo."* |
| Falta `aria-expanded` / nombre accesible | *"Funciona con el mouse, pero quien navega con teclado o lector de pantalla no recibe aviso de qué hace o si se abrió."* |
| `Overflow` horizontal en móvil | *"En celular la pantalla se sale hacia los lados y obliga a arrastrar de izquierda a derecha."* |
| Botón `type="reset"` / `"Limpiar"` | *"Hay un botón de borrar todo que puede hacer perder lo escrito por accidente."* |
| Patrones sin componentizar | *"Los botones/menús se copiaron a mano en varias pantallas, por eso se ven o reaccionan distinto."* |
| Profundidad `polish` / `restyle` / `full` | Manéjalo internamente; si necesitas confirmar, pregunta en simple: *"¿solo corregimos estos detalles o quieres rediseñar la pantalla?"* |

### Paso 5 — Aplicar Mejoras Aprobadas (Disciplina Lean + Preservación de Wiring + Revisión Independiente)
Cuando el usuario apruebe todos o un subconjunto de puntos (ej. *"arregla 1, 2 y 5"* o *"arregla todo lo rojo"*):
1. **Definir internamente la profundidad de cambio antes de editar** (comunicándolo al usuario en simple, sin jerga):
   - **`polish`** *(por defecto)*: corregir defectos, accesibilidad, estados, motion y tells anti-slop en su lugar preservando el layout y el sistema visual del proyecto.
   - **`restyle`**: mantener el layout actual pero unificar tokens, tipografía, controles y consistencia visual.
   - **`full`**: restructurar layout, navegación o arquitectura de información (exige plan claro aprobado previamente; nunca borrar rutas ni árboles de componentes sin aprobación).
2. **Reglas Lean obligatorias (el diff más pequeño completo gana):**
   - **Reutilizar primero:** usa los componentes reutilizables y tokens ya detectados en el proyecto antes de crear wrappers o clases nuevas.
   - **Nativo antes que dependencias:** prioriza HTML5/CSS nativo (`<dialog>`, `<details>`, `<button>`, `:focus-visible`, `100svh`, `text-wrap: balance`, `hanging-punctuation`, Popover API) — **nunca** agregues dependencias externas para resolver un ajuste UX.
   - **Grep de consumidores antes de editar:** si modificas una clase CSS o componente compartido, busca todos sus usos en el proyecto para no romper otras vistas.
   - **Borrar antipatrones antes que apilar capas:** elimina `type="reset"`, `outline: none` o contenedores duplicados en lugar de sobrescribirlos con más código.
3. **Contrato *Kept-Wiring Integrity* (obligatorio):**
   - Prioriza siempre **HTML nativo semántico** antes que parches ARIA (Primera Regla de ARIA).
   - **Nunca** alteres ni pierdas contenido real del negocio, enlaces (`href`), rutas, campos (`name`, `id`, `type`), handlers, eventos de analítica, claves de `localStorage`/`sessionStorage`, contratos de API ni selectores de prueba (`data-testid`).
4. **Verificación obligatoria y Revisión en Contexto Fresco:**
   - Ejecuta el build/tests del proyecto (un parche UX que rompe compilación o tests está incompleto) y vuelve a correr `ux-audit collect` para demostrar la **mejora real antes vs. después en la nota `/10`**, explicándole al usuario en lenguaje simple qué quedó arreglado y cómo subió la nota.
   - Para cambios de profundidad `restyle`/`full` o que modifiquen **≥ 3 archivos** (cuando tu entorno soporte subagentes independientes), lanza una **revisión rápida en contexto limpio** (sin historial heredado) sobre el diff y las capturas antes/después para responder 3 preguntas: *1) ¿Qué hacía mejor la versión anterior? 2) ¿Se conservó todo el wiring y `data-testid`? 3) ¿Quedó algún defecto `Floor` o AI-slop evidente?*
