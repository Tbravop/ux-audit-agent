import path from 'node:path';
import chalk from 'chalk';
import {
  buildComponentAuditSummary,
  inferComponentTypeFromFinding,
  loadProjectComponentOverrides,
  parseComponentFilterInput,
} from '../analyzers/components/componentContracts.js';
import { analyzeProjectDesignSystem } from '../analyzers/components/projectDesignSystemAnalyzer.js';
import { evaluateDesignDecisions } from '../analyzers/decisions/designDecisionEngine.js';
import { inspectLiveSite } from '../analyzers/live/browserInspector.js';
import { scanSourceDirectory } from '../analyzers/static/fileScanner.js';
import { analyzeStaticFile } from '../analyzers/static/htmlAnalyzer.js';
import {
  discoverSpaRoutes,
  type SpaDiscoveryResult,
} from '../analyzers/static/spaRouteExtractor.js';
import { applyReflexWaivers, scanUxWaivers } from '../analyzers/static/waiverScanner.js';
import { buildNavigationAnalysis } from '../ia/navigationGraph.js';
import { analyzeTaxonomyAndCardSorting } from '../ia/taxonomyExtractor.js';
import { exportAuditArtifacts } from '../reporters/cardSortExporter.js';
import { sortFindingsBySeverity } from '../reporters/markdownReporter.js';
import {
  getSkillsByIds,
  loadAllSkills,
  mapFindingToTopicId,
  resolveTopicSelectionInput,
} from '../skills/skillRegistry.js';
import type {
  AuditDepth,
  CardSortItem,
  LiveViewCapture,
  StaticFileAnalysis,
  TaxonomyLabel,
  UxAuditReport,
  UxFinding,
  UxWaiverEntry,
} from '../types/audit.js';
import { buildFixPlan } from './fixPlanner.js';
import { enrichFindingMetadata } from './scoringEngine.js';
import {
  buildHeuristicChecklist,
  computeUxScores,
  runUxReasoningAgent,
} from './uxReasoningAgent.js';

export interface CollectOptions {
  src?: string;
  url?: string;
  routes?: string;
  topics?: string;
  depth?: string;
  out: string;
  maxFiles: string;
  maxPages: string;
  live: boolean;
  ai: boolean;
  model?: string;
  headed?: boolean;
  slowMo?: string;
  session?: string;
  exploreFlows?: boolean;
  components?: string;
}

export interface ExploreCliOptions {
  url: string;
  src?: string;
  routes?: string;
  topics?: string;
  components?: string;
  depth?: string;
  out: string;
  maxFiles: string;
  maxPages: string;
  ai: boolean;
  model?: string;
  headless?: boolean;
  slowMo?: string;
  session?: string;
}

interface PipelineExecutionResult {
  report: UxAuditReport;
  artifacts: Awaited<ReturnType<typeof exportAuditArtifacts>>;
  patchesCount: number;
  sessionUsed?: string;
}

async function executeEvidencePipeline(
  opts: CollectOptions,
  onProgress?: (msg: string) => void
): Promise<PipelineExecutionResult> {
  const allSkills = await loadAllSkills();
  const defaultTopicIds = allSkills.map((s) => s.id);
  const selectedTopicIds = opts.topics
    ? resolveTopicSelectionInput(opts.topics, allSkills, defaultTopicIds)
    : defaultTopicIds;
  const selectedSkills = await getSkillsByIds(selectedTopicIds);
  const depth: AuditDepth = opts.depth === 'overview' ? 'overview' : 'deep';
  const topicDepths: Record<string, AuditDepth> = {};
  for (const id of selectedTopicIds) {
    topicDepths[id] = depth;
  }

  const outDir = path.resolve(opts.out || './ux-report');
  const maxFiles = Math.max(1, Number(opts.maxFiles) || 200);
  const maxPages = Math.max(1, Number(opts.maxPages) || 25);
  const slowMo = opts.slowMo ? Math.max(0, Number(opts.slowMo) || 0) : undefined;
  const componentFilter = parseComponentFilterInput(opts.components);
  const componentOverrides = await loadProjectComponentOverrides(opts.src);

  const staticFiles: StaticFileAnalysis[] = [];
  let liveCaptures: LiveViewCapture[] = [];
  let spaDiscovery: SpaDiscoveryResult | undefined;
  let sessionUsed: string | undefined;
  const allFindings: UxFinding[] = [];
  const allLabels: TaxonomyLabel[] = [];
  const allCards: CardSortItem[] = [];
  let uxWaivers: UxWaiverEntry[] = [];

  if (opts.src) {
    onProgress?.(`Escaneando código fuente y rutas SPA en ${opts.src}...`);
    spaDiscovery = await discoverSpaRoutes(opts.src);
    const scanned = await scanSourceDirectory(opts.src, maxFiles, spaDiscovery.componentToRoute);
    uxWaivers = scanUxWaivers(scanned);
    for (const file of scanned) {
      const analysis = analyzeStaticFile(file, componentOverrides);
      staticFiles.push(analysis);
      allFindings.push(...analysis.findings);
      allLabels.push(...analysis.labels);
      allCards.push(...analysis.cards);
    }
    onProgress?.(
      `Código escaneado: ${scanned.length} archivo(s)${spaDiscovery.concreteSeedRoutes.length > 0 ? ` · ${spaDiscovery.concreteSeedRoutes.length} ruta(s) SPA` : ''}${uxWaivers.length > 0 ? ` · ${uxWaivers.length} waiver(s)/shortcut(s)` : ''}.`
    );
  }

  const manualRoutes = opts.routes
    ? opts.routes.split(',').map((r) => r.trim()).filter(Boolean)
    : [];
  const staticViewSeedRoutes = staticFiles
    .filter((sf) => sf.isView !== false && sf.fileType !== 'css')
    .map((sf) => {
      if (sf.fileType === 'html') {
        const rel = sf.relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
        return rel.toLowerCase() === 'index.html' ? '/' : `/${rel}`;
      }
      return sf.viewId;
    })
    .filter((r) => Boolean(r) && !r.includes(':') && !r.includes('*') && !r.includes('['));

  const seedRoutes = Array.from(
    new Set([...manualRoutes, ...(spaDiscovery?.concreteSeedRoutes || []), ...staticViewSeedRoutes])
  );

  if (opts.url && opts.live) {
    try {
      const liveRes = await inspectLiveSite(opts.url, outDir, maxPages, seedRoutes, {
        headed: Boolean(opts.headed),
        slowMo,
        storageStatePath: opts.session,
        exploreFlows: opts.exploreFlows ?? Boolean(opts.headed),
        componentFilter,
        componentOverrides,
        onProgress,
      });
      liveCaptures = liveRes.captures;
      sessionUsed = liveRes.sessionUsed;
      allFindings.push(...liveRes.findings);
      allLabels.push(...liveRes.labels);
      allCards.push(...liveRes.cards);
    } catch (err) {
      allFindings.push(
        enrichFindingMetadata({
          id: 'LIVE-CONNECT-ERROR',
          severity: 'high',
          nielsenSeverity: 3,
          category: 'error_state',
          topicId: 'esqueleto-e-interaccion',
          title: `No se pudo inspeccionar en vivo ${opts.url}`,
          description: err instanceof Error ? err.message : String(err),
          userImpact: 'No fue posible validar estados en vivo, contraste ni árbol de accesibilidad.',
          source: 'live',
          location: { url: opts.url },
          recommendation: 'Verificar que la aplicación esté corriendo y accesible en la URL indicada.',
        })
      );
    }
  }

  const { navigation, findings: navFindings } = buildNavigationAnalysis(
    staticFiles,
    liveCaptures,
    spaDiscovery
  );
  const { taxonomy, cardSorting, findings: taxFindings } = analyzeTaxonomyAndCardSorting(
    allLabels,
    allCards
  );

  const decisionRes = evaluateDesignDecisions({
    staticFiles,
    liveCaptures,
    navigation,
    overrides: componentOverrides,
  });

  const selectedSet = new Set(selectedTopicIds);
  const compFilterSet = componentFilter ? new Set(componentFilter) : null;
  const scopedDeterministicRaw = [
    ...allFindings,
    ...navFindings,
    ...taxFindings,
    ...decisionRes.findings,
  ]
    .map((f) => {
      const enriched = enrichFindingMetadata(f);
      return {
        ...enriched,
        componentType: enriched.componentType ?? inferComponentTypeFromFinding(enriched),
      };
    })
    .filter((f) => {
      if (compFilterSet) {
        if (!f.componentType || !compFilterSet.has(f.componentType)) return false;
      }
      const tId = f.topicId || mapFindingToTopicId(f.category, f.id);
      if (selectedSet.has(tId)) return true;
      if (selectedSet.has('usabilidad-y-evaluacion-heuristica') && (f.heuristicId || f.severity === 'critical')) {
        return true;
      }
      return false;
    });

  // Apply documented ux-waiver entries ONLY to non-Floor / non-Critical findings
  const { activeFindings: scopedDeterministic } = applyReflexWaivers(
    scopedDeterministicRaw,
    uxWaivers
  );

  // Build explicit "Not checked" transparency ledger (Ponytail discipline)
  const notChecked: string[] = [];
  if (!opts.src) {
    notChecked.push('Análisis estático de código fuente y escaneo de waivers (no se proporcionó --src).');
  }
  if (!opts.url || !opts.live) {
    notChecked.push('Inspección en vivo con Playwright (contraste computado real, foco en teclado, simulación Loading/HTTP 500 y geometría móvil 390×844).');
  } else {
    if (!sessionUsed) {
      notChecked.push('Rutas privadas o pantallas detrás de login/2FA (no se proporcionó sesión autenticada con --session).');
    }
    notChecked.push('Dispositivos móviles físicos iOS Safari / Android Chrome reales (se emuló Chromium móvil 390×844).');
  }
  if (!opts.ai) {
    notChecked.push('Razonamiento cualitativo multimodal con LLM (--no-ai activo; auditoría 100 % determinista).');
  }
  if (opts.src && staticFiles.length >= maxFiles) {
    notChecked.push(`Archivos adicionales del proyecto por encima del límite --max-files (${maxFiles}).`);
  }

  const stateCoverage = staticFiles
    .filter((sf) => sf.fileType !== 'css' && sf.isView !== false)
    .map((sf) => sf.stateCoverage);

  const preliminaryComponentAudit = buildComponentAuditSummary({
    staticFiles,
    liveCaptures,
    findings: scopedDeterministic,
    componentFilter,
  });

  const projectDesignSystem = await analyzeProjectDesignSystem({
    sourceDir: opts.src,
    staticFiles,
    liveCaptures,
  });

  const aiResult = await runUxReasoningAgent({
    selectedSkills,
    topicDepths,
    staticFiles,
    liveCaptures,
    findings: scopedDeterministic,
    stateCoverage,
    navigation,
    taxonomy,
    cardSorting,
    componentAudit: preliminaryComponentAudit,
    componentOverrides,
    projectDesignSystem,
    designDecisions: decisionRes.verdicts,
    designTelemetryByView: decisionRes.telemetryByView,
    enableAi: opts.ai,
    model: opts.model,
  });

  const combinedFindings = [...scopedDeterministic, ...aiResult.additionalFindings].map((f) => {
    const enriched = enrichFindingMetadata(f);
    return {
      ...enriched,
      componentType: enriched.componentType ?? inferComponentTypeFromFinding(enriched),
    };
  });

  const componentAudit = buildComponentAuditSummary({
    staticFiles,
    liveCaptures,
    findings: combinedFindings,
    componentFilter,
  });

  if (aiResult.proposedNavigationMermaid) {
    navigation.proposedMermaid = aiResult.proposedNavigationMermaid;
  }
  if (aiResult.refinedCardSorting?.proposedCategories) {
    cardSorting.proposedCategories = aiResult.refinedCardSorting.proposedCategories;
  }
  if (aiResult.refinedCardSorting?.movements) {
    cardSorting.movements = aiResult.refinedCardSorting.movements;
  }
  if (aiResult.refinedCardSorting?.methodologyNote) {
    cardSorting.methodologyNote = aiResult.refinedCardSorting.methodologyNote;
  }

  const viewsCount = Math.max(
    1,
    liveCaptures.length || stateCoverage.length || navigation.nodes.length
  );

  const scores = computeUxScores({
    selectedSkills,
    topicDepths,
    defaultDepth: depth,
    findings: combinedFindings,
    stateCoverage,
    navigation,
    taxonomy,
    viewsCount,
    hasTechnicalEvidence: true,
    aiTopicEvaluations: aiResult.topicEvaluations,
  });

  const heuristicChecklist = buildHeuristicChecklist({
    findings: combinedFindings,
    stateCoverage,
    navigation,
    taxonomy,
    liveCaptures,
    selectedTopics: selectedTopicIds,
  });

  const report: UxAuditReport = {
    metadata: {
      generatedAt: new Date().toISOString(),
      toolVersion: '2.5.0',
      sourceDir: opts.src ? path.resolve(opts.src) : undefined,
      targetUrl: opts.url,
      aiEnabled: aiResult.usedAi,
      aiModel: aiResult.model,
      filesScanned: staticFiles.length,
      liveViewsScanned: liveCaptures.length,
      activeSkills: selectedTopicIds,
      defaultDepth: depth,
    },
    executiveSummary: aiResult.executiveSummary,
    scores,
    jtbd: aiResult.jtbd,
    heuristicChecklist,
    componentAudit,
    projectDesignSystem,
    designDecisions: decisionRes.verdicts,
    waivers: uxWaivers,
    notChecked,
    findings: combinedFindings,
    stateCoverage,
    navigation,
    taxonomy,
    cardSorting,
    liveCaptures,
    quickWins: aiResult.quickWins,
    structuralImprovements: aiResult.structuralImprovements,
  };

  const fixPlan = await buildFixPlan({
    sourceDir: opts.src,
    staticFiles,
    findings: combinedFindings,
    aiPatches: aiResult.aiPatches,
  });

  const artifacts = await exportAuditArtifacts(report, fixPlan, outDir);

  return {
    report,
    artifacts,
    patchesCount: fixPlan.patches.length,
    sessionUsed,
  };
}

export async function runCollectCommand(opts: CollectOptions): Promise<void> {
  if (!opts.src && !opts.url) {
    console.error(
      JSON.stringify({
        ok: false,
        error: 'Debes indicar al menos --src <dir> y/o --url <url>',
      })
    );
    process.exit(1);
  }

  const depth: AuditDepth = opts.depth === 'overview' ? 'overview' : 'deep';
  const { report, artifacts, patchesCount, sessionUsed } = await executeEvidencePipeline(
    opts,
    opts.headed ? (msg) => process.stderr.write(`[LIVE] ${msg}\n`) : undefined
  );

  const summary = {
    ok: true,
    scores: report.scores,
    filesScanned: report.metadata.filesScanned,
    liveViewsScanned: report.metadata.liveViewsScanned,
    sessionUsed,
    componentAudit: report.componentAudit.filter((c) => c.status !== 'na'),
    designDecisions: report.designDecisions,
    projectDesignSystem: report.projectDesignSystem
      ? {
          componentizationStatus: report.projectDesignSystem.componentizationStatus,
          hasDesignMd: report.projectDesignSystem.hasDesignMd,
          designMdPath: report.projectDesignSystem.designMdPath,
          hasComponentsMd: report.projectDesignSystem.hasComponentsMd,
          componentsMdPath: report.projectDesignSystem.componentsMdPath,
          hasCustomOverridesFile: report.projectDesignSystem.hasCustomOverridesFile,
          uiLibrariesDetected: report.projectDesignSystem.uiLibrariesDetected,
          reusableComponentsFound: report.projectDesignSystem.reusableComponentsFound,
          nonComponentizedPatterns: report.projectDesignSystem.nonComponentizedPatterns,
          consistencyObservation: report.projectDesignSystem.consistencyObservation,
        }
      : undefined,
    liveFlows: report.liveCaptures
      .filter((c) => c.liveFlowSummary)
      .map((c) => ({
        routePath: c.routePath,
        ...c.liveFlowSummary,
      })),
    findingsCount: report.findings.length,
    topFindings: sortFindingsBySeverity(report.findings)
      .slice(0, depth === 'overview' ? 12 : 30)
      .map((f, idx) => ({
        number: idx + 1,
        id: f.id,
        severity: f.severity,
        nielsenSeverity: f.nielsenSeverity,
        gateTier: f.gateTier,
        topicId: f.topicId,
        heuristicId: f.heuristicId,
        title: f.title,
        location: f.location,
        frameworkReference: f.frameworkReference,
        evidence: f.evidence,
        recommendation: f.recommendation,
      })),
    waivers: report.waivers || [],
    notChecked: report.notChecked || [],
    quickWins: report.quickWins,
    structuralImprovements: report.structuralImprovements,
    patchesCount,
    artifacts,
  };

  process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
}

export async function runExploreCommand(opts: ExploreCliOptions): Promise<void> {
  const headed = !opts.headless;
  console.log('\n' + chalk.bold.cyan('=== UX AUDIT — EXPLORACIÓN EN TIEMPO REAL ==='));
  console.log(
    chalk.gray(
      `  URL: ${opts.url} · Modo: ${headed ? 'Navegador visible (tiempo real)' : 'Headless'} · Flujos interactivos: ON\n`
    )
  );

  const { report, artifacts, sessionUsed } = await executeEvidencePipeline(
    {
      url: opts.url,
      src: opts.src,
      routes: opts.routes,
      topics: opts.topics,
      components: opts.components,
      depth: opts.depth || 'deep',
      out: opts.out,
      maxFiles: opts.maxFiles,
      maxPages: opts.maxPages,
      live: true,
      ai: opts.ai,
      model: opts.model,
      headed,
      slowMo: opts.slowMo,
      session: opts.session,
      exploreFlows: true,
    },
    (msg) => {
      console.log(chalk.cyan('  ▸ ') + chalk.white(msg));
    }
  );

  console.log('\n' + chalk.bold.cyan('=== RESULTADO DE EXPLORACIÓN EN VIVO ==='));
  console.log(
    `  Nota Global UX: ${chalk.bold(`${report.scores.overall.toFixed(1)} / 10`)} (${report.scores.band}) · Vistas exploradas: ${report.liveCaptures.length}`
  );
  if (sessionUsed) {
    console.log(chalk.gray(`  Sesión autenticada: ${sessionUsed}`));
  }

  for (const cap of report.liveCaptures) {
    const flow = cap.liveFlowSummary;
    if (!flow) continue;
    console.log(
      chalk.bold(`\n  Vista ${cap.routePath}: `) +
        chalk.gray(
          `${flow.controlsTested} botones probados (${flow.deadControlsCount} sin respuesta) · ` +
            `${flow.filtersTestedCount} filtros probados (${flow.brokenFiltersCount} sin efecto) · ` +
            `${flow.keyboardTabStopsCount} paradas Tab (${flow.invisibleFocusStopsCount} sin foco visible) · ` +
            `${flow.modalsOpenedCount} diálogos · ${flow.formsTestedCount} formularios`
        )
    );
    for (const step of flow.steps.slice(0, 14)) {
      const icon =
        step.outcome === 'pass'
          ? chalk.green('✓')
          : step.outcome === 'warn'
          ? chalk.yellow('⚠')
          : chalk.red('✗');
      console.log(`    ${icon} [${step.action}] ${step.target}: ${step.detail}`);
    }
  }

  const activeComponents = report.componentAudit.filter((c) => c.status !== 'na');
  if (activeComponents.length > 0) {
    console.log(chalk.bold.cyan('\n  Auditoría por Tipo de Componente:'));
    for (const c of activeComponents) {
      const icon =
        c.status === 'pass'
          ? chalk.green('✓ PASS')
          : c.status === 'warn'
          ? chalk.yellow('⚠ WARN')
          : chalk.red('✗ FAIL');
      console.log(
        `    ${icon} ${chalk.bold(c.displayName)} (${c.instancesDetected} inst.) — ${c.keyNotes}`
      );
    }
  }

  if (report.designDecisions.length > 0) {
    console.log(chalk.bold.magenta('\n  Observaciones de Juicio de Diseño (Layout y Flujo):'));
    for (const d of report.designDecisions.slice(0, 6)) {
      const icon = d.status === 'critical_adjust' ? chalk.red('✗') : chalk.yellow('⚠');
      console.log(
        `    ${icon} [${d.viewId}] ${chalk.bold(d.recommendedPattern)} — ${d.rationale}`
      );
    }
  }

  if (report.projectDesignSystem && report.projectDesignSystem.componentizationStatus !== 'mature') {
    console.log(chalk.bold.yellow('\n  Observación de Design System y Componentes:'));
    console.log(chalk.yellow(`    ${report.projectDesignSystem.consistencyObservation}`));
  }

  console.log('\n' + chalk.bold('Entregables generados:'));
  console.log(`  • Markdown:                ${artifacts.markdownPath}`);
  console.log(`  • Dashboard:               ${artifacts.htmlPath}`);
  console.log(`  • Inventario Componentes:  ${artifacts.componentInventoryPath}`);
  console.log(`  • JSON:                    ${artifacts.jsonPath}\n`);
}
