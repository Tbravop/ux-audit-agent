import type { CheerioAPI } from 'cheerio';
import { enrichFindingMetadata } from '../../agent/scoringEngine.js';
import type { ComponentTypeId, UxFinding } from '../../types/audit.js';
import type { ScannedFile } from '../static/fileScanner.js';
import type { ProjectComponentOverrides } from './componentContracts.js';

export interface StaticComponentAnalysisResult {
  componentCounts: Partial<Record<ComponentTypeId, number>>;
  findings: UxFinding[];
}

function findLine(content: string, pattern: RegExp): number | undefined {
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (pattern.test(lines[i])) return i + 1;
  }
  return undefined;
}

export function analyzeStaticComponents(
  $: CheerioAPI,
  file: ScannedFile,
  overrides: ProjectComponentOverrides = {}
): StaticComponentAnalysisResult {
  const findings: UxFinding[] = [];
  const counts: Partial<Record<ComponentTypeId, number>> = {};
  const viewSlug = file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root';

  const addCount = (id: ComponentTypeId, n: number) => {
    if (n > 0) counts[id] = (counts[id] || 0) + n;
  };

  // 1. Buttons
  const buttonsCount = $('button, input[type="submit"], input[type="button"], [role="button"]').length;
  addCount('button', buttonsCount);

  // 2. Menus / Navigation
  const navCount = $('nav, [role="navigation"], [role="menu"], [role="menubar"]').length;
  addCount('menu-navigation', navCount);

  // 3. Form Inputs
  const inputsCount = $('input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]), textarea').length;
  addCount('form-input', inputsCount);

  // 4. Dropdowns / Selects / Comboboxes
  const selects = $('select');
  const customDropdowns = $('[role="combobox"], [role="listbox"], [aria-haspopup="listbox"], [aria-haspopup="menu"]');
  addCount('dropdown-select', selects.length + customDropdowns.length);

  const maxSelectOpts = overrides.maxSelectOptionsBeforeSearch ?? 15;
  let binarySelectCount = 0;
  let overflowSelectCount = 0;

  selects.each((_, el) => {
    const options = $(el)
      .find('option')
      .filter((__, opt) => {
        const val = ($(opt).attr('value') ?? $(opt).text()).trim();
        const text = $(opt).text().trim().toLowerCase();
        if (!val && /^(seleccion|elige|choose|select|\-\-)/i.test(text)) return false;
        return text.length > 0;
      });
    const hasOptGroup = $(el).find('optgroup').length > 0;

    if (options.length === 2) {
      binarySelectCount++;
    } else if (options.length > maxSelectOpts && !hasOptGroup) {
      overflowSelectCount++;
    }
  });

  if (binarySelectCount > 0) {
    findings.push(
      enrichFindingMetadata({
        id: `COMP-SELECT-BINARY-${viewSlug}`,
        severity: 'medium',
        nielsenSeverity: 2,
        category: 'heuristics',
        topicId: 'esqueleto-e-interaccion',
        heuristicId: 'N7',
        componentType: 'dropdown-select',
        title: `${binarySelectCount} dropdown(s) <select> usado(s) para solo 2 opciones binarias en ${file.relativePath}`,
        description:
          'Se utiliza un menú desplegable `<select>` para elegir entre únicamente 2 opciones, ocultando las alternativas detrás de un clic adicional.',
        userImpact:
          'Añade fricción innecesaria (2 interacciones en vez de 1) y obliga a abrir el selector para descubrir las opciones disponibles.',
        frameworkReference: 'NN/g: Dropdowns (Pattern Fit) / WAI-ARIA APG: Switch & Radio',
        source: 'static',
        location: { file: file.relativePath, line: findLine(file.content, /<select\b/i) },
        recommendation:
          'Reemplazar selectores binarios por un Switch, Checkbox o Radio Group visible en 1 solo clic.',
      })
    );
  }

  if (overflowSelectCount > 0) {
    findings.push(
      enrichFindingMetadata({
        id: `COMP-SELECT-OVERFLOW-${viewSlug}`,
        severity: 'medium',
        nielsenSeverity: 2,
        category: 'heuristics',
        topicId: 'esqueleto-e-interaccion',
        heuristicId: 'N6',
        componentType: 'dropdown-select',
        title: `${overflowSelectCount} <select> con más de ${maxSelectOpts} opciones sin búsqueda ni <optgroup> en ${file.relativePath}`,
        description:
          `Se detectó un selector nativo con más de ${maxSelectOpts} opciones planas sin agrupación ni filtrado.`,
        userImpact:
          'Obliga a desplazarse manualmente por listas extensas, elevando el tiempo de selección y los errores (Ley de Hick).',
        frameworkReference: 'NN/g: Combobox vs Select / Carga Cognitiva',
        source: 'static',
        location: { file: file.relativePath, line: findLine(file.content, /<select\b/i) },
        recommendation:
          'Convertir selectores largos (> 15 ítems) en un Combobox con búsqueda/autocompletado o agrupar opciones con `<optgroup>`.',
      })
    );
  }

  let dropdownMissingExpanded = 0;
  $('[aria-haspopup="listbox"], [aria-haspopup="menu"], [role="combobox"]').each((_, el) => {
    if ($(el).attr('aria-expanded') === undefined) {
      dropdownMissingExpanded++;
    }
  });
  if (dropdownMissingExpanded > 0) {
    findings.push(
      enrichFindingMetadata({
        id: `COMP-DROPDOWN-ARIA-${viewSlug}`,
        severity: 'high',
        nielsenSeverity: 3,
        category: 'semantic_web',
        topicId: 'accesibilidad-digital',
        heuristicId: 'N1',
        componentType: 'dropdown-select',
        title: `${dropdownMissingExpanded} dropdown/combobox custom sin aria-expanded en ${file.relativePath}`,
        description:
          'Un control desplegable personalizado (`aria-haspopup` / `role="combobox"`) no expone `aria-expanded`.',
        userImpact:
          'Lectores de pantalla y tecnologías de asistencia no pueden saber si el menú desplegable está abierto o cerrado.',
        frameworkReference: 'WAI-ARIA APG: Combobox & Menu Button / WCAG 4.1.2',
        source: 'static',
        location: {
          file: file.relativePath,
          line: findLine(file.content, /(aria-haspopup|role=["']combobox["'])/i),
        },
        recommendation:
          'Añadir `aria-expanded="false|true"` y `aria-controls` vinculados al contenedor `role="listbox"` o `role="menu"`.',
      })
    );
  }

  // 5. Tabs
  const tablists = $('[role="tablist"]');
  const tabsEls = $('[role="tab"]');
  addCount('tabs', tablists.length > 0 ? tablists.length : tabsEls.length > 0 ? 1 : 0);

  const maxTabs = overrides.maxTabsCount ?? 7;
  let overloadedTablist = 0;
  let nestedTablist = 0;
  tablists.each((_, tl) => {
    const count = $(tl).find('[role="tab"]').length;
    if (count > maxTabs) overloadedTablist++;
    if ($(tl).find('[role="tablist"]').length > 0) nestedTablist++;
  });

  let tabsMissingSelected = 0;
  tabsEls.each((_, t) => {
    if ($(t).attr('aria-selected') === undefined) {
      tabsMissingSelected++;
    }
  });

  if (overloadedTablist > 0) {
    findings.push(
      enrichFindingMetadata({
        id: `COMP-TABS-OVERLOAD-${viewSlug}`,
        severity: 'medium',
        nielsenSeverity: 2,
        category: 'navigation',
        topicId: 'arquitectura-de-la-informacion',
        heuristicId: 'N8',
        componentType: 'tabs',
        title: `Contenedor de pestañas sobrecargado (> ${maxTabs} tabs) en ${file.relativePath}`,
        description: `Se detectó un \`role="tablist"\` con más de ${maxTabs} pestañas al mismo nivel.`,
        userImpact:
          'Satura la barra de pestañas, provoca saltos de línea o cortes en móvil y dificulta escanear las secciones.',
        frameworkReference: 'WAI-ARIA APG: Tabs / Ley de Hick',
        source: 'static',
        location: { file: file.relativePath, line: findLine(file.content, /role=["']tablist["']/i) },
        recommendation:
          'Mantener 2 a 7 pestañas claras o migrar a navegación lateral / menú de categorías.',
      })
    );
  }

  if (nestedTablist > 0) {
    findings.push(
      enrichFindingMetadata({
        id: `COMP-TABS-NESTED-${viewSlug}`,
        severity: 'medium',
        nielsenSeverity: 2,
        category: 'navigation',
        topicId: 'arquitectura-de-la-informacion',
        heuristicId: 'N8',
        componentType: 'tabs',
        title: `Pestañas anidadas (tabs dentro de tabs) en ${file.relativePath}`,
        description: 'Se detectó un `role="tablist"` contenido dentro de otro `role="tablist"`.',
        userImpact: 'Confunde la jerarquía de información y rompe el modelo mental de navegación en página.',
        frameworkReference: 'UI-Audit: Tabs / Arquitectura de Información',
        source: 'static',
        location: { file: file.relativePath, line: findLine(file.content, /role=["']tablist["']/i) },
        recommendation: 'Reemplazar el segundo nivel por filtros, sub-secciones con encabezados o navegación lateral.',
      })
    );
  }

  if (tabsMissingSelected > 0) {
    findings.push(
      enrichFindingMetadata({
        id: `COMP-TABS-ARIA-${viewSlug}`,
        severity: 'high',
        nielsenSeverity: 3,
        category: 'semantic_web',
        topicId: 'accesibilidad-digital',
        heuristicId: 'N1',
        componentType: 'tabs',
        title: `${tabsMissingSelected} pestaña(s) [role="tab"] sin aria-selected en ${file.relativePath}`,
        description: 'Los elementos `role="tab"` no declaran el atributo `aria-selected="true|false"`.',
        userImpact: 'Lectores de pantalla no anuncian cuál pestaña está actualmente seleccionada.',
        frameworkReference: 'WAI-ARIA APG: Tabs Pattern / WCAG 4.1.2',
        source: 'static',
        location: { file: file.relativePath, line: findLine(file.content, /role=["']tab["']/i) },
        recommendation: 'Declarar `aria-selected="true"` en la pestaña activa y `"false"` en el resto, vinculando `aria-controls`.',
      })
    );
  }

  // 6. Data Tables
  const tables = $('table, [role="table"], [role="grid"]');
  addCount('data-table', tables.length);

  let tablesWithoutHeaders = 0;
  let tablesWithoutName = 0;
  $('table').each((_, tbl) => {
    const hasRows = $(tbl).find('tr').length > 0;
    if (!hasRows) return;
    const hasTh = $(tbl).find('th').length > 0;
    if (!hasTh) tablesWithoutHeaders++;
    const hasName =
      $(tbl).find('caption').length > 0 ||
      Boolean($(tbl).attr('aria-label')) ||
      Boolean($(tbl).attr('aria-labelledby'));
    if (!hasName) tablesWithoutName++;
  });

  if (tablesWithoutHeaders > 0) {
    findings.push(
      enrichFindingMetadata({
        id: `COMP-TABLE-SEMANTICS-${viewSlug}`,
        severity: 'medium',
        nielsenSeverity: 2,
        category: 'semantic_web',
        topicId: 'accesibilidad-digital',
        heuristicId: 'N4',
        componentType: 'data-table',
        title: `${tablesWithoutHeaders} tabla(s) de datos sin encabezados semánticos <th> en ${file.relativePath}`,
        description: 'Se detectaron tablas `<table>` con filas de datos pero sin celdas de encabezado `<th>` ni `<thead>`.',
        userImpact: 'Los lectores de pantalla no pueden asociar cada dato con el nombre de su columna al navegar por celdas.',
        frameworkReference: 'WAI-ARIA APG: Table / WCAG 1.3.1 Info and Relationships',
        source: 'static',
        location: { file: file.relativePath, line: findLine(file.content, /<table\b/i) },
        recommendation: 'Estructurar encabezados con `<thead>`, `<th scope="col">` y agregar `<caption>` o `aria-label`.',
      })
    );
  } else if (tablesWithoutName > 0 && tables.length > 0) {
    findings.push(
      enrichFindingMetadata({
        id: `COMP-TABLE-NAME-${viewSlug}`,
        severity: 'low',
        nielsenSeverity: 1,
        category: 'semantic_web',
        topicId: 'accesibilidad-digital',
        componentType: 'data-table',
        title: `${tablesWithoutName} tabla(s) sin <caption> ni aria-label descriptivo en ${file.relativePath}`,
        description: 'La tabla tiene encabezados pero no declara un título accesible (`<caption>` o `aria-label`).',
        userImpact: 'Reduce el contexto inmediato al saltar entre tablas con tecnologías de asistencia.',
        frameworkReference: 'WAI-ARIA APG: Table / WCAG 1.3.1',
        source: 'static',
        location: { file: file.relativePath, line: findLine(file.content, /<table\b/i) },
        recommendation: 'Añadir un `<caption>` (visible o `sr-only`) o `aria-label` describiendo los datos de la tabla.',
      })
    );
  }

  // 7. Modals & Dialogs
  const modals = $('dialog, [role="dialog"], [role="alertdialog"]');
  addCount('modal-dialog', modals.length);

  let modalsMissingAria = 0;
  let modalsAmbiguousCta = 0;
  modals.each((_, m) => {
    const tag = m.tagName.toLowerCase();
    const hasLabel = Boolean($(m).attr('aria-labelledby') || $(m).attr('aria-label'));
    const hasModalAttr = tag === 'dialog' || $(m).attr('aria-modal') === 'true';
    if (!hasLabel || !hasModalAttr) {
      modalsMissingAria++;
    }

    const modalText = $(m).text().toLowerCase();
    if (/(cancelar|eliminar|borrar|delete|remove)/i.test(modalText)) {
      const btnLabels = $(m)
        .find('button')
        .map((__, b) => $(b).text().trim().toLowerCase())
        .get();
      if (btnLabels.includes('ok') || btnLabels.includes('aceptar') || (modalText.includes('cancelar') && btnLabels.includes('cancelar'))) {
        modalsAmbiguousCta++;
      }
    }
  });

  if (modalsMissingAria > 0) {
    findings.push(
      enrichFindingMetadata({
        id: `COMP-MODAL-ARIA-${viewSlug}`,
        severity: 'high',
        nielsenSeverity: 3,
        category: 'semantic_web',
        topicId: 'accesibilidad-digital',
        heuristicId: 'N4',
        componentType: 'modal-dialog',
        title: `${modalsMissingAria} modal/diálogo(s) sin aria-modal="true" o sin nombre accesible en ${file.relativePath}`,
        description: 'Se detectaron diálogos que omiten `aria-modal="true"` o la referencia `aria-labelledby`/`aria-label`.',
        userImpact: 'Los lectores de pantalla pueden leer contenido oculto detrás del fondo y no anuncian el título del diálogo.',
        frameworkReference: 'WAI-ARIA APG: Dialog (Modal) / WCAG 4.1.2',
        source: 'static',
        location: { file: file.relativePath, line: findLine(file.content, /(<dialog\b|role=["'](alert)?dialog["'])/i) },
        recommendation: 'Usar `<dialog>` nativo o declarar `role="dialog" aria-modal="true" aria-labelledby="modal-title"`.',
      })
    );
  }

  if (modalsAmbiguousCta > 0) {
    findings.push(
      enrichFindingMetadata({
        id: `COMP-MODAL-AMBIGUOUS-CTA-${viewSlug}`,
        severity: 'medium',
        nielsenSeverity: 2,
        category: 'ux_writing',
        topicId: 'ux-writing-y-microcopy',
        heuristicId: 'N5',
        componentType: 'modal-dialog',
        title: `Diálogo de confirmación con botones ambiguos ("Aceptar"/"OK"/"Cancelar") en ${file.relativePath}`,
        description: 'Un diálogo sobre una acción destructiva o de cancelación usa etiquetas genéricas que generan duda sobre qué botón ejecuta la acción.',
        userImpact: 'Aumenta el riesgo de confirmaciones o descartes accidentales bajo estrés.',
        frameworkReference: 'UX Writing: Confirmaciones Explícitas / Antipatrones de Modales',
        source: 'static',
        location: { file: file.relativePath, line: findLine(file.content, /(<dialog\b|role=["'](alert)?dialog["'])/i) },
        recommendation: 'Usar verbos explícitos que describan la consecuencia (ej. "Sí, cancelar pedido" y "Mantener pedido").',
      })
    );
  }

  // 8. Accordions
  const accordions = $('details, [class*="accordion" i], [data-accordion]');
  addCount('accordion', accordions.length);

  let nonSemanticAccordion = 0;
  $('[class*="accordion" i], [data-accordion]').each((_, acc) => {
    const clickableHeaders = $(acc).find('div[onclick], h2[onclick], h3[onclick], h4[onclick], span[onclick]');
    if (clickableHeaders.length > 0 && $(acc).find('button[aria-expanded], summary').length === 0) {
      nonSemanticAccordion++;
    }
  });
  if (nonSemanticAccordion > 0) {
    findings.push(
      enrichFindingMetadata({
        id: `COMP-ACCORDION-SEMANTICS-${viewSlug}`,
        severity: 'high',
        nielsenSeverity: 3,
        category: 'semantic_web',
        topicId: 'accesibilidad-digital',
        heuristicId: 'N3',
        componentType: 'accordion',
        title: `Acordeón con encabezados no semánticos (<div>/<h*> con onclick) en ${file.relativePath}`,
        description: 'El disparador del acordeón usa elementos no interactivos en lugar de `<summary>` o `<button aria-expanded>`.',
        userImpact: 'El contenido colapsable queda inaccesible para usuarios de teclado y lectores de pantalla.',
        frameworkReference: 'WAI-ARIA APG: Accordion Pattern / Primera Regla de ARIA',
        source: 'static',
        location: { file: file.relativePath, line: findLine(file.content, /accordion/i) },
        recommendation: 'Usar `<details><summary>` nativo o `<button type="button" aria-expanded="..." aria-controls="...">` dentro del encabezado.',
      })
    );
  }

  // 9. Tooltips & Popovers
  const tooltips = $('[role="tooltip"], [class*="tooltip" i], [data-tooltip]');
  addCount('tooltip-popover', tooltips.length);

  let interactiveTooltipCount = 0;
  $('[role="tooltip"]').each((_, tip) => {
    if ($(tip).find('a[href], button, input, select').length > 0) {
      interactiveTooltipCount++;
    }
  });
  if (interactiveTooltipCount > 0) {
    findings.push(
      enrichFindingMetadata({
        id: `COMP-TOOLTIP-INTERACTIVE-${viewSlug}`,
        severity: 'medium',
        nielsenSeverity: 2,
        category: 'heuristics',
        topicId: 'esqueleto-e-interaccion',
        heuristicId: 'N3',
        componentType: 'tooltip-popover',
        title: `Controles interactivos dentro de role="tooltip" en ${file.relativePath}`,
        description: 'Se colocaron botones, enlaces o inputs dentro de un `role="tooltip"` en lugar de un Popover/Dialog.',
        userImpact: 'Los tooltips se cierran al mover el puntero o perder foco y no soportan interacción estable por teclado.',
        frameworkReference: 'WAI-ARIA APG: Tooltip vs Popover / WCAG 1.4.13',
        source: 'static',
        location: { file: file.relativePath, line: findLine(file.content, /role=["']tooltip["']/i) },
        recommendation: 'Reservar tooltips solo para texto informativo breve; usar un Popover (`aria-expanded` + `role="dialog"`) si contiene acciones.',
      })
    );
  }

  // 10. Alerts, Banners & Toasts
  const liveAlerts = $('[role="alert"], [role="status"], [aria-live]');
  const visualAlerts = $('.toast, .snackbar, .alert-danger, .alert-error, .alert-warning, .error-banner, .error-message');
  addCount('toast-alert', Math.max(liveAlerts.length, visualAlerts.length));

  let alertsWithoutRole = 0;
  visualAlerts.each((_, al) => {
    const hasLive =
      Boolean($(al).attr('role') && ['alert', 'status'].includes(($(al).attr('role') || '').toLowerCase())) ||
      Boolean($(al).attr('aria-live')) ||
      $(al).closest('[role="alert"], [role="status"], [aria-live]').length > 0;
    if (!hasLive) alertsWithoutRole++;
  });

  if (alertsWithoutRole > 0) {
    findings.push(
      enrichFindingMetadata({
        id: `COMP-ALERT-NO-LIVE-REGION-${viewSlug}`,
        severity: 'medium',
        nielsenSeverity: 2,
        category: 'semantic_web',
        topicId: 'accesibilidad-digital',
        heuristicId: 'N1',
        componentType: 'toast-alert',
        title: `${alertsWithoutRole} alerta/toast visual(es) sin role="alert" ni role="status" en ${file.relativePath}`,
        description: 'Existen contenedores visuales de alerta o toast que no declaran una región viva ARIA (`role="alert"` / `role="status"`).',
        userImpact: 'Los cambios de estado o errores dinámicos pasan completamente desapercibidos para usuarios de lectores de pantalla.',
        frameworkReference: 'WAI-ARIA APG: Alert / WCAG 4.1.3 Status Messages',
        source: 'static',
        location: { file: file.relativePath, line: findLine(file.content, /(toast|snackbar|alert-danger|alert-error|error-banner)/i) },
        recommendation: 'Añadir `role="alert"` para errores críticos y `role="status" aria-live="polite"` para confirmaciones.',
      })
    );
  }

  return { componentCounts: counts, findings };
}
