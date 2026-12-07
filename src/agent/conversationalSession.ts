import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import chalk from 'chalk';
import ora from 'ora';
import { runInteractiveApply } from '../actions/interactiveApply.js';
import {
  buildComponentAuditSummary,
  inferComponentTypeFromFinding,
  loadProjectComponentOverrides,
  type ProjectComponentOverrides,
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
import { buildNavigationAnalysis } from '../ia/navigationGraph.js';
import { analyzeTaxonomyAndCardSorting } from '../ia/taxonomyExtractor.js';
import { exportAuditArtifacts } from '../reporters/cardSortExporter.js';
import { sortFindingsBySeverity } from '../reporters/markdownReporter.js';
import {
  TOPIC_PRESETS,
  getSkillsByIds,
  loadAllSkills,
  mapFindingToTopicId,
  resolveTopicSelectionInput,
  suggestTopicsFromContext,
  type UxSkillDefinition,
} from '../skills/skillRegistry.js';
import {
  severityToNielsen,
  type AuditDepth,
  type CardSortItem,
  type CardSortingAnalysis,
  type DesignDecisionVerdict,
  type FixPlan,
  type LiveViewCapture,
  type NavigationAnalysis,
  type ProjectDesignSystemInventory,
  type StaticFileAnalysis,
  type TaxonomyAnalysis,
  type TaxonomyLabel,
  type UxAuditReport,
  type UxBrief,
  type UxFinding,
  type ViewDesignTelemetry,
  type ViewStateCoverage,
} from '../types/audit.js';
import { buildFixPlan } from './fixPlanner.js';
import { bandDisplayLabel, enrichFindingMetadata } from './scoringEngine.js';
import {
  buildHeuristicChecklist,
  computeUxScores,
  runSkillChatTurn,
  runUxReasoningAgent,
  type ChatTurnMessage,
} from './uxReasoningAgent.js';

export interface ConversationalCliOptions {
  src?: string;
  url?: string;
  routes?: string;
  out?: string;
  maxFiles?: string;
  maxPages?: string;
  live?: boolean;
  ai?: boolean;
  model?: string;
  headed?: boolean;
  slowMo?: string;
  session?: string;
  exploreFlows?: boolean;
}

interface TechnicalEvidenceCache {
  scanned: boolean;
  staticFiles: StaticFileAnalysis[];
  liveCaptures: LiveViewCapture[];
  spaDiscovery?: SpaDiscoveryResult;
  componentOverrides?: ProjectComponentOverrides;
  projectDesignSystem?: ProjectDesignSystemInventory;
  designDecisions: DesignDecisionVerdict[];
  designTelemetryByView: ViewDesignTelemetry[];
  deterministicFindings: UxFinding[];
  stateCoverage: ViewStateCoverage[];
  navigation: NavigationAnalysis;
  taxonomy: TaxonomyAnalysis;
  cardSorting: CardSortingAnalysis;
}

function emptyTechnicalCache(): TechnicalEvidenceCache {
  return {
    scanned: false,
    staticFiles: [],
    liveCaptures: [],
    designDecisions: [],
    designTelemetryByView: [],
    deterministicFindings: [],
    stateCoverage: [],
    navigation: {
      entryNode: '/',
      nodes: [],
      edges: [],
      maxDepth: 0,
      orphanPages: [],
      deadEndPages: [],
      cannotReturnToEntry: [],
      disconnectedViewPairs: [],
      isFullyConnected: true,
      overloadedMenus: [],
      currentMermaid: 'flowchart TD\n  N_root["Inicio - Nivel 0"]',
    },
    taxonomy: {
      totalLabels: 0,
      ambiguousLabels: [],
      inconsistentGroups: [],
      technicalJargon: [],
      allLabels: [],
    },
    cardSorting: {
      cards: [],
      proposedCategories: [],
      movements: [],
      methodologyNote:
        'Sin inventario de vistas escaneado aún. Puedes compartir tus contenidos en el chat para diseñar el Card Sorting.',
    },
  };
}

function colorScore(score: number): string {
  const formatted = `${score.toFixed(1)}/10`;
  if (score >= 8.0) return chalk.bold.green(formatted);
  if (score >= 6.0) return chalk.bold.yellow(formatted);
  if (score >= 4.0) return chalk.bold.hex('#f97316')(formatted);
  return chalk.bold.red(formatted);
}

function printScorecard(report: UxAuditReport): void {
  console.log('\n' + chalk.bold.cyan('═══════════════════════════════════════════════════════════'));
  console.log(chalk.bold.cyan('   VEREDICTO Y PUNTUACIÓN UX (ESCALA 0.0 – 10.0)'));
  console.log(chalk.bold.cyan('═══════════════════════════════════════════════════════════'));
  console.log(
    `  Nota Global UX: ${colorScore(report.scores.overall)}  ${chalk.gray('·')}  ${bandDisplayLabel(report.scores.band)}`
  );
  console.log('');
  for (const ts of report.scores.topicScores) {
    const depthTag =
      ts.depth === 'overview' ? chalk.gray('[Panorámico]') : chalk.cyan('[Profundo]');
    console.log(
      `  • ${chalk.bold(ts.topicName)} ${depthTag}: ${colorScore(ts.score)} ${chalk.gray(`(${ts.findingsCount} hallazgos · N4:${ts.criticalCount} N3:${ts.highCount})`)}`
    );
    console.log(`    ${chalk.gray(ts.rationale)}`);
  }
  console.log(chalk.bold.cyan('═══════════════════════════════════════════════════════════\n'));
}

function printFindingsSummary(
  report: UxAuditReport,
  topicDepths: Record<string, AuditDepth>,
  filterTopicId?: string
): void {
  const sorted = sortFindingsBySeverity(report.findings);
  const filtered = filterTopicId
    ? sorted.filter((f) => (f.topicId || mapFindingToTopicId(f.category, f.id)) === filterTopicId)
    : sorted;

  if (filtered.length === 0) {
    console.log(chalk.green('  ✓ No se detectaron hallazgos en este alcance.\n'));
    return;
  }

  const perTopicCounts = new Map<string, number>();
  let shown = 0;
  let omittedOverview = 0;

  for (const f of filtered) {
    const tId = f.topicId || mapFindingToTopicId(f.category, f.id);
    const depth = topicDepths[tId] || report.metadata.defaultDepth || 'deep';
    const currentCount = perTopicCounts.get(tId) || 0;
    const limit = filterTopicId ? 25 : depth === 'overview' ? 3 : 8;

    if (currentCount >= limit) {
      if (depth === 'overview') omittedOverview++;
      continue;
    }
    perTopicCounts.set(tId, currentCount + 1);
    shown++;

    const nLevel = f.nielsenSeverity ?? severityToNielsen(f.severity);
    const sevBadge =
      f.severity === 'critical'
        ? chalk.bgRed.white.bold(` N${nLevel} CRÍTICO `)
        : f.severity === 'high'
        ? chalk.bgHex('#ea580c').white.bold(` N${nLevel} ALTO `)
        : f.severity === 'medium'
        ? chalk.bgYellow.black.bold(` N${nLevel} MEDIO `)
        : chalk.bgBlue.white.bold(` N${nLevel} BAJO `);

    console.log(`  ${sevBadge} ${chalk.bold(f.title)}`);
    console.log(
      `     ${chalk.gray(`Tema: ${tId} | Ref: ${f.frameworkReference || f.category}`)}`
    );
    console.log(`     ${chalk.green('→ Acción:')} ${f.recommendation}`);
  }

  if (omittedOverview > 0) {
    console.log(
      chalk.gray(
        `\n  (${omittedOverview} hallazgo(s) adicionales ocultos en temas en modo Panorámico. Usa /profundizar <tema> para ver el detalle completo.)`
      )
    );
  } else if (filtered.length > shown) {
    console.log(
      chalk.gray(
        `\n  (Mostrando los ${shown} principales de ${filtered.length} hallazgos. Revisa el reporte completo o usa /hallazgos <tema>.)`
      )
    );
  }
  console.log('');
}

function printChatHelp(): void {
  console.log(chalk.bold.cyan('\nComandos disponibles en la conversación:'));
  console.log(`  ${chalk.bold('/profundizar <tema|nº>')}  Pasa un tema a modo Profundo (o agrega un tema nuevo) y recalcula la nota /10`);
  console.log(`  ${chalk.bold('/score')}                  Muestra la tabla de calificaciones 0–10`);
  console.log(`  ${chalk.bold('/hallazgos [tema]')}       Lista los hallazgos (todos o filtrados por tema)`);
  console.log(`  ${chalk.bold('/skills')}                 Lista las 10 skills UX embebidas`);
  console.log(`  ${chalk.bold('/skill <slug|nº>')}        Activa una skill específica para la conversación`);
  console.log(`  ${chalk.bold('/brief')}                  Ver o completar el Brief UX de la sesión`);
  console.log(`  ${chalk.bold('/apply')}                  Revisar diffs y aplicar parches propuestos con aprobación paso a paso`);
  console.log(`  ${chalk.bold('/export [carpeta]')}       Exportar/regenerar reportes (.md, .html, .json, .csv, fix-plan)`);
  console.log(`  ${chalk.bold('/salir')}                  Finalizar la sesión\n`);
  console.log(
    chalk.gray('También puedes escribir cualquier pregunta o pedido libre (ej. "reescribe los errores con UX Writing", "arma un guion de test con 5 usuarios", "propón un wireframe para el checkout").\n')
  );
}

interface PromptReader {
  ask(promptText: string): Promise<string | null>;
  pause(): void;
  resume(): void;
  close(): void;
}

async function createPromptReader(): Promise<PromptReader> {
  if (!input.isTTY) {
    const chunks: Buffer[] = [];
    for await (const chunk of input) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    }
    const lines = Buffer.concat(chunks)
      .toString('utf-8')
      .split(/\r?\n/);
    let cursor = 0;
    return {
      async ask(promptText: string): Promise<string | null> {
        output.write(promptText);
        if (cursor >= lines.length) {
          output.write('\n');
          return null;
        }
        const ans = lines[cursor++];
        output.write(`${ans}\n`);
        return ans;
      },
      pause() {},
      resume() {},
      close() {},
    };
  }

  const rl = readline.createInterface({ input, output });
  return {
    async ask(promptText: string): Promise<string | null> {
      try {
        return await rl.question(promptText);
      } catch {
        return null;
      }
    },
    pause() {
      rl.pause();
    },
    resume() {
      rl.resume();
    },
    close() {
      rl.close();
    },
  };
}

async function collectAdaptiveBrief(
  rl: PromptReader,
  initialGoal: string
): Promise<UxBrief> {
  console.log(chalk.bold.cyan('\n── Contexto inicial (Brief UX adaptativo) ──'));
  console.log('  [1] Brief Express (3 preguntas rápidas — recomendado para auditorías ágiles)');
  console.log('  [2] Brief Completo (Proyecto, Público Objetivo y Contenidos/Estilo — auditoría a medida)');
  console.log('  [3] Omitir Brief e ir directo a elegir temas');

  const modeRaw = ((await rl.ask(chalk.bold('\nElige opción [1/2/3] (Enter = 1): '))) ?? '3').trim();

  if (modeRaw === '3') {
    return { mode: 'none', userGoal: initialGoal || undefined };
  }

  if (modeRaw === '2') {
    console.log(chalk.cyan('\nBloque 1/3 — Información del proyecto:'));
    const projectType = ((await rl.ask('  • Tipo de producto/proyecto (ej. SaaS B2B, e-commerce, portal interno): ')) ?? '').trim();
    const objectives = ((await rl.ask('  • Objetivos principales del proyecto: ')) ?? '').trim();
    const currentProblems = ((await rl.ask('  • ¿Qué problemas actuales deseas solucionar?: ')) ?? '').trim();
    const successMetrics = ((await rl.ask('  • ¿Cómo se medirá el éxito? (KPIs, conversión, tiempo, feedback): ')) ?? '').trim();
    const references = ((await rl.ask('  • ¿Existen referentes o ejemplos similares? (Enter para omitir): ')) ?? '').trim();

    console.log(chalk.cyan('\nBloque 2/3 — Público objetivo:'));
    const targetAudience = ((await rl.ask('  • ¿A qué público está orientado?: ')) ?? '').trim();
    const userActionsVerbs = ((await rl.ask('  • Acciones clave del usuario en verbos (ej. cotizar, comprar, filtrar, reclamar): ')) ?? '').trim();

    console.log(chalk.cyan('\nBloque 3/3 — Contenidos y madurez operativa:'));
    const hasExistingContent = ((await rl.ask('  • ¿Tienen contenido textual/imágenes reales optimizadas?: ')) ?? '').trim();
    const hasStyleGuide = ((await rl.ask('  • ¿Cuentan con manual de estilo / sistema de diseño digital?: ')) ?? '').trim();
    const hasMaintenanceTeam = ((await rl.ask('  • ¿Hay equipo de mantenimiento post-lanzamiento?: ')) ?? '').trim();
    const languages = ((await rl.ask('  • Idiomas del producto (ej. Español / Español + Inglés): ')) ?? '').trim();

    return {
      mode: 'full',
      userGoal: initialGoal || objectives || undefined,
      projectType: projectType || undefined,
      objectives: objectives || undefined,
      currentProblems: currentProblems || undefined,
      successMetrics: successMetrics || undefined,
      references: references || undefined,
      targetAudience: targetAudience || undefined,
      userActionsVerbs: userActionsVerbs || undefined,
      hasExistingContent: hasExistingContent || undefined,
      hasStyleGuide: hasStyleGuide || undefined,
      hasMaintenanceTeam: hasMaintenanceTeam || undefined,
      languages: languages || undefined,
    };
  }

  // Express mode (default)
  const projectType = ((await rl.ask('  • Tipo de producto y público objetivo (ej. e-commerce B2C, CRM interno): ')) ?? '').trim();
  const currentProblems = ((await rl.ask('  • Dolor o preocupación principal a auditar hoy (Enter para omitir): ')) ?? '').trim();
  const successMetrics = ((await rl.ask('  • Resultado o métrica de éxito esperada (Enter para omitir): ')) ?? '').trim();

  return {
    mode: 'express',
    userGoal: initialGoal || currentProblems || undefined,
    projectType: projectType || undefined,
    targetAudience: projectType || undefined,
    currentProblems: currentProblems || undefined,
    successMetrics: successMetrics || undefined,
  };
}

function buildAuditContextSummary(report: UxAuditReport): string {
  const topicLines = report.scores.topicScores
    .map(
      (t) =>
        `- ${t.topicName} (${t.topicId}, ${t.depth}): ${t.score.toFixed(1)}/10 [${t.band}] — ${t.rationale}`
    )
    .join('\n');

  const topFindings = sortFindingsBySeverity(report.findings)
    .slice(0, 12)
    .map(
      (f) =>
        `- [N${f.nielsenSeverity ?? severityToNielsen(f.severity)} ${f.severity.toUpperCase()} | ${f.topicId || f.category}] ${f.title} (${f.frameworkReference || f.category}) -> ${f.recommendation}`
    )
    .join('\n');

  return [
    `Nota Global UX: ${report.scores.overall.toFixed(1)}/10 (${report.scores.band})`,
    `Resumen ejecutivo: ${report.executiveSummary}`,
    report.brief ? `Brief UX: ${JSON.stringify(report.brief)}` : '',
    `Notas por tema:\n${topicLines}`,
    `Hallazgos prioritarios:\n${topFindings || 'Sin hallazgos técnicos.'}`,
    `Quick Wins:\n${report.quickWins.map((q) => `- ${q}`).join('\n')}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

export async function runConversationalSession(
  opts: ConversationalCliOptions
): Promise<void> {
  const allSkills = await loadAllSkills();
  const rl = await createPromptReader();

  let srcDir = opts.src;
  let targetUrl = opts.url;
  let outDir = path.resolve(opts.out || './ux-report');
  const maxFiles = Math.max(1, Number(opts.maxFiles) || 200);
  const maxPages = Math.max(1, Number(opts.maxPages) || 25);
  const liveEnabled = opts.live !== false;
  const aiEnabled = opts.ai !== false;
  const model = opts.model;

  const techCache = emptyTechnicalCache();
  let brief: UxBrief = { mode: 'none' };
  let selectedTopicIds: string[] = [];
  const topicDepths: Record<string, AuditDepth> = {};
  let defaultDepth: AuditDepth = 'deep';
  const sessionState: {
    report: UxAuditReport | null;
    fixPlan: FixPlan | null;
    lastFixPlanPath: string | null;
  } = {
    report: null,
    fixPlan: null,
    lastFixPlanPath: null,
  };
  let pinnedSkillId: string | null = null;
  const chatHistory: ChatTurnMessage[] = [];

  try {
    console.log('\n' + chalk.bold.cyan('╔══════════════════════════════════════════════════════════╗'));
    console.log(chalk.bold.cyan('║   UX AUDIT AGENT v2.0 — Auditor Conversacional UX/UI    ║'));
    console.log(chalk.bold.cyan('╚══════════════════════════════════════════════════════════╝'));
    console.log(
      chalk.gray(
        `  ${allSkills.length} skills UX embebidas · Escala calibrada 0.0–10.0 · Severidad Nielsen 0–4 · 100 % portable\n`
      )
    );

    // 1. Artifact & Goal intake
    const userGoal = (
      (await rl.ask(
        chalk.bold('1) ¿Qué quieres evaluar o mejorar hoy? ') +
          chalk.gray('(ej. "auditar checkout móvil", "revisar dashboard de KPIs", "evaluar idea de app"): ')
      )) ?? ''
    ).trim();

    if (!srcDir) {
      const cwd = process.cwd();
      const looksLikeWebProject =
        (fs.existsSync(path.join(cwd, 'package.json')) ||
          fs.existsSync(path.join(cwd, 'index.html')) ||
          fs.existsSync(path.join(cwd, 'src'))) &&
        !fs.existsSync(path.join(cwd, 'src', 'agent', 'conversationalSession.ts'));

      if (looksLikeWebProject) {
        const srcAns = (
          (await rl.ask(
            chalk.bold(`2) Proyecto detectado en la carpeta actual (${cwd}). `) +
              chalk.gray('[Enter = "." para auditar aquí / escribe otra ruta / "-" para omitir]: ')
          )) ?? ''
        ).trim();
        if (srcAns === '-') {
          srcDir = undefined;
        } else {
          srcDir = srcAns || '.';
        }
      } else {
        const srcAns = (
          (await rl.ask(
            chalk.bold('2) Ruta local de código fuente ') +
              chalk.gray('(ej. . o ./mi-app — Enter si solo evaluarás URL o idea): ')
          )) ?? ''
        ).trim();
        if (srcAns) srcDir = srcAns;
      }
    } else {
      console.log(chalk.gray(`  ✓ Código fuente preseleccionado: ${srcDir}`));
    }

    if (!targetUrl && liveEnabled) {
      const urlAns = (
        (await rl.ask(
          chalk.bold('3) URL en vivo para inspección Playwright ') +
            chalk.gray('(ej. http://localhost:4173 — Enter para omitir): ')
        )) ?? ''
      ).trim();
      if (urlAns) targetUrl = urlAns;
    } else if (targetUrl) {
      console.log(chalk.gray(`  ✓ URL en vivo preseleccionada: ${targetUrl}`));
    }

    // 2. Adaptive Brief UX
    brief = await collectAdaptiveBrief(rl, userGoal);

    // 3. Smart Topic Suggestions & User Selection
    const briefText = Object.values(brief)
      .filter((v): v is string => typeof v === 'string')
      .join(' ');
    const suggestion = suggestTopicsFromContext({
      userGoal,
      hasCodeOrUrl: Boolean(srcDir || targetUrl),
      briefText,
    });

    console.log(chalk.bold.cyan('\n── Selección de Temas a Evaluar y Puntuar (Nota máxima: 10.0) ──'));
    console.log(chalk.green(`  ★ Sugerencia personalizada: ${suggestion.recommendedIds.join(', ')}`));
    console.log(chalk.gray(`    (${suggestion.reason})\n`));

    console.log(chalk.bold('  Temas individuales (elige números separados por coma, ej. 3,6,7,8):'));
    allSkills.forEach((skill, idx) => {
      const star = suggestion.recommendedIds.includes(skill.id) ? chalk.green(' ★') : '';
      console.log(
        `    [${String(idx + 1).padStart(2, ' ')}] ${chalk.bold(skill.name)}${star} ${chalk.gray(`— ${skill.shortLabel}`)}`
      );
    });

    console.log(chalk.bold('\n  Presets rápidos:'));
    console.log(`    [R]  Usar sugerencia personalizada (${suggestion.recommendedIds.length} temas)`);
    for (const p of TOPIC_PRESETS) {
      console.log(`    [${p.key}]  ${p.label} ${chalk.gray(`— ${p.description}`)}`);
    }

    const topicInput = (
      (await rl.ask(chalk.bold('\n¿Qué temas quieres puntuar? (Enter = R sugeridos): '))) ?? ''
    ).trim();
    selectedTopicIds = resolveTopicSelectionInput(
      topicInput,
      allSkills,
      suggestion.recommendedIds
    );

    // 4. Depth selection (Panorámico vs Profundo vs Mixto)
    console.log(chalk.bold.cyan('\n── Nivel de Profundidad de la Auditoría ──'));
    console.log('  [1] Panorámico (ágil: nota /10 + top 3 riesgos por tema; podrás profundizar luego con /profundizar)');
    console.log('  [2] Profundo (análisis exhaustivo, checklist completo y parches de código)');
    console.log('  [3] Mixto (elige qué temas van en Profundo y el resto queda en Panorámico)');

    const depthChoice = (
      (await rl.ask(chalk.bold('\nNivel de profundidad [1/2/3] (Enter = 1 Panorámico): '))) ?? '1'
    ).trim();

    if (depthChoice === '2') {
      defaultDepth = 'deep';
      for (const id of selectedTopicIds) topicDepths[id] = 'deep';
    } else if (depthChoice === '3') {
      defaultDepth = 'overview';
      for (const id of selectedTopicIds) topicDepths[id] = 'overview';
      const deepListRaw = (
        (await rl.ask(
          chalk.bold('  ¿En qué temas quieres ir en modo Profundo? (números o slugs separados por coma): ')
        )) ?? ''
      ).trim();
      const deepChosen = resolveTopicSelectionInput(deepListRaw, allSkills, []);
      for (const id of deepChosen) {
        if (selectedTopicIds.includes(id)) {
          topicDepths[id] = 'deep';
        }
      }
    } else {
      defaultDepth = 'overview';
      for (const id of selectedTopicIds) topicDepths[id] = 'overview';
    }

    // Helper: run technical scans once (cached) when code/URL is available and relevant
    const ensureTechnicalEvidence = async (skills: UxSkillDefinition[]): Promise<void> => {
      if (techCache.scanned) return;
      const needsScan = Boolean(srcDir || targetUrl) && skills.some((s) => s.requiresTechnicalScan);
      if (!needsScan) return;

      const allFindings: UxFinding[] = [];
      const allLabels: TaxonomyLabel[] = [];
      const allCards: CardSortItem[] = [];

      const componentOverrides = await loadProjectComponentOverrides(srcDir);
      techCache.componentOverrides = componentOverrides;

      if (srcDir) {
        const spinner = ora(`Analizando código fuente y antipatrones en ${srcDir}...`).start();
        try {
          techCache.spaDiscovery = await discoverSpaRoutes(srcDir);
          const scanned = await scanSourceDirectory(
            srcDir,
            maxFiles,
            techCache.spaDiscovery.componentToRoute
          );
          for (const file of scanned) {
            const analysis = analyzeStaticFile(file, componentOverrides);
            techCache.staticFiles.push(analysis);
            allFindings.push(...analysis.findings);
            allLabels.push(...analysis.labels);
            allCards.push(...analysis.cards);
          }
          const spaNote =
            techCache.spaDiscovery.concreteSeedRoutes.length > 0
              ? ` · ${techCache.spaDiscovery.concreteSeedRoutes.length} ruta(s) SPA`
              : '';
          spinner.succeed(`Análisis estático listo: ${scanned.length} archivo(s)${spaNote}.`);
        } catch (err) {
          spinner.fail(
            `No se pudo escanear ${srcDir}: ${err instanceof Error ? err.message : String(err)}`
          );
        }
      }

      const manualRoutes = opts.routes
        ? opts.routes.split(',').map((r) => r.trim()).filter(Boolean)
        : [];
      const staticViewSeedRoutes = techCache.staticFiles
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
        new Set([
          ...manualRoutes,
          ...(techCache.spaDiscovery?.concreteSeedRoutes || []),
          ...staticViewSeedRoutes,
        ])
      );

      if (targetUrl && liveEnabled) {
        const spinner = ora(
          `Inspeccionando en vivo con Playwright (${opts.headed ? 'modo visible en tiempo real' : 'Desktop, Mobile, Árbol A11y, Gráficos y Estados'}) en ${targetUrl}...`
        ).start();
        try {
          const liveRes = await inspectLiveSite(targetUrl, outDir, maxPages, seedRoutes, {
            headed: Boolean(opts.headed),
            slowMo: opts.slowMo ? Math.max(0, Number(opts.slowMo) || 0) : undefined,
            storageStatePath: opts.session,
            exploreFlows: opts.exploreFlows ?? Boolean(opts.headed),
            componentOverrides,
            onProgress: (msg) => {
              spinner.text = msg;
            },
          });
          techCache.liveCaptures = liveRes.captures;
          allFindings.push(...liveRes.findings);
          allLabels.push(...liveRes.labels);
          allCards.push(...liveRes.cards);
          spinner.succeed(
            `Inspección en vivo lista: ${liveRes.captures.length} vista(s) con árbol A11y${opts.exploreFlows || opts.headed ? ', exploración de flujos' : ''} y simulación de estados.`
          );
        } catch (err) {
          spinner.fail(
            `Error en inspección Playwright: ${err instanceof Error ? err.message : String(err)}`
          );
        }
      }

      const iaSpinner = ora('Evaluando mapa de navegación, taxonomía y Card Sorting...').start();
      const { navigation, findings: navFindings } = buildNavigationAnalysis(
        techCache.staticFiles,
        techCache.liveCaptures,
        techCache.spaDiscovery
      );
      const { taxonomy, cardSorting, findings: taxFindings } = analyzeTaxonomyAndCardSorting(
        allLabels,
        allCards
      );
      techCache.navigation = navigation;
      techCache.taxonomy = taxonomy;
      techCache.cardSorting = cardSorting;
      techCache.stateCoverage = techCache.staticFiles
        .filter((sf) => sf.fileType !== 'css' && sf.isView !== false)
        .map((sf) => sf.stateCoverage);
      const decisionRes = evaluateDesignDecisions({
        staticFiles: techCache.staticFiles,
        liveCaptures: techCache.liveCaptures,
        navigation,
        overrides: componentOverrides,
      });
      techCache.designDecisions = decisionRes.verdicts;
      techCache.designTelemetryByView = decisionRes.telemetryByView;
      techCache.deterministicFindings = [
        ...allFindings,
        ...navFindings,
        ...taxFindings,
        ...decisionRes.findings,
      ].map(enrichFindingMetadata);
      techCache.projectDesignSystem = await analyzeProjectDesignSystem({
        sourceDir: srcDir,
        staticFiles: techCache.staticFiles,
        liveCaptures: techCache.liveCaptures,
      });
      techCache.scanned = true;
      iaSpinner.succeed(
        `IA consolidada (${navigation.nodes.length} vistas · ${taxonomy.totalLabels} etiquetas · ${techCache.deterministicFindings.length} hallazgos deterministas).`
      );
    };

    // Helper: run evaluation, scoring /10 and report export for current topic selection & depths
    const runEvaluationCycle = async (exportNow = true): Promise<void> => {
      const selectedSkills = await getSkillsByIds(selectedTopicIds);
      await ensureTechnicalEvidence(selectedSkills);

      // Filter deterministic findings to the chosen topics so the audit stays personalized to user selection
      const selectedSet = new Set(selectedTopicIds);
      const scopedDeterministic = techCache.deterministicFindings.filter((f) => {
        const tId = f.topicId || mapFindingToTopicId(f.category, f.id);
        if (selectedSet.has(tId)) return true;
        if (selectedSet.has('usabilidad-y-evaluacion-heuristica') && (f.heuristicId || f.severity === 'critical')) {
          return true;
        }
        return false;
      });

      const aiSpinner = ora(
        aiEnabled
          ? `Evaluando ${selectedSkills.length} tema(s) con skills embebidas y Gemini...`
          : `Consolidando diagnóstico determinista sobre ${selectedSkills.length} tema(s)...`
      ).start();

      const preliminaryComponentAudit = buildComponentAuditSummary({
        staticFiles: techCache.staticFiles,
        liveCaptures: techCache.liveCaptures,
        findings: scopedDeterministic,
      });

      const aiResult = await runUxReasoningAgent({
        selectedSkills,
        topicDepths,
        brief,
        staticFiles: techCache.staticFiles,
        liveCaptures: techCache.liveCaptures,
        findings: scopedDeterministic,
        stateCoverage: techCache.stateCoverage,
        navigation: techCache.navigation,
        taxonomy: techCache.taxonomy,
        cardSorting: techCache.cardSorting,
        componentAudit: preliminaryComponentAudit,
        componentOverrides: techCache.componentOverrides,
        projectDesignSystem: techCache.projectDesignSystem,
        designDecisions: techCache.designDecisions,
        designTelemetryByView: techCache.designTelemetryByView,
        enableAi: aiEnabled,
        model,
      });

      if (aiResult.usedAi) {
        aiSpinner.succeed(`Evaluación UX completada con ${aiResult.model}.`);
      } else if (aiResult.warning) {
        aiSpinner.warn(aiResult.warning);
      } else {
        aiSpinner.succeed('Evaluación determinista completada.');
      }

      const combinedFindings = [...scopedDeterministic, ...aiResult.additionalFindings].map((f) => {
        const enriched = enrichFindingMetadata(f);
        return {
          ...enriched,
          componentType: enriched.componentType ?? inferComponentTypeFromFinding(enriched),
        };
      });

      const componentAudit = buildComponentAuditSummary({
        staticFiles: techCache.staticFiles,
        liveCaptures: techCache.liveCaptures,
        findings: combinedFindings,
      });

      const navigation: NavigationAnalysis = {
        ...techCache.navigation,
        proposedMermaid: aiResult.proposedNavigationMermaid || techCache.navigation.proposedMermaid,
      };
      const cardSorting: CardSortingAnalysis = {
        ...techCache.cardSorting,
        proposedCategories:
          aiResult.refinedCardSorting?.proposedCategories || techCache.cardSorting.proposedCategories,
        movements: aiResult.refinedCardSorting?.movements || techCache.cardSorting.movements,
        methodologyNote:
          aiResult.refinedCardSorting?.methodologyNote || techCache.cardSorting.methodologyNote,
      };

      const viewsCount = Math.max(
        1,
        techCache.liveCaptures.length ||
          techCache.stateCoverage.length ||
          techCache.navigation.nodes.length
      );

      const scores = computeUxScores({
        selectedSkills,
        topicDepths,
        defaultDepth,
        findings: combinedFindings,
        stateCoverage: techCache.stateCoverage,
        navigation,
        taxonomy: techCache.taxonomy,
        viewsCount,
        hasTechnicalEvidence: techCache.scanned,
        brief,
        aiTopicEvaluations: aiResult.topicEvaluations,
      });

      const heuristicChecklist = buildHeuristicChecklist({
        findings: combinedFindings,
        stateCoverage: techCache.stateCoverage,
        navigation,
        taxonomy: techCache.taxonomy,
        liveCaptures: techCache.liveCaptures,
        selectedTopics: selectedTopicIds,
      });

      sessionState.report = {
        metadata: {
          generatedAt: new Date().toISOString(),
          toolVersion: '2.4.0',
          sourceDir: srcDir ? path.resolve(srcDir) : undefined,
          targetUrl,
          aiEnabled: aiResult.usedAi,
          aiModel: aiResult.model,
          filesScanned: techCache.staticFiles.length,
          liveViewsScanned: techCache.liveCaptures.length,
          activeSkills: selectedTopicIds,
          defaultDepth,
        },
        brief,
        executiveSummary: aiResult.executiveSummary,
        scores,
        jtbd: aiResult.jtbd,
        heuristicChecklist,
        componentAudit,
        projectDesignSystem: techCache.projectDesignSystem,
        designDecisions: techCache.designDecisions,
        findings: combinedFindings,
        stateCoverage: techCache.stateCoverage,
        navigation,
        taxonomy: techCache.taxonomy,
        cardSorting,
        liveCaptures: techCache.liveCaptures,
        quickWins: aiResult.quickWins,
        structuralImprovements: aiResult.structuralImprovements,
      };

      sessionState.fixPlan = await buildFixPlan({
        sourceDir: srcDir,
        staticFiles: techCache.staticFiles,
        findings: combinedFindings,
        aiPatches: aiResult.aiPatches,
      });

      // Print executive verdict + /10 scorecard + findings
      console.log('\n' + chalk.bold('Resumen Ejecutivo:'));
      console.log(`  ${sessionState.report.executiveSummary}`);
      printScorecard(sessionState.report);
      console.log(chalk.bold('Principales Hallazgos Priorizados (Nielsen N4 → N1):'));
      printFindingsSummary(sessionState.report, topicDepths);

      if (sessionState.report.quickWins.length > 0) {
        console.log(chalk.bold.green('Quick Wins (Alto Impacto / Bajo Esfuerzo):'));
        for (const qw of sessionState.report.quickWins.slice(0, 5)) {
          console.log(`  • ${qw}`);
        }
        console.log('');
      }

      if (exportNow) {
        const exportSpinner = ora(`Exportando reportes en ${outDir}...`).start();
        const artifacts = await exportAuditArtifacts(sessionState.report, sessionState.fixPlan, outDir);
        sessionState.lastFixPlanPath = artifacts.fixPlanPath;
        exportSpinner.succeed(`Entregables guardados en ${outDir}`);
        console.log(chalk.gray(`  • Markdown:                ${artifacts.markdownPath}`));
        console.log(chalk.gray(`  • HTML:                    ${artifacts.htmlPath}`));
        console.log(chalk.gray(`  • Inventario Componentes:  ${artifacts.componentInventoryPath}`));
        console.log(chalk.gray(`  • JSON:                    ${artifacts.jsonPath}`));
        if (
          sessionState.report.projectDesignSystem &&
          sessionState.report.projectDesignSystem.componentizationStatus !== 'mature'
        ) {
          console.log(
            chalk.yellow(
              `  ⚠ ${sessionState.report.projectDesignSystem.consistencyObservation}`
            )
          );
        }
        if (sessionState.fixPlan.patches.length > 0) {
          console.log(
            chalk.green(
              `  💡 ${sessionState.fixPlan.patches.length} parche(s) seguros listos. Escribe /apply para revisarlos paso a paso.`
            )
          );
        }
      }
    };

    // Run initial personalized audit
    await runEvaluationCycle(true);

    // 5. Continuous Conversational Loop with Skills & On-Demand Deepening
    printChatHelp();
    while (true) {
      const rawLine = await rl.ask(chalk.bold.cyan('ux-audit > '));
      if (rawLine === null) {
        console.log(chalk.cyan('\nSesión finalizada. ¡Éxito con tus mejoras UX!\n'));
        break;
      }
      const userLine = rawLine.trim();
      if (!userLine) continue;

      const lower = userLine.toLowerCase();
      if (lower === '/salir' || lower === '/exit' || lower === 'salir') {
        console.log(chalk.cyan('\nSesión finalizada. ¡Éxito con tus mejoras UX!\n'));
        break;
      }

      if (lower === '/ayuda' || lower === '/help') {
        printChatHelp();
        continue;
      }

      if (lower === '/score') {
        if (sessionState.report) printScorecard(sessionState.report);
        continue;
      }

      if (lower === '/skills') {
        console.log(chalk.bold.cyan('\nSkills UX Embebidas Disponibles:'));
        allSkills.forEach((s, idx) => {
          const activeTag = selectedTopicIds.includes(s.id)
            ? chalk.green(` [En evaluación: ${topicDepths[s.id] === 'deep' ? 'Profundo' : 'Panorámico'}]`)
            : '';
          const pinTag = pinnedSkillId === s.id ? chalk.magenta(' [Activa en chat]') : '';
          console.log(
            `  [${String(idx + 1).padStart(2, ' ')}] ${chalk.bold(s.id)} — ${s.name}${activeTag}${pinTag}`
          );
          console.log(`       ${chalk.gray(s.description)}`);
        });
        console.log('');
        continue;
      }

      if (lower.startsWith('/skill ')) {
        const arg = userLine.slice(7).trim();
        const matchedIds = resolveTopicSelectionInput(arg, allSkills, []);
        if (matchedIds.length === 0) {
          console.log(chalk.yellow('No se encontró esa skill. Usa /skills para ver la lista.\n'));
        } else {
          pinnedSkillId = matchedIds[0];
          const sk = allSkills.find((s) => s.id === pinnedSkillId);
          console.log(chalk.magenta(`✓ Skill activa para el chat: ${sk?.name} (${sk?.id})\n`));
        }
        continue;
      }

      if (lower === '/brief') {
        console.log(chalk.bold.cyan('\nBrief UX actual:'));
        console.log(JSON.stringify(brief, null, 2));
        const editAns = ((await rl.ask(chalk.gray('\n¿Quieres actualizar o completar el Brief? [s/N]: '))) ?? '').trim().toLowerCase();
        if (editAns === 's' || editAns === 'si' || editAns === 'sí' || editAns === 'y') {
          brief = await collectAdaptiveBrief(rl, brief.userGoal || '');
          console.log(chalk.green('✓ Brief actualizado. Recalculando evaluación...\n'));
          await runEvaluationCycle(true);
        }
        continue;
      }

      if (lower.startsWith('/hallazgos')) {
        if (!sessionState.report) continue;
        const arg = userLine.slice(10).trim();
        const topicId = arg ? resolveTopicSelectionInput(arg, allSkills, [])[0] : undefined;
        printFindingsSummary(sessionState.report, topicDepths, topicId);
        continue;
      }

      if (lower.startsWith('/profundizar')) {
        const arg = userLine.slice(12).trim();
        if (!arg) {
          console.log(chalk.yellow('Indica un tema o número. Ejemplo: /profundizar accesibilidad-digital o /profundizar 6\n'));
          continue;
        }
        const resolved = resolveTopicSelectionInput(arg, allSkills, []);
        if (resolved.length === 0) {
          console.log(chalk.yellow('No se reconoció ese tema. Usa /skills para ver números y slugs.\n'));
          continue;
        }
        for (const id of resolved) {
          if (!selectedTopicIds.includes(id)) {
            selectedTopicIds.push(id);
          }
          topicDepths[id] = 'deep';
        }
        console.log(
          chalk.cyan(`\nProfundizando en: ${resolved.join(', ')} (modo Profundo)...\n`)
        );
        await runEvaluationCycle(true);
        continue;
      }

      if (lower.startsWith('/export')) {
        if (!sessionState.report || !sessionState.fixPlan) continue;
        const customDir = userLine.slice(7).trim();
        if (customDir) outDir = path.resolve(customDir);
        const artifacts = await exportAuditArtifacts(sessionState.report, sessionState.fixPlan, outDir);
        sessionState.lastFixPlanPath = artifacts.fixPlanPath;
        console.log(chalk.green(`\n✓ Reportes exportados en ${outDir}`));
        console.log(chalk.gray(`  • ${artifacts.markdownPath}`));
        console.log(chalk.gray(`  • ${artifacts.htmlPath}`));
        console.log(chalk.gray(`  • ${artifacts.componentInventoryPath}\n`));
        continue;
      }

      if (lower === '/apply') {
        if (
          !sessionState.lastFixPlanPath ||
          !sessionState.fixPlan ||
          sessionState.fixPlan.patches.length === 0
        ) {
          console.log(chalk.yellow('\nNo hay parches automáticos disponibles para aplicar en esta sesión.\n'));
          continue;
        }
        rl.pause();
        await runInteractiveApply({ planPath: sessionState.lastFixPlanPath, dryRun: false });
        rl.resume();
        continue;
      }

      // Free-form conversational UX mentoring with dynamic skill activation
      const inferred = suggestTopicsFromContext({
        userGoal: userLine,
        hasCodeOrUrl: Boolean(srcDir || targetUrl),
      });
      const activeIds = pinnedSkillId
        ? [pinnedSkillId, ...inferred.recommendedIds.filter((i) => i !== pinnedSkillId)]
        : inferred.recommendedIds;
      const activeSkills = await getSkillsByIds(activeIds.slice(0, 3));
      const contextSummary = sessionState.report
        ? buildAuditContextSummary(sessionState.report)
        : 'Sin reporte generado aún.';

      const chatSpinner = ora(
        `Consultando skill(s): ${activeSkills.map((s) => s.shortLabel).join(', ')}...`
      ).start();

      const turn = await runSkillChatTurn({
        userMessage: userLine,
        history: chatHistory,
        activeSkills,
        auditContextSummary: contextSummary,
        model,
      });

      chatSpinner.stop();
      console.log(
        chalk.gray(
          `[Skills activas: ${activeSkills.map((s) => s.shortLabel).join(' · ')}]`
        )
      );
      console.log(`\n${turn.reply}\n`);

      chatHistory.push({ role: 'user', text: userLine });
      chatHistory.push({ role: 'model', text: turn.reply });
    }
  } finally {
    rl.close();
  }
}
