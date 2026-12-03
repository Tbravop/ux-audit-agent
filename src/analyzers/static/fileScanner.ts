import fs from 'node:fs/promises';
import path from 'node:path';
import { inferFileBasedRoute } from './spaRouteExtractor.js';

export interface ScannedFile {
  filePath: string;
  relativePath: string;
  viewId: string;
  isView?: boolean;
  fileType: 'html' | 'jsx' | 'tsx' | 'vue' | 'svelte' | 'angular' | 'css';
  content: string;
}

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.nuxt',
  '.svelte-kit',
  'coverage',
  'ux-report',
  'tmp-report',
  '.vercel',
  '.cache',
  '.storybook',
  'storybook-static',
  '.worktrees',
  'views-baseline',
]);

const EXTENSION_MAP: Record<string, ScannedFile['fileType']> = {
  '.html': 'html',
  '.htm': 'html',
  '.jsx': 'jsx',
  '.tsx': 'tsx',
  '.vue': 'vue',
  '.svelte': 'svelte',
  '.css': 'css',
};

export function normalizeViewId(relativePath: string): string {
  const posixPath = relativePath.replace(/\\/g, '/');
  const lower = posixPath.toLowerCase();

  // Strip common frontend source prefixes
  let cleaned = lower
    .replace(/^(src\/)?(pages|views|routes|app|public)\//, '')
    .replace(/\.component\.html$/, '')
    .replace(/\.(html|htm|tsx|jsx|vue|svelte)$/, '');

  if (cleaned === 'index' || cleaned === 'home' || cleaned === 'page' || cleaned === '') {
    return '/';
  }

  cleaned = cleaned.replace(/\/(index|page)$/, '');
  return cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
}

export function normalizeHrefTarget(href: string, sourceView: string): string {
  const trimmed = href.trim();
  if (
    !trimmed ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:') ||
    trimmed.startsWith('javascript:')
  ) {
    return '';
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const u = new URL(trimmed);
      return normalizePathLike(u.pathname);
    } catch {
      return '';
    }
  }

  // Resolve relative links like "./productos.html" or "../index.html"
  const withoutQueryHash = trimmed.split(/[?#]/)[0];
  if (!withoutQueryHash) return '';

  const baseDir = sourceView === '/' ? '/' : path.posix.dirname(sourceView);
  const resolved = withoutQueryHash.startsWith('/')
    ? withoutQueryHash
    : path.posix.resolve(baseDir, withoutQueryHash);

  return normalizePathLike(resolved);
}

export function normalizePathLike(rawPath: string): string {
  let p = rawPath.replace(/\\/g, '/').trim();
  if (!p || p === '/' || p === '/index.html' || p === '/index.htm' || p === 'index.html') {
    return '/';
  }
  p = p.replace(/\.html?$/i, '');
  p = p.replace(/\/index$/i, '');
  if (p.length > 1 && p.endsWith('/')) {
    p = p.slice(0, -1);
  }
  if (!p.startsWith('/')) {
    p = `/${p}`;
  }
  return p.toLowerCase();
}

export function classifyAndNormalizeView(
  relativePath: string,
  fileType: ScannedFile['fileType'],
  componentToRoute?: Map<string, string>
): { viewId: string; isView: boolean } {
  if (fileType === 'css') {
    return { viewId: normalizeViewId(relativePath), isView: false };
  }

  const posix = relativePath.replace(/\\/g, '/');
  const fileStem = path.posix
    .basename(posix)
    .replace(/\.component\.html$/i, '')
    .replace(/\.(html|htm|tsx|jsx|vue|svelte)$/i, '')
    .toLowerCase();

  // 1. Explicit SPA route mapping (e.g., <Route path="/Shipping" element={<ShippingView />} />)
  if (componentToRoute && componentToRoute.has(fileStem)) {
    return { viewId: componentToRoute.get(fileStem)!, isView: true };
  }

  // 2. File-based router convention (Next.js App/Pages, Nuxt, SvelteKit, Astro)
  const fileBased = inferFileBasedRoute(posix);
  if (fileBased) {
    return { viewId: fileBased, isView: true };
  }

  // 3. Plain HTML documents are views (except Vite/SPA root shell index.html when SPA routes already exist)
  if (fileType === 'html') {
    return { viewId: normalizeViewId(posix), isView: true };
  }

  // 4. Views/Pages/Screens/Scenes folders or *View/*Page/*Screen filenames
  const inViewDir = /(^|\/)(pages|views|screens|scenes|routes)\//i.test(posix);
  const hasViewSuffix = /(view|page|screen)$/i.test(fileStem);
  const inComponentsOrStories = /(^|\/)(components|stories|ui|shared|common)\//i.test(posix);
  const isRootShell = /^(src\/)?(app|main|index)\.(tsx|jsx|vue|svelte)$/i.test(posix);

  if (inViewDir || hasViewSuffix) {
    const cleanStem = fileStem.replace(/(view|page|screen)$/i, '') || fileStem;
    return {
      viewId: cleanStem === 'home' || cleanStem === 'index' ? '/' : `/${cleanStem}`,
      isView: true,
    };
  }

  if (isRootShell) {
    return { viewId: '/', isView: true };
  }

  return {
    viewId: normalizeViewId(posix),
    isView: !inComponentsOrStories,
  };
}

export async function scanSourceDirectory(
  rootDir: string,
  maxFiles = 100,
  componentToRoute?: Map<string, string>
): Promise<ScannedFile[]> {
  const resolvedRoot = path.resolve(rootDir);
  const results: ScannedFile[] = [];

  async function walk(currentDir: string): Promise<void> {
    if (results.length >= maxFiles) return;

    let entries;
    try {
      entries = await fs.readdir(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      if (results.length >= maxFiles) break;

      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name) && !entry.name.startsWith('.')) {
          await walk(path.join(currentDir, entry.name));
        }
        continue;
      }

      if (!entry.isFile()) continue;

      const fullPath = path.join(currentDir, entry.name);
      const ext = path.extname(entry.name).toLowerCase();
      let fileType = EXTENSION_MAP[ext];
      if (!fileType) continue;

      if (entry.name.toLowerCase().endsWith('.component.html')) {
        fileType = 'angular';
      }

      // Skip test and Storybook files
      if (/\.(test|spec|stories)\.(tsx?|jsx?)$/i.test(entry.name)) {
        continue;
      }

      try {
        const stat = await fs.stat(fullPath);
        if (stat.size > 512 * 1024) continue; // Skip >512KB bundled files

        const content = await fs.readFile(fullPath, 'utf-8');
        const relativePath = path.relative(resolvedRoot, fullPath).replace(/\\/g, '/');
        const { viewId, isView } = classifyAndNormalizeView(
          relativePath,
          fileType,
          componentToRoute
        );

        results.push({
          filePath: fullPath,
          relativePath,
          viewId,
          isView,
          fileType,
          content,
        });
      } catch {
        // Ignore unreadable files
      }
    }
  }

  await walk(resolvedRoot);
  return results;
}
