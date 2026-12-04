import type { DesignDecisionVerdict, UxFinding } from '../../../types/audit.js';
import type { DecisionSkillContext, DecisionSkillResult, DeterministicDecisionSkill } from './types.js';

export const wizardProgressSkill: DeterministicDecisionSkill = {
  id: 'wizard-progress',
  name: 'Progreso en Flujos Multi-Paso / Creación (Wizard Stepper)',
  referenceDoc: 'design-decision-trees.md#2-skill-determinista-progreso-en-flujos-multi-paso--creación-wizard-progress',
  evaluate(ctx: DecisionSkillContext): DecisionSkillResult {
    const { telemetry, slug } = ctx;
    const verdicts: DesignDecisionVerdict[] = [];
    const findings: UxFinding[] = [];
    const fc = telemetry.formComplexity;
    const loc = { file: telemetry.sourcePath, url: telemetry.url };

    if (!fc.hasStepControls && telemetry.archetype !== 'wizard-flow') {
      return { verdicts, findings };
    }

    // 1. Multi-step process WITHOUT progress indicator ("Paso X de Y" / Stepper)
    if (fc.hasStepControls && !fc.hasProgressIndicator) {
      const signals = [
        'Controles de avance/flujo secuencial detectados ("Siguiente"/"Continuar" o estado de pasos)',
        '0 indicadores de progreso detectados (sin stepper, role="progressbar", aria-current="step" ni "Paso X de Y")',
      ];

      verdicts.push({
        id: `DECISION-WIZARD-NO-STEPPER-${slug}`,
        skillId: 'wizard-progress',
        skillName: wizardProgressSkill.name,
        viewId: telemetry.viewId,
        archetype: telemetry.archetype,
        status: 'critical_adjust',
        severity: 'high',
        currentPattern: 'Flujo secuencial / creación por pasos sin indicador de ubicación',
        recommendedPattern: 'Stepper visible y semántico ("Paso X de Y" con estados completado / actual / pendiente)',
        measuredSignals: signals,
        rationale:
          'En todo procedimiento de creación o registro por pasos, el usuario necesita saber en qué etapa está y cuánto le falta para terminar.',
        tradeoffSummary:
          'Mostrar un stepper claro (con nombres cortos por paso, no solo círculos numerados) reduce drásticamente la ansiedad y la tasa de abandono (Nielsen #1).',
        frameworkReference: 'Nielsen #1: Visibilidad del Estado / Patrones Enterprise: Progress Tracking (Wizard)',
        location: loc,
      });

      findings.push({
        id: `DECISION-WIZARD-NO-STEPPER-${slug}`,
        severity: 'high',
        nielsenSeverity: 3,
        category: 'heuristics',
        topicId: 'esqueleto-e-interaccion',
        heuristicId: 'N1',
        title: `Procedimiento multi-paso sin indicador de en qué paso va el usuario en ${telemetry.viewId}`,
        description:
          'Se detectó un flujo secuencial de creación o avance por pasos que no muestra un indicador de progreso visible ni semántico.',
        userImpact:
          'El usuario desconoce cuánto dura el procedimiento, qué ya completó y qué viene después, aumentando la fricción y el abandono.',
        frameworkReference: 'Juicio de Diseño: Wizard Progress / Nielsen #1 & Patrones Enterprise',
        source: telemetry.url ? 'live' : 'static',
        location: loc,
        evidence: signals.join(' · '),
        recommendation:
          'Incorporar un Stepper accesible (`<ol aria-label="Progreso">` con `aria-current="step"` y texto explícito "Paso X de Y") diferenciando pasos completados, paso actual y pendientes.',
      });
    }

    // 2. Multi-step process WITHOUT visible "Anterior" / back control
    if (fc.hasStepControls && !fc.hasBackStepControl && fc.detectedStepCount >= 2) {
      findings.push({
        id: `DECISION-WIZARD-NO-BACK-${slug}`,
        severity: 'high',
        nielsenSeverity: 3,
        category: 'heuristics',
        topicId: 'esqueleto-e-interaccion',
        heuristicId: 'N3',
        title: `Flujo por pasos sin botón visible para retroceder al paso anterior en ${telemetry.viewId}`,
        description:
          'El procedimiento secuencial ofrece avance hacia adelante pero no se detectó control de retorno ("Anterior" / "Volver") para corregir pasos previos.',
        userImpact:
          'Si el usuario comete un error en un paso previo, teme perder todo su avance al intentar usar el botón Atrás del navegador.',
        frameworkReference: 'Juicio de Diseño: Control en Wizards / Nielsen #3',
        source: telemetry.url ? 'live' : 'static',
        location: loc,
        evidence: 'Controles de avance presentes sin control de retroceso ("Anterior" / "Volver").',
        recommendation:
          'Agregar botón secundario "Anterior" (y permitir clic en pasos completados) preservando los datos ingresados en memoria/borrador.',
      });
    }

    // 3. Long multi-step flow (>= 3 steps) without final review/summary step
    if (fc.detectedStepCount >= 3 && !fc.hasReviewStep && fc.maxFieldsInSingleForm >= 4) {
      findings.push({
        id: `DECISION-WIZARD-NO-REVIEW-${slug}`,
        severity: 'medium',
        nielsenSeverity: 2,
        category: 'heuristics',
        topicId: 'esqueleto-e-interaccion',
        heuristicId: 'N5',
        title: `Flujo multi-paso (${fc.detectedStepCount} pasos) sin paso de revisión final en ${telemetry.viewId}`,
        description:
          'No se detectó una etapa de "Revisar y confirmar" para verificar los datos antes del envío definitivo.',
        userImpact:
          'Aumenta errores irreversibles al enviar formularios complejos de creación o transacciones.',
        frameworkReference: 'Juicio de Diseño: Prevención de Errores en Wizards / Nielsen #5',
        source: telemetry.url ? 'live' : 'static',
        location: loc,
        evidence: `${fc.detectedStepCount} pasos detectados sin resumen de confirmación final.`,
        recommendation:
          'Añadir un paso final "Revisar y confirmar" con resumen editable por sección antes de ejecutar la creación definitiva.',
      });
    }

    return { verdicts, findings };
  },
};
