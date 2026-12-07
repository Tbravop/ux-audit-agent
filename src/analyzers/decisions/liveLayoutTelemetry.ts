import type { Page } from 'playwright';
import type { ViewDesignTelemetry } from '../../types/audit.js';
import { inferViewArchetype } from './designTelemetry.js';

export async function collectLiveLayoutTelemetry(
  page: Page,
  routePath: string,
  url: string
): Promise<ViewDesignTelemetry | undefined> {
  try {
    const raw = await page.evaluate(() => {
      const vw = window.innerWidth || 1440;
      const vh = window.innerHeight || 900;

      function isVisible(el: Element): boolean {
        const html = el as HTMLElement;
        const style = window.getComputedStyle(html);
        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
          return false;
        }
        const rect = html.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      }

      // 1. Navigation & Sidebars geometry
      let hasLeftSidebar = false;
      let leftSidebarWidthPx = 0;
      let topNavItemCount = 0;

      const navCandidates = Array.from(
        document.querySelectorAll('nav, aside, [role="navigation"], [class*="sidebar" i]')
      ).filter(isVisible);

      const leftSidebars: Array<{ el: HTMLElement; rect: DOMRect; isFilter: boolean }> = [];

      for (const el of navCandidates) {
        const html = el as HTMLElement;
        const rect = html.getBoundingClientRect();
        const cls = `${html.className || ''} ${html.id || ''} ${html.getAttribute('aria-label') || ''}`.toLowerCase();
        const isFilterBox = /(filter|filtro|facet|refin)/i.test(cls);

        const isTallLeftPanel =
          rect.left < vw * 0.38 &&
          rect.width >= 150 &&
          rect.width <= vw * 0.42 &&
          rect.height >= Math.min(260, vh * 0.42) &&
          rect.height > rect.width * 0.9;

        if (isTallLeftPanel) {
          leftSidebars.push({ el: html, rect, isFilter: isFilterBox });
          if (!isFilterBox && !hasLeftSidebar) {
            hasLeftSidebar = true;
            leftSidebarWidthPx = Math.round(rect.width);
          }
        } else if (
          (html.tagName === 'NAV' || html.getAttribute('role') === 'navigation') &&
          rect.top < 200 &&
          rect.width > rect.height * 1.5
        ) {
          const items = html.querySelectorAll('a, button').length;
          if (items > topNavItemCount) topNavItemCount = items;
        }
      }

      // Deduplicate nested sidebars to detect genuine double sidebar
      const independentLeftPanels: Array<{ el: HTMLElement; rect: DOMRect; isFilter: boolean }> = [];
      for (const panel of leftSidebars) {
        const containedByOther = leftSidebars.some(
          (other) => other.el !== panel.el && other.el.contains(panel.el)
        );
        if (!containedByOther) {
          independentLeftPanels.push(panel);
        }
      }
      const hasDoubleSidebar =
        independentLeftPanels.length >= 2 &&
        independentLeftPanels.some((a, i) =>
          independentLeftPanels.some(
            (b, j) => i !== j && Math.abs(a.rect.left - b.rect.left) >= 120
          )
        );

      const mainEl = (document.querySelector('main, [role="main"]') || document.body) as HTMLElement;
      const mainRect = mainEl.getBoundingClientRect();
      const mainContentWidthRatio = Number(Math.min(1, Math.max(0.1, mainRect.width / vw)).toFixed(2));

      // 2. Filter container geometry
      const filterContainers = Array.from(
        document.querySelectorAll(
          '[class*="filter" i], [id*="filter" i], [aria-label*="filtro" i], [aria-label*="filter" i], [data-testid*="filter" i], aside'
        )
      ).filter((el) => {
        if (!isVisible(el)) return false;
        const controls = el.querySelectorAll(
          'select, input[type="search"], input[type="checkbox"], input[type="radio"], input[type="date"], button[aria-pressed], button[aria-haspopup], input[placeholder*="busc" i], input[placeholder*="filtr" i]'
        ).length;
        return controls > 0;
      });

      // Pick the most specific (innermost or largest control-holding) filter container
      let bestFilterEl: HTMLElement | null = null;
      let bestFilterControlCount = 0;
      for (const el of filterContainers) {
        if (el.tagName === 'BODY' || el.tagName === 'MAIN') continue;
        const controls = el.querySelectorAll(
          'select, input[type="search"], input[type="checkbox"], input[type="radio"], input[type="date"], button[aria-pressed], button[aria-haspopup], input[placeholder*="busc" i], input[placeholder*="filtr" i]'
        ).length;
        const containsOtherFilter = filterContainers.some(
          (o) => o !== el && el.contains(o) && o.querySelectorAll('select, input, button').length >= controls
        );
        if (containsOtherFilter) continue;
        if (controls > bestFilterControlCount) {
          bestFilterControlCount = controls;
          bestFilterEl = el as HTMLElement;
        }
      }

      let filterPosition: 'top' | 'left' | 'right' | 'drawer' | 'none' = 'none';
      let filterHeightPx = 0;
      let filterWidthPx = 0;
      let wrapsMultipleRows = false;

      if (bestFilterEl && bestFilterControlCount > 0) {
        const rect = bestFilterEl.getBoundingClientRect();
        filterHeightPx = Math.round(rect.height);
        filterWidthPx = Math.round(rect.width);

        const cls = `${bestFilterEl.className || ''} ${bestFilterEl.id || ''}`.toLowerCase();
        if (/drawer|sheet|offcanvas/i.test(cls)) {
          filterPosition = 'drawer';
        } else if (rect.width <= vw * 0.34 && rect.height >= rect.width * 0.9 && rect.left < vw * 0.45) {
          filterPosition = 'left';
        } else if (rect.width <= vw * 0.34 && rect.height >= rect.width * 0.9 && rect.right > vw * 0.65) {
          filterPosition = 'right';
        } else {
          filterPosition = 'top';
        }

        if (filterPosition === 'top') {
          const controlNodes = Array.from(
            bestFilterEl.querySelectorAll('select, input, button')
          ).filter(isVisible);
          const rowTops: number[] = [];
          for (const node of controlNodes) {
            const cTop = Math.round((node as HTMLElement).getBoundingClientRect().top / 28) * 28;
            if (!rowTops.some((t) => Math.abs(t - cTop) <= 18)) {
              rowTops.push(cTop);
            }
          }
          wrapsMultipleRows = rowTops.length >= 2 && filterHeightPx > 105;
        }
      }

      const hasActiveFilterChips =
        document.querySelectorAll(
          '[class*="chip" i], [class*="active-filter" i], [class*="filter-tag" i], [data-active-filter]'
        ).length > 0;
      const allButtonTexts = Array.from(
        document.querySelectorAll('button, a, [role="button"], input[type="submit"], input[type="button"]')
      )
        .filter(isVisible)
        .map((el) => ((el as HTMLElement).innerText || el.getAttribute('aria-label') || (el as HTMLInputElement).value || '').trim());

      const hasClearFilters = allButtonTexts.some((t) =>
        /(limpiar filtros|borrar filtros|restablecer filtros|clear filters|reset filters|quitar filtros)/i.test(t)
      );

      // 3. Forms & Modal Forms geometry
      const forms = Array.from(document.querySelectorAll('form')).filter(isVisible);
      let maxFieldsInSingleForm = 0;
      let requiredFieldsCount = 0;
      let optionalFieldsCount = 0;
      let fieldsetCount = 0;
      let hasMultiColumnInputs = false;
      let formHeightToViewportRatio = 0;

      for (const form of forms) {
        const inputs = Array.from(form.querySelectorAll('input, select, textarea')).filter((inp) => {
          const t = (inp.getAttribute('type') || 'text').toLowerCase();
          return !['hidden', 'submit', 'button', 'reset', 'image'].includes(t) && isVisible(inp);
        });
        if (inputs.length > maxFieldsInSingleForm) {
          maxFieldsInSingleForm = inputs.length;
        }
        for (const inp of inputs) {
          if (inp.hasAttribute('required') || inp.getAttribute('aria-required') === 'true') {
            requiredFieldsCount++;
          } else {
            optionalFieldsCount++;
          }
        }
        fieldsetCount += form.querySelectorAll('fieldset, [role="group"], .form-section').length;

        const fRect = form.getBoundingClientRect();
        formHeightToViewportRatio = Math.max(
          formHeightToViewportRatio,
          Number((fRect.height / vh).toFixed(2))
        );

        // Detect multi-column input rows (>= 3 inputs sharing same Y band, or >= 3 rows of 2+ inputs)
        const rowsMap = new Map<number, number>();
        for (const inp of inputs) {
          const yBand = Math.round(inp.getBoundingClientRect().top / 20) * 20;
          rowsMap.set(yBand, (rowsMap.get(yBand) || 0) + 1);
        }
        const multiColRows = Array.from(rowsMap.values()).filter((cnt) => cnt >= 2);
        const tripleColRows = Array.from(rowsMap.values()).filter((cnt) => cnt >= 3);
        if (tripleColRows.length >= 1 || (inputs.length >= 8 && multiColRows.length >= 3)) {
          hasMultiColumnInputs = true;
        }
      }

      // Check modals / dialogs with forms or heavy internal scroll
      let modalFormFieldsCount = 0;
      let modalHasInternalScroll = false;
      const modalEls = Array.from(
        document.querySelectorAll('[role="dialog"], [role="alertdialog"], dialog, .modal')
      );
      for (const dlg of modalEls) {
        const fields = Array.from(dlg.querySelectorAll('input, select, textarea')).filter((inp) => {
          const t = (inp.getAttribute('type') || 'text').toLowerCase();
          return !['hidden', 'submit', 'button', 'reset', 'image'].includes(t);
        }).length;
        if (fields > modalFormFieldsCount) modalFormFieldsCount = fields;
        if (isVisible(dlg)) {
          const html = dlg as HTMLElement;
          if (html.scrollHeight > html.clientHeight * 1.25 && html.clientHeight > 120) {
            modalHasInternalScroll = true;
          }
        }
      }

      // 4. Wizard signals
      const bodyText = document.body.innerText || '';
      const hasStepControls = allButtonTexts.some((t) =>
        /\b(siguiente|continuar|paso siguiente|avanzar|next|continue)\b/i.test(t)
      );
      const hasBackStepControl = allButtonTexts.some((t) =>
        /\b(anterior|paso anterior|volver al paso|atr[aá]s|previous|prev|back)\b/i.test(t)
      );
      const hasProgressIndicator =
        document.querySelectorAll(
          '[role="progressbar"], [aria-current="step"], .stepper, .wizard-steps, .steps, [class*="stepper" i]'
        ).length > 0 || /\b(paso|step)\s+\d+\s*(de|of|\/)\s*\d+\b/i.test(bodyText);
      const hasReviewStep = /\b(revisar y confirmar|resumen final|confirmar datos|review and submit)\b/i.test(
        bodyText
      );
      const stepMatch = bodyText.match(/\b(?:paso|step)\s+\d+\s*(?:de|of|\/)\s*(\d+)\b/i);
      const stepNodes = document.querySelectorAll(
        '.stepper li, .wizard-steps li, .steps li, [class*="stepper" i] li, [data-step]'
      ).length;
      const detectedStepCount = Math.max(
        stepNodes,
        stepMatch ? Number(stepMatch[1]) || 0 : 0,
        hasStepControls ? 2 : 0
      );

      // 5. Data density
      const visibleTables = Array.from(document.querySelectorAll('table')).filter(isVisible);
      let maxTableColumns = 0;
      for (const tbl of visibleTables) {
        const cols = tbl.querySelectorAll('thead th').length || tbl.querySelectorAll('tr:first-child th, tr:first-child td').length;
        if (cols > maxTableColumns) maxTableColumns = cols;
      }

      const chartCount = Array.from(
        document.querySelectorAll('canvas, svg[class*="chart" i], [data-chart], [class*="chart-container" i]')
      ).filter(isVisible).length;

      const kpiCardCount = Array.from(
        document.querySelectorAll(
          '[class*="kpi" i], [class*="stat-card" i], [class*="metric-card" i], [data-kpi], [data-testid*="kpi" i]'
        )
      ).filter(isVisible).length;

      // 6. Visual Craft & Geometric Consistency telemetry
      const measureCanvas = document.createElement('canvas');
      const measureCtx = measureCanvas.getContext('2d');
      function measureTextPx(text: string, el: HTMLElement): number {
        const clean = text.replace(/\s+/g, ' ').trim();
        if (!clean) return 0;
        const st = window.getComputedStyle(el);
        if (measureCtx) {
          measureCtx.font = `${st.fontWeight || '400'} ${st.fontSize || '14px'} ${st.fontFamily || 'sans-serif'}`;
          return Math.round(measureCtx.measureText(clean).width);
        }
        return clean.length * 8;
      }

      function shortSelector(el: Element): string {
        const html = el as HTMLElement;
        const tag = html.tagName.toLowerCase();
        if (html.id) return `${tag}#${html.id}`;
        const cls = typeof html.className === 'string'
          ? html.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.')
          : '';
        return cls ? `${tag}.${cls}` : tag;
      }

      // 6a. Disproportionate dropdowns / selects
      const disproportionateDropdowns: Array<{
        label: string;
        selector: string;
        containerWidthPx: number;
        contentWidthPx: number;
        fillRatio: number;
      }> = [];
      const dropdownNodes = Array.from(
        document.querySelectorAll('select, [role="combobox"], button[aria-haspopup="listbox"], button[aria-haspopup="menu"], .dropdown-toggle')
      ).filter(isVisible);

      for (const node of dropdownNodes) {
        const html = node as HTMLElement;
        const rect = html.getBoundingClientRect();
        const widthPx = Math.round(rect.width);
        if (widthPx < 220) continue;

        let longestText = '';
        if (html.tagName === 'SELECT') {
          const opts = Array.from((html as HTMLSelectElement).options).map((o) => (o.text || '').trim());
          longestText = opts.reduce((a, b) => (b.length > a.length ? b : a), '');
        } else {
          longestText = (html.innerText || html.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
        }
        if (!longestText) continue;

        const textW = measureTextPx(longestText, html);
        // Account for padding + chevron (~48px)
        const contentWithChrome = textW + 48;
        const fillRatio = Number(Math.min(1, textW / Math.max(1, widthPx)).toFixed(2));
        const emptyVoidPx = widthPx - contentWithChrome;

        if (fillRatio < 0.34 && emptyVoidPx >= 130 && disproportionateDropdowns.length < 8) {
          disproportionateDropdowns.push({
            label: longestText.slice(0, 40),
            selector: shortSelector(html),
            containerWidthPx: widthPx,
            contentWidthPx: textW,
            fillRatio,
          });
        }
      }

      // 6a-bis. Internal optical spacing: icon/chevron cramped against border, asymmetric L/R padding, or cramped icon+label gap
      const crampedControlSpacing: Array<{
        issueType: 'icon-edge-cramped' | 'asymmetric-padding' | 'icon-label-cramped';
        label: string;
        selector: string;
        measuredPx: number;
        oppositePx?: number;
        detail: string;
      }> = [];

      function getTextNodeRect(container: HTMLElement): DOMRect | null {
        const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
          if ((node.textContent || '').trim().length > 0) {
            const range = document.createRange();
            range.selectNodeContents(node);
            const r = range.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) return r;
          }
        }
        return null;
      }

      const spacingCandidates = Array.from(
        document.querySelectorAll(
          'select, [role="combobox"], button, [role="button"], .dropdown-toggle, [class*="select" i], [class*="dropdown" i]'
        )
      ).filter(isVisible);

      for (const node of spacingCandidates) {
        if (crampedControlSpacing.length >= 8) break;
        const html = node as HTMLElement;
        const rect = html.getBoundingClientRect();
        if (rect.width < 48 || rect.height < 22 || rect.height > 84) continue;
        const st = window.getComputedStyle(html);
        const padLeft = Math.round(parseFloat(st.paddingLeft || '0') || 0);
        const padRight = Math.round(parseFloat(st.paddingRight || '0') || 0);
        const label = (html.innerText || html.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 32);

        // Native <select>: check right padding where the browser chevron sits vs left padding
        if (html.tagName === 'SELECT') {
          const optText =
            (html as HTMLSelectElement).selectedOptions?.[0]?.text?.trim() || label || 'select';
          if (padRight < 10) {
            crampedControlSpacing.push({
              issueType: 'icon-edge-cramped',
              label: optText.slice(0, 32),
              selector: shortSelector(html),
              measuredPx: padRight,
              oppositePx: padLeft,
              detail: `Select "${optText.slice(0, 26)}" tiene padding derecho muy apretado (${padRight}px vs ${padLeft}px a la izquierda), dejando el chevron pegado al borde.`,
            });
            continue;
          }
          if (padLeft >= 12 && padRight < padLeft - 5 && padRight < 14) {
            crampedControlSpacing.push({
              issueType: 'asymmetric-padding',
              label: optText.slice(0, 32),
              selector: shortSelector(html),
              measuredPx: padRight,
              oppositePx: padLeft,
              detail: `Select "${optText.slice(0, 26)}" presenta relleno asimétrico (${padLeft}px izq. vs ${padRight}px der.), aproximando demasiado el chevron al borde derecho.`,
            });
          }
          continue;
        }

        // Custom controls / buttons / dropdowns with an embedded icon (svg / i / img / chevron span)
        const iconEl = html.querySelector('svg, i, img, [class*="icon" i], [class*="chevron" i], [class*="caret" i]') as HTMLElement | null;
        if (!iconEl || !isVisible(iconEl)) continue;
        const iconRect = iconEl.getBoundingClientRect();
        if (iconRect.width <= 0 || iconRect.width > 40) continue;

        const textRect = getTextNodeRect(html);
        if (!textRect) continue;

        const iconOnRight = iconRect.left > textRect.left;
        const iconEdgeGap = Math.round(
          iconOnRight ? rect.right - iconRect.right : iconRect.left - rect.left
        );
        const textEdgeGap = Math.round(
          iconOnRight ? textRect.left - rect.left : rect.right - textRect.right
        );

        // 1. Icon/chevron cramped against the container border (< 10px) or markedly tighter than opposite edge
        if (iconEdgeGap < 9 || (textEdgeGap >= 12 && iconEdgeGap < textEdgeGap - 5 && iconEdgeGap < 12)) {
          crampedControlSpacing.push({
            issueType: iconEdgeGap < 9 ? 'icon-edge-cramped' : 'asymmetric-padding',
            label: label || html.tagName.toLowerCase(),
            selector: shortSelector(html),
            measuredPx: Math.max(0, iconEdgeGap),
            oppositePx: Math.max(0, textEdgeGap),
            detail: `En "${label || shortSelector(html)}" el ícono/chevron está a solo ${Math.max(0, iconEdgeGap)}px del borde ${iconOnRight ? 'derecho' : 'izquierdo'} (mientras el lado opuesto tiene ${Math.max(0, textEdgeGap)}px).`,
          });
          continue;
        }

        // 2. Icon + label glued together (gap < 6px when adjacent, not pushed apart by justify-between)
        const iconTextGap = Math.round(
          iconOnRight ? iconRect.left - textRect.right : textRect.left - iconRect.right
        );
        if (iconTextGap >= -2 && iconTextGap < 6) {
          crampedControlSpacing.push({
            issueType: 'icon-label-cramped',
            label: label || html.tagName.toLowerCase(),
            selector: shortSelector(html),
            measuredPx: Math.max(0, iconTextGap),
            detail: `En "${label || shortSelector(html)}" la separación entre ícono y texto es de solo ${Math.max(0, iconTextGap)}px (mínimo recomendado: 6–8px).`,
          });
        }
      }

      // 6b. Peer alignment (same-row toolbar/filter+search controls, sibling buttons, and KPI cards)
      const misalignedPeerGroups: Array<{
        groupType: 'toolbar-controls' | 'kpi-cards' | 'sibling-buttons';
        sampleLabels: string[];
        verticalOffsetPx: number;
        heightDeltaPx: number;
        detail: string;
      }> = [];

      // Check sibling button rows (headers / toolbars / action bars)
      const toolbarParents = Array.from(
        document.querySelectorAll('header, [role="toolbar"], .toolbar, .actions, [class*="filter-bar" i], [class*="filters-row" i], [class*="header-actions" i]')
      ).filter(isVisible);

      for (const parent of toolbarParents) {
        const peers = Array.from(
          parent.querySelectorAll(':scope > button, :scope > a.btn, :scope > div > button, :scope > input, :scope > select, :scope > [class*="search" i] input, :scope > [class*="filter" i]')
        ).filter((el) => {
          if (!isVisible(el)) return false;
          const r = (el as HTMLElement).getBoundingClientRect();
          return r.width >= 40 && r.height >= 24 && r.height <= 90;
        });
        if (peers.length < 2) continue;

        // Compare peers sharing roughly the same horizontal band (within 48px vertically, distinct X)
        for (let i = 0; i < Math.min(peers.length, 8); i++) {
          const aEl = peers[i] as HTMLElement;
          const aRect = aEl.getBoundingClientRect();
          const aCenterY = aRect.top + aRect.height / 2;

          for (let j = i + 1; j < Math.min(peers.length, 8); j++) {
            const bEl = peers[j] as HTMLElement;
            if (aEl.contains(bEl) || bEl.contains(aEl)) continue;
            const bRect = bEl.getBoundingClientRect();
            const bCenterY = bRect.top + bRect.height / 2;

            const horizSeparated = aRect.right <= bRect.left + 4 || bRect.right <= aRect.left + 4;
            const sameBand = Math.abs(aCenterY - bCenterY) < 48;
            if (!horizSeparated || !sameBand) continue;

            const vOffset = Math.round(Math.abs(aCenterY - bCenterY));
            const hDelta = Math.round(Math.abs(aRect.height - bRect.height));
            if (vOffset > 6 || hDelta >= 8) {
              const aLabel = (aEl.innerText || aEl.getAttribute('placeholder') || aEl.getAttribute('aria-label') || aEl.tagName).trim().slice(0, 28);
              const bLabel = (bEl.innerText || bEl.getAttribute('placeholder') || bEl.getAttribute('aria-label') || bEl.tagName).trim().slice(0, 28);
              if (misalignedPeerGroups.length < 6) {
                misalignedPeerGroups.push({
                  groupType:
                    aEl.tagName === 'BUTTON' && bEl.tagName === 'BUTTON'
                      ? 'sibling-buttons'
                      : 'toolbar-controls',
                  sampleLabels: [aLabel, bLabel],
                  verticalOffsetPx: vOffset,
                  heightDeltaPx: hDelta,
                  detail: `"${aLabel}" y "${bLabel}" en la misma barra presentan desfase vertical de ${vOffset}px y diferencia de altura de ${hDelta}px.`,
                });
              }
              break;
            }
          }
        }
      }

      // Check sibling KPI cards in the same horizontal row (card height & multi-line primary value wrap mismatch)
      const kpiCards = Array.from(
        document.querySelectorAll(
          '[class*="kpi" i], [class*="stat-card" i], [class*="metric-card" i], [data-kpi], [data-testid*="kpi" i]'
        )
      ).filter((el) => {
        if (!isVisible(el)) return false;
        const r = (el as HTMLElement).getBoundingClientRect();
        return r.width >= 100 && r.height >= 60;
      }) as HTMLElement[];

      if (kpiCards.length >= 2) {
        const firstTop = kpiCards[0].getBoundingClientRect().top;
        const rowKpis = kpiCards.filter((c) => Math.abs(c.getBoundingClientRect().top - firstTop) <= 14);
        if (rowKpis.length >= 2) {
          const cardHeights = rowKpis.map((c) => Math.round(c.getBoundingClientRect().height));
          const hDelta = Math.max(...cardHeights) - Math.min(...cardHeights);

          // Inspect primary large numeric/value element inside each KPI card to detect uneven line-wrapping
          const valueHeights: Array<{ label: string; valueText: string; valueH: number; lines: number }> = [];
          for (const card of rowKpis) {
            const candidates = Array.from(card.querySelectorAll('*')).filter((child) => {
              if (!isVisible(child)) return false;
              const txt = (child as HTMLElement).innerText?.trim() || '';
              if (!txt || txt.length > 36 || child.children.length > 1) return false;
              const fs = parseFloat(window.getComputedStyle(child as HTMLElement).fontSize || '14');
              return fs >= 20;
            }) as HTMLElement[];
            if (candidates.length > 0) {
              candidates.sort(
                (a, b) =>
                  parseFloat(window.getComputedStyle(b).fontSize || '0') -
                  parseFloat(window.getComputedStyle(a).fontSize || '0')
              );
              const valEl = candidates[0];
              const vStyle = window.getComputedStyle(valEl);
              const lh = parseFloat(vStyle.lineHeight) || parseFloat(vStyle.fontSize) * 1.2 || 28;
              const vH = Math.round(valEl.getBoundingClientRect().height);
              const estLines = Math.max(1, Math.round(vH / Math.max(12, lh)));
              const cardTitle = (card.innerText || '').split('\n')[0]?.trim().slice(0, 26) || 'KPI';
              valueHeights.push({
                label: cardTitle,
                valueText: (valEl.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 24),
                valueH: vH,
                lines: estLines,
              });
            }
          }

          const singleLineCards = valueHeights.filter((v) => v.lines === 1);
          const wrappedCards = valueHeights.filter((v) => v.lines >= 2);

          if (hDelta >= 8 || (singleLineCards.length >= 1 && wrappedCards.length >= 1)) {
            misalignedPeerGroups.push({
              groupType: 'kpi-cards',
              sampleLabels: wrappedCards.length > 0
                ? wrappedCards.map((w) => `${w.label} ("${w.valueText}")`)
                : rowKpis.slice(0, 3).map((c) => (c.innerText || '').split('\n')[0]?.trim().slice(0, 24) || 'KPI'),
              verticalOffsetPx: wrappedCards.length > 0
                ? Math.max(...wrappedCards.map((w) => w.valueH)) - Math.min(...singleLineCards.map((s) => s.valueH))
                : 0,
              heightDeltaPx: hDelta,
              detail:
                wrappedCards.length > 0
                  ? `${wrappedCards.length} tarjeta(s) KPI rompen su valor principal en 2+ líneas (${wrappedCards.map((w) => `"${w.valueText}"`).join(', ')}) mientras ${singleLineCards.length} hermana(s) quedan en 1 línea, desalineando las líneas base internas.`
                  : `${rowKpis.length} tarjetas KPI en la misma fila tienen alturas desiguales (diferencia de ${hDelta}px).`,
            });
          }
        }
      }

      // 6c. Text truncation detection (scrollWidth > clientWidth or line-clamp clipping)
      const truncatedElements: Array<{
        context: 'table-cell' | 'button-tab' | 'heading-title' | 'label-badge';
        text: string;
        selector: string;
        hasTooltip: boolean;
        overflowPx: number;
      }> = [];

      const truncCandidates = Array.from(
        document.querySelectorAll(
          'td, th, td *, button, [role="tab"], nav a, h1, h2, h3, [class*="badge" i], [class*="chip" i]'
        )
      ).filter(isVisible);

      const seenTruncTexts = new Set<string>();
      for (const node of truncCandidates) {
        if (truncatedElements.length >= 10) break;
        const html = node as HTMLElement;
        const txt = (html.innerText || '').replace(/\s+/g, ' ').trim();
        if (!txt || txt.length < 4 || seenTruncTexts.has(txt)) continue;
        // Skip wrapper containers that have multiple distinct child blocks
        if (html.children.length > 2) continue;

        const st = window.getComputedStyle(html);
        const clipsX =
          (st.overflowX === 'hidden' || st.overflow === 'hidden' || st.textOverflow === 'ellipsis') &&
          html.clientWidth > 16 &&
          html.scrollWidth > html.clientWidth + 2;
        const clipsY =
          (st.overflowY === 'hidden' || st.webkitLineClamp !== 'none') &&
          html.clientHeight > 12 &&
          html.scrollHeight > html.clientHeight + 4;

        if (!clipsX && !clipsY) continue;
        seenTruncTexts.add(txt);

        const tag = html.tagName.toLowerCase();
        let context: 'table-cell' | 'button-tab' | 'heading-title' | 'label-badge' = 'label-badge';
        if (tag === 'td' || tag === 'th' || html.closest('td, th')) {
          context = 'table-cell';
        } else if (tag === 'button' || html.getAttribute('role') === 'tab' || html.closest('nav')) {
          context = 'button-tab';
        } else if (/^h[1-6]$/.test(tag)) {
          context = 'heading-title';
        }

        const hasTooltip = Boolean(
          html.getAttribute('title') ||
            html.closest('[title]') ||
            html.getAttribute('aria-describedby')
        );
        const overflowPx = clipsX
          ? Math.round(html.scrollWidth - html.clientWidth)
          : Math.round(html.scrollHeight - html.clientHeight);

        truncatedElements.push({
          context,
          text: txt.slice(0, 60),
          selector: shortSelector(html),
          hasTooltip,
          overflowPx,
        });
      }

      // 6d. Control style geometry samples (for intra-view and cross-view variant identity & family coherence)
      const controlStyleSamples: Array<{
        role: 'button' | 'input-select' | 'badge' | 'tab' | 'header';
        normalizedLabel: string;
        selector: string;
        heightPx: number;
        borderRadiusPx: number;
        radiusShape: 'square' | 'rounded' | 'pill';
        fontSizePx: number;
        fontWeight: string;
        paddingX: number;
        backgroundColor: string;
        borderColor: string;
        textColor: string;
      }> = [];

      const styleTargets: Array<{ el: Element; role: 'button' | 'input-select' | 'badge' | 'tab' | 'header' }> = [
        ...Array.from(document.querySelectorAll('button:not([role="tab"]), [role="button"]:not([role="tab"])')).map((el) => ({
          el,
          role: 'button' as const,
        })),
        ...Array.from(document.querySelectorAll('select, input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"])')).map((el) => ({
          el,
          role: 'input-select' as const,
        })),
        ...Array.from(document.querySelectorAll('[class*="badge" i], [class*="pill" i], [class*="status-tag" i]')).map((el) => ({
          el,
          role: 'badge' as const,
        })),
        ...Array.from(document.querySelectorAll('[role="tab"]')).map((el) => ({
          el,
          role: 'tab' as const,
        })),
        ...Array.from(document.querySelectorAll('header')).slice(0, 1).map((el) => ({
          el,
          role: 'header' as const,
        })),
      ];

      for (const item of styleTargets) {
        if (controlStyleSamples.length >= 50) break;
        if (!isVisible(item.el)) continue;
        const html = item.el as HTMLElement;
        const rect = html.getBoundingClientRect();
        if (item.role !== 'header' && (rect.width < 28 || rect.height < 18 || rect.height > 88)) continue;
        if (item.role === 'header' && (rect.height < 32 || rect.height > 200)) continue;

        const st = window.getComputedStyle(html);
        // Skip transparent unstyled icon-only text links masquerading as buttons unless bordered/filled
        const hasBg = st.backgroundColor !== 'rgba(0, 0, 0, 0)' && st.backgroundColor !== 'transparent';
        const hasBorder = parseFloat(st.borderTopWidth || '0') > 0 && st.borderTopStyle !== 'none';
        if (item.role === 'button' && !hasBg && !hasBorder) continue;

        const rawLabel =
          item.role === 'header'
            ? 'header'
            : (html.innerText || html.getAttribute('aria-label') || html.getAttribute('placeholder') || html.getAttribute('name') || '')
                .replace(/\s+/g, ' ')
                .trim()
                .toLowerCase()
                .slice(0, 32);
        if (!rawLabel) continue;

        const hPx = Math.round(rect.height);
        const rawRadius = parseFloat(st.borderTopLeftRadius || '0') || 0;
        const effectiveRadius = Math.min(Math.round(rawRadius), Math.round(hPx / 2));
        const radiusShape: 'square' | 'rounded' | 'pill' =
          effectiveRadius <= 4
            ? 'square'
            : effectiveRadius >= Math.min(18, Math.round(hPx * 0.42))
            ? 'pill'
            : 'rounded';

        const fontSizePx = Math.round(parseFloat(st.fontSize || '14') || 14);
        const paddingX = Math.round(
          (parseFloat(st.paddingLeft || '0') || 0) + (parseFloat(st.paddingRight || '0') || 0)
        );

        controlStyleSamples.push({
          role: item.role,
          normalizedLabel: rawLabel,
          selector: shortSelector(html),
          heightPx: hPx,
          borderRadiusPx: Math.round(rawRadius),
          radiusShape,
          fontSizePx,
          fontWeight: String(st.fontWeight || '400'),
          paddingX,
          backgroundColor: st.backgroundColor || '',
          borderColor: hasBorder ? st.borderTopColor || '' : 'none',
          textColor: st.color || '',
        });
      }

      return {
        filterLayout: {
          position: filterPosition,
          filterCount: bestFilterControlCount,
          heightPx: filterHeightPx,
          widthPx: filterWidthPx,
          wrapsMultipleRows,
          hasActiveFilterChips,
          hasClearFilters,
        },
        navigationLayout: {
          hasLeftSidebar,
          leftSidebarWidthPx,
          topNavItemCount,
          hasDoubleSidebar,
          mainContentWidthRatio,
        },
        formComplexity: {
          formCount: forms.length,
          maxFieldsInSingleForm,
          requiredFieldsCount,
          optionalFieldsCount,
          fieldsetCount,
          hasMultiColumnInputs,
          formHeightToViewportRatio,
          modalFormFieldsCount,
          modalHasInternalScroll,
          hasStepControls,
          hasBackStepControl,
          hasProgressIndicator,
          hasReviewStep,
          detectedStepCount,
        },
        dataDensity: {
          tableCount: visibleTables.length,
          maxTableColumns,
          chartCount,
          kpiCardCount,
        },
        visualCraft: {
          disproportionateDropdowns,
          crampedControlSpacing,
          misalignedPeerGroups,
          truncatedElements,
          controlStyleSamples,
        },
      };
    });

    const archetype = inferViewArchetype({
      viewId: routePath,
      titleOrPath: url,
      hasStepControls: raw.formComplexity.hasStepControls,
      hasProgressIndicator: raw.formComplexity.hasProgressIndicator,
      maxFieldsInSingleForm: raw.formComplexity.maxFieldsInSingleForm,
      chartCount: raw.dataDensity.chartCount,
      kpiCardCount: raw.dataDensity.kpiCardCount,
      tableCount: raw.dataDensity.tableCount,
      filterCount: raw.filterLayout.filterCount,
    });

    return {
      viewId: routePath,
      url,
      archetype,
      ...raw,
    };
  } catch {
    return undefined;
  }
}
