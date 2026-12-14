# Reglas de Ingeniería y Auditoría UX — `ux-audit-agent`

Este workspace desarrolla un agente CLI híbrido y 100 % portable de auditoría UX/UI y Arquitectura de Información. Todas las reglas, prompts, analizadores y reportes deben basarse en la base de conocimiento local en `docs/ux-knowledge/` (sin dependencias externas).

## Base de conocimiento local (consultar bajo demanda)

Antes de ampliar reglas deterministas, checklists, prompts (`src/agent/uxPrompts.ts`), extracción de IA (`src/ia/`) o reportes (`src/reporters/`), consulta el módulo correspondiente en `docs/ux-knowledge/`:

- `docs/ux-knowledge/heuristics-and-benchmark.md`: 10 Heurísticas de Nielsen, escala de severidad 0–4, checklist Pierotti/Xerox, Shneiderman, Evaluación Heurística y UX Benchmark (Estratégicos vs. Higiénicos).
- `docs/ux-knowledge/ia-cardsorting-and-flows.md`: Arquitectura de Información (3 niveles de navegación, taxonomía, búsqueda), Card Sorting y Tree Testing (muestras, matriz de similitud, dendrograma), Mapas de navegación, Wireframes, Wireflows y PiX.
- `docs/ux-knowledge/enterprise-patterns-visual-antipatterns.md`: 6 categorías de patrones Enterprise, Leyes de la Gestalt, tipografía, color 60-30-10, contraste WCAG y catálogo de antipatrones UI/formularios.
- `docs/ux-knowledge/accessibility-semantic-web-and-metrics.md`: Web Semántica y Diseño Agéntico en 3 capas (HTML nativo, WAI-ARIA, Schema.org + árbol de accesibilidad), WCAG 2.0 AA, accesibilidad cognitiva/inclusiva y métricas UX (HEART, NPS, CSAT, CES, KPIs, FOP).
- `docs/ux-knowledge/style-guides-responsive-and-usability-testing.md`: Guías de estilo (5 elementos obligatorios, estados de controles, grillas 12/4 cols y hand-off), Diseño Responsive/Móvil (Mobile First, Thumb Zone, evitar modales y acciones solo `:hover`) y Tests de Usabilidad (modalidades, 5–10 usuarios, escenarios, métricas y estructura de informe).
- `docs/ux-knowledge/data-visualization-analytics-and-strategy.md`: Selección del gráfico correcto por tipo de dato, errores visuales/estadísticos/WCAG que invalidan gráficos y auditoría estratégica de vistas/dashboards (FOP, embudos, CJM y Service Blueprint).
- `docs/ux-knowledge/design-polish-and-anti-slop.md`: Las 17 Reglas de Pulido Pre-Publicación (alineación, meta/OG, 60 fps, neutros del mismo matiz, botones en 1 línea, eased gradients, slashed zeros, opacidad grupal, highlights con margen negativo, tokens del Design System, focus ring, cero scroll horizontal, pesos legibles, urgencia textual, `100svh`, sombras tintadas, comillas colgantes), catálogo Anti-AI-Slop (`Floor/Reflex/Finish`) y contrato de preservación (`polish`/`restyle`/`full` + Kept-Wiring).
- `docs/ux-knowledge/motion-and-microinteractions.md`: Catálogo de 20 Transiciones de Alto Oficio, contrato de los 8 estados interactivos, tokens de duración/easing asimétricos, presupuesto de motion, *Silent Success*, 60 fps en GPU y accesibilidad `prefers-reduced-motion`.

## Estándares obligatorios del auditor UX

1. **Priorizar estructura y experiencia sobre estética:** auditar en orden de impacto (estados de interfaz `Cargando → Error → Vacío → Contenido`, prevención/recuperación de errores, arquitectura de información, accesibilidad/semántica y luego jerarquía visual).
2. **Severidad calibrada (Nielsen 0–4 → esquema del proyecto):**
   - `critical` = 4 (catástrofe / bloqueo de flujo o abandono)
   - `high` = 3 (problema mayor de usabilidad / prioridad alta)
   - `medium` = 2 (problema menor / baja prioridad)
   - `low` = 1 (estético / pulido)
3. **Antipatrones obligatorios a detectar:**
   - Botón `"Limpiar"` / `type="reset"` en formularios web.
   - Campos sin `<label>` que dependen solo de `placeholder`, o campos sensibles sin justificación.
   - Controles interactivos hechos con `<div>`/`<span>` + `onclick` en lugar de `<button>`/`<a>` semántico.
   - Botones de solo ícono sin nombre accesible y estados dinámicos visuales sin `aria-expanded` / `aria-current` / `aria-pressed`.
   - Mensajes de error con códigos técnicos crípticos o sin instrucción clara de recuperación, y páginas 404 sin retorno.
   - Navegación principal sin indicador visual y semántico de la sección activa.
   - Información o enlaces comunicados únicamente mediante color, contraste bajo (`< 4.5:1` texto normal / `< 3:1` texto grande) o texto claro sobre fondo blanco.
   - Abuso de modales para errores/éxitos inline, modales bloqueantes en móvil o botones de confirmación ambiguos.
   - Acciones o contenido clave ocultos exclusivamente bajo `:hover` (inaccesibles en pantallas táctiles) o desbordamiento horizontal en móvil.
   - Gráficos inválidos o engañosos (pie charts que no suman 100 % o con exceso de segmentos, escalas desproporcionadas, ejes sin unidades, cifras absolutas sin normalizar, series diferenciadas solo por color o gráficos complejos sin alternativa textual) y métricas sin trazabilidad a objetivos/etapa del usuario.
4. **Web semántica primero (Primera regla de ARIA):** recomendar siempre HTML nativo semántico antes que parches ARIA, y validar el árbol de accesibilidad (rol, nombre accesible y estado) en inspecciones con Playwright.
5. **Evidencia verificable, disciplina Lean y parches seguros:** aplicar la regla *"Sin caso concreto, no hay hallazgo"* con numeración `1..N`, compuerta (`Floor`/`Reflex`/`Finish`) y cierre `No verificado:`. En parches de código, aplicar el diff mínimo completo (reutilizar componentes/tokens del proyecto, HTML/CSS nativo sin nuevas dependencias, verificar consumidores) y preservar intactos atributos de prueba (`data-testid`), claves de storage, eventos de analítica, enlaces, formularios y contratos de API. Los waivers (`ux-waiver:` / `shortcut:`) solo pueden dispensar hallazgos `Reflex`/`Finish`, nunca bloqueos `Floor`.
6. **Portabilidad total:** mantener todo el conocimiento, reglas, skills y `AGENTS.md` autocontenidos dentro del repositorio para que cualquier usuario o equipo pueda ejecutar `ux-audit-agent` sin servicios ni credenciales adicionales fuera de `GEMINI_API_KEY` (opcional en modo `scan`).
