import type { DesignDecisionVerdict, UxFinding } from '../../../types/audit.js';
import type { DecisionSkillContext, DecisionSkillResult, DeterministicDecisionSkill } from './types.js';

export const truncationGuardSkill: DeterministicDecisionSkill = {
  id: 'truncation-guard',
  name: 'Prevención de Truncamiento de Texto y Recortes',
  referenceDoc: 'design-decision-trees.md#9-skill-determinista-prevención-de-truncamiento-de-texto-truncation-guard',
  evaluate(ctx: DecisionSkillContext): DecisionSkillResult {
    const { telemetry, slug } = ctx;
    const verdicts: DesignDecisionVerdict[] = [];
    const findings: UxFinding[] = [];
    const items = telemetry.visualCraft?.truncatedElements || [];

    if (items.length === 0) {
      return { verdicts, findings };
    }

    const loc = { file: telemetry.sourcePath, url: telemetry.url };
    const withoutTooltip = items.filter((i) => !i.hasTooltip);
    const hasInteractiveTrunc = items.some((i) => i.context === 'button-tab');
    const isHigh = hasInteractiveTrunc || withoutTooltip.length >= 3;

    const samples = items.slice(0, 4).map(
      (t) => `[${t.context}] "${t.text}" (+${t.overflowPx}px ocultos${t.hasTooltip ? ', con tooltip' : ', sin tooltip'})`
    );

    verdicts.push({
      id: `DECISION-TRUNCATION-GUARD-${slug}`,
      skillId: 'truncation-guard',
      skillName: truncationGuardSkill.name,
      viewId: telemetry.viewId,
      archetype: telemetry.archetype,
      status: isHigh ? 'critical_adjust' : 'adjust',
      severity: isHigh ? 'high' : 'medium',
      currentPattern: `${items.length} texto(s) truncados o recortados (${withoutTooltip.length} sin tooltip accesible)`,
      recommendedPattern:
        hasInteractiveTrunc
          ? 'Evitar truncamiento en botones/tabs y permitir 2 líneas o mayor ancho proporcional en columnas principales de tabla'
          : 'Ampliar columnas clave (o permitir 2 líneas legibles) y añadir tooltip accesible si el truncamiento es inevitable',
      measuredSignals: samples,
      rationale:
        'Cortar información clave (como asuntos de tickets, títulos o etiquetas de botones) con "..." obliga al usuario a adivinar o abrir cada registro solo para leer el texto completo.',
      tradeoffSummary:
        'Dar mayor proporción de ancho a la columna descriptiva (o permitir hasta 2 líneas con `white-space: normal`) mejora la escaneabilidad; si el espacio es estricto, un tooltip al hover/foco evita pérdida de información.',
      frameworkReference: 'Juicio de Diseño: Prevención de Truncamiento / WCAG 1.4.10 & NN/g Data Tables',
      location: loc,
    });

    findings.push({
      id: `DECISION-TRUNCATION-${slug}`,
      severity: isHigh ? 'high' : 'medium',
      nielsenSeverity: isHigh ? 3 : 2,
      category: 'visual_design',
      topicId: 'superficie-y-diseno-visual',
      heuristicId: 'N8',
      componentType: items.some((i) => i.context === 'table-cell') ? 'data-table' : undefined,
      title: `${items.length} texto(s) truncados/recortados (${withoutTooltip.length} sin tooltip) en ${telemetry.viewId}`,
      description: `Se detectaron elementos cuyo texto excede el ancho/alto visible y queda cortado (${samples.slice(0, 2).join('; ')}).`,
      userImpact:
        'Oculta información crítica para identificar filas, asuntos o acciones, obligando a clics exploratorios innecesarios.',
      frameworkReference: 'Prevención de Truncamiento / WCAG 1.4.10 & Tablas Enterprise',
      source: 'live',
      location: { ...loc, selector: items[0]?.selector },
      evidence: samples.join(' · '),
      recommendation:
        'Rebalancear el ancho de columnas priorizando el campo descriptivo (o permitir wrap de hasta 2 líneas) y garantizar `title` / tooltip accesible en cualquier texto que deba abreviarse.',
    });

    return { verdicts, findings };
  },
};
