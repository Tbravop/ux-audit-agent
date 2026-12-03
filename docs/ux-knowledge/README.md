# Base de Conocimiento UX/UI — `ux-audit-agent`

Referencia técnica autocontenida con los marcos metodológicos, heurísticas, patrones de interacción, reglas de arquitectura de información, accesibilidad, web semántica y métricas que sustentan las reglas y prompts de `ux-audit-agent`.

## Índice de módulos

| Archivo | Contenido principal | Módulos del proyecto donde aplica |
| --- | --- | --- |
| [heuristics-and-benchmark.md](./heuristics-and-benchmark.md) | 10 Heurísticas de Nielsen (cumplimiento/incumplimiento), escala de severidad 0–4, pautas complementarias (Pierotti/Xerox, Shneiderman), flujo de Evaluación Heurística y UX Benchmark (Estratégicos vs. Higiénicos, matriz binaria y 0–10). | `src/agent/uxPrompts.ts`, `src/agent/uxReasoningAgent.ts`, `src/reporters/` |
| [ia-cardsorting-and-flows.md](./ia-cardsorting-and-flows.md) | Arquitectura de Información (organización, taxonomía, rotulado, 3 niveles de navegación, búsqueda), Card Sorting y Tree Testing (tipos, muestras, matriz de similitud, dendrograma), Mapas de navegación, Wireframes, Wireflows y Partituras de Interacción (PiX). | `src/ia/navigationGraph.ts`, `src/ia/taxonomyExtractor.ts`, `src/reporters/cardSortExporter.ts` |
| [enterprise-patterns-visual-antipatterns.md](./enterprise-patterns-visual-antipatterns.md) | 6 categorías de *Interaction Design Patterns for Enterprises*, Leyes de la Gestalt y jerarquía visual, escala tipográfica, colorimetría 60-30-10, reglas de contraste WCAG y catálogo de antipatrones auditables de formularios, CTAs, modales, errores y navegación. | `src/analyzers/static/`, `src/analyzers/live/`, `src/agent/fixPlanner.ts` |
| [accessibility-semantic-web-and-metrics.md](./accessibility-semantic-web-and-metrics.md) | Web Semántica y Diseño Agéntico en 3 capas (HTML nativo, WAI-ARIA, Schema.org + árbol de accesibilidad), WCAG 2.0 AA, Diseño Inclusivo/Cognitivo (neurodivergencia, UDL) y Métricas UX (HEART, Goal-Signal-Metrics, NPS, CSAT, CES, KPIs, FOP y Customer Journey). | `src/analyzers/static/htmlAnalyzer.ts`, `src/analyzers/live/browserInspector.ts`, `src/agent/uxPrompts.ts` |
| [style-guides-responsive-and-usability-testing.md](./style-guides-responsive-and-usability-testing.md) | Guías de estilo web (5 elementos obligatorios, estados de componentes, grillas 12/4 cols, librerías y hand-off), Diseño Responsive y móvil (Mobile First, grillas fluidas, Thumb Zone, evitar modales y dependencia de `:hover`) y Tests de Usabilidad (modalidades, regla de 5–10 usuarios, guiones en escenarios, métricas y reporte en 7 secciones). | `src/analyzers/live/browserInspector.ts`, `src/agent/uxPrompts.ts`, `src/reporters/` |
| [data-visualization-analytics-and-strategy.md](./data-visualization-analytics-and-strategy.md) | Selección del gráfico correcto según tipo de dato (Pie, Barras/Pareto, Líneas, Histograma, Box Plot, Dispersión, Tablas), errores estadísticos/visuales/WCAG que invalidan un gráfico y auditoría estratégica de vistas/dashboards (FOP, objetivos/embudos de analítica, Customer Journey y Service Blueprint Frontstage/Backstage). | `src/agent/uxPrompts.ts`, `src/analyzers/live/browserInspector.ts`, `src/reporters/` |

## Principios transversales

1. **Diseño Centrado en el Usuario (DCU / UCD):** toda decisión debe equilibrar tres criterios base: metas de negocio, necesidades del usuario y estándares de desarrollo/accesibilidad.
2. **Los 5 planos de Jesse James Garrett:** Estrategia → Alcances → Estructura (IxD / AI) → Esqueleto (Interfaz / Navegación / Información) → Superficie (Diseño visual). Auditar primero estructura y esqueleto antes que estética superficial.
3. **Evidencia y trazabilidad:** cada hallazgo debe mapearse a un principio o criterio auditable (Nielsen, WCAG, Gestalt, Patrones Enterprise, AI/Card Sorting) y a una severidad explícita (0–4).
4. **Diseño proactivo y cero funcionalidad incompleta:** priorizar prevención de errores, flujos completos con estados (Cargando → Error → Vacío → Contenido) y validación con usuarios reales.
