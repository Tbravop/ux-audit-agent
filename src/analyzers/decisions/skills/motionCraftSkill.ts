import type { DesignDecisionVerdict, UxFinding } from '../../../types/audit.js';
import type { DecisionSkillContext, DecisionSkillResult, DeterministicDecisionSkill } from './types.js';

export const motionCraftSkill: DeterministicDecisionSkill = {
  id: 'motion-craft',
  name: 'Higiene Motion y Micro-interacciones',
  referenceDoc: 'motion-and-microinteractions.md',
  evaluate(ctx: DecisionSkillContext): DecisionSkillResult {
    const { telemetry, slug } = ctx;
    const verdicts: DesignDecisionVerdict[] = [];
    const findings: UxFinding[] = [];
    const motion = telemetry.visualCraft?.motionCraft;

    if (!motion) {
      return { verdicts, findings };
    }

    const loc = { file: telemetry.sourcePath, url: telemetry.url };
    const signals: string[] = [];

    if (motion.transitionAllCount > 0) {
      signals.push(`transition: all (${motion.transitionAllCount} regla(s))`);
    }
    if (motion.layoutAnimatingCount > 0) {
      signals.push(`animación de propiedades de layout (${motion.layoutAnimatingCount} regla(s))`);
    }
    if (motion.animatedFocusRingCount > 0) {
      signals.push(`focus ring animado (${motion.animatedFocusRingCount} regla(s))`);
    }
    if (motion.hasMotionRules && !motion.hasReducedMotionMedia) {
      signals.push('reglas de movimiento activas sin @media (prefers-reduced-motion: reduce)');
    }
    if (motion.unmutedAutoplayVideosCount > 0) {
      signals.push(`${motion.unmutedAutoplayVideosCount} <video autoplay> sin muted`);
    }

    if (signals.length === 0) {
      return { verdicts, findings };
    }

    verdicts.push({
      id: `DECISION-MOTION-CRAFT-${slug}`,
      skillId: 'motion-craft',
      skillName: motionCraftSkill.name,
      viewId: telemetry.viewId,
      archetype: telemetry.archetype,
      status: 'critical_adjust',
      severity: 'high',
      currentPattern: `Higiene motion incompleta (${signals.join(' · ')})`,
      recommendedPattern:
        'Restringir transiciones a `transform`/`opacity` (60 fps), mantener foco instantáneo y añadir `@media (prefers-reduced-motion: reduce)`',
      measuredSignals: signals,
      rationale:
        'Las animaciones que alteran layout, usan `transition: all`, retardan el focus ring o ignoran `prefers-reduced-motion` degradan fluidez (< 24/60 fps) y violan accesibilidad vestibular.',
      tradeoffSummary:
        'Usar propiedades compuestas en GPU con tokens `--dur-micro/short/long` y salidas 60–75 % más rápidas ofrece sensación de alto oficio sin costo de rendimiento ni barreras A11y.',
      frameworkReference: 'Motion Craft (Video 1 & 2 #3 · 60 fps) / Hallmark Gates 10a, 15, 27, 28a (Floor)',
      location: loc,
    });

    findings.push({
      id: `DECISION-MOTION-CRAFT-${slug}`,
      severity: 'high',
      nielsenSeverity: 3,
      gateTier: 'floor',
      category: 'motion_craft',
      topicId: 'microinteracciones-y-motion-craft',
      heuristicId: 'N7',
      title: `Defectos de higiene Motion / rendimiento 60 fps en ${telemetry.viewId}`,
      description: `Se detectaron incumplimientos Floor de movimiento y accesibilidad: ${signals.join('; ')}.`,
      userImpact:
        'Genera tirones visuales en dispositivos reales, dificulta el seguimiento del foco por teclado y afecta a usuarios con sensibilidad al movimiento.',
      frameworkReference: 'Motion Craft / WCAG 2.3.3 / Hallmark Motion Floor Gates',
      source: telemetry.url ? 'live' : 'static',
      location: loc,
      evidence: motion.samples.length > 0 ? motion.samples.join(' · ') : signals.join(' · '),
      recommendation:
        'Reemplazar `transition: all` y propiedades de layout por `transform`/`opacity`, quitar `outline` de cualquier `transition`, silenciar videos `autoplay` y declarar `@media (prefers-reduced-motion: reduce)`.',
    });

    return { verdicts, findings };
  },
};
