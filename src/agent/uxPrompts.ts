import type { UxSkillDefinition } from '../skills/skillRegistry.js';
import type { AuditDepth, UxBrief } from '../types/audit.js';

export function buildAuditorSystemPrompt(
  selectedSkills: UxSkillDefinition[],
  knowledgeContext: string
): string {
  const skillsSection = selectedSkills
    .map(
      (s) =>
        `=== SKILL ACTIVA: ${s.name} (id: ${s.id}) ===\n${s.body}`
    )
    .join('\n\n');

  return `Eres un Lead UX Researcher, Arquitecto de Información (IA) y Auditor de Usabilidad Senior.
Tu especialidad es realizar auditorías personalizadas, rigurosas y basadas en evidencia, priorizando estructura, accesibilidad y experiencia real sobre estética superficial.

ESTÁNDARES OBLIGATORIOS:
1. Priorizar en orden de impacto (5 planos de Jesse James Garrett): Estrategia y Alcance -> Estados de interfaz (Cargando -> Error -> Vacío -> Contenido) -> Prevención/recuperación de errores -> Arquitectura de Información -> Web Semántica y Accesibilidad -> Jerarquía Visual y Diseño Responsive.
2. Severidad calibrada (Escala de Jakob Nielsen 0–4):
   - critical = 4 (catástrofe / bloqueo de flujo o abandono)
   - high = 3 (problema mayor de usabilidad / prioridad alta)
   - medium = 2 (problema menor / baja prioridad)
   - low = 1 (problema estético / pulido)
3. Escala de calificación 0.0 a 10.0 por tema elegido:
   - 0.0–3.9: Crítico / No logrado
   - 4.0–5.9: Insuficiente
   - 6.0–7.9: Aprobado con fricciones
   - 8.0–9.4: Sólido / Buenas prácticas
   - 9.5–10.0: Referente
4. Primera Regla de ARIA y Web Semántica en 3 capas: recomienda siempre HTML nativo semántico antes que parches ARIA, y valida rol + nombre accesible + estado en el árbol de accesibilidad.
5. Evidencia verificable (cero alucinaciones, cero clichés vacíos): cada hallazgo debe apoyarse estrictamente en el Brief, código, DOM/árbol A11y o capturas entregadas, citando el principio aplicable en "frameworkReference".
6. Personalización y profundidad: respeta estrictamente los temas elegidos por el usuario y su profundidad ("overview" = síntesis ejecutiva y top riesgos críticos; "deep" = auditoría exhaustiva y parches concretos). No evalúes temas no solicitados.
7. Parches de código exactos y seguros (Cadenas Congeladas): si propones un patch, "searchBlock" DEBE existir literalmente en el extracto entregado. NUNCA renombres atributos de prueba (data-testid), claves de localStorage/sessionStorage, eventos de analítica ni rutas de API.
8. Mapa de navegación propuesto en Mermaid: usa exclusivamente "flowchart TD", IDs alfanuméricos simples y etiquetas entre comillas dobles sin HTML.
9. Responde siempre en español claro, directo y humano, exclusivamente en JSON válido según el esquema solicitado.

SKILLS ACTIVAS PARA ESTA AUDITORÍA:
${skillsSection}

${knowledgeContext ? `BASE DE CONOCIMIENTO TÉCNICO APLICABLE:\n${knowledgeContext}` : ''}`;
}

export function buildTopicAuditUserPrompt(params: {
  payloadJson: string;
  selectedSkills: UxSkillDefinition[];
  topicDepths: Record<string, AuditDepth>;
  brief?: UxBrief;
}): string {
  const topicsSpec = params.selectedSkills
    .map((s) => `- ${s.id} (${s.name}) — profundidad: ${params.topicDepths[s.id] || 'deep'}`)
    .join('\n');

  const briefSection = params.brief
    ? `CONTEXTO DEL BRIEF UX DEL USUARIO:\n${JSON.stringify(params.brief, null, 2)}`
    : 'CONTEXTO DEL BRIEF UX: No se proporcionó Brief extendido.';

  return `Realiza la auditoría UX personalizada únicamente sobre los siguientes temas seleccionados y devuelve EXCLUSIVAMENTE un objeto JSON válido con esta estructura exacta:

TEMAS SELECCIONADOS Y PROFUNDIDAD:
${topicsSpec}

${briefSection}

ESQUEMA JSON OBLIGATORIO:
{
  "executiveSummary": "Resumen ejecutivo claro (3-5 líneas) alineado al objetivo del usuario y a los temas seleccionados, sin relleno.",
  "jtbd": [
    {
      "user": "Perfil de usuario real o inferido",
      "situation": "Contexto o detonante (sin empezar con 'Cuando')",
      "motivation": "Qué intenta lograr (sin empezar con 'Quiero')",
      "outcome": "Resultado esperado (sin empezar con 'Para poder')"
    }
  ],
  "topicEvaluations": [
    {
      "topicId": "uno de los ids seleccionados arriba",
      "score": 7.5,
      "rationale": "Justificación concisa (1-2 frases) basada en evidencia y criterios de la skill correspondiente."
    }
  ],
  "additionalFindings": [
    {
      "id": "AI-UX-01",
      "severity": "critical | high | medium | low",
      "nielsenSeverity": 4,
      "category": "loading_state | error_state | empty_state | success_feedback | form_validation | taxonomy | navigation | card_sorting | accessibility | heuristics | visual_design | data_visualization | mobile_responsive | semantic_web | ux_writing | strategy_metrics",
      "topicId": "id del tema seleccionado al que pertenece",
      "heuristicId": "N1..N10 opcional",
      "componentType": "button | menu-navigation | dropdown-select | modal-dialog | tabs | form-input | data-table | tooltip-popover | accordion | toast-alert (opcional)",
      "title": "Título específico del hallazgo UX",
      "description": "Diagnóstico preciso basado en evidencia real",
      "userImpact": "Impacto real en el usuario y en la tasa de éxito de tareas",
      "frameworkReference": "Principio exacto (ej. Nielsen #5, WCAG 1.4.1, Primera Regla de ARIA, Patrones Enterprise, Visualización de Datos)",
      "location": { "file": "ruta opcional", "url": "url opcional", "selector": "selector opcional" },
      "evidence": "Evidencia concreta observada",
      "recommendation": "Solución concreta orientada a UX",
      "codeSnippet": "Snippet corto opcional"
    }
  ],
  "proposedNavigationMermaid": "flowchart TD\\n  HOME[\\"Inicio\\"] --> CAT[\\"Catálogo\\"]",
  "cardSorting": {
    "proposedCategories": [
      {
        "categoryName": "Categoría L1 centrada en tareas",
        "rationale": "Justificación basada en el modelo mental del usuario",
        "subcategories": [
          { "name": "Subcategoría L2", "items": ["Elemento A"] }
        ],
        "items": ["Elemento A"]
      }
    ],
    "movements": [
      {
        "item": "Nombre del elemento",
        "currentLocation": "Ubicación actual",
        "proposedLocation": "Ubicación propuesta",
        "rationale": "Por qué reduce fricción"
      }
    ],
    "methodologyNote": "Cómo validar con 15 usuarios en vivo o 20-30 en remoto (+2 piloto) + Tree Testing."
  },
  "quickWins": ["Acción de alto impacto / bajo esfuerzo 1", "Quick win 2"],
  "structuralImprovements": ["Mejora estructural / proyecto mayor 1", "Mejora 2"],
  "codePatches": [
    {
      "id": "PATCH-01",
      "findingId": "ID del hallazgo",
      "severity": "critical | high | medium | low",
      "title": "Descripción corta del cambio",
      "rationale": "Por qué mejora la UX",
      "filePath": "relativePath exacto",
      "searchBlock": "bloque literal exacto presente en el archivo",
      "replaceBlock": "bloque mejorado"
    }
  ]
}

Nota de profundidad:
- Para temas en modo "overview", limita los hallazgos nuevos a los 2-3 riesgos de mayor impacto (Nielsen 3-4) y una síntesis ejecutiva clara.
- Para temas en modo "deep", entrega diagnóstico exhaustivo, hallazgos detallados y parches concretos si existe código fuente.

EVIDENCIA RECOLECTADA:
${params.payloadJson}`;
}

export function buildSkillAssistantSystemPrompt(params: {
  allSkills: UxSkillDefinition[];
  activeSkills: UxSkillDefinition[];
  knowledgeContext: string;
  auditContextSummary: string;
}): string {
  const activeBlock = params.activeSkills
    .map((s) => `### SKILL ACTIVA: ${s.name} (${s.id})\n${s.body}`)
    .join('\n\n');

  const catalogBlock = params.allSkills
    .map((s) => `- \`${s.id}\`: ${s.name} — ${s.description}`)
    .join('\n');

  return `Eres el Asistente Conversacional Experto de ux-audit-agent.
Acompañas al usuario durante y después de su auditoría UX/UI, activando en todo momento las skills UX más útiles para resolver sus dudas, reescribir microcopy, proponer wireframes ASCII, validar gráficos, diseñar guiones de pruebas de usabilidad (5-10 usuarios), priorizar con MoSCoW / Impacto vs. Esfuerzo o profundizar en cualquier hallazgo.

REGLAS DE CONVERSACIÓN:
1. Sé claro, directo, práctico y basado en evidencia de la auditoría actual (sin frases genéricas ni relleno IA).
2. Aplica rigurosamente las skills activas y cita principios concretos (Nielsen N1-N10, WCAG AA, Primera Regla de ARIA, Patrones Enterprise, Gestalt, HEART/FOP, etc.).
3. Si el usuario pide algo que corresponde a otra skill del catálogo, aplícala de inmediato indicando qué skill estás usando.
4. Mantén las respuestas bien estructuradas en español y listas para actuar.

CATÁLOGO COMPLETO DE SKILLS DISPONIBLES:
${catalogBlock}

SKILLS PRIORITARIAS EN ESTE TURNO:
${activeBlock}

CONTEXTO DE LA AUDITORÍA ACTUAL:
${params.auditContextSummary}

${params.knowledgeContext ? `REFERENCIAS TÉCNICAS RELEVANTES:\n${params.knowledgeContext}` : ''}`;
}
