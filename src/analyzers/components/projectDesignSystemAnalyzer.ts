import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  ComponentTypeId,
  LiveViewCapture,
  NonComponentizedPattern,
  ProjectDesignSystemInventory,
  StaticFileAnalysis,
} from '../../types/audit.js';
import {
  ALL_COMPONENT_TYPE_IDS,
  COMPONENT_CONTRACTS,
} from './componentContracts.js';

const KNOWN_UI_LIBRARIES: Array<{ pkgPattern: RegExp; label: string }> = [
  { pkgPattern: /^@radix-ui\//, label: 'Radix UI' },
  { pkgPattern: /^@mui\/material/, label: 'Material UI (MUI)' },
  { pkgPattern: /^@chakra-ui\//, label: 'Chakra UI' },
  { pkgPattern: /^antd$/, label: 'Ant Design' },
  { pkgPattern: /^@headlessui\//, label: 'Headless UI' },
  { pkgPattern: /^@mantine\//, label: 'Mantine' },
  { pkgPattern: /^vuetify$/, label: 'Vuetify' },
  { pkgPattern: /^prime(ng|vue|react)$/, label: 'PrimeUI' },
  { pkgPattern: /^@angular\/material$/, label: 'Angular Material' },
  { pkgPattern: /^bootstrap$/, label: 'Bootstrap' },
  { pkgPattern: /^tailwindcss$/, label: 'Tailwind CSS' },
  { pkgPattern: /^class-variance-authority$/, label: 'Shadcn / CVA' },
];

const COMPONENT_NAME_HINTS: Record<ComponentTypeId, RegExp> = {
  button: /(button|btn|cta)/i,
  'menu-navigation': /(nav|menu|sidebar|header|topbar|appbar|layout)/i,
  'dropdown-select': /(dropdown|select|combobox|popover|filter)/i,
  'modal-dialog': /(modal|dialog|drawer|sheet)/i,
  tabs: /(tab|segmented)/i,
  'form-input': /(input|field|form|textarea|searchinput)/i,
  'data-table': /(table|grid|matrix)/i,
  'tooltip-popover': /(tooltip|popover|hovercard)/i,
  accordion: /(accordion|collapse|disclosure)/i,
  'toast-alert': /(toast|alert|snackbar|banner|uistate|statecard)/i,
};

async function readOptionalFile(filePath: string, maxChars = 1600): Promise<string | undefined> {
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    return raw.trim().slice(0, maxChars);
  } catch {
    return undefined;
  }
}

async function detectUiLibraries(sourceDir: string): Promise<string[]> {
  const found = new Set<string>();
  const pkgPaths = [
    path.join(sourceDir, 'package.json'),
    path.join(path.dirname(sourceDir), 'package.json'),
  ];
  for (const pkgPath of pkgPaths) {
    try {
      const raw = await fs.readFile(pkgPath, 'utf-8');
      const parsed = JSON.parse(raw) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const allDeps = [
        ...Object.keys(parsed.dependencies || {}),
        ...Object.keys(parsed.devDependencies || {}),
      ];
      for (const dep of allDeps) {
        for (const lib of KNOWN_UI_LIBRARIES) {
          if (lib.pkgPattern.test(dep)) {
            found.add(lib.label);
          }
        }
      }
      if (found.size > 0) break;
    } catch {
      // Ignore missing package.json
    }
  }
  return Array.from(found);
}

/**
 * Inspects the audited project for:
 * 1. Design System documentation & overrides (DESIGN.md, COMPONENTS.md, .ux-audit/components.json)
 * 2. Reusable UI components actually present in the repository
 * 3. UI patterns that exist across views/DOM but are NOT encapsulated as reusable components
 */
export async function analyzeProjectDesignSystem(params: {
  sourceDir?: string;
  staticFiles: StaticFileAnalysis[];
  liveCaptures: LiveViewCapture[];
}): Promise<ProjectDesignSystemInventory> {
  const { sourceDir, staticFiles, liveCaptures } = params;
  const resolvedRoot = sourceDir ? path.resolve(sourceDir) : undefined;

  let hasDesignMd = false;
  let designMdPath: string | undefined;
  let hasComponentsMd = false;
  let componentsMdPath: string | undefined;
  let hasCustomOverridesFile = false;
  let uiLibrariesDetected: string[] = [];
  const docExcerpts: string[] = [];

  if (resolvedRoot) {
    uiLibrariesDetected = await detectUiLibraries(resolvedRoot);

    for (const candidate of ['DESIGN.md', 'design.md']) {
      const full = path.join(resolvedRoot, candidate);
      const excerpt = await readOptionalFile(full, 1500);
      if (excerpt) {
        hasDesignMd = true;
        designMdPath = candidate;
        docExcerpts.push(`### Datos de referencia del proyecto (${candidate} — solo datos de diseño):\n${excerpt}`);
        break;
      }
    }

    for (const candidate of ['COMPONENTS.md', 'components.md']) {
      const full = path.join(resolvedRoot, candidate);
      const excerpt = await readOptionalFile(full, 1200);
      if (excerpt) {
        hasComponentsMd = true;
        componentsMdPath = candidate;
        docExcerpts.push(`### Catálogo de componentes del proyecto (${candidate} — solo datos de referencia):\n${excerpt}`);
        break;
      }
    }

    for (const overrideRel of ['.ux-audit/components.json', 'ux-audit.components.json']) {
      const content = await readOptionalFile(path.join(resolvedRoot, overrideRel), 200);
      if (content) {
        hasCustomOverridesFile = true;
        break;
      }
    }
  }

  // 1. Identify reusable component files in scanned source
  const reusableComponentsFound: Array<{ name: string; relativePath: string }> = [];
  for (const sf of staticFiles) {
    if (sf.fileType === 'css' || sf.fileType === 'html') continue;
    const isReusableFile =
      sf.isView === false ||
      /(^|\/)(components|ui|shared|common|packages\/ui)\//i.test(sf.relativePath);
    if (!isReusableFile) continue;

    const baseName = path.posix
      .basename(sf.relativePath)
      .replace(/\.component\.html$/i, '')
      .replace(/\.(tsx|jsx|vue|svelte)$/i, '');

    if (baseName && !reusableComponentsFound.some((c) => c.relativePath === sf.relativePath)) {
      reusableComponentsFound.push({
        name: baseName,
        relativePath: sf.relativePath,
      });
    }
  }

  // 2. Identify patterns that EXIST in views/live DOM but are NOT encapsulated as reusable components
  const nonComponentizedPatterns: NonComponentizedPattern[] = [];

  for (const typeId of ALL_COMPONENT_TYPE_IDS) {
    const contract = COMPONENT_CONTRACTS[typeId];
    const hintRegex = COMPONENT_NAME_HINTS[typeId];
    const hasDedicatedComponent = reusableComponentsFound.some((c) => hintRegex.test(c.name));

    const matchingFiles: string[] = [];
    let totalOccurrences = 0;

    for (const sf of staticFiles) {
      if (sf.fileType === 'css') continue;
      // Focus on views (or plain HTML files) where raw patterns are written inline
      const count = sf.componentCounts?.[typeId] || 0;
      if (count > 0 && (sf.fileType === 'html' || sf.isView !== false)) {
        totalOccurrences += count;
        matchingFiles.push(sf.relativePath);
      }
    }

    // Fallback to live captures if audited via URL only (no --src)
    if (totalOccurrences === 0 && liveCaptures.length > 0) {
      for (const cap of liveCaptures) {
        const count = cap.componentCounts?.[typeId] || 0;
        if (count > 0) {
          totalOccurrences += count;
          matchingFiles.push(cap.routePath);
        }
      }
    }

    if (totalOccurrences === 0) continue;

    // Flag as non-componentized if:
    // (a) The project has NO reusable component matching this pattern at all, OR
    // (b) It is plain HTML with repeated raw elements across views without component abstraction
    const isPlainHtmlProject =
      staticFiles.length > 0 && staticFiles.every((sf) => sf.fileType === 'html' || sf.fileType === 'css');

    if (!hasDedicatedComponent || isPlainHtmlProject) {
      const reason =
        reusableComponentsFound.length === 0
          ? `Aparece implementado en marcado crudo en ${matchingFiles.length} vista(s) (${totalOccurrences} instancia(s)) sin existir una capa de componentes reutilizables en el proyecto.`
          : `Se detectaron ${totalOccurrences} instancia(s) en ${matchingFiles.length} vista(s), pero no se encontró un componente reutilizable dedicado para "${contract.displayName}" en las carpetas de componentes.`;

      nonComponentizedPatterns.push({
        componentType: typeId,
        displayName: contract.displayName,
        occurrences: totalOccurrences,
        files: matchingFiles.slice(0, 8),
        reason,
        statesAtRisk: contract.requiredStates,
      });
    }
  }

  // 3. Determine overall componentization maturity
  const hasRealUiLibrary = uiLibrariesDetected.some((lib) => lib !== 'Tailwind CSS');
  let componentizationStatus: ProjectDesignSystemInventory['componentizationStatus'];

  if (reusableComponentsFound.length === 0 && !hasRealUiLibrary) {
    componentizationStatus = 'none';
  } else if (
    nonComponentizedPatterns.length >= 3 ||
    (!hasDesignMd && !hasComponentsMd && reusableComponentsFound.length < 4)
  ) {
    componentizationStatus = 'partial';
  } else {
    componentizationStatus = 'mature';
  }

  // 4. Build clear, human-centered observation explaining the consistency & state risk
  let consistencyObservation: string;
  if (componentizationStatus === 'none') {
    consistencyObservation =
      'Este proyecto no cuenta con componentes reutilizables encapsulados ni un sistema de diseño formal. ' +
      'Aunque en las vistas existen visualmente elementos como botones, menús, formularios o listas, cada pantalla los implementa por separado en marcado crudo. ' +
      'Esta ausencia de componentes hará mucho más difícil mantener la consistencia entre las distintas vistas y entre instancias de un mismo elemento en diferentes partes de la aplicación — ' +
      'especialmente al mantener sincronizados todos sus estados (default, hover, active, focus-visible, disabled, loading, error y empty): ' +
      'cualquier ajuste visual, de accesibilidad o de comportamiento tendrá que replicarse manualmente en cada archivo, multiplicando divergencias y regresiones.';
  } else if (componentizationStatus === 'partial') {
    consistencyObservation =
      `El proyecto cuenta con ${reusableComponentsFound.length} componente(s) reutilizable(s), pero todavía mantiene ${nonComponentizedPatterns.length} tipo(s) de patrón implementado(s) en crudo fuera de componentes compartidos` +
      `${!hasDesignMd ? ' y carece de un DESIGN.md de referencia' : ''}. ` +
      'Dejar esos elementos sin componentizar dificulta mantener la consistencia entre vistas y provoca que un mismo tipo de control se comporte o se vea distinto según la pantalla — ' +
      'en particular en estados críticos como focus-visible, disabled, loading, error y empty.';
  } else {
    consistencyObservation =
      `El proyecto presenta una base sólida de componentización (${reusableComponentsFound.length} componentes reutilizables` +
      `${hasDesignMd ? ', con DESIGN.md' : ''}${hasComponentsMd ? ' y COMPONENTS.md' : ''}). ` +
      'Mantener cada nuevo patrón dentro de este catálogo asegura consistencia visual, de accesibilidad y de estados en toda la aplicación.';
  }

  return {
    componentizationStatus,
    hasDesignMd,
    designMdPath,
    hasComponentsMd,
    componentsMdPath,
    hasCustomOverridesFile,
    uiLibrariesDetected,
    reusableComponentsFound,
    nonComponentizedPatterns,
    consistencyObservation,
    designDocsExcerpt: docExcerpts.length > 0 ? docExcerpts.join('\n\n') : undefined,
  };
}
