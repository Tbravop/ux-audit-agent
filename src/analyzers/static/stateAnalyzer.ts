import { enrichFindingMetadata } from '../../agent/scoringEngine.js';
import type {
  StateCoverageStatus,
  UxFinding,
  ViewStateCoverage,
} from '../../types/audit.js';
import type { ScannedFile } from './fileScanner.js';

function findFirstLine(content: string, pattern: RegExp): number | undefined {
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (pattern.test(lines[i])) {
      return i + 1;
    }
  }
  return undefined;
}

const ASYNC_PATTERN =
  /\b(fetch\s*\(|axios\b|XMLHttpRequest|useQuery\b|useMutation\b|useEffect\s*\(|async\s+function|\basync\s*\(|await\s+|getServerSideProps|loadData|loadProducts)\b/i;

const LOADING_SIGNAL_PATTERN =
  /(skeleton|spinner|shimmer|aria-busy|role=["']progressbar["']|role=["']status["']|isLoading|isPending|loading-state|loader|cargando|loading\.\.\.|<Suspense|data-loading)/i;

const ERROR_UI_PATTERN =
  /(role=["']alert["']|aria-live=["'](assertive|polite)["']|error-state|error-message|alert-danger|alert-error|ErrorBoundary|isError|retry|reintentar|volver a intentar|ocurri[oó] un error|something went wrong|failed to load)/i;

const ERROR_CATCH_PATTERN = /(\.catch\s*\(|\bcatch\s*\(|try\s*\{|onError\b|!res(ponse)?\.ok)/i;

const DATA_LIST_PATTERN =
  /(<table\b|tbody|\.map\s*\(|v-for=|{#each|innerHTML\s*=|appendChild|product-list|item-list|data-grid|results-list|catalog|lista)/i;

const EMPTY_STATE_PATTERN =
  /(empty-state|no-results|sin resultados|no hay (datos|elementos|productos|resultados)|vac[ií]o|no items found|nothing here|length\s*===?\s*0|!\s*[a-zA-Z0-9_]+\.length)/i;

const FORM_PATTERN = /(<form\b|onSubmit=|addEventListener\s*\(\s*['"]submit['"])/i;

const FORM_VALIDATION_PATTERN =
  /(aria-invalid|aria-describedby|invalid-feedback|field-error|error-text|setCustomValidity|checkValidity|validateForm|formErrors|touched\.|errors\.)/i;

const SUBMIT_DISABLE_PATTERN =
  /(disabled\s*=\s*(true|\{.*?(submitting|loading|pending))|isSubmitting|aria-busy)/i;

const SUCCESS_FEEDBACK_PATTERN =
  /(toast|snackbar|alert-success|success-message|status-banner|confirmaci[oó]n|guardado con [eé]xito|enviado correctamente|saved successfully|order confirmed|pedido confirmado)/i;

const DESTRUCTIVE_ACTION_PATTERN =
  /(eliminar|borrar|quitar todo|vaciar carrito|cancelar cuenta|delete account|remove all|permanently delete)/i;

const CONFIRMATION_GUARD_PATTERN =
  /(window\.confirm|\bconfirm\s*\(|confirm-modal|confirm-dialog|role=["']alertdialog["']|deshacer|undo)/i;

const OUTLINE_NONE_PATTERN = /outline\s*:\s*(none|0)\b/i;
const FOCUS_VISIBLE_PATTERN = /:focus-visible\b|focus-visible:/i;
const MOTION_PATTERN = /(@keyframes\b|\banimation\s*:|animate-(bounce|pulse|ping|spin))/i;
const REDUCED_MOTION_PATTERN = /(prefers-reduced-motion|motion-reduce:)/i;
const PREMATURE_EMPTY_EXPR_PATTERN =
  /\{[^}\n]{0,120}\.length\s*===?\s*0\s*(\?|&&)[^}\n]{0,120}\}/i;
const LOADING_GUARD_IN_EXPR_PATTERN = /(loading|isLoading|isPending|fetching|status)/i;
const ACTIONABLE_EMPTY_PATTERN = /(<button\b|<a\b|onClick=|href=|reintentar|limpiar|crear|agregar|nuevo)/i;
const BARE_EMPTY_TEXT_PATTERN =
  /((?:class|className)=["'][^"']*empty-state[^"']*["'][^>]*>\s*(no data|sin datos|sin resultados|no results|vac[ií]o|nothing here)[^<]{0,25}<\/)/i;

export function analyzeStaticStates(file: ScannedFile): {
  coverage: ViewStateCoverage;
  findings: UxFinding[];
} {
  const { content, relativePath, viewId } = file;
  const findings: UxFinding[] = [];
  const notes: string[] = [];

  // Shared CSS/style accessibility checks (focus outline & reduced motion)
  if (OUTLINE_NONE_PATTERN.test(content) && !FOCUS_VISIBLE_PATTERN.test(content)) {
    findings.push({
      id: `A11Y-OUTLINE-NONE-${viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
      severity: 'high',
      category: 'accessibility',
      title: `Eliminación de foco de teclado (outline: none) sin reemplazo en ${relativePath}`,
      description:
        'Se detectó `outline: none` o `outline: 0` sin un estilo de reemplazo `:focus-visible` de alto contraste.',
      userImpact:
        'Los usuarios que navegan con teclado pierden por completo el indicador de dónde está el foco actual.',
      frameworkReference: 'WCAG 2.4.7 Focus Visible / AntiSlop R-32',
      source: 'static',
      location: { file: relativePath, line: findFirstLine(content, OUTLINE_NONE_PATTERN) },
      evidence: 'Regla `outline: none` / `outline: 0` sin selector `:focus-visible`.',
      recommendation:
        'Conservar el outline nativo o reemplazarlo por `:focus-visible { outline: 2px solid var(--focus-color); outline-offset: 2px; }` con contraste >= 3:1.',
    });
  }

  if (MOTION_PATTERN.test(content) && !REDUCED_MOTION_PATTERN.test(content)) {
    findings.push({
      id: `A11Y-REDUCED-MOTION-${viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
      severity: 'low',
      category: 'accessibility',
      title: `Animaciones sin soporte para prefers-reduced-motion en ${relativePath}`,
      description:
        'Se definen animaciones CSS o utilidades de movimiento sin respetar la preferencia del sistema operativo `prefers-reduced-motion: reduce`.',
      userImpact:
        'El movimiento continuo o abrupto puede provocar mareo o fatiga en personas con sensibilidad vestibular.',
      frameworkReference: 'WCAG 2.3.3 Animation from Interactions / AntiSlop R-39',
      source: 'static',
      location: { file: relativePath, line: findFirstLine(content, MOTION_PATTERN) },
      evidence: 'Animación detectada sin media query `@media (prefers-reduced-motion: reduce)` ni `motion-reduce:`.',
      recommendation:
        'Añadir `@media (prefers-reduced-motion: reduce)` o utilidades `motion-reduce:animate-none` para detener animaciones no esenciales.',
    });
  }

  if (file.fileType === 'css') {
    return {
      coverage: {
        viewId,
        sourcePath: relativePath,
        hasAsyncOperations: false,
        hasForms: false,
        hasDataLists: false,
        loadingState: 'not_applicable',
        errorState: 'not_applicable',
        emptyState: 'not_applicable',
        successFeedback: 'not_applicable',
        formValidation: 'not_applicable',
        notes: ['Hoja de estilos CSS'],
      },
      findings,
    };
  }

  const hasAsync = ASYNC_PATTERN.test(content);
  const hasLoadingSignal = LOADING_SIGNAL_PATTERN.test(content);
  const hasErrorUi = ERROR_UI_PATTERN.test(content);
  const hasErrorCatch = ERROR_CATCH_PATTERN.test(content);
  const hasDataLists = DATA_LIST_PATTERN.test(content);
  const hasEmptyState = EMPTY_STATE_PATTERN.test(content);
  const hasForms = FORM_PATTERN.test(content);
  const hasFormValidation = FORM_VALIDATION_PATTERN.test(content);
  const hasSubmitDisable = SUBMIT_DISABLE_PATTERN.test(content);
  const hasSuccessFeedback = SUCCESS_FEEDBACK_PATTERN.test(content);
  const hasDestructiveAction = DESTRUCTIVE_ACTION_PATTERN.test(content);
  const hasConfirmationGuard = CONFIRMATION_GUARD_PATTERN.test(content);

  // 1. Loading State
  let loadingState: StateCoverageStatus = 'not_applicable';
  if (hasAsync || hasForms) {
    if (hasLoadingSignal && (!hasForms || hasSubmitDisable)) {
      loadingState = 'present';
    } else if (hasLoadingSignal || hasSubmitDisable) {
      loadingState = 'partial';
      notes.push('Estado de carga parcial: falta proteger envío de formulario o aria-busy.');
    } else {
      loadingState = 'missing';
      const line = findFirstLine(content, hasAsync ? ASYNC_PATTERN : FORM_PATTERN);
      findings.push({
        id: `STATE-LOAD-${viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
        severity: 'critical',
        category: 'loading_state',
        title: `Ausencia de estado de carga en ${relativePath}`,
        description:
          'Se detectaron operaciones asíncronas o envío de formularios sin ningún indicador visual de carga (skeleton, spinner, barra de progreso o atributo aria-busy).',
        userImpact:
          'En conexiones lentas o respuestas tardías del servidor, la interfaz parece congelada o rota, provocando clics repetidos, envíos duplicados y abandono del usuario.',
        frameworkReference: 'Nielsen #1: Visibilidad del estado del sistema / UI-Audit: Feedback',
        source: 'static',
        location: { file: relativePath, line },
        evidence: hasAsync
          ? 'Operación asíncrona (fetch/async) sin estado loading/skeleton/aria-busy asociado.'
          : 'Formulario sin bloqueo de botón ni indicador de progreso al enviar.',
        recommendation:
          'Añadir un contenedor con skeleton o spinner anunciado mediante role="status" y aria-busy="true", y deshabilitar el botón de envío mientras la solicitud está en curso.',
        codeSnippet: `<div id="loading-state" role="status" aria-live="polite" aria-busy="true" class="ux-skeleton">Cargando contenido...</div>`,
      });
    }
  }

  // 2. Error State
  let errorState: StateCoverageStatus = 'not_applicable';
  if (hasAsync || hasForms) {
    if (hasErrorUi && hasErrorCatch) {
      errorState = 'present';
    } else if (hasErrorCatch && !hasErrorUi) {
      errorState = 'partial';
      const line = findFirstLine(content, ERROR_CATCH_PATTERN);
      notes.push('Se capturan errores en JS pero no existe UI visible ni acción de recuperación.');
      findings.push({
        id: `STATE-ERR-UI-${viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
        severity: 'high',
        category: 'error_state',
        title: `Manejo de errores silencioso o sin recuperación en ${relativePath}`,
        description:
          'El código captura excepciones (try/catch), pero carece de una región de error visible accesible (role="alert") y una acción clara de recuperación (ej. botón Reintentar).',
        userImpact:
          'Cuando ocurre un fallo de red o del servidor, el usuario no sabe qué pasó ni cómo recuperarse del problema.',
        frameworkReference: 'Nielsen #9: Reconocimiento y recuperación de errores / UI-Audit: Error Handling',
        source: 'static',
        location: { file: relativePath, line },
        evidence: 'Bloque try/catch detectado sin región role="alert" ni botón de reintento.',
        recommendation:
          'Renderizar un bloque de error humano y accionable con role="alert", explicando qué ocurrió y ofreciendo un botón "Reintentar".',
        codeSnippet: `<div role="alert" class="ux-error-banner"><p>No pudimos cargar los datos. Verifica tu conexión.</p><button type="button" onclick="retryLoad()">Reintentar</button></div>`,
      });
    } else if (!hasErrorUi) {
      errorState = 'missing';
      const line = findFirstLine(content, hasAsync ? ASYNC_PATTERN : FORM_PATTERN);
      findings.push({
        id: `STATE-ERR-${viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
        severity: 'critical',
        category: 'error_state',
        title: `Ausencia total de estado de error en ${relativePath}`,
        description:
          'No se detecta captura de fallos de red/servidor ni interfaz para comunicar errores al usuario.',
        userImpact:
          'Ante cualquier error HTTP 4xx/5xx o caída de red, la vista quedará en blanco o en un estado inconsistente sin explicación ni camino de salida.',
        frameworkReference: 'Nielsen #9: Recuperación ante errores / UI-Audit: Graceful Degradation',
        source: 'static',
        location: { file: relativePath, line },
        evidence: 'Sin manejo de error (catch / !response.ok) ni banner role="alert".',
        recommendation:
          'Validar response.ok, capturar excepciones de red y mostrar un estado de error claro con acción de recuperación ("Reintentar" o volver al inicio).',
        codeSnippet: `<div id="error-state" role="alert" hidden><p>Ocurrió un problema al cargar la información.</p><button type="button" id="retry-btn">Reintentar</button></div>`,
      });
    } else {
      errorState = 'partial';
    }
  }

  // 3. Empty State
  let emptyState: StateCoverageStatus = 'not_applicable';
  if (hasDataLists) {
    if (hasEmptyState) {
      emptyState = 'present';

      // Check for premature empty-state anti-pattern (rendering empty before async loading resolves)
      const prematureMatch = content.match(PREMATURE_EMPTY_EXPR_PATTERN);
      if (hasAsync && prematureMatch && !LOADING_GUARD_IN_EXPR_PATTERN.test(prematureMatch[0])) {
        notes.push('Posible parpadeo de estado vacío antes de resolver la carga asíncrona.');
        findings.push({
          id: `STATE-EMPTY-PREMATURE-${viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
          severity: 'medium',
          category: 'empty_state',
          title: `Estado vacío potencialmente prematuro antes de resolver carga en ${relativePath}`,
          description:
            'Se evalúa `.length === 0` directamente en el renderizado sin comprobar primero el estado de carga (`loading → error → empty → content`).',
          userImpact:
            'El usuario ve un parpadeo falso de "Sin resultados" mientras los datos aún están en vuelo, generando desconfianza en la interfaz.',
          frameworkReference: 'UXAgent: Orden de resolución de estados / Nielsen #1',
          source: 'static',
          location: { file: relativePath, line: findFirstLine(content, PREMATURE_EMPTY_EXPR_PATTERN) },
          evidence: prematureMatch[0].trim().slice(0, 100),
          recommendation:
            'Inicializar datos no resueltos como `null` y bifurcar en orden estricto: `isLoading ? <Loading /> : isError ? <Error /> : items.length === 0 ? <Empty /> : <List />`.',
        });
      }

      // Check for mute/actionless empty states ("No data" / "Sin resultados" without guidance or CTA)
      const bareEmptyMatch = content.match(BARE_EMPTY_TEXT_PATTERN);
      if (bareEmptyMatch && !ACTIONABLE_EMPTY_PATTERN.test(bareEmptyMatch[0])) {
        findings.push({
          id: `STATE-EMPTY-MUTE-${viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
          severity: 'low',
          category: 'empty_state',
          title: `Estado vacío sin contexto ni acción de salida en ${relativePath}`,
          description:
            'Existe un bloque de estado vacío, pero se limita a un texto genérico ("Sin resultados" / "No data") sin explicar el motivo ni ofrecer un siguiente paso.',
          userImpact:
            'El usuario no sabe si debe limpiar filtros, crear un primer registro o reintentar la consulta.',
          frameworkReference: 'UI-Audit: Empty State Anatomy / AntiSlop R-27',
          source: 'static',
          location: { file: relativePath, line: findFirstLine(content, BARE_EMPTY_TEXT_PATTERN) },
          evidence: bareEmptyMatch[0].trim().slice(0, 90),
          recommendation:
            'Incluir título orientador, causa probable (primer uso vs. filtros sin coincidencia) y un botón CTA accionable (ej. "Limpiar filtros" o "Crear elemento").',
        });
      }
    } else {
      emptyState = 'missing';
      const line = findFirstLine(content, DATA_LIST_PATTERN);
      findings.push({
        id: `STATE-EMPTY-${viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
        severity: 'high',
        category: 'empty_state',
        title: `Ausencia de estado vacío (Empty State) en ${relativePath}`,
        description:
          'La vista renderiza una lista, tabla o colección de elementos, pero no contempla un estado dedicado cuando existen 0 resultados.',
        userImpact:
          'Un contenedor vacío sin explicación confunde al usuario, haciéndole dudar si la página falló, sigue cargando o realmente no tiene elementos.',
        frameworkReference: 'UI-Audit: Empty States / Nielsen #1',
        source: 'static',
        location: { file: relativePath, line },
        evidence: 'Colección de datos detectada sin rama para longitud 0 ni mensaje orientador.',
        recommendation:
          'Diseñar un Empty State con mensaje claro ("No encontramos resultados para tu búsqueda") y una acción sugerida (limpiar filtros o crear el primer elemento).',
        codeSnippet: `<div id="empty-state" hidden><p>Aún no hay elementos disponibles.</p><button type="button">Limpiar filtros</button></div>`,
      });
    }
  }

  // 4. Form Validation & Feedback
  let formValidation: StateCoverageStatus = 'not_applicable';
  let successFeedback: StateCoverageStatus = 'not_applicable';

  if (hasForms) {
    if (hasFormValidation) {
      formValidation = 'present';
    } else {
      formValidation = 'missing';
      const line = findFirstLine(content, FORM_PATTERN);
      findings.push({
        id: `FORM-VAL-${viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
        severity: 'high',
        category: 'form_validation',
        title: `Formulario sin validación inline accesible en ${relativePath}`,
        description:
          'El formulario no implementa mensajes de error por campo vinculados mediante aria-invalid / aria-describedby ni validación descriptiva.',
        userImpact:
          'Los usuarios descubren errores tarde o no comprenden qué campo corregir ni en qué formato.',
        frameworkReference: 'UI-Audit: Validation Feedback / Nielsen #9',
        source: 'static',
        location: { file: relativePath, line },
        evidence: 'Elemento <form> sin patrón de validación inline ni atributos aria-invalid/aria-describedby.',
        recommendation:
          'Asociar un contenedor de error por campo (aria-describedby + aria-invalid="true") y validar al perder foco (onBlur) y al enviar.',
      });
    }

    if (hasSuccessFeedback) {
      successFeedback = 'present';
    } else {
      successFeedback = 'missing';
      const line = findFirstLine(content, FORM_PATTERN);
      findings.push({
        id: `STATE-SUCCESS-${viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
        severity: 'medium',
        category: 'success_feedback',
        title: `Falta confirmación visual de éxito tras enviar formulario en ${relativePath}`,
        description:
          'No se detecta un mensaje de confirmación (toast, banner de éxito o pantalla de confirmación) tras completar el envío.',
        userImpact:
          'El usuario queda sin certeza de si su acción fue procesada correctamente (viola la heurística de visibilidad del estado del sistema).',
        frameworkReference: 'Nielsen #1: Visibilidad del estado del sistema / UI-Audit: Success Feedback',
        source: 'static',
        location: { file: relativePath, line },
        evidence: 'Formulario sin feedback de confirmación (role="status" / toast / banner de éxito).',
        recommendation:
          'Mostrar una confirmación visible y explícita (con role="status") indicando el siguiente paso tras completar la acción.',
      });
    }
  }

  // 5. Destructive action without confirmation
  if (hasDestructiveAction && !hasConfirmationGuard) {
    const line = findFirstLine(content, DESTRUCTIVE_ACTION_PATTERN);
    findings.push({
      id: `UX-DESTRUCTIVE-${viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
      severity: 'high',
      category: 'heuristics',
      title: `Acción destructiva sin prevención de error en ${relativePath}`,
      description:
        'Se detectó una acción destructiva (eliminar/borrar/vaciar) sin confirmación explícita (diálogo modal) ni opción de deshacer.',
      userImpact:
        'Un clic accidental puede provocar pérdida irreversible de datos o trabajo del usuario.',
      frameworkReference: 'Nielsen #5: Prevención de errores / UI-Audit: Error Prevention & Undo',
      source: 'static',
      location: { file: relativePath, line },
      evidence: 'Acción destructiva detectada sin alertdialog, confirmación ni mecanismo undo.',
      recommendation:
        'Proteger la acción con un diálogo de confirmación claro que describa la consecuencia o proveer un toast con opción "Deshacer".',
    });
  }

  // 6. Modal/window.alert overuse for inline form feedback
  if (hasForms && /\b(window\.)?alert\s*\(/i.test(content)) {
    findings.push({
      id: `MODAL-INLINE-FEEDBACK-${viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
      severity: 'medium',
      nielsenSeverity: 2,
      category: 'form_validation',
      topicId: 'esqueleto-e-interaccion',
      heuristicId: 'N3',
      title: `Uso de alert() bloqueante para feedback de formulario en ${relativePath}`,
      description:
        'Se detectó `alert()` dentro de una vista con formulario, interrumpiendo el flujo con un diálogo modal bloqueante en lugar de feedback inline o snackbar.',
      userImpact:
        'Expulsa al usuario del contexto del campo afectado, resulta intrusivo en móvil y obliga a recordar el mensaje tras cerrar el diálogo.',
      frameworkReference: 'Patrones Enterprise: Alert Patterns / Antipatrones de Modales',
      source: 'static',
      location: { file: relativePath, line: findFirstLine(content, /\b(window\.)?alert\s*\(/i) },
      recommendation:
        'Reemplazar `alert()` por mensajes inline vinculados al campo (`aria-describedby`) o un banner/snackbar no intrusivo con `role="status"` / `role="alert"`.',
    });
  }

  return {
    coverage: {
      viewId,
      sourcePath: relativePath,
      hasAsyncOperations: hasAsync,
      hasForms,
      hasDataLists,
      loadingState,
      errorState,
      emptyState,
      successFeedback,
      formValidation,
      notes,
    },
    findings: findings.map(enrichFindingMetadata),
  };
}
