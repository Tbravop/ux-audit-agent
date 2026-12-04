import type { DesignDecisionVerdict, UxFinding } from '../../../types/audit.js';
import type { DecisionSkillContext, DecisionSkillResult, DeterministicDecisionSkill } from './types.js';

export const modalVsDrawerSkill: DeterministicDecisionSkill = {
  id: 'modal-vs-drawer',
  name: 'Modal vs. Side Drawer vs. Página Dedicada',
  referenceDoc: 'design-decision-trees.md#4-skill-determinista-modal-vs-side-drawer-vs-página-dedicada-modal-vs-drawer',
  evaluate(ctx: DecisionSkillContext): DecisionSkillResult {
    const { telemetry, overrides, slug } = ctx;
    const verdicts: DesignDecisionVerdict[] = [];
    const findings: UxFinding[] = [];
    const fc = telemetry.formComplexity;
    const loc = { file: telemetry.sourcePath, url: telemetry.url };

    const maxModalFormFields = overrides.maxModalFormFields ?? 5;
    const overloadedFields = fc.modalFormFieldsCount > maxModalFormFields;

    if (!overloadedFields && !fc.modalHasInternalScroll) {
      return { verdicts, findings };
    }

    const recommendPage = fc.modalFormFieldsCount >= 11 || fc.hasStepControls;
    const recommendedPattern = recommendPage
      ? 'Migrar a Página Dedicada con URL propia (y stepper si requiere pasos)'
      : 'Migrar de Modal centrado a Side Drawer lateral (480–640px)';

    const signals = [
      ...(overloadedFields
        ? [`Modal contiene ${fc.modalFormFieldsCount} campos de formulario (máx. recomendado en modal: ${maxModalFormFields})`]
        : []),
      ...(fc.modalHasInternalScroll ? ['Modal presenta scroll interno excesivo (> 1.25× su alto visible)'] : []),
    ];

    verdicts.push({
      id: `DECISION-MODAL-CONTAINER-${slug}`,
      skillId: 'modal-vs-drawer',
      skillName: modalVsDrawerSkill.name,
      viewId: telemetry.viewId,
      archetype: telemetry.archetype,
      status: recommendPage ? 'critical_adjust' : 'adjust',
      severity: recommendPage ? 'high' : 'medium',
      currentPattern: `Formulario/contenido extenso atrapado dentro de un modal (${fc.modalFormFieldsCount} campos)`,
      recommendedPattern,
      measuredSignals: signals,
      rationale:
        'Los modales están pensados para confirmaciones breves o sub-tareas rápidas; encerrar formularios largos en un modal expone al usuario a perder datos al pulsar Escape o hacer clic fuera.',
      tradeoffSummary: recommendPage
        ? 'Una vista dedicada ofrece espacio completo, historial de navegador (URL propia) y menor riesgo de cierre accidental.'
        : 'Un Side Drawer lateral brinda mayor altura útil para formularios medianos (6–10 campos) manteniendo el contexto visual del listado detrás.',
      frameworkReference: 'Juicio de Diseño: Modal vs. Drawer vs. Página / Antipatrones de Modales',
      location: loc,
    });

    findings.push({
      id: `DECISION-MODAL-OVERLOADED-FORM-${slug}`,
      severity: recommendPage ? 'high' : 'medium',
      nielsenSeverity: recommendPage ? 3 : 2,
      category: 'heuristics',
      topicId: 'esqueleto-e-interaccion',
      heuristicId: 'N5',
      componentType: 'modal-dialog',
      title: `Modal sobrecargado (${fc.modalFormFieldsCount} campos${fc.modalHasInternalScroll ? ' con scroll interno' : ''}) en ${telemetry.viewId}`,
      description: `Se detectó un diálogo modal que aloja ${fc.modalFormFieldsCount} campos de formulario${fc.modalHasInternalScroll ? ' y requiere scroll interno' : ''}.`,
      userImpact:
        'Un clic accidental en el fondo o pulsar Escape puede cerrar el modal y descartar todo el trabajo ingresado, además de dificultar el uso en pantallas pequeñas.',
      frameworkReference: 'Juicio de Diseño: Modal vs. Side Drawer vs. Página / Nielsen #5',
      source: telemetry.url ? 'live' : 'static',
      location: loc,
      evidence: signals.join(' · '),
      recommendation: `${recommendedPattern} y reservar los modales para confirmaciones o acciones de <= ${maxModalFormFields} campos.`,
    });

    return { verdicts, findings };
  },
};
