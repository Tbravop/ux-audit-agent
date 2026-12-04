import type { DesignDecisionVerdict, UxFinding } from '../../../types/audit.js';
import type { DecisionSkillContext, DecisionSkillResult, DeterministicDecisionSkill } from './types.js';

export const peerAlignmentSkill: DeterministicDecisionSkill = {
  id: 'peer-alignment',
  name: 'Alineación de Componentes con el Mismo Propósito',
  referenceDoc: 'design-decision-trees.md#8-skill-determinista-alineación-de-componentes-con-el-mismo-propósito-peer-alignment',
  evaluate(ctx: DecisionSkillContext): DecisionSkillResult {
    const { telemetry, slug } = ctx;
    const verdicts: DesignDecisionVerdict[] = [];
    const findings: UxFinding[] = [];
    const groups = telemetry.visualCraft?.misalignedPeerGroups || [];

    if (groups.length === 0) {
      return { verdicts, findings };
    }

    const loc = { file: telemetry.sourcePath, url: telemetry.url };
    const signals = groups.map((g) => g.detail);
    const hasKpiMismatch = groups.some((g) => g.groupType === 'kpi-cards');
    const hasToolbarMismatch = groups.some((g) => g.groupType !== 'kpi-cards');

    const recommendedPattern = hasKpiMismatch && hasToolbarMismatch
      ? 'Alinear ejes verticales/alturas de controles en barras de herramientas y unificar líneas base en tarjetas KPI hermanas'
      : hasKpiMismatch
      ? 'Unificar altura y evitar saltos de línea dispares en el valor principal de tarjetas KPI hermanas (separar unidad en texto menor)'
      : 'Alinear verticalmente controles hermanos del mismo propósito en la misma barra (align-items: center y altura homogénea)';

    verdicts.push({
      id: `DECISION-PEER-ALIGNMENT-${slug}`,
      skillId: 'peer-alignment',
      skillName: peerAlignmentSkill.name,
      viewId: telemetry.viewId,
      archetype: telemetry.archetype,
      status: 'adjust',
      severity: 'medium',
      currentPattern: `${groups.length} grupo(s) de controles o tarjetas hermanas con desfase de alineación o altura`,
      recommendedPattern,
      measuredSignals: signals,
      rationale:
        'Componentes que cumplen una misma función en una fila o barra (filtros + buscador, botones de cabecera o tarjetas KPI) deben compartir eje horizontal, altura y línea base para sentirse parte de un mismo sistema.',
      tradeoffSummary:
        'Alinear en un único eje (`display: flex; align-items: center`) y controlar el wrapping de métricas con unidades en subtítulo elimina ruido visual y acelera la lectura comparativa.',
      frameworkReference: 'Juicio de Diseño: Alineación de Pares / Leyes de la Gestalt (Continuidad y Semejanza)',
      location: loc,
    });

    findings.push({
      id: `DECISION-PEER-ALIGNMENT-${slug}`,
      severity: 'medium',
      nielsenSeverity: 2,
      category: 'visual_design',
      topicId: 'superficie-y-diseno-visual',
      heuristicId: 'N4',
      title: `Desalineación entre componentes del mismo propósito (${groups.length} grupo(s)) en ${telemetry.viewId}`,
      description: signals.join(' '),
      userImpact:
        'Rompe la lectura horizontal fluida entre controles de filtrado/búsqueda o entre métricas comparables, transmitiendo falta de pulido e inconsistencia visual.',
      frameworkReference: 'Gestalt Continuidad y Semejanza / Nielsen #4 Consistencia',
      source: 'live',
      location: loc,
      evidence: signals.join(' · '),
      recommendation:
        hasKpiMismatch
          ? 'Separar el valor numérico de la unidad ("4,8" grande + "días hábiles" como sufijo/subtítulo) para mantener todas las tarjetas KPI en 1 línea y usar flex/grid con líneas base alineadas.'
          : 'Unificar la altura de controles en la misma barra (ej. 40px) y alinear sus ejes verticales con `align-items: center` (evitando labels sueltos arriba que empujen solo a un control).',
    });

    return { verdicts, findings };
  },
};
