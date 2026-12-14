import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  FileFixPatch,
  FixPlan,
  StaticFileAnalysis,
  UxFinding,
} from '../types/audit.js';

export async function buildFixPlan(params: {
  sourceDir?: string;
  staticFiles: StaticFileAnalysis[];
  findings: UxFinding[];
  aiPatches: FileFixPatch[];
}): Promise<FixPlan> {
  const { sourceDir, staticFiles, findings, aiPatches } = params;
  const validatedPatches: FileFixPatch[] = [];

  if (!sourceDir) {
    return {
      generatedAt: new Date().toISOString(),
      summary: 'No se proporcionó --src; el plan de parches requiere código fuente local.',
      patches: [],
    };
  }

  const resolvedRoot = path.resolve(sourceDir);

  // 1. Validate AI-proposed patches so every searchBlock is guaranteed to match verbatim on disk
  for (const patch of aiPatches) {
    const candidatePath = path.isAbsolute(patch.filePath)
      ? patch.filePath
      : path.resolve(resolvedRoot, patch.filePath);

    try {
      const content = await fs.readFile(candidatePath, 'utf-8');
      if (
        patch.searchBlock.trim().length > 0 &&
        patch.searchBlock !== patch.replaceBlock &&
        content.includes(patch.searchBlock)
      ) {
        validatedPatches.push({
          ...patch,
          filePath: path.relative(resolvedRoot, candidatePath).replace(/\\/g, '/'),
        });
      }
    } catch {
      // Ignore patches pointing to non-existent files
    }
  }

  // 2. Generate safe deterministic HTML patches for high-impact UX gaps not yet covered
  const coveredFiles = new Set(validatedPatches.map((p) => `${p.filePath}|${p.findingId}`));

  for (const sf of staticFiles) {
    if (sf.fileType !== 'html' && sf.fileType !== 'css') continue;
    let rawContent: string;
    try {
      rawContent = await fs.readFile(sf.filePath, 'utf-8');
    } catch {
      continue;
    }

    // Patch E (CSS): Add prefers-reduced-motion fallback when motion rules exist without it
    if (sf.fileType === 'css') {
      const hasMotion =
        /@keyframes\b/i.test(rawContent) ||
        /transition\s*:\s*[^;{}]*(?:transform|all|filter)/i.test(rawContent);
      const hasReduced = /prefers-reduced-motion\s*:\s*reduce/i.test(rawContent);
      const trimmedEnd = rawContent.trimEnd();
      if (hasMotion && !hasReduced && trimmedEnd.length > 0) {
        const tailLines = trimmedEnd.split(/\r?\n/).slice(-3).join('\n');
        if (tailLines && rawContent.includes(tailLines)) {
          validatedPatches.push({
            id: `DET-PATCH-REDUCED-MOTION-${validatedPatches.length + 1}`,
            findingId: `MOTION-NO-REDUCED-MOTION-${sf.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
            severity: 'high',
            title: `Añadir soporte @media (prefers-reduced-motion: reduce) en ${sf.relativePath}`,
            rationale:
              'Protege a usuarios con sensibilidad al movimiento colapsando animaciones espaciales (WCAG 2.3.3 / Hallmark Gate 27).',
            filePath: sf.relativePath,
            searchBlock: tailLines,
            replaceBlock: `${tailLines}\n\n@media (prefers-reduced-motion: reduce) {\n  *, *::before, *::after {\n    animation-duration: 0.01ms !important;\n    animation-iteration-count: 1 !important;\n    transition-duration: 0.01ms !important;\n    scroll-behavior: auto !important;\n  }\n}`,
          });
        }
      }
      continue;
    }

    // Patch A: Inject accessible loading + error + empty state containers if view has async operations and lacks them
    const missingLoad = sf.stateCoverage.loadingState === 'missing';
    const missingErr = sf.stateCoverage.errorState === 'missing';
    const missingEmpty = sf.stateCoverage.emptyState === 'missing';

    if (missingLoad || missingErr || missingEmpty) {
      const finding = findings.find(
        (f) =>
          f.location.file === sf.relativePath &&
          ['loading_state', 'error_state', 'empty_state'].includes(f.category)
      );
      const key = `${sf.relativePath}|${finding?.id || 'STATE'}`;
      if (!coveredFiles.has(key)) {
        const bodyOpenMatch = rawContent.match(/<main[^>]*>|<body[^>]*>/i);
        if (bodyOpenMatch) {
          const anchor = bodyOpenMatch[0];
          const blocks: string[] = [];
          if (missingLoad) {
            blocks.push(
              `  <div id="ux-loading-state" role="status" aria-live="polite" aria-busy="true" hidden>Cargando información...</div>`
            );
          }
          if (missingErr) {
            blocks.push(
              `  <div id="ux-error-state" role="alert" hidden><p>No pudimos completar la solicitud. Intenta nuevamente.</p><button type="button" onclick="window.location.reload()">Reintentar</button></div>`
            );
          }
          if (missingEmpty) {
            blocks.push(
              `  <div id="ux-empty-state" hidden><p>No hay resultados disponibles por el momento.</p></div>`
            );
          }

          validatedPatches.push({
            id: `DET-PATCH-STATES-${validatedPatches.length + 1}`,
            findingId: finding?.id || `STATE-${sf.viewId}`,
            severity: 'critical',
            title: `Agregar contenedores accesibles de estado (loading/error/empty) en ${sf.relativePath}`,
            rationale:
              'Provee feedback explícito al usuario durante carga asíncrona, fallos de red y listas sin datos.',
            filePath: sf.relativePath,
            searchBlock: anchor,
            replaceBlock: `${anchor}\n${blocks.join('\n')}`,
          });
          coveredFiles.add(key);
        }
      }
    }

    // Patch B: Replace vague "Click aquí" / "Clic aquí" links if literally present
    const vagueLinkMatch = rawContent.match(
      /<a([^>]*href=["']([^"']+)["'][^>]*)>\s*(Click aqu[ií]|Clic aqu[ií]|Ver m[aá]s)\s*<\/a>/i
    );
    if (vagueLinkMatch) {
      const fullTag = vagueLinkMatch[0];
      const attrs = vagueLinkMatch[1];
      const href = vagueLinkMatch[2];
      const cleanDest =
        href
          .replace(/^(\.\/|\.\.\/)+/, '')
          .replace(/\.html?$/i, '')
          .replace(/[/_-]+/g, ' ')
          .trim() || 'sección';
      const formattedDest = cleanDest.charAt(0).toUpperCase() + cleanDest.slice(1);
      const betterLabel = `Ir a ${formattedDest}`;

      validatedPatches.push({
        id: `DET-PATCH-TAX-${validatedPatches.length + 1}`,
        findingId: 'TAX-AMBIGUOUS-LABELS',
        severity: 'medium',
        title: `Reemplazar enlace ambiguo "${vagueLinkMatch[3]}" en ${sf.relativePath}`,
        rationale:
          'Mejora el aroma de información (Information Scent) comunicando explícitamente el destino del enlace.',
        filePath: sf.relativePath,
        searchBlock: fullTag,
        replaceBlock: `<a${attrs}>${betterLabel}</a>`,
      });
    }

    // Patch C: Remove antipattern <button type="reset"> or <input type="reset">
    const resetTagMatch = rawContent.match(
      /[ \t]*(<button[^>]*type=["']reset["'][^>]*>[\s\S]*?<\/button>|<input[^>]*type=["']reset["'][^>]*\/?>)/i
    );
    if (resetTagMatch) {
      validatedPatches.push({
        id: `DET-PATCH-RESET-${validatedPatches.length + 1}`,
        findingId: `FORM-RESET-BUTTON-${sf.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}-0`,
        severity: 'high',
        title: `Eliminar botón antipatrón type="reset" en ${sf.relativePath}`,
        rationale:
          'Previene la pérdida accidental de datos ingresados por el usuario en formularios (Nielsen #5).',
        filePath: sf.relativePath,
        searchBlock: resetTagMatch[0],
        replaceBlock: '',
      });
    }

    // Patch D: Add rel="noopener noreferrer" to <a target="_blank"> lacking it
    const blankLinkMatch = rawContent.match(
      /<a(?![^>]*\brel=)[^>]*target=["']_blank["'][^>]*>/i
    );
    if (blankLinkMatch) {
      const originalOpen = blankLinkMatch[0];
      const updatedOpen = originalOpen.replace(/>$/, ' rel="noopener noreferrer">');
      validatedPatches.push({
        id: `DET-PATCH-NEW-TAB-${validatedPatches.length + 1}`,
        findingId: `A11Y-NEW-TAB-NO-WARN-${sf.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
        severity: 'low',
        title: `Añadir rel="noopener noreferrer" en enlace target="_blank" de ${sf.relativePath}`,
        rationale:
          'Mejora seguridad y buenas prácticas en enlaces que abren nueva pestaña.',
        filePath: sf.relativePath,
        searchBlock: originalOpen,
        replaceBlock: updatedOpen,
      });
    }

    // Patch F (HTML): Add <meta name="description"> when missing in <head>
    const headCloseMatch = rawContent.match(/[ \t]*<\/head>/i);
    if (headCloseMatch && !/<meta[^>]+name=["']description["']/i.test(rawContent)) {
      const pageTitle = (sf.title || sf.viewId || 'Aplicación').replace(/"/g, '&quot;');
      validatedPatches.push({
        id: `DET-PATCH-META-DESC-${validatedPatches.length + 1}`,
        findingId: `POLISH-META-BOILERPLATE-${sf.viewId.replace(/[^a-z0-9]/gi, '_') || 'root'}`,
        severity: 'low',
        title: `Añadir <meta name="description"> en ${sf.relativePath}`,
        rationale:
          'Mejora la vista previa en buscadores y enlaces compartidos (Pulido Visual Tip #2 / Hallmark F23).',
        filePath: sf.relativePath,
        searchBlock: headCloseMatch[0],
        replaceBlock: `  <meta name="description" content="${pageTitle} — describe en una oración qué ofrece esta vista." />\n${headCloseMatch[0]}`,
      });
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    targetSrc: resolvedRoot,
    summary:
      validatedPatches.length > 0
        ? `Se generaron ${validatedPatches.length} propuesta(s) de mejora listas para revisión y aprobación con "ux-audit apply".`
        : 'No se generaron parches automáticos aplicables para los archivos analizados.',
    patches: validatedPatches,
  };
}
