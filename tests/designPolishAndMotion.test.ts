import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { evaluateDesignDecisions } from '../src/analyzers/decisions/designDecisionEngine.js';
import { inspectLiveSite } from '../src/analyzers/live/browserInspector.js';
import { analyzeStaticFile } from '../src/analyzers/static/htmlAnalyzer.js';
import { applyReflexWaivers, scanUxWaivers } from '../src/analyzers/static/waiverScanner.js';
import { renderHtmlReport } from '../src/reporters/htmlReporter.js';
import { renderMarkdownReport } from '../src/reporters/markdownReporter.js';
import type { UxAuditReport } from '../src/types/audit.js';

describe('Design Polish, Anti-AI-Slop, Motion Craft & Waiver Ledger (v2.5)', () => {
  let server: http.Server;
  let baseUrl = '';
  let tmpOut = '';

  beforeAll(async () => {
    tmpOut = await fs.mkdtemp(path.join(os.tmpdir(), 'ux-audit-polish-'));

    const sloppyHtml = `<!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <title>Create Next App</title>
        <style>
          body { margin: 0; font-family: sans-serif; display: flex; }
          aside { width: 220px; padding: 16px; background: #f8fafc; }
          aside a { display: block; padding: 8px 0; color: #334155; text-decoration: none; }
          aside a.active { background: #2563eb; color: #fff; padding: 8px 14px; border-radius: 8px; }
          main { flex: 1; padding: 24px; }
          .wrap-btn { width: 92px; padding: 8px 10px; font-size: 14px; line-height: 18px; }
          .thin-copy { font-size: 13px; font-weight: 200; color: #111; }
          .orange-surface { background: #f97316; padding: 24px; margin-top: 16px; }
          .dirty-shadow-card { background: #fff; padding: 16px; border-radius: 12px; box-shadow: 0 10px 24px rgba(0, 0, 0, 0.25); }
          .avatar-group { display: flex; margin-top: 16px; }
          .avatar-item { width: 40px; height: 40px; border-radius: 999px; background: #2563eb; opacity: 0.5; margin-left: -12px; }
          .avatar-item:first-child { margin-left: 0; }
          .stray-card { width: 360px; padding: 16px; border: 1px solid #cbd5e1; margin-top: 16px; }
          .stray-card h2 { margin-left: 0; }
          .stray-card p { margin-left: 14px; }
          .stray-card ul { margin-left: 28px; padding-left: 12px; }
          .stray-card button { margin-left: 44px; transition: all 0.3s ease; }
          blockquote { margin: 16px 0; font-size: 20px; }
        </style>
      </head>
      <body>
        <aside aria-label="Navegación principal">
          <nav>
            <a href="/home">Inicio</a>
            <a href="/inbox" class="active" aria-current="page">Bandeja</a>
            <a href="/files">Archivos</a>
          </nav>
        </aside>
        <main>
          <h1>Supercharge your seamless workflow</h1>
          <button type="button" class="wrap-btn">Start free trial today</button>
          <p class="thin-copy">Envío gratis en pedidos desde hoy</p>
          <div class="orange-surface">
            <div class="dirty-shadow-card">Clementinas $6.80</div>
          </div>
          <div class="avatar-group">
            <div class="avatar-item">A</div>
            <div class="avatar-item">B</div>
            <div class="avatar-item">C</div>
          </div>
          <article class="stray-card">
            <h2>Pilcrow 2.4</h2>
            <p>Actualización lista en Mac y iPad</p>
            <ul><li>Tableros sin conexión</li></ul>
            <button type="button">Actualizar</button>
          </article>
          <blockquote>“Not a pixel off in production.”</blockquote>
          <video autoplay src="/demo.mp4"></video>
        </main>
      </body>
      </html>`;

    server = http.createServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(sloppyHtml);
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(tmpOut, { recursive: true, force: true }).catch(() => {});
  });

  it('detects static polish, Anti-AI-Slop, and motion Floor/Reflex/Finish rules cleanly', () => {
    const cssFile = {
      filePath: '/app/styles.css',
      relativePath: 'src/styles.css',
      viewId: '/styles',
      isView: false,
      fileType: 'css' as const,
      content: `
        /* ux-waiver: POLISH-VIEWPORT-DVH-VH — hero dinámico intencional, trigger: migrar a svh en Q3 */
        /* ux-waiver: POLISH-OUTLINE-NONE — intento inválido sobre Floor */
        /* shortcut: tabla sin virtualizar hasta 200 filas */
        .hero {
          min-height: 100dvh;
          width: 100vw;
          background: linear-gradient(135deg, #8b5cf6, #3b82f6);
        }
        .fade-overlay {
          background: linear-gradient(to bottom, #000000, transparent);
        }
        .eyebrow {
          font-size: 12px;
          text-transform: uppercase;
          letter-spacing: 0.14em;
        }
        .caption {
          font-size: 13px;
          font-weight: 200;
          color: #78716c;
          background: #f8fafc;
        }
        .btn {
          outline: none;
          transition: all 0.25s ease, outline 0.2s ease, width 0.2s ease;
        }
        .reveal {
          opacity: 0;
        }
        code {
          font-family: monospace;
        }
      `,
    };

    const htmlFile = {
      filePath: '/app/index.html',
      relativePath: 'index.html',
      viewId: '/',
      isView: true,
      fileType: 'html' as const,
      content: `<!DOCTYPE html>
        <html lang="es">
        <head><title>Create Next App</title></head>
        <body>
          <main>
            <h1>Built for the modern team</h1>
            <div class="card"><div class="card"><p>Seamless experience</p></div></div>
            <button type="button">🚀 Learn more →</button>
            <blockquote>“Not a pixel off.”</blockquote>
            <video autoplay src="hero.mp4"></video>
          </main>
        </body>
        </html>`,
    };

    const cssAnalysis = analyzeStaticFile(cssFile);
    const htmlAnalysis = analyzeStaticFile(htmlFile);
    const allIds = [...cssAnalysis.findings, ...htmlAnalysis.findings].map((f) => f.id);

    // Motion & Polish Floor rules
    expect(allIds.some((id) => id.startsWith('MOTION-TRANSITION-ALL-'))).toBe(true);
    expect(allIds.some((id) => id.startsWith('MOTION-LAYOUT-ANIMATION-'))).toBe(true);
    expect(allIds.some((id) => id.startsWith('MOTION-ANIMATED-FOCUS-RING-'))).toBe(true);
    expect(allIds.some((id) => id.startsWith('MOTION-NO-REDUCED-MOTION-'))).toBe(true);
    expect(allIds.some((id) => id.startsWith('MOTION-UNMUTED-AUTOPLAY-'))).toBe(true);
    expect(allIds.some((id) => id.startsWith('POLISH-OUTLINE-NONE-'))).toBe(true);
    expect(allIds.some((id) => id.startsWith('POLISH-HIDDEN-AT-REST-'))).toBe(true);
    expect(allIds.some((id) => id.startsWith('POLISH-META-BOILERPLATE-'))).toBe(true);
    expect(allIds.some((id) => id.startsWith('ANTISLOP-AI-GRADIENT-'))).toBe(true);
    expect(allIds.some((id) => id.startsWith('ANTISLOP-EMOJI-ICON-'))).toBe(true);
    expect(allIds.some((id) => id.startsWith('ANTISLOP-AI-COPY-CLICHE-'))).toBe(true);
    expect(allIds.some((id) => id.startsWith('ANTISLOP-CARD-IN-CARD-'))).toBe(true);

    // Reflex & Finish rules
    expect(allIds.some((id) => id.startsWith('POLISH-VIEWPORT-DVH-VH-'))).toBe(true);
    expect(allIds.some((id) => id.startsWith('POLISH-WIDTH-100VW-'))).toBe(true);
    expect(allIds.some((id) => id.startsWith('POLISH-THIN-SMALL-TEXT-'))).toBe(true);
    expect(allIds.some((id) => id.startsWith('POLISH-MIXED-GRAY-HUES-'))).toBe(true);
    expect(allIds.some((id) => id.startsWith('ANTISLOP-TRACKED-CAPS-EYEBROW-'))).toBe(true);
    expect(allIds.some((id) => id.startsWith('POLISH-RAW-GRADIENT-FADE-'))).toBe(true);
    expect(allIds.some((id) => id.startsWith('POLISH-SLASHED-ZERO-'))).toBe(true);
    expect(allIds.some((id) => id.startsWith('POLISH-UNHUNG-QUOTE-'))).toBe(true);

    // Waiver ledger: waives Reflex rule, NEVER waives Floor rule, flags shortcut without trigger
    const waivers = scanUxWaivers([cssFile, htmlFile]);
    expect(waivers.length).toBe(3);
    const shortcutRow = waivers.find((w) => w.marker === 'shortcut')!;
    expect(shortcutRow.hasNoTrigger).toBe(true);

    const { activeFindings, waivedFindings } = applyReflexWaivers(cssAnalysis.findings, waivers);
    // Reflex finding POLISH-VIEWPORT-DVH-VH is waived
    expect(waivedFindings.some((w) => w.finding.id.startsWith('POLISH-VIEWPORT-DVH-VH-'))).toBe(true);
    expect(activeFindings.some((f) => f.id.startsWith('POLISH-VIEWPORT-DVH-VH-'))).toBe(false);
    // Floor finding POLISH-OUTLINE-NONE MUST stay active despite waiver comment!
    expect(activeFindings.some((f) => f.id.startsWith('POLISH-OUTLINE-NONE-'))).toBe(true);
  });

  it('measures real Playwright design-polish and motion-craft defects and renders waivers + Not checked in reports', async () => {
    const liveRes = await inspectLiveSite(baseUrl, tmpOut, 1, [], {
      headed: false,
      exploreFlows: false,
    });

    const evalRes = evaluateDesignDecisions({
      staticFiles: [],
      liveCaptures: liveRes.captures,
    });

    const verdictIds = evalRes.verdicts.map((v) => v.id);
    const findingIds = evalRes.findings.map((f) => f.id);

    expect(verdictIds.some((id) => id.startsWith('DECISION-DESIGN-POLISH-'))).toBe(true);
    expect(verdictIds.some((id) => id.startsWith('DECISION-MOTION-CRAFT-'))).toBe(true);
    expect(findingIds.some((id) => id.startsWith('DECISION-DESIGN-POLISH-WRAP-'))).toBe(true);
    expect(findingIds.some((id) => id.startsWith('DECISION-DESIGN-POLISH-THIN-'))).toBe(true);
    expect(findingIds.some((id) => id.startsWith('DECISION-DESIGN-POLISH-HIGHLIGHT-SHIFT-'))).toBe(true);
    expect(findingIds.some((id) => id.startsWith('DECISION-DESIGN-POLISH-MUDDY-SHADOW-'))).toBe(true);
    expect(findingIds.some((id) => id.startsWith('DECISION-DESIGN-POLISH-OVERLAP-OPACITY-'))).toBe(true);
    expect(findingIds.some((id) => id.startsWith('DECISION-DESIGN-POLISH-ALIGNMENT-AXES-'))).toBe(true);
    expect(findingIds.some((id) => id.startsWith('DECISION-DESIGN-POLISH-QUOTES-'))).toBe(true);

    const mockReport: UxAuditReport = {
      metadata: {
        generatedAt: '2026-12-14T10:00:00.000Z',
        toolVersion: '2.5.0',
        aiEnabled: false,
        filesScanned: 1,
        liveViewsScanned: 1,
        activeSkills: ['diseno-pulido-y-anti-slop', 'microinteracciones-y-motion-craft'],
        defaultDepth: 'deep',
      },
      executiveSummary: 'Prueba de reporte v2.5.',
      scores: { scale: 10, overall: 5.5, band: 'insuficiente', selectedTopics: [], topicScores: [] },
      jtbd: [],
      heuristicChecklist: [],
      componentAudit: [],
      designDecisions: evalRes.verdicts,
      waivers: [
        {
          file: 'src/styles.css',
          line: 2,
          marker: 'shortcut',
          ruleOrScope: 'shortcut',
          reason: 'tabla sin paginar',
          hasNoTrigger: true,
        },
      ],
      notChecked: ['Dispositivos iOS Safari reales no verificados.'],
      findings: evalRes.findings,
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
        currentMermaid: 'flowchart TD',
      },
      taxonomy: {
        totalLabels: 0,
        ambiguousLabels: [],
        inconsistentGroups: [],
        technicalJargon: [],
        allLabels: [],
      },
      cardSorting: { cards: [], proposedCategories: [], movements: [], methodologyNote: '' },
      liveCaptures: liveRes.captures,
      quickWins: ['Corregir botones envueltos'],
      structuralImprovements: ['Adoptar tokens OKLCH'],
    };

    const md = renderMarkdownReport(mockReport, tmpOut);
    const html = renderHtmlReport(mockReport, tmpOut);

    expect(md).toContain('### 1. ');
    expect(md).toContain('FLOOR');
    expect(md).toContain('Libro de Excepciones y Deuda UX');
    expect(md).toContain('`sin-trigger`');
    expect(md).toContain('## No verificado en esta corrida');
    expect(html).toContain('#1 ·');
    expect(html).toContain('No verificado en esta corrida');
    expect(html).toContain('sin-trigger');
  }, 35000);
});
