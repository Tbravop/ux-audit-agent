# UX Audit Agent (v2.5)

Agente **conversacional, modular y 100 % portable** de auditoría UX/UI y Arquitectura de Información. Combina **12 skills UX embebidas** (incluyendo **Pulido Visual / Anti-AI-Slop** y **Micro-interacciones / Motion Craft**), **13 Skills Deterministas de Juicio de Diseño** (cobertura exhaustiva de rutas y pestañas cliente, conectividad bidireccional entre vistas del proyecto, identidad exacta y coherencia de familia entre componentes de todas las vistas, ubicación de filtros, progreso `Paso X de Y`, división paulatina de formularios, Modal vs. Drawer vs. Página, densidad/doble sidebar, Top Nav vs. Left Sidebar, proporción/espaciado `label + icon`, alineación de controles/KPIs, prevención de truncamiento, pulido visual anti-slop e higiene motion 60 fps), **Motor de Mejores Prácticas por Componente UI** (WAI-ARIA APG + WCAG 2.2 + NN/g), compuertas **Floor / Reflex / Finish**, libro de deuda/excepciones (`ux-waiver:` / `shortcut:`), base de conocimiento local en `docs/ux-knowledge/`, **análisis estático de código**, **exploración en vivo con Playwright** y **razonamiento multimodal con Gemini (`@google/genai`)**.

---

## Protocolo de Instalación en Otros Equipos (Windows / macOS / Linux)

**Requisito único previo:** Node.js `>= 20.0.0`.

### Instalación Rápida en 2 Pasos (sin clonar el repositorio)

```bash
# Paso 1: Instalar el CLI global desde GitHub
npm install -g --allow-scripts=ux-audit-agent github:Tbravop/ux-audit-agent

# Paso 2: Ejecutar el protocolo de configuración (Plugin Global + Playwright Chromium)
ux-audit setup

# Verificar que el equipo quedó 100 % listo:
ux-audit doctor
```

### Alternativa desde Repositorio Clonado

```bash
git clone https://github.com/Tbravop/ux-audit-agent.git
cd ux-audit-agent
npm install
npm run build
npm install -g .
ux-audit setup
```

### Cómo actualizar un equipo ya instalado

```bash
npm install -g --allow-scripts=ux-audit-agent github:Tbravop/ux-audit-agent
ux-audit setup
```

---

## Cómo "llamarlo" desde CUALQUIER proyecto (sin copiar la carpeta)

### Opción 1 — Plugin Global de Antigravity (audita y aplica cambios directo desde el chat)
Tras completar los 2 pasos de instalación, abre **cualquier proyecto** en Antigravity (sin copiar `ux-audit-agent` adentro) y escribe en el chat:
> *"Audita UX de este proyecto en modo panorámico, puntúalo sobre 10 y aplica las mejoras que yo apruebe."*

El agente activará el plugin global `ux-audit-agent`, ejecutará `ux-audit collect --src .` para obtener evidencia técnica real (código + Playwright + Árbol A11y + nota `/10`), te presentará el veredicto priorizado y **editará directamente los archivos de tu proyecto** tras tu aprobación.

### Opción 2 — CLI Global en la terminal de cualquier proyecto
Tras instalar globalmente (`npm install -g github:Tbravop/ux-audit-agent`), párate en la carpeta de cualquier proyecto y ejecuta:

```bash
ux-audit
```

El agente detectará automáticamente el proyecto en la carpeta actual (`.`), iniciará el **Brief UX adaptativo**, te dejará elegir los **temas** y la **profundidad** (*Panorámico* vs. *Profundo*), entregará la calificación **`0.0 – 10.0`** y te permitirá seguir conversando (`/profundizar`, `/skills`, `/score`, `/apply`, `/export`).

---

## Cómo funciona la evaluación conversacional

1. **Contexto y artefacto:** auto-detecta el proyecto actual (`.`) o permite indicar ruta, URL en vivo o una idea/flujo sin código.
2. **Brief UX adaptativo:** *Brief Express* (3 preguntas rápidas), *Brief Completo* (Proyecto, Público Objetivo y Contenidos/Estilo) o saltar directo a temas.
3. **Selección de temas y profundidad:** sugiere los temas más pertinentes entre las **12 disciplinas UX** (o presets `A`–`F`, incluyendo el preset `F: Pulido Visual, Anti-AI-Slop y Micro-interacciones`) y permite elegir **Panorámico** (resumen ejecutivo + nota `/10` + top riesgos) o **Profundo** (análisis exhaustivo + checklist + parches).
4. **Calificación calibrada `0.0 – 10.0`:** cada tema seleccionado recibe su nota `/10` calibrada con severidad **Nielsen `0–4`** y compuerta **`Floor / Reflex / Finish`**, hallazgos numerados `1..N` con evidencia concreta, cierre `No verificado:` y **Nota Global `/10`**.
5. **Asistencia continua y remediación lean:** profundiza en cualquier tema con `/profundizar <tema>`, consulta las 12 skills en cualquier momento o aplica parches mínimos preservando el wiring con `/apply` (o directo desde el chat en modo `polish`, `restyle` o `full`).

## Las 12 Skills UX Embebidas (`skills/`)

1. `estrategia-ux` — Estrategia UX, Negocio, FOP, CJM, Service Blueprint y Madurez Proactiva/DesignOps
2. `alcance-y-requerimientos` — Alcance, MVP, MoSCoW, User Stories e Impacto vs. Esfuerzo
3. `arquitectura-de-la-informacion` — 3 niveles de navegación, taxonomía, Card Sorting, Tree Testing, Mapas, Wireflows y PiX
4. `esqueleto-e-interaccion` — Patrones Enterprise (6 categorías), orden `Cargando→Error→Vacío→Contenido`, formularios y Leyes UX
5. `superficie-y-diseno-visual` — Gestalt, tipografía, color 60–30–10, guías de estilo (5 elementos), grillas 12/4 cols, Mobile First y Thumb Zone
6. `accesibilidad-digital` — Web Semántica en 3 capas (HTML nativo, WAI-ARIA, Schema.org), Primera Regla de ARIA, árbol A11y y WCAG AA
7. `usabilidad-y-evaluacion-heuristica` — 10 Heurísticas de Nielsen, severidad `0–4`, Pierotti/Xerox, Shneiderman y UX Benchmark
8. `ux-writing-y-microcopy` — Microcopy orientado a la acción, errores humanos sin códigos técnicos, 404 con retorno y Empty States
9. `validacion-y-pruebas-de-usabilidad` — Regla 5–10 usuarios, modalidades, proporción 1 tarea / 1.75 preguntas, escenarios y reporte en 7 secciones
10. `visualizacion-datos-y-analitica` — Selección de gráficos por tipo de dato, validación estadística/WCAG, HEART, NPS/CSAT/CES/KPIs y FOP
11. `diseno-pulido-y-anti-slop` — Las 17 Reglas de Pulido Pre-Publicación, catálogo Anti-AI-Slop (`Floor/Reflex/Finish`), alineación, neutros de un solo matiz, `100svh`, sombras tintadas y *Swap Test*
12. `microinteracciones-y-motion-craft` — Las 20 Transiciones de Alto Oficio, contrato de 8 estados interactivos, 60 fps en GPU, salidas asimétricas, *Silent Success* y `prefers-reduced-motion`

*(Incluye además la skill orquestadora `skills/ux-audit/SKILL.md` para el Plugin Global de Antigravity y el adaptador portable `AGENTS.md` en raíz.)*

## Configuración Opcional de Gemini

Para habilitar el diálogo libre y el razonamiento multimodal en el CLI independiente, crea un archivo `.env` basado en `.env.example` (sin `GEMINI_API_KEY` funciona igualmente en modo determinista con reglas, Playwright y las 12 skills locales):

```env
GEMINI_API_KEY=tu_api_key_de_google_ai_studio
GEMINI_MODEL=gemini-2.5-flash
```

## Comandos del CLI

```bash
# 1. Sesión conversacional UX (auto-detecta el proyecto actual)
ux-audit
ux-audit --src ./mi-app --url http://localhost:5173 --headed

# 2. Guardar sesión autenticada en navegador visible (para apps con login/SSO)
ux-audit auth --url http://localhost:5173/Login

# 3. Exploración interactiva en tiempo real (navegador visible + botones/filtros/componentes APG + nota /10)
ux-audit explore --url http://localhost:5174 --src ./mi-app --routes /Shipping,/Proyectos
# Focalizar auditoría en componentes específicos:
ux-audit explore --url http://localhost:5174 --src ./mi-app --components button,dropdown-select,menu-navigation,modal-dialog,tabs,data-table
# Modo oculto (CI/scripts):
ux-audit explore --url http://localhost:5174 --headless --no-ai

# 4. Recolección técnica en JSON (usada por el Plugin Global de Antigravity)
ux-audit collect --src . --topics accesibilidad-digital,esqueleto-e-interaccion --depth overview --no-ai
ux-audit collect --src . --url http://localhost:5173 --headed --explore-flows --no-ai

# 5. Revisar diffs y aplicar parches desde un ux-fix-plan.json
ux-audit apply --plan ./ux-report/ux-fix-plan.json
ux-audit apply --plan ./ux-report/ux-fix-plan.json --dry-run
```

## Personalización por Proyecto / Design System

`ux-audit` adapta automáticamente la auditoría al sistema de diseño de tu proyecto:
- Lee `DESIGN.md` y `COMPONENTS.md` en la raíz del proyecto como referencia de diseño.
- Respeta reglas y umbrales personalizados si existe `.ux-audit/components.json` (o `ux-audit.components.json`).
- Revisa si el proyecto cuenta con componentes reutilizables y genera un archivo dedicado (`component-inventory-report.md`) en formato lista detallando qué patrones UI existen en las vistas sin estar encapsulados como componentes y cómo eso impacta la consistencia entre vistas, entre instancias y en todos sus estados.

## Entregables generados

- `ux-audit-report.md` — Reporte UX con veredicto `/10`, severidad Nielsen `0–4`, matriz de estados, árbol A11y y diagramas Mermaid.
- `ux-audit-report.html` — Dashboard visual interactivo con tarjetas `/10`, filtros por severidad/tema, capturas y Mermaid.
- `component-inventory-report.md` — Inventario de componentes reutilizables encontrados, lista de patrones sin componentizar y observación de consistencia y estados.
- `ux-audit-data.json` — Datos estructurados validados con Zod.
- `card-sorting-deck.csv` — Mazo de tarjetas listo para validación con usuarios reales.
- `ux-fix-plan.json` — Propuestas seguras de código listas para revisar con `/apply` o `ux-audit apply`.
