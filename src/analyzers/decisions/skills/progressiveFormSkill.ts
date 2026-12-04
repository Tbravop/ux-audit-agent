import type { DesignDecisionVerdict, UxFinding } from '../../../types/audit.js';
import type { DecisionSkillContext, DecisionSkillResult, DeterministicDecisionSkill } from './types.js';

export const progressiveFormSkill: DeterministicDecisionSkill = {
  id: 'progressive-form',
  name: 'Segmentación Progresiva de Formularios (Chunking vs. Wizard)',
  referenceDoc: 'design-decision-trees.md#3-skill-determinista-segmentación-progresiva-de-formularios-progressive-form',
  evaluate(ctx: DecisionSkillContext): DecisionSkillResult {
    const { telemetry, overrides, slug } = ctx;
    const verdicts: DesignDecisionVerdict[] = [];
    const findings: UxFinding[] = [];
    const fc = telemetry.formComplexity;
    const loc = { file: telemetry.sourcePath, url: telemetry.url };

    const chunkThreshold = overrides.formChunkThreshold ?? 6;
    const wizardThreshold = overrides.formWizardThreshold ?? 11;
    const criticalSplitThreshold = overrides.formCriticalSplitThreshold ?? 18;

    if (fc.formCount === 0 && fc.maxFieldsInSingleForm === 0) {
      return { verdicts, findings };
    }

    const fields = fc.maxFieldsInSingleForm;
    const heightRatio = fc.formHeightToViewportRatio;

    // Tier 3 / 4: Extremely long form (>= 11 fields or tall vertical scroll >= 1.8x viewport) in a single step -> Split into progressive Wizard
    const needsProgressiveSplit =
      !fc.hasProgressIndicator &&
      (fields >= wizardThreshold || heightRatio >= 1.8);

    if (needsProgressiveSplit) {
      const isSevere = fields >= criticalSplitThreshold || heightRatio >= 2.5;
      const suggestedSteps = fields >= 16 ? '4–5 pasos' : '3–4 pasos';
      const signals = [
        `${fields} campos en un único formulario`,
        ...(heightRatio >= 1.8 ? [`Altura del formulario = ${heightRatio}× el viewport`] : []),
        `${fc.fieldsetCount} grupo(s) <fieldset> detectados`,
        `Indicador de pasos: ${fc.hasProgressIndicator ? 'Sí' : 'No'}`,
      ];

      verdicts.push({
        id: `DECISION-FORM-SPLIT-${slug}`,
        skillId: 'progressive-form',
        skillName: progressiveFormSkill.name,
        viewId: telemetry.viewId,
        archetype: telemetry.archetype,
        status: isSevere ? 'critical_adjust' : 'adjust',
        severity: isSevere ? 'high' : 'medium',
        currentPattern: `Formulario monolítico extenso (${fields} campos en una sola pantalla)`,
        recommendedPattern: `Dividir de forma paulatina en Wizard de ${suggestedSteps} con indicador "Paso X de Y" y divulgación progresiva`,
        measuredSignals: signals,
        rationale:
          `Presentar ${fields} campos simultáneamente genera el efecto "muro de campos", sobrecarga la memoria de trabajo (Ley de Miller) y dispara el abandono.`,
        tradeoffSummary:
          `Dividir el formulario en ${suggestedSteps} temáticos (validando cada bloque antes de avanzar y ocultando campos opcionales/condicionales) reduce la fricción percibida y los errores de llenado sin perder contexto si se acompaña de un stepper claro.`,
        frameworkReference: 'Juicio de Diseño: Progressive Disclosure & Chunking / Ley de Miller & Baymard',
        location: loc,
      });

      findings.push({
        id: `DECISION-FORM-PROGRESSIVE-SPLIT-${slug}`,
        severity: isSevere ? 'high' : 'medium',
        nielsenSeverity: isSevere ? 3 : 2,
        category: 'heuristics',
        topicId: 'esqueleto-e-interaccion',
        heuristicId: 'N8',
        componentType: 'form-input',
        title: `Formulario demasiado largo (${fields} campos) en una sola pantalla en ${telemetry.viewId} — conviene dividirlo en pasos`,
        description: `El formulario concentra ${fields} campos en una sola vista${heightRatio >= 1.8 ? ` (${heightRatio}× la altura del viewport)` : ''} sin división progresiva ni pasos.`,
        userImpact:
          'Satura visual y cognitivamente al usuario desde el primer vistazo, aumentando errores y abandono antes de completar el registro/creación.',
        frameworkReference: 'Juicio de Diseño: División Progresiva de Formularios / Ley de Miller',
        source: telemetry.url ? 'live' : 'static',
        location: loc,
        evidence: signals.join(' · '),
        recommendation: `Dividir en un flujo paulatino de ${suggestedSteps} (ej. Datos básicos → Configuración → Detalles opcionales → Revisar y confirmar) con indicador "Paso X de Y" y guardado de progreso.`,
      });
    } else if (fields >= chunkThreshold && fields < wizardThreshold && fc.fieldsetCount === 0 && !fc.hasProgressIndicator) {
      // Tier 2: Medium form (6-10 fields) without chunking -> Recommend <fieldset> + <legend> (do NOT over-engineer into a wizard)
      const signals = [
        `${fields} campos (rango medio ${chunkThreshold}–${wizardThreshold - 1})`,
        '0 agrupadores semánticos (<fieldset> / secciones)',
      ];

      verdicts.push({
        id: `DECISION-FORM-CHUNKING-${slug}`,
        skillId: 'progressive-form',
        skillName: progressiveFormSkill.name,
        viewId: telemetry.viewId,
        archetype: telemetry.archetype,
        status: 'adjust',
        severity: 'medium',
        currentPattern: `Formulario plano de ${fields} campos sin agrupación temática`,
        recommendedPattern: 'Mantener en 1 vista pero agrupar en 2–3 bloques con <fieldset> + <legend> (Chunking)',
        measuredSignals: signals,
        rationale:
          `Con ${fields} campos no es necesario fragmentar en un wizard multi-paso (añadiría clics artificiales), pero sí conviene agrupar en 2–3 bloques lógicos para facilitar el escaneo.`,
        tradeoffSummary:
          'Chunking con <fieldset>/<legend> en 1 sola columna ofrece el mejor equilibrio entre baja carga cognitiva y rapidez de llenado para formularios medianos.',
        frameworkReference: 'Juicio de Diseño: Chunking de Formularios / Ley de Miller & Gestalt Proximidad',
        location: loc,
      });
    }

    // Multi-column form layout check
    if (fc.hasMultiColumnInputs && fields >= 6) {
      findings.push({
        id: `DECISION-FORM-MULTICOLUMN-${slug}`,
        severity: 'medium',
        nielsenSeverity: 2,
        category: 'heuristics',
        topicId: 'esqueleto-e-interaccion',
        heuristicId: 'N8',
        componentType: 'form-input',
        title: `Formulario en múltiples columnas (${fields} campos) rompiendo lectura lineal en ${telemetry.viewId}`,
        description:
          'Se detectaron campos secuenciales distribuidos en varias columnas lado a lado dentro de un formulario extenso.',
        userImpact:
          'Obliga a la vista a escanear en zig-zag (patrón Z), aumenta el riesgo de omitir campos y complica el orden de tabulación.',
        frameworkReference: 'Antipatrones de Formularios / NN/g & Baymard Single-Column Forms',
        source: telemetry.url ? 'live' : 'static',
        location: loc,
        evidence: `${fields} campos distribuidos en filas multicolumna.`,
        recommendation:
          'Consolidar el formulario en una sola columna vertical (reservando pares en línea solo para datos inseparables como Ciudad + Código Postal o Fecha inicio + Fecha fin).',
      });
    }

    return { verdicts, findings };
  },
};
