import type { DesignDecisionVerdict, UxFinding } from '../../../types/audit.js';
import type { DecisionSkillContext, DecisionSkillResult, DeterministicDecisionSkill } from './types.js';

export const navigationLayoutSkill: DeterministicDecisionSkill = {
  id: 'navigation-layout',
  name: 'Arquitectura de Navegación (Top Nav vs. Left Sidebar)',
  referenceDoc: 'design-decision-trees.md#6-skill-determinista-navegación-principal--top-nav-vs-left-sidebar-navigation-layout',
  evaluate(ctx: DecisionSkillContext): DecisionSkillResult {
    const { telemetry, overrides, slug } = ctx;
    const verdicts: DesignDecisionVerdict[] = [];
    const findings: UxFinding[] = [];
    const nav = telemetry.navigationLayout;
    const loc = { file: telemetry.sourcePath, url: telemetry.url };

    const maxTopNavItems = overrides.maxTopNavItems ?? 7;

    if (!nav.hasLeftSidebar && nav.topNavItemCount > maxTopNavItems) {
      const signals = [
        `Navegación horizontal superior con ${nav.topNavItemCount} ítems de primer nivel (límite recomendado: ${maxTopNavItems})`,
        'Sin sidebar lateral de navegación',
      ];

      verdicts.push({
        id: `DECISION-NAV-LAYOUT-${slug}`,
        skillId: 'navigation-layout',
        skillName: navigationLayoutSkill.name,
        viewId: telemetry.viewId,
        archetype: telemetry.archetype,
        status: 'adjust',
        severity: 'medium',
        currentPattern: `Top Nav horizontal saturada (${nav.topNavItemCount} enlaces)`,
        recommendedPattern: 'Migrar a Left Sidebar colapsable (o agrupar en 4–6 categorías madre en Top Nav)',
        measuredSignals: signals,
        rationale:
          `Una barra superior con ${nav.topNavItemCount} opciones supera el umbral cognitivo de 5–7 ítems (Ley de Hick) y tiende a envolver en dos líneas en pantallas medianas.`,
        tradeoffSummary:
          'Si la app tiene múltiples módulos operativos (SaaS/ERP), un Left Sidebar colapsable escala mejor y soporta 2 niveles claros; si es un sitio simple, conviene reagrupar en 4–6 categorías mediante Card Sorting.',
        frameworkReference: 'Juicio de Diseño: Top Nav vs. Left Sidebar / Ley de Hick & AI',
        location: loc,
      });

      findings.push({
        id: `DECISION-NAV-TOP-TO-SIDEBAR-${slug}`,
        severity: 'medium',
        nielsenSeverity: 2,
        category: 'navigation',
        topicId: 'arquitectura-de-la-informacion',
        heuristicId: 'N8',
        componentType: 'menu-navigation',
        title: `Barra superior saturada (${nav.topNavItemCount} destinos) en ${telemetry.viewId} — considerar Left Sidebar o agrupación`,
        description: `La navegación superior concentra ${nav.topNavItemCount} destinos horizontales (umbral recomendado <= ${maxTopNavItems}).`,
        userImpact:
          'Aumenta el tiempo de búsqueda visual (Ley de Hick) y provoca quiebres de línea o truncamiento en portátiles de 1280px.',
        frameworkReference: 'Juicio de Diseño: Navegación Principal (Top Nav vs. Left Sidebar) / Ley de Hick',
        source: telemetry.url ? 'live' : 'static',
        location: loc,
        evidence: signals.join(' · '),
        recommendation:
          'Si la aplicación es un workspace/dashboard con módulos crecientes, migrar a Left Sidebar colapsable agrupado en categorías; si no, reducir Top Nav a 4–6 categorías madre.',
      });
    }

    return { verdicts, findings };
  },
};
