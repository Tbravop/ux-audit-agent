import type { CheerioAPI } from 'cheerio';
import type { ViewArchetype, ViewDesignTelemetry } from '../../types/audit.js';
import type { ScannedFile } from '../static/fileScanner.js';

const NON_DATA_INPUT_TYPES = new Set(['hidden', 'submit', 'button', 'reset', 'image']);

const NEXT_STEP_BTN_PATTERN =
  /\b(siguiente|continuar|paso siguiente|avanzar|next|continue|proceed)\b/i;
const BACK_STEP_BTN_PATTERN =
  /\b(anterior|paso anterior|volver al paso|atr[aá]s|previous|prev|back)\b/i;
const STEP_STATE_CODE_PATTERN =
  /\b(currentStep|activeStep|wizardStep|stepIndex|setStep|goToStep|nextStep|prevStep)\b/i;
const STEP_ROUTE_PATTERN = /\/(paso|step)[-_]?\d+|\/(onboarding|wizard)\b/i;
const STEP_PROGRESS_TEXT_PATTERN = /\b(paso|step)\s+\d+\s*(de|of|\/)\s*\d+\b/i;
const REVIEW_STEP_PATTERN =
  /\b(revisar y confirmar|resumen final|revisi[oó]n|confirmar datos|review and submit|summary)\b/i;

export function inferViewArchetype(params: {
  viewId: string;
  titleOrPath?: string;
  hasStepControls: boolean;
  hasProgressIndicator: boolean;
  maxFieldsInSingleForm: number;
  chartCount: number;
  kpiCardCount: number;
  tableCount: number;
  filterCount: number;
}): ViewArchetype {
  const hint = `${params.viewId} ${params.titleOrPath || ''}`.toLowerCase();

  if (/(login|signin|sign-in|iniciar[-_\s]?sesi[oó]n|registro|signup|register|recuperar|forgot)/i.test(hint)) {
    return 'auth';
  }
  if (params.hasStepControls || params.hasProgressIndicator || /(wizard|onboarding|paso[-_]?\d|step[-_]?\d)/i.test(hint)) {
    return 'wizard-flow';
  }
  if (params.chartCount > 0 || params.kpiCardCount >= 2 || /dashboard|panel|anal[ií]tica|m[eé]tricas|resumen/i.test(hint)) {
    return 'dashboard';
  }
  if (params.maxFieldsInSingleForm >= 6 || /(crear|nuevo|new|create|editar|edit|formulario|form)/i.test(hint)) {
    return 'form-creation';
  }
  if (params.tableCount > 0 || params.filterCount >= 2 || /(lista|list|cat[aá]logo|catalog|productos|orders|pedidos|proyectos|usuarios|shipping|inventario)/i.test(hint)) {
    return 'list-catalog';
  }
  if (/(detalle|detail|perfil|profile|ver|view)/i.test(hint)) {
    return 'detail';
  }
  if (params.viewId === '/' && params.tableCount === 0 && params.maxFieldsInSingleForm <= 2) {
    return 'landing';
  }
  return 'general';
}

export function extractStaticDesignTelemetry(
  $: CheerioAPI,
  file: ScannedFile,
  primaryNavCount: number
): ViewDesignTelemetry {
  const raw = file.content;

  // 1. Form complexity & modal forms
  const forms = $('form');
  let maxFieldsInSingleForm = 0;
  let requiredFieldsCount = 0;
  let optionalFieldsCount = 0;
  let fieldsetCount = 0;
  let hasMultiColumnInputs = false;

  forms.each((_, formEl) => {
    const $form = $(formEl);
    const fields = $form
      .find('input, select, textarea')
      .filter((__, inp) => !NON_DATA_INPUT_TYPES.has(($(inp).attr('type') || 'text').toLowerCase()));
    if (fields.length > maxFieldsInSingleForm) {
      maxFieldsInSingleForm = fields.length;
    }
    fields.each((__, inp) => {
      const req = $(inp).attr('required') !== undefined || $(inp).attr('aria-required') === 'true';
      if (req) requiredFieldsCount++;
      else optionalFieldsCount++;
    });
    fieldsetCount += $form.find('fieldset, [role="group"], .form-section, .step-section').length;

    const formClass = `${$form.attr('class') || ''} ${$form.find('div').first().attr('class') || ''}`;
    if (/(grid-cols-[3-9]|columns-[2-9]|form-grid-3|col-md-4|col-lg-3|multi-col)/i.test(formClass)) {
      hasMultiColumnInputs = true;
    }
  });

  // Also check forms or input clusters inside modals/dialogs
  let modalFormFieldsCount = 0;
  $('[role="dialog"], [role="alertdialog"], dialog, .modal').each((_, dlg) => {
    const modalFields = $(dlg)
      .find('input, select, textarea')
      .filter((__, inp) => !NON_DATA_INPUT_TYPES.has(($(inp).attr('type') || 'text').toLowerCase())).length;
    if (modalFields > modalFormFieldsCount) {
      modalFormFieldsCount = modalFields;
    }
  });

  // 2. Wizard / multi-step signals
  const buttonTexts = $('button, a, [role="button"], input[type="submit"], input[type="button"]')
    .map((_, el) => `${$(el).text()} ${$(el).attr('value') || ''} ${$(el).attr('aria-label') || ''}`.trim())
    .get();

  const hasNextBtn = buttonTexts.some((t) => NEXT_STEP_BTN_PATTERN.test(t));
  const hasBackBtn = buttonTexts.some((t) => BACK_STEP_BTN_PATTERN.test(t));
  const hasStepStateInCode = STEP_STATE_CODE_PATTERN.test(raw);
  const hasStepRoute = STEP_ROUTE_PATTERN.test(`${file.viewId} ${file.relativePath}`);
  const hasStepControls = hasNextBtn || hasStepStateInCode || hasStepRoute;

  const hasProgressIndicator =
    $('[role="progressbar"], [aria-current="step"], .stepper, .wizard-steps, .steps, [class*="stepper" i], [data-stepper]').length > 0 ||
    STEP_PROGRESS_TEXT_PATTERN.test(raw);

  const hasReviewStep = REVIEW_STEP_PATTERN.test(raw);

  const stepItems = $(
    '.stepper li, .wizard-steps li, .steps li, [class*="stepper" i] li, [data-step]'
  ).length;
  const stepRatioMatch = raw.match(/\b(?:paso|step)\s+\d+\s*(?:de|of|\/)\s*(\d+)\b/i);
  const detectedStepCount = Math.max(
    stepItems,
    stepRatioMatch ? Number(stepRatioMatch[1]) || 0 : 0,
    hasStepControls ? 2 : 0
  );

  // 3. Filters & Navigation layout hints
  const filterContainers = $(
    '[class*="filter" i], [id*="filter" i], [aria-label*="filtro" i], [aria-label*="filter" i], [data-testid*="filter" i]'
  );
  const filterControls = filterContainers
    .find('select, input[type="search"], input[type="checkbox"], input[type="radio"], input[type="date"], button[aria-pressed], button[aria-haspopup]')
    .length;
  const standaloneSearchAndSelects =
    $('main select, main input[type="search"], [role="search"] input').length;
  const filterCount = Math.max(filterControls, standaloneSearchAndSelects);

  let filterPosition: ViewDesignTelemetry['filterLayout']['position'] = 'none';
  if (filterCount > 0) {
    const hasAsideFilter =
      $('aside [class*="filter" i], aside[class*="filter" i], [class*="sidebar" i][class*="filter" i], [class*="filter-sidebar" i]').length > 0;
    const hasDrawerFilter =
      $('[class*="drawer" i][class*="filter" i], [class*="filter-drawer" i]').length > 0;
    if (hasDrawerFilter) filterPosition = 'drawer';
    else if (hasAsideFilter) filterPosition = 'left';
    else filterPosition = 'top';
  }

  const hasActiveFilterChips =
    $('[class*="chip" i], [class*="active-filter" i], [class*="filter-tag" i], [data-active-filter]').length > 0;
  const hasClearFilters = buttonTexts.some((t) =>
    /(limpiar filtros|borrar filtros|restablecer filtros|clear filters|reset filters|quitar filtros)/i.test(t)
  );

  const hasLeftSidebar =
    $('aside nav, nav[class*="sidebar" i], [class*="side-nav" i], [class*="sidenav" i], [class*="sidebar" i] nav').length > 0;
  const hasDoubleSidebar =
    hasLeftSidebar && filterPosition === 'left' && $('aside').length >= 2;

  // 4. Data density (tables, charts, KPI cards)
  const tables = $('table');
  let maxTableColumns = 0;
  tables.each((_, tbl) => {
    const thCols = $(tbl).find('thead th').length || $(tbl).find('tr').first().find('th, td').length;
    if (thCols > maxTableColumns) maxTableColumns = thCols;
  });

  const chartCount =
    $('canvas, svg[class*="chart" i], [data-chart], [class*="chart-container" i]').length +
    (raw.match(/<(PieChart|BarChart|LineChart|AreaChart|ScatterChart|RadarChart|ComposedChart|Doughnut|Pie|Bar|Line)\b/g)?.length || 0);

  const kpiCardCount = $(
    '[class*="kpi" i], [class*="stat-card" i], [class*="metric-card" i], [data-kpi], [data-testid*="kpi" i]'
  ).length;

  const archetype = inferViewArchetype({
    viewId: file.viewId,
    titleOrPath: file.relativePath,
    hasStepControls,
    hasProgressIndicator,
    maxFieldsInSingleForm,
    chartCount,
    kpiCardCount,
    tableCount: tables.length,
    filterCount,
  });

  return {
    viewId: file.viewId,
    sourcePath: file.relativePath,
    archetype,
    filterLayout: {
      position: filterPosition,
      filterCount,
      heightPx: 0,
      widthPx: 0,
      wrapsMultipleRows: false,
      hasActiveFilterChips,
      hasClearFilters,
    },
    navigationLayout: {
      hasLeftSidebar,
      leftSidebarWidthPx: hasLeftSidebar ? 240 : 0,
      topNavItemCount: hasLeftSidebar ? 0 : primaryNavCount,
      hasDoubleSidebar,
      mainContentWidthRatio: hasDoubleSidebar ? 0.58 : hasLeftSidebar ? 0.8 : 1,
    },
    formComplexity: {
      formCount: forms.length,
      maxFieldsInSingleForm,
      requiredFieldsCount,
      optionalFieldsCount,
      fieldsetCount,
      hasMultiColumnInputs,
      formHeightToViewportRatio: 0,
      modalFormFieldsCount,
      modalHasInternalScroll: false,
      hasStepControls,
      hasBackStepControl: hasBackBtn,
      hasProgressIndicator,
      hasReviewStep,
      detectedStepCount,
    },
    dataDensity: {
      tableCount: tables.length,
      maxTableColumns,
      chartCount,
      kpiCardCount,
    },
  };
}

export function mergeDesignTelemetry(
  staticTel?: ViewDesignTelemetry,
  liveTel?: ViewDesignTelemetry
): ViewDesignTelemetry | undefined {
  if (!staticTel && !liveTel) return undefined;
  if (!staticTel) return liveTel;
  if (!liveTel) return staticTel;

  const filterCount = Math.max(staticTel.filterLayout.filterCount, liveTel.filterLayout.filterCount);
  const filterPosition =
    liveTel.filterLayout.position !== 'none'
      ? liveTel.filterLayout.position
      : staticTel.filterLayout.position;

  const hasLeftSidebar =
    liveTel.navigationLayout.hasLeftSidebar || staticTel.navigationLayout.hasLeftSidebar;
  const hasDoubleSidebar =
    liveTel.navigationLayout.hasDoubleSidebar || staticTel.navigationLayout.hasDoubleSidebar;

  const maxFieldsInSingleForm = Math.max(
    staticTel.formComplexity.maxFieldsInSingleForm,
    liveTel.formComplexity.maxFieldsInSingleForm
  );
  const hasStepControls =
    staticTel.formComplexity.hasStepControls || liveTel.formComplexity.hasStepControls;
  const hasProgressIndicator =
    staticTel.formComplexity.hasProgressIndicator || liveTel.formComplexity.hasProgressIndicator;

  const tableCount = Math.max(staticTel.dataDensity.tableCount, liveTel.dataDensity.tableCount);
  const chartCount = Math.max(staticTel.dataDensity.chartCount, liveTel.dataDensity.chartCount);
  const kpiCardCount = Math.max(staticTel.dataDensity.kpiCardCount, liveTel.dataDensity.kpiCardCount);

  return {
    viewId: liveTel.viewId || staticTel.viewId,
    sourcePath: staticTel.sourcePath,
    url: liveTel.url,
    archetype: inferViewArchetype({
      viewId: liveTel.viewId || staticTel.viewId,
      titleOrPath: staticTel.sourcePath || liveTel.url,
      hasStepControls,
      hasProgressIndicator,
      maxFieldsInSingleForm,
      chartCount,
      kpiCardCount,
      tableCount,
      filterCount,
    }),
    filterLayout: {
      position: filterPosition,
      filterCount,
      heightPx: liveTel.filterLayout.heightPx || staticTel.filterLayout.heightPx,
      widthPx: liveTel.filterLayout.widthPx || staticTel.filterLayout.widthPx,
      wrapsMultipleRows: liveTel.filterLayout.wrapsMultipleRows || staticTel.filterLayout.wrapsMultipleRows,
      hasActiveFilterChips:
        liveTel.filterLayout.hasActiveFilterChips || staticTel.filterLayout.hasActiveFilterChips,
      hasClearFilters:
        liveTel.filterLayout.hasClearFilters || staticTel.filterLayout.hasClearFilters,
    },
    navigationLayout: {
      hasLeftSidebar,
      leftSidebarWidthPx:
        liveTel.navigationLayout.leftSidebarWidthPx || staticTel.navigationLayout.leftSidebarWidthPx,
      topNavItemCount: Math.max(
        liveTel.navigationLayout.topNavItemCount,
        staticTel.navigationLayout.topNavItemCount
      ),
      hasDoubleSidebar,
      mainContentWidthRatio:
        liveTel.navigationLayout.mainContentWidthRatio < 1
          ? liveTel.navigationLayout.mainContentWidthRatio
          : staticTel.navigationLayout.mainContentWidthRatio,
    },
    formComplexity: {
      formCount: Math.max(staticTel.formComplexity.formCount, liveTel.formComplexity.formCount),
      maxFieldsInSingleForm,
      requiredFieldsCount: Math.max(
        staticTel.formComplexity.requiredFieldsCount,
        liveTel.formComplexity.requiredFieldsCount
      ),
      optionalFieldsCount: Math.max(
        staticTel.formComplexity.optionalFieldsCount,
        liveTel.formComplexity.optionalFieldsCount
      ),
      fieldsetCount: Math.max(
        staticTel.formComplexity.fieldsetCount,
        liveTel.formComplexity.fieldsetCount
      ),
      hasMultiColumnInputs:
        liveTel.formComplexity.hasMultiColumnInputs || staticTel.formComplexity.hasMultiColumnInputs,
      formHeightToViewportRatio: Math.max(
        liveTel.formComplexity.formHeightToViewportRatio,
        staticTel.formComplexity.formHeightToViewportRatio
      ),
      modalFormFieldsCount: Math.max(
        staticTel.formComplexity.modalFormFieldsCount,
        liveTel.formComplexity.modalFormFieldsCount
      ),
      modalHasInternalScroll:
        liveTel.formComplexity.modalHasInternalScroll || staticTel.formComplexity.modalHasInternalScroll,
      hasStepControls,
      hasBackStepControl:
        staticTel.formComplexity.hasBackStepControl || liveTel.formComplexity.hasBackStepControl,
      hasProgressIndicator,
      hasReviewStep:
        staticTel.formComplexity.hasReviewStep || liveTel.formComplexity.hasReviewStep,
      detectedStepCount: Math.max(
        staticTel.formComplexity.detectedStepCount,
        liveTel.formComplexity.detectedStepCount
      ),
    },
    dataDensity: {
      tableCount,
      maxTableColumns: Math.max(
        staticTel.dataDensity.maxTableColumns,
        liveTel.dataDensity.maxTableColumns
      ),
      chartCount,
      kpiCardCount,
    },
    visualCraft:
      liveTel.visualCraft && staticTel.visualCraft
        ? {
            ...liveTel.visualCraft,
            designPolish: liveTel.visualCraft.designPolish || staticTel.visualCraft.designPolish,
            motionCraft:
              liveTel.visualCraft.motionCraft && staticTel.visualCraft.motionCraft
                ? {
                    transitionAllCount: Math.max(
                      liveTel.visualCraft.motionCraft.transitionAllCount,
                      staticTel.visualCraft.motionCraft.transitionAllCount
                    ),
                    layoutAnimatingCount: Math.max(
                      liveTel.visualCraft.motionCraft.layoutAnimatingCount,
                      staticTel.visualCraft.motionCraft.layoutAnimatingCount
                    ),
                    animatedFocusRingCount: Math.max(
                      liveTel.visualCraft.motionCraft.animatedFocusRingCount,
                      staticTel.visualCraft.motionCraft.animatedFocusRingCount
                    ),
                    hasReducedMotionMedia:
                      liveTel.visualCraft.motionCraft.hasReducedMotionMedia ||
                      staticTel.visualCraft.motionCraft.hasReducedMotionMedia,
                    hasMotionRules:
                      liveTel.visualCraft.motionCraft.hasMotionRules ||
                      staticTel.visualCraft.motionCraft.hasMotionRules,
                    unmutedAutoplayVideosCount: Math.max(
                      liveTel.visualCraft.motionCraft.unmutedAutoplayVideosCount,
                      staticTel.visualCraft.motionCraft.unmutedAutoplayVideosCount
                    ),
                    samples: Array.from(
                      new Set([
                        ...liveTel.visualCraft.motionCraft.samples,
                        ...staticTel.visualCraft.motionCraft.samples,
                      ])
                    ).slice(0, 6),
                  }
                : liveTel.visualCraft.motionCraft || staticTel.visualCraft.motionCraft,
          }
        : liveTel.visualCraft || staticTel.visualCraft,
  };
}
