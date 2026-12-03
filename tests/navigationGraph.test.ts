import { describe, expect, it } from 'vitest';
import type { ScannedFile } from '../src/analyzers/static/fileScanner.js';
import { analyzeStaticFile } from '../src/analyzers/static/htmlAnalyzer.js';
import { buildNavigationAnalysis } from '../src/ia/navigationGraph.js';

describe('Navigation Graph & IA Metrics', () => {
  it('detects orphan pages, dead ends, Hick overload, and builds Mermaid graph', () => {
    const files: ScannedFile[] = [
      {
        filePath: '/app/index.html',
        relativePath: 'index.html',
        viewId: '/',
        fileType: 'html',
        content: `
          <html><body>
            <nav>
              <a href="./productos.html">Productos</a>
              <a href="./a.html">A</a>
              <a href="./b.html">B</a>
              <a href="./c.html">C</a>
              <a href="./d.html">D</a>
              <a href="./e.html">E</a>
              <a href="./f.html">F</a>
              <a href="./g.html">G</a>
            </nav>
            <main><h1>Inicio</h1></main>
          </body></html>
        `,
      },
      {
        filePath: '/app/productos.html',
        relativePath: 'productos.html',
        viewId: '/productos',
        fileType: 'html',
        content: `
          <html><body>
            <main><h1>Productos</h1><a href="./detalle.html">Detalle</a></main>
          </body></html>
        `,
      },
      {
        filePath: '/app/detalle.html',
        relativePath: 'detalle.html',
        viewId: '/detalle',
        fileType: 'html',
        content: `
          <html><body>
            <main><h1>Detalle</h1></main>
          </body></html>
        `,
      },
      {
        filePath: '/app/huerfana.html',
        relativePath: 'huerfana.html',
        viewId: '/huerfana',
        fileType: 'html',
        content: `
          <html><body>
            <main><h1>Huérfana</h1></main>
          </body></html>
        `,
      },
    ];

    const analyzed = files.map((f) => analyzeStaticFile(f));
    const { navigation, findings } = buildNavigationAnalysis(analyzed, []);

    expect(navigation.entryNode).toBe('/');
    expect(navigation.maxDepth).toBe(2);
    expect(navigation.orphanPages).toContain('/huerfana');
    expect(navigation.deadEndPages).toContain('/detalle');
    expect(navigation.overloadedMenus.length).toBe(1);
    expect(navigation.currentMermaid).toContain('flowchart TD');
    expect(findings.some((f) => f.id === 'NAV-ORPHAN-PAGES')).toBe(true);
    expect(findings.some((f) => f.id === 'NAV-DEAD-ENDS')).toBe(true);
    expect(findings.some((f) => f.id === 'NAV-HICKS-OVERLOAD')).toBe(true);
  });
});
