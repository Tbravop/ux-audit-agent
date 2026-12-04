import type { DesignDecisionVerdict, UxFinding, ViewDesignTelemetry } from '../../../types/audit.js';
import type { DecisionSkillContext, DecisionSkillResult, DeterministicDecisionSkill } from './types.js';

type StyleSampleWithView = {
  viewId: string;
  url?: string;
  role: 'button' | 'input-select' | 'badge';
  normalizedLabel: string;
  selector: string;
  heightPx: number;
  borderRadiusPx: number;
  radiusShape: 'square' | 'rounded' | 'pill';
  fontSizePx: number;
  paddingX: number;
};

export const variantConsistencySkill: DeterministicDecisionSkill = {
  id: 'variant-consistency',
  name: 'Consistencia Geométrica entre Variaciones de Componentes',
  referenceDoc: 'design-decision-trees.md#10-skill-determinista-consistencia-geométrica-entre-variaciones-variant-consistency',
  evaluate(ctx: DecisionSkillContext): DecisionSkillResult {
    const { telemetry, slug } = ctx;
    const verdicts: DesignDecisionVerdict[] = [];
    const findings: UxFinding[] = [];
    const samples = telemetry.visualCraft?.controlStyleSamples || [];

    if (samples.length < 2) {
      return { verdicts, findings };
    }

    const loc = { file: telemetry.sourcePath, url: telemetry.url };
    const anomalies: string[] = [];

    // 1. Check same-role buttons mixing incompatible radius shapes (e.g. rounded rect vs full pill) or extreme height spread within the same view
    const buttons = samples.filter((s) => s.role === 'button');
    if (buttons.length >= 2) {
      const shapes = new Set(buttons.map((b) => b.radiusShape));
      if (shapes.has('rounded') && shapes.has('pill')) {
        const roundedSample = buttons.find((b) => b.radiusShape === 'rounded')!;
        const pillSample = buttons.find((b) => b.radiusShape === 'pill')!;
        anomalies.push(
          `Botones mezclan forma rectangular redondeada ("${roundedSample.normalizedLabel}": radius ${roundedSample.borderRadiusPx}px, alto ${roundedSample.heightPx}px) con pill ("${pillSample.normalizedLabel}": radius ${pillSample.borderRadiusPx}px, alto ${pillSample.heightPx}px)`
        );
      }
      const heights = buttons.map((b) => b.heightPx);
      const minH = Math.min(...heights);
      const maxH = Math.max(...heights);
      if (maxH - minH >= 10 && maxH / Math.max(1, minH) >= 1.28) {
        const tall = buttons.find((b) => b.heightPx === maxH)!;
        const short = buttons.find((b) => b.heightPx === minH)!;
        anomalies.push(
          `Desproporción de altura entre botones ("${short.normalizedLabel}": ${minH}px vs "${tall.normalizedLabel}": ${maxH}px)`
        );
      }
    }

    // 2. Check inputs/selects mixing inconsistent heights or radius families
    const inputs = samples.filter((s) => s.role === 'input-select');
    if (inputs.length >= 2) {
      const shapes = new Set(inputs.map((i) => i.radiusShape));
      if (shapes.has('rounded') && shapes.has('pill')) {
        anomalies.push('Inputs/selects mezclan bordes redondeados estándar con estilo pill en la misma vista');
      }
      const heights = inputs.map((i) => i.heightPx);
      const minH = Math.min(...heights);
      const maxH = Math.max(...heights);
      if (maxH - minH >= 8) {
        anomalies.push(`Inputs/selects con alturas inconsistentes (${minH}px vs ${maxH}px)`);
      }
    }

    if (anomalies.length > 0) {
      verdicts.push({
        id: `DECISION-VARIANT-CONSISTENCY-${slug}`,
        skillId: 'variant-consistency',
        skillName: variantConsistencySkill.name,
        viewId: telemetry.viewId,
        archetype: telemetry.archetype,
        status: 'adjust',
        severity: 'medium',
        currentPattern: `Variaciones desproporcionadas o de distinta familia geométrica en ${telemetry.viewId}`,
        recommendedPattern: 'Unificar tokens de border-radius, altura y padding en un único componente base para controles equivalentes',
        measuredSignals: anomalies,
        rationale:
          'Mezclar radios (rectangular redondeado vs. píldora) o alturas dispares entre controles del mismo nivel quiebra la consistencia visual y delata estilos locales desconectados del sistema de diseño.',
        tradeoffSummary:
          'Definir una escala fija de tokens (--radius-control, --control-height-sm/md) garantiza reconocimiento inmediato y consistencia en todos los estados.',
        frameworkReference: 'Juicio de Diseño: Consistencia entre Variaciones / Nielsen #4 & Design Systems',
        location: loc,
      });

      findings.push({
        id: `DECISION-VARIANT-CONSISTENCY-${slug}`,
        severity: 'medium',
        nielsenSeverity: 2,
        category: 'visual_design',
        topicId: 'superficie-y-diseno-visual',
        heuristicId: 'N4',
        componentType: 'button',
        title: `Desproporción geométrica entre variaciones de controles en ${telemetry.viewId}`,
        description: anomalies.join('. ') + '.',
        userImpact:
          'Hace que botones o campos equivalentes parezcan pertenecer a jerarquías o productos distintos, debilitando la predictibilidad.',
        frameworkReference: 'Nielsen #4: Consistencia y Estándares / Guías de Estilo',
        source: 'live',
        location: loc,
        evidence: anomalies.join(' · '),
        recommendation:
          'Estandarizar border-radius, altura y padding horizontal mediante variables CSS o un componente reutilizable único.',
      });
    }

    return { verdicts, findings };
  },
};

/**
 * Cross-view consistency pass: detects when the EXACT same control/button (e.g. "Salir" or "Configurar")
 * renders with different border-radius shape (rounded vs pill), height, or font-size across views.
 */
export function evaluateCrossViewVariantConsistency(
  telemetryByView: ViewDesignTelemetry[]
): DecisionSkillResult {
  const verdicts: DesignDecisionVerdict[] = [];
  const findings: UxFinding[] = [];

  const allSamples: StyleSampleWithView[] = [];
  for (const tel of telemetryByView) {
    for (const s of tel.visualCraft?.controlStyleSamples || []) {
      allSamples.push({
        ...s,
        viewId: tel.viewId,
        url: tel.url,
      });
    }
  }

  // Group by role + normalizedLabel (e.g. "button::salir")
  const groups = new Map<string, StyleSampleWithView[]>();
  for (const sample of allSamples) {
    const key = `${sample.role}::${sample.normalizedLabel}`;
    const list = groups.get(key) || [];
    list.push(sample);
    groups.set(key, list);
  }

  const crossAnomalies: string[] = [];
  for (const [, list] of groups.entries()) {
    const distinctViews = new Set(list.map((i) => i.viewId));
    if (distinctViews.size < 2) continue;

    const shapes = new Set(list.map((i) => i.radiusShape));
    const heights = list.map((i) => i.heightPx);
    const minH = Math.min(...heights);
    const maxH = Math.max(...heights);
    const fontSizes = list.map((i) => i.fontSizePx);
    const fsDelta = Math.max(...fontSizes) - Math.min(...fontSizes);

    const shapeMismatch = shapes.size >= 2;
    const heightMismatch = maxH - minH >= 6 && maxH / Math.max(1, minH) >= 1.18;
    const fontMismatch = fsDelta >= 3;

    if (shapeMismatch || heightMismatch || fontMismatch) {
      const sampleA = list[0];
      const sampleB =
        list.find(
          (x) =>
            x.viewId !== sampleA.viewId &&
            (x.radiusShape !== sampleA.radiusShape ||
              Math.abs(x.heightPx - sampleA.heightPx) >= 6 ||
              Math.abs(x.fontSizePx - sampleA.fontSizePx) >= 3)
        ) || list[1];

      const diffs: string[] = [];
      if (shapeMismatch) {
        diffs.push(`forma ${sampleA.radiusShape} (${sampleA.borderRadiusPx}px) vs ${sampleB.radiusShape} (${sampleB.borderRadiusPx}px)`);
      }
      if (heightMismatch) {
        diffs.push(`altura ${sampleA.heightPx}px vs ${sampleB.heightPx}px`);
      }
      if (fontMismatch) {
        diffs.push(`tipografía ${sampleA.fontSizePx}px vs ${sampleB.fontSizePx}px`);
      }

      crossAnomalies.push(
        `Control "${sampleA.normalizedLabel}" (${sampleA.role}) cambia entre ${sampleA.viewId} y ${sampleB.viewId}: ${diffs.join(', ')}`
      );
    }
  }

  if (crossAnomalies.length > 0) {
    verdicts.push({
      id: 'DECISION-VARIANT-CONSISTENCY-CROSS-VIEW',
      skillId: 'variant-consistency',
      skillName: variantConsistencySkill.name,
      viewId: 'multi-vista',
      archetype: 'general',
      status: 'critical_adjust',
      severity: 'high',
      currentPattern: `${crossAnomalies.length} control(es) idénticos cambian de forma, radio o tamaño entre vistas`,
      recommendedPattern: 'Centralizar el componente en el Design System para que toda instancia comparta radio, altura, padding y estados entre pantallas',
      measuredSignals: crossAnomalies.slice(0, 6),
      rationale:
        'Un mismo control (por ejemplo un botón de acción como "Salir" o "Configurar") no debe mutar de rectángulo redondeado a píldora ni cambiar de altura al navegar de una pantalla a otra.',
      tradeoffSummary:
        'Encapsular estas variaciones en un único componente parametrizado elimina la deriva visual entre vistas y garantiza consistencia automática al evolucionar estilos.',
      frameworkReference: 'Juicio de Diseño: Consistencia Inter-Vistas / Nielsen #4 & Design Systems',
      location: {},
    });

    findings.push({
      id: 'DECISION-VARIANT-CONSISTENCY-CROSS-VIEW',
      severity: 'high',
      nielsenSeverity: 3,
      category: 'visual_design',
      topicId: 'superficie-y-diseno-visual',
      heuristicId: 'N4',
      componentType: 'button',
      title: `Mismo componente cambia de forma/tamaño entre vistas (${crossAnomalies.length} divergencia(s))`,
      description: crossAnomalies.join('. ') + '.',
      userImpact:
        'Quiebra la consistencia entre pantallas: el usuario percibe variaciones arbitrarias de radio, altura o proporción en controles que hacen exactamente lo mismo.',
      frameworkReference: 'Nielsen #4: Consistencia y Estándares / Arquitectura de Componentes',
      source: 'live',
      location: {},
      evidence: crossAnomalies.join(' · '),
      recommendation:
        'Extraer el control a un único componente compartido con tokens fijos de `border-radius`, `height`, `padding` y estados (`default`, `hover`, `focus-visible`, `disabled`).',
    });
  }

  return { verdicts, findings };
}
