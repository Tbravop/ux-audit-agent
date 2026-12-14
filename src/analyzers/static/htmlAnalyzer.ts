import * as cheerio from 'cheerio';
import { enrichFindingMetadata } from '../../agent/scoringEngine.js';
import type {
  CardSortItem,
  NavLinkItem,
  StaticFileAnalysis,
  TaxonomyLabel,
  UxFinding,
} from '../../types/audit.js';
import type { ProjectComponentOverrides } from '../components/componentContracts.js';
import { analyzeStaticComponents } from '../components/componentStaticAnalyzer.js';
import { extractStaticDesignTelemetry } from '../decisions/designTelemetry.js';
import { analyzeDesignPolishStatic } from './designPolishAnalyzer.js';
import { normalizeHrefTarget, type ScannedFile } from './fileScanner.js';
import { extractSpaRoutesFromContent } from './spaRouteExtractor.js';
import { analyzeStaticStates } from './stateAnalyzer.js';

function extractMarkupForCheerio(file: ScannedFile): string {
  if (file.fileType === 'html') {
    return file.content;
  }
  if (file.fileType === 'angular') {
    return file.content.replace(/\brouterLink=/gi, 'href=');
  }
  if (file.fileType === 'vue') {
    const match = file.content.match(/<template[^>]*>([\s\S]*?)<\/template>/i);
    const tpl = match ? match[1] : file.content;
    return tpl
      .replace(/<router-link\b/gi, '<a')
      .replace(/<\/router-link>/gi, '</a>')
      .replace(/<RouterLink\b/g, '<a')
      .replace(/<\/RouterLink>/g, '</a>')
      .replace(/\bto=/g, 'href=');
  }
  if (file.fileType === 'svelte') {
    return file.content
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '');
  }
  if (file.fileType === 'jsx' || file.fileType === 'tsx') {
    // Convert basic JSX router/markup attributes so Cheerio can inspect structure
    return file.content
      .replace(/\bclassName=/g, 'class=')
      .replace(/\bhtmlFor=/g, 'for=')
      .replace(/\bto=\{?["']([^"']+)["']\}?/g, 'href="$1"')
      .replace(/<(?:Link|NavLink)\b/g, '<a')
      .replace(/<\/(?:Link|NavLink)>/g, '</a>');
  }
  return '';
}

function findLineForText(content: string, needle: string): number | undefined {
  if (!needle) return undefined;
  const cleanNeedle = needle.trim().slice(0, 40).toLowerCase();
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].toLowerCase().includes(cleanNeedle)) {
      return i + 1;
    }
  }
  return undefined;
}

const VAGUE_BUTTON_LABELS = new Set([
  'enviar',
  'submit',
  'ok',
  'aceptar',
  'click aquí',
  'clic aquí',
  'click here',
  'ver más',
  'más',
  'ir',
  'go',
  'botón',
  'get started',
  'learn more',
  'try now',
  'explore',
  'explorar',
  'discover',
  'descubrir',
  'saber más',
  'comenzar ahora',
]);

function detectHoverOnlyCssFindings(
  cssText: string,
  file: ScannedFile
): UxFinding[] {
  const results: UxFinding[] = [];
  const hasHiddenInteractive =
    /(\.actions|\.row-actions|\.card-actions|\.hover-actions|\.dropdown-menu|\.tooltip-content|button|a)\b[^{]*\{[^}]*(display\s*:\s*none|opacity\s*:\s*0(?:\s|;|$)|visibility\s*:\s*hidden)/i.test(
      cssText
    );
  const revealsOnHover = /:hover\s+[^{]*\{[^}]*(display\s*:\s*(block|flex|inline-flex|grid)|opacity\s*:\s*1|visibility\s*:\s*visible)/i.test(
    cssText
  );
  const hasTouchOrFocusFallback = /(:focus-within|:focus\b|@media\s*\([^)]*hover\s*:\s*hover)/i.test(
    cssText
  );

  if (hasHiddenInteractive && revealsOnHover && !hasTouchOrFocusFallback) {
    results.push({
      id: `MOBILE-HOVER-ONLY-ACTION-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
      severity: 'high',
      nielsenSeverity: 3,
      category: 'mobile_responsive',
      topicId: 'superficie-y-diseno-visual',
      heuristicId: 'N7',
      title: `Acciones o contenido oculto exclusivamente bajo :hover en ${file.relativePath}`,
      description:
        'Se detectaron reglas CSS que ocultan controles o acciones y solo los muestran en `:hover` sin alternativa `:focus-within` ni adaptación para pantallas táctiles.',
      userImpact:
        'En teléfonos y tablets no existe `:hover`, por lo que las acciones ocultas quedan inaccesibles para usuarios móviles y de teclado.',
      frameworkReference: 'Responsive & Mobile First: Cero dependencia de :hover / WCAG 2.1.1',
      source: 'static',
      location: { file: file.relativePath, line: findFirstLine(file.content, /:hover\b/i) },
      evidence: 'Regla CSS oculta elementos y solo los revela mediante `:hover` sin `:focus-within` ni media query `(hover: hover)`.',
      recommendation:
        'Mantener visibles las acciones clave en móvil (o bajo un menú explícito tocable) y combinar `:hover` con `:focus-within` y `@media (hover: hover)`.',
    });
  }
  return results;
}

export function analyzeStaticFile(
  file: ScannedFile,
  overrides?: ProjectComponentOverrides
): StaticFileAnalysis {
  const { coverage, findings: stateFindings } = analyzeStaticStates(file);
  const findings: UxFinding[] = [...stateFindings];
  const navLinks: NavLinkItem[] = [];
  const labels: TaxonomyLabel[] = [];
  const cards: CardSortItem[] = [];
  const headings: Array<{ level: number; text: string; line?: number }> = [];

  if (file.fileType === 'css') {
    findings.push(...detectHoverOnlyCssFindings(file.content, file));
    const cssPolish = analyzeDesignPolishStatic(file);
    findings.push(...cssPolish.findings);
    return {
      filePath: file.filePath,
      relativePath: file.relativePath,
      viewId: file.viewId,
      isView: false,
      fileType: file.fileType,
      title: file.relativePath,
      headings,
      navLinks,
      labels,
      cards,
      hasBreadcrumb: false,
      primaryNavCount: 0,
      stateCoverage: coverage,
      findings: findings.map(enrichFindingMetadata),
      snippetPreview: file.content.slice(0, 1200),
    };
  }

  const markup = extractMarkupForCheerio(file);
  const $ = cheerio.load(markup);

  // Page title
  const rawTitle =
    $('title').first().text().trim() ||
    $('h1').first().text().trim() ||
    file.relativePath;

  // Breadcrumb detection
  const hasBreadcrumb =
    $('[aria-label*="breadcrumb" i], [aria-label*="miga" i], .breadcrumb, .breadcrumbs, ol.breadcrumb').length >
    0;

  // Headings & Hierarchy
  const hLevels: number[] = [];
  $('h1, h2, h3, h4, h5, h6').each((_, el) => {
    const tagName = el.tagName.toLowerCase();
    const level = Number(tagName.slice(1));
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (!text) return;
    hLevels.push(level);
    const line = findLineForText(file.content, text);
    headings.push({ level, text, line });

    labels.push({
      label: text,
      context: `heading-${tagName}`,
      viewId: file.viewId,
      issues: [],
    });

    if (level <= 2) {
      cards.push({
        cardId: `${file.viewId}#h${level}-${cards.length + 1}`,
        label: text,
        currentCategory: rawTitle,
        sourceView: file.viewId,
        description: `Sección principal (${tagName.toUpperCase()}) en ${file.relativePath}`,
      });
    }
  });

  const isFullDocument = /<html\b|<body\b/i.test(file.content) || file.fileType === 'html';
  const h1Count = hLevels.filter((l) => l === 1).length;

  if (isFullDocument && h1Count === 0) {
    findings.push({
      id: `A11Y-H1-MISSING-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
      severity: 'medium',
      category: 'accessibility',
      title: `Falta encabezado principal <h1> en ${file.relativePath}`,
      description:
        'La vista no define un título principal <h1> que establezca claramente el propósito de la página.',
      userImpact:
        'Reduce la escaneabilidad visual y desorienta tanto a usuarios visuales como a lectores de pantalla al aterrizar en la vista.',
      source: 'static',
      location: { file: file.relativePath },
      recommendation:
        'Incluir un único <h1> descriptivo que responda inmediatamente "¿Dónde estoy y qué puedo hacer aquí?".',
    });
  } else if (h1Count > 1) {
    findings.push({
      id: `A11Y-H1-MULTI-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
      severity: 'low',
      category: 'accessibility',
      title: `Múltiples encabezados <h1> (${h1Count}) en ${file.relativePath}`,
      description: 'Se encontraron varios elementos <h1> compitiendo por jerarquía principal.',
      userImpact: 'Diluye la jerarquía de información y dificulta identificar el foco principal de la pantalla.',
      source: 'static',
      location: { file: file.relativePath },
      recommendation: 'Reservar <h1> para el título principal de la vista y usar <h2>/<h3> para subsecciones.',
    });
  }

  for (let i = 1; i < hLevels.length; i++) {
    if (hLevels[i] - hLevels[i - 1] > 1) {
      findings.push({
        id: `A11Y-HSKIP-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}-${i}`,
        severity: 'low',
        category: 'accessibility',
        title: `Salto de jerarquía en encabezados (h${hLevels[i - 1]} → h${hLevels[i]}) en ${file.relativePath}`,
        description: `La estructura salta de <h${hLevels[i - 1]}> directamente a <h${hLevels[i]}> omitiendo niveles intermedios.`,
        userImpact: 'Rompe el mapa mental de subsecciones y afecta la navegación por teclado/lectores de pantalla.',
        source: 'static',
        location: { file: file.relativePath, line: headings[i]?.line },
        evidence: `"${headings[i - 1]?.text}" (h${hLevels[i - 1]}) -> "${headings[i]?.text}" (h${hLevels[i]})`,
        recommendation: 'Mantener una jerarquía secuencial de encabezados y ajustar el tamaño visual mediante CSS.',
      });
      break;
    }
  }

  // Landmarks
  if (isFullDocument && $('main, [role="main"]').length === 0) {
    findings.push({
      id: `A11Y-MAIN-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
      severity: 'low',
      category: 'accessibility',
      title: `Ausencia de landmark semántico <main> en ${file.relativePath}`,
      description: 'El contenido principal de la vista no está envuelto en una etiqueta <main>.',
      userImpact: 'Impide a tecnologías de asistencia saltar directamente al contenido principal.',
      source: 'static',
      location: { file: file.relativePath },
      recommendation: 'Envolver el contenido central de la pantalla en <main> y añadir un enlace "Saltar al contenido".',
    });
  }

  // Primary navigation count
  const primaryNav = $('header nav, nav').first();
  const primaryNavLinks = primaryNav.length ? primaryNav.find('a, button[role="tab"]') : $();
  const primaryNavCount = primaryNavLinks.length;

  // Navigation Links & Labels
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const label =
      $(el).text().replace(/\s+/g, ' ').trim() ||
      $(el).attr('aria-label')?.trim() ||
      $(el).attr('title')?.trim() ||
      '';

    let context: NavLinkItem['context'] = 'body';
    if ($(el).closest('[aria-label*="breadcrumb" i], .breadcrumb').length) {
      context = 'breadcrumb';
    } else if ($(el).closest('nav').length) {
      context = 'nav';
    } else if ($(el).closest('header').length) {
      context = 'header';
    } else if ($(el).closest('footer').length) {
      context = 'footer';
    } else if ($(el).attr('role') === 'tab' || $(el).closest('[role="tablist"]').length) {
      context = 'tab';
    }

    const normalizedTarget = normalizeHrefTarget(href, file.viewId);
    const line = findLineForText(file.content, label || href);

    if (label) {
      labels.push({
        label,
        context,
        viewId: file.viewId,
        href,
        issues: [],
      });

      if (context === 'nav' || context === 'header' || context === 'tab') {
        cards.push({
          cardId: `${file.viewId}#nav-${cards.length + 1}`,
          label,
          currentCategory: context === 'nav' ? 'Navegación Principal' : context,
          sourceView: file.viewId,
          description: `Enlace de navegación hacia ${href}`,
        });
      }
    }

    if (normalizedTarget) {
      navLinks.push({
        label: label || href,
        href,
        normalizedTarget,
        context,
        sourceView: file.viewId,
        line,
      });
    }
  });

  // Also capture programmatic SPA navigation calls (navigate('/...'), router.push('/...'))
  if (file.fileType !== 'html') {
    const existingTargets = new Set(navLinks.map((l) => l.normalizedTarget));
    const { navCalls } = extractSpaRoutesFromContent(file.content, file.relativePath);
    for (const call of navCalls) {
      if (!existingTargets.has(call.target) && call.target !== file.viewId) {
        existingTargets.add(call.target);
        navLinks.push({
          label: call.label,
          href: call.target,
          normalizedTarget: call.target,
          context: 'nav',
          sourceView: file.viewId,
        });
      }
    }
  }

  // Buttons & CTAs
  $('button, input[type="submit"], [role="button"]').each((idx, el) => {
    const label =
      $(el).text().replace(/\s+/g, ' ').trim() ||
      $(el).attr('value')?.trim() ||
      $(el).attr('aria-label')?.trim() ||
      '';
    const line = findLineForText(file.content, label);

    if (!label) {
      findings.push({
        id: `A11Y-BTN-EMPTY-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}-${idx}`,
        severity: 'high',
        category: 'accessibility',
        title: `Botón sin texto accesible en ${file.relativePath}`,
        description: 'Se detectó un botón (posiblemente solo con ícono) sin texto visible ni aria-label.',
        userImpact: 'Usuarios con lectores de pantalla y usuarios nuevos no comprenden qué acción ejecutará el botón.',
        source: 'static',
        location: { file: file.relativePath, line },
        recommendation: 'Añadir texto descriptivo visible o un atributo aria-label claro.',
      });
      return;
    }

    labels.push({
      label,
      context: 'cta',
      viewId: file.viewId,
      issues: [],
    });

    if (VAGUE_BUTTON_LABELS.has(label.toLowerCase())) {
      findings.push({
        id: `TAX-CTA-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}-${idx}`,
        severity: 'medium',
        category: 'taxonomy',
        title: `CTA con microcopy genérico ("${label}") en ${file.relativePath}`,
        description: `El botón utiliza la etiqueta genérica "${label}", que no comunica el resultado concreto de la acción.`,
        userImpact: 'Incrementa la fricción cognitiva y genera incertidumbre sobre qué sucederá al hacer clic.',
        source: 'static',
        location: { file: file.relativePath, line },
        evidence: `Botón etiquetado como "${label}".`,
        recommendation:
          'Reemplazar por un verbo orientado al resultado específico (ej. "Confirmar pedido", "Guardar cambios", "Ver detalle del producto").',
      });
    }
  });

  // Form inputs without explicit labels / placeholder-only anti-pattern
  let unlabeledInputsCount = 0;
  let placeholderOnlyCount = 0;
  $('input, select, textarea').each((_, el) => {
    const type = ($(el).attr('type') || 'text').toLowerCase();
    if (['hidden', 'submit', 'button', 'reset', 'image'].includes(type)) return;

    const id = $(el).attr('id');
    const ariaLabel = $(el).attr('aria-label') || $(el).attr('aria-labelledby');
    const hasWrappingLabel = $(el).closest('label').length > 0;
    const hasForLabel = id ? $(`label[for="${id}"]`).length > 0 : false;
    const hasPlaceholder = Boolean($(el).attr('placeholder'));

    if (!ariaLabel && !hasWrappingLabel && !hasForLabel) {
      unlabeledInputsCount++;
      if (hasPlaceholder) {
        placeholderOnlyCount++;
      }
    }
  });

  if (unlabeledInputsCount > 0) {
    const line = findFirstLine(file.content, /<(input|select|textarea)\b/i);
    findings.push({
      id: `FORM-LABEL-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
      severity: 'high',
      category: 'form_validation',
      title: `${unlabeledInputsCount} campo(s) de formulario sin <label> visible en ${file.relativePath}`,
      description:
        placeholderOnlyCount > 0
          ? `Se detectaron ${unlabeledInputsCount} campos sin <label> asociado (${placeholderOnlyCount} dependen exclusivamente del placeholder).`
          : `Se detectaron ${unlabeledInputsCount} campos de entrada sin etiqueta <label> asociada.`,
      userImpact:
        'Al comenzar a escribir, el placeholder desaparece y el usuario pierde el contexto de qué dato está llenando, elevando la tasa de errores en formularios.',
      source: 'static',
      location: { file: file.relativePath, line },
      evidence: `${unlabeledInputsCount} inputs sin <label for="..."> ni aria-label.`,
      recommendation:
        'Añadir etiquetas <label for="id"> persistentes y visibles sobre cada campo; reservar placeholder solo para ejemplos de formato.',
    });
  }

  // Images without alt
  let missingAltCount = 0;
  $('img').each((_, el) => {
    if ($(el).attr('alt') === undefined) {
      missingAltCount++;
    }
  });

  if (missingAltCount > 0) {
    findings.push({
      id: `A11Y-IMG-ALT-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
      severity: 'medium',
      category: 'accessibility',
      title: `${missingAltCount} imagen(es) sin atributo alt en ${file.relativePath}`,
      description: 'Existen etiquetas <img> sin atributo alt definido.',
      userImpact: 'Si la imagen falla al cargar o el usuario usa lector de pantalla, se pierde información visual clave.',
      frameworkReference: 'WCAG 1.1.1 Non-text Content / AntiSlop R-39',
      source: 'static',
      location: { file: file.relativePath },
      recommendation: 'Añadir texto alternativo descriptivo en imágenes informativas o alt="" en imágenes decorativas.',
    });
  }

  // Non-semantic clickable elements (<div onClick>, <span onClick>, <a href="#">) — AntiSlop R-39 / UXAgent anti-patterns
  let nonSemanticClickCount = 0;
  let deadHashLinkCount = 0;
  $('div, span, li, p, img').each((_, el) => {
    const hasClickAttr =
      $(el).attr('onclick') !== undefined || $(el).attr('onClick') !== undefined;
    const role = ($(el).attr('role') || '').toLowerCase();
    const hasTabIndex = $(el).attr('tabindex') !== undefined || $(el).attr('tabIndex') !== undefined;
    if (hasClickAttr && !(role === 'button' && hasTabIndex)) {
      nonSemanticClickCount++;
    }
  });
  // Also catch JSX onClick on non-semantic tags that Cheerio lowercases/strips braces on
  if (file.fileType === 'jsx' || file.fileType === 'tsx') {
    const jsxMatches = file.content.match(/<(div|span|li)\b[^>]*\bonClick=/g) || [];
    for (const m of jsxMatches) {
      if (!/role=["']button["']/i.test(m) || !/tabIndex=/i.test(m)) {
        nonSemanticClickCount = Math.max(nonSemanticClickCount, jsxMatches.length);
      }
    }
  }
  $('a[href]').each((_, el) => {
    const href = ($(el).attr('href') || '').trim().toLowerCase();
    if (href === '#' || href === 'javascript:void(0)' || href === 'javascript:;') {
      deadHashLinkCount++;
    }
  });

  if (nonSemanticClickCount > 0) {
    findings.push({
      id: `A11Y-NON-SEMANTIC-CLICK-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
      severity: 'high',
      category: 'accessibility',
      title: `${nonSemanticClickCount} elemento(s) no semántico(s) con evento clic (<div>/<span>) en ${file.relativePath}`,
      description:
        'Se detectaron contenedores genéricos (<div>, <span> o <li>) usados como botones mediante onclick/onClick sin rol ni soporte nativo de teclado.',
      userImpact:
        'Estos controles son invisibles para lectores de pantalla y no pueden activarse mediante Tab, Enter ni Espacio.',
      frameworkReference: 'WCAG 4.1.2 Name, Role, Value / AntiSlop R-39 / UXAgent Anti-Patterns',
      source: 'static',
      location: {
        file: file.relativePath,
        line: findFirstLine(file.content, /<(div|span|li)\b[^>]*\bonclick=/i),
      },
      evidence: `${nonSemanticClickCount} contenedor(es) no semántico(s) con handler de clic.`,
      recommendation:
        'Reemplazar por `<button type="button">` para acciones o `<a href="...">` para navegación real.',
    });
  }

  if (deadHashLinkCount > 0) {
    findings.push({
      id: `NAV-DEAD-HASH-LINK-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
      severity: 'medium',
      category: 'navigation',
      title: `${deadHashLinkCount} enlace(s) sin destino real (href="#" / javascript:) en ${file.relativePath}`,
      description:
        'Se detectaron etiquetas <a> apuntando a "#" o "javascript:void(0)" en lugar de una ruta navegable real o un <button>.',
      userImpact:
        'Rompe la expectativa del usuario (saltos inesperados al inicio de la página, imposibilidad de abrir en nueva pestaña) y delata controles rotos o mal modelados.',
      frameworkReference: 'AntiSlop R-24 & R-26 / UI-Audit: Navigation',
      source: 'static',
      location: {
        file: file.relativePath,
        line: findFirstLine(file.content, /href=["'](#|javascript:)/i),
      },
      evidence: `${deadHashLinkCount} enlace(s) con href="#" o javascript:.`,
      recommendation:
        'Usar `<button type="button">` si ejecuta una acción en página, o asignar un destino real navegable en `href`.',
    });
  }

  // Document-level accessibility semantics (lang & zoom lock) — AntiSlop R-39 / WCAG 1.4.4 & 3.1.1
  if (isFullDocument) {
    const htmlLang = $('html').attr('lang')?.trim();
    const viewportMeta = $('meta[name="viewport"]').attr('content') || '';
    const blocksZoom = /user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/i.test(viewportMeta);

    if (!htmlLang) {
      findings.push({
        id: `A11Y-HTML-LANG-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
        severity: 'low',
        category: 'accessibility',
        title: `Falta atributo lang en <html> en ${file.relativePath}`,
        description: 'El documento HTML no especifica su idioma principal (ej. `<html lang="es">`).',
        userImpact:
          'Los lectores de pantalla pueden pronunciar el contenido con la fonética equivocada y fallar en la traducción automática.',
        frameworkReference: 'WCAG 3.1.1 Language of Page / AntiSlop R-39',
        source: 'static',
        location: { file: file.relativePath, line: findFirstLine(file.content, /<html\b/i) },
        recommendation: 'Declarar `<html lang="es">` (o el código ISO correspondiente al idioma de la interfaz).',
      });
    }

    if (blocksZoom) {
      findings.push({
        id: `A11Y-ZOOM-LOCK-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
        severity: 'high',
        category: 'accessibility',
        title: `Zoom bloqueado en etiqueta meta viewport en ${file.relativePath}`,
        description: `La meta viewport restringe el zoom del usuario ("${viewportMeta}").`,
        userImpact:
          'Impide a personas con baja visión ampliar el texto en dispositivos móviles (viola WCAG 1.4.4 Resize Text).',
        frameworkReference: 'WCAG 1.4.4 Resize Text / AntiSlop R-39',
        source: 'static',
        location: { file: file.relativePath, line: findFirstLine(file.content, /name=["']viewport["']/i) },
        evidence: viewportMeta,
        recommendation: 'Usar `<meta name="viewport" content="width=device-width, initial-scale=1.0">` sin `user-scalable=no` ni `maximum-scale=1`.',
      });
    }
  }

  // Wayfinding: Current location indicator in primary navigation — UI-Audit 31-patterns-navigation
  if (isFullDocument && primaryNavCount >= 3) {
    const hasCurrentNav =
      primaryNav.find('[aria-current="page"], [aria-current="true"], .active, .is-active, .current').length > 0;
    if (!hasCurrentNav) {
      findings.push({
        id: `NAV-NO-CURRENT-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
        severity: 'low',
        category: 'navigation',
        title: `Navegación principal sin indicador de ubicación actual en ${file.relativePath}`,
        description:
          'El menú principal contiene múltiples destinos pero ninguno marca la vista activa mediante `aria-current="page"` o estado visual activo.',
        userImpact:
          'No responde inmediatamente a "¿Dónde estoy?" al escanear la barra de navegación (Wayfinding).',
        frameworkReference: 'UI-Audit: Navigation & Wayfinding / Nielsen #1',
        source: 'static',
        location: { file: file.relativePath, line: findFirstLine(file.content, /<nav\b/i) },
        recommendation:
          'Añadir `aria-current="page"` y un estilo activo claro (no dependiente solo de color) al ítem de la vista actual.',
      });
    }
  }

  // Form Cognitive Load & Error Prevention — UI-Audit 22-patterns-cognitive-load & 26-patterns-error-handling
  $('form').each((formIdx, formEl) => {
    const fields = $(formEl)
      .find('input, select, textarea')
      .filter((_, inp) => !['hidden', 'submit', 'button', 'reset', 'image'].includes(($(inp).attr('type') || 'text').toLowerCase()));
    const hasFieldsets = $(formEl).find('fieldset, [role="group"], .step, .stepper').length > 0;

    if (fields.length >= 8 && !hasFieldsets) {
      findings.push({
        id: `FORM-COG-LOAD-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}-${formIdx}`,
        severity: 'medium',
        category: 'heuristics',
        title: `Formulario extenso sin agrupación visual ni pasos (${fields.length} campos) en ${file.relativePath}`,
        description: `Se detectó un formulario plano con ${fields.length} campos sin agrupadores (<fieldset>) ni división progresiva (wizard/stepper).`,
        userImpact:
          'Satura la memoria de trabajo (Carga Cognitiva / Ley de Miller) y aumenta drásticamente el abandono en formularios largos.',
        frameworkReference: 'UI-Audit: Cognitive Load & Chunking / Ley de Miller',
        source: 'static',
        location: { file: file.relativePath, line: findFirstLine(file.content, /<form\b/i) },
        evidence: `${fields.length} campos consecutivos sin <fieldset> ni pasos.`,
        recommendation:
          'Agrupar campos relacionados con `<fieldset>` + `<legend>` o dividir el flujo en 3–5 pasos claros con indicador de progreso.',
      });
    }

    // Check error-prevention input types (email/tel typed as plain text)
    let genericTypeMisuse = 0;
    fields.each((_, inp) => {
      const type = ($(inp).attr('type') || 'text').toLowerCase();
      const nameOrId = `${$(inp).attr('name') || ''} ${$(inp).attr('id') || ''} ${$(inp).attr('placeholder') || ''}`.toLowerCase();
      if (type === 'text' && /(email|correo|e-mail|tel[eé]fono|phone|celular|m[oó]vil)/i.test(nameOrId)) {
        genericTypeMisuse++;
      }
    });
    if (genericTypeMisuse > 0) {
      findings.push({
        id: `FORM-INPUT-TYPE-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}-${formIdx}`,
        severity: 'low',
        nielsenSeverity: 1,
        category: 'form_validation',
        topicId: 'esqueleto-e-interaccion',
        heuristicId: 'N5',
        title: `${genericTypeMisuse} campo(s) de email/teléfono usando type="text" genérico en ${file.relativePath}`,
        description:
          'Existen campos de correo electrónico o teléfono declarados como `type="text"` en lugar de `type="email"` o `type="tel"`.',
        userImpact:
          'Impide mostrar el teclado móvil óptimo, desactiva el autocompletado inteligente y reduce la prevención nativa de errores.',
        frameworkReference: 'Patrones Enterprise: User Input / Nielsen #5',
        source: 'static',
        location: { file: file.relativePath, line: findFirstLine(file.content, /<form\b/i) },
        recommendation:
          'Usar tipos semánticos (`type="email"`, `type="tel"`, `inputmode`, `autocomplete`) para reducir errores de digitación.',
      });
    }

    // Antipattern: Form "Limpiar" / type="reset" button (Nielsen #5)
    const resetButtons = $(formEl)
      .find('input[type="reset"], button[type="reset"], button')
      .filter((_, btn) => {
        const t = ($(btn).attr('type') || '').toLowerCase();
        if (t === 'reset') return true;
        const txt = ($(btn).text() || $(btn).attr('value') || '').replace(/\s+/g, ' ').trim().toLowerCase();
        return /^(limpiar|reset|restablecer|borrar campos|limpiar formulario|clear form)$/.test(txt);
      });
    if (resetButtons.length > 0) {
      findings.push({
        id: `FORM-RESET-BUTTON-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}-${formIdx}`,
        severity: 'high',
        nielsenSeverity: 3,
        category: 'form_validation',
        topicId: 'esqueleto-e-interaccion',
        heuristicId: 'N5',
        title: `Botón "Limpiar" / type="reset" detectado en formulario de ${file.relativePath}`,
        description:
          'El formulario incluye un botón de borrado/reset que elimina de golpe todos los datos ingresados por el usuario.',
        userImpact:
          'Alto riesgo de pérdida accidental de trabajo al hacer clic por error cerca del CTA de envío (viola Prevención de errores).',
        frameworkReference: 'Nielsen #5: Prevención de errores / Antipatrones de Formularios',
        source: 'static',
        location: {
          file: file.relativePath,
          line: findFirstLine(file.content, /(type=["']reset["']|>\s*(limpiar|reset|restablecer)\s*<)/i),
        },
        evidence: `${resetButtons.length} botón(es) tipo reset/limpiar dentro de <form>.`,
        recommendation:
          'Eliminar el botón "Limpiar" / `type="reset"` del formulario; si se requiere cancelar un flujo, ofrecer un enlace secundario claro con confirmación.',
      });
    }

    // Antipattern: Sensitive fields without justification (RUT/DNI/Pasaporte/SSN)
    let unjustifiedSensitive = 0;
    fields.each((_, inp) => {
      const meta = `${$(inp).attr('name') || ''} ${$(inp).attr('id') || ''} ${$(inp).attr('placeholder') || ''}`.toLowerCase();
      if (/(^|[_\-\s])(rut|dni|c[eé]dula|pasaporte|passport|ssn|documento_?identidad|nro_?documento)([_\-\s]|$)/i.test(meta)) {
        const hasHelp =
          Boolean($(inp).attr('aria-describedby')) ||
          $(inp).parent().find('small, .hint, .help-text, .form-text, [role="note"]').length > 0;
        if (!hasHelp) {
          unjustifiedSensitive++;
        }
      }
    });
    if (unjustifiedSensitive > 0) {
      findings.push({
        id: `FORM-SENSITIVE-UNJUSTIFIED-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}-${formIdx}`,
        severity: 'medium',
        nielsenSeverity: 2,
        category: 'form_validation',
        topicId: 'esqueleto-e-interaccion',
        heuristicId: 'N5',
        title: `${unjustifiedSensitive} campo(s) de dato sensible sin justificación visible en ${file.relativePath}`,
        description:
          'El formulario solicita identificadores sensibles (RUT/DNI/Cédula/Pasaporte) sin texto de ayuda (`aria-describedby` o nota visible) que explique por qué es necesario.',
        userImpact:
          'Genera desconfianza, fricción de privacidad y abandono temprano en el formulario.',
        frameworkReference: 'Patrones Enterprise: User Input / Antipatrones de Formularios',
        source: 'static',
        location: {
          file: file.relativePath,
          line: findFirstLine(file.content, /(rut|dni|c[eé]dula|pasaporte|passport|ssn)/i),
        },
        recommendation:
          'Eliminar el campo si no es estrictamente indispensable, o añadir una nota breve vinculada con `aria-describedby` explicando su finalidad y resguardo.',
      });
    }
  });

  // First Rule of ARIA: native HTML elements preferred over <div role="button|link">
  const ariaPatchControls = $('div[role="button"], span[role="button"], div[role="link"], span[role="link"]');
  if (ariaPatchControls.length > 0) {
    findings.push({
      id: `A11Y-ARIA-FIRST-RULE-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
      severity: 'medium',
      nielsenSeverity: 2,
      category: 'semantic_web',
      topicId: 'accesibilidad-digital',
      heuristicId: 'N4',
      title: `${ariaPatchControls.length} control(es) con parche ARIA en <div>/<span> en ${file.relativePath}`,
      description:
        'Se usan atributos `role="button"` o `role="link"` sobre `<div>`/`<span>` en lugar de utilizar directamente elementos HTML nativos (`<button>` / `<a href>`).',
      userImpact:
        'Incumple la Primera Regla de ARIA: obliga a reimplementar teclado (Enter/Espacio), foco y estados nativos, rompiendo accesibilidad y operabilidad agéntica.',
      frameworkReference: 'Primera Regla de ARIA (W3C) / Web Semántica Capa 1',
      source: 'static',
      location: {
        file: file.relativePath,
        line: findFirstLine(file.content, /<(div|span)\b[^>]*role=["'](button|link)["']/i),
      },
      evidence: `${ariaPatchControls.length} elemento(s) <div>/<span> con role="button" o role="link".`,
      recommendation:
        'Reemplazar por `<button type="button">` para acciones o `<a href="...">` para navegación, reservando WAI-ARIA solo cuando no exista elemento nativo.',
    });
  }

  // Dynamic visual triggers missing aria-expanded / aria-pressed / aria-selected
  const dynamicTriggers = $(
    '[aria-controls], [data-toggle], [data-bs-toggle], .accordion-trigger, .dropdown-toggle, .menu-toggle, button[class*="toggle"]'
  ).filter((_, el) => {
    const hasState =
      $(el).attr('aria-expanded') !== undefined ||
      $(el).attr('aria-pressed') !== undefined ||
      $(el).attr('aria-selected') !== undefined;
    return !hasState;
  });
  if (dynamicTriggers.length > 0) {
    findings.push({
      id: `A11Y-DYNAMIC-ARIA-STATE-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
      severity: 'medium',
      nielsenSeverity: 2,
      category: 'semantic_web',
      topicId: 'accesibilidad-digital',
      heuristicId: 'N1',
      title: `${dynamicTriggers.length} control(es) desplegables/toggle sin estado ARIA dinámico en ${file.relativePath}`,
      description:
        'Se detectaron disparadores de menú, acordeón o desplegable que no exponen su estado actual mediante `aria-expanded`, `aria-pressed` o `aria-selected`.',
      userImpact:
        'Los lectores de pantalla y agentes de software no pueden saber si el panel o filtro está abierto, cerrado o activado.',
      frameworkReference: 'WCAG 4.1.2 / Web Semántica Capa 2 (WAI-ARIA)',
      source: 'static',
      location: {
        file: file.relativePath,
        line: findFirstLine(file.content, /(aria-controls|data-toggle|data-bs-toggle|dropdown-toggle|accordion-trigger)/i),
      },
      evidence: `${dynamicTriggers.length} disparador(es) dinámico(s) sin aria-expanded/aria-pressed/aria-selected.`,
      recommendation:
        'Sincronizar `aria-expanded="true|false"` (o `aria-pressed`/`aria-selected` según patrón) con el estado visual real del componente.',
    });
  }

  // Image alt quality (WCAG 1.1.1: <= 125 chars, no redundant "imagen de..." prefix)
  let badAltCount = 0;
  let badAltSample = '';
  $('img[alt]').each((_, el) => {
    const alt = ($(el).attr('alt') || '').trim();
    if (!alt) return;
    if (
      alt.length > 125 ||
      /^(imagen de|foto de|fotograf[ií]a de|ilustraci[oó]n de|image of|picture of|photo of)\b/i.test(alt)
    ) {
      badAltCount++;
      if (!badAltSample) badAltSample = alt.slice(0, 70);
    }
  });
  if (badAltCount > 0) {
    findings.push({
      id: `A11Y-ALT-QUALITY-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
      severity: 'low',
      nielsenSeverity: 1,
      category: 'accessibility',
      topicId: 'accesibilidad-digital',
      title: `${badAltCount} atributo(s) alt excesivos o redundantes en ${file.relativePath}`,
      description:
        'Se detectaron textos alternativos que superan 125 caracteres o incluyen prefijos redundantes ("imagen de...", "foto de...").',
      userImpact:
        'Alarga innecesariamente la lectura en lectores de pantalla que ya anuncian el rol de imagen.',
      frameworkReference: 'WCAG 1.1.1 Non-text Content (alt conciso ≤ 125 chars)',
      source: 'static',
      location: { file: file.relativePath },
      evidence: `Ejemplo: "${badAltSample}"`,
      recommendation:
        'Redactar `alt` conciso (≤ 125 caracteres) enfocado en la información equivalente, omitiendo "imagen de..." y dejando `alt=""` en imágenes decorativas.',
    });
  }

  // Links opening in new tab without accessible warning or rel="noopener"
  let unwarnedNewTabCount = 0;
  $('a[target="_blank"]').each((_, el) => {
    const combined = `${$(el).text()} ${$(el).attr('aria-label') || ''} ${$(el).attr('title') || ''}`.toLowerCase();
    const rel = ($(el).attr('rel') || '').toLowerCase();
    const warnsUser = /(nueva pesta[nñ]a|nueva ventana|new tab|new window|abre en)/i.test(combined);
    const hasNoopener = /\bnoopener\b/.test(rel);
    if (!warnsUser || !hasNoopener) {
      unwarnedNewTabCount++;
    }
  });
  if (unwarnedNewTabCount > 0) {
    findings.push({
      id: `A11Y-NEW-TAB-NO-WARN-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
      severity: 'low',
      nielsenSeverity: 1,
      category: 'accessibility',
      topicId: 'accesibilidad-digital',
      heuristicId: 'N3',
      title: `${unwarnedNewTabCount} enlace(s) con target="_blank" sin aviso accesible en ${file.relativePath}`,
      description:
        'Existen enlaces que abren una nueva pestaña sin advertirlo en el texto/aria-label o sin `rel="noopener noreferrer"`.',
      userImpact:
        'Cambia el contexto inesperadamente para usuarios de lectores de pantalla y rompe el flujo del botón Atrás.',
      frameworkReference: 'WCAG 3.2.5 / Accesibilidad de enlaces',
      source: 'static',
      location: { file: file.relativePath, line: findFirstLine(file.content, /target=["']_blank["']/i) },
      recommendation:
        'Añadir `rel="noopener noreferrer"` y aviso claro (ej. `<span class="sr-only"> (abre en nueva pestaña)</span>` + ícono indicativo).',
    });
  }

  // Data tables missing semantic headers (<th scope>) or <caption>
  let unsemanticTables = 0;
  $('table').each((_, tbl) => {
    const hasDataCells = $(tbl).find('td').length > 0;
    if (!hasDataCells) return;
    const ths = $(tbl).find('th');
    const hasScopedTh = ths.filter((__, th) => Boolean($(th).attr('scope'))).length > 0;
    const hasCaption = $(tbl).find('caption').length > 0 || Boolean($(tbl).attr('aria-label'));
    if (ths.length === 0 || (!hasScopedTh && !hasCaption)) {
      unsemanticTables++;
    }
  });
  if (unsemanticTables > 0) {
    findings.push({
      id: `A11Y-TABLE-SEMANTICS-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
      severity: 'medium',
      nielsenSeverity: 2,
      category: 'semantic_web',
      topicId: 'accesibilidad-digital',
      title: `${unsemanticTables} tabla(s) de datos sin encabezados semánticos (<th scope> / <caption>) en ${file.relativePath}`,
      description:
        'Se detectaron tablas con celdas `<td>` que carecen de `<caption>` (o `aria-label`) y encabezados `<th scope="col|row">`.',
      userImpact:
        'Impide a lectores de pantalla relacionar cada dato con su columna/fila y dificulta la lectura lineal.',
      frameworkReference: 'WCAG 1.3.1 Info and Relationships / Patrones Enterprise: Data Tables',
      source: 'static',
      location: { file: file.relativePath, line: findFirstLine(file.content, /<table\b/i) },
      recommendation:
        'Añadir `<caption>` descriptivo y `<thead>` con `<th scope="col">` (y evitar celdas combinadas que rompan la navegación lineal).',
    });
  }

  // Layer 3 Semantic Web: Schema.org structured data on full HTML documents
  if (isFullDocument) {
    const hasSchemaOrg =
      $('script[type="application/ld+json"]').length > 0 ||
      $('[itemscope]').length > 0;
    if (!hasSchemaOrg) {
      findings.push({
        id: `SEMANTIC-SCHEMA-ORG-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
        severity: 'low',
        nielsenSeverity: 1,
        category: 'semantic_web',
        topicId: 'accesibilidad-digital',
        title: `Ausencia de datos estructurados Schema.org (Capa 3) en ${file.relativePath}`,
        description:
          'El documento HTML no incluye bloques JSON-LD (`application/ld+json`) ni microdatos Schema.org para describir sus entidades principales.',
        userImpact:
          'Reduce la comprensión semántica para motores de búsqueda, asistentes y agentes automatizados.',
        frameworkReference: 'Web Semántica y Diseño Agéntico — Capa 3 (Schema.org)',
        source: 'static',
        location: { file: file.relativePath },
        recommendation:
          'Incorporar `<script type="application/ld+json">` con el tipo de entidad pertinente (WebPage, Product, Organization, FAQPage, etc.).',
      });
    }
  }

  // Cryptic technical error codes exposed in UI templates (Nielsen #9)
  const crypticErrorMatch = file.content.match(
    /(ERR_[A-Z0-9_]+|Inc\s+\d+\s*\(F\d+\)|SQLSTATE\[\w+\]|NullPointerException|UnhandledPromiseRejection|Error\s*500\s*Internal\s*Server)/i
  );
  if (crypticErrorMatch) {
    findings.push({
      id: `ERR-CRYPTIC-CODE-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
      severity: 'high',
      nielsenSeverity: 3,
      category: 'ux_writing',
      topicId: 'ux-writing-y-microcopy',
      heuristicId: 'N9',
      title: `Código de error técnico críptico expuesto ("${crypticErrorMatch[0]}") en ${file.relativePath}`,
      description:
        'El código incluye mensajes de error con códigos técnicos internos visibles en lugar de una explicación humana con pasos de recuperación.',
      userImpact:
        'Asusta o confunde al usuario y le impide diagnosticar qué ocurrió o cómo resolver el problema.',
      frameworkReference: 'Nielsen #9: Reconocer, diagnosticar y recuperarse de errores',
      source: 'static',
      location: {
        file: file.relativePath,
        line: findFirstLine(file.content, new RegExp(crypticErrorMatch[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')),
      },
      evidence: `Patrón detectado: "${crypticErrorMatch[0]}"`,
      recommendation:
        'Reemplazar por un mensaje humano que explique qué pasó, por qué y cómo recuperarse (con botón "Reintentar" o contacto de soporte).',
    });
  }

  // 404 view without clear exit path back to home or search (Nielsen #9)
  const is404View =
    /(404|not[\s_-]?found|p[aá]gina no encontrada)/i.test(`${file.relativePath} ${rawTitle}`);
  if (is404View) {
    const hasHomeOrSearch =
      $('a[href="/"], a[href="./"], a[href="index.html"], input[type="search"], [role="search"]').length > 0 ||
      navLinks.some(
        (l) =>
          !/^https?:\/\//i.test(l.href) &&
          (l.normalizedTarget === '/' || /inicio|home|volver/i.test(l.label))
      );
    if (!hasHomeOrSearch) {
      findings.push({
        id: `NAV-404-NO-EXIT-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
        severity: 'high',
        nielsenSeverity: 3,
        category: 'navigation',
        topicId: 'arquitectura-de-la-informacion',
        heuristicId: 'N9',
        title: `Página 404 sin ruta clara de retorno o búsqueda en ${file.relativePath}`,
        description:
          'La vista de error 404 no ofrece un enlace directo al inicio ni un buscador para rescatar al usuario.',
        userImpact:
          'Convierte un enlace roto en un callejón sin salida y provoca abandono inmediato del sitio.',
        frameworkReference: 'Nielsen #9 / Arquitectura de Información: Errores críticos',
        source: 'static',
        location: { file: file.relativePath },
        recommendation:
          'Incluir un CTA primario visible ("Volver al inicio"), buscador y enlaces a las secciones principales.',
      });
    }
  }

  // Ambiguous confirmation modals (e.g., "Cancelar" button inside "¿Cancelar pedido?")
  $('[role="dialog"], [role="alertdialog"], .modal, dialog').each((mIdx, modalEl) => {
    const modalText = $(modalEl).text().replace(/\s+/g, ' ').trim();
    if (!/(cancelar|eliminar|borrar|salir|descartar|delete|cancel)/i.test(modalText)) return;
    const btns = $(modalEl)
      .find('button, a')
      .map((_, b) => $(b).text().replace(/\s+/g, ' ').trim().toLowerCase())
      .get()
      .filter(Boolean);
    const hasAmbiguous =
      (btns.includes('cancelar') && /cancelar/i.test(modalText) && !btns.some((b) => b.length > 10 && b.includes('cancelar'))) ||
      btns.some((b) => ['ok', 'sí', 'si', 'aceptar'].includes(b));
    if (hasAmbiguous) {
      findings.push({
        id: `MODAL-AMBIGUOUS-CONFIRM-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}-${mIdx}`,
        severity: 'medium',
        nielsenSeverity: 2,
        category: 'ux_writing',
        topicId: 'ux-writing-y-microcopy',
        heuristicId: 'N5',
        title: `Botones de confirmación ambiguos en modal de ${file.relativePath}`,
        description:
          `El modal presenta botones genéricos o ambiguos (${btns.join(', ')}) ante una decisión importante.`,
        userImpact:
          'El usuario duda cuál botón ejecuta la acción destructiva y cuál cierra el diálogo, provocando errores accidentales.',
        frameworkReference: 'Antipatrones de Modales / Nielsen #5 & UX Writing',
        source: 'static',
        location: {
          file: file.relativePath,
          line: findFirstLine(file.content, /(role=["'](alert)?dialog["']|<dialog\b|class=["'][^"']*modal)/i),
        },
        evidence: `Botones del modal: ${btns.join(' | ')}`,
        recommendation:
          'Usar verbos explícitos en ambos botones (ej. "Sí, cancelar pedido" y "Mantener pedido") en lugar de "Aceptar"/"Cancelar".',
      });
    }
  });

  // Inline <style> check for :hover-only actions
  const inlineStyles = $('style')
    .map((_, el) => $(el).html() || '')
    .get()
    .join('\n');
  if (inlineStyles) {
    findings.push(...detectHoverOnlyCssFindings(inlineStyles, file));
  }

  // Data Visualization: <canvas> or chart components/SVGs without accessible text alternative (WCAG 1.1.1)
  const chartEls = $(
    'canvas, svg[class*="chart" i], [class*="chart-container" i], [data-chart], [data-testid*="chart" i]'
  );
  let chartsWithoutAlt = 0;
  chartEls.each((_, el) => {
    const hasAriaName =
      Boolean($(el).attr('aria-label')) ||
      Boolean($(el).attr('aria-labelledby')) ||
      $(el).find('title, desc').length > 0;
    const hasFallbackTableOrSummary =
      $(el).find('table').length > 0 ||
      $(el).closest('figure').find('figcaption, table, .chart-summary, .sr-only').length > 0 ||
      $(el).next('table, figcaption, .chart-summary, .sr-only').length > 0;
    if (!hasAriaName && !hasFallbackTableOrSummary) {
      chartsWithoutAlt++;
    }
  });
  const hasJsxChartLib =
    /<(PieChart|BarChart|LineChart|AreaChart|ScatterChart|RadarChart|ComposedChart|Doughnut|Pie|Bar|Line)\b/.test(
      file.content
    );
  if (hasJsxChartLib && !/(aria-label|aria-labelledby|role=["']img["']|<table\b|sr-only)/i.test(file.content)) {
    chartsWithoutAlt = Math.max(chartsWithoutAlt, 1);
  }
  if (chartsWithoutAlt > 0) {
    findings.push({
      id: `VIZ-CHART-NO-ALT-${file.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
      severity: 'medium',
      nielsenSeverity: 2,
      category: 'data_visualization',
      topicId: 'visualizacion-datos-y-analitica',
      title: `${chartsWithoutAlt} gráfico(s) sin alternativa textual ni nombre accesible en ${file.relativePath}`,
      description:
        'Se detectaron gráficos (`<canvas>`, `<svg>` o librería de charts) sin `role="img"` + `aria-label`, `<title>` ni resumen textual/tabla equivalente.',
      userImpact:
        'Los usuarios de lectores de pantalla y agentes quedan completamente ciegos ante los datos clave del gráfico (viola WCAG 1.1.1).',
      frameworkReference: 'Visualización de Datos / WCAG 1.1.1 Non-text Content',
      source: 'static',
      location: {
        file: file.relativePath,
        line: findFirstLine(file.content, /(<canvas\b|chart|PieChart|BarChart|LineChart)/i),
      },
      evidence: `${chartsWithoutAlt} contenedor(es) de gráfico sin alternativa accesible.`,
      recommendation:
        'Añadir `role="img"` con `aria-label` descriptivo (con hallazgo principal y unidades) y ofrecer un resumen textual o tabla de datos accesible adyacente.',
    });
  }

  const componentAnalysis = analyzeStaticComponents($, file, overrides);
  findings.push(...componentAnalysis.findings);
  const polishAnalysis = analyzeDesignPolishStatic(file, $);
  findings.push(...polishAnalysis.findings);

  const designTelemetry = extractStaticDesignTelemetry($, file, primaryNavCount);
  if (
    polishAnalysis.motionTelemetry.hasMotionRules ||
    polishAnalysis.motionTelemetry.unmutedAutoplayVideosCount > 0
  ) {
    designTelemetry.visualCraft = {
      disproportionateDropdowns: designTelemetry.visualCraft?.disproportionateDropdowns || [],
      crampedControlSpacing: designTelemetry.visualCraft?.crampedControlSpacing || [],
      misalignedPeerGroups: designTelemetry.visualCraft?.misalignedPeerGroups || [],
      truncatedElements: designTelemetry.visualCraft?.truncatedElements || [],
      controlStyleSamples: designTelemetry.visualCraft?.controlStyleSamples || [],
      designPolish: designTelemetry.visualCraft?.designPolish,
      motionCraft: polishAnalysis.motionTelemetry,
    };
  }

  return {
    filePath: file.filePath,
    relativePath: file.relativePath,
    viewId: file.viewId,
    isView: file.isView ?? true,
    fileType: file.fileType,
    title: rawTitle,
    headings,
    navLinks,
    labels,
    cards,
    hasBreadcrumb,
    primaryNavCount,
    stateCoverage: coverage,
    componentCounts: componentAnalysis.componentCounts,
    designTelemetry,
    findings: findings.map(enrichFindingMetadata),
    snippetPreview: file.content.slice(0, 1500),
  };
}

function findFirstLine(content: string, pattern: RegExp): number | undefined {
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (pattern.test(lines[i])) return i + 1;
  }
  return undefined;
}
