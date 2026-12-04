import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inspectLiveSite } from '../src/analyzers/live/browserInspector.js';
import {
  getDefaultSessionPath,
  resolveExistingSessionPath,
  slugifyOrigin,
} from '../src/analyzers/live/sessionAuth.js';

describe('Session Auth & Live Flow Explorer (Buttons + Filters)', () => {
  let server: http.Server;
  let baseUrl = '';
  let tmpOut = '';
  let postHits = 0;

  beforeAll(async () => {
    tmpOut = await fs.mkdtemp(path.join(os.tmpdir(), 'ux-audit-live-test-'));

    const html = `<!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8" />
        <title>Test Live Flows & Filters</title>
        <style>
          button:focus, a:focus, input:focus { outline: none; box-shadow: none; }
          #dialog-box, #filter-menu { display: none; position: fixed; inset: 20%; background: white; border: 1px solid #000; }
          #dialog-box.show, #filter-menu.show { display: block; }
          .pill.active { background: #1d4ed8; color: white; }
        </style>
      </head>
      <body>
        <main>
          <h1>Vista de Prueba Interactiva</h1>

          <section class="filters-bar" aria-label="Barra de filtros">
            <label for="status-filter">Estado</label>
            <select id="status-filter">
              <option value="all">Todos</option>
              <option value="open">Abiertos</option>
            </select>

            <label for="broken-filter">Región</label>
            <select id="broken-filter">
              <option value="all">Todas</option>
              <option value="north">Norte</option>
            </select>

            <input id="search-box" type="search" placeholder="Buscar tickets..." />

            <label><input type="checkbox" id="urgent-only" /> Solo urgentes</label>

            <button type="button" class="pill" id="currency-uf">UF</button>
            <button type="button" id="popover-trigger" aria-haspopup="menu" aria-expanded="false">Filtros avanzados</button>
            <div id="filter-menu" role="menu">
              <button type="button" role="menuitem" id="menu-opt-1">Últimos 30 días</button>
            </div>
          </section>

          <p id="kpi-value">Total: 100 CLP</p>

          <table>
            <tbody id="rows">
              <tr data-status="open" data-urgent="true"><td>Ticket Alpha</td></tr>
              <tr data-status="closed" data-urgent="false"><td>Ticket Beta</td></tr>
            </tbody>
          </table>

          <button type="button" id="dead-btn">Botón sin acción</button>
          <button type="button" id="open-modal-btn" onclick="document.getElementById('dialog-box').classList.add('show')">Abrir diálogo</button>
          <div id="dialog-box" role="dialog" aria-label="Diálogo bloqueante">
            <p>Modal que ignora Escape</p>
          </div>

          <form action="/api/submit" method="POST">
            <label for="email">Correo</label>
            <input id="email" name="email" type="text" />
            <button type="submit">Confirmar</button>
          </form>
        </main>

        <script>
          const rows = Array.from(document.querySelectorAll('#rows tr'));
          document.getElementById('status-filter').addEventListener('change', (e) => {
            const v = e.target.value;
            rows.forEach((tr) => {
              tr.style.display = v === 'all' || tr.dataset.status === v ? '' : 'none';
            });
          });
          document.getElementById('search-box').addEventListener('input', (e) => {
            const q = e.target.value.toLowerCase();
            rows.forEach((tr) => {
              tr.style.display = tr.textContent.toLowerCase().includes(q) ? '' : 'none';
            });
          });
          document.getElementById('urgent-only').addEventListener('change', (e) => {
            const checked = e.target.checked;
            rows.forEach((tr) => {
              tr.style.display = !checked || tr.dataset.urgent === 'true' ? '' : 'none';
            });
          });
          document.getElementById('currency-uf').addEventListener('click', (e) => {
            e.target.classList.toggle('active');
            document.getElementById('kpi-value').textContent = 'Total: 2.5 UF';
          });
          const popBtn = document.getElementById('popover-trigger');
          const popMenu = document.getElementById('filter-menu');
          popBtn.addEventListener('click', () => {
            const open = popMenu.classList.toggle('show');
            popBtn.setAttribute('aria-expanded', String(open));
          });
          document.getElementById('menu-opt-1').addEventListener('click', () => {
            document.getElementById('kpi-value').textContent = 'Total: 30 días';
            popMenu.classList.remove('show');
            popBtn.setAttribute('aria-expanded', 'false');
          });
        </script>
      </body>
      </html>`;

    server = http.createServer((req, res) => {
      if (req.method === 'POST') {
        postHits++;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }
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

  it('generates clean per-origin session paths and validates explicit missing files', async () => {
    expect(slugifyOrigin('http://localhost:5174/Shipping')).toBe('localhost-5174');
    expect(getDefaultSessionPath('https://app.example.com/dashboard')).toMatch(
      /app\.example\.com\.json$/
    );
    await expect(
      resolveExistingSessionPath('http://localhost:5174', path.join(tmpOut, 'missing.json'))
    ).rejects.toThrow(/No se encontró el archivo de sesión/);
  });

  it('tests buttons, select filters, search empty states, checkboxes, popovers, keyboard focus, and forms safely', async () => {
    const progressEvents: string[] = [];
    const res = await inspectLiveSite(baseUrl, tmpOut, 1, [], {
      headed: false,
      exploreFlows: true,
      onProgress: (m) => progressEvents.push(m),
    });

    expect(res.captures.length).toBe(1);
    const flow = res.captures[0].liveFlowSummary;
    expect(flow).toBeDefined();

    // Buttons & controls
    expect(flow!.controlsTested).toBeGreaterThanOrEqual(4);
    expect(flow!.deadControlsCount).toBeGreaterThanOrEqual(1);
    expect(flow!.deadControlSamples).toContain('Botón sin acción');

    // Filters (<select> working + broken, search without empty state, checkbox, pill, popover)
    expect(flow!.filtersTestedCount).toBeGreaterThanOrEqual(5);
    expect(flow!.brokenFiltersCount).toBeGreaterThanOrEqual(1);
    expect(flow!.brokenFilterSamples.some((s) => s.includes('Región'))).toBe(true);
    expect(flow!.searchWithoutEmptyStateCount).toBe(1);
    expect(flow!.steps.some((s) => s.action === 'filter_select' && s.outcome === 'pass')).toBe(true);
    expect(flow!.steps.some((s) => s.action === 'filter_select' && s.outcome === 'fail')).toBe(true);
    expect(flow!.steps.some((s) => s.action === 'filter_toggle' && s.outcome === 'pass')).toBe(true);
    expect(flow!.steps.some((s) => s.action === 'filter_popover' && s.outcome === 'pass')).toBe(true);

    // Modals, keyboard Tab & Forms
    expect(flow!.modalsOpenedCount).toBeGreaterThanOrEqual(1);
    expect(flow!.modalsWithoutEscapeCount).toBeGreaterThanOrEqual(1);
    expect(flow!.keyboardTabStopsCount).toBeGreaterThanOrEqual(2);
    expect(flow!.invisibleFocusStopsCount).toBeGreaterThanOrEqual(2);
    expect(flow!.formsTestedCount).toBe(1);
    expect(flow!.formsWithoutValidationCount).toBe(1);

    // Safe dry-run guard blocked actual POST mutations to backend
    expect(postHits).toBe(0);

    expect(res.findings.some((f) => f.id.startsWith('LIVE-FLOW-DEAD-CONTROL'))).toBe(true);
    expect(res.findings.some((f) => f.id.startsWith('LIVE-FLOW-FILTER-NO-EFFECT'))).toBe(true);
    expect(res.findings.some((f) => f.id.startsWith('LIVE-FLOW-SEARCH-NO-EMPTY'))).toBe(true);
    expect(res.findings.some((f) => f.id.startsWith('LIVE-FLOW-NO-FOCUS-RING'))).toBe(true);
    expect(res.findings.some((f) => f.id.startsWith('LIVE-FLOW-MODAL-NO-ESC'))).toBe(true);
    expect(res.findings.some((f) => f.id.startsWith('LIVE-FLOW-NO-VALIDATION'))).toBe(true);
    expect(progressEvents.length).toBeGreaterThan(5);
  }, 30000);
});
