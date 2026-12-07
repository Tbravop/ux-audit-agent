import { enrichFindingMetadata } from '../agent/scoringEngine.js';
import type {
  LiveViewCapture,
  NavigationAnalysis,
  NavigationEdge,
  NavigationNode,
  StaticFileAnalysis,
  UxFinding,
} from '../types/audit.js';
import type { SpaDiscoveryResult } from '../analyzers/static/spaRouteExtractor.js';

function sanitizeMermaidId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9]/g, '_').replace(/^_+/, '');
  return `N_${cleaned || 'root'}`;
}

function escapeMermaidLabel(raw: string): string {
  return raw.replace(/"/g, "'").replace(/[\[\]{}()<>]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function buildNavigationAnalysis(
  staticFiles: StaticFileAnalysis[],
  liveCaptures: LiveViewCapture[],
  spaDiscovery?: SpaDiscoveryResult
): {
  navigation: NavigationAnalysis;
  findings: UxFinding[];
} {
  const findings: UxFinding[] = [];

  interface NodeDraft {
    id: string;
    title: string;
    path: string;
    hasBreadcrumb: boolean;
    primaryNavItemsCount: number;
    primaryNavLabels: string[];
  }

  const nodeMap = new Map<string, NodeDraft>();
  const edgeMap = new Map<string, NavigationEdge>();
  const hasSpaRoutes = Boolean(spaDiscovery && spaDiscovery.routes.length > 0);
  const spaShellRoutes = new Set<string>();

  // 0. Register declarative SPA routes discovered from router configs
  if (spaDiscovery) {
    for (const route of spaDiscovery.routes) {
      if (route.normalizedPath === '*' || route.normalizedPath.includes(':')) continue;
      if (!nodeMap.has(route.normalizedPath)) {
        nodeMap.set(route.normalizedPath, {
          id: route.normalizedPath,
          title: route.componentName || route.normalizedPath,
          path: route.sourceFile,
          hasBreadcrumb: false,
          primaryNavItemsCount: 0,
          primaryNavLabels: [],
        });
      }
      if (route.normalizedPath !== '/login') {
        spaShellRoutes.add(route.normalizedPath);
      }
    }

    for (const edge of spaDiscovery.routerEdges) {
      if (!edge.normalizedTarget || edge.normalizedTarget === edge.sourceView) continue;
      const edgeKey = `${edge.sourceView}->${edge.normalizedTarget}`;
      if (!edgeMap.has(edgeKey)) {
        edgeMap.set(edgeKey, {
          from: edge.sourceView,
          to: edge.normalizedTarget,
          label: edge.label,
          context: edge.context,
        });
      }
    }
  }

  // 1. Register static views (skip non-view reusable UI components as graph nodes,
  //    but still harvest nav links from persistent shell/sidebar/layout components)
  for (const sf of staticFiles) {
    if (sf.fileType === 'css') continue;

    const isShellComponent =
      sf.isView === false && /(layout|sidebar|navbar|header|nav|menu)/i.test(sf.relativePath);

    if (sf.isView === false) {
      if (isShellComponent) {
        const navLabels = sf.navLinks
          .filter((l) => l.context === 'nav' || l.context === 'header')
          .map((l) => l.label);
        const rootNode = nodeMap.get('/');
        if (rootNode && navLabels.length > rootNode.primaryNavItemsCount) {
          rootNode.primaryNavItemsCount = Math.max(rootNode.primaryNavItemsCount, sf.primaryNavCount, navLabels.length);
          rootNode.primaryNavLabels = navLabels;
        }
        for (const link of sf.navLinks) {
          if (!link.normalizedTarget || link.normalizedTarget === '/') continue;
          const edgeKey = `/->${link.normalizedTarget}`;
          if (!edgeMap.has(edgeKey)) {
            edgeMap.set(edgeKey, {
              from: '/',
              to: link.normalizedTarget,
              label: link.label,
              context: link.context,
            });
          }
        }
      }
      continue;
    }

    const existing = nodeMap.get(sf.viewId);
    const navLabels = sf.navLinks
      .filter((l) => l.context === 'nav' || l.context === 'header')
      .map((l) => l.label);

    if (!existing) {
      nodeMap.set(sf.viewId, {
        id: sf.viewId,
        title: sf.title || sf.viewId,
        path: sf.relativePath,
        hasBreadcrumb: sf.hasBreadcrumb,
        primaryNavItemsCount: sf.primaryNavCount,
        primaryNavLabels: navLabels,
      });
    } else {
      existing.title = sf.title && sf.title !== sf.relativePath ? sf.title : existing.title;
      existing.path = sf.relativePath;
      existing.hasBreadcrumb = existing.hasBreadcrumb || sf.hasBreadcrumb;
      existing.primaryNavItemsCount = Math.max(existing.primaryNavItemsCount, sf.primaryNavCount);
      if (navLabels.length > existing.primaryNavLabels.length) {
        existing.primaryNavLabels = navLabels;
      }
    }

    for (const link of sf.navLinks) {
      if (!link.normalizedTarget || link.normalizedTarget === sf.viewId) continue;
      const edgeKey = `${sf.viewId}->${link.normalizedTarget}`;
      if (!edgeMap.has(edgeKey)) {
        edgeMap.set(edgeKey, {
          from: sf.viewId,
          to: link.normalizedTarget,
          label: link.label,
          context: link.context,
        });
      }
    }
  }

  // 2. Merge live views
  for (const live of liveCaptures) {
    const id = live.routePath || '/';
    const existing = nodeMap.get(id);
    const liveNavLabels = live.navLinks
      .filter((l) => l.context === 'nav' || l.context === 'header')
      .map((l) => l.label);

    if (!existing) {
      nodeMap.set(id, {
        id,
        title: live.title || id,
        path: live.url,
        hasBreadcrumb: live.hasBreadcrumb,
        primaryNavItemsCount: liveNavLabels.length,
        primaryNavLabels: liveNavLabels,
      });
    } else {
      existing.hasBreadcrumb = existing.hasBreadcrumb || live.hasBreadcrumb;
      if (liveNavLabels.length > existing.primaryNavItemsCount) {
        existing.primaryNavItemsCount = liveNavLabels.length;
        existing.primaryNavLabels = liveNavLabels;
      }
    }

    for (const link of live.navLinks) {
      if (!link.normalizedTarget || link.normalizedTarget === id) continue;
      const edgeKey = `${id}->${link.normalizedTarget}`;
      if (!edgeMap.has(edgeKey)) {
        edgeMap.set(edgeKey, {
          from: id,
          to: link.normalizedTarget,
          label: link.label,
          context: link.context,
        });
      }
    }
  }

  // Ensure targets referenced by edges exist as nodes if they look like local routes
  for (const edge of edgeMap.values()) {
    if (!nodeMap.has(edge.to)) {
      nodeMap.set(edge.to, {
        id: edge.to,
        title: edge.label || edge.to,
        path: edge.to,
        hasBreadcrumb: false,
        primaryNavItemsCount: 0,
        primaryNavLabels: [],
      });
    }
  }

  const allIds = Array.from(nodeMap.keys());
  const entryNode = allIds.includes('/') ? '/' : allIds[0] || '/';

  // Build adjacency & degrees
  const adj = new Map<string, string[]>();
  const revAdj = new Map<string, string[]>();
  const inDegree = new Map<string, number>();
  const outDegree = new Map<string, number>();

  for (const id of allIds) {
    adj.set(id, []);
    revAdj.set(id, []);
    inDegree.set(id, 0);
    outDegree.set(id, 0);
  }

  const edges = Array.from(edgeMap.values());
  for (const edge of edges) {
    adj.get(edge.from)?.push(edge.to);
    revAdj.get(edge.to)?.push(edge.from);
    outDegree.set(edge.from, (outDegree.get(edge.from) || 0) + 1);
    inDegree.set(edge.to, (inDegree.get(edge.to) || 0) + 1);
  }

  // Also add virtual shell return edges for SPA routes wrapped in a persistent shell layout
  const hasPersistentShell = hasSpaRoutes && edgeMap.size >= 2;
  if (hasPersistentShell) {
    for (const id of spaShellRoutes) {
      if (id === entryNode || !adj.has(id)) continue;
      if (!adj.get(id)!.includes(entryNode)) {
        adj.get(id)!.push(entryNode);
        revAdj.get(entryNode)?.push(id);
      }
    }
  }

  // BFS for depth from entryNode
  const depthMap = new Map<string, number>();
  if (nodeMap.has(entryNode)) {
    depthMap.set(entryNode, 0);
    const queue: string[] = [entryNode];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      const currDepth = depthMap.get(curr)!;
      for (const next of adj.get(curr) || []) {
        if (!depthMap.has(next)) {
          depthMap.set(next, currDepth + 1);
          queue.push(next);
        }
      }
    }
  }

  // Reverse BFS from entryNode to check which views have a path back to entryNode
  const canReachEntry = new Set<string>();
  if (nodeMap.has(entryNode)) {
    canReachEntry.add(entryNode);
    const rQueue: string[] = [entryNode];
    while (rQueue.length > 0) {
      const curr = rQueue.shift()!;
      for (const prev of revAdj.get(curr) || []) {
        if (!canReachEntry.has(prev)) {
          canReachEntry.add(prev);
          rQueue.push(prev);
        }
      }
    }
  }

  const cannotReturnToEntry: string[] = [];
  const disconnectedViewPairs: Array<{ from: string; to: string }> = [];
  if (allIds.length > 1) {
    for (const id of allIds) {
      if (id === entryNode) continue;
      const reachableFromEntry = depthMap.has(id);
      if (reachableFromEntry && !canReachEntry.has(id)) {
        cannotReturnToEntry.push(id);
      }
    }

    // Check pairwise reachability between non-auth/non-error project views to detect disconnected islands
    const coreViewIds = allIds.filter((id) => !/^\/(login|signin|logout|404|not-found)$/i.test(id));
    for (const src of coreViewIds) {
      if (disconnectedViewPairs.length >= 12) break;
      const visitedFromSrc = new Set<string>([src]);
      const q: string[] = [src];
      while (q.length > 0) {
        const curr = q.shift()!;
        for (const nxt of adj.get(curr) || []) {
          if (!visitedFromSrc.has(nxt)) {
            visitedFromSrc.add(nxt);
            q.push(nxt);
          }
        }
      }
      for (const dst of coreViewIds) {
        if (src === dst) continue;
        if (!visitedFromSrc.has(dst)) {
          disconnectedViewPairs.push({ from: src, to: dst });
          if (disconnectedViewPairs.length >= 12) break;
        }
      }
    }
  }

  const nodes: NavigationNode[] = [];
  const orphanPages: string[] = [];
  const deadEndPages: string[] = [];
  const overloadedMenus: NavigationAnalysis['overloadedMenus'] = [];
  let maxDepth = 0;

  for (const draft of nodeMap.values()) {
    const depth = depthMap.has(draft.id) ? depthMap.get(draft.id)! : -1;
    if (depth > maxDepth) maxDepth = depth;

    const inDeg = inDegree.get(draft.id) || 0;
    const outDeg = outDegree.get(draft.id) || 0;
    const isOrphan = draft.id !== entryNode && (inDeg === 0 || depth === -1);
    // In an SPA with a persistent layout shell wrapping declared routes, views inside the shell have persistent nav exits
    const wrappedInPersistentSpaShell =
      hasSpaRoutes && spaShellRoutes.has(draft.id) && (edgeMap.size >= 2);
    const isDeadEnd = allIds.length > 1 && outDeg === 0 && !wrappedInPersistentSpaShell;

    if (isOrphan) orphanPages.push(draft.id);
    if (isDeadEnd) deadEndPages.push(draft.id);

    if (draft.primaryNavItemsCount > 7) {
      overloadedMenus.push({
        viewId: draft.id,
        itemCount: draft.primaryNavItemsCount,
        labels: draft.primaryNavLabels,
      });
    }

    nodes.push({
      id: draft.id,
      title: draft.title,
      path: draft.path,
      depth,
      inDegree: inDeg,
      outDegree: outDeg,
      hasBreadcrumb: draft.hasBreadcrumb,
      isOrphan,
      isDeadEnd,
      primaryNavItemsCount: draft.primaryNavItemsCount,
    });

    if (depth >= 2 && !draft.hasBreadcrumb) {
      findings.push({
        id: `NAV-BREADCRUMB-${draft.id.replace(/[^a-z0-9]/gi, '_')}`,
        severity: 'medium',
        category: 'navigation',
        title: `Vista profunda (${draft.id}, nivel ${depth}) sin breadcrumbs`,
        description: `La vista "${draft.id}" se encuentra a ${depth} clics desde el inicio y no ofrece migas de pan (breadcrumbs).`,
        userImpact:
          'El usuario pierde contexto espacial sobre su ubicación dentro de la jerarquía y debe depender del botón "Atrás" del navegador.',
        frameworkReference: 'UI-Audit: Information Architecture & Breadcrumbs',
        source: 'static',
        location: { file: draft.path },
        recommendation:
          'Implementar un componente <nav aria-label="Breadcrumb"> que refleje la ruta jerárquica desde Inicio.',
      });
    }
  }

  // Generate UX Findings for navigation issues
  if (orphanPages.length > 0) {
    findings.push({
      id: 'NAV-ORPHAN-PAGES',
      severity: 'high',
      category: 'navigation',
      title: `${orphanPages.length} página(s) huérfana(s) inaccesibles desde la navegación`,
      description: `Se detectaron vistas existentes que no tienen ningún enlace entrante desde el recorrido principal: ${orphanPages.join(', ')}.`,
      userImpact:
        'Contenido o funcionalidades existentes quedan completamente ocultas e inalcanzables para los usuarios.',
      source: 'static',
      location: { file: orphanPages[0] },
      evidence: `Rutas huérfanas: ${orphanPages.join(', ')}`,
      recommendation:
        'Integrar estas vistas dentro de una categoría coherente del menú/sitemap o eliminarlas si son obsoletas.',
    });
  }

  if (deadEndPages.length > 0) {
    findings.push({
      id: 'NAV-DEAD-ENDS',
      severity: 'high',
      category: 'navigation',
      title: `${deadEndPages.length} callejón(es) sin salida (Dead Ends) en la navegación`,
      description: `Las siguientes vistas no contienen enlaces de salida ni retorno al flujo principal: ${deadEndPages.join(', ')}.`,
      userImpact:
        'Atrapa al usuario al finalizar una tarea o lectura, incrementando abandonos y frustración.',
      source: 'static',
      location: { file: deadEndPages[0] },
      evidence: `Vistas sin enlaces salientes: ${deadEndPages.join(', ')}`,
      recommendation:
        'Mantener navegación persistente, breadcrumbs y CTAs de siguiente paso en todas las pantallas.',
    });
  }

  if (overloadedMenus.length > 0) {
    const worst = overloadedMenus[0];
    findings.push({
      id: 'NAV-HICKS-OVERLOAD',
      severity: 'high',
      category: 'navigation',
      title: `Sobrecarga cognitiva en menú de navegación (${worst.itemCount} ítems en primer nivel)`,
      description: `La vista ${worst.viewId} presenta ${worst.itemCount} opciones planas en la navegación principal, superando el rango recomendado de 5 a 7 elementos (Ley de Hick).`,
      userImpact:
        'Aumenta el tiempo de decisión, satura la barra superior en pantallas medianas/móviles y dificulta encontrar tareas clave.',
      frameworkReference: 'Ley de Hick / UI-Audit: Minimalist Navigation (5-7 ítems máx.)',
      source: 'static',
      location: { file: worst.viewId },
      evidence: `Ítems detectados (${worst.itemCount}): ${worst.labels.slice(0, 12).join(', ')}`,
      recommendation:
        'Consolidar el menú principal en 4 a 6 categorías madre mediante el ejercicio de Card Sorting y mover ítems secundarios a submenús o footer.',
    });
  }

  if (maxDepth > 3) {
    findings.push({
      id: 'NAV-EXCESSIVE-DEPTH',
      severity: 'medium',
      category: 'navigation',
      title: `Profundidad de navegación elevada (${maxDepth} niveles)`,
      description: `Existen vistas que requieren ${maxDepth} clics desde la página de inicio para ser alcanzadas.`,
      userImpact:
        'Cada clic adicional incrementa la probabilidad de abandono y oculta funcionalidades importantes.',
      source: 'static',
      location: {},
      recommendation:
        'Aplanar la jerarquía de información acercando las tareas frecuentes a máximo 2–3 clics desde Inicio.',
    });
  }

  // Generate current Mermaid flowchart
  const mermaidLines: string[] = ['flowchart TD'];
  for (const node of nodes) {
    const mId = sanitizeMermaidId(node.id);
    const suffix = node.isOrphan
      ? ' - HUERFANA'
      : node.isDeadEnd
      ? ' - DEAD END'
      : ` - Nivel ${node.depth}`;
    const label = escapeMermaidLabel(`${node.id} ${suffix}`);
    mermaidLines.push(`  ${mId}["${label}"]`);
  }
  for (const edge of edges.slice(0, 45)) {
    const fromId = sanitizeMermaidId(edge.from);
    const toId = sanitizeMermaidId(edge.to);
    const edgeLabel = escapeMermaidLabel(edge.label).slice(0, 28);
    if (edgeLabel) {
      mermaidLines.push(`  ${fromId} -->|"${edgeLabel}"| ${toId}`);
    } else {
      mermaidLines.push(`  ${fromId} --> ${toId}`);
    }
  }

  const oneWayTraps = cannotReturnToEntry.filter((id) => !deadEndPages.includes(id));
  if (oneWayTraps.length > 0) {
    findings.push({
      id: 'NAV-ONE-WAY-TRAPS',
      severity: 'high',
      nielsenSeverity: 3,
      category: 'navigation',
      topicId: 'arquitectura-de-la-informacion',
      heuristicId: 'N3',
      title: `${oneWayTraps.length} vista(s) sin camino de retorno hacia la navegación principal`,
      description: `Aunque las vistas ${oneWayTraps.join(', ')} tienen algún enlace saliente, forman una trampa unidireccional sin ruta de vuelta hacia ${entryNode} ni al resto del proyecto.`,
      userImpact:
        'Impide viajar libremente entre vistas del mismo proyecto, obligando a depender del botón Atrás del navegador o recargar la URL.',
      frameworkReference: 'Nielsen #3: Control y Libertad / Conectividad Bidireccional de Vistas',
      source: 'static',
      location: { file: oneWayTraps[0] },
      evidence: `Vistas sin retorno a ${entryNode}: ${oneWayTraps.join(', ')}`,
      recommendation:
        'Incorporar navegación global persistente (header/sidebar) o breadcrumbs con enlace de retorno en todas las vistas del proyecto.',
    });
  }

  const isFullyConnected =
    orphanPages.length === 0 &&
    deadEndPages.length === 0 &&
    cannotReturnToEntry.length === 0 &&
    disconnectedViewPairs.length === 0;

  return {
    navigation: {
      entryNode,
      nodes,
      edges,
      maxDepth,
      orphanPages,
      deadEndPages,
      cannotReturnToEntry,
      disconnectedViewPairs,
      isFullyConnected,
      overloadedMenus,
      currentMermaid: mermaidLines.join('\n'),
    },
    findings: findings.map(enrichFindingMetadata),
  };
}
