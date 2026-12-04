import type { Locator, Page } from 'playwright';
import { enrichFindingMetadata } from '../../agent/scoringEngine.js';
import type { LiveFlowStep, LiveFlowSummary, UxFinding } from '../../types/audit.js';
import { normalizePathLike } from '../static/fileScanner.js';

export interface LiveFlowExplorationOptions {
  currentUrl: string;
  routePath: string;
  slug: string;
  headed?: boolean;
  onProgress?: (message: string) => void;
}

export interface LiveFlowExplorationResult {
  summary: LiveFlowSummary;
  discoveredRoutes: Array<{ label: string; route: string; fullUrl: string }>;
  findings: UxFinding[];
}

const UNSAFE_CONTROL_LABEL_REGEX =
  /(cerrar sesi[oó]n|logout|sign out|salir|eliminar|borrar|delete|remove|vaciar|resetear cuenta|pagar|comprar|confirmar pedido|enviar|submit|guardar|save|exportar|descargar|download|imprimir|print)/i;

const FILTER_TRIGGER_HINT_REGEX =
  /(filtr|filter|per[ií]odo|period|estado|status|cliente|client|categor[ií]a|ordenar|sort|moneda|currency|todos|todas|all|tipo|prioridad|rango|fecha|date|uf|clp|usd)/i;

const SEARCH_INPUT_HINT_REGEX = /(buscar|search|filtrar|filter|encontrar|find|consulta)/i;

const EMPTY_STATE_COPY_REGEX =
  /(sin resultados|no se encontraron|no hay (datos|elementos|resultados|registros|tickets|proyectos|productos)|no results|nothing found|no matches|0 resultados|vac[ií]o|limpiar filtros|restablecer filtros|clear filters)/i;

async function updateExplorerHud(page: Page, headed: boolean, text: string): Promise<void> {
  if (!headed) return;
  await page
    .evaluate((msg) => {
      let hud = document.getElementById('__ux_audit_hud__');
      if (!hud) {
        hud = document.createElement('div');
        hud.id = '__ux_audit_hud__';
        Object.assign(hud.style, {
          position: 'fixed',
          top: '12px',
          right: '12px',
          zIndex: '2147483647',
          background: 'rgba(15, 23, 42, 0.92)',
          color: '#f8fafc',
          border: '1px solid #6366f1',
          borderRadius: '999px',
          padding: '8px 14px',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '12px',
          fontWeight: '600',
          boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
          pointerEvents: 'none',
          maxWidth: '440px',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        });
        document.body.appendChild(hud);
      }
      hud.textContent = `UX Audit · ${msg}`;
    }, text)
    .catch(() => {});
}

async function removeExplorerHud(page: Page, headed: boolean): Promise<void> {
  if (!headed) return;
  await page
    .evaluate(() => {
      document.getElementById('__ux_audit_hud__')?.remove();
    })
    .catch(() => {});
}

async function withHighlight<T>(
  locator: Locator,
  headed: boolean,
  color: string,
  fn: () => Promise<T>
): Promise<T> {
  if (headed) {
    await locator
      .evaluate((el, clr) => {
        (el as HTMLElement).dataset.__uxPrevOutline = (el as HTMLElement).style.outline;
        (el as HTMLElement).style.outline = `3px solid ${clr}`;
      }, color)
      .catch(() => {});
  }
  try {
    return await fn();
  } finally {
    if (headed) {
      await locator
        .evaluate((el) => {
          (el as HTMLElement).style.outline = (el as HTMLElement).dataset.__uxPrevOutline || '';
        })
        .catch(() => {});
    }
  }
}

async function captureDomFingerprint(page: Page) {
  return page.evaluate(() => {
    const hud = document.getElementById('__ux_audit_hud__');
    const bodyText = (document.body?.innerText || '').replace(hud?.textContent || '', '').trim();
    const allElements = document.querySelectorAll('*').length;

    const visibleDialogEls = Array.from(
      document.querySelectorAll(
        'dialog[open], [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], .modal.show, .popover.show, [data-state="open"]'
      )
    ).filter((el) => {
      const s = window.getComputedStyle(el as HTMLElement);
      const r = (el as HTMLElement).getBoundingClientRect();
      return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0;
    });

    const ariaStates = Array.from(
      document.querySelectorAll(
        '[aria-expanded], [aria-selected], [aria-pressed], [aria-checked], [aria-current], details[open], input[type="checkbox"], input[type="radio"]'
      )
    )
      .slice(0, 60)
      .map((el) => {
        const checked = el instanceof HTMLInputElement ? String(el.checked) : '';
        return `${el.tagName}:${el.getAttribute('aria-expanded') || ''}:${el.getAttribute('aria-selected') || ''}:${el.getAttribute('aria-pressed') || ''}:${el.getAttribute('aria-checked') || ''}:${el.getAttribute('aria-current') || ''}:${el.hasAttribute('open')}:${checked}`;
      })
      .join('|');

    const visibleTableRows = Array.from(document.querySelectorAll('tbody tr')).filter((tr) => {
      const s = window.getComputedStyle(tr as HTMLElement);
      return s.display !== 'none' && s.visibility !== 'hidden';
    }).length;

    const visibleListItems = Array.from(document.querySelectorAll('main li, [role="listitem"], article')).filter(
      (li) => {
        const s = window.getComputedStyle(li as HTMLElement);
        const r = (li as HTMLElement).getBoundingClientRect();
        return s.display !== 'none' && s.visibility !== 'hidden' && r.height > 0;
      }
    ).length;

    // Capture button/chip class signature so active-pill styling toggles are detected
    const buttonClassesSig = Array.from(document.querySelectorAll('button, [role="tab"]'))
      .slice(0, 35)
      .map((b) => String(b.className || '').slice(0, 48))
      .join('|');

    // Simple deterministic text hash across full visible text (detects KPI / cell changes anywhere)
    let textHash = 0;
    for (let i = 0; i < Math.min(bodyText.length, 4000); i++) {
      textHash = (textHash * 31 + bodyText.charCodeAt(i)) | 0;
    }

    const activeTag = document.activeElement?.tagName || '';
    const focusedInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag);
    return {
      url: window.location.href,
      textLen: bodyText.length,
      textHash,
      bodyTextLower: bodyText.toLowerCase(),
      allElements,
      openDialogs: visibleDialogEls.length,
      ariaStates,
      visibleTableRows,
      visibleListItems,
      buttonClassesSig,
      scrollY: Math.round(window.scrollY),
      focusedInput,
    };
  });
}

function hasObservableDomChange(
  before: Awaited<ReturnType<typeof captureDomFingerprint>>,
  after: Awaited<ReturnType<typeof captureDomFingerprint>>,
  networkFired: boolean
): boolean {
  return (
    after.url !== before.url ||
    after.textLen !== before.textLen ||
    after.textHash !== before.textHash ||
    after.allElements !== before.allElements ||
    after.openDialogs !== before.openDialogs ||
    after.ariaStates !== before.ariaStates ||
    after.visibleTableRows !== before.visibleTableRows ||
    after.visibleListItems !== before.visibleListItems ||
    after.buttonClassesSig !== before.buttonClassesSig ||
    after.scrollY !== before.scrollY ||
    (after.focusedInput && !before.focusedInput) ||
    networkFired
  );
}

export async function exploreLiveFlows(
  page: Page,
  opts: LiveFlowExplorationOptions
): Promise<LiveFlowExplorationResult> {
  const { currentUrl, routePath, slug, headed = false, onProgress } = opts;
  const baseOrigin = new URL(currentUrl).origin;
  const steps: LiveFlowStep[] = [];
  const discoveredRoutes: Array<{ label: string; route: string; fullUrl: string }> = [];
  const findings: UxFinding[] = [];

  let controlsTested = 0;
  let deadControlsCount = 0;
  const deadControlSamples: string[] = [];
  let filtersTestedCount = 0;
  let brokenFiltersCount = 0;
  const brokenFilterSamples: string[] = [];
  let searchWithoutEmptyStateCount = 0;
  let keyboardTabStopsCount = 0;
  let invisibleFocusStopsCount = 0;
  let modalsOpenedCount = 0;
  let modalsWithoutEscapeCount = 0;
  let formsTestedCount = 0;
  let formsWithoutValidationCount = 0;

  const emit = (msg: string) => {
    onProgress?.(msg);
  };

  try {
    // 1. Keyboard Tab Navigation & Focus Visibility Probe
    emit(`[${routePath}] Probando navegación por teclado (Tab) y visibilidad de foco...`);
    await updateExplorerHud(page, headed, `Probando foco de teclado (Tab) en ${routePath}`);

    const seenFocusKeys = new Set<string>();
    await page
      .evaluate(() => {
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
      })
      .catch(() => {});

    for (let t = 0; t < 8; t++) {
      await page.keyboard.press('Tab').catch(() => {});
      await page.waitForTimeout(headed ? 120 : 40);

      const focusInfo = await page
        .evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          if (!el || el === document.body || el === document.documentElement) return null;
          const style = window.getComputedStyle(el);
          const outlineWidth = parseFloat(style.outlineWidth) || 0;
          const hasOutline = style.outlineStyle !== 'none' && outlineWidth >= 1;
          const hasBoxShadow =
            Boolean(style.boxShadow) &&
            style.boxShadow !== 'none' &&
            !style.boxShadow.startsWith('rgba(0, 0, 0, 0) 0px 0px 0px 0px');
          const label = (
            el.innerText ||
            el.getAttribute('aria-label') ||
            el.getAttribute('placeholder') ||
            el.tagName
          )
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 36);
          const key = `${el.tagName}#${el.id}.${String(el.className || '').slice(0, 20)}:${label}`;
          return {
            key,
            tag: el.tagName.toLowerCase(),
            label,
            hasVisibleFocus: hasOutline || hasBoxShadow,
          };
        })
        .catch(() => null);

      if (!focusInfo || seenFocusKeys.has(focusInfo.key)) continue;
      seenFocusKeys.add(focusInfo.key);
      keyboardTabStopsCount++;
      if (!focusInfo.hasVisibleFocus) {
        invisibleFocusStopsCount++;
      }
    }

    if (keyboardTabStopsCount > 0) {
      const focusFailed =
        keyboardTabStopsCount >= 2 &&
        invisibleFocusStopsCount >= Math.max(2, Math.ceil(keyboardTabStopsCount * 0.5));
      steps.push({
        action: 'keyboard_tab',
        target: `${keyboardTabStopsCount} elemento(s) enfocados con Tab`,
        outcome: focusFailed ? 'fail' : invisibleFocusStopsCount > 0 ? 'warn' : 'pass',
        detail: focusFailed
          ? `${invisibleFocusStopsCount}/${keyboardTabStopsCount} paradas de teclado sin anillo de foco visible (outline/box-shadow).`
          : `Foco por teclado activo (${keyboardTabStopsCount - invisibleFocusStopsCount}/${keyboardTabStopsCount} con indicador visible).`,
      });
    }

    // 2. Real-Time Filter Probes: <select>, Search inputs, and Filter Checkboxes/Radios
    // 2A. Native <select> filters
    const selectCandidates = await page
      .evaluate(() => {
        const selects = Array.from(document.querySelectorAll('select:not([disabled])'));
        return selects
          .map((node, idx) => {
            const el = node as HTMLSelectElement;
            const style = window.getComputedStyle(el);
            const rect = el.getBoundingClientRect();
            if (style.display === 'none' || style.visibility === 'hidden' || rect.width === 0 || rect.height === 0) {
              return null;
            }
            const enabledOptions = Array.from(el.options)
              .map((opt, optIdx) => ({ optIdx, value: opt.value, text: opt.text.trim(), disabled: opt.disabled }))
              .filter((o) => !o.disabled);
            if (enabledOptions.length < 2) return null;

            const labelEl = el.id ? document.querySelector(`label[for="${el.id}"]`) : el.closest('label');
            const label = (
              el.getAttribute('aria-label') ||
              labelEl?.textContent ||
              el.getAttribute('name') ||
              el.id ||
              `Selector #${idx + 1}`
            )
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 38);

            const currentIdx = el.selectedIndex;
            const nextOpt =
              enabledOptions.find((o) => o.optIdx !== currentIdx && o.value !== '') ||
              enabledOptions.find((o) => o.optIdx !== currentIdx);
            if (!nextOpt) return null;

            return {
              index: idx,
              label,
              originalIndex: currentIdx >= 0 ? currentIdx : 0,
              nextIndex: nextOpt.optIdx,
              nextText: nextOpt.text.slice(0, 30),
              inFormSubmit: Boolean(el.closest('form')?.querySelector('button[type="submit"], input[type="submit"]')),
            };
          })
          .filter((x): x is NonNullable<typeof x> => Boolean(x));
      })
      .catch(() => []);

    // Prioritize filter selects outside form submission, or test up to 4 selects
    const sortedSelects = [...selectCandidates]
      .sort((a, b) => Number(a.inFormSubmit) - Number(b.inFormSubmit))
      .slice(0, 4);

    for (const sel of sortedSelects) {
      const locator = page.locator('select:not([disabled])').nth(sel.index);
      if (!(await locator.isVisible().catch(() => false))) continue;

      filtersTestedCount++;
      emit(`[${routePath}] Probando filtro <select> "${sel.label}" → "${sel.nextText}"...`);
      await updateExplorerHud(page, headed, `Probando filtro: "${sel.label}" → ${sel.nextText}`);

      let networkFired = false;
      const onReq = () => {
        networkFired = true;
      };
      page.on('request', onReq);

      const before = await captureDomFingerprint(page).catch(() => null);
      await withHighlight(locator, headed, '#10b981', async () => {
        await locator.selectOption({ index: sel.nextIndex }, { timeout: 1500 }).catch(() => {});
        await page.waitForTimeout(headed ? 350 : 220);
      });
      const after = await captureDomFingerprint(page).catch(() => null);
      page.off('request', onReq);

      // Restore original option
      await locator.selectOption({ index: sel.originalIndex }, { timeout: 1500 }).catch(() => {});
      await page.waitForTimeout(120);

      if (!before || !after) continue;
      const changed = hasObservableDomChange(before, after, networkFired);

      if (!changed && !sel.inFormSubmit) {
        brokenFiltersCount++;
        if (brokenFilterSamples.length < 5) brokenFilterSamples.push(`Select: ${sel.label}`);
        steps.push({
          action: 'filter_select',
          target: `${sel.label} → "${sel.nextText}"`,
          outcome: 'fail',
          detail: 'Cambiar el selector de filtro no produjo cambios observables en resultados, métricas ni red.',
        });
      } else {
        steps.push({
          action: 'filter_select',
          target: `${sel.label} → "${sel.nextText}"`,
          outcome: 'pass',
          detail: changed
            ? 'Filtro reactivo: actualizó la vista/resultados al cambiar de opción.'
            : 'Selector de formulario seleccionable correctamente.',
        });
      }
    }

    // 2B. Live Search / Filter Text Inputs (testing filter reactivity + live 0-results Empty State)
    const searchCandidates = await page
      .evaluate(() => {
        const inputs = Array.from(document.querySelectorAll('input:not([disabled]):not([readonly])'));
        const results: Array<{ index: number; label: string }> = [];
        inputs.forEach((node, idx) => {
          const el = node as HTMLInputElement;
          const type = (el.getAttribute('type') || 'text').toLowerCase();
          if (!['search', 'text'].includes(type)) return;
          const style = window.getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          if (style.display === 'none' || style.visibility === 'hidden' || rect.width === 0 || rect.height === 0) {
            return;
          }
          const hint = `${type} ${el.getAttribute('placeholder') || ''} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('name') || ''} ${el.id || ''} ${el.getAttribute('role') || ''}`;
          const isSearchLike =
            type === 'search' ||
            Boolean(el.closest('[role="search"]')) ||
            /(buscar|search|filtrar|filter|encontrar|find|consulta)/i.test(hint);
          if (!isSearchLike) return;

          const label = (
            el.getAttribute('aria-label') ||
            el.getAttribute('placeholder') ||
            el.getAttribute('name') ||
            'Buscador'
          )
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 38);
          results.push({ index: idx, label });
        });
        return results;
      })
      .catch(() => []);

    for (const srch of searchCandidates.slice(0, 2)) {
      const locator = page.locator('input:not([disabled]):not([readonly])').nth(srch.index);
      if (!(await locator.isVisible().catch(() => false))) continue;

      filtersTestedCount++;
      emit(`[${routePath}] Probando buscador/filtro "${srch.label}" (escenario sin resultados)...`);
      await updateExplorerHud(page, headed, `Probando buscador: "${srch.label}" (0 resultados)`);

      let networkFired = false;
      const onReq = () => {
        networkFired = true;
      };
      page.on('request', onReq);

      const before = await captureDomFingerprint(page).catch(() => null);
      const originalVal = await locator.inputValue().catch(() => '');

      await withHighlight(locator, headed, '#0ea5e9', async () => {
        await locator.fill('__ux_audit_no_match_999__', { timeout: 1500 }).catch(() => {});
        await page.waitForTimeout(headed ? 400 : 280);
      });
      const afterNoMatch = await captureDomFingerprint(page).catch(() => null);
      page.off('request', onReq);

      // Restore original query cleanly
      await locator.fill(originalVal, { timeout: 1500 }).catch(() => {});
      await page.waitForTimeout(180);

      if (!before || !afterNoMatch) continue;

      const changed = hasObservableDomChange(before, afterNoMatch, networkFired);
      const hadItemsBefore = before.visibleTableRows > 0 || before.visibleListItems > 0;
      const droppedToZero =
        hadItemsBefore &&
        ((before.visibleTableRows > 0 && afterNoMatch.visibleTableRows === 0) ||
          (before.visibleListItems > 0 && afterNoMatch.visibleListItems === 0));
      const hasEmptyMessage = EMPTY_STATE_COPY_REGEX.test(afterNoMatch.bodyTextLower);

      if (!changed && hadItemsBefore) {
        brokenFiltersCount++;
        if (brokenFilterSamples.length < 5) brokenFilterSamples.push(`Buscador: ${srch.label}`);
        steps.push({
          action: 'filter_search',
          target: srch.label,
          outcome: 'fail',
          detail: 'Escribir un término inexistente no filtró la lista/tabla ni disparó consulta de red.',
        });
      } else if (droppedToZero && !hasEmptyMessage) {
        searchWithoutEmptyStateCount++;
        steps.push({
          action: 'filter_search',
          target: srch.label,
          outcome: 'fail',
          detail: 'Al filtrar a 0 resultados la lista quedó en blanco sin mensaje de Empty State ni acción para limpiar búsqueda.',
        });
      } else {
        steps.push({
          action: 'filter_search',
          target: srch.label,
          outcome: 'pass',
          detail: hasEmptyMessage
            ? 'Buscador reactivo con Empty State visible ante 0 resultados y recuperación correcta.'
            : 'Buscador reactivo (actualizó vista/resultados al escribir).',
        });
      }
    }

    // 2C. Filter Checkboxes / Radios / Switches (outside submit forms or inside filter containers)
    const toggleCandidates = await page
      .evaluate(() => {
        const inputs = Array.from(
          document.querySelectorAll('input[type="checkbox"]:not([disabled]), input[type="radio"]:not([disabled])')
        );
        const items: Array<{ index: number; label: string; isFilterContext: boolean }> = [];
        inputs.forEach((node, idx) => {
          const el = node as HTMLInputElement;
          const style = window.getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          if (style.display === 'none' || style.visibility === 'hidden' || rect.width === 0 || rect.height === 0) {
            return;
          }
          const inSubmitForm = Boolean(
            el.closest('form')?.querySelector('button[type="submit"], input[type="submit"]')
          );
          const filterAncestor = Boolean(
            el.closest('aside, [class*="filter" i], [id*="filter" i], [aria-label*="filtr" i], [role="toolbar"]')
          );
          if (inSubmitForm && !filterAncestor) return;

          const labelEl = el.id ? document.querySelector(`label[for="${el.id}"]`) : el.closest('label');
          const label = (
            el.getAttribute('aria-label') ||
            labelEl?.textContent ||
            el.getAttribute('name') ||
            `Filtro #${idx + 1}`
          )
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 38);
          items.push({ index: idx, label, isFilterContext: filterAncestor || !inSubmitForm });
        });
        return items;
      })
      .catch(() => []);

    for (const tog of toggleCandidates.slice(0, 3)) {
      const locator = page
        .locator('input[type="checkbox"]:not([disabled]), input[type="radio"]:not([disabled])')
        .nth(tog.index);
      if (!(await locator.isVisible().catch(() => false))) continue;

      filtersTestedCount++;
      emit(`[${routePath}] Probando filtro checkbox/radio "${tog.label}"...`);
      await updateExplorerHud(page, headed, `Probando filtro toggle: "${tog.label}"`);

      let networkFired = false;
      const onReq = () => {
        networkFired = true;
      };
      page.on('request', onReq);

      const before = await captureDomFingerprint(page).catch(() => null);
      await withHighlight(locator, headed, '#10b981', async () => {
        await locator.click({ timeout: 1500 }).catch(() => {});
        await page.waitForTimeout(headed ? 300 : 180);
      });
      const after = await captureDomFingerprint(page).catch(() => null);
      page.off('request', onReq);

      // Restore checkbox back
      const isCheckbox = await locator.evaluate((el) => (el as HTMLInputElement).type === 'checkbox').catch(() => false);
      if (isCheckbox) {
        await locator.click({ timeout: 1500 }).catch(() => {});
        await page.waitForTimeout(120);
      }

      if (!before || !after) continue;
      // Checking if data/DOM reacted beyond just the checkbox's own checked bit
      const dataChanged =
        after.textHash !== before.textHash ||
        after.visibleTableRows !== before.visibleTableRows ||
        after.visibleListItems !== before.visibleListItems ||
        after.allElements !== before.allElements ||
        networkFired;

      if (!dataChanged && tog.isFilterContext) {
        brokenFiltersCount++;
        if (brokenFilterSamples.length < 5) brokenFilterSamples.push(`Toggle: ${tog.label}`);
        steps.push({
          action: 'filter_toggle',
          target: tog.label,
          outcome: 'fail',
          detail: 'Activar el checkbox/radio de filtro no alteró la lista, métricas ni disparó petición de red.',
        });
      } else {
        steps.push({
          action: 'filter_toggle',
          target: tog.label,
          outcome: 'pass',
          detail: 'Filtro checkbox/radio interactivo y reactivo sobre la vista.',
        });
      }
    }

    // 3. Expanded Safe Button, Pill, Tab & Filter Popover Probe (up to 12 diverse controls)
    const candidateControls = await page
      .evaluate(() => {
        const nodes = Array.from(
          document.querySelectorAll(
            'button:not([disabled]), [role="button"], [role="tab"], [role="switch"], summary'
          )
        );
        const items: Array<{
          index: number;
          label: string;
          zone: 'filter' | 'nav' | 'main';
          hasPopup: boolean;
        }> = [];
        nodes.forEach((node, idx) => {
          const el = node as HTMLElement;
          if (el.id === '__ux_audit_hud__') return;
          const style = window.getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return;
          const rect = el.getBoundingClientRect();
          if (rect.width < 4 || rect.height < 4) return;
          const type = (el.getAttribute('type') || '').toLowerCase();
          if (type === 'submit' || type === 'reset') return;
          const label = (
            el.innerText ||
            el.getAttribute('aria-label') ||
            el.getAttribute('title') ||
            ''
          )
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 40);
          if (!label) return;

          const inFilterZone = Boolean(
            el.closest(
              '[class*="filter" i], [id*="filter" i], [role="toolbar"], [role="radiogroup"], [aria-label*="filtr" i]'
            )
          );
          const inNav = Boolean(el.closest('nav, aside, header, [role="tablist"]'));
          const hasPopup =
            Boolean(el.getAttribute('aria-haspopup')) || el.hasAttribute('aria-expanded');

          items.push({
            index: idx,
            label,
            zone: inFilterZone ? 'filter' : inNav ? 'nav' : 'main',
            hasPopup,
          });
        });
        return items;
      })
      .catch(() => []);

    const filteredCandidates = candidateControls.filter(
      (c) => !UNSAFE_CONTROL_LABEL_REGEX.test(c.label)
    );

    // Prioritize diverse coverage: filter buttons/pills + popovers + main action buttons + nav tabs (up to 12)
    const prioritizedControls = [
      ...filteredCandidates.filter((c) => c.zone === 'filter' || c.hasPopup || FILTER_TRIGGER_HINT_REGEX.test(c.label)),
      ...filteredCandidates.filter((c) => c.zone === 'main' && !c.hasPopup && !FILTER_TRIGGER_HINT_REGEX.test(c.label)),
      ...filteredCandidates.filter((c) => c.zone === 'nav' && !c.hasPopup && !FILTER_TRIGGER_HINT_REGEX.test(c.label)),
    ];
    const uniqueControls = Array.from(
      new Map(prioritizedControls.map((c) => [c.index, c])).values()
    ).slice(0, 12);

    for (const candidate of uniqueControls) {
      const locator = page
        .locator('button:not([disabled]), [role="button"], [role="tab"], [role="switch"], summary')
        .nth(candidate.index);

      const isVisibleNow = await locator.isVisible().catch(() => false);
      if (!isVisibleNow) continue;

      const isFilterButton =
        candidate.zone === 'filter' || FILTER_TRIGGER_HINT_REGEX.test(candidate.label);
      controlsTested++;
      if (isFilterButton) filtersTestedCount++;

      emit(
        `[${routePath}] Probando ${isFilterButton ? 'botón de filtro' : 'botón'} "${candidate.label}"...`
      );
      await updateExplorerHud(
        page,
        headed,
        `Probando ${isFilterButton ? 'filtro' : 'botón'}: "${candidate.label}"`
      );

      let networkFired = false;
      const onReq = () => {
        networkFired = true;
      };
      page.on('request', onReq);

      const before = await captureDomFingerprint(page).catch(() => null);
      await withHighlight(locator, headed, isFilterButton ? '#10b981' : '#6366f1', async () => {
        await locator.click({ timeout: 1500 }).catch(() => {});
        await page.waitForTimeout(headed ? 350 : 220);
      });
      const after = await captureDomFingerprint(page).catch(() => null);
      page.off('request', onReq);

      if (!before || !after) continue;

      const beforePath = normalizePathLike(new URL(before.url).pathname);
      const afterUrlObj = new URL(after.url);
      const afterPath = normalizePathLike(afterUrlObj.pathname);

      if (afterUrlObj.origin === baseOrigin && afterPath !== beforePath) {
        discoveredRoutes.push({
          label: candidate.label,
          route: afterPath,
          fullUrl: after.url,
        });
        steps.push({
          action: 'spa_navigation',
          target: candidate.label,
          outcome: 'pass',
          detail: `Navegó en vivo a ${afterPath}.`,
        });
        await page.goto(currentUrl, { waitUntil: 'domcontentloaded', timeout: 10000 }).catch(() => {});
        await page.waitForTimeout(200);
        continue;
      }

      if (after.openDialogs > before.openDialogs) {
        modalsOpenedCount++;

        // If this looks like a filter/menu popover, probe selecting one inner option first!
        if (isFilterButton || candidate.hasPopup) {
          const innerOption = page
            .locator(
              '[role="menu"] [role="menuitem"]:visible, [role="listbox"] [role="option"]:visible, [role="dialog"] input[type="checkbox"]:visible'
            )
            .first();
          if (await innerOption.isVisible().catch(() => false)) {
            const optText = (
              (await innerOption.innerText().catch(() => '')) ||
              (await innerOption.getAttribute('aria-label').catch(() => '')) ||
              'opción interna'
            )
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 30);
            emit(`[${routePath}] Seleccionando "${optText}" dentro del popover "${candidate.label}"...`);
            await innerOption.click({ timeout: 1200 }).catch(() => {});
            await page.waitForTimeout(220);
            steps.push({
              action: 'filter_popover',
              target: `${candidate.label} → ${optText}`,
              outcome: 'pass',
              detail: 'Popover/menú desplegable abierto con opción interna operable.',
            });
          }
        }

        const stillOpenBeforeEsc = await captureDomFingerprint(page).catch(() => after);
        if (stillOpenBeforeEsc.openDialogs > before.openDialogs) {
          emit(`[${routePath}] Diálogo/popover abierto por "${candidate.label}" — verificando cierre con Escape...`);
          await updateExplorerHud(page, headed, `Verificando cierre con Escape tras "${candidate.label}"`);
          await page.keyboard.press('Escape').catch(() => {});
          await page.waitForTimeout(250);
          const afterEsc = await captureDomFingerprint(page).catch(() => stillOpenBeforeEsc);

          if (afterEsc.openDialogs >= stillOpenBeforeEsc.openDialogs) {
            modalsWithoutEscapeCount++;
            steps.push({
              action: 'modal_escape',
              target: candidate.label,
              outcome: 'fail',
              detail: 'El diálogo/popover abierto no se cerró al presionar la tecla Escape.',
            });
          } else {
            steps.push({
              action: 'modal_escape',
              target: candidate.label,
              outcome: 'pass',
              detail: 'El diálogo/popover respondió y cerró correctamente con Escape.',
            });
          }
        }
        continue;
      }

      const domChanged = hasObservableDomChange(before, after, networkFired);

      if (!domChanged) {
        deadControlsCount++;
        if (deadControlSamples.length < 5) {
          deadControlSamples.push(candidate.label);
        }
        if (isFilterButton) {
          brokenFiltersCount++;
          if (brokenFilterSamples.length < 5) brokenFilterSamples.push(`Botón filtro: ${candidate.label}`);
        }
        steps.push({
          action: isFilterButton ? 'filter_toggle' : 'click_control',
          target: candidate.label,
          outcome: 'fail',
          detail: 'Control sin respuesta observable (0 cambios en DOM, clases activas, ARIA, URL o red tras hacer clic).',
        });
      } else {
        steps.push({
          action: isFilterButton ? 'filter_toggle' : 'click_control',
          target: candidate.label,
          outcome: 'pass',
          detail: networkFired
            ? 'Control interactivo activo (disparó petición de red / cambio de vista).'
            : isFilterButton
            ? 'Botón de filtro activo (actualizó resultados, vista o estado seleccionado).'
            : 'Botón interactivo activo (actualizó DOM o estado ARIA).',
        });
      }
    }

    // 4. Safe Empty Form Validation Probe (intercepting mutating network requests)
    const formCandidate = await page
      .evaluate(() => {
        const forms = Array.from(document.querySelectorAll('form'));
        for (let i = 0; i < forms.length; i++) {
          const form = forms[i] as HTMLFormElement;
          const style = window.getComputedStyle(form);
          if (style.display === 'none' || style.visibility === 'hidden') continue;
          if (form.getAttribute('role') === 'search') continue;

          const inputs = Array.from(form.querySelectorAll('input, textarea, select')).filter((inp) => {
            const t = (inp.getAttribute('type') || 'text').toLowerCase();
            if (['hidden', 'submit', 'button', 'reset', 'image', 'search'].includes(t)) return false;
            const r = (inp as HTMLElement).getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          });
          if (inputs.length === 0) continue;

          const submitBtn = form.querySelector(
            'button[type="submit"], button:not([type]), input[type="submit"]'
          ) as HTMLElement | null;
          if (!submitBtn) continue;
          const sr = submitBtn.getBoundingClientRect();
          if (sr.width === 0 || sr.height === 0) continue;

          const submitLabel = (
            submitBtn.innerText ||
            submitBtn.getAttribute('value') ||
            submitBtn.getAttribute('aria-label') ||
            'Enviar'
          )
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 35);

          return { formIndex: i, inputsCount: inputs.length, submitLabel };
        }
        return null;
      })
      .catch(() => null);

    if (formCandidate) {
      formsTestedCount++;
      emit(`[${routePath}] Probando validación de formulario vacío ("${formCandidate.submitLabel}") en modo seguro...`);
      await updateExplorerHud(
        page,
        headed,
        `Probando validación inline en formulario ("${formCandidate.submitLabel}")`
      );

      let blockedMutatingRequest = false;
      const dryRunHandler = async (route: import('playwright').Route) => {
        const method = route.request().method().toUpperCase();
        if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
          blockedMutatingRequest = true;
          await route.abort().catch(() => {});
          return;
        }
        await route.continue().catch(() => {});
      };

      await page.route('**/*', dryRunHandler);
      try {
        const beforeText = await page.evaluate(() => (document.body?.innerText || '').toLowerCase());
        const submitLocator = page
          .locator('form')
          .nth(formCandidate.formIndex)
          .locator('button[type="submit"], button:not([type]), input[type="submit"]')
          .first();

        await submitLocator.click({ timeout: 1500 }).catch(() => {});
        await page.waitForTimeout(300);

        const validationCheck = await page
          .evaluate(
            ({ idx, prevText }) => {
              const form = document.querySelectorAll('form')[idx] as HTMLFormElement | undefined;
              if (!form) return { hasValidation: false, reason: 'Formulario desapareció tras envío.' };
              const nativeInvalid = form.querySelectorAll(':invalid').length;
              const ariaInvalid = form.querySelectorAll('[aria-invalid="true"]').length;
              const alertEls = Array.from(
                document.querySelectorAll(
                  '[role="alert"], .error, .error-message, .invalid-feedback, .field-error, [data-error]'
                )
              ).filter((el) => {
                const s = window.getComputedStyle(el as HTMLElement);
                return (
                  s.display !== 'none' &&
                  s.visibility !== 'hidden' &&
                  (el.textContent || '').trim().length > 0
                );
              }).length;

              const afterText = (document.body?.innerText || '').toLowerCase();
              const newValidationCopy =
                afterText !== prevText &&
                /(requerido|obligatorio|inv[aá]lido|completa este campo|ingresa un|required|invalid|must be|por favor ingresa)/i.test(
                  afterText
                );

              const hasValidation =
                nativeInvalid > 0 || ariaInvalid > 0 || alertEls > 0 || newValidationCopy;
              return {
                hasValidation,
                reason: hasValidation
                  ? `Validación activa (${nativeInvalid} :invalid, ${ariaInvalid} aria-invalid, ${alertEls} alertas).`
                  : 'El formulario vacío no mostró validación nativa ni mensajes inline al intentar enviar.',
              };
            },
            { idx: formCandidate.formIndex, prevText: beforeText }
          )
          .catch(() => ({ hasValidation: true, reason: 'Evaluación omitida.' }));

        if (!validationCheck.hasValidation || blockedMutatingRequest) {
          formsWithoutValidationCount++;
          steps.push({
            action: 'form_validation',
            target: `Formulario (${formCandidate.inputsCount} campos · "${formCandidate.submitLabel}")`,
            outcome: 'fail',
            detail: blockedMutatingRequest
              ? 'El formulario intentó enviar una petición mutante al servidor estando vacío sin validación previa (interceptada en modo seguro).'
              : validationCheck.reason,
          });
        } else {
          steps.push({
            action: 'form_validation',
            target: `Formulario (${formCandidate.inputsCount} campos · "${formCandidate.submitLabel}")`,
            outcome: 'pass',
            detail: validationCheck.reason,
          });
        }
      } finally {
        await page.unroute('**/*', dryRunHandler).catch(() => {});
      }
    }

    // Generate findings from interactive live exploration
    if (deadControlsCount > 0) {
      findings.push(
        enrichFindingMetadata({
          id: `LIVE-FLOW-DEAD-CONTROL-${slug}`,
          severity: 'high',
          nielsenSeverity: 3,
          category: 'heuristics',
          topicId: 'esqueleto-e-interaccion',
          heuristicId: 'N1',
          title: `[Exploración en Vivo] ${deadControlsCount} botón/control(es) sin respuesta observable en ${routePath}`,
          description: `Al interactuar en tiempo real con controles visibles (${deadControlSamples.map((s) => `"${s}"`).join(', ')}), no se observó ningún cambio en DOM, atributos ARIA, URL ni peticiones de red.`,
          userImpact:
            'Un botón que no produce feedback ni acción rompe la confianza del usuario y lo deja dudando si la interfaz está congelada o rota.',
          frameworkReference: 'Nielsen #1: Visibilidad del estado / AntiSlop R-26 & R-35',
          source: 'live',
          location: { url: currentUrl },
          evidence: `Botones probados: ${controlsTested} | Sin respuesta: ${deadControlSamples.join(', ')}`,
          recommendation:
            'Conectar cada botón visible a una acción real con feedback inmediato (estado activo, cambio de vista o mensaje), o retirar controles sin implementar.',
        })
      );
    }

    if (brokenFiltersCount > 0) {
      findings.push(
        enrichFindingMetadata({
          id: `LIVE-FLOW-FILTER-NO-EFFECT-${slug}`,
          severity: 'high',
          nielsenSeverity: 3,
          category: 'heuristics',
          topicId: 'esqueleto-e-interaccion',
          heuristicId: 'N1',
          title: `[Exploración en Vivo] ${brokenFiltersCount} filtro(s) sin efecto observable sobre los datos en ${routePath}`,
          description: `Al operar filtros visibles (${brokenFilterSamples.join(', ')}), no se detectaron cambios en tablas, listas, métricas ni llamadas de red.`,
          userImpact:
            'Los usuarios creen estar segmentando datos cuando en realidad ven la misma información sin filtrar, provocando decisiones erróneas.',
          frameworkReference: 'Nielsen #1: Visibilidad del estado / UI-Audit: Faceted Search & Filters',
          source: 'live',
          location: { url: currentUrl },
          evidence: `Filtros probados: ${filtersTestedCount} | Sin efecto: ${brokenFilterSamples.join(', ')}`,
          recommendation:
            'Conectar el estado del filtro al dataset/consulta real, mostrar los filtros activos aplicados y ofrecer una acción clara "Limpiar filtros".',
        })
      );
    }

    if (searchWithoutEmptyStateCount > 0) {
      findings.push(
        enrichFindingMetadata({
          id: `LIVE-FLOW-SEARCH-NO-EMPTY-${slug}`,
          severity: 'high',
          nielsenSeverity: 3,
          category: 'empty_state',
          topicId: 'ux-writing-y-microcopy',
          heuristicId: 'N9',
          title: `[Exploración en Vivo] Búsqueda sin resultados deja la vista en blanco sin Empty State en ${routePath}`,
          description:
            'Al introducir un término sin coincidencias en el buscador, los registros desaparecieron pero no se mostró ningún mensaje de "Sin resultados" ni botón para limpiar la búsqueda.',
          userImpact:
            'El usuario no distingue si la aplicación falló, sigue buscando o simplemente no existen coincidencias para su consulta.',
          frameworkReference: 'UI-Audit: Empty States (No results) / UX Writing & Recuperación',
          source: 'live',
          location: { url: currentUrl },
          recommendation:
            'Renderizar un Empty State dedicado con explicación clara ("No encontramos coincidencias para tu búsqueda") y un botón "Limpiar filtros".',
        })
      );
    }

    if (
      keyboardTabStopsCount >= 2 &&
      invisibleFocusStopsCount >= Math.max(2, Math.ceil(keyboardTabStopsCount * 0.5))
    ) {
      findings.push(
        enrichFindingMetadata({
          id: `LIVE-FLOW-NO-FOCUS-RING-${slug}`,
          severity: 'high',
          nielsenSeverity: 3,
          category: 'accessibility',
          topicId: 'accesibilidad-digital',
          heuristicId: 'N3',
          title: `[Exploración en Vivo] Foco de teclado invisible al navegar con Tab en ${routePath}`,
          description: `Al presionar Tab secuencialmente (${keyboardTabStopsCount} paradas medidas), ${invisibleFocusStopsCount} elemento(s) enfocados carecían de outline o box-shadow visible.`,
          userImpact:
            'Impide que usuarios de teclado y personas con movilidad reducida sepan qué control tienen seleccionado.',
          frameworkReference: 'WCAG 2.4.7 Focus Visible / AntiSlop R-32',
          source: 'live',
          location: { url: currentUrl },
          evidence: `${invisibleFocusStopsCount}/${keyboardTabStopsCount} elementos enfocados por Tab sin anillo de foco.`,
          recommendation:
            'Definir un indicador `:focus-visible` de alto contraste (≥ 3:1, ej. `outline: 2px solid; outline-offset: 2px;`) en todos los elementos interactivos.',
        })
      );
    }

    if (modalsWithoutEscapeCount > 0) {
      findings.push(
        enrichFindingMetadata({
          id: `LIVE-FLOW-MODAL-NO-ESC-${slug}`,
          severity: 'medium',
          nielsenSeverity: 2,
          category: 'accessibility',
          topicId: 'accesibilidad-digital',
          heuristicId: 'N3',
          title: `[Exploración en Vivo] Diálogo o popover no se cierra con tecla Escape en ${routePath}`,
          description: `Se abrieron ${modalsOpenedCount} diálogo(s)/popover(s) y ${modalsWithoutEscapeCount} permanecieron abiertos al presionar Escape.`,
          userImpact:
            'Resta control y libertad al usuario de teclado (trampa visual o salida incómoda).',
          frameworkReference: 'Nielsen #3: Control y libertad / WCAG 2.1.1 / AntiSlop R-32',
          source: 'live',
          location: { url: currentUrl },
          recommendation:
            'Escuchar `keydown` para `Escape` en modales, drawers y popovers, devolviendo el foco al disparador al cerrar.',
        })
      );
    }

    if (formsWithoutValidationCount > 0) {
      findings.push(
        enrichFindingMetadata({
          id: `LIVE-FLOW-NO-VALIDATION-${slug}`,
          severity: 'high',
          nielsenSeverity: 3,
          category: 'form_validation',
          topicId: 'esqueleto-e-interaccion',
          heuristicId: 'N5',
          title: `[Exploración en Vivo] Formulario envía o falla sin validación visible al estar vacío en ${routePath}`,
          description:
            'Al probar el envío de un formulario vacío en modo seguro (interceptando escrituras), no se mostró validación nativa ni mensajes de error inline.',
          userImpact:
            'Los usuarios descubren tarde qué campos faltan o envían datos incompletos sin guía clara de corrección.',
          frameworkReference: 'Nielsen #5 & #9: Prevención y recuperación de errores / UI-Audit: Forms',
          source: 'live',
          location: { url: currentUrl },
          recommendation:
            'Validar campos obligatorios antes del envío y mostrar mensajes claros por campo asociados con `aria-invalid="true"` y `aria-describedby`.',
        })
      );
    }
  } finally {
    await removeExplorerHud(page, headed);
  }

  return {
    summary: {
      controlsTested,
      deadControlsCount,
      deadControlSamples,
      filtersTestedCount,
      brokenFiltersCount,
      brokenFilterSamples,
      searchWithoutEmptyStateCount,
      keyboardTabStopsCount,
      invisibleFocusStopsCount,
      modalsOpenedCount,
      modalsWithoutEscapeCount,
      formsTestedCount,
      formsWithoutValidationCount,
      steps,
    },
    discoveredRoutes,
    findings,
  };
}
