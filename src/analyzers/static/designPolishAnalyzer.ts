import type { CheerioAPI } from 'cheerio';
import type { UxFinding } from '../../types/audit.js';
import type { ScannedFile } from './fileScanner.js';

export interface StaticMotionTelemetry {
  transitionAllCount: number;
  layoutAnimatingCount: number;
  animatedFocusRingCount: number;
  hasReducedMotionMedia: boolean;
  hasMotionRules: boolean;
  unmutedAutoplayVideosCount: number;
  samples: string[];
}

export interface StaticDesignPolishResult {
  findings: UxFinding[];
  motionTelemetry: StaticMotionTelemetry;
}

function slug(viewId: string): string {
  return viewId.replace(/[^a-z0-9]/gi, '_').replace(/^_+|_+$/g, '') || 'root';
}

function findLine(content: string, pattern: RegExp): number | undefined {
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (pattern.test(lines[i])) return i + 1;
  }
  return undefined;
}

const BOILERPLATE_TITLE_RE =
  /^(create next app|vite\s*\+\s*react|vite app|react app|document|untitled|next\.js app|vue app|sveltekit app)$/i;

const AI_COPY_CLICHE_RE =
  /\b(seamless|supercharge|empower|effortless|unleash|next-generation|world-class|best-in-class|industry-leading|mission-critical|future-proof|game-changer|built for the modern team|in today'?s (?:fast-paced )?landscape|jane doe|acme corp|nexus platform)\b/i;

const GLUED_ARROW_CTA_RE =
  /^(learn more|get started|ver m[aá]s|saber m[aá]s|explore|explorar)\s*[→➜➔>-]+$/i;

const EMOJI_UI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

const WARM_GRAY_RE =
  /\b(?:bg|text|border)-stone-\d{2,3}\b|#(?:fafaf9|f5f5f4|e7e5e4|d6d3d1|a8a29e|78716c|57534e|44403c|292524|1c1917)\b/i;

const COOL_GRAY_RE =
  /\b(?:bg|text|border)-(?:slate|cool-?gray)-\d{2,3}\b|#(?:f8fafc|f1f5f9|e2e8f0|cbd5e1|94a3b8|64748b|475569|334155|1e293b|0f172a)\b/i;

function analyzeCssBlock(
  cssText: string,
  file: ScannedFile,
  s: string
): { findings: UxFinding[]; motion: StaticMotionTelemetry } {
  const findings: UxFinding[] = [];
  const samples: string[] = [];

  // 1. transition: all (Video 2 #3 + Hallmark 10a — Floor)
  const transitionAllMatches = cssText.match(/transition(?:-property)?\s*:\s*all\b/gi) || [];
  const transitionAllCount = transitionAllMatches.length;
  if (transitionAllCount > 0) {
    samples.push(`transition: all (${transitionAllCount}x)`);
    findings.push({
      id: `MOTION-TRANSITION-ALL-${s}`,
      severity: 'high',
      nielsenSeverity: 3,
      gateTier: 'floor',
      category: 'motion_craft',
      topicId: 'microinteracciones-y-motion-craft',
      heuristicId: 'N7',
      title: `Uso de \`transition: all\` (${transitionAllCount} ocurrencia(s)) en ${file.relativePath}`,
      description:
        'Animar con `transition: all` fuerza al navegador a vigilar y recalcular propiedades de layout/pintura inesperadas, generando caídas bajo 60 fps y animando incluso el anillo de foco.',
      userImpact:
        'Produce transiciones entrecortadas en dispositivos medios/móviles y retarda indicadores críticos como el foco de teclado.',
      frameworkReference: 'Motion Craft (Video 2 #3 · 60 fps) / Hallmark Gate 10a (Floor)',
      source: 'static',
      location: {
        file: file.relativePath,
        line: findLine(file.content, /transition(?:-property)?\s*:\s*all\b/i),
      },
      evidence: transitionAllMatches[0],
      recommendation:
        'Listar explícitamente solo propiedades compuestas en GPU (`transition: transform 220ms ease-out, opacity 220ms ease-out, background-color 180ms ease-out`).',
    });
  }

  // 2. Layout-thrashing property animations (width, height, top, left, margin, padding)
  const layoutAnimRe =
    /(?:transition(?:-property)?\s*:[^;{}]*\b(width|height|top|left|right|bottom|margin|padding)\b|@keyframes[\s\S]{0,600}?\b(width|height|top|left|margin|padding)\s*:)/gi;
  const layoutMatches = cssText.match(layoutAnimRe) || [];
  const layoutAnimatingCount = layoutMatches.length;
  if (layoutAnimatingCount > 0) {
    samples.push(`Animación de layout (${layoutAnimatingCount}x)`);
    findings.push({
      id: `MOTION-LAYOUT-ANIMATION-${s}`,
      severity: 'high',
      nielsenSeverity: 3,
      gateTier: 'floor',
      category: 'motion_craft',
      topicId: 'microinteracciones-y-motion-craft',
      heuristicId: 'N7',
      title: `Animación de propiedades de layout (width/height/top/left/margin) en ${file.relativePath}`,
      description:
        'Se detectaron transiciones o `@keyframes` sobre propiedades que disparan reflow completo del layout en cada fotograma.',
      userImpact:
        'Causa tirones visibles (< 24–60 fps), alto consumo de batería en móvil y desplazamientos bruscos de elementos vecinos.',
      frameworkReference: 'Motion Craft (Video 2 #3 · >= 24/60 fps) / Hallmark Gate 10a (Floor)',
      source: 'static',
      location: {
        file: file.relativePath,
        line: findLine(
          file.content,
          /transition(?:-property)?\s*:[^;{}]*\b(width|height|top|left|margin|padding)\b/i
        ),
      },
      evidence: (layoutMatches[0] || '').slice(0, 120).replace(/\s+/g, ' '),
      recommendation:
        'Sustituir por `transform: translate(...) / scale(...)` y `opacity` (o `grid-template-rows: 0fr → 1fr` para paneles desplegables).',
    });
  }

  // 3. Animated focus ring (transition on outline — Hallmark Gate 15 Floor)
  const animatedOutlineMatches = cssText.match(/transition(?:-property)?\s*:[^;{}]*\boutline\b/gi) || [];
  const animatedFocusRingCount = animatedOutlineMatches.length;
  if (animatedFocusRingCount > 0) {
    samples.push('outline animado en transition');
    findings.push({
      id: `MOTION-ANIMATED-FOCUS-RING-${s}`,
      severity: 'high',
      nielsenSeverity: 3,
      gateTier: 'floor',
      category: 'motion_craft',
      topicId: 'microinteracciones-y-motion-craft',
      heuristicId: 'N1',
      title: `Anillo de foco (\`outline\`) con transición animada en ${file.relativePath}`,
      description:
        'La hoja de estilos aplica una transición temporal a `outline`, retardando la visibilidad del indicador de foco.',
      userImpact:
        'Al tabular rápido por teclado el usuario pierde el rastro visual de en qué control se encuentra.',
      frameworkReference: 'Motion Craft / Hallmark Gate 15 (Focus Ring Instantáneo — Floor)',
      source: 'static',
      location: {
        file: file.relativePath,
        line: findLine(file.content, /transition(?:-property)?\s*:[^;{}]*\boutline\b/i),
      },
      evidence: animatedOutlineMatches[0],
      recommendation: 'Eliminar `outline` de la lista de propiedades en `transition` para que el foco sea instantáneo.',
    });
  }

  // 4. Missing @media (prefers-reduced-motion: reduce) when motion exists (Hallmark Gate 27 Floor)
  const hasMotionRules =
    /@keyframes\b/i.test(cssText) ||
    /transition\s*:\s*[^;{}]*(?:transform|all|filter)/i.test(cssText) ||
    /animation(?:-name)?\s*:\s*(?!none\b)/i.test(cssText);
  const hasReducedMotionMedia = /prefers-reduced-motion\s*:\s*reduce/i.test(cssText);
  if (hasMotionRules && !hasReducedMotionMedia) {
    samples.push('Sin @media (prefers-reduced-motion: reduce)');
    findings.push({
      id: `MOTION-NO-REDUCED-MOTION-${s}`,
      severity: 'high',
      nielsenSeverity: 3,
      gateTier: 'floor',
      category: 'motion_craft',
      topicId: 'microinteracciones-y-motion-craft',
      heuristicId: 'N3',
      title: `Animaciones/transiciones sin soporte \`prefers-reduced-motion\` en ${file.relativePath}`,
      description:
        'Se definen `@keyframes`, `animation` o transiciones de `transform` sin un bloque `@media (prefers-reduced-motion: reduce)` que reduzca el movimiento espacial.',
      userImpact:
        'Puede provocar mareo o fatiga en personas con sensibilidad vestibular que activaron la preferencia del sistema operativo (WCAG 2.3.3).',
      frameworkReference: 'Motion Craft / WCAG 2.3.3 / Hallmark Gate 27 (Floor)',
      source: 'static',
      location: {
        file: file.relativePath,
        line: findLine(file.content, /(@keyframes|animation|transition)/i),
      },
      evidence: 'Reglas de movimiento detectadas sin media query `prefers-reduced-motion: reduce`.',
      recommendation:
        'Añadir `@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; } }` o colapsar transiciones a un cross-fade de 150ms.',
    });
  }

  // 5. outline: none / outline: 0 without replacement (Video 2 #11 + Hallmark 26a Floor)
  const removesOutline = /outline\s*:\s*(?:none|0(?:\s|;|$|!))/i.test(cssText);
  const hasFocusVisibleReplacement =
    /:focus-visible\s*\{[^}]*(outline\s*:\s*(?!none|0)|box-shadow\s*:\s*(?!none))/i.test(cssText);
  if (removesOutline && !hasFocusVisibleReplacement) {
    findings.push({
      id: `POLISH-OUTLINE-NONE-${s}`,
      severity: 'critical',
      nielsenSeverity: 4,
      gateTier: 'floor',
      category: 'design_polish',
      topicId: 'diseno-pulido-y-anti-slop',
      heuristicId: 'N1',
      title: `Eliminación del anillo de foco (\`outline: none/0\`) sin reemplazo \`:focus-visible\` en ${file.relativePath}`,
      description:
        'Se detectó `outline: none` o `outline: 0` sin definir un indicador alternativo de foco visible (`:focus-visible` con contraste ≥ 3:1).',
      userImpact:
        'Los usuarios de teclado pierden completamente la noción de qué botón o campo tiene el foco (fallo crítico WCAG 2.4.7).',
      frameworkReference: 'Pulido Visual (Video 2 #11 · Keep the focus ring) / WCAG 2.4.7 / Hallmark 26a (Floor)',
      source: 'static',
      location: {
        file: file.relativePath,
        line: findLine(file.content, /outline\s*:\s*(?:none|0(?:\s|;|$|!))/i),
      },
      evidence: 'Regla CSS elimina `outline` sin un reemplazo `:focus-visible` visible.',
      recommendation:
        'Eliminar `outline: none` o reemplazar por `:focus-visible { outline: 2px solid var(--color-focus, #2563eb); outline-offset: 2px; }` (instantáneo, sin transición).',
    });
  }

  // 6. Content hidden at rest without .js / @starting-style guard (Hallmark Gate 62 Floor)
  const hiddenRevealRe = /\.(?:reveal|fade-in|animate-on-scroll|scroll-reveal|sr-reveal)\b[^{]*\{[^}]*opacity\s*:\s*0\b/i;
  if (
    hiddenRevealRe.test(cssText) &&
    !/(\.js\s+\.|@starting-style|animation\s*:)/i.test(cssText)
  ) {
    findings.push({
      id: `POLISH-HIDDEN-AT-REST-${s}`,
      severity: 'high',
      nielsenSeverity: 3,
      gateTier: 'floor',
      category: 'design_polish',
      topicId: 'diseno-pulido-y-anti-slop',
      heuristicId: 'N1',
      title: `Contenido oculto en reposo (\`opacity: 0\`) dependiente de JS en ${file.relativePath}`,
      description:
        'Una clase de entrada (`.reveal` / `.fade-in`) oculta el contenido con `opacity: 0` sin prefijo `.js`, `@starting-style` ni animación CSS autónoma.',
      userImpact:
        'Si JavaScript tarda, falla o se bloquea, secciones enteras de la página quedan completamente en blanco.',
      frameworkReference: 'Anti-AI-Slop / Hallmark Gate 62 (Visible by default — Floor)',
      source: 'static',
      location: { file: file.relativePath, line: findLine(file.content, hiddenRevealRe) },
      evidence: 'Clase de reveal fija `opacity: 0` sin guarda `.js` ni `@starting-style`.',
      recommendation:
        'Mantener el contenido visible por defecto y aplicar `opacity: 0` solo bajo `.js .reveal` o mediante `@starting-style`.',
    });
  }

  // 7. Full-screen height using 100dvh or bare 100vh without 100svh (Video 2 #15 + Hallmark 6a Reflex)
  const usesVhOrDvh = /(?:min-)?height\s*:\s*100(?:d?vh)\b/i.test(cssText);
  const usesSvh = /(?:min-)?height\s*:\s*100svh\b/i.test(cssText);
  if (usesVhOrDvh && !usesSvh) {
    findings.push({
      id: `POLISH-VIEWPORT-DVH-VH-${s}`,
      severity: 'medium',
      nielsenSeverity: 2,
      gateTier: 'reflex',
      category: 'design_polish',
      topicId: 'diseno-pulido-y-anti-slop',
      heuristicId: 'N4',
      title: `Altura de pantalla completa usando \`100vh\`/\`100dvh\` sin \`100svh\` en ${file.relativePath}`,
      description:
        'Se detectó `100vh` o `100dvh` para contenedores de pantalla completa sin usar `100svh`. En móvil `100dvh` provoca saltos de layout al ocultarse la barra de direcciones y `100vh` desborda.',
      userImpact:
        'En teléfonos el héroe o pantalla inicial salta verticalmente mientras el usuario hace scroll.',
      frameworkReference: 'Pulido Visual (Video 2 #15 · Full screens in svh) / Hallmark Gate 6a (Reflex)',
      source: 'static',
      location: {
        file: file.relativePath,
        line: findLine(file.content, /(?:min-)?height\s*:\s*100d?vh\b/i),
      },
      evidence: (cssText.match(/(?:min-)?height\s*:\s*100d?vh\b/i) || [''])[0],
      recommendation:
        'Declarar `min-height: 100vh; min-height: 100svh;` para máxima estabilidad móvil con retrocompatibilidad.',
    });
  }

  // 8. width: 100vw risk of horizontal scroll (Video 2 #12 + Hallmark 34 Reflex)
  if (/(?:min-)?width\s*:\s*100vw\b/i.test(cssText)) {
    findings.push({
      id: `POLISH-WIDTH-100VW-${s}`,
      severity: 'medium',
      nielsenSeverity: 2,
      gateTier: 'reflex',
      category: 'design_polish',
      topicId: 'diseno-pulido-y-anti-slop',
      heuristicId: 'N4',
      title: `Uso de \`width: 100vw\` (riesgo de scroll horizontal) en ${file.relativePath}`,
      description:
        '`100vw` incluye el ancho de la barra de desplazamiento vertical en Windows/desktop, provocando desbordamiento horizontal.',
      userImpact:
        'Genera una barra horizontal indeseada y hace que la página se mueva lateralmente en móvil.',
      frameworkReference: 'Pulido Visual (Video 2 #12 · Nothing scrolls sideways) / Hallmark Gate 34',
      source: 'static',
      location: { file: file.relativePath, line: findLine(file.content, /(?:min-)?width\s*:\s*100vw\b/i) },
      evidence: 'Regla CSS declara `100vw`.',
      recommendation: 'Reemplazar `100vw` por `100%` y aplicar `overflow-x: clip` en `html, body`.',
    });
  }

  // 9. Thin font-weight (<400) paired with small font-size (<18px) (Video 2 #13 Reflex)
  const cssRules = cssText.split('}');
  for (const rule of cssRules) {
    const fwMatch = rule.match(/font-weight\s*:\s*(100|200|300)\b/i);
    const fsMatch = rule.match(/font-size\s*:\s*(\d+(?:\.\d+)?)\s*px\b/i);
    if (fwMatch && fsMatch && Number(fsMatch[1]) < 18) {
      findings.push({
        id: `POLISH-THIN-SMALL-TEXT-${s}`,
        severity: 'medium',
        nielsenSeverity: 2,
        gateTier: 'reflex',
        category: 'design_polish',
        topicId: 'diseno-pulido-y-anti-slop',
        heuristicId: 'N8',
        title: `Texto delgado (\`font-weight: ${fwMatch[1]}\`) en tamaño pequeño (${fsMatch[1]}px) en ${file.relativePath}`,
        description:
          'Los trazos finos (100/200/300) por debajo de 18px pierden densidad visual y legibilidad en pantallas estándar.',
        userImpact:
          'Dificulta la lectura rápida y reduce el contraste percibido efectivo del texto de interfaz.',
        frameworkReference: 'Pulido Visual (Video 2 #13 · No thin small text) / Hallmark Gate 75 (Reflex)',
        source: 'static',
        location: { file: file.relativePath, line: findLine(file.content, /font-weight\s*:\s*(100|200|300)\b/i) },
        evidence: `font-weight: ${fwMatch[1]} combinado con font-size: ${fsMatch[1]}px`,
        recommendation: 'Usar `font-weight: 400` (Regular) como mínimo para todo texto menor a 18px.',
      });
      break;
    }
  }

  // 10. Tracked-caps eyebrow reflex (uppercase + wide letter-spacing on <=15px — Hallmark 54/67 Reflex)
  for (const rule of cssRules) {
    const isUpper = /text-transform\s*:\s*uppercase/i.test(rule);
    const lsMatch = rule.match(/letter-spacing\s*:\s*(0?\.\d+)\s*em/i);
    const fsMatch = rule.match(/font-size\s*:\s*(\d+(?:\.\d+)?)\s*px/i);
    if (isUpper && lsMatch && Number(lsMatch[1]) >= 0.08 && (!fsMatch || Number(fsMatch[1]) <= 15)) {
      findings.push({
        id: `ANTISLOP-TRACKED-CAPS-EYEBROW-${s}`,
        severity: 'medium',
        nielsenSeverity: 2,
        gateTier: 'reflex',
        category: 'design_polish',
        topicId: 'diseno-pulido-y-anti-slop',
        heuristicId: 'N8',
        title: `Micro-etiquetas en MAYÚSCULAS con tracking ancho (${lsMatch[1]}em) en ${file.relativePath}`,
        description:
          'Combinar `text-transform: uppercase` con `letter-spacing >= 0.08em` en texto pequeño (`≤ 15px`) es un patrón repetitivo de plantilla IA y reduce velocidad de escaneo.',
        userImpact:
          'Ralentiza el reconocimiento de forma de palabra y da apariencia genérica de plantilla.',
        frameworkReference: 'Anti-AI-Slop / Hallmark Gates 54 & 67 (Tracked-Caps Eyebrow — Reflex)',
        source: 'static',
        location: { file: file.relativePath, line: findLine(file.content, /text-transform\s*:\s*uppercase/i) },
        evidence: `text-transform: uppercase + letter-spacing: ${lsMatch[1]}em`,
        recommendation:
          'Usar *sentence case* en la familia de cuerpo un paso más pequeña sin `letter-spacing` artificial, o reservar mayúsculas únicamente para siglas/wordmark.',
      });
      break;
    }
  }

  // 11. AI cliché purple-blue / purple-pink / cyan-on-dark gradients (Hallmark Gate 2a Floor)
  const aiGradientRe =
    /linear-gradient\([^)]*(?:#(?:6366f1|8b5cf6|a855f7|7c3aed|9333ea)[^)]*#(?:3b82f6|06b6d4|ec4899|2563eb)|purple[^)]*(?:blue|pink|cyan)|indigo[^)]*(?:purple|pink|cyan))/i;
  if (aiGradientRe.test(cssText)) {
    findings.push({
      id: `ANTISLOP-AI-GRADIENT-${s}`,
      severity: 'medium',
      nielsenSeverity: 2,
      gateTier: 'floor',
      category: 'design_polish',
      topicId: 'diseno-pulido-y-anti-slop',
      heuristicId: 'N8',
      title: `Gradiente cliché púrpura-azul/rosa/cian detectado en ${file.relativePath}`,
      description:
        'Se detectó un gradiente púrpura-azul, púrpura-rosa o cian neón típico de interfaces generadas sin dirección de marca.',
      userImpact:
        'Comunica estética genérica de plantilla IA y suele comprometer el contraste de texto superpuesto.',
      frameworkReference: 'Anti-AI-Slop / Hallmark Gate 2a (Floor)',
      source: 'static',
      location: { file: file.relativePath, line: findLine(file.content, aiGradientRe) },
      evidence: (cssText.match(aiGradientRe) || [''])[0].slice(0, 120),
      recommendation:
        'Reemplazar por un color sólido ancla coherente con el Design System o una rampa monocromática sutil del mismo matiz.',
    });
  }

  // 12. Raw 2-stop gradient to transparent (Video 2 #6 Finish)
  const rawFadeRe = /linear-gradient\(\s*(?:to\s+[a-z\s]+|\d+deg)\s*,\s*[^,()]+\s*,\s*(?:transparent|rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*0\s*\))\s*\)/i;
  if (rawFadeRe.test(cssText)) {
    findings.push({
      id: `POLISH-RAW-GRADIENT-FADE-${s}`,
      severity: 'low',
      nielsenSeverity: 1,
      gateTier: 'finish',
      category: 'design_polish',
      topicId: 'diseno-pulido-y-anti-slop',
      heuristicId: 'N8',
      title: `Gradiente lineal de 2 paradas hacia \`transparent\` (posible borde duro) en ${file.relativePath}`,
      description:
        'Un desvanecido lineal directo de color sólido a `transparent` en solo 2 paradas produce un corte visual abrupto (*Mach banding*).',
      userImpact:
        'Resta suavidad visual en overlays sobre imágenes, tarjetas o encabezados.',
      frameworkReference: 'Pulido Visual (Video 2 #6 · Eased gradients — Finish)',
      source: 'static',
      location: { file: file.relativePath, line: findLine(file.content, rawFadeRe) },
      evidence: (cssText.match(rawFadeRe) || [''])[0].slice(0, 120),
      recommendation:
        'Interpolar 4–6 paradas intermedias con curva suavizada (ej. `0%`, `19%`, `34%`, `47%`, `65%`, `100%`) para un *scrim* imperceptible.',
    });
  }

  // 13. Slashed zeros missing in code/OTP CSS rules (Video 2 #7 Finish)
  if (/\b(code|pre|\.otp|\.access-code|\.mono)\b[^{]*\{[^}]*font-family[^}]*\}/i.test(cssText) && !/(slashed-zero|"zero"|'zero')/i.test(cssText)) {
    findings.push({
      id: `POLISH-SLASHED-ZERO-${s}`,
      severity: 'low',
      nielsenSeverity: 1,
      gateTier: 'finish',
      category: 'design_polish',
      topicId: 'diseno-pulido-y-anti-slop',
      heuristicId: 'N5',
      title: `Estilos de código/OTP sin ceros barrados (\`slashed-zero\`) en ${file.relativePath}`,
      description:
        'Los estilos monoespaciados (`code`, `pre`, códigos de acceso) no habilitan `font-variant-numeric: slashed-zero`.',
      userImpact:
        'Facilita confundir el dígito `0` con la letra `O` al leer o transcribir códigos técnicos u OTPs.',
      frameworkReference: 'Pulido Visual (Video 2 #7 · Slashed zeros in code — Finish)',
      source: 'static',
      location: { file: file.relativePath, line: findLine(file.content, /\b(code|pre|\.otp|\.access-code)\b/i) },
      evidence: 'Bloque tipográfico de código sin `font-variant-numeric: slashed-zero`.',
      recommendation:
        'Añadir `font-variant-numeric: slashed-zero; font-feature-settings: "zero" 1;` a las reglas de `code`, `pre` y códigos de verificación.',
    });
  }

  return {
    findings,
    motion: {
      transitionAllCount,
      layoutAnimatingCount,
      animatedFocusRingCount,
      hasReducedMotionMedia,
      hasMotionRules,
      unmutedAutoplayVideosCount: 0,
      samples,
    },
  };
}

export function analyzeDesignPolishStatic(
  file: ScannedFile,
  $?: CheerioAPI
): StaticDesignPolishResult {
  const s = slug(file.viewId);
  const findings: UxFinding[] = [];
  let motion: StaticMotionTelemetry = {
    transitionAllCount: 0,
    layoutAnimatingCount: 0,
    animatedFocusRingCount: 0,
    hasReducedMotionMedia: false,
    hasMotionRules: false,
    unmutedAutoplayVideosCount: 0,
    samples: [],
  };

  // A. CSS rules (pure CSS file or inline <style> blocks inside HTML/Vue/Svelte)
  const cssSource =
    file.fileType === 'css'
      ? file.content
      : $
      ? $('style')
          .map((_, el) => $(el).html() || '')
          .get()
          .join('\n')
      : '';

  if (cssSource.trim()) {
    const cssRes = analyzeCssBlock(cssSource, file, s);
    findings.push(...cssRes.findings);
    motion = cssRes.motion;
  }

  // B. Mixed warm + cool grays in same file (CSS or Tailwind classes — Video 2 #4 Reflex)
  if (WARM_GRAY_RE.test(file.content) && COOL_GRAY_RE.test(file.content)) {
    findings.push({
      id: `POLISH-MIXED-GRAY-HUES-${s}`,
      severity: 'medium',
      nielsenSeverity: 2,
      gateTier: 'reflex',
      category: 'design_polish',
      topicId: 'diseno-pulido-y-anti-slop',
      heuristicId: 'N4',
      title: `Mezcla de grises cálidos (\`stone\`) y fríos (\`slate\`) en ${file.relativePath}`,
      description:
        'El archivo combina neutros de temperatura cálida y fría simultáneamente, una de las señales más frecuentes de código visual generado sin sistema.',
      userImpact:
        'Genera disonancia cromática sutil entre superficies, bordes y textos secundarios.',
      frameworkReference: 'Pulido Visual (Video 2 #4 · All shades the same hue) / Hallmark Gate 22 (Reflex)',
      source: 'static',
      location: { file: file.relativePath, line: findLine(file.content, WARM_GRAY_RE) },
      evidence: 'Coexisten tonos grises cálidos y fríos en el mismo archivo.',
      recommendation:
        'Estandarizar toda la escala de grises hacia un único matiz base (todos fríos o todos cálidos) usando variables CSS/OKLCH del Design System.',
    });
  }

  // C. Tailwind utility-level checks (for JSX/TSX/HTML/Vue using Tailwind classes)
  if (file.fileType !== 'css') {
    if (/\bfrom-(?:purple|violet|fuchsia)-\d{2,3}\b[^"']*\bto-(?:blue|indigo|cyan|pink)-\d{2,3}\b/i.test(file.content)) {
      if (!findings.some((f) => f.id.startsWith('ANTISLOP-AI-GRADIENT-'))) {
        findings.push({
          id: `ANTISLOP-AI-GRADIENT-${s}`,
          severity: 'medium',
          nielsenSeverity: 2,
          gateTier: 'floor',
          category: 'design_polish',
          topicId: 'diseno-pulido-y-anti-slop',
          heuristicId: 'N8',
          title: `Gradiente cliché púrpura-azul/cian en clases utilitarias de ${file.relativePath}`,
          description:
            'Se detectó un gradiente utilitario tipo `from-purple-* to-blue/cyan/pink-*` característico de plantillas IA.',
          userImpact:
            'Proyecta estética genérica y suele reducir legibilidad del texto encima.',
          frameworkReference: 'Anti-AI-Slop / Hallmark Gate 2a (Floor)',
          source: 'static',
          location: {
            file: file.relativePath,
            line: findLine(file.content, /\bfrom-(?:purple|violet|fuchsia)-\d{2,3}\b/i),
          },
          evidence: 'Gradiente Tailwind púrpura→azul/cian/rosa.',
          recommendation: 'Usar la paleta de marca definida en tokens del Design System en lugar de gradientes neón.',
        });
      }
    }

    if (/\bfont-(?:thin|extralight|light)\b[^"']*\btext-(?:xs|sm|base)\b|\btext-(?:xs|sm|base)\b[^"']*\bfont-(?:thin|extralight|light)\b/i.test(file.content)) {
      if (!findings.some((f) => f.id.startsWith('POLISH-THIN-SMALL-TEXT-'))) {
        findings.push({
          id: `POLISH-THIN-SMALL-TEXT-${s}`,
          severity: 'medium',
          nielsenSeverity: 2,
          gateTier: 'reflex',
          category: 'design_polish',
          topicId: 'diseno-pulido-y-anti-slop',
          heuristicId: 'N8',
          title: `Texto delgado (\`font-thin/light\`) combinado con tamaño pequeño en ${file.relativePath}`,
          description:
            'Clases utilitarias combinan peso tipográfico ligero (`100–300`) con `text-xs`, `text-sm` o `text-base`.',
          userImpact: 'Los trazos delgados pierden contraste y legibilidad en tamaños pequeños.',
          frameworkReference: 'Pulido Visual (Video 2 #13 · No thin small text — Reflex)',
          source: 'static',
          location: {
            file: file.relativePath,
            line: findLine(file.content, /\bfont-(?:thin|extralight|light)\b/i),
          },
          evidence: 'Combinación de `font-thin/extralight/light` con `text-xs/sm/base`.',
          recommendation: 'Cambiar a `font-normal` (400) o `font-medium` (500) en textos menores a 18px.',
        });
      }
    }
  }

  if (!$ || file.fileType === 'css') {
    return { findings, motionTelemetry: motion };
  }

  // D. Full HTML Document meta tags + preview image (Video 2 #2 + Hallmark F23 Floor)
  const isFullHtml = /<html\b/i.test(file.content) && /<head\b/i.test(file.content);
  if (isFullHtml) {
    const titleText = $('head title').first().text().trim();
    const metaDesc = $('head meta[name="description"]').attr('content')?.trim() || '';
    const ogImage = $('head meta[property="og:image"]').attr('content')?.trim() || '';

    const metaIssues: string[] = [];
    if (!titleText || BOILERPLATE_TITLE_RE.test(titleText)) {
      metaIssues.push(titleText ? `<title> boilerplate ("${titleText}")` : 'falta <title>');
    }
    if (!metaDesc) {
      metaIssues.push('falta <meta name="description">');
    }
    if (!ogImage && file.viewId === '/') {
      metaIssues.push('falta <meta property="og:image"> para vista previa compartida');
    }

    if (metaIssues.length > 0 && (!titleText || BOILERPLATE_TITLE_RE.test(titleText) || (!metaDesc && !ogImage))) {
      findings.push({
        id: `POLISH-META-BOILERPLATE-${s}`,
        severity: !titleText || BOILERPLATE_TITLE_RE.test(titleText) ? 'high' : 'low',
        nielsenSeverity: !titleText || BOILERPLATE_TITLE_RE.test(titleText) ? 3 : 1,
        gateTier: !titleText || BOILERPLATE_TITLE_RE.test(titleText) ? 'floor' : 'finish',
        category: 'design_polish',
        topicId: 'diseno-pulido-y-anti-slop',
        heuristicId: 'N2',
        title: `Metadatos de página incompletos o boilerplate en ${file.relativePath}`,
        description: `Se detectaron carencias de publicación en \`<head>\`: ${metaIssues.join('; ')}.`,
        userImpact:
          'En pestañas del navegador, Google y chats grupales el producto aparece como plantilla sin terminar ("Create Next App" o sin miniatura).',
        frameworkReference: 'Pulido Visual (Video 2 #2 · Meta tags + preview image) / Hallmark F23',
        source: 'static',
        location: { file: file.relativePath, line: findLine(file.content, /<title\b|<head\b/i) },
        evidence: metaIssues.join(' · '),
        recommendation:
          'Definir un `<title>` específico del producto, `<meta name="description">` de una oración, `og:title`, `og:description`, `og:image` (1200×630) y favicon.',
      });
    }
  }

  // E. Emoji used as UI icon inside buttons / nav / headings (Hallmark Gate 30a Floor)
  const emojiMatches: string[] = [];
  $('button, nav a, h2, h3, [role="button"]').each((_, el) => {
    const txt = $(el).text().replace(/\s+/g, ' ').trim();
    if (txt && txt.length <= 60 && EMOJI_UI_RE.test(txt) && emojiMatches.length < 4) {
      emojiMatches.push(txt);
    }
  });
  if (emojiMatches.length > 0) {
    findings.push({
      id: `ANTISLOP-EMOJI-ICON-${s}`,
      severity: 'medium',
      nielsenSeverity: 2,
      gateTier: 'floor',
      category: 'design_polish',
      topicId: 'diseno-pulido-y-anti-slop',
      heuristicId: 'N4',
      title: `Uso de emojis como íconos de interfaz (${emojiMatches.length} caso(s)) en ${file.relativePath}`,
      description:
        'Se detectaron emojis insertados directamente como íconos en botones, navegación o encabezados de tarjetas.',
      userImpact:
        'Los emojis varían de estilo según sistema operativo, rompen la consistencia visual del Design System y lectores de pantalla verbalizan descripciones ruidosas.',
      frameworkReference: 'Anti-AI-Slop / Hallmark Gate 30a (Floor)',
      source: 'static',
      location: { file: file.relativePath, line: findLine(file.content, EMOJI_UI_RE) },
      evidence: emojiMatches.map((m) => `"${m}"`).join(', '),
      recommendation:
        'Sustituir los emojis por íconos SVG coherentes de una sola librería (con `aria-hidden="true"` cuando acompañan texto).',
    });
  }

  // F. AI copy clichés & glued-arrow CTAs (Hallmark Gates 19 & 63 Floor)
  const copyHits: string[] = [];
  $('h1, h2, h3, p, a, button').each((_, el) => {
    const txt = $(el).text().replace(/\s+/g, ' ').trim();
    if (!txt || txt.length > 180 || copyHits.length >= 4) return;
    const cliché = txt.match(AI_COPY_CLICHE_RE);
    if (cliché) {
      copyHits.push(`cliché "${cliché[0]}" en "${txt.slice(0, 50)}"`);
    } else if (($(el).is('a, button')) && GLUED_ARROW_CTA_RE.test(txt)) {
      copyHits.push(`CTA genérico con flecha pegada "${txt}"`);
    }
  });
  if (copyHits.length > 0) {
    findings.push({
      id: `ANTISLOP-AI-COPY-CLICHE-${s}`,
      severity: 'medium',
      nielsenSeverity: 2,
      gateTier: 'floor',
      category: 'design_polish',
      topicId: 'diseno-pulido-y-anti-slop',
      heuristicId: 'N2',
      title: `Copy genérico o clichés de IA detectados en ${file.relativePath}`,
      description:
        'El texto visible utiliza buzzwords de plantilla IA, placeholders o CTAs genéricos con flecha pegada que fallan el *Swap Test*.',
      userImpact:
        'Reduce credibilidad y no comunica con precisión qué hace el producto ni qué ocurre al hacer clic.',
      frameworkReference: 'Anti-AI-Slop / Hallmark Gates 19 & 63 (Swap Test — Floor)',
      source: 'static',
      location: { file: file.relativePath },
      evidence: copyHits.join(' · '),
      recommendation:
        'Reescribir con sustantivos concretos del negocio y verbos de acción específicos (ej. "Ver arquitectura" o "Crear envío" en lugar de "Learn more →").',
    });
  }

  // G. Card inside a card (Hallmark Gate 4 Floor)
  if ($('.card .card, [class*="card" i] > [class*="card" i]').length > 0) {
    findings.push({
      id: `ANTISLOP-CARD-IN-CARD-${s}`,
      severity: 'medium',
      nielsenSeverity: 2,
      gateTier: 'floor',
      category: 'design_polish',
      topicId: 'diseno-pulido-y-anti-slop',
      heuristicId: 'N8',
      title: `Doble contención (tarjeta dentro de tarjeta) en ${file.relativePath}`,
      description:
        'Se detectó un contenedor `.card` anidado dentro de otro `.card`, acumulando bordes, radios y paddings redundantes.',
      userImpact:
        'Aumenta el ruido visual (boxes-in-boxes) y desperdicia espacio útil especialmente en pantallas móviles.',
      frameworkReference: 'Anti-AI-Slop / Hallmark Gate 4 (Una sola capa de contención — Floor)',
      source: 'static',
      location: { file: file.relativePath, line: findLine(file.content, /class=["'][^"']*card/i) },
      evidence: 'Selector `.card .card` detectado en el marcado.',
      recommendation:
        'Conservar una sola capa de tarjeta y separar las subsecciones internas con espacio negativo o una línea divisoria (`1px` hairline).',
    });
  }

  // H. Unmuted autoplay <video> (Hallmark Gate 28a Floor)
  const unmutedAutoplay = $('video[autoplay]:not([muted])').length;
  if (unmutedAutoplay > 0) {
    motion.unmutedAutoplayVideosCount = unmutedAutoplay;
    motion.samples.push(`<video autoplay> sin muted (${unmutedAutoplay}x)`);
    findings.push({
      id: `MOTION-UNMUTED-AUTOPLAY-${s}`,
      severity: 'high',
      nielsenSeverity: 3,
      gateTier: 'floor',
      category: 'motion_craft',
      topicId: 'microinteracciones-y-motion-craft',
      heuristicId: 'N3',
      title: `<video autoplay> sin atributo \`muted\` (${unmutedAutoplay}) en ${file.relativePath}`,
      description:
        'El video con reproducción automática no incluye `muted`, lo que bloquea la reproducción en navegadores modernos y sorprende con audio inesperado.',
      userImpact:
        'Interrumpe a usuarios (y lectores de pantalla) violando WCAG 1.4.2 Audio Control.',
      frameworkReference: 'Motion Craft / WCAG 1.4.2 / Hallmark Gate 28a (Floor)',
      source: 'static',
      location: { file: file.relativePath, line: findLine(file.content, /<video\b/i) },
      evidence: `${unmutedAutoplay} etiqueta(s) <video autoplay> sin muted.`,
      recommendation: 'Añadir `muted playsinline` y ofrecer un control visible de pausa/reproducción.',
    });
  }

  // I. Unhung pull-quotes in HTML (Video 2 #17 Finish)
  const quotesWithLeadingMark = $('blockquote')
    .filter((_, el) => /^\s*[“"«]/.test($(el).text()))
    .length;
  if (
    quotesWithLeadingMark > 0 &&
    !/(hanging-punctuation|text-indent\s*:\s*-)/i.test(cssSource)
  ) {
    findings.push({
      id: `POLISH-UNHUNG-QUOTE-${s}`,
      severity: 'low',
      nielsenSeverity: 1,
      gateTier: 'finish',
      category: 'design_polish',
      topicId: 'diseno-pulido-y-anti-slop',
      heuristicId: 'N8',
      title: `Cita (\`<blockquote>\`) con comilla de apertura sin colgar en ${file.relativePath}`,
      description:
        'La cita inicia con comillas visibles sin `hanging-punctuation: first` ni `text-indent` negativo, desalineando la primera línea del resto del bloque.',
      userImpact:
        'Rompe el borde tipográfico vertical en citas destacadas y testimonios.',
      frameworkReference: 'Pulido Visual (Video 2 #17 · Hang the quote marks — Finish)',
      source: 'static',
      location: { file: file.relativePath, line: findLine(file.content, /<blockquote\b/i) },
      evidence: `${quotesWithLeadingMark} <blockquote> con comilla inicial sin hanging-punctuation.`,
      recommendation:
        'Aplicar `hanging-punctuation: first;` (y fallback `text-indent: -0.45em;`) en la clase de citas destacadas.',
    });
  }

  return { findings, motionTelemetry: motion };
}
