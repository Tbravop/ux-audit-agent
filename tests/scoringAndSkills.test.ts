import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeTopicScoresOutOf10,
  enrichFindingMetadata,
  scoreToBand,
} from '../src/agent/scoringEngine.js';
import {
  buildAuditorSystemPrompt,
  buildSkillAssistantSystemPrompt,
  buildTopicAuditUserPrompt,
} from '../src/agent/uxPrompts.js';
import { renderHtmlReport } from '../src/reporters/htmlReporter.js';
import { renderMarkdownReport } from '../src/reporters/markdownReporter.js';
import {
  getPackageRoot,
  getSkillsByIds,
  loadAllSkills,
  resolveTopicSelectionInput,
  suggestTopicsFromContext,
} from '../src/skills/skillRegistry.js';
import type { NavigationAnalysis, TaxonomyAnalysis, UxAuditReport, UxFinding } from '../src/types/audit.js';

const EMPTY_NAV: NavigationAnalysis = {
  entryNode: '/',
  nodes: [],
  edges: [],
  maxDepth: 0,
  orphanPages: [],
  deadEndPages: [],
  overloadedMenus: [],
  currentMermaid: 'flowchart TD\n  N_root["Inicio"]',
};

const EMPTY_TAX: TaxonomyAnalysis = {
  totalLabels: 0,
  ambiguousLabels: [],
  inconsistentGroups: [],
  technicalJargon: [],
  allLabels: [],
};

describe('Embedded UX Skills & 0-10 Scoring Engine', () => {
  it('loads all 12 portable embedded UX skills with valid metadata', async () => {
    const skills = await loadAllSkills(true);
    expect(skills.length).toBe(12);
    const ids = skills.map((s) => s.id);
    expect(ids).toContain('estrategia-ux');
    expect(ids).toContain('alcance-y-requerimientos');
    expect(ids).toContain('arquitectura-de-la-informacion');
    expect(ids).toContain('esqueleto-e-interaccion');
    expect(ids).toContain('superficie-y-diseno-visual');
    expect(ids).toContain('accesibilidad-digital');
    expect(ids).toContain('usabilidad-y-evaluacion-heuristica');
    expect(ids).toContain('ux-writing-y-microcopy');
    expect(ids).toContain('validacion-y-pruebas-de-usabilidad');
    expect(ids).toContain('visualizacion-datos-y-analitica');
    expect(ids).toContain('diseno-pulido-y-anti-slop');
    expect(ids).toContain('microinteracciones-y-motion-craft');

    for (const s of skills) {
      expect(s.name.length).toBeGreaterThan(3);
      expect(s.body.length).toBeGreaterThan(200);
    }
  });

  it('guarantees 100% portability with zero NotebookLM or external MCP references', async () => {
    const root = getPackageRoot();
    const foldersToScan = ['skills', 'docs', 'src'];
    const forbidden = /(notebooklm|notebook\.google\.com|ask_question)/i;

    async function walk(dir: string): Promise<string[]> {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      const out: string[] = [];
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          out.push(...(await walk(full)));
        } else if (/\.(md|ts|json)$/i.test(entry.name)) {
          out.push(full);
        }
      }
      return out;
    }

    const files = [
      path.join(root, 'GEMINI.md'),
      path.join(root, 'AGENTS.md'),
      path.join(root, 'README.md'),
    ];
    for (const f of foldersToScan) {
      files.push(...(await walk(path.join(root, f))));
    }

    for (const filePath of files) {
      const content = await fs.readFile(filePath, 'utf-8');
      expect(forbidden.test(content), `Referencia externa prohibida en ${filePath}`).toBe(false);
    }
  });

  it('suggests personalized topics from user goal and resolves presets/numbers', async () => {
    const skills = await loadAllSkills();
    const dashSuggestion = suggestTopicsFromContext({
      userGoal: 'Auditar dashboard de KPIs y gráficos accesibles',
      hasCodeOrUrl: true,
    });
    expect(dashSuggestion.recommendedIds).toContain('visualizacion-datos-y-analitica');
    expect(dashSuggestion.recommendedIds).toContain('accesibilidad-digital');

    const byNumbers = resolveTopicSelectionInput('3,6,8', skills, []);
    expect(byNumbers).toEqual([
      'arquitectura-de-la-informacion',
      'accesibilidad-digital',
      'ux-writing-y-microcopy',
    ]);

    const byPreset = resolveTopicSelectionInput('D', skills, []);
    expect(byPreset).toContain('visualizacion-datos-y-analitica');

    const polishPreset = resolveTopicSelectionInput('F', skills, []);
    expect(polishPreset).toContain('diseno-pulido-y-anti-slop');
    expect(polishPreset).toContain('microinteracciones-y-motion-craft');

    const craftSuggestion = suggestTopicsFromContext({
      userGoal: 'Eliminar señales anti-slop y mejorar micro-interacciones y transiciones 60fps',
      hasCodeOrUrl: true,
    });
    expect(craftSuggestion.recommendedIds).toContain('diseno-pulido-y-anti-slop');
    expect(craftSuggestion.recommendedIds).toContain('microinteracciones-y-motion-craft');
  });

  it('computes 0-10 topic scores only for selected topics with Nielsen 4 critical caps and depth tags', async () => {
    const selected = await getSkillsByIds([
      'accesibilidad-digital',
      'esqueleto-e-interaccion',
      'estrategia-ux',
    ]);

    const findings: UxFinding[] = [
      enrichFindingMetadata({
        id: 'STATE-LOAD-1',
        severity: 'critical',
        category: 'loading_state',
        title: 'Sin loading',
        description: 'Falta estado de carga',
        userImpact: 'Bloqueo visual',
        source: 'static',
        location: {},
        recommendation: 'Añadir skeleton',
      }),
      enrichFindingMetadata({
        id: 'STATE-ERR-1',
        severity: 'critical',
        category: 'error_state',
        title: 'Sin error',
        description: 'Falta estado de error',
        userImpact: 'Pantalla rota',
        source: 'static',
        location: {},
        recommendation: 'Añadir role=alert',
      }),
      enrichFindingMetadata({
        id: 'A11Y-ALT-QUALITY-1',
        severity: 'low',
        category: 'accessibility',
        title: 'Alt redundante',
        description: 'Empieza con imagen de',
        userImpact: 'Verbosidad en lector',
        source: 'static',
        location: {},
        recommendation: 'Acortar alt',
      }),
    ];

    const scores = computeTopicScoresOutOf10({
      selectedSkills: selected,
      topicDepths: {
        'accesibilidad-digital': 'deep',
        'esqueleto-e-interaccion': 'overview',
        'estrategia-ux': 'overview',
      },
      findings,
      stateCoverage: [],
      navigation: EMPTY_NAV,
      taxonomy: EMPTY_TAX,
      viewsCount: 2,
      hasTechnicalEvidence: true,
      brief: {
        mode: 'express',
        objectives: 'Aumentar conversión móvil',
        targetAudience: 'Compradores B2C',
        successMetrics: '+10% checkout completado en 30 días',
      },
    });

    expect(scores.scale).toBe(10);
    expect(scores.topicScores.length).toBe(3);
    expect(scores.overall).toBeGreaterThanOrEqual(0);
    expect(scores.overall).toBeLessThanOrEqual(10);

    const skeletonScore = scores.topicScores.find((t) => t.topicId === 'esqueleto-e-interaccion')!;
    // 2 critical findings must enforce the <= 4.9 safety cap
    expect(skeletonScore.score).toBeLessThanOrEqual(4.9);
    expect(skeletonScore.depth).toBe('overview');
    expect(skeletonScore.criticalCount).toBe(2);

    const a11yScore = scores.topicScores.find((t) => t.topicId === 'accesibilidad-digital')!;
    expect(a11yScore.score).toBeGreaterThanOrEqual(8.5);
    expect(a11yScore.depth).toBe('deep');

    expect(scoreToBand(9.6)).toBe('referente');
    expect(scoreToBand(8.2)).toBe('solido');
    expect(scoreToBand(6.5)).toBe('aprobado');
    expect(scoreToBand(4.5)).toBe('insuficiente');
    expect(scoreToBand(2.8)).toBe('critico');

    // Verify Markdown and HTML reporters render /10 scale & Nielsen badges cleanly
    const mockReport: UxAuditReport = {
      metadata: {
        generatedAt: new Date().toISOString(),
        toolVersion: '2.0.0',
        aiEnabled: false,
        filesScanned: 2,
        liveViewsScanned: 0,
        activeSkills: selected.map((s) => s.id),
        defaultDepth: 'overview',
      },
      brief: {
        mode: 'express',
        userGoal: 'Mejorar checkout',
        projectType: 'E-commerce',
      },
      executiveSummary: 'Resumen de prueba',
      scores,
      jtbd: [],
      heuristicChecklist: [],
      findings,
      stateCoverage: [],
      navigation: EMPTY_NAV,
      taxonomy: EMPTY_TAX,
      cardSorting: {
        cards: [],
        proposedCategories: [],
        movements: [],
        methodologyNote: 'Validar con 15 usuarios.',
      },
      liveCaptures: [],
      quickWins: ['Eliminar reset'],
      structuralImprovements: ['Reorganizar IA'],
    };

    const md = renderMarkdownReport(mockReport, '.');
    const html = renderHtmlReport(mockReport, '.');
    expect(md).toContain('/ 10');
    expect(md).toContain('N4');
    expect(md).toContain('Brief UX de la Sesión');
    expect(html).toContain('/10');
    expect(html).toContain('N4 CRITICAL');
  });

  it('enforces plain-language conversational delivery in SKILL.md and uxPrompts.ts', async () => {
    const root = getPackageRoot();
    const skillMd = await fs.readFile(path.join(root, 'skills', 'ux-audit', 'SKILL.md'), 'utf-8');

    expect(skillMd).toContain('Qué le pasa a alguien que entra hoy a tu app');
    expect(skillMd).toContain('Lo que ya está bien');
    expect(skillMd).toContain('Qué arreglar ya');
    expect(skillMd).toContain('Qué puede esperar');
    expect(skillMd).toContain('Observaciones técnicas (en simple)');
    expect(skillMd).toContain('Lo que no pude revisar hoy');

    const skills = await getSkillsByIds(['usabilidad-y-evaluacion-heuristica']);
    const auditorSys = buildAuditorSystemPrompt(skills, '');
    expect(auditorSys).toContain('experto por dentro, simple por fuera');

    const topicUser = buildTopicAuditUserPrompt({
      payloadJson: '{}',
      selectedSkills: skills,
      topicDepths: { 'usabilidad-y-evaluacion-heuristica': 'overview' },
    });
    expect(topicUser).toContain('Mini historia de usuario');

    const assistantSys = buildSkillAssistantSystemPrompt({
      allSkills: skills,
      activeSkills: skills,
      knowledgeContext: '',
      auditContextSummary: 'Resumen',
    });
    expect(assistantSys).toContain('EXPERTO POR DENTRO, ULTRA-SIMPLE POR FUERA');
    expect(assistantSys).toContain('Lo que ya está bien');
    expect(assistantSys).toContain('Qué arreglar ya');
    expect(assistantSys).toContain('Qué puede esperar');
  });
});
