import type { DesignDecisionVerdict, UxFinding } from '../../../types/audit.js';
import type { DecisionSkillContext, DecisionSkillResult, DeterministicDecisionSkill } from './types.js';

export const designPolishSkill: DeterministicDecisionSkill = {
  id: 'design-polish',
  name: 'Pulido Visual y Anti-AI-Slop',
  referenceDoc: 'design-polish-and-anti-slop.md',
  evaluate(ctx: DecisionSkillContext): DecisionSkillResult {
    const { telemetry, slug } = ctx;
    const verdicts: DesignDecisionVerdict[] = [];
    const findings: UxFinding[] = [];
    const polish = telemetry.visualCraft?.designPolish;

    if (!polish) {
      return { verdicts, findings };
    }

    const loc = { file: telemetry.sourcePath, url: telemetry.url };
    const signals: string[] = [];
    let hasFloorDefect = false;

    // 1. Wrapped button / primary nav labels (Video 2 #5 + Hallmark 49a — Floor)
    if (polish.wrappedControls.length > 0) {
      hasFloorDefect = true;
      const samples = polish.wrappedControls
        .slice(0, 3)
        .map((c) => `"${c.label}" (${c.lines} líneas en ${c.viewport})`)
        .join(', ');
      signals.push(`${polish.wrappedControls.length} botón(es)/nav envueltos en múltiples líneas: ${samples}`);
      findings.push({
        id: `DECISION-DESIGN-POLISH-WRAP-${slug}`,
        severity: 'high',
        nielsenSeverity: 3,
        gateTier: 'floor',
        category: 'design_polish',
        topicId: 'diseno-pulido-y-anti-slop',
        heuristicId: 'N8',
        title: `Botones o enlaces de navegación partidos en 2+ líneas en ${telemetry.viewId}`,
        description: `Se detectaron controles interactivos cuya etiqueta se envuelve en varias líneas: ${samples}.`,
        userImpact:
          'Rompe la geometría de botones y barras de navegación especialmente en teléfonos pequeños (375–390px).',
        frameworkReference: 'Pulido Visual (Video 2 #5 · Buttons on one line) / Hallmark Gate 49a (Floor)',
        source: 'live',
        location: loc,
        evidence: samples,
        recommendation:
          'Acortar la etiqueta a 1–3 palabras concretas, aplicar `white-space: nowrap` y ajustar el padding o diseño adaptable en móvil.',
      });
    }

    // 2. Broken images or lazy LCP hero images (Hallmark 76 & 28a — Floor)
    if (polish.brokenImagesCount > 0 || polish.lazyLcpImagesCount > 0) {
      hasFloorDefect = true;
      const parts: string[] = [];
      if (polish.brokenImagesCount > 0) parts.push(`${polish.brokenImagesCount} imagen(es) rota(s)`);
      if (polish.lazyLcpImagesCount > 0) parts.push(`${polish.lazyLcpImagesCount} imagen(es) LCP con loading="lazy"`);
      const ev = parts.join(' · ');
      signals.push(ev);
      findings.push({
        id: `DECISION-DESIGN-POLISH-MEDIA-${slug}`,
        severity: polish.brokenImagesCount > 0 ? 'high' : 'medium',
        nielsenSeverity: polish.brokenImagesCount > 0 ? 3 : 2,
        gateTier: 'floor',
        category: 'design_polish',
        topicId: 'diseno-pulido-y-anti-slop',
        heuristicId: 'N1',
        title: `Problemas de carga multimedia (${ev}) en ${telemetry.viewId}`,
        description: `Se detectaron imágenes que no cargaron (\`naturalWidth === 0\`) o imágenes protagonistas sobre el pliegue diferidas con \`loading="lazy"\`.`,
        userImpact:
          'Muestra íconos de imagen rota al usuario o retrasa artificialmente el Largest Contentful Paint (LCP).',
        frameworkReference: 'Anti-AI-Slop / Hallmark Gates 76 & 28a (Floor)',
        source: 'live',
        location: loc,
        evidence: ev,
        recommendation:
          'Corregir rutas rotas de imágenes con `width`/`height` explícitos y usar `fetchpriority="high"` (sin `loading="lazy"`) en la imagen LCP sobre el pliegue.',
      });
    }

    // 3. Thin small text (< 400 at < 18px — Video 2 #13 Reflex)
    if (polish.thinSmallTexts.length > 0) {
      const samples = polish.thinSmallTexts
        .slice(0, 3)
        .map((t) => `"${t.text}" (${t.fontSizePx}px / weight ${t.fontWeight})`)
        .join(', ');
      signals.push(`${polish.thinSmallTexts.length} texto(s) pequeño(s) con peso fino (<400): ${samples}`);
      findings.push({
        id: `DECISION-DESIGN-POLISH-THIN-${slug}`,
        severity: 'medium',
        nielsenSeverity: 2,
        gateTier: 'reflex',
        category: 'design_polish',
        topicId: 'diseno-pulido-y-anti-slop',
        heuristicId: 'N8',
        title: `Texto pequeño renderizado con peso fino (< 400) en ${telemetry.viewId}`,
        description: `Se midieron textos menores a 18px usando \`font-weight\` 100–300: ${samples}.`,
        userImpact: 'Los trazos finos desaparecen en pantallas estándar reduciendo la legibilidad real.',
        frameworkReference: 'Pulido Visual (Video 2 #13 · No thin small text — Reflex)',
        source: 'live',
        location: loc,
        evidence: samples,
        recommendation: 'Subir a `font-weight: 400` (Regular) como mínimo para todo texto < 18px.',
      });
    }

    // 4. Active sidebar/nav highlight shifting text sideways (Video 2 #9 Reflex)
    if (polish.shiftedActiveNavItems.length > 0) {
      const samples = polish.shiftedActiveNavItems
        .slice(0, 3)
        .map((n) => `"${n.label}" (+${n.shiftPx}px)`)
        .join(', ');
      signals.push(`Ítem activo desplazado lateralmente en navegación: ${samples}`);
      findings.push({
        id: `DECISION-DESIGN-POLISH-HIGHLIGHT-SHIFT-${slug}`,
        severity: 'medium',
        nielsenSeverity: 2,
        gateTier: 'reflex',
        category: 'design_polish',
        topicId: 'diseno-pulido-y-anti-slop',
        heuristicId: 'N4',
        title: `El highlight del ítem activo desplaza el texto lateralmente en ${telemetry.viewId}`,
        description: `El ítem activo de navegación/sidebar salta horizontalmente respecto a los ítems inactivos: ${samples}.`,
        userImpact:
          'Al cambiar de sección los textos e íconos "saltan" hacia los lados rompiendo la guía vertical del menú.',
        frameworkReference: 'Pulido Visual (Video 2 #9 · Highlights stick out — Reflex)',
        source: 'live',
        location: loc,
        evidence: samples,
        recommendation:
          'Usar margen horizontal negativo compensado (`margin-inline: -8px; padding-inline: 8px` o `-mx-2 px-2`) para que el fondo sobresalga sin mover el eje del texto.',
      });
    }

    // 5. Muddy gray shadows on colored backgrounds (Video 2 #16 Reflex)
    if (polish.muddyColoredShadows.length > 0) {
      const samples = polish.muddyColoredShadows
        .slice(0, 3)
        .map((m) => `${m.selector} sobre ${m.backgroundColor}`)
        .join(', ');
      signals.push(`Sombra gris neutra sobre fondo cromático: ${samples}`);
      findings.push({
        id: `DECISION-DESIGN-POLISH-MUDDY-SHADOW-${slug}`,
        severity: 'medium',
        nielsenSeverity: 2,
        gateTier: 'reflex',
        category: 'design_polish',
        topicId: 'diseno-pulido-y-anti-slop',
        heuristicId: 'N8',
        title: `Sombras grises/negras sucias sobre fondos de color saturado en ${telemetry.viewId}`,
        description: `Se detectaron sombras neutras sobre superficies cromáticas: ${samples}.`,
        userImpact: 'Las sombras grises ensucian visualmente los colores vivos restando acabado de marca.',
        frameworkReference: 'Pulido Visual (Video 2 #16 · Tint shadows on color — Reflex)',
        source: 'live',
        location: loc,
        evidence: samples,
        recommendation:
          'Tintar la sombra con una versión oscura y saturada del matiz de fondo (ej. `oklch(35% 0.14 <hue> / 0.25)`).',
      });
    }

    // 6. Individually faded overlapping elements (Video 2 #8 Reflex)
    if (polish.fadedOverlapGroups.length > 0) {
      const samples = polish.fadedOverlapGroups
        .map((g) => `${g.selector} (${g.childCount} hijos con opacity < 1)`)
        .join(', ');
      signals.push(`Superposiciones atenuadas por hijo en vez de en grupo: ${samples}`);
      findings.push({
        id: `DECISION-DESIGN-POLISH-OVERLAP-OPACITY-${slug}`,
        severity: 'medium',
        nielsenSeverity: 2,
        gateTier: 'reflex',
        category: 'design_polish',
        topicId: 'diseno-pulido-y-anti-slop',
        heuristicId: 'N8',
        title: `Elementos superpuestos con \`opacity\` individual en lugar de opacidad grupal en ${telemetry.viewId}`,
        description: `Contenedores con hijos solapados aplican transparencia individualmente: ${samples}.`,
        userImpact: 'Deja visibles las costuras internas donde se traslapan avatares o capas.',
        frameworkReference: 'Pulido Visual (Video 2 #8 · Fade overlaps as a group — Reflex)',
        source: 'live',
        location: loc,
        evidence: samples,
        recommendation:
          'Mover `opacity` al contenedor padre (junto con `isolation: isolate`) y restaurar `opacity: 1` en cada hijo.',
      });
    }

    // 7. Excess alignment axes inside cards (Video 2 #1 Reflex)
    if (polish.excessAlignmentAxes.length > 0) {
      const samples = polish.excessAlignmentAxes.map((a) => a.detail).join(' · ');
      signals.push(samples);
      findings.push({
        id: `DECISION-DESIGN-POLISH-ALIGNMENT-AXES-${slug}`,
        severity: 'medium',
        nielsenSeverity: 2,
        gateTier: 'reflex',
        category: 'design_polish',
        topicId: 'diseno-pulido-y-anti-slop',
        heuristicId: 'N8',
        title: `Exceso de ejes de alineación dentro de tarjetas/bloques en ${telemetry.viewId}`,
        description: samples,
        userImpact: 'Múltiples bordes izquierdos sueltos generan sensación de desorden e improvisación.',
        frameworkReference: 'Pulido Visual (Video 2 #1 · Fewer alignment lines — Reflex)',
        source: 'live',
        location: loc,
        evidence: samples,
        recommendation:
          'Consolidar ícono, título, lista y acción principal sobre 1–2 guías verticales compartidas.',
      });
    }

    // 8. Unhung quote marks (Video 2 #17 Finish)
    if (polish.unhungQuotes.length > 0) {
      const samples = polish.unhungQuotes.map((q) => `${q.selector} ("${q.text}")`).join(', ');
      signals.push(`Comillas sin colgar en citas: ${samples}`);
      findings.push({
        id: `DECISION-DESIGN-POLISH-QUOTES-${slug}`,
        severity: 'low',
        nielsenSeverity: 1,
        gateTier: 'finish',
        category: 'design_polish',
        topicId: 'diseno-pulido-y-anti-slop',
        heuristicId: 'N8',
        title: `Comillas de apertura sin colgar en citas de ${telemetry.viewId}`,
        description: `Se detectaron citas con comilla inicial que empujan la primera línea hacia adentro: ${samples}.`,
        userImpact: 'Quiebra la alineación vertical del margen izquierdo en citas destacadas.',
        frameworkReference: 'Pulido Visual (Video 2 #17 · Hang the quote marks — Finish)',
        source: 'live',
        location: loc,
        evidence: samples,
        recommendation: 'Aplicar `hanging-punctuation: first;` (y `text-indent: -0.45em;` como fallback).',
      });
    }

    if (signals.length > 0) {
      verdicts.push({
        id: `DECISION-DESIGN-POLISH-${slug}`,
        skillId: 'design-polish',
        skillName: designPolishSkill.name,
        viewId: telemetry.viewId,
        archetype: telemetry.archetype,
        status: hasFloorDefect ? 'critical_adjust' : 'adjust',
        severity: hasFloorDefect ? 'high' : 'medium',
        currentPattern: `${findings.length} aspecto(s) de pulido visual/anti-slop detectados en vivo`,
        recommendedPattern:
          'Corregir defectos Floor (botones en 1 línea, medios/LCP) y aplicar reglas de pulido visual (ejes, pesos ≥400, highlights compensados, sombras tintadas)',
        measuredSignals: signals,
        rationale:
          'El acabado de detalle en alineación, tipografía, sombras, medios y control de wrapping separa una interfaz profesional de una plantilla generada.',
        tradeoffSummary:
          'Estos ajustes pertenecen a una pasada `polish` sin alterar layout ni wiring, logrando alta ganancia percibida con diffs mínimos.',
        frameworkReference: 'Pulido Visual (17 Reglas Pre-Publicación) / Hallmark Anti-AI-Slop',
        location: loc,
      });
    }

    return { verdicts, findings };
  },
};
