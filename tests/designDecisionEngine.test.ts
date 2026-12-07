import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { evaluateDesignDecisions } from '../src/analyzers/decisions/designDecisionEngine.js';
import { inspectLiveSite } from '../src/analyzers/live/browserInspector.js';
import { analyzeStaticFile } from '../src/analyzers/static/htmlAnalyzer.js';
import { buildNavigationAnalysis } from '../src/ia/navigationGraph.js';
import { renderMarkdownReport } from '../src/reporters/markdownReporter.js';
import type { UxAuditReport } from '../src/types/audit.js';

describe('Design Judgment Engine (6 Deterministic Skills — Static + Playwright Live)', () => {
  let server: http.Server;
  let baseUrl = '';
  let tmpOut = '';

  beforeAll(async () => {
    tmpOut = await fs.mkdtemp(path.join(os.tmpdir(), 'ux-audit-decisions-'));

    const dashboardHtml = `<!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <title>Dashboard Operativo</title>
        <style>
          body { margin: 0; display: flex; min-height: 900px; font-family: sans-serif; }
          .nav-sidebar { width: 240px; min-height: 900px; background: #0f172a; color: #fff; padding: 16px; box-sizing: border-box; }
          .filter-sidebar { width: 280px; min-height: 900px; background: #f8fafc; padding: 16px; box-sizing: border-box; }
          main { flex: 1; padding: 16px; }
          .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 16px; }
          .kpi-card { border: 1px solid #cbd5e1; padding: 12px; }
        </style>
      </head>
      <body>
        <aside class="nav-sidebar" aria-label="Menú principal">
          <nav>
            <a href="/dashboard">Dashboard</a>
            <a href="/catalog">Catálogo</a>
          </nav>
        </aside>
        <aside class="filter-sidebar" aria-label="Filtros de dashboard">
          <label for="f-date">Rango</label><select id="f-date"><option>7 días</option></select>
          <label for="f-status">Estado</label><select id="f-status"><option>Activo</option></select>
          <label for="f-q">Buscar</label><input id="f-q" type="search" />
        </aside>
        <main>
          <h1>Dashboard Operativo</h1>
          <div class="kpi-grid">
            <div class="kpi-card">KPI 1</div><div class="kpi-card">KPI 2</div>
            <div class="kpi-card">KPI 3</div><div class="kpi-card">KPI 4</div>
            <div class="kpi-card">KPI 5</div><div class="kpi-card">KPI 6</div>
            <div class="kpi-card">KPI 7</div><div class="kpi-card">KPI 8</div>
          </div>
          <table aria-label="Envíos">
            <thead>
              <tr>
                <th scope="col">ID</th><th scope="col">Cliente</th><th scope="col">Fecha</th>
                <th scope="col">Origen</th><th scope="col">Destino</th><th scope="col">Estado</th>
                <th scope="col">Monto</th>
              </tr>
            </thead>
            <tbody>
              <tr><td>1</td><td>Acme</td><td>Hoy</td><td>SCL</td><td>VAL</td><td>OK</td><td>$100</td></tr>
            </tbody>
          </table>
        </main>
      </body>
      </html>`;

    const catalogHtml = `<!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <title>Catálogo Saturado</title>
        <style>
          body { margin: 0; font-family: sans-serif; }
          .top-filters { display: flex; flex-wrap: wrap; gap: 16px; padding: 20px; width: 1400px; }
          .top-filters select, .top-filters input { width: 280px; height: 42px; }
        </style>
      </head>
      <body>
        <main>
          <h1>Catálogo de Productos</h1>
          <div class="top-filters" aria-label="Filtros de catálogo">
            <select aria-label="F1"><option>1</option></select>
            <select aria-label="F2"><option>2</option></select>
            <select aria-label="F3"><option>3</option></select>
            <select aria-label="F4"><option>4</option></select>
            <select aria-label="F5"><option>5</option></select>
            <select aria-label="F6"><option>6</option></select>
            <select aria-label="F7"><option>7</option></select>
            <input type="search" aria-label="Buscar" />
          </div>
        </main>
      </body>
      </html>`;

    const tableroHtml = `<!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <title>Tablero de Soporte</title>
        <style>
          body { margin: 0; font-family: sans-serif; padding: 20px; }
          header { display: flex; justify-content: flex-end; gap: 12px; margin-bottom: 16px; }
          .btn-salir-rect { height: 36px; border-radius: 8px; border: 1px solid #ccc; background: #fff; padding: 0 14px; font-size: 14px; }
          .wide-select { width: 360px; height: 42px; font-size: 15px; padding: 0 12px; }
          .cramped-dd { display: inline-flex; align-items: center; justify-content: space-between; width: 200px; height: 40px; padding: 0 4px 0 16px; border: 1px solid #ccc; background: #fff; }
          .cramped-btn { display: inline-flex; align-items: center; gap: 2px; height: 36px; padding: 0 14px; border: 1px solid #ccc; background: #fff; border-radius: 8px; }
          .kpi-row { display: grid; grid-template-columns: repeat(5, 190px); gap: 12px; margin-top: 16px; }
          .kpi-card { border: 1px solid #ddd; border-radius: 10px; padding: 14px; }
          .kpi-val { font-size: 28px; font-weight: 700; line-height: 32px; }
        </style>
      </head>
      <body>
        <header>
          <button type="button" class="btn-salir-rect">Salir</button>
        </header>
        <main>
          <h1>Tablero de Soporte</h1>
          <label for="estado-dd">Estado</label>
          <select id="estado-dd" class="wide-select">
            <option>Todos</option>
            <option>Abierto</option>
          </select>
          <button type="button" class="cramped-dd" aria-haspopup="listbox" aria-expanded="false">
            <span>Todos</span>
            <svg width="14" height="14" viewBox="0 0 14 14"><path d="M2 5l5 5 5-5"/></svg>
          </button>
          <button type="button" class="cramped-btn">
            <svg width="14" height="14" viewBox="0 0 14 14"><circle cx="7" cy="7" r="5"/></svg>
            <span>Filtrar</span>
          </button>
          <div class="kpi-row">
            <div class="kpi-card"><div>Stock inicial</div><div class="kpi-val">124</div></div>
            <div class="kpi-card"><div>Ingresados</div><div class="kpi-val">787</div></div>
            <div class="kpi-card"><div>Resueltos</div><div class="kpi-val">780</div></div>
            <div class="kpi-card"><div>Stock final</div><div class="kpi-val">131</div></div>
            <div class="kpi-card"><div>Tiempo resolución</div><div class="kpi-val">4,8 días hábiles</div></div>
          </div>
        </main>
      </body>
      </html>`;

    const ticketsHtml = `<!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <title>Tickets de Soporte</title>
        <style>
          body { margin: 0; font-family: sans-serif; padding: 20px; }
          header { display: flex; justify-content: flex-end; gap: 12px; margin-bottom: 16px; }
          .btn-salir-pill { height: 50px; border-radius: 9999px; border: 1px solid #ccc; background: #fff; padding: 0 22px; font-size: 15px; }
          .filter-bar { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 16px; }
          .filter-pill { height: 32px; margin-top: 22px; border: 1px solid #ddd; border-radius: 999px; padding: 4px 12px; }
          .search-input { height: 42px; width: 280px; }
          .trunc-cell { max-width: 180px; width: 180px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block; }
        </style>
      </head>
      <body>
        <header>
          <button type="button" class="btn-salir-pill">Salir</button>
        </header>
        <main>
          <h1>Tickets de Soporte</h1>
          <div class="filter-bar">
            <div class="filter-pill">Periodo: Últimos 30 días</div>
            <input type="search" class="search-input" placeholder="Buscar por ID, asunto..." />
          </div>
          <table aria-label="Listado de tickets">
            <thead><tr><th scope="col">ID</th><th scope="col">Asunto</th></tr></thead>
            <tbody>
              <tr><td>48216</td><td><span class="trunc-cell">Ejecución script BD sincronización ambiente staging producción</span></td></tr>
              <tr><td>48215</td><td><span class="trunc-cell">Postulación Analista Sucursales - Zona Sur Austral Metropolitana</span></td></tr>
            </tbody>
          </table>
        </main>
      </body>
      </html>`;

    const tabbedSpaHtml = `<!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <title>Soporte SPA Tabs</title>
        <style>
          body { margin: 0; font-family: sans-serif; padding: 20px; }
          .btn-rounded { height: 36px; border-radius: 8px; border: 1px solid #cbd5e1; background: #fff; padding: 0 14px; font-size: 14px; }
          .btn-pill { height: 48px; border-radius: 9999px; border: 1px solid #cbd5e1; background: #f1f5f9; padding: 0 24px; font-size: 16px; }
          .hidden { display: none; }
        </style>
      </head>
      <body>
        <div role="tablist" aria-label="Vistas">
          <button type="button" role="tab" id="t-tablero" aria-selected="true" onclick="showTab('tablero')">Tablero</button>
          <button type="button" role="tab" id="t-tickets" aria-selected="false" onclick="showTab('tickets')">Tickets</button>
        </div>
        <main>
          <section id="panel-tablero">
            <h1>Tablero General</h1>
            <button type="button" class="btn-rounded">Guardar</button>
          </section>
          <section id="panel-tickets" class="hidden">
            <h1>Listado de Tickets</h1>
            <button type="button" class="btn-pill">Exportar</button>
          </section>
        </main>
        <script>
          function showTab(name) {
            document.getElementById('panel-tablero').classList.toggle('hidden', name !== 'tablero');
            document.getElementById('panel-tickets').classList.toggle('hidden', name !== 'tickets');
            document.getElementById('t-tablero').setAttribute('aria-selected', String(name === 'tablero'));
            document.getElementById('t-tickets').setAttribute('aria-selected', String(name === 'tickets'));
          }
        </script>
      </body>
      </html>`;

    server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      if (urlPath === '/catalog') {
        res.end(catalogHtml);
      } else if (urlPath === '/tablero') {
        res.end(tableroHtml);
      } else if (urlPath === '/tickets') {
        res.end(ticketsHtml);
      } else if (urlPath === '/app-tabs') {
        res.end(tabbedSpaHtml);
      } else {
        res.end(dashboardHtml);
      }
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

  it('evaluates wizard progress, progressive form splitting, modal-vs-drawer, and navigation layout deterministically', () => {
    // 1. Multi-step creation WITHOUT stepper or back button
    const wizardNoStepper = analyzeStaticFile({
      filePath: '/app/crear-orden.tsx',
      relativePath: 'src/pages/crear-orden.tsx',
      viewId: '/crear-orden',
      isView: true,
      fileType: 'tsx',
      content: `
        export function CrearOrden() {
          const [currentStep, setStep] = useState(1);
          return (
            <main>
              <h1>Crear Orden</h1>
              <form>
                <label htmlFor="cliente">Cliente</label><input id="cliente" />
                <button type="button" onClick={() => setStep(currentStep + 1)}>Siguiente</button>
              </form>
            </main>
          );
        }
      `,
    });

    // 2. Multi-step creation WITH proper stepper + back button
    const wizardWithStepper = analyzeStaticFile({
      filePath: '/app/onboarding.html',
      relativePath: 'onboarding.html',
      viewId: '/onboarding',
      isView: true,
      fileType: 'html',
      content: `<!DOCTYPE html><html lang="es"><body><main>
        <h1>Configuración</h1>
        <ol class="stepper" aria-label="Progreso">
          <li aria-current="step">Paso 1 de 2: Datos</li>
          <li>Paso 2 de 2: Revisión</li>
        </ol>
        <form>
          <label for="n">Nombre</label><input id="n" />
          <button type="button">Anterior</button>
          <button type="button">Siguiente</button>
        </form>
      </main></body></html>`,
    });

    // 3. Extremely long form (15 fields) + overloaded modal (7 fields) + saturated top nav (9 links)
    const manyFields = Array.from(
      { length: 15 },
      (_, i) => `<label for="f${i}">Campo ${i}</label><input id="f${i}" type="text" />`
    ).join('\n');
    const modalFields = Array.from(
      { length: 7 },
      (_, i) => `<label for="m${i}">M${i}</label><input id="m${i}" type="text" />`
    ).join('\n');
    const topNavLinks = Array.from(
      { length: 9 },
      (_, i) => `<a href="/sec-${i}">Sección ${i}</a>`
    ).join('');

    const longFormView = analyzeStaticFile({
      filePath: '/app/registro-empresa.html',
      relativePath: 'registro-empresa.html',
      viewId: '/registro-empresa',
      isView: true,
      fileType: 'html',
      content: `<!DOCTYPE html><html lang="es"><body>
        <header><nav aria-label="Principal">${topNavLinks}</nav></header>
        <main>
          <h1>Registro de Empresa</h1>
          <form class="grid-cols-3">${manyFields}</form>
          <div role="dialog" aria-modal="true" aria-label="Crear contacto">${modalFields}</div>
        </main>
      </body></html>`,
    });

    const evalRes = evaluateDesignDecisions({
      staticFiles: [wizardNoStepper, wizardWithStepper, longFormView],
      liveCaptures: [],
    });

    const findingIds = evalRes.findings.map((f) => f.id);
    const verdictIds = evalRes.verdicts.map((v) => v.id);

    // Wizard without stepper triggers high finding & verdict
    expect(verdictIds.some((id) => id.startsWith('DECISION-WIZARD-NO-STEPPER-crear_orden'))).toBe(true);
    expect(findingIds.some((id) => id.startsWith('DECISION-WIZARD-NO-BACK-crear_orden'))).toBe(true);
    // Wizard WITH stepper does NOT trigger NO-STEPPER
    expect(verdictIds.some((id) => id.startsWith('DECISION-WIZARD-NO-STEPPER-onboarding'))).toBe(false);

    // Long form triggers progressive split + multi-column + modal overloaded + top nav to sidebar
    expect(verdictIds.some((id) => id.startsWith('DECISION-FORM-SPLIT-registro_empresa'))).toBe(true);
    expect(findingIds.some((id) => id.startsWith('DECISION-FORM-MULTICOLUMN-registro_empresa'))).toBe(true);
    expect(verdictIds.some((id) => id.startsWith('DECISION-MODAL-CONTAINER-registro_empresa'))).toBe(true);
    expect(verdictIds.some((id) => id.startsWith('DECISION-NAV-LAYOUT-registro_empresa'))).toBe(true);

    // Verify Markdown places Design Judgment observations right at the top (Section 1, before score table)
    const mockReport = {
      metadata: {
        generatedAt: '2026-12-04T00:00:00.000Z',
        toolVersion: '2.3.0',
        aiEnabled: false,
        filesScanned: 3,
        liveViewsScanned: 0,
        activeSkills: [],
        defaultDepth: 'deep',
      },
      executiveSummary: 'Resumen de prueba.',
      scores: { scale: 10, overall: 6.5, band: 'aprobado', selectedTopics: [], topicScores: [] },
      jtbd: [],
      heuristicChecklist: [],
      componentAudit: [],
      designDecisions: evalRes.verdicts,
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
      liveCaptures: [],
      quickWins: [],
      structuralImprovements: [],
    } as UxAuditReport;

    const md = renderMarkdownReport(mockReport, tmpOut);
    const obsIndex = md.indexOf('### Observaciones de Juicio de Diseño (Layout y Flujo)');
    const scoreTableIndex = md.indexOf('| Tema Evaluado |');
    expect(obsIndex).toBeGreaterThan(0);
    expect(obsIndex).toBeLessThan(scoreTableIndex);
  });

  it('measures real Playwright layout geometry for filter placement (left->top vs overloaded top->left/drawer) and double-sidebar/KPI overload', async () => {
    const liveRes = await inspectLiveSite(`${baseUrl}/dashboard`, tmpOut, 2, ['/catalog'], {
      headed: false,
      exploreFlows: false,
    });

    const evalRes = evaluateDesignDecisions({
      staticFiles: [],
      liveCaptures: liveRes.captures,
    });

    const verdictIds = evalRes.verdicts.map((v) => v.id);
    // Dashboard with 3 left filters + nav sidebar + 7-col table + 8 KPIs -> recommend Top Bar + fix double sidebar + KPI overload
    expect(verdictIds.some((id) => id.startsWith('DECISION-FILTER-PLACEMENT-TOP-dashboard'))).toBe(true);
    expect(verdictIds.some((id) => id.startsWith('DECISION-DOUBLE-SIDEBAR-dashboard'))).toBe(true);
    expect(verdictIds.some((id) => id.startsWith('DECISION-KPI-OVERLOAD-dashboard'))).toBe(true);

    // Catalog with 8 wrapped top filters -> recommend Left Faceted Sidebar
    expect(verdictIds.some((id) => id.startsWith('DECISION-FILTER-WRAP-catalog'))).toBe(true);
  }, 35000);

  it('detects over-stretched dropdowns, KPI/toolbar misalignment, table text truncation, and cross-view button shape/height drift', async () => {
    const liveRes = await inspectLiveSite(`${baseUrl}/tablero`, tmpOut, 2, ['/tickets'], {
      headed: false,
      exploreFlows: false,
    });

    const evalRes = evaluateDesignDecisions({
      staticFiles: [],
      liveCaptures: liveRes.captures,
    });

    const verdictIds = evalRes.verdicts.map((v) => v.id);

    // 1. Over-stretched "Todos" dropdown (360px wide) + chevron cramped 4px from right edge + cramped label+icon gap
    expect(verdictIds.some((id) => id.startsWith('DECISION-CONTROL-PROPORTION-tablero'))).toBe(true);
    expect(verdictIds.some((id) => id.startsWith('DECISION-CONTROL-SPACING-tablero'))).toBe(true);
    const tableroTel = liveRes.captures.find((c) => c.routePath === '/tablero')?.designTelemetry;
    expect(
      tableroTel?.visualCraft?.crampedControlSpacing?.some((c) => c.issueType === 'icon-edge-cramped')
    ).toBe(true);
    expect(
      tableroTel?.visualCraft?.crampedControlSpacing?.some((c) => c.issueType === 'icon-label-cramped')
    ).toBe(true);
    // 2. KPI row with 1 card wrapping "4,8 días hábiles" onto 2 lines + misaligned toolbar on /tickets
    expect(verdictIds.some((id) => id.startsWith('DECISION-PEER-ALIGNMENT-tablero'))).toBe(true);
    expect(verdictIds.some((id) => id.startsWith('DECISION-PEER-ALIGNMENT-tickets'))).toBe(true);
    // 3. Truncated table cells in ASUNTO column without tooltip
    expect(verdictIds.some((id) => id.startsWith('DECISION-TRUNCATION-GUARD-tickets'))).toBe(true);
    // 4. Cross-view "Salir" button changing from rounded rect (36px, 8px radius) to pill (50px, 9999px radius)
    expect(verdictIds.includes('DECISION-VARIANT-CONSISTENCY-CROSS-VIEW')).toBe(true);
  }, 35000);

  it('captures client-side tab views on the same URL, checks cross-tab component family coherence, and verifies bidirectional inter-view connectivity', async () => {
    // 1. Live client-side tab switching on /app-tabs (Tablero <-> Tickets on same URL)
    const liveTabs = await inspectLiveSite(`${baseUrl}/app-tabs`, tmpOut, 5, [], {
      headed: false,
      exploreFlows: false,
    });
    expect(liveTabs.captures.some((c) => c.routePath === '/app-tabs')).toBe(true);
    expect(liveTabs.captures.some((c) => c.routePath === '/app-tabs#tab:tickets')).toBe(true);

    const tabsEval = evaluateDesignDecisions({
      staticFiles: [],
      liveCaptures: liveTabs.captures,
    });
    // Button family drift between Tablero ("Guardar" rounded 36px) and Tickets ("Exportar" pill 48px)
    expect(tabsEval.verdicts.some((v) => v.id === 'DECISION-VARIANT-CONSISTENCY-CROSS-VIEW')).toBe(true);

    // 2. Bidirectional connectivity check: one-way trap (/ -> /a <-> /b with no return to /) + orphan (/reportes)
    const home = analyzeStaticFile({
      filePath: '/proj/index.html',
      relativePath: 'index.html',
      viewId: '/',
      isView: true,
      fileType: 'html',
      content: '<html><body><nav><a href="/paso-a">Ir a A</a></nav><main><h1>Inicio</h1></main></body></html>',
    });
    const pasoA = analyzeStaticFile({
      filePath: '/proj/paso-a.html',
      relativePath: 'paso-a.html',
      viewId: '/paso-a',
      isView: true,
      fileType: 'html',
      content: '<html><body><main><h1>Paso A</h1><a href="/paso-b">Ir a B</a></main></body></html>',
    });
    const pasoB = analyzeStaticFile({
      filePath: '/proj/paso-b.html',
      relativePath: 'paso-b.html',
      viewId: '/paso-b',
      isView: true,
      fileType: 'html',
      content: '<html><body><main><h1>Paso B</h1><a href="/paso-a">Volver a A</a></main></body></html>',
    });
    const reportes = analyzeStaticFile({
      filePath: '/proj/reportes.html',
      relativePath: 'reportes.html',
      viewId: '/reportes',
      isView: true,
      fileType: 'html',
      content: '<html><body><main><h1>Reportes Aislados</h1></main></body></html>',
    });

    const { navigation, findings: navFindings } = buildNavigationAnalysis(
      [home, pasoA, pasoB, reportes],
      []
    );
    expect(navigation.isFullyConnected).toBe(false);
    expect(navigation.orphanPages).toContain('/reportes');
    expect(navigation.cannotReturnToEntry).toContain('/paso-a');
    expect(navigation.cannotReturnToEntry).toContain('/paso-b');
    expect(navFindings.some((f) => f.id === 'NAV-ONE-WAY-TRAPS')).toBe(true);

    const connEval = evaluateDesignDecisions({
      staticFiles: [home, pasoA, pasoB, reportes],
      liveCaptures: [],
      navigation,
    });
    expect(connEval.verdicts.some((v) => v.id === 'DECISION-VIEW-CONNECTIVITY')).toBe(true);
  }, 35000);
});
