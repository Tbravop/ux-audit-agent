import type { DesignDecisionVerdict, UxFinding } from '../../../types/audit.js';
import type { DecisionSkillContext, DecisionSkillResult, DeterministicDecisionSkill } from './types.js';

export const controlProportionSkill: DeterministicDecisionSkill = {
  id: 'control-proportion',
  name: 'Proporción Espacial, Espaciado Interno y Separación Label + Icon',
  referenceDoc: 'design-decision-trees.md#7-skill-determinista-proporción-espacial-espaciado-interno-y-separación-label--icon-control-proportion',
  evaluate(ctx: DecisionSkillContext): DecisionSkillResult {
    const { telemetry, slug } = ctx;
    const verdicts: DesignDecisionVerdict[] = [];
    const findings: UxFinding[] = [];
    const items = telemetry.visualCraft?.disproportionateDropdowns || [];
    const cramped = telemetry.visualCraft?.crampedControlSpacing || [];

    const loc = { file: telemetry.sourcePath, url: telemetry.url };

    if (cramped.length > 0) {
      const crampedSignals = cramped.slice(0, 4).map((c) => c.detail);
      const hasEdgeIssue = cramped.some(
        (c) => c.issueType === 'icon-edge-cramped' || c.issueType === 'asymmetric-padding'
      );
      const hasIconLabelIssue = cramped.some((c) => c.issueType === 'icon-label-cramped');

      const recommendedPattern =
        hasEdgeIssue && hasIconLabelIssue
          ? 'Dar respiro simétrico (>= 12px) entre ícono/chevron y el borde del control, y separar label + ícono con gap de 8px'
          : hasEdgeIssue
          ? 'Ajustar padding horizontal simétrico (>= 12–16px) para separar el ícono/chevron del borde del dropdown o control'
          : 'Definir gap explícito de 8px (mín. 6px) entre ícono y texto en botones/controles (label + icon)';

      verdicts.push({
        id: `DECISION-CONTROL-SPACING-${slug}`,
        skillId: 'control-proportion',
        skillName: controlProportionSkill.name,
        viewId: telemetry.viewId,
        archetype: telemetry.archetype,
        status: 'adjust',
        severity: 'medium',
        currentPattern: `${cramped.length} control(es) con ícono/chevron pegado al borde o separación apretada entre label e ícono`,
        recommendedPattern,
        measuredSignals: crampedSignals,
        rationale:
          'Cuando el chevron de un dropdown o el ícono de un botón queda pegado al borde (o a la etiqueta) con distinto margen que el lado opuesto, el control pierde equilibrio óptico y legibilidad.',
        tradeoffSummary:
          'Usar `padding-inline: 12px–16px` simétrico y `gap: 8px` en contenedores `display: inline-flex; align-items: center` garantiza respiración visual limpia en todos los controles `label + icon`.',
        frameworkReference: 'Juicio de Diseño: Espaciado Óptico Interno & Label + Icon / Gestalt Proximidad',
        location: loc,
      });

      findings.push({
        id: `DECISION-CONTROL-SPACING-${slug}`,
        severity: 'medium',
        nielsenSeverity: 2,
        category: 'visual_design',
        topicId: 'superficie-y-diseno-visual',
        heuristicId: 'N8',
        componentType: 'dropdown-select',
        title: `Espaciado interno apretado o asimétrico (ícono/borde o label + icon) en ${cramped.length} control(es) de ${telemetry.viewId}`,
        description: crampedSignals.join(' '),
        userImpact:
          'Hace que el chevron o el ícono luzcan pegados al borde o al texto, restando claridad y pulido visual al componente.',
        frameworkReference: 'Juicio de Diseño: Separación Label + Icon y Respiro Óptico / Gestalt',
        source: 'live',
        location: { ...loc, selector: cramped[0]?.selector },
        evidence: crampedSignals.join(' · '),
        recommendation:
          'Aplicar `padding-inline` simétrico (`>= 12px`, o `padding-right: 32px` con chevron a `right: 12px` en dropdowns custom) y `gap: 8px` entre ícono y etiqueta.',
      });
    }

    if (items.length === 0) {
      return { verdicts, findings };
    }

    const samples = items.slice(0, 4).map(
      (d) => `"${d.label}" (${d.contentWidthPx}px texto en caja de ${d.containerWidthPx}px · ${Math.round(d.fillRatio * 100)}% ocupación)`
    );

    verdicts.push({
      id: `DECISION-CONTROL-PROPORTION-${slug}`,
      skillId: 'control-proportion',
      skillName: controlProportionSkill.name,
      viewId: telemetry.viewId,
      archetype: telemetry.archetype,
      status: 'adjust',
      severity: 'medium',
      currentPattern: `${items.length} dropdown(s)/select(s) sobredimensionados con vacío muerto interno`,
      recommendedPattern: 'Ajustar el ancho del dropdown a su contenido real (min-width + max-width o fit-content con holgura controlada)',
      measuredSignals: samples,
      rationale:
        'Un dropdown excesivamente ancho respecto a su etiqueta u opción más larga desconecta visualmente el texto del chevron (v) y desperdicia espacio útil de la barra.',
      tradeoffSummary:
        'Dimensionar selects según el largo real de sus opciones (con holgura de ~48–64px para padding y chevron) mejora la cohesión visual y evita que la barra de filtros se expanda innecesariamente.',
      frameworkReference: 'Juicio de Diseño: Proporción de Controles / Ley de Proximidad (Gestalt)',
      location: loc,
    });

    findings.push({
      id: `DECISION-CONTROL-PROPORTION-${slug}`,
      severity: 'medium',
      nielsenSeverity: 2,
      category: 'visual_design',
      topicId: 'superficie-y-diseno-visual',
      heuristicId: 'N8',
      componentType: 'dropdown-select',
      title: `${items.length} dropdown(s)/select(s) con ancho desproporcionado respecto a su contenido en ${telemetry.viewId}`,
      description: `Se detectaron selectores cuyo ancho supera ampliamente el texto de sus opciones, dejando un gran vacío muerto entre la etiqueta y el ícono desplegable.`,
      userImpact:
        'Debilita la asociación visual entre la etiqueta y el chevron desplegable (Ley de Proximidad) y desperdicia espacio horizontal en barras de filtros o formularios.',
      frameworkReference: 'Juicio de Diseño: Proporción Espacial de Controles / Gestalt Proximidad',
      source: 'live',
      location: { ...loc, selector: items[0]?.selector },
      evidence: samples.join(' · '),
      recommendation:
        'Definir anchos proporcionales al contenido real (por ejemplo `width: fit-content; min-width: 140px; max-width: 240px`) en lugar de estirar el dropdown a todo el ancho de la columna.',
    });

    return { verdicts, findings };
  },
};
