import path from 'node:path';
import { bandDisplayLabel } from '../agent/scoringEngine.js';
import {
  severityToNielsen,
  type AuditCheckStatus,
  type StateCoverageStatus,
  type UxAuditReport,
} from '../types/audit.js';
import { sortFindingsBySeverity } from './markdownReporter.js';

function esc(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stateBadge(status: StateCoverageStatus): string {
  const map: Record<StateCoverageStatus, { cls: string; label: string }> = {
    present: { cls: 'badge-ok', label: 'Presente' },
    partial: { cls: 'badge-warn', label: 'Parcial' },
    missing: { cls: 'badge-err', label: 'Faltante' },
    not_applicable: { cls: 'badge-na', label: 'N/A' },
  };
  const cfg = map[status];
  return `<span class="badge ${cfg.cls}">${cfg.label}</span>`;
}

function checkBadge(status: AuditCheckStatus): string {
  const map: Record<AuditCheckStatus, { cls: string; label: string }> = {
    pass: { cls: 'badge-ok', label: 'PASS' },
    warn: { cls: 'badge-warn', label: 'WARN' },
    fail: { cls: 'badge-err', label: 'FAIL' },
    na: { cls: 'badge-na', label: 'N/A' },
  };
  const cfg = map[status];
  return `<span class="badge ${cfg.cls}">${cfg.label}</span>`;
}

function scoreToneClass(score: number): string {
  if (score >= 8.0) return 'score-good';
  if (score >= 6.0) return 'score-mid';
  if (score >= 4.0) return 'score-warn';
  return 'score-bad';
}

export function renderHtmlReport(report: UxAuditReport, outputDir: string): string {
  const findings = sortFindingsBySeverity(report.findings);
  const topicIds = Array.from(new Set(findings.map((f) => f.topicId || f.category)));

  const scoreCardsHtml = [
    `<div class="score-box score-global ${scoreToneClass(report.scores.overall)}">
      <div class="score-num">${report.scores.overall.toFixed(1)}<span>/10</span></div>
      <div class="score-label"><strong>Nota Global UX</strong></div>
      <div class="score-sub">${esc(bandDisplayLabel(report.scores.band))}</div>
    </div>`,
    ...report.scores.topicScores.map(
      (ts) => `
      <div class="score-box ${scoreToneClass(ts.score)}">
        <div class="score-num">${ts.score.toFixed(1)}<span>/10</span></div>
        <div class="score-label">${esc(ts.topicName)}</div>
        <div class="score-sub">${ts.depth === 'overview' ? 'Panorámico' : 'Profundo'} · ${ts.findingsCount} hallazgos</div>
      </div>`
    ),
  ].join('\n');

  const briefHtml =
    report.brief && report.brief.mode !== 'none'
      ? `<div class="summary"><strong>Brief UX (${esc(report.brief.mode)}):</strong><ul>
          ${report.brief.userGoal ? `<li><strong>Objetivo:</strong> ${esc(report.brief.userGoal)}</li>` : ''}
          ${report.brief.projectType ? `<li><strong>Producto:</strong> ${esc(report.brief.projectType)}</li>` : ''}
          ${report.brief.targetAudience ? `<li><strong>Público objetivo:</strong> ${esc(report.brief.targetAudience)}</li>` : ''}
          ${report.brief.currentProblems ? `<li><strong>Problemas actuales:</strong> ${esc(report.brief.currentProblems)}</li>` : ''}
          ${report.brief.successMetrics ? `<li><strong>Métricas de éxito:</strong> ${esc(report.brief.successMetrics)}</li>` : ''}
          ${report.brief.userActionsVerbs ? `<li><strong>Acciones clave:</strong> ${esc(report.brief.userActionsVerbs)}</li>` : ''}
        </ul></div>`
      : '';

  const checklistHtml = (report.heuristicChecklist || [])
    .map(
      (sec) => `
      <div class="checklist-card">
        <h4>${esc(sec.title)}</h4>
        <table>
          <thead><tr><th>Criterio UX</th><th>Estado</th><th>Nielsen</th><th>Referencia</th><th>Notas</th></tr></thead>
          <tbody>
            ${sec.checks
              .map(
                (c) => `
              <tr>
                <td>${esc(c.label)}</td>
                <td>${checkBadge(c.status)}</td>
                <td>${c.status === 'na' ? '—' : `N${c.nielsenSeverity ?? 0}`}</td>
                <td class="muted">${esc(c.frameworkReference || '—')}</td>
                <td class="muted">${esc(c.notes)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`
    )
    .join('\n');

  const liveA11yRows = report.liveCaptures
    .map(
      (c) => `
      <tr>
        <td><code>${esc(c.routePath)}</code></td>
        <td>${c.accessibilityTreeSummary?.interactiveNodesTotal ?? '—'}</td>
        <td>${c.accessibilityTreeSummary?.namelessControlsCount ?? 0}</td>
        <td>${c.accessibilityTreeSummary?.missingDynamicStateCount ?? 0}</td>
        <td>${c.horizontalOverflowPx}px</td>
        <td>${c.colorOnlyLinksCount}</td>
        <td>${c.chartAudit?.chartsWithoutAccessibleName ?? 0}</td>
      </tr>`
    )
    .join('\n');

  const jtbdHtml =
    report.jtbd && report.jtbd.length > 0
      ? `<div class="summary"><strong>Jobs-to-be-Done (JTBD):</strong><ul>${report.jtbd
          .map(
            (j) =>
              `<li><strong>${esc(j.user)}:</strong> Cuando ${esc(j.situation)}, quiere ${esc(j.motivation)}, para poder ${esc(j.outcome)}.</li>`
          )
          .join('')}</ul></div>`
      : '';

  const findingsHtml = findings
    .map((f, idx) => {
      const nLevel = f.nielsenSeverity ?? severityToNielsen(f.severity);
      const relShot = f.screenshotPath
        ? path.relative(outputDir, f.screenshotPath).replace(/\\/g, '/')
        : '';
      const loc = [
        f.location.file ? `${f.location.file}${f.location.line ? `:${f.location.line}` : ''}` : '',
        f.location.url || '',
        f.location.selector ? `(${f.location.selector})` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      return `
      <article class="finding-card sev-${f.severity}" data-severity="${f.severity}" data-topic="${esc(f.topicId || f.category)}">
        <div class="finding-header">
          <span class="sev-pill sev-${f.severity}">#${idx + 1} · N${nLevel} ${f.severity.toUpperCase()}</span>
          ${f.gateTier ? `<span class="src-pill">${esc(f.gateTier.toUpperCase())}</span>` : ''}
          <span class="cat-pill">${esc(f.topicId || f.category)}</span>
          <span class="src-pill">${esc(f.source)}</span>
          ${f.heuristicId ? `<span class="ref-pill">${esc(f.heuristicId)}</span>` : ''}
          ${f.frameworkReference ? `<span class="ref-pill">${esc(f.frameworkReference)}</span>` : ''}
          <span class="finding-id">${esc(f.id)}</span>
        </div>
        <h3>${idx + 1}. ${esc(f.title)}</h3>
        ${loc ? `<p class="meta-line"><strong>Ubicación:</strong> <code>${esc(loc)}</code></p>` : ''}
        <p>${esc(f.description)}</p>
        <p class="impact"><strong>Impacto en el usuario:</strong> ${esc(f.userImpact)}</p>
        ${f.evidence ? `<p class="evidence"><strong>Evidencia:</strong> ${esc(f.evidence)}</p>` : ''}
        <p class="recommendation"><strong>Recomendación:</strong> ${esc(f.recommendation)}</p>
        ${f.codeSnippet ? `<pre><code>${esc(f.codeSnippet)}</code></pre>` : ''}
        ${relShot ? `<div class="shot-wrap"><img src="${esc(relShot)}" alt="Captura de evidencia ${esc(f.id)}" loading="lazy" /></div>` : ''}
      </article>`;
    })
    .join('\n');

  const stateRows = report.stateCoverage
    .map(
      (c) => `
      <tr>
        <td><code>${esc(c.viewId)}</code></td>
        <td><code>${esc(c.sourcePath || '—')}</code></td>
        <td>${stateBadge(c.loadingState)}</td>
        <td>${stateBadge(c.errorState)}</td>
        <td>${stateBadge(c.emptyState)}</td>
        <td>${stateBadge(c.formValidation)}</td>
        <td>${stateBadge(c.successFeedback)}</td>
      </tr>`
    )
    .join('\n');

  const cardSortHtml = report.cardSorting.proposedCategories
    .map(
      (cat) => `
      <div class="cs-card">
        <h4>${esc(cat.categoryName)}</h4>
        <p class="muted">${esc(cat.rationale)}</p>
        <ul>
          ${cat.items.map((item) => `<li>${esc(item)}</li>`).join('')}
        </ul>
      </div>`
    )
    .join('\n');

  const movementRows = report.cardSorting.movements
    .slice(0, 20)
    .map(
      (m) => `
      <tr>
        <td><strong>${esc(m.item)}</strong></td>
        <td>${esc(m.currentLocation)}</td>
        <td><span class="badge badge-ok">${esc(m.proposedLocation)}</span></td>
        <td>${esc(m.rationale)}</td>
      </tr>`
    )
    .join('\n');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>UX Audit Report (${report.scores.overall.toFixed(1)}/10) — ${esc(report.metadata.targetUrl || report.metadata.sourceDir || 'Auditoría Conversacional')}</title>
  <script type="module">
    import mermaid from 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs';
    mermaid.initialize({ startOnLoad: true, theme: 'dark' });
  </script>
  <style>
    :root {
      --bg: #0b0f19;
      --surface: #131a2a;
      --surface-2: #1a2338;
      --border: #26324d;
      --text: #e6edf7;
      --muted: #98a6c0;
      --critical: #ef4444;
      --high: #f97316;
      --medium: #eab308;
      --low: #3b82f6;
      --ok: #22c55e;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.55;
    }
    .container { max-width: 1200px; margin: 0 auto; padding: 32px 24px 72px; }
    header { border-bottom: 1px solid var(--border); padding-bottom: 24px; margin-bottom: 28px; }
    h1 { margin: 0 0 8px; font-size: 2rem; }
    h2 { margin: 36px 0 16px; font-size: 1.35rem; border-left: 4px solid #6366f1; padding-left: 12px; }
    .meta { color: var(--muted); font-size: 0.9rem; display: flex; flex-wrap: wrap; gap: 16px; }
    .summary { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 18px 20px; margin: 16px 0; }
    .scores-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 14px; margin: 20px 0; }
    .score-box { background: var(--surface); border: 1px solid var(--border); border-top: 4px solid #6366f1; border-radius: 12px; padding: 16px; text-align: center; }
    .score-box.score-good { border-top-color: var(--ok); }
    .score-box.score-mid { border-top-color: var(--medium); }
    .score-box.score-warn { border-top-color: var(--high); }
    .score-box.score-bad { border-top-color: var(--critical); }
    .score-num { font-size: 2rem; font-weight: 800; margin-bottom: 4px; }
    .score-num span { font-size: 1rem; color: var(--muted); font-weight: 500; }
    .score-label { color: var(--text); font-size: 0.9rem; }
    .score-sub { color: var(--muted); font-size: 0.78rem; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; background: var(--surface); border-radius: 12px; overflow: hidden; margin-bottom: 20px; }
    th, td { text-align: left; padding: 11px 14px; border-bottom: 1px solid var(--border); font-size: 0.9rem; }
    th { background: var(--surface-2); color: var(--muted); font-weight: 600; }
    code { background: rgba(99,102,241,0.14); padding: 2px 6px; border-radius: 5px; font-size: 0.85em; }
    pre { background: #070b13; border: 1px solid var(--border); padding: 12px 14px; border-radius: 8px; overflow-x: auto; }
    pre code { background: none; padding: 0; }
    .badge { display: inline-block; padding: 3px 9px; border-radius: 999px; font-size: 0.78rem; font-weight: 600; }
    .badge-ok { background: rgba(34,197,94,0.18); color: #86efac; }
    .badge-warn { background: rgba(234,179,8,0.18); color: #fde047; }
    .badge-err { background: rgba(239,68,68,0.2); color: #fca5a5; }
    .badge-na { background: rgba(148,163,184,0.15); color: #94a3b8; }
    .filters { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
    .filter-btn { background: var(--surface); color: var(--text); border: 1px solid var(--border); padding: 7px 13px; border-radius: 999px; cursor: pointer; font-size: 0.85rem; }
    .filter-btn.active { background: #4f46e5; border-color: #6366f1; }
    .finding-card { background: var(--surface); border: 1px solid var(--border); border-left-width: 5px; border-radius: 12px; padding: 18px 20px; margin-bottom: 16px; }
    .finding-card.sev-critical { border-left-color: var(--critical); }
    .finding-card.sev-high { border-left-color: var(--high); }
    .finding-card.sev-medium { border-left-color: var(--medium); }
    .finding-card.sev-low { border-left-color: var(--low); }
    .finding-header { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 8px; font-size: 0.78rem; }
    .sev-pill { padding: 3px 9px; border-radius: 999px; font-weight: 700; color: #fff; }
    .sev-pill.sev-critical { background: var(--critical); }
    .sev-pill.sev-high { background: var(--high); }
    .sev-pill.sev-medium { background: #b45309; }
    .sev-pill.sev-low { background: var(--low); }
    .cat-pill, .src-pill { background: var(--surface-2); color: var(--muted); padding: 3px 9px; border-radius: 6px; }
    .ref-pill { background: rgba(99,102,241,0.18); color: #c7d2fe; padding: 3px 9px; border-radius: 6px; }
    .checklist-card { margin-bottom: 18px; }
    .checklist-card h4 { margin: 0 0 8px; color: #a5b4fc; }
    .finding-id { margin-left: auto; color: var(--muted); font-family: monospace; }
    .finding-card h3 { margin: 4px 0 10px; font-size: 1.08rem; }
    .impact { color: #fcd34d; }
    .recommendation { color: #86efac; }
    .shot-wrap img { max-width: 100%; border-radius: 8px; border: 1px solid var(--border); margin-top: 10px; }
    .diagram-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(460px, 1fr)); gap: 18px; }
    .diagram-box { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 18px; overflow-x: auto; }
    .cs-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 14px; margin-bottom: 20px; }
    .cs-card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 16px; }
    .cs-card h4 { margin: 0 0 6px; color: #a5b4fc; }
    .muted { color: var(--muted); font-size: 0.88rem; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>UX Audit Agent v2.0 — Veredicto UX (Escala 0–10)</h1>
      <div class="meta">
        <span>Fecha: ${esc(report.metadata.generatedAt)}</span>
        ${report.metadata.sourceDir ? `<span>Código: <code>${esc(report.metadata.sourceDir)}</code></span>` : ''}
        ${report.metadata.targetUrl ? `<span>URL: <code>${esc(report.metadata.targetUrl)}</code></span>` : ''}
        <span>Modo: ${report.metadata.aiEnabled ? `Conversacional + Gemini (${esc(report.metadata.aiModel || '')})` : 'Conversacional Determinista (Skills + Playwright)'}</span>
      </div>
      <div class="summary">${esc(report.executiveSummary)}</div>
      ${
        report.designDecisions && report.designDecisions.length > 0
          ? `<div class="summary">
              <strong>Observaciones de Juicio de Diseño (Layout y Flujo):</strong>
              <ul>
                ${report.designDecisions
                  .map(
                    (d) => `<li>
                      <strong>${esc(d.skillName)}</strong> (<code>${esc(d.viewId)}</code> · ${esc(d.archetype)}):
                      <strong>${esc(d.recommendedPattern)}</strong>.<br/>
                      <span class="muted">Detectado: ${esc(d.currentPattern)} (${esc(d.measuredSignals.join(' · '))}) — ${esc(d.tradeoffSummary)}</span>
                    </li>`
                  )
                  .join('')}
              </ul>
            </div>`
          : ''
      }
      ${
        report.projectDesignSystem
          ? `<div class="summary">
              <strong>Observación de Design System e Inventario de Componentes:</strong>
              <p>${esc(report.projectDesignSystem.consistencyObservation)}</p>
              <p class="muted">
                Componentes reutilizables: <strong>${report.projectDesignSystem.reusableComponentsFound.length}</strong> ·
                Patrones sin componentizar: <strong>${report.projectDesignSystem.nonComponentizedPatterns.length}</strong> ·
                Detalle en lista: <a href="./component-inventory-report.md" style="color:#a5b4fc;"><code>component-inventory-report.md</code></a>
              </p>
            </div>`
          : ''
      }
      ${briefHtml}
      ${jtbdHtml}
      <div class="scores-grid">
        ${scoreCardsHtml}
      </div>
    </header>

    ${
      report.liveCaptures.length > 0
        ? `<section>
            <h2>Inspección en Vivo: Árbol de Accesibilidad, Móvil y Gráficos</h2>
            <table>
              <thead>
                <tr><th>Ruta</th><th>Controles A11y</th><th>Sin Nombre A11y</th><th>Sin Estado ARIA</th><th>Overflow Móvil</th><th>Enlaces Solo Color</th><th>Gráficos sin Alt</th></tr>
              </thead>
              <tbody>${liveA11yRows}</tbody>
            </table>
          </section>`
        : ''
    }

    ${
      report.liveCaptures.some((c) => c.liveFlowSummary)
        ? `<section>
            <h2>Exploración Interactiva en Tiempo Real (Evidencia Click-Through)</h2>
            <table>
              <thead>
                <tr><th>Ruta</th><th>Botones Probados</th><th>Sin Respuesta</th><th>Filtros Probados</th><th>Filtros sin Efecto</th><th>Paradas Tab</th><th>Sin Foco Visible</th><th>Modales (sin Esc)</th><th>Formularios (sin Valid.)</th></tr>
              </thead>
              <tbody>
                ${report.liveCaptures
                  .filter((c) => c.liveFlowSummary)
                  .map((c) => {
                    const f = c.liveFlowSummary!;
                    return `<tr>
                      <td><code>${esc(c.routePath)}</code></td>
                      <td>${f.controlsTested}</td>
                      <td>${f.deadControlsCount}</td>
                      <td>${f.filtersTestedCount}</td>
                      <td>${f.brokenFiltersCount}</td>
                      <td>${f.keyboardTabStopsCount}</td>
                      <td>${f.invisibleFocusStopsCount}</td>
                      <td>${f.modalsOpenedCount} (${f.modalsWithoutEscapeCount})</td>
                      <td>${f.formsTestedCount} (${f.formsWithoutValidationCount})</td>
                    </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
          </section>`
        : ''
    }

    ${
      (report.componentAudit || []).some((c) => c.status !== 'na')
        ? `<section>
            <h2>Auditoría por Tipo de Componente (WAI-ARIA APG · WCAG 2.2 · NN/g)</h2>
            <table>
              <thead>
                <tr><th>Componente</th><th>Instancias</th><th>Estado</th><th>Hallazgos</th><th>Referencia APG / UX</th><th>Notas</th></tr>
              </thead>
              <tbody>
                ${(report.componentAudit || [])
                  .filter((c) => c.status !== 'na')
                  .map(
                    (c) => `<tr>
                      <td><strong>${esc(c.displayName)}</strong> <code>${esc(c.componentType)}</code></td>
                      <td>${c.instancesDetected}</td>
                      <td>${checkBadge(c.status)}</td>
                      <td>${c.findingsCount} (N4:${c.criticalCount} · N3:${c.highCount})</td>
                      <td class="muted">${esc(c.apgReference)}</td>
                      <td class="muted">${esc(c.keyNotes)}</td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </section>`
        : ''
    }

    ${
      checklistHtml
        ? `<section><h2>Matriz Heurística de Auditoría (Nielsen 0–4)</h2>${checklistHtml}</section>`
        : ''
    }

    <section>
      <h2>Matriz de Cobertura de Estados por Vista</h2>
      <table>
        <thead>
          <tr><th>Vista</th><th>Archivo</th><th>Loading</th><th>Error</th><th>Empty</th><th>Validación</th><th>Feedback</th></tr>
        </thead>
        <tbody>${stateRows || '<tr><td colspan="7">Sin vistas estáticas analizadas.</td></tr>'}</tbody>
      </table>
    </section>

    <section>
      <h2>Hallazgos UX Priorizados (${findings.length})</h2>
      <div class="filters" id="sev-filters">
        <button class="filter-btn active" data-filter="all">Todos (${findings.length})</button>
        <button class="filter-btn" data-filter="critical">N4 Críticos</button>
        <button class="filter-btn" data-filter="high">N3 Altos</button>
        <button class="filter-btn" data-filter="medium">N2 Medios</button>
        <button class="filter-btn" data-filter="low">N1 Bajos</button>
        ${topicIds.map((t) => `<button class="filter-btn" data-topic="${esc(t)}">${esc(t)}</button>`).join('')}
      </div>
      <div id="findings-list">${findingsHtml || '<p>No se encontraron problemas UX.</p>'}</div>
    </section>

    <section>
      <h2>Mapa de Navegación (Actual vs. Propuesto)</h2>
      <div class="diagram-grid">
        <div class="diagram-box">
          <h3>Actual (Profundidad máx: ${report.navigation.maxDepth} · Huérfanas: ${report.navigation.orphanPages.length})</h3>
          <pre class="mermaid">${esc(report.navigation.currentMermaid)}</pre>
        </div>
        ${
          report.navigation.proposedMermaid
            ? `<div class="diagram-box"><h3>Propuesto</h3><pre class="mermaid">${esc(report.navigation.proposedMermaid)}</pre></div>`
            : ''
        }
      </div>
    </section>

    <section>
      <h2>Propuesta de Card Sorting y Taxonomía</h2>
      <p class="muted">${esc(report.cardSorting.methodologyNote)}</p>
      <div class="cs-grid">${cardSortHtml}</div>
      ${
        movementRows
          ? `<table><thead><tr><th>Tarjeta / Elemento</th><th>Ubicación Actual</th><th>Propuesta</th><th>Justificación UX</th></tr></thead><tbody>${movementRows}</tbody></table>`
          : ''
      }
    </section>

    <section>
      <h2>Plan de Acción (Impacto vs. Esfuerzo)</h2>
      <div class="cs-grid">
        <div class="cs-card">
          <h4>Quick Wins (Alto Impacto / Bajo Esfuerzo)</h4>
          <ul>${report.quickWins.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>
        </div>
        <div class="cs-card">
          <h4>Proyectos Mayores y Mejoras Estructurales</h4>
          <ul>${report.structuralImprovements.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
        </div>
      </div>
    </section>

    ${
      report.waivers && report.waivers.length > 0
        ? `<section>
            <h2>Libro de Excepciones y Deuda UX (ux-waiver / shortcut)</h2>
            <ul>
              ${report.waivers
                .map(
                  (w) =>
                    `<li><code>${esc(w.file)}:${w.line}</code> [<strong>${esc(w.marker)}</strong> · <code>${esc(w.ruleOrScope)}</code>]: ${esc(w.reason)} — ${w.upgradeTrigger ? esc(w.upgradeTrigger) : '<span class="badge badge-warn">sin-trigger</span>'}</li>`
                )
                .join('')}
            </ul>
          </section>`
        : ''
    }

    ${
      report.notChecked && report.notChecked.length > 0
        ? `<section>
            <h2>No verificado en esta corrida</h2>
            <ul>${report.notChecked.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
          </section>`
        : ''
    }
  </div>

  <script>
    const buttons = document.querySelectorAll('.filter-btn');
    const cards = document.querySelectorAll('.finding-card');
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        buttons.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const sev = btn.getAttribute('data-filter');
        const topic = btn.getAttribute('data-topic');
        cards.forEach((card) => {
          if (sev === 'all') {
            card.style.display = 'block';
          } else if (sev) {
            card.style.display = card.getAttribute('data-severity') === sev ? 'block' : 'none';
          } else if (topic) {
            card.style.display = card.getAttribute('data-topic') === topic ? 'block' : 'none';
          }
        });
      });
    });
  </script>
</body>
</html>`;
}
