import type { Page } from 'playwright';
import { enrichFindingMetadata } from '../../agent/scoringEngine.js';
import type { ComponentTypeId, UxFinding } from '../../types/audit.js';
import type { ProjectComponentOverrides } from './componentContracts.js';

export interface LiveComponentAuditOptions {
  currentUrl: string;
  routePath: string;
  slug: string;
  interactiveProbes?: boolean;
  overrides?: ProjectComponentOverrides;
  componentFilter?: ComponentTypeId[];
  onProgress?: (msg: string) => void;
}

export interface LiveComponentAuditResult {
  componentCounts: Record<string, number>;
  findings: UxFinding[];
}

export async function auditLiveComponents(
  page: Page,
  opts: LiveComponentAuditOptions
): Promise<LiveComponentAuditResult> {
  const {
    currentUrl,
    routePath,
    slug,
    interactiveProbes = false,
    overrides = {},
    componentFilter,
    onProgress,
  } = opts;

  const allowed = new Set<ComponentTypeId>(
    componentFilter && componentFilter.length > 0
      ? componentFilter
      : [
          'button',
          'menu-navigation',
          'dropdown-select',
          'modal-dialog',
          'tabs',
          'form-input',
          'data-table',
          'tooltip-popover',
          'accordion',
          'toast-alert',
        ]
  );

  const findings: UxFinding[] = [];
  const maxPrimaryBtns = overrides.maxPrimaryButtonsPerSection ?? 1;

  // 1. Live DOM classification + computed style component audits
  const domAudit = await page
    .evaluate(
      ({ maxPrimary }) => {
        function isVisible(el: HTMLElement): boolean {
          const s = window.getComputedStyle(el);
          if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        }

        function parseRgba(color: string): [number, number, number, number] | null {
          const m = color.match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)/);
          if (!m) return null;
          return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] !== undefined ? Number(m[4]) : 1];
        }

        function isSaturatedPrimaryBg(color: string): boolean {
          const rgba = parseRgba(color);
          if (!rgba || rgba[3] < 0.8) return false;
          const [r, g, b] = rgba;
          const chroma = Math.max(r, g, b) - Math.min(r, g, b);
          const avg = (r + g + b) / 3;
          // Exclude pure white/light grays; detect vivid brand/accent solid backgrounds
          return chroma >= 45 && avg < 230;
        }

        const countVisible = (selector: string) =>
          Array.from(document.querySelectorAll(selector)).filter((n) =>
            isVisible(n as HTMLElement)
          ).length;

        const componentCounts: Record<string, number> = {
          button: countVisible('button, input[type="submit"], input[type="button"], [role="button"]'),
          'menu-navigation': countVisible('nav, [role="navigation"], [role="menu"], [role="menubar"]'),
          'dropdown-select': countVisible(
            'select, [role="combobox"], [aria-haspopup="listbox"], [aria-haspopup="menu"]'
          ),
          'modal-dialog': document.querySelectorAll('dialog, [role="dialog"], [role="alertdialog"]').length,
          tabs: countVisible('[role="tablist"]'),
          'form-input': countVisible(
            'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]), textarea'
          ),
          'data-table': countVisible('table, [role="table"], [role="grid"]'),
          'tooltip-popover': document.querySelectorAll('[role="tooltip"], [data-tooltip]').length,
          accordion: countVisible('details, [class*="accordion" i], [data-accordion]'),
          'toast-alert': document.querySelectorAll('[role="alert"], [role="status"], .toast, .snackbar').length,
        };

        // A. Buttons: multiple competing primary CTAs inside the same parent/toolbar/dialog
        let multiPrimaryBlocks = 0;
        const multiPrimarySamples: string[] = [];
        const visibleButtons = Array.from(
          document.querySelectorAll('button:not([disabled]), input[type="submit"]:not([disabled])')
        ).filter((n) => {
          const el = n as HTMLElement;
          if (!isVisible(el)) return false;
          if (el.getAttribute('role') === 'tab' || el.closest('[role="tablist"], [role="radiogroup"]')) return false;
          const r = el.getBoundingClientRect();
          return r.width >= 64 && r.height >= 28;
        }) as HTMLElement[];

        const byParent = new Map<HTMLElement, HTMLElement[]>();
        for (const btn of visibleButtons) {
          const parent = btn.parentElement;
          if (!parent) continue;
          const bg = window.getComputedStyle(btn).backgroundColor;
          if (!isSaturatedPrimaryBg(bg)) continue;
          const arr = byParent.get(parent) || [];
          arr.push(btn);
          byParent.set(parent, arr);
        }

        for (const [, group] of byParent.entries()) {
          if (group.length > maxPrimary) {
            multiPrimaryBlocks++;
            if (multiPrimarySamples.length < 3) {
              multiPrimarySamples.push(
                group
                  .slice(0, 3)
                  .map((b) => `"${(b.innerText || b.getAttribute('value') || 'Botón').trim().slice(0, 24)}"`)
                  .join(' + ')
              );
            }
          }
        }

        // B. Data tables: horizontal overflow without scroll wrapper
        let uncontainedTableOverflowCount = 0;
        const tables = Array.from(document.querySelectorAll('table')).filter((t) =>
          isVisible(t as HTMLElement)
        ) as HTMLElement[];
        for (const tbl of tables) {
          const parent = tbl.parentElement;
          if (!parent) continue;
          const pStyle = window.getComputedStyle(parent);
          const hasScrollContainer = ['auto', 'scroll'].includes(pStyle.overflowX);
          if (tbl.scrollWidth > parent.clientWidth + 6 && !hasScrollContainer) {
            uncontainedTableOverflowCount++;
          }
        }

        return {
          componentCounts,
          multiPrimaryBlocks,
          multiPrimarySamples,
          uncontainedTableOverflowCount,
        };
      },
      { maxPrimary: maxPrimaryBtns }
    )
    .catch(() => ({
      componentCounts: {} as Record<string, number>,
      multiPrimaryBlocks: 0,
      multiPrimarySamples: [] as string[],
      uncontainedTableOverflowCount: 0,
    }));

  if (allowed.has('button') && domAudit.multiPrimaryBlocks > 0) {
    findings.push(
      enrichFindingMetadata({
        id: `COMP-BTN-MULTI-PRIMARY-${slug}`,
        severity: 'medium',
        nielsenSeverity: 2,
        category: 'visual_design',
        topicId: 'superficie-y-diseno-visual',
        heuristicId: 'N8',
        componentType: 'button',
        title: `[Componente · Botones] Múltiples CTAs primarios compitiendo en ${routePath}`,
        description: `Se detectaron ${domAudit.multiPrimaryBlocks} grupo(s) de controles con más de ${maxPrimaryBtns} botón(es) con estilo primario saturado simultáneamente.`,
        userImpact:
          'Diluye la jerarquía visual y obliga al usuario a dudar cuál es la acción principal recomendada.',
        frameworkReference: 'Patrones Enterprise: Jerarquía de Botones / Regla 60-30-10',
        source: 'live',
        location: { url: currentUrl },
        evidence: domAudit.multiPrimarySamples.join(' | '),
        recommendation:
          'Reservar el estilo primario saturado para 1 único CTA principal por bloque o diálogo y degradar las acciones alternativas a variante secundaria o ghost.',
      })
    );
  }

  if (allowed.has('data-table') && domAudit.uncontainedTableOverflowCount > 0) {
    findings.push(
      enrichFindingMetadata({
        id: `COMP-TABLE-OVERFLOW-${slug}`,
        severity: 'high',
        nielsenSeverity: 3,
        category: 'mobile_responsive',
        topicId: 'superficie-y-diseno-visual',
        heuristicId: 'N4',
        componentType: 'data-table',
        title: `[Componente · Tabla] ${domAudit.uncontainedTableOverflowCount} tabla(s) desbordan su contenedor sin scroll horizontal controlado en ${routePath}`,
        description:
          'Una tabla ancha supera el ancho de su contenedor padre sin un wrapper `overflow-x: auto` enfocable.',
        userImpact:
          'Corta columnas clave o genera scroll horizontal en toda la página en pantallas medianas y móviles.',
        frameworkReference: 'WAI-ARIA APG: Table / WCAG 1.4.10 Reflow',
        source: 'live',
        location: { url: currentUrl },
        recommendation:
          'Envolver la tabla en un contenedor `<div style="overflow-x: auto" tabindex="0" role="region" aria-label="...">` o colapsar columnas secundarias en móvil.',
      })
    );
  }

  // 2. Interactive WAI-ARIA APG Keyboard Contract Probes (when interactiveProbes is enabled)
  if (interactiveProbes) {
    // 2A. Tabs APG Keyboard Probe (ArrowRight should move focus or aria-selected)
    if (allowed.has('tabs') && (domAudit.componentCounts.tabs || 0) > 0) {
      const tablist = page.locator('[role="tablist"]:visible').first();
      const tabItems = tablist.locator('[role="tab"]:visible');
      const tabCount = await tabItems.count().catch(() => 0);

      if (tabCount >= 2) {
        onProgress?.(`[${routePath}] Validando contrato APG de Tabs (ArrowRight / aria-selected)...`);
        const firstTab = tabItems.first();
        await firstTab.focus().catch(() => {});
        const beforeState = await tablist
          .evaluate((tl) => {
            const tabs = Array.from(tl.querySelectorAll('[role="tab"]'));
            const activeIdx = tabs.findIndex((t) => t === document.activeElement);
            const selectedIdx = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
            return { activeIdx, selectedIdx };
          })
          .catch(() => ({ activeIdx: 0, selectedIdx: 0 }));

        await page.keyboard.press('ArrowRight').catch(() => {});
        await page.waitForTimeout(150);

        const afterState = await tablist
          .evaluate((tl) => {
            const tabs = Array.from(tl.querySelectorAll('[role="tab"]'));
            const activeIdx = tabs.findIndex((t) => t === document.activeElement);
            const selectedIdx = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
            return { activeIdx, selectedIdx };
          })
          .catch(() => beforeState);

        if (
          afterState.activeIdx === beforeState.activeIdx &&
          afterState.selectedIdx === beforeState.selectedIdx
        ) {
          findings.push(
            enrichFindingMetadata({
              id: `COMP-TABS-KEYBOARD-${slug}`,
              severity: 'medium',
              nielsenSeverity: 2,
              category: 'accessibility',
              topicId: 'accesibilidad-digital',
              heuristicId: 'N7',
              componentType: 'tabs',
              title: `[Componente · Tabs] Pestañas no responden a flechas de teclado (ArrowRight) en ${routePath}`,
              description:
                'Al enfocar una pestaña dentro de `role="tablist"` y presionar `ArrowRight`, ni el foco ni `aria-selected` avanzaron a la siguiente pestaña.',
              userImpact:
                'Incumple el patrón estándar de teclado para pestañas y dificulta la navegación rápida sin mouse.',
              frameworkReference: 'WAI-ARIA APG: Tabs Keyboard Interaction',
              source: 'live',
              location: { url: currentUrl },
              recommendation:
                'Implementar roving tabindex con `ArrowRight`/`ArrowLeft`, `Home`/`End` y actualización de `aria-selected`.',
            })
          );
        }
      }
    }

    // 2B. Custom Dropdown / Menu Button APG Keyboard Probe (aria-expanded + Escape + focus return)
    if (allowed.has('dropdown-select')) {
      const dropdownTrigger = page
        .locator('button[aria-haspopup="listbox"]:visible, button[aria-haspopup="menu"]:visible, [role="combobox"]:visible')
        .first();
      if (await dropdownTrigger.isVisible().catch(() => false)) {
        onProgress?.(`[${routePath}] Validando contrato APG de Dropdown/Combobox (aria-expanded / Escape)...`);
        await dropdownTrigger.click({ timeout: 1500 }).catch(() => {});
        await page.waitForTimeout(180);

        const expandedAfterClick = await dropdownTrigger.getAttribute('aria-expanded').catch(() => null);
        await page.keyboard.press('ArrowDown').catch(() => {});
        await page.waitForTimeout(100);
        await page.keyboard.press('Escape').catch(() => {});
        await page.waitForTimeout(180);

        const expandedAfterEsc = await dropdownTrigger.getAttribute('aria-expanded').catch(() => null);
        const focusReturned = await dropdownTrigger
          .evaluate((el) => document.activeElement === el)
          .catch(() => true);

        // Leave the DOM clean if Escape failed to close the dropdown
        if (expandedAfterClick === 'true' && expandedAfterEsc === 'true') {
          await dropdownTrigger.click({ timeout: 1200 }).catch(() => {});
          await page.waitForTimeout(120);
        }

        if (expandedAfterClick !== 'true' || expandedAfterEsc === 'true') {
          findings.push(
            enrichFindingMetadata({
              id: `COMP-DROPDOWN-KEYBOARD-${slug}`,
              severity: 'high',
              nielsenSeverity: 3,
              category: 'accessibility',
              topicId: 'accesibilidad-digital',
              heuristicId: 'N3',
              componentType: 'dropdown-select',
              title: `[Componente · Dropdown] Contrato WAI-ARIA APG incompleto (aria-expanded / Escape) en ${routePath}`,
              description: `Tras abrir el dropdown personalizado y presionar Escape, aria-expanded registró "${expandedAfterClick}" al abrir y "${expandedAfterEsc}" al cerrar${!focusReturned ? ' (sin retorno de foco)' : ''}.`,
              userImpact:
                'Usuarios de teclado y lectores de pantalla no perciben la apertura ni pueden cerrar limpiamente el desplegable.',
              frameworkReference: 'WAI-ARIA APG: Combobox & Menu Button / WCAG 4.1.2',
              source: 'live',
              location: { url: currentUrl },
              recommendation:
                'Sincronizar `aria-expanded="true|false"`, soportar `ArrowDown`/`ArrowUp` en opciones y cerrar con `Escape` devolviendo el foco al disparador.',
            })
          );
        }
      }
    }

    // 2C. Modal Dialog APG Focus Trap Probe
    if (allowed.has('modal-dialog')) {
      let activeDialog = page.locator('dialog[open]:visible, [role="dialog"]:visible, [role="alertdialog"]:visible').first();
      let openedByProbe = false;

      if (!(await activeDialog.isVisible().catch(() => false))) {
        const modalTrigger = page
          .locator('button[aria-haspopup="dialog"]:visible')
          .first();
        if (await modalTrigger.isVisible().catch(() => false)) {
          await modalTrigger.click({ timeout: 1500 }).catch(() => {});
          await page.waitForTimeout(200);
          activeDialog = page.locator('dialog[open]:visible, [role="dialog"]:visible, [role="alertdialog"]:visible').first();
          openedByProbe = await activeDialog.isVisible().catch(() => false);
        }
      }

      if (await activeDialog.isVisible().catch(() => false)) {
        onProgress?.(`[${routePath}] Validando Focus Trap de Modal/Diálogo con Tab...`);
        let escapedOutsideModal = false;
        for (let i = 0; i < 6; i++) {
          await page.keyboard.press('Tab').catch(() => {});
          await page.waitForTimeout(50);
          const inside = await activeDialog
            .evaluate((dlg) => {
              const active = document.activeElement;
              if (!active || active === document.body) return false;
              return dlg.contains(active);
            })
            .catch(() => true);
          if (!inside) {
            escapedOutsideModal = true;
            break;
          }
        }

        if (escapedOutsideModal) {
          findings.push(
            enrichFindingMetadata({
              id: `COMP-MODAL-FOCUS-TRAP-${slug}`,
              severity: 'high',
              nielsenSeverity: 3,
              category: 'accessibility',
              topicId: 'accesibilidad-digital',
              heuristicId: 'N3',
              componentType: 'modal-dialog',
              title: `[Componente · Modal] El foco de teclado (Tab) escapa fuera del diálogo en ${routePath}`,
              description:
                'Al presionar Tab dentro del modal abierto, el foco salió hacia elementos de la página de fondo en lugar de mantenerse atrapado dentro del diálogo.',
              userImpact:
                'Permite activar controles ocultos detrás del backdrop y desorienta por completo a usuarios de teclado y lectores de pantalla.',
              frameworkReference: 'WAI-ARIA APG: Dialog (Modal) Focus Trap / WCAG 2.4.3',
              source: 'live',
              location: { url: currentUrl },
              recommendation:
                'Usar `<dialog>.showModal()` nativo o implementar un focus trap que cicle Tab/Shift+Tab dentro del diálogo y devuelva el foco al disparador al cerrar.',
            })
          );
        }

        if (openedByProbe) {
          await page.keyboard.press('Escape').catch(() => {});
          await page.waitForTimeout(150);
        }
      }
    }
  }

  return {
    componentCounts: domAudit.componentCounts,
    findings,
  };
}
