import { describe, expect, it } from 'vitest';
import { buildHeuristicChecklist } from '../src/agent/uxReasoningAgent.js';
import type { ScannedFile } from '../src/analyzers/static/fileScanner.js';
import { analyzeStaticFile } from '../src/analyzers/static/htmlAnalyzer.js';
import { buildNavigationAnalysis } from '../src/ia/navigationGraph.js';
import { analyzeTaxonomyAndCardSorting } from '../src/ia/taxonomyExtractor.js';

describe('Static UX & State Analyzers', () => {
  it('detects missing loading, error, and empty states in async data view', () => {
    const file: ScannedFile = {
      filePath: '/app/productos.html',
      relativePath: 'productos.html',
      viewId: '/productos',
      fileType: 'html',
      content: `
        <!DOCTYPE html>
        <html>
          <body>
            <main>
              <h1>Productos</h1>
              <ul id="product-list"></ul>
              <button>Eliminar todo</button>
            </main>
            <script>
              async function loadProducts() {
                const res = await fetch('/api/products');
                const data = await res.json();
                document.getElementById('product-list').innerHTML = data.map(x => x.name).join('');
              }
            </script>
          </body>
        </html>
      `,
    };

    const result = analyzeStaticFile(file);

    expect(result.stateCoverage.loadingState).toBe('missing');
    expect(result.stateCoverage.errorState).toBe('missing');
    expect(result.stateCoverage.emptyState).toBe('missing');
    expect(result.findings.some((f) => f.category === 'loading_state')).toBe(true);
    expect(result.findings.some((f) => f.category === 'error_state')).toBe(true);
    expect(result.findings.some((f) => f.category === 'empty_state')).toBe(true);
    expect(result.findings.some((f) => f.id.startsWith('UX-DESTRUCTIVE'))).toBe(true);
  });

  it('recognizes properly implemented loading, error, and empty states', () => {
    const file: ScannedFile = {
      filePath: '/app/dashboard.html',
      relativePath: 'dashboard.html',
      viewId: '/dashboard',
      fileType: 'html',
      content: `
        <!DOCTYPE html>
        <html>
          <body>
            <main>
              <h1>Dashboard</h1>
              <div role="status" aria-busy="true" class="skeleton">Cargando...</div>
              <div role="alert" class="error-state"><button>Reintentar</button></div>
              <div class="empty-state">Sin resultados</div>
              <ul id="list"></ul>
            </main>
            <script>
              async function loadData() {
                try {
                  const res = await fetch('/api/items');
                  if (!res.ok) throw new Error('err');
                  const items = await res.json();
                  if (items.length === 0) return;
                  document.getElementById('list').innerHTML = items.map(i => i).join('');
                } catch (e) { console.error(e); }
              }
            </script>
          </body>
        </html>
      `,
    };

    const result = analyzeStaticFile(file);

    expect(result.stateCoverage.loadingState).toBe('present');
    expect(result.stateCoverage.errorState).toBe('present');
    expect(result.stateCoverage.emptyState).toBe('present');
  });

  it('detects ambiguous taxonomy labels, technical jargon, and synonym inconsistency', () => {
    const { taxonomy, cardSorting, findings } = analyzeTaxonomyAndCardSorting(
      [
        { label: 'Varios', context: 'nav', viewId: '/', issues: [] },
        { label: 'Click aquí', context: 'body', viewId: '/', issues: [] },
        { label: 'admin_panel', context: 'nav', viewId: '/', issues: [] },
        { label: 'Ajustes', context: 'nav', viewId: '/', issues: [] },
        { label: 'Configuración', context: 'footer', viewId: '/perfil', issues: [] },
      ],
      [
        {
          cardId: 'c1',
          label: 'Productos',
          currentCategory: 'Navegación Principal',
          sourceView: '/',
          description: 'Catálogo',
        },
        {
          cardId: 'c2',
          label: 'Carrito',
          currentCategory: 'Navegación Principal',
          sourceView: '/',
          description: 'Checkout y compra',
        },
      ]
    );

    expect(taxonomy.ambiguousLabels.length).toBe(2);
    expect(taxonomy.technicalJargon.length).toBe(1);
    expect(taxonomy.inconsistentGroups.length).toBe(1);
    expect(cardSorting.proposedCategories.length).toBeGreaterThanOrEqual(2);
    expect(findings.some((f) => f.id === 'TAX-AMBIGUOUS-LABELS')).toBe(true);
    expect(findings.some((f) => f.id === 'TAX-TECH-JARGON')).toBe(true);
  });

  it('detects antislop a11y, premature empty state, cognitive load, wayfinding, and copy slop', () => {
    const jsxFile: ScannedFile = {
      filePath: '/app/orders.tsx',
      relativePath: 'src/pages/orders.tsx',
      viewId: '/orders',
      fileType: 'tsx',
      content: `
        export function OrdersPage() {
          async function load() { await fetch('/api/orders'); }
          return (
            <main>
              <h1>Órdenes</h1>
              <div onClick={() => load()}>Recargar</div>
              <a href="#">Acción muerta</a>
              {items.length === 0 ? <div className="empty-state">No data</div> : <ul>{items.map(i => <li>{i}</li>)}</ul>}
              <form>
                <input type="text" name="email" placeholder="Correo" />
                <input type="text" name="f2" /><input type="text" name="f3" /><input type="text" name="f4" />
                <input type="text" name="f5" /><input type="text" name="f6" /><input type="text" name="f7" />
                <input type="text" name="f8" />
              </form>
            </main>
          );
        }
      `,
    };

    const cssFile: ScannedFile = {
      filePath: '/app/app.css',
      relativePath: 'src/app.css',
      viewId: '/app.css',
      fileType: 'css',
      content: `
        button:focus { outline: none; }
        @keyframes pulseGlow { from { opacity: 0.5; } to { opacity: 1; } }
      `,
    };

    const htmlFile: ScannedFile = {
      filePath: '/app/landing.html',
      relativePath: 'landing.html',
      viewId: '/landing',
      fileType: 'html',
      content: `
        <html>
          <head><meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no"></head>
          <body>
            <nav><a href="/a">A</a><a href="/b">B</a><a href="/c">C</a></nav>
            <main><h1>AI-Powered Seamless Platform</h1><button>Get Started</button></main>
          </body>
        </html>
      `,
    };

    const jsxRes = analyzeStaticFile(jsxFile);
    const cssRes = analyzeStaticFile(cssFile);
    const htmlRes = analyzeStaticFile(htmlFile);

    expect(jsxRes.findings.some((f) => f.id.startsWith('A11Y-NON-SEMANTIC-CLICK'))).toBe(true);
    expect(jsxRes.findings.some((f) => f.id.startsWith('NAV-DEAD-HASH-LINK'))).toBe(true);
    expect(jsxRes.findings.some((f) => f.id.startsWith('STATE-EMPTY-PREMATURE'))).toBe(true);
    expect(jsxRes.findings.some((f) => f.id.startsWith('STATE-EMPTY-MUTE'))).toBe(true);
    expect(jsxRes.findings.some((f) => f.id.startsWith('FORM-COG-LOAD'))).toBe(true);
    expect(jsxRes.findings.some((f) => f.id.startsWith('FORM-INPUT-TYPE'))).toBe(true);

    expect(cssRes.findings.some((f) => f.id.startsWith('A11Y-OUTLINE-NONE'))).toBe(true);
    expect(cssRes.findings.some((f) => f.id.startsWith('A11Y-REDUCED-MOTION'))).toBe(true);

    expect(htmlRes.findings.some((f) => f.id.startsWith('A11Y-HTML-LANG'))).toBe(true);
    expect(htmlRes.findings.some((f) => f.id.startsWith('A11Y-ZOOM-LOCK'))).toBe(true);
    expect(htmlRes.findings.some((f) => f.id.startsWith('NAV-NO-CURRENT'))).toBe(true);

    const { taxonomy, findings: taxFindings } = analyzeTaxonomyAndCardSorting(
      [...htmlRes.labels, ...jsxRes.labels],
      [...htmlRes.cards, ...jsxRes.cards]
    );
    expect(taxFindings.some((f) => f.id === 'TAX-COPY-SLOP')).toBe(true);
    expect(taxonomy.ambiguousLabels.some((l) => l.label.toLowerCase() === 'get started')).toBe(true);

    const { navigation, findings: navFindings } = buildNavigationAnalysis([jsxRes, htmlRes], []);
    const checklist = buildHeuristicChecklist({
      findings: [...jsxRes.findings, ...cssRes.findings, ...htmlRes.findings, ...taxFindings, ...navFindings],
      stateCoverage: [jsxRes.stateCoverage, htmlRes.stateCoverage],
      navigation,
      taxonomy,
      liveCaptures: [],
    });

    expect(checklist.length).toBeGreaterThanOrEqual(4);
    expect(checklist.some((sec) => sec.checks.some((c) => c.status === 'fail'))).toBe(true);
  });

  it('detects new ux-knowledge antipatterns (reset button, sensitive input, ARIA first rule, dynamic state, alt quality, new tab, table semantics, cryptic error, 404 exit, modal confirm, hover-only CSS, charts)', () => {
    const htmlFile: ScannedFile = {
      filePath: '/app/404-checkout.html',
      relativePath: '404-checkout.html',
      viewId: '/404-checkout',
      fileType: 'html',
      content: `
        <!DOCTYPE html>
        <html lang="es">
          <head><title>404 Página no encontrada</title></head>
          <body>
            <main>
              <h1>Error Inc 3471 (F063)</h1>
              <img src="banner.png" alt="Imagen de oferta especial en el checkout" />
              <a href="https://externo.test" target="_blank">Ver políticas</a>
              <div role="button">Abrir detalle</div>
              <button class="dropdown-toggle" aria-controls="menu1">Opciones</button>
              <table><tr><td>Producto A</td><td>$100</td></tr></table>
              <canvas id="sales-chart"></canvas>
              <div role="dialog" class="modal">
                <p>¿Deseas cancelar tu pedido?</p>
                <button>Cancelar</button>
                <button>OK</button>
              </div>
              <form>
                <label for="rut">RUT</label>
                <input id="rut" name="rut" type="text" />
                <button type="reset">Limpiar</button>
                <button type="submit">Confirmar pedido</button>
              </form>
              <script>
                function onBadSubmit() { alert('Error en formulario'); }
              </script>
            </main>
          </body>
        </html>
      `,
    };

    const hoverCss: ScannedFile = {
      filePath: '/app/cards.css',
      relativePath: 'src/cards.css',
      viewId: '/cards.css',
      fileType: 'css',
      content: `
        .card .row-actions { display: none; }
        .card:hover .row-actions { display: flex; }
      `,
    };

    const htmlRes = analyzeStaticFile(htmlFile);
    const cssRes = analyzeStaticFile(hoverCss);
    const ids = [...htmlRes.findings, ...cssRes.findings].map((f) => f.id);

    expect(ids.some((id) => id.startsWith('FORM-RESET-BUTTON'))).toBe(true);
    expect(ids.some((id) => id.startsWith('FORM-SENSITIVE-UNJUSTIFIED'))).toBe(true);
    expect(ids.some((id) => id.startsWith('A11Y-ARIA-FIRST-RULE'))).toBe(true);
    expect(ids.some((id) => id.startsWith('A11Y-DYNAMIC-ARIA-STATE'))).toBe(true);
    expect(ids.some((id) => id.startsWith('A11Y-ALT-QUALITY'))).toBe(true);
    expect(ids.some((id) => id.startsWith('A11Y-NEW-TAB-NO-WARN'))).toBe(true);
    expect(ids.some((id) => id.startsWith('A11Y-TABLE-SEMANTICS'))).toBe(true);
    expect(ids.some((id) => id.startsWith('SEMANTIC-SCHEMA-ORG'))).toBe(true);
    expect(ids.some((id) => id.startsWith('ERR-CRYPTIC-CODE'))).toBe(true);
    expect(ids.some((id) => id.startsWith('NAV-404-NO-EXIT'))).toBe(true);
    expect(ids.some((id) => id.startsWith('MODAL-AMBIGUOUS-CONFIRM'))).toBe(true);
    expect(ids.some((id) => id.startsWith('VIZ-CHART-NO-ALT'))).toBe(true);
    expect(ids.some((id) => id.startsWith('MODAL-INLINE-FEEDBACK'))).toBe(true);
    expect(ids.some((id) => id.startsWith('MOBILE-HOVER-ONLY-ACTION'))).toBe(true);

    // Every finding must carry Nielsen 1-4 calibration and topicId
    for (const f of [...htmlRes.findings, ...cssRes.findings]) {
      expect(f.nielsenSeverity).toBeGreaterThanOrEqual(1);
      expect(f.nielsenSeverity).toBeLessThanOrEqual(4);
      expect(f.topicId).toBeTruthy();
    }
  });
});
