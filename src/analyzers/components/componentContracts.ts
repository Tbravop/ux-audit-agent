import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AuditCheckStatus,
  ComponentAuditSummary,
  ComponentTypeId,
  LiveViewCapture,
  StaticFileAnalysis,
  UxFinding,
} from '../../types/audit.js';

export interface ComponentAntiPatternRule {
  code: string;
  description: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  reference: string;
}

export interface ComponentBestPracticeContract {
  id: ComponentTypeId;
  displayName: string;
  whenToUse: string;
  whenNotToUse: string;
  semanticHtmlFirst: string;
  requiredAriaAttributes: string[];
  keyboardContract: string[];
  requiredStates: string[];
  antiPatterns: ComponentAntiPatternRule[];
  apgReference: string;
}

export interface DesignDecisionOverrides {
  maxTopBarFilters?: number;
  maxTopBarHeightPx?: number;
  formChunkThreshold?: number;
  formWizardThreshold?: number;
  formCriticalSplitThreshold?: number;
  maxModalFormFields?: number;
  maxPrimaryKpis?: number;
  maxTopNavItems?: number;
}

export interface ProjectComponentOverrides {
  maxPrimaryButtonsPerSection?: number;
  maxSelectOptionsBeforeSearch?: number;
  minSelectOptionsBeforeRadio?: number;
  maxTabsCount?: number;
  customNotes?: Partial<Record<ComponentTypeId, string>>;
  designDecisions?: DesignDecisionOverrides;
}

export const ALL_COMPONENT_TYPE_IDS: ComponentTypeId[] = [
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
];

export const COMPONENT_CONTRACTS: Record<ComponentTypeId, ComponentBestPracticeContract> = {
  button: {
    id: 'button',
    displayName: 'Botones y CTAs',
    whenToUse: 'Acciones en página (enviar, guardar, abrir diálogo, aplicar filtro). Máximo 1 CTA primario por bloque o modal.',
    whenNotToUse: 'Navegación entre rutas/URLs reales (usar <a href>); limpiar formularios (evitar type="reset").',
    semanticHtmlFirst: '<button type="button|submit"> con texto explícito o aria-label; ícono decorativo aria-hidden="true".',
    requiredAriaAttributes: ['aria-label (si solo ícono)', 'aria-pressed (si toggle)', 'aria-busy (si cargando)'],
    keyboardContract: ['Tab recibe foco', 'Enter y Space activan', ':focus-visible con contraste >= 3:1'],
    requiredStates: ['default', 'hover', 'active', 'focus-visible', 'disabled', 'loading'],
    antiPatterns: [
      { code: 'COMP-BTN-MULTI-PRIMARY', description: 'Más de un CTA primario saturado compitiendo en el mismo bloque/barra.', severity: 'medium', reference: 'Enterprise Patterns: Jerarquía de Botones' },
      { code: 'COMP-BTN-RESET', description: 'Botón type="reset" / Limpiar en formularios web.', severity: 'high', reference: 'Antipatrones de Formularios / Nielsen #5' },
      { code: 'COMP-BTN-NON-SEMANTIC', description: 'Contenedor div/span con onclick en lugar de <button>.', severity: 'high', reference: 'Primera Regla de ARIA / WCAG 4.1.2' },
    ],
    apgReference: 'WAI-ARIA APG: Button / WCAG 4.1.2 & 2.5.8',
  },
  'menu-navigation': {
    id: 'menu-navigation',
    displayName: 'Menús y Navegación',
    whenToUse: 'Navegación persistente L1 con 5–7 ítems máx. (Ley de Hick) y máx. 2 niveles en submenús.',
    whenNotToUse: 'Ocultar toda la navegación principal tras hamburguesa en desktop con espacio libre; menús solo :hover.',
    semanticHtmlFirst: '<nav aria-label="..."> + <ul>/<li> + <a href="..."> con aria-current="page" en la vista activa.',
    requiredAriaAttributes: ['aria-label (en <nav>)', 'aria-current="page"', 'aria-expanded / aria-haspopup="menu" en submenús'],
    keyboardContract: ['Tab recorre enlaces', 'ArrowDown/ArrowUp en role="menu"', 'Escape cierra submenú y devuelve foco'],
    requiredStates: ['default', 'hover', 'active/current', 'focus-visible', 'expanded/collapsed'],
    antiPatterns: [
      { code: 'COMP-MENU-NO-CURRENT', description: 'Menú principal sin indicador visual ni aria-current="page".', severity: 'medium', reference: 'WAI-ARIA APG: Disclosure Navigation / Nielsen #1' },
      { code: 'COMP-MENU-HOVER-ONLY', description: 'Submenú desplegable dependiente solo de :hover (inaccesible en teclado y móvil).', severity: 'high', reference: 'WCAG 2.1.1 / Diseño Responsive' },
    ],
    apgReference: 'WAI-ARIA APG: Menu & Disclosure Navigation / Ley de Hick',
  },
  'dropdown-select': {
    id: 'dropdown-select',
    displayName: 'Dropdowns, Selects y Comboboxes',
    whenToUse: '5–15 opciones en <select> o dropdown estándar; > 15 opciones con Combobox buscable.',
    whenNotToUse: '2 opciones binarias (usar Switch/Checkbox); 3–4 opciones cortas visibles (preferir Radio o Segmented Control).',
    semanticHtmlFirst: '<label for> + <select> nativo; si es custom, botón con aria-haspopup="listbox" + aria-expanded + role="listbox"/"option".',
    requiredAriaAttributes: ['aria-expanded', 'aria-controls', 'aria-haspopup="listbox"', 'aria-selected (en options)'],
    keyboardContract: ['Enter/Space/ArrowDown abre', 'ArrowDown/ArrowUp navega opciones', 'Escape cierra y restaura foco'],
    requiredStates: ['default', 'open', 'option-focused', 'selected', 'disabled', 'error', 'empty'],
    antiPatterns: [
      { code: 'COMP-SELECT-BINARY', description: '<select> usado para 2 opciones binarias en lugar de Switch/Checkbox.', severity: 'medium', reference: 'NN/g: Dropdowns / Pattern Fit' },
      { code: 'COMP-SELECT-OVERFLOW', description: '<select> con > 15 opciones sin búsqueda ni <optgroup>.', severity: 'medium', reference: 'NN/g: Combobox vs Select / Carga Cognitiva' },
      { code: 'COMP-DROPDOWN-KEYBOARD', description: 'Dropdown custom sin soporte de ArrowDown/Escape o sin aria-expanded.', severity: 'high', reference: 'WAI-ARIA APG: Combobox & Listbox' },
    ],
    apgReference: 'WAI-ARIA APG: Combobox & Listbox / NN/g Dropdowns',
  },
  'modal-dialog': {
    id: 'modal-dialog',
    displayName: 'Modales y Diálogos',
    whenToUse: 'Decisiones obligatorias, confirmaciones destructivas irreversibles o sub-tareas enfocadas (máx. 1 a la vez).',
    whenNotToUse: 'Errores/éxitos simples inline; modales apilados; modales de pantalla completa en móvil.',
    semanticHtmlFirst: '<dialog> nativo o role="dialog"/"alertdialog" + aria-modal="true" + aria-labelledby.',
    requiredAriaAttributes: ['role="dialog" o <dialog>', 'aria-modal="true"', 'aria-labelledby / aria-label'],
    keyboardContract: ['Focus trap (Tab cicla dentro del diálogo)', 'Escape cierra el diálogo', 'Foco retorna al disparador al cerrar'],
    requiredStates: ['open', 'closing', 'loading (en CTA destructivo)'],
    antiPatterns: [
      { code: 'COMP-MODAL-ARIA', description: 'Diálogo sin aria-modal="true" o sin nombre accesible (aria-labelledby/aria-label).', severity: 'high', reference: 'WAI-ARIA APG: Dialog (Modal)' },
      { code: 'COMP-MODAL-FOCUS-TRAP', description: 'El foco de Tab escapa del modal al fondo o no retorna al cerrar.', severity: 'high', reference: 'WAI-ARIA APG: Dialog Focus Management' },
      { code: 'COMP-MODAL-AMBIGUOUS-CTA', description: 'Botones ambiguos en diálogo destructivo ("Cancelar" / "Aceptar").', severity: 'medium', reference: 'UX Writing / Antipatrones de Modales' },
    ],
    apgReference: 'WAI-ARIA APG: Dialog (Modal) / WCAG 2.4.3',
  },
  tabs: {
    id: 'tabs',
    displayName: 'Pestañas (Tabs)',
    whenToUse: '2 a 7 secciones mutuamente excluyentes del mismo nivel de información.',
    whenNotToUse: 'Pasos secuenciales obligatorios (usar Stepper/Wizard) ni tabs anidados dentro de tabs.',
    semanticHtmlFirst: 'role="tablist" + <button role="tab" aria-selected> + role="tabpanel" con aria-labelledby.',
    requiredAriaAttributes: ['role="tablist"', 'role="tab"', 'aria-selected="true|false"', 'aria-controls / aria-labelledby'],
    keyboardContract: ['ArrowRight/ArrowLeft cambian pestaña', 'Home/End saltan a primera/última', 'Tab mueve foco al tabpanel'],
    requiredStates: ['default', 'selected', 'hover', 'focus-visible', 'disabled'],
    antiPatterns: [
      { code: 'COMP-TABS-OVERLOAD', description: 'Más de 7 pestañas en un mismo tablist sin control de overflow.', severity: 'medium', reference: 'UI-Audit: Tabs / Ley de Hick' },
      { code: 'COMP-TABS-ARIA', description: 'Pestañas sin aria-selected o sin vinculación con tabpanel.', severity: 'high', reference: 'WAI-ARIA APG: Tabs Pattern' },
      { code: 'COMP-TABS-KEYBOARD', description: 'Pestañas no navegables con ArrowRight/ArrowLeft.', severity: 'medium', reference: 'WAI-ARIA APG: Tabs Keyboard Interaction' },
    ],
    apgReference: 'WAI-ARIA APG: Tabs Pattern / UI-Audit: Navigation',
  },
  'form-input': {
    id: 'form-input',
    displayName: 'Campos de Formulario e Inputs',
    whenToUse: 'Captura mínima necesaria de datos en 1 columna con etiquetas persistentes y pistas de formato.',
    whenNotToUse: 'Placeholder como único label; formularios planos de ≥ 8 campos sin <fieldset> ni pasos.',
    semanticHtmlFirst: '<label for="id"> visible + <input type="email|tel|number|date|text"> + <fieldset>/<legend>.',
    requiredAriaAttributes: ['aria-invalid="true" (en error)', 'aria-describedby (ayuda/error)', 'autocomplete'],
    keyboardContract: ['Tab vertical lógico', 'Foco al primer campo inválido al fallar envío'],
    requiredStates: ['empty', 'filled', 'focus-visible', 'valid', 'invalid', 'disabled', 'read-only'],
    antiPatterns: [
      { code: 'COMP-INPUT-NO-LABEL', description: 'Input sin <label> visible (dependiendo solo de placeholder).', severity: 'high', reference: 'WCAG 3.3.2 / Antipatrones de Formularios' },
      { code: 'COMP-FORM-NO-ERROR-LINK', description: 'Validación sin aria-invalid / aria-describedby ni texto humano.', severity: 'high', reference: 'WCAG 3.3.1 & 3.3.3 / Nielsen #9' },
    ],
    apgReference: 'WCAG 3.3 Input Assistance / Enterprise Forms',
  },
  'data-table': {
    id: 'data-table',
    displayName: 'Tablas de Datos',
    whenToUse: 'Comparación estructurada multi-atributo con ordenamiento, filtros, búsqueda y scroll contenido en móvil.',
    whenNotToUse: 'Maquetación de layout general o listados móviles con demasiadas columnas sin estrategia responsive.',
    semanticHtmlFirst: '<table> + <caption>/aria-label + <thead> + <th scope="col|row"> + <tbody>.',
    requiredAriaAttributes: ['<caption> o aria-label', 'scope="col|row"', 'aria-sort (si ordenable)'],
    keyboardContract: ['Botones de ordenamiento y fila operables con teclado', 'Contenedor scroll horizontal enfocable'],
    requiredStates: ['loading (skeleton)', 'empty (con CTA)', 'error (con Reintentar)', 'sorted', 'filtered'],
    antiPatterns: [
      { code: 'COMP-TABLE-SEMANTICS', description: 'Tabla sin <thead>/<th scope> ni <caption>/aria-label.', severity: 'medium', reference: 'WAI-ARIA APG: Table / WCAG 1.3.1' },
      { code: 'COMP-TABLE-MOBILE-OVERFLOW', description: 'Tabla ancha desbordando el viewport móvil sin contenedor overflow-x.', severity: 'high', reference: 'Diseño Responsive / WCAG 1.4.10' },
    ],
    apgReference: 'WAI-ARIA APG: Table & Grid / Enterprise Data Display',
  },
  'tooltip-popover': {
    id: 'tooltip-popover',
    displayName: 'Tooltips y Popovers',
    whenToUse: 'Tooltip para aclaración breve de texto no esencial; Popover para filtros avanzados o controles interactivos.',
    whenNotToUse: 'Ocultar información crítica o botones dentro de un tooltip; tooltips accesibles solo con :hover.',
    semanticHtmlFirst: 'Tooltip: role="tooltip" + aria-describedby. Popover: <button aria-expanded aria-controls>.',
    requiredAriaAttributes: ['role="tooltip" + aria-describedby', 'aria-expanded (en popover)'],
    keyboardContract: ['Tooltip visible en :hover y :focus', 'Escape cierra sin mover puntero (WCAG 1.4.13)'],
    requiredStates: ['hidden', 'visible (hover/focus/click)'],
    antiPatterns: [
      { code: 'COMP-TOOLTIP-HOVER-ONLY', description: 'Tooltip dependiente solo de :hover o title="" para ayuda clave.', severity: 'medium', reference: 'WCAG 1.4.13 Content on Hover or Focus' },
      { code: 'COMP-TOOLTIP-INTERACTIVE', description: 'Controles interactivos (botones/enlaces) dentro de role="tooltip".', severity: 'medium', reference: 'WAI-ARIA APG: Tooltip vs Popover' },
    ],
    apgReference: 'WAI-ARIA APG: Tooltip / WCAG 1.4.13',
  },
  accordion: {
    id: 'accordion',
    displayName: 'Acordeones',
    whenToUse: 'Divulgación progresiva de secciones independientes o FAQs reales del producto.',
    whenNotToUse: 'Cuando el usuario debe comparar simultáneamente varias secciones a la vez.',
    semanticHtmlFirst: '<details>/<summary> nativo o heading + <button aria-expanded aria-controls>.',
    requiredAriaAttributes: ['aria-expanded="true|false"', 'aria-controls'],
    keyboardContract: ['Enter y Space alternan expansión', 'Tab recorre encabezados'],
    requiredStates: ['collapsed', 'expanded', 'hover', 'focus-visible', 'disabled'],
    antiPatterns: [
      { code: 'COMP-ACCORDION-SEMANTICS', description: 'Encabezado de acordeón en <div>/<h3 onClick> sin <button>/<summary> ni aria-expanded.', severity: 'high', reference: 'WAI-ARIA APG: Accordion Pattern' },
    ],
    apgReference: 'WAI-ARIA APG: Accordion Pattern',
  },
  'toast-alert': {
    id: 'toast-alert',
    displayName: 'Alertas, Banners y Toasts',
    whenToUse: 'Toast para confirmaciones breves (3–5s, con Deshacer si aplica); Banner/Inline persistente para errores que exigen acción.',
    whenNotToUse: 'Auto-descartar errores críticos en un toast temporal; mostrar códigos técnicos internos.',
    semanticHtmlFirst: 'role="status" (aria-live="polite") para éxito/info; role="alert" (aria-live="assertive") para errores.',
    requiredAriaAttributes: ['role="alert" o role="status"', 'aria-live="assertive|polite"'],
    keyboardContract: ['Botones de cierre/Deshacer/Reintentar accesibles por Tab + Enter/Space'],
    requiredStates: ['info', 'success', 'warning', 'error', 'dismissed'],
    antiPatterns: [
      { code: 'COMP-ALERT-NO-LIVE-REGION', description: 'Banner/toast de alerta visual sin role="alert" ni role="status".', severity: 'medium', reference: 'WAI-ARIA APG: Alert / WCAG 4.1.3' },
      { code: 'COMP-ALERT-COLOR-ONLY', description: 'Estado de alerta comunicado únicamente mediante color.', severity: 'medium', reference: 'WCAG 1.4.1 Use of Color' },
    ],
    apgReference: 'WAI-ARIA APG: Alert / WCAG 4.1.3 Status Messages',
  },
};

export function parseComponentFilterInput(raw?: string): ComponentTypeId[] | undefined {
  if (!raw || !raw.trim()) return undefined;
  const tokens = raw
    .split(/[\s,;]+/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  if (tokens.length === 0) return undefined;

  const matched = new Set<ComponentTypeId>();
  for (const token of tokens) {
    const exact = ALL_COMPONENT_TYPE_IDS.find(
      (id) => id === token || id.startsWith(token) || id.includes(token)
    );
    if (exact) matched.add(exact);
  }
  return matched.size > 0 ? Array.from(matched) : undefined;
}

export async function loadProjectComponentOverrides(
  sourceDir?: string
): Promise<ProjectComponentOverrides> {
  if (!sourceDir) return {};
  const candidates = [
    path.join(path.resolve(sourceDir), '.ux-audit', 'components.json'),
    path.join(path.resolve(sourceDir), 'ux-audit.components.json'),
  ];
  for (const filePath of candidates) {
    try {
      const raw = await fs.readFile(filePath, 'utf-8');
      const parsed = JSON.parse(raw) as ProjectComponentOverrides;
      if (parsed && typeof parsed === 'object') {
        return parsed;
      }
    } catch {
      // Optional file
    }
  }
  return {};
}

export function inferComponentTypeFromFinding(finding: UxFinding): ComponentTypeId | undefined {
  if (finding.componentType) return finding.componentType;
  const id = finding.id.toUpperCase();

  if (id.startsWith('COMP-BTN') || id.startsWith('A11Y-BTN') || id.startsWith('A11Y-NON-SEMANTIC-CLICK') || id.startsWith('TAX-CTA') || id.startsWith('LIVE-FLOW-DEAD-CONTROL') || id.startsWith('LIVE-TOUCH') || id.startsWith('LIVE-CURSOR') || id.startsWith('FORM-RESET-BTN')) {
    return 'button';
  }
  if (id.startsWith('COMP-MENU') || id.startsWith('NAV-') || id.startsWith('LIVE-NAV')) {
    return 'menu-navigation';
  }
  if (id.startsWith('COMP-SELECT') || id.startsWith('COMP-DROPDOWN') || id.startsWith('LIVE-FLOW-FILTER')) {
    return 'dropdown-select';
  }
  if (id.startsWith('COMP-MODAL') || id.startsWith('LIVE-MOBILE-MODAL') || id.startsWith('LIVE-FLOW-MODAL')) {
    return 'modal-dialog';
  }
  if (id.startsWith('COMP-TABS')) {
    return 'tabs';
  }
  if (id.startsWith('COMP-INPUT') || id.startsWith('COMP-FORM') || id.startsWith('FORM-') || id.startsWith('LIVE-FLOW-NO-VALIDATION')) {
    return 'form-input';
  }
  if (id.startsWith('COMP-TABLE')) {
    return 'data-table';
  }
  if (id.startsWith('COMP-TOOLTIP') || id.startsWith('MOBILE-HOVER')) {
    return 'tooltip-popover';
  }
  if (id.startsWith('COMP-ACCORDION')) {
    return 'accordion';
  }
  if (id.startsWith('COMP-ALERT') || id.startsWith('STATE-ERR') || id.startsWith('STATE-SUCCESS') || id.startsWith('LIVE-ERR500') || id.startsWith('ERR-CRYPTIC')) {
    return 'toast-alert';
  }
  return undefined;
}

export function buildComponentAuditSummary(params: {
  staticFiles: StaticFileAnalysis[];
  liveCaptures: LiveViewCapture[];
  findings: UxFinding[];
  componentFilter?: ComponentTypeId[];
}): ComponentAuditSummary[] {
  const { staticFiles, liveCaptures, findings, componentFilter } = params;
  const targetIds = componentFilter && componentFilter.length > 0 ? componentFilter : ALL_COMPONENT_TYPE_IDS;

  const instanceCounts = new Map<ComponentTypeId, number>();
  for (const id of ALL_COMPONENT_TYPE_IDS) {
    instanceCounts.set(id, 0);
  }

  for (const sf of staticFiles) {
    if (!sf.componentCounts) continue;
    for (const [k, v] of Object.entries(sf.componentCounts)) {
      const id = k as ComponentTypeId;
      if (typeof v === 'number' && v > 0) {
        instanceCounts.set(id, (instanceCounts.get(id) || 0) + v);
      }
    }
  }

  for (const cap of liveCaptures) {
    if (!cap.componentCounts) continue;
    for (const [k, v] of Object.entries(cap.componentCounts)) {
      const id = k as ComponentTypeId;
      if (typeof v === 'number' && v > 0) {
        instanceCounts.set(id, Math.max(instanceCounts.get(id) || 0, v));
      }
    }
  }

  const summaries: ComponentAuditSummary[] = [];

  for (const id of targetIds) {
    const contract = COMPONENT_CONTRACTS[id];
    const matched = findings.filter((f) => inferComponentTypeFromFinding(f) === id);
    const instances = instanceCounts.get(id) || 0;
    const criticalCount = matched.filter((f) => f.severity === 'critical').length;
    const highCount = matched.filter((f) => f.severity === 'high').length;

    let status: AuditCheckStatus;
    let keyNotes: string;

    if (instances === 0 && matched.length === 0) {
      status = 'na';
      keyNotes = 'No se detectaron instancias de este componente en las vistas analizadas.';
    } else if (matched.length === 0) {
      status = 'pass';
      keyNotes = `${instances} instancia(s) detectadas sin incumplimientos deterministas del contrato.`;
    } else if (criticalCount > 0 || highCount > 0) {
      status = 'fail';
      keyNotes = `${matched.length} hallazgo(s) (N4:${criticalCount} · N3:${highCount}): ${matched[0].title}`;
    } else {
      status = 'warn';
      keyNotes = `${matched.length} hallazgo(s) de mejora: ${matched[0].title}`;
    }

    summaries.push({
      componentType: id,
      displayName: contract.displayName,
      instancesDetected: Math.max(instances, matched.length > 0 ? 1 : 0),
      status,
      findingsCount: matched.length,
      criticalCount,
      highCount,
      apgReference: contract.apgReference,
      keyNotes,
    });
  }

  return summaries;
}

export function formatComponentContractsForPrompt(
  componentAudit: ComponentAuditSummary[],
  overrides?: ProjectComponentOverrides
): string {
  const active = componentAudit.filter((c) => c.status !== 'na');
  if (active.length === 0) return '';

  const lines = [
    '### Contratos de Mejores Prácticas de los Componentes Detectados (WAI-ARIA APG / NN/g):',
  ];
  for (const item of active) {
    const c = COMPONENT_CONTRACTS[item.componentType];
    const customNote = overrides?.customNotes?.[item.componentType];
    lines.push(
      `- **${c.displayName} (\`${c.id}\`, ${item.instancesDetected} inst., estado: ${item.status.toUpperCase()}):** ` +
        `Usar cuando: ${c.whenToUse} Evitar: ${c.whenNotToUse} ` +
        `Semántica: ${c.semanticHtmlFirst} Teclado: ${c.keyboardContract.join('; ')}. ` +
        `Ref: ${c.apgReference}.` +
        (customNote ? ` Regla del equipo: ${customNote}` : '')
    );
  }
  return lines.join('\n');
}
