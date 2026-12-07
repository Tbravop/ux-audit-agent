import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  buildComponentAuditSummary,
  formatComponentContractsForPrompt,
  loadProjectComponentOverrides,
  parseComponentFilterInput,
} from '../src/analyzers/components/componentContracts.js';
import { analyzeProjectDesignSystem } from '../src/analyzers/components/projectDesignSystemAnalyzer.js';
import { inspectLiveSite } from '../src/analyzers/live/browserInspector.js';
import type { ScannedFile } from '../src/analyzers/static/fileScanner.js';
import { analyzeStaticFile } from '../src/analyzers/static/htmlAnalyzer.js';
import { renderComponentInventoryReport } from '../src/reporters/componentInventoryReporter.js';
import type { UxAuditReport } from '../src/types/audit.js';

describe('Component Best Practices Engine (Static + Live APG)', () => {
  let server: http.Server;
  let baseUrl = '';
  let tmpOut = '';

  beforeAll(async () => {
    tmpOut = await fs.mkdtemp(path.join(os.tmpdir(), 'ux-audit-comp-test-'));

    const html = `<!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <title>Component Contracts Test</title>
        <style>
          .btn-primary { background: rgb(37, 99, 235); color: #ffffff; padding: 10px 16px; border: none; min-width: 110px; }
          .table-wrap { width: 220px; }
          .wide-table { width: 700px; }
          #bad-modal { display: none; position: fixed; inset: 20%; background: #fff; border: 1px solid #111; padding: 16px; }
          #bad-modal.open { display: block; }
        </style>
      </head>
      <body>
        <main>
          <h1>Pruebas de Componentes</h1>

          <div class="cta-bar">
            <button type="button" class="btn-primary">Guardar cambios</button>
            <button type="button" class="btn-primary">Publicar ahora</button>
          </div>

          <div role="tablist" aria-label="Secciones">
            <button type="button" role="tab" aria-selected="true">Resumen</button>
            <button type="button" role="tab" aria-selected="false">Actividad</button>
          </div>

          <button type="button" id="bad-dropdown" aria-haspopup="listbox" aria-expanded="false">Elegir cliente</button>

          <button type="button" id="open-modal" aria-haspopup="dialog" onclick="document.getElementById('bad-modal').classList.add('open')">Abrir confirmación</button>
          <div id="bad-modal" role="dialog" aria-modal="true" aria-label="Confirmación">
            <button type="button">Dentro del modal</button>
          </div>

          <div class="table-wrap">
            <table class="wide-table" aria-label="Métricas">
              <thead><tr><th scope="col">Col 1</th><th scope="col">Col 2</th><th scope="col">Col 3</th></tr></thead>
              <tbody><tr><td>A</td><td>B</td><td>C</td></tr></tbody>
            </table>
          </div>
        </main>
      </body>
      </html>`;

    server = http.createServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}/`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(tmpOut, { recursive: true, force: true }).catch(() => {});
  });

  it('audits static best-practice contracts across selects, tabs, tables, modals, accordions, tooltips, and alerts', async () => {
    const manyOptions = Array.from({ length: 18 }, (_, i) => `<option value="o${i}">Opción ${i}</option>`).join('');
    const manyTabs = Array.from({ length: 8 }, (_, i) => `<button role="tab">Tab ${i}</button>`).join('');

    const file: ScannedFile = {
      filePath: '/app/components.html',
      relativePath: 'components.html',
      viewId: '/components',
      fileType: 'html',
      content: `
        <!DOCTYPE html>
        <html lang="es">
          <body>
            <main>
              <h1>Catálogo</h1>
              <label for="bin">Activo</label>
              <select id="bin"><option value="si">Sí</option><option value="no">No</option></select>

              <label for="many">País</label>
              <select id="many">${manyOptions}</select>

              <button aria-haspopup="listbox">Filtro custom</button>

              <div role="tablist">
                ${manyTabs}
                <div role="tablist"><button role="tab">Subtab</button></div>
              </div>

              <table><tr><td>Sin th</td></tr></table>

              <div role="dialog">
                <p>¿Seguro que deseas cancelar tu pedido?</p>
                <button>Cancelar</button>
                <button>Aceptar</button>
              </div>

              <div class="accordion">
                <h3 onclick="toggle()">Pregunta frecuente</h3>
              </div>

              <div role="tooltip">Ayuda <a href="/docs">Ver más</a></div>
              <div class="toast">Cambios guardados</div>
            </main>
          </body>
        </html>
      `,
    };

    const res = analyzeStaticFile(file);
    const ids = res.findings.map((f) => f.id);

    expect(ids.some((id) => id.startsWith('COMP-SELECT-BINARY'))).toBe(true);
    expect(ids.some((id) => id.startsWith('COMP-SELECT-OVERFLOW'))).toBe(true);
    expect(ids.some((id) => id.startsWith('COMP-DROPDOWN-ARIA'))).toBe(true);
    expect(ids.some((id) => id.startsWith('COMP-TABS-OVERLOAD'))).toBe(true);
    expect(ids.some((id) => id.startsWith('COMP-TABS-NESTED'))).toBe(true);
    expect(ids.some((id) => id.startsWith('COMP-TABS-ARIA'))).toBe(true);
    expect(ids.some((id) => id.startsWith('COMP-TABLE-SEMANTICS'))).toBe(true);
    expect(ids.some((id) => id.startsWith('COMP-MODAL-ARIA'))).toBe(true);
    expect(ids.some((id) => id.startsWith('COMP-MODAL-AMBIGUOUS-CTA'))).toBe(true);
    expect(ids.some((id) => id.startsWith('COMP-ACCORDION-SEMANTICS'))).toBe(true);
    expect(ids.some((id) => id.startsWith('COMP-TOOLTIP-INTERACTIVE'))).toBe(true);
    expect(ids.some((id) => id.startsWith('COMP-ALERT-NO-LIVE-REGION'))).toBe(true);

    const summary = buildComponentAuditSummary({
      staticFiles: [res],
      liveCaptures: [],
      findings: res.findings,
    });
    expect(summary.find((s) => s.componentType === 'dropdown-select')?.status).toBe('fail');
    expect(summary.find((s) => s.componentType === 'modal-dialog')?.status).toBe('fail');
    expect(summary.find((s) => s.componentType === 'accordion')?.status).toBe('fail');

    const promptCtx = formatComponentContractsForPrompt(summary);
    expect(promptCtx).toContain('WAI-ARIA APG: Combobox & Listbox');
    expect(promptCtx).toContain('WAI-ARIA APG: Dialog (Modal)');

    expect(parseComponentFilterInput('button,dropdown,modal')).toEqual([
      'button',
      'dropdown-select',
      'modal-dialog',
    ]);

    // Test optional project override file loading
    const overrideDir = path.join(tmpOut, 'custom-proj');
    await fs.mkdir(path.join(overrideDir, '.ux-audit'), { recursive: true });
    await fs.writeFile(
      path.join(overrideDir, '.ux-audit', 'components.json'),
      JSON.stringify({ maxSelectOptionsBeforeSearch: 10, customNotes: { button: 'Usar DS Button' } }),
      'utf-8'
    );
    const loadedOverrides = await loadProjectComponentOverrides(overrideDir);
    expect(loadedOverrides.maxSelectOptionsBeforeSearch).toBe(10);
    expect(loadedOverrides.customNotes?.button).toBe('Usar DS Button');
  });

  it('validates live Playwright WAI-ARIA APG contracts (multi-primary buttons, tabs ArrowRight, dropdown Escape, modal focus trap, table overflow)', async () => {
    const liveRes = await inspectLiveSite(baseUrl, tmpOut, 1, [], {
      headed: false,
      exploreFlows: true,
    });

    const ids = liveRes.findings.map((f) => f.id);
    expect(ids.some((id) => id.startsWith('COMP-BTN-MULTI-PRIMARY'))).toBe(true);
    expect(ids.some((id) => id.startsWith('COMP-TABS-KEYBOARD'))).toBe(true);
    expect(ids.some((id) => id.startsWith('COMP-DROPDOWN-KEYBOARD'))).toBe(true);
    expect(ids.some((id) => id.startsWith('COMP-MODAL-FOCUS-TRAP'))).toBe(true);
    expect(ids.some((id) => id.startsWith('COMP-TABLE-OVERFLOW'))).toBe(true);

    expect(liveRes.captures[0].componentCounts?.button).toBeGreaterThanOrEqual(4);
    expect(liveRes.captures[0].componentCounts?.tabs).toBe(1);
    expect(liveRes.captures[0].componentCounts?.['data-table']).toBe(1);
  }, 30000);

  it('detects absence of reusable components and renders a standalone list-based component-inventory-report.md explaining state consistency risks', async () => {
    const plainDir = path.join(tmpOut, 'no-components-proj');
    await fs.mkdir(plainDir, { recursive: true });

    const viewA = analyzeStaticFile({
      filePath: path.join(plainDir, 'index.html'),
      relativePath: 'index.html',
      viewId: '/',
      isView: true,
      fileType: 'html',
      content: `<!DOCTYPE html><html lang="es"><body><nav><a href="/">Inicio</a></nav><main><h1>Inicio</h1><button>Guardar</button><form><label for="a">Nombre</label><input id="a" /></form></main></body></html>`,
    });
    const viewB = analyzeStaticFile({
      filePath: path.join(plainDir, 'pedidos.html'),
      relativePath: 'pedidos.html',
      viewId: '/pedidos',
      isView: true,
      fileType: 'html',
      content: `<!DOCTYPE html><html lang="es"><body><nav><a href="/">Inicio</a></nav><main><h1>Pedidos</h1><button>Exportar</button><table><thead><tr><th>ID</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table></main></body></html>`,
    });

    const ds = await analyzeProjectDesignSystem({
      sourceDir: plainDir,
      staticFiles: [viewA, viewB],
      liveCaptures: [],
    });

    expect(ds.componentizationStatus).toBe('none');
    expect(ds.reusableComponentsFound).toHaveLength(0);
    expect(ds.nonComponentizedPatterns.length).toBeGreaterThanOrEqual(3);
    expect(ds.nonComponentizedPatterns.some((p) => p.componentType === 'button')).toBe(true);
    expect(ds.nonComponentizedPatterns.some((p) => p.componentType === 'data-table')).toBe(true);
    expect(ds.consistencyObservation.toLowerCase()).toContain('consistencia');
    expect(ds.consistencyObservation.toLowerCase()).toContain('estados');

    const mockReport = {
      metadata: {
        generatedAt: '2026-12-04T00:00:00.000Z',
        toolVersion: '2.2.0',
        sourceDir: plainDir,
        aiEnabled: false,
        filesScanned: 2,
        liveViewsScanned: 0,
        activeSkills: [],
        defaultDepth: 'deep',
      },
      executiveSummary: 'Test',
      scores: { scale: 10, overall: 7, band: 'aprobado', selectedTopics: [], topicScores: [] },
      jtbd: [],
      heuristicChecklist: [],
      componentAudit: [],
      projectDesignSystem: ds,
      findings: [],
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

    const md = renderComponentInventoryReport(mockReport);
    expect(md).toContain('# Inventario de Componentes y Observación de Consistencia');
    expect(md).toContain('Patrones que Existen en las Vistas pero NO son Componentes Reutilizables');
    expect(md).toContain('Consistencia entre vistas');
    expect(md).toContain('Consistencia entre instancias de un mismo componente');
    expect(md).toContain('Consistencia en todos sus estados');
    expect(md).toContain('`index.html`');
    expect(md).toContain('`pedidos.html`');
    // Should be formatted as readable lists, not a Markdown table
    expect(md).not.toContain('| :--- |');
  });

  it('auto-reads DESIGN.md, COMPONENTS.md, .ux-audit/components.json, UI libraries, and reusable components', async () => {
    const dsDir = path.join(tmpOut, 'design-system-proj');
    await fs.mkdir(path.join(dsDir, '.ux-audit'), { recursive: true });
    await fs.mkdir(path.join(dsDir, 'src', 'components'), { recursive: true });
    await fs.writeFile(path.join(dsDir, 'DESIGN.md'), '# Design System\nColor primario: #2563EB\n', 'utf-8');
    await fs.writeFile(path.join(dsDir, 'COMPONENTS.md'), '# Componentes\nUsar AppButton para CTAs.\n', 'utf-8');
    await fs.writeFile(
      path.join(dsDir, '.ux-audit', 'components.json'),
      JSON.stringify({ maxPrimaryButtonsPerView: 1 }),
      'utf-8'
    );
    await fs.writeFile(
      path.join(dsDir, 'package.json'),
      JSON.stringify({ dependencies: { react: '^19.0.0', '@radix-ui/react-dialog': '^1.0.0' } }),
      'utf-8'
    );

    const buttonComp = analyzeStaticFile({
      filePath: path.join(dsDir, 'src', 'components', 'Button.tsx'),
      relativePath: 'src/components/Button.tsx',
      viewId: '/components/button',
      isView: false,
      fileType: 'tsx',
      content: 'export function Button({ children }: any) { return <button type="button">{children}</button>; }',
    });
    const pageView = analyzeStaticFile({
      filePath: path.join(dsDir, 'src', 'pages', 'Home.tsx'),
      relativePath: 'src/pages/Home.tsx',
      viewId: '/',
      isView: true,
      fileType: 'tsx',
      content: 'export function Home() { return <main><h1>Home</h1><button type="button">Crear</button></main>; }',
    });

    const ds = await analyzeProjectDesignSystem({
      sourceDir: dsDir,
      staticFiles: [buttonComp, pageView],
      liveCaptures: [],
    });

    expect(ds.hasDesignMd).toBe(true);
    expect(ds.hasComponentsMd).toBe(true);
    expect(ds.hasCustomOverridesFile).toBe(true);
    expect(ds.uiLibrariesDetected).toContain('Radix UI');
    expect(ds.reusableComponentsFound.some((c) => c.name === 'Button')).toBe(true);
    expect(ds.designDocsExcerpt).toContain('Color primario: #2563EB');
    expect(ds.designDocsExcerpt).toContain('Usar AppButton para CTAs.');
    expect(ds.componentizationStatus).toBe('mature');
  });
});
