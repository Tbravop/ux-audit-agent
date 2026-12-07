---
name: ux-audit
description: Auditor UX/UI conversacional global para cualquier proyecto. Conduce un Brief UX adaptativo, selecciona temas y profundidad (panorámico vs. profundo), ejecuta el motor técnico global ux-audit collect (código + Playwright + Árbol A11y + simulación Loading/HTTP 500 + IA), entrega una calificación 0.0–10.0 calibrada con Nielsen 0–4 y aplica directamente en el proyecto las mejoras que el usuario apruebe.
isOrchestrator: true
---
# SKILL: Orquestador Conversacional `ux-audit` (Global para Cualquier Proyecto)

Usa esta skill whenever el usuario pida auditar UX/UI, usabilidad, accesibilidad, arquitectura de información, microcopy, formularios, diseño móvil, dashboards o estrategia UX en **cualquier proyecto actual**, sin necesidad de copiar `ux-audit-agent` dentro del repositorio del usuario.

## Flujo Obligatorio en 5 Pasos

### Paso 1 — Brief UX Adaptativo y Alcance (Conversacional)
Antes de lanzar una auditoría genérica, alinea brevemente con el usuario según lo que ya dijo:
- Si el usuario dio una orden puntual (ej. *"audita accesibilidad del checkout"*), haz como máximo **2 preguntas breves** (*Brief Express*: tipo de producto/usuario y si hay URL corriendo en local para Playwright) o pasa directo a auditar ese foco si ya está claro.
- Si el usuario pide una auditoría general o estratégica, ofrece brevemente:
  - **Brief Express** (objetivo, público clave, dolor principal)
  - **Brief Completo** (1. Proyecto/objetivos/problemas/métricas de éxito/referentes · 2. Público y acciones clave en verbos · 3. Contenidos/manual de estilo/mantenimiento/idiomas)
  - **Directo a temas**

### Paso 2 — Selección de Temas (10 Skills) y Profundidad (`panorámico` vs. `profundo`)
Propón los temas más pertinentes (en lugar de evaluar todo a ciegas) entre las **10 skills del plugin**:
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

Acuerda la profundidad:
- **Panorámico (`overview`):** nota `/10` por tema + top 3 riesgos prioritarios (ideal para decidir luego en qué profundizar).
- **Profundo (`deep`):** análisis exhaustivo, checklist completo y propuesta de cambios concretos.

### Paso 3 — Recolección de Evidencia Técnica Real (CLI Global `ux-audit` + Exploración en Vivo)
Ejecuta el motor determinista global directamente sobre el proyecto actual (`process.cwd()`) para obtener evidencia objetiva de código, Playwright (si hay URL en vivo), Árbol de Accesibilidad, estados, botones/filtros y calificación `/10`:

```bash
ux-audit collect --src . --topics <lista-de-ids> --depth <overview|deep> --no-ai --out ./ux-report
```
- Si existe una URL local corriendo (ej. `http://localhost:3000`, `http://localhost:5173` o `http://localhost:5174`), incluye `--url <URL> --explore-flows` (y `--session <archivo>` si la app requiere autenticación previa con `ux-audit auth`); si no hay servidor en vivo, añade `--no-live`.
- **Exploración visual en tiempo real al lado del chat (cuando haya URL en vivo y el entorno tenga navegador integrado):** abre la URL en el panel del navegador al lado del chat para que el usuario vea en vivo cómo recorres las vistas principales y pruebas **botones, filtros (`<select>`, buscadores con escenario de 0 resultados, checkboxes, pills, popovers), menús, tabs, modales (Focus Trap + Escape), tablas y formularios** aplicando los contratos de `docs/ux-knowledge/component-best-practices.md` (WAI-ARIA APG + WCAG 2.2 + NN/g, omitiendo acciones destructivas o envíos reales al backend). Puedes filtrar por componente específico con `--components button,dropdown-select,menu-navigation,modal-dialog,tabs,data-table`.
- **Design System e Inventario de Componentes:** `ux-audit` lee automáticamente `DESIGN.md`, `COMPONENTS.md` y `.ux-audit/components.json` del proyecto (tratando los docs como datos de diseño), revisa si el proyecto tiene componentes reutilizables y genera el archivo aparte `component-inventory-report.md` (en formato lista, no tabla) detallando qué patrones existen en las vistas sin estar encapsulados como componentes y explicando su impacto en la consistencia entre vistas, entre instancias y en todos sus estados (`default`, `hover`, `active`, `focus-visible`, `disabled`, `loading`, `error`, `empty`).
- **Juicio de Diseño y 11 Skills Deterministas (`references/design-decision-trees.md`):** Evalúa automáticamente sobre **todas las rutas, vistas y pestañas cliente** (sembrando todas las rutas estáticas + SPA y sub-vistas en tabs como `Tablero` ↔ `Tickets`): ubicación de filtros (`Top Bar` vs. `Left Sidebar` vs. `Drawer`), progreso en flujos multi-paso/creación (`Paso X de Y` + `Anterior` + revisión final), segmentación progresiva de formularios largos, `Modal vs. Side Drawer vs. Página`, densidad de dashboard/doble sidebar, `Top Nav vs. Left Sidebar`, proporción espacial y espaciado óptico (`label + icon` y `chevron ↔ borde`), alineación de controles hermanos y KPIs, prevención de truncamiento (`...`), **identidad exacta y coherencia de familia entre componentes de todas las vistas** y **conectividad bidireccional (verificar que exista forma de viajar de una vista a otra dentro del mismo proyecto)**. Presenta siempre este resumen de observaciones **al inicio del veredicto** (junto a la observación de Design System) antes del desglose detallado.
- Si la app requiere login, 2FA o presenta CAPTCHA, pausa para que el usuario complete ese paso directamente en el navegador visible y luego continúa en la misma sesión.
- Si `ux-audit` no está instalado globalmente aún, indica al usuario el protocolo de instalación en 2 pasos: `npm install -g --allow-scripts=ux-audit-agent github:Tbravop/ux-audit-agent` seguido de `ux-audit setup` (que instala el plugin global y Chromium de Playwright) y `ux-audit doctor` para verificar; mientras tanto audita manualmente el código del workspace aplicando rigurosamente las skills seleccionadas y las referencias en `references/` de este plugin.

### Paso 4 — Veredicto Puntuado (`0.0 – 10.0`) y Priorización
Presenta al usuario en español claro y directo:
1. **Tabla de Calificación `/10`** por cada tema evaluado (con profundidad, banda `0–3.9 Crítico · 4–5.9 Insuficiente · 6–7.9 Aprobado · 8–9.4 Sólido · 9.5–10 Referente` y fundamento breve) + **Nota Global `/10`**.
2. **Hallazgos priorizados por severidad Nielsen `4 → 1`** (`N4 Crítico`, `N3 Alto`, `N2 Medio`, `N1 Bajo`), citando archivo/línea/evidencia y el principio aplicable.
3. **Plan de Acción (Impacto vs. Esfuerzo):** *Quick Wins* vs. *Proyectos Mayores*.
4. Ofrece explícitamente: *"¿En qué tema quieres profundizar o qué mejoras quieres que aplique directamente sobre el código del proyecto?"*

### Paso 5 — Aplicar las Mejoras Aprobadas Directamente en el Proyecto
Cuando el usuario apruebe todo o un subconjunto de mejoras:
1. Aplica los cambios directamente sobre los archivos del proyecto actual (HTML, JSX/TSX, Vue, Angular, Svelte, CSS) usando tus herramientas de edición.
2. **Reglas de seguridad obligatorias en parches:**
   - Prioriza siempre **HTML nativo semántico** antes que parches ARIA (Primera Regla de ARIA).
   - **Nunca** renombres ni rompas atributos de prueba (`data-testid`), claves de `localStorage`/`sessionStorage`, eventos de analítica ni contratos de API.
3. Verifica que el proyecto sigue compilando y pasando sus pruebas, y vuelve a correr `ux-audit collect` para mostrar la **mejora antes vs. después en la nota `/10`**.
