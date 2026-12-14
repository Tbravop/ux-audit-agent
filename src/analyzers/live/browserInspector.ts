import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { enrichFindingMetadata } from '../../agent/scoringEngine.js';
import type {
  AccessibilityTreeSummary,
  CardSortItem,
  ChartAuditSummary,
  ComponentTypeId,
  LiveFlowSummary,
  LiveViewCapture,
  NavLinkItem,
  TaxonomyLabel,
  UxFinding,
} from '../../types/audit.js';
import type { ProjectComponentOverrides } from '../components/componentContracts.js';
import { auditLiveComponents } from '../components/componentLiveAuditor.js';
import { collectLiveLayoutTelemetry } from '../decisions/liveLayoutTelemetry.js';
import { normalizeHrefTarget, normalizePathLike } from '../static/fileScanner.js';
import { exploreLiveFlows } from './liveFlowExplorer.js';
import { resolveExistingSessionPath } from './sessionAuth.js';
import { simulateLoadingAndErrorStates } from './stateSimulator.js';

export interface LiveInspectionOptions {
  headed?: boolean;
  slowMo?: number;
  storageStatePath?: string;
  exploreFlows?: boolean;
  componentFilter?: ComponentTypeId[];
  componentOverrides?: ProjectComponentOverrides;
  onProgress?: (message: string) => void;
}

export interface LiveInspectionResult {
  captures: LiveViewCapture[];
  labels: TaxonomyLabel[];
  cards: CardSortItem[];
  findings: UxFinding[];
  sessionUsed?: string;
}

function slugifyRoute(routePath: string): string {
  return routePath.replace(/[^a-z0-9]/gi, '_').replace(/^_+|_+$/g, '') || 'home';
}

export async function inspectLiveSite(
  entryUrl: string,
  outputDir: string,
  maxPages = 25,
  seedRoutes: string[] = [],
  options: LiveInspectionOptions = {}
): Promise<LiveInspectionResult> {
  const screenshotsDir = path.join(outputDir, 'screenshots');
  await fs.mkdir(screenshotsDir, { recursive: true });

  const headed = Boolean(options.headed);
  const slowMo =
    typeof options.slowMo === 'number' && options.slowMo > 0
      ? options.slowMo
      : headed
      ? 180
      : 0;
  const exploreFlowsEnabled = options.exploreFlows ?? headed;
  const emit = (msg: string) => options.onProgress?.(msg);

  const resolvedSession = await resolveExistingSessionPath(
    entryUrl,
    options.storageStatePath
  );
  if (resolvedSession) {
    emit(`Sesión autenticada cargada: ${resolvedSession}`);
  }

  const baseUrl = new URL(entryUrl);
  const visited = new Set<string>();
  const queue: string[] = [baseUrl.toString()];

  // Pre-seed queue with discovered or user-specified SPA routes
  for (const rawRoute of seedRoutes) {
    const trimmed = rawRoute.trim();
    if (!trimmed || trimmed.includes('*') || trimmed.includes(':')) continue;
    try {
      const targetUrl = new URL(trimmed.startsWith('/') ? trimmed : `/${trimmed}`, baseUrl.origin).toString();
      if (!queue.includes(targetUrl)) {
        queue.push(targetUrl);
      }
    } catch {
      // Ignore malformed seed route
    }
  }

  const captures: LiveViewCapture[] = [];
  const labels: TaxonomyLabel[] = [];
  const cards: CardSortItem[] = [];
  const findings: UxFinding[] = [];

  emit(
    `Iniciando Chromium en modo ${headed ? 'VISIBLE (tiempo real)' : 'headless'}${slowMo > 0 ? ` · slowMo ${slowMo}ms` : ''}${exploreFlowsEnabled ? ' · exploración interactiva activa' : ''}...`
  );
  const browser = await chromium.launch({
    headless: !headed,
    ...(slowMo > 0 ? { slowMo } : {}),
  });

  try {
    while (queue.length > 0 && visited.size < maxPages) {
      const currentUrl = queue.shift()!;
      const parsed = new URL(currentUrl);
      const routePath = normalizePathLike(parsed.pathname);

      if (visited.has(routePath)) continue;
      visited.add(routePath);
      emit(`Navegando a ${routePath} (${currentUrl}) [${visited.size}/${maxPages}]...`);

      const slug = slugifyRoute(routePath);
      const consoleErrors: string[] = [];

      // Desktop inspection
      const desktopCtx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        ...(resolvedSession ? { storageState: resolvedSession } : {}),
      });
      const page = await desktopCtx.newPage();

      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });
      page.on('pageerror', (err) => {
        consoleErrors.push(err.message);
      });

      let sawDataRequests = false;
      page.on('request', (req) => {
        const rt = req.resourceType();
        if (rt === 'fetch' || rt === 'xhr' || /\.json(\?|$)/i.test(req.url())) {
          sawDataRequests = true;
        }
      });

      try {
        await page.goto(currentUrl, { waitUntil: 'networkidle', timeout: 20000 }).catch(async () => {
          await page.goto(currentUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
        });
        await page.waitForTimeout(350);

        const desktopShot = path.join(screenshotsDir, `desktop-${slug}.png`);
        await page.screenshot({ path: desktopShot, fullPage: true });

        const domData = await page.evaluate(() => {
          function parseRgb(color: string): [number, number, number, number] | null {
            const match = color.match(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)/);
            if (!match) return null;
            return [
              Number(match[1]),
              Number(match[2]),
              Number(match[3]),
              match[4] !== undefined ? Number(match[4]) : 1,
            ];
          }

          function luminance(r: number, g: number, b: number): number {
            const [rs, gs, bs] = [r, g, b].map((c) => {
              const s = c / 255;
              return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
            });
            return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
          }

          function contrastRatioRaw(
            fg: [number, number, number],
            bg: [number, number, number]
          ): number {
            const l1 = luminance(fg[0], fg[1], fg[2]);
            const l2 = luminance(bg[0], bg[1], bg[2]);
            const lighter = Math.max(l1, l2);
            const darker = Math.min(l1, l2);
            return (lighter + 0.05) / (darker + 0.05);
          }

          function getEffectiveBackground(el: HTMLElement): [number, number, number] {
            let curr: HTMLElement | null = el;
            while (curr) {
              const bg = parseRgb(window.getComputedStyle(curr).backgroundColor);
              if (bg && bg[3] > 0.1) {
                return [bg[0], bg[1], bg[2]];
              }
              curr = curr.parentElement;
            }
            return [255, 255, 255];
          }

          const title = document.title || document.querySelector('h1')?.textContent?.trim() || '';
          const hasBreadcrumb = Boolean(
            document.querySelector(
              '[aria-label*="breadcrumb" i], [aria-label*="miga" i], .breadcrumb, .breadcrumbs'
            )
          );
          const hasMainLandmark = Boolean(document.querySelector('main, [role="main"]'));
          const hasNavLandmark = Boolean(document.querySelector('nav, [role="navigation"]'));
          const hasCurrentNavIndicator = Boolean(
            document.querySelector(
              'nav [aria-current="page"], nav [aria-current="true"], nav .active, nav .is-active, nav .current'
            )
          );

          const headings = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6')).map((h) => ({
            level: Number(h.tagName.slice(1)),
            text: (h.textContent || '').replace(/\s+/g, ' ').trim(),
          }));

          const rawLinks = Array.from(document.querySelectorAll('a[href]')).map((a) => {
            const anchor = a as HTMLAnchorElement;
            let context: 'nav' | 'header' | 'footer' | 'breadcrumb' | 'body' | 'tab' = 'body';
            if (anchor.closest('[aria-label*="breadcrumb" i], .breadcrumb')) {
              context = 'breadcrumb';
            } else if (anchor.closest('nav')) {
              context = 'nav';
            } else if (anchor.closest('header')) {
              context = 'header';
            } else if (anchor.closest('footer')) {
              context = 'footer';
            } else if (anchor.getAttribute('role') === 'tab') {
              context = 'tab';
            }
            return {
              label:
                (anchor.textContent || '').replace(/\s+/g, ' ').trim() ||
                anchor.getAttribute('aria-label') ||
                '',
              href: anchor.getAttribute('href') || '',
              resolvedHref: anchor.href,
              context,
            };
          });

          // Contrast + Typography floor (< 12px) check on visible text elements
          const contrastWarnings: Array<{
            selector: string;
            text: string;
            ratio: number;
            foreground: string;
            background: string;
          }> = [];
          const tinyTextWarnings: Array<{
            selector: string;
            text: string;
            fontSizePx: number;
          }> = [];

          const textEls = Array.from(
            document.querySelectorAll('p, a, button, label, h1, h2, h3, span, li, small')
          ).slice(0, 70);

          for (const node of textEls) {
            const el = node as HTMLElement;
            const text = (el.innerText || '').replace(/\s+/g, ' ').trim();
            if (!text || text.length > 80) continue;
            const style = window.getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
              continue;
            }
            const rect = el.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) continue;

            const selectorLabel =
              el.tagName.toLowerCase() +
              (el.id ? `#${el.id}` : el.className ? `.${String(el.className).split(' ')[0]}` : '');

            const fontSize = parseFloat(style.fontSize) || 16;
            if (fontSize < 12 && tinyTextWarnings.length < 6) {
              tinyTextWarnings.push({
                selector: selectorLabel,
                text: text.slice(0, 40),
                fontSizePx: Number(fontSize.toFixed(1)),
              });
            }

            const fg = parseRgb(style.color);
            if (!fg) continue;
            const bg = getEffectiveBackground(el);
            const rawRatio = contrastRatioRaw([fg[0], fg[1], fg[2]], bg);
            const fontWeight = parseInt(style.fontWeight, 10) || 400;
            const isLargeText = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
            const threshold = isLargeText ? 3.0 : 4.5;

            // Compare unrounded ratio (AntiSlop Human: 4.498 rounds to 4.50 but still fails 4.5)
            if (rawRatio < threshold && contrastWarnings.length < 8) {
              contrastWarnings.push({
                selector: selectorLabel,
                text: text.slice(0, 45),
                ratio: Number(rawRatio.toFixed(2)),
                foreground: `rgb(${fg[0]}, ${fg[1]}, ${fg[2]})`,
                background: `rgb(${bg[0]}, ${bg[1]}, ${bg[2]})`,
              });
            }
          }

          // Affordance check: enabled interactive controls without cursor: pointer
          let missingPointerCursorCount = 0;
          const interactiveControls = Array.from(
            document.querySelectorAll('button:not([disabled]), a[href], select:not([disabled]), [role="button"]')
          ).slice(0, 50);
          for (const node of interactiveControls) {
            const el = node as HTMLElement;
            const rect = el.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) continue;
            const style = window.getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden') continue;
            if (style.cursor !== 'pointer') {
              missingPointerCursorCount++;
            }
          }

          // Color-only links inside body text (WCAG 1.4.1: links without underline/border need >= 3:1 vs surrounding text)
          let colorOnlyLinksCount = 0;
          const paragraphLinks = Array.from(document.querySelectorAll('p a[href], li a[href]')).slice(0, 30);
          for (const node of paragraphLinks) {
            const linkEl = node as HTMLElement;
            const parent = linkEl.parentElement;
            if (!parent) continue;
            const linkStyle = window.getComputedStyle(linkEl);
            if (linkStyle.display === 'none' || linkStyle.visibility === 'hidden') continue;
            const hasNonColorCue =
              linkStyle.textDecorationLine.includes('underline') ||
              parseFloat(linkStyle.borderBottomWidth || '0') > 0 ||
              linkStyle.fontWeight !== window.getComputedStyle(parent).fontWeight;
            if (hasNonColorCue) continue;
            const linkFg = parseRgb(linkStyle.color);
            const parentFg = parseRgb(window.getComputedStyle(parent).color);
            if (linkFg && parentFg) {
              const linkVsText = contrastRatioRaw(
                [linkFg[0], linkFg[1], linkFg[2]],
                [parentFg[0], parentFg[1], parentFg[2]]
              );
              if (linkVsText < 3.0) {
                colorOnlyLinksCount++;
              }
            }
          }

          // Accessibility tree programmatic audit: role + accessible name + dynamic state
          const interactiveA11yNodes = Array.from(
            document.querySelectorAll(
              'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="link"], [role="tab"], [role="switch"], [role="checkbox"], [role="combobox"]'
            )
          ).slice(0, 120);
          let interactiveNodesTotal = 0;
          const namelessControlSamples: string[] = [];
          const missingDynamicStateSamples: string[] = [];

          for (const node of interactiveA11yNodes) {
            const el = node as HTMLElement;
            const style = window.getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
            const rect = el.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) continue;
            interactiveNodesTotal++;

            const tag = el.tagName.toLowerCase();
            const role = el.getAttribute('role') || tag;
            const selectorLabel =
              tag + (el.id ? `#${el.id}` : el.className ? `.${String(el.className).split(' ')[0]}` : '');

            const ariaLabel = (el.getAttribute('aria-label') || '').trim();
            const labelledBy = (el.getAttribute('aria-labelledby') || '').trim();
            const textContent = (el.innerText || el.getAttribute('value') || '').replace(/\s+/g, ' ').trim();
            const titleAttr = (el.getAttribute('title') || '').trim();
            const imgAlt = el.querySelector('img[alt]')?.getAttribute('alt')?.trim() || '';
            const associatedLabel =
              el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent?.trim() || '' : '';
            const wrappingLabel = el.closest('label')?.textContent?.replace(/\s+/g, ' ').trim() || '';

            const accessibleName =
              ariaLabel || labelledBy || textContent || associatedLabel || wrappingLabel || imgAlt || titleAttr;

            if (!accessibleName && namelessControlSamples.length < 8) {
              namelessControlSamples.push(`${role} (${selectorLabel})`);
            }

            const isDynamicTrigger =
              el.hasAttribute('aria-controls') ||
              el.hasAttribute('data-toggle') ||
              el.hasAttribute('data-bs-toggle') ||
              role === 'tab' ||
              role === 'switch' ||
              /dropdown|accordion|collapse|toggle/i.test(String(el.className || ''));
            const hasDynamicState =
              el.hasAttribute('aria-expanded') ||
              el.hasAttribute('aria-pressed') ||
              el.hasAttribute('aria-selected') ||
              el.hasAttribute('aria-checked');

            if (isDynamicTrigger && !hasDynamicState && missingDynamicStateSamples.length < 8) {
              missingDynamicStateSamples.push(`${accessibleName || selectorLabel} [${role}]`);
            }
          }

          // Live Data Visualization / Chart audit
          const chartNodes = Array.from(
            document.querySelectorAll(
              'canvas, svg[class*="chart" i], .recharts-wrapper, .chart-container, [data-chart]'
            )
          ).slice(0, 20);
          let chartsWithoutAccessibleName = 0;
          let crowdedPieChartsCount = 0;
          const chartSamples: string[] = [];

          for (const node of chartNodes) {
            const el = node as HTMLElement;
            const rect = el.getBoundingClientRect();
            if (rect.width < 40 || rect.height < 40) continue;
            const hasName =
              Boolean(el.getAttribute('aria-label')) ||
              Boolean(el.getAttribute('aria-labelledby')) ||
              Boolean(el.querySelector('title, desc')) ||
              Boolean(el.closest('figure')?.querySelector('figcaption')) ||
              Boolean(el.parentElement?.querySelector('table'));
            if (!hasName) {
              chartsWithoutAccessibleName++;
              if (chartSamples.length < 5) {
                chartSamples.push(el.tagName.toLowerCase() + (el.id ? `#${el.id}` : ''));
              }
            }
            const pieSlices = el.querySelectorAll('.recharts-pie-sector, path[class*="slice" i], path[class*="pie" i]');
            if (pieSlices.length > 7) {
              crowdedPieChartsCount++;
            }
          }

          return {
            title,
            hasBreadcrumb,
            hasMainLandmark,
            hasNavLandmark,
            hasCurrentNavIndicator,
            headings,
            rawLinks,
            contrastWarnings,
            tinyTextWarnings,
            missingPointerCursorCount,
            colorOnlyLinksCount,
            accessibilityTreeBase: {
              interactiveNodesTotal,
              namelessControlsCount: namelessControlSamples.length,
              namelessControlSamples,
              missingDynamicStateCount: missingDynamicStateSamples.length,
              missingDynamicStateSamples,
            },
            chartAudit: {
              chartsDetected: chartNodes.length,
              chartsWithoutAccessibleName,
              crowdedPieChartsCount,
              samples: chartSamples,
            },
          };
        });

        // Capture real Playwright ARIA accessibility tree snapshot excerpt
        let ariaSnapshotExcerpt: string | undefined;
        try {
          const snap = await page.locator('body').ariaSnapshot({ timeout: 4000 });
          if (snap) {
            ariaSnapshotExcerpt = snap.slice(0, 1400);
          }
        } catch {
          // Ignore if ariaSnapshot is unavailable on a view
        }
        const accessibilityTreeSummary: AccessibilityTreeSummary = {
          ...domData.accessibilityTreeBase,
          ariaSnapshotExcerpt,
        };
        const chartAudit: ChartAuditSummary = domData.chartAudit;

        // Mobile viewport capture & touch target check
        emit(`[${routePath}] Inspeccionando viewport móvil (390×844) y áreas táctiles...`);
        const mobileCtx = await browser.newContext({
          viewport: { width: 390, height: 844 },
          isMobile: true,
          ...(resolvedSession ? { storageState: resolvedSession } : {}),
        });
        const mobilePage = await mobileCtx.newPage();
        let mobileShot: string | undefined;
        let smallTouchTargets: LiveViewCapture['smallTouchTargets'] = [];
        let horizontalOverflowPx = 0;
        let crowdedTouchTargetsCount = 0;
        let blockingMobileModalsCount = 0;
        let mobileWrappedControlsList: Array<{
          label: string;
          selector: string;
          lines: number;
          viewport: string;
        }> = [];

        try {
          await mobilePage.goto(currentUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
          await mobilePage.waitForTimeout(300);
          mobileShot = path.join(screenshotsDir, `mobile-${slug}.png`);
          await mobilePage.screenshot({ path: mobileShot, fullPage: false });

          const mobileMetrics = await mobilePage.evaluate(() => {
            const overflowPx = Math.max(
              0,
              Math.round(document.documentElement.scrollWidth - window.innerWidth)
            );
            const results: Array<{
              selector: string;
              text: string;
              width: number;
              height: number;
            }> = [];
            const interactiveRects: DOMRect[] = [];
            const interactive = Array.from(
              document.querySelectorAll('a, button, input[type="submit"], select, [role="button"]')
            );
            for (const node of interactive) {
              const el = node as HTMLElement;
              const style = window.getComputedStyle(el);
              if (style.display === 'none' || style.visibility === 'hidden') continue;
              const rect = el.getBoundingClientRect();
              if (rect.width === 0 || rect.height === 0) continue;
              interactiveRects.push(rect);
              if ((rect.width < 44 || rect.height < 44) && results.length < 8) {
                results.push({
                  selector:
                    el.tagName.toLowerCase() + (el.id ? `#${el.id}` : ''),
                  text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 35),
                  width: Math.round(rect.width),
                  height: Math.round(rect.height),
                });
              }
            }

            // Detect crowded touch targets (adjacent controls with < 4px gap) — AntiSlop LayoutMobile
            let crowded = 0;
            for (let i = 0; i < Math.min(interactiveRects.length, 40); i++) {
              const a = interactiveRects[i];
              for (let j = i + 1; j < Math.min(interactiveRects.length, 40); j++) {
                const b = interactiveRects[j];
                const horizGap = Math.max(0, Math.max(b.left - a.right, a.left - b.right));
                const vertGap = Math.max(0, Math.max(b.top - a.bottom, a.top - b.bottom));
                const distance = Math.hypot(horizGap, vertGap);
                if (distance > 0 && distance < 4) {
                  crowded++;
                  break;
                }
              }
            }

            // Detect blocking/overflowing modals in mobile viewport
            let blockingModals = 0;
            const modals = Array.from(document.querySelectorAll('[role="dialog"], [role="alertdialog"], dialog[open], .modal.show, .modal.open'));
            for (const m of modals) {
              const el = m as HTMLElement;
              const style = window.getComputedStyle(el);
              if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
              const rect = el.getBoundingClientRect();
              if (rect.width > 0 && rect.height > 0 && (rect.height >= window.innerHeight * 0.7 || rect.width >= window.innerWidth * 0.92)) {
                blockingModals++;
              }
            }

            // Detect wrapped buttons / primary nav links on mobile 390x844 (Video 2 #5 + Hallmark 49a)
            const mobileWrappedControls: Array<{
              label: string;
              selector: string;
              lines: number;
              viewport: string;
            }> = [];
            const mobWrapNodes = Array.from(
              document.querySelectorAll('button, [role="button"], nav a, header a')
            );
            for (const node of mobWrapNodes) {
              if (mobileWrappedControls.length >= 6) break;
              const el = node as HTMLElement;
              const style = window.getComputedStyle(el);
              if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
              const txt = (el.innerText || '').replace(/\s+/g, ' ').trim();
              if (!txt || txt.length > 60) continue;
              const rect = el.getBoundingClientRect();
              if (rect.width < 28 || rect.height < 24 || rect.height > 140) continue;
              const fs = parseFloat(style.fontSize) || 14;
              const lh = parseFloat(style.lineHeight) || fs * 1.25;
              const padV = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
              const borderV = (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.borderBottomWidth) || 0);
              const innerH = Math.max(0, rect.height - padV - borderV);
              const estLines = Math.round(innerH / Math.max(12, lh));
              if (estLines >= 2 && innerH >= lh * 1.6) {
                mobileWrappedControls.push({
                  label: txt.slice(0, 36),
                  selector: el.tagName.toLowerCase() + (el.id ? `#${el.id}` : ''),
                  lines: estLines,
                  viewport: '390x844',
                });
              }
            }

            return {
              overflowPx,
              smallTargets: results,
              crowded,
              blockingModals,
              mobileWrappedControls,
            };
          });
          horizontalOverflowPx = mobileMetrics.overflowPx;
          smallTouchTargets = mobileMetrics.smallTargets;
          crowdedTouchTargetsCount = mobileMetrics.crowded;
          blockingMobileModalsCount = mobileMetrics.blockingModals;
          mobileWrappedControlsList = mobileMetrics.mobileWrappedControls;
        } catch {
          // Ignore mobile capture issues
        } finally {
          await mobileCtx.close();
        }

        // Live geometric layout telemetry (collected before interactive probes mutate DOM)
        const designTelemetry = await collectLiveLayoutTelemetry(page, routePath, currentUrl);
        if (designTelemetry?.visualCraft?.designPolish && mobileWrappedControlsList.length > 0) {
          const existingKeys = new Set(
            designTelemetry.visualCraft.designPolish.wrappedControls.map(
              (c) => `${c.selector}|${c.label}`
            )
          );
          for (const mc of mobileWrappedControlsList) {
            if (!existingKeys.has(`${mc.selector}|${mc.label}`)) {
              designTelemetry.visualCraft.designPolish.wrappedControls.push(mc);
            }
          }
        }

        // Component-level WAI-ARIA APG & Visual Hierarchy audit
        const compLiveRes = await auditLiveComponents(page, {
          currentUrl,
          routePath,
          slug,
          interactiveProbes: exploreFlowsEnabled,
          overrides: options.componentOverrides,
          componentFilter: options.componentFilter,
          onProgress: emit,
        });
        findings.push(...compLiveRes.findings);

        // Interactive real-time flow exploration (keyboard Tab, dead controls, modal Escape, empty form validation)
        let liveFlowSummary: LiveFlowSummary | undefined;
        const discoveredSpaButtons: Array<{ label: string; route: string }> = [];

        if (exploreFlowsEnabled) {
          const flowRes = await exploreLiveFlows(page, {
            currentUrl,
            routePath,
            slug,
            headed,
            onProgress: emit,
          });
          liveFlowSummary = flowRes.summary;
          findings.push(...flowRes.findings);
          for (const d of flowRes.discoveredRoutes) {
            discoveredSpaButtons.push({ label: d.label, route: d.route });
            if (!visited.has(d.route) && !queue.includes(d.fullUrl)) {
              queue.push(d.fullUrl);
            }
          }
        } else {
          // Lightweight SPA route discovery: probe nav/sidebar/tab buttons that change pathname via History API
          try {
            const navBtnLocator = page.locator(
              'nav button:visible, aside button:visible, header button:visible'
            );
            const btnCount = Math.min(await navBtnLocator.count(), 8);
            const DESTRUCTIVE_OR_AUTH_BTN =
              /(cerrar sesi[oó]n|logout|sign out|salir|eliminar|borrar|delete|cancelar|reset|restablecer|exportar|descargar)/i;

            for (let i = 0; i < btnCount; i++) {
              const btn = navBtnLocator.nth(i);
              const label = ((await btn.innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
              if (!label || label.length > 40 || DESTRUCTIVE_OR_AUTH_BTN.test(label)) continue;

              const beforePath = normalizePathLike(new URL(page.url()).pathname);
              await btn.click({ timeout: 1500 }).catch(() => {});
              await page.waitForTimeout(250);
              const afterUrl = new URL(page.url());
              const afterPath = normalizePathLike(afterUrl.pathname);

              if (afterUrl.origin === baseUrl.origin && afterPath !== beforePath) {
                discoveredSpaButtons.push({ label, route: afterPath });
                if (!visited.has(afterPath) && !queue.includes(afterUrl.toString())) {
                  queue.push(afterUrl.toString());
                }
                // Return to currentUrl so remaining buttons can be probed accurately
                await page.goto(currentUrl, { waitUntil: 'domcontentloaded', timeout: 10000 }).catch(() => {});
                await page.waitForTimeout(200);
              }
            }
          } catch {
            // Ignore transient SPA probe errors
          }
        }

        // Capture client-side view-switching tabs (e.g. "Tablero" <-> "Tickets" on the same URL)
        const virtualTabCaptures: LiveViewCapture[] = [];
        try {
          const tabLocator = page.locator(
            '[role="tab"]:visible, .nav-tabs button:visible, .tabs button:visible, [class*="tab-bar" i] button:visible'
          );
          const tabCount = Math.min(await tabLocator.count(), 6);
          if (tabCount >= 2) {
            const baseSignature = await page
              .evaluate(() => {
                const m = (document.querySelector('main, [role="main"]') || document.body) as HTMLElement;
                return (m.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 400);
              })
              .catch(() => '');

            for (let tIdx = 0; tIdx < tabCount; tIdx++) {
              const tabEl = tabLocator.nth(tIdx);
              const isSelected = await tabEl
                .evaluate((el) => {
                  return (
                    el.getAttribute('aria-selected') === 'true' ||
                    el.getAttribute('aria-current') === 'page' ||
                    el.classList.contains('active') ||
                    el.classList.contains('is-active')
                  );
                })
                .catch(() => false);
              if (isSelected) continue;

              const tabLabel = ((await tabEl.innerText().catch(() => '')) || '')
                .replace(/\s+/g, ' ')
                .trim();
              if (!tabLabel || tabLabel.length > 36) continue;

              const beforePath = normalizePathLike(new URL(page.url()).pathname);
              await tabEl.click({ timeout: 1500 }).catch(() => {});
              await page.waitForTimeout(260);
              const afterUrl = new URL(page.url());
              const afterPath = normalizePathLike(afterUrl.pathname);

              if (afterUrl.origin === baseUrl.origin && afterPath !== beforePath) {
                discoveredSpaButtons.push({ label: tabLabel, route: afterPath });
                if (!visited.has(afterPath) && !queue.includes(afterUrl.toString())) {
                  queue.push(afterUrl.toString());
                }
                await page.goto(currentUrl, { waitUntil: 'domcontentloaded', timeout: 10000 }).catch(() => {});
                await page.waitForTimeout(200);
                continue;
              }

              const afterSignature = await page
                .evaluate(() => {
                  const m = (document.querySelector('main, [role="main"]') || document.body) as HTMLElement;
                  return (m.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 400);
                })
                .catch(() => '');

              if (afterSignature && afterSignature !== baseSignature) {
                const tabSlug = slugifyRoute(tabLabel.toLowerCase());
                const virtualRoute = `${routePath}#tab:${tabSlug}`;
                if (!visited.has(virtualRoute)) {
                  visited.add(virtualRoute);
                  emit(`[${routePath}] Inspeccionando sub-vista de pestaña "${tabLabel}" (${virtualRoute})...`);
                  const tabTelemetry = await collectLiveLayoutTelemetry(page, virtualRoute, currentUrl);
                  const tabTitle = await page
                    .evaluate(
                      () =>
                        document.querySelector('h1')?.textContent?.trim() ||
                        document.title ||
                        ''
                    )
                    .catch(() => tabLabel);
                  const tabShot = path.join(screenshotsDir, `desktop-${slug}-tab-${tabSlug}.png`);
                  await page.screenshot({ path: tabShot, fullPage: true }).catch(() => {});

                  discoveredSpaButtons.push({ label: tabLabel, route: virtualRoute });
                  virtualTabCaptures.push({
                    url: currentUrl,
                    routePath: virtualRoute,
                    title: tabTitle || tabLabel,
                    desktopScreenshot: tabShot,
                    loadingIndicatorDetectedOnDelay: true,
                    errorUiDetectedOnHttp500: true,
                    consoleErrors: [],
                    contrastWarnings: [],
                    smallTouchTargets: [],
                    horizontalOverflowPx: 0,
                    crowdedTouchTargetsCount: 0,
                    tinyTextWarnings: [],
                    missingPointerCursorCount: 0,
                    hasCurrentNavIndicator: true,
                    colorOnlyLinksCount: 0,
                    blockingMobileModalsCount: 0,
                    designTelemetry: tabTelemetry,
                    navLinks: [
                      {
                        label: domData.title || routePath,
                        href: routePath,
                        normalizedTarget: routePath,
                        context: 'tab',
                        sourceView: virtualRoute,
                      },
                    ],
                    headings: tabTitle ? [{ level: 1, text: tabTitle }] : [],
                    hasBreadcrumb: domData.hasBreadcrumb,
                    hasMainLandmark: domData.hasMainLandmark,
                    hasNavLandmark: domData.hasNavLandmark,
                  });
                }
              }
            }
          }
        } catch {
          // Ignore transient tab-switching errors
        }

        // Simulate loading & error states if data traffic was observed
        if (sawDataRequests) {
          emit(`[${routePath}] Simulando latencia (1.8s) y fallo HTTP 500...`);
        }
        const sim = sawDataRequests
          ? await simulateLoadingAndErrorStates(
              browser,
              currentUrl,
              screenshotsDir,
              slug,
              resolvedSession
            )
          : {
              apiRequestsDetected: false,
              loadingIndicatorDetected: true,
              errorUiDetected: true,
            };

        const navLinks: NavLinkItem[] = [];
        for (const spaBtn of discoveredSpaButtons) {
          navLinks.push({
            label: spaBtn.label,
            href: spaBtn.route,
            normalizedTarget: spaBtn.route,
            context: 'nav',
            sourceView: routePath,
          });
          labels.push({
            label: spaBtn.label,
            context: 'nav',
            viewId: routePath,
            href: spaBtn.route,
            issues: [],
          });
          cards.push({
            cardId: `live-spa-${routePath}#${cards.length + 1}`,
            label: spaBtn.label,
            currentCategory: 'Navegación Principal (SPA Live)',
            sourceView: routePath,
            description: `Ruta SPA descubierta al hacer clic hacia ${spaBtn.route}`,
          });
        }
        for (const rl of domData.rawLinks) {
          const normalizedTarget = normalizeHrefTarget(rl.href, routePath);
          if (rl.label) {
            labels.push({
              label: rl.label,
              context: rl.context,
              viewId: routePath,
              href: rl.href,
              issues: [],
            });
            if (rl.context === 'nav' || rl.context === 'header') {
              cards.push({
                cardId: `live-${routePath}#${cards.length + 1}`,
                label: rl.label,
                currentCategory: 'Navegación Principal (Live)',
                sourceView: routePath,
                description: `Enlace en vivo hacia ${rl.href}`,
              });
            }
          }

          if (normalizedTarget) {
            navLinks.push({
              label: rl.label || rl.href,
              href: rl.href,
              normalizedTarget,
              context: rl.context,
              sourceView: routePath,
            });
          }

          // Enqueue same-origin HTML links for crawling
          try {
            const nextUrl = new URL(rl.resolvedHref);
            if (
              nextUrl.origin === baseUrl.origin &&
              !nextUrl.pathname.match(/\.(png|jpg|jpeg|svg|css|js|pdf|zip|json)$/i)
            ) {
              const nextRoute = normalizePathLike(nextUrl.pathname);
              if (!visited.has(nextRoute) && !queue.includes(nextUrl.toString())) {
                queue.push(nextUrl.toString());
              }
            }
          } catch {
            // Skip invalid URLs
          }
        }

        captures.push({
          url: currentUrl,
          routePath,
          title: domData.title,
          desktopScreenshot: desktopShot,
          mobileScreenshot: mobileShot,
          loadingSimulationScreenshot: sim.loadingScreenshot,
          errorSimulationScreenshot: sim.errorScreenshot,
          loadingIndicatorDetectedOnDelay: sim.loadingIndicatorDetected,
          errorUiDetectedOnHttp500: sim.errorUiDetected,
          consoleErrors,
          contrastWarnings: domData.contrastWarnings,
          smallTouchTargets,
          horizontalOverflowPx,
          crowdedTouchTargetsCount,
          tinyTextWarnings: domData.tinyTextWarnings,
          missingPointerCursorCount: domData.missingPointerCursorCount,
          hasCurrentNavIndicator: domData.hasCurrentNavIndicator,
          colorOnlyLinksCount: domData.colorOnlyLinksCount,
          blockingMobileModalsCount,
          accessibilityTreeSummary,
          chartAudit,
          liveFlowSummary,
          componentCounts: compLiveRes.componentCounts,
          designTelemetry,
          navLinks,
          headings: domData.headings,
          hasBreadcrumb: domData.hasBreadcrumb,
          hasMainLandmark: domData.hasMainLandmark,
          hasNavLandmark: domData.hasNavLandmark,
        });
        for (const vt of virtualTabCaptures) {
          captures.push(vt);
        }

        // Live UX Findings
        if (sim.apiRequestsDetected && !sim.loadingIndicatorDetected) {
          findings.push({
            id: `LIVE-LOAD-${slug}`,
            severity: 'critical',
            category: 'loading_state',
            title: `[En Vivo] Sin indicador de carga visible ante latencia de red en ${routePath}`,
            description:
              'Al simular una latencia de 1.8s en las peticiones de datos de esta vista, el DOM no mostró ningún skeleton, spinner ni región role="status" / aria-busy.',
            userImpact:
              'Los usuarios en redes móviles o con picos de tráfico perciben una pantalla vacía o bloqueada sin saber que la app sigue trabajando.',
            frameworkReference: 'Nielsen #1: Visibilidad del estado del sistema / UI-Audit: Progress Indicators',
            source: 'live',
            location: { url: currentUrl },
            screenshotPath: sim.loadingScreenshot,
            evidence: 'Simulación Playwright con delay de 1800ms: 0 indicadores de carga detectados.',
            recommendation:
              'Renderizar un estado de carga inmediato (skeleton proporcional al layout final) apenas inicia la petición de datos.',
          });
        }

        if (sim.apiRequestsDetected && !sim.errorUiDetected) {
          findings.push({
            id: `LIVE-ERR500-${slug}`,
            severity: 'critical',
            category: 'error_state',
            title: `[En Vivo] Fallo silencioso ante error HTTP 500 en ${routePath}`,
            description:
              'Al simular una respuesta HTTP 500 del servidor en las peticiones de datos, la vista no mostró ningún mensaje de error ni botón de reintento.',
            userImpact:
              'Frente a caídas temporales del backend, el usuario queda atrapado frente a una pantalla rota o vacía sin forma de recuperarse.',
            frameworkReference: 'Nielsen #9: Recuperación ante errores / UI-Audit: Graceful Degradation',
            source: 'live',
            location: { url: currentUrl },
            screenshotPath: sim.errorScreenshot,
            evidence: 'Simulación Playwright HTTP 500: 0 alertas/mensajes de recuperación visibles.',
            recommendation:
              'Capturar errores de respuesta HTTP y presentar un bloque role="alert" con explicación en lenguaje humano y CTA "Reintentar".',
          });
        }

        if (domData.contrastWarnings.length > 0) {
          const worst = domData.contrastWarnings[0];
          findings.push({
            id: `LIVE-CONTRAST-${slug}`,
            severity: 'medium',
            category: 'accessibility',
            title: `[En Vivo] Contraste insuficiente WCAG AA en ${domData.contrastWarnings.length} elemento(s) de ${routePath}`,
            description: `Se detectaron textos con contraste por debajo de 4.5:1 (ejemplo: "${worst.text}" con ratio ${worst.ratio}:1 usando ${worst.foreground} sobre ${worst.background}).`,
            userImpact:
              'Dificulta la lectura en exteriores, pantallas con bajo brillo y para personas con baja visión o fatiga visual.',
            frameworkReference: 'WCAG 1.4.3 Contrast (Minimum) / AntiSlop R-25 / Accessibility Contrast Auditor',
            source: 'live',
            location: { url: currentUrl, selector: worst.selector },
            screenshotPath: desktopShot,
            evidence: domData.contrastWarnings
              .slice(0, 4)
              .map((w) => `"${w.text}" (${w.ratio}:1)`)
              .join(' | '),
            recommendation:
              'Ajustar la luminosidad (ej. en espacio OKLCH manteniendo matiz y croma) para garantizar al menos 4.5:1 en texto normal y 3:1 en texto grande o bordes interactivos.',
          });
        }

        if (smallTouchTargets.length > 0) {
          findings.push({
            id: `LIVE-TOUCH-${slug}`,
            severity: 'medium',
            category: 'heuristics',
            title: `[En Vivo] ${smallTouchTargets.length} elemento(s) interactivo(s) con área táctil < 44×44px en móvil (${routePath})`,
            description: `En viewport móvil (390×844) se detectaron controles menores a 44×44px (ej. "${smallTouchTargets[0].text}" de ${smallTouchTargets[0].width}×${smallTouchTargets[0].height}px).`,
            userImpact:
              'Aumenta los toques erróneos (fat-finger errors) y frustración al navegar con una mano en smartphone (Ley de Fitts).',
            frameworkReference: 'Ley de Fitts / WCAG 2.5.8 / AntiSlop R-03 / UI-Audit: Touch Targets',
            source: 'live',
            location: { url: currentUrl, selector: smallTouchTargets[0].selector },
            screenshotPath: mobileShot,
            recommendation:
              'Garantizar un hitbox mínimo de 44×44px mediante `min-height: 44px; min-width: 44px;` o padding adecuado, con separación entre controles adyacentes.',
          });
        }

        if (horizontalOverflowPx > 2) {
          findings.push({
            id: `LIVE-MOBILE-OVERFLOW-${slug}`,
            severity: 'high',
            category: 'heuristics',
            title: `[En Vivo] Desbordamiento horizontal en móvil (+${horizontalOverflowPx}px) en ${routePath}`,
            description: `En viewport móvil (390×844) el ancho del contenido supera el viewport en ${horizontalOverflowPx}px generando scroll horizontal.`,
            userImpact:
              'Rompe el reflow en teléfonos móviles, corta elementos fuera de pantalla y obliga a desplazar lateralmente para leer o tocar controles.',
            frameworkReference: 'WCAG 1.4.10 Reflow / AntiSlop LayoutMobile R-03',
            source: 'live',
            location: { url: currentUrl },
            screenshotPath: mobileShot,
            evidence: `scrollWidth supera innerWidth (390px) en ${horizontalOverflowPx}px.`,
            recommendation:
              'Revisar tablas, contenedores con ancho fijo en px y grillas sin colapso; aplicar `max-width: 100%`, `min-width: 0` en hijos flex/grid o contenedores con scroll contenido.',
          });
        }

        if (crowdedTouchTargetsCount >= 2) {
          findings.push({
            id: `LIVE-TOUCH-SPACING-${slug}`,
            severity: 'low',
            category: 'heuristics',
            title: `[En Vivo] ${crowdedTouchTargetsCount} control(es) táctiles adyacentes con separación insuficiente en móvil (${routePath})`,
            description:
              'Existen botones o enlaces en viewport móvil separados por menos de 4px entre sí.',
            userImpact:
              'Aumenta la probabilidad de pulsar accidentalmente el control vecino al operar con el pulgar.',
            frameworkReference: 'AntiSlop LayoutMobile (Targets Too Close) / Ley de Fitts',
            source: 'live',
            location: { url: currentUrl },
            screenshotPath: mobileShot,
            recommendation: 'Añadir un `gap` de al menos 8px entre controles interactivos adyacentes en móvil.',
          });
        }

        if (domData.tinyTextWarnings.length > 0) {
          const sample = domData.tinyTextWarnings[0];
          findings.push({
            id: `LIVE-TINY-TEXT-${slug}`,
            severity: 'low',
            category: 'accessibility',
            title: `[En Vivo] Texto por debajo del piso tipográfico de 12px (${sample.fontSizePx}px) en ${routePath}`,
            description: `Se detectaron ${domData.tinyTextWarnings.length} texto(s) renderizados por debajo de 12px (ej. "${sample.text}" a ${sample.fontSizePx}px).`,
            userImpact:
              'Compromete la legibilidad inmediata en pantallas de alta densidad y fatiga a usuarios con presbicia o baja visión.',
            frameworkReference: 'UXAgent Accessibility Auditor / UI-Audit: Default Type Scale (min 12px)',
            source: 'live',
            location: { url: currentUrl, selector: sample.selector },
            recommendation: 'Mantener un piso tipográfico mínimo absoluto de 12px (0.75rem) para metadatos y 14–16px para cuerpo de texto.',
          });
        }

        if (domData.missingPointerCursorCount > 0) {
          findings.push({
            id: `LIVE-CURSOR-AFFORDANCE-${slug}`,
            severity: 'low',
            category: 'heuristics',
            title: `[En Vivo] ${domData.missingPointerCursorCount} control(es) interactivo(s) sin cursor: pointer en ${routePath}`,
            description:
              'Se detectaron botones o controles habilitados que conservan el cursor de flecha por defecto en escritorio.',
            userImpact:
              'Debilita la affordance de clicabilidad: el usuario duda si el elemento es interactivo o texto estático.',
            frameworkReference: 'AntiSlop R-39 (Interaction Affordances) / UI-Audit: Fidelity',
            source: 'live',
            location: { url: currentUrl },
            recommendation:
              'Definir `cursor: pointer` en la capa CSS base para todos los controles habilitados (`button:not(:disabled), a[href], select, [role="button"]`) y `cursor: not-allowed` en deshabilitados.',
          });
        }

        if (domData.hasNavLandmark && !domData.hasCurrentNavIndicator) {
          findings.push({
            id: `LIVE-NAV-NO-CURRENT-${slug}`,
            severity: 'medium',
            nielsenSeverity: 2,
            category: 'navigation',
            topicId: 'arquitectura-de-la-informacion',
            heuristicId: 'N1',
            title: `[En Vivo] Navegación principal sin indicador activo en ${routePath}`,
            description:
              'La barra de navegación en vivo no marca la sección activa mediante `aria-current="page"` ni estado visual activo.',
            userImpact:
              'Impide responder de un vistazo "¿Dónde estoy?" incluso cuando existen breadcrumbs.',
            frameworkReference: 'Nielsen #1: Visibilidad del estado / Arquitectura de Información',
            source: 'live',
            location: { url: currentUrl },
            screenshotPath: desktopShot,
            recommendation:
              'Añadir `aria-current="page"` y un estilo diferenciador (borde/peso/ícono, no solo color) al ítem activo del menú.',
          });
        }

        if (accessibilityTreeSummary.namelessControlsCount > 0) {
          findings.push({
            id: `LIVE-A11Y-TREE-NAMELESS-${slug}`,
            severity: 'high',
            nielsenSeverity: 3,
            category: 'semantic_web',
            topicId: 'accesibilidad-digital',
            heuristicId: 'N4',
            title: `[En Vivo · Árbol A11y] ${accessibilityTreeSummary.namelessControlsCount} control(es) interactivo(s) sin nombre accesible en ${routePath}`,
            description:
              'La inspección del árbol de accesibilidad detectó controles interactivos visibles sin nombre accesible (`aria-label`, `<label>` o texto interno).',
            userImpact:
              'Los lectores de pantalla anuncian controles vacíos ("botón", "enlace") y los agentes de software no pueden operar la vista con fiabilidad.',
            frameworkReference: 'WCAG 4.1.2 Name, Role, Value / Web Semántica & Diseño Agéntico',
            source: 'live',
            location: { url: currentUrl },
            screenshotPath: desktopShot,
            evidence: accessibilityTreeSummary.namelessControlSamples.join(' | '),
            recommendation:
              'Asegurar que cada botón, enlace e input exponga rol nativo y nombre accesible claro en el árbol de accesibilidad.',
          });
        }

        if (accessibilityTreeSummary.missingDynamicStateCount > 0) {
          findings.push({
            id: `LIVE-A11Y-TREE-NO-STATE-${slug}`,
            severity: 'medium',
            nielsenSeverity: 2,
            category: 'semantic_web',
            topicId: 'accesibilidad-digital',
            heuristicId: 'N1',
            title: `[En Vivo · Árbol A11y] ${accessibilityTreeSummary.missingDynamicStateCount} control(es) dinámicos sin estado ARIA en ${routePath}`,
            description:
              'Controles tipo desplegable, tab o switch no reflejan su estado (`aria-expanded` / `aria-selected` / `aria-pressed`) en el árbol de accesibilidad.',
            userImpact:
              'Tecnologías de asistencia y agentes no perciben cambios de estado que solo se expresan visualmente.',
            frameworkReference: 'Web Semántica Capa 2 (WAI-ARIA) / WCAG 4.1.2',
            source: 'live',
            location: { url: currentUrl },
            evidence: accessibilityTreeSummary.missingDynamicStateSamples.join(' | '),
            recommendation:
              'Reflejar el estado interactivo en DOM mediante `aria-expanded`, `aria-selected` o `aria-pressed`.',
          });
        }

        if (domData.colorOnlyLinksCount > 0) {
          findings.push({
            id: `LIVE-COLOR-ONLY-LINK-${slug}`,
            severity: 'medium',
            nielsenSeverity: 2,
            category: 'accessibility',
            topicId: 'accesibilidad-digital',
            title: `[En Vivo] ${domData.colorOnlyLinksCount} enlace(s) diferenciados solo por color (< 3:1 vs. texto) en ${routePath}`,
            description:
              'Se detectaron enlaces dentro de párrafos sin subrayado ni otro indicador visual no cromático y con contraste < 3:1 frente al texto circundante.',
            userImpact:
              'Personas con daltonismo o baja visión no distinguen qué fragmentos de texto son clicables.',
            frameworkReference: 'WCAG 1.4.1 Use of Color / Reglas de Contraste',
            source: 'live',
            location: { url: currentUrl },
            screenshotPath: desktopShot,
            recommendation:
              'Mantener subrayado visible (`text-decoration: underline`) en enlaces dentro de texto o garantizar ≥ 3:1 de contraste frente al texto adyacente más indicador en foco/hover.',
          });
        }

        if (blockingMobileModalsCount > 0) {
          findings.push({
            id: `LIVE-MOBILE-MODAL-${slug}`,
            severity: 'high',
            nielsenSeverity: 3,
            category: 'mobile_responsive',
            topicId: 'superficie-y-diseno-visual',
            heuristicId: 'N3',
            title: `[En Vivo] ${blockingMobileModalsCount} modal(es) bloqueante(s) en viewport móvil (${routePath})`,
            description:
              'En viewport móvil (390×844) se detectó un modal/diálogo ocupando la mayor parte de la pantalla.',
            userImpact:
              'Los modales grandes en móvil colisionan con el teclado virtual, generan scrolls anidados y recortan acciones clave.',
            frameworkReference: 'Diseño Responsive & Móvil: Evitar modales bloqueantes',
            source: 'live',
            location: { url: currentUrl },
            screenshotPath: mobileShot,
            recommendation:
              'Sustituir modales bloqueantes en móvil por vistas dedicadas, bottom sheets o paneles inline.',
          });
        }

        if (chartAudit.chartsWithoutAccessibleName > 0 || chartAudit.crowdedPieChartsCount > 0) {
          findings.push({
            id: `LIVE-CHART-A11Y-${slug}`,
            severity: 'medium',
            nielsenSeverity: 2,
            category: 'data_visualization',
            topicId: 'visualizacion-datos-y-analitica',
            title: `[En Vivo] Problemas de accesibilidad o legibilidad en gráficos de ${routePath}`,
            description: `Se detectaron ${chartAudit.chartsWithoutAccessibleName} gráfico(s) sin nombre accesible/resumen textual y ${chartAudit.crowdedPieChartsCount} pie chart(s) con exceso de segmentos (> 7).`,
            userImpact:
              'Impide interpretar los datos a lectores de pantalla y degrada la lectura comparativa en gráficos sobrecargados.',
            frameworkReference: 'Visualización de Datos / WCAG 1.1.1 & 1.4.1',
            source: 'live',
            location: { url: currentUrl },
            screenshotPath: desktopShot,
            evidence: chartAudit.samples.join(' | ') || `${chartAudit.chartsDetected} gráfico(s) inspeccionados.`,
            recommendation:
              'Agregar `role="img"` + `aria-label` con resumen y unidades, ofrecer tabla accesible equivalente y reemplazar pie charts con > 6–7 categorías por barras ordenadas (Pareto).',
          });
        }

        if (consoleErrors.length > 0) {
          findings.push({
            id: `LIVE-CONSOLE-${slug}`,
            severity: 'high',
            nielsenSeverity: 3,
            category: 'error_state',
            topicId: 'esqueleto-e-interaccion',
            heuristicId: 'N9',
            title: `[En Vivo] ${consoleErrors.length} error(es) de consola JavaScript en ${routePath}`,
            description: `Se produjeron excepciones en tiempo de ejecución durante la carga normal: ${consoleErrors[0]}`,
            userImpact:
              'Los errores no controlados pueden dejar interacciones rotas, estados colgados o flujos incompletos.',
            frameworkReference: 'Nielsen #9: Diagnóstico y recuperación de errores',
            source: 'live',
            location: { url: currentUrl },
            evidence: consoleErrors.slice(0, 3).join(' | '),
            recommendation:
              'Corregir la excepción en tiempo de ejecución y proteger los flujos críticos con manejo defensivo de errores.',
          });
        }
      } finally {
        await desktopCtx.close();
      }
    }
  } finally {
    await browser.close();
  }

  return {
    captures,
    labels,
    cards,
    findings: findings.map(enrichFindingMetadata),
    sessionUsed: resolvedSession,
  };
}
