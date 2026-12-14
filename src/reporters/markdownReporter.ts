import path from 'node:path';
import { bandDisplayLabel } from '../agent/scoringEngine.js';
import {
  severityToNielsen,
  type AuditCheckStatus,
  type Severity,
  type StateCoverageStatus,
  type UxAuditReport,
  type UxFinding,
} from '../types/audit.js';

const SEVERITY_ORDER: Record<Severity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

function severityBadge(f: UxFinding): string {
  const n = f.nielsenSeverity ?? severityToNielsen(f.severity);
  const gate = f.gateTier ? ` · ${f.gateTier.toUpperCase()}` : '';
  switch (f.severity) {
    case 'critical':
      return `🔴 CRÍTICO (N${n}${gate})`;
    case 'high':
      return `🟠 ALTO (N${n}${gate})`;
    case 'medium':
      return `🟡 MEDIO (N${n}${gate})`;
    case 'low':
      return `🔵 BAJO (N${n}${gate})`;
  }
}

const STATE_ICON: Record<StateCoverageStatus, string> = {
  present: '✅ Presente',
  partial: '⚠️ Parcial',
  missing: '❌ Faltante',
  not_applicable: '— N/A',
};

const CHECK_ICON: Record<AuditCheckStatus, string> = {
  pass: '✅ PASS',
  warn: '⚠️ WARN',
  fail: '❌ FAIL',
  na: '— N/A',
};

export function sortFindingsBySeverity(findings: UxFinding[]): UxFinding[] {
  return [...findings].sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]
  );
}

export function renderMarkdownReport(report: UxAuditReport, outputDir: string): string {
  const sortedFindings = sortFindingsBySeverity(report.findings);
  const counts = {
    critical: sortedFindings.filter((f) => f.severity === 'critical').length,
    high: sortedFindings.filter((f) => f.severity === 'high').length,
    medium: sortedFindings.filter((f) => f.severity === 'medium').length,
    low: sortedFindings.filter((f) => f.severity === 'low').length,
  };

  const lines: string[] = [];

  lines.push('# Reporte de Auditoría UX/UI (Escala 0–10)');
  lines.push('');
  lines.push(`- **Fecha:** ${report.metadata.generatedAt}`);
  lines.push(`- **Versión:** ${report.metadata.toolVersion}`);
  if (report.metadata.sourceDir) {
    lines.push(
      `- **Código analizado:** \`${report.metadata.sourceDir}\` (${report.metadata.filesScanned} archivo(s))`
    );
  }
  if (report.metadata.targetUrl) {
    lines.push(
      `- **URL en vivo:** ${report.metadata.targetUrl} (${report.metadata.liveViewsScanned} vista(s) inspeccionadas)`
    );
  }
  lines.push(
    `- **Motor de razonamiento:** ${
      report.metadata.aiEnabled
        ? `Conversacional + Gemini (${report.metadata.aiModel})`
        : 'Conversacional Determinista (Reglas + Playwright + Skills Locales)'
    }`
  );
  if (report.metadata.activeSkills && report.metadata.activeSkills.length > 0) {
    lines.push(`- **Skills / Temas evaluados:** ${report.metadata.activeSkills.map((s) => `\`${s}\``).join(', ')}`);
  }
  lines.push('');

  if (report.brief && report.brief.mode !== 'none') {
    lines.push('## Brief UX de la Sesión');
    lines.push('');
    if (report.brief.userGoal) lines.push(`- **Objetivo principal:** ${report.brief.userGoal}`);
    if (report.brief.projectType) lines.push(`- **Tipo de producto:** ${report.brief.projectType}`);
    if (report.brief.targetAudience) lines.push(`- **Público objetivo:** ${report.brief.targetAudience}`);
    if (report.brief.currentProblems) lines.push(`- **Problemas actuales:** ${report.brief.currentProblems}`);
    if (report.brief.successMetrics) lines.push(`- **Métricas de éxito:** ${report.brief.successMetrics}`);
    if (report.brief.userActionsVerbs) lines.push(`- **Acciones clave (verbos):** ${report.brief.userActionsVerbs}`);
    if (report.brief.references) lines.push(`- **Referentes:** ${report.brief.references}`);
    if (report.brief.hasStyleGuide) lines.push(`- **Manual de estilo / sistema de diseño:** ${report.brief.hasStyleGuide}`);
    if (report.brief.hasMaintenanceTeam) lines.push(`- **Equipo de mantenimiento:** ${report.brief.hasMaintenanceTeam}`);
    if (report.brief.languages) lines.push(`- **Idiomas:** ${report.brief.languages}`);
    lines.push('');
  }

  lines.push('## 1. Resumen Ejecutivo, Observaciones Clave y Calificación UX (0.0 – 10.0)');
  lines.push('');
  lines.push(report.executiveSummary);
  lines.push('');

  if (report.designDecisions && report.designDecisions.length > 0) {
    lines.push('### Observaciones de Juicio de Diseño (Layout y Flujo)');
    lines.push('');
    for (const d of report.designDecisions) {
      const icon = d.status === 'critical_adjust' ? '🔴' : '🟡';
      lines.push(
        `- ${icon} **${d.skillName} (\`${d.viewId}\` · arquetipo \`${d.archetype}\`):** ${d.recommendedPattern}.`
      );
      lines.push(
        `  - *Detectado:* ${d.currentPattern} (${d.measuredSignals.join(' · ')})`
      );
      lines.push(`  - *Tradeoff:* ${d.tradeoffSummary}`);
    }
    lines.push('');
  }

  if (report.projectDesignSystem) {
    const ds = report.projectDesignSystem;
    lines.push('### Observación de Design System e Inventario de Componentes');
    lines.push('');
    lines.push(`> ${ds.consistencyObservation}`);
    lines.push('');
    lines.push(
      `- **Detalle completo (lista de componentes encontrados y patrones sin componentizar):** ver archivo independiente [\`component-inventory-report.md\`](./component-inventory-report.md)`
    );
    lines.push('');
  }

  lines.push('| Tema Evaluado | Profundidad | Nota | Nivel | Hallazgos | Fundamento |');
  lines.push('| :--- | :---: | :---: | :--- | :---: | :--- |');
  lines.push(
    `| **Nota Global UX** | — | **${report.scores.overall.toFixed(1)} / 10** | ${bandDisplayLabel(report.scores.band)} | ${sortedFindings.length} | Promedio de los ${report.scores.topicScores.length} tema(s) elegidos |`
  );
  for (const ts of report.scores.topicScores) {
    const depthLabel = ts.depth === 'overview' ? 'Panorámico' : 'Profundo';
    lines.push(
      `| ${ts.topicName} | ${depthLabel} | **${ts.score.toFixed(1)} / 10** | ${bandDisplayLabel(ts.band)} | ${ts.findingsCount} (N4:${ts.criticalCount} · N3:${ts.highCount}) | ${ts.rationale} |`
    );
  }
  lines.push('');
  lines.push(
    `**Distribución de severidad (Nielsen 0–4):** ${counts.critical} Críticos (N4) · ${counts.high} Altos (N3) · ${counts.medium} Medios (N2) · ${counts.low} Bajos (N1) — Total: ${sortedFindings.length}`
  );
  lines.push('');

  if (report.jtbd && report.jtbd.length > 0) {
    lines.push('### Contexto Jobs-to-be-Done (JTBD)');
    lines.push('');
    for (const item of report.jtbd) {
      lines.push(
        `- **${item.user}:** Cuando ${item.situation}, quiere ${item.motivation}, para poder ${item.outcome}.`
      );
    }
    lines.push('');
  }

  const activeComponentAudits = (report.componentAudit || []).filter((c) => c.status !== 'na');
  if (activeComponentAudits.length > 0) {
    lines.push('### Auditoría por Tipo de Componente (WAI-ARIA APG · WCAG 2.2 · NN/g)');
    lines.push('');
    lines.push('| Componente | Instancias | Estado | Hallazgos | Referencia APG / UX | Notas |');
    lines.push('| :--- | :---: | :---: | :---: | :--- | :--- |');
    for (const c of activeComponentAudits) {
      lines.push(
        `| **${c.displayName}** (\`${c.componentType}\`) | ${c.instancesDetected} | ${CHECK_ICON[c.status]} | ${c.findingsCount} (N4:${c.criticalCount} · N3:${c.highCount}) | ${c.apgReference} | ${c.keyNotes} |`
      );
    }
    lines.push('');
  }

  if (report.heuristicChecklist && report.heuristicChecklist.length > 0) {
    lines.push('### Matriz de Verificación Heurística (PASS / WARN / FAIL · Nielsen 0–4)');
    lines.push('');
    for (const section of report.heuristicChecklist) {
      lines.push(`#### ${section.title}`);
      lines.push('');
      lines.push('| Criterio UX | Estado | Severidad Nielsen | Principio / Referencia | Notas |');
      lines.push('| :--- | :---: | :---: | :--- | :--- |');
      for (const chk of section.checks) {
        const nTag = chk.status === 'na' ? '—' : `N${chk.nielsenSeverity ?? 0}`;
        lines.push(
          `| ${chk.label} | ${CHECK_ICON[chk.status]} | ${nTag} | ${chk.frameworkReference || '—'} | ${chk.notes} |`
        );
      }
      lines.push('');
    }
  }

  // Live Accessibility Tree & Charts summary
  if (report.liveCaptures.length > 0) {
    lines.push('### Inspección en Vivo: Árbol de Accesibilidad, Móvil y Gráficos');
    lines.push('');
    lines.push(
      '| Ruta | Controles A11y | Sin Nombre A11y | Sin Estado ARIA | Overflow Móvil | Enlaces Solo Color | Gráficos sin Alt |'
    );
    lines.push('| :--- | :---: | :---: | :---: | :---: | :---: | :---: |');
    for (const cap of report.liveCaptures) {
      const a11y = cap.accessibilityTreeSummary;
      const chart = cap.chartAudit;
      lines.push(
        `| \`${cap.routePath}\` | ${a11y?.interactiveNodesTotal ?? '—'} | ${a11y?.namelessControlsCount ?? 0} | ${a11y?.missingDynamicStateCount ?? 0} | ${cap.horizontalOverflowPx}px | ${cap.colorOnlyLinksCount} | ${chart?.chartsWithoutAccessibleName ?? 0} |`
      );
    }
    lines.push('');

    const flowCaps = report.liveCaptures.filter((c) => c.liveFlowSummary);
    if (flowCaps.length > 0) {
      lines.push('### Exploración Interactiva en Tiempo Real (Evidencia Click-Through)');
      lines.push('');
      lines.push(
        '| Ruta | Botones Probados | Sin Respuesta | Filtros Probados | Filtros sin Efecto | Paradas Tab | Sin Foco Visible | Modales (sin Esc) | Formularios (sin Valid.) |'
      );
      lines.push('| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |');
      for (const cap of flowCaps) {
        const f = cap.liveFlowSummary!;
        lines.push(
          `| \`${cap.routePath}\` | ${f.controlsTested} | ${f.deadControlsCount} | ${f.filtersTestedCount} | ${f.brokenFiltersCount} | ${f.keyboardTabStopsCount} | ${f.invisibleFocusStopsCount} | ${f.modalsOpenedCount} (${f.modalsWithoutEscapeCount}) | ${f.formsTestedCount} (${f.formsWithoutValidationCount}) |`
        );
      }
      lines.push('');
      for (const cap of flowCaps) {
        const f = cap.liveFlowSummary!;
        if (f.steps.length === 0) continue;
        lines.push(`#### Bitácora interactiva en \`${cap.routePath}\``);
        for (const step of f.steps) {
          const icon = step.outcome === 'pass' ? '✅' : step.outcome === 'warn' ? '⚠️' : '❌';
          lines.push(`- ${icon} **[\`${step.action}\`]** ${step.target} — ${step.detail}`);
        }
        lines.push('');
      }
    }
    lines.push('');
  }

  // Section 2: UI State Coverage Matrix
  lines.push('## 2. Matriz de Cobertura de Estados de Interfaz');
  lines.push('');
  if (report.stateCoverage.length === 0) {
    lines.push('_No se analizaron vistas de código fuente para construir la matriz de estados._');
  } else {
    lines.push('| Vista | Archivo | Carga (Loading) | Error | Vacío (Empty) | Validación | Confirmación |');
    lines.push('| :--- | :--- | :---: | :---: | :---: | :---: | :---: |');
    for (const cov of report.stateCoverage) {
      lines.push(
        `| \`${cov.viewId}\` | \`${cov.sourcePath || '—'}\` | ${STATE_ICON[cov.loadingState]} | ${STATE_ICON[cov.errorState]} | ${STATE_ICON[cov.emptyState]} | ${STATE_ICON[cov.formValidation]} | ${STATE_ICON[cov.successFeedback]} |`
      );
    }
  }
  lines.push('');

  // Section 3: Prioritized UX Findings
  lines.push('## 3. Hallazgos UX Priorizados por Severidad (Nielsen 4 → 1)');
  lines.push('');
  if (sortedFindings.length === 0) {
    lines.push('No se detectaron problemas UX en el alcance analizado.');
  } else {
    sortedFindings.forEach((f, idx) => {
      lines.push(`### ${idx + 1}. ${severityBadge(f)} — ${f.title}`);
      lines.push('');
      lines.push(
        `- **ID:** \`${f.id}\` | **Tema:** \`${f.topicId || 'general'}\` | **Categoría:** \`${f.category}\`${f.gateTier ? ` | **Compuerta:** \`${f.gateTier.toUpperCase()}\`` : ''}${f.heuristicId ? ` | **Heurística:** \`${f.heuristicId}\`` : ''} | **Origen:** \`${f.source}\``
      );
      const locParts: string[] = [];
      if (f.location.file) {
        locParts.push(`\`${f.location.file}${f.location.line ? `:${f.location.line}` : ''}\``);
      }
      if (f.location.url) locParts.push(f.location.url);
      if (f.location.selector) locParts.push(`selector \`${f.location.selector}\``);
      if (locParts.length > 0) {
        lines.push(`- **Ubicación:** ${locParts.join(' · ')}`);
      }
      lines.push(`- **Diagnóstico:** ${f.description}`);
      lines.push(`- **Impacto en el usuario:** ${f.userImpact}`);
      if (f.frameworkReference) {
        lines.push(`- **Principio / Referencia UX:** ${f.frameworkReference}`);
      }
      if (f.evidence) {
        lines.push(`- **Evidencia:** ${f.evidence}`);
      }
      if (f.screenshotPath) {
        const relShot = path.relative(outputDir, f.screenshotPath).replace(/\\/g, '/');
        lines.push(`- **Captura de evidencia:** \`${relShot}\``);
      }
      lines.push(`- **Recomendación:** ${f.recommendation}`);
      if (f.codeSnippet) {
        lines.push('');
        lines.push('```html');
        lines.push(f.codeSnippet);
        lines.push('```');
      }
      lines.push('');
    });
  }

  // Section 4: Navigation Map
  lines.push('## 4. Mapa de Navegación (Actual vs. Propuesto)');
  lines.push('');
  lines.push(`- **Nodo de entrada:** \`${report.navigation.entryNode}\``);
  lines.push(`- **Vistas descubiertas:** ${report.navigation.nodes.length}`);
  lines.push(`- **Profundidad máxima (clics desde Inicio):** ${report.navigation.maxDepth}`);
  lines.push(
    `- **Páginas huérfanas:** ${
      report.navigation.orphanPages.length > 0
        ? report.navigation.orphanPages.map((p) => `\`${p}\``).join(', ')
        : 'Ninguna'
    }`
  );
  lines.push(
    `- **Callejones sin salida (Dead Ends):** ${
      report.navigation.deadEndPages.length > 0
        ? report.navigation.deadEndPages.map((p) => `\`${p}\``).join(', ')
        : 'Ninguno'
    }`
  );
  lines.push('');

  lines.push('### Mapa de Navegación Actual');
  lines.push('');
  lines.push('```mermaid');
  lines.push(report.navigation.currentMermaid);
  lines.push('```');
  lines.push('');

  if (report.navigation.proposedMermaid) {
    lines.push('### Mapa de Navegación Propuesto');
    lines.push('');
    lines.push('```mermaid');
    lines.push(report.navigation.proposedMermaid);
    lines.push('```');
    lines.push('');
  }

  // Section 5: Taxonomy & Card Sorting
  lines.push('## 5. Auditoría de Taxonomía y Propuesta de Card Sorting');
  lines.push('');
  lines.push(`Se inventariaron **${report.taxonomy.totalLabels}** etiquetas visibles.`);
  lines.push('');

  if (report.taxonomy.ambiguousLabels.length > 0) {
    lines.push('### Etiquetas Ambiguas Detectadas');
    lines.push('');
    lines.push('| Etiqueta | Contexto | Vista | Problema |');
    lines.push('| :--- | :--- | :--- | :--- |');
    for (const item of report.taxonomy.ambiguousLabels.slice(0, 20)) {
      lines.push(`| "${item.label}" | \`${item.context}\` | \`${item.viewId}\` | ${item.issues.join('; ')} |`);
    }
    lines.push('');
  }

  if (report.taxonomy.inconsistentGroups.length > 0) {
    lines.push('### Inconsistencias Léxicas');
    lines.push('');
    lines.push('| Concepto | Variantes Actuales | Término Recomendado |');
    lines.push('| :--- | :--- | :--- |');
    for (const grp of report.taxonomy.inconsistentGroups) {
      lines.push(`| ${grp.concept} | ${grp.variants.join(', ')} | **${grp.recommendedLabel}** |`);
    }
    lines.push('');
  }

  lines.push('### Propuesta de Arquitectura (Open Card Sorting)');
  lines.push('');
  lines.push(report.cardSorting.methodologyNote);
  lines.push('');
  for (const cat of report.cardSorting.proposedCategories) {
    lines.push(`#### ${cat.categoryName}`);
    lines.push(`- **Justificación:** ${cat.rationale}`);
    lines.push(`- **Elementos agrupados:** ${cat.items.join(', ')}`);
    if (cat.subcategories.length > 0) {
      for (const sub of cat.subcategories) {
        lines.push(`  - *${sub.name}:* ${sub.items.join(', ')}`);
      }
    }
    lines.push('');
  }

  if (report.cardSorting.movements.length > 0) {
    lines.push('### Tabla Comparativa de Reubicación (Antes vs. Después)');
    lines.push('');
    lines.push('| Elemento / Tarjeta | Ubicación Actual | Propuesta | Justificación UX |');
    lines.push('| :--- | :--- | :--- | :--- |');
    for (const mv of report.cardSorting.movements.slice(0, 20)) {
      lines.push(`| ${mv.item} | ${mv.currentLocation} | **${mv.proposedLocation}** | ${mv.rationale} |`);
    }
    lines.push('');
  }

  // Section 6: Impact vs Effort Action Plan
  lines.push('## 6. Plan de Mejoras Accionable (Impacto vs. Esfuerzo)');
  lines.push('');
  lines.push('### Quick Wins (Alto Impacto / Bajo Esfuerzo)');
  for (const qw of report.quickWins) {
    lines.push(`- [ ] ${qw}`);
  }
  lines.push('');
  lines.push('### Proyectos Mayores y Mejoras Estructurales (Alto Impacto / Esfuerzo Medio-Alto)');
  for (const si of report.structuralImprovements) {
    lines.push(`- [ ] ${si}`);
  }
  lines.push('');

  if (report.waivers && report.waivers.length > 0) {
    const noTriggerCount = report.waivers.filter((w) => w.hasNoTrigger).length;
    lines.push('## 7. Libro de Excepciones y Deuda UX (`ux-waiver:` / `shortcut:`)');
    lines.push('');
    lines.push(
      `Se registraron **${report.waivers.length}** marcador(es) (${noTriggerCount} sin trigger de revisión). Los waivers aplican únicamente a hallazgos \`Reflex\`/\`Finish\`; los bloqueos \`Floor\` nunca se dispensan.`
    );
    lines.push('');
    for (const w of report.waivers) {
      const triggerTxt = w.upgradeTrigger
        ? `revisar cuando: ${w.upgradeTrigger}`
        : '`sin-trigger` (riesgo de deuda silenciosa)';
      lines.push(
        `- \`${w.file}:${w.line}\` [\`${w.marker}\` · \`${w.ruleOrScope}\`]: ${w.reason} — ${triggerTxt}`
      );
    }
    lines.push('');
  }

  if (report.notChecked && report.notChecked.length > 0) {
    lines.push('## No verificado en esta corrida');
    lines.push('');
    for (const item of report.notChecked) {
      lines.push(`- ${item}`);
    }
    lines.push('');
  }

  lines.push('> Para revisar y aplicar de forma controlada las propuestas sobre el código fuente, usa `/apply` en el chat o ejecuta:');
  lines.push('> ```bash');
  lines.push('> ux-audit apply --plan ./ux-report/ux-fix-plan.json');
  lines.push('> ```');

  return lines.join('\n');
}
