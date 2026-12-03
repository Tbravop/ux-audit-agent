import { describe, expect, it } from 'vitest';
import { classifyAndNormalizeView, type ScannedFile } from '../src/analyzers/static/fileScanner.js';
import { analyzeStaticFile } from '../src/analyzers/static/htmlAnalyzer.js';
import {
  extractSpaRoutesFromContent,
  inferFileBasedRoute,
  type SpaDiscoveryResult,
} from '../src/analyzers/static/spaRouteExtractor.js';
import { buildNavigationAnalysis } from '../src/ia/navigationGraph.js';

describe('SPA Route Discovery & Navigation Graph', () => {
  it('extracts React Router JSX routes, redirects, and programmatic navigate calls', () => {
    const appCode = `
      import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
      export function App() {
        const navigate = useNavigate();
        const pathMap = { shipping: '/Shipping', proyectos: '/Proyectos', gestion: '/Gestion' };
        const go = (k) => navigate(pathMap[k]);
        return (
          <Routes>
            <Route path="/" element={<Navigate to="/Shipping" replace />} />
            <Route path="/Shipping" element={<ShippingView />} />
            <Route path="/Proyectos" element={<ProyectosView />} />
            <Route path="/Gestion" element={<GestionView />} />
            <Route path="*" element={<Navigate to="/Shipping" replace />} />
          </Routes>
        );
      }
    `;

    const { routes, navCalls } = extractSpaRoutesFromContent(appCode, 'src/App.tsx');

    expect(routes.some((r) => r.normalizedPath === '/' && r.redirectTo === '/shipping')).toBe(true);
    expect(routes.some((r) => r.normalizedPath === '/shipping' && r.componentName === 'ShippingView')).toBe(true);
    expect(routes.some((r) => r.normalizedPath === '/proyectos' && r.componentName === 'ProyectosView')).toBe(true);
    expect(routes.some((r) => r.normalizedPath === '/gestion' && r.componentName === 'GestionView')).toBe(true);
    expect(navCalls.some((c) => c.target === '/proyectos')).toBe(true);
  });

  it('extracts Vue Router and Angular object-based route configs', () => {
    const vueRouter = `
      const routes = [
        { path: '/', redirect: '/dashboard' },
        { path: '/dashboard', component: DashboardView },
        { path: '/tickets', component: () => import('./views/TicketsView.vue') }
      ];
    `;
    const ngRouter = `
      export const routes = [
        { path: 'users', loadComponent: () => import('./users/UsersPage.component') },
        { path: '', redirectTo: '/users', pathMatch: 'full' }
      ];
    `;

    const vueRes = extractSpaRoutesFromContent(vueRouter, 'src/router/index.ts');
    const ngRes = extractSpaRoutesFromContent(ngRouter, 'src/app/app-routing.module.ts');

    expect(vueRes.routes.some((r) => r.normalizedPath === '/dashboard' && r.componentName === 'DashboardView')).toBe(true);
    expect(vueRes.routes.some((r) => r.normalizedPath === '/tickets')).toBe(true);
    expect(ngRes.routes.some((r) => r.normalizedPath === '/users' && r.framework === 'angular-router')).toBe(true);
  });

  it('infers Next.js App Router, Pages Router, and SvelteKit file-based routes', () => {
    expect(inferFileBasedRoute('src/app/page.tsx')).toBe('/');
    expect(inferFileBasedRoute('src/app/(dashboard)/analytics/page.tsx')).toBe('/analytics');
    expect(inferFileBasedRoute('pages/billing/index.tsx')).toBe('/billing');
    expect(inferFileBasedRoute('pages/_app.tsx')).toBeNull();
    expect(inferFileBasedRoute('src/routes/settings/+page.svelte')).toBe('/settings');
  });

  it('maps SPA views to route paths and excludes pure UI components from orphan pages', () => {
    const componentToRoute = new Map<string, string>([
      ['shippingview', '/shipping'],
      ['proyectosview', '/proyectos'],
    ]);

    const shippingMeta = classifyAndNormalizeView('src/views/ShippingView.tsx', 'tsx', componentToRoute);
    const buttonMeta = classifyAndNormalizeView('src/components/ButtonGroup.tsx', 'tsx', componentToRoute);

    expect(shippingMeta).toEqual({ viewId: '/shipping', isView: true });
    expect(buttonMeta.isView).toBe(false);

    const spaDiscovery: SpaDiscoveryResult = {
      routes: [
        { path: '/', normalizedPath: '/', redirectTo: '/shipping', sourceFile: 'src/App.tsx', framework: 'react-router' },
        { path: '/Shipping', normalizedPath: '/shipping', componentName: 'ShippingView', sourceFile: 'src/App.tsx', framework: 'react-router' },
        { path: '/Proyectos', normalizedPath: '/proyectos', componentName: 'ProyectosView', sourceFile: 'src/App.tsx', framework: 'react-router' },
      ],
      componentToRoute,
      routerEdges: [
        { label: 'Shipping', href: '/shipping', normalizedTarget: '/shipping', context: 'nav', sourceView: '/' },
        { label: 'Proyectos', href: '/proyectos', normalizedTarget: '/proyectos', context: 'nav', sourceView: '/' },
      ],
      concreteSeedRoutes: ['/', '/shipping', '/proyectos'],
    };

    const files: ScannedFile[] = [
      {
        filePath: '/app/src/views/ShippingView.tsx',
        relativePath: 'src/views/ShippingView.tsx',
        viewId: '/shipping',
        isView: true,
        fileType: 'tsx',
        content: `export function ShippingView() { return <main><h1>Shipping</h1></main>; }`,
      },
      {
        filePath: '/app/src/views/ProyectosView.tsx',
        relativePath: 'src/views/ProyectosView.tsx',
        viewId: '/proyectos',
        isView: true,
        fileType: 'tsx',
        content: `export function ProyectosView() { return <main><h1>Proyectos</h1></main>; }`,
      },
      {
        filePath: '/app/src/components/ButtonGroup.tsx',
        relativePath: 'src/components/ButtonGroup.tsx',
        viewId: '/src/components/buttongroup',
        isView: false,
        fileType: 'tsx',
        content: `export function ButtonGroup() { return <div><button>A</button></div>; }`,
      },
    ];

    const analyzed = files.map((f) => analyzeStaticFile(f));
    const { navigation } = buildNavigationAnalysis(analyzed, [], spaDiscovery);

    expect(navigation.nodes.map((n) => n.id)).toContain('/shipping');
    expect(navigation.nodes.map((n) => n.id)).toContain('/proyectos');
    expect(navigation.nodes.map((n) => n.id)).not.toContain('/src/components/buttongroup');
    expect(navigation.orphanPages).toHaveLength(0);
    expect(navigation.deadEndPages).toHaveLength(0);
  });
});
