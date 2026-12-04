import type { DesignDecisionVerdict, UxFinding } from '../../../types/audit.js';
import type { DecisionSkillContext, DecisionSkillResult, DeterministicDecisionSkill } from './types.js';

export const filterPlacementSkill: DeterministicDecisionSkill = {
  id: 'filter-placement',
  name: 'Ubicación de Filtros (Arriba vs. Izquierda vs. Drawer)',
  referenceDoc: 'design-decision-trees.md#1-skill-determinista-ubicación-de-filtros-filter-placement',
  evaluate(ctx: DecisionSkillContext): DecisionSkillResult {
    const { telemetry, overrides, slug } = ctx;
    const verdicts: DesignDecisionVerdict[] = [];
    const findings: UxFinding[] = [];

    const fl = telemetry.filterLayout;
    const nav = telemetry.navigationLayout;
    const data = telemetry.dataDensity;
    const maxTopBarFilters = overrides.maxTopBarFilters ?? 5;
    const maxTopBarHeightPx = overrides.maxTopBarHeightPx ?? 120;

    if (fl.filterCount === 0 || fl.position === 'none') {
      return { verdicts, findings };
    }

    const loc = { file: telemetry.sourcePath, url: telemetry.url };

    // Case A: Filters on the left with a small filter count + wide table or dashboard -> move to Top Bar
    if (
      fl.position === 'left' &&
      fl.filterCount <= maxTopBarFilters &&
      (data.maxTableColumns >= 6 || data.chartCount > 0 || nav.hasLeftSidebar)
    ) {
      const signals = [
        `Posición actual: panel lateral izquierdo (${fl.widthPx > 0 ? `${fl.widthPx}px` : 'aside'})`,
        `${fl.filterCount} filtro(s) detectados (<= ${maxTopBarFilters})`,
        ...(data.maxTableColumns >= 6 ? [`Tabla ancha de ${data.maxTableColumns} columnas`] : []),
        ...(data.chartCount > 0 ? [`${data.chartCount} gráfico(s) analíticos`] : []),
        ...(nav.hasLeftSidebar ? ['Ya existe un sidebar de navegación izquierdo fijo'] : []),
      ];

      verdicts.push({
        id: `DECISION-FILTER-PLACEMENT-TOP-${slug}`,
        skillId: 'filter-placement',
        skillName: filterPlacementSkill.name,
        viewId: telemetry.viewId,
        archetype: telemetry.archetype,
        status: nav.hasLeftSidebar ? 'critical_adjust' : 'adjust',
        severity: nav.hasLeftSidebar ? 'high' : 'medium',
        currentPattern: `Filtros en panel lateral izquierdo (${fl.filterCount} controles)`,
        recommendedPattern: 'Mover filtros a Barra Horizontal Superior (Top Filter Bar)',
        measuredSignals: signals,
        rationale:
          `Con solo ${fl.filterCount} filtro(s) en una vista ${telemetry.archetype}, un panel lateral fijo desperdicia ancho horizontal valioso que requieren las columnas de datos y gráficos.`,
        tradeoffSummary:
          'Top Filter Bar maximiza el 100% del ancho útil para tablas/gráficos y evita competir con la navegación lateral; reserva el panel izquierdo solo cuando existan >= 6 facetas.',
        frameworkReference: 'Árbol de Decisión UX: Ubicación de Filtros / NN/g Filter Placement',
        location: loc,
      });

      findings.push({
        id: `DECISION-FILTER-PLACEMENT-${slug}`,
        severity: nav.hasLeftSidebar ? 'high' : 'medium',
        nielsenSeverity: nav.hasLeftSidebar ? 3 : 2,
        category: 'heuristics',
        topicId: 'esqueleto-e-interaccion',
        heuristicId: 'N8',
        title: `Filtros compactos (${fl.filterCount}) en panel izquierdo comprimiendo el contenido de ${telemetry.viewId}`,
        description: `Se detectaron ${fl.filterCount} filtros ubicados en un panel lateral izquierdo junto a ${data.maxTableColumns >= 6 ? `una tabla de ${data.maxTableColumns} columnas` : 'visualizaciones de dashboard'}${nav.hasLeftSidebar ? ' y un sidebar de navegación fijo' : ''}.`,
        userImpact:
          'Reduce el espacio útil horizontal para leer tablas y métricas, provocando compresión de columnas o scroll horizontal innecesario.',
        frameworkReference: 'Juicio de Diseño: Ubicación de Filtros (Top Bar vs. Left Sidebar) / NN/g',
        source: telemetry.url ? 'live' : 'static',
        location: loc,
        evidence: signals.join(' · '),
        recommendation:
          'Mover estos filtros compactos a una Barra Horizontal Superior (Top Filter Bar) encima de los datos, liberando el ancho completo para el dashboard/tabla.',
      });
    }

    // Case B: Many filters (>= 6) or multi-row wrapping on top bar -> Left Faceted Sidebar or Collapsible Drawer
    const topOverloaded =
      fl.position === 'top' &&
      (fl.filterCount > maxTopBarFilters ||
        fl.wrapsMultipleRows ||
        fl.heightPx > maxTopBarHeightPx);

    if (topOverloaded) {
      const targetPattern = nav.hasLeftSidebar
        ? 'Botón "Filtros (N)" + Side Drawer colapsable (evita doble sidebar)'
        : 'Panel Lateral Izquierdo de Facetas (Left Faceted Sidebar, 240–280px)';

      const signals = [
        `Posición actual: barra superior (${fl.heightPx > 0 ? `${fl.heightPx}px alto` : 'top'})`,
        `${fl.filterCount} controles de filtro detectados`,
        ...(fl.wrapsMultipleRows ? ['Barra de filtros envuelve en >= 2 filas'] : []),
        ...(nav.hasLeftSidebar ? ['Sidebar de navegación izquierdo presente'] : ['Sin sidebar de navegación izquierdo fijo']),
      ];

      verdicts.push({
        id: `DECISION-FILTER-WRAP-${slug}`,
        skillId: 'filter-placement',
        skillName: filterPlacementSkill.name,
        viewId: telemetry.viewId,
        archetype: telemetry.archetype,
        status: 'adjust',
        severity: 'medium',
        currentPattern: `Barra superior sobrecargada (${fl.filterCount} filtros${fl.heightPx > 0 ? `, ${fl.heightPx}px` : ''})`,
        recommendedPattern: targetPattern,
        measuredSignals: signals,
        rationale:
          'Una barra superior con demasiados filtros o múltiples filas empuja las métricas y resultados fuera del área visible inicial (above-the-fold).',
        tradeoffSummary: nav.hasLeftSidebar
          ? 'Como ya existe navegación lateral fija, un Drawer colapsable ("Filtros (N)") evita el antipatrón de doble sidebar y limpia la cabecera.'
          : 'Un panel izquierdo de facetas (240–280px) permite escanear verticalmente >= 6 filtros sin robar altura vertical a los resultados.',
        frameworkReference: 'Árbol de Decisión UX: Ubicación de Filtros / Baymard & NN/g',
        location: loc,
      });

      findings.push({
        id: `DECISION-FILTER-WRAP-${slug}`,
        severity: 'medium',
        nielsenSeverity: 2,
        category: 'heuristics',
        topicId: 'esqueleto-e-interaccion',
        heuristicId: 'N8',
        title: `Barra superior de filtros saturada (${fl.filterCount} filtros) en ${telemetry.viewId}`,
        description: `Los filtros superiores superan la capacidad recomendada (${fl.filterCount} controles${fl.heightPx > 0 ? `, ${fl.heightPx}px de alto` : ''}), empujando el contenido principal hacia abajo.`,
        userImpact:
          'Obliga a hacer scroll para ver resultados y dificulta escanear facetas múltiples de forma ordenada.',
        frameworkReference: 'Juicio de Diseño: Ubicación de Filtros (Top Bar vs. Left Sidebar / Drawer)',
        source: telemetry.url ? 'live' : 'static',
        location: loc,
        evidence: signals.join(' · '),
        recommendation: `Adoptar ${targetPattern}, dejando visibles arriba solo la búsqueda y los 2–3 filtros de mayor frecuencia.`,
      });
    }

    // Case C: >= 3 filters without active filter chips or clear button
    if (fl.filterCount >= 3 && !fl.hasActiveFilterChips && !fl.hasClearFilters) {
      findings.push({
        id: `DECISION-FILTER-CHIPS-${slug}`,
        severity: 'low',
        nielsenSeverity: 1,
        category: 'heuristics',
        topicId: 'esqueleto-e-interaccion',
        heuristicId: 'N1',
        title: `Vista con ${fl.filterCount} filtros sin chips activos ni acción "Limpiar filtros" en ${telemetry.viewId}`,
        description:
          'Existen múltiples filtros pero no se detectó un resumen de filtros aplicados (chips removibles) ni un botón rápido para restablecer filtros.',
        userImpact:
          'El usuario puede olvidar qué filtros dejó activos y creer erróneamente que faltan registros en el sistema.',
        frameworkReference: 'Juicio de Diseño: Visibilidad de Filtros / Nielsen #1 & #3',
        source: telemetry.url ? 'live' : 'static',
        location: loc,
        evidence: `${fl.filterCount} controles de filtro sin chips activos ni botón de restablecimiento.`,
        recommendation:
          'Mostrar chips removibles por cada filtro activo junto a un enlace "Restablecer filtros" cuando haya >= 1 filtro aplicado.',
      });
    }

    return { verdicts, findings };
  },
};
