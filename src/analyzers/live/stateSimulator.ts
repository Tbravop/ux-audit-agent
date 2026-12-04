import path from 'node:path';
import type { Browser } from 'playwright';

export interface StateSimulationResult {
  apiRequestsDetected: boolean;
  loadingIndicatorDetected: boolean;
  errorUiDetected: boolean;
  loadingScreenshot?: string;
  errorScreenshot?: string;
}

function isDataRequest(resourceType: string, url: string): boolean {
  return (
    resourceType === 'fetch' ||
    resourceType === 'xhr' ||
    /\/api\//i.test(url) ||
    /\.json(\?|$)/i.test(url)
  );
}

export async function simulateLoadingAndErrorStates(
  browser: Browser,
  url: string,
  screenshotsDir: string,
  slug: string,
  storageStatePath?: string
): Promise<StateSimulationResult> {
  let apiRequestsDetected = false;
  let loadingIndicatorDetected = false;
  let errorUiDetected = false;
  let loadingScreenshot: string | undefined;
  let errorScreenshot: string | undefined;

  const ctxOptions = {
    viewport: { width: 1440, height: 900 },
    ...(storageStatePath ? { storageState: storageStatePath } : {}),
  };

  // 1. Simulate slow API response to check for visible Loading State
  const loadingCtx = await browser.newContext(ctxOptions);
  const loadingPage = await loadingCtx.newPage();

  try {
    await loadingPage.route('**/*', async (route) => {
      const req = route.request();
      if (isDataRequest(req.resourceType(), req.url())) {
        apiRequestsDetected = true;
        await new Promise((resolve) => setTimeout(resolve, 1800));
      }
      await route.continue().catch(() => {});
    });

    await loadingPage.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await loadingPage.waitForTimeout(450);

    if (apiRequestsDetected) {
      loadingIndicatorDetected = await loadingPage.evaluate(() => {
        const selectors = [
          '[aria-busy="true"]',
          '[role="progressbar"]',
          '[role="status"]',
          '.skeleton',
          '.spinner',
          '.loader',
          '.loading',
          '[data-loading="true"]',
        ];

        for (const sel of selectors) {
          const el = document.querySelector(sel) as HTMLElement | null;
          if (el) {
            const style = window.getComputedStyle(el);
            if (
              style.display !== 'none' &&
              style.visibility !== 'hidden' &&
              style.opacity !== '0'
            ) {
              return true;
            }
          }
        }

        const visibleText = (document.body?.innerText || '').toLowerCase();
        return /\b(cargando|loading|procesando|espera un momento)\b/i.test(visibleText);
      });

      const shotPath = path.join(screenshotsDir, `loading-${slug}.png`);
      await loadingPage.screenshot({ path: shotPath, fullPage: false }).catch(() => {});
      loadingScreenshot = shotPath;
    }
  } catch {
    // Ignore transient navigation timeout during simulated throttling
  } finally {
    await loadingCtx.close();
  }

  // 2. Simulate HTTP 500 API failure to check for visible Error State
  if (apiRequestsDetected) {
    const errorCtx = await browser.newContext(ctxOptions);
    const errorPage = await errorCtx.newPage();

    try {
      await errorPage.route('**/*', async (route) => {
        const req = route.request();
        if (isDataRequest(req.resourceType(), req.url())) {
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: 'Simulated UX Audit 500 Error' }),
          });
          return;
        }
        await route.continue().catch(() => {});
      });

      await errorPage.goto(url, { waitUntil: 'networkidle', timeout: 15000 }).catch(() => {});
      await errorPage.waitForTimeout(400);

      errorUiDetected = await errorPage.evaluate(() => {
        const alertEl = document.querySelector(
          '[role="alert"], .error-state, .error-message, .alert-danger, .alert-error'
        ) as HTMLElement | null;
        if (alertEl) {
          const style = window.getComputedStyle(alertEl);
          if (
            style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            (alertEl.innerText || '').trim().length > 0
          ) {
            return true;
          }
        }

        const bodyText = (document.body?.innerText || '').toLowerCase();
        return /(ocurri[oó] un error|no pudimos cargar|error al cargar|reintentar|volver a intentar|something went wrong|failed to load|intenta de nuevo)/i.test(
          bodyText
        );
      });

      const shotPath = path.join(screenshotsDir, `error-${slug}.png`);
      await errorPage.screenshot({ path: shotPath, fullPage: false }).catch(() => {});
      errorScreenshot = shotPath;
    } catch {
      // Ignore navigation failures
    } finally {
      await errorCtx.close();
    }
  }

  return {
    apiRequestsDetected,
    loadingIndicatorDetected,
    errorUiDetected,
    loadingScreenshot,
    errorScreenshot,
  };
}
