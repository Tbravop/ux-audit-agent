import type { DesignDecisionVerdict, UxFinding } from '../../../types/audit.js';
import type { DecisionSkillContext, DecisionSkillResult, DeterministicDecisionSkill } from './types.js';

export const dashboardDensitySkill: DeterministicDecisionSkill = {
  id: 'dashboard-density',
  name: 'Densidad de Dashboard y Espacio Útil (Doble Sidebar / KPIs)',
  referenceDoc: 'design-decision-trees.md#5-skill-determinista-densidad-de-dashboard-y-doble-sidebar-dashboard-density',
  evaluate(ctx: DecisionSkillContext): DecisionSkillResult {
    const { telemetry, overrides, slug } = ctx;
    const verdicts: DesignDecisionVerdict[] = [];
    const findings: UxFinding[] = [];
    const nav = telemetry.navigationLayout;
    const data = telemetry.dataDensity;
    const loc = { file: telemetry.sourcePath, url: telemetry.url };

    const maxPrimaryKpis = overrides.maxPrimaryKpis ?? 6;

    // 1. Double sidebar antipattern or cramped main content area (< 62% of desktop viewport)
    if (nav.hasDoubleSidebar || (nav.hasLeftSidebar && nav.mainContentWidthRatio < 0.62)) {
      const pct = Math.round(nav.mainContentWidthRatio * 100);
      const signals = [
        ...(nav.hasDoubleSidebar ? ['Doble barra lateral detectada simultáneamente (Nav + Filtros/Panel)'] : []),
        `Ancho útil restante para <main>: ${pct}% del viewport`,
        ...(data.maxTableColumns >= 5 ? [`Tabla de ${data.maxTableColumns} columnas`] : []),
      ];

      verdicts.push({
        id: `DECISION-DOUBLE-SIDEBAR-${slug}`,
        skillId: 'dashboard-density',
        skillName: dashboardDensitySkill.name,
        viewId: telemetry.viewId,
        archetype: telemetry.archetype,
        status: 'critical_adjust',
        severity: 'high',
        currentPattern: `Doble sidebar fijo dejando solo ~${pct}% de ancho al contenido principal`,
        recommendedPattern: 'Eliminar o volver colapsable el panel secundario (mover filtros a Top Bar o Side Drawer)',
        measuredSignals: signals,
        rationale:
          'Dos paneles laterales fijos compiten por el ancho horizontal en desktop y comprimen los gráficos y columnas de datos.',
        tradeoffSummary:
          'Mantener 1 único sidebar de navegación (colapsable) y mover filtros a Top Bar o Drawer devuelve >= 75% de ancho útil al dashboard.',
        frameworkReference: 'Juicio de Diseño: Densidad de Dashboard / Patrones Enterprise',
        location: loc,
      });

      findings.push({
        id: `DECISION-DASHBOARD-DOUBLE-SIDEBAR-${slug}`,
        severity: 'high',
        nielsenSeverity: 3,
        category: 'visual_design',
        topicId: 'superficie-y-diseno-visual',
        heuristicId: 'N8',
        title: `Antipatrón de doble sidebar reduciendo espacio útil (~${pct}%) en ${telemetry.viewId}`,
        description:
          'Coexisten dos paneles laterales fijos (navegación + filtros/panel auxiliar), dejando menos del 62% del ancho horizontal para el contenido principal.',
        userImpact:
          'Aplasta visualmente las tablas y gráficos, forzando scroll horizontal y fatiga visual.',
        frameworkReference: 'Juicio de Diseño: Densidad y Espacio Útil en Dashboards',
        source: telemetry.url ? 'live' : 'static',
        location: loc,
        evidence: signals.join(' · '),
        recommendation:
          'Dejar solo la navegación principal en el lateral (con opción colapsable) y reubicar el segundo panel en una barra superior o Drawer bajo demanda.',
      });
    }

    // 2. KPI overload (> 6 KPI cards at same hierarchy)
    if (data.kpiCardCount > maxPrimaryKpis) {
      const signals = [
        `${data.kpiCardCount} tarjetas KPI visibles simultáneamente (límite recomendado: ${maxPrimaryKpis})`,
      ];

      verdicts.push({
        id: `DECISION-KPI-OVERLOAD-${slug}`,
        skillId: 'dashboard-density',
        skillName: dashboardDensitySkill.name,
        viewId: telemetry.viewId,
        archetype: telemetry.archetype,
        status: 'adjust',
        severity: 'medium',
        currentPattern: `${data.kpiCardCount} tarjetas KPI en el mismo nivel visual`,
        recommendedPattern: 'Priorizar 3–5 KPIs primarios arriba (ligados a objetivos FOP) y agrupar métricas secundarias',
        measuredSignals: signals,
        rationale:
          'Mostrar demasiados indicadores con el mismo peso visual diluye qué métrica requiere acción inmediata.',
        tradeoffSummary:
          'Destacar 3–5 KPIs clave (y llevar el resto a pestañas o vistas de detalle) acelera la toma de decisiones ejecutivas sin perder profundidad analítica.',
        frameworkReference: 'Juicio de Diseño: Dashboards & FOP / Ley de Miller',
        location: loc,
      });

      findings.push({
        id: `DECISION-DASHBOARD-KPI-OVERLOAD-${slug}`,
        severity: 'medium',
        nielsenSeverity: 2,
        category: 'data_visualization',
        topicId: 'visualizacion-datos-y-analitica',
        heuristicId: 'N8',
        title: `Sobrecarga de KPIs (${data.kpiCardCount} tarjetas) sin jerarquía en ${telemetry.viewId}`,
        description: `Se detectaron ${data.kpiCardCount} tarjetas KPI compitiendo en el mismo nivel visual (máx. recomendado: ${maxPrimaryKpis}).`,
        userImpact:
          'Aumenta el ruido cognitivo y dificulta identificar qué indicadores realmente requieren atención inmediata.',
        frameworkReference: 'Visualización de Datos y FOP / Ley de Miller',
        source: telemetry.url ? 'live' : 'static',
        location: loc,
        evidence: signals.join(' · '),
        recommendation:
          'Reducir la fila superior a 3–5 KPIs accionables vinculados a objetivos FOP y agrupar métricas secundarias en pestañas o bloques colapsables.',
      });
    }

    return { verdicts, findings };
  },
};
