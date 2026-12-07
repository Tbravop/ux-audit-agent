import fs from 'node:fs/promises';
import path from 'node:path';
import type { NavLinkItem } from '../../types/audit.js';
import { normalizePathLike } from './fileScanner.js';

export interface SpaRouteDefinition {
  path: string;
  normalizedPath: string;
  componentName?: string;
  redirectTo?: string;
  sourceFile: string;
  framework: 'react-router' | 'vue-router' | 'angular-router' | 'file-based' | 'programmatic';
}

export interface SpaDiscoveryResult {
  routes: SpaRouteDefinition[];
  /** Maps lowercase component/file stem (e.g. "shippingview") -> normalized route path (e.g. "/shipping") */
  componentToRoute: Map<string, string>;
  /** Programmatic/router edges discovered across router & layout files */
  routerEdges: NavLinkItem[];
  /** Deduplicated concrete SPA routes suitable for Playwright seeding (excluding wildcards & dynamic params) */
  concreteSeedRoutes: string[];
}

const ROUTER_FILE_PATTERN =
  /(^|\/)(app|main|router|routes|approutes|app-routing\.module|index)\.(tsx|jsx|ts|js)$/i;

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
]);

function isWildcardOrDynamic(routePath: string): boolean {
  return routePath.includes('*') || routePath.includes(':') || routePath.includes('[');
}

function normalizeSpaRoute(raw: string): string {
  const cleaned = raw.trim().split(/[?#]/)[0];
  if (!cleaned || cleaned === '*') return '*';
  if (cleaned === '/') return '/';
  return normalizePathLike(cleaned);
}

/**
 * Extracts declarative and programmatic SPA routes from a single source file.
 */
export function extractSpaRoutesFromContent(
  content: string,
  relativePath: string
): {
  routes: SpaRouteDefinition[];
  navCalls: Array<{ target: string; label: string; line?: number }>;
} {
  const routes: SpaRouteDefinition[] = [];
  const navCalls: Array<{ target: string; label: string; line?: number }> = [];

  // 1. React Router JSX: <Route path="/Shipping" element={<ShippingView ... />} />
  //    or <Route path="/Shipping" Component={ShippingView} />
  //    or <Route path="/" element={<Navigate to="/Shipping" replace />} />
  const jsxRouteRegex = /<Route\b([\s\S]*?)(?:\/>|>)/gi;
  let match: RegExpExecArray | null;
  while ((match = jsxRouteRegex.exec(content)) !== null) {
    const attrs = match[1];
    const pathMatch = attrs.match(/\bpath\s*=\s*["'`]([^"'`]+)["'`]/);
    if (!pathMatch) continue;
    const rawPath = pathMatch[1].trim();
    if (!rawPath || rawPath === '*') continue;

    const normalizedPath = normalizeSpaRoute(rawPath);

    const navigateRedirect = attrs.match(/<Navigate\b[^>]*\bto\s*=\s*["'`]([^"'`]+)["'`]/i);
    if (navigateRedirect) {
      routes.push({
        path: rawPath,
        normalizedPath,
        redirectTo: normalizeSpaRoute(navigateRedirect[1]),
        sourceFile: relativePath,
        framework: 'react-router',
      });
      continue;
    }

    const elementComp =
      attrs.match(/element\s*=\s*\{\s*<([A-Z][A-Za-z0-9_]*)\b/) ||
      attrs.match(/(?:Component|component)\s*=\s*\{\s*([A-Z][A-Za-z0-9_]*)\s*\}/);

    routes.push({
      path: rawPath,
      normalizedPath,
      componentName: elementComp?.[1],
      sourceFile: relativePath,
      framework: 'react-router',
    });
  }

  // 2. Object-based route configs (React Router createBrowserRouter, Vue Router, Angular Routes)
  //    Matches `{ path: '/dashboard', component: DashboardView }` or `element: <DashboardView />` or `redirectTo: '/home'`
  const objectRouteRegex =
    /\{[^{}]{0,400}\bpath\s*:\s*['"`]([^'"`]+)['"`][^{}]{0,400}\}/g;
  while ((match = objectRouteRegex.exec(content)) !== null) {
    const block = match[0];
    const rawPath = match[1].trim();
    if (!rawPath || rawPath === '*' || rawPath === '**') continue;
    // Skip obvious non-route API/config objects unless they carry a router key
    const hasRouterKey =
      /\b(component|Component|element|loadComponent|loadChildren|redirect|redirectTo|children)\s*:/.test(
        block
      );
    if (!hasRouterKey) continue;

    const normalizedPath = normalizeSpaRoute(rawPath.startsWith('/') ? rawPath : `/${rawPath}`);
    const redirectMatch = block.match(/\b(?:redirect|redirectTo)\s*:\s*['"`]([^'"`]+)['"`]/);
    const compMatch =
      block.match(/\b(?:component|Component)\s*:\s*([A-Z][A-Za-z0-9_]*)/) ||
      block.match(/\belement\s*:\s*<([A-Z][A-Za-z0-9_]*)\b/) ||
      block.match(/import\s*\(\s*['"`][^'"`]*\/([A-Za-z0-9_-]+)(?:\.[a-z]+)?['"`]\s*\)/);

    const framework: SpaRouteDefinition['framework'] =
      /\b(loadComponent|loadChildren|redirectTo)\s*:/.test(block)
        ? 'angular-router'
        : /\bredirect\s*:/.test(block) || relativePath.endsWith('.vue')
        ? 'vue-router'
        : 'react-router';

    routes.push({
      path: rawPath,
      normalizedPath,
      componentName: compMatch?.[1],
      redirectTo: redirectMatch
        ? normalizeSpaRoute(
            redirectMatch[1].startsWith('/') ? redirectMatch[1] : `/${redirectMatch[1]}`
          )
        : undefined,
      sourceFile: relativePath,
      framework,
    });
  }

  // 3. Programmatic navigation calls & declarative SPA links:
  //    navigate('/Dashboard'), router.push('/settings'), router.navigate(['/users']),
  //    <NavLink to="/tickets">, <RouterLink to="/home">, routerLink="/profile"
  const navCallPatterns: RegExp[] = [
    /\bnavigate\s*\(\s*['"`](\/[A-Za-z0-9/_-]+)['"`]/g,
    /\brouter\.(?:push|replace)\s*\(\s*['"`](\/[A-Za-z0-9/_-]+)['"`]/g,
    /\brouter\.navigate\s*\(\s*\[\s*['"`](\/[A-Za-z0-9/_-]+)['"`]/g,
    /<(?:Link|NavLink|RouterLink)\b[^>]*\bto\s*=\s*\{?\s*['"`](\/[A-Za-z0-9/_-]+)['"`]/gi,
    /\brouterLink\s*=\s*['"`](\/[A-Za-z0-9/_-]+)['"`]/gi,
  ];

  for (const regex of navCallPatterns) {
    let m: RegExpExecArray | null;
    while ((m = regex.exec(content)) !== null) {
      const target = normalizeSpaRoute(m[1]);
      if (target && target !== '*') {
        navCalls.push({
          target,
          label: target === '/' ? 'Inicio' : target.replace(/^\//, ''),
        });
      }
    }
  }

  // 4. Path map dictionaries used with navigate(pathMap[...]), e.g. `shipping: '/Shipping'`
  if (/\bnavigate\s*\(|\brouter\.(?:push|navigate)\s*\(/.test(content)) {
    const mapEntryRegex = /\b([a-zA-Z0-9_]+)\s*:\s*['"`](\/[A-Za-z0-9/_-]+)['"`]/g;
    let m: RegExpExecArray | null;
    while ((m = mapEntryRegex.exec(content)) !== null) {
      const key = m[1];
      const val = m[2];
      if (/^\/(api|assets|images|static|public)\b/i.test(val)) continue;
      if (/\.(json|png|jpg|jpeg|svg|css|js|ico)$/i.test(val)) continue;
      navCalls.push({
        target: normalizeSpaRoute(val),
        label: key,
      });
    }
  }

  return { routes, navCalls };
}

/**
 * Infers file-based routing paths for Next.js (App/Pages Router), Nuxt, SvelteKit, Astro.
 */
export function inferFileBasedRoute(relativePath: string): string | null {
  const posix = relativePath.replace(/\\/g, '/');

  // Next.js App Router: (src/)?app/**/page.{tsx,jsx,js}
  const nextApp = posix.match(/^(?:src\/)?app\/(?:(.*)\/)?page\.(tsx|jsx|js)$/i);
  if (nextApp) {
    const segment = (nextApp[1] || '')
      .split('/')
      .filter((s) => s && !s.startsWith('(')) // strip route groups like (marketing)
      .join('/');
    return segment ? normalizeSpaRoute(`/${segment}`) : '/';
  }

  // SvelteKit: src/routes/**/+page.svelte
  const svelteKit = posix.match(/^(?:src\/)?routes\/(?:(.*)\/)?\+page\.svelte$/i);
  if (svelteKit) {
    const segment = (svelteKit[1] || '')
      .split('/')
      .filter((s) => s && !s.startsWith('('))
      .join('/');
    return segment ? normalizeSpaRoute(`/${segment}`) : '/';
  }

  // Next.js Pages / Nuxt / Astro: (src/)?pages/**/*.{tsx,jsx,vue,astro}
  const pagesRouter = posix.match(/^(?:src\/)?pages\/(.+)\.(tsx|jsx|vue|astro)$/i);
  if (pagesRouter) {
    const raw = pagesRouter[1];
    // Ignore Next.js special files & API routes
    if (/^(_app|_document|_error|api\/)/i.test(raw)) return null;
    const cleaned = raw.replace(/\/index$/i, '').replace(/^index$/i, '');
    return cleaned ? normalizeSpaRoute(`/${cleaned}`) : '/';
  }

  return null;
}

/**
 * Scans a source root specifically for SPA route declarations across TS/JS/TSX/JSX/Vue/Svelte/Angular files.
 */
export async function discoverSpaRoutes(
  rootDir: string,
  maxRouterFiles = 150
): Promise<SpaDiscoveryResult> {
  const resolvedRoot = path.resolve(rootDir);
  const allRoutes: SpaRouteDefinition[] = [];
  const componentToRoute = new Map<string, string>();
  const routerEdges: NavLinkItem[] = [];
  const seenRoutes = new Set<string>();
  const seenEdges = new Set<string>();
  let scannedCount = 0;

  async function walk(currentDir: string): Promise<void> {
    if (scannedCount >= maxRouterFiles) return;
    let entries;
    try {
      entries = await fs.readdir(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      if (scannedCount >= maxRouterFiles) break;
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name) && !entry.name.startsWith('.')) {
          await walk(path.join(currentDir, entry.name));
        }
        continue;
      }
      if (!entry.isFile()) continue;

      const fullPath = path.join(currentDir, entry.name);
      const relativePath = path.relative(resolvedRoot, fullPath).replace(/\\/g, '/');

      if (/\.(test|spec|stories)\.(tsx?|jsx?)$/i.test(entry.name)) continue;

      // Check file-based route first
      const fileRoute = inferFileBasedRoute(relativePath);
      if (fileRoute) {
        const key = `${fileRoute}|${relativePath}`;
        if (!seenRoutes.has(key)) {
          seenRoutes.add(key);
          allRoutes.push({
            path: fileRoute,
            normalizedPath: fileRoute,
            sourceFile: relativePath,
            framework: 'file-based',
          });
        }
      }

      const ext = path.extname(entry.name).toLowerCase();
      const isCandidate =
        ['.tsx', '.jsx', '.vue', '.svelte'].includes(ext) ||
        (['.ts', '.js'].includes(ext) && ROUTER_FILE_PATTERN.test(relativePath)) ||
        entry.name.toLowerCase().endsWith('.component.html');

      if (!isCandidate) continue;

      try {
        const stat = await fs.stat(fullPath);
        if (stat.size > 512 * 1024) continue;
        const content = await fs.readFile(fullPath, 'utf-8');
        scannedCount++;

        const { routes, navCalls } = extractSpaRoutesFromContent(content, relativePath);

        for (const r of routes) {
          const rKey = `${r.normalizedPath}|${r.componentName || ''}|${r.redirectTo || ''}`;
          if (!seenRoutes.has(rKey)) {
            seenRoutes.add(rKey);
            allRoutes.push(r);
          }
          if (r.componentName && !isWildcardOrDynamic(r.normalizedPath)) {
            const compKey = r.componentName.toLowerCase();
            if (!componentToRoute.has(compKey)) {
              componentToRoute.set(compKey, r.normalizedPath);
            }
          }
          if (r.redirectTo && !isWildcardOrDynamic(r.redirectTo)) {
            const eKey = `${r.normalizedPath}->${r.redirectTo}`;
            if (!seenEdges.has(eKey) && r.normalizedPath !== r.redirectTo) {
              seenEdges.add(eKey);
              routerEdges.push({
                label: `Redirige a ${r.redirectTo}`,
                href: r.redirectTo,
                normalizedTarget: r.redirectTo,
                context: 'nav',
                sourceView: r.normalizedPath,
              });
            }
          }
        }

        // If this file defines routes or is a layout/nav shell, record programmatic navigation targets
        const isShellOrRouter =
          routes.length > 0 ||
          /(app|layout|sidebar|navbar|header|menu|nav)/i.test(entry.name);

        if (isShellOrRouter) {
          for (const call of navCalls) {
            const eKey = `/->${call.target}`;
            if (!seenEdges.has(eKey) && call.target !== '/') {
              seenEdges.add(eKey);
              routerEdges.push({
                label: call.label,
                href: call.target,
                normalizedTarget: call.target,
                context: 'nav',
                sourceView: '/',
              });
            }
          }
        }
      } catch {
        // Skip unreadable file
      }
    }
  }

  await walk(resolvedRoot);

  // Deduplicated concrete seed routes for Playwright live inspection
  const seedSet = new Set<string>();
  for (const r of allRoutes) {
    if (!isWildcardOrDynamic(r.normalizedPath)) {
      seedSet.add(r.normalizedPath);
    }
    if (r.redirectTo && !isWildcardOrDynamic(r.redirectTo)) {
      seedSet.add(r.redirectTo);
    }
  }
  for (const edge of routerEdges) {
    if (edge.normalizedTarget && !isWildcardOrDynamic(edge.normalizedTarget)) {
      seedSet.add(edge.normalizedTarget);
    }
  }

  return {
    routes: allRoutes,
    componentToRoute,
    routerEdges,
    concreteSeedRoutes: Array.from(seedSet),
  };
}
