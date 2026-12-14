# AGENTS.md — Instrucciones Portables de `ux-audit-agent` (v2.5.0)

Adaptador delgado y 100 % portable para cualquier agente compatible con `AGENTS.md` (Antigravity, Claude Code, Codex, Cursor, Windsurf, Cline, Goose, Jules, Zed, Gemini CLI). La fuente única de verdad vive en `skills/*/SKILL.md` y `docs/ux-knowledge/`.

## Arquitectura de Conocimiento y Skills

- **Orquestador conversacional:** `skills/ux-audit/SKILL.md` (flujo obligatorio de 5 pasos: Brief adaptativo → Selección de temas entre 12 skills → Evidencia técnica `ux-audit collect` + Playwright + waivers → Entrega conversacional ultra-simple: historia de usuario + nota `0.0–10.0` + 3 bloques `✅ Lo que ya está bien` / `🔴 Qué arreglar ya` / `🟡 Qué puede esperar` numerados `1..N` + observaciones técnicas en simple → Remediación lean).
- **12 Skills UX especializadas (`skills/`):**
  1. `estrategia-ux` · 2. `alcance-y-requerimientos` · 3. `arquitectura-de-la-informacion` · 4. `esqueleto-e-interaccion` · 5. `superficie-y-diseno-visual` · 6. `accesibilidad-digital` · 7. `usabilidad-y-evaluacion-heuristica` · 8. `ux-writing-y-microcopy` · 9. `validacion-y-pruebas-de-usabilidad` · 10. `visualizacion-datos-y-analitica` · 11. `diseno-pulido-y-anti-slop` · 12. `microinteracciones-y-motion-craft`.
- **13 Skills Deterministas de Juicio de Diseño (`src/analyzers/decisions/skills/`):** ubicación de filtros, progreso multi-paso, formularios progresivos, Modal vs. Drawer, densidad dashboard, Top Nav vs. Left Sidebar, proporción/espaciado, alineación de pares/KPIs, prevención de truncamiento, consistencia entre vistas/tabs, conectividad bidireccional, pulido visual anti-slop (`design-polish`) e higiene motion (`motion-craft`).
- **Base de conocimiento local (`docs/ux-knowledge/`):** autocontenida, sin dependencias externas.

## Reglas Obligatorias de Auditoría y Remediación

1. **Orden de impacto:** Estrategia/Alcance → Estados (`Cargando → Error → Vacío → Contenido`) → Prevención/recuperación de errores → Arquitectura de Información → Web Semántica y Accesibilidad (Primera Regla de ARIA) → Jerarquía Visual, Pulido Anti-AI-Slop y Motion Craft.
2. **Experto por dentro, ultra-simple por fuera (*"Sin caso concreto, no hay hallazgo"*):** internamente cada hallazgo exige evidencia real (`archivo:línea` o ruta/selector/viewport), severidad **Nielsen `N1–N4`** + compuerta (**`FLOOR`** bloqueante · **`REFLEX`** hábito IA dispensable · **`FINISH`** acabado artesanal); pero **en el chat con el usuario** se entrega sin jerga ni siglas sin traducir: historia de usuario → nota `/10` → 3 bloques (`✅ Lo que ya está bien`, `🔴 Qué arreglar ya`, `🟡 Qué puede esperar` con numeración `1..N` y formato *Dónde · Qué pasa · Cómo lo arreglo*) → **Observaciones técnicas (en simple)** + cierre honesto de lo que no se pudo revisar. El detalle técnico crudo se entrega solo si el usuario lo pide.
3. **Excepciones (`ux-waiver:` / `shortcut:`):** los waivers documentados solo pueden dispensar hallazgos **`REFLEX`**/`FINISH` (marcando `sin-trigger` cuando falte criterio de revisión); **nunca** silencian bloqueos **`FLOOR`** ni `critical`.
4. **Remediación Lean y *Kept-Wiring Integrity*:** declarar profundidad (`polish` por defecto, `restyle` o `full`); reutilizar componentes/tokens existentes del proyecto antes de crear nuevos; preferir HTML/CSS nativo sin añadir dependencias; revisar consumidores antes de editar componentes compartidos; preservar intactos enlaces, campos, rutas, handlers, analítica, storage y `data-testid`; validar con build/tests + nueva corrida de `ux-audit collect`.
