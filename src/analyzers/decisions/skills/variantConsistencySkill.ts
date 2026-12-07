import type { DesignDecisionVerdict, UxFinding, ViewDesignTelemetry } from '../../../types/audit.js';
import type { DecisionSkillContext, DecisionSkillResult, DeterministicDecisionSkill } from './types.js';

type StyleSampleWithView = {
  viewId: string;
  url?: string;
  role: 'button' | 'input-select' | 'badge' | 'tab' | 'header';
  normalizedLabel: string;
  selector: string;
  heightPx: number;
  borderRadiusPx: number;
  radiusShape: 'square' | 'rounded' | 'pill';
  fontSizePx: number;
  fontWeight?: string;
  paddingX: number;
  backgroundColor?: string;
  borderColor?: string;
  textColor?: string;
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
 * Cross-view consistency & exact identity pass:
 * 1. Exact same component across views (e.g. button "Salir", "Configurar", or <header> chrome) MUST be identical
 *    in shape (border-radius), height, font-size, padding, background, and border colors.
 * 2. Components of the same family (buttons, inputs/selects, badges, tabs) across different views MUST stay coherent
 *    in border-radius family and height/typography scale even when their labels differ.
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

  // A. Exact component identity across views (same role + normalizedLabel)
  const groups = new Map<string, StyleSampleWithView[]>();
  for (const sample of allSamples) {
    const key = `${sample.role}::${sample.normalizedLabel}`;
    const list = groups.get(key) || [];
    list.push(sample);
    groups.set(key, list);
  }

  const identityAnomalies: string[] = [];
  for (const [, list] of groups.entries()) {
    const distinctViews = new Set(list.map((i) => i.viewId));
    if (distinctViews.size < 2) continue;

    const sampleA = list[0];
    const divergent = list.find((b) => {
      if (b.viewId === sampleA.viewId) return false;
      const shapeDiff = b.radiusShape !== sampleA.radiusShape || Math.abs(b.borderRadiusPx - sampleA.borderRadiusPx) >= 6;
      const heightDiff = Math.abs(b.heightPx - sampleA.heightPx) >= 5;
      const fontDiff = Math.abs(b.fontSizePx - sampleA.fontSizePx) >= 2;
      const padDiff = sampleA.role !== 'header' && Math.abs(b.paddingX - sampleA.paddingX) >= 12;
      const bgDiff =
        Boolean(sampleA.backgroundColor && b.backgroundColor) &&
        sampleA.backgroundColor !== b.backgroundColor;
      const borderDiff =
        sampleA.role !== 'header' &&
        Boolean(sampleA.borderColor && b.borderColor) &&
        sampleA.borderColor !== b.borderColor;
      return shapeDiff || heightDiff || fontDiff || padDiff || bgDiff || borderDiff;
    });

    if (divergent) {
      const diffs: string[] = [];
      if (divergent.radiusShape !== sampleA.radiusShape || Math.abs(divergent.borderRadiusPx - sampleA.borderRadiusPx) >= 6) {
        diffs.push(`radio ${sampleA.radiusShape} (${sampleA.borderRadiusPx}px) vs ${divergent.radiusShape} (${divergent.borderRadiusPx}px)`);
      }
      if (Math.abs(divergent.heightPx - sampleA.heightPx) >= 5) {
        diffs.push(`altura ${sampleA.heightPx}px vs ${divergent.heightPx}px`);
      }
      if (Math.abs(divergent.fontSizePx - sampleA.fontSizePx) >= 2) {
        diffs.push(`tipografía ${sampleA.fontSizePx}px vs ${divergent.fontSizePx}px`);
      }
      if (sampleA.role !== 'header' && Math.abs(divergent.paddingX - sampleA.paddingX) >= 12) {
        diffs.push(`padding horizontal ${sampleA.paddingX}px vs ${divergent.paddingX}px`);
      }
      if (sampleA.backgroundColor && divergent.backgroundColor && sampleA.backgroundColor !== divergent.backgroundColor) {
        diffs.push(`fondo ${sampleA.backgroundColor} vs ${divergent.backgroundColor}`);
      }
      if (sampleA.role !== 'header' && sampleA.borderColor && divergent.borderColor && sampleA.borderColor !== divergent.borderColor) {
        diffs.push(`borde ${sampleA.borderColor} vs ${divergent.borderColor}`);
      }

      identityAnomalies.push(
        `Mismo componente "${sampleA.normalizedLabel}" (${sampleA.role}) difiere entre ${sampleA.viewId} y ${divergent.viewId}: ${diffs.join(', ')}`
      );
    }
  }

  // B. Cross-view component family coherence (different labels of same role across different views)
  const familyAnomalies: string[] = [];
  const familyRoles: Array<{ role: 'button' | 'input-select' | 'badge' | 'tab'; label: string }> = [
    { role: 'button', label: 'Botones' },
    { role: 'input-select', label: 'Inputs y Selects' },
    { role: 'badge', label: 'Badges/Chips' },
    { role: 'tab', label: 'Pestañas (Tabs)' },
  ];

  for (const fam of familyRoles) {
    const items = allSamples.filter((s) => s.role === fam.role);
    const viewsSet = new Set(items.map((i) => i.viewId));
    if (viewsSet.size < 2) continue;

    // Compare distinct views' radius families (rounded vs pill)
    const roundedItem = items.find((i) => i.radiusShape === 'rounded');
    const pillItem = items.find((i) => i.radiusShape === 'pill' && (!roundedItem || i.viewId !== roundedItem.viewId));
    if (roundedItem && pillItem && fam.role !== 'tab') {
      familyAnomalies.push(
        `${fam.label} pierden coherencia entre vistas: en ${roundedItem.viewId} usan rectángulo redondeado ("${roundedItem.normalizedLabel}", ${roundedItem.borderRadiusPx}px) y en ${pillItem.viewId} usan pill ("${pillItem.normalizedLabel}", ${pillItem.borderRadiusPx}px)`
      );
    }

    // Compare heights across distinct views
    let minItem = items[0];
    let maxItem = items[0];
    for (const it of items) {
      if (it.heightPx < minItem.heightPx) minItem = it;
      if (it.heightPx > maxItem.heightPx) maxItem = it;
    }
    const minDelta = fam.role === 'badge' ? 8 : 10;
    if (
      minItem.viewId !== maxItem.viewId &&
      maxItem.heightPx - minItem.heightPx >= minDelta &&
      maxItem.heightPx / Math.max(1, minItem.heightPx) >= 1.25
    ) {
      familyAnomalies.push(
        `${fam.label} tienen alturas incoherentes entre vistas: ${minItem.heightPx}px en ${minItem.viewId} ("${minItem.normalizedLabel}") vs ${maxItem.heightPx}px en ${maxItem.viewId} ("${maxItem.normalizedLabel}")`
      );
    }
  }

  const allCrossAnomalies = [...identityAnomalies, ...familyAnomalies];

  if (allCrossAnomalies.length > 0) {
    verdicts.push({
      id: 'DECISION-VARIANT-CONSISTENCY-CROSS-VIEW',
      skillId: 'variant-consistency',
      skillName: variantConsistencySkill.name,
      viewId: 'multi-vista',
      archetype: 'general',
      status: identityAnomalies.length > 0 ? 'critical_adjust' : 'adjust',
      severity: identityAnomalies.length > 0 ? 'high' : 'medium',
      currentPattern:
        identityAnomalies.length > 0
          ? `${identityAnomalies.length} componente(s) idénticos difieren entre vistas y ${familyAnomalies.length} incoherencia(s) de familia`
          : `${familyAnomalies.length} familia(s) de componentes pierden coherencia visual entre vistas`,
      recommendedPattern:
        'Centralizar cada componente en el Design System para que instancias idénticas sean 100% iguales y controles de la misma familia compartan tokens de radio, altura, tipografía y color en todas las vistas',
      measuredSignals: allCrossAnomalies.slice(0, 6),
      rationale:
        'Si un mismo componente cambia de forma, tamaño o color entre pantallas —o si botones/inputs equivalentes usan estilos distintos por vista— el sistema pierde coherencia y confianza visual.',
      tradeoffSummary:
        'Encapsular estas piezas en componentes compartidos con tokens fijos garantiza identidad exacta entre pantallas y evita deriva visual al agregar nuevas vistas.',
      frameworkReference: 'Juicio de Diseño: Identidad y Coherencia Inter-Vistas / Nielsen #4 & Design Systems',
      location: {},
    });

    findings.push({
      id: 'DECISION-VARIANT-CONSISTENCY-CROSS-VIEW',
      severity: identityAnomalies.length > 0 ? 'high' : 'medium',
      nielsenSeverity: identityAnomalies.length > 0 ? 3 : 2,
      category: 'visual_design',
      topicId: 'superficie-y-diseno-visual',
      heuristicId: 'N4',
      componentType: 'button',
      title: `Incoherencia o divergencia de componentes entre vistas (${allCrossAnomalies.length} caso(s))`,
      description: allCrossAnomalies.join('. ') + '.',
      userImpact:
        'Al viajar entre pantallas del mismo proyecto, los controles iguales mutan de forma/tamaño/color o pierden coherencia de familia, confundiendo el modelo mental del usuario.',
      frameworkReference: 'Nielsen #4: Consistencia y Estándares / Arquitectura de Componentes',
      source: 'live',
      location: {},
      evidence: allCrossAnomalies.join(' · '),
      recommendation:
        'Unificar los controles en componentes reutilizables compartidos con tokens de `border-radius`, `height`, `padding`, `font-size`, colores y estados consistentes en todas las vistas.',
    });
  }

  return { verdicts, findings };
}
