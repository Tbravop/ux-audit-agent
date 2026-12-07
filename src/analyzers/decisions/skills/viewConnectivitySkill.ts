import type {
  DesignDecisionVerdict,
  LiveViewCapture,
  NavigationAnalysis,
  StaticFileAnalysis,
  UxFinding,
} from '../../../types/audit.js';
import type { DecisionSkillResult } from './types.js';

export function evaluateProjectViewConnectivity(params: {
  navigation?: NavigationAnalysis;
  staticFiles: StaticFileAnalysis[];
  liveCaptures: LiveViewCapture[];
}): DecisionSkillResult {
  const { navigation, staticFiles, liveCaptures } = params;
  const verdicts: DesignDecisionVerdict[] = [];
  const findings: UxFinding[] = [];

  if (!navigation || navigation.nodes.length <= 1) {
    return { verdicts, findings };
  }

  const orphans = navigation.orphanPages || [];
  const deadEnds = navigation.deadEndPages || [];
  const noReturn = navigation.cannotReturnToEntry || [];
  const pairs = navigation.disconnectedViewPairs || [];

  // Check if live crawling missed static views discovered in the same project
  const missedLiveRoutes: string[] = [];
  if (liveCaptures.length > 0 && staticFiles.length > 0) {
    const visitedLive = new Set(
      liveCaptures.map((c) => c.routePath.split('#')[0].replace(/\/+$/, '').toLowerCase() || '/')
    );
    for (const sf of staticFiles) {
      if (sf.fileType === 'css' || sf.isView === false) continue;
      const norm = sf.viewId.replace(/\/+$/, '').toLowerCase() || '/';
      if (norm.includes(':') || norm.includes('*') || norm.includes('[')) continue;
      if (!visitedLive.has(norm)) {
        missedLiveRoutes.push(sf.viewId);
      }
    }
  }

  const hasConnectivityGap =
    orphans.length > 0 || deadEnds.length > 0 || noReturn.length > 0 || pairs.length > 0;

  if (!hasConnectivityGap && missedLiveRoutes.length === 0) {
    return { verdicts, findings };
  }

  const signals: string[] = [
    `Vistas totales en el proyecto: ${navigation.nodes.length}${liveCaptures.length > 0 ? ` (${liveCaptures.length} inspeccionadas en vivo)` : ''}`,
  ];
  if (orphans.length > 0) {
    signals.push(`Vistas huérfanas sin entrada: ${orphans.join(', ')}`);
  }
  if (deadEnds.length > 0) {
    signals.push(`Callejones sin salida (sin enlace saliente): ${deadEnds.join(', ')}`);
  }
  const trapsOnly = noReturn.filter((id) => !deadEnds.includes(id));
  if (trapsOnly.length > 0) {
    signals.push(`Trampas unidireccionales sin retorno a ${navigation.entryNode}: ${trapsOnly.join(', ')}`);
  }
  if (pairs.length > 0) {
    const pairSample = pairs
      .slice(0, 4)
      .map((p) => `${p.from} ↛ ${p.to}`)
      .join(', ');
    signals.push(`Pares sin ruta para viajar entre sí: ${pairSample}`);
  }
  if (missedLiveRoutes.length > 0) {
    signals.push(`Vistas del código no cubiertas en vivo: ${missedLiveRoutes.slice(0, 5).join(', ')}`);
  }

  if (hasConnectivityGap) {
    verdicts.push({
      id: 'DECISION-VIEW-CONNECTIVITY',
      skillId: 'view-connectivity',
      skillName: 'Conectividad y Viaje Bidireccional entre Vistas del Proyecto',
      viewId: 'multi-vista',
      archetype: 'general',
      status: 'critical_adjust',
      severity: 'high',
      currentPattern: `Existen vistas dentro del mismo proyecto sin camino real para viajar entre ellas (${orphans.length} huérfanas · ${deadEnds.length} dead-ends · ${trapsOnly.length} sin retorno)`,
      recommendedPattern:
        'Garantizar navegación global persistente (header/sidebar) o breadcrumbs con retorno en todas las vistas para permitir viajar libremente entre pantallas',
      measuredSignals: signals,
      rationale:
        'Todas las vistas que pertenecen a un mismo proyecto deben ofrecer rutas claras para ir de una pantalla a otra y volver al origen sin depender del botón Atrás del navegador ni escribir URLs a mano.',
      tradeoffSummary:
        'Compartir un mismo shell de navegación persistente (o pestañas/breadcrumbs consistentes) elimina islas aisladas y garantiza que cualquier usuario pueda recorrer el 100% del flujo.',
      frameworkReference: 'Arquitectura de Información: Conectividad Bidireccional / Nielsen #3',
      location: {},
    });

    findings.push({
      id: 'DECISION-VIEW-CONNECTIVITY-GAPS',
      severity: 'high',
      nielsenSeverity: 3,
      category: 'navigation',
      topicId: 'arquitectura-de-la-informacion',
      heuristicId: 'N3',
      title: `Vistas del mismo proyecto sin forma de viajar entre sí (${pairs.length || orphans.length + deadEnds.length + trapsOnly.length} brecha(s))`,
      description: `Al verificar el grafo de navegación de las ${navigation.nodes.length} vistas del proyecto, se detectaron rutas desconectadas o sin retorno.`,
      userImpact:
        'Los usuarios quedan atrapados en sub-vistas o no pueden descubrir/acceder a otras pantallas existentes dentro del mismo proyecto.',
      frameworkReference: 'Arquitectura de Información / Conectividad entre Vistas / Nielsen #3',
      source: liveCaptures.length > 0 ? 'live' : 'static',
      location: {},
      evidence: signals.join(' · '),
      recommendation:
        'Incluir todas las vistas activas en la navegación global (menú/sidebar/tabs), añadir enlaces de retorno/breadcrumbs en sub-vistas y retirar rutas obsoletas.',
    });
  }

  return { verdicts, findings };
}
